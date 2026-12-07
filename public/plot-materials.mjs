// Colours of the cut face, enamel, deep edge and polished lip, under north-west light.
const finishes = {
  timber: ['#c58c53', '#81502f', '#3d2b29', '#f1b975', 'wood'],
  palisade: ['#ba6350', '#823c3a', '#3c242d', '#efa58a', 'wood'],
  grain: ['#d8ae50', '#a17a32', '#513e28', '#ffe4a0', 'furrows'],
  pasture: ['#9cac65', '#607a4a', '#2d493e', '#cdd692', 'furrows'],
  copper: ['#cb805a', '#8b4d43', '#442d36', '#f9b486', 'ore'],
  iron: ['#8c9bae', '#536579', '#283849', '#c3dded', 'ore'],
  amber: ['#e8a33f', '#a25e24', '#583427', '#ffe3a1', 'ore'],
  jewel: ['#a78dbe', '#715780', '#3b354f', '#e7c3ed', 'ore'],
  tide: ['#68bcb7', '#337784', '#203b52', '#b7e8d6', 'water'],
  shrine: ['#9ca5c2', '#606380', '#35364f', '#e1d7ef', 'ore']
};

const resourceFinish = new Map();
for (const [finish, names] of Object.entries({
  grain: ['Wheat', 'Bananas', 'Citrus', 'Sugar', 'Spices', 'Incense'],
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
  if (t.n) return resourceFinish.get(t.n) || 'amber';
  const work = t.v && t.work?.improvement;
  if (!work) return null;
  if (['Farm', 'Terrace farm', 'Plantation', 'Polder'].includes(work)) return 'grain';
  if (['Camp', 'Pasture'].includes(work)) return 'pasture';
  if (['Mine', 'Quarry', 'Oil well'].includes(work)) return 'iron';
  if (['Fishing Boats', 'Offshore Platform'].includes(work)) return 'tide';
  if (['Fort', 'Citadel'].includes(work)) return 'palisade';
  if (['Holy site', 'Landmark', 'Moai'].includes(work)) return 'shrine';
  return 'timber';
}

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
function randomStream(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function texture(ctx, motif, rand) {
  ctx.save();
  if (motif === 'wood') {
    ctx.rotate(-0.2);
    for (let y = -110; y < 112; y += 3) {
      const wobble = rand() * 12 - 6;
      ctx.beginPath();
      ctx.moveTo(-130, y);
      ctx.bezierCurveTo(-45, y + wobble * 2, 20, y - wobble, 130, y + wobble);
      const joint = (y + 110) % 24 === 0;
      ctx.lineWidth = joint ? 2.7 : 0.9;
      ctx.strokeStyle = joint ? '#35232087' : rand() > 0.4 ? '#f8c88c52' : '#542d304f';
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const x = rand() * 108 - 54,
        y = rand() * 100 - 50;
      ctx.strokeStyle = '#52302c65';
      ctx.lineWidth = 1;
      for (const r of [3, 7, 12]) {
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (motif === 'ore') {
    // Split a jittered lattice into connected facets instead of scattering unrelated rocks.
    const mesh = Array.from({ length: 10 }, (_, j) =>
      Array.from({ length: 10 }, (_, i) => [-115 + i * 25 + rand() * 17, -127 + j * 27 + rand() * 18])
    );
    for (let y = 0; y < 9; y++)
      for (let x = 0; x < 9; x++) {
        const a = mesh[y][x],
          b = mesh[y][x + 1],
          c = mesh[y + 1][x],
          d = mesh[y + 1][x + 1];
        polygon(ctx, [a, b, c], 'rgba(255,236,195,' + rand() * 0.25 + ')');
        polygon(ctx, [c, b, d], 'rgba(35,31,48,' + rand() * 0.24 + ')');
        if (rand() > 0.78) {
          ctx.strokeStyle = '#fff1c77a';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(...a);
          ctx.lineTo(...b);
          ctx.stroke();
        }
      }
  } else {
    const field = motif === 'furrows';
    ctx.rotate(field ? -0.65 : -0.22);
    for (let y = -135; y < 135; y += field ? 10 : 14) {
      const offset = rand() * 7;
      ctx.beginPath();
      ctx.moveTo(-120, y + offset);
      ctx.bezierCurveTo(-53, y - 18, 23, y + 12, 120, y - 6);
      ctx.strokeStyle = field ? '#40351d4f' : '#103f5744';
      ctx.lineWidth = field ? 3.8 : 2.7;
      ctx.stroke();
      ctx.translate(0, -2);
      ctx.strokeStyle = field ? '#fff1a463' : '#c8f4e088';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.translate(0, 2);
      if (field)
        for (let x = -100; x < 90; x += 8) {
          const lift = rand() * 3;
          ctx.fillStyle = '#ffe7a84f';
          ctx.fillRect(x, y + lift, 2.6, 1.6);
        }
    }
  }
  ctx.restore();
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#fff4c93c' : '#342e342d';
    ctx.fillRect(rand() * 178 - 89, rand() * 178 - 89, rand() * 1.9 + 0.6, 1);
  }
}

const stamps = new Map();
function makeStamp(kind, variant) {
  const [light, base, deep, rim, motif] = finishes[kind];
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
  a.save();
  a.clip();
  texture(a, motif, randomStream(9851 + 331 * variant + motif.length * 17));
  a.restore();
  // Inlaid brass pins on the shoulders give the pieces the same construction as the unit shields.
  for (const sign of [-1, 1]) {
    const x = sign * 57,
      y = -32;
    polygon(
      a,
      [
        [x, y - 2.4],
        [x + 2, y],
        [x, y + 3],
        [x - 2, y]
      ],
      deep
    );
    polygon(
      a,
      [
        [x, y - 2.4],
        [x + 2, y],
        [x - 2, y]
      ],
      rim
    );
  }
  return c;
}

export function raisedPlot(ctx, x, y, z, kind, grain) {
  const variant = grain % 3,
    key = kind + variant;
  if (!stamps.has(key)) stamps.set(key, makeStamp(kind, variant));
  const scale = z / 86;
  ctx.drawImage(stamps.get(key), x - 96 * scale, y - 104 * scale, 192 * scale, 208 * scale);
  return 7 * scale;
}
