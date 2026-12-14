import { water } from './league-map.mjs';
import { drawRelief } from './fjord-relief.mjs';
import { drawSprite } from './fjord-sprites.mjs';
import { paintSurface, paintFocus } from './fjord-ground.mjs';

const natural = new Set(['pine', 'fir', 'hill', 'mountain', 'rocks', 'meadow']);
const ink = '#163d40';
const defaultArt = {
  harbor: 'fishery',
  camp: 'fort',
  farm: 'Wheat',
  quarry: 'Stone',
  pasture: 'Cattle',
  tradePost: 'caravan',
};
// A stamp is a transparent sheet in art coordinates. No ground or shadow in
// the mask: a click through a hole in a roof can reach the figure behind it.
const stamps = new Map();
function stamp(kind, variant, side, detail) {
  const relief = natural.has(kind);
  const seed = relief ? variant % 8 : 0;
  const key = [kind, seed, side, detail].join('/');
  if (stamps.has(key)) return stamps.get(key);
  const scale = detail === 'near' ? 2.5 : detail === 'normal' ? 1.5 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = 112 * scale;
  canvas.height = 104 * scale;
  const a = canvas.getContext('2d', { willReadFrequently: true });
  a.scale(scale, scale);
  a.translate(56, 85);
  if (relief) drawRelief(a, kind, seed, detail);
  else drawSprite(a, kind, seed, side, detail);
  const sprite = { canvas, scale };
  if (!relief) {
    const data = a.getImageData(0, 0, canvas.width, canvas.height).data;
    sprite.alpha = new Uint8Array(data.length / 4);
    for (let i = 0; i < sprite.alpha.length; i++) sprite.alpha[i] = data[i * 4 + 3];
  }
  if (stamps.size >= 192) stamps.delete(stamps.keys().next().value);
  stamps.set(key, sprite);
  return sprite;
}

function compose(cells, chart, detail) {
  const objects = [],
    labels = [],
    effects = [];
  const pitch = chart.pitch,
    width = chart.z * Math.sqrt(3);
  const far = detail === 'far';
  let enemy = false;
  for (const { t, x, y, seed, adj } of cells) {
    const units = t.rememberedOnly ? [] : t.units || [];
    const busy = t.n || t.c || t.postKind || t.marker || units.length;
    const add = (kind, dx, dy, size, side = 'neutral', id = null, variant = seed) => {
      const item = {
        kind,
        variant,
        side,
        id,
        k: t.k,
        x: x + dx * width,
        y: y + dy * width * pitch,
        scale: (size * width) / 100,
        remembered: t.rememberedOnly,
      };
      objects.push(item);
      return item;
    };
    if (water(t.g)) {
      if (!t.rememberedOnly && !busy) effects.push({ kind: 'wake', x, y, seed, scale: width / 100 });
    } else if (t.g === 'Mountain') {
      add('mountain', 0, 0.23, 0.98);
      if (!far) add('fir', seed % 2 ? 0.33 : -0.35, 0.27, 0.54);
    } else if (t.g === 'Forest') {
      const trees = [
        [-0.29, -0.09, 0.92],
        [0.02, -0.16, 1.08],
        [0.28, 0, 0.95],
        [-0.13, 0.14, 1.16],
        [0.16, 0.22, 0.85],
        [-0.35, 0.22, 0.68],
        [0.02, 0.37, 0.64],
      ];
      const count = busy ? 2 : far ? 4 : trees.length;
      for (let j = 0; j < count; j++) {
        const [u, v, s] = trees[busy ? j * 2 : j];
        const variant = seed >>> (j * 3);
        add(
          variant % 3 ? 'pine' : 'fir',
          u + ((variant % 7) - 3) * 0.016,
          v,
          s * (busy ? 0.8 : 0.96 + (variant % 5) * 0.045),
          'neutral',
          null,
          variant
        );
      }
    } else if (t.g === 'Hill') {
      add('hill', busy ? -0.09 : 0, busy ? -0.1 : 0.17, busy ? 0.65 : 1);
      if (!busy && !far) add('pine', -0.25, 0.18, 0.7);
    } else if (!far && !t.work?.road && !t.river) {
      const offset = seed % 2 ? -0.31 : 0.3;
      add(seed % 9 ? 'meadow' : 'rocks', offset, ((seed % 7) - 3) * 0.07, 0.88);
      if (!busy && seed % 4 === 0) add('fir', -offset, 0.2, 0.76);
      if (!busy && seed % 3 === 0) add('meadow', -offset * 0.6, -0.13, 0.72);
    }
    if (!far && !water(t.g) && !busy && !t.river && adj.some((n) => n?.v && water(n.g))) {
      const i = adj.findIndex((n) => n?.v && water(n.g)),
        ang = ((i - 1) * Math.PI) / 3;
      add('rocks', Math.cos(ang) * 0.39, Math.sin(ang) * 0.39, 0.92);
    }
    if (t.c) {
      const capital = t.c.capital;
      const city = add(
        capital ? 'capital' : 'village',
        units.length === 1 ? -0.13 : 0,
        units.length > 1 ? -0.14 : units.length ? -0.045 : 0.09,
        units.length > 1 ? 0.74 : units.length ? 0.83 : 1,
        t.c.owner === 1 ? 'own' : 'neutral'
      );
      city.city = true;
      if (capital && !t.rememberedOnly) effects.push(city);
      if (!far || capital || t.k === chart.focus)
        labels.push({
          k: t.k,
          x,
          y: y + width * (units.length ? 0.355 : 0.33),
          name: t.c.name,
          city: true,
          own: t.c.owner === 1,
        });
    } else if (t.postKind) {
      add(
        defaultArt[t.postKind] || t.postKind,
        units.length ? -0.19 : 0,
        0.14,
        units.length ? 0.8 : 1.04,
        t.owner === 1 ? 'own' : 'neutral'
      );
    } else if (t.marker) {
      add(t.marker[1] === 'Caravan' ? 'caravan' : 'shrine', 0, 0.15, 0.87);
    } else if (t.n) {
      add(t.n, units.length ? -0.23 : 0, 0.17, units.length ? 0.87 : 1.16);
    }
    if (t.objective) labels.push({ k: t.k, x, y: y - width * 0.35, name: '◆' });
    const shared = !!(t.c || t.postKind || t.n);
    for (let i = 0; i < Math.min(2, units.length); i++) {
      const u = units[i];
      const side = u.owner === 1 ? 'own' : u.owner === 0 ? 'enemy' : 'neutral';
      const dx = shared ? (i ? -0.265 : 0.265) : units.length > 1 ? (i ? -0.21 : 0.21) : 0;
      const dy = shared ? 0.285 : 0.16;
      const obj = add(
        u.naval ? 'ship' : u.type === 'Scout' ? 'scout' : 'infantry',
        dx,
        dy,
        shared ? 0.63 : units.length > 1 ? 0.79 : 1.13,
        side,
        u.id
      );
      if (side === 'enemy') enemy = true;
      obj.selected = u.id === chart.unit;
      if (obj.selected && !t.c && !far)
        labels.push({ k: t.k, x, y: y + width * 0.34, name: u.name || u.label, id: u.id });
    }
    if (units.length > 2)
      labels.push({ k: t.k, x: x + width * 0.34, y: y - width * 0.23, name: '+' + (units.length - 2) });
  }
  objects.sort((a, b) => a.y - b.y || a.k - b.k || a.x - b.x);
  return { objects, labels, effects, enemy };
}

function shadows(a, objects) {
  const shade = new Path2D(),
    foot = new Path2D();
  for (const { kind, x, y, scale: s } of objects) {
    if (kind === 'meadow') continue;
    const tree = kind === 'fir' || kind === 'pine';
    const big = kind === 'mountain' || kind === 'hill' || kind === 'capital';
    const r = (tree || kind === 'rocks' ? 10 : big ? 38 : 22) * s;
    foot.moveTo(x + r, y);
    foot.ellipse(x, y, r, r * 0.29, 0, 0, Math.PI * 2);
    if (tree) {
      // Softly tapered shadow of a conifer; keep the neighbouring tile legible.
      shade.moveTo(x - 6 * s, y);
      for (const [u, v] of [
        [5, -2],
        [18, 1],
        [15, 3],
        [24, 5],
        [21, 6],
        [31, 12],
        [14, 10],
        [16, 12],
        [6, 9],
        [7, 11],
        [-3, 5],
      ])
        shade.lineTo(x + u * s, y + v * s);
      shade.closePath();
    } else {
      shade.moveTo(x + r * 1.25, y + r * 0.13);
      shade.ellipse(x + r * 0.26, y + r * 0.13, r, r * 0.28, 0.08, 0, Math.PI * 2);
    }
  }
  a.fillStyle = '#213e3b29';
  a.fill(shade);
  a.fillStyle = '#213e3b28';
  a.fill(foot);
}
function ribbon(a, hit, label, width) {
  const { x, y, id, k, city, own } = label;
  const size = Math.max(11, Math.min(15, Math.round(width * 0.16)));
  a.font = 'bold ' + size + 'px system-ui,sans-serif';
  let text = label.name;
  const limit = Math.max(80, width * 1.63);
  if (a.measureText(text).width > limit) {
    let n = text.length;
    while (n > 3 && a.measureText(text.slice(0, n) + '…').width > limit) n--;
    text = text.slice(0, n).trimEnd() + '…';
  }
  const w = Math.ceil(a.measureText(text).width) + 12,
    h = size + 6;
  const bg = new Path2D();
  bg.roundRect(x - w / 2, y - h / 2, w, h, 4);
  a.fillStyle = id ? ink : '#fff2d6';
  a.fill(bg);
  a.lineWidth = 1;
  a.strokeStyle = own ? '#536251' : '#826644';
  a.stroke(bg);
  a.textAlign = 'center';
  a.textBaseline = 'middle';
  a.fillStyle = id ? '#fff5dc' : ink;
  a.fillText(text, x, y);
  hit.push({ x, y, w, h, k, id, city: city && own });
}

export class FjordAtlas {
  constructor(chart, pitch, enabled) {
    this.pitch = pitch;
    this.enabled = enabled;
    const canvas = chart.el;
    const hover = (e) => {
      if (!chart.relief) return;
      const rect = canvas.getBoundingClientRect();
      this.pointer = [e.clientX - rect.left, e.clientY - rect.top];
      chart.draw();
    };
    const leave = () => {
      if (this.pointer) {
        this.pointer = null;
        chart.draw();
      }
    };
    canvas.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && !e.buttons && hover(e));
    canvas.addEventListener('pointerdown', hover);
    for (const event of ['pointerleave', 'pointerup', 'pointercancel', 'wheel'])
      canvas.addEventListener(event, leave);
  }
  pick(chart, x, y) {
    const fallback = { k: chart.hit(x, y) };
    if (chart.onGround || !chart.figures || !chart.banners) return fallback;
    for (let i = chart.banners.length - 1; i >= 0; i--) {
      const b = chart.banners[i];
      if (Math.abs(x - b.x) < b.w / 2 && Math.abs(y - b.y) < b.h / 2)
        return { k: b.k, city: b.city, standard: b.id ? { lead: { id: b.id } } : undefined };
    }
    for (let i = chart.figures.length - 1; i >= 0; i--) {
      const { x: px, y: py, scale, k, id, city, sprite } = chart.figures[i];
      const u = Math.floor(((x - px) / scale + 56) * sprite.scale),
        v = Math.floor(((y - py) / scale + 85) * sprite.scale);
      if (
        u >= 0 &&
        v >= 0 &&
        u < sprite.canvas.width &&
        v < sprite.canvas.height &&
        sprite.alpha[v * sprite.canvas.width + u] > 70
      )
        return { k, city, standard: id ? { lead: { id } } : undefined };
    }
    return fallback;
  }
  paint(chart, w, h, dpr) {
    const a = chart.a,
      z = chart.z,
      detail = z < 25 ? 'far' : z < 52 ? 'normal' : 'near';
    const cells = paintSurface(chart, w, h, detail);
    const { objects, labels, effects, enemy } = compose(cells, chart, detail);
    shadows(a, objects);
    for (const obj of objects) {
      const { kind, variant, side, x, y, scale: s } = obj;
      const sprite = stamp(kind, variant, side, detail);
      if (obj.selected) {
        a.beginPath();
        a.ellipse(x, y, 34 * s, 12 * s, 0, 0, Math.PI * 2);
        a.lineWidth = 4;
        a.strokeStyle = ink;
        a.stroke();
        a.lineWidth = 2;
        a.strokeStyle = '#ffdc78';
        a.stroke();
      }
      a.globalAlpha = obj.remembered ? 0.64 : 1;
      a.drawImage(sprite.canvas, x - 56 * s, y - 85 * s, 112 * s, 104 * s);
      if (sprite.alpha) chart.figures.push({ ...obj, sprite });
    }
    a.globalAlpha = 1;
    if (!chart.targeting) paintFocus(chart, w, h);
    for (const label of labels) {
      // Keep the destination and the march line free of settlement ribbons.
      if (chart.targeting && (chart.plan?.path.includes(label.k) || chart.exits.includes(label.k))) continue;
      ribbon(a, chart.banners, label, z * Math.sqrt(3));
    }
    if (chart.targeting) paintFocus(chart, w, h);
    this.animate(chart, w, h, dpr, effects);
    return enemy;
  }
  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
  animate(chart, w, h, dpr, effects) {
    this.stop();
    const ambient = chart.atmosphere;
    if (ambient.points.length || ambient.habitat.size) ambient.update([], chart.z);
    const canvas = ambient.canvas,
      ctx = canvas.getContext('2d');
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
    const frame = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (
        !chart.relief ||
        document.hidden ||
        ambient.motion.matches ||
        document.documentElement.dataset.asgardMotion === 'reduced' ||
        chart.z < 25 ||
        !effects.length
      )
        return;
      const time = performance.now() / 1000;
      for (const effect of effects) {
        const { x, y, scale, kind } = effect;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        if (kind === 'wake') {
          const phase = (time / 4 + (effect.seed % 27) / 27) % 1;
          ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.74;
          ctx.strokeStyle = '#e3f7d8';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-26 + phase * 18, 5);
          ctx.bezierCurveTo(-3, 1, 5, 8, 7 + phase * 18, 3);
          ctx.stroke();
        } else if (kind === 'capital') {
          for (let j = 0; j < 4; j++) {
            const p = (time / 3 + j / 4) % 1;
            ctx.globalAlpha = (1 - p) * 0.67;
            ctx.fillStyle = '#fff5d6';
            ctx.beginPath();
            ctx.arc(-25 + 12 * p + Math.sin(p * 7) * 2, -32 - p * 28, 2 + p * 4, 0, Math.PI * 2);
            ctx.fill();
          }
          const wave = Math.sin(time * 2.7) * 2;
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.moveTo(38, -52);
          ctx.lineTo(45 + wave, -53 + wave);
          ctx.lineTo(41 + wave, -47);
          ctx.lineTo(45 + wave, -41 + wave);
          ctx.lineTo(38, -42);
          ctx.fillStyle = '#267474';
          ctx.fill();
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.restore();
      }
      this.timer = setTimeout(frame, 100);
    };
    frame();
  }
}
