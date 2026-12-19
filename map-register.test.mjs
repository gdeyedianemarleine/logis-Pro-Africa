import test from 'node:test'
import assert from 'node:assert/strict'
import polygonClipping from './public/polygon-clipping.min.js'
globalThis.polygonClipping=polygonClipping
await import('./public/survey.js')
await import('./public/parcel-view.js')
const project={id:1,planVersion:'V1'}
const crs='EPSG:32630'
function sample(){
 const programs=new Map([[1,project],[2,{id:2,planVersion:'V2'}],[3,{id:3,planVersion:'V2',status:'Inactif'}]])
 const row=(id,developmentId,x,projection=crs,plan='V2')=>({
   lot:{id,number:'00'+id,blockCode:'A',developmentId,owner:'Masqué'},
   file:{details:{crs:projection,plan,points:'A '+x+' 0;B '+(x+20)+' 0;C '+(x+20)+' 25;D '+x+' 25'}}
 })
 return {programs,groups:{approved:[row(1,1,0,'UTM 30N','V1')],indicative:[
   row(2,2,20),row(3,2,5),row(4,2,0,'UTM 29N'),row(5,2,0,crs,'ancien'),row(6,3,10)
 ]}}
}
test('GEO040 • conflits entre programmes actifs de la même projection, sans frontière commune ni plan obsolète',()=>{
 const state=sample()
 const selected=parcelView.collect(state,project).layers.get(crs)
 const report=parcelView.conflicts(state,project,crs,selected)
 assert.deepEqual(report.result.map(r=>[r.from.id,r.to.id]),[[1,3]])
 assert.equal(report.omitted,2)
 assert.equal(report.compared,2)
})
test('GEO029 • actualiser le périmètre des lots, exclure les données privées, abandon sur révocation',()=>{
 const state=sample(),stamp='2026-12-19T21:00:00Z'
 const selected=parcelView.collect(state,project).layers.get(crs)
 const exportNow=()=>parcelView.trip(state,1,'V1',crs,selected,stamp)
 const trip=exportNow()
 assert.deepEqual(trip.emprise,{west:0,east:20,south:0,north:25})
 assert.equal(trip.synchronisation,stamp)
 assert.equal(trip.lots[0].numero,'001')
 assert.doesNotMatch(JSON.stringify(trip),/Masqué/)
 state.groups.approved=[]
 assert.throws(exportNow,/droits/)
})
