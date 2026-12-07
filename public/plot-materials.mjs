// Fallback face colours, edge lighting and fixed slots in the 4 × 3 surface atlas.
const finishes = {
  timber: ['#c58c53', '#81502f', '#3d2b29', '#f1b975', 0],
  palisade: ['#ba6350', '#823c3a', '#3c242d', '#efa58a', 1],
  grain: ['#d8ae50', '#a17a32', '#513e28', '#ffe4a0', 2],
  pasture: ['#9cac65', '#607a4a', '#2d493e', '#cdd692', 3],
  copper: ['#cb805a', '#8b4d43', '#442d36', '#f9b486', 4],
  iron: ['#8c9bae', '#536579', '#283849', '#c3dded', 5],
  amber: ['#e8a33f', '#a25e24', '#583427', '#ffe3a1', 6],
  jewel: ['#a78dbe', '#715780', '#3b354f', '#e7c3ed', 7],
  tide: ['#68bcb7', '#337784', '#203b52', '#b7e8d6', 8],
  shrine: ['#9ca5c2', '#606380', '#35364f', '#e1d7ef', 9],
  orchard: ['#abad63', '#798342', '#434725', '#eadca1', 10]
};

const resourceFinish = new Map();
for (const [finish, names] of Object.entries({
  grain: ['Wheat'],
  orchard: ['Bananas', 'Citrus', 'Sugar', 'Spices', 'Incense'],
  pasture: ['Cattle', 'Sheep', 'Deer', 'Horses', 'Furs', 'Cotton', 'Ivory', 'Truffles'],
  copper: ['Copper'],
  iron: ['Iron', 'Coal', 'Stone', 'Oil', 'Aluminum', 'Silver', 'Marble', 'Salt'],
  amber: ['Gold Ore', 'Jewelry'],
  jewel: ['Gems', 'Uranium', 'Dyes', 'Silk', 'Wine', 'Porcelain'],
  tide: ['Fish', 'Whales', 'Pearls', 'Crab']
})) {
  for (const name of names) resourceFinish.set(name, finish);
}

export function reliefFor(t) {
  if (!t) return null;
  if (t.v && (t.c || t.village || t.camp)) return t.camp || t.c?.siege ? 'palisade' : 'timber';
  if (t.landmark || (t.v && t.ruin)) return 'shrine';
  const deposit = t.n ? resourceFinish.get(t.n) || 'amber' : null;
  const work = t.v && t.work?.improvement;
  if (!work) return deposit;
  if (['Farm', 'Terrace farm', 'Polder'].includes(work)) return 'grain';
  if (work === 'Plantation') return 'orchard';
  if (['Camp', 'Pasture'].includes(work)) return 'pasture';
  if (['Mine', 'Quarry', 'Oil well'].includes(work)) return deposit || 'iron';
  if (['Fishing Boats', 'Offshore Platform'].includes(work)) return 'tide';
  if (['Fort', 'Citadel'].includes(work)) return 'palisade';
  if (['Holy site', 'Landmark', 'Moai'].includes(work)) return 'shrine';
  return 'timber';
}

// Keep one primary mark at map scale. Full plot contents remain available in the province card.
export function groundSymbol(t, occupied) {
  if (occupied) return null;
  if (t.landmark) return ['terrain', t.landmark];
  if (t.v && t.ruin) return ['improvements', 'Ancient ruins'];
  if (t.n) return ['resources', t.n];
  if (t.v && t.work?.improvement) return ['improvements', t.work.improvement];
  return null;
}

export function citySymbol(sieged, capital) {
  if (sieged) return 'Besieged walls';
  return capital ? 'Viking royal capital' : 'Fortified independent market town';
}
export const materialSlot = (kind) => finishes[kind][4];
export const inlayColour = (kind) => finishes[kind][1];
const corner = Array.from({ length: 6 }, (_, i) => [
  Math.sin((i * Math.PI) / 3),
  -Math.cos((i * Math.PI) / 3)
]);

function polygon(ctx, points, colour) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
}
const ring = (r, top = 0) => corner.map(([x, y]) => [x * r, y * r + top]);
const stamps = new Map();
function makeStamp(kind, variant, atlas) {
  const [light, base, deep, rim, slot] = finishes[kind];
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 208;
  const a = c.getContext('2d');
  a.translate(96, 104);
  const r = 77,
    top = -7,
    depth = 12,
    outer = ring(r, top),
    foot = ring(r, top + depth);
  a.shadowColor = '#132428c9';
  a.shadowBlur = 5;
  a.shadowOffsetX = 2.5;
  a.shadowOffsetY = 4;
  polygon(a, foot, deep);
  a.shadowColor = 'transparent';
  for (const i of [1, 2, 3]) {
    const j = (i + 1) % 6;
    polygon(a, [outer[i], outer[j], foot[j], foot[i]], deep);
    polygon(a, [outer[i], outer[j], foot[j], foot[i]], ['', '#ffffff09', '#030c122e', '#ffd68831'][i]);
  }
  a.translate(0, top);
  const lip = a.createLinearGradient(-55, -70, 56, 68);
  lip.addColorStop(0, '#fff0c6');
  lip.addColorStop(0.19, rim);
  lip.addColorStop(0.57, base);
  lip.addColorStop(1, deep);
  polygon(a, ring(r), lip);
  polygon(a, ring(r - 3.0), deep);
  const face = a.createLinearGradient(-42, -70, 38, 72);
  face.addColorStop(0, light);
  face.addColorStop(0.55, base);
  face.addColorStop(1, deep);
  polygon(a, ring(r - 4.6), face);
  if (atlas) {
    a.save();
    a.clip();
    const size = atlas.naturalWidth / 4;
    const crop = size * (0.82 + variant * 0.045);
    const offsets = [
      [0.18, 0.62],
      [0.77, 0.14],
      [0.45, 0.43]
    ];
    const [u, v] = offsets[variant];
    const left = (slot % 4) * size + (size - crop) * u;
    const top = Math.floor(slot / 4) * size + (size - crop) * v;
    // A stained playing surface leaves the brightest values to the movable pieces.
    a.globalAlpha = 0.68;
    a.drawImage(atlas, left, top, crop, crop, -r, -r, 2 * r, 2 * r);
    a.globalAlpha = 1;
    const stain = a.createRadialGradient(0, 4, 4, 0, 0, r);
    stain.addColorStop(0, '#2820196b');
    stain.addColorStop(0.72, '#38282042');
    stain.addColorStop(1, '#3828200a');
    a.fillStyle = stain;
    a.fillRect(-r, -r, r * 2, r * 2);
    a.restore();
  }
  return c;
}

export function raisedPlot(ctx, x, y, z, kind, grain, atlas) {
  const variant = grain % 3,
    key = kind + (atlas ? variant : '-base');
  if (!stamps.has(key)) stamps.set(key, makeStamp(kind, variant, atlas));
  const scale = z / 86;
  ctx.drawImage(stamps.get(key), x - 96 * scale, y - 104 * scale, 192 * scale, 208 * scale);
  return 7 * scale;
}
