import { KingdomClient } from './kingdom-client.mjs';
import { HOUR, STEP } from './league-map.mjs';
import { esc } from './league-council.mjs';
import { materials } from './kingdom-economy.mjs';
import { fitTribute, tributeEquivalent, tributePayment, tributeRate } from './tribute-rules.mjs';

// A solo world changes on explicit actions only. Refreshes serve map and North details.
export class SoloClient extends KingdomClient {
  serverNow() { return this.snapshot?.now ?? 0; }
  schedule(delay) {
    if (!this.needsState) return;
    // A deep link or a camera correction can request a region already received
    // during enter(). Cancel that deferred GET, including on immediate return to menu.
    const {region,north} = this.snapshot ?? {};
    if (region && region.center === this.viewport.center && region.radius === this.viewport.radius &&
        (north?.focus ?? undefined) === this.viewport.north) {
      clearTimeout(this.timer);
      this.timer = undefined;
      this.needsState = false;
      return;
    }
    super.schedule(delay);
  }

  async request(kind, { query = {}, body } = {}) {
    const inspect = kind === 'inspect' || kind === 'preview';
    const params = new URLSearchParams(Object.entries(query).filter(([,v]) => v !== undefined));
    if (inspect) params.set(kind, 1);
    const response = await this.fetch('/api/solo?' + params, {
      signal: AbortSignal.timeout(12_000), credentials: 'same-origin', cache: 'no-store',
      ...(body && kind !== 'session' ? { method:'POST', headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify(body) } : {}),
    });
    if (response.status === 304) return null;
    const result = await response.json();
    if (!response.ok) throw Object.assign(Error(result.error || 'Не удалось открыть сагу.'), { status:response.status });
    if (inspect || kind==='transfer') return result;
    if (!result.gameId) throw Object.assign(Error('Начните партию в главном меню.'), { status:404 });
    if (this.snapshot && kind !== 'new' && result.gameId !== this.snapshot.gameId)
      throw Object.assign(Error('В другой вкладке уже начата новая сага.'), { status:410 });
    return { ...result.world, ...(body && result.effects ? { effects:result.effects } : {}), revision:result.revision, gameId:result.gameId, tribute:result.tribute };
  }

  order(command) { return this.send('order', command); }
  async send(action, command) {
    // Bind retries to the revision the player saw even when the camera moves.
    const { gameId, revision } = this.snapshot;
    const options = { query:this.viewport, body:{ action, command, gameId, revision, requestId:this.requestId() } };
    let snapshot;
    try {
      try { snapshot = await this.request(action, options); }
      catch (error) {
        if (error.status && error.status < 500) throw error;
        snapshot = await this.request(action, options);
        delete snapshot.effects;
      }
    } catch (error) {
      if (error.status === 410 || error.status === 404) this.onError?.(error);
      else {
        this.needsState = true;
        await this.refresh();
      }
      throw error;
    }
    if (action === 'new') return location.replace('/kingdom?solo=1');
    if (!this.apply(snapshot, this.generation) || this.viewport !== options.query) {
      this.needsState = true;
      await this.refresh();
    }
    return snapshot;
  }
}

const $ = id => document.getElementById(id);
const numeral = new Intl.NumberFormat('ru', { maximumFractionDigits:2 });
const fmt = value => numeral.format(typeof value === 'string' ? BigInt(value) : value);
const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one :
  n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;
const turns = n => n + ' ' + plural(n,'ход','хода','ходов');
export function turnDuration(ms) {
  const partial = Math.max(0, Math.ceil(ms / STEP)) % (HOUR / STEP);
  return turns(Math.max(0,Math.ceil(ms / HOUR))) + (partial ? ' · ' + partial + '-й переход' : '');
}
export const turnDate = stamp => {
  const index = Math.max(0, Math.ceil(stamp / HOUR) - 1);
  return 'год ' + (1 + Math.floor(index / 12)) + ' · ход ' + (1 + index % 12);
};

const dative = { Один:'Одину', Фрейр:'Фрейру', Фрейя:'Фрейе', Тор:'Тору', Локи:'Локи', Ньёрд:'Ньёрду' };
const gifts = { iron:'железа', silver:'серебра', stone:'камня', provisions:'провизии', timber:'древесины' };
const rateNames = { provisions:'провизии', timber:'древесина', iron:'железо', stone:'камень', silver:'серебро' };
const threads = { verdandi:'Верданди', skuld:'Скульд', urd:'Урд' };
const outcomes = { paid:'Дань внесена', pardoned:'Милость Урд', refused:'Принята кара',
  rescued:'Долг погашен в последний срок', lost:'Не хватило запасов', declined:'Отказ при достаточном запасе' };
const title = b => 'Дань ' + (dative[b.god] || b.god);
const final = t => ['lost','won','milestone'].includes(t.phase);
const due = t => ['due','last'].includes(t.phase);
const trial = y => y % 25 === 0 ? 'Рагнарёк' : y % 5 === 0 ? 'Великое испытание' : '';
const deadline = t => ({
  due:'Пора внести дань', last:'Последний срок истёк', deferred:'Отсрочка · ' + turns(t.remainingTurns),
  rescue:'До поражения ' + turns(t.remainingTurns), won:'Победа', lost:'Поражение', milestone:'Рагнарёк пережит',
})[t.phase] ?? 'До дани ' + turns(t.remainingTurns);
const equivalent = (b, points) => b.materials.map(k => fmt(tributeEquivalent(k,points)) + ' ' + gifts[k]).join(' или ');
const meter = b => `<progress value="${Number(BigInt(b.paid)*10000n / BigInt(b.target))/100}" max="100" aria-label="Доля внесённой дани"></progress>`;
const short = n => n.length > 10 ? n.slice(0,4) + '…' + n.slice(-3) : fmt(n);
const smallBill = b => `<p><strong>Год ${b.year} · ${b.god} · ${fmt(b.target)}</strong> — ${equivalent(b,b.target)}</p>`;
const btn = (action,label,cls = '',hint = '') => `<button type="button" class="${cls}" data-solo="${action}"${hint ?
  ` data-help="${esc(hint)}"` : ''}>${label}</button>`;
const angerChange = (t,n) => 'Гнев ' + t.anger + ' → ' + n + (n === t.anger ? '' : ' (' + (n > t.anger ? '+' : '−') + Math.abs(n-t.anger) + ')');
const remaining = (b,n) => BigInt(n) ? fmt(n) + ' — ' + equivalent(b,n) : '0';

function damageReport(damage, before = false) {
  if (!damage) return before ? '<p>Подходящих аванпостов нет. Повреждений не будет.</p>' : '';
  const costs = Object.entries(damage.cost).map(([k,n]) => n + ' ' + gifts[k]).join(', ');
  return `<p>${before ? 'Пострадает' : 'Повреждён'} аванпост «${esc(damage.label)}». Ремонт стоит ${costs}.</p>
    <button data-locate="${damage.k}" data-object="land">К аванпосту</button>`;
}
function consequences(t, after = t) {
  if (t.phase === 'last') return `<p class="offering-warn">После отказа сага закончится. ${BigInt(t.shortage) ?
    'Не хватает ' + remaining(t.bill,t.shortage) + '.' : 'На складе достаточно ресурсов для оплаты.'}</p>`;
  const anger = after.angerAfter;
  return `<strong>${angerChange(t,anger)}</strong>
    ${t.anger < 60 && anger >= 60 ? damageReport(after.damage,true) : ''}
    ${anger === 100 ? '<p class="offering-warn">На последний платёж останется три хода. Внесите весь остаток, иначе сага закончится. Нити станут недоступны.</p>' : ''}`;
}

function threadPreview(t,kind) {
  if (kind === 'urd') return `Урд простит оставшиеся ${fmt(t.bill.remaining)}. Гнев останется на ${t.anger}, год будет закрыт. Внесённое не вернётся.`;
  if (kind === 'verdandi') return `Верданди даст три хода следующего года на остаток ${fmt(t.bill.remaining)}. Гнев останется на ${t.anger}. На новую дань останется девять ходов или больше при досрочной доплате.` + outlookText(t);
  const s = t.skuld;
  return `Скульд снизит цель с ${fmt(t.bill.original)} до ${fmt(s.target)}. Будет зачтено ${fmt(s.paid)} без возврата.
    ${BigInt(s.remaining) ? 'Срок не изменится. Останется ' + remaining(t.bill,s.remaining) + '. При отказе ' + consequences(t,s)
      : 'Дань покрыта. ' + angerChange(t,s.angerAfter) + '.'}
    <div class="offering-next">${s.next.map(smallBill).join('')}</div>`;
}

function saga(t) {
  const last = t.saga.at(-1);
  const lost = t.phase === 'lost';
  const spent = t.saga.filter(item => item.thread).map(item => threads[item.thread]);
  return `<div class="offering-saga">
    <p>${lost ? 'Поражение' : t.phase === 'won' ? 'Победа' : 'Рагнарёк пережит'} · дань за год ${last.year}</p>
    <h2>Пережито зим · ${t.winters}</h2>
    <p>Слава ${fmt(t.glory)} · Рагнарёков ${Math.floor(t.winters / 25)}</p>
    <section><h3>Последняя дань · ${last.god}</h3><p>${outcomes[last.result]}</p>
    <p>Цель ${fmt(last.original)}${last.target === last.original ? ' (без изменений)' : ' → ' + fmt(last.target)}. Внесено ${fmt(last.paid)}.</p>
    ${lost && BigInt(last.shortage) ? `<p class="offering-warn">Не хватило ${remaining(t.bill,last.shortage)}</p>` : ''}
    ${lost?`<p>Календарный год ${t.year}. ${t.year!==last.year?'Последние три хода отводились на долг за год '+last.year+'.':''}
      ${last.result==='declined'?'Последний выбор · отказ при достаточных запасах.':'Последний выбор · завершить срок спасения с непогашенной данью.'}</p>
      ${BigInt(last.shortage) && last.materials.some(k=>t.stock[k]===0)?'<p>В следующей партии заранее отложите часть дани · '+materials[last.materials.find(k=>t.stock[k]===0)]+'. К последнему сроку запас иссяк.</p>':''}`:''}
    <p>Потраченные нити · ${spent.join(', ') || 'нет'}</p></section>
    ${t.phase === 'milestone' ? '<p>Продолжите с текущими запасами и сложностью или запишите победу в сагу.</p>' : ''}
    <a href="/">Главное меню</a>
    ${sagaLog(t,true)}</div>`;
}
function sagaLog(t,open = false) {
  return t.saga.length ? `<details ${open ? 'open' : ''}><summary>Летопись зим · ${t.saga.length}</summary>
  ${[...t.saga].reverse().map(s => `<section><strong>Год ${s.year}${trial(s.year) ? ' · ' + trial(s.year) : ''} · ${s.god}</strong>
    <p>${outcomes[s.result]}${s.thread ? ' · ' + threads[s.thread] : ''} · Гнев ${s.anger}</p>
    <p>${fmt(s.paid)} из ${fmt(s.target)}${s.target !== s.original ? ' · исходно ' + fmt(s.original) : ''}</p>
    ${damageReport(s.damage)}${s.next?.map(smallBill).join('') || ''}</section>`).join('')}</details>` : '';
}


function requirement(t) {
  const b = t.bill;
  const rescue = t.phase === 'rescue' || t.phase === 'last';
  return `<div class="offering-heading" data-deity="${b.deity}">
      <p>${trial(b.year) || b.year < t.year ? '' : 'Год ' + b.year + ' · '}${deadline(t)}</p>
      <h2>${title(b)}</h2>
      ${rescue ? '<p class="offering-warn">Последний срок. Погасите весь долг, чтобы избежать поражения и снизить гнев до 60.</p>' : ''}
      ${b.thread ? `<p>Нить · ${threads[b.thread]}${b.thread === 'skuld' ? ' · исходная цель ' + fmt(b.original) : ''}</p>` : ''}
    </div>
    <div class="offering-progress">
      <p><strong>Уже внесено ${fmt(b.paid)} / ${fmt(b.target)}</strong> · ${equivalent(b,b.target)} за весь год</p>
      ${meter(b)}
      <p>Осталось внести <strong>${remaining(b,b.remaining)}</strong></p>
      ${BigInt(b.remaining) ? `<p class="${BigInt(t.shortage) ? 'offering-warn' : ''}">Не хватает сейчас · <strong>${remaining(b,t.shortage)}</strong></p>` : ''}
    </div>`;
}

function stockInput(t, key, qty, icon) {
  const {pack,credit} = tributeRate(key);
  return `<div class="offering-line">
    <label for="give-${key}"><i class="${icon(key)}" aria-hidden="true"></i>
      <span><b>${materials[key]} · ${fmt(t.stock[key])}</b><small>${pack} ${rateNames[key]} ${pack === 1 ? 'даёт' : 'дают'} ${credit} к дани</small></span></label>
    <div>
      <input id="give-${key}" data-give="${key}" type="number" inputmode="numeric" min="0" max="${Math.floor(t.stock[key]/pack)*pack}"
        step="${pack}" value="${qty}" aria-describedby="gift-preview">
      ${btn('fill-' + key, 'Макс.', '', 'Внести этим ресурсом не более недостающей суммы с учётом второго поля.')}
    </div>
  </div>`;
}

function preview(t, qty) {
  const b = t.bill;
  if (b.materials.every(k => qty[k] === 0)) return { text:'Укажите количество или нажмите «Макс.».', disabled:true };
  const offer = tributePayment(t,qty);
  if (offer.error) return { text:`<strong class="offering-warn">${esc(offer.error)}</strong>`, disabled:true };
  const paid = BigInt(offer.paid) - BigInt(b.paid);
  return {
    paid: fmt(paid),
    text: `<b>После взноса ${fmt(offer.paid)} / ${fmt(b.target)}</b>
      <p>Останется на складе · ${b.materials.map(k => fmt(offer.stock[k]) + ' ' + gifts[k]).join(', ')}</p>
      ${BigInt(offer.loss) ? `<p class="offering-warn">${fmt(offer.loss)} сверх требования ${String(offer.loss) === '1' ? 'сгорит' : 'сгорят'}.</p>` : ''}
      ${qty.provisions && offer.stock.provisions < t.foodNeed ? `<p class="offering-warn">Запас провизии станет меньше расхода на ход (${fmt(t.foodNeed)}).</p>` : ''}
      ${BigInt(offer.remaining) ? `<p>Ещё ${remaining(b,offer.remaining)}.</p>${due(t) && t.phase !== 'last' ?
        `<p>Если затем отказаться от остатка</p>${consequences(t,offer)}` : ''}` :
        `<p>${t.phase === 'playing' ? 'После зимы · ' : ''}${angerChange(t,offer.angerAfter)}</p>`}`,
  };
}

function stockPanel(t, qty, icon) {
  const b = t.bill;
  return `<div class="offering-stock">
    <h3>На складе · доступно ${fmt(t.available)} к дани</h3>
    ${b.materials.map(k => stockInput(t,k,qty[k],icon)).join('')}
    ${btn('fit','Подобрать взнос','','Пересчитать оба поля целыми пачками с наименьшей переплатой.')}
    <small id="gift-adjusted" role="status"></small>

  </div>`;
}
function outlookText(t) {
  const f=t.outlook;
  if (!f) return '';
  const delta=BigInt(f.available)-BigInt(t.available);
  const deliveries=f.incoming.map(d=>esc(d.partner)+' · ход '+d.due+' · '+materials[d.give]+' +'+d.back+
    (d.qty?' / '+materials[d.take]+' −'+d.qty:'')).join('<br>');
  return `<p>${f.extended?'При отсрочке на три хода':t.phase==='due' && f.horizon?'При последнем сроке на три хода':'До срока · '+turns(t.remainingTurns)} ·
    изменение от хозяйства ${delta>0n?'+':''}${fmt(delta)}. ${BigInt(f.shortage)?'Ожидаемый дефицит '+fmt(f.shortage)+'.':'По прогнозу хватит.'}</p>
    <small>При нынешних назначениях, без новых расходов и сделок.</small>
    ${deliveries?'<p>'+deliveries+'<br>Поставки могут сорваться. В прогноз не включены.</p>':''}`;
}
function outlook(t,qty) {
  const {forecast:f, bill:b} = t;
  return `<div id="gift-preview" role="status">${preview(t,qty).text}</div>` +
    (BigInt(t.shortage)?outlookText(t)+'<p>'+ (t.exchange?'Есть доступный обмен. Сверьте стоимость с остатком дани.':'Доступного лота для дани нет.')+'</p>'+
      t.bill.materials.map(k=>`<button data-action="debt-market" data-kind="${k}">Рынок · ${materials[k]}</button>`).join(''):'')+
    (!f || !t.canAdvance ? '' : `<details><summary>Через ход · доступно около ${fmt(f.available)} к дани</summary>
    <p>${b.materials.map(k => materials[k] + ' ' + fmt(f.stock[k]) + ' / ' + fmt(f.capacity[k])).join(' · ')}</p>
    <p>При нынешних назначениях, с учётом сезона, потребления и вместимости. Сделки и изменения в пути не учтены.</p></details>`);
}
function choices(t) {
  return `<div class="offering-choices">
    <p>Гнев богов <b>${t.anger} / 100</b></p>
    ${t.phase === 'due' && !t.bill.thread && t.threads.length ?
      btn('threads','Нити судьбы · ' + t.threads.length + ' / 3','','На один год можно выбрать одну нить. Каждая доступна лишь раз за сагу.') :
      `<p>Нити судьбы <b>${t.threads.length} / 3</b></p>`}
    ${due(t) ? `<section><p>${t.phase === 'last' ? 'При отказе' : 'При отказе от остатка'}</p>${consequences(t)}</section>` : ''}
    </div>`;
}
function aftermath(t) {
  const b = t.bill;
  if (!t.next) return '';
  return `<section class="offering-next"><h3>${b.year < t.year ? 'После погашения · до сбора ' + turns(12 - t.turn) : 'Следующая дань'}</h3>
    ${smallBill(t.next)}${b.thread === 'skuld' ? t.skuld?.next?.slice(1).map(smallBill).join('') || '' : ''}</section>`;
}

function threadList(t) {
  return `<div class="offering-threads"><h2>Нити судьбы</h2>
    <p>Выберите одну нить на эту зиму. Каждая служит один раз за всю сагу.</p>
    ${Object.keys(threads).map(k => {
      const effect = { verdandi:'Ещё три хода из следующего года. Гнев не изменится до расчёта.',
        skuld:'Цель ' + fmt(t.bill.original) + ' → ' + fmt(t.skuld.target) + '. ' +
          (BigInt(t.skuld.remaining) ? 'Останется ' + fmt(t.skuld.remaining) + '.' : angerChange(t,t.skuld.angerAfter) + '.') + ' Взносы не возвращаются.',
        urd:'Остаток прощён без возврата взносов. Гнев не изменится.' }[k];
      return `<section>${t.threads.includes(k) ? btn(k,threads[k] + ' · ' + ({verdandi:'отсрочка',skuld:'половина дани',urd:'прощение'})[k]) +
        '<p>' + effect + '</p>' : '<p>' + threads[k] + ' · нить потрачена</p>'}</section>`;
    }).join('')}</div>`;
}
function confirmation(t, action, qty) {
  const prompt = {
    pay:'Подтвердите взнос', refuse:t.phase === 'last' ? 'Завершить сагу поражением?' : 'Принять последствия?',
    win:'Записать победу и завершить сагу?', new:'Начать новую партию?',
  }[action] || 'Использовать нить · ' + threads[action] + '?';
  let details = '';
  if (action === 'pay') details = `<p>Отдать ${t.bill.materials.filter(k=>qty[k]).map(k=>fmt(qty[k]) + ' ' + gifts[k]).join(' и ')} без возврата.</p>
    <section>${preview(t,qty).text}</section>`;
  if (action === 'refuse') details = `<p>Вы отказываетесь от остатка ${remaining(t.bill,t.bill.remaining)}. Выбранный, но не внесённый взнос не будет списан.</p>
    ${consequences(t)}`;
  if (action === 'new') details = '<p>Текущая партия и её летопись будут заменены.</p>';
  if (action === 'win') details = '<p>Победа сохранится, продолжить эту партию будет нельзя.</p>';
  if (threads[action]) details = `<p>Останется нитей · ${t.threads.length - 1} / 3. Вторую нить на этот долг взять нельзя.</p>
    <section>${threadPreview(t,action)}</section>`;
  return `<section class="offering-confirm"><h2>${prompt}</h2>${details}</section>`;
}

export function mountSolo({ icon, chart, go, cityProjectArt, open, send, render }) {
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = '/solo-ui.css';
  document.querySelector('link[href="/royal-atlas.css"]').before(sheet);
  document.body.dataset.solo = 'true';
  $('season').insertAdjacentHTML('afterend', `<nav id="solo-strip" aria-label="Дань богам">
    <button id="open-offering" aria-controls="selection" data-help-name="Пантеон · Дань" data-help="Посмотреть остаток, следующий сбор и внести часть запасов."></button>
    <button class="primary" id="solo-turn" data-help-name="Время одиночной игры" data-help="Один ход — 12 переходов дружин и один расчёт хозяйства. В остальное время мир стоит."></button>
    </nav>`);
  $('solo-strip').prepend($('season'));
  const presentation = turnPresentation(chart, go, cityProjectArt, icon);
  $('selection').insertAdjacentHTML('afterend','<footer id="offering-actions" hidden></footer>');
  $('settings-guide').closest('p').hidden = true;
  $('north-help').textContent = 'Партия сохраняется после каждого действия. За ход дружины совершают до 12 переходов, затем меняются запасы. За год проходит 12 ходов. Взносы можно делать частями без затрат ходов. После зимы внесите остаток или примите последствия. При 60 гнева пострадает лучший промысел. При 100 останется три хода на погашение долга.';
  const tools = $('layer').parentElement;
  $('layer').insertAdjacentHTML('beforebegin', `<button id="solo-layers" type="button" aria-expanded="false"
    aria-controls="layer" data-help="Показать или скрыть шесть слоёв карты.">Слои карты</button>`);
  const layers = $('solo-layers');
  function closeLayers() { layers.setAttribute('aria-expanded','false'); }
  layers.onclick = () => layers.setAttribute('aria-expanded',layers.getAttribute('aria-expanded') !== 'true');
  $('layer').addEventListener('click',closeLayers);
  document.addEventListener('pointerdown', e => { if (!tools.contains(e.target)) closeLayers(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && layers.getAttribute('aria-expanded') === 'true') {
      e.preventDefault();
      closeLayers();
      layers.focus();
    }
  },true);
  const panel = $('selection');
  const strip = $('open-offering');
  const turn = $('solo-turn');
  const footer = $('offering-actions');
  const edited = new Set();
  let t, weather, draft, revision, page = '', confirm = '', busy = false, visible = false;
  const trail = [];
  function reset() {
    trail.length = 0;
    edited.clear();
    draft = Object.fromEntries(t.bill.materials.map(k => [k,0]));
    page = confirm = '';
  }
  function install(state) {
    t = state.tribute;
    weather = state.weather;
    if (state.revision !== revision) {
      revision = state.revision;
      reset();
    }
  }

  function card() {
    if (confirm) return confirmation(t,confirm,draft);
    if (page === 'threads') return threadList(t);
    if (final(t)) return saga(t);
    const balance = BigInt(t.bill.remaining);
    return '<div class="offering-layout"><section>' + requirement(t) + (balance ? stockPanel(t,draft,icon) :
      `<p class="offering-covered">Дань покрыта. После зимы · ${angerChange(t, Math.max(0,t.anger-10))}</p>`) +
      '</section><section class="offering-outlook">' + (balance ? outlook(t,draft) : '') +
      choices(t) + aftermath(t) + sagaLog(t) + '</section></div>';
  }
  function controls() {
    if (confirm) return btn('back','Назад') + btn('confirm','Подтвердить',confirm === 'refuse' ? 'offering-danger' : 'primary');
    if (page) return btn('back','К подношению');
    if (t.phase === 'milestone') return btn('win','Записать победу') + btn('continue','Продолжить','primary');
    if (final(t)) return btn('new','Новая партия','primary');
    let pay = '';
    if (BigInt(t.bill.remaining)) {
      const p = preview(t,draft);
      pay = `<button class="primary" data-solo="pay" ${p.disabled ? 'disabled' : ''}>Внести${p.paid ? ' ' + p.paid : ''}</button>`;
    }
    return (due(t) ? btn('refuse',t.phase === 'due' ? 'Отказаться · +' + (t.angerAfter-t.anger) : 'Отказаться','offering-decline') : btn('map','К карте')) + pay;
  }
  function refresh() {
    footer.innerHTML = controls();
    if ($('gift-preview')) $('gift-preview').innerHTML = preview(t,draft).text;
  }
  function show(active) {
    if (!active && visible) reset();
    visible = active;
    const b = t.bill;
    const warn = t.remainingTurns <= 2 && BigInt(t.shortage) > 0n && !final(t);
    strip.classList.toggle('at-risk',warn);
    strip.innerHTML = `<b>${final(t) ? 'Сага' : title(b)}</b> ${meter(b)} <span>${short(b.paid)} / ${short(b.target)}</span>
      <small>${deadline(t)}${warn ? ' · не хватает ' + short(t.shortage) : ''}</small>`;
    strip.setAttribute('aria-expanded',active);
    turn.disabled = busy || Boolean(confirm && active);
    turn.textContent = busy ? 'Расчёт…' : t.canAdvance ? 'Следующий ход' : final(t) ? 'К саге' : 'К расчёту';
    $('season').innerHTML = `<span><b>Год ${t.year} · ${weather}</b><small>Ход ${t.turn} / 12</small><span class="month-track" aria-hidden="true"><i style="--month:${t.turn}"></i></span></span>`;
    $('season').dataset.help = 'Завершённые ходы. Сезон меняется каждые три хода. ' + deadline(t) + '.';
    footer.hidden = !active;
    if (active) {
      const heading = final(t) ? 'Сага · Год ' + t.year : trial(b.year) ? trial(b.year) + ' · Год ' + b.year :
        b.year < t.year ? 'Долг за год ' + b.year : 'Пантеон · Дань';
      $('workspace-heading').textContent = heading;
      refresh();
    }
  }
  function focusHeading() {
    panel.scrollTop = 0;
    $('workspace-heading').focus({ preventScroll:true });
  }
  function changePage(next, action = '', push = true) {
    if (push) trail.push({scroll:panel.scrollTop, action:action || next});
    page = next;
    confirm = action;
    render();
    focusHeading();
  }
  function back() {
    if (confirm || page) {
      const last = trail.pop();
      changePage(confirm ? page : '', '', false);
      if (last) {
        panel.scrollTop = last.scroll;
        document.querySelector('[data-solo="' + last.action + '"]')?.focus({ preventScroll:true });
      }
      return true;
    }
    return false;
  }
  async function perform(action) {
    if (busy) return;
    busy = turn.disabled = true;
    footer.inert = true;
    const command = { type:'tribute', year:t.bill.year, action:threads[action] ? 'thread' : action };
    if (threads[action]) command.thread = action;
    if (action === 'pay') command.amounts = { ...draft };
    const kind = ['new','turn'].includes(action) ? action : 'tribute';
    try {
      const ok = await send(kind, kind === 'tribute' ? command : undefined);
      if (ok && !t.canAdvance && !visible) open();
      if (ok && visible) focusHeading();
    } finally {
      busy = footer.inert = false;
      show(visible);
      if (!visible && !document.querySelector('dialog[open]') && document.activeElement === document.body)
        ($('turn-skip').hidden ? turn : $('map')).focus({ preventScroll:true });
    }
  }
  function act(action) {
    if (busy) return;
    if (action === 'confirm') { if (confirm) perform(confirm); return; }
    if (action === 'back') return back();
    if (action === 'map') return $('close-desk').click();
    if (action === 'continue') return perform(action);
    if (action === 'threads') return changePage('threads');
    if (action === 'fit' || action.startsWith('fill-')) {
      const key = action.slice(5), other = t.bill.materials.find(k => k !== key);
      const old = draft[other];
      let note = '';
      if (action === 'fit') {
        draft = fitTribute(t);
        edited.clear();
        note = 'Оба поля пересчитаны по остатку дани.';
      } else {
        edited.delete(key);
        const prior = tributePayment(t,{ [other]:old });
        const amount = Math.min(Number($('give-'+key).max), Number(tributeEquivalent(key,prior.error ? t.bill.remaining : prior.remaining)));
        draft[key] = amount;
        if (old && !edited.has(other)) {
          draft = fitTribute(t,other,old);
          if (draft[other] !== old) note = materials[other] + ' · ' + old + ' → ' + draft[other] + '. Учтён размер пачки.';
        } else if (edited.has(other) && tributePayment(t,draft).error) {
          if (amount) draft[key] -= tributeRate(key).pack;
          note = 'Ручной ввод сохранён. «Подобрать взнос» пересчитает оба поля.';
        }
      }
      for (const k of t.bill.materials) if (!edited.has(k)) $('give-'+k).value = draft[k];
      $('gift-adjusted').textContent = note;
      refresh();
      return;
    }
    changePage(page,action);
  }
  strip.onclick = () => visible ? $('map-nav').click() : open();
  let lastTurn = -Infinity;
  turn.onclick = event => {
    // Ignore the second click even on a local server that responds within the double-click interval.
    if (event.detail > 1 && (event.pointerType !== 'touch' || event.timeStamp - lastTurn < 200)) return;
    if (t.canAdvance) {
      lastTurn = event.timeStamp;
      perform('turn');
    }
    else if (!visible) open();
    else focusHeading();
  };
  footer.onclick = e => {
    const action = e.target.closest('button')?.dataset.solo;
    if (action) act(action);
  };
  panel.addEventListener('input',({target}) => {
    if (!target.dataset.give) return;
    edited.add(target.dataset.give);
    $('gift-adjusted').textContent = '';
    draft[target.dataset.give] = target.validity.badInput ? NaN : Number(target.value);
    refresh();
  });
  return { install, card, show, act, back, present:presentation };
}

// A receipt is a one-shot decoration. The world and controls already describe
// the committed positions, even if the tab goes to the background mid-march.
function turnPresentation(chart, go, projectArt, icon) {
  const main = $('map-zone').parentElement;
  main.insertAdjacentHTML('beforeend', `<aside id="turn-report" aria-label="Итоги хода" hidden>
    <div role="status" id="turn-lines"></div>
    <button type="button" id="turn-skip">Пропустить</button></aside>`);
  const report = $('turn-report'), skip = $('turn-skip'), lines = $('turn-lines');
  let game, revision, end, dismiss, frame;
  let animations = [];
  function settle() {
    clearTimeout(end);
    cancelAnimationFrame(frame);
    for (const animation of animations) animation.cancel();
    animations = [];
    chart.stopMotion();
    skip.hidden = true;
    delete main.dataset.playing;
    if (!lines.childElementCount) report.hidden = true;
  }
  function finish() {
    settle();
    clearTimeout(dismiss);
    report.hidden = true;
    delete main.dataset.playing;
    lines.replaceChildren();
  }
  skip.onclick = () => {
    finish();
    const target = main.dataset.screen ? $('workspace-heading') : $('map');
    target.focus({preventScroll:true});
  };
  report.addEventListener('click', e => {
    if (e.target.closest('[data-journal]')) {
      finish();
      $('open-journal').click();
      return;
    }
    const tile = e.target.closest('[data-visit]');
    if (tile) {
      finish();
      go(Number(tile.dataset.visit), tile.dataset.object);
    }
  });
  document.addEventListener('keydown', e => {
    if (report.hidden || e.defaultPrevented || e.code !== 'Space' ||
      e.target.closest('dialog, input, button, select, textarea, a, summary, [contenteditable]')) return;
    e.preventDefault();
    finish();
  });
  $('map').addEventListener('pointerup', finish);
  report.addEventListener('focusout', () => {
    queueMicrotask(() => { if (skip.hidden && !report.matches(':focus-within')) finish(); });
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); });
  window.addEventListener('pagehide', finish);
  $('map-animation').addEventListener('change',finish);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',finish);
  return snapshot => {
    if (snapshot.gameId === game && snapshot.revision <= revision) return;
    finish();
    game = snapshot.gameId;
    revision = snapshot.revision;
    const {effects} = snapshot;
    delete snapshot.effects;
    if (effects?.gameId !== game || effects.revision !== revision || !effects.events?.length || document.hidden) return;
    const {events} = effects;
    const animate = !chart.motionDisabled();
    const duration = chart.playMotion(effects, performance.now());
    const month = events.find(e => e.kind === 'month');
    const year = events.find(e => e.kind === 'year');
    const winter = events.find(e => e.kind === 'winter');
    const finale = events.some(e => e.kind === 'saga');
    const awards = events.filter(e => e.kind === 'deed');
    const prize = e => `<i class="${icon('bell')}" aria-hidden="true"></i><span><b>${esc(e.label)}</b>Слава +${fmt(e.glory)}</span>`;
    const band = !finale && (year || winter);
    const items = events.filter(e => e.kind === 'completion' || e.kind === 'stop' && e.reason).map(e => {
      if (e.kind === 'completion') return `<button data-visit="${e.k}" data-object="${e.action === 'build' && !e.addressed ? 'city' : 'land'}">
        ${projectArt({action:e.action,kind:e.project})}<span><b>${esc(e.label)}${e.project === 'granary' ? ' готов' : ' · завершено'}</b>
        ${esc(e.effect || '')}</span></button>`;
      return `<button data-visit="${e.k}" data-object="land">${esc(e.reason)}</button>`;
    });
    if (awards.length && !finale) {
      const more = awards.length > 1 ? ' · ещё ' + (awards.length - 1) : '';
      items.unshift(`<button data-journal>${prize(awards[0])}${more}</button>`);
    }
    if (band) {
      const past = winter ? `Год ${winter.year} завершён · ${esc(outcomes[winter.result] || 'Зима пережита')}` : '';
      const next = year ? `Год ${year.year} · ` + (year.debt
        ? `Старый долг ${fmt(year.debt)} · ${turns(year.remainingTurns)}`
        : `${title(year)} · ${fmt(year.target)}`) : '';
      items.unshift(`<div class="turn-year"><b>${past || next}</b>${past ? next : ''}</div>`);
    }
    if (finale) items.length = 0;
    if (items.length > 1) lines.innerHTML = items[0] + `<details><summary>Ещё событий · ${items.length - 1}</summary>${items.slice(1).join('')}</details>`;
    else lines.innerHTML = items.join('');
    if (!items.length && !duration && !finale && !month) return;
    const interval = Math.max(duration, band ? 1100 : finale ? 1000 : month ? 500 : 320);
    skip.hidden = !animate;
    report.hidden = !items.length && (!animate || !duration && !finale);
    report.dataset.kind = finale ? 'saga' : band ? 'year' : 'summary';
    // render() can run repeatedly for a single order. Bind to the last set
    // of nodes in this frame, never to a subsequent redraw or a restored save.
    if (animate) main.dataset.playing = String(revision);
    frame = requestAnimationFrame(() => {
      const story = finale && main.querySelector('.offering-saga');
      if (story && awards.length) {
        const honours = document.createElement('div');
        honours.className = 'saga-honours';
        honours.innerHTML = awards.map(prize).join('');
        story.querySelector('section').before(honours);
      }
      if (!animate) return;
      function play(el, keyframes, ms) {
        if (el) animations.push(el.animate(keyframes, {duration:ms,easing:'ease-out'}));
      }
      if (month) {
        const marker = $('season').querySelector('.month-track i');
        play(marker,[{transform:'scaleX('+(month.turn-1)/12+')'}, {transform:'scaleX('+month.turn/12+')'}],250);
        play($('resources'),[{backgroundColor:'#e5c480',opacity:.84},{opacity:1}],270);
        play($('season').querySelector('b'),[{opacity:.42},{opacity:1}],500);
      }
      if (story) play(story,[{opacity:.28, transform:'translateY(6px)'},{opacity:1,transform:'none'}],950);
      if (items.length) play(lines,[{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'none'}],band ? 220 : 310);
    });
    if (animate) end = setTimeout(settle, interval);
    dismiss = setTimeout(() => {
      if (!report.matches(':focus-within') && !report.querySelector('details[open]')) finish();
    }, band && items.length === 1 && animate ? interval : 2650);
  };
}
