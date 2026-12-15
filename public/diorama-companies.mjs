import * as T from './three.mjs';

// Visual vocabulary only. A company is a small symbol irrespective of its headcount.
const dress = {
    scout:       [0x288989, 'hood', 'round'],
    levy:        [0x96714a, 'cap', 'buckler'],
    spears:      [0x407184, 'steel','spear'],
    axemen:      [0xa44f36, 'steel','axe'],
    shields:     [0x284975, 'steel','wall'],
    berserkers:  [0xcd6331, 'pelt','pair'],
    mercenaries: [0x844c79, 'brass','diamond'],
    archers:     [0x59834c, 'hood','bow'],
    cavalry:     [0x33797c, 'hood','rider'],
    raiders:     [0x88393a, 'cap','axe'],
    draugr:      [0x475161, 'wight','axe'],
};
const banners = [
    {cloth:0x933444, trim:0xde7152, patch:0x702c3e},
    {cloth:0xed4e39, trim:0x57b8ac, patch:0x184456},
    {cloth:0x70557f, trim:0xeac88e, patch:0x5d506e},
];
const turn = Math.PI * 2;
const pose = (x,y,z,rx=0,ry=0,rz=0) => new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z);

function geometry(positions, colors, size=3) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors,size));
    geo.computeVertexNormals();
    return geo;
}

const wood=0x76472f, gold=0xffc258, iron=0x8cacb8, pale=0xffedc3;
function kit(quality) {
    const sides=quality==='low'?6:quality==='medium'?8:10;
    const positions = [], colors = [], v = new T.Vector3();
    function part(shape, color, local, base) {
        const transform = base ? local.premultiply(base) : local;
        const p = shape.getAttribute('position'), c = new T.Color(color);
        for (let i=0, n=shape.index?.count ?? p.count; i<n; ++i) {
            v.fromBufferAttribute(p,shape.index ? shape.index.getX(i) : i).applyMatrix4(transform);
            positions.push(v.x,v.y,v.z);
            colors.push(c.r,c.g,c.b);
        }
        shape.dispose();
    }
    function cone(color, rt, rb, h, local, base, n=sides) {
        part(new T.CylinderGeometry(rt,rb,h,n),color,local,base);
    }
    function pebble(color, w,h,d, local, base) {
        const solid=quality==='low'?new T.IcosahedronGeometry(1):new T.DodecahedronGeometry(1);
        part(solid.scale(w,h,d),color,local,base);
    }
    function block(color,w,h,d,local,base){
        part(new T.BoxGeometry(w,h,d),color,local,base);
    }
    return {cone,pebble,part,block,sides,finish:()=>geometry(positions,colors)};
}

function insignia(parts, gear, dark){
    const {block,cone,part,pebble,sides}=parts;
    if(gear==='spear'){
        const grip=pose(.106,.212,.040,-.07,0,-.12);
        cone(wood,.011,.012,.417,pose(0,0,0),grip);
        cone(gold,.016,.018,.030,pose(0,.202,0),grip);
        cone(0x567b8d,0,.046,.110,pose(0,.258,0),grip,4);
        cone(0xe0e7e5,0,.025,.060,pose(0,.287,0),grip,4);
    }else if(gear==='axe'||gear==='pair'){
        for(const side of gear==='pair'?[-1,1]:[1]){
            const grip=pose(side*.106,.171,.035,-.2,0,-.29*side);
            cone(wood,.013,.012,.266,pose(0,0,0),grip);
            block(0x567b8d,.068,.060,.036,pose(.021*side,.10,0),grip);
            block(0xd8e6e5,.026,.092,.032,pose(.053*side,.10,0),grip);
        }
    }else if(gear==='bow'){
        const grip=pose(.096,.142,.046,-.42,-.25,-.13);
        part(new T.TorusGeometry(.117,.014,4,10,Math.PI),gold,pose(-.043,0,0,0,0,-Math.PI/2),grip);
        block(pale,.006,.234,.006,pose(-.043,0,0),grip);
    }else if(gear!=='rider'){
        const shield = pose(.075,.115,.074,-.57,gear==='wall'?.30:.77,-.13);
        const scale={wall:1.28,buckler:.8,diamond:1.13}[gear]??1;
        shield.scale(new T.Vector3(scale,scale,1));
        const disk = (col,r,h,z) => cone(col,r,r,h,pose(0,0,z,Math.PI/2),shield,gear==='diamond'?4:sides);
        disk(wood,.085,.023,0);
        disk(gold,.084,.013,.014);
        disk(gear==='buckler'?0xaa6043:dark,.072,.009,.022);
        if(gear==='wall'||gear==='diamond'){
            block(pale,.018,.140,.009,pose(0,0,.027),shield);
            block(pale,.140,.018,.009,pose(0,0,.027),shield);
        }else if(gear==='round'){
            for (const a of [.28,Math.PI+.28]) {
                part(new T.CircleGeometry(.072*Math.cos(Math.PI/sides),sides/2,a,Math.PI/2),0xf3cb78,pose(0,0,.027),shield);
            }
        }
        disk(wood,.030,.009,.031);
        pebble(gold,.022,.022,.020,pose(0,0,.041),shield);
    }
}

function pony(parts,leader) {
    const {pebble,block,cone}=parts;
    const coat=leader?0x91503a:0xbf784a;
    pebble(coat,.087,.095,.173,pose(0,.127,0));
    pebble(coat,.067,.110,.056,pose(0,.195,.122,.45));
    pebble(coat,.074,.065,.104,pose(0,.267,.18,.51));
    pebble(0x653a30,.059,.055,.061,pose(0,.231,.242));
    pebble(0x50352a,.042,.087,.047,pose(0,.111,-.164,.42));
    block(0x543329,.043,.107,.041,pose(0,.250,.110,.45));
    for (const s of [-1,1]){
        cone(coat,.005,.021,.063,pose(s*.035,.331,.143,-.26));
        block(0x251e28,.014,.017,.016,pose(s*.054,.275,.212));
        block(gold,.012,.020,.135,pose(s*.058,.267,.183,.48));
        block(0x523830,.040,.072,.053,pose(s*.081,.112,.0));
    }
}

// One standard bearer, one shared geometry for the following ranks.
function figure(leader, {kind,quality,season,colors}) {
    const parts=kit(quality);
    const {cone,pebble,block}=parts;
    const [hood,hat,gear]=dress[kind];
    const dark=colors.patch, wight=hat==='wight', leather=hat==='cap';
    const hair=wight?0x455158:leader?0xbb542e:0xd77940;
    const skin=wight?0x88c8be:0xffc396;
    const riding=gear==='rider', lift=riding?.146:0;
    const at=(x,y,z,...angles)=>pose(x,y+lift,z,...angles);
    if(riding)pony(parts,leader);
    cone(dark,.049,.072,.126,at(0,.122,0));
    cone(hood,.057,.091,.13,at(0,.122,-.031,.29));
    cone(season==='winter'?0xf6ebdb:colors.trim,.064,.083,.045,at(0,.180,0));
    if(quality==='high')pebble(gold,.016,.018,.011,at(-.016,.163,.065));
    for (const sign of [-1,1]) {
        cone(hood,.025,.02,.079,at(sign*.070,.148,.014,-.52,0,sign*.22));
        pebble(wood,.023,.024,.021,at(sign*.083,.111,.044));
    }
    // A tilted cowl keeps faces visible from the high camera.
    const head=at(0,.242,.010,-.58,leader?.25:-.1);
    const metal=!['cap','hood','pelt'].includes(hat);
    pebble(hood,.098,metal?.086:.103,.101,pose(0,.007,-.009),head);
    cone(dark,.078,.073,.043,pose(0,-.002,metal?.044:.058,Math.PI/2),head);
    cone(hair,.068,.071,.016,pose(0,-.006,.082,Math.PI/2),head);
    cone(skin,.058,.061,.013,pose(0,.003,.092,Math.PI/2),head);
    for(const sign of [-1,1]) {
        block(wight?0xc1fffd:0x2d2b37,.012,.019,.008,pose(sign*.027,.006,.101),head);
    }
    if(!wight)pebble(hair,.048,.045,.02,pose(0,-.043,.096),head);
    if(quality!=='low'&&!wight)pebble(0xf39b6d,.013,.012,.014,pose(0,-.011,.104),head);
    if(hat==='hood'){
        if(quality!=='low')pebble(kind==='scout'?0x52aba3:hood,.074,.024,.035,pose(0,.060,.070),head);
    }else if(hat==='pelt'){
        pebble(0x86422e,.109,.080,.098,pose(0,.068,.009),head);
        for(const s of [-1,1])pebble(0x6a362d,.030,.032,.031,pose(s*.073,.116,.017),head);
        pebble(0x3c2b2c,.035,.025,.023,pose(0,.067,.097),head);
    }else{
        const helm=hat==='brass'?0xc89742:wight?0x44636e:leather?hood:iron;
        cone(helm,leather?.064:.034,.109,leather?.054:.085,pose(0,.078,.013),head);
        cone(leather?wood:gold,.110,.110,.020,pose(0,.040,.013),head);
        if(!leather)block(helm,.015,.065,.015,pose(0,.017,.106),head);
        if(hat==='brass')pebble(0x95486c,.025,.060,.048,pose(0,.146,-.015),head);
    }
    if (leader) {
        cone(wood,.008,.01,.560,at(.099,.303,.025));
        pebble(gold,.020,.032,.020,at(.099,.581,.025));
        pebble(wood,.023,.026,.023,at(.099,.133,.029));
    } else insignia(parts,gear,dark);
    return parts.finish();
}
// A single, two-sided cloth. The diamond is stitched into the triangulation.
function pennant(material,cloth) {
    const p=[], c=[];
    const red = new T.Color(cloth), gold = new T.Color(0xffc35b), cream = new T.Color(0xfff0ce);
    const vertex = (u,v,tint) => {
        p.push(u,v,0);
        c.push(tint.r,tint.g,tint.b);
    };
    function strip(u0,u1,left,right,col) {
        const [l,h]=left, [r,t]=right;
        vertex(u0,l,col); vertex(u1,r,col); vertex(u0,h,col);
        vertex(u0,h,col); vertex(u1,r,col); vertex(u1,t,col);
    }
    const edge=[-.5,.5];
    strip(0,.06,edge,edge,gold);
    strip(.06,.12,edge,edge,red);
    const cuts = [[.12,0,0],[.21,.19,0],[.31,.40,.19],[.41,.19,0],[.50,0,0]];
    for (let i=1;i<cuts.length;i++) {
        const [x,a,b]=cuts[i-1], [y,d,e]=cuts[i];
        for(const s of [-1,1]) {
            strip(x,y,[s*a,s*.5],[s*d,s*.5],red);
            strip(x,y,[s*b,s*a],[s*e,s*d],cream);
        }
        if (b||e) strip(x,y,[-b,b],[-e,e],red);
    }
    for (const [x,y] of [[.5,.57],[.57,.64],[.64,.72]]) strip(x,y,edge,edge,red);
    for(const s of [-1,1]) {
        for(const [x,y] of [[.72,.81],[.81,.91],[.91,1]]) {
            strip(x,y,[s*(x-.72)/.56,s*.5],[s*(y-.72)/.56,s*.5],red);
        }
    }
    const geo=geometry(p,c), pos=geo.getAttribute('position');
    pos.setUsage(T.DynamicDrawUsage);
    const flag = new T.Mesh(geo,material);
    flag.castShadow = true;
    flag.position.set(.099,.488,.025);
    flag.rotation.y=.36;
    function flutter(t) {
        const a=pos.array;
        for(let i=0;i<a.length;i+=3) {
            const u=p[i], v=p[i+1], wave=Math.sin(9*u - t*3.1);
            a[i]  = .274*u;
            a[i+1]= .14*v + u*(wave*.008 - .027);
            a[i+2]= -.079*v + u*(wave*.020 - .050) + Math.max(0,u-.53)*.21;
        }
        pos.needsUpdate=true;
        geo.computeVertexNormals();
    }
    flutter(0);
    return {flag,flutter};
}

// Feathered contacts with no textures, including when shadow maps are disabled.
function contacts(party) {
    const p=[],c=[], shade=new T.Color(0x223739);
    function vertex(x,z,r,a,alpha) {
        p.push(x+r*Math.cos(a),.004,z+r*.84*Math.sin(a));
        c.push(shade.r,shade.g,shade.b,alpha);
    }
    for (const [x,z] of party) {
        for(let i=0;i<16;++i) {
            const a=i*turn/16, b=(i+1)*turn/16;
            vertex(x,z,0,0,.62); vertex(x,z,.147,b,0); vertex(x,z,.147,a,0);
        }
    }
    return new T.Mesh(geometry(p,c,4),new T.MeshBasicMaterial({
        transparent:true,depthWrite:false,vertexColors:true,
    }));
}

function longship(group,{quality,colors}) {
    const parts=kit(quality), {pebble,cone,block}=parts;
    // Rising clinker planks with a narrow keel, curled ends and a painted sail.
    pebble(wood,.143,.098,.355,pose(0,.067,0));
    pebble(0xc89055,.126,.040,.328,pose(0,.118,0));
    for(const s of [-1,1]){
        for(const z of [-1,1]){
            block(wood,.044,.195,.04,pose(0,.143,z*.312,z*.31));
            block(gold,.047,.028,.079,pose(0,.237,z*.325));
            block(0x885038,.024,.026,.267,pose(.09*s,.131,.17*z,.21*z,-.47*s*z));
        }
        for(let i=-2;i<=2;++i){
            const x=s*(.141-.011*i*i);
            const base=pose(x,.102,.098*i,0,s*Math.PI/2-.17*i*s);
            cone(gold,.049,.049,.016,pose(0,0,0,Math.PI/2),base);
            cone(i%2?pale:colors.patch,.041,.041,.014,pose(0,0,.009,Math.PI/2),base);
            if(quality==='high')pebble(gold,.014,.014,.016,pose(0,0,.019),base);
            if(quality!=='low'){
                block(0x985e3c,.015,.020,.16,pose(x+.060*s,.059,.098*i-.028,.33,-s*1.13));
                block(0xbd8044,.032,.022,.066,pose(x+.126*s,.026,.098*i-.063,.33,-s*1.13));
            }
        }
    }
    pebble(gold,.037,.042,.054,pose(0,.259,.329,-.17));
    if(quality==='high'){
        for(const s of [-1,1]){
            cone(gold,0,.013,.052,pose(s*.021,.294,.311,-.62));
            pebble(0x263e48,.008,.009,.009,pose(s*.032,.268,.335));
        }
    }
    cone(wood,.011,.016,.495,pose(0,.306,0));
    block(wood,.470,.022,.022,pose(0,.499,.006));
    const sail=kit(quality);
    for(let i=-3;i<=3;i++){
        const color=i%2?colors.cloth:pale;
        for(let j=0;j<5;j++){
            const t=(j-2)*.37;
            sail.block(color,.062,.060,.013,pose(i*.061,.362+.149*Math.sin(t),.155*Math.cos(t)-.085,-t));
        }
    }
    const deck=new T.Mesh(parts.finish(),new T.MeshLambertMaterial({vertexColors:true}));
    const sheet=new T.Mesh(sail.finish(),deck.material);
    for(const part of [deck,sheet])part.castShadow=part.receiveShadow=true;
    deck.add(sheet);
    deck.rotation.y=.83;
    group.add(deck, contacts([[0,0],[.12,.11],[-.12,-.11]]));
    function animate(timeSeconds,walking=false) {
        const wave=quality==='low'?0:Math.sin(timeSeconds*2.15);
        deck.position.y=.008*wave;
        deck.rotation.z=.034*wave;
        sheet.rotation.y=(walking?.15:.06)*wave;
    }
    return {group,animate};
}

export function company({kind='scout',owner=1,quality='medium',season='spring'}={}) {
    const group=new T.Group();
    group.name=kind;
    group.userData={kind,owner};
    const colors=banners[owner]??banners[2];
    if(kind==='drakkar')return longship(group,{quality,colors});
    if(!Object.hasOwn(dress,kind))kind='levy';
    const mounted=kind==='cavalry';
    const party=mounted ? [[-.161,.009,.25,.79],[.108,.014,.36,.91]]
        : [[-.158,-.069,-.16,.98],[.078,-.055,.46,.89],[-.108,.201,.23,1],[.152,.167,.54,.95]];
    if(kind==='berserkers')party[2]=[-.096,.158,.20,.96];
    if(!mounted&&quality==='low')party.splice(1,1);
    const options={kind,quality,season,colors};
    const wool=new T.MeshLambertMaterial({vertexColors:true});
    const leader=new T.Mesh(figure(true,options),wool);
    const followers=new T.InstancedMesh(figure(false,options),wool,party.length-1);
    const legs=mounted?4:2;
    const boots=new T.InstancedMesh(new T.BoxGeometry(.047,.075,.069),
        new T.MeshLambertMaterial({color:0x49332b}),party.length*legs);
    for(const m of [leader,followers,boots]){
        m.castShadow=m.receiveShadow=true;
        if(m.isInstancedMesh)m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    leader.matrixAutoUpdate=false;
    const silk=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    const {flag,flutter}=pennant(silk,colors.cloth);
    if(mounted)flag.position.y+=.146;
    leader.add(flag);
    group.add(leader,followers,boots,contacts(party));
    let lastWalk;
    function animate(timeSeconds,walking=false) {
        if(quality!=='low')flutter(timeSeconds);
        if(!walking&&lastWalk===false)return;
        lastWalk=walking;
        for(let i=0;i<party.length;++i){
            const [x,z,heading,scale]=party[i];
            const phase=walking?timeSeconds*10+i*1.72:0;
            const stride=Math.sin(phase), bounce=.016*Math.abs(stride);
            const body=pose(x,bounce,z,0,heading,.049*stride).scale(new T.Vector3(scale,scale,scale));
            if(i===0){
                leader.matrix.copy(body);
                leader.matrixWorldNeedsUpdate=true;
            }else followers.setMatrixAt(i-1,body);
            for(let j=0;j<legs;j++){
                const sign=j%2?1:-1, direction=j>=2?-sign:sign;
                const f=direction*stride, lift=walking?Math.max(0,direction*Math.cos(phase)):0;
                const foot=pose((mounted?.045:.032)*sign,.038-bounce+.021*lift,
                    (mounted?(j>=2?-.092:.092):.014)+.038*f,-f*.34);
                boots.setMatrixAt(i*legs+j,foot.premultiply(body));
            }
        }
        followers.instanceMatrix.needsUpdate=boots.instanceMatrix.needsUpdate=true;
    }
    animate(0);
    return {group,animate};
}
