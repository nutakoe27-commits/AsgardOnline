// Convert only the already filtered Chart snapshot. No world generator or server
// state is consulted here, even when building the far side of a shared edge.
import * as T from './three.mjs';
import { col, row, around, distance } from './league-map.mjs';
import { east, south } from './midgard-projection.mjs';
import { terrain, heightAt } from './diorama-ground.mjs';
import { landmarks } from './diorama-villages.mjs';
import { company } from './diorama-companies.mjs';
import { props } from './diorama-props.mjs';
import { northPiece } from './north-map.mjs';
import { withoutMarchers } from './atlas-motion.mjs';

const biomes={Grassland:'meadow',Plains:'plain',Forest:'forest',Hill:'hill',Mountain:'mountain',
  Desert:'desert',Snow:'snow',Tundra:'snow',Coast:'shallow',Ocean:'ocean'};
const district=k=>Math.floor(row(k)/6)*256+Math.floor(col(k)/6);

export function visualTile(t) {
  const k=t.k,kind=biomes[t.g] || 'meadow';
  const north=t.north && northPiece(t);
  const site=t.c ? (t.c.capital?'capital':t.c.kind||'city') : t.work?.kind ?? north?.site;
  return {k,col:col(k),row:row(k),x:east(k),z:south(k),kind,water:kind==='shallow'||kind==='ocean',
    river:!!t.river,road:!!t.work?.road,bridge:!!t.bridge,deposit:site||t.mini?null:t.n??north?.deposit,site:site||t.mini?.name,
    stacked:!!t.units?.length,owner:t.c?.owner??t.work?.owner??(north?.site ? 2 : t.owner),
    mini:t.mini,buildings:t.c?.buildings,construction:t.construction,marker:t.marker??north?.marker};
}

// A district owns its shared materials and instanced buffers. Do not dispose
// retained neighbours when invalidating one land parcel.
function release(root) {
  root.removeFromParent();
  const buffers=new Set();
  root.traverse(o=>{
    if(o.isInstancedMesh)o.dispose();
    if(o.geometry)buffers.add(o.geometry);
    if(o.material)for(const m of [o.material].flat())buffers.add(m);
  });
  for(const buffer of buffers)buffer.dispose();
}

export function region(scene) {
  const cache=new Map();
  let input,lookup=new Map(),stamps=new Map(),districts=new Map(),preset;
  const height=(x,z)=>heightAt(x,z,lookup);
  function refresh(data,quality,season) {
    const next=quality+'/'+season;
    if(input===data && next===preset)return false;
    input=data;
    const dirty=new Set(),keys=new Map(),tiles=new Map();
    for(const [k,t] of data) {
      if(!t.v || !t.g || t.g==='Fog')continue;
      const cell=visualTile(t),stamp=JSON.stringify(cell);
      keys.set(k,stamp);tiles.set(k,cell);
      if(stamps.get(k)!==stamp)dirty.add(k);
    }
    for(const k of stamps.keys())if(!tiles.has(k))dirty.add(k);
    if(!dirty.size && preset===next)return false;
    const all=preset!==next || dirty.size>100,changed=new Set();
    if(!all)for(const k of dirty)for(const n of around(k,2))changed.add(district(n));
    for(const [id,part] of cache)if(all || changed.has(id)){
      part.town.reveal();release(part.root);cache.delete(id);
    }
    preset=next;lookup=tiles;stamps=keys;districts=new Map();
    for(const t of lookup.values()) {
      t.y=height(t.x,t.z);
      const id=district(t.k);
      if(!districts.has(id))districts.set(id,[]);
      districts.get(id).push(t);
    }
    return true;
  }
  function display(view,quality,season,motion){
    const ids=new Set(),visible=[],targets=[],ground=[],parts=[];
    for(const t of lookup.values()){
      if(Math.abs(t.x-view.x)>view.spanX+1.2 || Math.abs(t.z-view.z)>view.spanZ+1.6)continue;
      ids.add(district(t.k));visible.push(input.get(t.k));
    }
    for(const [id,part] of cache)part.root.visible=ids.has(id);
    for(const id of ids) {
      let part=cache.get(id);
      if(part)cache.delete(id);
      else {
        const cells=districts.get(id),options={quality,season,previous:motion?.season?.from,lookup,heightAt:height};
        const land=terrain(cells,options),town=landmarks(cells,options),items=props(cells,options);
        const root=new T.Group();
        root.add(land.group,town.group,items);scene.add(root);
        part={root,land,town,items};
      }
      cache.set(id,part);
      parts.push(part);
      targets.push(part.town.group,part.items);ground.push(...part.land.surfaces);
    }
    while(cache.size>ids.size+5){
      const id=cache.keys().next().value;
      cache.get(id).town.reveal();release(cache.get(id).root);cache.delete(id);
    }
    const reveals=new Map();
    if(motion?.builds.size)for(const [k,t] of motion.builds)if(input.get(k)?.work?.improvement)reveals.set(k,t);
    for(const part of cache.values()){
      part.land.blend?.(motion?.season?.mix??1);
      part.town.reveal(reveals);
    }
    return {targets,ground,visible,animate(time){
      for(const part of parts){part.land.animate(time);part.town.animate(time)}
    }};
  }
  return {height,refresh,display,cell:k=>lookup.get(k),dispose(){
    for(const part of cache.values()){part.town.reveal();release(part.root)}
    cache.clear();
  }};
}

// Each displayed formation represents its stack. Animate confirmed changes
// only, never extrapolate the next server order across unseen terrain.
export function formations(land) {
  const group=new T.Group(),models=new Map();
  let walking=false;
  function update(visible,selected,quality,season,now,still,motion,solo=false) {
    const keep=new Set();
    let stacks=visible;
    if(motion?.moving.size) {
      stacks=visible.map(t=>withoutMarchers(t,motion));
      const shown=new Set(visible.map(t=>t.k));
      for(const m of motion.moving.values()) {
        if(shown.has(m.from)||shown.has(m.to))stacks.push({k:m.unit.k,units:[m.unit],march:m});
      }
    }
    for(const t of stacks) {
      if(!t.units?.length)continue;
      const u=t.units.find(unit=>unit.id===selected) || t.units[0];
      const id=u.id,cell=land.cell(t.k),shared=cell.site||cell.deposit||cell.construction||cell.marker;
      const kind=u.kind || (u.naval?'drakkar':'levy');
      const key=[kind,u.owner,quality,season].join('/');
      keep.add(id);
      let model=models.get(id);
      if(model?.key!==key){
        if(model)release(model.group);
        model={...company({kind,owner:u.owner,quality,season}),key};
        group.add(model.group);models.set(id,model);
      }
      if(model.k!==t.k){
        model.from=!solo && !still && !t.march && model.k!=null && land.cell(model.k) && distance(model.k,t.k)===1 ?
          {pos:model.group.position.clone(),start:now}:null;
        model.k=t.k;
      }
      model.group.userData={unitId:id,k:t.k};
      const m=t.march;
      let weight=shared?1:0;
      if(m){
        const busy=k=>{
          const tile=land.cell(k);
          return tile && (tile.site||tile.deposit||tile.construction||tile.marker) ? 1:0;
        };
        weight=busy(m.from)*(1-m.progress)+busy(m.to)*m.progress;
        model.group.rotation.y=m.direction;
      }
      model.stepping=!!m?.walking;
      model.group.scale.setScalar(1-.44*weight);
      const x=(m?.x??cell.x)+.25*weight,z=(m?.z??cell.z)+.08*weight;
      model.to ??= new T.Vector3();
      model.to.set(x,land.height(x,z)+.008,z);
    }
    for(const [id,model] of models)if(!keep.has(id)){
      release(model.group);models.delete(id);
    }
  }
  function animate(time,still){
    walking=false;
    for(const m of models.values()) {
      const p=m.group.position;
      if(still||time-m.from?.start>=520)m.from=null;
      if(m.from){
        const u=Math.max(0,(time-m.from.start)/520);
        p.lerpVectors(m.from.pos,m.to,u*u*(3-2*u));
        p.y=land.height(p.x,p.z)+.008;
        walking=true;
      }else p.copy(m.to);
      if(m.stepping && !still)walking=true;
      m.animate(still?0:time/1000,!!m.from || m.stepping && !still);
    }
  }
  return {group,update,animate,position:id=>models.get(id)?.group.position,moving:()=>walking,
    dispose(){release(group);models.clear()}};
}
