import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildAccountingReport} from './accounting.mjs'
import {automate,guard} from './automation-finance.mjs'

globalThis.logisCases=[]
await import('./public/cases-sales.js')

const period={from:'2025-01-01',to:'2025-04-30',today:'2025-04-30'}
const lease={id:8,tenantId:2,propertyId:1,start:period.from,end:period.to,rent:120000,dueDay:5}
const term=(month,details,stage='approved')=>({caseType:'leaseTermCheck',stage,linkedId:8,
  details:{period:'2025-'+month+'-01',basis:'30 jours',occupied:30,waived:'Non',prepaid:0,...details}})
test('EX366–369 · le solde comptable suit le loyer net visé, la franchise et les avances',()=>{
  const state={leases:[lease],caseFiles:[
    term('01',{prepaid:120000}),
    {...term('02',{waived:'Oui',charges:8000},'archived'),approvedBy:'Responsable'},
    term('03',{occupied:15}),
    term('04',{waived:'Oui'},'review')],
    payments:[{leaseId:8,amount:40000,date:'2025-03-14',month:'2025-03',method:'Virement'}]}
  const original=structuredClone(state)
  const r=buildAccountingReport(state,period)
  assert.deepEqual(r.agedReceivables.totals,{b0_30:120000,b31_60:20000,b60plus:0,total:140000})
  assert.equal(r.agedReceivables.rows[0].oldestDue,'2025-03-05')
  assert.equal(r.agedReceivables.rows[0].unpaidMonths,2)
  assert.equal(buildAccountingReport(state,{...period,to:'2025-03-13'}).kpis.totalReceivables,60000)
  assert.deepEqual(state,original)
})

const first='2025-01-02',second='2025-02-07',third='2025-03-14'
const net=(r,account)=>r.entries.filter(e=>e.account===account).reduce((s,e)=>s+e.credit-e.debit,0)
test('EX379, EX380, EX421 · décompte partiel sans flux, extinction de la dette après restitution',()=>{
  const state={leases:[lease],deposits:[{leaseId:8,amount:500000,date:first,method:'Virement'}],
    settlements:[{id:15,leaseId:8,date:second,retained:30000,refund:470000,reference:'Sortie 15'}],
    returns:[{leaseId:8,amount:470000,type:'Restitution',date:third,method:'Virement'}]}
  const feb=buildAccountingReport(state,{...period,from:'2025-02-01',to:'2025-02-28'})
  assert.equal(net(feb,'165100'),-30000)
  assert.equal(net(feb,'467200'),30000)
  assert.equal(feb.kpis.treasuryNet,0)
  assert.ok(feb.entries.every(e=>e.date===second&&e.piece==='Sortie 15'))
  const full=buildAccountingReport(state,period)
  assert.equal(net(full,'165100'),0)
  assert.equal(net(full,'467200'),30000)
  assert.equal(full.kpis.treasuryNet,30000)
  assert.equal(full.kpis.netResult,0)
  assert.equal(full.trialBalance.totals.debit,full.trialBalance.totals.credit)
})

test('EX421, EX423 · le complément pour réparation reste distinct du revenu agence',()=>{
  const state={leases:[lease],deposits:[{leaseId:8,amount:50000,date:first,method:'Espèces'}],
    settlements:[{leaseId:8,date:second,amount:78000,retained:50000,extra:28000}],
    returns:[{leaseId:8,date:third,amount:28000,method:'Espèces',type:'Complément'}]}
  const r=buildAccountingReport(state,period)
  assert.equal(r.incomeStatement.totalRevenues,0)
  assert.equal(net(r,'165100'),0)
  assert.equal(net(r,'467200'),78000)
  assert.equal(r.kpis.treasuryNet,78000)
  assert.equal(r.trialBalance.totals.debit,r.trialBalance.totals.credit)
})

const lot={id:5,clientId:88,price:10000000,status:'Vendu',developmentId:10,number:'A'}
const lots=[lot,{...lot,id:6,price:2000000,number:'B'},{...lot,id:7,status:'Réservé'},{...lot,id:8,developmentId:14}]
const record=(id,caseType,details,linkedId=5)=>({id,caseType,stage:'approved',linkedId,details})
const terms={reference:'Base',price:10000000,deposit:2000000,fees:30000,count:4,
  period:'Mensuel',first:'2025-01-01',monthEnd:'Non',paid:2000000}
const report=caseFiles=>automate(record(60,'programMargin',{cost:8000000,remaining:14000000},10),
  {today:'2025-02-15',state:{lots,caseFiles},check:assert.ok},{values:{}}).entries

test('EX341, EX347–350, EX356, EX358–360, EX440 · reçus multi-lots distincts du capital, échéancier remplacé et remise héritée',()=>{
  const files=[record(1,'salePlan',terms),record(2,'salePlan',{...terms,reference:'Avenant',compare:'Base'}),
    record(3,'saleDiscount',{plan:1,amount:200000}),
    record(4,'planAmendment',{initial:1,target:2}),
    record(5,'saleAllocation',{buyer:88,received:5500000,amount:4000000,split:'6:1000000,8:400000'}),
    record(6,'saleAllocation',{buyer:88,received:250000,amount:250000},7),
    {...record(7,'saleAllocation',{buyer:88,amount:10000,received:10000}),stage:'review'},
    record(8,'saleAllocation',{buyer:99,amount:90000,received:90000})]
  const before=structuredClone(files)
  const lines=report(files)
  assert.equal(lines.length,4)
  const [a,b,cost,stock]=lines
  assert.equal(a.plan,'Avenant')
  assert.equal(a.capitalVerséAvecAcompte,4000000)
  assert.equal(a.reçusImputés,4000000)
  assert.equal(a.écartCapitalEtReçus,0)
  assert.equal(a.autreAcquéreurÀVérifier,90000)
  assert.equal(a.fraisHorsCapital,30000)
  assert.equal(a.capitalRestant,5800000)
  assert.equal(a.exigible,1800000)
  assert.equal(b.reçusImputés,1000000)
  assert.equal(b.capitalRestant,undefined)
  assert.equal(cost.marge,4000000)
  assert.equal(stock.value,14000000)
  assert.deepEqual(files,before)
})

test('EX440 · une simulation, un excédent et deux plans concurrents ne gonflent pas les ventes',()=>{
  const plan=record(1,'salePlan',{...terms,price:9500000,paid:8100000,early:300000})
  const [a]=report([plan,record(2,'salePlan',{...terms,compare:'Base'})])
  assert.equal(a.écartPrix,500000)
  assert.equal(a.capitalVerséAvecAcompte,9500000)
  assert.equal(a.capitalRestant,0)
  assert.equal(a.créditHorsCapital,600000)
  assert.equal(a.value,10000000)
  const [ambiguous]=report([plan,record(2,'salePlan',{...terms,reference:'Autre'})])
  assert.match(ambiguous.plan,/Plusieurs/)
  assert.equal(ambiguous.capitalRestant,undefined)
})

test('EX439 · la clôture inventorie la retenue sans anticiper le complément encaissé le mois suivant',()=>{
  const file=record(10,'monthLock',{date:second})
  const state={caseFiles:[file],settlements:[{id:1,amount:78000,retained:50000,extra:28000,date:second}],
    returns:[{date:third,type:'Complément',amount:28000}]}
  const ctx={state,check:assert.ok}
  file.application={automation:automate(file,ctx,{values:{}})}
  const amount=kind=>file.application.automation.entries.find(e=>e.registre===kind).value
  assert.equal(amount('settlements'),50000)
  assert.equal(amount('returns'),0)
  assert.throws(()=>guard('settlements',{date:second,amount:1000},null,ctx),/Mois clôturé/)
  guard('settlements',{date:third,amount:1000},null,ctx)
})
