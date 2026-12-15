import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderHome, recommendation, eventPriority } from '../public/lobby-home.mjs';

import { remaining } from '../public/live-lobby-view.mjs';
import { matchReturn } from '../public/live-lobby-friends.mjs';

test('Login only returns to the matching invitation or room', () => {
  const invite = '0123456789abcdef'.repeat(2);
  const room = '28c03280-28a8-457b-8aae-770b20897a88';
  const after = data => matchReturn({id:'account', tab:'login', query:new URLSearchParams(data)});
  assert.equal(after({invite}).target, 'friends/invite?invite=' + invite);
  assert.equal(after({room}).target, 'friends/room-' + room);
  assert.deepEqual(after({invite:'https://example.org/', room:'../admin'}), {suffix:''});
});
test('Lobby countdown uses the same seconds as the city', () => {
  assert.equal(remaining(7_200_000 - 800), '2 ч. 0 мин.');
  assert.equal(remaining(7_200_000 - 1000), '1 ч. 59 мин.');
});

const world = { id: 'm', engine: 'kingdom', title: 'Мидгард', mode: 'classic', play: '/kingdom?world=m',
  accessible: true, day: 2, totalDays: 30, entry: { eligible: true, day: 2, totalDays: 30 }, start: 5, end: 100, limit: 50, count: 40 };
const data = { worlds: [world], now: 10, upcoming: [] };
const home = (catalogue, status = 'not_started') => renderHome('', { catalogue },
  { realmNav: [], landing: { status, step: 3, done: [1,2] } });
test('New, interrupted, skipped and completed courses all have one primary route', () => {
  for (const [status, label] of [['not_started','Начать обучение'],['in_progress','Продолжить обучение'],
    ['skipped','Выбрать мир'],['completed','Выбрать мир']]) {
    const html = home(data, status);
    assert.equal(html.match(/button primary/g).length, 1);
    assert.ok(html.includes('>' + label + '</a>'));
  }
  assert.match(home(data,'in_progress'), /Добыча железа/);
  assert.match(home(data,'in_progress'), /restart=1/);
  assert.doesNotMatch(home(data), /Продолжить игру|Место в рейтинге/);
});
test('Recommend only a currently open world with capacity, or its nearest bookable successor', () => {
  const full = { ...world, count: 50 };
  const closed = [{ reservedFull:true },{ entry:{eligible:false} },{ mode:'private' },{ admissions:false },
    { finished:true },{ engine:'league' },{ start:12 },{ end:9 }].map(patch => ({...world,...patch}));
  const second = { ...world, id:'s', entry:undefined, speed:2 };
  assert.equal(recommendation({...data, worlds:[full,...closed,second]}).world, second);
  assert.equal(recommendation({...data, worlds:[full,...closed]}).world, undefined);
  const later = { ...world, start:120 };
  const first = { ...world, start:102 };
  assert.equal(recommendation({...data, worlds:closed, upcoming:[later,first]}).world, first);
  assert.match(home({...data, worlds:[], upcoming:[later]}, 'skipped'), /Предварительная запись/);
  assert.match(home({...data, worlds:[], upcoming:[]}, 'completed'), /Сейчас нет миров/);
});
test('An active world takes precedence. Only fresh, visible locations are linked, and the most urgent three win', () => {
  const events = ['diplomacy','battle','progress','completion','war'].map((kind,id) =>
    ({kind, id, text:'event-' + id, k:50+id, canLocate:id === 1}));
  const player = {name:'Дом <князя>',freeUnits:[{id:'scout/1'}],freeQueues:[{k:8}],orders:[],events,recent:[0,1,2,3],newEvents:4};
  const html = home({...data, resume:{...world, player}, lastSaga:{}}, 'in_progress');
  assert.match(html, /Продолжить игру/);
  assert.match(html, /Дом &lt;князя&gt;/);
  assert.match(html, /tile=51/);
  assert.doesNotMatch(html, /tile=5[0234]|event-[04]|Продолжить обучение/);
  assert.match(html, /unit=scout%2F1/);
  assert.match(html, /city=8&amp;tab=construction/);
  assert.ok(html.indexOf('event-3') < html.indexOf('event-2'));
  assert.ok(eventPriority({kind:'supply',text:'Запасы пополнены'}) > eventPriority({kind:'supply',text:'Дефицит'}));
});
test('Busy queues link to the right world, recruitment list and city tab', () => {
  const levy = { city:12, name:'Столица', tab:'army', label:'Ополчение', eta:55 };
  const barn = { city:19, name:'Гавань', tab:'construction', label:'Амбар', eta:35 };
  const render = (orders, freeQueues = []) => home({...data, resume:{...world, player:{freeUnits:[], freeQueues, orders}}});
  const onlyLevy = render([levy]);
  assert.match(onlyLevy, /Свободные очереди<strong>0<\/strong>/);
  assert.match(onlyLevy, /href="#armies\/mobilization\?world=m">Набор дружин<\/a>/);
  assert.match(onlyLevy, /href="\/kingdom\?world=m&amp;city=12&amp;tab=army"/);
  assert.doesNotMatch(onlyLevy, /Все очереди/);
  const mixed = render([levy, barn], [{k:14}]);
  assert.match(mixed, /Свободные очереди<strong>1<\/strong>/);
  assert.match(mixed, /city=14&amp;tab=construction/);
  assert.match(mixed, /href="#realm\/construction\?world=m">Строительство<\/a>/);
  assert.match(mixed, /href="#armies\/mobilization\?world=m">Набор дружин<\/a>/);
  assert.match(mixed, /city=19&amp;tab=construction/);
  assert.match(mixed, /city=12&amp;tab=army/);
});
test('A real archived saga offers a history and the next season even for old accounts', () => {
  const html = home({...data,lastSaga:{ worldName:'Рубеж', world:'north',season:7,place:2,awards:[{title:'Победитель',score:40}] }});
  assert.match(html, /Ваша сага завершена/);
  assert.match(html, /Победитель/);
  assert.match(html, /sagaWorld=north&amp;sagaSeason=7/);
  assert.match(html, /Выбрать следующий мир/);
});
