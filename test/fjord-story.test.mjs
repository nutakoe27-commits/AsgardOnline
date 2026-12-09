import assert from 'node:assert/strict';
import test from 'node:test';
import { league, enlist, command, score } from '../public/league-engine.mjs';
import { HOUR, PERIOD, STEP } from '../public/league-map.mjs';
import { acceptsStoryOrder, advanceFjord, fjordState } from '../public/fjord-story.mjs';

for (const fastForward of [false,true]) {
  test('the same harbour holds its mine and repels the first raid ' +
    (fastForward ? 'with event-based waiting' : 'on the ticking practice clock'), () => {
    let w = league(123456,1,481);
    enlist(w,'practice','Дом Ясеня');
    const story = {};
    const state = () => fjordState(w,story);
    const issue = (action,params) => {
      const o = {action,...params};
      assert.ok(acceptsStoryOrder(state(),o),state().step+' / '+action);
      command(w,state().house,o);
    };
    const wait = step => {
      assert.equal(state().step,step);
      if (fastForward) advanceFjord(w,story,w.now+PERIOD,step);
      else for (let i=0; i<1000 && state().step===step; i++) advanceFjord(w,story,w.now+STEP);
      assert.notEqual(state().step,step);
    };
    advanceFjord(w,story,w.end);
    assert.equal(w.now,w.start);
    story.shore = true;
    issue('found',{id:state().settler.id,name:'Сольвик'});
    const home = state().city.k, guard = state().guard.id, mine = state().mine;
    issue('outfit',{id:home,name:'Scout'});
    assert.equal(acceptsStoryOrder(state(),{action:'move',id:guard,k:mine}),false);
    issue('move',{id:state().scout.id,k:state().ridge});
    issue('researchPlan',{name:'Pottery'});
    issue('focus',{id:home,name:'production'});
    w = JSON.parse(JSON.stringify(w));
    wait('waitStudy');
    assert.ok(state().house.tech.includes('Pottery'));
    assert.equal(state().house.seen[mine].kind,'village');
    issue('queue',{id:home,name:'Granary'});
    assert.equal(state().step,'report');
    story.report = true;
    issue('move',{id:guard,k:mine});
    wait('waitGuard');
    assert.equal(w.villages[mine].owner,1);
    issue('move',{id:guard,k:home});
    wait('waitHome');
    issue('fort',{id:guard});
    wait('harvest');
    assert.ok(w.cities[home].buildings.includes('Granary'));
    assert.ok(score(w,state().house).breakdown.villages>0);
    wait('waitRaid');
    assert.equal(state().step,'alarm');
    const sightedAt = w.now;
    advanceFjord(w,story,w.end);
    assert.equal(w.now,sightedAt);
    story.alarm = true;
    wait('approach');
    assert.ok(state().guard.pursuers.length);
    wait('battle');
    assert.ok(state().guard.hp>0 && state().guard.hp<100);
    assert.equal(state().step,'ranking');
    story.standings = true;
    assert.equal(state().step,'home');
    story.free = true;
    assert.equal(state().step,'free');
    assert.equal(state().city.name,'Сольвик');
    assert.ok(w.now < w.start+26*HOUR);
  });
}
