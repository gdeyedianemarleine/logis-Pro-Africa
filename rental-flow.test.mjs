import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {application} from './server.mjs'
await import('./public/rent-months.js')
await import('./public/bilan-core.js')
const {rentMonths,logisBilan}=globalThis

async function agency(t){
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>{
    res.statusCode=err.status||500
    res.end(JSON.stringify({error:err.message}))
  }))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>{server.close();app.close()})
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  const login=await fetch(url+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})})
  const cookie=login.headers.get('set-cookie').split(';')[0]
  return async(path,data,{method='POST',status=201,key}={})=>{
    const r=await fetch(url+path,{method,headers:{cookie,...(key?{'Idempotency-Key':key}:{}),'Content-Type':'application/json'},body:data&&JSON.stringify(data)})
    const value=await r.json()
    assert.equal(r.status,status,path+' '+value.error)
    return value
  }
}
const base=()=>({
  owner:{name:'Bailleur Parcours',phone:'0192470111'},
  property:{name:'Villa Parcours',type:'Villa',city:'Abidjan',address:'Cocody',rooms:3,rent:100000},
  tenant:{name:'Locataire Parcours',phone:'0192470112',idType:'CNI',idNumber:'CI000111'},
  lease:{start:'2001-01-01',end:'2001-12-31',rent:100000,deposit:200000,advance:200000,dueDay:5},
  payment:{date:'2001-01-01',method:'Espèces',reference:'',amount:200000,
    allocations:[{month:'2001-01',applied:100000},{month:'2001-02',applied:100000}]}
})

test('location · bailleur, bien, locataire, bail et avance en une opération rejouable',async t=>{
  const api=await agency(t),data=base()
  const first=await api('rentals',data,{key:'loc-1'})
  assert.equal(first.property.ownerId>0,true)
  assert.equal(first.lease.tenantId,first.tenant.id)
  assert.deepEqual(first.payments.map(p=>[p.month,p.amount]),[['2001-01',100000],['2001-02',100000]])
  const again=await api('rentals',data,{key:'loc-1',status:200})
  assert.equal(again.lease.id,first.lease.id)
  await api('rentals',{...data,tenant:{...data.tenant,name:'Autre'}},{key:'loc-1',status:409})
  const error=await api('properties/'+first.property.id,undefined,{method:'DELETE',status:409})
  assert.match(error.error,/encore utilisé · 1 bail\./)
})

test('location · un refus n’enregistre aucune fiche',async t=>{
  const api=await agency(t),data=base()
  const before=await api('state',undefined,{method:'GET',status:200})
  data.payment.allocations[0].applied=90000
  data.payment.amount=190000
  await api('rentals',data,{key:'loc-2',status:409})
  const after=await api('state',undefined,{method:'GET',status:200})
  for(const k of ['contacts','properties','leases','payments'])assert.equal(after[k].length,before[k].length,k)
  await api('rentals',{...base(),lease:{...base().lease,sourceDraftId:1}},{key:'loc-3',status:409})
})

test('encaissement · plusieurs mois choisis, solde partiel sur le dernier seulement',async t=>{
  const api=await agency(t),data=base()
  delete data.payment
  const {lease}=await api('rentals',data,{key:'loc-4'})
  const pay=(allocations,options)=>api('payments/months',{leaseId:lease.id,date:'2001-03-01',method:'Virement',reference:'V',
    amount:allocations.reduce((n,a)=>n+a.applied,0),allocations},options)
  await pay([{month:'2001-02',applied:1},{month:'2001-03',applied:100000}],{key:'m1',status:409})
  await pay([{month:'2001-03',applied:100000},{month:'2001-02',applied:100000}],{key:'m2',status:422})
  await pay([{month:'2002-02',applied:100000}],{key:'m3',status:422})
  const rows=[{month:'2001-01',applied:100000},{month:'2001-03',applied:100000},{month:'2001-12',applied:40000}]
  const done=await pay(rows,{key:'m4'})
  assert.equal(done.payments.length,3)
  assert.equal(new Set(done.payments.map(p=>p.id)).size,3)
  assert.deepEqual((await pay(rows,{key:'m4',status:200})).payments.map(p=>p.id),done.payments.map(p=>p.id))
  await pay([{month:'2001-01',applied:100000}],{key:'m5',status:409})
})

test('mois · l’avance correspond aux deux premiers loyers du bail',()=>{
  const lease={id:1,start:'2026-01-15',end:'2027-01-14',rent:100000,advance:200000,dueDay:5}
  assert.deepEqual(rentMonths.advance(lease),[{month:'2026-01',amount:100000},{month:'2026-02',amount:100000}])
  assert.deepEqual(rentMonths.advance({...lease,advance:150000}).at(-1),{month:'2026-02',amount:50000})
  const state={payments:[{leaseId:1,month:'2026-01',amount:100000},{leaseId:1,month:'2026-02',amount:30000},{leaseId:1,month:'2026-02',amount:70000,rejectedAt:'x'}]}
  const rows=rentMonths.schedule(state,lease,'2026-01-20')
  assert.deepEqual(rows.slice(0,3).map(r=>[r.kind,r.balance]),[['paid',0],['advance',70000],['next',100000]])
  assert.equal(rentMonths.schedule(state,lease,'2026-03-06')[2].kind,'late')
  assert.deepEqual(rentMonths.allocate(rows.slice(1,4),120000),[{month:'2026-02',applied:70000},{month:'2026-03',applied:50000}])
  assert.equal(rentMonths.yearEnd('2024-02-29'),'2025-02-28')
  assert.equal(rentMonths.yearEnd('2026-01-01'),'2026-12-31')
})

test('biens libres · occupés, regroupés et immeubles à plusieurs unités exclus',()=>{
  const state={leases:[{id:1,propertyId:1,start:'2026-01-01',end:'2026-06-30'}],properties:[
    {id:1,ownerId:7},{id:2,ownerId:7},{id:3,ownerId:7,unitCount:4},{id:4,ownerId:7,mergedInto:2},{id:5,ownerId:8}]}
  const ids=o=>rentMonths.freeProperties(state,o).map(p=>p.id)
  assert.deepEqual(ids({start:'2026-06-30',end:'2027-06-29'}),[2,5])
  assert.deepEqual(ids({start:'2026-07-01',end:'2027-06-30',ownerId:7}),[1,2])
  assert.deepEqual(ids({start:'2026-02-01',end:'2026-03-01',exceptId:1,ownerId:7}),[1,2])
})

test('bilan · termes, caisse, commissions et année égale à la somme des mois',()=>{
  const owner=id=>({owner:{id},mandate:{commission:10}})
  const state={rentTerms:{},contacts:[{id:7,name:'Awa'},{id:8,name:'Bintou'},{id:9,name:'Loc'}],
    properties:[{id:1,name:'A',ownerId:7},{id:2,name:'B',ownerId:8}],
    leases:[{id:1,propertyId:1,tenantId:9,start:'2026-01-01',end:'2026-12-31',rent:100000,dueDay:5},
      {id:2,propertyId:2,tenantId:9,start:'2026-02-01',end:'2026-12-31',rent:50000,dueDay:5}],
    payments:[{id:1,leaseId:1,month:'2026-01',date:'2026-01-03',amount:100000,snapshot:owner(7)},
      {id:2,leaseId:1,month:'2026-02',date:'2026-01-03',amount:100000,snapshot:owner(7)},
      {id:3,leaseId:2,month:'2026-02',date:'2026-02-04',amount:20000,snapshot:owner(8)},
      {id:4,leaseId:2,month:'2026-02',date:'2026-02-04',amount:30000,rejectedAt:'x',snapshot:owner(8)}],
    expenses:[{date:'2026-01-09',imputer:'Propriétaire',ownerId:7,amount:15000,status:'Payé'},
      {date:'2026-01-10',imputer:'Propriétaire',ownerId:7,amount:99,status:'Brouillon'},
      {date:'2026-02-10',imputer:'Agence',amount:5000,status:'Payé'}],
    payouts:[{paymentId:1,date:'2026-01-20',amount:70000}],deposits:[{leaseId:1,date:'2026-01-03',amount:200000}]}
  const today='2026-03-10'
  const jan=logisBilan.compute(state,{period:'2026-01',today})
  assert.deepEqual([jan.total.planned,jan.total.received,jan.total.cash,jan.total.commission,jan.total.expenses,jan.total.net,jan.paidOut],
    [100000,100000,200000,20000,15000,165000,70000])
  assert.equal(jan.occupancy.rate,.5)
  assert.equal(jan.deposits.received,200000)
  const feb=logisBilan.compute(state,{period:'2026-02',today})
  assert.equal(feb.total.unpaid,30000)
  assert.equal(feb.agency.result,-3000)
  const year=logisBilan.compute(state,{period:'2026',today})
  const months=year.months.map(period=>logisBilan.compute(state,{period,today}))
  for(const k of ['planned','payable','received','unpaid','cash','commission','expenses','net'])
    assert.equal(year.total[k],months.reduce((n,b)=>n+b.total[k],0),k)
  assert.equal(year.total.cash,year.owners.reduce((n,o)=>n+o.cash,0))
  assert.equal(logisBilan.compute(state,{period:'2026',today,ownerId:8}).total.cash,20000)
  assert.equal(logisBilan.compute({...state,payouts:undefined},{period:'2026',today}).paidOut,null)
})
