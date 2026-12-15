import assert from 'node:assert/strict';
import test from 'node:test';
import { foundHouse, kingdomMarch, newKingdomWorld, visibilityOf } from '../public/kingdom-engine.mjs';
import { distance, HOUR } from '../public/league-map.mjs';
import { context, rate } from '../public/north-core.mjs';
import { initNorth, landNorth } from '../public/north-server.mjs';
import { simRegion } from '../public/north-sim.mjs';
import { convoyPulse, convoyView } from '../public/north-convoy.mjs';

const region = w => w.north.regions[1];
function game() {
  const w = Object.assign(newKingdomWorld(571,180), {pulse:0, season:1});
  initNorth(w,HOUR,1);
  landNorth(w,foundHouse(w,'me',1,'Град'),1);
  return w;
}
function advance(w,hour) {
  while (w.pulse < hour*rate) {
    w.pulse++;
    w.tick = Math.floor(w.pulse/rate);
    kingdomMarch(w);
    if (!(w.pulse%rate)) simRegion(w,region(w));
    convoyPulse(w,region(w));
  }
}
function view(w, blind = false) {
  const h = w.houses.me;
  const x = context(w,h);
  x.sight = blind ? new Set() : visibilityOf(w,h);
  x.sites = [];
  convoyView(x,region(w),x.sites);
  return x;
}
function use(w,id) {
  const entry = [...view(w).map.values()].find(e => e.option.id === id);
  if (!entry || entry.option.disabled) throw Error(entry?.option.disabled || 'Действие недоступно.');
  entry.apply();
}
function guard(w) {
  const unit = Object.values(w.companies)[0];
  Object.assign(unit,{k:region(w).convoy.k,kind:'levy',people:6,maximum:6});
  return unit;
}

test('the fair follows a physical route, respects fog, trades only its escrowed stock and survives a restart', () => {
  const w = game();
  advance(w,22);
  const c = region(w).convoy;
  for (let i=1;i<c.path.length;i++) assert.equal(distance(c.path[i-1],c.path[i]),1);
  assert.equal(c.k,region(w).guide);
  const hidden = view(w,true);
  assert.equal(hidden.sites.length + hidden.events.length + hidden.map.size,0);
  assert.equal(view(w).sites[0].kind,'caravan');
  const before = c.stock.provisions;
  use(w,'buy');
  assert.equal(w.houses.me.stock.provisions,210);
  assert.equal(c.stock.provisions,before-30);
  assert.equal(w.houses.me.stock.silver,115);
  assert.throws(() => use(w,'buy'));
  const restored = JSON.parse(JSON.stringify(w));
  for (const z of [w,restored]) advance(z,40);
  assert.deepEqual(restored,w);
  assert.equal(region(w).convoy,undefined);
  assert.equal(region(w).lastFair.trades,1);
  assert.equal(region(w).lastFair.incident,'robbed');
});

test('only an explicit defence causes losses; successful escort delivers the cargo and earns the reserved fee once', () => {
  const w = game();
  advance(w,22);
  const unit = guard(w);
  const city = w.cities[w.houses.me.capital];
  use(w,'escort');
  assert.equal(unit.people,6);
  assert.throws(() => use(w,'raid'));
  use(w,'defend');
  assert.ok(unit.people < 6);
  assert.equal(city.population,18-(6-unit.people));
  assert.throws(() => use(w,'defend'));
  const clone = structuredClone(w);
  use(clone,'leave');
  for (const z of [w,clone]) advance(z,45);
  assert.equal(w.houses.me.stock.silver,140);
  assert.equal(clone.houses.me.stock.silver,125);
  assert.equal(region(w).lastFair.incident,'defended');
  assert.equal(region(w).lastFair.delivered,90);
  assert.ok(w.houses.me.events.some(e => e.text.includes('Караван доставлен')));
});

test('aggression requires contact, expiry of arrival protection and no peace; loot is limited to one lot', () => {
  const w = game();
  advance(w,22);
  const v = region(w).convoy;
  const unit = guard(w);
  const p = w.north.players.me;
  assert.throws(() => use(w,'raid'),/контакт/);
  for (const id of [v.source,v.destination]) p.contacts[id] = {trust:50,tension:0,relation:0,log:[]};
  const h = w.houses.me;
  h.arrival = { protectedUntil:w.pulse+1 };
  assert.throws(() => use(w,'raid'),/защит/);
  h.arrival.protectedUntil--;
  p.contacts[v.source].peace = w.tick+1;
  assert.throws(() => use(w,'raid'),/договор/);
  p.contacts[v.source].peace--;
  const total = h.stock.provisions + v.stock.provisions;
  use(w,'raid');
  assert.ok(unit.people < 6);
  assert.equal(p.contacts[v.source].relation,-35);
  assert.equal(h.stock.provisions + v.stock.provisions,total);
  assert.equal(v.incident,'attacked');
  assert.throws(() => use(w,'raid'));
});

test('an allegiance change recalls the caravan and clears its escort', () => {
  const w = game();
  advance(w,22);
  guard(w);
  use(w,'escort');
  w.north.clans[region(w).convoy.destination].lord = 'rival';
  advance(w,23);
  assert.equal(region(w).convoy,undefined);
  assert.equal(region(w).lastFair.arrived,false);
  assert.equal(w.houses.me.stock.silver,125);
});
