import {miniature} from './hex-render.mjs'
import * as T from './three.mjs'

// Hand-built miniatures. Each site has one opaque batch and one contact shadow
// batch. All measurements are in hex pitches. Local +Z is the front of a house.
const tau = Math.PI * 2
const oak = 0x754336, beam = 0x56332a, pine = 0xae6b41, honey = 0xe6a456
const thatch = 0xe9af4a, tile = 0xcd5237, slate = 0x217589, plaster = 0xffdfa3
const V = (x,y,z) => new T.Vector3(x,y,z)

class Brush {
  constructor() {
    this.pose = new T.Matrix4()
    this.vertices = []
    this.colors = []
  }
  local(x,y,z,yaw,draw,roll=0) {
    const previous = this.pose
    this.pose = previous.clone().multiply(new T.Matrix4().makeRotationY(yaw)
      .multiply(new T.Matrix4().makeRotationZ(roll)).setPosition(x,y,z))
    draw()
    this.pose = previous
  }
  face(paint, ...points) {
    const color = new T.Color(paint)
    const verts = points.map(p=> V(...p).applyMatrix4(this.pose))
    for(let i=2;i<verts.length;i++) {
      for (const p of [verts[0],verts[i-1],verts[i]]) {
        this.vertices.push(p.x,p.y,p.z)
        this.colors.push(color.r,color.g,color.b)
      }
    }
  }
  solid(base,top,paint) {
    const c = Array.isArray(paint) ? paint : [paint]
    for(let i=0;i<base.length;i++) {
      const j=(i+1)%base.length
      this.face(c[i % c.length],base[i],top[i],top[j],base[j])
    }
    this.face(c[0],...top.slice().reverse())
    this.face(c[0],...base)
  }
  box(x,y,z,w,h,d,paint) {
    const corners = level => [[x-w/2,level,z-d/2],[x+w/2,level,z-d/2],[x+w/2,level,z+d/2],[x-w/2,level,z+d/2]]
    this.solid(corners(y-h/2),corners(y+h/2),paint)
  }
  taper(x,y,z,w,h,d,r,paint,n=8,lean=0) {
    const ring = (level,s,offset)=> Array.from({length:n},(_,i)=>{
      const a = (i+.5)*tau/n
      return [x+offset+w*s*Math.cos(a),level,z+d*s*Math.sin(a)]
    })
    this.solid(ring(y,1,0),ring(y+h,r,lean),paint)
  }
  rail(a,b,w,paint) {
    const [p,q] = [V(...a),V(...b)]
    const axis = q.clone().sub(p)
    const mid = p.clone().lerp(q,.5)
    const old = this.pose
    this.pose = old.clone().multiply(new T.Matrix4().makeRotationFromQuaternion(
      new T.Quaternion().setFromUnitVectors(V(0,1,0), axis.clone().normalize())).setPosition(mid))
    this.box(0,0,0,w,axis.length(),w,paint)
    this.pose = old
  }
  finish(material) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo,material)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}

function softGround(spots,material) {
  const vs=[],cs=[]
  for(const [x,y,z,w,d] of spots) {
    const pt = (a,r,alpha)=>{
      vs.push(x+Math.cos(a)*w*r,y,z+Math.sin(a)*d*r)
      cs.push(.078,.046,.034,alpha)
    }
    for(let i=0;i<12;i++) {
      const a=i*tau/12, b=a+tau/12
      pt(a,0,.46);pt(b,.56,.30);pt(a,.56,.30)
      pt(a,.56,.30);pt(b,.56,.30);pt(b,1,0)
      pt(a,.56,.30);pt(b,1,0);pt(a,1,0)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vs,3))
  g.setAttribute('color',new T.Float32BufferAttribute(cs,4))
  const mesh=new T.Mesh(g,material)
  mesh.raycast=()=>{}
  return mesh
}

// Pitch the roofs as a pair of timber slabs, with a carved ridge and a
// projecting verge. The smoke sockets are transformed with each chimney.
function house(ctx, x,z,angle,w,d,h,roof,hero=false,smoke=false) {
  const {b,high,low,winter} = ctx
  const rise=w*(hero ? .52 : .54), eave=w*.12, half=w/2+eave
  const pitch=Math.atan2(rise,half)
  const rake=Math.hypot(rise,half)
  const ridge=h+rise
  const depth=d+eave*2
  ctx.spots.push([x,.017,z,Math.max(w,d)*.84,Math.max(w,d)*.8])
  b.local(x,.011,z,angle,()=>{
    b.box(0,.014,0,w+.018,.045,d+.018,0x756559)
    b.box(0,h/2+.01,0,w,h-.018,d,hero?pine:0xcc8955)
    for(const sign of [1,-1]) {
      const end=sign*d/2
      b.face(pine,[-sign*w/2,h-.008,end],[sign*w/2,h-.008,end],[0,ridge,end])
      b.local(sign*half/2,h+rise/2,0,0,()=>{
        b.box(0,0,0,rake+.008,w*.085,depth,roof)
        if(winter) b.box(-sign*.095*rake,w*.051,0,rake*.79,w*.046,depth*.92,0xf4f8ff)
        if(!low) {
          const lip = new T.Color(roof).multiplyScalar(.72)
          b.box(sign*rake*.465,.004,0,rake*.08,w*.11,depth+.005,lip)
          // A few broad rows of cedar shingles, readable even at a distance.
          if(!winter&&(high || hero)) for(const u of [-.18,.18]) {
            b.box(u*rake,w*.041,0,rake*.32,w*.012,depth*.988,new T.Color(roof).multiplyScalar(u<0 ? .93 : 1.085))
          }
        }
        for(const k of [-1,1]) b.box(0,0,k*depth/2,rake+.015,w*.104,.014,hero?honey:oak)
      },-sign*pitch)
      if(!low || hero) {
        for(const k of [-1,1]) b.box(sign*w*.475,.54*h,k*d*.475,.019,h,.019,oak)
        b.box(sign*w*.51,h*.6,0,.008,h*.38,d*.55,beam)
        for(const k of [-1,1]) b.box(sign*w*.52,h*.6,k*d*.16,.01,h*.24,d*.16,plaster)
      }
    }
    b.box(0,h*.395,d*.5+.005,w*.31,h*.78,.017,beam)
    b.box(0,h*.77,d*.5+.012,w*.45,.016,.018,honey)
    b.box(0,h*.955,d*.5+.003,w,.017,.017,oak)
    b.box(0,ridge+w*.028,0,w*.11,w*.11,depth+.036,hero?oak:beam)
    if(hero) {
      // Crossed golden finials, a sun-shaped gable light and an entry step.
      for(const k of [-1,1]) {
        const e=k*(depth/2+.018)
        for(const side of [-1,1]) {
          b.rail([side*.072,ridge-.067,e],[-side*.038,ridge+.052,e],.019,honey)
          b.rail([-side*.036,ridge+.044,e],[-side*.065,ridge+.06,e],.016,honey)
        }
        b.local(0,h+.047,k*(d*.5+.009),0,()=> b.box(0,0,0,.047,.047,.013,plaster),Math.PI/4)
      }
      b.box(0,.027,d*.5+.025,w*.50,.035,.057,0x9b8168)
      for(const k of [-1,1]) b.box(k*w*.337,h*.59,d*.5+.007,.038,.047,.013,plaster)
    }
    if(smoke) {
      const cx=w*.23, cz=-d*.22, cy=ridge+.028
      b.box(cx,cy-.055,cz,.04,.113,.042,0x745858)
      b.box(cx,cy,cz,.053,.02,.056,0x544845)
      ctx.sockets.push(V(cx,cy+.013,cz).applyMatrix4(b.pose))
    }
  })
}

function fence({b,low},x,z,yaw,length) {
  b.local(x,0,z,yaw,()=>{
    const count = Math.ceil(length/.1)
    for(let i=0;i<=count;i++) b.box(length*(i/count-.5),.045,0,.016,.112,.019,oak)
    b.box(0,.074,.01,length,.018,.012,pine)
    if(!low) b.box(0,.035,.01,length,.015,.012,pine)
  })
}

function tree({b,spots,winter,low},x,z,h,color=0x417557) {
  spots.push([x,.017,z,Math.min(.119,h*.56),h*.42])
  b.taper(x,.002,z,.012,h*.38,.012,.92,oak,5)
  b.taper(x,h*.22,z,h*.32,h*.50,h*.32,.06,color,7)
  if (!low) b.taper(x,h*.47,z,h*.24,h*.53,h*.24,.035,winter?0xf7fbfe:new T.Color(color).multiplyScalar(1.22),7)
}
function yard({b,winter,spots},w,d) {
  b.taper(0,-.009,0,w,.021,d,.98,winter?0xd5ddda:0xdcb272,12)
  spots.push([0,.003,0,w*1.13,d*1.12])
}
function capital(ctx) {
  const {b,low}=ctx
  yard(ctx,.446,.44)
  house(ctx,0,-.095,-.56,.292,.323,.18,slate,true,true)
  plot(ctx,0,-.26,.121,.45,.137,.155,.111,tile)
  plot(ctx,1,.206,.159,-.67,.158,.144,.110,thatch)
  house(ctx,.291,-.075,.54,.112,.15,.085,0xb54732)
  tree(ctx,-.29,-.145,.233)
  tree(ctx,-.33,-.023,.17,0x84a14c)
  // The original low boundary gains a stone footing with a completed palisade.
  const count=low?24:40
  for(let i=0;i<count;i++){
    const a = tau*i/count
    if(Math.min(a,tau-a)<.35) continue
    const h = (Math.cos(a)>0 ? .067 : .105)+.009*Math.sin(2*i)+(ctx.walled ? .045 : 0)
    b.local(.406*Math.sin(a),0,.413*Math.cos(a),a,()=>{
      if(ctx.walled) b.box(0,.024,0,2.69/count,.049,.06,0x81736b)
      b.box(0,h*.45,0,2.66/count,h+.01,.036,i%2?0xa4663b:0x935937)
      if(!low) b.taper(0,h-.002,0,1.6/count,.025,.023,.12,honey,4)
    })
  }
  for(const k of [-1,1]) {
    b.box(k*.103,.061,.389,.045,.137,.045,oak)
    b.taper(k*.103,.125,.389,.049,.052,.049,.045,slate,4)
  }
  b.box(0,.112,.389,.23,.025,.036,honey)
  pennant(ctx,.175,-.273,.485)
}

function pennant({b,group,opaque,foreign},x,z,h) {
  b.taper(x,0,z,.01,h,.01,.66,oak,7)
  b.taper(x,h,z,.016,.029,.016,.08,honey,6)
  const fabric = new Brush()
  const color=foreign?0x783051:0xce4330
  fabric.box(.063,0,0,.126,.084,.008,color)
  fabric.face(color,[.118,-.042,0],[.18,-.043,0],[.118,.014,0])
  fabric.face(color,[.118,-.018,0],[.18,.043,0],[.118,.042,0])
  fabric.local(.054,0,0,0,()=>fabric.box(0,0,0,.037,.037,.012,plaster),.785)
  const flag=fabric.finish(opaque)
  flag.position.set(x,h-.054,z)
  group.add(flag)
  flag.name='pennant'
}

function village(ctx) {
  yard(ctx,.33,.284)
  house(ctx,-.111,-.115,.51,.204,.204,.138,0xbe4934,false,true)
  house(ctx,.177,-.10,-.69,.174,.188,.115,0xe29a47)
  plot(ctx,0,-.226,.135,.47,.149,.169,.102,0x398596)
  plot(ctx,1,.109,.176,-.92,.161,.181,.103,0xd14d36)
  fence(ctx,-.151,.29,-.33,.24)
  fence(ctx,.301,.097,1.25,.232)
  tree(ctx,.002,-.319,.204)
  tree(ctx,.357,-.153,.18,0x819048)
  tree(ctx,-.331,-.108,.207,0x4d7953)
  if(ctx.high) tree(ctx,-.374,-.013,.138,0x9da139)
}

function farm(ctx) {
  const {b,group,opaque,low,winter,spots}=ctx
  b.local(0,0,0,-.20,()=>{
    const patches=[[-.22,-.157,.347,.232,0xd68e36],[.151,-.187,.342,.214,0xe7a338],
      [-.21,.106,.377,.257,0xefbb4a],[.171,.066,.339,.235,0xd18735],
      [-.067,.32,.416,.13,0xdca343],[.238,.257,.161,.107,0xf4c250]]
    for(const [x,z,w,d,c] of patches){
      b.box(x,.003,z,w,.024,d,winter?0xe2eef4:c)
      if(!low) for(let i=1;i<Math.round(w/.037);i++){
        b.box(x-w/2+i*.037,.017,z,.017,.009,d*.966,winter?0xf5f8f8:new T.Color(c).multiplyScalar(1.20))
      }
    }
  })
  house(ctx,-.23,-.118,.48,.157,.18,.113,tile)
  fence(ctx,.069,.385,.27,.262)
  tree(ctx,-.343,.10,.173,0x789343)
  const x=.097,z=-.03
  spots.push([x,.027,z,.172,.183])
  b.taper(x,.015,z,.11,.238,.11,.58,plaster,10)
  b.taper(x,.022,z,.113,.035,.113,.923,oak,10)
  b.taper(x,.238,z,.108,.118,.108,.08,tile,9)
  b.box(x,.071,z+.091,.046,.082,.02,oak)
  const blades=new Brush()
  for(let k=0;k<4;k++) blades.local(0,0,0,0,()=>{
    blades.box(.104,0,0,.236,.014,.016,beam)
    blades.box(.144,.031,0,.145,.045,.008,0xfff6d0)
    if(!low) for(const i of [0,1,2,3]) blades.box(.08+i*.043,.031,.006,.006,.048,.005,pine)
  },k*tau/4)
  blades.box(0,0,.006,.041,.041,.041,honey)
  const wheel=blades.finish(opaque)
  wheel.position.set(x,.249,z+.142)
  wheel.rotation.x=-.33
  group.add(wheel)
  wheel.name='mill'
}

function mine(ctx) {
  const {b,low,high,winter}=ctx
  yard(ctx,.345,.31)
  const stone = [0x8b8889,0x81777b,0x9f9690]
  b.local(0,.009,0,-.32,()=>{
    for (const [x,z,w,h,j] of [[-.146,-.139,.201,.301,0],[.118,-.124,.217,.40,1],
      [.267,.025,.126,.232,0],[-.23,.067,.123,.191,2],[.154,.098,.107,.172,2]]) {
      b.taper(x,0,z,w,h,w*.95,.37,stone[j],7,-.041)
      if(winter) b.taper(x-.037,h-.043,z,w*.5,.052,w*.48,.74,0xe8f0f3,7,-.009)
    }
    // Black opening framed by a broad cross-beam and a rusty metal cap.
    b.box(0,.09,.129,.222,.183,.079,0x342933)
    for (const k of [-1,1]){
      b.box(k*.109,.101,.176,.045,.21,.042,oak)
      b.box(k*.109,.054,.182,.049,.027,.046,0x6d6260)
      b.rail([k*.093,.114,.19],[k*.051,.175,.19],.022,honey)
      b.box(k*.046,.026,.29,.015,.013,.25,0x4b4746)
    }
    b.box(0,.19,.175,.31,.042,.082,pine)
    b.box(0,.217,.157,.34,.018,.11,0xac5838)
    if(!low) for(let i=0;i<6;i++) b.box(0,.019,.183+i*.042,.154,.015,.017,0x6c4636)
    b.taper(0,.051,.313,.062,.062,.046,1.28,0x655550,4)
    for(const k of [-1,1]) {
      b.taper(.025*k,.11,.31,.037,.027,.032,.45,0x9a6d52,6)
      b.box(k*.054,.045,.313,.017,.039,.066,0x322e32)
    }
    if(high) for (let i=0;i<4;i++){
      b.taper(.174+i*.037,.015,.18-(i%2)*.052,.044,.037+.034*(i%3),.042,.53,i%2?0xbb6b39:0x70473a,6)
    }
  })
  tree(ctx,-.318,-.113,.261)
  tree(ctx,.356,-.118,.196)
}

// Buildings share the same drawings at map and neighbourhood scales. Two
// small plots show the latest completed projects. Never read the queue.
function plot(ctx,index,x,z,angle,w,d,h,roof) {
  const kind=ctx.plots[index]
  if (!kind) return house(ctx,x,z,angle,w,d,h,roof)
  const s=w/.475
  const part={...ctx,low:true,high:false,spots:[]}
  ctx.spots.push([x,.016,z,w*.93,d*.79])
  ctx.b.local(x,.012,z,angle*.41,()=>{
    ctx.b.pose.scale(V(s,s,s))
    buildings[kind](part)
  })
}

function settlement(ctx){
  yard(ctx,.288,.222)
  plot(ctx,0,-.134,-.043,.57,.189,.235,.113,tile)
  plot(ctx,1,.14,.064,-.44,.142,.163,.098,thatch)
  tree(ctx,.089,-.172,.19)
  fence(ctx,-.138,.166,-.21,.215)
}

function city(ctx){
  yard(ctx,.4,.371)
  house(ctx,-.001,-.14,-.47,.255,.276,.157,tile,true,true)
  house(ctx,-.277,-.047,.58,.131,.176,.095,thatch)
  house(ctx,.24,-.061,.51,.154,.187,.121,slate)
  plot(ctx,0,-.177,.182,.57,.186,.163,.125,0x4a9896)
  plot(ctx,1,.138,.193,-.71,.169,.179,.111,0xdba352)
  tree(ctx,.329,.114,.171)
  if(!ctx.walled) fence(ctx,-.31,.154,-1.2,.211)
  pennant(ctx,.164,-.265,.383)
}

function palisade({b,low},size=.422) {
  const n=low?12:20
  for(let i=1;i<n;i++){
    const a=tau*i/n
    b.local(size*Math.sin(a),0,size*Math.cos(a),a,()=>{
      b.box(0,.053,0,tau*size/n,.121,.042,i%2 ? pine:oak)
      b.box(0,.064,.017,.024,.143,.031,honey)
    })
  }
}

function tower({b,spots,winter,low},x,z,s,roof){
  spots.push([x,.022,z,.218*s,.211*s])
  b.local(x,0,z,.266,()=>{
    b.pose.scale(V(s,s,s))
    b.taper(0,-.009,0,.19,.11,.19,.75,0x877b72,4)
    b.box(0,.189,0,.176,.214,.176,pine)
    for(const dx of [-1,1])for(const dz of [-1,1]){
      b.box(dx*.088,.237,dz*.088,.025,.33,.025,beam)
      if(!low) b.rail([dx*.085,.174,dz*.08],[dx*.145,.259,dz*.14],.019,oak)
    }
    b.box(0,.266,0,.31,.035,.31,honey)
    b.box(0,.294,0,.275,.05,.275,oak)
    b.taper(0,.388,0,.26,.16,.26,.041,roof,4)
    if(winter) b.taper(0,.416,0,.229,.145,.229,.05,0xf7fbff,4)
    b.taper(0,.541,0,.022,.057,.022,.11,honey,5)
  })
}

function watchtower(ctx) {
  yard(ctx,.237,.23)
  tower(ctx,.029,-.026,1,slate)
  tree(ctx,-.219,.04,.193)
  fence(ctx,.066,.228,.31,.207)
}

function fort(ctx) {
  yard(ctx,.373,.361)
  palisade(ctx,.345)
  tower(ctx,-.175,-.087,.727,tile)
  tower(ctx,.178,.083,.71,tile)
  house(ctx,.081,-.142,.36,.14,.196,.117,slate)
  pennant(ctx,.071,-.241,.418)
}

function crates({b},x,z) {
  for(const [dx,dy] of [[-.057,.064],[.057,.064],[.008,.155]]){
    b.box(x+dx,dy,z,.101,.09,.098,honey)
    for(const k of [-1,1]) b.box(x+dx+k*.03,dy,z,.011,.093,.101,oak)
  }
}

function well(ctx){
  const {b}=ctx
  b.taper(0,.007,.02,.144,.122,.144,1,0x9c8f7c)
  b.taper(0,.129,.02,.119,.005,.119,.992,0x3e737b)
  for(const i of [-1,1]) {
    b.box(i*.117,.14,.02,.034,.268,.034,pine)
    b.local(i*.08,.256,.02,0,()=>b.box(0,0,0,.201,.033,.241,slate),-i*.59)
  }
  b.box(0,.175,.02,.315,.026,.026,beam)
}
function granary(ctx){
  const {b,winter}=ctx
  house(ctx,-.104,-.034,-.351,.257,.293,.146,thatch)
  b.taper(.177,.011,.056,.112,.177,.112,1,pine)
  for (const y of [.038,.153]) b.taper(.177,y,.056,.12,.021,.12,1,oak)
  b.taper(.177,.182,.056,.137,.108,.137,.055,winter?0xf5f9fa:thatch)
}
function smithy(ctx){
  const {b}=ctx
  house(ctx,-.078,-.057,-.314,.222,.279,.139,0x5a6773)
  b.taper(.151,.014,.031,.134,.197,.134,.625,0x7c635c,7)
  b.taper(.151,.191,.031,.074,.157,.074,.73,0x605056,7)
  b.taper(.151,.329,.031,.071,.032,.071,1,beam,7)
  b.box(.151,.073,.139,.122,.098,.045,0xb23e26)
  b.box(.151,.055,.167,.083,.056,.016,0xffbd57)
  ctx.sockets.push(V(.151,.367,.031).applyMatrix4(b.pose))
}
function barracks(ctx){
  house(ctx,-.141,.018,.195,.181,.347,.104,tile)
  house(ctx,.098,-.036,.195,.181,.347,.104,0x98362b)
  for (let i=0;i<3;i++){
    const x=.026+.077*i
    ctx.b.box(x,.057,.188,.059,.083,.027,i===1?slate:honey)
    ctx.b.box(x,.068,.204,.015,.018,.01,oak)
  }
}
function roofStand({b},x,z,yaw,c){
  b.local(x,0,z,yaw,()=>{
    for(const s of [-1,1]) b.box(s*.124,.097,0,.021,.168,.022,oak)
    b.box(0,.053,.036,.295,.081,.091,pine)
    for(let i=-2;i<=2;i++) b.box(i*.063,.172,.022,.064,.035,.199,i%2 ? plaster:c)
    for(const i of [-1,0,1]) b.taper(i*.081,.083,.047,.035,.034,.029,.55,i===0?tile:thatch,6)
  })
}
function shrine(ctx) {
  const {b}=ctx
  for(let i=1;i<8;i++){
    const a=i/8*tau
    b.local(.267*Math.sin(a),0,.247*Math.cos(a),a,()=>{
      b.taper(0,0,0,.061,i%2 ? .128:.194,.066,.7,0x888583,5)
    })
  }
  b.taper(0,.014,0,.158,.076,.158,.746,0x645959,8)
  b.taper(0,.086,0,.098,.249,.098,.649,0x397078,4)
  b.taper(0,.332,0,.087,.08,.087,.072,honey,4)
  b.local(0,.221,.067,0,()=>b.box(0,0,0,.075,.075,.021,plaster),Math.PI/4)
}
function boat({b},x,y,z,yaw,stage) {
  b.local(x,y,z,yaw,()=>{
    b.taper(0,0,0,.044,.074,.179,1.436,oak,8)
    b.taper(0,.073,0,.048,.008,.216,1,stage==='yard'?beam:honey,8)
    for(const k of [-1,1]){
      b.rail([0,.018,k*.139],[0,.114,k*.258],.026,pine)
      if(stage==='yard') for(let i=-2;i<=2;i++){
        b.rail([0,.072,.072*i],[k*.096,.143,.076*i],.017,honey)
      }
    }
    if(stage==='sail'){
      b.box(0,.209,0,.018,.318,.018,oak)
      b.local(0,.25,.023,.45,()=>{
        b.box(0,.087,0,.244,.014,.018,beam)
        for(let i=-2;i<=2;i++) b.box(i*.039,0,.025-.004*i*i,.04,.149,.016,i%2?tile:plaster)
      })
    }
  })
}
function dock(ctx,large){
  const {b}=ctx
  for(const i of [-1,1])for(const j of [-1,1]) b.box(-.124+i*.148,.019,j*.241,.034,.148,.034,oak)
  for(let i=-5;i<=5;i++) b.box(-.124,.031,i*.051,.276,.032,.048,i%2 ? pine:honey)
  b.local(-.117,.043,-.103,0,()=>house(ctx,0,0,.081,.183,.233,.127,large?slate:tile))
  boat(ctx,.159,.004,.044,-.268,large?'sail':'fishing')
  if (large) crates(ctx,-.135,.184)
  else for (const x of [-.182,-.075]) b.taper(x,.042,.172,.052,.093,.052,.866,oak)
}
function shipyard(ctx){
  const {b}=ctx
  for(let i=-2;i<=2;i++) b.box(.061,.041,.091*i,.293,.06,.033,pine)
  boat(ctx,.062,.063,0,0,'yard')
  b.box(-.162,.169,-.082,.042,.336,.044,oak)
  b.box(-.033,.315,-.082,.382,.035,.031,honey)
  b.rail([-.15,.168,-.082],[.063,.312,-.082],.026,pine)
  b.box(.108,.249,-.082,.011,.119,.013,beam)
}
function quarry(ctx){
  yard(ctx,.367,.314)
  const {b}=ctx
  for(let i=0;i<3;i++) {
    const w=.206-.037*i
    for (let j=-1;j<=1;j++){
      const dy=.09+.056*i+.024*Math.sin(j*8+i)
      b.box(j*(w+.009),dy*.5,-i*.147+.045,w,dy,.143,j===0?0xb3a99f:0x8e8d8e)
      b.box(j*(w+.009),dy,-i*.147+.045,w,.009,.141,ctx.winter?0xf3f6f5:0xc9bfaf)
    }
  }
  for(const dx of [-.078,.07]) b.box(dx,.048,.227,.137,.085,.108,0xb2a698)
  b.box(.279,.208,.069,.046,.412,.048,oak)
  b.rail([.281,.2,.069],[.014,.37,.105],.035,pine)
  b.box(.021,.262,.104,.011,.215,.011,beam)
}
function logging(ctx) {
  const {b}=ctx
  yard(ctx,.362,.298)
  house(ctx,-.097,-.048,-.39,.219,.291,.127,tile)
  tree(ctx,.185,-.184,.361)
  tree(ctx,-.289,-.156,.256)
  tree(ctx,-.32,.037,.184)
  b.local(.151,0,.128,.62,()=>{
    for(let row=0;row<3;row++) for(let i=0;i<3-row;i++){
      const x=(i-1+row/2)*.092,y=.058+row*.077
      b.box(x,y,0,.082,.082,.322,oak)
      b.box(x,y,.163,.074,.074,.014,honey)
    }
  })
}
function pasture(ctx){
  house(ctx,-.118,-.174,.351,.166,.151,.109,thatch)
  for(const d of [-1,1]){
    fence(ctx,d*.297,0,Math.PI/2,.456)
    fence(ctx,0,d*.232,0,.594)
  }
  for (const [x,z] of [[.137,-.073],[-.128,.089],[.083,.103]]) {
    ctx.b.local(x,.035,z,x*9.32,()=>{
      ctx.b.taper(0,.017,0,.062,.059,.081,.837,0xfff5d4,7)
      ctx.b.box(0,.052,.077,.055,.054,.066,beam)
      for (const k of [-1,1]) ctx.b.box(k*.03,0,0,.014,.063,.089,oak)
    })
  }
}
function camp(ctx){
  yard(ctx,.337,.282)
  for(const [x,z,c] of [[-.158,-.131,tile],[.143,-.138,plaster],[-.154,.12,thatch]]){
    ctx.b.local(x,0,z,-.275,()=>{
      ctx.b.taper(0,.008,0,.146,.195,.147,.047,c,4)
      ctx.b.face(beam,[-.045,.016,.105],[.045,.016,.105],[0,.151,.038])
      ctx.b.box(0,.187,0,.013,.071,.013,oak)
    })
  }
  pennant(ctx,.098,.098,.35)
}
function tradePost(ctx) {
  yard(ctx,.389,.282)
  house(ctx,-.139,-.132,-.346,.207,.195,.149,slate)
  roofStand(ctx,.145,.048,-.561,tile)
  roofStand(ctx,-.147,.131,.31,thatch)
  crates(ctx,.184,-.149)
}
function strongRoom(ctx,royal){
  house(ctx,-.059,-.013,-.454,.24,.302,.157,royal ? slate:0x8e5259,true)
  ctx.b.taper(.16,.013,.087,.089,.124,.089,1,0x916233,6)
  for (let j=0;j<(royal?4:2);j++) ctx.b.taper(.16,.137+.028*j,.087,.081,.022,.081,1,0xffcd49)
}

const buildings = {
  granary, longhouse: c=>house(c,0,0,-.623,.252,.419,.168,slate,true,true),
  storehouse(c){house(c,-.056,-.06,-.218,.306,.269,.162,0x398694);crates(c,.079,.167)},
  treasury:c=>strongRoom(c,false), well, palisade, barracks,
  hirdHall:c=>house(c,0,0,.667,.29,.369,.193,tile,true,true),
  stable(c){house(c,-.052,-.097,.17,.295,.204,.123,thatch);fence(c,.021,.159,.16,.367)},
  smithy, market(c){roofStand(c,-.111,-.125,-.273,tile);roofStand(c,.08,.121,.304,slate)},
  shipyard, shrine,
  workshop(c){house(c,-.042,-.05,.319,.246,.257,.122,tile,false,true);crates(c,-.082,.155)},
  greatTemple(c){house(c,0,0,.387,.308,.3,.164,slate,true);tower(c,-.07,-.086,.925,thatch)},
  royalMint:c=>strongRoom(c,true)
}
const sites = {capital,city,village,settlement,farm,fishery:c=>dock(c,false),logging,quarry,mine,pasture,
  fort,tradePost,harbor:c=>dock(c,true),watchtower,camp,shrine}
const models={...buildings,...sites}
export const landmarkKinds=Object.freeze(Object.keys(models))
const names=new Map(landmarkKinds.map(key=>[key.toLowerCase(),key]))
const canonical=key=>typeof key==='string'?names.get(key.toLowerCase()):undefined

// Repeated sites share the same materials and buffers per visible batch.
// The separate transforms allow frustum culling, picking and stacked units.
export function landmarks(tiles,{quality='medium',season='spring'}={}) {
  const group=new T.Group(), templates=new Map()
  const opaque=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const contact=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})
  const machines=[]
  const low=quality==='low', sockets=[], flags=[], wheels=[]
  for(const tile of tiles) {
    const mini=tile.mini&&miniature(T,tile.mini,quality,opaque,templates)
    const site=mini?tile.mini.name:canonical(tile.site)
    if(!site) continue
    const civic=site==='capital'||site==='city'||site==='village'||site==='settlement'
    const built=civic && Array.isArray(tile.buildings)?tile.buildings.map(canonical):[]
    const walled=built.includes('palisade'), foreign=tile.owner===2
    const plots=built.filter(name=>Object.hasOwn(buildings,name)&&name!=='palisade'&&
      !(site==='capital'&&name==='longhouse')).slice(-2)
    const key=[site,walled,foreign,...plots].join('/')
    if(!mini&&!templates.has(key)){
      const ctx={b:new Brush(),spots:[],sockets:[],low,high:quality==='high',winter:season==='winter',
        group:new T.Group(),opaque,walled,foreign,plots}
      if(!Object.hasOwn(sites,site)||site==='shrine') yard(ctx,site==='palisade' ? .406 : .329,.32)
      models[site](ctx)
      if(walled && site!=='capital') palisade(ctx)
      ctx.group.add(ctx.b.finish(opaque))
      if(!low && ctx.spots.length) ctx.group.add(softGround(ctx.spots,contact))
      templates.set(key,{root:ctx.group,sockets:ctx.sockets})
    }
    const model=mini||templates.get(key),root=model.root.clone()
    if(mini)root.rotation.y=tile.mini.angle
    const s=tile.stacked ? .627 : 1
    root.scale.setScalar(s)
    root.position.set(tile.x-(tile.stacked ? .175 : 0),tile.y,tile.z)
    root.name=site
    root.traverse(o=>{
      o.userData.key=tile.k
      if(o.material?.transparent) o.raycast=()=>{}
      if(o.name==='pennant') flags.push(o)
      if(mini&&!low&&tile.mini.working&&tile.mini.stage===3&&['Wheel','Blade','Embers'].includes(o.name))machines.push({o,y:o.position.y})
      if(o.name==='mill') wheels.push(o)
    })
    group.add(root)
    if(!low) for(const socket of model.sockets) sockets.push({p:socket.clone().multiplyScalar(s).add(root.position),s})
  }
  const count=quality==='high'?5:3
  let smoke
  if(sockets.length) {
    smoke=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
      new T.MeshBasicMaterial({color:0xfff7e8,transparent:true,opacity:.61,depthWrite:false}),count*sockets.length)
    smoke.raycast=()=>{}
    group.add(smoke)
  }
  const matrix=new T.Matrix4()
  function animate(time){
    for(const {o,y} of machines){
      if(o.name==='Wheel')o.rotation.x=time*.91
      if(o.name==='Blade')o.position.y=y+.026*Math.sin(time*5)
      if(o.name==='Embers')o.scale.y=1+.18*Math.sin(time*7)
    }
    for(const flag of flags) {
      flag.rotation.y=.49+.21*Math.sin(time*2.6)
      flag.rotation.z=.07*Math.cos(time*3.1)
    }
    for(const wheel of wheels) wheel.rotation.z=.66-.6*time
    if(!smoke) return
    sockets.forEach(({p,s},i)=>{
      for(let j=0;j<count;j++){
        const t=(.265*time+j/count+.37*i+.14)%1
        const r=(.009+.024*Math.sin(Math.PI*t))*s
        matrix.makeScale(r*1.17,r,r)
          .setPosition(p.x+(t*t*.16+.009*Math.sin(8*t+i))*s,p.y+.187*t*s,p.z+.026*t*s)
        smoke.setMatrixAt(i*count+j,matrix)
      }
    })
    smoke.instanceMatrix.needsUpdate=true
    smoke.boundingSphere=null
  }
  animate(0)
  // The city itself stays in place when a building is added within its
  // footprint. Separate outposts reveal only their own meshes. Their ordinary
  // materials are shared across the district and must not be faded in place.
  const fading=new Map()
  function reveal(builds) {
    if(!builds?.size&&!fading.size)return
    for(const root of group.children) {
      const k=root.userData.key
      const progress=builds?.get(k)
      if(progress==null) {
        const records=fading.get(root)
        if(!records)continue
        for(const [mesh,base] of records){
          mesh.material.dispose()
          mesh.material=base
        }
        fading.delete(root)
      }else{
        if(!fading.has(root)) {
          const records=[]
          root.traverse(mesh=>{
            if(!mesh.material) return
            records.push([mesh,mesh.material])
            mesh.material=mesh.material.clone()
            mesh.material.transparent=true
          })
          fading.set(root,records)
        }
        for(const [mesh,base] of fading.get(root))mesh.material.opacity=base.opacity*progress
      }
    }
  }
  return {group,animate,reveal}
}
