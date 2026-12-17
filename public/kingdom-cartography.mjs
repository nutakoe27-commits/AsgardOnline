const atlasStamps = new Map();
const outline = '#365953';

// The classic map keeps its spring paper and all ink stamps. Only the base
// land colours follow the same seasonal change as the relief view.
const seasons = {
  summer:{ Grassland:'#c6d28c', Plains:'#e8c886', Forest:'#a6bc91', Hill:'#cec083', Mountain:'#ccc8b3' },
  autumn:{ Grassland:'#dfc68c', Plains:'#e3b980', Forest:'#c9aa85', Hill:'#d3ac80', Mountain:'#c9c0b2' },
  winter:{ Grassland:'#e1e8e3', Plains:'#e9e6d7', Forest:'#c2d1d3', Hill:'#d6deda', Mountain:'#ccd8df',
    Coast:'#bdd9d6', Ocean:'#91b6bf' }
};
export function seasonalGround(g, base, season, change) {
  const to = seasons[season]?.[g] || base;
  if (!change) return to;
  const from = seasons[change.from]?.[g] || base;
  if (from === to) return to;
  const rgb = [1,3,5].map(i => {
    const a = parseInt(from.slice(i,i+2),16), b = parseInt(to.slice(i,i+2),16);
    return Math.round(a + (b-a) * change.mix);
  });
  return 'rgb(' + rgb.join(',') + ')';
}

function stroke(ctx, points, ink = outline, width = 1.4) {
  ctx.beginPath();
  for (const [i, [x, y]] of points.entries()) i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke();
}

function form(ctx, points, fill, ink = outline, width = 1.4) {
  ctx.beginPath();
  for (const [i, [x, y]] of points.entries()) i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = width;
  ctx.stroke();
}

function fir(ctx, x, y, size, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  const tree = [[0, -30], [5, -17], [3, -18], [9, -9], [6, -10], [11, -1],
    [6, 1], [1, -2], [-3, 0], [-9, 0], [-5, -10], [-8, -8], [-3, -17], [-6, -16]];
  form(ctx, tree, colour);
  stroke(ctx, [[0, -24], [0, -2], [-1, 4]], '#365953', 1.5);
  stroke(ctx, [[-7, 4], [-1, 4], [6, 3]], '#546b5155', 2);
  ctx.restore();
}

function hill(ctx, x, y, size, stone = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  form(ctx, [[-28, 8], [-19, -6], [-8, -11], [1, -6], [10, 7]], stone ? '#bcbdaa' : '#a9b574');
  form(ctx, [[-9, 8], [4, -10], [14, -9], [25, 4], [26, 8]], stone ? '#a7ad9e' : '#b4bd7b');
  stroke(ctx, [[4, -10], [3, -3], [-3, 3]], '#536a54aa', 1.2);
  stroke(ctx, [[-19, -6], [-13, -4], [-7, 5]], '#536a5488', 1.2);
  ctx.restore();
}

function mountain(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  form(ctx, [[-40, 14], [-27, -2], [-8, -34], [0, -42], [6, -35], [22, -9], [38, 13],
    [24, 15], [12, 8], [0, 17], [-13, 9], [-23, 16]], '#9baaad', '#43575c', 1.6);
  form(ctx, [[0, -42], [6, -35], [22, -9], [38, 13], [24, 15], [13, 4], [8, 2], [1, -22]],
    '#708791', '#43575c', 1);
  form(ctx, [[-17, -19], [-8, -34], [0, -42], [6, -35], [18, -16],
    [9, -21], [10, -14], [0, -22], [-5, -16], [-7, -22]], '#f4eddd', '#5a6c72', 1);
  stroke(ctx, [[-4, -14], [-14, 2], [-19, 8]], '#596f75', 1.45);
  stroke(ctx, [[11, -10], [17, -4], [18, 3], [26, 9]], '#d5d2bb', 1.1);
  ctx.restore();
}

function water(ctx, variant) {
  ctx.strokeStyle = '#416e7a9c';
  ctx.lineWidth = 1.6;
  for (const [x, y] of [[-36, -22], [-2, 0], [8, 24]]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 5, y - 4, x + 12, y - 1);
    ctx.quadraticCurveTo(x + 18, y + 2, x + 24 + variant, y - 2);
    ctx.stroke();
  }
}

function stamp(terrain, variant) {
  const key = terrain + variant;
  if (atlasStamps.has(key)) return atlasStamps.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.translate(64, 64);
  ctx.lineJoin = ctx.lineCap = 'round';
  const sway = variant * 2 - 7;
  if (terrain === 'Forest') {
    const trees = [[-18, -11, .91], [1, -7, .85], [18, -5, .61], [-27, 4, .58],
      [-9, 10, .82], [11, 13, 1.03], [22, 16, .63], [-18, 24, .69], [2, 27, .7]];
    const colours = ['#7a9c6e', '#97a879', '#547f68', '#729581'];
    for (const [i, [x, y, size]] of trees.entries())
      fir(ctx, x + sway, y, size, colours[(i + variant) % colours.length]);
  } else if (terrain === 'Mountain') {
    mountain(ctx, -19 + sway, -8, .68);
    mountain(ctx, 10 + sway, 6, 1);
  } else if (terrain === 'Hill') {
    hill(ctx, -12 + sway, 2, .75);
    hill(ctx, 12 + sway, 10, .83, true);
  } else if (terrain === 'Coast' || terrain === 'Ocean') {
    water(ctx, variant);
  } else {
    if (variant < 2) hill(ctx, -4 + sway, 10, .53, true);
    if (variant === 5 || variant === 7) fir(ctx, 22, -2 + sway, .53, '#7b966b');
    stroke(ctx, [[-23 + sway, 7], [-22 + sway, 12], [-18 + sway, 8]], '#536a5477', 1);
    stroke(ctx, [[10, -10 + sway], [14, -12 + sway]], '#536a5455', 1);
  }
  atlasStamps.set(key, canvas);
  return canvas;
}

export function paintKingdomTerrain(ctx, lands, size) {
  for (const { g, t, grain, sx, sy } of lands) {
    if (!t?.v || g === 'Fog') continue;
    const art = stamp(g, grain % 8);
    ctx.drawImage(art, sx - size, sy - size, size * 2, size * 2);
  }
}

export function paintKingdomCompany(ctx, x, y, r, field, naval, count) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 33, r / 33);
  ctx.lineJoin = ctx.lineCap = 'round';
  const ink = '#253d43';
  if (naval) {
    form(ctx, [[-26, 4], [-16, 11], [10, 12], [24, 4], [28, -5], [20, 1], [-20, 1], [-29, -7]], '#aa7b50', ink, 2);
    stroke(ctx, [[-4, 5], [-4, -26]], ink, 2.4);
    form(ctx, [[-16, -24], [17, -24], [12, -16], [15, -3], [-16, -5], [-12, -13]], '#79a7a3', ink, 1.8);
    for (const mark of [-8, 1, 10]) stroke(ctx, [[mark, -22], [mark + 1, -6]], '#395d5f', 1.4);
    stroke(ctx, [[-19, 9], [-7, 11], [10, 10], [19, 5]], '#654838', 1.2);
  } else {
    const positions = count <= 2 ? [[0, 0]] : [[-15, 2], [15, 3], [0, 7]];
    for (const [px, py] of positions) {
      stroke(ctx, [[px + 6, py + 16], [px + 6, py - 22]], ink, 2);
      form(ctx, [[px + 3, py - 19], [px + 7, py - 29], [px + 9, py - 23], [px + 6, py - 16]], '#c7bb8e', ink);
      form(ctx, [[px - 4, py + 18], [px - 3, py - 4], [px + 4, py - 4], [px + 7, py + 18]], field, ink, 1.8);
      form(ctx, [[px - 4, py - 5], [px - 4, py - 12], [px, py - 16], [px + 5, py - 11],
        [px + 4, py - 5], [px, py - 3]], '#e4c28a', ink, 1.6);
      stroke(ctx, [[px - 4, py - 10], [px + 4, py - 10]], ink);
      ctx.beginPath();
      ctx.arc(px - 3, py + 6, 6.7, 0, Math.PI * 2);
      ctx.fillStyle = '#d7ae5d';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px - 3, py + 6, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = field;
      ctx.fill();
    }
    stroke(ctx, [[-3, 5], [-3, -33]], ink, 1.9);
    form(ctx, [[-3, -32], [18, -35], [15, -28], [20, -23], [-3, -22]], '#f1deb1', ink, 1.5);
    stroke(ctx, [[2, -26], [6, -30], [10, -27], [13, -28]], field, 2.2);
  }
  ctx.restore();
  return { x, y, r };
}
