import test from 'node:test'
import assert from 'node:assert/strict'
import './public/geo-map.js'
import './public/geo-conflict.js'
const {compare,comparisons,snapshot}=globalThis.geoconflict
const square=(x,y,l=.0002)=>geomap.validate({contour:[[x,y],[x+l,y],[x+l,y+l],[x,y+l]],access:[x,y]})
const a=square(-5,5),b=square(-4.9999,5)
const plan={id:1,lotId:3,kind:'map',actor:'Nom privé',at:'2026-09-30',data:a}
const proposal={id:2,lotId:3,kind:'decision',data:{action:'proposal',proposal:b}}
const resolved={id:4,lotId:3,kind:'decision',data:{action:'resolve',source:2,currentId:1,choice:'proposed'}}
test('GEO057 · un déplacement reste visible à surface égale',()=>{
  const metrics=compare(a,b)
  assert.ok(Math.abs(metrics.delta)<1e-5)
  assert.ok(metrics.shift>11&&metrics.shift<11.2)
  assert.ok(metrics.gateway>11&&metrics.gateway<11.2)
  assert.ok(metrics.current.area>490&&metrics.current.area<495)
  assert.equal(metrics.relation,'area')
  assert.equal(compare(a,square(-4.998,5)).relation,'none')
  assert.equal(compare(null,a).current,null)
  assert.throws(()=>compare(a,{contour:[[1,1],[2,2],[3,3]]}))
})
test('GEO057 · conserver le vrai contour avant arbitrage après les mises à jour ultérieures',()=>{
  const ctx={lot:{id:3},records:[plan,proposal,{...resolved,lotId:9}]}
  assert.equal(comparisons(ctx)[0].resolution,undefined)
  assert.equal(comparisons(ctx)[0].current,plan)
  ctx.records.push({...plan,id:3,data:b},resolved,{...plan,id:5,data:square(-4.998,5)})
  const [item]=comparisons(ctx)
  assert.equal(item.current,plan)
  assert.equal(item.proposal,proposal)
  assert.equal(item.resolution,resolved)
})
test('GEO057 · cache hors ligne limité, sans décisions, acteurs, prix, client ou dossier',()=>{
  const hidden='Nom privé'
  const ctx={lots:[{id:3,number:'007',price:29387,clientId:59,name:hidden},{id:4,status:'Inactif'}],
    developments:[{id:1,name:'Lotissement',client:hidden}],records:[plan,proposal,{...plan,id:3,data:b},resolved],
    status:{3:{contour:true,issues:[hidden]}},user:{id:1,role:'foncier',login:hidden},writable:true}
  const result=snapshot(ctx)
  assert.equal(result.offline,true)
  assert.equal(result.lots.length,1)
  assert.deepEqual(result.records.map(r=>r.id),[3])
  assert.deepEqual(result.records[0].data,b)
  assert.doesNotMatch(JSON.stringify(result),/Nom privé|29387|clientId|proposal|resolve|issues/)
})
