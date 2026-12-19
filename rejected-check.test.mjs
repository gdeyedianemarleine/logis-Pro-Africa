import assert from 'node:assert/strict'
import test from 'node:test'

test('EX413 • HTTP, rejet visé et réouverture du terme sans écraser la pièce',async t=>{
  const {application}=await import('./server.mjs')
  const {createServer}=await import('node:http')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>{
    res.statusCode=err.status||500
    res.end(JSON.stringify({error:err.message}))
  }))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>{server.close();app.close()})
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  async function account(login,password,code){
    const result=await fetch(url+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login,password,code})})
    assert.equal(result.status,200)
    const cookie=result.headers.get('set-cookie').split(';')[0]
    return async(path,data,method='POST',expected=201,key)=>{
      const r=await fetch(url+path,{method,headers:{cookie,...(key?{'Idempotency-Key':key}:{}),'Content-Type':'application/json'},body:JSON.stringify(data)})
      const value=await r.json()
      if(expected)assert.equal(r.status,expected,path+' '+value.error)
      return {value,status:r.status}
    }
  }
  const admin=await account('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const manager=await account('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  const get=async path=>(await admin(path,undefined,'GET',200)).value
  const state=await get('state')
  const date=new Date().toISOString().slice(0,10)
  const {value:lease}=await admin('leases',{tenantId:state.contacts.find(c=>c.role==='Locataire').id,propertyId:1,rent:98000,deposit:0,advance:0,dueDay:1,start:'2004-01-01',end:'2004-12-31'})
  const month='2004-01'
  const cheque={leaseId:lease.id,month,date,amount:lease.rent,method:'Chèque',reference:'CH1'}
  const submit=async p=>(await admin('caseFiles',{caseType:'checkDeposit',linkedId:p.id,stage:'review',evidence:'Avis banque',details:{reference:p.reference,result:'Rejeté',date,bankProof:'Refus banque'}})).value
  const approve=async (r,status=200)=>(await manager('caseFiles/'+r.id,{stage:'approved',expectedRevision:r.revision},'PATCH',status)).value
  const proof=p=>({paymentId:p.id,amount:p.amount,date,reference:'PB'+p.id})
  const {value:p}=await admin('payments',cheque,'POST',201,'first')
  const file=await submit(p)
  const replace={...cheque,amount:20000,method:'Virement',reference:'V1'}
  const before=await get('accounting')
  await admin('payments',replace,'POST',409,'retry')
  const verify=async()=>await (await fetch(url+'verify-receipt/'+p.verificationToken)).text()
  assert.match(await verify(),/confirmée/)
  const approved=await approve(file)
  assert.match(await verify(),/rejeté/)
  const after=await get('accounting')
  assert.equal(before.kpis.totalCollected-after.kpis.totalCollected,p.amount)
  assert.equal(after.kpis.totalReceivables-before.kpis.totalReceivables,p.amount)
  assert.equal(before.kpis.totalPayouts,after.kpis.totalPayouts)
  assert.equal((await get('state')).payments.find(r=>r.id===p.id).rejectedAt,date)
  assert.deepEqual((await admin('payments',cheque,'POST',200,'first')).value,p)
  await admin('caseFiles/'+file.id,{stage:'archived',closure:'Dossier clos',expectedRevision:approved.revision},'PATCH',200)
  assert.match((await admin('reconciliations',proof(p),'POST',409)).value.error,/rejeté/)
  const {value:partial}=await admin('payments',replace,'POST',201,'retry')
  assert.equal(partial.snapshot.balance,78000)
  const {value:fifo}=await admin('payments/fifo',{leaseId:lease.id,date,amount:78000,method:'Virement',reference:'V2',allocations:[{month,applied:78000}]},'POST',201,'fifo')
  assert.equal(fifo.payments[0].snapshot.balance,0)
  await admin('payments',{...replace,reference:'V3'},'POST',409,'over')
  assert.equal((await get('accounting')).kpis.totalReceivables,before.kpis.totalReceivables)
  const {value:second}=await admin('payments',{...cheque,month:'2004-02',reference:'CH2'},'POST',201,'second')
  const pending=await submit(second)
  await admin('reconciliations',proof(second))
  assert.match((await approve(pending,409)).error,/déjà rapproché/)
  assert.equal((await get('state')).payments.find(r=>r.id===second.id).rejectedAt,undefined)
  const {value:firstPart}=await admin('payments',{...cheque,month:'2004-03',amount:50000,reference:'CH3'},'POST',201,'part')
  const {value:lastPart}=await admin('payments',{...replace,month:'2004-03',amount:48000,reference:'V4'},'POST',201,'last')
  assert.equal(lastPart.snapshot.balance,0)
  await approve(await submit(firstPart))
  const current=await get('state')
  const corrected=current.payments.find(r=>r.id===lastPart.id)
  assert.equal(corrected.correctedBalance,50000)
  assert.equal(corrected.snapshot.balance,0)
  assert.equal(current.payments.find(r=>r.id===fifo.payments[0].id).correctedBalance,undefined)
  const {readFileSync}=await import('node:fs')
  const {runInNewContext}=await import('node:vm')
  const dashboard={window:{addEventListener(){}},state:current,today:()=>date}
  runInNewContext(readFileSync(new URL('./public/dashboard.js',import.meta.url),'utf8'),dashboard)
  const balance=m=>dashboard.ledger(m).find(r=>r.id===lease.id).balance
  assert.equal(balance('2004-01'),0)
  assert.equal(balance('2004-02'),0)
  assert.equal(balance('2004-03'),50000)
})
