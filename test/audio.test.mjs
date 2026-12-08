import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderCue, reportCue } from '../public/action-sounds.mjs';

test('queued tasks retain their sound and unfamiliar orders still get feedback', () => {
  for (const action of ['attack','assault','move','found','work','fort']) {
    assert.equal(orderCue({action:'queueTask', kind:action}), orderCue({action}));
  }
  assert.notEqual(orderCue({action:'attack'}), orderCue({action:'assault'}));
  assert.equal(orderCue({action:'foo'}), 'accept');
});

test('only newly seen reports or impacts sound, with priority for threats', () => {
  const snapshot = (now, last, reports = [], impacts = []) => ({
    season:{now, start:100, speed:1}, me:{joined:222, seat:1, dispatchId:last, dispatches:reports}, impacts
  });
  const old = snapshot(300, 5);
  const active = snapshot(310, 7, [{id:5,kind:'loss'}, {id:6,kind:'march'}, {id:7,kind:'research'}]);
  assert.equal(reportCue(null, active), undefined);
  assert.equal(reportCue(old, active), 'study');
  assert.equal(reportCue(active, active), undefined);
  active.impacts.push({at:304,ranged:true});
  assert.equal(reportCue(old, active), 'shot');
  assert.equal(reportCue(active, active), undefined);
  active.me.dispatches.push({id:8,kind:'siege'});
  assert.equal(reportCue(old, active), 'alarm');
  active.season.start++;
  assert.equal(reportCue(old, active), undefined);
});
