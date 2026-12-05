// Each sprite has a transparent ground plane; the flag and the roofs share the house colours.
const palettes={
 self:['#246367','#47878a','#163e43','#f2d08d'],
 rival:['#9b4c40','#bc6953','#663b34','#f2ce99'],
 free:['#6d6252','#92816b','#514b40','#ebce97']
};
const sprites=new Map();
function face(g,color,...points){
 g.fillStyle=color;g.beginPath();g.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
 g.closePath();g.fill();g.strokeStyle='#453f336e';g.lineWidth=.65;g.stroke();
}
function line(g,color,width,...points){
 g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);g.stroke();
}
function house(g,x,y,scale,p,tower=false){
 g.save();g.translate(x,y);g.scale(scale,scale);
 const h=tower?20:9;
 face(g,'#a38658',-12,0,0,6,0,6-h,-12,-h);
 face(g,'#786749',0,6,16,-1,16,-1-h,0,6-h);
 face(g,'#c0a071',-12,-h,-6,-h-10,0,6-h);
 for(const k of [-9,-3])line(g,'#6f583e',1.4,k,(k+12)/2,k,(k+12)/2-h);
 for(const k of [3,9,14])line(g,'#574c39',1,k,5-k*.45,k,5-k*.45-h);
 face(g,'#443f31',-7,2,-7,-3,-4,-2,-4,3);
 face(g,'#ffd88f',5,0-h/2,5,3-h/2,8,2-h/2,8,-1-h/2);
 face(g,p[1],-14,1-h,-6,-h-12,11,-h-20,4,-h-6);
 face(g,p[0],-6,-h-12,11,-h-20,19,-h,0,8-h);
 for(const k of [0,1,2,3])line(g,p[2],.7,-4+k*4,-h-9-k*1.8,2+k*4,4-h-k*1.8);
 line(g,p[3],1.4,-8,-h-15,-6,-h-12,11,-h-20,13,-h-24);
 line(g,'#ecd7a5',1.15,-14,1-h,-6,-h-12,1,6-h);g.restore();
}
function makeSprite(owner,village,fortified){
 const c=document.createElement('canvas');c.width=232;c.height=204;
 const g=c.getContext('2d'),p=palettes[owner];
 g.scale(2,2);g.translate(57,76);g.lineJoin='round';g.lineCap='round';
 g.fillStyle='#23392e42';g.beginPath();g.ellipse(5,8,village?25:40,village?8:13,0,0,Math.PI*2);g.fill();
 face(g,'#7e8669',-36,-3,-15,-15,14,-17,34,-6,35,7,13,17,-14,16,-36,6);
 face(g,'#b6af81',-36,-5,-15,-18,14,-19,34,-8,35,4,13,14,-14,13,-36,4);
 if(!village){
   for(let k=0;k<13;k++){
     const x=-33+k*5.3,y=-5-Math.sin(k*Math.PI/12)*11;
     face(g,'#897a57',x,y,x,y-8,x+1.4,y-11,x+3.4,y-8,x+3.4,y);
   }
   house(g,-17,-3,.72,p);house(g,12,-6,.84,p);house(g,-3,2,1.17,p,fortified);
   house(g,16,6,.56,p);
   for(let k=0;k<15;k++){
     if(k===7||k===8)continue;
     const x=-34+k*4.6,y=3+Math.sin(k*Math.PI/14)*10;
     face(g,k%3?'#a38c60':'#b39c6a',x,y,x,y-7,x+1.4,y-10,x+3.3,y-7,x+3.3,y);
   }
 }else{house(g,-12,1,.77,p);house(g,7,4,.87,p);}
 const mast=village?17:24;
 line(g,'#554a36',2,mast,-6,mast,-43);face(g,p[0],mast+1,-41,mast+14,-39,mast+11,-33,mast+14,-29,mast+1,-31);
 line(g,p[3],1.3,mast+5,-38,mast+8,-36,mast+5,-33);
 return c;
}
export function settlementSprite(owner,village,fortified){
 const key=[owner,village,fortified].join(',');
 if(!sprites.has(key))sprites.set(key,makeSprite(owner,village,fortified));
 return sprites.get(key);
}
