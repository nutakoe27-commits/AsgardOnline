// Matte surfaces keep the painted miniatures in focus on both maps.
const finishes = {
  timber: '#8b7969',
  palisade: '#927770',
  grain: '#a39470',
  pasture: '#808974',
  copper: '#a28472',
  iron: '#78838a',
  amber: '#a48d70',
  jewel: '#8b8191',
  tide: '#738e8e',
  shrine: '#858798',
  orchard: '#929478'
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
export const inlayColour = (kind) => finishes[kind];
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
function makeStamp(kind) {
  const base = inlayColour(kind);
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 208;
  const a = c.getContext('2d');
  a.translate(96, 104);
  const r = 77, top = -7;
  const outer = ring(r, top), foot = ring(r, top + 10);

  a.shadowColor = '#20292952';
  a.shadowBlur = 4;
  a.shadowOffsetX = 1.5;
  a.shadowOffsetY = 3;
  polygon(a, foot, base);
  a.shadowColor = 'transparent';
  const sideShades = ['#2029282e', '#20292838', '#20292822'];
  for (let i = 1; i <= 3; i++) {
    const j = (i + 1) % 6;
    polygon(a, [outer[i], outer[j], foot[j], foot[i]], sideShades[i - 1]);
  }
  polygon(a, outer, base);
  a.strokeStyle = '#f4eddb2e';
  a.lineWidth = 1;
  a.stroke();
  return c;
}

export function raisedPlot(ctx, x, y, z, kind) {
  if (!stamps.has(kind)) stamps.set(kind, makeStamp(kind));
  const scale = z / 86;
  ctx.drawImage(stamps.get(kind), x - 96 * scale, y - 104 * scale, 192 * scale, 208 * scale);
  return 7 * scale;
}
