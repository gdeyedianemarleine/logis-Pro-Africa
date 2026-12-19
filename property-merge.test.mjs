import test from 'node:test'
import assert from 'node:assert/strict'
import {applyMerge} from './property-merge.mjs'

function fixture(){
  const common={type:'Appartement',city:'Abidjan',address:'Cour 1',ownerId:15,rooms:2,bedrooms:1,salons:1,unitCount:1}
  const first={...common,id:1,name:'Porte A',rent:70000,area:55.1,kitchens:1,attachments:[{name:'Document A'}]}
  const second={...common,id:2,name:'Porte B',rent:80000,area:32.2,bedrooms:0}
  const file={id:8,linkedId:1,caseType:'unitMerge',stage:'approved',approvedBy:'Direction',
    details:{second:2,target:'Porte C',visa:'REF',effective:'2026-02-01'}}
  const data={
    properties:[first,second],caseFiles:[file],visits:[],mandates:[{id:31,propertyId:1,end:'2025-12-31'}],
    leases:[{id:10,propertyId:1,start:'2025-01-01',end:'2026-01-31'},{id:11,propertyId:2,start:'2025-03-02',end:'2025-04-01'}],
    payments:[{id:57,leaseId:10,amount:60000,snapshot:{property:{id:1,name:'Porte A'}}}]
  }
  const ctx={
    actor:'Gestion',role:'manager',userId:5,today:'2026-02-02',
    get:(kind,id)=>data[kind].find(x=>x.id===id),
    list:kind=>data[kind],
    check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})},
    mutate(kind,id,input,key,actor,sameTransfer,role,userId){
      assert.deepEqual([kind,id,key,actor,sameTransfer,role,userId],['properties',null,null,'Gestion',false,'manager',5])
      const row={...input,id:3}
      data.properties.push(row)
      return {row}
    },
    update(kind,row){
      assert.equal(kind,'properties')
      const index=data.properties.findIndex(x=>x.id===row.id)
      assert.ok(index>=0)
      data.properties[index]={...row,revision:(row.revision??0)+1}
    }
  }
  return {ctx,file,data,first,second}
}

test('EX138 · création réelle et traçabilité sans réattribution des reçus ni des baux',()=>{
  const {file,data,ctx}=fixture()
  const before=structuredClone(data)
  assert.deepEqual(applyMerge(file,ctx),{propertyId:3,mergedFrom:[1,2],effective:'2026-02-01'})
  assert.deepEqual(data.leases,before.leases)
  assert.deepEqual(data.payments,before.payments)
  assert.deepEqual(data.mandates,before.mandates)
  for(let i=0;i<2;i++){
    assert.deepEqual(data.properties[i],{...before.properties[i],mergedInto:3,mergedAt:'2026-02-01',mergeCaseId:8,revision:1})
  }
  assert.deepEqual(data.properties[2],{
    id:3,name:'Porte C',type:'Appartement',city:'Abidjan',address:'Cour 1',area:87.3,rent:150000,ownerId:15,
    rooms:4,salons:2,bedrooms:1,unitCount:1,mergedFrom:[1,2],mergedAt:'2026-02-01',mergeCaseId:8,revision:1
  })
  assert.throws(()=>applyMerge(file,ctx),/déjà été fusionnée/)
  assert.equal(data.properties.length,3)
})
test('EX138 · tarif explicite, surface inconnue et changement de type documenté',()=>{
  const {ctx,file,data,second}=fixture()
  second.type='Studio'
  delete second.area
  Object.assign(file.details,{type:'Maison',rent:200000})
  data.mandates.push({ownerId:15,scope:'owner_all',end:'2027-12-31'})
  data.caseFiles.push({id:19,linkedId:1,stage:'approved',caseType:'tenantApplication',details:{wanted:'2026-04-01',decision:'Admise'}},
    {id:20,linkedId:1,stage:'approved',caseType:'tenantWithdrawal',details:{file:19}})
  applyMerge(file,ctx)
  const target=data.properties[2]
  assert.equal(target.type,'Maison')
  assert.equal(target.rent,200000)
  assert.equal(Object.hasOwn(target,'area'),false)
})
test('EX138 · relecture des engagements et caractéristiques après visa, refus sans effet partiel',()=>{
  for(const [change,pattern] of [
    [f=>f.file.stage='review',/visée/],
    [f=>f.file.approvedBy=null,/visée/],
    [f=>f.file.details.effective='2026-02-03',/atteinte/],
    [f=>f.second.ownerId=12,/propriétaires/],
    [f=>f.second.address='Autre cour',/Adresses/],
    [f=>f.second.city='Yamoussoukro',/communes/],
    [f=>f.second.unitCount=3,/Individualisez/],
    [f=>f.first.mergedInto=42,/fusionnée/],
    [f=>f.second.type='Studio',/type/],
    [f=>f.file.details.target=' PORTE  b ',/référence/],
    [f=>f.file.details.rent=0,/loyer/],
    [f=>f.file.metrics={'Loyer retenu':'1 F CFA'},/depuis le visa/],
    [f=>f.data.leases[0].end='2026-02-01',/bail/],
    [f=>f.data.leases.push({id:12,propertyId:2,start:'2026-04-01',end:'2027-04-01'}),/bail/],
    [f=>f.data.mandates[0].end='2026-02-03',/mandat/],
    [f=>f.data.visits.push({propertyId:2,status:'Planifiée',date:'2026-03-01'}),/visites/],
    [f=>f.data.caseFiles.push({caseType:'chargeClosure',linkedId:1,stage:'approved',details:{end:'2026-02-04'}}),/travaux/],
    [f=>f.data.caseFiles.push({id:19,caseType:'tenantApplication',linkedId:2,stage:'approved',details:{wanted:'2026-03-01',decision:'Admise'}}),/réserve/]
  ]){
    const f=fixture()
    change(f)
    const original=structuredClone(f.data)
    assert.throws(()=>applyMerge(f.file,f.ctx),pattern)
    assert.deepEqual(f.data,original)
  }
})
test('EX138 · fusion successive sans écrasement de la première filiation',()=>{
  const {ctx,file,data,first}=fixture()
  Object.assign(first,{mergedFrom:[6,7],mergedAt:'2024-01-01',mergeCaseId:4})
  applyMerge(file,ctx)
  const previous=data.properties[0]
  assert.deepEqual(previous.mergedFrom,[6,7])
  assert.equal(previous.mergedAt,'2024-01-01')
  assert.equal(previous.mergeCaseId,4)
  assert.equal(previous.mergedInto,3)
  assert.equal(previous.mergedIntoCaseId,8)
  assert.equal(previous.mergedIntoAt,'2026-02-01')
})
test('Fusion de studios · appartement de deux pièces, équipements conservés',()=>{
  const {ctx,file,data,first,second}=fixture()
  for(const source of [first,second])Object.assign(source,{type:'Studio',rooms:1,salons:0,bedrooms:0,kitchens:1,bathrooms:1,terraces:1})
  applyMerge(file,ctx)
  const target=data.properties[2]
  assert.equal(target.type,'Appartement')
  assert.equal(target.rooms,2)
  assert.equal(target.bedrooms,1)
  assert.equal(target.salons,1)
  assert.equal(target.kitchens,2)
  assert.equal(target.bathrooms,2)
  assert.equal(target.terraces,2)
  assert.deepEqual(globalThis.propertyLayout.validate(target),[])
})
