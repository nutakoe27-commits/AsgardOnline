import { detailedGraphics, graphicsChanges } from './settings.mjs';
import { artCell, emblemInk, landSlot, sheetRows, sheetColumns, unitPieceCell, unitStandards } from './map-art.mjs';
import { edgeNeighbour, hash } from './league-map.mjs';
import { Wildlife } from './map-wildlife.mjs';
export { edgeNeighbour } from './league-map.mjs';

const root3 = Math.sqrt(3);
const unitPixels = 96;
const glowPadding = 14;
const plotInks = {
  resources: ['#62471f', '#ffdda0'],
  sites: ['#533c31', '#f7d8ac'],
  improvements: ['#33454c', '#d2e2da'],
  terrain: ['#514765', '#eee1f8']
};
const openLand = new Set(['Ocean', 'Coast', 'Grassland', 'Plains', 'Desert']);
const corners = Array.from({ length: 6 }, (_, i) => {
  const angle = (i / 3 - 0.5) * Math.PI;
  return [Math.cos(angle), Math.sin(angle)];
});
export function houseInk(owner, self) {
  const contrast = globalThis.document?.documentElement.dataset.asgardRelations === 'contrast';
  if (!owner) return '#c9ba99';
  if (owner === self) return contrast ? '#174a78' : '#438676';
  // Keep the sea-green home colour distinct from surrounding standards.
  const hue = (Math.imul(owner, 137) >>> 0) % 235;
  return contrast ? 'hsl(' + (5 + hue % 55) + ' 78% 39%)' : 'hsl(' + ((hue + 222) % 360) + ' 49% 49%)';
}
function appendHex(ctx, x, y, r) {
  corners.forEach(([dx, dy], i) =>
    i ? ctx.lineTo(x + dx * r, y + dy * r) : ctx.moveTo(x + dx * r, y + dy * r)
  );
  ctx.closePath();
}
function hex(ctx, x, y, r) {
  ctx.beginPath();
  appendHex(ctx, x, y, r);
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
      [0.3, colour, 0.11],
      [0.19, colour, 0.29],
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

export class WorldPaint {
  constructor(redraw) {
    this.redraw = redraw;
    this.images = new Map();
    this.stamps = new Map();
    this.fields = new Map();
    this.unitSprites = new Map();
    this.unitHalos = new Map();
    this.flatSprites = new Map();
    if (this.schematic) this.loadMarks();
    graphicsChanges.addEventListener('change', () => {
      if (this.schematic) this.loadMarks();
      this.redraw();
    });
    this.style = getComputedStyle(document.documentElement);
  }
  loadMarks() {
    this.marksReady ??= import('./schematic-marks.mjs').then(({ schematicMarks }) => {
      this.marks = schematicMarks;
      if (this.schematic) this.redraw();
    }).catch(() => { this.marksReady = null; });
  }
  get schematic() {
    return !detailedGraphics;
  }
  source(sheet) {
    if (this.schematic) return null;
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
  landscape(ctx, lands, z, ox, oy) {
    if (!this.source('land')) return;
    const fields = new Map();
    for (const { g, sx, sy } of lands) {
      if (!openLand.has(g)) continue;
      if (!fields.has(g)) fields.set(g, new Path2D());
      appendHex(fields.get(g), sx, sy, z + 0.35);
    }
    ctx.save();
    ctx.globalAlpha = 0.91;
    for (const [g, path] of fields) {
      if (!this.fields.has(g)) this.fields.set(g, this.fieldPattern(ctx, g));
      const pattern = this.fields.get(g);
      // Keep grass tufts and stones in scale with the tabletop miniatures.
      const span = g === 'Grassland' || g === 'Plains' ? 1.65 : 2.3;
      const scale = (z * span) / 192;
      pattern.setTransform(new DOMMatrix().translate(ox, oy).scale(scale));
      ctx.fillStyle = pattern;
      ctx.fill(path);
    }
    ctx.restore();
    for (const { g, grain, sx, sy } of lands)
      if (!openLand.has(g)) this.terrain(ctx, g, grain, sx, sy, z);
  }
  fieldPattern(ctx, terrain) {
    // Crossfade the last quarter of each swatch over its neighbour on both axes.
    const side = 256,
      overlap = 64,
      repeat = side - overlap;
    const tile = document.createElement('canvas');
    tile.width = tile.height = side;
    const t = tile.getContext('2d');
    this.cell(t, 'land', landSlot(terrain, 1), 0, 0, side, side);
    const fade = t.createLinearGradient(0, 0, side, side);
    fade.addColorStop(0.38, 'transparent');
    fade.addColorStop(0.62, 'white');
    t.globalCompositeOperation = 'destination-in';
    t.fillStyle = fade;
    t.fillRect(0, 0, side, side);
    t.globalCompositeOperation = 'destination-over';
    this.cell(t, 'land', landSlot(terrain, 0), 0, 0, side, side);
    t.globalCompositeOperation = 'destination-in';
    for (const gradient of [
      t.createLinearGradient(0, 0, overlap, 0),
      t.createLinearGradient(0, 0, 0, overlap)
    ]) {
      gradient.addColorStop(0, 'transparent');
      gradient.addColorStop(1, 'white');
      t.fillStyle = gradient;
      t.fillRect(0, 0, side, side);
    }
    const field = document.createElement('canvas');
    field.width = field.height = repeat;
    const a = field.getContext('2d');
    for (const x of [-repeat, 0]) {
      for (const y of [-repeat, 0]) a.drawImage(tile, x, y);
    }
    return ctx.createPattern(field, 'repeat');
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
      // Keep the painted sunlight facing the same way across neighbouring cells.
      const zoom = style === 0 ? 1 : 1.24;
      if (style) a.translate(style & 1 ? 17 : -17, style & 2 ? 19 : -19);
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
  unitSprite(art) {
    if (this.schematic) return null;
    if (this.unitSprites.has(art.slot)) return this.unitSprites.get(art.slot);
    if (!this.source(art.sheet)) return null;
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = unitPixels;
    this.cell(sprite.getContext('2d'), art.sheet, art.slot, 0, 0, unitPixels, unitPixels, 0);
    this.unitSprites.set(art.slot, sprite);
    return sprite;
  }
  unitHalo(sprite, slot, ink, era) {
    const metal = (unitStandards[era] || unitStandards[0]).metal;
    const key = [slot, ink, metal].join('/');
    if (this.unitHalos.has(key)) return this.unitHalos.get(key);
    const halo = document.createElement('canvas');
    halo.width = halo.height = unitPixels + 2 * glowPadding;
    const brush = halo.getContext('2d');
    brush.shadowColor = ink;
    brush.shadowBlur = 2;
    for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) {
      brush.shadowOffsetX = dx;
      brush.shadowOffsetY = dy;
      brush.drawImage(sprite, glowPadding, glowPadding);
    }
    brush.shadowColor = metal;
    brush.shadowBlur = 1;
    brush.shadowOffsetX = brush.shadowOffsetY = -1.5;
    brush.drawImage(sprite, glowPadding, glowPadding);
    // Limit the cache as new houses come into view during a long session.
    if (this.unitHalos.size >= 128) this.unitHalos.delete(this.unitHalos.keys().next().value);
    this.unitHalos.set(key, halo);
    return halo;
  }
  schematicSprite(group, name, unit, ink) {
    const data = this.marks?.[group]?.[name];
    if (!data) return null;
    const key = group + '/' + name + (unit ? '/' + ink : '');
    if (this.flatSprites.has(key)) return this.flatSprites.get(key);
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = unitPixels;
    const brush = sprite.getContext('2d');
    const mark = new Path2D(data);
    brush.lineJoin = brush.lineCap = 'round';
    if (unit) {
      // The broad dark cut and coloured face stay visible with glow or motion disabled.
      brush.strokeStyle = '#10282f';
      brush.lineWidth = 9;
      brush.stroke(mark);
      brush.fillStyle = ink;
    } else {
      const [face, rim] = plotInks[group] || plotInks.sites;
      brush.strokeStyle = rim;
      brush.lineWidth = 4;
      brush.stroke(mark);
      brush.fillStyle = face;
    }
    brush.fill(mark, 'evenodd');
    this.flatSprites.set(key, sprite);
    return sprite;
  }
  plotMark(ctx, group, name, x, y, r) {
    const resource = group === 'resources';
    const ink = resource ? '#674a29' : '#305a5b';
    ctx.save();
    ctx.fillStyle = resource ? '#fff1cb' : '#e3eadc';
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1, r * .09);
    ctx.beginPath();
    if (resource) ctx.arc(x, y, r, 0, Math.PI * 2);
    else ctx.roundRect(x - r, y - r, 2 * r, 2 * r, r * .19);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    this.token(ctx, group, name, x, y, r * (this.schematic ? .94 : 1.16), ink, resource ? '◆' : '⚒');
  }
  token(ctx, group, name, x, y, r, ink, fallback, era = this.era) {
    const unit = unitPieceCell(group, name);
    if (this.schematic) {
      const sprite = this.schematicSprite(group, name, unit, ink);
      if (sprite) {
        ctx.drawImage(sprite, x - r, y - r, 2 * r, 2 * r);
        if (unit) return { x, y, r, sprite, halo: this.unitHalo(sprite, 'flat-' + unit.slot, ink, era) };
        return;
      }
    }
    const sprite = unit && this.unitSprite(unit);
    if (sprite) {
      ctx.drawImage(sprite, x - r, y - r, 2 * r, 2 * r);
      return { x, y, r, sprite, halo: this.unitHalo(sprite, unit.slot, ink, era) };
    }
    const art = !unit && artCell(group, name, era);
    ctx.save();
    ctx.translate(x - r, y - r);
    ctx.scale(r / 50, r / 50);
    const drawn = art && this.cell(ctx, art.sheet, art.slot, 0, 0, 100, 100, 0);
    if (!drawn) {
      ctx.fillStyle = emblemInk;
      ctx.strokeStyle = '#243039';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.font = 'bold 50px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText(fallback, 50, 50);
      ctx.fillText(fallback, 50, 50);
    }
    ctx.restore();
  }
}

// Only repaint the outlines when the board changes. CSS animates the layer's opacity.
export function paintUnitGlows(canvas, map, dpr, units, badges, cooldowns) {
  const ready = units.filter(Boolean);
  canvas.hidden = !ready.length;
  if (canvas.hidden) return;
  if (canvas.width !== map.width) canvas.width = map.width;
  if (canvas.height !== map.height) canvas.height = map.height;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
  ctx.save();
  for (const { x, y, r, halo } of ready) {
    const extent = r * halo.width / unitPixels;
    ctx.drawImage(halo, x - extent, y - extent, 2 * extent, 2 * extent);
  }
  // Cut out both faces in a stack, and keep status and timing indicators legible.
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = ctx.strokeStyle = '#000';
  for (const { x, y, r, sprite } of ready) ctx.drawImage(sprite, x - r, y - r, 2 * r, 2 * r);
  ctx.fill(badges);
  ctx.lineWidth = 4;
  ctx.stroke(cooldowns);
  ctx.restore();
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
// The inset wash follows current sight. The outer band preserves the terrain and house borders.
export function paintVeil(ctx, x, y, z) {
  hex(ctx, x, y, z * 0.92);
  ctx.fillStyle = 'rgba(249,253,255,.20)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,250,.29)';
  ctx.lineWidth = Math.max(0.55, z * 0.014);
  ctx.stroke();
}

export function paintSelection(ctx, x, y, z) {
  ctx.save();
  const r = z - 2.7;
  hex(ctx, x, y, r);
  ctx.strokeStyle = '#322838';
  ctx.lineWidth = Math.max(3.2, z * 0.085);
  ctx.stroke();
  ctx.shadowColor = '#ffbf6d';
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#f8ead0';
  ctx.lineWidth = Math.max(1.6, z * 0.044);
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Four ivory clasps leave the centre free for figures and orders.
  for (const i of [1, 2, 4, 5]) {
    const [dx, dy] = corners[i];
    ctx.save();
    ctx.translate(x + dx * r, y + dy * r);
    ctx.rotate(Math.atan2(dy, dx));
    const s = Math.max(1.5, z * 0.047);
    ctx.beginPath();
    ctx.moveTo(s * 1.45, 0);
    ctx.lineTo(0, -s);
    ctx.lineTo(-s * 1.45, 0);
    ctx.lineTo(0, s);
    ctx.closePath();
    ctx.fillStyle = '#fff5d9';
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function pennant(ctx, point, z, phase) {
  const { x, y, ink } = point,
    wave = Math.sin(phase * 2 * Math.PI);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(z, z);
  ctx.strokeStyle = '#352d31';
  ctx.lineWidth = 0.041;
  ctx.beginPath();
  ctx.moveTo(0, 0.12);
  ctx.lineTo(0, -0.23);
  ctx.stroke();
  ctx.strokeStyle = '#f4d094';
  ctx.lineWidth = 0.014;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.012, -0.215);
  ctx.quadraticCurveTo(0.11, -0.25 + wave * 0.035, 0.275, -0.19 - wave * 0.039);
  ctx.lineTo(0.208, -0.13 - wave * 0.032);
  ctx.lineTo(0.266, -0.065 - wave * 0.036);
  ctx.quadraticCurveTo(0.12, -0.13 + wave * 0.025, 0.012, -0.075);
  ctx.closePath();
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.lineWidth = 0.014;
  ctx.strokeStyle = '#22313ad9';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.064, -0.193);
  ctx.lineTo(0.096, -0.157);
  ctx.lineTo(0.065, -0.121);
  ctx.lineWidth = 0.018;
  ctx.strokeStyle = '#fff0c6';
  ctx.stroke();
  ctx.restore();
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
      pixels.data.set([213 + v * 22, 202 + v * 23, 176 + v * 26, 255], j);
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
    this.habitat = new Map();
    this.wildlife = new Wildlife();
    this.run = () => this.frame(performance.now());
    this.motion.addEventListener('change', this.run);
    document.addEventListener('visibilitychange', this.run);
  }
  update(points, z, habitat = new Map()) {
    this.habitat = habitat;
    this.wildlifeClip = null;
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
    if (document.hidden || (!this.points.length && !this.habitat.size)) return;
    const still = this.motion.matches || document.documentElement.dataset.asgardMotion === 'reduced';
    a.save();
    if (!still && this.habitat.size) {
      if (!this.wildlifeClip) {
        this.wildlifeClip = new Path2D();
        for (const { sx, sy } of this.habitat.values()) appendHex(this.wildlifeClip, sx, sy, this.z);
      }
      this.wildlife.draw(a, now / 1000, this.habitat, this.z, this.wildlifeClip);
    }
    for (const p of this.points) {
      const t = (now / 1000 / p.period + p.phase) % 1,
        z = this.z;
      const envelope = Math.sin(t * Math.PI);
      if (p.kind === 'pennant') {
        pennant(a, p, z, still ? 0 : t);
        continue;
      }
      if (still) continue;
      if (p.kind === 'breeze') {
        if (t > 0.37) continue;
        const drift = t / 0.37;
        a.save();
        a.translate(p.x + (drift - 0.5) * z * 0.4, p.y);
        a.scale(z, z);
        a.strokeStyle = 'rgba(255,245,198,' + 0.52 * Math.sin(Math.PI * drift) + ')';
        a.lineWidth = 0.018;
        a.lineCap = 'round';
        a.beginPath();
        a.moveTo(-0.19, 0.035);
        a.bezierCurveTo(-0.09, 0.065, 0.06, -0.045, 0.18, -0.025);
        a.moveTo(-0.06, 0.09);
        a.quadraticCurveTo(0.01, 0.085, 0.09, 0.041);
        a.stroke();
        a.restore();
      } else if (p.kind === 'hearth') {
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
    if (!still) this.timer = setTimeout(this.run, 80);
  }
}
