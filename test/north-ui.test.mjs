import test from 'node:test';
import assert from 'node:assert/strict';
import * as ui from '../public/north-ui.mjs';
import { kingdomMapHint } from '../public/kingdom-hints.mjs';
import { renderHome } from '../public/lobby-home.mjs';

const icon = value => value;
const now = 1_800_000_000_000;
const k = 2049;
function snapshot() {
  const action = { id: 'gift', group: 'trade', primary: true, label: 'Дать лес', cost: '30 древесины',
    effect: 'Возврат долга', risk: 'Запас уменьшится', deadline: now + 8000, command: { action: 'north', key: 'secret-key', token: 'secret-token' } };
  const contact = { id: 'farm', kind: 'farm', name: 'Дом <встречи>', k, status: 'Мир', hasAgreement: true,
    ruler: 'Сигрид', log: ['Амбар достроен'], trust: 45, relation: -5, tension: 10, deterrence: 31, actions: [action] };
  return { contacts: [contact], sites: [{ k, owner: contact.id, name: 'Поселение', kind: 'town' }],
    events: [{ id: 'meeting', clan: contact.id, title: 'Встреча', deadline: now + 5000,
      consequence: 'Уйдут', actions: [action], urgent: true }] };
}

test('map and diplomacy use the same filtered crest, four scores and six action groups', () => {
  const n = snapshot();
  const page = ui.linkedPage(n, 'farm', k);
  assert.equal(page.type, 'clan');
  const card = ui.siteCard(n, n.sites[0], icon, now);
  const workspace = ui.workspace(n, page, null, icon, now);
  for (const html of [card, workspace]) {
    assert.match(html, /Дом &lt;встречи&gt;/);
    assert.match(html, /Земледельцы · ИИ/);
    assert.equal(html.match(/<meter /g).length, 4);
    assert.equal(html.match(/data-group=/g).length, 6);
    assert.doesNotMatch(html, /secret-|<встречи>/);
  }
  assert.match(ui.directory(n, 'agreements', now), /Дом/);
  assert.doesNotMatch(ui.directory(n, 'wars', now), /Дом/);
  assert.match(workspace, /Амбар достроен/);
  assert.equal(ui.linkedPage(n, 'missing', k), undefined);
});

test('confirmation binds the server command, terms, deadline and current ownership to the selection', () => {
  const n = snapshot();
  const page = ui.linkedPage(n, 'meeting', k);
  const preview = ui.review(n, page, 'gift');
  const initial = ui.workspace(n, page, null, icon, now);
  assert.doesNotMatch(initial, /data-north="confirm"/);
  assert.match(initial, /Без ответа · Уйдут/);
  const confirmed = ui.workspace(n, page, preview, icon, now);
  assert.match(confirmed, /data-north="confirm"/);
  assert.match(confirmed, /30 древесины/);
  assert.doesNotMatch(confirmed, /secret-/);
  assert.deepEqual(ui.reviewedAction(n, page, preview, now), n.events[0].actions[0]);
  assert.equal(ui.reviewedAction(n, page, preview, now + 5000), undefined);
  for (const edit of [e => e.actions[0].command.token = 'new', e => e.actions[0].cost = '45',
    e => e.actions[0].disabled = 'Позже', e => e.owner = 'other', e => e.deadline++,
    e => e.actions[0].command.action = 'attack', e => e.actions = []]) {
    const changed = snapshot();
    edit(changed.events[0]);
    assert.equal(ui.reviewedAction(changed, page, preview, now), undefined);
    assert.doesNotMatch(ui.workspace(changed, page, preview, icon, now), /data-north="confirm"/);
  }
  assert.equal(ui.urgentEvent(n, now + 5000), undefined);
  assert.equal(ui.journal(n, now + 5000), '');
});

test('site actions work without contacts, disabled explanations and offline policy are visible', () => {
  const n = snapshot();
  const blocked = { ...n.events[0].actions[0], disabled: 'Нужно 30 серебра. Проверьте доходы.' };
  n.sites = [{ k, kind: 'barrow', name: 'Курган', actions: [blocked] }];
  const page = ui.linkedPage(n, String(k), k);
  assert.equal(page.type, 'site');
  assert.match(ui.workspace(n, page, null, icon, now), /Проверьте доходы/);
  assert.equal(ui.reviewedAction(n, page, ui.review(n, page, 'gift'), now), undefined);
  n.policies = [{ id: 'shelter', label: 'Укрытие' }];
  n.policy = 'shelter';
  assert.match(ui.directory(n, 'neighbors', now), /Укрытие/);
  assert.match(ui.workspace(n, { type: 'policy' }, null, icon, now), /Выбрано/);
});

test('fog hides northern locations and live descriptions outside the player’s sight', () => {
  const data = new Map([[k, { north: { name: 'Курган', detail: 'Скрытый приз' } }]]);
  const context = { chart: { data }, world: { cities: {}, companies: {}, outposts: {} }, terrainAt: () => ({}) };
  const hover = () => Object.values(kingdomMapHint(k, {}, context)).join(' ');
  assert.doesNotMatch(hover(), /Курган|Скрытый приз/);
  Object.assign(data.get(k), { v: true, rememberedOnly: true });
  assert.doesNotMatch(hover(), /Скрытый приз/);
  data.get(k).rememberedOnly = false;
  assert.match(hover(), /Скрытый приз/);
});

test('lobby keeps one main action, filters expired threats and opens the right actor or event', () => {
  const threat = { id: 'raid/1', title: 'Набег', body: 'Остался час', k, deadline: now + 60_000 };
  const player = { recent: [1], newEvents: 1, events: [{ id: 1, text: 'Обмен', north: 'farm', k: 777, canLocate: false }],
    freeUnits: [], freeQueues: [], orders: [], north: { contacts: 1, crowns: 1,
      urgent: [threat, threat, { ...threat, id: 'gone', deadline: now }] } };
  const resume = { id: 'm', engine: 'kingdom', season: 1, title: 'Север', start: now, end: now + 86400000,
    day: 1, totalDays: 30, speed: 1, play: '/kingdom?world=m', player };
  const html = renderHome('', { catalogue: { resume, now } }, { realmNav: [] });
  assert.equal(html.match(/button primary/g).length, 1);
  assert.equal(html.match(/north=raid%2F1&amp;tile=2049/g).length, 1);
  assert.match(html, /north=farm/);
  assert.doesNotMatch(html, /gone|tile=777/);
});


test('conflict target is separate from the village and an answered assembly no longer warns about inaction', () => {
  const n = snapshot();
  const c = n.contacts[0];
  Object.assign(c, { goalK: k + 1, atWar: true, score: '65 · бой 20, удержание 35, блокада 10' });
  assert.match(ui.directory(n, 'wars', now), /Дом/);
  const html = ui.workspace(n, ui.linkedPage(n, c.id), null, icon, now);
  assert.match(html, /data-ref="2050" [^>]*>К цели/);
  assert.match(html, /data-ref="2049" [^>]*>На карте/);
  assert.match(html, /65 · бой 20/);
  const e = n.events[0];
  Object.assign(e, { actions: [], urgent: false, body: 'Ваше решение · Посредничество' });
  const result = ui.workspace(n, ui.linkedPage(n, e.id), null, icon, now);
  assert.match(result, /Ваше решение · Посредничество/);
  assert.doesNotMatch(result, /Без ответа|Подтвердить/);
});

test('short deadlines distinguish minutes from seconds and never go negative', () => {
  for (const [ms, label] of [[-1, '0 с'], [100, '1 с'], [41000, '41 с'], [61000, '1 мин 1 с'],
    [3599000, '59 мин 59 с'], [3600000, '1 ч 0 мин']]) assert.equal(ui.countdown(ms), label);
  assert.match(ui.journal(snapshot(), now), /data-north-clock/);
});

test('a distant contact stays in the directory, requests details only while open, and has no stale commands', () => {
  const n = snapshot();
  const c = n.contacts[0];
  const page = { type: 'clan', id: c.id, group: 'trade' };
  const reviewed = ui.review(n, page, 'gift');
  assert.equal(ui.focusedContact(n, page), undefined);
  c.compact = true;
  assert.equal(ui.focusedContact(n), undefined);
  assert.equal(ui.focusedContact(n, page), c.id);
  assert.equal(ui.focusedContact(n, null, n.sites[0]), c.id);
  assert.match(ui.directory(n, 'neighbors', now), /Дом/);
  assert.equal(ui.reviewedAction(n, page, reviewed, now), undefined);
  const loading = ui.workspace(n, page, reviewed, icon, now);
  assert.match(loading, /Загружаем/);
  assert.doesNotMatch(loading, /Подтвердить|Проверить условия/);
  assert.match(ui.workspace(n, page, null, icon, now, true), /data-north="retry"/);
  assert.match(ui.siteCard(n, n.sites[0], icon, now), /Загружаем/);
  c.compact = false;
  n.focus = c.id;
  assert.equal(ui.focusedContact(n, page), c.id);
  assert.match(ui.workspace(n, page, null, icon, now), /Проверить условия/);
  assert.equal(ui.focusedContact(n, { type: 'policy' }), undefined);
});
