let models,atlas,keys;
export function useTowns(assets,refresh){
  models=assets; keys=Object.keys(models);
  atlas=new Image();
  atlas.onload=refresh;
  atlas.src=new URL('./hex-atlas.png',import.meta.url);
}
export function paintTown(ctx,site,x,y,width){
  if(!atlas?.naturalWidth)return;
  const i=keys.indexOf(site.name);
  if(i<0)return;
  ctx.save();ctx.translate(x,y);
  if(site.stage<2){
    ctx.strokeStyle='#704128';ctx.lineWidth=width*.035;
    const size=width*.48;
    ctx.strokeRect(-size*.5,-size*.36,size,size*.72);
    for(const a of [-1,1])for(const b of [-1,1]){
      ctx.beginPath();ctx.moveTo(a*size*.5,b*size*.36);ctx.lineTo(a*size*.5,b*size*.36-width*(site.stage?.21:.06));ctx.stroke();
    }
  }else{
    ctx.globalAlpha*=site.stage===2?.72:1;
    ctx.drawImage(atlas,i%6*192,Math.floor(i/6)*192,192,192,-width/2,-width/2,width,width);
  }
  if(site.broken){ctx.fillStyle='#932d21';ctx.fillRect(-width*.3,-width*.24,width*.07,width*.25);}
  ctx.restore();
}
export function miniature(T,site,quality,opaque,cache){
  const lod=quality==='low'?2:quality==='high'?0:1;
  const modelsAt=models?.[site.name]?.[lod];
  if(!modelsAt)return;
  const id=[site.name,lod,site.stage,site.broken].join(':');
  if(cache.has(id))return cache.get(id);
  const group=new T.Group(),color=new T.Color();
  function plank(x,y,z,w,h,d,shade,a=0){
    const g=new T.BoxGeometry(w,h,d),cs=[];
    color.setHex(shade);
    for(let i=0;i<g.attributes.position.count;i++)cs.push(...color.toArray());
    g.setAttribute('color',new T.Float32BufferAttribute(cs,3));
    const mesh=new T.Mesh(g,opaque);mesh.position.set(x,y,z);mesh.rotation.z=a;group.add(mesh);
  }
  if(site.stage>=2)for(const {points,faces,id,pivot} of modelsAt){
    const v=[],c=[];
    for(const [hex,indices] of faces){
      color.setHex(parseInt(hex,16));
      for(const i of indices){v.push(points[i*3]/1000,points[i*3+1]/1000,points[i*3+2]/1000);c.push(color.r,color.g,color.b);}
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));
    g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeVertexNormals();
    const mesh=new T.Mesh(g,opaque);mesh.position.fromArray(pivot.map(n=>n/1000));mesh.name=id;
    group.add(mesh);
  }
  if(site.stage<3){
    const high=site.stage===0?.045:site.stage===1?.22:.35;
    for(const s of [-1,1]){
      for(const i of [-1,1])plank(.244*s,high*.5,.218*i,.027,high,.027,0x754336);
      plank(0,high,.218*s,.52,.025,.029,0xe6a456);
      if(site.stage>0)plank(s*.244,high,0,.03,.025,.46,0xae6b41);
    }
    for(let i=0;i<3;i++)plank(-.036,.022,.09*i-.08,.26,.044,.065,0xc78a48);
  }
  if(site.broken){
    plank(-.22,.17,.18,.042,.32,.06,0x56332a,-.57);
    plank(-.16,.233,.18,.045,.17,.061,0xb43723,.83);
  }
  const result={root:group,sockets:[]};cache.set(id,result);return result;
}
