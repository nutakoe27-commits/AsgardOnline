import { around, tile } from '../../public/league-map.mjs';
import { kingdomOrder, newKingdomTraining } from '../../public/kingdom-engine.mjs';
import { atlasRoute } from '../../public/kingdom-map.mjs';

// An explored district in the real procedural atlas, used only for UI screenshots.
const world = newKingdomTraining();
world.seed = 2630;
world.tick = 12;
world.chapter = 'Экспансия';
const hero = 'raven';
const house = world.houses[hero];
const center = tile(738, 669);
const capital = tile(736, 667);
const landfall = tile(735, 665);
const valley = tile(741, 667);
const mine = tile(741, 665);
const fort = tile(741, 671);
const scout = Object.values(world.companies).find((unit) => unit.house === hero);
const oldCapital = world.cities[house.capital];
delete world.cities[house.capital];
house.capital = capital;
house.seen = Object.fromEntries(around(center, 15).map((k) => [k, true]));
house.surveyed = Object.keys(house.seen).length;
house.stock = { provisions: 840, timber: 620, stone: 310, iron: 185, silver: 1420 };
house.events.unshift({ id: ++world.serial, tick: world.tick, kind: 'war', text: 'Чужая дружина замечена у Железной шахты.', k: mine });
world.cities[capital] = { ...oldCapital, k: capital, population: 22, buildings: ['longhouse', 'barracks', 'granary'] };
world.cities[valley] = { ...oldCapital, k: valley, name: 'Зелёная долина', kind: 'village', population: 11,
  buildings: ['longhouse'], recruited: 0 };
world.outposts[landfall] = { house: hero, city: capital, name: 'Северный порт', k: landfall, kind: 'harbor', supply: 100 };
world.outposts[mine] = { house: hero, city: capital, name: 'Железная шахта', k: mine, kind: 'mine', supply: 100 };
world.outposts[fort] = { house: hero, city: valley, name: 'Волчий форт', k: fort, kind: 'fort', supply: 100 };
Object.assign(scout, { k: center, origin: capital, kind: 'spears', name: 'Дружина Северного ворона',
  people: 5, maximum: 6, morale: 85, supply: 3, experience: 4 });
const ship = { ...scout, id: 'company-' + ++world.serial, k: tile(732, 668), kind: 'drakkar', name: 'Драккар Северного порта', orders: [] };
world.companies[ship.id] = ship;
const raider = Object.values(world.companies).find((unit) => unit.kind === 'raiders');
raider.k = tile(740, 664);
kingdomOrder(world, hero, { action: 'march', unit: scout.id, path: atlasRoute(world, center, fort) });
kingdomOrder(world, hero, { action: 'queue-task', unit: scout.id, kind: 'supply' });
kingdomOrder(world, hero, { action: 'queue-task', unit: scout.id, kind: 'fortify' });
const sharedActor = process.argv[2];
if (sharedActor) {
  world.tick = 11 * 24;
  world.ticksPerSeason = 180;
  world.pulse = world.tick * 12;
  world.season = 1;
  world.revision = world.pulse;
  house.id = sharedActor;
  world.houses[sharedActor] = house;
  delete world.houses[hero];
  for (const entity of [...Object.values(world.cities), ...Object.values(world.companies), ...Object.values(world.outposts)]) {
    if (entity.house === hero) entity.house = sharedActor;
  }
}
console.log(JSON.stringify(world));
