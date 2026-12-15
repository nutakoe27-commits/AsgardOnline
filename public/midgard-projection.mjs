// The existing Chart camera stores coordinates in units of one hex radius.
// Models use the distance between two neighbouring centres as their unit.
import { col, row, tile } from './league-map.mjs';

export const SQ = Math.sqrt(3);
export const east = k => col(k) + (row(k) & 1) * .5;
export const south = k => row(k) * SQ * .5;

export function nearestTile(x, z) {
  const cy = Math.round(z * 2 / SQ);
  let best = -1, distance = 1 / 3 + 1e-8;
  for (let r = cy - 1; r <= cy + 1; r++) {
    const cx = x - (r & 1) * .5;
    for (let c = Math.floor(cx); c <= Math.ceil(cx); c++) {
      const k = tile(c, r);
      if (k < 0) continue;
      const d = (cx - c) ** 2 + (z - r * SQ / 2) ** 2;
      if (d < distance - 1e-9) { distance = d; best = k; }
    }
  }
  return best;
}

export function projection(chart) {
  const w = chart.el.clientWidth, h = chart.el.clientHeight;
  const scale = chart.z * SQ, x = chart.x / SQ, z = chart.y / SQ;
  // Fixed north and fixed pitch, including at strategic zoom.
  const elevation = 56 * Math.PI / 180;
  const sin = Math.sin(elevation), cos = Math.cos(elevation);
  const level = .11;
  function screen(px, pz, y = level) {
    return [w / 2 + scale * (px - x),
      h / 2 + scale * ((pz - z) * sin - (y - level) * cos)];
  }
  function offset(dx, dy) {
    return [dx / scale, dy / (sin * scale)];
  }
  function ground(mx, my, y = level) {
    const [dx,dz] = offset(mx - w / 2, my - h / 2 + (y - level) * cos * scale);
    return [x + dx, z + dz];
  }
  const spanX = w / (2 * scale);
  const spanZ = (h / sin) / (2 * scale);
  const radius = Math.max(12, Math.min(20, Math.ceil(Math.max(spanZ*2/SQ, spanX+spanZ/SQ) + 2.5)));
  return {x,z,w,h,scale,sin,cos,level,spanX,spanZ,radius,screen,ground,offset};
}

// Keep both far corners inside the server's 20-ring disk, with room for
// elevated geometry, half a cell of centre rounding and a prefetch margin.
export function minimumZoom(el) {
  const size = {el,x:0,y:0,z:16};
  for (; size.z<170;size.z++) {
    const {spanX,spanZ}=projection(size);
    if (Math.max(2*spanZ/SQ,spanX+spanZ/SQ) <= 17.5) break;
  }
  return size.z;
}
