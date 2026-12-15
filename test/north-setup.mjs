import assert from 'node:assert/strict';
import { HOUR,around } from '../public/league-map.mjs';
import { indexKingdom, moveCompany, placeCompany } from '../public/kingdom-index.mjs';
import { cityInfluence, foundHouse, newKingdomWorld, visibilityOf, kingdomMarch, kingdomTick } from '../public/kingdom-engine.mjs';
import { initNorth, landNorth, northOrder, northPulse, northView, afterOrder } from '../public/north-server.mjs';

export function scenario(seed=571,step=HOUR) {
  const w = Object.assign(newKingdomWorld(seed,180),{season:1,pulse:0});
  indexKingdom(w,cityInfluence);
  initNorth(w,step);
  const h = foundHouse(w,'player',1,'Гавань');
  landNorth(w,h,1);
  return bind(w);
}
export function bind(w) {
  const h=w.houses.player, n=w.north, p=n.players.player, d=n.regions[1];
  const clan = kind=>n.clans['north-1-'+kind];
  const site = kind=>d.sites.map(k=>n.sites[k]).find(s=>s.kind===kind);
  const view = ()=>northView(w,h,0,visibilityOf(w,h));
  const contact = kind=>view().contacts.find(c=>c.id===clan(kind).id);
  const select = (name,items=view().events.flatMap(e=>e.actions))=>{
    const a=items.find(a=>a.id===name);
    assert.ok(a,'Нет действия '+name+' среди '+items.map(a=>a.id));
    assert.ok(!a.disabled,a.disabled);
    assert.ok(a.command);
    return a.command;
  };
  const act = (id,items)=>northOrder(w,h,select(id,items));
  const go = (k,u=Object.values(w.companies).find(u=>u.house===h.id && u.kind==='scout'))=>{
    moveCompany(w,u,k);
    for(const v of around(k,2)) h.seen[v]=true;
    n.dirty[h.id]=true;
    afterOrder(w,h);
    return u;
  };
  function addArmy(k=h.capital,kind='spears') {
    const id='company-'+ ++w.serial;
    placeCompany(w,{id,k,house:h.id,kind,origin:h.capital,people:6,maximum:6,supply:3,orders:[],
      morale:90,experience:0,formation:'line'});
    w.cities[h.capital].population+=6;
    w.cities[h.capital].recruited+=6;
    return w.companies[id];
  }
  function advance(tick) {
    while (w.pulse<Math.round(tick*12)) {
      w.pulse++;
      kingdomMarch(w);
      if (w.pulse%12===0) kingdomTick(w,false,northPulse);
      else northPulse(w);
    }
  }
  return {w,h,n,p,d,clan,site,view,contact,select,act,go,addArmy,advance};
}
