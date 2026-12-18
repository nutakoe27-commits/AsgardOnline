// Public, server-filtered view only. Keep both previews and commands out of history and HTML.
import { houseInfo } from './north-map.mjs';
import { esc } from './league-council.mjs';

const groups = {
  trade: ['Торговля', 'silver', 'Обменяться запасами напрямую с этим кланом'],
  pacts: ['Договоры', 'diplomacy', 'Узнать условия соглашений и срок их действия'],
  tasks: ['Поручения', 'bell', 'Посмотреть просьбы, сроки и награды'],
  talk: ['Переговоры', 'kingdom', 'Выбрать ответ или обсудить разногласия'],
  intel: ['Сведения', 'knowledge', 'Узнать об интересах клана и прошлых встречах'],
  war: ['Военные действия', 'army', 'Проверить претензии, цели конфликта и условия мира'],
};
function crest(c) {
  const [, fill, symbol] = houseInfo(c);
  return `<svg class="north-crest" aria-hidden="true" viewBox="0 0 40 46">
    <path d="M1 1H39V24Q39 35 20 45Q1 35 1 24Z" fill="${fill}" stroke="#142f3c"/>
    <path d="M4 4H36V24Q36 34 20 41Q4 34 4 24Z" stroke="#d7bb79" fill="none"/>
    <path d="${symbol}" stroke="#fae2a8" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" fill="none"/></svg>`;
}

const button = (action, ref, text, attrs = '') =>
  `<button type="button" data-north="${action}" data-ref="${esc(ref)}" ${attrs}>${text}</button>`;
const words = value => Array.isArray(value) ? value.join(', ') : value;
const fact = (name, value) => value != null && words(value) !== '' ?
  `<div><dt>${name}</dt><dd>${esc(words(value))}</dd></div>` : '';
const tileLink = (k, label = 'На карте') => Number.isInteger(k) ? button('tile', k, label) : '';
export function countdown(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return `${Math.floor(minutes / 60)} ч ${minutes % 60} мин`;
  return minutes ? `${minutes} мин ${seconds % 60} с` : `${seconds} с`;
}
const timer = time => Number.isFinite(time) ? `<time data-north-clock data-eta="${time}"></time>` : '';
const deadline = time => Number.isFinite(time) ?
  `<span class="north-time">Осталось ${timer(time)} · до ${new Date(time).toLocaleString('ru-RU', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })}</span>` : '';
const byId = (list, id) => list?.find(item => String(item.id) === String(id));
const active = (event, now) => !event.deadline || now < event.deadline;
const isOpen = (event, now) => active(event, now) && (event.urgent || event.actions?.length);
export const urgentEvent = (north, now) => north?.events?.find(e => e.urgent && active(e, now));
export function linkedPage(north, id, tile) {
  if (!north || !id) return;
  if (byId(north.events, id)) return { type: 'event', id };
  if (byId(north.contacts, id)) return { type: 'clan', id };
  if (north.sites?.some(s => s.k === tile && String(s.id ?? s.k) === id)) return { type: 'site', id: tile };
}
// Request details only for the open contact. Keep it pinned over viewport changes
// while viewing the same profile to avoid oscillating between summary and detail.
export function focusedContact(north, page, site) {
  const id = page?.type === 'clan' ? page.id : site?.kind === 'town' ? site.owner : null;
  if (!north || !id) return;
  const c = byId(north.contacts, id);
  if (c && (c.compact || c.id === north.focus)) return c.id;
}
function loadingContact(c, failed) {
  return failed ? '<p role="alert">Не удалось загрузить условия. Проверьте соединение.</p>' +
    button('retry', c.id, 'Повторить') : '<p role="status">Загружаем условия клана…</p>';
}
function context(north, page) {
  const { type, id, group } = page;
  if (type === 'policy') return { actions: north.policies, label: north.solo?'Ответ на набег без приказа':'В ваше отсутствие' };
  const entry = type === 'clan' ? byId(north.contacts, id) : type === 'event' ? byId(north.events, id) :
    north.sites?.find(s => s.k === Number(id));
  if (!entry) return {};
  const actions = (entry.compact ? [] : entry.actions ?? []).filter(a => type !== 'clan' || a.group === group);
  return { entry, actions, label: entry.title ?? entry.name };
}

function signature(action, entry) {
  return JSON.stringify([action, entry?.deadline, entry?.owner, entry?.consequence]);
}
export function review(north, page, id) {
  const { actions, entry } = context(north, page);
  const a = byId(actions, id);
  return a && { id, signature: signature(a, entry) };
}
export function reviewedAction(north, page, preview, now) {
  if (!north || !page || !preview) return;
  const { actions, entry } = context(north, page);
  const a = byId(actions, preview.id);
  if (!a || a.disabled || a.command?.action !== 'north' || !active(a, now) || (entry && !active(entry, now)) ||
    signature(a, entry) !== preview.signature) return;
  return a;
}

function heading(c) {
  return `<header class="north-head">${crest(c)}<div>
    <p>${esc(c.kindLabel ?? houseInfo(c)[0])} · ИИ</p><h2>${esc(c.name)}</h2>
    <p>${esc([c.ruler, c.personality].filter(Boolean).join(' · '))}</p></div></header>`;
}
function gauges(c) {
  const names = { relation: 'Отношение', trust: 'Доверие', tension: 'Напряжение', deterrence: 'Сдерживание' };
  return '<dl class="north-gauges">' + Object.entries(names).map(([field, label]) => {
    const min = field === 'relation' ? -100 : 0;
    const value = c[field];
    const signed = min && value > 0 ? '+' + value : value;
    return Number.isFinite(value) ? `<div><dt>${label}</dt><dd>${signed}
      <meter min="${min}" max="100" value="${value}" aria-label="${label}" class="${field}"></meter></dd></div>` : '';
  }).join('') + '</dl>';
}
function brief(c) {
  return `${heading(c)}${gauges(c)}
    ${c.reason ? `<p>${esc(c.reason)}</p>` : ''}
    <dl class="north-facts">${fact('Предлагает', c.offers)}${fact('Ищет', c.seeks)}
      ${fact('Защищает', c.defends)}${fact('Приоритет', c.priority)}${fact('Статус', c.status)}${fact('Счёт войны', c.score)}</dl>`;
}
function menu(c, icon, current) {
  const primary = c.actions?.find(a => a.primary && !a.disabled)?.group;
  return `<nav class="north-menu" aria-label="Отношения с кланом">` +
    Object.entries(groups).map(([group, [label, art, hint]]) => button('clan', c.id,
      `<i class="${icon(art)}" aria-hidden="true"></i>${label}`,
      `data-group="${group}" data-help="${hint}" aria-pressed="${group === current}"
       class="${primary === group && !current ? 'primary' : ''}"`)).join('') + '</nav>';
}
const eventTime = e => e.refresh ? '<span class="north-time">Условия обновятся через '+timer(e.deadline)+'</span>' : deadline(e.deadline);
function invitation(e) {
  return button('event', e.id, `<strong>${esc(e.title)}</strong>${eventTime(e)}`,
    `class="north-invite${e.urgent ? ' north-urgent' : ''}"`);
}
function invites(events, now) {
  const queue = events?.filter(e => isOpen(e, now)) ?? [];
  if (!queue.length) return '';
  return `<section class="north-list" aria-label="Предложения и события">${queue.map(invitation).join('')}</section>`;
}
export function journal(north, now) {
  return (north?.events ?? []).filter(e => active(e, now)).map(e =>
    `<li class="north">${invitation(e)}</li>`).join('');
}
export function siteCard(north, site, icon, now, failed) {
  if (!site) return '';
  const c = byId(north.contacts, site.owner);
  const events = (north.events ?? []).filter(e => e.k === site.k || (c && site.kind === 'town' && e.clan === c.id));
  const town = c && site.kind === 'town';
  return `<section class="north north-site">
    ${town ? brief(c) : `<h2>${esc(site.name)}</h2>`}
    ${site.detail && (!town || site.visible === false) ? `<p>${esc(site.detail)}</p>` : ''}
    ${site.contested ? '<p class="north-block">Спорная земля. Проверьте претензии соседей перед решением.</p>' : ''}
    ${invites(events, now)}
    ${site.actions?.length ? button('site', site.k, 'Действия на гексе', 'class="primary"') : ''}
    ${town ? c.compact ? loadingContact(c, failed) : menu(c, icon) : c ? button('clan', c.id, 'Клан · ' + esc(c.name)) : ''}</section>`;
}
export function directory(north, tab, now) {
  if (!north) return '';
  const { contacts = [], policies = [], policy, events = [] } = north;
  const neighbors = tab === 'neighbors';
  const notice = tab === 'offers' || neighbors ? invites(events, now) : '';
  const activePolicy = byId(policies, policy);
  const protection = neighbors && north.protectionUntil > now ?
    `<p>Защита от первого набега ИИ · ${timer(north.protectionUntil)}.${north.solo?'':' Отдельно от защиты от игроков.'}</p>` : '';
  const settings = neighbors && policies.length ?
    button('policy', '', (north.solo?'Ответ на набег без приказа · ':'В ваше отсутствие · ') + esc(activePolicy?.label ?? 'Выбрать правило')) : '';
  const list = contacts.filter(c => neighbors || (tab === 'agreements' && c.hasAgreement) ||
    (tab === 'wars' && c.atWar));
  const html = list.map(c => button('clan', c.id, `${crest(c)}<span><strong>${esc(c.name)}</strong>
    <small>${esc(c.kindLabel ?? houseInfo(c)[0])} · ИИ · Отношение ${esc(c.relation)}</small>
    <small>${esc(c.status)}</small></span><b aria-hidden="true">›</b>`, 'class="north-row"')).join('');
  return protection || settings || notice || html ? `<section class="north north-directory">
    ${settings ? `<div class="north-bar"><h2>Дела Севера</h2>${settings}</div>` : ''}${protection}${notice}
    ${html ? `<div class="north-list">${html}</div>` : ''}</section>` : '';
}

function actionFacts(a, parentDeadline) {
  return `${a.detail ? `<p>${esc(a.detail)}</p>` : ''}<dl class="north-facts">
    ${fact('Цена', a.cost)}${fact('Результат', a.effect)}${fact('Риск', a.risk)}
    ${fact('Обязательства', a.terms)}</dl>${parentDeadline === a.deadline ? '' : eventTime(a)}`;
}

function choices(actions, north, now, policy, parentDeadline) {
  return actions.map(a => {
    const current = policy && a.id === north.policy;
    const block = current ? 'Выбрано' : !active(a, now) ? 'Срок истёк' : a.disabled;
    return `<article class="north-choice"><h3>${esc(a.label)}</h3>
      ${actionFacts(a, parentDeadline)}
      ${block ? `<p class="north-block">${esc(block)}</p>` : ''}
      ${a.command ? button('review', a.id, 'Проверить условия', `aria-label="Проверить условия · ${esc(a.label)}"
        ${block ? `disabled data-help="${esc(block)}"` : ''} class="${a.primary ? 'primary' : ''}"`) : ''}</article>`;
  }).join('');
}
function history(c) {
  const log = (c.log ?? []).map(item => `<li>${esc(item)}</li>`).join('');
  return `<section class="north-history"><h3>История отношений</h3>${log ? `<ul>${log}</ul>` :
    '<p>Здесь появятся последствия сделок, обещаний и споров с этим кланом.</p>'}
    <p>Отношение к вам меняется от −100 до +100. Остальные оценки — от 0 до 100.
      Доверие помогает заключать договоры. Напряжение повышает риск спора, сдерживание снижает риск нападения.
      Даже при вражде война не начинается автоматически.</p></section>`;
}
const goBack = label => button('back', '', '‹ ' + label);
function message(e) {
  return `<h2>${esc(e.title)}</h2>${eventTime(e)}
    <p>${esc(e.body)}</p>${e.actions?.length && e.consequence ? `<p class="north-block">Без ответа · ${esc(e.consequence)}</p>` : ''}`;
}
export function workspace(north, page, preview, icon, now, failed) {
  const { entry, actions, label } = context(north, page);
  const { type, group } = page;
  const policy = type === 'policy';
  const clan = type === 'clan';
  const contact = clan ? entry : byId(north.contacts, entry?.clan ?? entry?.owner);
  const back = goBack(preview ? 'К вариантам' : 'К списку');
  const target = clan && entry?.goalK !== entry?.k ? tileLink(entry?.goalK, 'К цели') : '';
  const top = `<div class="north-bar">${back}${!preview ? target + tileLink(entry?.k) : ''}</div>`;
  const wrap = html => `<section class="north north-workspace">${top}${html}</section>`;
  if (!actions || (entry && !active(entry, now)))
    return wrap('<p role="status">Предложение или объект больше недоступны. Проверьте текущие события в журнале.</p>');
  if (clan && entry.compact)
    return wrap(`<article class="north-profile">${brief(entry)}${loadingContact(entry, failed)}</article>`);
  if (preview) {
    const a = reviewedAction(north, page, preview, now);
    if (!a) return wrap('<p role="alert">Условия изменились. Вернитесь к вариантам и проверьте новую цену и срок.</p>');
    const until = Math.min(a.deadline ?? Infinity, entry?.deadline ?? Infinity);
    return wrap(`<article class="north-check"><p>${esc(label)} · Подтверждение</p><h2>${esc(a.label)}</h2>
      ${actionFacts(a)}${!a.deadline ? deadline(entry?.deadline) : ''}
      ${button('confirm', a.id, 'Подтвердить · ' + esc(a.label), `class="primary"
        ${Number.isFinite(until) ? `data-until="${until}"` : ''}`)}</article>`);
  }
  const options = choices(actions, north, now, policy, type === 'event' ? entry.deadline : undefined);
  if (clan) {
    const events = (north.events ?? []).filter(e => e.clan === contact.id);
    const groupTitle = Object.hasOwn(groups, group) ? groups[group][0] : 'Дела клана';
    const intro = (entry.agreement ? '<p>Договор '+esc(entry.agreement.id)+' · ход '+entry.agreement.due+' · резерв '+entry.agreement.reserve+'</p>' : '') + (!group ? invites(events, now) : '');
    const info = !group || group === 'intel' ? history(contact) : '';
    const empty = options || info ? '' : '<p>Доступных действий пока нет. Проверьте предложения клана в разделе «Соседи».</p>';
    return wrap(`<div class="north-spread"><article class="north-profile">${brief(contact)}${menu(contact, icon, group)}</article>
      <section class="north-choices" tabindex="-1"><h2>${groupTitle}</h2>${intro}${options}${info}${empty}</section></div>`);
  }
  const intro = policy && north.solo ? '<h2>Ответ на набег без приказа</h2><p>Если не отдать приказ до срока ультиматума, сработает выбранное правило.</p>' : policy ? '<h2>В ваше отсутствие</h2><p>Выберите, как действовать, пока вы не в игре.</p>' :
    type === 'event' ? message(entry) : `<h2>${esc(entry.name)}</h2><p>${esc(entry.detail)}</p>`;
  return wrap(`<div class="north-spread"><article class="north-profile">
    ${contact ? heading(contact) : ''}${intro}
    ${contact ? button('clan', contact.id, 'Клан · ' + esc(contact.name)) : ''}</article>
    ${options ? `<section class="north-choices"><h2>${policy ? 'Правила' : 'Варианты'}</h2>${options}</section>` : ''}
    </div>`);
}

export function ratings(data) {
  const labels = data.solo ? {mixed:'Кланы саги'} : { human: 'Игроки', mixed: 'Все кланы', pve: 'Дела Севера' };
  return '<section class="north north-ratings">' + Object.entries(labels).map(([key, title]) =>
    `<article><h2>${title}</h2><ol>${(data[key] ?? []).map(row =>
      `<li class="${row.self ? 'north-self' : ''}"><span>${row.rank ? esc(row.rank) + '. ' : ''}${esc(row.name)}${row.npc ? ' · ИИ' : row.self ? ' · Вы' : ''}</span>
        <b>${esc(row.score)}</b></li>`).join('') || '<li>Пока нет результатов</li>'}</ol></article>`
  ).join('') + '</section>';
}
export function decisions(north, now, item) {
  return (north?.events ?? []).filter(e => isOpen(e, now))
    .filter(e=>!e.refresh).map(e => item(e.title, eventTime(e), button('event', e.id, 'Открыть')));
}
