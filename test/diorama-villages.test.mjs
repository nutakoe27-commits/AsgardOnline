import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { Vector3 } from '../public/three.mjs'
import { landmarks, landmarkKinds } from '../public/diorama-villages.mjs'
import { buildings, outposts } from '../public/kingdom-economy.mjs'
import { foundHouse, kingdomOrder, kingdomTick, newKingdomWorld, settlementTypes } from '../public/kingdom-engine.mjs'
import { col, row, tile } from '../public/league-map.mjs'

function plot(site,k=0) {
  return {site,k,x:k,y:.127,z:0,owner:1}
}

function signature(site) {
  const digest=createHash('sha256')
  site.traverse(mesh=>{
    if(!mesh.isMesh || mesh.material.transparent) return
    for(const name of ['position','color']) digest.update(mesh.geometry.attributes[name].array)
  })
  return digest.digest('hex')
}

test('every real settlement, outpost and building is a distinct miniature',()=>{
  const keys=[...new Set([...Object.keys(settlementTypes), ...Object.keys(outposts), ...Object.keys(buildings)])]
  assert.deepEqual([...landmarkKinds].sort(),[...keys].sort())
  const {group}=landmarks(keys.map(plot))
  const sites=group.children.filter(o=>o.isGroup)
  assert.deepEqual(sites.map(site=>site.name),keys)
  assert.equal(new Set(sites.map(signature)).size,keys.length)
  assert.equal(landmarks([plot('tradepost')]).group.children[0].name,'tradePost')
  assert.equal(landmarks([plot(null),plot('unknown'),plot('__proto__')]).group.children.length,0)
})

test('quality, season and stacked units preserve hex footprints, keys and shadows',()=>{
  const pt=new Vector3()
  for(const quality of ['low','medium','high']) for(const season of ['spring','summer','autumn','winter']){
    const {group,animate}=landmarks(landmarkKinds.map((kind,i)=>({...plot(kind,i), stacked:season==='winter'})),{quality,season})
    animate(2.5)
    group.updateMatrixWorld()
    for(const root of group.children){
      if(root.isInstancedMesh){
        assert.notEqual(quality,'low')
        assert.ok(root.instanceMatrix.array.every(Number.isFinite))
        continue
      }
      const k=root.userData.key
      assert.equal(root.position.x,k-(season==='winter' ? .175 : 0))
      root.traverse(o=>{
        if(!o.geometry) return
        assert.equal(o.userData.key,k)
        for (const attribute of Object.values(o.geometry.attributes)) assert.ok(attribute.array.every(Number.isFinite))
        if (o.material.transparent) return
        assert.ok(o.castShadow && o.receiveShadow)
        const pos=o.geometry.attributes.position
        for(let j=0;j<pos.count;j++){
          pt.fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld)
          const dx=Math.abs(pt.x-k), dz=Math.abs(pt.z)
          if(dx>.5001 || .5*dx+Math.sqrt(3)/2*dz>.5001) assert.fail(root.name+' crossed its hex')
          if(season==='winter' && pt.x>k+.126) assert.fail(root.name+' overlapped the unit slot')
        }
      })
    }
  }
})

test('the same site reuses buffers without sharing selection, animation or position with other hexes',()=>{
  const {group,animate}=landmarks([plot('farm',1),{...plot('farm',2),stacked:true},plot('capital',3)])
  const [a,b,c]=group.children
  const first=a.getObjectByName('mill'), second=b.getObjectByName('mill')
  const flag=c.getObjectByName('pennant')
  assert.equal(first.geometry,second.geometry)
  assert.equal(first.material,second.material)
  assert.notEqual(first.userData.key,second.userData.key)
  assert.notEqual(a.position.x,b.position.x)
  const wheelStart=first.rotation.z, flagStart=flag.rotation.y
  animate(3)
  assert.notEqual(first.rotation.z,wheelStart)
  assert.notEqual(flag.rotation.y,flagStart)
  animate(0)
  assert.equal(first.rotation.z,wheelStart)
  assert.equal(flag.rotation.y,flagStart)
})

test('actual settlement and outpost construction changes the drawing only on completion',()=>{
  const world=newKingdomWorld()
  const house=foundHouse(world,'raven',1,'Хедебю')
  const city=world.cities[house.capital]
  const iron=tile(col(city.k)+1,row(city.k))
  function draw(){
    const raw=JSON.stringify(world)
    const {group}=landmarks([
      {...plot(city.kind,city.k), buildings:city.buildings, stacked:true},
      plot(world.outposts[iron]?.kind,iron)
    ])
    assert.equal(JSON.stringify(world),raw)
    return group.children.filter(o=>o.isGroup).map(signature)
  }
  const start=draw()
  assert.equal(start.length,1)
  kingdomOrder(world,house.id,{action:'build',city:city.k,kind:'granary'})
  assert.deepEqual(draw(),start)
  for(let i=0;i<3;i++) kingdomTick(world)
  assert.ok(city.buildings.includes('granary'))
  const built=draw()
  assert.notDeepEqual(built,start)
  kingdomOrder(world,house.id,{action:'develop',city:city.k,k:iron,kind:'mine'})
  assert.deepEqual(draw(),built)
  for(let i=0;i<3;i++) kingdomTick(world)
  assert.equal(world.outposts[iron].kind,'mine')
  assert.equal(draw().length,2)
})

test('every completed building can be drawn in a village, with no client-only building state',()=>{
  const render=buildings=>signature(landmarks([{...plot('village'), buildings}]).group.children[0])
  const original=render([])
  for (const key of Object.keys(buildings)) assert.notEqual(render([key]),original,key)
  assert.equal(render(['unknown']),original)
  assert.equal(render(['storehouse','smithy','shipyard']),render(['smithy','shipyard']))
})
