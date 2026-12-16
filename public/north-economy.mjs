import { finalTick } from './kingdom-season.mjs';
import { capacityOf } from './kingdom-engine.mjs';
import { materials, storageCapacity } from './kingdom-economy.mjs';
import { practise } from './kingdom-progress.mjs';
import { allowed, deed, due, full, live, missing, pay, shift, tell } from './north-core.mjs';

const label = (n,k) => n + ' ' + ({ provisions:'провизии', timber:'древесины', stone:'камня', iron:'железа', silver:'серебра' })[k];
const stockLimit = (c,k) => storageCapacity([c])[k];
const fair = { provisions: 1, timber: 2, stone: 3, iron: 5, silver: 4 };
const surplus = { farm: 'provisions', iron: 'iron', port: 'silver', crown: 'stone', faith: 'stone', raven: 'iron' };
function tradeLot(c, r, ally) {
  const opening = c.kind === 'farm' && !c.buildings.includes('granary') && c.project?.kind!=='granary' && !c.firstDeal &&
    c.stock.timber < 70 && c.stock.provisions >= r.ration + 50;
  if (opening) return { give:'provisions', take:'timber', qty:r.exchange, back:r.ration, opening };
  // Do not subsidise a circular trade between two courts. Sell only a surplus,
  // and prefer a shortage to the clan's usual occupation.
  const reserve = { provisions: 180, timber: 90, iron: 30, stone: 80, silver: 100 };
  const keys = Object.keys(reserve);
  const ratio = k => c.stock[k] / reserve[k];
  const take = keys.slice().sort((a,b) => ratio(a) - ratio(b))[0];
  const give = keys.filter(k => k !== take).sort((a,b) =>
    (ratio(b) + Number(b === surplus[c.kind])) - (ratio(a) + Number(a === surplus[c.kind])))[0];
  const qty = Math.min(Math.ceil(30 / fair[take]), Math.ceil(reserve[take] - c.stock[take]));
  const back = Math.floor(qty * fair[take] * (ally ? 1 : .85) / fair[give]);
  return back > 0 && c.stock[give] >= reserve[give] / 2 + back ? { take, give, qty, back } : null;
}

function benefit(w,h,c,l,text,delta) {
  const credit = !(l.credit > w.tick);
  if (credit) l.credit = due(w,w.north.rules.tradeHours);
  shift(w,h,c,text,credit ? delta : 0,credit ? 6 : 0,credit ? -4 : 0);
  if (credit) practise(h,'tradeContracts');
  deed(w,h,'merchant','Торговец · доставлены первые припасы в независимое поселение.',c.k);
}
function available(x,c,lot) {
  if (c.stock[lot.give] < lot.back || c.stock[lot.take] + lot.qty > stockLimit(c,lot.take))
    return 'Склад соседа изменился. Вернитесь после следующего расчёта.';
  return missing(x.h.stock,lot.take,lot.qty) || full(x,lot.give,lot.back);
}
function transfer(w,h,c,l,lot) {
  pay(h,c,lot.take,lot.qty);
  pay(c,h,lot.give,lot.back);
  if (lot.opening) {
    c.firstDeal = { tick:w.tick, actor:h.id };
    c.plan = 'Материалы собраны. Готовит строительство амбара';
  }
  c.exchange = (c.exchange || 0) + 1;
  l.met = true;
  benefit(w,h,c,l,'Передано ' + label(lot.qty,lot.take) + ', получено ' + label(lot.back,lot.give) + '.',12);
}

export function offers(x,c,l,actions) {
  const { w,h,p,r,choice,notice } = x;
  const blocked = allowed(x,c,l);
  const ally = l.alliance > w.tick || l.trade > w.tick || c.lord === h.id;
  const lot = tradeLot(c,r,ally);
  const until = due(w,r.tradeHours - w.tick % r.tradeHours);
  function add(item,run,rev) {
    const a = choice(c.id + '/' + item.id,{ group:'trade',...item,disabled:blocked || item.disabled || null },run,
      [c.exchange || 0,c.lord || '',rev || ''].join(':'));
    actions.push(a);
    return a;
  }
  const replies = [];
  if (lot && !l.contract) {
    const { take,give,qty,back } = lot, key = [take,give,qty,back].join('-');
    const cost = label(qty,take), gain = label(back,give);
    const detail = lot.opening ? 'Соседям не хватает древесины для амбара.' : 'Соседи пополняют запас (' + materials[take].toLowerCase() + ').';
    const disabled = available(x,c,lot);
    replies.push(add({ id:'exchange', label:'Обменять на ' + gain,cost, detail, primary:true, until, disabled,
      effect:'Сразу получите ' + gain + (l.credit > w.tick ? '.' : ' и +12 к отношению.') },
    () => transfer(w,h,c,l,lot),key));
    const every = r.tradeHours;
    const second = Math.ceil(qty/2), reward = Math.floor(back/2);
    if (reward > 0 && w.tick + every * 2 < finalTick(w)) {
      replies.push(add({ id:'regular', group:'pacts', label:'Регулярные поставки',until,detail,
        cost:cost + ' сейчас, затем дважды по ' + label(second,take) + ' через каждые ' + every + ' ч.',
        effect:gain + ' сейчас, затем дважды по ' + label(reward,give) + ' из резерва. За выполнение +15 к отношению.',
        risk:'При нехватке товара договор прекратится. Доверие −8.', disabled:disabled ||
          (c.stock[give] < back + 2 * reward + 35 && 'Сосед пока не может зарезервировать три поставки. Выберите разовый обмен.') },
      () => {
        transfer(w,h,c,l,lot);
        c.stock[give] -= 2 * reward;
        l.contract = { due:w.tick + every, give, take, qty:second, back:reward, left:2, reserve:reward*2 };
      },key));
    }
  }
  if (l.contract) {
    const d = l.contract;
    add({ id:'end-trade',group:'pacts', label:'Прервать поставки',until:d.due,
      detail:'Осталось ' + d.left + ' поставки. ' + label(d.qty,d.take) + ' за ' + label(d.back,d.give) + '.',
      risk:'Резерв вернётся соседям. Доверие −8.' }, () => endContract(w,h,c,l,false));
  }
  if (!l.gift) replies.push(add({ id:'gift',group:'talk', label:'Подарить древесину',cost:label(r.gift,'timber'),
    effect:'Отношение +15, влияние +2. Один раз за сезон.', disabled:missing(h.stock,'timber',r.gift) ||
      (c.stock.timber + r.gift > stockLimit(c,'timber') && 'Склад заполнен. Дождитесь строительства.') },
  () => {
    pay(h,c,'timber',r.gift);
    h.accounts.influence += 2;
    l.gift = l.met = true;
    shift(w,h,c,'Дар принят. Влияние +2.',15,6,-5);
  }));
  if (!l.met) {
    const decline = choice(c.id+'/pass',{ id:'pass',group:'talk',label:'Отложить встречу',
      detail:'Потребность может измениться. Отношения сохранятся.' }, () => { l.met = true; });
    actions.push(decline);
    replies.push(decline);
    notice('meet-'+c.id,'Встреча · ' + c.name, lot?.opening ? 'Для амбара нужна древесина. Взамен предлагают провизию.' :
      'Правитель ' + c.ruler + ' ждёт ответа. ' + (lot ? 'Нужны поставки · ' + materials[lot.take].toLowerCase() + '.' : 'Изучите намерения соседа.'),
    c.k,c,replies,until,'Потребности пересматриваются, отказ без штрафа.');
  }
  if (c.firstDeal?.actor === h.id && c.firstBuild != null && !l.built) {
    const a = choice(c.id+'/news',{id:'news',label:'Принять благодарность',group:'talk',
      effect:'Доверие +10. Переговоры о правах на добычу доступны у разведанной жилы.'}, () => {
      l.built = true;
      shift(w,h,c,'Амбар построен с вашей помощью.',10,10);
    },c.firstBuild);
    actions.push(a);
    notice('granary-'+c.id,'Амбар построен','Ваша древесина пошла на стройку. Соседи готовы поддержать совместную добычу.',c.k,c,[a]);
  }
  return lot ? [label(lot.back,lot.give),label(lot.qty,lot.take)] : ['Договоры и помощь','Сейчас склады снабжены'];
}

function endContract(w,h,c,l,success) {
  const d = l.contract;
  if (!d) return;
  if (d.reserve>0) {
    // When the warehouse refills before cancellation, retain the deposit
    // separately until the ordinary production pass frees storage space.
    const returned=Math.min(d.reserve,Math.max(0,stockLimit(c,d.give)-c.stock[d.give]));
    c.stock[d.give]+=returned;
    if (returned<d.reserve) {
      c.returns??={};
      c.returns[d.give]=(c.returns[d.give]||0)+d.reserve-returned;
    }
  }
  delete l.contract;
  if (success) {
    shift(w,h,c,'Все поставки выполнены.',15,12,-10);
    deed(w,h,'routes','Торговец · снабжён постоянный маршрут.',c.k,16);
  } else shift(w,h,c,'Поставки остановлены. Остаток резерва возвращён.',-5,-8,5);
}

export function deliveries(w,h,p,c,l) {
  const d = l.contract;
  if (d && (w.tick >= d.due || !live(w,c) || l.war)) {
    if (!live(w,c) || l.war || (c.lord && c.lord !== h.id) || p.embargo > w.tick ||
        h.stock[d.take] < d.qty || h.stock[d.give] + d.back > capacityOf(w,h)[d.give] ||
        c.stock[d.take] + d.qty > stockLimit(c,d.take)) endContract(w,h,c,l,false);
    else {
      pay(h,c,d.take,d.qty);
      h.stock[d.give] += d.back;
      d.reserve -= d.back;
      tell(w,h,c.name + ' · ИИ. Доставлено ' + label(d.qty,d.take) + ', получено ' + label(d.back,d.give) + '.',c.k,c);
      d.due += w.north.rules.tradeHours;
      if (!--d.left) endContract(w,h,c,l,true);
    }
  }
  if (c.firstBuild != null && c.firstDeal?.actor === h.id && !l.reported) {
    l.reported = true;
    tell(w,h,c.name + ' · ИИ. Древесина использована, амбар построен. Обсудите добычу железа.',c.k,c);
  }
}
