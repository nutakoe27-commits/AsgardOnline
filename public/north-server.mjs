// Authoritative adapter for public kingdomService. All durable records live in
// the ordinary world checkpoint. Observation builds a fresh, read-only catalogue.
import { kingdomOrder, visibilityOf } from './kingdom-engine.mjs';
import { atlasRoute } from './kingdom-map.mjs';
import { companiesAt } from './kingdom-index.mjs';
import { divineSight } from './kingdom-season.mjs';
import { distance } from './league-map.mjs';
import { generateRegion, regionSeat } from './north-land.mjs';
import { warRules, warView, warTick, checkOccupations } from './north-war.mjs';
import { authorityRules, diplomacyView, domainTick } from './north-authority.mjs';
import { taskTick, taskView, taskRules } from './north-tasks.mjs';
import { councilRules, councilTick, councilView } from './north-council.mjs';
import { threatTick, threatView } from './north-raids.mjs';
import { convoyRules, convoyPulse, convoyView } from './north-convoy.mjs';
import { mineView, expeditionView, collectMines } from './north-sites.mjs';
import { ratings } from './north-ratings.mjs';
import { initClan, simRegion, northSimRules } from './north-sim.mjs';
import { age, book, ceasefire, clip, context, deed, military, rate, tell, tier } from './north-core.mjs';
import { offers, deliveries } from './north-economy.mjs';

export function initNorth(w, step, crowns = book.crowns) {
  if (w.north || Object.keys(w.houses).length || w.rules) return;
  const count = Number.isInteger(crowns) ? clip(crowns,0,16) : book.crowns;
  w.north = { version:1, rules:{...book, ...northSimRules, ...convoyRules, ...councilRules, ...taskRules, ...warRules, ...authorityRules, crowns:count}, step, clans:{}, regions:{}, sites:{}, players:{}, dirty:{} };
  for (let seat=1;seat<=count;seat++) materialise(w,seat);
}
function materialise(w,seat) {
  const n = w.north;
  if (n.regions[seat]) return n.regions[seat];
  const { center, guide, clans, sites, candidates } = generateRegion(w,seat);
  if (seat <= n.rules.crowns) {
    const k = candidates.shift(), id = 'north-' + seat + '-crown';
    const traits = { aggression:55, trade:61, loyalty:70, ambition:98, diplomacy:52, caution:64 };
    clans.push({ k, id, name:'Двор Севера ' + seat, kind:'crown', crest:'crown', ruler:'Сигурд', traits });
    sites.push({k, kind:'town', owner:id});
  }
  for (const c of clans) n.clans[c.id] = initClan({...c,seat,category:{
    farm:'clan',iron:'clan',port:'freeCity',raven:'raider',faith:'guardian',crown:'kingdom'}[c.kind]},w);
  for (const s of sites) n.sites[s.k] = s;
  return n.regions[seat] = { seat, center, guide, clans:clans.map(c=>c.id), sites:sites.map(s=>s.k),
    born:w.tick, candidates };
}

export function landNorth(w,h,seat) {
  if (!w.north) return;
  materialise(w,seat);
  w.north.players[h.id] = { joinedPulse:w.pulse, seat, contacts:{}, known:{}, rev:0, policy:'shelter', pve:0,
    peak:0, awards:{}, disputes:{}, expeditions:{}, subjects:[], regions:{} };
  discover(w,h);
}
function discover(w,h) {
  const n = w.north, p = n.players[h.id];
  for (const k of visibilityOf(w,h)) {
    const seat = regionSeat(k);
    if (!n.regions[seat]) materialise(w,seat);
    const s = n.sites[k];
    p.regions[seat] = true;
    if (!s || !h.seen[k]) continue;
    if (p.known[k]?.owner !== s.owner || p.known[k]?.kind !== s.kind)
      p.known[k] = { k, kind:s.kind, owner:s.owner ?? null };
    if (!['town','camp'].includes(s.kind) || !s.owner || p.contacts[s.owner]) continue;
    const c = n.clans[s.owner];
    if (!c || !h.seen[c.k]) continue;
    const relation = clip((c.traits.diplomacy - c.traits.aggression)/10,-10,10);
    p.contacts[c.id] = { found:w.pulse, relation, trust:25, tension:c.kind === 'raven' ? 30 : 5,
      log:['Первая встреча. Начальное отношение ' + relation + '.'] };
    tell(w,h,'Встреча · ' + c.name + ' (ИИ). ' + c.plan + '.',k,c);
    deed(w,h,'first','Исследователь · первое знакомство с соседями Севера.',k,n.rules.discovery);
  }
  delete n.dirty[h.id];
}
export function afterOrder(w,h) {
  if (w.north?.occupations) checkOccupations(w);
  if (w.north?.dirty[h.id]) discover(w,h);
}
export function northPulse(w) {
  const n = w.north;
  if (!n) return;
  checkOccupations(w);
  for (const actor of Object.keys(n.dirty)) discover(w,w.houses[actor]);
  const hour = !(w.pulse % rate);
  const updated = new Set();
  for (const region of Object.values(n.regions)) {
    if (hour) {
      const count = region.sites.length;
      simRegion(w,region);
      if (region.sites.length!==count) updated.add(region.seat);
      collectMines(w,region);
      councilTick(w,region);
      for (const id of region.clans) if (n.clans[id].task) taskTick(w,n.clans[id]);
    }
    if (region.convoy || hour) convoyPulse(w,region);
  }
  if (!hour) return;
  for (const [actor,p] of Object.entries(n.players)) {
    const h = w.houses[actor];
    if (updated.size && (updated.has(p.seat) || Object.keys(p.regions).some(key=>updated.has(Number(key)))))
      discover(w,h);
    threatTick(w,h,p);
    for (const [id,l] of Object.entries(p.contacts)) {
      const c=n.clans[id];
      warTick(w,h,c,l);
      domainTick(w,h,c,l);
      deliveries(w,h,p,c,l);
    }
  }
}

function introduction(x,sight) {
  const {w,n,h,p,choice,notice} = x;
  if (p.contacts['north-'+p.seat+'-farm'] || p.skip) return;
  const k = n.regions[p.seat].guide;
  if (!h.seen[k] || x.units.some(unit => unit.kind === 'scout' && unit.orders.at(-1)?.k === k)) return;
  const u = x.units.find(u => u.kind === 'scout' && !u.orders.length && !u.autoScout && u.supply > 0);
  const path = u && atlasRoute(w,u.k,k,{limit:12,blocked:tile => !h.seen[tile] ||
    (sight.has(tile) && companiesAt(w,tile).length > 0)});
  const actions = [choice('guide',{id:'guide',group:'tasks',label:'Отправить разведчиков',primary:true,
    detail:'По знакомым землям до границы обзора.',effect:path?.length ? 'Переходов · '+path.length+'. Откроется участок за границей.' : '',
    disabled:!u ? 'Дождитесь свободных разведчиков или наймите их в столице.' :
      !path?.length && 'Проход занят. Выберите другой маршрут на карте.'},
  () => kingdomOrder(w,h.id,{action:'march',unit:u.id,path}),u?.id + '-' + path),
  choice('skip',{id:'skip',label:'Исследовать самостоятельно',detail:'Ведите дружину к туману или включите авторазведку.'},
  () => {p.skip = true;})];
  notice('guide','По следам торговцев','Идите к краю уже известных земель. Разведчики увидят ещё два ряда гексов.',k,null,actions);
  x.events.at(-1).intro = true;
  x.events.at(-1).unit = u?.id;
}

const names = { camp:'Лагерь налётчиков',mine:'Спорная жила железа',shrine:'Святилище',barrow:'Древний курган',
  ruin:'Забытые руины',post:'Аванпост',town:'Поселение',deposit:'Месторождение' };
function siteView(x,s,sight) {
  const {p,n,h} = x, {k} = s;
  const visible = sight.has(k);
  const known = visible ? n.sites[k] : s;
  if (!known) return null;
  const c = p.contacts[known.owner] ? n.clans[known.owner] : null;
  const name = ['town','camp'].includes(known.kind) && c ? c.name + ' · ИИ' : names[known.kind] || 'Владение';
  const contested = known.kind === 'mine' && !known.controller;
  const view = { k,kind:known.kind,visible,owner:c?.id ?? null,name,crest:c?.crest,contested,actions:[],
    hostile:known.kind === 'camp' || Boolean(c && p.contacts[c.id].war),
    detail:!visible ? 'Последние сведения. Верните разведчиков для осмотра.' :
      (c ? 'Владение · '+c.name+' (ИИ).' : 'Для осмотра подведите дружину.') };
  const current = n.sites[k];
  if (current?.kind==='mine' && s.kind==='mine') mineView(x,view,current);
  if (current && ['barrow','ruin','shrine'].includes(current.kind)) expeditionView(x,view,current);
  return view;
}
const kindLabels={farm:'Клан земледельцев',iron:'Клан кузнецов',port:'Вольный порт',raven:'Налётчики',faith:'Хранители святилищ',crown:'Королевство'};
function contactView(x,c,l,power) {
  const { w,h } = x, actions = [];
  const [offersText,seeks] = offers(x,c,l,actions);
  taskView(x,c,l,actions);
  const { id,name,kind,k,crest,ruler,traits } = c;
  const personality = ['Воинственный','Предприимчивый','Верный слову','Честолюбивый','Дипломатичный','Осторожный'];
  const order = ['aggression','trade','loyalty','ambition','diplomacy','caution'];
  const person = personality[order.indexOf(order.slice().sort((a,b) => traits[b]-traits[a])[0])];
  const deterrence = clip(power * 80 / Math.max(6,c.warriors) + traits.caution * .2);
  const view = { id,name,kind,k,crest,ruler,personality:person,relation:l.relation,trust:l.trust,
    tension:l.tension,deterrence:Math.round(deterrence/10)*10,reason:l.log[0],offers:offersText,seeks,priority:c.plan,defends:c.kind === 'port' ? 'Гавань и торговые дороги' : c.kind === 'faith' ? 'Святилища' : c.kind === 'iron' ? 'Железные жилы' : 'Земли поселения',
    actions,log:l.log,status:tier(l),atWar:Boolean(l.war),hasAgreement:Boolean(l.contract || ceasefire(w,l) || c.lord === h.id) };
  if (w.solo && (l.contract || l.route)) {
    const d=l.contract || l.route;
    view.hasAgreement=true;
    view.agreement={id:d.id,give:d.give,take:d.take,qty:d.qty,back:d.back,left:d.left,
      due:d.due,reserve:d.reserve,permanent:Boolean(l.route),state:d.wait,delivered:d.delivered,
      k:d.cargo && h.seen[d.cargo.k] ? d.cargo.k : undefined};
  }
  view.category=c.category;
  view.kindLabel=kindLabels[c.kind];
  diplomacyView(x,c,l,view);
  warView(x,c,l,view);
  return view;
}

export { ratings };

export function inspectNorth(w,h,k) {
  const x = context(w,h);
  const known=x.p.known[k];
  if (!known || !h.seen[k]) return null;
  const sight=visibilityOf(w,h);
  if (!sight.has(k)) return null;
  x.sight=sight;
  const site=siteView(x,known,sight);
  if (!site) return null;
  const {kind,name,owner,contested,detail,hostile}=site;
  return {kind,name,owner,contested,detail,hostile};
}

function catalogue(w,h,started,sight,region,forecast,requested) {
  const x = context(w,h,started);
  x.sight = sight;
  x.forecast=forecast;
  const { n,p,r,events } = x;
  introduction(x,sight);
  const sites = [], contacts = [], power = military(w,h);
  const focus = requested && Object.hasOwn(p.contacts,requested) ? requested : null;
  const knownContacts=Object.entries(p.contacts);
  // Distant acquaintances keep their directory entry. A live negotiation, an
  // open commitment or the selected clan always has a complete order catalogue.
  for (const [id,l] of knownContacts) {
    const c=n.clans[id];
    if (w.solo || knownContacts.length<=8 || id===focus || !l.met || l.dispute || l.war || l.contract || l.hire ||
        c.task?.actor===h.id || c.lord===h.id || p.threat?.clan===id || ceasefire(w,l) ||
        c.firstDeal?.actor===h.id && !l.built || sight.has(c.k) || region && distance(c.k,region.center)<=region.radius) {
      contacts.push(contactView(x,c,l,power));
    } else {
      const {name,kind,k,crest,ruler,category}=c;
      contacts.push({id,name,kind,k,crest,ruler,category,kindLabel:kindLabels[kind],compact:true,actions:[],
        relation:l.relation,trust:l.trust,tension:l.tension,status:tier(l),hasAgreement:false,atWar:false});
    }
  }
  for (const s of Object.values(p.known)) {
    const view = siteView(x,s,sight);
    if (view) sites.push(view);
  }
  // A raven's vision is temporary. Do not persist the sighting or allow a
  // bargain with a court the player's scouts have never met.
  for (const k of divineSight(w,h)) {
    const s = n.sites[k];
    if (!s || p.known[k]) continue;
    sites.push({k,kind:s.kind,visible:true,owner:null,name:names[s.kind],actions:[],
      detail:'Временное зрение Одина. Отправьте разведчиков, чтобы установить контакт.'});
  }
  for (const seat of new Set([String(p.seat),...Object.keys(p.regions)])) {
    const district = n.regions[seat];
    councilView(x,district,contacts);
    convoyView(x,district,sites);
  }
  const policies = threatView(x,contacts);
  if (p.threat) {
    const action = contacts.find(item=>item.id===p.threat.clan)?.actions.find(item=>item.id==='camp');
    if (action) events.find(e=>e.id==='raid-'+p.threat.clan)?.actions.push(action);
  }
  events.sort((a,b)=>Number(b.urgent)-Number(a.urgent) || (a.deadline ?? Infinity)-(b.deadline ?? Infinity));
  const result = { ...(w.solo && {solo:true}), version:n.version,focus,policy:p.policy,policies,contacts,events,sites,
    protectionUntil:x.time(p.joinedPulse/rate+r.safeHours) };
  return {result,map:x.map};
}
export function northView(w,h,started,sight,region,forecast,requested) {
  const {result} = catalogue(w,h,started,sight,region,forecast,requested);
  if (w.result) {
    result.events=[];
    result.policies=[];
    for (const v of [...result.contacts,...result.sites]) v.actions=[];
  }
  result.ratings = w.solo ? {solo:true,mixed:ratings(w,h).mixed} : ratings(w,h);
  return result;
}
export function northOrder(w,h,command) {
  if (!w.north || w.result) throw Error('Сезон для этих переговоров недоступен.');
  const requested=typeof command.key==='string' ? command.key.split('/',1)[0] : null;
  const {map} = catalogue(w,h,0,visibilityOf(w,h),null,null,requested);
  const entry = map.get(command.key);
  if (!entry || command.token !== entry.option.command.token)
    throw Error('Условия изменились. Откройте свежие предложения.');
  if (entry.option.disabled) throw Error(entry.option.disabled);
  entry.apply();
  w.north.players[h.id].rev++;
}
export function northLobby(w,h,started) {
  const p = w.north.players[h.id];
  const urgent = w.result ? [] : catalogue(w,h,started,visibilityOf(w,h)).result.events.filter(e=>e.urgent)
    .map(({id,k,title,body,deadline})=>({id,k,title,body,deadline}));
  return {contacts:Object.keys(p.contacts).length,crowns:w.north.rules.crowns,urgent};
}
