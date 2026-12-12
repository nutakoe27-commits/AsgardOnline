import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import test from 'node:test';
import { provision } from '../crm/access.mjs';
import { navigable } from '../public/kingdom-engine.mjs';
import { kingdomMapHint } from '../public/kingdom-hints.mjs';
import { HOUR, neighbours } from '../public/league-map.mjs';
import { realmPages } from '../public/live-lobby-realm.mjs';
import { expectHTTP, fixture } from './fixtures/kingdom-http.mjs';

const hometown = ({ cities, house }) => cities.find(({ k }) => k === house.capital);
const scout = ({ companies, house }) => companies.find((unit) => unit.house === house.id && unit.kind === 'scout');

// Put the two existing scouts next to each other and set up older economies. Gameplay below goes through
// the normal HTTP handlers of the world created by CRM, with its original map seed and resident IDs.
function prepareTradeAndBorder(data, worldId, player, neighbour) {
  const db = new DatabaseSync(join(data, 'world.sqlite'));
  try {
    const saved = db.prepare('SELECT state FROM kingdom_world_checkpoints WHERE world=?').get(worldId);
    const world = JSON.parse(saved.state);
    const first = world.houses[player.house.id];
    const second = world.houses[neighbour.house.id];
    first.seen[second.capital] = true;
    first.accounts = { ...first.accounts, glory: 20, favour: 12, influence: 10, knowledge: 20 };
    first.progress.practice.discoveries = 2;
    first.progress.learned.push('assembly', 'logistics');
    for (const house of [first, second]) world.cities[house.capital].buildings.push('market');
    world.cities[first.capital].buildings.push('shrine');
    const away = world.companies[scout(neighbour).id];
    away.k = neighbours(first.capital).find((k) => navigable(world, away, k));
    assert.ok(Number.isInteger(away.k), 'A scout needs a passable adjacent tile');
    db.prepare('UPDATE kingdom_world_checkpoints SET state=? WHERE world=?').run(JSON.stringify(world), worldId);
    return away.k;
  } finally {
    db.close();
  }
}

test('a CRM-created Midgard uses the full scoped game from the catalogue, map, and realm screens', async (t) => {
  const local = await fixture(t);
  let server = await local.start({ admin: true });
  const db = new DatabaseSync(join(server.data, 'world.sqlite'));
  const owner = await provision(db, 'gameplay-owner', 'owner');
  db.close();
  const admin = (await server.crm('/api/login', owner)).cookie;
  const { id } = expectHTTP(await server.crm('/api/worlds',
    { title: 'Дальний фьорд', speed: 10, request: randomUUID() }, admin), 201);
  const params = new URLSearchParams({ world: id, hub: '1' });
  const firstCookie = await server.account('Клан-Фьорда');
  const secondCookie = await server.account('Клан-Шторма');
  const api = async (name, cookie, input = undefined, extra = {}, status = 200) => {
    const search = new URLSearchParams(params);
    for (const [key, value] of Object.entries(extra)) search.set(key, value);
    return expectHTTP(await server.call('/api/kingdom/' + name + '?' + search, input, cookie), status);
  };
  const order = (cookie, command, status) => api('order', cookie, { season: 1, request: randomUUID(), command }, {}, status);
  const first = await api('session', firstCookie, {});
  const second = await api('session', secondCookie, {});
  const city = first.house.capital;
  const traveller = scout(first).id;
  const rival = scout(second).id;
  const map = (cookie, center) => api('state', cookie, undefined, { center, radius: 8 });
  const fog = await map(firstCookie, second.house.capital);
  assert.ok(!fog.region.known.includes(second.house.capital) && !fog.companies.some(({ id }) => id === rival));
  assert.match((await api('inspect', firstCookie, undefined, { tile: second.house.capital }, 404)).error, /не исследован/i);
  assert.match((await order(firstCookie, { action: 'sell', material: 'timber', amount: 8, price: 6 }, 400)).error,
    /торговля с кланами|стартовая поддержка/i);
  const catalog = expectHTTP(await server.call('/api/lobby-world/catalogue', undefined, firstCookie));
  const realm = catalog.active.find((row) => row.id === id);
  assert.equal(realm.engine, 'kingdom');
  assert.equal(realm.play, '/kingdom?mode=shared&world=' + id);
  assert.match(expectHTTP(await server.call(realm.play, undefined, firstCookie)), /data-interface="kingdom"/);

  await local.advance(72 * first.step);
  await api('state', firstCookie);
  await server.stop();
  const battlefield = prepareTradeAndBorder(server.data, id, first, second);
  server = await local.start({ admin: true });
  const border = await map(firstCookie, city);
  assert.ok(border.region.visible.includes(battlefield));
  assert.ok(border.cities.some(({ k }) => k === city));
  const visible = await api('inspect', firstCookie, undefined, { tile: city });
  assert.ok(visible.ground);
  const hint = kingdomMapHint(city, null, {
    actor: first.house.id, house: border.house, chart: { data: new Map([[city, { v: true }]]) },
    world: { cities: { [city]: hometown(border) }, outposts: {}, companies: {} },
    terrainAt: (k) => border.region.tiles[k], rightsAt: (k) => border.region.claims[k],
  });
  assert.equal(hint.name, hometown(border).name);
  assert.match(hint.text, /жителей/);

  const ranked = await order(firstCookie, { action: 'title' });
  assert.equal(ranked.house.title, 'jarl');
  const adopted = await order(firstCookie, { action: 'tradition', kind: 'elders' });
  assert.equal(adopted.house.progress.traditions.society, 'elders');
  const blessings = await order(firstCookie, { action: 'plan-blessings', kinds: ['freyr'] });
  assert.deepEqual(blessings.house.pantheon.plan, ['freyr']);
  const ritual = await order(firstCookie, { action: 'ritual', kind: 'freyr' });
  assert.ok(ritual.house.pantheon.active.freyr);

  const listed = await order(firstCookie, { action: 'sell', material: 'timber', amount: 8, price: 12 });
  const offer = listed.trade.offers.find(({ own }) => own);
  const before = await api('state', secondCookie);
  const bought = await order(secondCookie, { action: 'buy', id: offer.id });
  assert.equal(bought.house.stock.timber, before.house.stock.timber + 8);
  assert.equal(bought.house.stock.silver, before.house.stock.silver - 12);
  assert.ok(bought.trade.history.timber.length);

  const war = await order(firstCookie, { action: 'war', target: second.house.id });
  assert.ok(war.contacts.some(({ id, atWar }) => id === second.house.id && atWar));
  const preview = await api('preview', firstCookie, undefined, { unit: traveller, target: rival });
  assert.ok(preview.attacker.length && preview.defender.length);
  await order(firstCookie, { action: 'attack', unit: traveller, target: rival });
  await local.advance(first.pulseMilliseconds);
  const battle = await api('state', firstCookie);
  assert.ok(battle.house.events.some(({ kind }) => kind === 'battle'));
  await order(firstCookie, { action: 'offer-truce', target: second.house.id });
  const peace = await order(secondCookie, { action: 'accept-truce', target: first.house.id });
  assert.ok(peace.contacts.some(({ id, atWar }) => id === first.house.id && !atWar));

  const queued = await order(firstCookie, { action: 'build', city, kind: 'granary' });
  assert.equal(hometown(queued).queue[0].kind, 'granary');
  const study = await order(firstCookie, { action: 'queue-study-path', kind: 'fortification' });
  assert.deepEqual(study.house.progress.studies, ['shieldWall', 'fortification']);
  const final = await api('state', firstCookie);
  const pages = realmPages();
  const context = { world: id, map: (options = {}) => realm.play + '&tile=' + (options.tile ?? '') };
  for (const page of Object.values(pages)) {
    for (const [tab] of page.tabs) assert.ok(page.render(tab, final, context).trim(), tab);
  }
  assert.match(pages.realm.render('construction', final, context), /Амбар/);
  assert.match(pages.development.render('queue', final, context), /Пограничные укрепления/);
  await local.advance(HOUR);
  const advanced = await api('state', firstCookie);
  assert.ok(advanced.tick > final.tick && hometown(advanced).buildings.includes('granary'));
});
