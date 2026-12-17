import * as T from './three.mjs';
import { SIZE, edgeNeighbour } from './league-map.mjs';
import { grove } from './diorama-grove.mjs';

const S = Math.sqrt(3) / 2;
const clamp=x=>Math.min(1,Math.max(0,x)), smooth=x=>(x=clamp(x),x*x*(3-2*x));
export const rand=x=>{const a=Math.sin(x*109.77+5.33)*34468.8342;return a-Math.floor(a)};
const colors={
  spring: {desert:0xe8c481,meadow:0xa9c978,forest:0x679367,hill:0x99b26e,plain:0xd9cf81,mountain:0x939884,snow:0xdce6df,shallow:0x8dd2c8,ocean:0x488e9e},
  summer: {desert:0xe8c481,meadow:0x9aba5e,forest:0x598757,hill:0x8fa256,plain:0xe9bd5f,mountain:0x8a9281,snow:0xd0dfdc,shallow:0x74c9bc,ocean:0x428d9d},
  autumn: {desert:0xe8c481,meadow:0xc2b05d,forest:0xa27450,hill:0xb6a35c,plain:0xe0aa54,mountain:0x968c78,snow:0xe3e5d9,shallow:0x8ecbc0,ocean:0x508996},
  winter: {desert:0xe3dcc5,meadow:0xe2ece7,forest:0xbaced5,hill:0xd6e0e5,plain:0xece7d7,mountain:0xb5c6ce,snow:0xf5f9f9,shallow:0xafdbdf,ocean:0x548ca3}
};
const height={desert:.107,ocean:-.14,shallow:-.14,plain:.107,meadow:.115,forest:.145,hill:.255,snow:.33,mountain:.42};

export class Batch {
  pos=[];col=[];
  vertex(v,color){
    this.pos.push(...v);
    if(typeof color==='number')color=new T.Color(color);
    this.col.push(color.r,color.g,color.b);
  }
  tri(a,b,c,ac,bc=ac,cc=ac){
    this.vertex(a,ac);this.vertex(b,bc);this.vertex(c,cc);
  }
  quad(a,b,c,d,ink){this.tri(a,b,d,ink);this.tri(b,c,d,ink)}
  mesh(parent,mat){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.col,3));
    g.computeVertexNormals();
    const m=new T.Mesh(g,mat||new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
    m.receiveShadow=true;parent.add(m);return m;
  }
}
export function strip(batch,pts,width,dy,ink,alt){
  let last;
  pts.forEach(([x,z],i)=>{
    const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
    const f=(typeof width==='function'?width(x,z):width)/Math.max(.0001,Math.hypot(b[1]-a[1],b[0]-a[0]))*.5;
    const dx=f*(b[1]-a[1]),dz=f*(a[0]-b[0]);
    const now=[-1,1].map(s=>[x+dx*s,alt(x+dx*s,z+dz*s)+dy,z+dz*s]);
    if(last)batch.quad(last[0],last[1],now[1],now[0],ink);
    last=now;
  });
}

// A compact kernel samples only supplied terrain. Missing tiles are omitted
// from the denominator, not converted to sea or generated from a world seed.
function sample(x,z,lookup,data) {
  const row=Math.round(z/S);
  let weight=0,land=0,shoal=0,h=0,blend=0,red=0,green=0,blue=0;
  let plateau=0,base=0;
  for(let r=Math.max(0,row-1);r<=Math.min(SIZE-1,row+1);r++) {
    const center=x-.5*(r&1), c=Math.round(center), dz2=(r*S-z)**2;
    for(let i=Math.max(0,c-1);i<=Math.min(SIZE-1,c+1);i++) {
      const d=(i-center)**2+dz2;
      if(d>=.87) continue;
      const t=lookup.get(r*SIZE+i);
      if(!t) continue;
      const w=(.87-d)**2, kind=t.kind;
      weight+=w;
      if(t.water) {
        if(kind==='shallow') shoal+=w;
        continue;
      }
      const level=height[kind] ?? height.meadow;
      land+=w;
      h+=w*level;
      if(t.site&&d<.25) {plateau=smooth((.25-d)/.13);base=level}
      if(data) {
        const color=data.palette[kind]||data.palette.meadow;
        const u=w*w;
        blend+=u; red+=u*color.r; green+=u*color.g; blue+=u*color.b;
      }
    }
  }
  const coast=land/(weight||1)+.035*Math.sin(x*13+z*2)+.021*Math.cos(z*16-x*10);
  if(data) {
    data.coast=coast;
    data.shoal=shoal/(weight-land||1);
    data.color.setRGB(red/(blend||1),green/(blend||1),blue/(blend||1));
  }
  if(!land||coast<=.31) return 0;
  const wave=Math.sin(6*x+2*z)*.005+Math.cos(8*z-x)*.006+Math.sin(15*x-6*z)*.003;
  const value=(h/land+wave)*(1-plateau)+base*plateau;
  return Math.max(0,(value+.095)*smooth((coast-.31)/.36)-.095);
}
export function heightAt(x,z,lookup){return sample(x,z,lookup)}

function tint(x,z,y,d) {
  const c=d.color;
  if(!y) {
    const shallows=clamp(.05+.83*d.shoal+d.coast*1.35+.05*Math.sin(x*5+z*3)+.025*Math.cos(z*13-x*6));
    c.copy(d.palette.ocean).lerp(d.palette.shallow,shallows).lerp(d.foam,.53*smooth((d.coast-.22)/.23));
    if(d.cold && d.coast>.08) c.lerp(d.foam,.53);
    c.multiplyScalar(1+.024*Math.sin(13*x-6*z)*Math.cos(7*z));
  } else {
    if(d.coast<.5)c.copy(d.stone);
    else if(d.coast<.63)c.copy(d.stone).lerp(d.beach,smooth((d.coast-.535)*12));
    else if(d.coast<.72)c.lerp(d.beach,smooth((.72-d.coast)*10));
    c.multiplyScalar(1+.036*Math.sin(x*5-z*5)+.022*Math.cos(z*8+x*13)+.016*Math.sin(27*x+13*z));
  }
}

// March the sampled coastline triangles. Both threads of foam follow the
// actual land contour, even where an estuary crosses the chunk boundary.
function breakers(batch,p,index,weights,cold) {
  const ink=new T.Color(cold?0xe5faff:0xe9fff4);
  for(let id=0;id<index.length;id+=3) {
    const s=weights[index[id]],t=weights[index[id+1]],u=weights[index[id+2]];
    if(Math.min(s,t,u)>.35||Math.max(s,t,u)<.19)continue;
    for(const level of [.35,.19]) {
      const points=[];
      for(let j=0;j<3;j++) {
        const a=index[id+j],b=index[id+(j+1)%3];
        if((weights[a]>level)===(weights[b]>level))continue;
        const ratio=(level-weights[a])/(weights[b]-weights[a]);
        points.push([p[a*3]*(1-ratio)+p[b*3]*ratio,p[a*3+2]*(1-ratio)+p[b*3+2]*ratio]);
      }
      if(points.length!==2)continue;
      const [[x,z],[a,b]]=points;
      if(level<.25 && Math.sin(7*x+4*z)+Math.sin(z*12)<.62)continue;
      const w=(level>.25?.011:.005)/Math.max(.00002,Math.hypot(a-x,b-z));
      const dx=(b-z)*w,dz=(x-a)*w;
      batch.quad([x+dx,.009,z+dz],[a+dx,.009,b+dz],[a-dx,.009,b-dz],[x-dx,.009,z-dz],ink);
    }
  }
}

// Integer lattice, six triangular sectors. Adjacent odd/even rows produce
// exactly the same world coordinates on their common edge, in either chunk.
const corners=[[0,-2],[1,-1],[1,1],[0,2],[-1,1],[-1,-1]];
function seasonTint(season) {
  const cold=season==='winter',palette=Object.fromEntries(Object.entries(colors[season]).map(([k,v])=>[k,new T.Color(v)]));
  return {palette,cold,color:new T.Color(),foam:new T.Color(cold?0xf9fcf7:0xe4faf0),
    stone:new T.Color(cold?0x8b9fad:0x9f907b),beach:new T.Color(cold?0xebf4f4:0xf3da9c)};
}
function landscape(parent,tiles,lookup,quality,season,previous) {
  const d=seasonTint(season),cold=d.cold;
  const n=quality==='low'?3:quality==='medium'?5:7;
  const positions=[],inks=[],weights=[],indices=[],keys=[],edges=new Set(),cache=new Map();
  function point(u,v,edge) {
    const key=u*65536+v;
    let id=cache.get(key);
    if(id!==undefined)return id;
    const x=u/(2*n),z=v*S/(3*n),y=sample(x,z,lookup,d);
    tint(x,z,y,d);
    id=weights.length;
    positions.push(x,y,z);inks.push(d.color.r,d.color.g,d.color.b);weights.push(d.coast);
    cache.set(key,id);
    if(edge)edges.add(id);
    return id;
  }
  for(const t of tiles) {
    const x=(t.col*2+(t.row&1))*n,z=3*t.row*n;
    const center=point(x,z,false);
    for(let side=0;side<6;side++) {
      const a=corners[side],b=corners[(side+1)%6];
      let prev=[center];
      for(let i=1;i<=n;i++) {
        const curr=[];
        for(let j=0;j<=i;j++) {
          curr.push(point(x+a[0]*(i-j)+b[0]*j,z+a[1]*(i-j)+b[1]*j,i===n));
          if(j) {
            indices.push(prev[j-1],curr[j],curr[j-1]);keys.push(t.k);
            if(j<i) {indices.push(prev[j-1],prev[j],curr[j]);keys.push(t.k)}
          }
        }
        prev=curr;
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(inks,3));
  geometry.computeVertexNormals();
  // Derivatives at the outer edge must not depend on which chunk was meshed first.
  const up=new T.Vector3(),e=.043;
  for(const i of edges) {
    const x=positions[i*3],z=positions[i*3+2];
    up.set(sample(x-e,z,lookup)-sample(x+e,z,lookup),2*e,sample(x,z-e,lookup)-sample(x,z+e,lookup)).normalize();
    geometry.attributes.normal.setXYZ(i,up.x,up.y,up.z);
  }
  const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true}));
  mesh.name='Landscape';mesh.userData.keys=keys;mesh.receiveShadow=true;parent.add(mesh);
  const shore=new Batch();
  breakers(shore,positions,indices,weights,cold);
  if(shore.pos.length)shore.mesh(parent,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,transparent:true,opacity:.88})).name='Foam';
  // Sample the *rendered* triangle, rather than the analytical curve beneath
  // it, when draping narrow ribbons over a steep bank.
  function onMesh(x,z) {
    const u=x*2*n, v=(z*3*n/S-u)*.5;
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const root=i*65536+i+2*j;
    const i0=cache.get(root+(a+b<=1?0:65539)), i1=cache.get(root+65537), i2=cache.get(root+2);
    const w0=Math.abs(1-a-b), w1=a+b<=1?a:1-b, w2=a+b<=1?b:1-a;
    // On the common side only two corners are required. The third may live
    // in the neighbouring chunk, with a barycentric weight of zero.
    if((i0===undefined&&w0>1e-8)||(i1===undefined&&w1>1e-8)||(i2===undefined&&w2>1e-8))return sample(x,z,lookup);
    return (positions[3*i0+1]??0)*w0+(positions[3*i1+1]??0)*w1+(positions[3*i2+1]??0)*w2;
  }
  // Use the NEW visible geometry for both palettes. Never keep a capture
  // of the previous map, which could contain units now hidden by the fog.
  let initial,final;
  const attr=geometry.attributes.color;
  if(previous && previous!==season && colors[previous]){
    const old=seasonTint(previous);
    initial=new Float32Array(attr.array.length);
    final=attr.array.slice();
    for(let i=0;i<positions.length;i+=3){
      const x=positions[i],z=positions[i+2];
      const y=sample(x,z,lookup,old);
      tint(x,z,y,old);
      old.color.toArray(initial,i);
    }
  }
  function blend(t) {
    if(!initial)return;
    if(t>=1){
      attr.array.set(final);
      initial=final=null;
    }else{
      for(let i=0;i<initial.length;i++)attr.array[i]=initial[i]+t*(final[i]-initial[i]);
    }
    attr.needsUpdate=true;
  }
  return {mesh,onMesh,blend};
}
// The spine follows a slowly turning regional axis. Each section is clipped
// to the owning hex, so generated rock can never identify unseen neighbours.
function peaks(parent,tiles,season,heightAt,lookup) {
  const batch=new Batch(), cold=season==='winter';
  const foot=new T.Color(cold?0x879ba6:0x656969);
  const granite=new T.Color(cold?0x9dacb4:0x9f9a90);
  const slate=new T.Color(cold?0xb7cdd5:0x80898e);
  const snow=new T.Color(0xfafaf2),blue=new T.Color(0xd3e4eb);
  function ridge(x,z,seed,radius,rise,angle,cap,main) {
    const n=main?12:6,dx=Math.cos(angle),dz=Math.sin(angle);
    const y=heightAt(x,z),axis=radius*(.21+rand(seed+71)*.30);
    const off=(rand(seed+36)-.5)*radius*.48;
    const qx=dz*off, qz=-dx*off;
    const tint=slate.clone().lerp(granite,rand(seed+114));
    const rim=[],ledge=[],line=[],crest=[];
    for(let i=0;i<n;i++) {
      const a=i*2*Math.PI/n;
      const radial=rand(seed*12+i);
      const u=Math.cos(a), v=Math.sin(a);
      const r=radius*(.77+.225*radial)*(i%2?.88:1);
      const h=Math.round(u),lift=rise*(.79+.14*h+.07*Math.abs(h));
      const px=x+qx+h*axis*dx,pz=z+qz+h*axis*dz;
      const rx=x+r*(u*dx+v*dz),rz=z+r*(u*dz-v*dx);
      const shelf=.18+.15*rand(seed*31+i);
      const cut=clamp(cap+(rand(seed*19+i)-.5)*.24);
      const fall=Math.min(.91,Math.max(.4,cut));
      const point=(ratio,level)=>[rx+(px-rx)*ratio,y+lift*level,rz+(pz-rz)*ratio];
      rim.push([rx,heightAt(rx,rz)-.016,rz]);
      ledge.push(point(.17+.14*rand(seed*8+i),shelf));
      line.push(point(fall*.91,fall));
      crest.push([px,y+lift,pz]);
    }
    for(let i=0;i<n;i++) {
      const j=(i+1)%n,shine=.88+.23*rand(seed*56+i);
      const face=tint.clone().multiplyScalar(shine);
      const dark=foot.clone().multiplyScalar(shine);
      const ice=snow.clone().lerp(blue,.55*rand(seed*44+i));
      const a=cap<1?ice:face;
      batch.tri(rim[i],rim[j],ledge[i],dark,dark,face);
      batch.tri(ledge[i],rim[j],ledge[j],face,dark,face);
      batch.quad(ledge[i],ledge[j],line[j],line[i],face);
      batch.tri(line[i],line[j],crest[i],a);
      if(Math.abs(crest[j][0]-crest[i][0])+Math.abs(crest[j][2]-crest[i][2])>.0001)
        batch.tri(crest[i],line[j],crest[j],a);
    }
  }
  for(const t of tiles) {
    if((t.kind!=='mountain'&&t.kind!=='snow')||t.site||t.river||t.road||t.path)continue;
    const {x,z,k}=t,icy=t.kind==='snow';
    const direction=.75*Math.sin(.82*x+.43*z)+.61*Math.cos(.42*x-.58*z)+(rand(k+5)-.5)*1.57;
    const rise=(icy?.68:1)*(.36+.51*rand(k)+.11*Math.sin(1.13*x-1.42*z));
    const cap=cold||icy?.43:rise>.48?.37+.32*rand(k+90):1;
    if(reserved(t)){ridge(x-.22,z-.24,k,.122,.28,direction,cap,false);continue}
    // Let the skirts of neighbouring mountain cells meet in shallow
    // saddles. Keep the centre of every seam below the selection outline.
    for(let i=0;i<6;i++) {
      const next=lookup.get(edgeNeighbour(t.col,t.row,i));
      if(!next||next.kind!=='mountain'||next.site||reserved(next)||next.river||road(next))continue;
      const [dx,dz]=directions[i], edgeSeed=Math.min(k,next.k)*7+Math.max(k,next.k)*3;
      const width=.104+.122*rand(edgeSeed);
      const shoulder=.104+.165*rand(edgeSeed+2);
      const section=(d,w,h)=>{
        const px=x+d*dx,pz=z+d*dz;
        const v=side=>[px+side*dz*w,heightAt(px+side*dz*w,pz-side*dx*w)+(side?-.014:h),pz-side*dx*w];
        return [v(-1),v(0),v(1)];
      };
      const a=section(.09,.218,Math.min(shoulder,rise*.46)),b=section(.35,width,shoulder*.59),c=section(.5,width*.8,.008);
      for(const [u,v] of [[a,b],[b,c]])for(let j=0;j<2;j++){
        batch.tri(u[j],v[j],u[j+1],foot,slate,granite);
        batch.tri(u[j+1],v[j],v[j+1],granite,slate,foot);
      }
    }
    const radius=.324+.079*rand(k+36);
    const side=rand(k+8)<.5?-1:1;
    const ox=Math.cos(direction)*(.49-radius)*side;
    const oz=Math.sin(direction)*(.49-radius)*side;
    ridge(x+ox,z+oz,k,radius,rise,direction,cap,true);
    const secondary=.152+.145*rand(k+23);
    const a=direction+(.84*rand(k+64)-.42);
    const scale=rise*(.47+.31*rand(k+121));
    ridge(x-(.492-secondary)*Math.cos(a)*side,z-(.492-secondary)*Math.sin(a)*side,
      k+17,secondary,scale,direction+.32,cold||scale>.47?.51:1,false);
    for(let i=0;i<1+rand(k+53)*2;i++) {
      const r=.052+.11*rand(k*3+i);
      const angle=direction+(i%2?1.57:-1.57)+1.86*(rand(k*17+i)-.5);
      const dist=(.49-r)*(.79+.21*rand(k*6+i));
      ridge(x+Math.cos(angle)*dist,z+Math.sin(angle)*dist,k*9+i,r,r*(.83+rand(k*2+i)),direction,cold?.55:1,false);
    }
  }
  if(!batch.pos.length)return;
  const mesh=batch.mesh(parent);mesh.name='Peaks';mesh.castShadow=true;
}
const directions=[[.5,-S],[1,0],[.5,S],[-.5,S],[-1,0],[-.5,-S]];
const reserved=t=>t.stacked||t.deposit||t.marker||t.construction;
const road = t=>t.road||t.path||t.bridge;
const city = t=>t.site==='capital'||t.site==='city'||t.site==='village'||t.site==='settlement';
// River cells connect to every known river neighbour. At the coast the
// physical outlet is the sea neighbour most nearly continuing the stream.
function mouth(t,lookup) {
  let dx=0,dz=0,count=0;
  const sea=[];
  for(let i=0;i<6;i++) {
    const n=lookup.get(edgeNeighbour(t.col,t.row,i));
    if(n?.water)sea.push(i);
    else if(n?.river){dx-=directions[i][0];dz-=directions[i][1];count++}
  }
  if(count>1)return;
  let best=-Infinity,id;
  for(const i of sea) {
    const score=directions[i][0]*dx+directions[i][1]*dz;
    if(score>best){best=score;id=i}
  }
  return id;
}
function links(t,lookup){
  const water=[],route=[],border=[];
  for(let i=0;i<6;i++) {
    const n=lookup.get(edgeNeighbour(t.col,t.row,i));
    if(!n || n.water)border.push(directions[i]);
    if(!n)continue;
    if(t.river&&!t.water&&n.river&&!n.water)water.push(i);
    if(t.water&&n.river&&!n.water&&mouth(n,lookup)===(i+3)%6)water.push(i);
    if(!t.water&&!n.water&&((road(t)&&(road(n)||city(n)))||(road(n)&&city(t))))route.push(i);
  }
  if(t.river&&!t.water) {
    const outlet=mouth(t,lookup);
    if(outlet!==undefined)water.push(outlet);
  }
  return {water,route,border};
}

// Each connector ends perpendicular to a shared side, at its midpoint.
// Neither side needs to own the other's geometry to render a complete link.
function pathFrom(t,i,halfLength,bend,steps) {
  const [dx,dz]=directions[i];
  return Array.from({length:steps+1},(_,j)=>{
    const u=j/steps,l=halfLength*u,bump=j>=steps-1?0:bend*Math.sin(Math.PI*u)**2;
    return [t.x+dx*l+dz*bump,t.z+dz*l-dx*bump];
  });
}
function channel(t,arcs,i,steps) {
  if(t.water||t.bridge||arcs.length!==2)return pathFrom(t,i,.5,0,steps);
  const [dx,dz]=directions[i],[ox,oz]=directions[arcs[0]===i?arcs[1]:arcs[0]];
  const x=(dx+ox)*.143,z=(dz+oz)*.143;
  return Array.from({length:steps+1},(_,j)=>{
    const f=j/steps,l=1-f,bend=.069*Math.sin(Math.PI*f)**2*(rand(t.k)-.5);
    if(j>=steps-1)return [t.x+dx*f*.5,t.z+dz*f*.5];
    const u=l*l*(1+2*f),v=l*l*f*.28,w=f*f*(1.14*l+.5*f);
    return [t.x+x*u+(dx-ox)*v+dx*w+dz*bend,t.z+z*u+(dz-oz)*v+dz*w-dx*bend];
  });
}
function cap(batch,x,z,r,dy,c,alt) {
  const y=alt(x,z)+dy;
  let previous;
  for(let i=0;i<=12;i++){
    const a=i*Math.PI/6, px=x+r*Math.sin(a),pz=z+r*Math.cos(a);
    const v=[px,alt(px,pz)+dy,pz];
    if(previous)batch.tri([x,y,z],previous,v,c);
    previous=v;
  }
}
// Finish a visible run as a small spring *inside* the last river hex.
// The curve is determined by its one known link, never a guess about fog.
function spring(t,direction,stream,stones,alt,rim,water,cold) {
  const [dx,dz]=directions[direction];
  const turn=rand(t.k+91)>.5?1:-1;
  const line=Array.from({length:9},(_,j)=>{
    const u=j/8, ahead=.315*u,side=.089*turn*u*u;
    return [t.x-dx*ahead+dz*side,t.z-dz*ahead-dx*side];
  });
  const taper=(x,z)=>1-.91*smooth(Math.hypot(x-t.x,z-t.z)/.33);
  strip(stream,line,(x,z)=>.181*taper(x,z),.012,rim,alt);
  strip(stream,line,(x,z)=>.142*taper(x,z),.017,water,alt);
  if(reserved(t)||t.site||road(t))return;
  const [a,b]=line.at(-1);
  const top=cold?0xeaf0f2:0xb8b4a1;
  for(const [offset,w] of [[0,.066],[-.093,.048],[.105,.036]]){
    const x=a+offset*dz,z=b-offset*dx,y=alt(x,z);
    const peak=[x+w*.21,y+w*1.35,z+w*.18];
    let foot,lip;
    for(let i=0;i<=6;i++){
      const u=Math.sin(i*Math.PI/3)*w,v=Math.cos(i*Math.PI/3)*w;
      const r=[x+u,y-.022,z+v],s=[x+.75*u,y+w*.91,z+.75*v];
      if(i){
        stones.quad(foot,r,s,lip,i%2?0x8c9188:0x747f7c);
        stones.tri(lip,s,peak,top);
      }
      foot=r;lip=s;
    }
  }
}
function bridge(batch,t,axis,alt) {
  const [dx,dz]=directions[axis],level=alt(t.x,t.z);
  function beam(x,y,z,w,h,d,c) {
    const sides=[-1,1].map(j=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
      const a=x+u*w*.5,b=z+v*d*.5;
      return [t.x+dx*a-dz*b,level+y+j*h*.5,t.z+dz*a+dx*b];
    }));
    batch.quad(...sides[1],c);
    for(let i=0;i<4;i++)batch.quad(sides[0][i],sides[1][i],sides[1][(i+1)%4],sides[0][(i+1)%4],c);
  }
  for(let j=-5;j<=5;j++)beam(j*.043,.016+.039*Math.cos(j*.30),0,.042,.034,.198,j%2?0xa16845:0xc99155);
  for(const s of [-1,1]){
    for(const j of [-1,0,1])beam(j*.19,.067,.086*s,.033,.13,.030,0x6e4534);
    beam(0,.108,.086*s,.429,.016,.018,0x955734);
  }
}

function features(group,tiles,net,alt,quality,cold) {
  const river=new Batch(),roads=new Batch(),bridges=new Batch(),glints=new Batch(),stones=new Batch();
  const rim=cold?0xf1fbfe:0xc6ebd2,water=cold?0xb6d8e6:0x6ab8b7;
  const dirt=cold?0xc1bbb1:0xb39966,sand=cold?0xd4cabc:0xeac88b;
  const steps=quality==='low'?5:10;
  for(const t of tiles) {
    const edges=net.get(t.k);
    if(t.water){
      const count=quality==='low'?1:4;
      for(let i=0;i<count;i++){
        const x=t.x+(rand(t.k+39*i)-.5)*.54,z=t.z+(rand(t.k+505*i+31)-.5)*.5;
        const w=rand(t.k+12*i+331)*.12+.05;
        glints.quad([x-w*.5,.005,z],[x+.014-w*.5,.005,z+.012],[x+w*.5,.005,z+.012],[x+w*.5-.015,.005,z],0xf1ffff);
      }
    }
    if((t.river&&!t.water)||edges.water.length){
      const connected=edges.water.length>0;
      const arcs=connected?edges.water:[1,4];
      for(const i of arcs){
        const line=connected?channel(t,arcs,i,steps):pathFrom(t,i,.31,(rand(t.k+29*i)-.5)*.103,steps);
        if(t.water)line.splice(0,Math.floor(steps*.67));
        const first=line[0],last=line.at(-1);
        const start=river.pos.length;
        strip(river,line,.181,.012,rim,alt);
        strip(river,line,.142,.017,water,alt);
        if(!connected || t.water){
          const [x,z]=t.water?first:last;
          cap(river,x,z,.0905,.012,rim,alt);
          cap(river,x,z,.071,.017,water,alt);
        }
        if(t.water) {
          const shore=new T.Color(cold?0xd9eef3:0x9fe0d4);
          for(let j=start;j<river.pos.length;j+=3){
            const fade=smooth((.5-Math.hypot(river.pos[j]-t.x,river.pos[j+2]-t.z))/.115);
            river.col[j]+=(shore.r-river.col[j])*fade;
            river.col[j+1]+=(shore.g-river.col[j+1])*fade;
            river.col[j+2]+=(shore.b-river.col[j+2])*fade;
          }
        }else if(quality!=='low'){
          strip(river,line.slice(2,5),.009,.019,0xc3e6dc,alt);
        }
      }
      if(!t.water&&edges.water.length===1){
        spring(t,edges.water[0],river,stones,alt,rim,water,cold);
      }else if(!t.water&&(!connected||arcs.length!==2||t.bridge)){
        const radius=.091;
        cap(river,t.x,t.z,radius,.012,rim,alt);
        cap(river,t.x,t.z,radius-.019,.017,water,alt);
      }
    }
    if(road(t)||edges.route.length){
      const connected=edges.route.length>0;
      const arcs=connected?edges.route:[1,4];
      for(const i of arcs){
        const line=pathFrom(t,i,connected?.5:.31,t.bridge?0:(rand(t.k+i)-.5)*.049,steps);
        strip(roads,line,.115,.008,dirt,alt);
        strip(roads,line,.086,.011,sand,alt);
      }
      cap(roads,t.x,t.z,.044,.011,sand,alt);
      if(t.bridge)bridge(bridges,t,arcs[0],alt);
    }
  }
  if(river.pos.length)river.mesh(group,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})).name='Rivers';
  if(roads.pos.length)roads.mesh(group).name='Roads';
  if(bridges.pos.length)bridges.mesh(group).name='Bridges';
  if(stones.pos.length)stones.mesh(group).name='Spring stones';
  if(!glints.pos.length)return;
  const m=glints.mesh(group,new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,opacity:.37,vertexColors:true,depthWrite:false}));
  m.name='Water glints';
  return m;
}

export function terrain(tiles,{quality='medium',season='spring',previous,lookup=new Map(tiles.map(t=>[t.k,t]))}={}) {
  const group=new T.Group(),surfaces=[];
  const alt=(x,z)=>heightAt(x,z,lookup);
  group.name='Terrain';
  const net=new Map(tiles.map(t=>[t.k,links(t,lookup)]));
  const relief=tiles.length?landscape(group,tiles,lookup,quality,season,previous):null;
  if(relief)surfaces.push(relief.mesh);
  peaks(group,tiles,season,alt,lookup);
  const glints=features(group,tiles,net,relief?.onMesh||alt,quality,season==='winter');
  function clearance(tile,dx,dz) {
    const {water,route,border}=net.get(tile.k);
    let margin=reserved(tile) ? Math.hypot(dx,dz)-.26 : 1;
    if(tile.stacked&&(tile.deposit||tile.marker||tile.construction)){
      margin=Math.min(margin,Math.hypot(dx-.25,dz-.08)-.17,Math.hypot(dx+.16,dz)-.18);
    }
    for(const [x,z] of border)margin=Math.min(margin,.5-dx*x-dz*z);
    if(tile.river||road(tile)){
      if(!water.length&&tile.river||!route.length&&road(tile))margin=Math.min(margin,Math.abs(dz)-.13);
      for(const i of water.concat(route)){
        const [x,z]=directions[i];
        if(dx*x+dz*z>=0)margin=Math.min(margin,Math.abs(dx*z-dz*x)-.12);
      }
      margin=Math.min(margin,Math.hypot(dx,dz)-.14);
    }
    return margin;
  }
  group.add(grove(tiles,{quality,season,heightAt:alt,clearance}));
  return {group,surfaces,heightAt:alt,blend:relief?.blend,animate(time){
    if(glints&&quality!=='low'){
      glints.position.x=.046*Math.sin(.82*time);
      glints.material.opacity=.35+.097*Math.sin(1.7*time);
    }
  }};
}
