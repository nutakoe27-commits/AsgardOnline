import { capacityOf, takeLoss } from './kingdom-engine.mjs';
import { ownedCompanies } from './kingdom-index.mjs';
import { gainRegard } from './kingdom-season.mjs';
import { battlePreview, battleResult } from './kingdom-war.mjs';
import { practise } from './kingdom-progress.mjs';
import { regionSeat } from './north-land.mjs';
import { age, allowed, deed, due, full, missing, near, pay, ready, shift, tell } from './north-core.mjs';

export function grantMine(w,h,s,share,until,method) {
  s.controller = h.id;
  s.expires = until;
  s.share = share;
  s.leaseType = method;
  s.leases = (s.leases || 0)+1;
  s.delivered = 0;
  const p = w.north.players[h.id];
  p.disputes[s.k] = 'settled';
  if (p.contacts[s.owner]?.dispute?.k===s.k) delete p.contacts[s.owner].dispute;
  const text = 'Права на добычу · '+method+'. Доля '+share+'%.';
  tell(w,h,text,s.k);
  deed(w,h,'mine','Железо Севера · '+method+'.',s.k);
  if (method!=='Обмен участков' && !p.awards['mine-'+s.k]) {
    p.awards['mine-'+s.k]=true;
    practise(h,'mines');
  }
}
function releaseMine(w,s) {
  const h = w.houses[s.controller];
  if (h) tell(w,h,'Права на добычу завершены. Получено железа · '+s.delivered+'.',s.k);
  delete s.watch;
  delete s.full;
  delete s.controller;
  delete s.share;
  delete s.leaseType;
  delete s.expires;
  delete s.delivered;
}
export function collectMines(w,region) {
  for (const k of region.sites) {
    const s = w.north.sites[k];
    if (s?.kind!=='mine' || !s.controller || !w.houses[s.controller]) continue;
    const h = w.houses[s.controller], c = w.north.clans[s.owner];
    if (s.watch && !ready({units:ownedCompanies(w,h.id)},k)) {
      tell(w,h,'Караул ушёл или исчерпал припасы. Оплата за охрану прекращена.',k);
      releaseMine(w,s);
      continue;
    }
    if (c && !s.occupiedBy && !(s.blockedUntil>w.tick)) {
      // The independent economy omits a leased mine. The same ore cannot be
      // harvested again by another claimant, or by the plot worker system.
      const total = w.north.rules.revenue, quota = total*s.share/100;
      const given = Math.max(0,Math.min(quota,capacityOf(w,h).iron-h.stock.iron));
      h.stock.iron += given;
      s.delivered += given;
      c.stock.iron += Math.max(0,Math.min(500-c.stock.iron,total-quota));
      if (!given && !s.full) tell(w,h,'Добыча приостановлена. Освободите место для железа.',k);
      s.full = !given;
    }
    if (!c || w.tick>=s.expires || w.result) releaseMine(w,s);
  }
}

export function mineView(x,view,s) {
  const {p,w,n,h,r,choice,notice} = x, {k} = s;
  const owner = n.clans[s.owner];
  if (!owner) return;
  const sponsor = n.clans['north-'+owner.seat+'-farm'];
  const friend = !p.awards['split-'+k] && sponsor?.firstDeal?.actor===h.id && sponsor.firstBuild!=null && p.contacts[sponsor.id];
  const known = p.contacts[s.owner];
  const partner = known ? owner : friend && sponsor;
  const l = partner && p.contacts[partner.id];
  const my = s.controller===h.id;
  if (my || (view.visible && s.controller)) {
    view.contested = false;
    view.controller = my ? 'self' : 'foreign';
    view.name = 'Железная шахта';
    view.detail = my ? s.leaseType+'. Ваша доля '+s.share+'% · '+(r.revenue*s.share/100)+
      ' железа в час. Получено '+s.delivered+'. '+
      (w.solo && s.expires===Number.MAX_SAFE_INTEGER ? 'Бессрочные права.' : 'Осталось '+(s.expires-w.tick)+' ч.')+
      ' Строительство на участке закрыто.' :
      'Участок уже разрабатывается. Соглашение временное.';
    return;
  }
  if (!view.visible && !friend && !known) return;
  if (s.controller || s.occupiedBy) {
    view.detail = 'Права недоступны. Уточните обстановку на месте.';
    return;
  }
  view.detail = 'Жила даёт '+r.revenue+' железа в час. Право на добычу отдельно от владения землёй. '+
    (l?'Обсудите условия с соседями.':'Найдите владельца или помогите земледельцам построить амбар.');
  if (!l || p.disputes[k]==='waived') return;
  const closed = allowed(x,partner,l) || p.contacts[owner.id]?.war && 'Завершите войну мирным договором.' || owner.lord && owner.lord!==h.id && 'Сменился хозяин участка. Найдите другую шахту.';
  function add(id,label,fields,run) {
    view.actions.push(choice('mine/'+k+'/'+id,{id,group:'talk',label,...fields,disabled:closed || fields.disabled || null},
      run,[s.owner,s.leases||0,owner.lord||'',partner.id,fields.version||0].join('-')));
  }
  const until = due(w,r.lease), span = until-w.tick;
  const terms = 'На '+span+' ч. Земля и застройка остаются за владельцем. Затем добыча возвращается к нему.';
  add('split','Разделить добычу',{primary:true,terms,effect:'Поровну, вам и владельцу по '+(r.revenue/2)+' железа в час.',
    cost:friend?'В счёт помощи с амбаром':'10 древесины',disabled:!friend && (missing(h.stock,'timber',10) ||
      (owner.stock.timber>990 && 'Нет места у владельца. Предложите серебро.'))},()=>{
    if (!friend) pay(h,owner,'timber',10);
    grantMine(w,h,s,50,until,'Совместная разработка');
    if (!p.awards['split-'+k]) {
      p.awards['split-'+k]=true;
      shift(w,h,partner,'Спор о железе улажен.',10,5,-12);
    }
  });
  const price = r.purchase;
  add('buy','Выкупить право добычи',{cost:price+' серебра',effect:'Вся добыча · '+r.revenue+' в час.',terms,
    disabled:missing(h.stock,'silver',price) || owner.stock.silver+price>5000 && 'Казна полна. Предложите совместную добычу.'},()=>{
    pay(h,owner,'silver',price);
    grantMine(w,h,s,100,until,'Выкуп');
  });
  const other = Object.keys(p.disputes).map(key=>n.sites[key]).find(site=>site?.controller===h.id && !site.watch && site.k!==k);
  add('swap','Обменять участки',{detail:'Перенести свои действующие права с другой жилы. Срок и доля сохранятся.',
    version:other?.k, disabled:!other && 'Сначала получите права на другую жилу.'},()=>{
    const {share,expires} = other;
    releaseMine(w,other);
    grantMine(w,h,s,share,expires,'Обмен участков');
  });
  add('watch','Охранять разработки',{detail:'Разместите боевую дружину с припасами у жилы.',
    effect:'Вся добыча до 24 ч. Выплаты прекратятся при уходе караула или потере снабжения.',disabled:!ready(x,k) && 'Подведите боевую дружину на соседний гекс.'},()=>{
    grantMine(w,h,s,100,due(w,24),'Плата за охрану');
    s.watch=true;
    if (!p.awards['watch-'+k]) {
      p.awards['watch-'+k]=true;
      shift(w,h,partner,'Выставлен караул.',12,5,-5);
    }
  });
  add('yield','Уступить жилу',{effect:'Снять свою претензию до конца сезона. Отношение +10.'},()=>{
    p.disputes[k]='waived';
    if (known?.dispute?.k===k) delete known.dispute;
    shift(w,h,partner,'Владение признано.',10,8,-20);
  });
  if (known && !l.dispute) add('contest','Оспорить право',{effect:'Напряжённость +20. Новые действия откроются в переговорах.',
    risk:'Если стороны не договорятся, возможен конфликт.',disabled:p.disputes[k]==='claim' && 'Претензия уже заявлена. Перейдите к клану.'},()=>{
    p.disputes[k]='claim';
    l.dispute = {k,stage:1,at:w.tick};
    shift(w,h,owner,'Подана претензия на шахту.',-5,-2,20);
  });
  if (friend || age(w,p)>=12) notice('mine-'+k,'Спор за железо',friend ?
    'За помощь с амбаром земледельцы договорились о разделе добычи.' : view.detail,k,partner,view.actions,null,
  'Исключительных прав нет. Другой клан может занять жилу.');
}

export function expeditionView(x,view,s) {
  if (!view.visible) return;
  const { w,n,p,h,choice,notice } = x, {k,kind} = s;
  const faith = n.clans['north-'+regionSeat(k)+'-faith'];
  const contact = p.contacts[faith.id];
  const record = p.expeditions[k] ?? {};
  const scout = near(x,k,2).find(u=>u.kind==='scout');
  const unit = ready(x,k);
  const close = near(x,k).length;
  function add(id,label,fields,run) {
    view.actions.push(choice('site/'+k+'/'+id,{id,group:'tasks',label,...fields},()=>{
      const entry = p.expeditions[k] ??= {};
      run(entry);
    },[s.looted||false,s.awake||false,s.guards||0,unit?.id,unit?.people].join('-')));
  }
  const need = !close && 'Подведите снабжённую дружину на соседний гекс.';
  if (kind==='ruin' || kind==='shrine') {
    const lore = kind==='ruin';
    view.detail = record.done ? 'Ваше открытие записано в сагу.' : lore ?
      'Писания старого поселения. Каждый дом изучает их один раз.' : 'Хранители принимают дары. Один обряд для каждого дома.';
    if (!record.done) add('study',lore?'Изучить письмена':'Поднести дар',{primary:true,
      cost:lore?'Без платы':'10 серебра',disabled:need || !lore && missing(h.stock,'silver',10),
      effect:lore?'Знания +8':'Благосклонность +8, расположение Фрейи +10.'},entry=>{
      entry.done = true;
      if (lore) h.accounts.knowledge+=8;
      else {
        h.stock.silver-=10;
        h.accounts.favour+=8;
        gainRegard(h,'freyja',10);
        if (contact) shift(w,h,faith,'Дары у святилища.',10,10,-10);
      }
      const text = lore?'Расшифрованы древние письмена.':'Святилище · принесены дары.';
      tell(w,h,text,k);
      deed(w,h,'sacred-'+k,text,k);
    });
    return;
  }
  view.detail = (s.looted?'Общая реликвия уже взята. ' : 'Одна реликвия на весь мир. ')+
    (record.studied?'Вы уже изучили руны.':'Каждый клан может отдельно исследовать руны.');
  if (!record.studied) add('scout','Осторожно осмотреть',{primary:true,effect:'Знания +5. Откроется состояние стражи.',
    disabled:!scout && 'Нужны разведчики с припасами в пределах двух гексов.'},entry=>{
    entry.studied=true;
    h.accounts.knowledge+=5;
    practise(h,'discoveries');
    tell(w,h,'Курган разведан. Стражей · '+(s.looted?0:s.guards??(s.awake?5:3))+'.',k);
    deed(w,h,'scout-'+k,'Исследователь · прочитаны руны кургана.',k);
  });
  if (record.studied && !record.reported) add('report','Передать сведения хранителям',{effect:'Влияние +4. Отношение +15.',
    disabled:!contact && 'Откройте поселение хранителей в этом округе.'},entry=>{
    entry.reported=true;
    h.accounts.influence+=4;
    shift(w,h,faith,'Получены сведения о кургане.',15,10,-8);
  });
  function treasure(entry,ritual) {
    s.looted=true;
    s.awake=false;
    entry.won=true;
    (h.relics??={})['north-'+k]={name:'Фибула предков',description:'Найдена в древнем кургане Севера.'};
    h.accounts.favour+=5;
    gainRegard(h,'freyja',12);
    deed(w,h,'barrow-'+k,ritual?'Избранник богов · стража упокоена обрядом.':'Стража кургана повержена.',k,18);
    tell(w,h,'Получена реликвия · Фибула предков. Благосклонность +5.',k);
  }
  if (!s.looted) {
    add('ritual','Успокоить стражей',{cost:'15 серебра и 5 знаний',effect:'Реликвия и +5 благосклонности.',
      disabled:need || missing(h.stock,'silver',15) || h.accounts.knowledge<5 && 'Изучите руны, чтобы получить 5 знаний.'},entry=>{
      h.stock.silver-=15;
      h.accounts.knowledge-=5;
      treasure(entry,true);
    });
    const guard = {k,kind:'draugr',house:'raiders',people:s.guards??(s.awake?5:3),morale:65,supply:3,formation:'line'};
    const preview = unit && battlePreview(w,unit,guard,false);
    add('fight','Сразиться с драуграми',{effect:'Уничтожьте стражу, чтобы забрать реликвию.',
      risk:preview?'Возможные потери '+preview.attacker.join('–')+'.':'Возможны потери воинов.',
      disabled:!unit && 'Подведите свободную боевую дружину с припасами.'},entry=>{
      const loss = battleResult(w,unit,guard,false);
      const town = takeLoss(w,unit,loss.attacker);
      s.guards=guard.people-loss.defender;
      tell(w,h,'Курган · потери '+loss.attacker+', стражи '+loss.defender+'.'+town,k);
      if (!s.guards && unit.people) {
        treasure(entry,false);
        p.pve++;
      }
    });
  }
  add('leave','Покинуть курган',{detail:'Скрыть предложение. Можно вернуться через карту.'},entry=>{entry.left=true;});
  if (!record.left && !s.looted) notice('barrow-'+k,s.awake?'Стража пробудилась':'Древний курган',view.detail,k,
    contact?faith:null,view.actions,null,'Реликвия останется доступна другим кланам.');
}
