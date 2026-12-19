import assert from 'node:assert/strict'
import test from 'node:test'
import {application} from './server.mjs'
import {createServer} from 'node:http'
import {buildAccountingReport} from './accounting.mjs'
import {confirmedOwnerBalances} from './finance.mjs'

async function agency(t){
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
  const add=async(kind,data,key)=>(await admin(kind,data,'POST',201,key)).value
  const submit=async(caseType,linkedId,details,status=201)=>(await admin('caseFiles',{caseType,linkedId,details,evidence:'CH8 · pièces fictives',stage:'review'},'POST',status)).value
  const visa=async(file,who=manager,status=200)=>(await who('caseFiles/'+file.id,{stage:'approved',expectedRevision:file.revision},'PATCH',status)).value
  const fixture=async(rent,deposit,advance)=>{
    const owner=await add('contacts',{name:'Mandant Chapitre huit',phone:'0192470102',role:'Propriétaire'})
    const tenant=await add('contacts',{name:'Locataire Chapitre huit',phone:'0192470103',role:'Locataire'})
    await add('mandates',{ownerId:owner.id,commission:8,start:'2000-01-01',end:'2001-12-31'})
    const property=await add('properties',{name:'Villa des jardins',type:'Villa',city:'Abidjan',address:'Cocody',rooms:2,ownerId:owner.id,rent})
    const lease=await add('leases',{propertyId:property.id,tenantId:tenant.id,rent,deposit,advance,dueDay:5,start:'2001-01-01',end:'2001-03-31'})
    const bill=await add('deposits',{leaseId:lease.id,date,amount:deposit,method,reference:'CA-CH8',agent:'Direction'})
    return {owner,lease,property,bill}
  }
  const report=async()=>{
    const r=await get('accounting?from=2001-01-01&to=2001-03-31')
    assert.equal(r.trialBalance.totals.debit,r.trialBalance.totals.credit)
    return r
  }
  return {admin,add,get,submit,visa,fixture,report}
}

const date='2001-01-01', method='Virement'
const metric=(file,key)=>Number(file.metrics[key].replace(/[^0-9-]/g,''))
const netCredit=(report,account)=>report.entries.filter(e=>e.account===account).reduce((s,e)=>s+e.credit-e.debit,0)

test('EX421, EX423, EX426, EX428, EX431, EX432, EX435, EX437, EX438 · indivision du chapitre 8 et journal après deux reversements',async t=>{
  const {admin,add,get,submit,visa,fixture,report}=await agency(t)
  const {owner,lease,property,bill}=await fixture(300000,100000,0)
  const p=await add('payments',{leaseId:lease.id,date,month:'2001-01',amount:300000,method,reference:'L-CH8',agent:'Direction'},'loyer-ch8')
  await add('reconciliations',{paymentId:p.id,date,amount:p.amount,reference:'PB-CH8'})
  await add('expenses',{date,amount:36000,method,category:'Autre',vendor:'Travaux',imputer:'Propriétaire',propertyId:property.id,reference:'TVX-8',agent:'Direction'})
  const d={start:date,date,opening:0,authorized:'Non',requested:240000,verified:'Oui',shares:'60,40'}
  const control=(patch={},status)=>submit('principalFunds',owner.id,{...d,...patch},status)
  assert.match((await control({requested:240001},422)).error,/disponible/)
  assert.match((await control({expense:35000,authorized:'Oui'},422)).error,/journal/)
  assert.equal(metric(await control({expense:36000,authorized:'Oui'}),'Disponible'),240000)
  const review=await control()
  await visa(review,admin,403)
  const approved=await visa(review)
  for(const [field,amount] of Object.entries({'Encaissements rapprochés':300000,'Honoraires agence':24000,'Dépenses retenues':36000,'Disponible':240000,'Titulaire 1':144000,'Titulaire 2':96000,'Total réparti':240000,'Après projet de reversement':0})){
    assert.equal(metric(approved,field),amount,field)
  }
  const before=await report()
  assert.equal(before.ownerBalances.find(o=>o.ownerId===owner.id).confirmedBalance,240000)
  assert.equal(netCredit(before,'467100'),240000)
  const pay=(n,amount)=>({paymentId:p.id,method,date,reference:'RV-CH8-'+n,amount})
  await admin('payouts',pay(0,240001),'POST',409)
  for(const n of [1,2]){
    const payment=pay(n,metric(approved,'Titulaire '+n))
    const posted=await add('payouts',payment,'rv8-'+n)
    assert.equal((await admin('payouts',payment,'POST',200,'rv8-'+n)).value.id,posted.id)
  }
  await admin('payouts',pay(3,1),'POST',409)
  const after=await report()
  assert.equal(netCredit(after,'467100'),0)
  assert.equal(netCredit(after,'165100'),100000)
  assert.equal(netCredit(after,'706100'),24000)
  assert.equal(after.kpis.netResult,24000)
  assert.equal(after.ownerBalances.find(o=>o.ownerId===owner.id).confirmedBalance,0)
  const state=await get('state')
  assert.deepEqual(state.deposits.find(d=>d.id===bill.id),bill)
  assert.equal(state.payouts.filter(po=>po.paymentId===p.id).length,2)
  assert.deepEqual(state.caseFiles.find(f=>f.id===approved.id).metrics,approved.metrics)
  const final=await control({requested:0,shares:undefined})
  assert.equal(metric(final,'Disponible'),0)
  assert.equal(metric(final,'Déjà reversé'),240000)
})

test('EX361–364, EX366, EX369, EX415 · deux mois prépayés sur reçus, deux mois de dépôt et troisième loyer exigible',async t=>{
  const {admin,add,get,submit,visa,fixture,report}=await agency(t)
  const {lease}=await fixture(120000,240000,240000)
  const entry=(patch={},status)=>submit('leaseEntryPolicy',lease.id,{version:'Profil fictif 1',profile:'Habitation plafonnée',advance:240000,deposit:240000,...patch},status)
  assert.match((await entry({advance:360000},422)).error,/avance/)
  assert.match((await entry({deposit:360000},422)).error,/dépôt/)
  assert.match((await entry({profile:'Professionnel'},422)).error,/destination/)
  const policy=await visa(await entry())
  assert.equal(metric(policy,'Avance et dépôt'),480000)
  assert.equal(metric(policy,'Dépôt encaissé'),240000)
  assert.equal(metric(policy,'Reste à encaisser sur le dépôt'),0)
  assert.match((await entry({version:'Profil fictif 2'},422)).error,/version/)
  const body={leaseId:lease.id,date,method,reference:'AV-8',amount:240000,allocations:['2001-01','2001-02'].map(month=>({month,applied:120000}))}
  for(const channel of ['Wave','Orange Money','MTN Money','Moov Money','Paystack'])await admin('payments/fifo',{...body,method:channel},'POST',422,'av8')
  const result=await add('payments/fifo',body,'av8')
  assert.deepEqual((await admin('payments/fifo',body,'POST',200,'av8')).value,result)
  const [a,b]=result.payments
  assert.notEqual(a.receipt,b.receipt)
  assert.deepEqual(result.payments.map(p=>p.snapshot.balance),[0,0])
  const term=(n,patch={},status)=>submit('leaseTermCheck',lease.id,{period:'2001-0'+n+'-01',basis:'30 jours',occupied:30,charges:0,waived:'Non',prepaid:0,...patch},status)
  assert.match((await term(1,{prepaid:120000},422)).error,/hors reçus/)
  assert.match((await term(1,{advanceReceipts:b.receipt},422)).error,/unique/)
  assert.match((await term(1,{advanceReceipts:a.receipt+','+a.receipt},422)).error,/unique/)
  for(const [n,p] of [[1,a],[2,b]]){
    const file=await visa(await term(n,{advanceReceipts:p.receipt}))
    assert.equal(metric(file,'Dont reçus d’avance'),120000)
    assert.equal(metric(file,'Avance contractuelle non affectée'),(2-n)*120000)
    assert.equal(metric(file,'Solde à appeler'),0)
    assert.equal(metric(file,'Excédent'),0)
  }
  assert.match((await term(3,{prepaid:1},422)).error,/Avance/)
  assert.equal(metric(await visa(await term(3)),'Solde à appeler'),120000)
  const calls=async()=>(await get('state')).rentCalls.filter(r=>r.leaseId===lease.id)
  const initial=await calls()
  assert.deepEqual(initial,await calls())
  assert.deepEqual(initial.map(c=>c.month).sort(),['2001-01','2001-02','2001-03'])
  assert.ok(initial.every(c=>!c.stale&&c.amount===120000))
  const books=await report()
  assert.equal(netCredit(books,'165100'),240000)
  assert.equal(books.kpis.totalCollected,240000)
  assert.equal(books.kpis.totalCommissions,19200)
})

test('EX401, EX402, EX418 · billetage rapproché du guichet clôturé et écart de −5 000',async t=>{
  const {admin,add,get,submit,visa,fixture}=await agency(t)
  const {lease}=await fixture(120000,0,0)
  const open={date,openingBalance:5000,status:'Ouverte',desk:'Guichet 8'}
  const desk=await add('cashboxes',open)
  await admin('cashboxes',{...open,desk:'guichet   8'},'POST',409)
  await add('payments',{leaseId:lease.id,date,month:'2001-01',amount:30000,method:'Espèces',agent:'Direction'},'esp8')
  const closed=(await admin('cashboxes/'+desk.id,{...open,countedBalance:30000,status:'Clôturée'},'PUT',200)).value
  assert.equal(closed.theoreticalBalance,35000)
  assert.equal(closed.variance,-5000)
  const id=(await get('state')).agency[0].id
  const count=(patch={},status)=>submit('cashCount',id,{date,desk:'Guichet   8',expected:35000,units10000:3,reason:'Écart à instruire',...patch},status)
  assert.match((await count({expected:30000},422)).error,/théorique/)
  assert.match((await count({units5000:1},422)).error,/billetage/)
  await visa(await count({reason:''}),undefined,422)
  const file=await visa(await count())
  assert.match(file.metrics['Source du solde'],/clôturée/)
  assert.equal(metric(file,'Espèces comptées'),closed.countedBalance)
  assert.equal(metric(file,'Écart de fermeture'),closed.variance)
})

const owner={id:1,role:'Propriétaire',name:'Mandant'}
const payment={id:22,date,month:'2001-01',leaseId:10,amount:300000,method:'Chèque',receipt:'RL-8',snapshot:{owner,mandate:{commission:8}}}
const proof={paymentId:22,amount:300000,date,ownerId:1,method:'Chèque'}
const account=(state,patch={})=>caseTools.review(caseTools.find('principalFunds'),{date,start:date,opening:0,requested:0,authorized:'Non',verified:'Oui',...patch},{state,record:owner,today:'2001-03-31',stage:'approved'})

test('EX406, EX410, EX422, EX428 · rapprochement au bon bailleur, facture en brouillon et homonyme',()=>{
  const expense={amount:36000,imputer:'Propriétaire',ownerId:1,method,date}
  const state={payments:[payment],reconciliations:[proof],contacts:[owner,{...owner,id:2}],expenses:[
    expense,{...expense,stage:'draft'},{...expense,status:'Brouillon'},{...expense,stage:'review'},{...expense,ownerId:2}
  ]}
  const evidence=(current,amount=300000)=>caseTools.review(caseTools.find('paymentEvidence'),
    {reference:'Capture 8',proof:'Capture client',amount},{state:current,record:payment,today:date,stage:'approved'})
  assert.equal(evidence({}).metrics.Contrôle,'En attente de rapprochement')
  assert.equal(evidence(state).metrics.Contrôle,'Déjà rapproché en caisse')
  assert.equal(evidence(state,299999).metrics.Contrôle,'Rapprochement manuel')
  assert.match(evidence(state,299999).errors.join(),/manuellement/)
  const report=buildAccountingReport(state,{from:date,to:date})
  const balances=report.ownerBalances
  assert.equal(balances.find(x=>x.ownerId===1).ownerExpenses,36000)
  assert.equal(balances.find(x=>x.ownerId===2).confirmedBalance,-36000)
  assert.equal(metric(account(state),'Disponible'),240000)
  assert.equal(balances.find(x=>x.ownerId===1).confirmedBalance,240000)
  for(const patch of [{ownerId:2},{amount:299999},{method:'Espèces'}]){
    const bad={...state,expenses:[],reconciliations:[{...proof,...patch}]}
    assert.equal(evidence(bad).metrics.Contrôle,'En attente de rapprochement')
    assert.equal(metric(account(bad),'Disponible'),0)
    assert.equal(confirmedOwnerBalances(bad,date).get(1)??0,0)
  }
})

test('EX413, EX419, EX438 · rejet archivé en février, solde de janvier conservé et net antérieur retiré une seule fois',()=>{
  const feb='2001-02-01'
  const rejection={id:37,caseType:'checkDeposit',linkedId:22,details:{result:'Rejeté',date:feb},stage:'archived',approvedBy:'Direction'}
  const state={payments:[payment],reconciliations:[proof],caseFiles:[rejection]}
  assert.equal(metric(account(state),'Disponible'),276000)
  const second=account(state,{opening:276000,start:feb,date:feb})
  assert.equal(metric(second,'Net antérieur annulé sur rejet'),276000)
  assert.equal(metric(second,'Disponible'),0)
  assert.equal(metric(account(state,{date:feb}),'Disponible'),0)
  assert.equal(confirmedOwnerBalances(state,feb).get(1),0)
  const journal=buildAccountingReport(state,{from:feb,to:feb})
  assert.equal(netCredit(journal,'467100'),-276000)
  assert.equal(netCredit(journal,'706100'),-24000)
})

test('EX367, EX368, EX445, EX446 · le contentieux tient compte du terme visé, du prorata et de la fin du bail',()=>{
  const record={id:10,rent:120000,start:date,end:'2001-01-15',dueDay:20}
  const state={caseFiles:[]}
  const run=(kind,d)=>caseTools.review(caseTools.find(kind),d,{state,record,today:'2001-03-31',stage:'approved'})
  for(const waived of ['Non','Oui']){
    state.caseFiles=[]
    const details={period:date,occupied:15,basis:'30 jours',waived,charges:8000,prepaid:0}
    const term=run('leaseTermCheck',details)
    assert.deepEqual(term.errors,[])
    assert.equal(metric(term,'Solde à appeler'),waived==='Oui'?8000:68000)
    state.caseFiles.push({caseType:'leaseTermCheck',linkedId:10,id:21,stage:'approved',details,metrics:term.metrics})
    const debt=run('disputedRent',{term:date,date:'2001-02-15',disputed:waived==='Oui'?0:10000})
    assert.deepEqual(debt.errors,[])
    assert.equal(debt.metrics.Échéance,record.end)
    assert.equal(debt.metrics.Ancienneté,waived==='Oui'?'Soldé':'31 à 60 jours')
    assert.equal(metric(debt,'Principal non contesté'),waived==='Oui'?0:50000)
  }
})
