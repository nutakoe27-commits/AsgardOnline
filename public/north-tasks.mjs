import { finalTick } from './kingdom-season.mjs';
// A court escrows one reward for one need. Discovery never reveals the
// coordinates of a resource; the scout must actually reach the frontier.
import { allowed, deed, due, full, live, missing, pay, ready, shift, tell } from './north-core.mjs';
import { materials } from './kingdom-economy.mjs';
import { distance } from './league-map.mjs';

export const taskRules = { bounty:12, reliefFood:30, reliefIron:6, newLand:8, guardHours:2, rest:48 };
const label = { provisions:'Пополнить запасы провизии', iron:'Доставить железо', survey:'Разведать окрестности',
  defence:'Охранять поселение', route:'Восстановить торговый путь' };
function objective(w,c) {
  const d = w.north.regions[c.seat], r = w.north.rules;
  if (d.conflict?.phase==='blockade' && d.conflict.defender===c.id)
    return { kind:'route', goal:r.guardHours, issue:d.conflict.id };
  if (d.shortage?.phase==='hunger' && d.shortage.target===c.id) return null;
  if (c.pressure || c.kind==='raven') return null;
  if (d.clans.some(id=>w.north.clans[id].sortie?.target===c.id)) return { kind:'defence',goal:r.guardHours };
  if (c.stock.provisions<100) return {kind:'provisions',goal:r.reliefFood,limit:100};
  if (c.stock.iron<15) return {kind:'iron',goal:r.reliefIron,limit:15};
  if (!c.surveyed) return {kind:'survey',goal:r.newLand};
  return null;
}
function close(w,c,success,reason) {
  const a = c.task, h = w.houses[a.actor];
  if (success) {
    h.stock.silver+=a.reserve;
    shift(w,h,c,'Поручение выполнено · '+label[a.kind]+'. Серебро +'+a.reserve+'.',20,10,-10);
    deed(w,h,'errand-'+c.id+'-'+a.kind,'Поручение · '+label[a.kind]+' для «'+c.name+'».',c.k,7);
    if (a.kind==='survey') c.surveyed=true;
    if (a.kind==='route') {
      const current = w.north.regions[c.seat].conflict;
      if (current?.id===a.issue) { current.pressure-=10; current.restored=true; }
    }
    if (a.kind==='defence') c.guardUntil=due(w,12);
  } else {
    c.stock.silver+=a.reserve;
    if (h) tell(w,h,'Поручение закрыто · '+reason+'. Заказчик вернул резерв.',c.k,c);
  }
  c.rest=due(w,w.north.rules.rest);
  delete c.task;
}
export function taskTick(w,c) {
  const n = w.north, a = c.task;
  if (!a) return;
  const h = w.houses[a.actor], l = n.players[a.actor]?.contacts[c.id];
  if (!live(w,c) || !h || !l || c.lord || l.war || w.tick>=a.deadline || w.result)
    return close(w,c,false,'срок или условия изменились');
  if (a.limit && c.stock[a.kind]>=a.limit+a.sent) return close(w,c,false,'нехватка устранена');
  if (a.kind==='route' && n.regions[c.seat].conflict?.phase!=='blockade')
    return close(w,c,false,'блокада уже снята');
  if (a.kind==='defence' || a.kind==='route') {
    const unit = w.companies[a.unit];
    if (unit?.house===h.id && unit.supply && distance(unit.k,c.k)<=1) a.sent=Math.min(a.sent+1,a.goal);
    else a.sent=0;
  }
}
function progress(x,c,a) {
  if (a.kind!=='survey') return a.sent;
  return Math.min(a.goal,Object.keys(x.h.seen).reduce((sum,k)=>sum+
    Number(!a.start[k] && distance(c.k,Number(k))<=8),0));
}
export function taskView(x,c,l,actions) {
  const {w,h,r,choice,notice} = x, a=c.task;
  const blocked=allowed(x,c,l);
  if (a && a.actor!==h.id || c.lord) return;
  const order = a || (!(c.rest>w.tick) && c.stock.silver>=r.bounty && objective(w,c));
  if (!order || (!a && blocked)) return;
  const {kind,goal} = order;
  const need = !!materials[kind], guard = kind==='defence' || kind==='route';
  const unit = guard && ready(x,c.k);
  const title = label[kind];
  const what = need ? materials[kind]+' · '+goal : guard ? 'Охранять город без отрыва от поста · '+goal+' ч.' :
    'Откройте '+goal+' новых гексов в пределах 8 от поселения.';
  const sum = a ? progress(x,c,a) : 0;
  const remaining = goal-sum;
  const reward = 'Серебро +'+r.bounty+', отношение +20.';
  const suffix=c.id+'/task/';
  if (!a) {
    actions.push(choice(suffix+'take',{id:'take',group:'tasks',label:title,detail:what,effect:reward,
      terms:'Срок с принятия · '+r.promiseHours+' игровых часов.',
      disabled: (guard && !unit && 'Подведите боевую дружину с припасами.') ||
        (w.tick+r.promiseHours>=finalTick(w) && 'Сезон подходит к концу. Новые поручения откроются в следующем.') },
    ()=>{
      c.stock.silver-=r.bounty;
      c.task={...order,sent:0,reserve:r.bounty,actor:h.id,deadline:due(w,r.promiseHours),unit:unit?.id};
      if (kind==='survey') c.task.start=Object.fromEntries(Object.keys(h.seen).filter(k=>distance(Number(k),c.k)<=8).map(k=>[k,true]));
      tell(w,h,'Принято поручение · '+title+'. Срок '+r.promiseHours+' игровых часов.',c.k,c);
    },[kind,c.rest||0,unit?.id].join('-')));
    return;
  }
  const opts = [], size=need ? Math.min(remaining,Math.floor(h.stock[kind])) : 0;
  const item = (id,name,fields,run) => opts.push(choice(suffix+id,{id,group:'tasks',label:name,until:a.deadline,...fields},run,
    [kind,sum,size].join('-')));
  item('deliver',need?'Доставить припасы':'Доложить о выполнении',{detail:what,primary:true,effect:size===remaining ? reward :
    'Прогресс '+(sum+size)+' / '+goal+'. Награда после полной поставки.',cost:need?size+' · '+materials[kind].toLowerCase():'',
    disabled:blocked || (need ? !size && missing(h.stock,kind,1) : remaining && 'Выполните поручение до конца.') ||
      (size===remaining && full(x,'silver',a.reserve))},
  ()=>{
    if (need) pay(h,c,kind,size);
    a.sent=sum+size;
    if (a.sent===goal) close(w,c,true);
    else tell(w,h,'Частичная поставка · '+a.sent+' / '+a.goal+'.',c.k,c);
  });
  item('cancel-task','Отказаться от поручения',{risk:'Уже переданные припасы не возвращаются.'},()=>close(w,c,false,'ваш отказ'));
  actions.push(...opts);
  notice('task-'+c.id,title,what+' Выполнено '+sum+' / '+goal+'. '+reward,c.k,c,opts,a.deadline,
    'Заказчик освободит резерв. Частичные поставки останутся в поселении.');
}
