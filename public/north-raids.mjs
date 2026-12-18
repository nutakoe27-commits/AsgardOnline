import { finalTick } from './kingdom-season.mjs';
// An incident is personal, the camp and its ability to field a party are shared.
// The hour of joining is independent of the PvP waiver and the browser clock.
import { age, ceasefire, deed, due, live, military, missing, pay, rate, shift, tell } from './north-core.mjs';
import { distance } from './league-map.mjs';
import { atlasRoute } from './kingdom-map.mjs';
import { clearCompany, ownedCities, ownedCompanies, ownedOutposts, placeCompany } from './kingdom-index.mjs';
import { isArrivalFinalist } from './kingdom-arrival.mjs';

const policies = [
  ['shelter','Укрыть жителей','Не платить и не начинать бой. Откроем перевал через 12 игровых часов. Торговля с соседями временно остановится.'],
  ['guard','Оборонять границу','Гарнизон, частокол и союзники защищают припасы. В случае прорыва противник унесёт до 10% свободной провизии.'],
  ['pay','Платить выкуп','Только при наличии всей суммы. Если денег нет, укроем жителей.'],
];
const hands = (w,h) => {
  const troops = ownedCompanies(w,h.id).filter(u => u.supply && distance(u.k,h.capital)<=2);
  const walls = w.cities[h.capital].buildings.includes('palisade');
  return troops.reduce((s,u)=>s+u.people*(u.fortified ? 2 : 1),0) + (walls ? 8 : 0);
};
function canThreaten(w,h,p,c,l) {
  return c && c.kind === 'raven' && live(w,c) && !c.lord && !c.counterpart && !c.sortie && c.supply && c.warriors>=3 &&
    !l.war && !ceasefire(w,l) && !(p.truce > w.tick) && l.relation < w.north.rules.friendship &&
    !isArrivalFinalist(h) && age(w,p)>=w.north.rules.safeHours && distance(c.k,h.capital)<=14;
}
function pending(w,h,p,c) {
  return !w.result && c.pressure===h.id && canThreaten(w,h,p,c,p.contacts[c.id]);
}
function end(w,h,p,c,reason,peace,points=0) {
  delete p.threat;
  if (c.pressure === h.id) delete c.pressure;
  const until = due(w,peace);
  p.truce = Math.max(p.truce || 0,until);
  const l = p.contacts[c.id];
  l.truce = Math.max(l.truce || 0,until);
  shift(w,h,c,reason+' Перемирие на '+(l.truce-w.tick)+' ч.',points,Math.max(0,points/2),-12);
  if (points>0) deed(w,h,'peace-camp','Дипломат · набег предотвращён без потерь.',c.k);
}
function refuge(w,h,p,c) {
  p.embargo = due(w,12);
  end(w,h,p,c,'Жители и запасы укрыты. На 12 игровых часов закрыт обмен с соседями.',w.north.rules.truce);
}
function payRansom(w,h,p,c) {
  const r = w.north.rules;
  pay(h,c,'silver',r.ransom);
  end(w,h,p,c,'Уплачено серебра · '+r.ransom+'.',r.truce,10);
}
function freeFood(w,h,p) {
  const obligations = Object.values(p.contacts).reduce((s,l)=>s+(l.contract?.take==='provisions' ?
    l.contract.qty*l.contract.left : 0)+(l.dues ? l.dues.qty*l.dues.left : 0),0);
  return Math.max(0,h.stock.provisions-w.north.rules.protectedFood-obligations);
}
// A pact expiring before impact cannot reinforce the garrison. Quote the
// maximum at current stocks without revealing the rival's storage space.
function forecast(w,h,p,c) {
  const a = p.threat, at = Math.max(a.deadline,w.tick);
  const friends = Object.values(p.contacts).filter(l=>l.alliance>at).length;
  const support = Math.min(8,4*friends);
  const defence = hands(w,h)+support+(a.defend?2:0);
  const strength = Math.min(a.strength,c.warriors);
  const cap = Math.floor(freeFood(w,h,p)*w.north.rules.raidShare);
  const last = p.damage && at-p.damage.at<72 ? p.damage : null;
  const risk = defence>=strength ? 0 : Math.max(0,Math.floor(Math.min(cap,last?.left ?? cap,strength*3)));
  return {strength,defence,support,cap,last,risk};
}
function resolve(w,h,p,c) {
  const r = w.north.rules, a = p.threat;
  if (!pending(w,h,p,c) || !atlasRoute(w,c.k,h.capital,{limit:14}))
    return end(w,h,p,c,'Поход отменён. Условия на границе изменились.',r.truce);
  if (!a.defend && p.policy==='pay' && h.stock.silver>=r.ransom && c.stock.silver+r.ransom<=5000)
    return payRansom(w,h,p,c);
  if (!a.defend && p.policy!=='guard') return refuge(w,h,p,c);
  const {defence,strength,last,cap,risk} = forecast(w,h,p,c);
  if (defence>=strength) {
    deed(w,h,'watch','Защитник · граница удержана без наступления.',c.k);
    return end(w,h,p,c,'Набег отбит. Оборона '+defence+' против '+strength+'.',r.truce);
  }
  const taken = Math.max(0,Math.floor(Math.min(1000-c.stock.provisions,risk)));
  if (taken) {
    pay(h,c,'provisions',taken);
    p.damage = last ? {...last,left:last.left-taken} : {at:w.tick,left:cap-taken};
  }
  end(w,h,p,c,'Набег. Оборона '+defence+' против '+strength+'. Унесено провизии · '+taken+
    '. Назначьте работников в хозяйство или укрепите столицу.',r.truce,-8);
}

function returnCompany(w,h,c,id) {
  const u = w.companies[id];
  if (u && u.house===h.id && u.hired===c.id) {
    c.warriors += u.people;
    c.population += u.people;
    clearCompany(w,u);
    tell(w,h,'Наём окончен. Дружина вернулась в лагерь, её приказы сняты.',c.k,c);
  }
}
function hire(w,h,p,c) {
  const r = w.north.rules;
  pay(h,c,'silver',r.hire);
  const id = 'company-'+ ++w.serial;
  const people = Math.min(c.warriors,6);
  c.population -= people;
  c.warriors -= people;
  c.heavy = Math.min(c.heavy,c.warriors);
  placeCompany(w,{id,hired:c.id,house:h.id,origin:h.capital,k:h.capital,kind:'mercenaries',people,
    maximum:people,morale:80,supply:3,experience:0,formation:'line',commander:null,orders:[]});
  p.contacts[c.id].hire = {id,until:due(w,r.hireHours)};
  end(w,h,p,c,'Нанято воинов · '+people+'. Возврат через '+r.hireHours+' ч.',r.truce,10);
}
function obligations(w,h,p,c,l) {
  if (l.hire && (w.result || w.tick>=l.hire.until || l.war)) {
    returnCompany(w,h,c,l.hire.id);
    delete l.hire;
  }
  const d = l.dues;
  if (!d || d.due>w.tick) return;
  if (!live(w,c) || c.lord || l.war || h.stock.provisions<d.qty || c.stock.provisions+d.qty>1000) {
    delete l.dues;
    shift(w,h,c,'Поставка отменена. Новый поход потребует отдельного предупреждения.',-8,-10,8);
    return;
  }
  pay(h,c,'provisions',d.qty);
  d.due += 12;
  tell(w,h,'Исполнена поставка в лагерь · '+d.qty+' провизии.',c.k,c);
  if (!--d.left) {
    delete l.dues;
    l.peace = due(w,72);
    shift(w,h,c,'Снабжение выполнено. Мир ещё на три дня.',20,10,-10);
  }
}

export function threatTick(w,h,p) {
  const n = w.north, r = n.rules, now = w.tick;
  const rivals = Object.keys(p.contacts).map(id=>n.clans[id]).filter(c=>c.kind==='raven');
  if (!rivals.length) return;
  p.peak = Math.max(p.peak,military(w,h) + ownedCities(w,h.id).length*4 + ownedOutposts(w,h.id).length*2 +
    Math.min(20,Math.floor((h.productionTotals?.timber ?? 0)/150)));
  for (const c of rivals) obligations(w,h,p,c,p.contacts[c.id]);
  if (p.threat) {
    const c = n.clans[p.threat.clan];
    if (!pending(w,h,p,c) || p.threat.deadline<=now) resolve(w,h,p,c);
    return;
  }
  for (const c of rivals) {
    const l = p.contacts[c.id];
    const big = n.regions[c.seat].raidUntil>now;
    if (now*rate-l.found<rate || l.war || c.lord || ceasefire(w,l) || p.truce>now) continue;
    if (!l.tracks) {
      l.tracks = now;
      tell(w,h,'Следы у лагеря · '+c.name+' (ИИ). Можно договориться о мире до похода.',c.k,c);
      continue;
    }
    const wait = w.solo ? r.warning : Math.max(r.warning, Math.ceil(r.realMinutes*60000/n.step));
    if (now+wait>=finalTick(w) || now-l.tracks<2 || c.pressure || c.sortie ||
        !canThreaten(w,h,p,c,l) || !atlasRoute(w,c.k,h.capital,{limit:14})) continue;
    const interest = c.traits.aggression + Math.min(35,p.peak) + l.tension + (big?60:0) - l.relation -
      Math.min(25,hands(w,h)) + Math.min(25,Math.floor(now/24));
    if (interest<30 || (l.warned && !big && now-l.warned<120)) continue;
    c.pressure = h.id;
    l.warned = now;
    const strength = Math.min(c.warriors,Math.max(3,Math.floor(4+p.peak/6)+(big?3:0)));
    p.threat = {clan:c.id,issued:now,deadline:now+wait,strength,big};
    tell(w,h,'Ультиматум · '+c.name+' (ИИ). До решения '+wait+' игровых часов. Проверьте условия набега.',c.k,c);
    return;
  }
}

export function threatView(x,contacts) {
  const {w,n,p,h,r,choice,notice} = x;
  const list = policies.map(([id,label,detail])=>choice('policy/'+id,{id,label,
    detail:(w.solo ? (p.threat?'Сработает на ходу '+p.threat.deadline+'. ':'В конце срока ультиматума. ') : '')+
      (id==='pay' ? detail+' Выкуп · '+r.ransom+' серебра за предупреждение.' : detail)},
  ()=>{p.policy=id; tell(w,h,(w.solo?'Ответ на набег без приказа · ':'В ваше отсутствие · ')+label+'.');}));
  const a = p.threat;
  if (!a) return list;
  const c = n.clans[a.clan];
  if (a.deadline<=w.tick || !pending(w,h,p,c)) return list;
  const options = [];
  function add(id,label,fields,run) {
    const option = choice('raid/'+c.id+'/'+id,{id,group:'talk',label,until:a.deadline,...fields},run,a.issued);
    options.push(option);
  }
  const truce = 'Перемирие на '+r.truce+' игровых часов.';
  const silver = amount => missing(h.stock,'silver',amount) || (c.stock.silver+amount>5000 && 'Казна полна. Предложите припасы.');
  const food = amount => missing(h.stock,'provisions',amount) || (c.stock.provisions+amount>1000 && 'Амбары полны. Попросите отсрочку.');
  add('defer','Попросить отсрочку',{primary:!a.defend,cost:'Без платы и боя',effect:truce,risk:'Обмен с соседями закрыт на 12 игровых часов.'},
    ()=>refuge(w,h,p,c));
  add('ransom','Заплатить выкуп',{cost:r.ransom+' серебра',effect:truce,disabled:silver(r.ransom)},()=>payRansom(w,h,p,c));
  add('hire','Нанять дружину',{cost:r.hire+' серебра, затем 4 в час',effect:'До 6 воинов у столицы на '+r.hireHours+' ч. '+truce,
    risk:'По истечении срока приказы снимаются. Только походы и оборона против ИИ.',disabled:silver(r.hire) ||
      (c.warriors<3 && 'Лагерь потерял дружину. Попросите отсрочку.')},()=>hire(w,h,p,c));
  add('food','Передать припасы',{cost:r.levy+' провизии',disabled:food(r.levy),effect:truce},()=>{
    pay(h,c,'provisions',r.levy);
    end(w,h,p,c,'Отдано провизии · '+r.levy+'.',r.truce,10);
  });
  const batch = r.levy/2;
  add('dues','Снабжать лагерь',{cost:batch+' провизии сейчас и два раза каждые 12 ч.',disabled:food(batch),
    effect:'После последней поставки мир на 72 ч.',risk:'Срыв снижает доверие на 10.'},()=>{
    pay(h,c,'provisions',batch);
    p.contacts[c.id].dues = {qty:batch,due:w.tick+12,left:2};
    end(w,h,p,c,'Периодические поставки начаты.',r.truce,10);
  });
  add('parley','Заручиться словом правителя',{cost:'3 влияния',effect:'Перемирие 72 ч.',disabled:h.accounts.influence<3 &&
    'Накопите 3 влияния в столице или договоритесь об отсрочке.'},()=>{
    h.accounts.influence -= 3;
    end(w,h,p,c,'Правитель дал слово.',72,15);
  });
  if (!a.defend) add('defend','Отказать и укрепить границу',{effect:'Оборона +2 на этот набег. Можно передумать до срока.',
    risk:'При прорыве пострадают открытые запасы.'},()=>{a.defend=true; tell(w,h,'Граница укреплена. Дождитесь исхода.',c.k,c);});
  const status = a.defend ? 'Оборонять границу' : policies.find(row=>row[0]===p.policy)[1];
  const {strength,defence,support,risk} = forecast(w,h,p,c);
  const guard = defence>=strength ? 'Сейчас обороны достаточно.' : 'Потеря провизии при текущих запасах до '+risk+'.';
  notice('raid-'+c.id,'Ультиматум · '+c.name,(a.big?'Большой поход. ':'')+
    'Налётчики требуют припасы со столицы. Сила похода '+strength+', оборона '+defence+(support?' (союзники +'+support+')':'')+
    '. Подведите гарнизон или откройте военные действия у лагеря.',c.k,c,options,a.deadline,
    status+'. '+(a.defend || p.policy==='guard' ? guard :
      p.policy==='pay' ? 'Списать '+r.ransom+' серебра, иначе укрыть жителей.' : 'Обмен остановится на 12 игровых часов, запасы сохранятся.'),true);
  contacts.find(v=>v.id===c.id)?.actions.unshift(...options);
  return list;
}
