import assert from 'node:assert/strict';
import test from 'node:test';
import { firstArrival, guideCard, guideStep, orderMilestones, setArrival } from '../public/landing-guide.mjs';

test('a guest continues their landing, while menu exits, league invites and player sessions keep their destination', t => {
  const values = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) }
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  const url = path => new URL(path, 'https://example.test');
  assert.equal(firstArrival(url('/'), null), true);
  assert.equal(firstArrival(url('/?utm_source=home'), null), true);
  for (const path of ['/#home', '/#worlds', '/?invite=room', '/?room=room', '/?world=classic', '/play', '/?training=realm'])
    assert.equal(firstArrival(url(path), null), false, path);
  assert.equal(firstArrival(url('/'), { name:'Дом' }), false);
  values.set('asgard.course.v1', JSON.stringify({done:['Основать первый город']}));
  assert.equal(firstArrival(url('/'), null), false);
  for (const status of ['active', 'paused', 'complete']) {
    setArrival(status);
    assert.equal(firstArrival(url('/'), null), status === 'active');
  }
});

test('the landing credits real orders made ahead of the guide and keeps previews separate', () => {
  const done = ['land', orderMilestones.found, orderMilestones.researchPlan];
  assert.equal(guideStep(done), 'march');
  assert.equal(guideCard(done, '', true, true).step, 'march');
  assert.equal(orderMilestones.pickTaskHex, undefined);
  assert.equal(orderMilestones.techPick, undefined);
  done.push(orderMilestones.queueTask, 'roster', orderMilestones.focus);
  assert.equal(guideStep(done), 'queue');
  done.push(orderMilestones.queue);
  assert.equal(guideStep(done), 'ranking');
  done.push('ranking');
  assert.equal(guideCard(done, 'ranking').step, 'complete');
});
