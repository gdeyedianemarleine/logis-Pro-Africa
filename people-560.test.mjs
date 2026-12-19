// Recette individuelle du registre, des affectations, du rapprochement et des mandats.
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {application} from './server.mjs'
import match from './public/client-match.js'
let app,admin,manager
after(()=>app?.close())
async function request(cookie,method,path,body,status=200){
  const input=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
  const req={method,url:'/api/'+path,headers:{host:'127.0.0.1:5173','content-type':'application/json',cookie},
    socket:{remoteAddress:'127.0.0.1'},[Symbol.asyncIterator]:()=>input[Symbol.asyncIterator]()}
  let value,session
  const res={statusCode:200,setHeader(k,v){if(k.toLowerCase()==='set-cookie')session=String(v).split(';')[0]},end(v){value=JSON.parse(v)}}
  try{await app.respond(req,res)}catch(e){res.statusCode=e.status||500;value={error:e.message}}
  assert.equal(res.statusCode,status,method+' '+path+' '+(value?.error||''))
  return session&&path==='auth/login'?session:value
}
async function connect(){
  if(manager)return
  app=await application(':memory:')
  admin=await request('','POST','auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
  const account={role:'manager',agencyId:1,login:'review.manager',name:'Direction',password:'CheckManager!2026'}
  const {code}=await request(admin,'POST','admin/users',account)
  manager=await request('','POST','auth/login',{login:account.login,password:account.password,code})
}
const submit=(caseType,details,linkedId=1,fields={})=>request(admin,'POST','caseFiles',{caseType,details,linkedId,stage:'review',evidence:'PJ',...fields},201)
const approve=file=>request(manager,'PATCH','caseFiles/'+file.id,{stage:'approved',expectedRevision:file.revision})
const reload=id=>request(admin,'GET','caseFiles/'+id)
async function linkedReceipt(){
  await connect()
  const before=await request(admin,'GET','state')
  const payment=before.payments.find(p=>p.snapshot?.tenant?.id)
  const tenant=payment.snapshot.tenant
  const duplicate=await request(admin,'POST','contacts',{name:'Nouvelle fiche '+tenant.name,role:'Prospect',phone:'0701234501'},201)
  const pending=await submit('identityUnion',{secondary:tenant.id,proof:'Original',consent:'Oui'},duplicate.id)
  const union=await approve(pending)
  return {union,payment,duplicate,tenant}
}
const date=()=>new Date(Date.now()).toISOString().slice(0,10)
const task=(assignee='admin')=>submit('clientProfile',{purpose:'Visite d’achat',identity:'Non demandée',mobile:'0700123456'},1,
 {assignee,reviewSector:'Grand-Lahou',note:'Confidentiel'})
test('EX007 EX015 · deux agences, lecture limitée, refus du tiers, du changement et de la lecture après expiration ou révocation',async()=>{
  await connect()
  const agency=await request(admin,'POST','admin/agencies',{name:'Antenne de test'})
  const login='lecture.terrain',password='LectureAgence!2026'
  const {code,user}=await request(admin,'POST','admin/users',{role:'agent',agencyId:agency.id,login,name:'Équipe terrain',password})
  const sign=()=>request('','POST','auth/login',{login,password,code})
  const reader=await sign()
  const open=await task()
  const data={task:open.id,holder:'admin',agency:agency.id,recipient:user.id,substitute:login,start:date(),end:date()}
  const grant=await submit('taskDelegation',data)
  const url='delegated-task/1/'+grant.id
  await request(reader,'GET',url,null,404)
  const approved=await approve(grant)
  assert.deepEqual(await request(reader,'GET',url),{task:open.id,stage:'review',nextDate:null,end:data.end})
  await request(reader,'PATCH',url,{note:'impossible'},405)
  await request(manager,'GET',url,null,404)
  assert.equal((await reload(open.id)).note,'Confidentiel')
  const now=Date.now
  try{
    Date.now=()=>now()+86400000
    await request(await sign(),'GET',url,null,404)
  }finally{Date.now=now}
  admin=await request('','POST','auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
  manager=await request('','POST','auth/login',{login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})
  const renewed=await sign()
  assert.equal((await request(renewed,'GET',url)).task,open.id)
  await request(admin,'PATCH','caseFiles/'+grant.id,{stage:'archived',closure:'Révocation',expectedRevision:approved.revision})
  await request(renewed,'GET',url,null,404)
})
test('EX013 EX014 · deux transferts exécutés avec comptes réels, un seul commercial d’origine et commissions immuables',async()=>{
  await connect()
  const row=await task()
  const d={portfolio:'PT-560',sector:'Grand-Lahou',team:'Ouest',original:'admin',earned:156000,taskIds:String(row.id)}
  for(const [from,to,day] of [['admin','review.manager','2025-01-02'],['review.manager','agence','2025-01-03']]){
    await approve(await submit('sectorTeam',{member:to,team:d.team,sector:d.sector,date:'2025-01-01'}))
    const grant=await approve(await submit('portfolioTransfer',{...d,from,to,date:day}))
    const result=await request(manager,'POST','case-executions/'+grant.id,{confirmation:String(grant.id),expectedRevision:grant.revision})
    assert.equal(result.execution.result.originAgent,'admin')
    assert.equal(result.execution.result.earned,156000)
    assert.equal((await reload(row.id)).assignee,to)
  }
  const last=await reload(row.id)
  assert.deepEqual(last.history.filter(e=>e.transferId).map(e=>e.to),['review.manager','agence'])
})
test('EX034 EX035 · fusion puis dissociation visées, reçu et prêt d’original retrouvés sur la bonne identité',async()=>{
  await connect()
  const before=await request(admin,'GET','state')
  const tenantId=before.payments.find(p=>p.snapshot?.tenant?.id).snapshot.tenant.id
  const item=await approve(await submit('originalVault',{reference:'R560',locker:'A',received:date(),kind:'Plan',condition:'Bon état'},tenantId))
  const loan=await approve(await submit('originalLoan',{reference:'R560',holder:'Notaire',out:date(),due:date()},tenantId))
  const {payment,duplicate,tenant,union}=await linkedReceipt()
  async function checkLinks(expected){
    const state=await request(admin,'GET','state')
    assert.equal(match.search(match.dossiers(state,date()),payment.receipt)[0].id,expected)
    assert.deepEqual(state.payments.find(p=>p.id===payment.id),payment)
    for(const id of [item.id,loan.id])assert.equal(state.caseFiles.find(r=>r.id===id).linkedId,tenant.id)
  }
  await checkLinks(duplicate.id)
  const split=await submit('identitySplit',{unionId:union.id,reason:'Fiches distinctes'},duplicate.id)
  await checkLinks(duplicate.id)
  await approve(split)
  await checkLinks(tenant.id)
})
