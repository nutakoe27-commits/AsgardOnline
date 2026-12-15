// Accelerated public worlds, no state injection, no direct editing of houses.
// Replaying a scouted seed uses the ordinary march commands a client would send.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { kingdomService } from '../kingdom-store.mjs';
import { HOUR } from '../public/league-map.mjs';
import { scenario } from './north-setup.mjs';

function season(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const step = HOUR / 60;
  let now = 0, request = 0;
  const open = () => kingdomService(db,()=>now,step,{ seed:571, arrival:true, scaledArrival:true });
  let service = open();
  const id = 'player';
  let v = service.enter(id,'Гавань');
  const advance = hour => {
    assert.ok(hour*step >= now);
    now = hour*step;
    return v = service.state(id);
  };
  const send = command => {
    assert.ok(['north','workers','build','march','learn'].includes(command.action));
    assert.ok(!['raid','fight','attack','battle'].includes(command.key?.split('/').at(-1)));
    const input = { season:1, request:'north-season-'+ ++request, command };
    v = service.order(id,input);
    return input;
  };
  const event = prefix => v.north.events.find(e => e.id.startsWith(prefix));
  const select = (items,id) => {
    const choice = items?.find(a => a.id === id);
    assert.ok(choice,'Missing '+id);
    assert.ok(!choice.disabled,choice.disabled);
    return send(choice.command);
  };
  const site = (kind,id) => select(v.north.sites.find(s=>s.kind===kind && s.visible)?.actions,id);
  const act = (prefix,id) => select(event(prefix)?.actions,id);
  const farm = () => v.north.contacts.find(c=>c.kind==='farm');
  const march = path => send({action:'march',unit:Object.values(v.companies).find(u=>u.kind==='scout').id,path});
  const workers = count => send({action:'workers',job:'farming',count,city:v.house.capital});
  const build = kind => send({action:'build',city:v.house.capital,kind});
  function restart() {
    service.checkpoint();
    service = open();
    assert.deepEqual(service.state(id),v);
  }
  return {advance,send,act,event,select,site,farm,march,workers,build,restart,
    now:hour=>{now=hour*step;},get state(){return v;},get service(){return service;}};
}

function summary(v) {
  const {provisions,silver} = v.house.stock;
  const {glory,favour} = v.house.accounts;
  return {hour:v.tick, provisions, silver, glory, favour,
    contacts:v.north.contacts.length, ai:v.north.ratings.mixed.find(c=>c.npc).score};
}

function opening(game, explore) {
  game.send(game.event('guide').actions[0].command);
  const first = game.advance(.5);
  assert.ok(first.north.sites.some(s=>s.kind==='mine' && s.contested));
  const receipt = game.select(game.farm().actions,'regular');
  assert.equal(game.state.house.stock.timber,150);
  assert.equal(game.state.house.stock.provisions,240);
  assert.deepEqual(game.service.order('player',receipt),game.state);
  if (explore) {
    game.march([507378,506354,505329,505328,505327,505326,504302,503278]);
    game.advance(1.75);
    game.site('barrow','scout');
    game.site('barrow','report');
    const before = game.state.house;
    const action = game.site('barrow','ritual');
    assert.equal(game.state.house.stock.silver,before.stock.silver-15);
    assert.equal(game.state.house.accounts.knowledge,before.accounts.knowledge-5);
    assert.equal(game.state.house.accounts.favour,5);
    assert.deepEqual(game.service.order('player',action),game.state);
    assert.throws(()=>game.service.order('player',{...action,request:'ritual-duplicate'}));
    game.march([504302,505325,506349,507372,508396,509419,510443,511466,512490,513513,514537,515560]);
    game.advance(3.25);
    game.march([516585,517609,518634,519658,520683]);
    game.advance(4);
    game.march([519658,518634,517609,516585,515560,514536,513512,512489,511465,510442,509418,508395]);
  }
  game.advance(5.5);
  game.act('granary-','news');
  game.act('mine-','split');
  game.workers(8);
  game.build('granary');
  game.advance(12);
  game.restart();
  game.advance(18.5);
  game.act('fair-','buy');
  game.workers(12);
  game.advance(24);
  game.restart();
  game.advance(30);
  game.act('thing-','trade');
  if (explore) {
    game.advance(49);
    game.act('harbour-','mediate');
    assert.ok(game.state.house.progress.deeds.some(d=>d.deed==='north-port-peace'));
  }
  const metrics = [summary(game.advance(72))];
  game.workers(18);
  game.send({action:'learn',kind:'logistics'});
  game.build('market');
  game.march(explore?[508396,508397,508398,508399,508400]:[508402,508401,508400]);
  game.advance(76);
  game.send({action:'learn',kind:'treaties'});
  return metrics;
}

function expedition(game, hour, path, kind) {
  game.advance(hour);
  game.march(path);
  game.advance(hour+1.5);
  game.site(kind,'study');
  game.march([...path].reverse().slice(1).concat(game.state.house.capital));
  game.advance(hour+4);
}

test('public ×60: 30 peaceful days, separate zero-input, merchant, and combined exploration / religion / diplomacy runs', t => {
  const values = {};
  for (const role of ['idle','merchant','combined']) {
    const game = season(t);
    const metrics = role==='idle' ? [summary(game.advance(72))] : opening(game,role==='combined');
    if (role==='combined') {
      game.advance(145);
      game.act('thing-','defence');
      expedition(game,145,[507375,506351,505326,504302,503277,502253,501228,501227],'shrine');
      game.advance(250);
      game.act('thing-','borders');
      expedition(game,250,[508401,508402,508403,508404,509428,510453,511477,512502,513526],'ruin');
    }
    metrics.push(summary(game.advance(360)));
    game.restart();
    // Return daily in the second half of the season. Vote when invited.
    for (let hour=384;hour<720;hour+=24) {
      game.advance(hour);
      if (role !== 'idle' && game.event('thing-')?.actions.length) game.act('thing-',role==='merchant'?'trade':'mediation');
    }
    metrics.push(summary(game.advance(720)));
    t.diagnostic(role+' '+JSON.stringify(metrics));
    const s = game.service;
    const saga = s.archive('player')[0];
    assert.equal(saga.victories,0);
    assert.equal(saga.glory,metrics[2].glory);
    assert.equal(saga.north.human.length,1);
    assert.ok(saga.north.mixed.some(a=>a.npc));
    assert.equal(s.archives()[0].count,1);
    values[role] = metrics;
    if (role === 'idle') {
      assert.equal(saga.glory,0);
      assert.equal(saga.north.mixed[0].npc,true);
    } else {
      for (const id of ['north-merchant','north-routes','first-market']) {
        assert.equal(saga.deeds.filter(d=>d.deed===id).length,1,id);
      }
      assert.ok(metrics[2].provisions > 0);
    }
    if (role === 'combined') {
      for (const prefix of ['north-barrow-', 'north-scout-', 'north-sacred-', 'north-port-peace']) {
        assert.ok(saga.deeds.some(d=>d.deed.startsWith(prefix)), prefix);
      }
      assert.equal(saga.relics.length,1);
      assert.ok(metrics[1].favour>=13);
      assert.ok(metrics[1].contacts>=4);
    }
    game.now(726);
    const fresh = s.enter('player','Новая гавань');
    assert.equal(fresh.season,2);
    assert.equal(fresh.house.accounts.glory,0);
    assert.equal(fresh.north.contacts.length,0);
    assert.ok(!fresh.north.events.some(e=>e.urgent));
    assert.equal(s.archive('player')[0].glory,saga.glory);
  }
  for (const i of [0,1,2]) {
    assert.ok(values.combined[i].glory > values.merchant[i].glory);
    assert.ok(values.merchant[i].glory > values.idle[i].glory);
  }
});

test('public late admissions, final participation, registration cutoff and archive preserve eligibility', t => {
  const game = season(t);
  const s = game.service;
  game.advance(360);
  const middle = s.enter('middle','Вторая волна');
  assert.equal(middle.arrival.phase,'advanced');
  assert.equal(middle.arrival.day,16);
  assert.ok(middle.north.events.some(e=>e.id==='guide'));
  game.advance(504);
  const final = s.enter('late','Участник финала');
  assert.equal(final.arrival.phase,'finale');
  assert.equal(final.arrival.day,22);
  assert.ok(!final.north.ratings.mixed.some(row=>row.self));
  game.advance(600);
  assert.equal(s.inspectLobby('newcomer').entry.phase,'registration');
  assert.equal(s.inspectLobby('newcomer').entry.eligible,false);
  assert.throws(()=>s.enter('newcomer','Опоздавший'));
  game.advance(720);
  assert.equal(s.archives()[0].count,2);
  assert.equal(s.archive('late')[0].place,null);
  assert.equal(s.archive('late')[0].finale,true);
  assert.ok(s.archive('middle')[0].place);
});

test('once the road reopens its income and the balance of power reflect successful defence', () => {
  const game = scenario();
  game.advance(73);
  const d = game.d.conflict;
  assert.equal(d.phase,'blockade');
  d.restored = true;
  d.pressure -= 10;
  game.advance(85);
  assert.equal(d.phase,'peace');
  assert.equal(d.winner,d.defender);
  assert.equal(d.losses,undefined);
});

test('supply warning restores an idle house without confiscating workers or auto-issuing orders', t => {
  const game = season(t);
  const early = game.advance(30);
  const warning = game.event('food-reserve');
  assert.ok(warning && !warning.urgent);
  const outdated = warning.actions[0].command;
  const late = game.advance(72);
  assert.equal(late.house.stock.provisions,0);
  assert.ok(game.event('food-reserve').urgent);
  assert.throws(()=>game.send(outdated),/изменил/);
  const existing = early.cities[0].workers;
  game.act('food-reserve','farmers');
  const next = game.advance(76);
  const {farming,...others} = next.cities[0].workers;
  assert.ok(farming > existing.farming);
  assert.deepEqual({...others,farming:existing.farming},existing);
  assert.ok(next.house.stock.provisions > 0);
  assert.ok(!game.event('food-reserve'));
  assert.ok(next.companies.some(u=>u.kind==='scout' && u.supply>0));
});
