import { finalTick } from './kingdom-season.mjs';
import { battlePreview, battleResult } from './kingdom-war.mjs';
import { takeLoss } from './kingdom-engine.mjs';
import { advanceClaim, claimClock, endWar } from './kingdom-pacts.mjs';
import { companiesAt } from './kingdom-index.mjs';
import { atlasRoute } from './kingdom-map.mjs';
import { allowed, ceasefire, deed, due, full, live, missing, near, pay, ready, shift, tell } from './north-core.mjs';
import { grantMine } from './north-sites.mjs';
import { subject } from './north-authority.mjs';

export const warRules = { disputeWait:1, warningWait:2, limitedHours:6, minimumClaim:6, victoryPoints:20, holdPoints:35,
  blockadePoints:10, occupationPoints:25, indemnity:30, campaignFee:10, occupationHours:3 };
const goals = {
  raid:['Набег','Добыча из оставшихся запасов после победы.'],
  border:['Пограничный спор','Удерживайте шахту шесть часов, чтобы требовать право на железо.'],
  trade:['Торговая война','Блокируйте путь в город, чтобы получить беспошлинный обмен.'],
  tribute:['Война за дань','Удерживайте город для вассального договора.'],
  conquest:['Большая война','Удерживайте город для присоединения. Потребуется управление.'],
};
const stages = ['Мир','Спор','Требование','Ультиматум'];
const terms = {coins:'Контрибуция',safe:'Прекращение набегов',mine:'Передача шахты',vassal:'Вассалитет',
  annex:'Присоединение',route:'Свободная торговля',loot:'Добыча'};
const needed = { coins:'coins',safe:'safe',mine:'mine',vassal:'vassal',annex:'vassal',route:'safe',loot:'coins' };
const points = a => Object.values(a.points).reduce((s,n)=>s+n,0);
const duration = (w,stage) => stage===3 ? w.north.rules.warningWait : w.north.rules.disputeWait;
function defender(c,k) {
  return { id:'north-guard-'+c.id, house:c.id, k, morale:75, supply:c.supply ?? 3, experience:0,
    kind:c.heavy>c.warriors/2?'spears':'levy', people:Math.max(1,Math.min(6,c.warriors)),formation:'line' };
}
function boundary(w,h,c,l) {
  return ceasefire(w,l) && 'Сначала дождитесь окончания соглашения о мире.' ||
    c.lord && 'Подчинённый клан защищён договором.' ||
    c.counterpart && c.counterpart!==h.id && 'Сосед уже участвует в конфликте. Дождитесь мира.' ||
    l.contract && 'Сначала завершите поставки в договорах.' ||
    h.arrival?.phase==='finale' && 'Финальная высадка допускает только мирные решения.' ||
    !live(w,c) && 'Цель утрачена. Осмотрите владения.' || null;
}
function end(w,h,c,l,text,peace=w.north.rules.truce) {
  const p=w.north.players[h.id];
  if (l.war) {
    const k=l.war.k;
    if (p.disputes[k]==='claim') delete p.disputes[k];
    endWar(w,h.id,c.id,l);
  } else if (l.dispute) {
    if (p.disputes[l.dispute.k]==='claim') delete p.disputes[l.dispute.k];
    delete l.dispute;
  }
  l.truce=due(w,peace);
  shift(w,h,c,text+' Перемирие на '+peace+' ч.',5,5,-30);
}
function defend(x,c,l,u) {
  const {w,h,p,r} = x, a=l.war;
  const target=defender(c,a.k);
  const loss=battleResult(w,u,target,false);
  const consequence=takeLoss(w,u,loss.attacker);
  const result=u.people>target.people-loss.defender;
  c.warriors=Math.max(0,c.warriors-loss.defender);
  c.population=Math.max(1,c.population-loss.defender);
  c.heavy=Math.min(c.heavy,c.warriors);
  a.last=w.tick;
  if (result) {
    a.points.battle=r.victoryPoints;
    if (!p.awards['battle-'+c.id]) { p.awards['battle-'+c.id]=true; p.pve++; }
    deed(w,h,'victory-'+c.id,'Победа над кланом «'+c.name+'» (ИИ).',a.k,8);
  }
  tell(w,h,(result?'Победа':'Отступление')+'. Потери дружины · '+loss.attacker+
    ', гарнизона · '+loss.defender+'.'+consequence,a.k,c);
}
function start(x,c,l,k,goal) {
  const {w,h,p,r} = x;
  h.stock.silver-=r.campaignFee;
  c.counterpart=h.id;
  l.war={...claimClock(h.id,c.id,k),goal,born:w.tick,until:due(w,r.warHours),phase:'limited',
    points:{battle:0,hold:0,blockade:0,occupation:0}};
  delete l.dispute;
  if (p.threat?.clan===c.id) {
    delete p.threat;
    delete c.pressure;
  }
  shift(w,h,c,'Ограниченный конфликт · '+goals[goal][0]+'.',-35,-15,30);
}

function garrison(w,actor,k) {
  return companiesAt(w,k).some(u=>u.house===actor && u.people>0 && u.supply>0 && u.kind!=='scout' && !u.hired);
}

// Only occupied objectives are indexed. A round trip between hourly ticks
// must break continuous control even if the same unit is back by the next hour.
export function checkOccupations(w) {
  const active=w.north.occupations;
  if (!active) return;
  for (const [k,{actor,rival}] of Object.entries(active)) {
    const s=w.north.sites[k], a=w.north.players[actor]?.contacts[rival]?.war;
    if (a?.k===Number(k) && s && garrison(w,actor,a.k)) continue;
    if (s?.occupiedBy===actor) delete s.occupiedBy;
    if (s?.blockedBy===actor) {
      delete s.blockedBy;
      delete s.blockedUntil;
    }
    if (a?.k===Number(k)) {
      a.held=0;
      a.points.hold=a.points.occupation=0;
      tell(w,w.houses[actor],'Контроль прерван. Верните снабжённую дружину на цель и заново начните удержание.',a.k);
    }
    delete active[k];
  }
}

export function warTick(w,h,c,l) {
  const a=l.war, r=w.north.rules;
  if (!a) {
    if (l.dispute && (l.dispute.at+24<=w.tick || w.result))
      end(w,h,c,l,'Срок требования истёк без военных действий.',12);
    return;
  }
  const s=w.north.sites[a.k];
  if (!s || s.owner!==c.id || s.controller && s.kind==='mine' || c.lord || !live(w,c))
    return end(w,h,c,l,'Цель утрачена. Претензия снята.');
  if (ceasefire(w,l) || w.result || w.tick>=a.until)
    return end(w,h,c,l,'Конфликт завершён без взысканий.');
  const guard = garrison(w,h.id,a.k);
  const holding = guard && s.occupiedBy===h.id;
  if (advanceClaim(a,holding)) a.points.hold=r.holdPoints;
  else if (!holding) {
    if (s.occupiedBy===h.id) delete s.occupiedBy;
    a.points.hold=0;
    a.points.occupation=0;
  }
  if (holding && w.tick>=a.born+r.limitedHours && a.phase==='limited') {
    a.phase='war';
    tell(w,h,'Ограниченный конфликт перешёл в войну за заявленную цель.',a.k,c);
  }
  if (s.kind!=='mine' && holding && a.held>=r.occupationHours && a.phase==='war') a.points.occupation=r.occupationPoints;
  if (s.blockedBy===h.id && s.blockedUntil>=w.tick) {
    if (guard) a.points.blockade=r.blockadePoints;
    else { delete s.blockedBy; delete s.blockedUntil; }
  }
}

function peaceTerms(x,c,l,a,s,add) {
  const {w,h,r}=x;
  const held = s?.occupiedBy===h.id && garrison(w,h.id,a.k);
  const values = [['coins'],['safe'],['safe','coins']];
  if (a.goal==='border') values.push(['mine'],['mine','coins'],['vassal']);
  if (a.goal==='raid') values.unshift(['loot']);
  if (a.goal==='trade') values.unshift(['route']);
  if (a.goal==='tribute') values.unshift(['vassal']);
  if (a.goal==='conquest') values.unshift(['annex']);
  const loot=Math.min(40,Math.floor(c.stock.provisions*.1));
  for (const list of values) {
    const need = list.reduce((total,t)=>total+r.terms[needed[t]],0);
    const name=list.map(t=>terms[t]).join(' и ');
    const facts = {coins:r.indemnity+' серебра из казны противника.',safe:'Без набегов 120 ч.',
      mine:(w.solo?'Бессрочные права на добычу.':'Вся добыча до конца сезона.')+' Земля остаётся у прежнего владельца.',
      vassal:'Дань до '+r.tribute+' серебра в сутки.',annex:'Управление +'+r.annex+'. Доход от владения.',
      route:'Равные цены на 120 ч.',loot:loot+' провизии.'};
    const disabled = a.goal==='border' && list.includes('vassal') ?
      'Подчинение требует '+need+' очков и захвата города в войне за дань. Здесь решается пограничный спор.' :
      points(a)<need ? 'Нужно '+need+' очков, есть '+points(a)+'. Выиграйте бой или удерживайте цель.' :
      list.includes('coins') && (c.stock.silver<r.indemnity && 'У соседа недостаточно серебра. Выберите мир без выплаты.' ||
        full(x,'silver',r.indemnity)) ||
      list.includes('loot') && (!loot && 'Нет припасов для захвата.' || full(x,'provisions',loot)) ||
      list.includes('mine') && (!held || !a.points.hold || s.controller) && 'Необходимо удерживать свободную шахту.' ||
      list.includes('route') && !a.points.blockade && 'Нужна фактическая блокада торгового пути.' ||
      (list.includes('annex') || list.includes('vassal')) && (!held || !a.points.occupation || c.lord) && 'Необходим контроль поселения.';
    add('peace-'+list.join('-'),name,{cost:need+' очков войны',effect:list.map(t=>facts[t]).join(' '),
      terms:'Мир наступит сразу. Остаток счёта сгорает.',disabled},()=>{
      for (const t of list) {
        if (t==='coins') pay(c,h,'silver',r.indemnity);
        if (t==='loot') pay(c,h,'provisions',loot);
        if (t==='mine') grantMine(w,h,s,100,finalTick(w),'Мирный договор');
        if (t==='route') l.trade=due(w,120);
        if (t==='vassal' || t==='annex') subject(w,h,c,l,t);
      }
      deed(w,h,'victor-'+c.id,'Завоеватель · '+name+' по мирному договору.',a.k,14);
      end(w,h,c,l,'Достигнут мир · '+name+'.',list.includes('safe')?120:r.truce);
    },[points(a),list.includes('loot')?loot:0].join('-'));
  }
}

export function warView(x,c,l,v) {
  const {w,h,p,n,choice,r} = x;
  const a=l.war, d=l.dispute, k=a?.k ?? d?.k ?? c.k, s=n.sites[k];
  if ((a || d) && h.seen[k]) v.goalK=k;
  function add(id,label,fields,run,rev='') {
    const item=choice(c.id+'/war/'+id,{id,label,group:'war',...fields},run,
      [a?.born,d?.at,d?.stage,k,s?.owner,s?.leases||0,c.lord||'',rev].join('-'));
    v.actions.push(item);
    return item;
  }
  if (!a) {
    const blocked=boundary(w,h,c,l);
    if (!d) {
      for (const [goal,[label,detail]] of Object.entries(goals)) {
        const mine = goal==='border' && n.regions[c.seat].sites.map(k=>n.sites[k])
          .find(t=>t.kind==='mine' && t.owner===c.id && p.known[t.k] && p.disputes[t.k]!=='waived' && !t.controller);
        add('claim-'+goal,label,{detail,effect:'Заявить претензию. Напряжённость +20.',
          disabled:blocked || (goal==='border' && !mine && 'Разведайте спорную жилу клана.') ||
            (goal==='trade' && c.kind!=='port' && 'Выберите торговый порт.') ||
            (c.kind==='raven' && goal==='conquest' && 'Для лагеря доступна дань или операция.')},()=>{
          const site=mine || s;
          p.disputes[site.k]='claim';
          l.dispute={k:site.k,stage:1,at:w.tick,goal};
          shift(w,h,c,'Спор · '+label+'.',-5,0,20);
        },mine?.k);
      }
      if (p.threat?.clan===c.id && !blocked) {
        const u=ready(x,c.k);
        const item=add('camp','Операция против лагеря',{cost:r.campaignFee+' серебра',risk:'Прямой конфликт с налётчиками.',
          disabled:!u && 'Подведите боевую дружину к лагерю.' || missing(h.stock,'silver',r.campaignFee)},
        ()=>start(x,c,l,c.k,'raid'));
        x.events.find(e=>e.id==='raid-'+c.id)?.actions.push(item);
      }
    } else {
      const goal=d.goal || 'border';
      const next = ['','Предъявить требование','Направить ультиматум','Начать ограниченный конфликт'][d.stage];
      v.status = stages[d.stage]+' · '+goals[goal][0];
      const wait=d.at+duration(w,d.stage)-w.tick;
      const invalid = s?.owner!==c.id || s.kind==='mine' && s.controller;
      const disabled = blocked || invalid && 'Цель сменила владельца. Отзовите требование.' ||
        wait>0 && 'Соседу нужно время на ответ. Осталось '+wait+' ч.' ||
        d.stage===3 && (missing(h.stock,'silver',r.campaignFee) || !atlasRoute(w,c.k,k,{limit:16}) && 'Проход закрыт.');
      add(d.stage===3?'declare':'escalate',next,{disabled,primary:true,until:due(w,Math.max(0,d.at+24-w.tick)),
        risk:d.stage===3?'Отношение −35. Возможны потери.':'Напряжённость +15. Без вашего приказа война не начнётся.',
        cost:d.stage===3?r.campaignFee+' серебра':''},()=>{
        if (d.stage===3) return start(x,c,l,k,goal);
        d.stage++;
        d.at=w.tick;
        shift(w,h,c,stages[d.stage]+'.',-5,-2,15);
      });
      add('withdraw','Отозвать требование',{effect:'Снизить напряжённость. Перемирие 12 часов.'},()=>end(w,h,c,l,'Претензия снята.',12));
    }
    return;
  }
  const occupying = s?.occupiedBy===h.id;
  const u = near(x,k,1).filter(unit=>unit.kind!=='scout' && !unit.hired && !unit.orders.length)
    .sort((left,right)=>Number(right.k===k)-Number(left.k===k))[0];
  v.status=(a.phase==='war'?'Война':'Ограниченный конфликт')+' · '+goals[a.goal][0];
  const b=a.points;
  v.score=points(a)+' · бой '+b.battle+', удержание '+b.hold+' ('+a.held+'/'+a.required+
    ' ч.), блокада '+b.blockade+', оккупация '+b.occupation+'.';
  const unitBlock = !u && 'Подведите свободную боевую дружину с припасами к цели.';
  if (!b.battle && c.warriors) {
    const target=defender(c,k);
    const preview=u && battlePreview(w,u,target,false);
    add('strike','Атаковать гарнизон',{primary:true,until:a.until,
      disabled:unitBlock || a.last===w.tick && 'Дождитесь следующего игрового часа.',
      risk:preview?'Ваши потери '+preview.attacker.join('–')+', гарнизон '+preview.defender.join('–')+'.':'Возможны потери воинов.',
      effect:'Победа даёт '+r.victoryPoints+' очков.'},()=>defend(x,c,l,u),[u?.id,u?.people,target.people,c.supply].join('-'));
  }
  const onSite=u?.k===k;
  const control = unitBlock || !onSite && 'Поставьте дружину непосредственно на цель.' ||
    !b.battle && c.warriors>0 && 'Сначала одержите победу над гарнизоном.';
  function track() {
    (n.occupations??={})[k]={actor:h.id,rival:c.id};
  }
  if (!occupying) add('hold','Удерживать цель',{until:a.until,disabled:control || s.occupiedBy && 'Земля уже занята.',
    effect:'За шесть часов удержания +35.'+(s.kind!=='mine'?' Оккупация в войне ещё +25.':''),
    detail:'Нужны припасы на все шесть часов. Проложите дорогу или постройте лагерь поблизости.'},()=>{track(); s.occupiedBy=h.id;});
  if (!b.blockade) add('blockade','Перекрыть путь',{until:a.until,disabled:control,
    effect:'После часа блокады +10. Производство на участке остановится на шесть часов.'},()=>{
    track();
    s.blockedUntil=due(w,6);
    s.blockedBy=h.id;
  });
  peaceTerms(x,c,l,a,s,add);
  add('white','Мир без требований',{effect:'Отказаться от взысканий и снять оккупацию.'},()=>end(w,h,c,l,'Мир без требований.'));
}
