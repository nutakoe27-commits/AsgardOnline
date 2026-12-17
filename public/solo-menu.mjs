import {esc} from './live-lobby-view.mjs';
import {sign} from './lobby-ink.mjs';

const game='/kingdom?solo=1';
const dative={freyr:'Фрейру',odin:'Одину',freyja:'Фрейе',njord:'Ньёрду',thor:'Тору',loki:'Локи'};
const menu=[
  ['continue','Главная','house'], ['solo','Одиночная игра','map'], [null,'Сетевая игра','realm'],
  ['book/lessons','Тренировка','army'], ['solo/sagas','Саги','book'], ['settings','Настройки','settings']
];
const links=[
  ['kingdom','Королевство','house'],['army','Армии','army'],['commerce&tab=market','Торговля','coin'],
  ['development','Знания','wisdom'],['pantheon','Пантеон','gods']
];
const done = s=>s.phase==='lost'||s.phase==='won';
const dateLabel=s=>['Весна','Лето','Осень','Зима'][Math.floor(Math.max(s.turn-1,0)/3)];
const plural = new Intl.PluralRules('ru');
function obligation(s){
  if(done(s))return s.phase==='won'?'Победа · Рагнарёк пережит':'Сага завершена';
  if(s.phase==='milestone')return 'Рагнарёк пережит · Решить судьбу саги';
  if(s.phase==='last')return 'Последний срок · Решить судьбу клана';
  if(s.phase==='due')return 'Время расчёта · '+s.bill.god;
  if(s.bill.remaining==='0')return 'Годовая дань внесена';
  const n=s.remainingTurns;
  const note=s.phase==='rescue'?'Спасение клана':s.phase==='deferred'?'Отсрочка':'До дани '+(dative[s.bill.deity]||s.bill.god);
  return note+' — '+n+' '+({one:'ход',few:'хода',many:'ходов'}[plural.select(n)]);
}
function frame(active,body) {
  return `<div class="north-gate"><nav class="north-rail" aria-label="Главное меню">
    ${menu.map(([id,name,icon])=>id
      ? `<a href="#${id}"${active===id?' aria-current="page"':''}>${sign(icon)}<span>${name}</span></a>`
      : `<button type="button" disabled aria-label="${name}" aria-describedby="network-status">${sign(icon)}<span>${name}<small id="network-status">На паузе</small></span></button>`
    ).join('')}
    </nav><div class="gate-body">${body}</div></div>`;
}
const landscape=`<div class="gate-land" aria-hidden="true">
  <svg viewBox="0 0 340 188" aria-hidden="true">
    <path fill="#bdc8b7" d="M0 144 55 112 95 84 119 93 232 19 291 58 303 54 340 81V185H0Z"/>
    <path fill="#fdf5e6" d="M142 84 232 19 288 57 253 45 230 34 250 57 217 43 197 63 199 53Z"/>
    <path fill="#98aea0" d="M86 134 183 87 170 101 219 82 265 99 317 78 340 91V187H78Z"/>
    <path fill="#faf3e4" d="m230 59 32 18 29-19 37 26-31-12 8 10-19-9-11 11Z"/>
  </svg><img src="/art/lobby-hills.svg" alt=""><img src="/art/lobby-hall.svg" alt=""></div>`;
const title=(line,name)=>`<p class="kicker">${line}</p><h1 id="page-title" class="${name.length>16?'long-name':''}" tabindex="-1">${esc(name)}</h1>`;
function current(s,solo=false){
  const out=done(s);
  return `<section class="gate-hero">
    <div>${title(solo?'Одиночная игра':'Последняя игра',s.name)}
      <p class="gate-season">Мидгард &nbsp;·&nbsp; Год ${s.year} &nbsp;·&nbsp; ${dateLabel(s)}${s.turn>=10?sign('winter'):''}</p>
      <a class="button primary gate-start" href="${game}">${sign(out?'book':'play')}${out?'Открыть сагу':'Продолжить игру'}</a>
      <a class="gate-bill" href="${game}&amp;pane=pantheon&amp;tab=tribute">${sign('tribute')}${esc(obligation(s))}</a>
    </div>${landscape}
  </section>
  <dl class="gate-counts">${[['house','Поселения',s.settlements],['realm','Дружины',s.companies],['people','Жители',s.population]].map(
    ([icon,label,n])=>`<div><dt>${sign(icon)}${label}</dt><dd>${n}</dd></div>`).join('')}</dl>
  ${solo?'':out?'<a class="button" href="#solo">Новая партия</a>':`<section class="gate-links"><h2>${sign('crown')}Управление королевством</h2>
  <div>${links.map(([pane,label,icon])=>`<a href="${game}&amp;pane=${esc(pane)}">${sign(icon)}${label}${sign('chevron')}</a>`).join('')}</div></section>`}`;
}

export function gateHome(context,original) {
  const save=context.save?.summary;
  if(save)return frame('continue',current(save));
  if(context.catalogue.resume?.player || context.catalogue.lastSaga)return original +
    '<div class="network-modes"><a href="#solo">'+sign('map')+'Одиночная игра</a><a href="#solo/sagas">'+sign('book')+'Саги</a></div>';
  if(context.landing.status==='in_progress')return frame('continue',original);
  if(context.landing.status!=='not_started'||context.landing.legacy){
    const finished=context.landing.status==='completed';
    return frame('continue',`<section class="gate-hero gate-welcome">
      <div>${title('Одиночная игра','Дань богам')}
        <p>Основывайте поселения, отправляйте разведчиков и готовьте дань к каждой зиме. Время идёт только по вашему приказу.</p>
        <a class="button primary gate-start" href="#solo">${sign('play')}К одиночной игре</a>
        <a class="gate-bill" href="/kingdom?course=landing${finished?'&amp;restart=1':''}">${sign('book')}${finished?'Повторить обучение':'К обучению'}</a>
      </div>${landscape}</section>`);
  }
  return frame('continue',`<section class="gate-hero gate-welcome">
    <div>${title('Асгард Онлайн','Первая высадка')}
      <p>Основывайте поселения, открывайте земли и ведите свой клан через северные зимы.</p>
      <a class="button primary gate-start" href="/kingdom?course=landing">${sign('play')}Начать обучение</a>
      <p class="gate-hint">Около 5 минут · Без регистрации</p>
    </div>${landscape}</section>
    <section class="gate-links"><h2>${sign('map')}Выберите свой путь</h2>
      <div class="gate-modes byways"><a href="#solo">${sign('house')}Дань богам · Одиночная игра${sign('chevron')}</a>
        <button type="button" data-skip-course>Пропустить обучение</button></div></section>`);
}

function newGame(save) {
  return `<form class="gate-new" data-solo-new>
    <h2>Новая партия</h2>
    <p>Каждая зима заканчивается сбором дани. В году 12 ходов. Время идёт только по вашему приказу.</p>
    <div class="gate-fields"><label>Название столицы<input name="name" maxlength="40" value="Храфнхейм" required></label>
      <label>Ключ карты<input name="seed" type="number" min="1" max="2147483647" placeholder="Случайный" inputmode="numeric"></label></div>
    <button class="button ${save?'':'primary'}" type="submit">${sign('flag')}Начать новую партию</button>
    <p class="gate-hint">Одно сохранение для этого браузера. Чтобы вернуться, сохраните файлы cookie.${save?' Перед заменой потребуется подтверждение.':''}</p>
  </form>`;
}
export function soloMenu(tab,_data,ctx) {
  const {summary:s,history}=ctx.save;
  if(tab==='sagas')return frame('solo/sagas',`<section class="gate-history">${title('Одиночная игра','Саги')}
    ${history.length?history.map(r=>`<article><h2>${esc(r.name)}</h2><p>${r.phase==='won'?'Победа':'Поражение'} · Пережито зим — ${r.winters} · Слава — ${r.glory} · ${esc(r.bill.god)} · ${esc(r.bill.paid)} / ${esc(r.bill.target)}</p>
      ${r.gameId===ctx.save.gameId?'<a href="'+game+'">Открыть итоги</a>':''}</article>`).join(''):'<p>Здесь появятся итоги завершённых одиночных партий.</p>'}
    <a class="button" href="#sagas/chronicle">Саги сетевых миров${sign('chevron')}</a></section>`);
  return frame('solo',s?current(s,true)+newGame(s):
    `<section class="gate-hero gate-intro"><div>${title('Одиночная игра','Дань богам')}${newGame(false)}</div>${landscape}</section>`);
}
