import * as T from './three.mjs';

const TAU = Math.PI * 2;
const trees = {
  spring: { fir: ['#286257','#479573','#78ad74'], leaf: ['#688f43','#97b953','#c5d872'], gold: ['#aa7241','#e6a544','#fbd770'], bush: ['#739444','#afc461'] },
  summer: { fir: ['#205453','#357c61','#68a065'], leaf: ['#548339','#80a947','#aeca58'], gold: ['#a77946','#d99839','#f6c454'], bush: ['#608444','#a0b850'] },
  autumn: { fir: ['#315551','#547c5c','#8fa157'], leaf: ['#aa5c36','#db8336','#f3ad50'], gold: ['#a7422a','#d6562d','#f49545'], bush: ['#a05533','#d99235'] },
  winter: { fir: ['#2b4e56','#386867','#eff8fb'], leaf: ['#507176','#94b3bc','#fffdfa'], gold: ['#705248','#ad8874','#fff6e2'], bush: ['#78929b','#ecf6fb'] },
};

// Seed the tile itself, so streaming, material changes and LOD cannot reshuffle it.
function randomFor(col,row) {
  let s = Math.imul(col + 1, 0x7f4a7c15) ^ Math.imul(row + 1, 0x45d9f3b);
  return () => {
    let v = s = (s + 0x6d2b79f5) | 0;
    v = Math.imul(v ^ v >>> 15, v | 1);
    v ^= v + Math.imul(v ^ v >>> 7, v | 61);
    return ((v ^ v >>> 14) >>> 0) / 4294967296;
  };
}

// Closed, slightly irregular rings. Vertex colour grades each facet from shade
// beneath the branches to the sunlit tips. One opaque material for every species.
function model(type, season, low) {
  const pos = [], colors = [], snowy = season === 'winter';
  const p = trees[season] || trees.spring;
  function tri(a,b,c) {
    for (const point of [a,b,c]) {
      pos.push(point.x,point.y,point.z);
      colors.push(point.tint.r,point.tint.g,point.tint.b);
    }
  }
  function body(n,x,z,levels,offset = 0) {
    let last;
    for (const [y,r,c,shift = 0,fringe = 0] of levels) {
      const col = new T.Color(c);
      const ring = Array.from({length: n}, (_,i) => {
        const a = i * TAU / n + offset;
        const droop = (i%2) * fringe;
        const length = r * (1 + .084 * Math.sin(3*a+1) + droop);
        return { x: x + shift + Math.sin(a)*length, z: z + Math.cos(a)*length,
          y: y - droop*r, tint: col };
      });
      if (last) for (let i=0; i<n; i++) {
        const j=(i+1)%n;
        if (last[0].x !== last[1].x || last[0].z !== last[1].z) tri(last[i],last[j],ring[i]);
        if (r) tri(last[j],ring[j],ring[i]);
      }
      last = ring;
    }
  }
  if (type === 'fir' || type === 'leaf' || type === 'gold') {
    body(low ? 4 : 6, 0,0,[[-.085,.04,'#604335'],[.47,.025,'#94553a']]);
  }
  if (type === 'fir') {
    const [dark,mid,top] = p.fir;
    const tiers = low ? [[.23,.275,.71],[.51,.196,1]] : [[.236,.25,.65],[.435,.22,.788],[.633,.155,1]];
    tiers.forEach(([h,r,peak],i) => {
      const shade = i===0 ? dark : i===1 ? mid : top;
      const rings = [[h+.025,0,dark],[h,r,i===0 ? dark : mid,0,.26]];
      if (snowy || !low) rings.push([h+.055,r*.73,snowy ? '#e1f2f6' : shade,0,.135]);
      rings.push([peak,0,snowy ? '#fffefa' : top,.023]);
      body(low ? 6 : 10,0,0,rings,i*.45);
    });
  } else if (type === 'leaf' || type === 'gold') {
    const [dark,mid,top] = p[type];
    const wide = type === 'gold';
    body(low ? 5 : 8,0,0,[
      [.195,0,'#614535'],[.295,.199,dark],[.50,wide ? .334 : .27,mid,-.016],
      [.81,wide ? .265 : .212,top,.025],[1,0,top,.039]
    ]);
    if (!low) body(6,-.176,.123,[[.222,0,dark],[.41,.184,mid],[.59,.144,top],[.713,0,top,-.017]]);
  } else if (type === 'shrub') {
    for (const [x,z,r] of [[-.19,0,.33],[.269,.116,.232],[.125,-.177,.21]]) {
      body(6,x,z,[[-.082,r*.8,p.bush[0]],[r*.58,r,p.bush[0]],[r*1.32,.68*r,p.bush[1]],[r*1.56,0,p.bush[1]]],x);
    }
  } else if (type === 'stone') {
    for (const [x,z,r] of [[-.14,0,.38],[.252,.18,.176],[.28,-.109,.117]]) {
      body(6,x,z,[[-r*.49,r,'#625f55'],[r*.49,r*.91,'#94958c',.041],
        [r*.91,r*.59,snowy ? '#eff9ff' : '#c7c3ad',-.03],[r*.95,0,snowy ? '#f5ffff' : '#c2bea8']]);
    }
  } else {
    // A small tuft of oxeye daisies rather than scattered, noisy single pixels.
    for (const [x,z,h] of [[-.164,.14,.208],[.153,.029,.272],[0,-.196,.244],[.367,-.168,.139],[-.402,-.067,.142]]) {
      body(4,x,z,[[-.13,.089,'#658538'],[h,0,'#a5b750',.052]]);
      body(5,x+.052,z,[[h-.075,0,'#d7982b'],[h,.098,'#fff6ca'],[h+.033,0,'#ffb934']]);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

function treeSpots(tile,limit) {
  const random = randomFor(tile.col,tile.row);
  const wood = tile.kind==='forest', snow = tile.kind==='snow', hill = tile.kind==='hill';
  const count = wood ? 20 : snow ? 3 : hill ? Math.floor(random()*4) : random()<.39 ? 1 + Math.floor(random()*2) : 0;
  const points = [];
  for (let i=0; i<270 && points.length<Math.min(count,limit); ++i) {
    const dx = (random()-.5)*.88, dz = (random()-.5)*.97;
    if (Math.abs(dx)+Math.sqrt(3)*Math.abs(dz) > .88 || (!wood && Math.hypot(dx,dz)>.38)) continue;
    const age = random();
    const h = (.247 + age*.213) * (wood ? 1 : .86) * (points.length>13 ? .83 : 1);
    if (points.some(a=>(dx-a.dx)**2+(dz-a.dz)**2 < (.064 + (a.h+h)*.142)**2)) continue;
    const pick = random();
    const type = snow || pick < (hill ? .74 : .55) ? 'fir' : pick<.926 ? 'leaf' : 'gold';
    const width = h * (.85 + random()*.27);
    const tint = random(), light = .81 + random()*.37;
    const color = type==='fir' ? new T.Color(.67+.48*tint,.82+.21*tint,1.22-.57*tint)
      : new T.Color(.66+tint*.49,.88+tint*.18,.73+.37*random());
    points.push({type,dx,dz,h,width,angle:random()*TAU,color:color.multiplyScalar(light)});
  }
  return points;
}

// Project a soft footprint onto the relief, independent of dynamic shadows.
function footprint(buffer,x,y,z,r,ground) {
  const start = buffer.pos.length/3, n=10;
  buffer.pos.push(x,y+.005,z);
  buffer.col.push(.013,.052,.054,.48);
  for (let j=0; j<n; j++) {
    const a=TAU*j/n, px=x+r*(Math.sin(a)+.11), pz=z+r*(Math.cos(a)+.11);
    buffer.pos.push(px,ground(px,pz)+.005,pz);
    buffer.col.push(.02,.07,.07,0);
    buffer.idx.push(start,start+j+1,start+(j+1)%n+1);
  }
}

export function grove(tiles,{quality='medium',season='spring',heightAt,clearance}) {
  const group = new T.Group(), low = quality==='low', high = quality==='high';
  const batches = new Map(), templates = new Map(), footprints = new Map();
  const material = new T.MeshLambertMaterial({vertexColors:true});
  const shadowMat = new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const dummy = new T.Object3D();
  group.name = 'Grove';
  for (const tile of tiles) {
    if (tile.site || !['forest','snow','meadow','plain','hill'].includes(tile.kind)) continue;
    const seasonKey = tile.kind==='snow' ? 'winter' : season;
    const zone = "chunk"; // Terrain already batches the visible map by region.
    function place({type,dx,dz,width,h,angle,color}) {
      const x = tile.x+dx, z = tile.z+dz;
      const margin = clearance(tile,dx,dz);
      if (margin<.035) return;
      const factor=Math.min(1,margin/(width*.53));
      if (factor<.5) return;
      width*=factor; h*=factor;
      const y = heightAt(x,z);
      if (!(y>.034)) return;
      const key = type+'-'+seasonKey;
      const id = key+'/'+zone;
      if (!templates.has(key)) templates.set(key,model(type,seasonKey,low));
      if (!batches.has(id)) batches.set(id,{geo:templates.get(key),list:[]});
      batches.get(id).list.push({x,y,z,width,h,angle,color,k:tile.k});
      if (type!=='bloom') {
        if (!footprints.has(zone)) footprints.set(zone,{pos:[],col:[],idx:[]});
        footprint(footprints.get(zone),x,y,z,Math.min(margin*.88,width*(type==='stone'||type==='shrub' ? .78 : .49)),heightAt);
      }
    }
    const limit = tile.kind==='forest' ? (low?7:high?20:16) : (low ? 0 : high ? 3 : 2);
    const spots=treeSpots(tile,limit);
    spots.forEach(place);
    if (low) continue;
    const random = randomFor(tile.col+39,tile.row+99);
    for(let i=0; i<(high?5:3); i++) {
      const dx=(random()-.5)*.78, dz=(random()-.5)*.74;
      const roll = random();
      const type = roll < (tile.kind==='hill' ? .66 : .21) ? 'stone' : roll<.53 ? 'shrub' : 'bloom';
      const size = .076 + .077*random();
      const prop = {type,dx,dz,h:size,width:size,angle:random()*TAU,color:new T.Color().setScalar(.8+random()*.38)};
      if (Math.hypot(dx,dz)>.405 || (type==='bloom' && seasonKey==='winter')) continue;
      if (spots.some(a=>Math.hypot(dx-a.dx,dz-a.dz)<.064+a.h*.185)) continue;
      place(prop);
    }
  }
  for(const [id,{geo,list}] of batches) {
    const mesh = new T.InstancedMesh(geo,material,list.length);
    mesh.name = id;
    mesh.userData.keys = list.map(t=>t.k);
    mesh.castShadow = mesh.receiveShadow = true;
    list.forEach((v,i)=>{
      dummy.position.set(v.x,v.y,v.z);
      dummy.rotation.y=v.angle;
      dummy.scale.set(v.width,v.h,v.width);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      mesh.setColorAt(i,v.color);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  for(const {pos,col,idx} of footprints.values()) {
    const geo = new T.BufferGeometry();
    geo.setIndex(idx);
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(col,4));
    const mesh = new T.Mesh(geo,shadowMat);
    mesh.name = 'Grove contact shadows';
    mesh.raycast = ()=>{};
    group.add(mesh);
  }
  return group;
}
