import { finalTick } from './kingdom-season.mjs';
// Regional decisions are shared. Diplomatic consequences are personal:
// only an identified envoy can sign a charter with a human player.
import { arrivalProtected } from './kingdom-protection.mjs';
import { freeWorkers, storageCapacity } from './kingdom-economy.mjs';
import { kingdomOrder, plotWork, resourceForecast } from './kingdom-engine.mjs';
import { ownedCities } from './kingdom-index.mjs';
import { hash } from './league-map.mjs';
import { allowed, deed, due, live, missing, pay, shift, tell } from './north-core.mjs';
import { portChoices, portChoice } from './north-sim.mjs';

export const councilRules = {
  councilVersion:1, foodWarningHours:24, thingOpening:30, thingHours:24, thingInterval:96, thingPact:72,
  shortageOpening:96, shortageHours:24, shortageLot:60, shortageInterval:96,
  barrowAlarm:24, expeditionHours:24,
};
const rule = (w,id) => w.north.rules[id] ?? councilRules[id];
const independent = (w,c) => c && live(w,c) && !c.lord && !c.subject;
const votes = {
  trade:'Торговое соглашение', mediation:'Посредничество',
  defence:'Совместная оборона', borders:'Признание границ', decline:'Отказаться',
};
const pact = { trade:'trade', mediation:'peace', defence:'alliance', borders:'peace' };
const stage = { claim:'Спор', demand:'Требование', ultimatum:'Ультиматум', blockade:'Блокада', war:'Война', peace:'Мир' };

function delegate(w,region,c) {
  const t = c.traits;
  const conflict = region.conflict && region.conflict.phase !== 'peace';
  const need = region.shortage?.phase === 'hunger';
  const risk = region.shortage?.phase === 'awake' || region.raidUntil > w.tick;
  const ratings = {
    trade:t.trade + (c.kind === 'port' ? 30 : 0) + (need || c.stock.provisions < 120 ? 50 : 0),
    mediation:t.diplomacy + (conflict ? 55 : 0),
    defence:(t.loyalty + t.aggression) / 2 + (risk ? 55 : 0),
    borders:t.caution + (c.kind === 'farm' ? 25 : 0),
    decline:Math.max(0, t.ambition - t.diplomacy - 20),
  };
  return Object.keys(ratings).sort((a,b) => ratings[b] - ratings[a])[0];
}

function countVotes(thing) {
  const count = Object.fromEntries(Object.keys(votes).map(id => [id,0]));
  for (const id of Object.values(thing.ai)) count[id]++;
  for (const ballot of Object.values(thing.human)) count[ballot.id]++;
  return count;
}

function convene(w, region, group) {
  const age = w.tick - region.born;
  const delegates = group.filter(c => independent(w,c) && !c.pressure && !c.sortie);
  if (age < rule(w,'thingOpening') || region.nextThing > w.tick ||
      delegates.length < 2 || due(w,rule(w,'thingHours')) < w.tick + 6) return;
  const question = region.shortage?.phase === 'hunger' ? 'Какие земли поддержат голодающие поселения?' :
    region.shortage?.phase === 'awake' || region.raidUntil > w.tick ? 'Как защитить дороги во время большого похода?' :
    region.conflict && region.conflict.phase !== 'peace' ? 'Как восстановить торговый путь через порт?' :
    region.lastFair?.incident === 'robbed' ? 'Как обезопасить караваны от налётчиков?' :
    'Кто сохранит мир на границе и откроет торговые дороги?';
  region.thing = {
    id:'thing-'+region.seat+'-'+w.tick, question,
    ai:Object.fromEntries(delegates.map(c => [c.id,delegate(w,region,c)])), human:{},
    until:due(w,rule(w,'thingHours')),
  };
  region.nextThing = w.tick + rule(w,'thingInterval') + hash(region.seat,w.tick,w.seed) % 18;
}

function resolveThing(w,region,t) {
  const count = countVotes(t);
  const result = Object.keys(votes).sort((a,b) => count[b]-count[a])[0];
  const until = due(w,rule(w,'thingPact'));
  const actors = Object.keys(t.ai).map(id => w.north.clans[id]).filter(c => independent(w,c));
  t.result = actors.length >= 2 ? result : 'decline';
  t.expires = until;
  if (t.result === 'trade') region.nextFair = Math.min(region.nextFair ?? Infinity,w.tick+1);
  if (t.result === 'defence') region.guardUntil = until;
  for (const a of actors) for (const b of actors) {
    if (a === b || t.result === 'decline' || t.ai[a.id] === 'decline' || t.ai[b.id] === 'decline') continue;
    const link = a.links[b.id] ??= { regard:0, trade:0 };
    if (t.result === 'trade') link.charter = until;
    else if (t.result === 'defence') link.alliance = Math.max(until,link.alliance || 0);
    else if (t.result === 'borders') link.border = Math.max(until,link.border || 0);
    else link.peace = Math.max(until,link.peace || 0);
    link.regard = Math.min(100,link.regard + (t.result === 'mediation' ? 12 : 5));
  }
  for (const [actor,choice] of Object.entries(t.human)) {
    const h = w.houses[actor];
    if (!h || choice.id === 'decline') continue;
    const c = w.north.clans[choice.envoy];
    if (!c || !w.north.players[actor]?.contacts[c.id]) continue;
    const text = t.result === 'decline' ? 'Великий тинг не пришёл к единому решению.' : 'Великий тинг · принято решение «'+votes[t.result]+'».';
    tell(w,h,text,c.k,c);
    if (t.result === choice.id) deed(w,h,'thing-consensus','Дипломат · предложение дома принято на тинге.',c.k,8);
  }
}

// A bad harvest or recent loss of a convoy can lead to a relief request.
// A delivery or recovery of actual stores ends the chain before any harm.
// The march itself never debits a player. It raises interest in the normal
// warnings engine, which owns eligibility, truce and aggregate damage caps.
function shortages(w,region,group) {
  const s = region.shortage;
  const now = w.tick;
  if (!s || ['rescued','quiet','march'].includes(s.phase)) {
    if (now - region.born < rule(w,'shortageOpening') || region.nextShortage > now ||
        now + rule(w,'shortageHours') >= finalTick(w)) return;
    region.nextShortage = now + 6;
    const target = group.filter(c => independent(w,c) && !c.pressure && c.kind !== 'raven' && c.task?.kind !== 'provisions' &&
      !c.inbound && c.stock.provisions < Math.max(rule(w,'shortageLot'),3*c.population) &&
      (c.balance?.provisions < 0 || !c.supply || region.lastFair?.incident === 'robbed'))
      .sort((a,b)=>a.stock.provisions-b.stock.provisions)[0];
    if (!target) return;
    region.shortage = {
      id:'hunger-'+region.seat+'-'+now, phase:'hunger', target:target.id,
      opened:now, until:due(w,rule(w,'shortageHours')), lot:rule(w,'shortageLot'),
    };
    region.nextFair = Math.min(region.nextFair ?? Infinity,now + 1);
    region.nextShortage = now + rule(w,'shortageInterval');
    return;
  }
  const c = w.north.clans[s.target];
  if (!independent(w,c)) { s.phase='quiet'; return; }
  const mound = region.sites.map(k => w.north.sites[k]).find(site => site?.kind === 'barrow');
  if (s.phase === 'hunger') {
    const delivered = region.lastFair;
    if (c.stock.provisions >= 5*c.population || (delivered?.at >= s.opened &&
        delivered.destination === c.id && delivered.arrived && delivered.delivered >= s.lot)) {
      s.phase = 'rescued';
      return;
    }
    if (now < s.until) return;
    if (!mound || mound.looted || region.guardUntil > now || c.stock.provisions >= 3*c.population) {
      s.phase = 'quiet';
      return;
    }
    mound.awake = true;
    s.phase = 'awake';
    s.mound = mound.k;
    s.until = due(w,rule(w,'barrowAlarm'));
    region.nextThing = Math.min(region.nextThing ?? Infinity,now+1);
  } else if (s.phase === 'awake') {
    if (mound?.looted || !mound?.awake || region.guardUntil > now) { s.phase='quiet'; return; }
    if (now < s.until) return;
    const camp = group.find(c => c.kind === 'raven');
    if (!independent(w,camp) || !camp.supply || camp.warriors < 3) { s.phase='quiet'; return; }
    s.phase = 'march';
    region.raidUntil = s.until = due(w,rule(w,'expeditionHours'));
  }
}

export function councilTick(w,region) {
  if (w.result || region.councilHour === w.tick) return;
  region.councilHour = w.tick;
  const group = region.clans.map(id => w.north.clans[id]);
  const t = region.thing;
  if (t && !t.result && t.until <= w.tick) resolveThing(w,region,t);
  shortages(w,region,group);
  if (!t || t.result) convene(w,region,group);
}

function thingView(x,region,contacts) {
  const {w,n,p,h,choice,notice} = x;
  const t = region.thing;
  if (!t || t.result || t.until <= w.tick) return;
  const known = Object.keys(t.ai).map(id => n.clans[id]).filter(c => independent(w,c) &&
    p.contacts[c.id] && h.seen[c.k]);
  if (!known.length) return;
  const envoy = known.find(c => !allowed(x,c,p.contacts[c.id])) ?? known[0];
  const l = p.contacts[envoy.id];
  const previous = t.human[h.id];
  const count = countVotes(t);
  const ballots = Object.entries(count).filter(([,n])=>n).map(([id,total]) => votes[id] + ' · ' + total).join(', ');
  const knownCount = Object.values(t.ai).length;
  const term = Math.min(rule(w,'thingPact'),finalTick(w)-w.tick);
  const effects = {
    trade:'Скидка при обмене. Отношение +10.',
    mediation:'Снижение напряжения на 20 и мир. Отношение +15.',
    defence:'Союзники укрепят оборону столицы при набеге. Отношение +12.',
    borders:'Ненападение. Отношение +8.',
    decline:'Обязательства не возникнут.',
  };
  const actions = [];
  if (!previous) for (const [id,label] of Object.entries(votes)) {
    const standing = pact[id];
    const action = choice(t.id+'/'+id, {
      id, label, until:t.until, group:'talk',
      detail:'Вы голосуете на тинге.' + (standing ? ' Сразу подпишете соглашение с кланом «'+envoy.name+'» на '+term+' ч.' : ''),
      effect:effects[id], disabled:standing ? allowed(x,envoy,l) : null,
    }, () => {
      t.human[h.id] = { id, envoy:envoy.id };
      if (!standing) {
        tell(w,h,'Великий тинг · дом воздержался.',envoy.k,envoy);
        return;
      }
      l[standing] = Math.max(l[standing] || 0,w.tick + term);
      shift(w,h,envoy,'Великий тинг · '+label+'.',({trade:10,mediation:15,defence:12,borders:8})[id],
        5,id === 'mediation' ? -20 : -5);
    },envoy.id);
    actions.push(action);
  }
  const voted = previous ? ' Ваше решение · '+votes[previous.id]+'.' : '';
  notice(t.id,'Великий тинг',t.question+' Кланов ИИ · '+knownCount+'. Голоса · '+ballots+'.'+voted,
    envoy.k,envoy,actions,t.until,'Большинство решит общий вопрос. Личные договоры сохранятся.');
}

function portView(x,region,contacts) {
  const {w,n,p,h,sight,notice,choice} = x;
  const d = region.conflict;
  if (!d || !p.contacts[d.attacker] || !p.contacts[d.defender] || !h.seen[d.k]) return;
  const a = n.clans[d.attacker], b = n.clans[d.defender];
  if (!a || !b || !h.seen[a.k] || !sight.has(d.k)) return;
  const known = contacts.find(item => item.id === b.id);
  if (d.phase === 'peace') {
    if (known && w.tick < d.finished + (n.rules.portLease ?? 72)) known.priority = d.outcome;
    return;
  }
  const blocked = allowed(x,a,p.contacts[a.id]) || allowed(x,b,p.contacts[b.id]);
  const actions = portChoices(w,region,h).map(item => {
    const support = ['aidAttack','aidDefence','sellAttack','sellDefence'].includes(item.id);
    const rival = item.id.endsWith('Attack') ? b : a;
    const agreement = (support || item.id === 'ally') && (p.contacts[rival.id].alliance > w.tick);
    const restriction = support && item.id.startsWith('aid') && arrivalProtected(w,h) ?
      'Под защитой прибывших доступно мирное вмешательство.' :
      agreement ? 'Нельзя выступить против оборонительного союзника.' : null;
    return choice(d.id+'/'+item.id, {
      ...item, group:'talk', until:d.deadline, disabled:item.id === 'neutral' ? null : blocked || restriction || item.disabled,
    }, () => {
      const result = portChoice(w,region,h,item.id);
      for (const [id,delta] of Object.entries(result.relation))
        shift(w,h,n.clans[id],'Спор за порт · '+item.label+'.',delta,delta>0 ? 5 : -5,delta>0 ? -5 : 10);
      if (item.id === 'mediate') deed(w,h,'port-peace','Дипломат · примирены соперники за торговый порт.',d.k,10);
      if (item.id === 'buy') deed(w,h,'port-harbour','Торговец · выкуплено право на портовые сборы.',d.k,8);
      tell(w,h,result.text,d.k,b);
    },[d.phase,Object.keys(d.choices).length].join('-'));
  });
  const title = 'Торговый порт · '+stage[d.phase];
  const body = 'Клан «'+a.name+'» требует у клана «'+b.name+'» право взимать пошлины в гавани.';
  if (known) known.priority = title;
  notice(d.id,title,body,b.k,b,actions,actions.length ? d.deadline : d.ends,
    'Без вмешательства спор может привести к блокаде и смене получателя пошлин.',d.phase === 'ultimatum' && !!actions.length);
}

function shortageView(x,region,contacts) {
  const {w,h,n,p,sight,choice,notice} = x;
  const s = region.shortage;
  if (!s || s.until <= w.tick) return;
  const c = n.clans[s.target];
  if (s.phase === 'hunger' && independent(w,c) && p.contacts[c.id] && h.seen[c.k]) {
    const disabled = allowed(x,c,p.contacts[c.id]) || missing(h.stock,'provisions',s.lot) ||
      (c.stock.provisions + s.lot > storageCapacity([c]).provisions && 'В амбарах уже достаточно запасов.');
    const option = choice(s.id+'/relief', {
      id:'relief', label:'Накормить жителей', group:'tasks', cost:s.lot+' провизии',
      effect:'Снять угрозу голода. Отношение +20.', until:s.until, disabled:disabled || null,
    }, () => {
      pay(h,c,'provisions',s.lot);
      s.phase = 'rescued';
      shift(w,h,c,'Запасы доставлены голодающим.',20,10,-10);
      deed(w,h,'relief','Торговец · доставлена помощь голодающему поселению.',c.k,8);
    });
    notice(s.id,'Голод · '+c.name,'Не хватает продовольствия. Жители просят срочную поставку.',
      c.k,c,[option],s.until,'Если помощь не придёт, поиски припасов могут потревожить древнее захоронение.');
  } else if (s.phase === 'awake' && sight.has(s.mound) && h.seen[s.mound]) {
    const existing = x.events.find(e => e.id === 'barrow-'+s.mound);
    if (existing) existing.body += ' Если не упокоить стражу, налётчики могут выйти в большой поход.';
  } else if (s.phase === 'march') {
    const camp = region.clans.map(id => n.clans[id]).find(c => c.kind === 'raven');
    const known = contacts.find(item => item.id === camp?.id);
    if (known && !p.threat) known.priority = 'Большой поход · лагерь собирает дружины. Укрепите границу или заключите мир.';
  }
}

export function councilView(x,region,contacts) {
  if (region.seat === x.p.seat) foodWarning(x);
  thingView(x,region,contacts);
  portView(x,region,contacts);
  shortageView(x,region,contacts);
}

function foodWarning(x) {
  const {w,h,choice,notice} = x;
  if (w.result) return;
  const forecast = x.forecast ?? resourceForecast(w,h);
  const deficit = forecast.consumption.provisions - forecast.production.provisions;
  if (deficit <= 0 || h.stock.provisions >= deficit * rule(w,'foodWarningHours')) return;
  const cities = ownedCities(w,h.id).filter(c => !c.occupiedBy);
  let best = null;
  for (const city of cities) {
    const unassigned = freeWorkers(city);
    if (!unassigned || city.automation?.workers) continue;
    const productive = plotWork(w,h,city,cities).reduce((sum,plot) =>
      sum + (plot.job === 'farming' && plot.yield > 0 ? plot.workers || 1 : 0),0);
    const extra = Math.min(unassigned,productive-city.workers.farming);
    if (extra > 0 && (!best || extra > best.extra)) best = {city,extra};
  }
  const time = Math.max(0,Math.floor(h.stock.provisions/deficit));
  const body = 'Расход превышает добычу на '+Number(deficit.toFixed(2))+' в час. '+
    (time ? 'Запаса хватит примерно на '+time+' ч.' : 'Запаса меньше чем на час.');
  const actions = [];
  if (best) {
    const {city,extra} = best;
    const count = city.workers.farming+extra;
    actions.push(choice('food-workers',{
      id:'farmers',group:'tasks',label:'Назначить свободных жителей',primary:true,
      detail:city.name+' · в хозяйство перейдут '+extra+'.',
      effect:'В хозяйстве будет занято '+count+'. Другие работы сохранятся.',
    },()=>{
      kingdomOrder(w,h.id,{action:'workers',city:city.k,job:'farming',count});
      tell(w,h,'В хозяйстве занято '+count+' жителей. Проверьте новый баланс провизии.',city.k);
    },[city.k,city.workers.farming,count].join('-')));
  }
  notice('food-reserve','Не хватает провизии',body,best?.city.k ?? h.capital,null,actions,null,
    best ? 'Дополнительные работники увеличат добычу со следующего часа.' :
      'Перераспределите жителей, постройте ферму или закупите провизию.',time<6 && !!best);
}
