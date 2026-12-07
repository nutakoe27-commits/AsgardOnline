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

// Reading order of the six empty bases in the 3 × 2 tabletop atlas.
const bases = { oak: 0, slate: 1, straw: 2, pasture: 3, water: 4, soil: 5 };
const materials = new Map();
for (const [slot, names] of [
  [bases.slate, ['Stone', 'Iron', 'Coal', 'Oil', 'Aluminum', 'Uranium', 'Gems', 'Gold Ore', 'Silver',
    'Marble', 'Copper', 'Salt', 'Mine', 'Quarry', 'Oil well', 'Ancient ruins', 'City ruins', 'Moai', 'Holy site', 'Landmark']],
  [bases.straw, ['Wheat', 'Farm', 'Terrace farm', 'Polder']],
  [bases.pasture, ['Cattle', 'Sheep', 'Deer', 'Horses', 'Furs', 'Ivory', 'Camp', 'Pasture']],
  [bases.water, ['Fish', 'Whales', 'Pearls', 'Crab', 'Offshore Platform', 'Fishing Boats', 'Great Barrier Reef']],
  [bases.soil, ['Bananas', 'Cotton', 'Dyes', 'Incense', 'Silk', 'Spices', 'Wine', 'Sugar', 'Citrus', 'Truffles', 'Plantation']]
]) {
  for (const name of names) materials.set(name, slot);
}

export function baseForPiece(mark, unitTerrain) {
  if (mark) return materials.get(mark[1]) ?? (mark[0] === 'terrain' ? bases.slate : bases.oak);
  if (!unitTerrain) return null;
  return unitTerrain === 'Ocean' || unitTerrain === 'Coast' ? bases.water : bases.oak;
}
