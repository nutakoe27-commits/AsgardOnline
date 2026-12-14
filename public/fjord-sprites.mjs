// Original line art for the Midgard pilot. One hex is 100 units wide.
// (0,0) is the ground anchor. All contours and shading belong to the object.
// Only the renderer adds ground shadows and scales/caches these illustrations.
const ink = '#203b3d', dark = '#223235', cream = '#fff1c8', gold = '#e9b65e';
const pine = '#315855', wood = '#c8864e', oak = '#825137', straw = '#e2b363';
const colours = {
  own: ['#277c80', '#174755', '#80b49d'],
  enemy: ['#b74636', '#702e2a', '#e18457'],
  neutral: ['#aa7b3d', '#5a4935', '#e4be71']
};

// Local ink width increases on the overview map. Fine engraving disappears there.
function brush(ctx, side, detail) {
  const [cloth, shade, light] = colours[side] ?? colours.neutral;
  const far = detail === 'far';
  function paint(d, base, colour, w) {
    const path = typeof d === 'string' ? new Path2D(d) : d;
    if (base) {
      ctx.fillStyle = base;
      ctx.fill(path);
    }
    if (colour) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      ctx.stroke(path);
    }
  }
  const shape = (d, base, w = 1.65) => paint(d, base, ink, far ? w * 1.34 : w);
  const fill = (d, base) => paint(d, base);
  const line = (d, colour = ink, w = 1.25) => paint(d, null, colour, w);
  function hatch(d, colour = ink, w = .78) {
    if (!far) line(d, colour, detail === 'near' ? w : Math.max(.94, w));
  }
  function dot(x, y, r, base, w = 0) {
    const p = new Path2D();
    p.arc(x,y,r,0,Math.PI*2);
    paint(p,base,w ? ink : null,w);
  }
  function at(x, y, scale, draw) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    draw();
    ctx.restore();
  }
  // Forked house standard, jagged rival pennon, triangular neutral ensign.
  function banner(x,y,s = 1) {
    at(x,y,s,() => {
      line('M0 27V0',ink,3.8);
      line('M-.5 26V0',straw,1.3);
      dot(0,-.8,1.8,gold,1.1);
      const short = side === 'neutral';
      const flag = short ? 'M0 1L20 6 0 15Z' : side === 'enemy'
        ? 'M0 1Q7 -1 13 3L20 3 19 13 14 12 11 16 6 13 0 14Z'
        : 'M0 1C9 -2 12 5 21 2L17 9 21 15C12 18 10 10 0 14Z';
      shape(flag,cloth,1.65);
      fill(short ? 'M1 12L15 7 1 14Z' : 'M10 3L13 4 12 13 10 12Z',shade);
      line('M2 2Q6 1 10 3',light,1.25);
      line(side === 'enemy' ? 'M4 5L9 10M4 10L9 5' : 'M6 4L9 7 6 10 3 7Z',cream,1.75);
    });
  }
  return { side, cloth, shade, light, near: detail === 'near', shape, fill, line, hatch, dot, at, banner };
}

// Timber-framed houses use a lit gable, darker planks and a curved thatch ridge.
function lodge(b, x, y, scale, roof, shadow) {
  const { shape, fill, line, hatch, at } = b;
  at(x,y,scale,() => {
    shape('M-16 -4V-17L-6 -30 3 -12V2Z','#d09456');
    shape('M3 2V-12L18 -17 18 -4Z','#83523b');
    fill('M-14 -14L-6 -26 2 -10V-6L-13 -10Z',oak);
    hatch('M-12 -12V-5M-2 -10V-2M7 -12V-2M15 -16V-5',dark);
    fill('M-10 -2V-11L-4 -9V0Z',dark);
    line('M-11 -3V-12L-4 -10',straw,1.4);
    line('M10 -6V-10M13 -7V-11',cream,1.5);
    shape('M-7 -30Q-3 -21 6 -11L22 -17Q13 -26 10 -35Z',roof);
    fill('M2 -17L18 -22 21 -17 6 -12Z',shadow);
    hatch('M-1 -29L8 -14M5 -31L13 -18M9 -31L16 -20',shadow,1);
    line('M-19 -15L-6 -31 5 -11',ink,4.4);
    line('M-19 -16L-6 -31 5 -12M-6 -31L10 -35',cream,1.55);
    line('M-3 -35L-8 -29M-9 -34L-4 -28',ink,1.8);
    if (b.near) {
      line('M-5 -29L0 -22M-1 -29L2 -24M3 -28L8 -21M10 -31L13 -26','#ffeda690',.75);
      line('M-14 -7L-12 -6M-1 -5L1 -4M6 -5L8 -6M14 -10L16 -11',oak,.95);
      line('M-14 -13L-6 -24 0 -13',straw,.9);
    }
  });
}

function capital(b) {
  const { fill, shape, line, hatch, dot, cloth, shade, light, banner } = b;
  // Central courtyard and the two small halls.
  shape('M-42 -5L-29 -19 -4 -26 24 -22 42 -8 39 2 17 10 -13 11 -39 3Z','#af9059');
  banner(22,-53);
  shape('M-28 -18V-31H-23V-17Z',oak);
  line('M-28 -31H-23',straw,1.6);
  lodge(b,-28,-4,.79,'#d08a50','#864739');
  lodge(b,26,-4,.82,straw,'#a2643b');
  // Great hall, raised ridge and gilded wooden finials.
  shape('M-21 -2L-21 -19 -9 -39 7 -14 7 6Z',wood);
  shape('M7 6V-14L26 -20V0Z',oak);
  fill('M-19 -16L-8 -35 5 -12V-8L-19 -12Z',oak);
  hatch('M-18 -14V-2M-14 -15V1M1 -11V4M11 -14V3M21 -18V0',ink,1.2);
  line('M13 -7V-11M18 -9V-13',gold,2.1);
  shape('M-9 -38L11 -45Q18 -29 30 -21L7 -13Q-5 -24 -9 -38Z',cloth,2.25);
  fill('M-6 -31L14 -38 17 -34 -3 -28ZM2 -21L23 -28 29 -21 8 -14Z',shade);
  line('M-4 -28L16 -35M3 -20L23 -27M9 -14L29 -21',light,1.05);
  hatch('M-3 -37Q2 -27 13 -17M3 -40Q10 -26 18 -20M9 -41Q14 -30 24 -22',shade);
  if (b.near) {
    line('M-4 -34L12 -40M-2 -31L14 -37M0 -26L18 -32M4 -23L20 -29M9 -17L25 -23',shade,.8);
    line('M-2 -36L3 -38M8 -40L11 -41M1 -26L5 -28M13 -29L17 -30M9 -18L14 -20','#c5dcaa',.71);
    line('M-16 -9V-3M1 -7V1M9 -10V3M21 -15V-2',straw,.85);
  }
  line('M-23 -17Q-13 -28 -9 -39Q-3 -24 7 -14M-9 -39L11 -45 15 -50',ink,5);
  line('M-23 -18Q-13 -28 -9 -39Q-3 -24 7 -15M-9 -39L11 -45 15 -50',gold,2.1);
  line('M-6 -35L-14 -45 -18 -44M-13 -33L-4 -45 -1 -43',ink,3.8);
  line('M-9 -39L-14 -45 -18 -44M-9 -39L-4 -45 -1 -43',gold,1.45);
  // Lit doorway and the timber gallery.
  shape('M-16 0V-12L-8 -20 1 -10V5Z',straw);
  fill('M-13 0V-11L-8 -14 -3 -9V4Z',dark);
  line('M-11 -1V-9L-8 -11 -5 -8V2',gold,1.35);
  line('M-18 -11L-9 -23 3 -9',ink,4.4);
  line('M-18 -12L-9 -23 3 -10',cream,1.65);
  dot(-9,-27,3,gold,1.3);
  dot(-9,-27,1.2,shade);
  // Split palisade leaves an opening between the gate posts.
  for (const sign of [-1,1]) {
    const start = sign < 0 ? 14 : 3;
    const steps = sign < 0 ? 7 : 9;
    for (let i=0; i<steps; i++) {
      const x = (start + i*4.4) * sign;
      const y = 12 - x*x*.0062, h = i === 0 || i === steps-1 ? 12 : 8;
      const path = new Path2D();
      path.moveTo(x-2.25,y); path.lineTo(x-2.25,y-h);
      path.lineTo(x,y-h-2.9); path.lineTo(x+2.25,y-h);
      path.lineTo(x+2.25,y); path.closePath();
      shape(path,sign < 0 ? '#bd7d4a' : '#96623b',1.1);
      hatch(`M${x-1} ${y-h}v${h-1}`,straw,.9);
    }
  }
  line('M-42 -4Q-31 3 -15 5M3 6Q22 5 39 -3',oak,2.8);
  line('M-42 -5Q-31 2 -15 4M3 5Q22 4 39 -4',straw,1.1);
}

function village(b, seed) {
  b.banner(13,-36,.75);
  lodge(b,-13,-2,.87,seed%2 ? '#ce7844' : straw,oak);
  lodge(b,6,6,1.06,straw,'#a9673a');
  b.line('M-29 1L-14 6M-27 4V-2M-16 8V2',oak,2);
  b.line('M-29 0L-14 5',cream,.9);
}

function tower(b,x,y,s) {
  const { at, shape, fill, line, cloth, shade, light, hatch } = b;
  at(x,y,s,() => {
    shape('M-13 0L-10 -22 1 -18 2 4Z',wood);
    shape('M2 4L1 -18 10 -22 13 0Z',oak);
    line('M-10 -2L-1 -15M-9 -17L0 0M3 -16L10 -1M3 0L9 -16',ink,1.45);
    line('M-11 -1L-8 -20M0 -16L1 3',straw,1.3);
    shape('M-14 -30L0 -26 14 -31 14 -19 0 -15 -14 -19Z',dark);
    fill('M-13 -24L0 -20 0 -16 -13 -20Z',wood);
    fill('M0 -20L13 -24V-20L0 -16Z',oak);
    line('M-12 -29V-24M0 -26V-20M11 -29V-23',gold,2);
    shape('M-18 -31L-3 -42 16 -32 0 -26Z',cloth);
    fill('M-3 -41L0 -27 15 -32Z',shade);
    line('M-17 -31L-3 -41 0 -28',light,1.7);
    hatch('M-7 -38L-10 -32M-3 -38L-5 -31',shade);
    line('M-18 -30L0 -25 16 -31',straw,1.35);
  });
}

function fort(b) {
  const { shape, fill, hatch, line, banner } = b;
  banner(0,-47,.86);
  shape('M-28 -3L-25 -18 2 -25 27 -17 29 -1 1 7Z','#726b52');
  tower(b,-20,-2,.76);
  tower(b,20,-2,.76);
  shape('M-31 -8L-31 3 0 12 31 3 31 -8 25 -6 25 -2 20 0 20 -5 14 -4 14 0 8 2 8 -10 -9 -10 -9 2 -15 1 -15 -4 -21 -6 -21 -1 -26 -2 -26 -6Z','#b7ab8a');
  fill('M8 3L30 -4V2L8 9Z','#746f61');
  hatch('M-30 0L-12 5M-22 2V4M-16 2V4M11 5L26 0',ink);
  shape('M-9 10V-9H8V11Z',wood);
  fill('M-5 10V-3Q0 -9 4 -3V11Z',dark);
  line('M-11 -9L-1 -18 11 -9Z',ink,3.2);
  fill('M-11 -9L-1 -18 11 -9Z',b.cloth);
  line('M-11 -9L-1 -18 11 -9',gold,1.35);
}

function watchtower(b) {
  b.banner(-3,-51,.83);
  tower(b,-3,3,1.02);
  b.line('M4 9L14 -15M11 11L21 -13M8 4L13 6M11 -2L16 0M14 -8L19 -6',oak,2);
  b.line('M5 8L15 -15',straw,1);
}

function shrine(b) {
  const { shape, fill, line, hatch, dot, at } = b;
  for (const [x,y,s] of [[-18,-4,.68],[18,-4,.6],[0,6,1]]) {
    at(x,y,s,() => {
      shape('M-12 0L-10 -31 -5 -38 4 -41 10 -37 12 -5 8 1 -4 3Z','#b3b395');
      fill('M4 -40L9 -36 11 -6 7 0 3 -2 6 -28Z','#596d69');
      fill('M-9 -30L-4 -37 4 -40 5 -36 -5 -32 -9 -19Z',cream);
      hatch('M-8 -16L-5 -14 -8 -9M3 -32L0 -28',pine);
      line('M-2 -28L3 -21 -6 -11M-6 -21L3 -11M-2 -28L-6 -21M-2 -18V-6',pine,3.8);
      line('M-2 -28L3 -21 -6 -11M-6 -21L3 -11M-2 -28L-6 -21M-2 -18V-6',gold,1.55);
    });
  }
  for (const x of [-16,17]) {
    dot(x,3,4,oak,1.1);
    shape(`M${x-4} 3q-2 -6 5 -10q-2 5 2 7l-1 4Z`,gold,1);
    dot(x,1,1.85,cream);
  }
}

function mine(b) {
  const { shape, fill, line, hatch, dot } = b;
  shape('M-31 -5L-23 -20 -20 -28 -11 -31 -6 -37 6 -39 13 -29 21 -27 25 -15 32 -7 28 1 11 3 -8 2 -26 0Z','#898e81');
  fill('M-29 -6L-19 -26 -8 -29 -5 -36 5 -38 -3 -28 -18 -20Z','#ded3ab');
  fill('M2 -37L11 -29 9 -23 20 -26 24 -14 30 -7 26 -1 9 2 0 -12Z','#4a605b');
  fill('M6 -33L10 -27 9 -22 5 -27ZM15 -21L19 -24 22 -13 14 -16Z','#985737');
  hatch('M-26 -5L-23 -14 -18 -17M-12 -26L-5 -32M4 -34L7 -30 5 -26M14 -10L17 -13 20 -10',pine);
  // A black adit, a braced portal and the ore wagon outside it.
  shape('M-20 1L-18 -21 3 -20 6 1Z',dark);
  shape('M-22 1L-20 -21H-15L-17 1ZM2 2L0 -20H5L7 2Z',wood);
  shape('M-23 -24L7 -23 7 -18 -23 -19Z','#bb723b');
  line('M-22 -23L6 -22M-21 0L-19 -17M3 -16L5 0',gold,1.3);
  line('M-15 -11L-8 -18M-6 -18L1 -10',wood,2.4);
  dot(-14,-9,2.2,gold,1);
  line('M-11 -5L-23 10M-4 -5L-10 12M-14 0L-5 1M-19 6L-8 7',oak,2.8);
  line('M-11 -5L-23 9M-4 -5L-10 11','#d4cda9',1);
  shape('M9 -7L12 -12 18 -15 22 -10 26 -11 29 -6 15 -2Z','#ad6c4a');
  fill('M11 -7L14 -11 18 -13 16 -8Z',gold);
  shape('M8 -8L21 -6 30 -9 28 -1 20 3 10 1Z',wood);
  fill('M21 -5L29 -8 27 -2 20 2Z',oak);
  line('M9 -6L21 -4 28 -6',straw);
  for (const x of [13,23]) {
    dot(x,3,3,ink);
    dot(x,3,1,gold);
  }
}

function logging(b) {
  lodge(b,-9,-5,.9,'#b4643e','#80452d');
  // Trees left standing behind the timber yard.
  for (const [x,y,s] of [[15,-6,.9],[24,-3,.75]]) {
    b.at(x,y,s,() => {
      b.line('M0 4V-10',oak,4);
      b.shape('M-10 -3L-5 -12 -8 -11 -3 -22 -5 -21 0 -36 6 -20 4 -21 9 -11 5 -12 11 -3 0 -5Z',pine);
      b.fill('M-8 -5L-4 -12 -6 -12 -2 -22 -4 -21 0 -34 0 -17 3 -13 -1 -14 1 -8Z','#83a364');
    });
  }
  for (const [x,y] of [[-13,6],[-4,8],[-9,0]]) {
    b.at(x,y,1,() => {
      b.shape('M0 -4L24 -11Q31 -10 27 -3L0 4Z','#a9653a');
      b.line('M0 -3L24 -10',gold,1.3);
      b.hatch('M5 0L24 -6',oak,1.1);
      b.dot(0,0,4.4,'#f1cb85',1.45);
      b.dot(0,0,1.6,'#ac6b38');
    });
  }
}

function fishery(b) {
  const { shape, fill, line, hatch, at } = b;
  shape('M-28 -8L5 -17 31 -8 31 -3 0 7 -28 -2Z',oak);
  shape('M-28 -9L5 -18 31 -9 0 2Z','#d4a467');
  hatch('M-20 -10L4 0M-14 -12L10 -2M-8 -13L16 -4M-2 -15L22 -6',oak);
  for (const [x,y] of [[-25,2],[0,9],[26,1]]) {
    at(x,y,1,() => {
      shape('M-2 0V-12H2V1Z',wood);
      line('M-2 -12H2',cream,1.5);
    });
  }
  lodge(b,-10,-6,.87,b.cloth,b.shade);
  line('M10 -8V-26L26 -19V-10',ink,3.8);
  line('M10 -8V-26L26 -19V-10',wood,1.6);
  for (const [x,y] of [[14,-24],[20,-21]]) {
    at(x,y,.82,() => {
      shape('M-3 -1L0 3 3 0 1 4Q6 10 0 14Q-5 10 -1 4Z','#95c7ba',1.2);
      fill('M0 4Q5 10 0 13Z',cream);
    });
  }
  shape('M-30 -3Q-21 6 -5 3L-10 10Q-28 13 -30 -3Z',wood);
  line('M-28 1Q-21 8 -8 5',straw);
}

function caravan(b) {
  const { shape, fill, line, dot, hatch } = b;
  // Covered wagon viewed from the left-hand end.
  line('M-23 -6L6 -4',oak,4);
  shape('M-6 -7V-25Q-4 -35 7 -32L22 -28Q31 -26 30 -13L29 -6 7 -3Z',cream);
  fill('M5 -31Q13 -26 11 -8L29 -8V-16Q27 -25 22 -26Z','#d7ad72');
  hatch('M12 -29Q20 -25 18 -8M20 -27Q26 -22 25 -9',oak);
  fill('M-4 -11V-23Q1 -32 6 -23V-11Z',dark);
  shape('M-7 -13L10 -9 31 -13 28 -4 9 0 -7 -4Z',wood);
  fill('M10 -8L30 -12 27 -5 10 -1Z',oak);
  line('M10 -7L29 -11',straw);
  for (const [x,y] of [[2,0],[22,-2]]) {
    dot(x,y,7,straw,1.8);
    dot(x,y,5.3,oak);
    b.at(x,y,1,()=>line('M-5 0H5M0 -5V5M-4 -4L4 4M-4 4L4 -4',straw,1.1));
    dot(x,y,2,ink);
  }
  shape('M-21 -10L-24 -1 -21 6 -24 7 -28 0 -25 -11 -16 -12 -12 -3 -10 4 -14 4Z',oak);
  shape('M-14 -10L-11 0 -16 7 -17 5 -15 -3 -22 -5 -20 1 -24 10 -27 9 -24 1 -29 -9 -27 -16 -32 -12 -35 -14 -31 -21 -33 -25 -28 -23 -26 -26 -25 -21 -20 -13Q-9 -16 -9 -10L-8 -3 -10 1Z','#bb7044');
  fill('M-26 -23L-24 -23 -18 -14 -21 -12 -24 -18 -27 -18Z',dark);
  line('M-26 -15L-23 -10 -10 -9',gold,1.6);
  dot(-30,-19,1,ink);
}

// Different silhouettes for watch cloaks, household guards and ship crews.
function scout(b) {
  const { shape, fill, line, dot, hatch, cloth, light, shade } = b;
  b.banner(10,-48,.91);
  // Raven crossing in front of the pennant bearer.
  shape('M-31 -43Q-20 -41 -16 -35L-13 -36Q-8 -40 -3 -39L-10 -34 -8 -33 -13 -32 -19 -29 -21 -30 -18 -33 -25 -36 -22 -36Z',ink,1.15);
  for (const [x,y,s] of [[13,1,.84],[-7,7,1.13]]) {
    b.at(x,y,s,() => {
      shape('M-6 -16H5L8 -3 12 0 11 2H4L1 -8 -3 -4 -6 3H-14V0L-10 -2Z',oak);
      shape('M-13 -6L-7 -26 2 -29Q10 -23 12 -13L17 -7 12 -8 14 -5 4 -4 0 -7 -3 -5 -8 -8Z',cloth,2);
      fill('M2 -26Q4 -14 11 -9L14 -6 5 -5 -1 -11 -4 -20Z',shade);
      line('M-12 -7L-8 -9 -3 -6 0 -8 5 -5 11 -6',gold,1.4);
      hatch('M5 -20L8 -12M-8 -12L-7 -17',light);
      shape('M-10 -20Q-11 -30 -6 -34Q-3 -38 3 -33L8 -30 5 -29 7 -22 3 -17 -6 -17Z',cloth,1.8);
      fill('M-9 -26Q-8 -35 -3 -34L3 -32 -3 -31Z',light);
      fill('M-10 -26L-5 -29 -1 -26 -2 -21 -7 -19 -11 -22Z',dark);
      fill('M-10 -25L-5 -26 -3 -23 -6 -21 -10 -23Z','#e7b379');
      line('M-8 -18L-3 -15 5 -20',straw,1.85);
      dot(-1,-16,1.9,gold,1);
      // Walking stick.
      line('M-12 0L-16 -23',ink,3.8);
      line('M-13 -1L-16 -23',wood,1.75);
      shape('M-15 -15L-7 -21 -4 -17 -12 -11Z',shade,1.35);
      dot(-14,-14,2.1,straw,1.1);
      if (b.near) {
        dot(-7.3,-24.4,.74,ink);
        line('M2 -29Q3 -25 0 -22M-2 -13L-1 -9M6 -15L10 -10',light,.8);
        line('M-12 0H-7M6 0H9',straw,.8);
      }
    });
  }
}

function infantry(b) {
  const { shape, line, fill, dot, cloth, shade, light } = b;
  b.banner(3,-50,1.03);
  for (const [x,y,s] of [[-16,0,.91],[17,0,.89],[0,9,1.06]]) {
    b.at(x,y,s,() => {
      line('M-10 -3V-41',ink,2.8);
      line('M-10 -4V-37',wood,1.1);
      shape('M-12 -37L-10 -44 -8 -37 -10 -35Z',cream,1.2);
      shape('M-6 -13L4 -11 8 -1 6 1 4 0 0 -6 -2 0 -9 0 -9 -2 -6 -4Z',oak);
      shape('M-11 -17L-8 -23 1 -26 8 -23 12 -10 3 -9 -8 -10Z',cloth);
      line('M-7 -21L-10 -17',light,1.6);
      dot(-10,-16,2.4,'#edc28a',1.3);
      shape('M-5 -26L-4 -21 1 -17 5 -21 6 -29Z',oak);
      shape('M-7 -29Q-5 -38 2 -36Q9 -35 8 -23L-6 -26Z','#99aca7',2);
      fill('M0 -35Q7 -35 7 -25L1 -26Z',pine);
      line('M-6 -29Q-4 -35 0 -35',cream,1.6);
      line('M-7 -28L8 -26M-2 -28V-23',gold,1.8);
      // Round shield with two painted quarters and bronze boss.
      dot(4,-11,10.25,gold,1.85);
      dot(4,-11,8.35,cloth);
      fill('M4 -11L4 -19Q-3 -19 -4 -11ZM4 -11L12 -11Q11 -3 4 -3Z',shade);
      line('M-3 -14L4 -10 10 -15',light,1.55);
      dot(4,-11,3.5,straw,1.6);
      dot(3,-12,1.35,cream);
      if (b.near) {
        line('M5 -34L6 -28M-4 -30L0 -29M-1 -4L-4 -2',light,.8);
        dot(-4,-25,.8,ink);
        for (const [px,py] of [[4,-18],[11,-11],[4,-4],[-3,-11]]) dot(px,py,.82,cream);
      }
    });
  }
}

function ship(b) {
  const { shape, fill, line, dot, hatch, cloth, shade } = b;
  // Swept stem, tawny canvas and a gold-carved prow.
  line('M-2 -44L-2 -7M-2 -44L-29 -16M-2 -44L27 -14',ink,1);
  line('M-2 -45L-2 -6',ink,3.2);
  line('M-2 -44L-2 -7',wood,1.3);
  shape(b.side === 'enemy' ? 'M-2 -44L13 -44 15 -37 10 -38 6 -36 2 -38 -2 -38Z'
    : b.side === 'own' ? 'M-2 -44L14 -44 9 -41 15 -38 -2 -38Z'
    : 'M-2 -44L16 -41 -2 -38Z',cloth,1.2);
  shape('M-18 -38L18 -34Q29 -21 15 -9Q8 -18 -19 -13Q-10 -26 -18 -38Z',cream,1.85);
  fill('M-14 -36L-7 -35Q-2 -22 -8 -15L-15 -14Q-9 -24 -14 -36ZM-1 -34L5 -34Q12 -24 6 -14L0 -15Q5 -24 -1 -34ZM10 -34L16 -33Q25 -21 15 -11L11 -14Q19 -25 10 -34Z',cloth);
  fill('M-15 -16Q6 -27 22 -23L16 -10Q7 -18 -15 -14Z','#71462c36');
  hatch('M-4 -36Q2 -24 -4 -15M8 -34Q15 -23 8 -15',oak);
  line('M-22 -39L21 -34',ink,3.3);
  line('M-22 -40L21 -35',straw,1.45);
  if (b.side !== 'neutral') {
    dot(3,-24,7,shade,1);
    line(b.side === 'enemy' ? 'M0 -27L6 -21M0 -21L6 -27' : 'M3 -28L7 -24 3 -20 -1 -24Z',cream,2.1);
  }
  shape('M-29 -12Q-10 -15 28 -14L22 -5 -16 -2Z',oak);
  shape('M-33 -20Q-28 -27 -26 -17Q-30 -8 -9 -7Q22 -7 24 -17Q25 -28 30 -25Q35 -24 33 -19L29 -21Q28 -2 13 3Q-7 9 -23 1L-28 -5Z','#b2663c',2);
  fill('M-26 -7Q-12 4 23 -4Q14 5 -8 5L-20 1Z',oak);
  line('M-31 -19Q-27 -2 -9 -4Q22 -4 26 -18L28 -23 32 -21',straw,1.7);
  if (b.near) {
    line('M-23 -2Q-8 9 18 2M21 -6Q25 -10 26 -15',gold,.8);
    line('M-17 -37L-24 -13M17 -34L21 -15',ink,.85);
    line('M-10 -33L-10 -28M-1 -33Q2 -28 0 -23M14 -31L16 -25','#eee2b581',.8);
  }
  for (let i=0; i<5; i++) {
    const x = -17+i*8, y = -4 - x*x*.009;
    dot(x,y,4.1,i%2 ? cloth : gold,1.2);
    dot(x,y,1.6,shade);
    if (i<4) line(`M${x+4} ${y+2}l8 13`,gold,1.5);
  }
  line('M-32 3L-22 5M-22 7Q-10 10 5 8M18 5L26 1M-29 8H-25',cream,1.3);
}

function iron(b) {
  const { shape, fill, hatch, line } = b;
  shape('M-22 0L-17 -12 -8 -16 -3 -25 8 -27 15 -18 13 -10 19 -8 22 -1 15 4 -5 6Z','#914d34',2);
  fill('M-17 -11L-8 -15 -5 -9 -10 -6 -19 -6ZM-7 -16L-2 -24 7 -26 6 -17 0 -13ZM2 -3L13 -10 18 -6 12 0Z','#e2a563');
  fill('M8 -26L14 -18 11 -10 2 -7 5 -15ZM-15 -4L-8 -6 -3 2 -8 4Z','#513c34');
  // Slaty blue ore cuts across the exposed red seam.
  shape('M-13 -3L-9 -12 1 -17 9 -12 4 1 -5 6Z','#60797c',1.6);
  fill('M-11 -5L-8 -11 1 -16 -1 -10Z','#d4ddcc');
  fill('M-1 -10L7 -12 4 -1 -4 4Z','#304d52');
  line('M-10 -5L-1 -10 5 -11M-3 -23L6 -25',cream,1.3);
  hatch('M-1 -7L-3 -2M-18 -7L-11 -10M13 1L19 -4',gold,1.15);
}

function stone(b) {
  for (const [x,y,s] of [[5,-8,1.12],[-9,2,1.03],[12,6,.78]]) {
    b.at(x,y,s,() => {
      b.shape('M-12 -9L-6 -16 7 -17 12 -13 10 -1 0 2 -11 0Z','#ada78f',1.85);
      b.fill('M-10 -10L-6 -15 7 -16 11 -13 2 -9Z','#f4e3bf');
      b.fill('M3 -9L11 -13 9 -2 1 1Z','#6a7570');
      b.hatch('M-2 -15L0 -13 -3 -10M-8 -7L-5 -6 -7 -3',oak);
    });
  }
}

function wheat(b) {
  const { shape, fill, line, hatch, at } = b;
  shape('M-9 5L-4 -4 -8 -18 -2 -13 1 -18 3 -11 11 -17 5 -4 10 4 0 7Z','#bf8436');
  for (const [x,y,bend] of [[-5,-2,-.62],[0,-4,.04],[4,-2,.66]]) {
    at(x,y,1,() => {
      // Draw a separate arch for each of the three heads.
      const dx = Math.sin(bend)*18;
      line(`M0 4L${dx} -18`,ink,3.35);
      line(`M0 4L${dx} -18`,straw,1.6);
      const tip = dx*1.36;
      const d = `M${dx*.52} -9Q${dx-8} -13 ${tip} -23Q${dx+8} -20 ${dx*.52} -9Z`;
      shape(d,gold,1.65);
      line(`M${dx*.52} -11L${tip} -22`,cream,1.38);
      for (const t of [.36,.63]) {
        const x = dx*.52 + (tip-dx*.52)*t, y = -10 - 12*t;
        hatch(`M${x-2.6} ${y-1.6}L${x} ${y}l2.4 -1.5`,oak,.93);
      }
    });
  }
  fill('M-5 -4L-19 -13Q-18 -4 -5 -4ZM5 -4L19 -11Q14 -4 5 -4Z',pine);
  line('M-6 -4L6 -3',oak,4.3);
  line('M-5 -4L5 -3',cream,1.4);
}

function cattle(b) {
  const { shape, fill, line, dot } = b;
  shape('M-7 -6L-7 6H-11L-13 -9 6 -11 13 3V6H9L2 -3Z',oak);
  shape('M-13 -8Q-12 -18 3 -18L14 -17 18 -15 17 -8 20 4 17 7 11 -4 -1 -3 -2 7 -6 7 -9 -4Z','#c77c46');
  fill('M-4 -16L2 -17Q9 -13 7 -6L-1 -4 -4 -9Z',cream);
  line('M17 -15Q22 -15 21 -5L23 -2',ink,2.15);
  shape('M-18 -15L-13 -20 -6 -20 1 -16 -3 -12 -6 -5 -14 -5Z','#ae5835');
  shape('M-16 -17Q-22 -19 -23 -26Q-19 -21 -13 -22L-7 -21Q-2 -21 2 -26Q2 -18 -5 -16L-8 -18 -14 -18Z',cream,1.65);
  fill('M-13 -17L-7 -17 -11 -12Z',cream);
  dot(-14,-13,1.3,ink);
  dot(-7,-13,1.3,ink);
  shape('M-16 -9Q-10 -12 -5 -9L-6 -4Q-9 -1 -15 -4Z','#f1c79a',1.3);
  dot(-13,-6,1,oak);
  dot(-8,-6,1,oak);
}

function sheep(b) {
  const { shape, fill, line, dot } = b;
  line('M-11 -8L-11 5M-5 -6L-4 7M10 -6L11 7M16 -8L16 4',ink,3.55);
  shape('M-13 -6Q-18 -13 -11 -18Q-9 -24 -2 -22Q5 -28 10 -22Q18 -23 19 -16Q25 -9 18 -6Q17 0 10 -2Q7 3 2 0Q-5 3 -7 -3Z',cream,1.9);
  fill('M-7 -8Q-1 -6 3 -10Q10 -8 12 -12L19 -12 17 -7Q13 -2 9 -4Q3 1 -3 -2Z','#baa986');
  shape('M-22 -14L-15 -12 -8 -16 -2 -14 -6 -9 -7 -4 -13 -2 -17 -8Z',pine);
  shape('M-19 -14Q-20 -19 -15 -20Q-13 -24 -8 -20Q-2 -19 -5 -14L-12 -11Z',cream,1.45);
  dot(-14,-9,1.12,cream);
  dot(-9,-9,1.12,cream);
}

function fish(b) {
  const { shape, fill, dot, line, at } = b;
  for (const [x,y,s] of [[3,-14,.92],[-3,-2,1]]) {
    at(x,y,s,() => {
      shape('M-19 -1Q-14 -11 -7 -10L-4 -14 2 -10 8 -6 17 -13 15 -5 20 0 10 -1Q-4 10 -19 -1Z','#4a9190',1.7);
      fill('M-16 0Q-12 -4 -6 -4L9 -4Q-2 4 -10 2Z',cream);
      line('M-7 -8Q-3 -4 -6 1',pine,1.4);
      dot(-12,-4,2,ink);
      dot(-12.4,-4.6,.72,cream);
    });
  }
  line('M-21 5Q-16 7 -7 6M2 5Q10 7 18 5',cream,1.5);
}

const sprites = {
  capital, village, fort, mine, logging, fishery, watchtower, shrine,
  scout, infantry, ship, caravan,
  Iron: iron, Stone: stone, Wheat: wheat, Cattle: cattle, Sheep: sheep, Fish: fish
};

export function drawSprite(ctx, kind, seed = 0, side = 'neutral', detail = 'normal') {
  if (!Object.hasOwn(sprites,kind)) return false;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  sprites[kind](brush(ctx,side,detail),seed);
  ctx.restore();
  return true;
}
