import test from 'node:test';
import assert from 'node:assert/strict';
import { availableProjects, armyGroups, projectOrder } from '../public/field-desk.mjs';
import { articleText, findArticles } from '../public/encyclopedia.mjs';

test('catalog search ranks exact names, indexes effects and supports explicit sections', () => {
  for (const query of ['  лУчНик ', 'ARCHER']) {
    assert.equal(findArticles(query)[0].d.name, 'Archer');
  }
  assert.ok(findArticles('перезарядка').some((e) => e.type === 'field'));
  assert.ok(findArticles('перезарядка', 'units').some((e) => e.d.name === 'Archer'));
  assert.ok(findArticles('перезарядка', 'units').every((e) => e.type === 'units'));
  assert.deepEqual(findArticles('ъъъхщй'), []);
  assert.ok(findArticles('счёт').length);
  assert.deepEqual(
    findArticles('счёт').map((e) => e.d.name),
    findArticles('счет').map((e) => e.d.name)
  );
});

test('articles retain their categories and link discoveries to the units they unlock', () => {
  const results = findArticles('железо');
  assert.ok(results.some((e) => e.type === 'resources' && e.d.name === 'Iron'));
  assert.match(articleText('tech', 'Archery'), /Лучник/);
  assert.match(articleText('units', 'Archer'), /Стрельба из лука/);
  assert.match(articleText('field', 'capture'), /гражданский/);
  for (const { type, d } of findArticles('')) assert.ok(articleText(type, d.name).includes('<h3>'));
});

test('map production uses the selected city and allows repeat units but only one queued building', () => {
  const city = { k: 48, options: ['Worker', 'Granary', 'Library'], queue: ['Worker', 'Granary'] };
  assert.deepEqual(availableProjects(city), ['Worker', 'Library']);
  assert.equal(projectOrder(city, 'Granary'), '');
  const order = projectOrder(city, 'Worker');
  const args = order.match(/data-args="([^"]+)"/)[1].replaceAll('&quot;', '"');
  assert.deepEqual(JSON.parse(args), { action: 'queue', id: 48, name: 'Worker', append:true, expected:city.queue });
});

test('military and civilian counts remain distinct on the command panel', () => {
  const units = ['Warrior','Worker','Worker'].map((type, id) => ({ type, id, owner:1, k:48, hp:100 }));
  const html = armyGroups({ seat:1, units });
  assert.match(html, /Дружина · 1.*Воин.*Гражданские · 2.*Рабочий/);
  assert.equal((html.match(/data-act="rosterPick"/g) || []).length, 3);
});
