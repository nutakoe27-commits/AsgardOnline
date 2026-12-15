import assert from 'node:assert/strict';
import test from 'node:test';
import { foundHouse, newKingdomWorld } from '../public/kingdom-engine.mjs';
import { HOUR } from '../public/league-map.mjs';
import { context, rate } from '../public/north-core.mjs';
import { initNorth, landNorth } from '../public/north-server.mjs';
import { simRegion } from '../public/north-sim.mjs';
import { convoyPulse } from '../public/north-convoy.mjs';
import { councilRules, councilTick, councilView } from '../public/north-council.mjs';

const district = w => w.north.regions[1];
function meet(w, id) {
  const c = w.north.clans[id];
  w.north.players.me.contacts[id] = { relation:0, tension:30, trust:25, log:[] };
  w.houses.me.seen[c.k] = true;
  return c;
}
function start(seed=571) {
  const w = Object.assign(newKingdomWorld(seed,180), { season:1, pulse:0 });
  initNorth(w,HOUR);
  Object.assign(w.north.rules,councilRules);
  landNorth(w,foundHouse(w,'me',1,'Град'),1);
  meet(w,'north-1-farm');
  return w;
}
function run(w,end) {
  const r = district(w);
  while (w.pulse < end*rate) {
    w.pulse++;
    w.tick = Math.floor(w.pulse/rate);
    if (!(w.pulse%rate)) {
      simRegion(w,r);
      councilTick(w,r);
    }
    convoyPulse(w,r);
  }
}
function observe(w,tiles=[]) {
  const x = context(w,w.houses.me);
  x.sight = new Set(tiles);
  const known = Object.keys(x.p.contacts).map(id => ({id}));
  councilView(x,district(w),known);
  return x;
}
function choose(w,id,tiles) {
  const entry = [...observe(w,tiles).map.values()].find(e => e.option.id === id);
  if (!entry || entry.option.disabled) throw Error(entry?.option.disabled || 'Недоступно.');
  entry.apply();
}

test('one known envoy suffices. The assembly counts independent votes without revealing unknown actors', () => {
  const w = start();
  run(w,30);
  const t = district(w).thing;
  assert.ok(Object.keys(t.ai).length >= 2);
  const data = JSON.stringify(observe(w).events);
  for (const id of Object.keys(t.ai).filter(id => id!=='north-1-farm')) {
    assert.ok(!data.includes(id));
    assert.ok(!data.includes(w.north.clans[id].name));
  }
  for (const id of ['trade','mediation','defence','borders','decline']) {
    const z = structuredClone(w);
    const l = z.north.players.me.contacts['north-1-farm'];
    l.contract = {due:88};
    choose(z,id);
    assert.throws(() => choose(z,id));
    if (id === 'defence') assert.equal(l.alliance,102);
    if (id === 'borders' || id==='mediation') assert.equal(l.peace,102);
    if (id === 'trade') assert.equal(l.trade,102);
    if (id === 'decline') assert.equal(l.relation,0);
    if (id === 'mediation') assert.equal(l.tension,10);
    assert.deepEqual(l.contract,{due:88});
    const restored = JSON.parse(JSON.stringify(z));
    run(z,56);
    run(restored,56);
    assert.deepEqual(z,restored);
    assert.ok(district(z).thing.result);
  }
});

test('contested port is private without contacts and current sight. Arrival protection leaves mediation open', () => {
  const w = start();
  run(w,49);
  const d = district(w).conflict;
  assert.equal(d.phase,'claim');
  const current = [d.k];
  const visible = tiles => observe(w,tiles).events.some(e=>e.id===d.id);
  assert.equal(visible(current),false);
  meet(w,d.attacker);
  meet(w,d.defender);
  assert.equal(visible([]),false);
  assert.equal(visible(current),true);
  w.houses.me.arrival = { protectedUntil:w.pulse+100 };
  assert.throws(() => choose(w,'aidAttack',current),/защит/);
  choose(w,'mediate',current);
  assert.equal(d.phase,'peace');
  assert.equal(w.north.players.me.contacts[d.defender].relation,15);
  assert.equal(visible(current),false);
  assert.throws(() => choose(w,'mediate',current));
});

test('famine requests transport. Private aid, caravan delivery or guardians can break the chain before a major raid', () => {
  const w = start();
  const r = district(w);
  const c = w.north.clans['north-1-farm'];
  // Controlled drought, independent of the normal 30-day simulation.
  w.tick = 96;
  w.pulse = rate*w.tick;
  c.stock.provisions = 5;
  c.balance = {provisions:-5};
  c.supply = 0;
  councilTick(w,r);
  assert.equal(r.shortage.phase,'hunger');
  assert.equal(r.nextFair,97);
  const saved = structuredClone(w);
  choose(saved,'relief');
  assert.equal(saved.houses.me.stock.provisions,120);
  assert.equal(district(saved).shortage.phase,'rescued');
  assert.throws(()=>choose(saved,'relief'));
  const delivery = structuredClone(w);
  district(delivery).lastFair = {at:100,arrived:true,destination:c.id,delivered:60};
  delivery.tick = 100;
  councilTick(delivery,district(delivery));
  assert.equal(district(delivery).shortage.phase,'rescued');
  const camp = w.north.clans['north-1-raven'];
  camp.supply = 3;
  delete r.thing;
  r.nextThing = 600;
  w.tick = r.shortage.until;
  councilTick(w,r);
  assert.equal(r.shortage.phase,'awake');
  assert.ok(w.north.sites[r.shortage.mound].awake);
  const quiet = structuredClone(w);
  quiet.north.sites[r.shortage.mound].looted = true;
  quiet.tick++;
  councilTick(quiet,district(quiet));
  assert.equal(district(quiet).shortage.phase,'quiet');
  w.tick = r.shortage.until;
  councilTick(w,r);
  assert.equal(r.shortage.phase,'march');
  assert.equal(r.raidUntil,w.tick+24);
  assert.equal(w.houses.me.stock.provisions,180);
});

test('replaying a naturally evolving 30-day season restores councils, relief, battles and charter fees exactly', () => {
  const a = start(3189);
  run(a,500);
  const b = JSON.parse(JSON.stringify(a));
  for (const z of [a,b]) run(z,720);
  assert.deepEqual(a,b);
  assert.ok(district(a).shortage);
  assert.ok(district(a).lastFair.arrived);
  assert.ok(district(a).thing.result);
});
