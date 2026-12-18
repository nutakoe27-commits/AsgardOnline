// Offline conversion of exported glTF triangles. No dependencies or texture inputs.
import {readFileSync, readdirSync,writeFileSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';
process.chdir(import.meta.dirname);
const assets={}, audit=['key,file,lod,triangles,nodes,radius,height'];
for(const file of readdirSync('glb').filter(f=>f.endsWith('.glb')).sort()){
  const bytes=readFileSync('glb/'+file),end=20+bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.toString('utf8',20,end)),bin=bytes.subarray(end+8);
  const decode=i=>{
    const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],offset=(v.byteOffset||0)+(a.byteOffset||0);
    const type={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    return new type(bin.buffer,bin.byteOffset+offset,a.count*(a.type==='VEC3'?3:1));
  };
  const key=file.slice(4,-4);
  const lods=assets[key]=[[],[],[]];
  for(const node of doc.nodes){
    if(node.mesh==null)continue;
    if(node.scale||node.rotation||node.matrix)throw Error('Apply transforms first');
    const [,lod,id]=node.name.match(/_LOD([0-2])_(.+)/);
    const pivot=(node.translation||[0,0,0]).map(x=>Math.round(1000*x)),points=[],faces=[],idx=new Map();
    for(const p of doc.meshes[node.mesh].primitives){
      const xyz=decode(p.attributes.POSITION),tri=decode(p.indices),hex=doc.materials[p.material].name.slice(6);
      const indices=Array.from(tri,i=>{
        const coord=[0,1,2].map(a=>Math.round(xyz[3*i+a]*1000)),sig=coord.join();
        if(!idx.has(sig)){idx.set(sig,points.length/3);points.push(...coord);}
        return idx.get(sig);
      });
      faces.push([hex,indices]);
    }
    lods[lod].push({id,pivot,points,faces});
  }
  for(const [lod,nodes] of lods.entries()){
    let count=0,r=0,y=0;
    for(const {points,pivot,faces} of nodes){
      for(let i=0;i<points.length;i+=3){
        r=Math.max(r,Math.hypot(points[i]+pivot[0],points[i+2]+pivot[2]));
        y=Math.max(y,points[i+1]+pivot[1]);
      }
      for(const [,f] of faces)count+=f.length/3;
    }
    const limit=(file.startsWith('01A')||key==='greatTemple'?[5000,1200,250]:[2500,650,120])[lod];
    if(count>limit||r>421||y>655)console.warn(key,lod,'tri',count,'r',r,'height',y);
    audit.push([key,file,lod,count,nodes.map(n=>n.id).join('+'),r.toFixed()/1000,y/1000].join(','));
  }
}
writeFileSync('triangles.csv',audit.join('\n'));
writeFileSync('../public/hex-assets.mjs','// Offline GLB conversion · art/convert.mjs\nexport const models='+JSON.stringify(assets)+';\n');
function u32(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;}
function chunk(id,data){
  const b=Buffer.concat([Buffer.from(id),data]);return Buffer.concat([u32(data.length),b,u32(crc32(b))]);
}
function raster(file,cols,rows,pitch,draw){
  const W=pitch*cols,H=pitch*rows, scan=1+4*W,buf=Buffer.alloc(scan*H),depth=new Float64Array(W*H).fill(-Infinity);
  draw((key,col,row,angle,elevation,grey=false,scale=.97,level=0)=>{
    const a=angle*Math.PI/180,b=elevation*Math.PI/180;
    for(const {pivot,points,faces} of assets[key][level]){
      const v=[];
      for(let i=0;i<points.length;i+=3){
        const x=(points[i]+pivot[0])/1000,y=(points[i+1]+pivot[1])/1000,z=(points[i+2]+pivot[2])/1000;
        const u=x*Math.cos(a)+z*Math.sin(a),t=z*Math.cos(a)-x*Math.sin(a);
        v.push([(col+.5+u*scale)*pitch,(row+.5+(t*Math.sin(b)-y*Math.cos(b))*scale+(elevation<30?.28:0))*pitch,
          (y*Math.sin(b)+t*Math.cos(b))*pitch]);
      }
      for(const [hex,tri] of faces){
        const base=grey?[164,164,164]:[0,2,4].map(j=>parseInt(hex.slice(j,j+2),16));
        for(let i=0;i<tri.length;i+=3){
          const [x,y,z]=v[tri[i]],[p,q,r]=v[tri[i+1]],[l,m,n]=v[tri[i+2]];
          const U=p-x,V=q-y,Z=r-z,L=l-x,M=m-y,N=n-z,D=U*M-V*L;
          if(Math.abs(D)<.0001)continue;
          const A=V*N-Z*M,B=Z*L-U*N;
          const light=.65+.55*Math.max(0,Math.sign(D)*(-A*.43-B*.68+D*.59)/Math.hypot(A,B,D));
          const paint=base.map(c=>Math.min(255,Math.round(c*light)));
          for(let j=Math.floor(Math.min(y,q,m));j<=Math.max(y,q,m);j++)for(let k=Math.floor(Math.min(x,p,l));k<=Math.max(x,p,l);k++){
            const dx=k+.5-x,dy=j+.5-y,u=(dx*M-dy*L)/D,t=(U*dy-V*dx)/D;
            if(t<0||u<0||u+t>1)continue;
            const d=z+u*Z+t*N,idx=j*W+k;
            if(depth[idx]>=d)continue;
            depth[idx]=d;
            buf.set([...paint,255],j*scan+4*k+1);
          }
        }
      }
    }
  });
  const header=Buffer.concat([u32(W),u32(H),Buffer.from([8,6,0,0,0])]);
  writeFileSync(file,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(buf)),chunk('IEND',Buffer.alloc(0))]));
}
const keys=Object.keys(assets),rows=Math.ceil(keys.length/6);
raster('clay.png',6,rows,160,draw=>keys.forEach((k,i)=>draw(k,i%6,i/6|0,-18,56,true)));
raster('../public/hex-atlas.png',6,rows,192,draw=>keys.forEach((k,i)=>draw(k,i%6,i/6|0,-18,56)));
for(let start=0;start<keys.length;start+=9)raster('views-'+start+'.png',4,Math.min(9,keys.length-start),176,draw=>{
  keys.slice(start,start+9).forEach((k,i)=>[[0,9],[90,9],[0,90],[180,9]].forEach(([a,b],j)=>draw(k,j,i,a,b)));
});

