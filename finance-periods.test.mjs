import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildAccountingReport} from './accounting.mjs'
import {confirmedOwnerBalances,validateFinance} from './finance.mjs'

const day=n=>'2024-01-0'+n
const payment={id:1,date:day(1),month:'2024-01',snapshot:{owner:{id:2},mandate:{commission:10}},amount:100000,method:'Chèque',receipt:'R1'}
const rejection={caseType:'checkDeposit',linkedId:1,stage:'approved',details:{result:'Rejeté',date:'2024-02-12',bankProof:'RR-8'}}
const jan={from:day(1),to:'2024-01-31'}
const feb={from:'2024-02-01',to:'2024-02-29'}

test('EX413 et EX419 • le journal conserve la remise et impute son rejet au mois du retour bancaire',()=>{
  const state={payments:[structuredClone(payment)],caseFiles:[structuredClone(rejection)]}
  const snapshot=structuredClone(state)
  const january=buildAccountingReport(state,jan)
  const february=buildAccountingReport(state,feb)
  const both=buildAccountingReport(state,{from:jan.from,to:feb.to})
  assert.equal(january.kpis.totalCollected,100000)
  assert.equal(february.kpis.totalCollected,-100000)
  assert.equal(february.treasury.totalRejected,100000)
  assert.equal(february.kpis.totalPayouts,0)
  assert.equal(february.ownerBalances[0].netAvailable,-90000)
  assert.equal(february.kpis.netResult,-10000)
  for(const key of ['totalCollected','treasuryNet','netResult','totalCommissions']){
    assert.equal(both.kpis[key],january.kpis[key]+february.kpis[key])
    assert.equal(both.kpis[key],0)
  }
  assert.equal(both.entries.length,6)
  for(const e of january.entries){
    const reverse=february.entries.find(r=>r.account===e.account)
    assert.equal(reverse.debit,e.credit)
    assert.equal(reverse.credit,e.debit)
    assert.equal(reverse.piece,'R1')
    assert.equal(reverse.date,'2024-02-12')
    assert.match(reverse.label,/Rejet de chèque/)
  }
  assert.equal(both.trialBalance.totals.debit,both.trialBalance.totals.credit)
  assert.deepEqual(state,snapshot)
  state.caseFiles[0].stage='review'
  assert.equal(buildAccountingReport(state,feb).entries.length,0)
  Object.assign(state.caseFiles[0],{stage:'archived',approvedBy:'Direction'})
  assert.deepEqual(buildAccountingReport(state,feb),february)
})

test('EX439 • la clôture bloque le rejet pour le mois du retour uniquement',async()=>{
  globalThis.logisCases=[]
  await import('./public/cases-finance.js')
  const def=globalThis.logisCases.find(r=>r.id==='checkDeposit')
  const evaluate=date=>def.evaluate(rejection.details,{record:payment,today:feb.to,id:14,state:{caseFiles:[
    {id:99,caseType:'monthLock',stage:'approved',details:{date}}
  ]}}).errors
  assert.deepEqual(evaluate(jan.to),[])
  assert.match(evaluate(feb.to).join(),/réouverture/)
})

test('EX432 • le reversement antidaté ne peut pas rendre le mandant débiteur entre deux encaissements',()=>{
  const state={payments:[payment,{...payment,id:2,date:day(5)}],
    reconciliations:[{id:1,paymentId:1,date:day(1),amount:100000},{id:2,paymentId:2,date:day(5),amount:100000}],
    expenses:[{date:day(3),imputer:'Propriétaire',ownerId:2,amount:70000}],payouts:[],caseFiles:[]}
  const store={get:()=>payment,list:k=>state[k],check:(ok,msg,status)=>{if(!ok)throw Object.assign(Error(msg),{status})}}
  const validate=(amount,date=day(2))=>validateFinance('payouts',{paymentId:1,date,method:'Virement',reference:'V4',amount},store)
  assert.deepEqual([2,3,5].map(i=>confirmedOwnerBalances(state,day(i)).get(2)),[90000,20000,110000])
  assert.throws(()=>validate(20001),e=>e.status===409&&/2024-01-03.*20000/.test(e.message))
  validate(20000)
  validate(90000,day(5))
  state.reconciliations[1].date=day(3)
  assert.throws(()=>validate(20001),/2024-01-03/)
  state.payments[1].date=day(3)
  validate(90000)
})
