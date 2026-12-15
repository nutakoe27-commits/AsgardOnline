import { setEnemyInView } from './game-audio.mjs';
import { ChronicleDisplay } from './diorama-chronicles.mjs';
import { resourceAt, landmarkAt } from './rules.mjs';
import { idOf, disc, biome, ITEMS, LIMIT, valid, neighbours } from './rules.mjs';

const ROOT3 = Math.sqrt(3);
const palette = {
  plain: '#d3d5a5',
  woods: '#b9c9a5',
  hill: '#d2bd9f',
  peak: '#d4cfc0',
  water: '#a3c6be'
};
const vectors = Array.from({ length: 6 }, (_, i) => [
  Math.cos(((i * 60 - 90) * Math.PI) / 180),
  Math.sin(((i * 60 - 90) * Math.PI) / 180)
]);
const center = (p) => ({ x: (p.x + (p.y & 1) / 2) * ROOT3, y: p.y * 1.5 });
function hex(g, x, y, r, tilt = 1) {
  g.beginPath();
  vectors.forEach(([a, b], i) => (i ? g.lineTo(x + a * r, y + b * r * tilt) : g.moveTo(x + a * r, y + b * r * tilt)));
  g.closePath();
}
function line(g, points, color, width = 1) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}
function label(g, value, x, y, color, size, bold = false) {
  g.font = (bold ? 'bold ' : '') + size + 'px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(value, x, y);
}
function terrainMark(g, kind, x, y, r) {
  const s = r * 0.15,
    ink = '#465f548f';
  if (kind === 'plain')
    line(
      g,
      [
        [x - s, y],
        [x, y - 2],
        [x + s, y]
      ],
      ink
    );
  if (kind === 'woods') {
    for (const a of [-0.8, 0.8]) {
      const cx = x + a * s;
      g.beginPath();
      g.moveTo(cx, y - s * 1.7);
      g.lineTo(cx - s * 0.85, y + s * 0.55);
      g.lineTo(cx + s * 0.85, y + s * 0.55);
      g.closePath();
      g.fillStyle = '#506f5c';
      g.fill();
      line(
        g,
        [
          [cx, y + s * 0.5],
          [cx, y + s * 1.3]
        ],
        ink,
        1.4
      );
    }
  }
  if (kind === 'hill' || kind === 'peak') {
    line(
      g,
      [
        [x - 2 * s, y + s],
        [x - s, y - s],
        [x, y],
        [x + s, y - 1.5 * s],
        [x + 2 * s, y + s]
      ],
      ink,
      1.4
    );
    if (kind === 'peak')
      line(
        g,
        [
          [x + 0.5 * s, y - 0.6 * s],
          [x + s, y - 0.2 * s],
          [x + 1.4 * s, y - 0.65 * s]
        ],
        ink
      );
  }
  if (kind === 'water')
    for (const d of [-2, 2])
      line(
        g,
        [
          [x - 2 * s, y + d],
          [x - s, y + d - 1],
          [x + s, y + d + 1],
          [x + 2 * s, y + d]
        ],
        ink
      );
}
export class Board {
  constructor(canvas, pick) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.pick = pick;
    this.camera = { x: 0, y: 0 };
    this.r = canvas.clientWidth < 600 ? 25 : 41;
    this.pointers = new Map();
    this.atlas = new ChronicleDisplay(this);
    new ResizeObserver(() => this.draw()).observe(canvas);
    const pos = (e) => {
      const b = canvas.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const distance = () => {
      const [a, b] = [...this.pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    canvas.onpointerdown = (e) => {
      this.atlas.relief?.cancelZoom();
      canvas.setPointerCapture(e.pointerId);
      const p = pos(e);
      this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 1) {
        this.start = p;
        this.dragging = false;
      } else if (this.pointers.size === 2) {
        this.dragging = true;
        this.pinch = distance();
      }
    };
    canvas.onpointermove = (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      const p = pos(e);
      this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 2) {
        const d = distance();
        if (this.pinch && d) this.zoom(d / this.pinch, p);
        this.pinch = d;
        return;
      }
      if (Math.hypot(this.start.x - p.x, this.start.y - p.y) > 4) this.dragging = true;
      if (this.dragging) {
        if (this.atlas.relief) this.atlas.relief.pan(p.x - prev.x, p.y - prev.y);
        else {
          this.camera.x -= (p.x - prev.x) / this.r;
          this.camera.y -= (p.y - prev.y) / this.r;
        }
        this.clamp();
        this.draw();
      }
    };
    canvas.onpointerup = (e) => {
      const p = pos(e);
      if (!this.dragging && this.pointers.size === 1) {
        if (this.atlas.relief) {
          const hit = this.atlas.pickAt(p.x, p.y);
          this.pick(this.atlas.coordinates(hit.k), hit.id != null || hit.standard ? 'unit' : undefined);
        } else this.pick(this.cell(p));
      }
      this.pointers.delete(e.pointerId);
    };
    canvas.onpointercancel = (e) => {
      this.dragging = true;
      this.pointers.delete(e.pointerId);
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      this.zoom(Math.exp(-e.deltaY * 0.0015), pos(e));
    };
    canvas.onkeydown = (e) => {
      const { selected, cursor } = this.view ?? {};
      const focus = this.keyAt ?? cursor ?? selected;
      if (!focus) return;
      const directions = { ArrowRight: 0, ArrowDown: 1, ArrowLeft: 3, ArrowUp: 5 };
      if (Object.hasOwn(directions, e.key)) {
        e.preventDefault();
        this.keyAt = neighbours(focus)[directions[e.key]] ?? focus;
        this.look(this.keyAt);
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        this.pick(focus);
        this.keyAt = null;
        this.draw();
      }
    };
    canvas.onblur = () => {
      this.keyAt = null;
      this.draw();
    };
  }
  clamp() {
    this.camera.x = Math.max(-LIMIT * ROOT3, Math.min((LIMIT + 0.5) * ROOT3, this.camera.x));
    this.camera.y = Math.max(-LIMIT * 1.5, Math.min(LIMIT * 1.5, this.camera.y));
  }
  look(p) {
    this.atlas.relief?.cancelZoom();
    this.camera = center(p);
    this.draw();
  }
  zoom(by, anchor) {
    if (this.atlas.relief)
      return this.atlas.relief.zoom(by, anchor?.x ?? this.w / 2, anchor?.y ?? this.h / 2);
    const old = this.r;
    this.r = Math.min(66, Math.max(15, old * by));
    if (anchor) {
      this.camera.x += (anchor.x - this.w / 2) * (1 / old - 1 / this.r);
      this.camera.y += (anchor.y - this.h / 2) * (1 / old - 1 / this.r);
    }
    this.clamp();
    this.draw();
  }
  pixel(p) {
    if (this.atlas.relief) {
      const key = this.atlas.key(p);
      if (key < 0) return { x: -10000, y: -10000 };
      const [x, y] = this.atlas.relief.point(key);
      return { x, y };
    }
    const c = center(p);
    return {
      x: (c.x - this.camera.x) * this.r + this.w / 2,
      y: (c.y - this.camera.y) * this.r + this.h / 2
    };
  }
  cell(p) {
    if (this.atlas.relief) return this.atlas.coordinates(this.atlas.pickAt(p.x, p.y).k);
    return this.flatCell(p);
  }
  flatCell(p, includeMargins = false) {
    const x = (p.x - this.w / 2) / this.r + this.camera.x,
      y = (p.y - this.h / 2) / this.r + this.camera.y;
    let best = null,
      dist = Infinity;
    for (let row = Math.round(y / 1.5) - 1; row <= Math.round(y / 1.5) + 1; row++) {
      const tile = { x: Math.round(x / ROOT3 - (row & 1) / 2), y: row },
        c = center(tile),
        d = Math.hypot(c.x - x, c.y - y);
      if ((includeMargins || valid(tile)) && d < dist) {
        dist = d;
        best = tile;
      }
    }
    return best;
  }
  show(view) {
    this.view = view;
    this.draw();
  }
  draw() {
    const canvas = this.canvas,
      g = this.g,
      w = (this.w = canvas.clientWidth),
      h = (this.h = canvas.clientHeight);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const relief = this.atlas.relief;
    if (relief && this.view && w && h) {
      try {
        this.atlas.update(this.view);
        relief.draw(g);
      } catch (error) {
        this.atlas.fail3D(error);
        return;
      }
    } else {
      g.fillStyle = '#d6cab2';
      g.fillRect(0, 0, w, h);
      if (!this.view || !w || !h) return;
    }
    const r = this.r, tilt = relief ? relief.view().sin : 1;
    const { world, seen, visible, selected, route, cursor, sites, source, radius } = this.view;
    const towns = new Map(world.cities.map((c) => [idOf(c), c])),
      units = new Map(world.units.map((u) => [idOf(u), u]));
    const parks = new Set(world.cities.flatMap((c) => (c.park ?? []).map(idOf))),
      claims = new Set((source?.claims ?? []).map(idOf)),
      ruins = new Set(world.sites.filter((p) => !p.excavated).map(idOf));
    const plots = new Map(world.cities.flatMap((c) => (c.plots ?? []).map((p) => [idOf(p), p])));
    const districts = new Map(world.cities.flatMap((c) => c.districts.map((d) => [idOf(d), d])));
    const planned = new Map(
      world.cities.flatMap((c) => c.queue.filter((j) => j.at).map((j) => [idOf(j.at), j]))
    );
    const used = new Set(source?.rates?.worked.map(idOf)),
      pins = new Set(source?.pins?.map(idOf));
    const min = this.flatCell({ x: 0, y: h / 2 - h / (2 * tilt) }, !!relief),
      max = this.flatCell({ x: w, y: h / 2 + h / (2 * tilt) }, !!relief);
    if (!min || !max) return;
    // Never paint archive routes and work markers across the 3D name plates.
    if (relief) {
      g.save();
      const mask = new Path2D();
      mask.rect(0, 0, w, h);
      for (const b of this.atlas.banners) mask.rect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
      g.clip(mask, 'evenodd');
    }
    for (let y = min.y - 1; y <= max.y + 1; y++)
      for (let x = min.x - 2; x <= max.x + 2; x++) {
        const p = { x, y },
          key = idOf(p),
          known = seen.has(key),
          lit = visible.has(key);
        if (relief && !known) continue;
        const { x: a, y: b } = this.pixel(p);
        if (!relief) {
          const kind = known ? biome(p, world.seed) : null;
          hex(g, a, b, r);
          g.fillStyle = known ? palette[kind] : '#d9cdb6';
          g.fill();
          g.strokeStyle = known ? '#52695873' : '#b3aa95';
          g.lineWidth = 0.8;
          g.stroke();
          if (!known) {
            g.fillStyle = '#5a6a677a';
            g.fillRect(a - 1, b - 1, 2, 2);
            continue;
          }
          terrainMark(g, kind, a, b, r);
          if (!lit) {
            hex(g, a, b, r);
            g.fillStyle = '#22323d82';
            g.fill();
          }
        }
        if (parks.has(key) || claims.has(key)) {
          hex(g, a, b, r * 0.89, tilt);
          g.strokeStyle = parks.has(key) ? '#2b7151' : '#a07c3d';
          g.lineWidth = 2;
          g.stroke();
        }
        if (ruins.has(key) && r > 22)
          label(g, '⚑', a + r * 0.39, b + r * 0.28, '#76472d', r * 0.43, true);
        if (r >= 20 && landmarkAt(p, world.seed))
          label(g, '✧', a + r * 0.42, b - r * 0.18, '#584225', r * 0.48, true);
        const res = resourceAt(p, world.seed),
          plot = relief && !lit ? null : plots.get(key);
        if (r >= 23 && !sites.size && (res || plot) &&
            (!relief || (plot && lit) || res === 'fur' || res === 'amber')) {
          const mark = plot
            ? { field: 'П', mine: 'Р', mill: 'Л' }[plot.type]
            : { grain: '•', fur: '◌', iron: '◆', amber: '◇' }[res];
          if (relief) {
            g.fillStyle = '#fff4d7e6';
            g.beginPath();
            g.arc(a - r * .46, b + r * .29, Math.max(6, r * .19), 0, Math.PI * 2);
            g.fill();
          }
          label(
            g,
            mark,
            a - r * 0.46,
            b + r * 0.29,
            plot ? '#7c3f18' : '#455e51',
            Math.max(9, r * 0.28),
            true
          );
        }
        if (used.has(key)) {
          g.fillStyle = '#31523b';
          g.beginPath();
          g.arc(a, b + r * 0.58 * tilt, pins.has(key) ? 4.1 : 2.4, 0, Math.PI * 2);
          g.fill();
          if (pins.has(key)) {
            g.strokeStyle = '#fff0c5';
            g.lineWidth = 1;
            g.stroke();
          }
        }
        if (sites.has(key)) {
          hex(g, a, b, r * 0.83, tilt);
          if (relief) {
            g.fillStyle = '#ffefc594';
            g.fill();
          }
          g.strokeStyle = '#f9eaca';
          g.lineWidth = 1.6;
          g.stroke();
          label(g, '+' + sites.get(key), a, b, '#0f382e', Math.round(r * 0.48), true);
        }
      }
    if (source && radius) {
      const cells = disc(source, radius),
        area = new Set(cells.map(idOf));
      g.setLineDash([4, 3]);
      for (const cell of cells) {
        const p = this.pixel(cell);
        neighbours(cell).forEach((n, i) => {
          if (area.has(idOf(n))) return;
          const a = vectors[(i + 1) % 6],
            b = vectors[(i + 2) % 6];
          line(
            g,
            [
              [p.x + a[0] * r, p.y + a[1] * r * tilt],
              [p.x + b[0] * r, p.y + b[1] * r * tilt]
            ],
            '#6e5938',
            2
          );
        });
      }
      g.setLineDash([]);
    }
    if (route?.length) {
      const points = route.map((p) => this.pixel(p));
      g.setLineDash([5, 4]);
      line(
        g,
        points.map((p) => [p.x, p.y]),
        '#fcedad',
        3
      );
      g.setLineDash([]);
      for (const p of points.slice(1)) {
        g.beginPath();
        g.arc(p.x, p.y, 3.5, 0, 7);
        g.fillStyle = '#72572d';
        g.fill();
        g.strokeStyle = '#ffde90';
        g.lineWidth = 1.5;
        g.stroke();
      }
    }
    for (const [key, d] of [...districts, ...planned]) {
      const p = this.pixel(d.at ?? d);
      if (relief) {
        if (!visible.has(key)) continue;
        p.x -= r * .42;
        p.y += r * .26;
      }
      hex(g, p.x, p.y, relief ? Math.max(9, r * .22) : r * 0.41);
      g.fillStyle = d.at ? '#dec991' : '#eae5ce';
      g.fill();
      g.strokeStyle = '#525c49';
      g.stroke();
      label(g, ITEMS[d.type].mark, p.x, p.y, '#34483b', Math.max(11, r * (relief ? .26 : .36)), true);
    }
    for (const v of world.villages) {
      if (relief) continue;
      const p = this.pixel(v),
        s = r * 0.37;
      g.beginPath();
      g.moveTo(p.x, p.y - s);
      g.lineTo(p.x + s, p.y);
      g.lineTo(p.x, p.y + s);
      g.lineTo(p.x - s, p.y);
      g.closePath();
      g.fillStyle = v.owner === world.me ? '#e9bd73' : v.owner === 'free' ? '#e6dfc8' : '#db9c86';
      g.fill();
      g.lineWidth = 1.6;
      g.strokeStyle = '#344743';
      g.stroke();
      label(g, 'Д', p.x, p.y, '#30423b', Math.max(9, r * 0.33), true);
    }
    for (const [key, c] of towns) {
      if (relief) continue;
      const { x, y } = this.pixel(c);
      hex(g, x, y, r * 0.54);
      g.fillStyle = c.owner === world.me ? '#e9bd73' : c.owner === 'free' ? '#e5dcc6' : '#da9381';
      g.fill();
      g.strokeStyle = '#253f3f';
      g.lineWidth = 2;
      g.stroke();
      label(g, '⌂', x, y - 1, '#2d3732', Math.max(15, r * 0.72), true);
      if (r >= 23) {
        g.font = '600 11px system-ui';
        const width = g.measureText(c.name).width + 10;
        g.fillStyle = '#283b3df0';
        g.fillRect(x - width / 2, y + r * 0.55, width, 15);
        label(g, c.name, x, y + r * 0.55 + 7, '#f4edda', 11, true);
      }
    }
    let enemyVisible = false;
    for (const [key, u] of units) {
      const p = this.pixel(u),
        over = towns.has(key) || world.villages.some((v) => idOf(v) === key),
        x = p.x + (over ? r * 0.43 : 0),
        y = p.y - (over ? r * 0.36 : 0),
        s = Math.max(8, r * 0.35);
      if (visible.has(key) && world.council?.e?.relations?.[u.owner] === 'war' && x >= 0 && x < w && y >= 0 && y < h) enemyVisible = true;
      if (relief && (!visible.has(key) || this.atlas.banners.some(b => b.id === u.id))) continue;
      g.beginPath();
      g.arc(x, y, s, 0, 7);
      g.fillStyle = u.owner === world.me ? '#23615c' : '#8d4940';
      g.fill();
      g.strokeStyle = '#f3e6c2';
      g.lineWidth = 1.8;
      g.stroke();
      label(g, ITEMS[u.type].mark, x, y, '#fff2cd', Math.max(10, r * 0.36), true);
    }
    if (relief) g.restore();
    setEnemyInView(enemyVisible);
    for (const [i, p] of [selected, cursor, this.keyAt].entries())
      if (p) {
        const { x, y } = this.pixel(p);
        if (relief && i < 2 && this.atlas.data.has(this.atlas.key(p))) continue;
        hex(g, x, y, r * (0.94 - i * 0.08), tilt);
        g.strokeStyle = i ? '#fff5cb' : '#724727';
        g.lineWidth = i ? 3 : 3.6;
        g.stroke();
        if (!i) {
          hex(g, x, y, r * 0.99, tilt);
          g.strokeStyle = '#f5d391';
          g.lineWidth = 2;
          g.stroke();
        }
      }
  }
}
