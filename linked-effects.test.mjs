import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {application} from './server.mjs'

test('Avenant → nouveau terme → visa et activation → conservation du calcul au reçu',async t=>{
  const app=await application(':memory:')
  const srv=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  t.after(()=>{srv.close();app.close()})
  srv.listen(0,'127.0.0.1')
  await once(srv,'listening')
  const url='http://127.0.0.1:'+srv.address().port+'/api/'
  async function session(login,password,code){
    const r=await fetch(url+'auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({login,password,code})})
    assert.equal(r.status,200)
    const cookie=r.headers.get('set-cookie').split(';')[0]
    await r.text()
    return async(path,data,method=data?'POST':'GET',status)=>{
      const res=await fetch(url+path,{method,headers:{cookie,...(path==='payments'?{'idempotency-key':'reglement-demo'}:{}),'content-type':'application/json'},body:JSON.stringify(data)})
      const row=await res.json()
      assert.ok(status?status===res.status:res.ok,path+' '+res.status+' '+row.error)
      return row
    }
  }
  const author=await session('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const manager=await session('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  const state=await author('state')
  const l=state.leases.find(l=>l.id===21)
  const create=(caseType,originEx,details)=>author('caseFiles',{caseType,originEx,linkedId:l.id,stage:'review',details,evidence:'Démonstration',derivedMetrics:['Injecté']})
  const activate=r=>manager('caseFiles/'+r.id,{stage:'approved',applyOnApproval:true,expectedRevision:1},'PATCH')
  const effective=new Date().toISOString().slice(0,7)+'-01'
  const rev=await create('leaseRevision','EX372',{eligible:effective,effective,rent:l.rent+5000,agreement:'AV-12'})
  assert.equal(rev.derivedMetrics,undefined)
  await activate(rev)
  const term=await create('leaseTermCheck','EX368',{period:effective,occupied:15,basis:'30 jours',waived:'Non',prepaid:0,charges:0})
  assert.ok(term.derivedMetrics.includes('Variation mensuelle à l’ouverture'))
  const approved=await activate(term)
  assert.equal(approved.metrics['Variation mensuelle à l’ouverture'],5000)
  assert.deepEqual(term.derivedMetrics,approved.derivedMetrics)
  const expected=Math.round((l.rent+5000)/2)
  const month=effective.slice(0,7)
  assert.equal((await author('state')).rentTerms[l.id+'/'+month],expected)
  const payment={leaseId:l.id,date:new Date().toISOString().slice(0,10),method:'Virement',reference:'Versement AV-12',amount:expected,month}
  const received=await author('payments',payment, 'POST',201)
  assert.equal(received.snapshot.netRent,expected)
  assert.equal(received.snapshot.balance,0)
  assert.match(received.receipt,/^RL-/)
})
