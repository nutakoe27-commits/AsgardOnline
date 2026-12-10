import assert from 'node:assert/strict';
import test from 'node:test';
import {snapshotLeague, trainingRealm} from '../public/league-engine.mjs';
import {cityScreen} from '../public/league-screens.mjs';
import {projectGrid} from '../public/field-desk.mjs';

test('city overview shows the current order, empty queue, and selected land in the same city', () => {
  const state = snapshotLeague(trainingRealm(0), 'practice');
  const city = state.me.cities.find(c => c.name === 'Хедебю');
  const overview = cityScreen(state, city, city.k);
  assert.match(overview, /Рабочий/);
  assert.match(overview, /Очередь 1 \/ 6/);
  assert.match(overview, /value="28" max="70"/);
  assert.equal((overview.match(/data-act="cityPlot"/g) || []).length, 37);
  assert.match(overview, /aria-label="Следующий город"/);
  assert.match(overview, /Сведения об участке/);

  const vacant = {...city, queue:[], prod:0};
  const solo = {...state, me:{...state.me, cities:[vacant]}};
  const idle = cityScreen(solo, vacant, vacant.k);
  assert.match(idle, /Очередь свободна/);
  assert.doesNotMatch(idle, /city-work-progress|data-act="cycleCity"/);
});

test('project search matches the displayed Russian name and respects the catalogue and queue', () => {
  const city = {options:['Water Mill','Worker','Granary'], queue:[]};
  const filtered = projectGrid(city, null, 'build', ' МЕЛЬНИЦ ');
  assert.match(filtered, /data-key="Water Mill"/);
  assert.doesNotMatch(filtered, /data-key="Granary"/);
  assert.match(projectGrid(city, null, 'train', 'мельниц'), /Проект не найден/);
  assert.doesNotMatch(projectGrid({...city, queue:['Water Mill']}, null, 'build', 'мельниц'), /data-key="Water Mill"/);
});
