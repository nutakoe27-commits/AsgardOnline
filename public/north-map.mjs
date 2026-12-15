const houses = {
  farm: ['Земледельцы', '#3c6652', 'M20 34V15M20 20Q11 20 11 12Q20 12 20 20M20 28Q11 28 11 20Q20 20 20 28M20 20Q29 20 29 12Q20 12 20 20M20 28Q29 28 29 20Q20 20 20 28M20 15Q15 11 20 7Q25 11 20 15'],
  port: ['Торговый порт', '#2d5a74', 'M20 10V27M19 11L11 22H19M22 12L29 22H22M8 24L12 30Q20 34 28 30L32 24Q20 29 8 24'],
  iron: ['Кузнецы', '#764328', 'M13 31L26 10M13 11L28 21L31 16L16 6ZM10 26L26 31M13 23L28 28'],
  faith: ['Хранители святилищ', '#52527a', 'M20 29V11M20 9L10 19H15L9 25H31L25 19H30ZM13 33L20 28L27 33'],
  raven: ['Налётчики', '#273646', 'M10 15L19 19L23 13L31 16L26 18L23 28L15 34L17 26L8 22L15 22Z'],
  crown: ['Королевство', '#734452', 'M11 27L8 13L15 19L20 10L25 19L32 13L29 27ZM13 31H27'],
};

export const houseInfo = c => Object.hasOwn(houses, c.kind) ? houses[c.kind] : houses.crown;

// The same silhouettes identify the same places in both display modes.
// Keep existing deposits, player's construction and units on their own layers.
const pieces = {
  town: { site: 'village', symbol: ['sites', 'Hamlet at a silver mine'], label: 'Поселение' },
  port: { site: 'tradePost', symbol: ['sites', 'Fortified independent market town'], label: 'Торговый город' },
  crown: { site: 'capital', symbol: ['sites', 'Viking royal capital'], label: 'Столица' },
  camp: { site: 'camp', symbol: ['sites', 'Raiders camp with a bonfire'], label: 'Лагерь' },
  mine: { site: 'mine', symbol: ['improvements', 'Mine'], label: 'Шахта' },
  deposit: { deposit: 'Iron', symbol: ['resources', 'Iron'], label: 'Жила' },
  barrow: { marker: ['sites', 'Barrow'], symbol: ['sites', 'Ancient sacred standing stones'], label: 'Курган' },
  ruin: { marker: ['sites', 'North ruins'], symbol: ['improvements', 'Ancient ruins'], label: 'Руины' },
  shrine: { site: 'shrine', symbol: ['improvements', 'Holy site'], label: 'Святилище' },
  post: { site: 'watchtower', symbol: ['improvements', 'Fort'], label: 'Аванпост' },
  caravan: { marker: ['units', 'Caravan'], symbol: ['units', 'Caravan'], label: 'Караван' },
};
const crestKind = { oak: 'farm', ship: 'port', axe: 'iron', tree: 'faith', raven: 'raven', crown: 'crown' };
const badgeIcons = {
  mine: 'M8 32L27 12M9 10Q25 6 32 26Q22 16 9 10ZM17 32H33L28 25H22Z',
  deposit: 'M7 25L15 13L26 11L33 23L21 33ZM15 13L22 23L26 11M22 23L21 33M7 25L22 23L33 23',
  barrow: 'M6 30Q17 5 34 30ZM17 30V23Q20 18 23 23V30M20 17V8M15 12H25',
  ruin: 'M9 32V15H14V20L21 14V8H30V31H24V25H16V32Z',
  shrine: houses.faith[2], camp: houses.raven[2], post: 'M11 33V17L9 11H15V15H19V11H23V15H27V11H32L29 17V33ZM11 19H29',
  caravan: 'M9 25V15Q9 8 20 8T31 15V25ZM9 19H31M14 25A4 4 0 1 1 13.9 25M27 25A4 4 0 1 1 26.9 25',
  town: 'M7 22L20 9L33 22M11 18V32H18V24H22V32H29V18',
};

function knownSite(t) {
  const s = t.north;
  if (!s || !t.v || t.g === 'Fog' || s.k !== t.k || !Object.hasOwn(pieces, s.kind)) return;
  if (s.kind === 'caravan' && (!s.visible || t.rememberedOnly)) return;
  return s;
}

export function northPiece(t) {
  const s = knownSite(t);
  if (!s || t.c || t.work?.kind || t.marker || t.n || t.construction) return;
  if (s.kind === 'town' && s.visible && !t.rememberedOnly) {
    if (s.crest === 'ship') return pieces.port;
    if (s.crest === 'crown') return pieces.crown;
  }
  return pieces[s.kind];
}

const drawings = new Map();
function path(d) {
  if (!drawings.has(d)) drawings.set(d, new Path2D(d));
  return drawings.get(d);
}
const shield = 'M1 1H39V24Q39 35 20 45Q1 35 1 24Z';
const coin = 'M20 2A19 19 0 1 0 20 40A19 19 0 1 0 20 2Z';
function badge(a, site, live, box, selected) {
  const heraldry = live && Object.hasOwn(crestKind, site.crest) && houses[crestKind[site.crest]];
  const shape = path(heraldry ? shield : coin);
  const hostile = live && site.hostile, contested = live && site.contested;
  a.save();
  a.translate(box.x - box.w / 2, box.y - box.h / 2);
  a.scale(box.w / 40, box.h / 46);
  a.lineCap = a.lineJoin = 'round';
  a.strokeStyle = '#142f3c'; a.lineWidth = 6; a.stroke(shape);
  a.fillStyle = heraldry ? heraldry[1] : live ? '#523f34' : '#59615e'; a.fill(shape);
  a.strokeStyle = selected || (live && site.controller) ? '#ffd168' : '#fae2a8';
  a.lineWidth = selected || (live && site.controller) ? 3 : 1.8; a.stroke(shape);
  a.lineWidth = 3.2;
  a.stroke(path(heraldry ? heraldry[2] : badgeIcons[site.kind] || badgeIcons.town));
  if (hostile || contested) {
    // A cross signals danger. A split diamond denotes a disputed claim.
    const mark = path('M36 17L49 30L36 43L23 30Z');
    a.fillStyle = hostile ? '#8b2e25' : '#ffda80';
    a.fill(mark); a.lineWidth = 2;
    a.strokeStyle = hostile ? '#fff2d6' : '#342616'; a.stroke(mark);
    a.lineWidth = 3.5;
    a.stroke(path(hostile ? 'M31 25L41 35M31 35L41 25' : 'M36 24V36'));
  }
  a.restore();
}

function free(chart, rect) {
  const near = b => Math.abs(b.x - rect.x) < (b.w + rect.w) / 2 + 2 && Math.abs(b.y - rect.y) < (b.h + rect.h) / 2 + 2;
  return !chart.banners.some(near) && !chart.standards.some(near);
}

// Draw only the server-filtered public snapshot. A remembered location gets
// a plain site symbol, never the present owner's colours, status or convoy.
export function drawNorthInk(a, chart, sites, scale, pitch = 1) {
  if (!sites.length || chart.targeting) return;
  const captions = [], size = Math.round(Math.max(13, Math.min(29, scale * .31)));
  for (const { t, sx, sy } of sites) {
    const site = knownSite(t);
    if (!site) continue;
    const live = site.visible && !t.rememberedOnly, active = chart.focus === t.k;
    const hasUnit = !!t.units?.length, crowded = hasUnit || t.n || t.work?.kind || t.c || t.marker;
    const left = hasUnit || !t.n;
    const width = hasUnit ? Math.round(size * .82) : size;
    const positions = hasUnit ? [[-.28, .26], [-.28, -.32]] :
      [[left ? -.29 : .29, -.23], [left ? -.29 : .29, .21], [0, .32]];
    for (const [dx, dy] of positions) {
      const box = { k: t.k, x: sx + scale * dx, y: sy + scale * pitch * dy, w: width, h: width * 1.15 };
      if (!free(chart, box)) continue;
      badge(a, site, live, box, active);
      chart.banners.push(box);
      break;
    }
    if (!live || crowded || scale < 44) continue;
    const principal = site.kind === 'town' || site.kind === 'camp';
    const short = principal && site.owner ? 'ИИ' : site.contested ? 'Спор' : pieces[site.kind].label;
    const detail = active || scale >= 88;
    let text = detail && site.name ? site.name : short;
    if (principal && site.owner && !text.endsWith('ИИ')) text += ' · ИИ';
    captions.push({ k: t.k, x: sx, y: sy + scale * pitch * .34, text, short, active });
  }
  a.save();
  a.font = '600 11px system-ui,sans-serif';
  a.textBaseline = 'middle'; a.textAlign = 'center';
  captions.sort((l, r) => Number(r.active) - Number(l.active));
  for (const { k, x, y, text, short, active } of captions) {
    for (const label of text === short ? [short] : [text, short]) {
      const w = Math.ceil(a.measureText(label).width) + 10, h = 16;
      const box = { k, x, y, w, h };
      if (w > Math.max(80, scale * (active ? 2.2 : 1.3)) || !free(chart, box)) continue;
      a.beginPath(); a.roundRect(x - w / 2, y - h / 2, w, h, 4);
      a.fillStyle = active ? '#163b3b' : '#fff3da'; a.fill();
      a.strokeStyle = active ? '#ffd168' : '#746443'; a.lineWidth = 1; a.stroke();
      a.fillStyle = active ? '#fff3da' : '#142f3c'; a.fillText(label, x, y);
      chart.banners.push(box);
      break;
    }
  }
  a.restore();
}
