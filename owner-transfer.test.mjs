import test from 'node:test'
import assert from 'node:assert/strict'
import { applyOwnerTransfer, ownerForTerm } from './owner-transfer.mjs'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

function fixture(){
  const file={id:71,caseType:'leaseLandlordChange',linkedId:30,stage:'approved',
    author:'agent',preparedBy:'agent',approvedBy:'direction',
    details:{owner:2,effective:'2026-03-16',deed:'ACTE-1'},metrics:{'Bien concerné':'21','Bailleur précédent':'1'}}
  const rows={
    contacts:[1,2,3,4].map(id=>({id,role:id===4?'Locataire':'Propriétaire',name:'Client '+id})),
    properties:[{id:21,name:'Villa',ownerId:1,attachments:['original']}],
    leases:[{id:30,propertyId:21,tenantId:4,start:'2026-01-01',end:'2027-12-31',rent:100000,dueDay:5}],
    payments:[
      {id:51,amount:20000,month:'2026-02',date:'2026-03-15',leaseId:30,snapshot:{owner:{id:1}}},
      {id:52,amount:30000,month:'2026-03',date:'2026-03-15',leaseId:30,snapshot:{owner:{id:1}}}
    ],
    mandates:[{id:41,propertyId:21,commission:5},{id:42,ownerId:1,scope:'owner_all',commission:10}],
    caseFiles:[file]
  }
  const ctx={
    get:(kind,id)=>rows[kind].find(r=>r.id===id),
    list:kind=>rows[kind],
    update:(kind,value)=>{rows[kind]=rows[kind].map(r=>r.id===value.id?value:r)},
    check:(ok,message)=>{if(!ok)throw Error(message)},
    today:'2026-06-30'
  }
  return {rows,file,ctx}
}

test('EX373 • mutation effective, mandats du cédant et ventilation des loyers passés et courants',()=>{
  const {rows,file,ctx}=fixture()
  const receipts=structuredClone(rows.payments)
  const result=applyOwnerTransfer(file,ctx)
  const prop=rows.properties[0]
  assert.equal(result.ownerId,2)
  assert.equal(prop.ownerId,2)
  assert.deepEqual(prop.attachments,['original'])
  assert.equal(rows.mandates[0].ownerId,1)
  assert.equal(rows.mandates[1].ownerId,1)
  assert.deepEqual(rows.payments,receipts)
  assert.equal(ownerForTerm(prop,'2026-02','2026-06-25'),1)
  assert.equal(ownerForTerm(prop,'2026-03','2026-03-15'),1)
  assert.equal(ownerForTerm(prop,'2026-03','2026-03-16'),2)
  assert.equal(ownerForTerm(prop,'2026-05','2026-03-05'),1)
  assert.throws(()=>applyOwnerTransfer(file,ctx),/déjà appliqué/)
  const context=vm.createContext({window:{}})
  vm.runInContext(readFileSync(new URL('./public/owner-book.js',import.meta.url),'utf8'),context)
  const [old,current]=context.window.ownerBook.calculate(rows,['2026-01','2026-02','2026-03','2026-04'],ctx.today)
  assert.equal(old.collected,50000)
  assert.equal(old.balance,180000)
  assert.equal(current.balance,170000)
  assert.equal(old.due+current.due,400000)
})

test('EX373 • mutations successives et contrôle de la chronologie sur un même bien',()=>{
  const {file,rows,ctx}=fixture()
  applyOwnerTransfer(file,ctx)
  const second={...file,id:72,metrics:{},details:{owner:3,effective:'2026-05-01',deed:'ACTE-2'}}
  assert.throws(()=>applyOwnerTransfer({...second,details:{...second.details,deed:'Acte - 1'}},ctx),/déjà été visé/)
  assert.throws(()=>applyOwnerTransfer({...second,details:{...second.details,effective:'2026-02-01'}},ctx),/dernière date/)
  applyOwnerTransfer(second,ctx)
  const p=rows.properties[0]
  assert.equal(ownerForTerm(p,'2026-01',ctx.today),1)
  assert.equal(ownerForTerm(p,'2026-04',ctx.today),2)
  assert.equal(ownerForTerm(p,'2026-05',ctx.today),3)
  assert.equal(rows.mandates[0].ownerId,1)
})

test('EX373 • visa, date, bail, identité et données figées contrôlés avant écriture',()=>{
  const {rows,file,ctx}=fixture()
  const before=structuredClone(rows)
  for(const patch of [{stage:'review'},{approvedBy:'agent'},{caseType:'ownerTransfer'},{metrics:{'Bien concerné':'99'}}]){
    assert.throws(()=>applyOwnerTransfer({...file,...patch},ctx))
  }
  for(const patch of [{deed:' '},{effective:'2026-02-30'},{effective:'2025-12-31'},{effective:'2026-07-01'},{owner:1},{owner:4},{previous:3}]){
    assert.throws(()=>applyOwnerTransfer({...file,details:{...file.details,...patch}},ctx))
  }
  assert.deepEqual(rows,before)
})

test('EX373 • API de double visa, rejeu, loyer antérieur encaissé tardivement et nouveau mandat',async t=>{
  const {application}=await import('./server.mjs')
  const {createServer}=await import('node:http')
  const {once}=await import('node:events')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>{
    res.statusCode=err.status||500
    res.end(JSON.stringify({error:err.message}))
  }))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();app.close()})
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  async function account(login,code,password){
    let cookie=''
    const request=async(method,path,data,status=200,key)=>{
      const headers={'content-type':'application/json'}
      if(cookie)headers.cookie=cookie
      if(key)headers['idempotency-key']=key
      const res=await fetch(base+path,{headers,method,body:JSON.stringify(data)})
      if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
      const r=await res.json()
      assert.equal(res.status,status,path+' · '+(r.error||''))
      return r
    }
    await request('POST','auth/login',{login,code,password})
    return request
  }
  const admin=await account('admin','IMMO-DEMO-2026','ImmoVia!2026')
  const manager=await account('agence','AGENCE-DEMO-2026','EssaiAgence!2026')
  const add=(kind,data)=>manager('POST',kind,data,201)
  const today=new Date().toISOString().slice(0,10)
  const month=today.slice(0,7)
  const prev=new Date(Date.parse(month+'-01')-86400000).toISOString().slice(0,7)
  const dates={start:prev+'-01',end:(Number(today.slice(0,4))+1)+'-12-31'}
  const a=await add('contacts',{name:'Cédant',role:'Propriétaire',phone:'0100000001'})
  const b=await add('contacts',{name:'Acquéreur',role:'Propriétaire',phone:'0100000002'})
  const tenant=await add('contacts',{name:'Locataire',role:'Locataire',phone:'0100000003'})
  const property=await add('properties',{name:'Cour',type:'Villa',ownerId:a.id,city:'Abidjan',address:'Abidjan',rent:120000,rooms:2})
  const lease=await add('leases',{...dates,tenantId:tenant.id,propertyId:property.id,rent:120000,advance:0,deposit:0,dueDay:5})
  await add('mandates',{...dates,ownerId:a.id,commission:10})
  await add('mandates',{...dates,ownerId:b.id,commission:5})
  const pay=(month,key)=>manager('POST','payments',{leaseId:lease.id,date:today,method:'Espèces',month,amount:40000},201,key)
  const before=await pay(prev,'avant')
  const file=await add('caseFiles',{caseType:'leaseLandlordChange',linkedId:lease.id,stage:'review',evidence:'Pièce 1',
    details:{previous:a.id,owner:b.id,effective:today,deed:'Acte 42'}})
  const url='case-executions/'+file.id
  const execute=(revision,status=200)=>admin('POST',url,{expectedRevision:revision,confirmation:String(file.id)},status)
  await execute(file.revision,409)
  const visa=await admin('PATCH','caseFiles/'+file.id,{stage:'approved',expectedRevision:file.revision})
  const applied=await execute(visa.revision)
  assert.equal(applied.execution.result.ownerId,b.id)
  assert.equal((await execute(visa.revision)).replay,true)
  const late=await pay(prev,'retard'),current=await pay(month,'courant')
  assert.equal(late.snapshot.owner.id,a.id)
  assert.equal(late.snapshot.mandate.commission,10)
  assert.equal(current.snapshot.owner.id,b.id)
  assert.equal(current.snapshot.mandate.commission,5)
  assert.equal(current.snapshot.property.ownerHistory,undefined)
  assert.deepEqual(await manager('GET','payments/'+before.id),before)
  const saved=await manager('PATCH','properties/'+property.id,{name:'Cour révisée',ownerHistory:[]})
  assert.equal(saved.ownerHistory.length,1)
})

test('EX373 • encaissement contradictoire intervenu entre visa et exécution',()=>{
  const {rows,file,ctx}=fixture()
  rows.payments.push({...rows.payments[1],id:53,date:file.details.effective})
  const before=structuredClone(rows)
  assert.throws(()=>applyOwnerTransfer(file,ctx),/reçu existant/)
  assert.deepEqual(rows,before)
})
