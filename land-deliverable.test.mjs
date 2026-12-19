import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-land.js'
import './public/cases-property.js'
import './public/geo-map.js'
import './public/geo-files.js'
import './public/ex-catalog.js'
import './public/land-deliverable.js'
const {make}=globalThis.logisLandDeliverable

function setup(){
  const points='A 389192.0394903797 585915.322082331; B 389192 585940; C 389220 585940; D 389220 585915'
  const file={id:11,stage:'approved',caseType:'landSurvey',linkedId:7,revision:3,originEx:'EX208',
    details:{source:'Relevé professionnel',visa:'Secret visa',crs:'EPSG:32630',accuracy:0.05,points}}
  const lot={id:17,developmentId:7,number:'007',blockCode:'4',status:'Disponible',clientId:990}
  const urban={id:12,stage:'approved',originEx:'EX167',caseType:'urbanCheck',linkedId:17,revision:3,details:{beneficiary:'Secret ADU'}}
  const project={id:13,stage:'approved',originEx:'EX230',caseType:'landBalance',linkedId:7,revision:3}
  const map={kind:'map',id:88,lotId:17,data:{contour:[[-4,5],[-4,5.001],[-3.999,5.001],[-3.999,5]],
    access:[-4,5],provider:'Secret prestataire',rights:'Secret droits'}}
  const state={caseFiles:[file,urban,project],developments:[{id:7,name:'Secret programme',area:800}],lots:[lot],
    geo560:{lots:[{...lot}],records:[map],status:{17:{contour:true,pending:[]}}}}
  return {file,urban,project,map,state}
}
test('EX208 · export RFC 7946 en longitude/latitude et orientation extérieure positive',()=>{
  const {file,state}=setup(),before=structuredClone(state)
  const data=make(file,state)
  assert.equal(data.type,'FeatureCollection')
  const {properties,geometry}=data.features[0]
  assert.equal(geometry.type,'Polygon')
  const ring=geometry.coordinates[0]
  // Témoin PROJ utilisé également pour la qualification DXF.
  assert.ok(Math.abs(ring[0][0]+4)<1e-8&&Math.abs(ring[0][1]-5.3)<1e-8)
  assert.deepEqual(ring[0],ring[4])
  assert.ok(ring[1][0]>ring[0][0])
  assert.equal(properties.sommets,4)
  assert.equal(properties.precision_m,0.05)
  assert.match(properties.usage,/indicatif/)
  assert.doesNotMatch(JSON.stringify(data),/Secret|clientId|access/)
  assert.deepEqual(state,before)
})
test('EX217 · fuseaux nord explicites et projection locale uniquement avec origine de capture',()=>{
  const {file,state}=setup()
  file.originEx='EX217'
  file.details.points='A 500000 560000; B 500100 560000; C 500100 560100; D 500000 560100'
  for(const [crs,expected] of [['UTM 29N',-9],['EPSG:32630',-3],['EPSG:32631',3]]){
    file.details.crs=crs
    assert.equal(make(file,state).bbox[0],expected)
  }
  Object.assign(file.details,{source:'Capture mobile',crs:'Projection locale indicative (m), origine WGS84 -4, 5',
    points:'A 0 0; B 110.772 0; C 110.772 111.195; D 0 111.195'})
  const box=make(file,state).bbox
  assert.deepEqual(box.slice(0,2),[-4,5])
  assert.ok(Math.abs(box[2]+3.999)<1e-7&&Math.abs(box[3]-5.001)<1e-7)
  for(const crs of ['LOCAL M','UTM 30S','Projection locale indicative (m), origine WGS84 -4, 95','EPSG:4326']){
    file.details.crs=crs
    assert.equal(make(file,state),null)
  }
})
test('EX230 · un relevé accessible, visé et non ambigu du même programme est nécessaire',()=>{
  const {file,state,project}=setup()
  assert.equal(make(project,state).features[0].properties.releve_id,11)
  state.caseFiles.push({...file,id:22})
  assert.equal(make(project,state),null)
  assert.ok(make(file,state))
  state.caseFiles[3].linkedId=99
  assert.ok(make(project,state))
  file.stage='archived'
  assert.equal(make(project,state),null)
  file.stage='approved'
  file.details.visa=''
  assert.equal(make(project,state),null)
})
test('EX167 · seul le tracé courant du lot est exporté, sans repli sur le lotissement',()=>{
  const {state,urban,map}=setup()
  state.geo560.records.unshift({...map,id:87,data:{contour:[[1,2],[1,3],[2,3]]}})
  const data=make(urban,state)
  assert.deepEqual(data.bbox,[-4,5,-3.999,5.001])
  assert.equal(data.features[0].properties.trace_id,88)
  assert.doesNotMatch(JSON.stringify(data),/Secret|clientId|access/)
  state.geo560.records.push({kind:'decision',id:89,lotId:17,data:{action:'proposal'}})
  assert.equal(make(urban,state),null)
  state.geo560.records.push({kind:'decision',id:90,lotId:17,data:{action:'resolve',source:89}})
  assert.ok(make(urban,state))
  state.geo560.lots[0].developmentId=8
  assert.equal(make(urban,state),null)
  delete state.geo560
  assert.equal(make(urban,state),null)
})
test('Ni géométrie invalide ni donnée retirée ou obsolète ne peut être exportée',()=>{
  const {file,state,urban,map}=setup()
  assert.equal(make(file,{...state,caseFiles:[]}),null)
  assert.equal(make({...file,revision:2},state),null)
  assert.equal(make(urban,{...state,lots:[]}),null)
  assert.equal(make(file,{...state,developments:[]}),null)
  file.details.points='A 500000 560000; B 500100 560100; C 500100 560000; D 500000 560100'
  assert.equal(make(file,state),null)
  map.data.contour=[[1,2],[3,4],[3,2],[1,4]]
  assert.equal(make(urban,state),null)
})
test('EX167 · le registre SQLite fournit uniquement le dernier tracé accessible au gestionnaire',async t=>{
  const {DatabaseSync}=await import('node:sqlite')
  await import('./public/land-rules.js')
  const {register}=await import('./geo-register.mjs')
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec('CREATE TABLE audit(action,kind,id,actor)')
  const {state,urban,map}=setup()
  const registry=register(db,kind=>state[kind]||[])
  const user={id:2,role:'manager',login:'direction'}
  const read=()=>registry.read(user)
  registry.append({kind:'map',lotId:17,data:map.data,revision:read().revision},user)
  const geo560=read()
  const fc=make(urban,{...state,geo560})
  assert.equal(fc.features[0].properties.trace_id,geo560.records[0].id)
  assert.deepEqual(fc.bbox,[-4,5,-3.999,5.001])
  assert.equal(make(urban,{...state,geo560:registry.read({...user,restrictions:['exports']})}),null)
})
