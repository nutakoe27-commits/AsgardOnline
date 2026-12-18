// Only the player's confirmed changes can move a piece. The chart owns this
// short-lived presentation. No positions, orders or timers in the snapshot change.
import { distance, valid } from './league-map.mjs';
import { east, south } from './midgard-projection.mjs';

const stepMs = 280, maxMarchMs = 1200, buildMs = 440, seasonMs = 500;
const smooth = t => t * t * (3 - 2 * t);
const heading = (a, b) => Math.atan2(east(b) - east(a), south(b) - south(a));
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * smooth(t);

export function motionPlan(events, startedAt, previousWeather) {
  const routes = new Map(), invalid = new Set(), sites = new Set();
  let season;
  for (const e of events) {
    if (e.kind === 'stop' && e.removed) {
      invalid.add(e.unit);
      routes.delete(e.unit);
    } else if (e.kind === 'move' && e.from !== e.to && !invalid.has(e.unit)) {
      if (!routes.has(e.unit)) routes.set(e.unit, []);
      const steps = routes.get(e.unit);
      const last = steps.at(-1);
      if (last?.to === e.to) continue;
      // A gap is never a licence to invent a straight crossing.
      if (!valid(e.from) || !valid(e.to) || distance(e.from, e.to) !== 1 ||
          !Number.isInteger(e.pulse) || e.pulse < 1 || e.pulse > 12 ||
          (last && (last.to !== e.from || last.pulse > e.pulse))) {
        invalid.add(e.unit);
        routes.delete(e.unit);
        continue;
      }
      // A road can grant two adjacent crossings in the SAME pulse.
      const within = last?.pulse === e.pulse ? last.within + 1 : 0;
      steps.push({ from:e.from, to:e.to, pulse:e.pulse, within, heading:heading(e.from,e.to) });
    } else if (e.kind === 'completion' && e.action !== 'recruit' && e.action !== 'dismantle' && valid(e.k)) sites.add(e.k);
    else if ((e.kind === 'month' && previousWeather && e.season && e.season !== previousWeather) ||
        (e.kind === 'year' && previousWeather === 'winter'))
      season = previousWeather;
  }
  // Compress empty beats, keeping simultaneous steps and the order of arrivals.
  const slots = Array(13).fill(0);
  for (const route of routes.values())
    for (const leg of route) slots[leg.pulse] = Math.max(slots[leg.pulse], 1 + leg.within);
  const beats = slots.reduce((a, b) => a+b);
  const step = Math.min(stepMs, maxMarchMs / (beats || 1));
  for (const route of routes.values())
    for (const leg of route) leg.start = step * (slots.slice(0,leg.pulse).reduce((a,b) => a+b) + leg.within);
  const duration = Math.max(beats * step, sites.size ? buildMs : 0, season ? seasonMs : 0);
  return { startedAt, duration, routes, step, sites, season };
}

// A few late frames can starve input on a slow device. Freeze background
// detail until this presentation ends. Never shorten a path or alter the clock.
export function watchFrameBudget(plan, now, budget) {
  if (plan.lightweight) return;
  const late = now - (plan.lastFrame ?? now) > budget * 1.25;
  plan.lateFrames = late ? (plan.lateFrames ?? 0) + 1 : 0;
  plan.lastFrame = now;
  plan.lightweight = plan.lateFrames >= 3;
}

export function motionFrame(plan, now, data, units) {
  const age = Math.max(0, now - plan.startedAt);
  if (age >= plan.duration) return;
  const moving = new Map(), builds = new Map();
  const known = k => data.get(k)?.v && data.get(k).g !== 'Fog';
  if (age < buildMs) for (const k of plan.sites)
    if (known(k) && !data.get(k).rememberedOnly) builds.set(k, smooth(age / buildMs));
  for (const unit of units) {
    const route = plan.routes.get(unit.id);
    if (!route || unit.k !== route.at(-1).to || data.get(unit.k)?.rememberedOnly ||
        !data.get(unit.k)?.units?.some(u => u.id === unit.id)) continue;
    const i = route.findIndex(leg => age < leg.start + plan.step);
    if (i < 0 || !route.every(leg => known(leg.from) && known(leg.to))) continue;
    const leg = route[i], t = Math.max(0, (age - leg.start) / plan.step);
    // A short turn-in for infantry; a longer, gentler helm change at sea.
    const yaw = unit.naval ? .83 : .20;
    const direction = turn(i ? route[i-1].heading : yaw, leg.heading,
      Math.min(1, t / (unit.naval ? .70 : .39))) - yaw;
    const progress = smooth(t);
    const x = east(leg.from) + (east(leg.to) - east(leg.from)) * progress;
    const z = south(leg.from) + (south(leg.to) - south(leg.from)) * progress;
    moving.set(unit.id, {unit, x, z, direction, walking:t>0, progress, from:leg.from, to:leg.to,
      remaining:route.slice(i).map(leg => leg.to)});
  }
  const season = age < seasonMs && plan.season ? {from:plan.season, mix:smooth(age/seasonMs)} : null;
  if (moving.size || builds.size || season) return {moving, builds, season};
}

// Keep stationary stack members in place. Reinsert each moving piece once,
// with its real final key for hit testing and an independent visual position.
export function withoutMarchers(tile, frame) {
  if (!tile?.units?.length || !frame?.moving.size || !tile.units.some(u => frame.moving.has(u.id))) return tile;
  return {...tile, units:tile.units.filter(u => !frame.moving.has(u.id))};
}

export function paintCompletion(ctx, x, y, radius, progress, tilt=1, dust=false) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(1,tilt);
  ctx.globalAlpha = Math.sin(Math.PI*progress);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffe49b';
  ctx.fillStyle = '#ffe49b45';
  ctx.beginPath();
  ctx.arc(0,0,radius * (.66 + .25*progress),0,Math.PI*2);
  ctx.fill();
  ctx.stroke();
  if(dust){
    ctx.fillStyle='#e8c589';ctx.globalAlpha*=.62;
    for(let i=0;i<15;i++){
      const a=i*2.4,r=radius*(.38+progress*.41+.07*Math.cos(i));
      ctx.beginPath();
      ctx.arc(r*Math.cos(a),r*Math.sin(a)-radius*.14*Math.sin(progress*Math.PI),radius*(.04+.08*progress),0,Math.PI*2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function paintRemaining(ctx, moving, point, center, selected) {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.setLineDash([5, 6]);
  for (const movement of moving.values()) {
    const [x,y] = center(movement);
    ctx.beginPath();
    ctx.moveTo(x,y);
    for (const k of movement.remaining) ctx.lineTo(...point(k));
    ctx.strokeStyle = '#14353a';
    ctx.lineWidth = movement.unit.id === selected ? 5 : 4;
    ctx.stroke();
    ctx.strokeStyle = '#ffe498';
    ctx.lineWidth -= 2;
    ctx.stroke();
  }
  ctx.restore();
}
