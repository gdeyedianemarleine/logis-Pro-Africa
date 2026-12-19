// Véritables requêtes HTTP. Une réponse perdue est simulée par le rejeu de la
// mutation déjà validée, avec la clé conservée dans la file du terminal.
import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {application} from './server.mjs'

let server,app,admin,manager,visit
const today=new Date().toISOString().slice(0,10)
async function login(login,password,code){
  let cookie=''
  async function request(method,path,data,key,expected=200){
    const headers={'Content-Type':'application/json',cookie}
    if(key!=null)headers['Idempotency-Key']=key
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,
      {method,headers,body:JSON.stringify(data)})
    const row=await response.json()
    assert.equal(response.status,expected,method+' '+path+' '+(row.error||''))
    if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
    return row
  }
  await request('POST','auth/login',{login,password,code})
  return request
}
before(async()=>{
  app=await application(':memory:')
  server=createServer((req,res)=>app.respond(req,res).catch(e=>{
    res.statusCode=e.status||500
    res.end(JSON.stringify({error:e.message}))
  }))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  admin=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
  manager=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  const [lease]=await admin('GET','leases')
  visit={propertyId:lease.propertyId,clientId:lease.tenantId,date:today,time:'11:00',duration:30,
    type:'Visite commerciale',status:'Planifiée',agent:'Accueil'}
})
after(()=>{server?.close();app?.close()})

test('Hors ligne · une seule modification de visite malgré deux envois simultanés, un changement ultérieur et une restauration',async()=>{
  const createKey='visit-creation-1',key='visit-update-1'
  const first=await admin('POST','visits',visit,createKey,201)
  const other=await admin('POST','visits',visit,'visit-creation-2',201)
  const path='visits/'+first.id
  const change={time:'14:30',notes:'Consigne privée',revision:first.revision}
  const reversed=Object.fromEntries(Object.entries(change).reverse())
  const [a,b]=await Promise.all([admin('PUT',path,change,key),admin('PUT',path,reversed,key)])
  assert.deepEqual(a,b)
  assert.equal(a.revision,first.revision+1)
  assert.equal(a.time,'14:30')
  await admin('PUT',path,{...change,time:'14:45'},key,409)
  await admin('PUT','visits/'+other.id,change,key,409)
  await admin('PUT','visits/'+other.id,change,createKey,409)
  await manager('PUT',path,change,key,409)
  await admin('PUT',path,change,'still-a-real-conflict',409)
  assert.deepEqual(await admin('GET','visits/'+other.id),other)
  const later=await manager('PATCH',path,{revision:a.revision,time:'17:00'},'manager-update')
  assert.deepEqual(await admin('PUT',path,change,key),later)
  const snapshot=await admin('GET','backup/export')
  const entry=snapshot.data.idempotencyKeys.find(r=>r.kind==='visits'&&r.token===key)
  assert.equal(entry.recordId,String(first.id))
  assert.ok(!entry.payload.includes(change.notes))
  const edits=snapshot.data.audit.filter(r=>r.kind==='visits'&&r.action==='update'&&Number(r.id)===first.id)
  assert.equal(edits.length,2)
  await admin('POST','backup/restore',{snapshot,mode:'replace'})
  assert.deepEqual(await admin('PUT',path,reversed,key),later)
  assert.deepEqual(await admin('GET',path),later)
})

test('Hors ligne · un refus ne consomme pas la clé et la reprise d’un état des lieux ne recopie pas les photos',async()=>{
  const state=await admin('GET','state')
  const lease=state.leases.find(l=>!state.inspections.some(r=>r.leaseId===l.id))
  const photo='data:image/jpeg;base64,'+Buffer.from([255,216,255,0,255,217]).toString('base64')
  const draft={leaseId:lease.id,type:'Entrée',date:today,agent:'Terrain',keys:1,status:'Brouillon',
    items:[{room:'Cuisine',label:'Robinet',condition:'Bon',photo}]}
  const row=await admin('POST','inspections',draft,'inspection-create',201)
  const reordered={...draft,items:draft.items.map(item=>Object.fromEntries(Object.entries(item).reverse()))}
  assert.deepEqual(await admin('POST','inspections',reordered,'inspection-create'),row)
  const path='inspections/'+row.id
  const change={revision:row.revision,items:draft.items,notes:'Test de fuite'}
  await admin('PATCH',path,{...change,items:[{condition:'invalide'}]},'inspection-edit',422)
  const saved=await admin('PATCH',path,change,'inspection-edit')
  assert.equal(saved.items[0].photo,photo)
  assert.deepEqual(await admin('PATCH',path,{...change,items:reordered.items},'inspection-edit'),saved)
  await admin('PATCH',path,{...change,items:[]},'inspection-edit',409)
  const backup=await admin('GET','backup/export')
  const keys=backup.data.idempotencyKeys.filter(k=>k.kind==='inspections'&&k.recordId===String(row.id))
  assert.equal(keys.length,2)
  assert.ok(keys.every(k=>!k.payload.includes(photo)))
})

test('Reçu de loyer · une même clé interdit le double encaissement entre versement simple et arriérés FIFO dans les deux sens',async()=>{
  const {payments,leases}=await admin('GET','state')
  const lease=leases.find(l=>l.id===16)
  const cursor=new Date(lease.start.slice(0,7)+'-01T00:00:00Z')
  while(payments.filter(p=>p.leaseId===lease.id&&p.month===cursor.toISOString().slice(0,7)).reduce((sum,p)=>sum+p.amount,0)>=lease.rent)
    cursor.setUTCMonth(cursor.getUTCMonth()+1)
  const month=cursor.toISOString().slice(0,7)
  const base={leaseId:lease.id,date:today,method:'Espèces',amount:100}
  const fifo={...base,allocations:[{month,applied:100}]}
  const simple={...base,month}
  const a=await admin('POST','payments',simple,'receipt-standard',201)
  await admin('POST','payments/fifo',fifo,'receipt-standard',409)
  const b=await admin('POST','payments/fifo',fifo,'receipt-distributed',201)
  await admin('POST','payments',simple,'receipt-distributed',409)
  assert.deepEqual(await admin('POST','payments',simple,'receipt-standard'),a)
  assert.deepEqual(await admin('POST','payments/fifo',fifo,'receipt-distributed'),b)
  assert.notEqual(a.receipt,b.payments[0].receipt)
  assert.equal((await admin('GET','payments')).length,payments.length+2)
})
