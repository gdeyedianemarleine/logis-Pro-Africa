import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {application} from './server.mjs'
import {guard} from './automation-finance.mjs'

async function agency(t){
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(error=>{
    res.writeHead(error.status||500).end(JSON.stringify({error:error.message}))
  }))
  t.after(()=>{server.close();app.close()})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  const headers={'content-type':'application/json'}
  async function session(login,password,code){
    const auth=await fetch(url+'auth/login',{method:'POST',headers,body:JSON.stringify({login,password,code})})
    assert.equal(auth.status,200)
    const cookie=auth.headers.get('set-cookie').split(';')[0]
    await auth.text()
    return async(path,data,status=201,method='POST',token)=>{
      const response=await fetch(url+path,{method,headers:{...headers,cookie,...(token?{'Idempotency-Key':token}:{})},body:JSON.stringify(data)})
      const body=await response.json()
      assert.equal(response.status,status,path+' '+body.error)
      return body
    }
  }
  const admin=await session('admin','ImmoVia!2026','IMMO-DEMO-2026')
  return {admin,session}
}

test('EX380 · un plan partiel conserve son reliquat au décompte et au règlement unique',async t=>{
  const {admin,session}=await agency(t)
  const manager=await session('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  const date=new Date().toISOString().slice(0,10)
  const draft=await admin('caseFiles',{caseType:'leaseRefundPlan',originEx:'EX380',linkedId:1,stage:'review',
    evidence:'Constat de sortie',details:{kind:'Dommage imputé',cost:30000,proof:'Devis vitrier',first:100000,second:50000}})
  const file=await manager('caseFiles/'+draft.id,{stage:'approved',expectedRevision:draft.revision,applyOnApproval:true},200,'PATCH','plan-partiel')
  assert.equal(file.application.result.values['Reste à planifier'],320000)
  assert.equal(file.application.automation.entries[2].value,320000)
  const settlement=await admin('settlements',{leaseId:1,date,amount:30000,reference:'Retenue constatée'})
  assert.equal(settlement.refund,470000)
  assert.equal(settlement.refundPlan.unplanned,320000)
  const payment={leaseId:1,date,method:'Virement',reference:'Règlement unique'}
  const paid=await admin('returns',payment,201,'POST','reglement-partiel')
  assert.equal(paid.amount,470000)
  assert.deepEqual(paid.refundBreakdown,{fractions:[100000,50000],remainder:320000})
  await admin('returns',{...payment,reference:'Reliquat isolé interdit'},409,'POST','reglement-doublon')
  const state=await admin('state?photos=0',undefined,200,'GET')
  assert.deepEqual(state.returns.filter(x=>x.leaseId===1).map(x=>x.amount),[470000])
})

test('EX374 · les anciennes autorisations avec fin copiée ne bloquent pas le bail principal',()=>{
  const previous={id:12,start:'2025-01-01',end:'2025-12-31',propertyId:2}
  const authorization={caseType:'leaseSublet',linkedId:12,stage:'approved',details:{status:'Accordée'},
    application:{automation:{entries:[{fin:previous.end}]}}}
  const ctx={state:{caseFiles:[authorization]},check(ok,msg){assert.ok(ok,msg)}}
  guard('leases',{...previous,end:'2026-12-31'},previous,ctx)
  assert.equal(authorization.application.automation.entries[0].fin,previous.end)
})


test('EX401, EX415, EX418 · clôture du principal, rejeu, déplacement et suppression de dépenses',async t=>{
  const {admin}=await agency(t)
  const date='2001-04-12',next='2001-04-13'
  const lease=await admin('leases',{start:'2001-04-01',end:'2001-05-31',tenantId:1,propertyId:1,
    rent:100000,deposit:0,advance:0,dueDay:8})
  const session=await admin('cashboxes',{date,desk:'principal',openingBalance:5000,status:'Ouverte'})
  const receipt={date,month:'2001-04',method:'Espèces',amount:25000,leaseId:lease.id}
  const paid=await admin('payments',receipt,201,'POST','cloture-a')
  const expense={date,amount:1000,imputer:'Agence',method:'Espèces',category:'Autre',vendor:'Papeterie',reference:'EX418-A'}
  const posted=await admin('expenses',expense)
  const closed=await admin('cashboxes/'+session.id,{status:'Clôturée',countedBalance:29000},200,'PATCH')
  assert.equal(closed.variance,0)
  assert.equal((await admin('payments',receipt,200,'POST','cloture-a')).receipt,paid.receipt)
  const blocked=async(path,data,method,token)=>assert.match((await admin(path,data,409,method,token)).error,/clôturé/)
  await blocked('payments',receipt,'POST','cloture-b')
  await blocked('expenses',{...expense,reference:'EX418-B'},'POST')
  await blocked('expenses/'+posted.id,{amount:750},'PATCH')
  await blocked('expenses/'+posted.id,{date:next},'PATCH')
  await blocked('expenses/'+posted.id,undefined,'DELETE')
  const shifted=await admin('expenses',{...expense,date:next,reference:'EX418-C'})
  await blocked('expenses/'+shifted.id,{date},'PATCH')
  await admin('expenses/'+shifted.id,undefined,200,'DELETE')
  await admin('cashboxes',{date,desk:'Sud',openingBalance:0,status:'Ouverte'})
  assert.equal((await admin('payments',receipt,201,'POST','cloture-c')).cashDesk,'Sud')
  const state=await admin('state?photos=0',undefined,200,'GET')
  assert.deepEqual(state.cashboxes.find(b=>b.id===closed.id),closed)
  assert.deepEqual(state.expenses.filter(e=>e.date===date),[posted])
})
