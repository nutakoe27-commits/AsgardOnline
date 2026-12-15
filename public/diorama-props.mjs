import * as T from './three.mjs';
import { Batch } from './diorama-ground.mjs';

// CPU-only stamps. Every visible chunk is baked to one pickable mesh, regardless
// of the number of animals, grains or stones in its cells.
const stamps={
    rock:new T.IcosahedronGeometry(1),
    soft:new T.DodecahedronGeometry(1),
    box:new T.BoxGeometry(1,1,1),
    rod:new T.CylinderGeometry(1,1,1,8),
    point:new T.ConeGeometry(1,1,6),
};
const pose=(x,y,z,rx=0,ry=0,rz=0)=>new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z);
const bark=0x77412b, oak=0xb7703a, gold=0xffc15c, pale=0xffe6ad, dark=0x32353b;
const right=Math.PI/2;

function tools(batch,base,quality,snow){
    const p=new T.Vector3();
    function part(shape,color,w,h,d,m){
        m.premultiply(base).scale(new T.Vector3(w,h,d));
        const source=shape.attributes.position;
        const tint=new T.Color(color);
        for(let i=0,n=shape.index?.count??source.count;i<n;i++){
            p.fromBufferAttribute(source,shape.index?shape.index.getX(i):i).applyMatrix4(m);
            batch.vertex([p.x,p.y,p.z],tint);
        }
    }
    const make=shape=>(...args)=>part(shape,...args);
    return {
        box:make(stamps.box),rock:make(stamps.rock),round:make(quality==='low'?stamps.rock:stamps.soft),
        rod:make(stamps.rod),tip:make(stamps.point),low:quality==='low',high:quality==='high',snow,
    };
}

function animal({round,box,rock,tip,high,low},sheep,second){
    const wool=second?0xffefcf:0xfff9e9,hide=second?0x9e543a:0xb86032;
    const face=sheep?0x4c403b:hide;
    for(const s of [-1,1]){
        for(const z of [-1,1]){
            box(sheep?dark:bark,.039,.127,.046,pose(s*.059,.042,z*.090));
        }
    }
    round(sheep?wool:hide,.116,.107,.186,pose(0,.141,0));
    if(sheep&&!low){
        for(const s of [-1,1])for(const z of [-1,1]){
            rock(wool,.080,.072,.089,pose(.052*s,.186,.061*z));
        }
    }else if(!sheep){
        round(wool,.116,.107,.065,pose(0,.144,-.018,.42,.27));
        if(high)rock(wool,.060,.045,.05,pose(-.043,.200,-.085));
    }
    round(face,.087,.093,.094,pose(0,.193,.144));
    if(!sheep){
        round(0xf8b48d,.077,.050,.055,pose(0,.173,.221));
        box(wool,.034,.073,.035,pose(0,.237,.207,-.52));
    }else round(wool,.069,.042,.063,pose(0,.255,.147));
    for(const s of [-1,1]){
        rock(face,.060,.033,.031,pose(.089*s,.219,.138,0,0,.33*s));
        if(!sheep)tip(pale,.031,.134,.031,pose(.104*s,.288,.175,.44,0,-.92*s));
        if(!low)rock(sheep?pale:dark,.013,.013,.013,pose(.046*s,.221,.209));
    }
    if(high)round(wool,.033,.045,.026,pose(0,.165,-.167));
}

function mineral({rock,round,high,snow},ore){
    const colors=ore?[0x464959,0x645757,0x383c49]:[0xa49a86,0xd3cbb6,0x928e84];
    for(const [x,z,r,h,c] of [[-.12,-.067,.159,.18,0],[.082,-.04,.183,.24,1],[.161,.115,.115,.115,2],[-.108,.114,.157,.111,1]]){
        rock(colors[c],r,h,r*.89,pose(x,.019,z,.26,c*.95,-.22));
        if(snow)rock(0xf2f9fd,r*.67,h*.31,r*.65,pose(x,h*.71,z,.26,c*.95,-.22));
    }
    if(ore){
        // Tempered blue facets and rust seams distinguish ore from pale granite.
        for(const [x,z,rz,y] of [[-.096,-.085,.84,.16],[.080,-.038,-.85,.204],[.086,.103,-.78,.118]]){
            rock(0xcb7439,.104,.161,.078,pose(x,y-.046,z,.1,.2,rz));
            rock(0x7394a9,.081,.156,.068,pose(x,y,z,.04,.16,rz));
            rock(0xdae2e8,.024,.115,.046,pose(x+.046*rz,y+.028,z+.021,.04,.11,rz));
        }
    }else if(high){
        round(0xd0c3aa,.064,.047,.067,pose(-.248,.021,.074));
        rock(0xae9e87,.058,.035,.038,pose(.033,.014,.206));
    }
}

function sheaf({rod,rock,tip,high,low}){
    for(let i=-2;i<=2;i++){
        const a=i*.26,h=.231-.012*Math.abs(i);
        rod(0xc78228,.018,h,.018,pose(-a*.012,h*.5,0,0,0,-a));
        const x=.146*Math.sin(a),y=.114+.146*Math.cos(a);
        rock(i%2?0xffac20:0xffca4b,.043,.083,.045,pose(x,y,0,0,0,-a));
        if(!low)tip(pale,.013,.078,.013,pose(.225*Math.sin(a),.114+.225*Math.cos(a),0,0,0,-a));
        if(high)rock(0xf08b22,.025,.048,.036,pose(x-.013,y-.03,.025,0,0,.28-a));
    }
    rod(bark,.057,.032,.052,pose(0,.094,0));
    rod(0x395c56,.059,.016,.053,pose(0,.110,0));
}

function fish({round,tip,rock,rod,low,high},second){
    const blue=second?0x296f79:0x255774;
    round(blue,.161,.072,.078,pose(0,.060,0,0,0,.31));
    round(0xd8e7d6,.140,.038,.045,pose(.011,.042,.042,0,0,.31));
    tip(0xe78247,.060,.100,.082,pose(-.148,.035,0,0,0,-1.27));
    rock(0xe78247,.055,.07,.021,pose(-.021,.102,0,0,0,.25));
    if(!low)for(const s of [-1,1]){
        rock(pale,.018,.018,.018,pose(.093,.104,s*.043));
        rock(dark,.010,.011,.011,pose(.097,.109,s*.051));
    }
    for(const s of [-1,1]){
        rod(0xecfff4,.006,.180,.006,pose(.003,.018,.108*s,0,0,right));
        if(high)rock(0xd4faf4,.022,.018,.017,pose(-.191,.046,.054*s));
    }
}

function stones({rock,box,high,snow}){
    const granite=0x67696a;
    for(const s of [-1,1]){
        box(granite,.124,.328,.144,pose(s*.145,.135,0,0,0,.085*s));
        rock(0x9e9885,.075,.052,.068,pose(.247*s,.008,.072));
        if(high)box(gold,.016,.156,.016,pose(s*.146,.148,.073,0,0,.085*s));
    }
    box(0x8c938f,.503,.085,.164,pose(0,.315,0,0,0,.038));
    if(snow)box(0xecf5ef,.503,.016,.162,pose(0,.360,0,0,0,.038));
    for(const s of [-1,1])box(granite,.072,.19,.085,pose(s*.194,.06,-.164,0,.24*s));
    rock(0x2a867f,.074,.134,.072,pose(0,.083,.044));
}

function barrow({round,box,snow,high}) {
    // Turf mound, stone-lined entrance and a carved rune at the crest.
    round(0x75614c,.31,.16,.28,pose(0,.01,0));
    round(snow ? 0xf0f4eb : 0x7e9855,.30,.15,.26,pose(0,.053,0));
    for (const side of [-1,1]) box(0x908676,.067,.145,.12,pose(side*.082,.075,.209));
    box(0x312f30,.107,.116,.08,pose(0,.064,.218));
    box(0xb7aa8e,.25,.055,.113,pose(0,.15,.209));
    box(0x606a6b,.12,.233,.066,pose(0,.25,-.04,0,0,.12));
    if (high) box(gold,.016,.083,.01,pose(-.005,.305,-.005,0,0,.12));
}

function ruins({box,rock,snow}) {
    // Broken L-shaped curtain wall. The gaps remain open at strategic zoom.
    for (let i=0;i<5;i++) {
        const h=[.12,.21,.17,.34,.29][i];
        box(0x827665,.103,h,.103,pose(i*.10-.2,h/2,-.14));
        box(snow ? 0xe9f3f5 : 0xaca48f,.106,.039,.11,pose(i*.10-.2,h,-.14));
    }
    for (let i=0;i<3;i++) box(0x8c806f,.10,.26-.075*i,.095,pose(.20,.12-.037*i,i*.10-.04));
    rock(0xbdb097,.116,.107,.11,pose(-.114,.012,.16));
    rock(0x746e64,.08,.096,.134,pose(.014,.02,.089,.2,.4));
}

function wagon({box,rod,round,high}){
    box(bark,.43,.086,.222,pose(0,.115,0));
    box(oak,.40,.044,.243,pose(0,.17,0));
    round(pale,.194,.131,.148,pose(-.029,.222,0));
    for(const sign of [-1,1]){
        round(0xb7563b,.025,.134,.15,pose(-.027+.083*sign,.223,0));
        for(const s of [-1,1]){
            const m=pose(.142*sign,.074,.127*s,right);
            rod(bark,.085,.043,.085,m);
            rod(gold,.031,.053,.031,pose(.142*sign,.074,.127*s,right));
        }
    }
    if(high)box(0x357371,.063,.071,.149,pose(.17,.206,.006));
}

function scaffold({box,rod,high}){
    for(const s of [-1,1]){
        box(bark,.444,.050,.044,pose(0,.067,.151*s));
        box(oak,.453,.038,.062,pose(0,.260,.151*s));
        box(oak,.032,.035,.402,pose(s*.19,.206,0));
        for(const d of [-1,1])box(bark,.036,.332,.036,pose(s*.197,.134,d*.153));
    }
    box(oak,.427,.031,.033,pose(0,.154,-.148,0,0,.47));
    for(const s of [-1,1]){
        rod(oak,.039,.244,.039,pose(0,.041,s*.045,0,0,right));
    }
    box(0xd5682e,.177,.084,.013,pose(-.11,.279,.162));
    if(high)box(pale,.034,.084,.015,pose(-.128,.279,.163));
}

export function props(tiles,{quality='medium',season='spring',heightAt}={}) {
    const group=new T.Group(), batch=new Batch(),keys=[];
    group.name='Map props';
    for(const t of tiles){
        if(t.v===false)continue;
        const caravan=t.marker?.[0]==='units'&&t.marker[1]==='Caravan';
        if(t.site&&!caravan)continue;
        const stack=!!t.stacked, tiny=stack||!!t.river;
        const scale=tiny?.65:1;
        const centerX=stack?-.18:t.river&&!t.site?.197:0;
        function place(model,dx=0,dz=0,s=1,yaw=0,arg){
            const x=t.x+centerX+dx*scale,z=t.z+dz*scale;
            const y=heightAt?.(x,z)??t.y??0;
            const size=s*scale;
            const local=pose(x,y,z,0,yaw).scale(new T.Vector3(size,size,size));
            model(tools(batch,local,quality,season==='winter'),arg);
        }
        if(caravan){
            place(wagon,0,t.site?.37:0,t.site?.48:1,-.48);
        }else if(t.construction){
            place(scaffold,0,0,1,-.33);
        }else if(t.marker?.[0]==='sites'){
            const model=t.marker[1]==='Barrow' ? barrow : t.marker[1]==='North ruins' ? ruins : stones;
            place(model,0,0,1,-.34);
        }else if(t.deposit==='Iron'||t.deposit==='Stone'){
            place(mineral,0,0,1,-.21,t.deposit==='Iron');
        }else if(t.deposit==='Cattle'||t.deposit==='Sheep'){
            const draw=(parts,second)=>animal(parts,t.deposit==='Sheep',second);
            const solo=tiny||quality==='low';
            place(draw,solo?0:-.128,solo?0:.046,solo?1.12:.9,.74,false);
            if(!solo)place(draw,.144,-.079,.69,-.27,true);
        }else if(t.deposit==='Wheat'){
            place(sheaf,0,0,1.04,-.4);
            if(!tiny&&quality!=='low'){
                place(sheaf,-.161,.084,.72,.56);
                place(sheaf,.183,-.032,.65,.54);
            }
        }else if(t.deposit==='Fish'){
            place(fish,0,.062,.97,.4,false);
            if(!tiny&&quality!=='low')place(fish,.045,-.133,.64,.26,true);
        }
        while(keys.length<batch.pos.length/9)keys.push(t.k);
    }
    if(batch.pos.length){
        const mesh=batch.mesh(group);
        mesh.castShadow=true;
        mesh.name='Deposits and markers';
        mesh.userData.keys=keys;
    }
    return group;
}
