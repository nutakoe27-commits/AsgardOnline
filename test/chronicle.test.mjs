import test from 'node:test';
import assert from 'node:assert/strict';
import { campaign, join, act, elapse, snapshot } from '../campaign.mjs';
import { TREES, TECH, CIVICS, eraOf } from '../public/chronicles.mjs';
import {
  FREE,
  ITEMS,
  disc,
  idOf,
  same,
  siteReason,
  routeFor,
  canTraverse,
  biome
} from '../public/rules.mjs';
import { hexDistance } from '../public/terrain.mjs';
import { RIVAL } from '../empire.mjs';

function party(practice = true) {
  const w = campaign(1000, practice);
  join(w, 'human');
  const me = 'human',
    e = w.players[me].empire;
  const city = w.cities.find((c) => c.owner === me),
    send = (o) => act(w, me, o);
  const tick = (n = 1) => elapse(w, w.time + w.step * n);
  function until(ok, limit = 245) {
    for (let i = 0; i < limit && !ok(); i++) tick();
    assert(ok(), 'condition timed out at step ' + (w.time - 1000) / w.step);
  }
  function study(id) {
    if (e.known.includes(id)) return;
    const track = Object.hasOwn(TECH, id) ? 'science' : 'culture',
      node = TREES[track][id];
    for (const dep of node.needs) study(dep);
    send({ action: 'study', track, key: id });
    until(() => e.known.includes(id));
  }
  function build(type, c = city) {
    let at;
    if (ITEMS[type].group === 'district')
      at = disc(c, 3).find((p) => !siteReason(c, type, p, w.seed, w.cities, w.villages));
    send({ action: 'queue', city: c.id, type, at });
    until(() => !c.queue.length);
  }
  function walk(u, p) {
    send({ action: 'move', unit: u.id, at: p });
    until(() => !u.due);
    assert(same(u, p), 'route interrupted');
  }
  return { w, me, e, city, send, tick, until, study, build, walk };
}
test('science victory is playable from a new capital, then surviving cities continue in a fresh chronicle', () => {
  const { w, e, city, study, build, send } = party();
  study('writing');
  build('academy');
  build('library');
  study('stars');
  build('observatory');
  study('rocket');
  build('spaceport');
  build('satellite');
  study('orbit');
  build('expedition');
  assert.equal(w.chronicle.results[0]?.kind, 'science');
  assert.equal(w.chronicle.results[0].me, 'human');
  assert.equal(eraOf(e), 5);
  const seed = w.seed;
  send({ action: 'nextChronicle' });
  assert.notEqual(seed, w.seed);
  assert.equal(w.chronicle.number, 2);
  assert.equal(w.chronicle.earlier[0].kind, 'science');
  assert.deepEqual(w.players.human.empire.known, []);
});
test('a cultural campaign recruits three different generations of skalds, holds an exhibition and wins', () => {
  const { w, e, city, study, build, send, until } = party();
  study('rites');
  study('saga');
  build('theater');
  build('stage');
  for (let i = 0; i < 3; i++) {
    until(() => e.patronage >= 15 + e.people * 5);
    send({ action: 'patron', key: 'poet', city: city.id });
  }
  study('charter');
  build('exhibit');
  study('broadcast');
  until(() => w.chronicle.results.length);
  assert.equal(w.chronicle.results[0].me, 'human');
  assert.equal(w.chronicle.results[0].kind, 'culture');
});
test('foreign trade funds six envoys and a diplomatic congress', () => {
  const { w, e, city, send, study, until, build } = party(),
    assemblies = w.cities.filter((c) => c.assembly);
  send({ action: 'trade', city: city.id, to: assemblies[0].id });
  study('law');
  for (const c of assemblies)
    for (let i = 0; i < 3; i++) {
      until(() => e.gold >= 18 + 5 * i);
      send({ action: 'envoy', to: c.id });
    }
  study('congress');
  build('congress');
  assert.equal(w.chronicle.results[0].kind, 'diplomacy');
  assert.equal(w.chronicle.results[0].me, 'human');
});
test('religion can spread to a rival capital using a trained missionary on the map', () => {
  const { w, e, city, send, study, until, build, walk } = party();
  study('rites');
  build('shrine');
  until(() => e.faith >= 20);
  send({ action: 'foundFaith', city: city.id });
  const scout = w.units.find((u) => u.owner === 'human');
  walk(scout, w.villages[0]);
  build('speaker');
  study('sail');
  const speaker = w.units.find((u) => u.type === 'speaker' && u.owner === 'human');
  send({ action: 'relation', to: RIVAL, key: 'offer' });
  for (let n = 0; n < 2 && !w.chronicle.results.length; n++) {
    if (speaker.ready > w.time) until(() => speaker.ready <= w.time);
    const rival = w.cities
      .filter((c) => c.owner === RIVAL && c.creed !== 'human')
      .sort((a, b) => hexDistance(a, speaker) - hexDistance(b, speaker))[0];
    if (hexDistance(speaker, rival) > 2) {
      const s = snapshot(w, 'human');
      const at = disc(rival, 2)
        .filter((t) => !same(t, rival) && canTraverse(speaker, biome(t, w.seed)))
        .find(
          (t) =>
            routeFor(speaker, t, s, new Set(s.seen), new Set(s.visible))?.every((p) =>
              canTraverse(speaker, biome(p, w.seed))
            ) && !w.units.some((u) => same(u, t))
        );
      assert(at);
      walk(speaker, at);
    }
    send({ action: 'spread', unit: speaker.id, to: rival.id });
  }
  assert.equal(w.chronicle.results[0]?.me, 'human');
  assert.equal(w.chronicle.results[0].kind, 'faith');
});
test('military victory takes the other original capital with an actual expedition', () => {
  const { w, me, send, city, study, until, build, walk } = party();
  const scout = w.units.find((u) => u.owner === me);
  walk(scout, w.villages[0]);
  study('steel');
  study('sail');
  build('heavy');
  const u = w.units.find((t) => t.type === 'heavy' && t.owner === me),
    enemy = w.cities.find((c) => c.owner === RIVAL);
  send({ action: 'relation', to: RIVAL, key: 'war' });
  for (let n = 0; n < 8 && enemy.owner !== me; n++) {
    send({ action: 'move', unit: u.id, at: enemy });
    until(() => !u.due);
    assert(u.hp > 0);
    if (enemy.owner !== me && u.hp < ITEMS.heavy.hp) {
      send({ action: 'rest', unit: u.id });
      until(() => !u.due);
    }
    if (enemy.owner !== me && hexDistance(u, enemy) > 2) {
      const s = snapshot(w, me);
      const waypoint = disc(u, 3).find(
        (p) =>
          hexDistance(p, enemy) < hexDistance(u, enemy) &&
          routeFor(u, p, s, new Set(s.seen), new Set(s.visible))?.every((q) =>
            canTraverse(u, biome(q, w.seed))
          )
      );
      if (waypoint) walk(u, waypoint);
    }
  }
  assert.equal(enemy.owner, me);
  assert.equal(w.chronicle.results[0].kind, 'domination');
});
test('shared houses negotiate peace bilaterally, war ends trade, spies and governors act on deadlines', () => {
  const { w, e, me, city, study, send, tick } = party(false);
  join(w, 'guest');
  const guest = w.cities.find((t) => t.owner === 'guest');
  // The two rulers have met. Diplomatic contact alone grants no view of enemy troops.
  w.players[me].atlas[guest.id] = {
    id: guest.id,
    owner: guest.owner,
    name: guest.name,
    x: guest.x,
    y: guest.y
  };
  send({ action: 'relation', to: 'guest', key: 'offer' });
  assert.equal(snapshot(w, me).friends.length, 0);
  act(w, 'guest', { action: 'relation', to: me, key: 'accept' });
  assert.deepEqual(snapshot(w, me).friends, ['guest']);
  study('guild');
  send({ action: 'trade', city: city.id, to: guest.id });
  study('press');
  send({ action: 'spy', key: 'steal', to: guest.id });
  assert(e.mission);
  tick(4);
  assert.equal(e.mission, null);
  assert(w.players[me].log.some((l) => l.text.includes('Агент доставил')));
  send({ action: 'relation', to: 'guest', key: 'war' });
  assert.equal(e.routes.length, 0);
  assert.equal(snapshot(w, me).friends.length, 0);
  study('law');
  send({ action: 'appoint', key: 'marshal', city: city.id });
  assert.equal(snapshot(w, me).cities[0].rates.mods.life.governor, undefined);
  tick(2);
  assert.equal(snapshot(w, me).cities[0].rates.mods.life.governor, 'marshal');
});
test('legacy saves receive both trees without retroactive windfalls; shared-world season has no deadline', () => {
  const { w, me, city, send } = party(false);
  send({
    action: 'queue',
    city: city.id,
    type: 'farm',
    at: disc(city, 3).find((p) => !siteReason(city, 'farm', p, w.seed, w.cities, w.villages))
  });
  delete w.chronicle;
  delete w.players[me].empire;
  elapse(w, w.time + 1000 * w.step);
  assert.equal(w.players[me].empire.gold, 12);
  assert.equal(city.districts[0].type, 'farm');
  assert.deepEqual(w.chronicle.results, []);
  const copy = JSON.parse(JSON.stringify(w));
  elapse(copy, copy.time + 300 * w.step);
  assert(copy.players[me].empire.known.includes('writing'));
  assert.deepEqual(copy.chronicle.results, []);
});
test('score season runs offline to the fixed deadline and awards exactly one result', () => {
  const { w, send } = party();
  send({ action: 'scoring', key: 'points' });
  elapse(w, 1000 + 239 * w.step);
  assert.deepEqual(w.chronicle.results, []);
  const copy = JSON.parse(JSON.stringify(w));
  elapse(copy, 1000 + 240 * w.step);
  assert.equal(copy.chronicle.results[0].kind, 'score');
  elapse(copy, copy.time + 2000 * w.step);
  assert.equal(copy.chronicle.results.length, 1);
});
test('a planned branch survives reload, real caravan travel gates income and peacetime purchases require an empty tile', () => {
  const { w, e, city, send, tick, walk } = party();
  const fort = w.cities.find((t) => t.assembly);
  const base = snapshot(w, 'human').council.rates.gold;
  send({ action: 'trade', city: city.id, to: fort.id });
  const r = e.routes[0];
  assert(r.arrives > w.time);
  assert.equal(snapshot(w, 'human').council.rates.gold, base);
  send({ action: 'heritage', key: 'coast' });
  assert(w.units[0].embark);
  assert.throws(() => send({ action: 'heritage', key: 'song' }));
  send({ action: 'plan', track: 'science', key: 'stars' });
  assert(e.plans.science.includes('stars'));
  tick(3);
  const copy = JSON.parse(JSON.stringify(w));
  elapse(copy, copy.time + 40 * w.step);
  assert(copy.players.human.empire.known.includes('stars'));
  assert(snapshot(copy, 'human').council.rates.gold > base + 4);
  assert.throws(() => send({ action: 'purchase', city: city.id, type: 'builder' }));
  walk(w.units[0], w.villages[0]);
  tick(20);
  send({ action: 'purchase', city: city.id, type: 'builder' });
  const u = w.units.find((t) => t.owner === 'human' && t.type === 'builder');
  assert(same(u, city));
  const field = disc(city, 2).find((p) => !same(p, city) && biome(p, w.seed) === 'woods');
  walk(u, field);
  send({ action: 'improve', unit: u.id });
  assert.equal(u.charges, 2);
  assert.equal(city.plots[0].type, 'mill');
  assert.throws(() => send({ action: 'improve', unit: u.id }));
});
test('a world wonder has one builder, the losing queue receives its actual invested work', () => {
  const { w, city, send, study } = party(false);
  join(w, 'guest');
  const rival = w.cities.find((c) => c.owner === 'guest');
  study('masonry');
  w.players.guest.empire.known.push('masonry');
  send({ action: 'queue', city: city.id, type: 'stones' });
  act(w, 'guest', { action: 'queue', city: rival.id, type: 'stones' });
  city.queue[0].done = 37.9;
  rival.queue[0].done = 14;
  const gold = w.players.guest.empire.gold;
  elapse(w, w.time + w.step);
  assert(city.structures.includes('stones'));
  assert.equal(rival.queue.length, 0);
  assert(w.players.guest.empire.gold >= gold + 14);
  assert.throws(() => act(w, 'guest', { action: 'queue', city: rival.id, type: 'stones' }));
});
test('a captured city can regain independence, occupied walls take damage before a garrison can be captured', () => {
  const { w, city, send, tick } = party(false);
  join(w, 'guest');
  const foe = w.cities.find((t) => t.owner === 'guest');
  const u = w.units.find((t) => t.owner === 'human'),
    spot = disc(foe, 1).find(
      (t) => !same(t, foe) && biome(t, w.seed) !== 'peak' && biome(t, w.seed) !== 'water'
    );
  Object.assign(u, { ...spot, type: 'heavy', hp: 15 });
  foe.structures = ['walls'];
  foe.wall = 12;
  send({ action: 'move', unit: u.id, at: foe });
  tick();
  assert.equal(foe.wall, 4);
  assert.equal(foe.owner, 'guest');
  assert(same(u, spot));
  u.type = 'bow';
  send({ action: 'shootCity', unit: u.id, to: foe.id });
  assert.equal(foe.wall, 1);
  assert.throws(() => send({ action: 'shootCity', unit: u.id, to: foe.id }));
  tick();
  send({ action: 'shootCity', unit: u.id, to: foe.id });
  assert.equal(foe.wall, 0);
  // A deeply disloyal frontier cannot hold out indefinitely against a populous neighbouring capital.
  const border = w.cities.find((t) => t.owner === FREE);
  border.owner = 'human';
  border.occupied = true;
  border.loyalty = 1;
  const p = disc(foe, 5).find((t) => hexDistance(t, foe) === 5);
  Object.assign(border, p);
  foe.pop = 8;
  w.players.human.atlas[border.id] = { id: border.id, name: border.name, owner: 'human', ...p };
  tick(2);
  assert.equal(border.owner, FREE);
  assert.equal(w.players.human.atlas[border.id].owner, FREE);
});
test('buying contiguous land, founding a park and excavating a battle site have persistent costs and yields', () => {
  const { w, e, city, send, study, build, until } = party(false);
  study('moot');
  const p = disc(city, 3).find(
    (t) => hexDistance(t, city) === 3 && ['hill', 'woods', 'plain'].includes(biome(t, w.seed))
  );
  until(() => e.gold >= 15);
  send({ action: 'annex', city: city.id, at: p });
  assert(same(p, city.claims[0]));
  assert.throws(() => send({ action: 'annex', city: city.id, at: p }));
  study('rites');
  build('shrine');
  study('charter');
  until(() => e.faith >= 40);
  const site = disc(city, 2).find(
    (t) => !same(t, city) && biome(t, w.seed) === 'woods' && !city.districts.some((d) => same(d, t))
  );
  send({ action: 'park', city: city.id, at: site });
  assert.equal(city.park.length, 3);
  assert(snapshot(w, 'human').council.rates.tourism >= 3);
  assert.throws(() => send({ action: 'assign', city: city.id, at: site }));
  const u = w.units.find((t) => t.owner === 'human');
  Object.assign(u, { type: 'builder', charges: 2 });
  city.structures = ['museum'];
  w.sites[idOf(u)] = { x: u.x, y: u.y, excavated: false };
  send({ action: 'excavate', unit: u.id });
  assert.equal(city.relics, 1);
  assert.equal(u.charges, 1);
  assert(w.sites[idOf(u)].excavated);
});
test('power, wind and flood protection change the climate on the same schedule after a restart', () => {
  const { w, city, e } = party(false);
  e.known.push('power');
  city.structures = ['factory'];
  const copy = JSON.parse(JSON.stringify(w));
  elapse(w, w.time + 181 * w.step);
  for (let i = 0; i < 181; i++) elapse(copy, copy.time + copy.step);
  assert.deepEqual(w.climate, copy.climate);
  assert.equal(w.climate.stage, 3);
  city.structures.push('wind', 'barrier');
  const s = snapshot(w, 'human');
  assert.equal(s.council.climate.rate, 0);
  assert.equal(s.cities[0].rates.mods.life.flood, 0);
});
test('resource trade is bilateral, transfers payment only at acceptance, and ends cleanly after twenty steps', () => {
  const { w, e, city, send, tick } = party(false);
  join(w, 'guest');
  const buyer = w.cities.find((c) => c.owner === 'guest');
  w.players.human.atlas[buyer.id] = { id: buyer.id, owner: 'guest' };
  e.known.push('guild');
  city.plots = [{ x: city.x + 1, y: city.y, type: 'mine', resource: 'iron' }];
  tick(10);
  const before = e.gold;
  send({ action: 'sell', key: 'iron', to: 'guest' });
  const d = w.deals[0];
  assert.throws(() => send({ action: 'acceptDeal', key: d.id }));
  assert.throws(() => send({ action: 'sell', key: 'iron', to: 'guest' }));
  act(w, 'guest', { action: 'acceptDeal', key: d.id });
  assert.equal(e.gold, before + 24);
  assert.equal(snapshot(w, 'guest').council.resources.iron, 1);
  assert.equal(snapshot(w, 'human').council.resources.iron, 0);
  tick(20);
  assert.equal(w.deals.length, 0);
  assert.equal(snapshot(w, 'human').council.resources.iron, 1);
  assert.equal(snapshot(w, 'guest').council.resources.iron, undefined);
});

test('four rival strategies reach their own victory and replay identically after a long absence', () => {
  const objectives = ['science', 'culture', 'diplomacy', 'faith'];
  for (const [index, objective] of objectives.entries()) {
    const live = campaign(431, true);
    live.chronicle.number = index + 1;
    join(live, 'human');
    const away = JSON.parse(JSON.stringify(live));
    elapse(away, away.time + 245 * away.step);
    for (let i = 0; i < 245; i++) elapse(live, live.time + live.step);
    assert.equal(away.chronicle.results[0].kind, objective);
    assert.deepEqual(away.chronicle.results, live.chronicle.results);
  }
});
