import {paintTown} from './hex-render.mjs';
import { setEnemyInView } from './game-audio.mjs';
import { drawNorthInk, northPiece } from './north-map.mjs';
import { drawStandard, standards, troopGroups, troopSide } from './troop-signals.mjs';
import { baseForPiece, citySymbol, groundSymbol } from './plot-materials.mjs';
import { taskName } from './orders-desk.mjs';
import { unitSchedule } from './planning.mjs';
import { plotYields, addStats, yieldMarks } from './plot-yields.mjs';
import { rules as R } from './season-rules.mjs';
import {
  WorldPaint,
  Atmosphere,
  paintMist,
  houseInk,
  collectFrontier,
  paintFrontier,
  paintUnitGlows,
  paintSelection,
  paintVeil,
  edgeNeighbour,
  paintShore,
  paintRiver
} from './world-paint.mjs';
import { unitMark, marchTime } from './league-world.mjs';
import { SIZE, tile, col, row, ground, freeTown, hash, startHex, distance } from './league-map.mjs';
import { settlementSprite } from './settlement-art.mjs';
import { paintKingdomCompany, paintKingdomTerrain, seasonalGround } from './kingdom-cartography.mjs';
import { motionPlan, motionFrame, watchFrameBudget, withoutMarchers, paintCompletion, paintRemaining } from './atlas-motion.mjs';
export const colors = {
  Grassland: '#d3d5a5',
  Plains: '#e3d3a7',
  Forest: '#b9c9a5',
  Hill: '#d2bd9f',
  Mountain: '#d4cfc0',
  Coast: '#b8d5ca',
  Ocean: '#83afac',
  Desert: '#e8d1a6'
};
const SQ = Math.sqrt(3),
  center = (k) => [SQ * (col(k) + (row(k) % 2) * 0.5), 1.5 * row(k)];
function nearest(x, y) {
  const r = Math.round(y / 1.5),
    c = Math.round(x / SQ - (r & 1) * 0.5);
  let min = Infinity,
    best = -1;
  for (let j = r - 1; j <= r + 1; j++)
    for (let i = c - 1; i <= c + 1; i++) {
      const k = tile(i, j);
      if (k < 0) continue;
      const [a, b] = center(k),
        d = (a - x) ** 2 + (b - y) ** 2;
      if (d < min) {
        min = d;
        best = k;
      }
    }
  return best;
}
function outline(a, x, y, z) {
  a.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = ((i * 60 - 90) * Math.PI) / 180;
    const x1 = x + Math.cos(angle) * z,
      y1 = y + Math.sin(angle) * z;
    i ? a.lineTo(x1, y1) : a.moveTo(x1, y1);
  }
  a.closePath();
}
export class Chart {
  constructor(canvas, onPick, onPan, guide) {
    this.el = canvas;
    this.a = canvas.getContext('2d');
    this.glow = document.getElementById('unit-glow');
    this.yieldMarks = yieldMarks.map(([stat, ink, path]) => ({ stat, ink, mark: new Path2D(path) }));
    this.effects = document.getElementById('combat-effects');
    this.routes = document.getElementById('march-routes');
    this.bursts = [];
    this.trails = [];
    this.lastImpact = 0;
    this.z = innerWidth < 700 ? 37 : 56;
    if (
      location.search.includes('training=realm') ||
      (!location.search && document.documentElement.dataset.training)
    )
      this.z = innerWidth < 700 ? 28 : 44;
    this.focus = startHex(1);
    [this.x, this.y] = center(this.focus);
    this.data = new Map();
    this.onPan = onPan;
    this.preview = true;
    this.pointers = new Map();
    this.draw = () => {
      if (this.frame) return;
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.paint();
        this.onProjectionChange?.();
        guide?.position();
      });
    };
    this.art = new WorldPaint(this.draw);
    this.atmosphere = new Atmosphere(document.getElementById('world-atmosphere'));
    new ResizeObserver(this.draw).observe(canvas);
    const point = (e) => {
      const b = canvas.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top];
    };
    let tappedTile = null;
    canvas.onpointerdown = (e) => {
      tappedTile = null;
      const p = point(e);
      e.currentTarget.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, p);
      this.drag = p;
      this.dragged = this.pointers.size > 1;
      this.dragOrigin = p;
    };
    canvas.onpointermove = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const p = point(e),
        old = this.pointers.get(e.pointerId);
      this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 2) {
        const others = [...this.pointers.entries()].filter(([id]) => id !== e.pointerId)[0][1];
        const len = (a) => Math.hypot(a[0] - others[0], a[1] - others[1]);
        if (this.cameraControl !== 'keyboard' && len(old) > 5) this.zoom(len(p) / len(old),
          this.relief ? (p[0]+others[0])/2 : undefined, this.relief ? (p[1]+others[1])/2 : undefined);
        this.dragged = true;
      } else {
        const dx = p[0] - old[0],
          dy = p[1] - old[1];
        if (Math.hypot(p[0] - this.dragOrigin[0], p[1] - this.dragOrigin[1]) > 4) this.dragged = true;
        if (this.dragged && this.cameraControl !== 'keyboard') {
          if (this.relief) this.relief.pan(dx,dy);
          else { this.x -= dx / this.z; this.y -= dy / this.z; }
          this.clamp();
          this.relief?.stream();
          this.draw();
        }
      }
    };
    canvas.onpointerup = (e) => {
      const p = point(e);
      this.pointers.delete(e.pointerId);
      if (this.kingdomAtlas && this.dragOrigin && Math.hypot(p[0]-this.dragOrigin[0],p[1]-this.dragOrigin[1])>4)
        this.dragged = true;
      if (!this.dragged && e.currentTarget === canvas) {
        const pick = this.pickAt(...(this.kingdomAtlas && this.dragOrigin || p));
        // Hit testing uses the animated artwork, but orders always address
        // the already committed position. Stop before dispatching the click.
        this.stopMotion();
        if (pick.k >= 0 || this.kingdomAtlas) {
          if (guide || e.pointerType === 'touch') tappedTile = pick;
          else onPick(pick.k, pick.standard, pick.city);
        }
      } else if (!this.pointers.size) this.shifted();
    };
    // Opening the card on touch release can place a new button under the ensuing click.
    canvas.onclick = e => {
      const pick = tappedTile || (guide && !e.detail && !this.dragged ? this.pickAt(...point(e)) : null);
      tappedTile = null;
      if (pick) onPick(pick.k, pick.standard, pick.city);
    };
    canvas.onpointercancel = (e) => {
      tappedTile = null;
      this.pointers.delete(e.pointerId);
      this.dragged = true;
    };
    canvas.onwheel = (e) => {
      if (this.cameraControl === 'keyboard') return;
      e.preventDefault();
      const [mx, my] = point(e);
      this.zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, mx, my);
    };
    if (guide) {
      // Starting a zoom or drag on the highlighted hex uses the same camera
      // and pointer set as starting in empty terrain.
      for (const type of ['pointerdown','pointermove','pointerup','pointercancel','wheel'])
        guide.marker.addEventListener(type, canvas['on'+type], {passive:false});
      guide.marker.addEventListener('click', e => {
        if (e.detail && this.dragged) { e.preventDefault(); e.stopImmediatePropagation(); }
      }, true);
    }
    canvas.onkeydown = (e) => {
      const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[
        e.key
      ];
      if (step) {
        e.preventDefault();
        const origin = guide?.active() ? nearest(this.x,this.y) : this.focus;
        const k = tile(col(origin) + step[0], row(origin) + step[1]);
        if (k >= 0) {
          this.go(k);
          if (!guide?.active()) onPick(k);
        }
      } else if (['+', '='].includes(e.key)) this.zoom(1.2);
      else if (e.key === '-') this.zoom(1 / 1.2);
    };
  }
  clamp() {
    this.x = Math.max(0, Math.min(SQ * (SIZE - 0.5), this.x));
    this.y = Math.max(0, Math.min(1.5 * (SIZE - 1), this.y));
    if (this.arena) {
      const { center: middle, radius } = this.arena;
      const space = distance(middle, nearest(this.x, this.y));
      if (space > radius) {
        const [x, y] = center(middle);
        const ratio = (radius - 1) / space;
        this.x = x + (this.x - x) * ratio;
        this.y = y + (this.y - y) * ratio;
      }
    }
  }
  shifted() {
    const k = nearest(this.x, this.y);
    if (k >= 0) this.onPan(k);
  }
  playMotion(effects, startedAt = performance.now()) {
    if (!effects?.events?.length) return 0;
    const { gameId, revision } = effects;
    if (gameId === this.motionGame && revision <= this.motionRevision) return 0;
    this.motionGame = gameId;
    this.motionRevision = revision;
    this.stopMotion();
    if (this.motionDisabled()) return 0;
    const plan = motionPlan(effects.events, startedAt, this.paintedWeather);
    if (plan.duration) {
      this.motionPlan = plan;
      this.draw();
    }
    return plan.duration;
  }
  motionDisabled() {
    return document.hidden || this.animation === false || this.atmosphere.motion.matches ||
      document.documentElement.dataset.asgardMotion === 'reduced';
  }
  stopMotion() {
    if (!this.motionPlan) return;
    this.motion = this.motionPlan = undefined;
    this.draw();
  }
  pickAt(x, y) {
    if (this.relief && this.targeting) return this.relief.pick(x,y,false);
    const standard = this.standards?.find(b =>
      Math.abs(x - b.x) <= b.w / 2 + 2 && Math.abs(y - b.y) <= b.h / 2 + 2);
    if (standard) return { k: standard.k, standard };
    const label = this.banners?.findLast(b => Math.abs(x - b.x) <= b.w / 2 && Math.abs(y - b.y) <= b.h / 2);
    if (label) return { k: label.k, city: label.city, standard: label.id ? { lead: { id: label.id } } : undefined };
    if (this.relief) return this.relief.pick(x,y);
    const figure = this.figures?.findLast(f => Math.hypot(x - f.x, y - f.y) <= f.r);
    if (figure) return { k: figure.k, standard: figure };
    return { k: this.hit(x, y) };
  }
  hit(x, y) {
    if (this.relief) return this.relief.pick(x,y,false).k;
    return nearest(
      this.x + (x - this.el.clientWidth / 2) / this.z,
      this.y + (y - this.el.clientHeight / 2) / this.z
    );
  }
  zoom(f, mx = this.el.clientWidth / 2, my = this.el.clientHeight / 2) {
    if (this.relief) {
      this.relief.zoom(f,mx,my);
      return;
    }
    const old = this.z;
    this.z = Math.max(16, Math.min(80, old * f));
    this.x += (mx - this.el.clientWidth / 2) * (1 / old - 1 / this.z);
    this.y += (my - this.el.clientHeight / 2) * (1 / old - 1 / this.z);
    this.clamp();
    this.draw();
    this.shifted();
  }
  screenPoint(k) {
    if (this.relief) return this.relief.point(k);
    const [x, y] = center(k);
    return [(x - this.x) * this.z + this.el.clientWidth / 2,
      (y - this.y) * this.z + this.el.clientHeight / 2];
  }
  go(k) {
    this.relief?.cancelZoom();
    if (this.arena && distance(this.arena.center, k) > this.arena.radius) return;
    this.focus = k;
    [this.x, this.y] = center(k);
    this.draw();
    this.shifted();
  }
  keepMarchVisible(route, panel) {
    if (!route.length) return;
    const rect = this.el.getBoundingClientRect();
    const bottom = panel.getBoundingClientRect().top - rect.top;
    const inside = k => {
      const [x,y] = this.screenPoint(k);
      return x >= this.z && x <= rect.width - this.z && y >= Math.min(110,rect.height * .22) + this.z && y <= bottom - this.z;
    };
    if (route.every(inside)) return;
    this.frameExpedition(route[0],route.slice(1),panel);
    // Very long paths can exceed the map even at minimum zoom. Keep the chosen destination visible.
    const end = route.at(-1);
    if (!inside(end)) this.frameExpedition(end,[],panel);
  }
  frameExpedition(origin, goals, panel) {
    this.relief?.cancelZoom();
    const rect = this.el.getBoundingClientRect();
    const top = Math.min(110, rect.height * 0.22);
    const obstruction = panel.getBoundingClientRect();
    const side = obstruction.width && obstruction.left >= rect.left + rect.width * .48;
    const width = side ? obstruction.left - rect.left : rect.width;
    const bottom = !side && obstruction.height
      ? Math.max(top + 60, Math.min(rect.height, obstruction.top - rect.top))
      : rect.height;
    const points = [origin, ...goals].map(center);
    const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
    const left = Math.min(...xs), right = Math.max(...xs), high = Math.min(...ys), low = Math.max(...ys);
    this.z = Math.max(16, Math.min(this.z, width / (right - left + 3), (bottom - top) / (low - high + 3)));
    this.x = (left + right) / 2 + (rect.width - width) / (2 * this.z);
    this.y = (high + low) / 2 + (rect.height - top - bottom) / (2 * this.z * (this.relief?.view().sin ?? 1));
    this.clamp();
    this.draw();
    this.shifted();
  }
  update(s, practice) {
    const sameWorld =
      this.practice === practice &&
      this.s?.season.number === s.season.number &&
      this.s?.me?.seat === s.me?.seat;
    this.practice = practice;
    this.speed = practice ? 60 : s.season.speed || 1;
    this.hasMarches = !!s.me?.units.some((u) => u.itinerary?.length || (u.id === this.unit && (u.agenda?.length || u.runningTask)));
    this.preview = !s.me;
    if (!sameWorld) {
      this.trails = [];
      this.lastImpact = 0;
      this.bursts = [];
    }
    const prior = this.data;
    const newSnapshot = s !== this.s;
    this.s = s;
    this.data = new Map((s.tiles || []).map((t) => [t.k, t]));
    if (!this.solo && !this.relief && newSnapshot && sameWorld && !document.hidden && !this.atmosphere.motion.matches) {
      const positions = new Map();
      for (const t of prior.values())
        if (t.v) for (const unit of t.units || []) positions.set(unit.id, t.k);
      for (const t of this.data.values()) {
        if (!t.v || !prior.get(t.k)?.v) continue;
        for (const unit of t.units || []) {
          const from = positions.get(unit.id);
          if (from != null && this.data.get(from)?.v && distance(from, t.k) === 1)
            this.trails.push({
              from,
              to: t.k,
              born: performance.now(),
              water: t.g === 'Coast' || t.g === 'Ocean'
            });
        }
      }
    }
    const fresh = (s.impacts || []).filter((e) => e.seq > this.lastImpact);
    for (const e of fresh) {
      this.lastImpact = Math.max(this.lastImpact, e.seq);
      if (s.season.now - e.at <= (practice ? 120000 : 20000 * this.speed))
        this.bursts.push({ ...e, born: performance.now() });
    }
    if ((this.bursts.length || this.trails.length) && !this.fxFrame)
      this.fxFrame = requestAnimationFrame((now) => this.paintEffects(now));
    this.draw();
  }
  tickMarches(now) {
    this.routeNow = now;
    if (this.hasMarches || this.plan?.arrival != null) {
      const second = Math.floor(now / (1000 * this.speed));
      if (second !== this.routeSecond) this.paintRoutes();
      this.routeSecond = second;
    }
  }
  paintRoutes() {
    const canvas = this.routes;
    const show = this.hasMarches || this.plan?.path?.length || this.draftLegs?.length;
    if (!show && !this.routesDrawn) return;
    this.routesDrawn = !!show;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    const g = canvas.getContext('2d');
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!show) return;
    const now = this.routeNow ?? this.s.season.now;
    const point = (k) => {
      if (this.relief) return this.relief.point(k);
      const [x, y] = center(k);
      return [(x - this.x) * this.z + w / 2, (y - this.y) * this.z + h / 2];
    };
    const labels = [];
    const army = this.s?.me?.units || [];
    const selected = army.find((u) => u.id === this.unit);
    const overview = !selected?.itinerary?.length && !this.plan && !this.draftLegs?.length;
    const drawLeg = (from, leg, index, selected, draft, actor) => {
      const color = draft ? '#fff7dc' : index ? '#93e0d9' : '#ffd87e';
      const pts = [from, ...leg.path].map(point);
      if (this.relief && pts.length > 1 && this.data.get(from)?.units?.length) {
        // Leave the figures and the town at their feet unobstructed.
        pts[0] = pts[0].map((v,i)=>v+(pts[1][i]-v)*.36);
      }
      if (
        pts.every(([x]) => x < -90) ||
        pts.every(([x]) => x > w + 90) ||
        pts.every(([, y]) => y < -65) ||
        pts.every(([, y]) => y > h + 65)
      )
        return;
      g.save();
      g.globalAlpha = selected ? 1 : 0.7;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.strokeStyle = '#1b343d';
      g.lineWidth = selected ? 5 : 3;
      g.stroke();
      g.setLineDash(draft ? [2, 6] : index ? [7, 5] : []);
      g.strokeStyle = color;
      g.lineWidth = selected ? 2.6 : 1.4;
      g.stroke();
      g.setLineDash([]);
      for (let i = 1; i < pts.length; i++) {
        const [x, y] = pts[i - 1],
          [tx, ty] = pts[i];
        const angle = Math.atan2(ty - y, tx - x);
        const progress =
          selected && !draft && !index && i === 1 && actor?.due > actor?.stepStarted
            ? Math.max(0.18, Math.min(0.84, (now - actor.stepStarted) / (actor.due - actor.stepStarted)))
            : 0.67;
        g.save();
        g.translate(x + (tx - x) * progress, y + (ty - y) * progress);
        g.rotate(angle);
        g.beginPath();
        g.moveTo(6, 0);
        g.lineTo(-4, -4);
        g.lineTo(-2, 0);
        g.lineTo(-4, 4);
        g.closePath();
        g.fillStyle = color;
        g.strokeStyle = '#23404a';
        g.lineWidth = 2;
        g.stroke();
        g.fill();
        g.restore();
      }
      const [x, y] = pts.at(-1);
      if (
        (selected || overview) &&
        leg.arrival != null &&
        x > -60 &&
        x < w + 60 &&
        y > -30 &&
        y < h + 45
      ) {
        const time = draft && leg.kind === 'move' ? leg.totalMs : leg.arrival - now;
        labels.push({
          x,
          y,
          color,
          label: (selected ? index + 1 + ' · ' : '') + marchTime(time, this.speed)
        });
      }
      g.restore();
    };
    for (const u of army) {
      if (u.id !== this.unit && u.itinerary?.length) drawLeg(u.k, u.itinerary[0], 0, false, false, u);
    }
    let from = selected?.k;
    for (const [i, leg] of (selected?.itinerary || []).entries()) {
      drawLeg(from, { ...leg, arrival:null }, i, true, false, selected);
      from = leg.path.at(-1);
    }
    const schedule = this.kingdomAtlas ? [] : unitSchedule(selected, this.s.season.now);
    for (const [i, step] of schedule.entries()) {
      const [x, y] = point(step.k);
      if (!step.active && step.path?.length && step.from === from && from !== step.k)
        drawLeg(from, { path:step.path }, i, true, false, selected);
      from = step.k;
      if (x < 0 || x > w || y < 0 || y > h) continue;
      labels.push({x, y, color:'#e8bf77', label:(i+1) + ' · ' + taskName(step) + ' · ' + marchTime(step.at-now,this.speed)});
    }
    for (const [i, leg] of (this.draftLegs || []).entries()) {
      drawLeg(leg.from, { ...leg, kind: 'move' }, i, true, true, selected);
    }
    if (this.plan?.path.length && Number.isInteger(this.plan.from)) {
      drawLeg(
        this.plan.from,
        ['shot', 'bombard', 'retreat'].includes(this.plan.kind)
          ? { ...this.plan, arrival: null }
          : this.plan,
        this.draftLegs?.length || selected?.itinerary?.length || 0,
        true,
        true,
        selected
      );
    }
    for (const k of this.plan?.missing || []) {
      const [x, y] = point(k);
      g.beginPath();
      g.arc(x, y, 4, 0, Math.PI * 2);
      g.fillStyle = '#ffcb74';
      g.fill();
      g.strokeStyle = '#352715';
      g.lineWidth = 1.5;
      g.stroke();
    }
    g.font = '600 11px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (this.relief) {
      // march-routes is a separate canvas above the clickable map. Knock out
      // only the footprints of the badges, without changing hit testing.
      for (const {x,y,w,h} of this.banners) g.clearRect(x-w/2-1,y-h/2-1,w+2,h+2);
    }
    const occupied = this.relief ? [...this.banners] : [];
    for (const { x, y, color, label } of labels) {
      const width = Math.ceil(g.measureText(label).width) + 14;
      const cx = Math.max(width / 2 + 2, Math.min(w - width / 2 - 2, x));
      let cy = Math.max(12, Math.min(h - 12, y - this.z * 0.48 - 11));
      while (occupied.some((r) => Math.abs(r.x - cx) < (r.w + width) / 2 + 2 && Math.abs(r.y - cy) < 21))
        cy += 22;
      if (cy > h - 10) continue;
      occupied.push({ x: cx, y: cy, w: width });
      g.strokeStyle = color;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(cx, cy);
      g.stroke();
      g.fillStyle = '#172d37f5';
      g.beginPath();
      g.roundRect(cx - width / 2, cy - 9, width, 18, 5);
      g.fill();
      g.stroke();
      g.fillStyle = color;
      g.fillText(label, cx, cy);
    }
  }
  paintEffects(now) {
    this.fxFrame = 0;
    const canvas = this.effects,
      ctx = canvas.getContext('2d');
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const seen = k => this.data.get(k)?.v && !this.data.get(k)?.rememberedOnly;
    this.bursts = this.bursts.filter(
      (e) => now - e.born < 1450 && seen(e.from) && seen(e.to)
    );
    const reduce = document.documentElement.dataset.asgardMotion === 'reduced' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    const screen = (k) => {
      if (this.relief) return this.relief.point(k);
      const [x, y] = center(k);
      return [w / 2 + (x - this.x) * this.z, h / 2 + (y - this.y) * this.z];
    };
    this.trails = this.trails.filter(
      (m) => !reduce && now - m.born < 950 && seen(m.from) && seen(m.to)
    );
    for (const move of this.trails) {
      const t = (now - move.born) / 950,
        [x, y] = screen(move.from),
        [tx, ty] = screen(move.to);
      const dx = tx - x,
        dy = ty - y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(dy, dx));
      for (let i = 0; i < 4; i++) {
        const at = t * 1.35 - i * 0.11;
        if (at <= 0 || at >= 1) continue;
        const alpha = Math.sin(at * Math.PI) * (1 - t) * 0.65;
        ctx.fillStyle = move.water
          ? 'rgba(181,241,232,' + alpha + ')'
          : 'rgba(242,218,162,' + alpha + ')';
        ctx.beginPath();
        ctx.ellipse(
          Math.hypot(dx, dy) * at,
          ((i % 2) - 0.5) * this.z * 0.13,
          this.z * (move.water ? 0.12 : 0.065),
          this.z * 0.031,
          move.water ? Math.PI / 2 : -0.2,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.restore();
    }
    const lossLabel = (x, y, loss, color) => {
      if (!loss) return;
      ctx.font = 'bold 15px system-ui';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#192630';
      ctx.lineWidth = 4;
      ctx.strokeText('−' + loss, x, y);
      ctx.fillStyle = color;
      ctx.fillText('−' + loss, x, y);
    };
    for (const e of this.bursts) {
      const t = (now - e.born) / 1450,
        [x, y] = screen(e.from),
        [tx, ty] = screen(e.to);
      const travel = Math.min(1, t / 0.38),
        dx = tx - x,
        dy = ty - y;
      ctx.save();
      ctx.globalAlpha = reduce ? 1 : Math.min(1, (1 - t) * 5);
      if (!reduce && travel < 1) {
        ctx.translate(x + dx * travel * (e.ranged ? 1 : 0.77), y + dy * travel * (e.ranged ? 1 : 0.77));
        if (e.ranged) {
          ctx.rotate(Math.atan2(dy, dx));
          ctx.strokeStyle = '#fff2c4';
          ctx.fillStyle = '#f4d58c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-17, 0);
          ctx.lineTo(4, 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(8, 0);
          ctx.lineTo(-3, -4);
          ctx.lineTo(-1, 0);
          ctx.lineTo(-3, 4);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = '#50362c';
          ctx.strokeStyle = '#ffd7a1';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, this.z * 0.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.font = 'bold ' + Math.max(11, this.z * 0.29) + 'px system-ui';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fff0cf';
          ctx.fillText('⚔', 0, 0);
        }
      } else {
        const age = reduce ? 0.3 : Math.max(0, (t - 0.38) / 0.62);
        ctx.strokeStyle = e.ranged ? '#f4d58c' : '#f2a47d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, this.z * (0.35 + 0.22 * age), 0, Math.PI * 2);
        ctx.stroke();
        if (!reduce && age < 0.75) {
          ctx.save();
          ctx.strokeStyle = '#ffdc8a';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let i = 0; i < 7; i++) {
            const angle = i * 2.4 + e.seq,
              r = this.z * (0.13 + age * 0.54);
            const dx = Math.cos(angle),
              dy = Math.sin(angle);
            ctx.moveTo(tx + r * dx, ty + r * dy);
            ctx.lineTo(tx + (r + 4) * dx, ty + (r + 4) * dy);
          }
          ctx.stroke();
          ctx.restore();
        }
        if (!reduce && !e.ranged) {
          const r = this.z * 0.22;
          ctx.beginPath();
          ctx.moveTo(tx - r, ty - r);
          ctx.lineTo(tx + r, ty + r);
          ctx.moveTo(tx + r, ty - r);
          ctx.lineTo(tx - r, ty + r);
          ctx.stroke();
        }
        lossLabel(tx, ty - this.z * 0.45 - age * 12, e.hit, '#ffd4b5');
        if (e.captured) {
          ctx.font = 'bold 13px system-ui';
          ctx.textAlign = 'center';
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#172c32';
          ctx.strokeText('Плен', tx, ty + this.z * 0.55);
          ctx.fillStyle = '#ffe5a8';
          ctx.fillText('Плен', tx, ty + this.z * 0.55);
        }
        lossLabel(x, y - this.z * 0.45 - age * 12, e.loss, '#f1d7bf');
      }
      ctx.restore();
    }
    if (this.bursts.length || this.trails.length)
      this.fxFrame = requestAnimationFrame((t) => this.paintEffects(t));
  }
  overview() {
    const mini = document.getElementById('mini');
    if (!mini || mini.hidden) return;
    const a = mini.getContext('2d'),
      w = mini.width,
      h = mini.height,
      focus = this.s?.me?.home ?? startHex(1);
    // At continent scale, explored hexes remain legible even on a one-million-cell map.
    const span = this.overviewWorld ? SIZE : this.kingdomAtlas ? 24 : 64,
      cx = Number.isFinite(this.x) ? this.x / SQ : col(focus),
      cy = Number.isFinite(this.y) ? this.y / 1.5 : row(focus);
    const left = this.miniDrag?.left ?? Math.max(0, Math.min(SIZE - span, cx - span / 2)),
      top = this.miniDrag?.top ?? Math.max(0, Math.min(SIZE - span, cy - span / 2));
    a.fillStyle = this.kingdomAtlas ? '#a9bdab' : '#ded3b9';
    a.fillRect(0, 0, w, h);
    a.strokeStyle = '#a8a28e';
    a.lineWidth = 0.5;
    for (let i = 0; i < 8; i++) {
      a.beginPath();
      a.moveTo((i * w) / 8, 0);
      a.lineTo((i * w) / 8, h);
      a.moveTo(0, (i * h) / 8);
      a.lineTo(w, (i * h) / 8);
      a.stroke();
    }
    if (this.overviewWorld) {
      a.fillStyle = '#698b78';
      for (const n of Object.keys(this.s?.me?.atlas || {}))
        a.fillRect(((n % 64) * w) / 64, ((n >> 6) * h) / 64, w / 64 + 1, h / 64 + 1);
    }
    for (const t of this.data.values()) {
      if (this.kingdomAtlas && t.g === 'Fog') continue;
      a.fillStyle = t.v && t.owner ? houseInk(t.owner, this.s?.me?.seat) : colors[t.g] || '#789371';
      a.fillRect(
        ((col(t.k) - left) * w) / span,
        ((row(t.k) - top) * h) / span,
        w / span + 1,
        h / span + 1
      );
    }
    if (!this.overviewWorld) {
      for (const t of this.data.values()) {
        if (!(t.v ? t.c || t.village : t.remembered)) continue;
        const x = ((col(t.k) - left + .5) * w) / span, y = ((row(t.k) - top + .5) * h) / span;
        a.fillStyle = t.v ? '#ebd6a5' : '#c0d0d5';
        a.strokeStyle = '#293c43';
        a.fillRect(x - 2, y - 2, 4, 4);
        a.strokeRect(x - 2, y - 2, 4, 4);
      }
    }
    for (const c of this.s?.me?.cities || []) {
      a.fillStyle = '#f4c679';
      a.fillRect(((col(c.k) - left) * w) / span - 1, ((row(c.k) - top) * h) / span - 1, 4, 4);
    }
    if (!this.overviewWorld && this.s?.me) {
      // Draw hostile contacts last so a stack or nearby settlement cannot hide the warning.
      const marks = [...this.s.me.units, ...(this.s.contacts || [])];
      for (const side of ['own', 'peaceful', 'hostile']) {
        for (const u of marks) {
          if (troopSide(this.s.me, u.owner) !== side) continue;
          const x = ((col(u.k) - left + .5) * w) / span, y = ((row(u.k) - top + .5) * h) / span;
          a.beginPath();
          if (side === 'own') a.arc(x, y, 2.2, 0, Math.PI * 2);
          else {
            a.moveTo(x, y - 3.6); a.lineTo(x + 3.1, y + 2.4);
            if (side === 'peaceful') a.lineTo(x, y + 4);
            a.lineTo(x - 3.1, y + 2.4); a.closePath();
          }
          a.strokeStyle = '#192828'; a.lineWidth = 2; a.stroke();
          a.fillStyle = standards[side].rim; a.fill();
        }
      }
    }
    const vw = ((this.el.clientWidth / (this.z * 1.732)) * w) / span,
      vh = ((this.el.clientHeight / (this.z * 1.5 * (this.relief?.view().sin ?? 1))) * h) / span;
    a.strokeStyle = '#e8d8af';
    a.lineWidth = 1;
    a.strokeRect(((cx - left) * w) / span - vw / 2, ((cy - top) * h) / span - vh / 2, vw, vh);
    this.miniExtent = {left, top, span, cx, cy, halfWidth:vw*span/w/2, halfHeight:vh*span/h/2};
    if (!mini.onpointerdown) {
      const location = (e, extent) => {
        const box = mini.getBoundingClientRect();
        return [extent.left + (e.clientX-box.left)/box.width*extent.span,
          extent.top + (e.clientY-box.top)/box.height*extent.span];
      };
      const pan = (x,y) => {
        this.x = SQ*x;
        this.y = 1.5*y;
        this.clamp();
        this.focus = nearest(this.x,this.y);
        this.draw();
        this.shifted();
      };
      mini.onkeydown = e => {
        const delta = {ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
        if (!delta) return;
        e.preventDefault();
        const step = this.overviewWorld ? 16 : 1;
        pan(this.x/SQ + delta[0]*step,this.y/1.5 + delta[1]*step);
      };
      mini.onpointerdown = e => {
        if (e.button !== 0 || this.miniDrag) return;
        const extent = this.miniExtent, [x,y] = location(e,extent);
        const inside = Math.abs(x-extent.cx)<=extent.halfWidth && Math.abs(y-extent.cy)<=extent.halfHeight;
        this.miniDrag = {...extent, id:e.pointerId, startX:e.clientX, startY:e.clientY,
          offsetX:inside ? extent.cx-x : 0, offsetY:inside ? extent.cy-y : 0};
        mini.setPointerCapture(e.pointerId);
      };
      mini.onpointermove = e => {
        const drag = this.miniDrag;
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved && Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<3) return;
        drag.moved = true;
        const [x,y] = location(e,drag);
        pan(x+drag.offsetX,y+drag.offsetY);
      };
      mini.onpointerup = e => {
        const drag = this.miniDrag;
        if (drag?.id === e.pointerId && !drag.moved) pan(...location(e,drag));
      };
      mini.onlostpointercapture = e => {
        if (this.miniDrag?.id === e.pointerId) { this.miniDrag = null; this.draw(); }
      };
    }
  }
  paint() {
    const { el, a, z } = this,
      w = el.clientWidth,
      h = el.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !h) { setEnemyInView(false); return; }
    this.paintedWeather = this.weather;
    if (this.motionPlan) {
      const now = performance.now();
      watchFrameBudget(this.motionPlan, now, w <= 700 ? 33.3 : 16.7);
      this.motion = this.motionDisabled() ? undefined :
        motionFrame(this.motionPlan, now, this.data, this.s?.me?.units || []);
      if (this.motion) this.draw();
      else this.motionPlan = undefined;
    }
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    a.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.relief) {
      try {
        setEnemyInView(this.relief.draw(a));
        this.paintRoutes();
        this.overview();
        return;
      } catch (error) {
        this.fail3D(error);
      }
    }
    paintMist(a, w, h, z, this.x, this.y);
    const px = (x, y) => [
      (SQ * (x + (y % 2) * 0.5) - this.x) * z + w / 2,
      (1.5 * y - this.y) * z + h / 2
    ];
    const [minX, minY] = [
      Math.floor((this.x - w / 2 / z) / SQ) - 2,
      Math.floor((this.y - h / 2 / z) / 1.5) - 1
    ];
    this.banners = [];
    this.standards = [];
    this.figures = [];
    const flat = this.art.schematic;
    const labels = [],
      unitGlows = [],
      badges = new Path2D(),
      cooldowns = new Path2D(),
      objects = [],
      north = [],
      lands = [],
      borders = new Map(),
      habitat = new Map(),
      ambient = [];
    const self = this.s?.me?.seat;
    const eraFor = (owner) => this.s?.eras?.[owner] ?? this.s?.eras?.[self] ?? 0;
    const towns = new Map((this.s?.me?.cities || []).map((c) => [c.k, c]));
    const addFigure = (k, id, drawing) => {
      if (!drawing) return;
      unitGlows.push(drawing);
      this.figures.push({ k, lead: { id }, x: drawing.x, y: drawing.y, r: drawing.r * .85 });
    };
    const particles = (kind, x, y, seed, ink) => {
      if (this.motionPlan?.lightweight || x < 0 || y < 0 || x > w || y > h || z < 22) return;
      const period = (kind === 'breeze' ? 6 : 2.4) + (seed % 27) / 10;
      ambient.push({ kind, x, y, ink, phase: (seed % 991) / 991, period });
    };
    for (let y = Math.max(0, minY); y <= Math.min(SIZE - 1, minY + h / (z * 1.5) + 4); y++)
      for (let x = Math.max(0, minX); x <= Math.min(SIZE - 1, minX + w / (z * SQ) + 5); x++) {
        const k = tile(x, y),
          t = withoutMarchers(this.data.get(k), this.motion),
          g = this.preview ? ground(k, 337) : t?.g;
        if (!g) continue;
        const [sx, sy] = px(x, y),
          grain = hash(x, y, 1);
        lands.push({ x, y, k, t, g, sx, sy, grain });
        outline(a, sx, sy, z + 0.4);
        const base = g === 'Fog' ? '#c9c4a8' : this.kingdomAtlas && g === 'Ocean' ? '#8eb8bf'
          : this.kingdomAtlas && g === 'Coast' ? '#a4c6c7' : colors[g] || colors.Plains;
        a.fillStyle = this.solo && t?.v ? seasonalGround(g,base,this.weather,this.motion?.season) : base;
        a.fill();
      }
    if (this.kingdomAtlas && !flat) paintKingdomTerrain(a, lands, z);
    else this.art.landscape(a, lands, z, ...px(0, 0));
    for (const { x, y, k, t, g, sx, sy, grain } of lands) {
      outline(a, sx, sy, z);
      if (t?.v && t.owner) {
        a.save();
        a.globalAlpha = 0.105;
        a.fillStyle = houseInk(t.owner, self);
        a.fill();
        a.restore();
        collectFrontier(borders, this.data, t, x, y, sx, sy, z);
      }
      a.strokeStyle = this.kingdomAtlas ? '#46574659' : '#122d3b64';
      a.lineWidth = Math.max(0.55, z * 0.018);
      a.stroke();
      if (t?.objective) {
        outline(a, sx, sy, z * .86);
        a.strokeStyle = '#795e32';
        a.lineWidth = 2;
        a.stroke();
      }
      if (t?.v && t.overlay) {
        a.save();
        a.fillStyle = t.overlay;
        a.globalAlpha = .25;
        a.fill();
        a.restore();
      }
      const water = g === 'Coast' || g === 'Ocean';
      if (t?.v && !this.preview && !this.kingdomAtlas) paintVeil(a, sx, sy, z);
      if (water || t?.river) {
        const links = [];
        for (let i = 0; i < 6; i++) {
          const key = edgeNeighbour(x, y, i);
          const other = this.data.get(key);
          const terrain = this.preview && key >= 0 ? ground(key, 337) : other?.g;
          if (!terrain) continue;
          const wet = terrain === 'Coast' || terrain === 'Ocean';
          if (water && !wet) paintShore(a, sx, sy, z, i, grain);
          if (t?.river && (wet || other?.river)) links.push(px(col(key), row(key)));
        }
        if (t?.river) paintRiver(a, sx, sy, z, links, grain);
      }
      const displayTile =
        t || (this.preview && freeTown(k) ? { k, v: true, c: { owner: 0, name: 'Бирка' } } : null);
      const site = displayTile?.v ? (displayTile.c || displayTile.camp || displayTile.village) : displayTile?.remembered;
      if (t?.north && t.v) north.push({ t, sx, sy });
      const symbol = displayTile && (displayTile.marker || groundSymbol(displayTile, site) ||
        (t?.north && northPiece(t)?.symbol) ||
        (flat && displayTile.v && displayTile.ford && !site ? ['sites', 'Ford'] : null));
      const fieldMark = symbol && (symbol[0] === 'resources' || symbol[0] === 'improvements');
      const base = fieldMark ? null : baseForPiece(site ? ['sites'] : symbol);
      if (base !== null) {
        const r = z * .97;
        this.art.cell(a, 'piece-bases', base, sx - SQ * r / 2, sy - r, SQ * r, 2 * r, 0);
      }
      const clearGround = t?.v && !site && !symbol && !t.units?.length;
      if (!this.motionPlan?.lightweight && z >= 22 && clearGround && !this.preview && !t.raider && !t.work?.road)
        habitat.set(k, { k, sx, sy, g, grain });
      if (t?.v && t.work?.road) {
        const road = new Path2D();
        let links = 0;
        for (let i = 0; i < 6; i++) {
          const key = edgeNeighbour(x, y, i),
            other = this.data.get(key);
          if (!other?.v || !(other.work?.road || other.c)) continue;
          const [dx, dy] = px(col(key), row(key));
          road.moveTo(sx, sy);
          road.lineTo((sx + dx) / 2, (sy + dy) / 2);
          links++;
        }
        if (!links) {
          road.moveTo(sx - z * 0.51, sy + z * 0.14);
          road.lineTo(sx + z * 0.51, sy - z * 0.14);
        }
        a.strokeStyle = '#473e37';
        a.lineWidth = Math.max(2, z * 0.096);
        a.stroke(road);
        a.lineWidth = Math.max(1, z * 0.045);
        a.strokeStyle = '#debd8b';
        if (t.work.road === 'Railroad') a.setLineDash([2, 2]);
        a.stroke(road);
        a.setLineDash([]);
      }
      if (t?.v && (g === 'Coast' || g === 'Ocean') && grain % 3 === 0)
        particles('water', sx - z * 0.16, sy + z * 0.27, grain);
      if (clearGround && (g === 'Plains' || g === 'Grassland') && grain % 17 === 0)
        particles('breeze', sx + z * 0.05, sy + z * 0.19, grain);
      if (displayTile) objects.push({ t: displayTile, sx, sy, grain, symbol });
    }
    paintFrontier(a, borders, self, z);
    for (const { t, sx, sy, grain, symbol } of objects) {
      this.art.era = eraFor(t.owner);
      const reveal = this.motion?.builds.get(t.k);
      if (reveal != null) paintCompletion(a, sx, sy, z, reveal,1,!!t.mini);
      if(t.mini)paintTown(a,t.mini,sx-(t.units?.length?.37:0)*z,sy,z*(t.units?.length?1.15:1.76));
      else if (symbol) {
        if (reveal != null && t.work?.improvement) { a.save(); a.globalAlpha = reveal; }
        const [group, name] = symbol;
        const shared = t.v && (t.units?.length || t.raider);
        if (group === 'resources' || group === 'improvements') {
          if (!shared || z >= 26) {
            const work = z >= 26 && t.v && group === 'resources' && t.work?.improvement;
            const r = z * (shared ? .23 : work ? .31 : .40);
            const x = sx - z * (shared ? .44 : work ? .35 : 0);
            const y = sy - z * (shared && work ? .32 : .10);
            if (this.kingdomAtlas && !flat) this.art.token(a, group, name, x, y, r * 1.1, '#38291c', '◆');
            else this.art.plotMark(a, group, name, x, y, r);
            if (work) {
              const workX = shared ? x : sx + z * .35;
              const workY = shared ? sy + z * .19 : y;
              this.art.plotMark(a, 'improvements', work, workX, workY, r);
            }
            if (t.v && group === 'resources' && R.resources[name]?.resourceType !== 'Bonus')
              particles('gleam', x + r * .44, y - r * .55, grain);
          }
        } else {
          const r = z * (flat ? .47 : .65);
          this.art.token(a, group, name, shared ? sx - z * .40 : sx, sy - z * .06, r, '#38291c', '◆');
        }
      }
      if (reveal != null && t.work?.improvement && symbol&&!t.mini) a.restore();
      if (!t.v) {
        if (t.remembered) {
          const village = t.remembered.kind === 'village';
          const mark = village ? 'Hamlet at a silver mine' : citySymbol(false, false);
          this.art.token(a, 'sites', mark, sx, sy - z * .12, z * .70, '#a3b6b9', village ? '⚒' : '♜', 0);
          labels.push([t.remembered.name, sx, sy + z * .46, t.k, null, true]);
        }
        outline(a, sx, sy, z);
        a.fillStyle = t.g === 'Fog' ? '#837e641c' : '#77776f72';
        a.fill();
      }
      if (t.rememberedOnly) {
        outline(a, sx, sy, z);
        a.fillStyle = '#766f593b';
        a.fill();
      }
      if (this.exits?.includes(t.k)) {
        outline(a, sx, sy, z - 3);
        a.fillStyle = '#71d2bd33';
        a.fill();
        a.strokeStyle = '#a2efdc';
        a.lineWidth = 3;
        a.stroke();
      }
    }
    const moving = this.motion?.moving;
    const centerOf = m => [(m.x * SQ - this.x) * z + w/2, (m.z * SQ - this.y) * z + h/2];
    if (moving?.size) {
      paintRemaining(a, moving, k => px(col(k), row(k)), centerOf, this.unit);
      for (const m of moving.values()) {
        const [sx,sy] = centerOf(m);
        if (sx < -2*z || sy < -2*z || sx > w+2*z || sy > h+2*z) continue;
        objects.push({t:{k:m.unit.k, units:[m.unit], v:true}, sx, sy, moving:m});
      }
    }
    if (this.focus >= 0 && !this.preview && !this.cityLand && !moving?.has(this.unit)) {
      const [x, y] = px(col(this.focus), row(this.focus));
      paintSelection(a, x, y, z);
    }
    for (const { from, to, ranged } of this.s?.engagements || []) {
      if (!this.data.get(from)?.v || !this.data.get(to)?.v) continue;
      const [x, y] = px(col(from), row(from)),
        [tx, ty] = px(col(to), row(to));
      a.save();
      a.beginPath();
      a.moveTo(x, y);
      a.lineTo(tx, ty);
      a.setLineDash([4, 4]);
      a.strokeStyle = '#694638';
      a.lineWidth = 2;
      a.stroke();
      a.textAlign = 'center';
      a.textBaseline = 'middle';
      a.font = 'bold ' + Math.max(11, z * 0.27) + 'px system-ui';
      a.lineWidth = 3;
      a.strokeStyle = '#51372c';
      a.fillStyle = '#fff2d0';
      const mark = ranged ? '➶' : '⚔';
      a.strokeText(mark, (x + tx) / 2, (y + ty) / 2);
      a.fillText(mark, (x + tx) / 2, (y + ty) / 2);
      a.restore();
    }
    let enemyVisible = false;
    for (const { t, sx, sy, grain, symbol, moving:m } of objects) {
      this.art.era = eraFor(t.c?.owner ?? t.owner);
      if (!t.v) continue;
      const c = t.c,
        town = towns.get(t.k);
      const picked = t.k === this.focus ? this.observed ?? this.unit : this.unit;
      const groups = this.s?.me ? troopGroups(t, this.s.me, picked).map((group) =>
        group.count === 1 && Number.isInteger(group.lead.people) ? { ...group, count: group.lead.people } : group
      ) : [];
      const u =
        t.units?.find((v) => v.id === picked) ||
        t.units?.find((v) => !R.units[v.type]?.unitType.includes('Civilian')) ||
        t.units?.[0];
      const ink = houseInk(c?.owner ?? u?.owner ?? t.owner, self);
      const settled = c || t.village || t.camp;
      const shared = settled || ((u || t.raider) && symbol && z >= 26);
      const companion = u && t.units.find(v => v.id !== u.id);
      const paired = companion && (flat || (t.units.length === 2 &&
        [u.type, companion.type].some(type => ['Settler', 'Worker', 'Caravan'].includes(type))));
      const occupied = u || t.raider;
      let r = Math.max(8, z * (settled ? .46 : shared ? .53 : .67));
      let siteX = sx - (occupied ? z * .33 : 0), siteY = sy - z * .12;
      let siteRadius = z * (occupied ? .44 : .70);
      let labelY = sy + z * .46;
      if (flat) {
        r = Math.max(9, z * (shared || paired ? .50 : .65));
        siteX = sx - (occupied ? z * .35 : 0);
        siteY = sy - z * (paired ? .25 : .12);
        siteRadius = z * (occupied ? .41 : .57);
        if (occupied) labelY = sy + Math.max(13, z * .56);
      }
      if (c) {
        const capital = town?.capital || town?.buildings?.includes('Palace');
        const townCentre = flat && c.owner && !c.siege && !capital;
        if(t.mini){ /* Painted in the site layer. */ }else if (this.kingdomAtlas && !flat) {
          const sprite = settlementSprite(c.owner === self ? 'self' : 'rival', !capital, !!c.siege || capital);
          const scale = siteRadius * 3.8 / sprite.width;
          a.drawImage(sprite, siteX - sprite.width * scale / 2, siteY - sprite.height * scale * .75,
            sprite.width * scale, sprite.height * scale);
        } else {
          this.art.token(a, townCentre ? 'improvements' : 'sites',
            townCentre ? 'City center' : citySymbol(c.siege, capital), siteX, siteY, siteRadius, ink, '♜');
        }
        if (c.owner) {
          particles('pennant', sx - z * 0.42, sy - z * 0.43, grain, houseInk(c.owner, self));
          particles('hearth', sx - z * 0.09, sy - z * 0.49, grain);
        }
        if (c.siege) {
          const fraction = Math.min(
            1,
            Math.max(0, (this.s.season.now - c.siege.start) / (c.siege.ready - c.siege.start))
          );
          a.lineWidth = 4;
          a.strokeStyle = '#442c35';
          a.beginPath();
          a.arc(sx, sy - z * 0.12, z * 0.75, 0, 2 * Math.PI);
          a.stroke();
          a.strokeStyle = '#ffb478';
          a.beginPath();
          a.arc(sx, sy - z * 0.12, z * 0.75, -Math.PI / 2, -Math.PI / 2 + fraction * 2 * Math.PI);
          a.stroke();
        }
        labels.push([(c.siege ? '⚔ ' : '') + c.name, sx, labelY, t.k, c.pop]);
      }
      if (!c && (t.village || t.camp)) {
        const site = t.village ? 'Hamlet at a silver mine' : 'Raiders camp with a bonfire';
        this.art.token(
          a,
          'sites',
          site,
          flat ? siteX : sx,
          flat ? siteY : sy,
          flat ? siteRadius : z * .68,
          t.village ? '#c9b392' : '#eb9375',
          t.village ? '⚒' : '⚐'
        );
        particles('hearth', sx + z * 0.12, sy - z * 0.32, grain);
      }
      if (groups.some(g => g.side === 'hostile')) {
        if (sx >= 0 && sx < w && sy >= 0 && sy < h) enemyVisible = true;
        // Short split brackets mark the dangerous land without covering its figure or the border.
        const danger = new Path2D();
        for (const dir of [-1, 1]) {
          danger.moveTo(sx + dir * z * .68, sy - z * .24);
          danger.lineTo(sx + dir * z * .75, sy - z * .12);
          danger.lineTo(sx + dir * z * .75, sy + z * .13);
        }
        a.save();
        a.lineJoin = a.lineCap = 'round';
        a.strokeStyle = '#572c34'; a.lineWidth = Math.max(3, z * .095); a.stroke(danger);
        a.strokeStyle = '#ff927c'; a.lineWidth = Math.max(1.7, z * .047); a.stroke(danger);
        a.restore();
      }
      if (t.raider) {
        let dx = settled || u ? -.32 : shared ? .34 : 0;
        let dy = settled || u ? -.32 : 0;
        if (flat) {
          dx = u ? -.38 : shared ? .38 : 0;
          dy = u && settled ? .17 : 0;
        }
        addFigure(t.k, t.raiderId ?? 'band', this.art.token(
          a,
          'sites',
          'Raider warband',
          sx + z * dx,
          sy + z * dy,
          Math.max(8, z * (settled || u ? 0.4 : 0.59)),
          standards.hostile.rim,
          '⚔'
        ));
      }
      if (u) {
        let x = shared ? sx + z * .38 : flat && paired ? sx - z * .24 : sx,
          y = flat ? sy : settled ? sy - z * .30 : sy;
        if (m) {
          const offset = k => {
            const cell = this.data.get(k);
            return cell?.c || (z >= 26 && (cell?.work?.improvement || cell?.n || cell?.marker)) ? 1 : 0;
          };
          const share = offset(m.from) * (1-m.progress) + offset(m.to) * m.progress;
          x += z * .38 * share;
          if (!flat) y -= z * .30 * (Number(!!this.data.get(m.from)?.c) * (1-m.progress) +
            Number(!!this.data.get(m.to)?.c) * m.progress);
          r *= 1 - .28 * share;
          a.save();
          a.fillStyle = '#152f3944';
          a.beginPath();
          a.ellipse(x, y+r*.53, r*.75, r*.24, 0, 0, 2*Math.PI);
          a.fill();
          a.restore();
        }
        const standard = standards[troopSide(this.s.me, u.owner)];
        const drawn = this.kingdomAtlas && !flat ? paintKingdomCompany(a, x, y, r * 1.35,
          standard.field, u.naval, u.people) : this.art.token(
          a,
          'units',
          u.type,
          x,
          y,
          r,
          standard.rim,
          unitMark(u.type),
          eraFor(u.owner)
        );
        addFigure(t.k, u.id, drawn);
        if (u.id === picked) {
          const radius = Math.max(8, r + 2), arm = radius * .43;
          const corners = new Path2D();
          for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
            const cx = x + dx * radius, cy = y + dy * radius;
            corners.moveTo(cx - dx * arm, cy);
            corners.lineTo(cx, cy);
            corners.lineTo(cx, cy - dy * arm);
          }
          a.save();
          a.lineJoin = 'round';
          a.strokeStyle = '#18302f'; a.lineWidth = 4; a.stroke(corners);
          a.strokeStyle = '#ffedb1'; a.lineWidth = 2; a.stroke(corners);
          a.restore();
        }
        if (u.reloadUntil) {
          const fraction = (this.s.season.now - u.reloadStart) / (u.reloadUntil - u.reloadStart);
          const arc = new Path2D();
          a.strokeStyle = '#ffb478';
          a.lineWidth = 3;
          arc.arc(
            x,
            y,
            r + 3,
            -Math.PI / 2,
            -Math.PI / 2 + Math.max(0, Math.min(1, fraction)) * 2 * Math.PI
          );
          a.stroke(arc);
          cooldowns.addPath(arc);
        }
        if (u.hp < 100) {
          badges.rect(x - r, y + r + 2, 2 * r, 3);
          a.fillStyle = '#532e33';
          a.fillRect(x - r, y + r + 2, 2 * r, 3);
          a.fillStyle = '#b1d6bb';
          a.fillRect(x - r, y + r + 2, (2 * r * u.hp) / 100, 3);
        }
        if (paired) {
          const secondX = flat ? sx + z * (shared ? -.27 : .45) : shared ? x - r * .26 : x + r * .83;
          const secondY = flat ? sy + z * (shared ? .19 : .07) : shared ? y + r * 1.08 : y - r * .70;
          addFigure(t.k, companion.id, this.art.token(
            a,
            'units',
            companion.type,
            secondX,
            secondY,
            Math.max(6, r * 0.67),
            standards[troopSide(this.s.me, companion.owner)].rim,
            unitMark(companion.type),
            eraFor(companion.owner)
          ));
        }
        if (this.kingdomAtlas && u.id === picked && !c)
          labels.push([u.name || u.label, x, y + z * .66, t.k, undefined, false, 'company', u.id]);
      }
      if (groups.length && (!this.kingdomAtlas || flat || t.units?.length > 1 || groups[0].side === 'hostile')) {
        const weight = g => g.count > 1 ? 1.77 : g.side === 'hostile' ? 1.38 : 1.13;
        const space = SQ * z - 2 * groups.length;
        const height = Math.min(Math.max(14, Math.min(21, z * .42)), space / groups.reduce((n, g) => n + weight(g), 0));
        const widths = groups.map(g => height * weight(g));
        const total = widths.reduce((sum, width) => sum + width, 0) + (groups.length - 1) * 2;
        let left = sx - total / 2;
        for (const [i, g] of groups.entries()) {
          this.standards.push({ ...g, k: t.k, x: left + widths[i] / 2, y: sy - z * .70,
            w: widths[i], h: height, selected: g.lead.id === picked });
          left += widths[i] + 2;
        }
      }
      if (t.ford && !t.c) labels.push(['Переправа', sx, labelY, t.k]);
      if (t.bridge && !t.c) labels.push(['Мост', sx, labelY, t.k]);
      if (t.outpost && !t.c && !occupied && z >= 26) labels.push([t.outpost, sx, labelY, t.k]);
      if (this.dutyGoal === t.k) labels.push(['Пост отряда', sx, sy - z * 0.62, t.k]);
      if (t.village) labels.push(['Рудничный посёлок', sx, labelY, t.k]);
    }
    const style = this.kingdomAtlas ? getComputedStyle(document.documentElement) : null;
    const bannerTone = style?.getPropertyValue('--asgard-cosmetic-banners').trim();
    const cityTone = style?.getPropertyValue('--asgard-cosmetic-settlements').trim();
    for (const [name, x, y, k, pop, remembered, labelKind, id] of labels) {
      const fontSize = Math.max(11, z * 0.28);
      a.font = '600 ' + fontSize + 'px system-ui';
      a.textAlign = 'center';
      a.textBaseline = 'middle';
      const label = (pop && !this.kingdomAtlas ? pop + '  ' : '') + name,
        size = a.measureText(label).width + 15, height = Math.ceil(fontSize * 1.4) + 3;
      this.banners.push({ k, x, y, w: size, h: height, city: !!this.data.get(k)?.c && towns.has(k), id });
      badges.rect(x - size / 2 - 1, y - height / 2 - 1, size + 2, height + 2);
      a.save();
      if (this.kingdomAtlas) {
        a.beginPath();
        a.roundRect(x - size / 2, y - height / 2, size, height, 4);
        const plot = this.data.get(k);
        const ownCompany = labelKind === 'company' && plot?.units?.some((unit) => unit.id === id && unit.owner === self);
        const ownTown = !labelKind && plot?.c?.owner === self;
        a.fillStyle = labelKind === 'company' ? ownCompany && bannerTone || '#284e4b' : remembered ? '#d9d4b8' : '#f3e7c9';
        a.fill();
        a.strokeStyle = ownTown && cityTone || '#7d79628c';
        a.lineWidth = ownTown && cityTone ? 2 : 1;
        a.stroke();
      } else {
        a.strokeStyle = remembered ? '#e5ddc8' : '#fff4db';
        a.lineWidth = 3;
        a.lineJoin = 'round';
        a.strokeText(label, x, y);
      }
      a.restore();
      a.fillStyle = labelKind === 'company' ? '#fff2ce' : remembered ? '#374b4c' : '#213e44';
      a.fillText(label, x, y);
    }
    a.textBaseline = 'alphabetic';
    if (!this.preview && this.showPlotYields !== false) {
      a.save();
      for (const { t, sx, sy } of objects) {
        if (!t.v || (!this.yields && (!t.n || z < 26))) continue;
        const all = plotYields(t, this.s.me.tech);
        const bonus = addStats(addStats({ ...all.deposit }, all.extraction), t.resourceModifiers);
        const values = this.yields ? all.total : bonus;
        const marks = this.yieldMarks.filter(({ stat }) => values[stat]);
        if (!marks.length) continue;
        let cy = sy + z * (t.c || t.village ? 0.82 : 0.62);
        const size = Math.max(9, Math.min(13, z * 0.245));
        a.font = '700 ' + size + 'px system-ui';
        a.textBaseline = 'middle';
        a.textAlign = 'left';
        const labels = marks.map(
          ({ stat }) => (!this.yields && values[stat] > 0 ? '+' : '') + values[stat]
        );
        const widths = labels.map((v) => a.measureText(v).width + size + 1);
        const width = widths.reduce((sum, v) => sum + v, 0) + 4 * (marks.length - 1);
        // Shift a yield pip clear of town names, especially on the narrow map.
        for (const banner of this.banners) {
          if (
            Math.abs(sx - banner.x) < (width + banner.w) / 2 + 3 &&
            Math.abs(cy - banner.y) < banner.h / 2 + size * 0.65
          ) {
            cy = banner.y + banner.h / 2 + 2 + size * 0.65;
          }
        }
        let left = sx - width / 2;
        const yieldBadge = new Path2D();
        yieldBadge.roundRect(left - 3, cy - size * 0.65, width + 6, size * 1.3, 3);
        badges.addPath(yieldBadge);
        a.fillStyle = '#172427ed';
        a.fill(yieldBadge);
        for (let i = 0; i < marks.length; i++) {
          a.fillStyle = marks[i].ink;
          a.save();
          a.translate(left, cy - size / 2);
          a.scale(size / 11, size / 11);
          a.fill(marks[i].mark, 'evenodd');
          a.restore();
          a.fillText(labels[i], left + size + 1, cy);
          left += widths[i] + 4;
        }
      }
      a.restore();
    }
    for (const k of new Set((this.s?.me?.units || []).filter(u => u.hold || u.orderIssue || u.trip?.paused).map(u => u.k))) {
      if (!this.data.get(k)?.v) continue;
      const [sx, sy] = px(col(k), row(k)), x = sx - z * .53, y = sy - z * .45;
      if (x < -10 || y < -10 || x > w + 10 || y > h + 10) continue;
      a.save();
      const alert = new Path2D();
      alert.arc(x, y, 8, 0, Math.PI * 2);
      badges.addPath(alert);
      a.fillStyle = '#803527'; a.fill(alert);
      a.strokeStyle = '#ffdc8b'; a.lineWidth = 1.5; a.stroke(alert);
      a.fillStyle = '#fff2d1'; a.font = 'bold 13px system-ui'; a.textAlign = 'center'; a.textBaseline = 'middle';
      a.fillText('!', x, y);
      a.restore();
    }
    for (const [index, k] of (this.suggestions || []).entries()) {
      const [x, y] = px(col(k), row(k));
      a.save();
      const suggestionBadge = new Path2D();
      suggestionBadge.arc(x, y - z * 0.42, 10, 0, 2 * Math.PI);
      badges.addPath(suggestionBadge);
      a.fillStyle = '#193e42';
      a.fill(suggestionBadge);
      a.strokeStyle = '#b2f0dc';
      a.lineWidth = 2;
      a.stroke(suggestionBadge);
      a.font = 'bold 13px system-ui';
      a.fillStyle = '#f6fff5';
      a.textAlign = 'center';
      a.textBaseline = 'middle';
      a.fillText(String(index + 1), x, y - z * 0.42);
      a.restore();
    }
    if (this.cityLand) {
      const {city, plot} = this.cityLand;
      a.save();
      for (const k of [...city.land, ...city.buy]) {
        const [x,y] = px(col(k), row(k));
        if (x < -z || x > w + z || y < -z || y > h + z) continue;
        const outside = !city.land.includes(k);
        outline(a, x, y, z - 2);
        a.strokeStyle = outside ? '#816549' : '#275b58';
        a.lineWidth = k === plot ? 3 : 1.5;
        a.setLineDash(outside ? [3,4] : []);
        a.stroke();
        if (k === plot) paintSelection(a, x, y, z * .91);
        a.setLineDash([]);
        if (!city.worked.includes(k) && !city.locks.includes(k)) continue;
        const markY = y + z * .27;
        a.beginPath();
        if (city.locks.includes(k)) {
          a.moveTo(x,markY-5); a.lineTo(x+5,markY); a.lineTo(x,markY+5); a.lineTo(x-5,markY); a.closePath();
        } else a.arc(x,markY,4,0,Math.PI*2);
        a.fillStyle = '#224d4e'; a.fill(); a.strokeStyle = '#fff3d4'; a.lineWidth = 1.3; a.stroke();
      }
      a.restore();
    }
    for (const badge of this.standards) drawStandard(a, badge, badges);
    drawNorthInk(a, this, north, SQ * z);
    if (this.glow) paintUnitGlows(this.glow, el, dpr, unitGlows, badges, cooldowns);
    setEnemyInView(enemyVisible);
    this.atmosphere.update(ambient, z, habitat);
    this.paintRoutes();
    this.overview();
  }
}
