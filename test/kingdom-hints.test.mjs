import assert from 'node:assert/strict';
import test from 'node:test';
import { kingdomMapHint } from '../public/kingdom-hints.mjs';
import { tile } from '../public/league-map.mjs';

function context(visibility) {
  const k = tile(20, 20);
  const unit = { id: 'foreign-scout', kind: 'scout', name: 'Чужой дозор', house: 'foreign', people: 10 };
  const city = { name: 'Дальняя гавань', kind: 'capital', house: 'foreign' };
  return {
    k, actor: 'home', chart: { data: new Map([[k, visibility]]) },
    world: { cities: { [k]: city }, companies: { [unit.id]: unit }, outposts: {} },
    terrainAt: () => ({ ground: 'Hill', resource: 'Iron' }), rightsAt: () => 'foreign',
  };
}

test('a tooltip over undiscovered ground reveals neither the terrain nor the objects', () => {
  const state = context({ v: false });
  state.terrainAt = () => assert.fail('requested unseen terrain');
  const { name, text } = kingdomMapHint(state.k, { city: true }, state);
  assert.match(name, /Туман войны/);
  assert.match(text, /разведчика/);
});

test('a remembered resource stays readable while a city and standard beyond vision stay hidden', () => {
  const state = context({ v: true, rememberedOnly: true });
  const result = kingdomMapHint(state.k, { city: true, standard: { lead: { id: 'foreign-scout' } } }, state);
  assert.match(result.name, /Железное месторождение/);
  assert.match(result.text, /Возможная добыча: железо 2/);
  assert.match(result.text, /Железная шахта/);
  assert.doesNotMatch(result.text, /Дальняя гавань|Чужой дозор|Численность|Чужая земля/);
});

test('a visible standard shows the public company details instead of the land under it', () => {
  const state = context({ v: true });
  const result = kingdomMapHint(state.k, { standard: { lead: { id: 'foreign-scout' } } }, state);
  assert.equal(result.name, 'Чужой дозор');
  assert.match(result.text, /Численность: 10/);
  assert.doesNotMatch(result.text, /Снабжение|Очередь/);
});
