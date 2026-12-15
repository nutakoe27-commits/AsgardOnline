import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { kingdomService } from '../kingdom-store.mjs';
import { HOUR, STEP, around } from '../public/league-map.mjs';
import { indexKingdom, moveCompany } from '../public/kingdom-index.mjs';
import { cityInfluence, foundHouse, newKingdomWorld, visibilityOf } from '../public/kingdom-engine.mjs';
import { initNorth, landNorth, northOrder, northPulse, northView } from '../public/north-server.mjs';

function exercise(regular, restart) {
  const db = new DatabaseSync(':memory:');
  let now = 0;
  const open = () => kingdomService(db,()=>now,HOUR,{seed:571,arrival:true,scaledArrival:true});
  let service = open();
  const view = service.enter('player','Вестник');
  const action = view.north.events.find(e=>e.id==='guide').actions[0];
  service.order('player',{season:1,request:'guide-1234567',command:action.command});
  now = STEP*3;
  const before = service.state('player',{center:view.house.capital,radius:8,hub:true});
  assert.equal(before.north.contacts[0].kind,'farm');
  assert.ok(before.north.sites.some(s=>s.kind==='mine' && s.contested));
  assert.equal(before.north.sites.find(s=>s.kind==='mine').owner,null);
  assert.equal(before.north.contacts[0].stock,undefined);
  assert.equal(before.seed,undefined);
  const choice = before.north.contacts[0].actions.find(a=>a.id===(regular?'regular':'exchange'));
  const post = {season:1,request:'north-first-01',command:choice.command};
  const after = service.order('player',post);
  assert.equal(after.house.stock.timber,150);
  assert.equal(after.house.stock.provisions,240);
  assert.notEqual(after.north.contacts[0].offers,'60 провизии');
  assert.deepEqual(service.order('player',post),after);
  if (restart) service = open();
  assert.throws(()=>service.order('player',{...post,request:'north-first-02'}),/изменились/);
  if (restart) {
    now = HOUR*12-1;
    service.state('player');
    service.checkpoint();
    service = open();
  }
  now = HOUR*24;
  const result = service.state('player');
  assert.ok(result.north.events.some(e=>e.id.startsWith('granary-')));
  assert.equal(result.house.events.filter(e=>e.text.includes('Древесина использована')).length,1);
  if (regular) assert.equal(result.house.events.filter(e=>e.text.includes('Доставлено')).length,2);
  service.checkpoint();
  const world = JSON.parse(db.prepare('SELECT state FROM kingdom_checkpoint').get().state);
  const farm = world.north.clans['north-1-farm'];
  assert.equal(farm.firstDeal.actor,'player');
  assert.ok(farm.buildings.includes('granary'));
  db.close();
  return world;
}
test('real service: input receipts, storage, overnight economy, supply reserves and replay', () => {
  for (const regular of [true,false]) assert.deepEqual(exercise(regular,true),exercise(regular,false));
});

test('one town, two personal relationships, one shared lot and a third observer behind fog',()=>{
  const w = Object.assign(newKingdomWorld(571,180),{season:1,pulse:0});
  indexKingdom(w,cityInfluence);
  initNorth(w,HOUR);
  const [a,b,c] = ['a','b','c'].map((name,i)=>{
    const h = foundHouse(w,name,i+1,name);
    landNorth(w,h,i+1);
    return h;
  });
  const farm = w.north.clans['north-1-farm'];
  // Place the two patrols as a fixture. The command path uses normal sight.
  for (const [i,h] of [a,b].entries()) {
    const k = around(farm.k,1)[i];
    moveCompany(w,Object.values(w.companies).find(u=>u.house===h.id),k);
    for(const n of around(k,2)) h.seen[n] = true;
    w.north.dirty[h.id]=true;
  }
  w.pulse++;
  northPulse(w);
  const read = h => northView(w,h,0,visibilityOf(w,h));
  const contact = h => read(h).contacts.find(v=>v.id===farm.id);
  const obtain = h => contact(h).actions.find(o=>o.id==='exchange').command;
  const competitor = obtain(b), quote = obtain(a);
  assert.equal(read(c).contacts.length,0);
  assert.equal(JSON.stringify(read(c)).includes(farm.id),false);
  assert.throws(()=>northOrder(w,c,quote),/изменились/);
  const owner = w.north.sites[farm.k];
  owner.owner = null;
  assert.throws(()=>northOrder(w,a,quote),/изменил/);
  owner.owner = farm.id;
  northOrder(w,a,quote);
  assert.throws(()=>northOrder(w,b,competitor),/изменились/);
  assert.equal(farm.stock.timber,70);
  assert.equal(farm.stock.provisions,200);
  assert.equal(b.stock.timber,180);
  assert.equal(contact(a).relation-contact(b).relation,12);
  assert.notEqual(contact(b).offers,'60 провизии');
});

test('occupied legacy checkpoints keep their old rules until rollover, then activate North',()=>{
  const db = new DatabaseSync(':memory:');
  const old = newKingdomWorld(571,180);
  foundHouse(old,'legacy',1,'Старая гавань');
  db.exec('CREATE TABLE kingdom_checkpoint (id INTEGER PRIMARY KEY,started INTEGER NOT NULL,state TEXT NOT NULL)');
  db.prepare('INSERT INTO kingdom_checkpoint VALUES(1,0,?)').run(JSON.stringify(old));
  let now = 70*HOUR;
  const service = kingdomService(db,()=>now,HOUR,{seed:571});
  assert.equal(service.state('legacy').north,undefined);
  now = 726*HOUR;
  const next = service.enter('legacy','Новая гавань');
  assert.equal(next.season,2);
  assert.equal(next.north.version,1);
  assert.equal(next.north.contacts.length,0);
  assert.equal(service.archive('legacy')[0].name,'Старая гавань');
  db.close();
})
