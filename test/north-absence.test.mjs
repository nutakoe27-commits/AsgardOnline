import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { kingdomService } from '../kingdom-store.mjs';
import { HOUR } from '../public/league-map.mjs';
import { northOrder } from '../public/north-server.mjs';
import { threatTick } from '../public/north-raids.mjs';
import { scenario } from './north-setup.mjs';

const step = HOUR/60, lastPulse = 35+11/12;
const camp = 'north-1-raven';
const raid = v => v.north.events.find(e=>e.id==='raid-'+camp);
const results = (v,pattern) => v.house.events.filter(e=>e.north===camp && pattern.test(e.text));
const deeds = (v,id) => v.house.progress.deeds.filter(e=>e.deed==='north-'+id);
const option = (items,id) => {
  const match=items.find(a=>a.id===id);
  assert.ok(match,id);
  assert.ok(!match.disabled,match.disabled);
  return match.command;
};

// Move to the same contact through public orders. The scout is away, the
// capital initially has no defence and its unreserved food is worth raiding.
function play(t,policy='guard') {
  const dir=mkdtempSync(join(tmpdir(),'asgard-absence-'));
  let now=0, seq=0, db, service;
  const open=()=>{
    db=new DatabaseSync(join(dir,'world.sqlite'));
    service=kingdomService(db,()=>now,step,{seed:571,arrival:true,scaledArrival:true});
  };
  t.after(()=>{if(db?.isOpen) db.close(); rmSync(dir,{recursive:true});});
  open();
  const id='player';
  const start=service.enter(id,'Гавань');
  const current=()=>service.state(id);
  const advance=hour=>{
    const stamp=Math.round(hour*step);
    assert.ok(stamp>=now);
    now=stamp;
    return current();
  };
  const submit=command=>{
    const receipt={season:1,request:'north-absence-'+ ++seq,command};
    service.order(id,receipt);
    return receipt;
  };
  const restart=(checkpoint=true)=>{
    if (checkpoint) service.checkpoint();
    db.close();
    open();
  };
  const snapshot=()=>{
    service.checkpoint();
    return JSON.parse(db.prepare('SELECT state FROM kingdom_checkpoint').get().state).north;
  };
  submit({action:'workers',job:'farming',count:8,city:start.house.capital});
  submit(option(current().north.policies,policy));
  submit({action:'march',unit:Object.values(start.companies).find(u=>u.kind==='scout').id,
    path:[508401,508402,508403,508404,509428,510453,511477,512501,513525,514549,515572,516596]});
  return {advance,submit,current,restart,snapshot,retry:receipt=>service.order(id,receipt),
    lobby:()=>service.inspectLobby(id).player.north.urgent};
}

test('absent for 12 or 24 hours, or restarted one pulse before impact: the same single raid as hourly updates',t=>{
  const online=play(t);
  for (let i=1;i<24;i++) assert.equal(raid(online.advance(i)),undefined);
  const warning=raid(online.advance(24));
  assert.equal(warning.deadline,36*step);
  assert.ok(warning.urgent);
  assert.match(warning.consequence,/до 15\./);
  assert.equal(online.lobby().filter(e=>e.id===warning.id).length,1);
  for (let i=25;i<36;i++) assert.deepEqual(raid(online.advance(i)),warning);
  const expected=online.advance(36);
  assert.equal(raid(expected),undefined);
  assert.deepEqual(results(expected,/Унесено провизии · 15\./).map(e=>e.tick),[36]);
  assert.equal(results(expected,/Ультиматум/).length,1);
  const snapshot=online.snapshot();
  assert.equal(snapshot.players.player.damage.at,36);
  assert.equal(snapshot.players.player.truce,84);
  assert.equal(snapshot.clans[camp].pressure,undefined);

  for (const hour of [12,24,lastPulse]) {
    const absent=play(t);
    const atLogout=absent.advance(hour);
    if (hour>=24) assert.deepEqual(raid(atLogout),warning);
    absent.restart();
    assert.deepEqual(absent.advance(36),expected);
    assert.deepEqual(absent.snapshot(),snapshot);
    absent.restart();
    assert.deepEqual(absent.current(),expected);
    assert.throws(()=>absent.submit(option(warning.actions,'ransom')),/Условия изменились/);
    assert.deepEqual(absent.current(),expected);
    const day3=absent.advance(72);
    assert.equal(results(day3,/Унесено провизии/).length,1);
    assert.equal(raid(day3),undefined);
  }
  // Both ends of the transfer, independently of hourly production.
  const safe=play(t,'shelter');
  assert.equal(safe.advance(36).house.stock.provisions-expected.house.stock.provisions,15);
  assert.equal(snapshot.clans[camp].stock.provisions-safe.snapshot().clans[camp].stock.provisions,15);
});

test('one pulse before impact: a ransom replays from the journal once, then survives a second restart',t=>{
  const paid=play(t);
  const before=paid.advance(lastPulse);
  const saved=paid.snapshot();
  const receipt=paid.submit(option(raid(before).actions,'ransom'));
  const after=paid.current();
  assert.equal(raid(after),undefined);
  assert.equal(after.house.stock.silver,before.house.stock.silver-30);
  assert.equal(after.house.accounts.glory,before.house.accounts.glory+10);
  paid.restart(false); // force replay from the checkpoint preceding the order
  assert.deepEqual(paid.retry(receipt),after);
  assert.equal(paid.snapshot().clans[camp].stock.silver,saved.clans[camp].stock.silver+30);
  paid.restart();
  const day2=paid.advance(48);
  assert.deepEqual(paid.retry(receipt),day2);
  assert.throws(()=>paid.submit(receipt.command),/Условия изменились/);
  assert.deepEqual(paid.current(),day2);
  assert.equal(results(day2,/Уплачено серебра · 30/).length,1);
  assert.equal(results(day2,/Унесено провизии/).length,0);
  assert.equal(deeds(day2,'peace-camp').length,1);
  const auto=play(t,'pay');
  auto.advance(24);
  auto.restart();
  const byPolicy=auto.advance(48);
  assert.deepEqual(results(byPolicy,/Уплачено серебра · 30/).map(e=>e.tick),[36]);
  assert.equal(byPolicy.house.stock.silver,day2.house.stock.silver);
  assert.equal(deeds(byPolicy,'peace-camp').length,1);
});

test('palisade finished while the player is away changes the forecast and prevents losses',t=>{
  const game=play(t);
  const warned=game.advance(30);
  assert.match(raid(warned).body,/оборона 0/);
  game.submit({action:'build',city:warned.house.capital,kind:'palisade'});
  game.restart();
  const before=game.advance(lastPulse);
  assert.match(raid(before).body,/оборона 8/);
  assert.match(raid(before).consequence,/достаточно/);
  game.restart();
  const defended=game.advance(36);
  assert.deepEqual(results(defended,/Набег отбит/).map(e=>e.tick),[36]);
  assert.equal(results(defended,/Унесено провизии/).length,0);
  assert.equal(deeds(defended,'watch').length,1);
  assert.equal(game.snapshot().players.player.damage,undefined);
  game.restart();
  assert.deepEqual(game.current(),defended);
});

test('a late peace pact clears the lobby and card immediately, invalidates the ransom and survives restart',t=>{
  const game=play(t,'pay');
  const v=game.advance(lastPulse);
  const ransom=option(raid(v).actions,'ransom');
  game.submit(option(v.north.contacts.find(c=>c.id===camp).actions,'peace'));
  assert.equal(raid(game.current()),undefined);
  assert.equal(game.lobby().some(e=>e.id===raid(v).id),false);
  assert.throws(()=>game.submit(ransom),/Условия изменились/);
  game.restart();
  const after=game.advance(48);
  assert.equal(raid(after),undefined);
  assert.equal(results(after,/Поход отменён/).length,1);
  assert.equal(results(after,/Уплачено серебра|Унесено провизии/).length,0);
  assert.equal(deeds(after,'peace-camp').length,0);
  const saved=game.snapshot();
  assert.equal(saved.players.player.contacts[camp].peace,107);
  assert.equal(saved.clans[camp].pressure,undefined);
});

// Inject the harder-to-reach political changes separately, never into saved
// public state. Resolve against the live reserve, including other claimants.
function incident() {
  const g=scenario();
  g.go(g.clan('farm').k);
  g.go(g.clan('raven').k);
  g.advance(24);
  assert.equal(g.p.threat?.clan,camp);
  g.act('guard',g.view().policies);
  return g;
}

test('protection, a longer truce or a lost camp reservation cancel a pending raid without charging',()=>{
  for (const change of ['finale','truce','alliance','other','war','vassal']) {
    const {w,h,p,clan,select,view}=incident();
    const old=select('ransom');
    const rival=clan('raven');
    const l=p.contacts[camp];
    if (change==='finale') h.arrival={phase:'finale'};
    if (change==='truce') l.truce=p.truce=130;
    if (change==='alliance') l.alliance=65;
    if (change==='other') rival.pressure='other';
    if (change==='war') rival.counterpart='other';
    if (change==='vassal') {rival.lord='other'; rival.subject='vassal';}
    const stock={...h.stock};
    assert.equal(view().events.some(e=>e.id==='raid-'+camp),false);
    assert.throws(()=>northOrder(w,h,old),/Условия изменились/);
    w.tick=36;
    w.pulse=432;
    threatTick(w,h,p);
    assert.deepEqual(h.stock,stock);
    assert.equal(p.threat,undefined);
    assert.equal(rival.pressure,change==='other'?'other':undefined);
    assert.equal(p.truce,change==='truce'?130:84);
    assert.equal(l.truce,p.truce);
    assert.equal(p.damage,undefined);
  }
});

test('the preview counts only allies still bound at impact and respects the shared damage allowance',()=>{
  for (const active of [false,true]) {
    const {w,h,p,view,act}=incident();
    h.stock.provisions=350;
    p.damage={at:8,left:2};
    p.contacts['north-1-farm'].alliance=active?37:36;
    act('defend');
    const preview=view().events.find(e=>e.id==='raid-'+camp);
    assert.match(preview.body,active?/оборона 6 \(союзники \+4\)/:/оборона 2\./);
    assert.match(preview.consequence,active?/достаточно/:/до 2\./);
    w.tick=36;
    w.pulse=432;
    threatTick(w,h,p);
    assert.equal(h.stock.provisions,active?350:348);
    assert.equal(p.damage.left,active?2:0);
    assert.equal(h.progress.deeds.filter(e=>e.deed==='north-watch').length,active?1:0);
  }
});
