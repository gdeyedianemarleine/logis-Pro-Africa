import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {application} from './server.mjs'
import {approvedRentTerms} from './rent-calls.mjs'

test('EX054 EX367 EX368 · double visa, termes, plafonds, conservation des reçus et mutation au jour réel',async t=>{
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>{
    res.statusCode=e.status||500
    res.end(JSON.stringify({error:e.message}))
  }))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close(); app.close()})
  async function login(login,password,code){
    let cookie=''
    async function call(method,path,data,status=200,key){
      const headers={'content-type':'application/json',cookie}
      if(key)headers['idempotency-key']=key
      const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method,headers,body:JSON.stringify(data)})
      const json=await res.json()
      cookie=res.headers.get('set-cookie')?.split(';')[0]||cookie
      assert.equal(res.status,status,path+' '+JSON.stringify(json.error))
      return json
    }
    await call('POST','auth/login',{login,password,code})
    return call
  }
  const prepare=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  const approve=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const add=async(kind,d)=>(await approve('POST',kind,d,201)).id
  const ownerId=await add('contacts',{name:'Bailleur test 1',role:'Propriétaire',phone:'0112345601'})
  const next=await add('contacts',{name:'Bailleur test 2',role:'Propriétaire',phone:'0112345602'})
  const tenantId=await add('contacts',{name:'Locataire 560',role:'Locataire',phone:'0112345603'})
  const propertyId=await add('properties',{name:'Villa 560',type:'Villa',address:'Cocody',city:'Abidjan',rooms:3,rent:120000,ownerId})
  const leaseId=await add('leases',{propertyId,tenantId,rent:120000,deposit:0,advance:0,dueDay:5,start:'2025-06-16',end:'2025-07-31'})
  async function visa(caseType,linkedId,details){
    const file=await prepare('POST','caseFiles',{caseType,linkedId,details,stage:'review',evidence:'Contrat 560'},201)
    return approve('PATCH','caseFiles/'+file.id,{expectedRevision:file.revision,stage:'approved'})
  }
  const d={period:'2025-06-01',occupied:15,basis:'30 jours',waived:'Non',prepaid:0,charges:3500}
  const prorata=await visa('leaseTermCheck',leaseId,d)
  const free=await visa('leaseTermCheck',leaseId,{...d,period:'2025-07-01',waived:'Oui',occupied:30})
  const state=()=>approve('GET','state?photos=0')
  const first=await state()
  assert.deepEqual(first.rentTerms[leaseId+'/2025-06'],{caseId:prorata.id,amount:60000,charges:3500})
  assert.deepEqual(first.rentTerms[leaseId+'/2025-07'],{caseId:free.id,amount:0,charges:3500})
  assert.deepEqual(first.rentCalls.filter(x=>x.leaseId===leaseId).map(c=>c.amount),[0,60000])
  const pay=(month,amount,reference,status)=>approve('POST','payments',{leaseId,month,amount,method:'Virement',reference,date:new Date().toISOString().slice(0,10)},status,reference)
  await pay('2025-07',1,'EX367',409)
  await pay('2025-06',60001,'EX368-a',409)
  const receipt=await pay('2025-06',60000,'EX368-b',201)
  assert.equal(receipt.snapshot.balance,0)
  assert.equal(receipt.snapshot.term.amount,60000)
  const split=await visa('ownerProration',propertyId,{previous:ownerId,next,effective:'2025-06-16',proof:'Convention juin',rent:120001,cost:250})
  const part=k=>Number(split.metrics[k].replace(/[^0-9]/g,''))
  assert.equal(part('Part brute du cédant'),60001)
  assert.equal(part('Part du cessionnaire'),60000)
  const updated=await state()
  assert.deepEqual(updated.payments.find(p=>p.id===receipt.id).snapshot,receipt.snapshot)
  assert.deepEqual(updated.rentCalls,first.rentCalls)
})
test('EX367 · simulation en attente sans effet, montant visé conservé après archivage',()=>{
 const term={caseType:'leaseTermCheck',id:1,linkedId:8,stage:'review',details:{period:'2025-09-01',basis:'30 jours',charges:1000,prepaid:500,occupied:15,waived:'Non'},metrics:{'Loyer proratisé':'60 000 F CFA'}}
 const leases=[{id:8,rent:150000}]
 assert.deepEqual(approvedRentTerms([term],leases),{})
 assert.equal(approvedRentTerms([{...term,stage:'archived',approvedBy:'Direction'}],leases)['8/2025-09'].amount,59500)
})
