// Original relief drawings for the Midgard pilot. One hex is 100 units wide.
// (0, 0) is the foot of the drawing. Ground and cast shadows belong to the map.
const ink = '#24494a', rim = '#fff2ce';
const needles = [
  ['#254b43', '#477659', '#8ca562', '#c2c77d'],
  ['#1f4b4a', '#397264', '#79a06b', '#c1c886'],
  ['#284e48', '#547f62', '#92a863', '#d2cf83'],
  ['#1f4946', '#356558', '#75985d', '#b8c781'],
];

function wash(c, color, path) {
  c.fillStyle = color;
  c.fill(typeof path === 'string' ? new Path2D(path) : path);
}
function pen(c, color, width, path) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke(typeof path === 'string' ? new Path2D(path) : path);
}

// Each bough has three separate masses. Broader pines have curved skirts,
// slender firs have long tips. Keep the outline at the farthest zoom.
function evergreen(c, seed, slim, detail) {
  const [deep, mid, light, tip] = needles[seed % 4];
  const height = (slim ? 42 : 50) + [2, -1, 0, 3, -2, 1, -3, 0][seed];
  const tiers = (slim ? 6 : 5) + (seed & 1);
  const spread = (slim ? 8.6 : 14) + [0, 1.5, 1, -.6][seed % 4];
  const lean = ((seed * 3) % 7 - 3) * .014;
  c.transform(1, 0, lean, 1, 0, 0);
  const trunk = 'M-1.6 0 L-.8 -17 L.9 -18 L1.7 -.3 Q1 .5 -1.6 0';
  wash(c, '#7b5839', trunk);
  pen(c, ink, .9, trunk);
  if (detail === 'near') pen(c, '#e8b66d', .7, 'M-.7 -1 L-.5 -7');
  for (let i = tiers - 1; i >= 0; i--) {
    const n = (seed * 5 + i * 7) % 11;
    const y = -height + i * (height - 16) / (tiers - 1);
    const w = spread * ((i + 1) / tiers) ** .72;
    const h = 11 + (i === 0 ? 1 : 0);
    c.save();
    c.translate(0, y);
    c.scale(w / 13, h / 11);
    c.transform(1, (n - 5) * .025, 0, 1, 0, 0);
    const canopy = new Path2D('M0 -2 Q-2 2 -6 5 L-5 5 Q-8 8 -13 9 L-10 10 L-11 11 L-5 10 L-6 11 L-2 10 L0 12 L3 10 L7 11 L6 10 L12 11 L10 9 L13 9 Q9 8 6 4 L7 4 Q3 2 0 -2Z');
    pen(c, '#1c403c', detail === 'far' ? 2 : 1.3, canopy);
    wash(c, deep, canopy);
    wash(c, mid, 'M0 -2 Q-2 2 -6 5 L-5 5 Q-8 8 -13 9 L-8 9 L-5 8 L-7 10 L-2 8 L-1 10 L2 7 L7 9 L4 6 L9 8 L5 4 L6 4 Q2 1 0 -2');
    wash(c, light, 'M0 -2 Q-2 2 -6 5 L-5 5 Q-8 8 -13 9 L-6 7 L-8 9 L-3 6 L-4 8 L0 5 L-1 5 L1 2');
    if (detail !== 'far') {
      wash(c, tip, n < 6 ? 'M0 -1 L-3 5 L-4 4 L-8 7 L-5 4 L-6 5' : 'M-2 2 L-9 8 L-5 7');
      if (detail === 'near') pen(c, deep, .66, 'M-1 6 L-4 9 M1 5 L4 8 M6 7 L10 10');
    }
    c.restore();
  }
}

function rocks(c, seed, detail) {
  // Flat cap with two joints, and a separate weathered stone at its foot.
  c.save();
  c.transform(1, 0, ((seed * 5) % 7 - 3) / 10, .84 + (seed % 4) * .06, 0, 0);
  const face = 'M-11 -3 L-7 -10 L-1 -13 L4 -12 L8 -6 L9 -1 L3 1 L-6 0Z';
  wash(c, '#788682', face);
  wash(c, '#d6c499', 'M-11 -3 L-7 -10 L-1 -13 L4 -12 L0 -8 L-4 -7 L-6 0Z');
  wash(c, '#4d6561', 'M4 -12 L8 -6 L9 -1 L3 1 L5 -4 L1 -7Z');
  pen(c, ink, 1, face);
  if (detail !== 'far') {
    pen(c, '#495b55', .7, 'M-6 0 L-4 -7 L0 -8 L4 -12');
    pen(c, rim, 1.1, 'M-8 -7 L-6 -10 L-1 -12');
  }
  const chip = 'M2 0 L5 -5 L8 -6 L11 -4 L12 -.5 L9 1Z';
  wash(c, '#9ca890', chip);
  wash(c, '#e8d6a5', 'M2 0 L5 -5 L8 -6 L11 -4 L6 -3 L4 0Z');
  pen(c, ink, .85, chip);
  c.restore();
}

function meadow(c, seed, detail) {
  pen(c, '#737e45', 1.15, 'M-7 0 Q-4 -1 1 0 M3 .3 L7 -.5');
  wash(c, '#587047', 'M-4 0 Q-5 -3 -8 -4 L-3 -3 L-4 -6 L0 -1 L0 -9 L2 -2 Q5 -6 8 -5 L4 -2 L6 -3 L3 0Z');
  if (detail === 'far') return;
  pen(c, '#a3a456', .9, 'M-5 -4 L-2 -.7 M-.7 -.6 L-1.2 -6 M2 -.7 L5 -4');
  if (seed % 3 !== 0) {
    pen(c, '#547358', .7, 'M-3 -1 L-5 -6 M2 -2 L4 -7');
    pen(c, seed & 1 ? '#fff1c0' : '#f3bd4d', 2, 'M-5 -6 l.6 -.2 M4 -7 l.8 -.3');
  }
}

function hill(c, seed, detail) {
  c.transform(1, 0, ((seed * 3) % 7 - 3) * .14, .82 + (seed % 4) * .07, 0, 0);
  const back = 'M-11 -9 Q7 -41 21 -34 C31 -31 31 -21 41 -11 L35 -8 L22 -6Z';
  wash(c, '#729274', back);
  wash(c, '#aabc7c', 'M-11 -9 Q7 -41 21 -34 Q28 -32 31 -25 Q24 -30 20 -29 Q15 -28 15 -14Z');
  pen(c, '#4d6956', 1.15, back);
  const ridge = 'M-42 -.5 C-36 -6 -37 -13 -29 -17 Q-23 -20 -20 -26 C-11 -42 4 -39 13 -25 Q18 -16 29 -15 Q38 -13 42 -5';
  wash(c, '#9ba966', ridge + ' L35 -3 L28 0 L15 4 L-14 3 L-25 1Z');
  wash(c, '#6d8860', 'M-29 -17 Q-22 -19 -15 -25 Q-9 -32 -3 -32 C7 -32 8 -18 15 -15 Q23 -11 31 -12 L42 -5 L32 -2 Q18 -7 6 -4 Q12 -10 3 -14 L-5 -25 Q-12 -18 -29 -17');
  wash(c, '#c6c376', ridge + ' Q34 -13 25 -12 L13 -14 C4 -17 9 -34 -8 -32 L-20 -24 Q-29 -13 -35 -10Z');
  pen(c, '#405e4e', 1.35, ridge);
  pen(c, '#e2d592', 1.45, 'M-34 -12 Q-24 -17 -19 -24 Q-12 -37 -3 -36');
  wash(c, '#8a995c', 'M-33 0 Q-11 -3 1 -11 Q-6 -1 -26 2Z');
  if (detail !== 'far') {
    wash(c, '#566e537a', 'M-3 -32 Q3 -32 6 -26 Q8 -17 16 -14 Q11 -14 5 -19 L7 -18 Q-2 -26 -10 -23 L-5 -26 L-8 -27Z');
    pen(c, '#647a48', .85, 'M-5 -28 L0 -24 M-7 -25 Q-5 -23 -3 -23 M-22 -9 L-12 -13 M11 -8 L18 -9 M14 -6 L23 -7');
    pen(c, '#ddcb7c', 1, 'M-28 -7 Q-19 -9 -12 -15 M-13 -6 Q-9 -7 -6 -10 M-19 -15 L-13 -19 M8 -1 L15 -2');
    if (detail === 'near') {
      pen(c, '#48634f', .75, 'M6 -24 L11 -17 M6 -21 L10 -16 M-2 -30 L2 -26 M-4 -29 L-1 -26 M17 -26 Q23 -29 30 -25 M24 -23 L30 -21');
      pen(c, '#fff3c1', .85, 'M-19 -22 L-11 -29 M-15 -22 L-10 -26 M-27 -12 Q-20 -15 -19 -18 M16 -32 L22 -32');
    }
    c.save();
    c.translate(18, -1); c.scale(.69, .65);
    rocks(c, seed, detail);
    c.restore();
    c.save();
    c.translate(-21 + seed, -1); c.scale(.7, .7);
    meadow(c, seed, detail);
    c.restore();
  }
}

// Four profiles with different saddles. Keep the point where each ridge
// disappears behind the next one aligned with the two faces below it.
const ridges = [
  'L-34 -36 L-29 -41 L-26 -51 L-22 -54 L-15 -49 L-10 -64 L-6 -66 L1 -78 L4 -81 L10 -70 L13 -67 L16 -53 L21 -46 L28 -53 L34 -45',
  'L-36 -30 L-28 -58 L-23 -67 L-19 -61 L-16 -57 L-13 -48 L-8 -61 L-3 -66 L4 -80 L9 -76 L12 -64 L19 -51 L23 -46 L28 -51 L32 -44',
  'L-33 -31 L-29 -45 L-23 -52 L-17 -46 L-13 -56 L-7 -74 L-2 -69 L3 -78 L9 -76 L14 -72 L16 -54 L21 -47 L26 -50 L35 -42',
  'L-32 -39 L-29 -42 L-21 -48 L-17 -44 L-12 -54 L-5 -58 L4 -81 L13 -61 L17 -55 L21 -49 L25 -58 L29 -68 L32 -64 L35 -56 L36 -38',
];

function mountain(c, seed, detail) {
  // Vary the inclination of the ridge, rather than mirroring the light.
  c.transform(1, 0, ((seed * 5) % 8 - 3.5) * .054, .90 + (seed % 4) * .035, 0, 0);
  const far = detail === 'far';
  const form = seed % 4;
  const face = 'M-50 -5 L-45 -16 L-39 -19 ' + ridges[form] +
    ' L38 -28 L40 -27 L43 -16 L48 -11 L50 -5 L42 -4 L34 0 L25 0 L21 3 L12 2 L7 5 L-7 4 L-13 6 L-23 3 L-34 2 L-42 -2Z';
  wash(c, '#829490', face);
  c.save();
  c.clip(new Path2D(face));
  // Back ridge. The cap descends into a hanging valley on the right.
  wash(c, '#b7bda7', 'M13 -34 L27 -55 L34 -47 L26 -35 L24 -21Z');
  wash(c, '#4d6b70', 'M28 -53 L38 -41 L41 -25 L43 -15 L36 -24 L33 -32 L28 -35 L30 -39 L28 -44');
  wash(c, '#e8ecd9', 'M14 -35 L28 -56 L35 -45 L36 -38 L31 -45 L31 -41 L26 -45 L23 -37 L22 -40Z');
  wash(c, '#d8cbac', 'M-42 -17 L-33 -41 L-21 -56 L-17 -41 L-24 -37 L-28 -28Z');
  wash(c, '#4e6b6b', 'M-22 -54 L-9 -47 L-21 -29 L-20 -40 L-25 -37Z');
  wash(c, '#faf1d7', 'M-33 -39 L-26 -53 L-22 -56 L-13 -47 L-18 -43 L-22 -49 L-26 -44 L-26 -47Z');
  if (form === 1) {
    wash(c, '#566f71', 'M-23 -67 L-11 -50 L-18 -42 L-26 -35 L-21 -50Z');
    wash(c, '#fdf4d9', 'M-33 -40 L-27 -62 L-23 -69 L-17 -60 L-19 -52 L-23 -55 L-26 -44 L-25 -54Z');
    wash(c, '#9bb1b6', 'M-23 -67 L-13 -55 L-13 -44 L-20 -53 L-20 -50Z');
    pen(c, '#47605b', .9, 'M-27 -42 L-23 -55 L-24 -49 M-22 -47 L-24 -41');
  } else if (form === 3) {
    wash(c, '#586f75', 'M30 -69 L36 -56 L38 -33 L31 -47 L28 -33 L21 -49Z');
    wash(c, '#fff3da', 'M20 -46 L29 -70 L34 -62 L31 -56 L29 -57 L25 -46 L26 -53Z');
    wash(c, '#adbfbd', 'M29 -68 L36 -56 L36 -43 L32 -54 L30 -51Z');
    pen(c, '#43565b', .9, 'M28 -46 L31 -54 L34 -44 M32 -42 L35 -35');
  }
  // Lit western face, snowfields and the shaded ravine below the main crest.
  wash(c, '#d7ceb1', 'M-46 -7 L-24 -32 L-18 -47 L-9 -70 L4 -82 L19 -38 L-2 -18 L-15 -17 L-20 -9 L-23 -14 L-36 -5Z');
  wash(c, '#88988d', 'M-36 -9 L-18 -42 L-16 -41 L-5 -61 L-8 -45 L-13 -35 L-11 -35 L-23 -21 L-20 -22Z');
  wash(c, '#748581', 'M-17 -19 L-6 -49 L-4 -48 L1 -63 L2 -38 L-8 -26Z');
  wash(c, '#4a666b', 'M4 -81 L20 -62 L25 -39 L33 -29 L35 -19 L46 -8 L31 -12 L27 -9 L13 -22 L12 -17 L-4 -27 L2 -39 L-1 -39 L4 -60 L1 -58 L6 -70Z');
  wash(c, '#748a8b', 'M10 -61 L19 -42 L19 -34 L23 -31 L29 -17 L24 -19 L17 -29 L16 -38 L16 -36Z');
  wash(c, '#fdf4d9', 'M-18 -45 L-10 -73 L3 -85 L11 -70 L14 -59 L5 -62 L-1 -46 L1 -56 L-4 -49 L-4 -56 L-11 -45 L-10 -52Z');
  wash(c, '#abc1bf', 'M4 -81 L20 -65 L18 -50 L22 -40 L15 -47 L10 -58 L12 -47 L8 -53 L6 -65 L4 -62 L0 -48 L3 -66 L0 -64Z');
  wash(c, '#f5ead0', 'M0 -65 L4 -80 L9 -65 L6 -70 L5 -68 L4 -72Z');
  if (form === 2) {
    wash(c, '#fff6dc', 'M-15 -54 L-8 -78 L13 -80 L15 -62 L9 -68 L8 -63 L2 -71 L-4 -62 L-5 -65 L-6 -60 L-7 -66Z');
    wash(c, '#9eb6b4', 'M-7 -74 L-2 -69 L-4 -64Z M8 -76 L15 -72 L16 -56 L11 -64 L12 -60Z');
  }
  pen(c, '#38585b', far ? 1.9 : 1, 'M-34 -22 L-24 -32 L-13 -54 M-15 -36 L-8 -45 L-6 -53 M0 -54 L4 -65 L8 -55 M15 -46 L23 -40 L28 -29 M7 -56 L10 -43 L9 -41 L13 -33');
  if (!far) {
    pen(c, '#586656', .9, 'M-30 -20 L-17 -33 L-22 -23 M-6 -31 L-1 -41 M-9 -29 L-6 -39 M-9 -55 L-8 -60 L-5 -63 M-1 -66 L1 -71');
    pen(c, rim, 1.15, 'M-32 -30 L-28 -39 M-27 -20 L-11 -41 M-14 -28 L-6 -46 M-5 -32 L-2 -37 M11 -51 L13 -46');
    pen(c, '#bbccbe', .87, 'M7 -47 L9 -39 M15 -39 L19 -28 M22 -38 L26 -31 M30 -34 L37 -19');
  }
  // Folded spur and the sunlit ledges at the foot.
  wash(c, '#889281', 'M-48 -2 L-23 -11 L-5 -26 L3 -43 L8 -33 L11 -31 L22 -14 L35 -7 L52 -4 L27 4 L-21 7Z');
  wash(c, '#c9bea0', 'M-38 -5 L-18 -14 L-5 -26 L3 -43 L4 -31 L-1 -25 L-3 -19 L-1 -21 L-8 -9 L-10 -13 L-17 -5Z');
  wash(c, '#455f61', 'M3 -43 L9 -33 L11 -31 L20 -18 L27 -12 L22 -12 L16 -15 L19 -9 L8 -19 L6 -14 L3 -29 L-1 -25 L4 -36Z');
  wash(c, '#e8e4cb', 'M-6 -24 L3 -43 L8 -33 L6 -35 L5 -30 L3 -36 L0 -28 L0 -31Z');
  pen(c, '#344f52', 1.1, 'M-29 -9 L-17 -15 L-9 -25 L-7 -24 L3 -43 L8 -33 L11 -31 L19 -19');
  if (detail === 'near') {
    // Short, broken engraving strokes along the dip of the strata.
    pen(c, '#2e4f55', .65, 'M28 -41 L31 -33 M30 -40 L33 -33 M32 -37 L34 -31 M21 -33 L25 -25 M24 -31 L27 -25 M10 -47 L14 -33 M10 -38 L13 -31 M14 -39 L16 -32 M6 -29 L7 -22 M7 -30 L9 -22 M9 -28 L12 -20 M12 -25 L15 -18');
    pen(c, '#817c69', .6, 'M-44 -9 L-39 -15 M-42 -9 L-35 -16 M-39 -10 L-34 -15 M-28 -28 L-24 -36 M-27 -27 L-24 -33 M-9 -23 L-14 -17 M-6 -25 L-12 -16 M-5 -24 L-12 -12 M-3 -22 L-7 -15 M-2 -43 L-4 -37 M-1 -42 L-3 -37');
  }
  wash(c, '#798b60', 'M-53 -3 L-42 -9 L-30 -5 L-19 -9 L-16 -6 L-9 -7 L-3 -14 L4 -9 L10 -10 L13 -7 L19 -11 L22 -8 L34 -10 L42 -6 L54 -7 L42 5 L-4 10 L-39 5Z');
  wash(c, '#acb379', 'M-46 -4 L-17 -8 L-11 -5 L-4 -12 L4 -10 L-6 -6 L-15 3 L-11 -4 L-37 0Z');
  c.restore();
  pen(c, ink, far ? 2.2 : 1.35, face);
  if (!far) {
    for (const [x, y, s] of [[-24 - seed, 1, .43 + form * .1], [6 - seed * 2, 3, .79], [26 + seed, -1, .54]]) {
      c.save();
      c.translate(x, y); c.scale(s, s);
      rocks(c, seed, detail);
      c.restore();
    }
  }
}

export function drawRelief(ctx, kind, seed, detail) {
  seed &= 7;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  switch (kind) {
    case 'pine': case 'fir': evergreen(ctx, seed, kind === 'fir', detail); break;
    case 'mountain': mountain(ctx, seed, detail); break;
    case 'hill': hill(ctx, seed, detail); break;
    case 'rocks': rocks(ctx, seed, detail); break;
    case 'meadow': meadow(ctx, seed, detail); break;
  }
  ctx.restore();
}
