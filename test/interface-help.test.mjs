import test from 'node:test';
import assert from 'node:assert/strict';
import { landFacts, ruleHelp, tileHelp } from '../public/league-help.mjs';
import { rules as R } from '../public/season-rules.mjs';

test('a construction or research hint explains the benefit using season rules', () => {
  const granary = R.buildings.Granary;
  assert.ok(ruleHelp('buildings', 'Granary').includes('пища +' + granary.food));
  assert.ok(ruleHelp('buildings', 'Granary').includes('Содержание — ' + granary.maintenance));
  assert.match(ruleHelp('buildings', 'Library'), /науки за каждые 2/);
  assert.match(ruleHelp('tech', 'Archery', 'Denmark'), /Лучник/);
  assert.match(ruleHelp('tech', 'Mining', 'Denmark'), /Рудник/);
  assert.doesNotMatch(ruleHelp('tech', 'Mining', 'Denmark'), /Вырубить лес/);
  assert.match(ruleHelp('units', 'Catapult'), /перезарядка — 15/);
});

test('map inspection reveals live objects only inside current vision', () => {
  const t = {
    g: 'Hill',
    k: 1025,
    c: { name: 'Скрытый город', hp: 80, owner: 2 },
    units: [{ type: 'Archer', hp: 70, owner: 2 }],
    v: false
  };
  const eras = { 1: 0, 2: 2 };
  const hidden = tileHelp(t, t.k, [], eras);
  assert.match(hidden.name, /Холм.*1 \/ 1/);
  assert.doesNotMatch(JSON.stringify(hidden), /Скрытый|Лучник|70|80|Средневековье/);
  assert.match(tileHelp(null, t.k).name, /Неизведанная земля/);
  assert.match(tileHelp({ ...t, v: true }, t.k, [], eras).text, /Лучник · 70 ОЗ · Средневековье · Щит/);
});

test('a road tile shows one hourly total and keeps travel information separate', () => {
  const tile = { k: 1025, v: true, g: 'Plains', work: { road: 'Road' } };
  const facts = landFacts(tile);
  assert.deepEqual(facts.income, [['пища', 1], ['производство', 1]]);
  assert.equal(facts.features[0][0], 'Дорога');
  const hint = tileHelp(tile, tile.k).text;
  assert.equal(hint.match(/производство/gi)?.length, 1);
  assert.match(hint, /\nДорога/);

  const remembered = landFacts({ ...tile, v: false, localBonuses: { Mill: { food: 5 } } });
  assert.deepEqual(remembered.income, facts.income);
  assert.deepEqual(remembered.features, []);
  assert.match(remembered.incomeTitle, /Базовая/);
});
