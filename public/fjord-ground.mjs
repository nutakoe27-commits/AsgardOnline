// North is up. Edge 0 runs from the north tip towards the upper right.
// All joins are evaluated on the *shared* edge, even when one cell is off screen.
import { SIZE, col, row, tile, distance, edgeNeighbour, hash, water } from './league-map.mjs';

const colors = {
  Forest: ['#b2c596', '#8ead83'],
  Grassland: ['#d4d7a1', '#b2c684'],
  Plains: ['#e9d79c', '#d7bb79'],
  Hill: ['#d5cb93', '#c1ad77'],
  Mountain: ['#c5c6a9', '#a4b09a'],
  Desert: ['#ebcf98', '#cdac74'],
  Coast: ['#5ca49d', '#488991'],
  Ocean: ['#3b8388', '#2e737f'],
};
const tau = Math.PI * 2;
const points = Array.from({ length: 6 }, (_, i) => [Math.sin((tau * i) / 6), -Math.cos((tau * i) / 6)]);
const stroke = (a, path, ink, width) => {
  a.strokeStyle = ink;
  a.lineWidth = width;
  a.stroke(path);
};
function line(p, x, y, u, v) {
  p.moveTo(x, y);
  p.lineTo(u, v);
}
function corners(x, y, z, pitch) {
  return points.map(([u, v]) => [x + z * u, y + z * v * pitch]);
}
function polygon(vertices) {
  const shape = new Path2D();
  shape.moveTo(...vertices[0]);
  for (let i = 1; i < vertices.length; i++) shape.lineTo(...vertices[i]);
  shape.closePath();
  return shape;
}
function rim(a, cell, i, d, light) {
  const [x, y] = cell.corners[i],
    [u, v] = cell.corners[(i + 1) % 6];
  const edge = new Path2D();
  line(edge, x, y, u, v);
  // Fine, broken wave fronts between the rocks and the deeper part of the bay.
  const dx = u - x,
    dy = v - y,
    nx = (x + u - 2 * cell.x) * 0.5,
    ny = (y + v - 2 * cell.y) * 0.5;
  const foam = new Path2D();
  for (let n = 0; n < 3; n++) {
    const off = 0.16 + n * 0.085,
      length = n === 1 ? 0.7 : 0.45;
    const t = (((cell.seed >>> (n * 5)) % 9) / 9) * (1 - length);
    const px = x + dx * t + nx * off,
      py = y + dy * t + ny * off;
    foam.moveTo(px, py);
    foam.quadraticCurveTo(
      px + dx * length * 0.45 + nx * 0.07,
      py + dy * length * 0.45 + ny * 0.07,
      px + dx * length,
      py + dy * length
    );
  }
  stroke(a, foam, '#f1f5ce93', Math.max(0.7, d * 0.022));
  // A low shelf of broken rock. Only the faces facing the viewer have thickness.
  const depth = i === 2 || i === 3 ? d * 0.18 : 0;
  if (depth) {
    const face = polygon([
      [x, y],
      [u, v],
      [u, v + depth],
      [x, y + depth],
    ]);
    a.fillStyle = i === 3 ? '#a68862' : '#6a6c58';
    a.fill(face);
    const facets = new Path2D();
    for (let n = 0; n < 6; n++) {
      const t = n / 6,
        px = x + (u - x) * t,
        py = y + (v - y) * t;
      facets.moveTo(px, py);
      facets.lineTo(px + (u - x) * 0.13, py + (v - y) * 0.13);
      facets.lineTo(px + (u - x) * 0.08, py + (v - y) * 0.08 + depth * (0.55 + (n % 3) * 0.18));
    }
    a.fillStyle = i === 3 ? '#d8bd8a' : '#aa9872';
    a.fill(facets);
    const foot = new Path2D();
    line(foot, x, y + depth, u, v + depth);
    stroke(a, foot, '#225769', Math.max(1.2, d * 0.066));
    stroke(a, foot, light, Math.max(0.7, d * 0.028));
  }
  stroke(a, edge, '#314e47', Math.max(1, d * 0.062));
  stroke(a, edge, '#f7dfa7', Math.max(0.65, d * 0.031));
}
function tracks(cell, paths, z, pitch, seed) {
  const { x, y, t, adj, corners: c } = cell;
  const { river, road, bridge, posts } = paths;
  const routes = [],
    crossings = [];
  for (let i = 0; i < 6; i++) {
    const other = adj[i];
    if (!other?.v) continue;
    const [xa, ya] = c[i],
      [xb, yb] = c[(i + 1) % 6];
    const end = [(xa + xb) / 2, (ya + yb) / 2];
    if (t.river && (other.river || water(other.g))) crossings.push(end);
    if ((t.work?.road && (other.work?.road || other.c)) || (t.c && other.work?.road)) routes.push(end);
  }
  const link = (path, ends, bend) => {
    ends.forEach(([u, v], j) => {
      const s = j % 2 ? -bend : bend;
      path.moveTo(x, y);
      path.bezierCurveTo(
        x + (u - x) * 0.3 + (v - y) * s,
        y + (v - y) * 0.3 - (u - x) * s,
        u - (u - x) * 0.33,
        v - (v - y) * 0.33,
        u,
        v
      );
    });
  };
  if (t.river) {
    if (!crossings.length)
      crossings.push([x - z * 0.33, y - z * 0.27 * pitch], [x + z * 0.35, y + z * 0.24 * pitch]);
    link(river, crossings, 0.23 + (seed % 5) * 0.045);
  }
  link(road, routes, 0);
  if (t.bridge) {
    const [u, v] = routes[0] ?? [x + z, y];
    const angle = Math.atan2(v - y, u - x),
      dx = Math.cos(angle) * z * 0.29,
      dy = Math.sin(angle) * z * 0.29;
    line(bridge, x - dx, y - dy, x + dx, y + dy);
    for (const dir of [-1, 1])
      for (const side of [-1, 1]) {
        const px = x + dir * dx * 0.92 - side * dy * 0.4,
          py = y + dir * dy * 0.92 + side * dx * 0.4;
        line(posts, px, py, px, py - z * 0.085);
      }
  }
}
function fieldMarks(a, cell, d, detail) {
  const { x, y, t, seed } = cell;
  const sea = water(t.g);
  const marks = new Path2D(),
    glints = new Path2D();
  for (let i = 0; i < (detail === 'far' ? 3 : 10); i++) {
    const r = hash(seed, i, 3);
    const px = x + d * ((r % 100) * 0.012 - 0.6),
      py = y + d * (((r >> 9) & 127) * 0.007 - 0.45);
    const length = d * (0.055 + (r % 7) * 0.016);
    const mark = r % 3 ? marks : glints;
    if (sea) {
      mark.moveTo(px - length, py);
      mark.quadraticCurveTo(px - length * 0.4, py + 0.033 * d, px, py);
      mark.quadraticCurveTo(px + length * 0.4, py - 0.033 * d, px + length, py);
    } else line(mark, px, py, px + length, py - (i % 3) * 0.015 * d);
  }
  stroke(a, marks, sea ? '#124e6154' : '#64673142', Math.max(0.6, d * 0.018));
  stroke(a, glints, sea ? '#cbf0dada' : '#fff1c195', Math.max(0.8, d * 0.028));
}

// Unknown land is neutral paper. Its appearance never depends on hidden terrain.
function parchment(a, w, h) {
  const wash = a.createRadialGradient(w * 0.48, h * 0.42, 0, w * 0.5, h * 0.45, Math.hypot(w, h) * 0.61);
  wash.addColorStop(0, '#e1debf');
  wash.addColorStop(0.72, '#d3cfb1');
  wash.addColorStop(1, '#bdb99c');
  a.fillStyle = wash;
  a.fillRect(0, 0, w, h);
}

// A zoomed-out viewport may extend beyond the server's 20-ring response.
// Cover it with the same neutral grid as unknown cells, even during a drag.
// No extra queries, terrain generation or data entries for picking.
function visibleKeys(chart, w, h) {
  const { x, y, z, pitch, arena } = chart;
  const step = Math.sqrt(3);
  const span = w / (2 * z) + 2;
  const top = Math.max(0, Math.floor((y - (h / (2 * z) + 2) / pitch) / 1.5));
  const bottom = Math.min(SIZE - 1, Math.ceil((y + (h / (2 * z) + 2.7) / pitch) / 1.5));
  const keys = [];
  for (let r = top; r <= bottom; r++) {
    const offset = (r & 1) / 2;
    const left = Math.max(0, Math.ceil((x - span) / step - offset));
    const right = Math.min(SIZE - 1, Math.floor((x + span) / step - offset));
    for (let c = left; c <= right; c++) {
      const k = tile(c, r);
      if (!arena || distance(k, arena.center) <= arena.radius) keys.push(k);
    }
  }
  return keys;
}

export function paintSurface(chart, w, h, detail) {
  const a = chart.a,
    z = chart.z,
    pitch = chart.pitch,
    d = z * pitch;
  a.lineJoin = 'round';
  a.lineCap = 'round';
  parchment(a, w, h);
  const cells = [],
    grid = new Path2D(),
    own = new Path2D(),
    foreign = new Path2D(),
    mist = new Path2D();
  const paths = { river: new Path2D(), road: new Path2D(), bridge: new Path2D(), posts: new Path2D() };
  const edges = [],
    fogGrid = new Path2D();
  // Reuse a single polygon per frame. Appending all its segments individually
  // makes constructing the combined path expensive at the widest zoom.
  const fogHex = polygon(corners(0, 0, z, pitch));
  const translation = new DOMMatrix();
  for (const k of visibleKeys(chart, w, h)) {
    const t = chart.data.get(k);
    const [x, y] = chart.screenPoint(k, w, h);
    if (!t?.v || t.g === 'Fog') {
      translation.e = x;
      translation.f = y;
      fogGrid.addPath(fogHex, translation);
      continue;
    }
    const c = corners(x, y, z, pitch),
      shape = polygon(c);
    const seed = hash(col(t.k), row(t.k), 1);
    const adj = points.map((_, i) => chart.data.get(edgeNeighbour(col(t.k), row(t.k), i)));
    const cell = { t, x, y, corners: c, seed, adj, shape };
    cells.push(cell);
    const [hi, lo] = colors[t.g] || colors.Plains;
    const wash = a.createLinearGradient(x - z * 0.55, y - d, x + z * 0.5, y + d);
    wash.addColorStop(0, hi);
    wash.addColorStop(1, lo);
    a.fillStyle = wash;
    stroke(a, shape, lo, 1.25);
    a.fill(shape);
    fieldMarks(a, cell, d, detail);
    for (let i = 0; i < 6; i++) {
      const n = adj[i],
        p = c[i],
        q = c[(i + 1) % 6];
      if (!n?.v) line(mist, ...p, ...q);
      if (n?.v && !water(t.g) && water(n.g)) edges.push([cell, i]);
      if (t.owner && t.owner !== n?.owner && (t.owner === 1 || n?.owner !== 1))
        line(t.owner === 1 ? own : foreign, ...p, ...q);
      if (i < 3 || !n?.v) line(grid, ...p, ...q);
    }
    tracks(cell, paths, z, pitch, seed);
  }
  stroke(a, fogGrid, '#665f4519', 0.7);
  for (const [width, alpha] of [
    [0.78, '12'],
    [0.46, '21'],
    [0.21, '31'],
  ])
    stroke(a, mist, '#e8e1c4' + alpha, d * width);
  const shelf = new Path2D();
  for (const [cell, i] of edges) line(shelf, ...cell.corners[i], ...cell.corners[(i + 1) % 6]);
  stroke(a, shelf, '#fcf8c826', z * 0.47);
  stroke(a, shelf, '#e0f7d88a', z * 0.24);
  stroke(a, shelf, '#ffffdf', z * 0.083);
  for (const [cell, i] of edges) rim(a, cell, i, z, '#fcf5c5');
  for (const [width, col] of [
    [0.173, '#506c58'],
    [0.135, '#f5d894'],
    [0.105, '#4e939e'],
    [0.036, '#a8ddd0'],
  ])
    stroke(a, paths.river, col, Math.max(0.55, z * width));
  stroke(a, paths.road, '#89643d', Math.max(1.8, z * 0.127));
  stroke(a, paths.road, '#eed194', Math.max(0.9, z * 0.077));
  a.lineCap = 'butt';
  stroke(a, paths.bridge, '#353f38', z * 0.29);
  stroke(a, paths.bridge, '#be8148', z * 0.19);
  a.setLineDash([z * 0.04, z * 0.055]);
  stroke(a, paths.bridge, '#f0c687', z * 0.18);
  a.setLineDash([]);
  a.lineCap = 'round';
  stroke(a, paths.posts, '#424135', z * 0.069);
  stroke(a, paths.posts, '#e1ba7a', z * 0.026);
  stroke(a, grid, chart.targeting ? '#273f4166' : '#253e373f', 0.78);
  for (const cell of cells) {
    if (cell.t.overlay) {
      a.fillStyle = cell.t.overlay + '63';
      a.fill(cell.shape);
      stroke(a, cell.shape, cell.t.overlay, 1.6);
    }
    if (cell.t.rememberedOnly) {
      a.fillStyle = '#efe4c35c';
      a.fill(cell.shape);
    }
  }
  for (const [path, color] of [
    [own, '#225c57'],
    [foreign, '#8f402d'],
  ]) {
    stroke(a, path, '#fff2c2bf', Math.min(5, z * 0.13));
    stroke(a, path, color, Math.min(2.6, z * 0.068));
  }
  return cells;
}

export function paintFocus(chart, w, h) {
  const { a, z, pitch } = chart;
  const ring = (k, factor = 1) => polygon(corners(...chart.screenPoint(k, w, h), z * factor, pitch));
  const options = new Set(chart.exits);
  if (chart.targeting)
    for (const k of options) {
      const path = ring(k, 0.94);
      a.fillStyle = '#ffe79324';
      a.fill(path);
      stroke(a, path, '#21534399', 1.2);
      const [x, y] = chart.screenPoint(k, w, h);
      const dot = new Path2D();
      dot.arc(x, y + z * pitch * 0.62, Math.max(1.7, z * 0.065), 0, tau);
      a.fillStyle = '#ffec9c';
      a.fill(dot);
      stroke(a, dot, '#215343', 1);
    }
  const focus = chart.focus;
  if (chart.data.has(focus) && !chart.targeting) {
    const path = ring(focus, 0.98);
    stroke(a, path, '#173c42', 4.2);
    stroke(a, path, '#ffe89a', 2.2);
  }
  const destination = chart.plan?.path?.at(-1);
  if (chart.targeting && destination != null) {
    const path = ring(destination, 0.97);
    stroke(a, path, '#163d40', 4);
    stroke(a, path, '#ffed97', 2.2);
  }
  const pointer = chart.relief.pointer;
  if (!pointer || (chart.dragged && chart.pointers.size)) return;
  const k = chart.pickAt(...pointer).k;
  if (k < 0 || k === destination || (k === focus && chart.targeting)) return;
  const path = ring(k, 0.92),
    blocked = chart.targeting && !options.has(k);
  a.setLineDash(blocked ? [4, 3] : []);
  stroke(a, path, blocked ? '#873623' : '#193d40', 3.3);
  stroke(a, path, blocked ? '#ffbf95' : '#ffffdf', 1.45);
  a.setLineDash([]);
  if (chart.pointers.size) {
    a.fillStyle = '#fff4c056';
    a.fill(path);
  }
  if (blocked) {
    const [x, y] = chart.screenPoint(k, w, h),
      r = z * 0.16;
    const no = new Path2D();
    line(no, x - r, y - r, x + r, y + r);
    line(no, x + r, y - r, x - r, y + r);
    stroke(a, no, '#fff4cd', 4);
    stroke(a, no, '#873623', 2);
  }
}
