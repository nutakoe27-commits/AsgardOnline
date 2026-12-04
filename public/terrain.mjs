export const WIDTH = 128, HEIGHT = 96, SEA = 7;
function hash(x, y, seed) {
  let n = Math.imul(x ^ seed, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, scale, seed) {
  x /= scale; y /= scale;
  const i = Math.floor(x), j = Math.floor(y);
  let u = x-i, v = y-j;
  u *= u*(3-2*u); v *= v*(3-2*v);
  const a=hash(i,j,seed), b=hash(i+1,j,seed), c=hash(i,j+1,seed), d=hash(i+1,j+1,seed);
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
}
export function elevation(x,y,seed) {
  const n=noise(x+24,y-35,65,seed)*0.59+noise(x,y,23,seed+1)*0.30+noise(x,y,8,seed+2)*0.11;
  return Math.floor(n*29);
}
// Odd rows shift half a cell east. Stored x/y remain integer column and row.
export function hexCenter(x, y) {
  return {x: x + 0.5 + (y & 1) / 2, y: y + 0.5};
}
function axialQ(x, y) {
  return x - Math.floor(y / 2);
}
export function hexDistance(a, b) {
  const dq = axialQ(a.x, a.y) - axialQ(b.x, b.y);
  const dr = a.y - b.y;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
}
// Snap a position on the shortest route to its nearest hex, also across region edges.
export function marchCell(march, progress) {
  const q0 = axialQ(march.ax, march.ay);
  const q = q0 + (axialQ(march.bx, march.by) - q0) * progress;
  const r = march.ay + (march.by - march.ay) * progress;
  const s = -q - r;
  let col = Math.round(q), row = Math.round(r);
  const third = Math.round(s);
  const eq = Math.abs(col-q), er = Math.abs(row-r), es = Math.abs(third-s);
  if (eq > er && eq > es) col = -row-third;
  else if (er > es) row = -col-third;
  return {x: col + Math.floor(row / 2), y: row || 0};
}
const names=['Храфнвик','Вестхольм','Эйдфьорд','Скархейм','Рундал','Хольмгард','Нордхавн'];
const first=['Бьёрн','Ульф','Хель','Соль','Тор','Равн','Берг','Винд','Грим','Фрост','Линд','Эйр'];
const last=['хейм','вик','хольм','гард','фьорд','дал','борг','нес','хавн','лунд'];
const anchors=[[.20,.53],[.28,.23],[.30,.79],[.48,.44],[.58,.73],[.69,.2],[.81,.51]];
export function settlements(rx,ry,seed) {
  return anchors.map(([a,b],i)=>{
    const ax=rx*WIDTH, ay=ry*HEIGHT;
    let x=ax+Math.floor(a*WIDTH), y=ay+Math.floor(b*HEIGHT), best=-Infinity;
    const bx=x, by=y;
    for(let dx=-8;dx<=8;dx++) for(let dy=-6;dy<=6;dy++) {
      const h=elevation(bx+dx,by+dy,seed);
      const score=(h>SEA && h<23 ? 40 : h)-Math.hypot(dx,dy);
      if(score>best){best=score;x=bx+dx;y=by+dy;}
    }
    const h=hash(rx,i+ry*11,seed);
    const name=rx===0 && ry===0?names[i]:first[Math.floor(h*first.length)]+last[Math.floor(hash(rx+i,ry,seed+1)*last.length)];
    return {id:[rx,ry,i].join(':'),rx,ry,x,y,name,owner:null,level:1,troops:20+Math.floor(h*20)};
  });
}
export function travel(a,b) {return Math.max(6, Math.ceil(hexDistance(a,b)/5));}
export function price(level){return Math.ceil(45*level**1.4);}
export function recruit(level){return 2+level;}
export function income(level){return 4+level*2;}
