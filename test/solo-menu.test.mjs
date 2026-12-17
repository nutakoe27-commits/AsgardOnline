import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gateHome, soloMenu } from '../public/solo-menu.mjs';

const home = (status, extra = {}) => gateHome({ landing: { status }, catalogue: {}, ...extra }, '<article>Прежнее лобби</article>');

test('the paused network entry has no destination throughout the solo menu', () => {
  const empty = { save: { summary: null, history: [] } };
  for (const html of [home('not_started'), home('in_progress'), home('completed'), home('skipped'),
      soloMenu('', null, empty), soloMenu('sagas', null, empty)]) {
    assert.match(html, /<button [^>]*disabled [^>]*aria-label="Сетевая игра"/);
    assert.doesNotMatch(html, /href="#worlds\//);
    assert.match(html, /href="#solo"/);
  }
  assert.match(home('not_started'), /Начать обучение/);
  assert.match(home('in_progress'), /Прежнее лобби/);
  for (const status of ['completed', 'skipped'])
    assert.match(home(status), /class="button primary gate-start" href="#solo"/);
});

test('a solo save takes precedence without deleting or disabling access to existing shared saves', () => {
  const catalogue = { resume: { player: { name: 'Север' } } };
  const summary = { name: 'Хедебю', year: 1, turn: 1, bill: { remaining: '0' } };
  const html = home('completed', { catalogue, save: { summary } });
  assert.match(html, /Хедебю/);
  assert.match(html, /class="button primary gate-start" href="\/kingdom\?solo=1"/);
  assert.match(home('completed', { catalogue }), /Прежнее лобби/);
});
