// A local training save, not a second map generator. Only these 100 tiles
// differ from the atlas. Terrain, orders and cards read the same saved data.
import { col, distance, neighbours, row, startHex, tile, water } from './league-map.mjs';
import { companies, kingdomOrder, newKingdomTraining, visibilityOf } from './kingdom-engine.mjs';

const capital = startHex(1);
export const fjordCell = (x, y) => tile(col(capital) + x - 4, row(capital) + y - 4);

const valley = [
  'FHMHMMFHFF',
   'FGHMFHMFFG',
  'GFFHFHHGFF',
   'FGGFPGGFFF',
  'PGGGGHFGHH',
   'G~GGPGFFGG',
  'F~~~GPGGGF',
   '~~~~~GPFFF',
  '~~~~~~FFHF',
   '~~~~~GHHHP',
];
const terrain = { F: 'Forest', H: 'Hill', M: 'Mountain', G: 'Grassland', P: 'Plains', '~': 'Ocean' };

function trainingTiles() {
  const cells = {};
  valley.forEach((line, y) => [...line].forEach((symbol, x) => {
    cells[fjordCell(x, y)] = { ground: terrain[symbol], river: false, resource: null };
  }));
  for (const [k, cell] of Object.entries(cells)) {
    if (cell.ground === 'Ocean' && neighbours(Number(k)).some((n) => !water(cells[n]?.ground)))
      cell.ground = 'Coast';
  }
  for (const [x, y] of [[2, 1], [2, 2], [2, 3], [3, 4], [3, 5]]) cells[fjordCell(x, y)].river = true;
  for (const [x, y, resource] of [
    [5, 4, 'Iron'], [3, 2, 'Iron'], [6, 2, 'Stone'], [1, 3, 'Cattle'],
    [4, 5, 'Wheat'], [3, 6, 'Fish'], [7, 4, 'Sheep'],
  ]) cells[fjordCell(x, y)].resource = resource;
  return cells;
}

export function newFjordScene(dense = false) {
  const world = newKingdomTraining();
  world.rules = { trainingTiles: trainingTiles() };
  const house = world.houses.raven;
  const city = world.cities[house.capital];
  const scout = Object.values(world.companies).find((unit) => unit.house === house.id);
  city.population = dense ? 29 : 24;
  city.buildings.push('palisade');
  house.progress.learned.push('navigation', 'masonry', 'voyages');
  const port = {
    house: house.id, k: fjordCell(1, 4), name: 'Вик', kind: 'village', population: 14, recruited: 0,
    buildings: ['longhouse', 'shipyard'], workers: { farming: 3, logging: 1, mining: 0, craft: 0, trade: 0, building: 1 },
    growth: 0, queue: [],
  };
  world.cities[port.k] = port;
  world.roads = {
    [fjordCell(2, 4)]: house.id,
    [fjordCell(3, 4)]: { house: house.id, bridge: true },
  };
  const post = (kind, x, y, home = city) => {
    const k = fjordCell(x, y);
    world.outposts[k] = { k, kind, house: house.id, city: home.k, supply: 100 };
  };
  const muster = (kind, x, y, home = city) => {
    const id = 'company-' + ++world.serial;
    const people = companies[kind].people;
    home.recruited += people;
    world.companies[id] = { ...scout, id, kind, k: fjordCell(x, y), origin: home.k, people, maximum: people, orders: [] };
    return id;
  };
  post('mine', 3, 2);
  muster('drakkar', 2, 6, port);
  if (dense) {
    city.name = 'Храфнхейм у Серебряного фьорда';
    house.events.find((event) => event.kind === 'founding').text = 'Основана столица ' + city.name;
    city.buildings.push('barracks');
    house.progress.learned.push('shieldWall', 'fortification', 'assembly');
    post('logging', 1, 2, port);
    post('fort', 6, 6);
    post('watchtower', 5, 5);
    post('shrine', 5, 6);
    muster('levy', 4, 4);
  } else {
    scout.k = fjordCell(3, 3);
    muster('levy', 5, 5);
  }

  // The perimeter includes remembered land, a stretch of unmapped coast
  // and a real frontier which the scout can expand in either direction.
  for (const key of Object.keys(world.rules.trainingTiles)) {
    if (distance(city.k, Number(key)) <= 5) house.seen[key] = true;
  }
  for (const k of visibilityOf(world, house)) house.seen[k] = true;
  house.surveyed = Object.keys(house.seen).length;
  if (dense) {
    const unit = muster('spears', 5, 3);
    const path = [[6, 2], [7, 2], [8, 2], [8, 3], [8, 4], [8, 5], [8, 6]].map(([x, y]) => fjordCell(x, y));
    kingdomOrder(world, house.id, { action: 'march', unit, path });
  }
  return world;
}
