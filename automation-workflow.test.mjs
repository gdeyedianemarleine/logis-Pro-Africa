import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {application} from './server.mjs'
import {prepare} from './scripts/fixtures-finance.mjs'
import {prepare as agency} from './scripts/fixtures-agency.mjs'

test('Reprise 3.0.18, visa atomique, quittance au prorata et ventilation sur le terme suivant',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'registres-')),db=join(dir,'demo.sqlite')
  let app=await application(db)
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>res.writeHead(err.status||500).end(JSON.stringify({error:err.message}))))
  t.after(()=>{server.close();app?.close();rmSync(dir,{recursive:true,force:true})})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  async function login(login,password,code){
    const response=await fetch(url+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login,password,code})})
    assert.equal(response.status,200)
    const cookie=response.headers.get('set-cookie').split(';')[0]
    await response.text()
    return async(path,data,method=data?'POST':'GET',expected,key)=>{
      const res=await fetch(url+path,{method,headers:{cookie,'content-type':'application/json',...(key?{'Idempotency-Key':key}:{})},body:JSON.stringify(data)})
      const value=await res.json()
      assert.ok(expected?res.status===expected:res.ok,path+' '+res.status+' '+value.error)
      return value
    }
  }
  const post=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const manager=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  const state=await post('state?photos=0'),today=new Date().toISOString().slice(0,10)
  async function submit(code,fixture){
    const e=logisExCatalog.find(e=>e.id===code)
    const input=await fixture({post,state,today},e)
    return post('caseFiles',{...input,originEx:e.id,caseType:e.caseType,stage:'review'})
  }
  const approval={stage:'approved',expectedRevision:1,applyOnApproval:true}
  const source=await submit('EX026',agency)
  const contact=state.contacts.find(c=>c.id===source.linkedId)
  await manager('caseFiles/'+source.id,approval,'PATCH',409)
  const rolledBack=await post('state?photos=0')
  assert.equal(rolledBack.caseFiles.find(c=>c.id===source.id).stage,'review')
  assert.deepEqual(rolledBack.contacts.find(c=>c.id===contact.id),contact)
  const term=await submit('EX368',prepare)
  const path='caseFiles/'+term.id
  const applied=await manager(path,approval,'PATCH',200,'activation')
  const leaseId=term.linkedId
  assert.equal(applied.application.automation.entries[0].value,60000)
  assert.deepEqual(await manager(path,approval,'PATCH',200,'activation'),applied)
  const input={leaseId,method:'Virement',date:'2001-02-20',reference:'P-411',amount:80000,
    allocations:[{month:'2001-01',applied:60000},{month:'2001-02',applied:20000}]}
  const receipts=await post('payments/fifo',input,'POST',201,'fifo-net')
  const [first,second]=receipts.payments
  assert.equal(first.snapshot.lease.rent,120000)
  assert.equal(first.snapshot.netRent,60000)
  assert.equal(first.snapshot.balance,0)
  assert.equal(second.snapshot.balance,100000)
  assert.ok(first.receipt&&first.receipt!==second.receipt)
  assert.deepEqual(await post('payments/fifo',input,'POST',200,'fifo-net'),receipts)
  const current=await post('state?photos=0')
  assert.equal(current.rentTerms[leaseId+'/2001-01'],60000)
  const legacy=await submit('EX002',agency)
  const old=await manager('caseFiles/'+legacy.id,approval,'PATCH')
  app.close();app=null
  // Reconstituer sur la base jetable uniquement le format historique sans registre.
  const sql=new DatabaseSync(db)
  sql.prepare("UPDATE records SET data=json_remove(data,'$.application.automation') WHERE kind='caseFiles' AND id=?").run(String(old.id))
  sql.close()
  app=await application(db)
  const route='case-applications/'+old.id
  const request={action:'activate',expectedRevision:3,confirmation:String(old.id)}
  const upgraded=await post(route,request)
  assert.deepEqual(upgraded.application.result,old.application.result)
  assert.deepEqual(upgraded.application.automation,old.application.automation)
  assert.equal((await post(route,request)).replay,true)
  assert.deepEqual((await post('state?photos=0')).payments,current.payments)
})
