import test from 'node:test';
import assert from 'node:assert/strict';
import { foundHouse, newKingdomWorld } from '../public/kingdom-engine.mjs';
import { storageCapacity } from '../public/kingdom-economy.mjs';
import { distance, HOUR, startHex } from '../public/league-map.mjs';
import { initNorth, landNorth } from '../public/north-server.mjs';
import { simRegion, npcScore, portChoices, portChoice } from '../public/north-sim.mjs';

function world(seed = 571) {
  const w = Object.assign(newKingdomWorld(seed,180), { pulse:0, season:1 });
  initNorth(w,HOUR,1);
  return w;
}
const local = w => w.north.regions[1];
const ruler = (w,id) => w.north.clans['north-1-'+id];
function until(w,hour) {
  while (w.tick < hour) {
    w.tick++;
    w.pulse = 12 * w.tick;
    simRegion(w,local(w));
  }
}
function enter(w) {
  const h = foundHouse(w,'me',1,'Град');
  landNorth(w,h,1);
  const p = w.north.players[h.id];
  for (const c of Object.values(w.north.clans)) {
    p.contacts[c.id] = { trust:25, relation:0, tension:0, log:[] };
    h.seen[c.k] = true;
  }
  return h;
}

test('A genuine lumber shortage delays the agrarian granary. Depositing lumber changes completion time', () => {
  const a = world(), b = world();
  ruler(b,'farm').stock.timber += 30;
  ruler(b,'farm').stock.provisions -= 60;
  until(a,1);
  until(b,1);
  assert.equal(ruler(a,'farm').project,undefined);
  assert.equal(ruler(b,'farm').project.kind,'granary');
  assert.ok(ruler(b,'farm').stock.timber < 10);
  until(a,24);
  until(b,24);
  assert.ok(ruler(a,'farm').firstBuild > ruler(b,'farm').firstBuild);
  assert.ok(ruler(a,'farm').buildings.includes('granary'));
});

test('same deficit, same clan, two different rulers prefer trade or a raid. Protection cancels the sortie', () => {
  const w = world();
  until(w,35);
  const chosen = [];
  for (const military of [false,true]) {
    const z = structuredClone(w);
    const c = ruler(z,'iron');
    c.traits = military ? {aggression:100,caution:0,loyalty:0,trade:0,diplomacy:0,ambition:0} :
      {aggression:0,caution:100,loyalty:100,trade:100,diplomacy:100,ambition:0};
    delete c.project;
    delete c.inbound;
    c.links = {};
    c.stock.provisions = 40;
    c.stock.silver = 100;
    c.raidAfter = 0;
    until(z,36);
    chosen.push(c.plan);
    if (military) {
      assert.ok(c.sortie);
      const target = z.north.clans[c.sortie.target];
      const saved = target.warriors;
      target.lord = 'me';
      target.subject = 'protector';
      until(z,c.sortie.at);
      assert.equal(c.sortie,undefined);
      assert.ok(target.warriors >= saved);
    } else assert.equal(c.inbound.key,'provisions');
    assert.ok(c.decisions.length <= 5 && c.decisions[0].rejected.length);
  }
  assert.notEqual(chosen[0],chosen[1]);
});

test('a region evolves without humans across 720 hours; replay, commerce, scoring and protected starts', () => {
  const uninterrupted = world(), a = world();
  until(uninterrupted,720);
  until(a,67);
  const restored = JSON.parse(JSON.stringify(a));
  until(restored,720);
  assert.deepEqual(restored,uninterrupted);
  const before = structuredClone(restored);
  simRegion(restored,local(restored));
  assert.deepEqual(restored,before);
  const region = local(restored);
  assert.ok(region.exchanges > 0);
  assert.ok(region.history.length <= 12);
  assert.ok(npcScore(restored,ruler(restored,'crown')) > 0);
  assert.deepEqual(restored.houses,{});
  const newSites = region.sites.filter(k => restored.north.sites[k].kind === 'post');
  assert.ok(newSites.length > 0);
  for (const k of newSites) assert.ok(distance(startHex(1),k) > 4);
  for (const c of Object.values(restored.north.clans)) {
    assert.ok(c.progress.learned.length <= 8 && c.progress.learned.length > 0);
    assert.ok(c.warriors >= 0 && c.population >= c.warriors && c.heavy <= c.warriors);
    const max = storageCapacity([c]);
    if (c.progress.learned.includes('granaries') && c.buildings.includes('granary')) max.provisions += 200;
    for (const [key,n] of Object.entries(c.stock)) assert.ok(n >= 0 && n <= max[key], key);
  }
});

test('expansion rechecks active construction, human structures, roads and landing reservations', () => {
  const w = world();
  const h = enter(w);
  const r = local(w);
  const [a,b,c] = r.candidates;
  w.cities[h.capital].queue.push({kind:'settlement',plot:a});
  w.outposts[b] = {k:b,house:h.id,kind:'farm'};
  w.roads = { [c]: {house:h.id} };
  r.candidates = [h.capital,r.guide,a,b,c];
  until(w,240);
  for (const k of r.candidates) assert.equal(w.north.sites[k],undefined);
});

test('a charter can be contested, mediated, purchased, or defended, without double spending or hidden offers', () => {
  const base = world();
  enter(base);
  until(base,49);
  const region = local(base);
  assert.equal(region.conflict.phase,'claim');
  const { k, attacker, defender } = region.conflict;
  for (const id of ['neutral','buy','mediate','sellAttack','sellDefence','aidAttack','aidDefence','ally']) {
    const w = structuredClone(base);
    const r = local(w), h = w.houses.me;
    delete h.seen[k];
    assert.deepEqual(portChoices(w,r,h),[]);
    h.seen[k] = true;
    const starting = h.stock.silver;
    const out = portChoice(w,r,h,id);
    assert.equal(out.k,k);
    assert.throws(() => portChoice(w,r,h,id));
    if (id.startsWith('sell')) {
      assert.equal(h.stock.silver,starting+10);
      assert.equal(h.stock.provisions,150);
    }
    if (id === 'ally') assert.ok(w.north.players.me.contacts[defender].alliance > w.tick);
    until(w,94);
    assert.equal(r.conflict.phase,'peace');
    if (id === 'neutral') {
      assert.ok([attacker,defender].includes(w.north.sites[k].controller));
      assert.ok(r.conflict.tolls > 0);
      assert.ok(r.conflict.losses.every(n => n > 0));
    }
    if (id === 'mediate') {
      assert.equal(w.north.sites[k].controller,undefined);
      assert.equal(r.conflict.losses,undefined);
    }
    if (id === 'buy') {
      assert.equal(w.north.sites[k].controller,h.id);
      assert.equal(h.stock.silver,starting-65+r.conflict.tolls);
      until(w,122);
      assert.equal(w.north.sites[k].controller,undefined);
    }
  }
});

test('charter rechecks storage, treaty changes and authority before transfer', () => {
  const w = world();
  const h = enter(w), r = local(w);
  until(w,49);
  h.stock.silver = storageCapacity([]).silver;
  assert.throws(() => portChoice(w,r,h,'sellDefence'),/места/);
  const port = ruler(w,'port');
  port.lord = 'me';
  port.subject = 'vassal';
  assert.throws(() => portChoice(w,r,h,'buy'));
  until(w,90);
  assert.equal(w.north.sites[port.k].controller,undefined);
  assert.equal(port.lord,h.id);
  assert.equal(r.conflict.phase,'peace');
});

test('AI kingdoms pay for a scout, return after exploration, and are not drafted into a second war', () => {
  const w = world();
  const c = ruler(w,'crown');
  c.counterpart = 'player';
  until(w,54);
  assert.notEqual(local(w).conflict?.attacker,c.id);
  delete c.counterpart;
  until(w,360);
  assert.ok(c.expedition?.explored >= 60);
  assert.ok(c.deeds.includes('surveyed-60'));
  assert.equal(c.patrol,undefined);
});

test('a time-limited blockade halves the local silver flow exactly once', () => {
  const normal = world(), occupied = world();
  const k = ruler(occupied,'farm').k;
  Object.assign(occupied.north.sites[k],{blockedUntil:2,blockedBy:'rival'});
  until(normal,1);
  until(occupied,1);
  const amount = w => ruler(w,'farm').balance.silver;
  assert.ok(amount(normal)>0);
  assert.equal(amount(occupied),amount(normal)/2);
  until(normal,2);
  until(occupied,2);
  assert.equal(amount(occupied),amount(normal));
});
