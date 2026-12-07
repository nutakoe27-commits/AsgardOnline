// Decorations use the client's clock and only the terrain currently in sight.
import { col, edgeNeighbour, hash, row } from './league-map.mjs';

const water = (g) => g === 'Coast' || g === 'Ocean';
const tau = 2 * Math.PI;
const scenes = [
  { kind: 'flock', first: 1.2, period: 21, duration: 6 },
  { kind: 'leaves', first: 3.8, period: 14, duration: 3.8 },
  { kind: 'fish', first: 7, period: 17, duration: 2.5 }
];

function flightPath(habitat, k, seed) {
  for (let offset = 0; offset < 3; offset++) {
    const direction = ((seed % 6) + offset) % 6;
    const from = edgeNeighbour(col(k), row(k), direction);
    const to = edgeNeighbour(col(k), row(k), (direction + 3) % 6);
    if (habitat.has(from) && habitat.has(to)) return { from, to };
  }
  return null;
}

export function chooseWildlifeSite(kind, cycle, habitat, width, height) {
  let best = null,
    bestScore = Infinity;
  for (const { k, sx, sy, g, grain } of habitat.values()) {
    if (sx < 0 || sx > width || sy < 0 || sy > height) continue;
    if ((kind === 'fish' && !water(g)) || (kind === 'leaves' && g !== 'Forest')) continue;
    const seed = hash(k, cycle, grain);
    // Favour the open part of the map between the top bar and the command panel.
    const score = (sx / width - 0.5) ** 2 + 2 * (sy / height - 0.42) ** 2 + (0.22 * seed) / 2 ** 32;
    if (score >= bestScore) continue;
    const path = kind === 'flock' ? flightPath(habitat, k, seed) : null;
    if (kind === 'flock' && !path) continue;
    best = { k, seed, path };
    bestScore = score;
  }
  return best;
}

function drawFlock(ctx, t, z, site, habitat) {
  const from = habitat.get(site.path.from),
    to = habitat.get(site.path.to);
  if (!from || !to) return;
  const colony = habitat.get(site.k);
  const gull = water(colony.g);
  const dx = to.sx - from.sx,
    dy = to.sy - from.sy;
  const arc = Math.sin(t * Math.PI) * 0.17 * z;
  ctx.translate(from.sx + dx * t, from.sy + dy * t - arc);
  ctx.rotate(Math.atan2(dy - Math.cos(t * Math.PI) * 0.17 * Math.PI * z, dx));
  ctx.scale(z, z);
  for (let i = 0; i < 3; i++) {
    ctx.save();
    if (i) ctx.translate(i === 1 ? -0.48 : -0.63, i === 1 ? -0.35 : 0.34);
    const phase = tau * (t * 8 + i * 0.29 + (site.seed % 7) / 7);
    const glide = Math.max(0, Math.sin(t * 9 + i * 0.5));
    const span = 0.19 + 0.085 * (glide + (1 - glide) * Math.sin(phase));
    const sweep = 0.09 + 0.04 * Math.cos(phase) * (1 - glide);
    ctx.beginPath();
    ctx.moveTo(0.16, 0); // beak, shoulder, outer flight feathers, tail
    ctx.lineTo(0.075, -0.035);
    ctx.quadraticCurveTo(0.04, -0.09, -0.11, -span);
    ctx.lineTo(-sweep, -span * 0.54);
    ctx.lineTo(-0.135, -span * 0.64);
    ctx.quadraticCurveTo(-0.08, -0.055, -0.055, -0.025);
    ctx.lineTo(-0.17, -0.036);
    ctx.lineTo(-0.14, 0.04);
    ctx.lineTo(-0.048, 0.025);
    ctx.quadraticCurveTo(-0.09, 0.085, -0.135, span * 0.64);
    ctx.lineTo(-sweep, span * 0.54);
    ctx.lineTo(-0.11, span);
    ctx.quadraticCurveTo(0.03, 0.105, 0.07, 0.028);
    ctx.closePath();
    ctx.strokeStyle = gull ? '#324959' : '#b4c0ad';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.025;
    ctx.stroke();
    ctx.fillStyle = gull ? '#f5eee1' : '#253039';
    ctx.fill();
    ctx.restore();
  }
}

function drawLeaves(ctx, t, seed) {
  for (let i = 0; i < 4; i++) {
    const phase = (i + (seed % 13)) * 2.4;
    const x = -0.43 + 0.77 * t + 0.1 * Math.sin(phase + t * 6);
    const y = -0.37 + 0.58 * t + 0.12 * Math.cos(phase + t * 8);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(phase + t * 7);
    ctx.scale(0.56 + 0.44 * Math.cos(phase + t * 9), 1);
    ctx.beginPath();
    ctx.moveTo(0, -0.073);
    ctx.quadraticCurveTo(0.1, 0.015, 0, 0.08);
    ctx.quadraticCurveTo(-0.076, -0.009, 0, -0.073);
    ctx.fillStyle = ['#ffd47d', '#d79848', '#d7d778', '#edb662'][i];
    ctx.fill();
    ctx.restore();
  }
}

function drawFish(ctx, t, seed) {
  if (seed % 2) ctx.scale(-1, 1);
  // The take-off ring expands from the first splash. The landing starts its own ring.
  for (const [at, x] of [
    [0, -0.36],
    [0.65, 0.33]
  ]) {
    if (t <= at) continue;
    const age = (t - at) / (1 - at);
    ctx.beginPath();
    ctx.ellipse(x, 0.12, 0.05 + 0.3 * age, 0.025 + 0.1 * age, -0.1, 0, tau);
    ctx.strokeStyle = 'rgba(217,246,240,' + (1 - age) * 0.8 + ')';
    ctx.lineWidth = 0.025;
    ctx.stroke();
  }
  if (t <= 0.15 || t >= 0.65) return;
  const jump = (t - 0.15) / 0.5;
  ctx.translate(-0.36 + 0.69 * jump, 0.1 - 0.33 * Math.sin(Math.PI * jump));
  ctx.rotate(Math.atan2(-Math.PI * 0.33 * Math.cos(Math.PI * jump), 0.69));
  ctx.beginPath();
  ctx.moveTo(0.19, 0);
  ctx.quadraticCurveTo(0.06, -0.13, -0.09, -0.018);
  ctx.lineTo(-0.19, -0.08);
  ctx.lineTo(-0.17, 0.08);
  ctx.lineTo(-0.085, 0.021);
  ctx.quadraticCurveTo(0.07, 0.095, 0.19, 0);
  ctx.fillStyle = '#d7eadf';
  ctx.fill();
  ctx.lineWidth = 0.022;
  ctx.strokeStyle = '#33576a';
  ctx.stroke();
}

export class Wildlife {
  constructor() {
    this.events = scenes.map((scene) => ({ ...scene, cycle: -1, site: null }));
    this.start = null;
  }
  draw(ctx, now, habitat, z, clip) {
    this.start ??= now;
    for (const event of this.events) {
      const elapsed = now - this.start - event.first;
      if (elapsed < 0) continue;
      const cycle = Math.floor(elapsed / event.period);
      const t = (elapsed % event.period) / event.duration;
      if (t >= 1) continue;
      if (cycle !== event.cycle) {
        event.site = chooseWildlifeSite(
          event.kind,
          cycle,
          habitat,
          ctx.canvas.clientWidth,
          ctx.canvas.clientHeight
        );
        event.cycle = cycle;
      }
      const site = event.site;
      const cell = site && habitat.get(site.k);
      if (!cell) continue;
      ctx.save();
      ctx.clip(clip);
      ctx.globalAlpha = Math.min(1, t * 8, (1 - t) * 8);
      if (event.kind === 'flock') {
        drawFlock(ctx, t, z, site, habitat);
      } else {
        ctx.translate(cell.sx, cell.sy);
        ctx.scale(z, z);
        if (event.kind === 'leaves') drawLeaves(ctx, t, site.seed);
        else drawFish(ctx, t, site.seed);
      }
      ctx.restore();
    }
  }
}
