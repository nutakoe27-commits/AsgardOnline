// An isolated Living North game. The server owns persistence and the revision.
// This module has no wall clock. One accepted turn is one full economic hour.
import { settleSoloMarket } from './public/kingdom-trade.mjs';
import { prepareBazaar, reclaim } from './public/solo-market.mjs';
import { randomInt } from 'node:crypto';
import { applyKingdomOrder, inspectKingdomTile, kingdomSnapshot, previewKingdomAttack } from './kingdom-store.mjs';
import { around,HOUR, STEP } from './public/league-map.mjs';
import {
  resourceForecast,projectTime, scoutSupplyRoute, capacityOf, arrivalLanding, buildingStorage, cityInfluence, foundHouse, kingdomMarch, kingdomTick, newKingdomWorld, plotWork, settlementTypes,
} from './public/kingdom-engine.mjs';
import { arrivalPackage } from './public/kingdom-arrival.mjs';
import { indexKingdom, ownedCities, ownedCompanies } from './public/kingdom-index.mjs';
import { buildingEffect, outpostEffect } from './public/kingdom-hints.mjs';
import { buildings, materials, outposts, timeOfYear } from './public/kingdom-economy.mjs';
import { chapter, pantheonOf, soloCalendar } from './public/kingdom-season.mjs';
import { initNorth, landNorth, northPulse } from './public/north-server.mjs';
import { afterSoloTurn, canAdvance, initTribute, tributeView } from './public/tribute-rules.mjs';

import {bestPlace,placements,centre,instance,syncTown,opening,districts,area,book,gate,occupancy,reason} from './public/hex-town.mjs';
import {reserve,recruitmentTerms,winterTeam} from './public/hex-orders.mjs';
import {launch,available} from './public/hex-town.mjs';
import {companies} from './public/kingdom-war.mjs';
import {ground} from './public/kingdom-map.mjs';
import {academy,studyView,faculty} from './public/hex-study.mjs';
export function createTownWorld(seed,name){
  for(let step=0;step<100;step++){
    const w=createSoloWorld(step?(seed+step)>>>0:seed,name);
    const h=w.houses.solo,c=w.cities[h.capital];
    centre(c);
    const k=opening(w,h,c);
    if(k===undefined)continue;
    c.sites[k]=instance(c,k,'longhouse','building',null,'start');
    syncTown(c);academy(h);
    w.solo.schema=2;
    if(step)w.solo.requestedSeed=seed;
    const start=districts(w,h)[c.k];
    if(start.income.provisions>0)return w;
  }
  throw Error('Не удалось найти свободную высадку.');
}
const pulses = HOUR / STEP;
const player = 'solo';
const seat = 1;

export function createSoloWorld(seed = randomInt(0x1_0000_0000), name = 'Хедебю') {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffff_ffff) throw Error('Некорректный ключ карты.');
  const world = {
    ...newKingdomWorld(seed, soloCalendar.turns / 4), season: 1, revision: 0, pulse: 0, arrivals: true,
    solo: { version: 1, seed, player },
  };
  initNorth(world, HOUR, 1);
  indexKingdom(world, cityInfluence);
  const landing = arrivalLanding(world, seat, arrivalPackage(1, 0));
  const house = foundHouse(world, player, seat, name, {
    phase: 'opening', day: 1, landing, protectedUntil: 0, boostUntil: 0,
  });
  // ritualStatus is also used during read-only projection. Initialise its
  // otherwise lazy container before the first checkpoint.
  pantheonOf(house);
  landNorth(world, house, seat);
  house.lastActiveTick = 0;
  world.chapter = chapter(world);
  initTribute(world);
  upgradeSolo(world);
  return world;
}

// Applied to the checkpoint, without replaying old orders against changed rules.
export function upgradeSolo(world) {
  const h = world.houses[player];
  h.solo = true;
  delete h.arrival;
  h.events = h.events.filter(e => !(e.kind === 'arrival' && e.text.includes('Прибывший клан')));
  prepareBazaar(world);
  for (const [id,l] of Object.entries(world.north.players[player].contacts))
    if (l.contract) l.contract.id ??= 'С-'+id+'-'+l.contract.due;
}

function requireOpen(world) {
  if (!canAdvance(world)) throw Error('Сначала завершите расчёт дани или откройте сагу.');
}

export function soloOrder(world, command) {
  if (!['due','last'].includes(world.tribute.phase) ||
      !['buy','fill-bid','withdraw-offer','withdraw-bid','buy-fair'].includes(command?.action)) requireOpen(world);
  if (!command || typeof command !== 'object' || Array.isArray(command)) throw Error('Некорректный приказ.');
  try {
    applyKingdomOrder(world, player, command);
    const h = world.houses[player];
    reclaim(world,h,capacityOf(world,h));
  }
  catch (error) {
    error.message = durations(error.message);
    throw error;
  }
  return world;
}

// This observer belongs to a single write transaction. No replay, read or
// public world installs it, and it is never part of the saved simulation.
export function soloChanges(world, action) {
  const house = world.houses[player];
  const { year, turn, winters, phase } = world.tribute;
  const known = new Set(house.progress?.deeds?.map(item => item.deed));
  const companies = new Set(action === 'turn' ? ownedCompanies(world, player) : []);
  const events = [];
  const first = world.pulse;
  const pulse = () => world.pulse - first;
  return {
    move(unit, from) {
      if (unit.house === player && unit.k !== from)
        events.push({ kind: 'move', unit: unit.id, from, to: unit.k, pulse: pulse() });
    },
    stop(unit, reason = '') {
      if (unit.house === player)
        events.push({ kind: 'stop', unit: unit.id, k: unit.k, pulse: pulse(), reason });
    },
    completion(city, item) {
      if (city.house !== player) return;
      const { action, label } = item;
      const project = action === 'promote' ? city.kind : action === 'road' ? action : item.kind;
      const k = item.cityNotice ? city.k : item.plot ?? item.path?.at(-1) ?? city.k;
      const art = book[(action==='build'?'building.':'outpost.')+project]?.art;
      let effect;
      if(action==='dismantle')effect='Участок освобождён.';
      else if(action==='build'&&!buildings[project])effect={waterMill:'Помол для соседних ферм',sawmill:'Распил для соседних лагерей',loreHall:'Два места наставников'}[project];
      else if (action === 'build') {
        effect = project === 'granary'
          ? 'Вместимость провизии +' + buildingStorage(project, house).provisions
          : buildingEffect(project, house).replaceAll('в игровой час', 'за ход');
      } else if (action === 'road') effect = 'Дорога открыта для марша.';
      else if (action === 'promote' || project === 'settlement')
        effect = 'Радиус влияния · ' + settlementTypes[project].influence;
      else if (outposts[project]?.yield) {
        const plot = plotWork(world, house, city, ownedCities(world, player)).find(plot => plot.k === k);
        if (plot) effect = 'При работе · ' + materials[plot.material].toLowerCase() + ' +' + (plot.work??plot.yield??0) + ' за ход';
      }
      effect ??= outpostEffect(project).replace(' / ч.', ' за ход.');
      events.push({ kind: 'completion', ...(city.sites&&action==='build'&&!item.cityNotice&&{addressed:true}),project, action, k, label, art, effect, pulse: pulse() });
    },
    afterPulse() {
      for (const unit of companies) {
        if (world.companies[unit.id]) continue;
        companies.delete(unit);
        events.push({ kind: 'stop', unit: unit.id, k: unit.k, pulse: pulse(), removed: true, reason: 'Дружина выбыла.' });
      }
    },
    finish(t) {
      // commemorate() records exactly the glory credited for this particular
      // deed. Never attribute the sum of several awards to just one of them.
      for (const { deed, text, glory } of house.progress?.deeds ?? []) {
        if (known.has(deed)) continue;
        known.add(deed);
        events.push({ kind: 'deed', id: deed, label: durations(text), glory });
      }
      if (action === 'turn') events.push({ kind: 'month', year, turn: turn + 1,
        season: timeOfYear(turn, world.ticksPerSeason, true).id });
      if (t.winters > winters) {
        const { year, result, god, paid, target } = t.saga.at(-1);
        events.push({ kind: 'winter', year, result, god, paid, target });
      }
      // A deferral can advance the calendar *before* the old winter
      // is settled. A spring payment then changes the bill but not the year.
      if (t.year > year) events.push({ kind: 'year', year: t.year, god: t.bill.god, target: t.bill.target,
        debt: t.bill.year < t.year ? t.bill.remaining : null, remainingTurns: t.remainingTurns });
      if (t.phase !== phase && ['milestone', 'won', 'lost'].includes(t.phase))
        events.push({ kind: 'saga', phase: t.phase });
      return events;
    },
  };
}

export function soloAdvance(world, changes) {
  requireOpen(world);
  for (let i = 1; i <= pulses; i++) {
    world.pulse++;
    kingdomMarch(world, changes);
    // The last pulse settles North once, after trade and before seasonal events.
    if (i === pulses) kingdomTick(world, false, northPulse, changes);
    else northPulse(world);
    changes?.afterPulse();
  }
  const h = world.houses[player];
  settleSoloMarket(world,h,capacityOf(world,h));
  afterSoloTurn(world);
  if(h.research&&world.tick%12===0&&h.stock.provisions>0)h.research.counts.winter=1;
  return world;
}

// Adapt human-readable durations on the projection, never in signed offers or
// the world journal. Do not rewrite player-provided names, command IDs or keys.
const plurals = new Intl.PluralRules('ru');
const turns = n => n + ' ' + ({ one: 'ход', few: 'хода', many: 'ходов' }[plurals.select(n)] || 'хода');
const display = new Set(['text', 'body', 'terms', 'label', 'risk', 'detail', 'disabled', 'effect', 'cost',
  'consequence', 'status', 'papers', 'log', 'reason', 'description', 'title', 'message', 'productionHold']);
function durations(text) {
  return text.replace(/(\d+) игр\. ч/gu, (_, n) => turns(Number(n)))
    .replace(/(\d+) (?:игровых )?(?:часов|часа|час|ч\.)(?![а-я])/gu,
      (raw, count) => turns(Number(count)) + (raw.endsWith('.') ? '.' : ''))
    .replaceAll('суток службы', '24 ходов службы')
    .replaceAll('Мир ещё на три дня.', 'Мир ещё на 72 хода.')
    .replaceAll('Один раз за сезон.', 'Один раз за партию.')
    .replaceAll('до конца сезона.', 'до конца партии.')
    .replaceAll('Глава сезона ·', 'Глава саги ·')
    .replaceAll('Каждые сутки', 'Каждые 24 хода')
    .replaceAll('в сутки', 'каждые 24 хода')
    .replaceAll('пять суток', '120 ходов')
    .replace(/(\d+) суток/gu, (_, count) => turns(Number(count) * 24))
    .replace(/в час(?![а-я])/gu, 'за ход').replaceAll('на час.', 'на ход.')
    .replaceAll('следующего игрового часа', 'следующего хода')
    .replaceAll('После часа блокады', 'После хода блокады')
    .replaceAll('со следующего часа', 'со следующего хода')
    .replaceAll('шесть часов', '6 ходов');
}
function localise(record, key = '') {
  if (typeof record === 'string' && display.has(key)) return durations(record);
  if (record && typeof record === 'object' && key !== 'command') {
    for (const field of Object.keys(record)) record[field] = localise(record[field], Array.isArray(record) ? key : field);
  }
  return record;
}

export function soloView(world, options = {}) {
  const now = world.tick * HOUR;
  const finished = ['lost', 'won'].includes(world.tribute.phase);
  const snapshot = kingdomSnapshot({ world, started: 0 }, player, options, {
    id: 'solo', title: 'Мидгард · Дань богам', mode: 'solo', arrivals: false,
    calendar: {
      now, started: 0, finished, end: null, nextSeason: null, step: HOUR, pulseMilliseconds: STEP,
      nextTickAt: finished ? null : now + HOUR, nextPulseAt: finished ? null : now + STEP,
    },
    arrivalOf: () => null,
  });
  for (const c of snapshot.north?.contacts || []) {
    const d=c.agreement;
    if (d?.k!=null) snapshot.trade.caravans.push({id:d.id,k:d.k,kind:'travel',hostile:false,escortable:false});
  }
  if (!finished) snapshot.companies=snapshot.companies.map(u=>{
    if (u.foreign || !['waiting','paused'].includes(u.autoScout?.status)) return u;
    const route=scoutSupplyRoute(world,world.houses[player],u);
    return {...u,returnPath:route?.path ?? null};
  });
  localise(snapshot.north);
  localise(snapshot.house.events);
  localise(snapshot.house.progress?.deeds);
  // The scene shows the completed turn, while forecast previews the next one.
  // In particular, remain in winter while the twelfth turn awaits a decision.
  const weather = timeOfYear(Math.max(0, world.tribute.turn - 1), world.ticksPerSeason, true);
  if(world.solo.schema===2){
    const h=world.houses[player],ledger=districts(world,h),index=occupancy(world);
    const winter=resourceForecast({...world,tick:Math.floor(world.tick/12)*12+11},h);
    snapshot.town={ledger,reserve:reserve(h,ownedCities(world,h.id)),study:studyView(world,h,faculty(world,h,ledger)),
      winter:winter.production.provisions-winter.consumption.provisions};
    if(!h.progress.learned.includes('millGears')&&Object.values(ledger).some(x=>x.rows.some(p=>p.kind==='waterMill'||p.kind==='granary'))){
      const future=districts(world,{...h,progress:{...h.progress,learned:[...h.progress.learned,'millGears']}});
      snapshot.town.third=Object.entries(ledger).flatMap(([k,t])=>future[k].rows.filter(p=>p.kind==='farm'&&p.bonus>t.rows.find(x=>x.k===p.k).bonus).map(p=>p.k));
    }
    for(const c of snapshot.cities)if(c.sites){
      const city=world.cities[c.k];
      c.workBonus=ledger[c.k].bonus;
      c.docks=Object.values(city.sites).filter(p=>p.kind==='shipyard'&&available(p)&&launch(world,city,p.k).length).map(p=>p.k);
      c.recruitDiscount=Object.fromEntries(Object.keys(companies).map(kind=>[kind,recruitmentTerms(world,h,city,kind).discount]));
      const extra=winterTeam(city,ledger[c.k]);
      if(extra){
        const forecast=structuredClone(world);
        forecast.tick=Math.floor(world.tick/12)*12+11;
        forecast.cities[c.k].workers.farming+=extra;
        const v=resourceForecast(forecast,forecast.houses[player]);
        c.winterPlan=v.production.provisions-v.consumption.provisions;
      }
      c.choices=placements(world,h,world.cities[c.k],index);
    }
  }
  snapshot.solo = { ...world.solo, weather: weather.id };
  snapshot.weather = weather.label;
  for (const key in snapshot.rituals) snapshot.rituals[key] = durations(snapshot.rituals[key]);
  snapshot.tribute = structuredClone(tributeView(world));
  const t=snapshot.tribute;
  t.exchange=snapshot.trade.open && [...snapshot.trade.offers,...snapshot.trade.bids].some(o=>{
    if (!o.ai) return false;
    const sell=!!o.buyer, gain=sell?'silver':o.material, cost=sell?o.material:'silver';
    return t.bill.materials.includes(gain) && t.stock[cost]>=(sell?o.amount:o.price) &&
      t.stock[gain]+(sell?o.price:o.amount)<=t.forecast.capacity[gain];
  });
  if (finished) {
    snapshot.north.events=[];
    snapshot.north.policies=[];
    for (const c of [...snapshot.north.contacts,...snapshot.north.sites]) c.actions=[];
  }
  return snapshot;
}

export const soloInspect = (world, tile) => localise(inspectKingdomTile(world, player, tile));
export const soloPreview = (world, unit, target) => previewKingdomAttack(world, player, unit, target);

export function townPreview(w,city,k,key,idRequested=false){
  const h=w.houses.solo,c=w.cities[city];
  if(!h.research||!c||!Object.hasOwn(book,key)||reason(w,h,c,k,key))throw Error('Проверьте участок.');
  const d=book[key],kind=key.split('.')[1],before=resourceForecast(w,h),old=districts(w,h);
  const next=structuredClone(w),owner=next.houses.solo,town=next.cities[city];
  const [type]=key.split('.');
  for(const place of Object.values(next.cities))if(place.pins)delete place.pins[k];
  const p=instance(town,k,kind,type);
  if(type==='outpost')next.outposts[k]=p;
  else {town.sites[k]=p;syncTown(town);}
  indexKingdom(next,cityInfluence);
  const map=districts(next,owner),after=resourceForecast(next,owner,{ledger:map});
  const row=map[city].rows.find(r=>r.k===k);
  const lost=Object.values(old).flatMap(t=>t.rows).filter(r=>r.yield&&
    !Object.values(map).some(t=>t.rows.some(n=>n.k===r.k&&n.key===r.key&&n.yield>=r.yield)));
  const diff={},space={};
  for(const m in materials){
    const net=f=>Math.min(Math.max(0,f.capacity[m]-h.stock[m]),f.production[m]-f.consumption[m]);
    diff[m]=Number((net(after)-net(before)).toFixed(2));
    space[m]=after.capacity[m]-before.capacity[m];
  }
  const active={...c,workBonus:old[c.k].bonus};
  const turns=[...c.queue,{left:d.work,plot:k,stonework:d.cost.stone>=40}].reduce((n,q)=>{
    const tmp=structuredClone(w);tmp.cities[c.k].queue=[q];
    active.workBonus=districts(tmp,tmp.houses.solo)[city].bonus;
    return n+projectTime(active,q,h);
  },0);
  const watch=kind==='watchtower'?around(k,h.progress.learned.includes('garrison')?5:4).filter(n=>!h.seen[n]).length:undefined;
  const openWater=kind==='shipyard'?launch(w,c,k).filter(n=>h.seen[n]):undefined;
  const alt=!idRequested&&['waterMill','sawmill','smithy','well'].includes(kind)&&!row.links.length&&bestPlace(w,h,c,key);
  const alternative=alt&&alt!==k&&townPreview(w,city,alt,key,true).row.links.length?alt:null;
  return {revision:w.revision,watch,launch:openWater,alternative,forest:ground(k,w.seed,w.rules)==='Forest'&&kind!=='logging',row,lost,diff,space,turns,housing:map[city].housing-old[city].housing,
    growth:map[city].growth-old[city].growth};
}
