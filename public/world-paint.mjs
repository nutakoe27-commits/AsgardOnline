import { artCell, landSlot, sheetRows, sheetColumns, unitStandards } from './map-art.mjs';
import { tile, hash } from './league-map.mjs';

const root3 = Math.sqrt(3);
const corners = Array.from({ length: 6 }, (_, i) => {
  const angle = (i / 3 - 0.5) * Math.PI;
  return [Math.cos(angle), Math.sin(angle)];
});
export function edgeNeighbour(x, y, i) {
  const stagger = y & 1;
  return tile(x + [stagger, 1, stagger, stagger - 1, -1, stagger - 1][i], y + [-1, 0, 1, 1, 0, -1][i]);
}
export function houseInk(owner, self) {
  if (!owner) return '#c9ba99';
  if (owner === self) return '#55f4d0';
  // Keep the sea-green home colour distinct from surrounding standards.
  const hue = (Math.imul(owner, 137) >>> 0) % 235;
  return 'hsl(' + ((hue + 222) % 360) + ' 86% 68%)';
}
function hex(ctx, x, y, r) {
  ctx.beginPath();
  corners.forEach(([dx, dy], i) =>
    i ? ctx.lineTo(x + dx * r, y + dy * r) : ctx.moveTo(x + dx * r, y + dy * r)
  );
  ctx.closePath();
}
export function collectFrontier(paths, data, t, x, y, sx, sy, z) {
  if (!t?.v || !t.owner) return;
  let path = paths.get(t.owner);
  if (!path) paths.set(t.owner, (path = new Path2D()));
  for (let i = 0; i < 6; i++) {
    const next = data.get(edgeNeighbour(x, y, i));
    if (next?.v && next.owner === t.owner) continue;
    const r = z - (next?.v && next.owner ? 1.65 : 0.45);
    const [dx, dy] = corners[i],
      [ex, ey] = corners[(i + 1) % 6];
    path.moveTo(sx + dx * r, sy + dy * r);
    path.lineTo(sx + ex * r, sy + ey * r);
  }
}
export function paintFrontier(ctx, paths, self, z) {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [owner, path] of paths) {
    const colour = houseInk(owner, self);
    for (const [width, ink, alpha] of [
      [0.22, colour, 0.18],
      [0.115, '#0e2429', 0.85],
      [0.073, colour, 1],
      [0.018, '#fffae5', 0.7]
    ]) {
      ctx.lineWidth = Math.max(0.8, Math.min(12, width * z));
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ink;
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

export function reliefFor(t) {
  if (t?.v && (t.c || t.village || t.camp || t.ruin || t.work?.improvement)) return 'stone';
  return t?.n ? 'deposit' : t?.landmark ? 'landmark' : null;
}
// Three short front faces keep the top inside its original, clickable hex.
export function raisedPlot(ctx, x, y, z, kind, ownerInk) {
  const r = z * 0.87,
    depth = Math.max(2, Math.min(7, z * 0.12)),
    top = y - depth * 0.52;
  ctx.save();
  hex(ctx, x + 1, top + depth + 1, r);
  ctx.fillStyle = '#16232796';
  ctx.fill();
  for (const [i, shade] of [
    [1, '#273334'],
    [2, '#202c2d'],
    [3, '#36423d'],
    [4, '#435049']
  ]) {
    const a = corners[i],
      b = corners[(i + 1) % 6];
    ctx.beginPath();
    ctx.moveTo(x + r * a[0], top + r * a[1]);
    ctx.lineTo(x + r * b[0], top + r * b[1]);
    ctx.lineTo(x + r * b[0], top + r * b[1] + depth);
    ctx.lineTo(x + r * a[0], top + r * a[1] + depth);
    ctx.closePath();
    ctx.fillStyle = shade;
    ctx.fill();
  }
  hex(ctx, x, top, r);
  const grad = ctx.createLinearGradient(x - r, top - r, x + r, top + r);
  grad.addColorStop(0, kind === 'deposit' ? '#4b5945' : kind === 'landmark' ? '#525664' : '#51564f');
  grad.addColorStop(1, kind === 'deposit' ? '#29382e' : '#2c3838');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = ownerInk || (kind === 'deposit' ? '#9ba477' : '#aca98e');
  ctx.lineWidth = Math.max(1, z * 0.026);
  ctx.stroke();
  hex(ctx, x, top, r - 2.6);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = '#19282a';
  ctx.stroke();
  ctx.restore();
  return depth * 0.52;
}
export class WorldPaint {
  constructor(redraw) {
    this.redraw = redraw;
    this.images = new Map();
    this.stamps = new Map();
    this.unitOutlines = unitStandards.map(({ outline }) => new Path2D(outline));
    this.style = getComputedStyle(document.documentElement);
  }
  source(sheet) {
    if (!this.images.has(sheet)) {
      const image = new Image();
      const prop = this.style.getPropertyValue('--art-' + sheet).trim();
      this.images.set(sheet, image);
      image.onload = this.redraw;
      image.src = prop ? prop.replace(/^url\(\s*["']?|["']?\s*\)$/g, '') : '/art/' + sheet + '.webp';
    }
    const image = this.images.get(sheet);
    return image.complete && image.naturalWidth ? image : null;
  }
  cell(ctx, sheet, slot, x, y, w, h, inset = 2) {
    const image = this.source(sheet);
    if (!image) return false;
    const columns = sheetColumns(sheet),
      sw = image.naturalWidth / columns,
      sh = image.naturalHeight / sheetRows(sheet);
    ctx.drawImage(
      image,
      (slot % columns) * sw + inset,
      Math.floor(slot / columns) * sh + inset,
      sw - inset * 2,
      sh - inset * 2,
      x,
      y,
      w,
      h
    );
    return true;
  }
  terrain(ctx, terrain, variant, x, y, r) {
    const slot = landSlot(terrain, variant);
    if (slot < 0 || !this.source('land')) return false;
    const style = (variant >>> 1) % 4;
    const key = slot * 4 + style;
    if (!this.stamps.has(key)) {
      const stamp = document.createElement('canvas');
      stamp.width = 224;
      stamp.height = 256;
      const a = stamp.getContext('2d');
      a.save();
      a.translate(112, 128);
      if (style & 1) a.scale(-1, 1);
      const zoom = style & 2 ? 1.27 : 1;
      this.cell(a, 'land', slot, -112 * zoom, -128 * zoom, 224 * zoom, 256 * zoom);
      a.restore();
      this.feather ||= featherMask();
      a.globalCompositeOperation = 'destination-in';
      a.drawImage(this.feather, 0, 0);
      this.stamps.set(key, stamp);
    }
    const size = r * 1.14;
    ctx.drawImage(this.stamps.get(key), x - (size * root3) / 2, y - size, size * root3, 2 * size);
    return true;
  }
  token(ctx, group, name, x, y, r, ink, fallback, era = this.era) {
    const art = artCell(group, name, era);
    const unit = group === 'units' || name === 'Raider warband';
    const outline = unit && (this.unitOutlines[era] || this.unitOutlines[0]);
    ctx.save();
    ctx.translate(x - r, y - r);
    ctx.scale(r / 50, r / 50);
    if (outline) {
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#122125';
      ctx.fillStyle = '#24343a';
      ctx.lineWidth = 10;
      ctx.stroke(outline);
      ctx.fill(outline);
    } else {
      ctx.shadowColor = '#112022ab';
      ctx.shadowOffsetY = 1;
    }
    const drawn = art && this.cell(ctx, art.sheet, art.slot, 0, 0, 100, 100, unit ? 0 : 2);
    if (outline) {
      // Trace the actual edge, also for the smaller civilian in a stack.
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(4, 55 / r);
      ctx.stroke(outline);
    }
    if (!drawn) {
      ctx.fillStyle = ink;
      ctx.font = 'bold 50px Georgia';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fallback, 50, 50);
    }
    ctx.restore();
  }
}

// A narrow feather joins terrain across the geometric grid while the inset grid stays sharp.
function featherMask() {
  const c = document.createElement('canvas');
  c.width = 224;
  c.height = 256;
  const a = c.getContext('2d'),
    pixels = a.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const dx = Math.abs((x + 0.5) / 112 - 1),
        dy = Math.abs((y + 0.5) / 128 - 1);
      const edge = Math.max(dx, dy + dx * 0.5);
      const t = Math.max(0, Math.min(1, (1 - edge) / 0.24));
      pixels.data[(y * c.width + x) * 4 + 3] = 255 * t * t * (3 - 2 * t);
    }
  a.putImageData(pixels, 0, 0);
  return c;
}
export function paintShore(ctx, x, y, r, i, seed) {
  const [dx, dy] = corners[i],
    [ex, ey] = corners[(i + 1) % 6];
  const ax = x + dx * r,
    ay = y + dy * r,
    bx = x + ex * r,
    by = y + ey * r;
  const curl = 0.035 + (seed % 7) * 0.006;
  const mx = (ax + bx) / 2,
    my = (ay + by) / 2;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(mx + (x - mx) * curl * 2, my + (y - my) * curl * 2, bx, by);
  ctx.strokeStyle = '#cbe9d484';
  ctx.lineWidth = Math.max(0.85, r * 0.039);
  ctx.stroke();
}
export function paintRiver(ctx, sx, sy, r, links, seed) {
  const path = new Path2D();
  if (!links.length) {
    // When the river occupies a single tile, taper it into a pool inside its banks.
    const flip = seed & 1 ? 1 : -1;
    path.moveTo(sx - r * 0.64, sy + r * 0.22 * flip);
    path.bezierCurveTo(
      sx - r * 0.18,
      sy + r * 0.1 * flip,
      sx - r * 0.13,
      sy - r * 0.38 * flip,
      sx + r * 0.41,
      sy - r * 0.16 * flip
    );
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.41, sy - r * 0.16 * flip, r * 0.085, r * 0.042, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#73bcae';
    ctx.fill();
  }
  for (const [x, y] of links) {
    const dx = (x - sx) / 2,
      dy = (y - sy) / 2;
    path.moveTo(sx, sy);
    path.bezierCurveTo(
      sx + dx * 0.34 - dy * 0.18,
      sy + dy * 0.34 + dx * 0.18,
      sx + dx * 0.62 + dy * 0.09,
      sy + dy * 0.62 - dx * 0.09,
      sx + dx,
      sy + dy
    );
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#224d50a6';
  ctx.lineWidth = Math.max(1.7, r * 0.074);
  ctx.stroke(path);
  ctx.strokeStyle = '#91d5c6';
  ctx.lineWidth = Math.max(0.8, r * 0.033);
  ctx.stroke(path);
}

// Seamless fog anchored to the map. Its texture depends on coordinates alone.
function mistTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const a = c.getContext('2d'),
    pixels = a.createImageData(256, 256);
  const fields = [4, 8, 16, 32, 64].map((n) =>
    Array.from({ length: n * n }, (_, i) => (hash(i % n, (i / n) | 0, 79) % 256) / 255)
  );
  function sample(field, n, x, y) {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    let u = x - ix,
      v = y - iy;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const value = (i, j) => field[(j % n) * n + (i % n)];
    return (
      (value(ix, iy) * (1 - u) + value(ix + 1, iy) * u) * (1 - v) +
      (value(ix, iy + 1) * (1 - u) + value(ix + 1, iy + 1) * u) * v
    );
  }
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      let v = 0;
      for (let i = 0; i < fields.length; i++) {
        const n = 4 << i;
        v += sample(fields[i], n, (x * n) / 256, (y * n) / 256) / 2 ** (i + 1);
      }
      const j = (y * 256 + x) * 4;
      pixels.data.set([10 + v * 34, 23 + v * 41, 31 + v * 42, 255], j);
    }
  a.putImageData(pixels, 0, 0);
  return c;
}
export function paintMist(ctx, w, h, z, cx, cy) {
  paintMist.pattern ||= ctx.createPattern(mistTexture(), 'repeat');
  const scale = z / 40;
  const transform = new DOMMatrix().translate(w / 2 - cx * z, h / 2 - cy * z).scale(scale);
  paintMist.pattern.setTransform(transform);
  ctx.fillStyle = paintMist.pattern;
  ctx.fillRect(0, 0, w, h);
}

export class Atmosphere {
  constructor(canvas) {
    this.canvas = canvas;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.points = [];
    this.run = () => this.frame(performance.now());
    this.motion.addEventListener('change', this.run);
    document.addEventListener('visibilitychange', this.run);
  }
  update(points, z) {
    this.points = points;
    this.z = z;
    this.run();
  }
  frame(now) {
    clearTimeout(this.timer);
    const c = this.canvas,
      w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) {
      c.width = Math.round(w * ratio);
      c.height = Math.round(h * ratio);
    }
    const a = c.getContext('2d');
    a.setTransform(ratio, 0, 0, ratio, 0, 0);
    a.clearRect(0, 0, w, h);
    if (this.motion.matches || document.hidden || !this.points.length) return;
    a.save();
    for (const p of this.points) {
      const t = (now / 1000 / p.period + p.phase) % 1,
        z = this.z;
      const envelope = Math.sin(t * Math.PI);
      if (p.kind === 'hearth') {
        a.fillStyle = 'rgba(233,233,208,' + 0.24 * envelope + ')';
        a.beginPath();
        a.ellipse(
          p.x + Math.sin(t * 5 + p.phase) * z * 0.07,
          p.y - t * z * 0.42,
          z * (0.026 + 0.05 * t),
          z * (0.04 + 0.06 * t),
          -0.3,
          0,
          Math.PI * 2
        );
        a.fill();
      } else if (p.kind === 'water') {
        a.strokeStyle = 'rgba(195,241,231,' + 0.36 * envelope + ')';
        a.lineWidth = 1;
        a.beginPath();
        a.ellipse(p.x, p.y, z * (0.08 + t * 0.19), z * (0.022 + t * 0.04), -0.12, 0.2, 2.95);
        a.stroke();
      } else if (t < 0.38) {
        const d = Math.sin((t * Math.PI) / 0.38);
        const r = z * 0.135 * d;
        a.fillStyle = 'rgba(255,244,181,' + d + ')';
        a.beginPath();
        a.moveTo(p.x, p.y - r);
        a.lineTo(p.x + 1, p.y - 1);
        a.lineTo(p.x + r * 0.78, p.y);
        a.lineTo(p.x + 1, p.y + 1);
        a.lineTo(p.x, p.y + r);
        a.lineTo(p.x - 1, p.y + 1);
        a.lineTo(p.x - r * 0.78, p.y);
        a.lineTo(p.x - 1, p.y - 1);
        a.closePath();
        a.fill();
      }
    }
    a.restore();
    this.timer = setTimeout(this.run, 70);
  }
}
