import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  league,
  enlist,
  command,
  advanceLeague,
  previewMove,
  trainingRealm, snapshotLeague, cityIncome
} from '../public/league-engine.mjs';
import { HOUR, neighbours } from '../public/league-map.mjs';
import { productionTimes, researchTimes, researchPath, harvestAt, productionRate, cityAttention, unitSchedule } from '../public/planning.mjs';
import { returnReport, toolsForecast, visitRecord } from '../public/orders-desk.mjs';
import { rules as R } from '../public/season-rules.mjs';
import { marchTime, houseDecisions } from '../public/league-world.mjs';
import { seasonService } from '../league-store.mjs';

function landed(type = 'Worker') {
  const w = league(0),
    h = enlist(w, 'me');
  command(w, h, { action: 'found', id: h.units[0] });
  command(w, h, { action: 'outfit', id: h.home, name: type });
  const id = h.expeditionUnit,
    u = w.units[id];
  const suggestions = previewMove(w, 'me', id, u.k, 'suggest').options;
  return { w, h, id, u, suggestions };
}
function queue(w, h, u, k, kind, name) {
  const plan = previewMove(w, 'me', u.id, k, 'task');
  const choice = plan.choices.find((v) => v.kind === kind && v.name === name);
  assert.ok(choice, kind);
  command(w, h, { action: 'queueTask', id: u.id, k, from: plan.from, kind, name, mark: choice.mark });
}
test('a worker finishes an existing manual project, walks, works, then walks and works offline', () => {
  const {
    w,
    h,
    u,
    suggestions: [a, b]
  } = landed();
  command(w, h, { action: 'move', id: u.id, k: a.k });
  advanceLeague(w, u.due);
  command(w, h, { action: 'work', id: u.id, name: a.name });
  const firstDue = u.due;
  queue(w, h, u, b.k, 'work', b.name);
  advanceLeague(w, firstDue - 1);
  assert.equal(u.k, a.k);
  assert.equal(w.works[a.k], undefined);
  advanceLeague(w, firstDue);
  assert.equal(w.works[a.k].improvement, a.name);
  assert.ok(u.path.length);
  const copy = JSON.parse(JSON.stringify(w));
  for (const world of [w, copy]) advanceLeague(world, 4 * HOUR);
  assert.deepEqual(w, copy);
  assert.equal(u.k, b.k);
  assert.equal(w.works[b.k].improvement, b.name);
  assert.equal(u.due, 0);
  assert.equal(h.dispatches.filter((e) => e.kind === 'work').length, 2);
});
test('new blockers, changed terrain and manual cancellation stop dependent tasks', () => {
  for (const reason of ['cancel', 'blocked', 'changed']) {
    const {
      w,
      h,
      u,
      suggestions: [a, b]
    } = landed();
    queue(w, h, u, a.k, 'work', a.name);
    queue(w, h, u, b.k, 'work', b.name);
    if (reason === 'cancel') command(w, h, { action: 'stop', id: u.id });
    if (reason === 'changed') w.works[a.k] = { improvement: a.name };
    if (reason === 'blocked') {
      const foe = enlist(w, 'other'),
        intruder = w.units[foe.units[1]];
      w.stack[intruder.k] = w.stack[intruder.k].filter((id) => id !== intruder.id);
      intruder.k = u.path[0];
      (w.stack[intruder.k] ??= []).push(intruder.id);
    }
    advanceLeague(w, 4 * HOUR);
    assert.equal(u.due, 0);
    assert.equal(w.works[b.k], undefined);
    assert.equal(u.battle, undefined);
    if (reason !== 'cancel') assert.ok(h.dispatches.some((e) => e.kind === 'blocked'));
  }
});
test('military tasks append behind a march, can be trimmed and take a defensive position', () => {
  const {
    w,
    h,
    u,
    suggestions: [a, b]
  } = landed('Scout');
  queue(w, h, u, a.k, 'move');
  queue(w, h, u, b.k, 'fort');
  assert.throws(() => queue(w, h, u, a.k, 'move'), /завершающий/);
  const serial = u.agenda[0].serial;
  command(w, h, { action: 'trimTasks', id: u.id, serial });
  assert.throws(() => command(w, h, { action: 'trimTasks', id: u.id, serial }), /исполняется/);
  queue(w, h, u, a.k, 'fort');
  assert.throws(
    () => command(w, enlist(w, 'other'), { action: 'trimTasks', id: u.id, serial: u.agenda[0].serial }),
    /свой отряд/
  );
  advanceLeague(w, 3 * HOUR);
  assert.equal(u.k, a.k);
  assert.equal(u.fort, true);
});
test('future research prerequisites are ordered, trimmed and started once at a real harvest', () => {
  const { w, h } = landed();
  const path = researchPath(h, 'Construction');
  assert.ok(path.length > 1);
  command(w, h, { action: 'researchPlan', name: 'Construction' });
  assert.deepEqual([h.target, ...h.researchQueue], path);
  assert.throws(() => command(w, h, { action: 'researchPlan', name: 'Construction' }), /запланировано/);
  command(w, h, { action: 'trimResearch', name: path[1] });
  assert.deepEqual(h.researchQueue, []);
  command(w, h, { action: 'researchPlan', name: 'Construction' });
  h.science = 10000;
  for (let i = 0; i < path.length; i++) {
    assert.equal(h.target, path[i]);
    advanceLeague(w, (i + 1) * HOUR);
    assert.ok(h.tech.includes(path[i]));
  }
  assert.equal(h.target, null);
  assert.equal(h.dispatches.filter((e) => e.kind === 'research').length, path.length);
});
test('research plans and combined tasks replay from the order journal on restart', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let clock = 0;
  const open = () => seasonService(db, () => clock, new Date(0).toISOString());
  const svc = open();
  let i = 0;
  const order = (body) => svc.order('a', { ...body, request: 'accepted-' + ++i, season: 1 });
  const h = order({ action: 'join' }).me;
  order({ action: 'found', id: h.units[0].id });
  const u = order({ action: 'outfit', id: h.home, name: 'Worker' }).me.units.at(-1);
  const picks = svc.preview('a', u.id, u.k, 'suggest').options;
  for (const t of picks) {
    const p = svc.preview('a', u.id, t.k, 'task');
    order({ action: 'queueTask', id: u.id, k: t.k, from: p.from, kind: 'work', name: t.name });
  }
  order({ action: 'researchPlan', name: 'Construction' });
  assert.ok(svc.citySupplies('a', h.home).ready.includes('scholars'));
  clock += 6 * HOUR;
  assert.deepEqual(open().view('a').me, svc.view('a').me);
  assert.ok(picks.every((p) => svc.tick().works[p.k].improvement === p.name));
});
test('harvest estimates, actionable cities and grouped return events reflect real state', () => {
  const c = { queue: ['Settler'], pop: 2, yields: { production: 2, food: 7 } };
  const scienceHouse = { joined: 0, cities: [{ yields: { science: 10 } }], freeTech: 1, science: 100 };
  assert.deepEqual(researchTimes(scienceHouse, 0, ['Mining', 'Writing']), [HOUR, 2 * HOUR]);
  assert.deepEqual(researchTimes({ ...scienceHouse, cities: [], science: 0 }, 0,
    ['Mining', 'Writing', 'Pottery']), [HOUR, null, null]);
  assert.equal(productionRate(c, 'Settler'), 5);
  assert.equal(harvestAt({ joined: 10 }, HOUR + 100, 8, 5), 3 * HOUR + 10);
  assert.equal(harvestAt({ joined: 10 }, HOUR + 100, 0, 0), 2 * HOUR + 10);
  assert.equal(
    cityAttention({ ...c, queue: [], governor: 'food', governorHasProject: false }),
    'Наместнику нечего строить'
  );
  assert.equal(cityAttention(c), '');
  const e = [
    { id: 1, kind: 'march' },
    { id: 2, kind: 'build' }
  ];
  assert.deepEqual(visitRecord(null, e, true).missed, []);
  assert.deepEqual(visitRecord({ id: 1, missed: [] }, e, true).missed, [e[1]]);
});

test('a paused worker plan survives a blocked site and can skip just that instruction', () => {
  const {
    w,
    h,
    u,
    suggestions: [a, b]
  } = landed();
  queue(w, h, u, a.k, 'work', a.name);
  queue(w, h, u, b.k, 'work', b.name);
  w.works[a.k] = { improvement: a.name };
  advanceLeague(w, HOUR);
  assert.equal(u.hold.steps.length, 2);
  const serial = u.hold.steps[0].serial;
  command(w, h, { action: 'resumeTasks', id: u.id, serial, skip: true });
  advanceLeague(w, 3 * HOUR);
  assert.equal(u.hold, undefined);
  assert.equal(w.works[b.k].improvement, b.name);
});
test('a wounded field unit recovers on normal hourly ticks before proceeding', () => {
  const {
    w,
    h,
    u,
    suggestions: [a]
  } = landed('Scout');
  u.hp = 62;
  queue(w, h, u, u.k, 'recover');
  queue(w, h, u, a.k, 'fort');
  advanceLeague(w, HOUR);
  assert.equal(u.hp, 82);
  assert.equal(u.job, 'recover');
  advanceLeague(w, 2 * HOUR);
  assert.equal(u.hp, 100);
  advanceLeague(w, 3 * HOUR);
  assert.equal(u.k, a.k);
  assert.equal(u.fort, true);
  assert.equal(u.due, 0);
});
test('a queued attack is bound to the confirmed hostile target', () => {
  const w = trainingRealm(0, 'siege'),
    [h, rival] = w.houses;
  const unit = h.units.map((id) => w.units[id]).find((u) => u.type === 'Catapult');
  const k = rival.home;
  const p = previewMove(w, 'practice', unit.id, k, 'task');
  const shot = p.choices.find((t) => t.kind === 'attack');
  assert.ok(shot.mark);
  assert.throws(
    () =>
      command(w, h, {
        action: 'queueTask',
        id: unit.id,
        k,
        from: p.from,
        kind: 'attack',
        mark: 'changed'
      }),
    /изменилась/
  );
  assert.equal(unit.due, 0);
  command(w, h, { action: 'queueTask', id: unit.id, k, from: p.from, kind: 'attack', mark: shot.mark });
  assert.equal(unit.job, 'shot');
  assert.ok(unit.due > w.now);
});

test('first work preview separates tile potential from the harvest of the assigned citizens', () => {
  const { w, h, u, suggestions } = landed();
  const c = w.cities[h.home];
  assert.equal(suggestions.length, 2);
  const [target, other] = suggestions;
  c.pop = 1;
  c.locks = [other.k];
  const before = structuredClone(w);
  const plan = previewMove(w, 'me', u.id, target.k, 'task');
  const estimate = plan.choices.find((choice) => choice.name === target.name);
  assert.deepEqual(w, before);
  assert.deepEqual(estimate.city, { name: c.name, worked: false, delta: {} });
  assert.ok(estimate.gain.food > 0);
  assert.ok(plan.ms > 0 && estimate.ms > plan.ms);
  c.locks = [target.k];
  const worked = previewMove(w, 'me', u.id, target.k, 'task').choices.find(
    (choice) => choice.name === target.name
  );
  const original = cityIncome(w, h, c).yields;
  w.works[target.k] = { improvement: target.name };
  const improved = cityIncome(w, h, c).yields;
  assert.ok(worked.city.worked);
  assert.equal(worked.city.delta.food, improved.food - original.food);
});

test('attention distinguishes peaceful neighbours from nearby enemies even with the map elsewhere', () => {
  const { w, h } = landed();
  const other = enlist(w, 'neighbour');
  const soldier = w.units[other.units[1]];
  const k = neighbours(h.home)[0];
  w.stack[soldier.k] = w.stack[soldier.k].filter((id) => id !== soldier.id);
  soldier.k = k;
  (w.stack[k] ??= []).push(soldier.id);
  const c = w.cities[h.home];
  c.governor = 'food';
  c.queue.push('Granary');
  const snap = () => snapshotLeague(w, 'me', other.home, 3).me.cities[0];
  assert.equal(cityAttention(snap()), '');
  command(w, h, { action: 'war', seat: other.seat });
  assert.deepEqual(snap().threat, { k, label: 'Противник у города' });
  assert.equal(cityAttention(snap()), 'Противник у города');
  assert.equal(cityAttention({ ...snap(), siege: {} }), 'Под осадой');
});

test('a single arrival stays visible and a batch collapses below siege and production events', () => {
  const marches = Array.from({ length: 10 }, (_, i) => ({
    id: i + 3,
    kind: 'march',
    k: i,
    text: 'Прибыл ' + i
  }));
  const html = returnReport([
    { id: 1, kind: 'siege', k: 20, text: 'Осада' },
    { id: 2, kind: 'build', k: 20, text: 'Амбар' },
    ...marches
  ]);
  assert.ok(html.indexOf('Осада') < html.indexOf('Амбар'));
  assert.match(html, /<details><summary>Завершённые переходы · 10/);
  assert.doesNotMatch(returnReport([marches[0]]), /<details>/);
});

test('production forecasts use real harvest boundaries and identify the collection that delivers a funded building', () => {
  const h = { joined: 2000 },
    now = 2000 + HOUR / 2;
  const c = {
    queue: ['Granary', 'Monument'],
    yields: { production: 2, food: 3 },
    pop: 1,
    prod: R.buildings.Granary.cost - 8
  };
  const [first, second] = productionTimes(h, c, now);
  assert.equal(first, h.joined + 4 * HOUR);
  assert.ok(second > first);
  const forecast = toolsForecast(h, c, now);
  assert.match(
    forecast,
    new RegExp('Ближайший сбор через <time data-arrival="' + (h.joined + HOUR) + '"')
  );
  assert.equal(marchTime(2 * HOUR, 1), '2 ч');
  assert.equal(marchTime(2 * HOUR, 10), '12 мин');
});

test('first scout orders point to two reachable frontier hexes and leave the scout idle until confirmed', () => {
  const { w, h, u, suggestions } = landed('Scout');
  assert.equal(new Set(suggestions.map((v) => v.k)).size, 2);
  for (const goal of suggestions) {
    assert.ok(h.seen[goal.k] && neighbours(goal.k).some((k) => !h.seen[k]));
    const plan = previewMove(w, 'me', u.id, goal.k, 'task');
    assert.ok(plan.choices.some((choice) => choice.kind === 'move'));
  }
  assert.equal(u.due, 0);
});

test('follow-up advice starts at the end of the queue and a journey and its job share one number', () => {
  const { w, h, u, suggestions: [a] } = landed();
  const schedule = () => unitSchedule(snapshotLeague(w, 'me').me.units.find(v => v.id === u.id), w.now);
  queue(w, h, u, a.k, 'work', a.name);
  const before = structuredClone(w);
  const picks = previewMove(w, 'me', u.id, u.k, 'suggest').options;
  assert.deepEqual(w, before);
  assert.ok(picks.length);
  assert.ok(picks.every(v => v.from === a.k && (v.k !== a.k || v.name !== a.name)));
  const b = picks[0];
  queue(w, h, u, b.k, 'work', b.name);
  const check = () => assert.deepEqual(schedule().map(v => [v.kind, v.k]), [['work', a.k], ['work', b.k]]);
  check();
  while (!u.job) advanceLeague(w, u.due);
  check();
  command(w, h, { action:'trimTasks', id:u.id, serial:u.agenda[0].serial });
  assert.deepEqual(schedule().map(v => v.k), [a.k]);
  advanceLeague(w, u.due);
  assert.equal(w.works[a.k].improvement, a.name);
  assert.deepEqual(schedule(), []);
});

test('the house council prioritizes a siege and a stalled order and skips a working governor and guard', () => {
  const h = {
    cities:[{k:1, name:'Рибе', queue:[]}, {k:2, name:'Ладога', siege:{}, queue:[]},
      {k:3, name:'Хедебю', governor:'food', queue:['Granary']},
      {k:4, name:'Бирка', governor:'food', queue:[], governorHasProject:false}],
    units:[{id:1,type:'Worker',hold:{reason:'Путь занят'}},{id:2,type:'Warrior'}], guard:{unit:2},
    research:[], policiesAvailable:[]
  };
  const tasks = houseDecisions(h);
  assert.deepEqual(tasks.map(v=>v.key), ['front/2','taskDesk/1','city/1','city/4']);
  assert.match(tasks[1].text, /Путь занят/);
  h.cities[0].queue.push('Library');
  assert.deepEqual(houseDecisions(h).map(v=>v.key), ['front/2','taskDesk/1','city/4']);
});

test('an interrupted ordinary march shows its reason until the player gives a fresh order', () => {
  const { w, h, u, suggestions:[a] } = landed();
  command(w, h, { action:'move', id:u.id, k:a.k });
  const k = u.path[0];
  const other = Object.values(w.units).find(v => v.id !== u.id && v.owner === h.seat);
  w.stack[other.k] = w.stack[other.k].filter(id => id !== other.id);
  other.type = 'Worker';
  other.k = k;
  (w.stack[k] ??= []).push(other.id);
  advanceLeague(w, u.due);
  assert.equal(u.orderIssue, 'Путь занят или непроходим');
  assert.ok(houseDecisions(snapshotLeague(w, 'me').me).some(d => d.kind === 'unit' && d.id === u.id && d.text.includes(u.orderIssue)));
  command(w, h, { action:'fort', id:u.id });
  assert.equal(u.orderIssue, undefined);
});
