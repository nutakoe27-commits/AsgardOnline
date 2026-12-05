import { rules as R } from './unciv-rules.mjs';
import { unitMark } from './league-world.mjs';
import { SIZE, tile, col, row, ground, freeTown, hash, startHex } from './league-map.mjs';
export const colors = {
  Grassland: '#86aa76',
  Plains: '#b3b779',
  Forest: '#609172',
  Hill: '#a8a383',
  Mountain: '#a59880',
  Coast: '#477b80',
  Ocean: '#315e6b',
  Desert: '#b19d75'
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
  constructor(canvas, onPick, onPan) {
    this.el = canvas;
    this.a = canvas.getContext('2d');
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
      });
    };
    new ResizeObserver(this.draw).observe(canvas);
    const point = (e) => {
      const b = canvas.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top];
    };
    canvas.onpointerdown = (e) => {
      const p = point(e);
      canvas.setPointerCapture(e.pointerId);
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
        if (len(old) > 5) this.zoom(len(p) / len(old));
        this.dragged = true;
      } else {
        const dx = p[0] - old[0],
          dy = p[1] - old[1];
        if (Math.hypot(p[0] - this.dragOrigin[0], p[1] - this.dragOrigin[1]) > 4) this.dragged = true;
        if (this.dragged) {
          this.x -= dx / this.z;
          this.y -= dy / this.z;
          this.clamp();
          this.draw();
        }
      }
    };
    canvas.onpointerup = (e) => {
      const p = point(e);
      this.pointers.delete(e.pointerId);
      if (!this.dragged) {
        const label = this.banners?.find(
          (b) => Math.abs(p[0] - b.x) <= b.w / 2 && Math.abs(p[1] - b.y) <= 9
        );
        const k = label?.k ?? this.hit(...p);
        if (k >= 0) onPick(k, !!label);
      } else if (!this.pointers.size) this.shifted();
    };
    canvas.onpointercancel = (e) => {
      this.pointers.delete(e.pointerId);
      this.dragged = true;
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      const [mx, my] = point(e);
      this.zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, mx, my);
    };
    canvas.onkeydown = (e) => {
      const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[
        e.key
      ];
      if (step) {
        e.preventDefault();
        const k = tile(col(this.focus) + step[0], row(this.focus) + step[1]);
        if (k >= 0) {
          this.go(k);
          onPick(k);
        }
      } else if (['+', '='].includes(e.key)) this.zoom(1.2);
      else if (e.key === '-') this.zoom(1 / 1.2);
    };
  }
  clamp() {
    this.x = Math.max(0, Math.min(SQ * (SIZE - 0.5), this.x));
    this.y = Math.max(0, Math.min(1.5 * (SIZE - 1), this.y));
  }
  shifted() {
    const k = nearest(this.x, this.y);
    if (k >= 0) this.onPan(k);
  }
  hit(x, y) {
    return nearest(
      this.x + (x - this.el.clientWidth / 2) / this.z,
      this.y + (y - this.el.clientHeight / 2) / this.z
    );
  }
  zoom(f, mx = this.el.clientWidth / 2, my = this.el.clientHeight / 2) {
    const old = this.z;
    this.z = Math.max(16, Math.min(80, old * f));
    this.x += (mx - this.el.clientWidth / 2) * (1 / old - 1 / this.z);
    this.y += (my - this.el.clientHeight / 2) * (1 / old - 1 / this.z);
    this.clamp();
    this.draw();
    this.shifted();
  }
  go(k) {
    this.focus = k;
    [this.x, this.y] = center(k);
    this.draw();
    this.shifted();
  }
  update(s) {
    this.preview = !s.me;
    this.s = s;
    this.data = new Map((s.tiles || []).map((t) => [t.k, t]));
    this.draw();
  }
  overview() {
    const mini = document.getElementById('mini');
    if (mini.hidden) return;
    const a = mini.getContext('2d'),
      w = mini.width,
      h = mini.height,
      focus = this.s?.me?.home ?? startHex(1);
    // At continent scale, explored hexes remain legible even on a one-million-cell map.
    const span = this.overviewWorld ? SIZE : 64,
      k = nearest(this.x, this.y),
      cx = k >= 0 ? col(k) : col(focus),
      cy = k >= 0 ? row(k) : row(focus);
    const left = Math.max(0, Math.min(SIZE - span, cx - span / 2)),
      top = Math.max(0, Math.min(SIZE - span, cy - span / 2));
    a.fillStyle = '#162737';
    a.fillRect(0, 0, w, h);
    a.strokeStyle = '#32495b';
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
      a.fillStyle = colors[t.g] || '#789371';
      a.fillRect(
        ((col(t.k) - left) * w) / span,
        ((row(t.k) - top) * h) / span,
        w / span + 1,
        h / span + 1
      );
    }
    for (const c of this.s?.me?.cities || []) {
      a.fillStyle = '#f4c679';
      a.fillRect(((col(c.k) - left) * w) / span - 1, ((row(c.k) - top) * h) / span - 1, 4, 4);
    }
    const vw = ((this.el.clientWidth / (this.z * 1.732)) * w) / span,
      vh = ((this.el.clientHeight / (this.z * 1.5)) * h) / span;
    a.strokeStyle = '#e8d8af';
    a.lineWidth = 1;
    a.strokeRect(((cx - left) * w) / span - vw / 2, ((cy - top) * h) / span - vh / 2, vw, vh);
    mini.onclick = (e) => {
      const b = mini.getBoundingClientRect(),
        k = tile(
          Math.min(SIZE - 1, Math.floor(left + ((e.clientX - b.left) / b.width) * span)),
          Math.min(SIZE - 1, Math.floor(top + ((e.clientY - b.top) / b.height) * span))
        );
      if (k >= 0) this.go(k);
    };
  }
  paint() {
    const { el, a, z } = this,
      w = el.clientWidth,
      h = el.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !h) return;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    a.setTransform(dpr, 0, 0, dpr, 0, 0);
    a.fillStyle = '#152d33';
    a.fillRect(0, 0, w, h);
    const px = (x, y) => [
      (SQ * (x + (y % 2) * 0.5) - this.x) * z + w / 2,
      (1.5 * y - this.y) * z + h / 2
    ];
    const [minX, minY] = [
      Math.floor((this.x - w / 2 / z) / SQ) - 2,
      Math.floor((this.y - h / 2 / z) / 1.5) - 1
    ];
    this.banners = [];
    const marked = [],
      labels = [];
    for (let y = Math.max(0, minY); y <= Math.min(SIZE - 1, minY + h / (z * 1.5) + 4); y++)
      for (let x = Math.max(0, minX); x <= Math.min(SIZE - 1, minX + w / (z * SQ) + 5); x++) {
        const k = tile(x, y),
          t = this.data.get(k),
          [sx, sy] = px(x, y),
          g = this.preview ? ground(k, 337) : t?.g,
          grain = hash(x, y, 1) % 11;
        outline(a, sx, sy, z + 0.35);
        a.fillStyle = g ? colors[g] || colors.Plains : grain < 4 ? '#1c303d' : '#1e333e';
        a.fill();
        a.strokeStyle = g ? '#293f3d46' : '#60736c28';
        a.lineWidth = 0.8;
        a.stroke();
        if (!g) {
          if (grain < 2) {
            a.fillStyle = '#76908636';
            a.fillRect(sx - 2, sy, 4, 0.8);
          }
          continue;
        }
        a.strokeStyle = '#243f3f80';
        a.lineWidth = Math.max(1, z * 0.036);
        a.fillStyle = '#2c574b';
        if (g === 'Forest') {
          for (const [dx, dy] of [
            [-0.25, 0.14],
            [0.02, -0.12],
            [0.27, 0.17]
          ]) {
            a.beginPath();
            a.moveTo(sx + z * dx, sy + z * (dy - 0.23));
            a.lineTo(sx + z * (dx - 0.13), sy + z * (dy + 0.13));
            a.lineTo(sx + z * (dx + 0.13), sy + z * (dy + 0.13));
            a.closePath();
            a.fill();
          }
        }
        if (g === 'Mountain' || g === 'Hill') {
          for (const d of [-0.18, 0.17]) {
            a.beginPath();
            a.moveTo(sx + z * (d - 0.21), sy + z * 0.16);
            a.lineTo(sx + z * d, sy - z * (g === 'Hill' ? 0.1 : 0.35));
            a.lineTo(sx + z * (d + 0.22), sy + z * 0.16);
            a.stroke();
          }
        }
        if (g === 'Ocean' || g === 'Coast') {
          a.strokeStyle = '#8fb7b657';
          a.beginPath();
          a.moveTo(sx - z * 0.28, sy + 0.5);
          a.quadraticCurveTo(sx - z * 0.1, sy - 3, sx, sy);
          a.quadraticCurveTo(sx + z * 0.11, sy + 2, sx + z * 0.25, sy - 1);
          a.stroke();
        }
        if (t?.river) {
          a.strokeStyle = '#87c1bf';
          a.lineWidth = 2;
          a.beginPath();
          a.moveTo(sx - z * 0.8, sy);
          a.quadraticCurveTo(sx, sy - z * 0.3, sx + z * 0.8, sy + z * 0.15);
          a.stroke();
        }
        if (t?.landmark) {
          a.fillStyle = '#f7dc9c';
          a.font = 'bold ' + Math.max(11, z * 0.45) + 'px Georgia';
          a.textAlign = 'center';
          a.fillText('✦', sx, sy);
        }
        if (t?.owner) {
          const offset = y & 1,
            next = [
              [offset, -1],
              [1, 0],
              [offset, 1],
              [offset - 1, 1],
              [-1, 0],
              [offset - 1, -1]
            ];
          a.strokeStyle = t.owner === this.s.me.seat ? '#eac176' : '#cb8068';
          a.lineWidth = Math.max(2, z * 0.064);
          for (let i = 0; i < 6; i++) {
            const [dx, dy] = next[i];
            if (this.data.get(tile(x + dx, y + dy))?.owner === t.owner) continue;
            const angle = ((i * 60 - 90) * Math.PI) / 180,
              to = angle + Math.PI / 3;
            a.beginPath();
            a.moveTo(sx + Math.cos(angle) * (z - 1), sy + Math.sin(angle) * (z - 1));
            a.lineTo(sx + Math.cos(to) * (z - 1), sy + Math.sin(to) * (z - 1));
            a.stroke();
          }
        }
        if (t?.work?.road) {
          a.strokeStyle = '#d8c59b';
          a.setLineDash([3, 3]);
          a.beginPath();
          a.moveTo(sx - z * 0.65, sy);
          a.lineTo(sx + z * 0.65, sy);
          a.stroke();
          a.setLineDash([]);
        }
        if (t?.n || t?.work?.improvement || t?.ruin) {
          a.font = 'bold ' + Math.max(10, z * 0.34) + 'px Georgia';
          a.fillStyle = '#ffebbd';
          a.textAlign = 'center';
          a.fillText(t?.work?.improvement ? '▥' : t?.ruin ? '⌘' : '◆', sx + z * 0.47, sy + z * 0.48);
        }
        if (t && !t.v) {
          outline(a, sx, sy, z);
          a.fillStyle = '#172f3990';
          a.fill();
        }
        if (
          t?.c ||
          t?.village ||
          t?.camp ||
          t?.raider ||
          t?.units?.length ||
          (this.preview && freeTown(k))
        )
          marked.push({ t: t || { k, c: { owner: 0, name: 'Бирка' } }, sx, sy });
        if (this.focus === k && !this.preview) {
          outline(a, sx, sy, z - 2);
          a.lineWidth = 2.4;
          a.strokeStyle = '#ffe4a3';
          a.stroke();
        }
      }
    for (const { t, sx, sy } of marked) {
      const c = t.c,
        u = t.units?.find((v) => v.id === this.unit) || t.units?.[0],
        owner = c ? c.owner : u?.owner || t.owner,
        ink = !owner ? '#cdd3bc' : owner === this.s?.me?.seat ? '#f4cf88' : '#eca28c',
        r = z * 0.29;
      const marker = (x, y, r, mark, fill) => {
        a.beginPath();
        a.arc(x, y, r, 0, Math.PI * 2);
        a.fillStyle = '#102431';
        a.fill();
        a.strokeStyle = ink;
        a.lineWidth = 2;
        a.stroke();
        a.beginPath();
        a.arc(x, y, r - 3, 0, Math.PI * 2);
        a.fillStyle = fill;
        a.fill();
        a.fillStyle = ink;
        a.textAlign = 'center';
        a.textBaseline = 'middle';
        a.font = 'bold ' + Math.max(12, r * 1.37) + 'px Georgia';
        a.fillText(mark, x, y);
      };
      if (c) {
        a.fillStyle = '#374840';
        a.strokeStyle = ink;
        a.lineWidth = 1.5;
        outline(a, sx, sy, z * 0.38);
        a.fill();
        a.stroke();
        a.font = 'bold ' + z * 0.52 + 'px Georgia';
        a.fillStyle = ink;
        a.textAlign = 'center';
        a.textBaseline = 'middle';
        a.fillText('♜', sx, sy);
        if (c.siege) {
          const fraction = Math.min(
            1,
            Math.max(0, (this.s.season.now - c.siege.start) / (c.siege.ready - c.siege.start))
          );
          a.lineWidth = 4;
          a.strokeStyle = '#442c35';
          a.beginPath();
          a.arc(sx, sy, z * 0.49, 0, 2 * Math.PI);
          a.stroke();
          a.strokeStyle = '#ffb478';
          a.beginPath();
          a.arc(sx, sy, z * 0.49, -Math.PI / 2, -Math.PI / 2 + fraction * 2 * Math.PI);
          a.stroke();
        }
        labels.push([(c.siege ? '⚔ ' : '') + c.name, sx, sy + z * 0.46, t.k, c.pop]);
      }
      if (u) {
        const x = c ? sx + z * 0.33 : sx,
          y = c ? sy - z * 0.3 : sy;
        marker(
          x,
          y,
          c ? r * 0.82 : r,
          unitMark(u.type),
          u.owner === this.s?.me?.seat ? '#355668' : '#785247'
        );
        if (u.reloadUntil) {
          const fraction = (this.s.season.now - u.reloadStart) / (u.reloadUntil - u.reloadStart);
          a.beginPath();
          a.strokeStyle = '#ffb478';
          a.lineWidth = 3;
          a.arc(
            x,
            y,
            r + 3,
            -Math.PI / 2,
            -Math.PI / 2 + Math.max(0, Math.min(1, fraction)) * 2 * Math.PI
          );
          a.stroke();
        }
        if (u.hp < 100) {
          a.fillStyle = '#532e33';
          a.fillRect(x - r, y + r + 2, 2 * r, 3);
          a.fillStyle = '#b1d6bb';
          a.fillRect(x - r, y + r + 2, (2 * r * u.hp) / 100, 3);
        }
        if (t.units.length > 1) {
          a.fillStyle = ink;
          a.beginPath();
          a.arc(x + r * 0.78, y - r * 0.75, 6, 0, 2 * Math.PI);
          a.fill();
          a.fillStyle = '#1e3341';
          a.font = 'bold 9px system-ui';
          a.fillText(String(t.units.length), x + r * 0.78, y - r * 0.75);
        }
      } else if (!c) marker(sx, sy, r, t.village ? '⚒' : '⚐', t.village ? '#635640' : '#744b42');
      if (t.village) labels.push(['Рудничный посёлок', sx, sy + z * 0.46, t.k]);
    }
    for (const [name, x, y, k, pop] of labels) {
      a.font = '600 ' + Math.max(11, z * 0.28) + 'px system-ui';
      a.textAlign = 'center';
      a.textBaseline = 'middle';
      const label = (pop ? pop + '  ' : '') + name,
        size = a.measureText(label).width + 15;
      this.banners.push({ k, x, y, w: size });
      a.fillStyle = '#213a45f5';
      a.fillRect(x - size / 2, y - 9, size, 18);
      a.strokeStyle = '#d4b67e';
      a.lineWidth = 1;
      a.strokeRect(x - size / 2, y - 9, size, 18);
      a.fillStyle = '#fff1d1';
      a.fillText(label, x, y);
    }
    const own = this.s?.me?.units.find((u) => u.id === this.unit);
    const trace = this.planned?.length ? this.planned : own?.path;
    if (own && trace?.length) {
      a.beginPath();
      for (const [i, k] of [own.k, ...trace].entries()) {
        const [x, y] = px(col(k), row(k));
        i ? a.lineTo(x, y) : a.moveTo(x, y);
      }
      a.strokeStyle = '#ffe09b';
      a.lineWidth = 3;
      a.setLineDash([5, 5]);
      a.stroke();
      a.setLineDash([]);
    }
    a.textBaseline = 'alphabetic';
    if (this.yields && !this.preview) {
      a.font = 'bold ' + Math.max(9, z * 0.26) + 'px system-ui';
      a.fillStyle = '#f9f0d8';
      a.textAlign = 'center';
      for (const t of this.data.values()) {
        if (!t.v || t.c || t.units.length) continue;
        const [x, y] = px(col(t.k), row(t.k)),
          sources = [R.terrain[t.g], R.resources[t.n], R.improvements[t.work?.improvement]];
        const n = (key) => sources.reduce((v, d) => v + (d?.[key] || 0), 0);
        a.fillText(
          [
            ['П', n('food')],
            ['М', n('production')],
            ['З', n('gold')]
          ]
            .filter(([, v]) => v)
            .map(([l, v]) => v + l)
            .join(' '),
          x,
          y + z * 0.62
        );
      }
    }
    this.overview();
  }
}
