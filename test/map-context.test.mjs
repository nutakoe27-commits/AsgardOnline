import test from 'node:test';
import assert from 'node:assert/strict';
import { placeContext } from '../public/map-context.mjs';

const bounds = {left:12,top:84,right:1428,bottom:830};
const at = (x,y) => ({left:x-44,top:y-50,right:x+44,bottom:y+50});
const layout = (x,y,opts={}) => placeContext({bounds,anchor:at(x,y),width:358,height:290,...opts});
const overlaps = (p,width,area) => p.x < area.right && p.x+width > area.left &&
  p.y < area.bottom && p.y+p.height > area.top;

test('popup uses the next side only when the previous side runs out of space', () => {
  assert.equal(layout(720,410).x,720+44+16);
  assert.equal(layout(720,410).side,'right');
  assert.equal(layout(721,410,{previous:'left'}).side,'left');
  assert.equal(layout(380,410,{previous:'left'}).side,'right');
  assert.equal(layout(1300,410).side,'left');
});

test('corners and partly visible hexes preserve margin and selection', () => {
  for (const x of [-15,32,1408,1455]) for (const y of [65,104,809,848]) {
    const p=layout(x,y);
    assert.equal(p.side,x<720?'right':'left');
    assert.ok(!overlaps(p,358,at(x,y)));
    assert.ok(p.x>=bounds.left && p.x+358<=bounds.right);
    assert.ok(p.y>=bounds.top && p.y+p.height<=bounds.bottom);
    assert.equal(p.height,290);
  }
});

test('a route, minimap and turn controls take precedence over side preference', () => {
  const route=at(850,420);
  const p=layout(720,420,{avoid:[route]});
  assert.equal(p.side,'left');
  assert.ok(!overlaps(p,358,route));
  const controls=[{left:12,right:456,top:650,bottom:830},{left:964,right:1428,top:710,bottom:830}];
  for (const x of [80,1350]) {
    const box=layout(x,765,{avoid:controls});
    assert.ok(!controls.some(r=>overlaps(box,358,r)));
  }
});

test('narrow screen scrolls details on the roomier side and avoids the selected tile', () => {
  const phone={left:12,top:160,right:378,bottom:750};
  for (const y of [150,245,446,680,760]) {
    const p=layout(195,y,{bounds:phone,width:366,height:500});
    assert.ok(!overlaps(p,366,at(195,y)));
    assert.ok(p.y>=phone.top && p.y+p.height<=phone.bottom);
    assert.ok(p.height>=210 && p.height<=500);
    assert.equal(p.side,y<450?'bottom':'top');
  }
});

test('a compact widget can anchor to a control above the map',()=>{
  const p=placeContext({bounds,anchor:{left:420,right:520,top:0,bottom:52},width:300,height:175});
  assert.ok(p.y>=bounds.top);
  assert.ok(p.x>=bounds.left && p.x+300<=bounds.right);
});
