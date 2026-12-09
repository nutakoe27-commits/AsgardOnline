import test from 'node:test';
import assert from 'node:assert/strict';
import { creditsFromLanding, fieldCourse, matchesOrder } from '../public/field-course.mjs';
import { lessons } from '../public/menu-course.mjs';

test('graduating from the landing keeps credit for founding and equipping the first scout', () => {
  const landing = {guide:['land','found','march','roster','citizens','queue','research','ranking'],
    w:{members:{practice:1},houses:[{outfit:'Scout'}]}};
  const course = fieldCourse(creditsFromLanding(landing));
  assert.equal(course.lesson.title,'Разведка и очередь марша');
  assert.deepEqual(course.snapshot().done,['Основать первый город','Снарядить первую экспедицию']);
  assert.deepEqual(creditsFromLanding({...landing,guide:['land']}),{});
});

test('a finished expedition on the old 4/45 screen opens the scout mission and retains all four credits', () => {
  const done = lessons.slice(0,4).map(l => l.title);
  const course = fieldCourse({current:done[3], done, success:true, confirmed:2, picked:0});
  assert.equal(course.lesson.title,'Самостоятельная разведка');
  assert.deepEqual(course.snapshot().done,done);
  assert.equal(course.order.action,'autoExplore');
  const before = course.snapshot();
  assert.equal(course.pick(course.point.k + 1),false);
  assert.equal(course.confirm(),false);
  assert.deepEqual(course.snapshot(),before);
  assert.ok(course.pick(course.point.k));
  const restored = fieldCourse(course.snapshot());
  assert.equal(restored.point,undefined);
  assert.ok(matchesOrder(restored.order,{...course.order}));
  assert.equal(matchesOrder(restored.order,{...course.order,id:-1}),false);
  assert.ok(restored.confirm());
  assert.equal(restored.done,true);
  assert.ok(restored.world.units[course.order.id].autoExplore);
  assert.equal(restored.snapshot().done.length,5);
});

test('a half-issued order from the original course restores its city and remaining target', () => {
  const current = 'Снарядить первую экспедицию';
  const restored = fieldCourse({current,done:[],confirmed:1,picked:0,success:false});
  assert.equal(restored.lesson.title,current);
  assert.equal(restored.order.action,'outfit');
  assert.equal(restored.world.cities[restored.point.k].name,'Ладога');
  assert.ok(restored.pick(restored.point.k));
  assert.ok(restored.confirm());
  assert.equal(restored.confirm(),false);
});

test('every practice situation can be completed and replayed in the active field world', () => {
  const course = fieldCourse();
  for (let i = 0; i < lessons.length; i++) {
    assert.equal(course.index,i);
    if (course.lesson.mapStyle) course.toggle();
    if (course.lesson.options) assert.ok(course.answer(course.lesson.correct));
    else while (!course.done) {
      while (course.point) assert.ok(course.pick(course.point.k));
      assert.ok(course.confirm());
    }
    assert.ok(course.result);
    course.next();
  }
  assert.ok(course.graduated);
  course.repeat(1);
  assert.equal(course.index,1);
  assert.equal(course.snapshot().done.length,lessons.length);
});
