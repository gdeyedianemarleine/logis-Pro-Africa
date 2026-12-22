import test from 'node:test'
import assert from 'node:assert/strict'
import {buildAccountingReport,validateExpense} from './accounting.mjs'
import {validateFinance,confirmedOwnerBalances} from './finance.mjs'

const property={id:20,name:'Villa',ownerId:2,ownerHistory:[{effective:'2024-02-12',from:1,to:2}]}
const lease={id:10,propertyId:20,tenantId:3,start:'2024-01-01',end:'2024-03-10',dueDay:20,rent:100000}
const payment={id:5,amount:40000,month:'2024-01',date:'2024-01-21',method:'Chèque',leaseId:10,
  snapshot:{owner:{id:1},mandate:{commission:10}}}
const source={contacts:[{id:1,name:'Ancien',role:'Propriétaire'},{id:2,name:'Nouveau',role:'Propriétaire'},{id:3,name:'Client'}],
  properties:[property],leases:[lease],payments:[payment],reconciliations:[],payouts:[],expenses:[],caseFiles:[]}
const report=(state,to)=>buildAccountingReport(state,{from:'2024-01-01',to,today:'2024-04-30'})
const check=(ok,message)=>{if(!ok)throw Error(message)}
const store=s=>({check,get:(k,id)=>s[k].find(r=>r.id===id),list:k=>s[k],actor:'Direction'})

test('Arrêté · un rejet et un versement tardifs ne réécrivent pas la balance âgée antérieure',()=>{
  const state=structuredClone(source)
  state.caseFiles.push({caseType:'checkDeposit',linkedId:5,stage:'approved',details:{result:'Rejeté',date:'2024-02-02'}})
  state.payments.push({...payment,id:6,date:'2024-03-01',amount:100000,method:'Espèces'})
  const january=report(state,'2024-01-31')
  assert.equal(january.agedReceivables.asOf,'2024-01-31')
  assert.equal(january.kpis.totalReceivables,60000)
  assert.equal(january.agedReceivables.rows[0].maxDaysLate,11)
  assert.equal(report(state,'2024-02-02').kpis.totalReceivables,100000)
  assert.equal(report(state,'2024-03-01').kpis.totalReceivables,100000)
  assert.equal(report(state,'2024-12-31').agedReceivables.asOf,'2024-04-30')
})

test('Mutation · séparer les créances de chaque bailleur et borner la dernière échéance au terme du bail',()=>{
  const rows=report(source,'2024-03-11').agedReceivables.rows
  assert.deepEqual(rows.map(r=>[r.ownerName,r.total,r.unpaidMonths]),[['Ancien',60000,1],['Nouveau',200000,2]])
  assert.equal(rows[1].b0_30,200000)
  assert.equal(report(source,'2024-03-10').kpis.totalReceivables,160000)
})

test('Dépense · retenir le bailleur à la date du règlement et identifier le locataire débité',()=>{
  const state=structuredClone(source)
  const expense={date:'2024-02-11',category:'Autre',vendor:'Artisan',method:'Espèces',imputer:'Propriétaire',amount:5000,reference:'D1',leaseId:10}
  validateExpense(expense,store(state))
  assert.equal(expense.ownerId,1)
  const next={...expense,date:'2024-02-12',amount:8000,reference:'D2'}
  validateExpense(next,store(state))
  assert.equal(next.ownerId,2)
  state.expenses.push(expense,next)
  assert.deepEqual(report(state,'2024-02-28').ownerBalances.map(r=>[r.ownerId,r.ownerExpenses,r.confirmedBalance]),[[1,5000,-5000],[2,8000,-8000]])
  assert.throws(()=>validateExpense({...expense,leaseId:null,reference:'D3',imputer:'Locataire'},store(state)),/bail/)
})

test('Rapprochements incomplets · empêcher qu’un second reçu couvre le reversement d’une pièce incohérente',()=>{
  const proof={id:4,paymentId:5,date:payment.date,amount:40000,method:'Chèque',ownerId:1}
  for(const patch of [{amount:39999},{ownerId:2},{method:'Espèces'},{date:'2024-01-01'}]){
    const state={...source,payments:[payment,{...payment,id:6}],reconciliations:[{...proof,...patch},{...proof,id:7,paymentId:6}]}
    assert.equal(confirmedOwnerBalances(state,'2024-02-20').get(1),36000)
    const payout={paymentId:5,date:'2024-02-20',amount:1000,reference:'RV',method:'Virement'}
    assert.throws(()=>validateFinance('payouts',payout,store(state)),/rapprochement ne correspond/)
    validateFinance('payouts',{...payout,paymentId:6},store(state))
  }
})

import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
function documents(state){
  let html
  const window={
    open:()=>({document:{open(){},write(content){html=content},close(){}}}),
    agencyDocument:title=>({title,color:'#123456',header:'',footer:''}),
    identityReference:c=>c.idNumber
  }
  const context={window,state,sessionUser:{name:'Test'},document:{getElementById:()=>true},
    canFinance:()=>true,canDelete:()=>false,today:()=>'2024-03-01',fmtDate:String,fmtMonth:String,
    money:String,accord:(n,t)=>n+' '+t,esc:String,icon:()=>'',closeModal(){},modal(title,body){
      html=body
      return {querySelectorAll:()=>[],querySelector:()=>({})}
    }}
  for(const file of ['logis-reports','loyers'])runInNewContext(readFileSync(new URL('./public/'+file+'.js',import.meta.url),'utf8'),context)
  return {
    voucher(id){window.printPayoutVoucher('owner:'+id,'2024-02');return html},
    receipt(id){window.showReceipt(id);return html}
  }
}
test('Bordereau · dépenses distinctes après mutation, rapprochement requis et versement ultérieur inclus',()=>{
  const p={...payment,date:'2024-02-01',receipt:'RECU-ANCIEN'}
  const q={...p,id:6,date:'2024-02-20',receipt:'RECU-NOUVEAU',snapshot:{owner:{id:2},mandate:{commission:10}}}
  const expense={propertyId:20,date:'2024-02-02',ownerId:1,amount:1000,imputer:'Propriétaire'}
  const docs=documents({...source,payments:[p,q],expenses:[expense],
    reconciliations:[{paymentId:5,date:p.date,amount:p.amount}],
    payouts:[{id:1,paymentId:5,amount:20000,date:'2024-03-01',reference:'VERSEMENT-ANCIEN'}]})
  const former=docs.voucher(1),current=docs.voucher(2)
  assert.match(former,/Reste à reverser sur ces encaissements rapprochés · 15000/)
  assert.match(former,/VERSEMENT-ANCIEN/)
  assert.doesNotMatch(former,/RECU-NOUVEAU/)
  assert.doesNotMatch(current,/VERSEMENT-ANCIEN|RECU-ANCIEN|Dépenses imputées/)
  assert.match(current,/Reste à reverser sur ces encaissements rapprochés · 0/)
  assert.match(current,/Net exclu faute de rapprochement ou de mandat exploitable · 36000/)
})
test('Duplicata ancien · préserver les montants à émission et les coordonnées du titulaire initial',()=>{
  const p={...payment,snapshot:{owner:{id:1,name:'Ancien'},lease:{...lease,deposit:175000,advance:95000},tenant:{id:3,name:'Client'},property:{id:20,name:'Villa'}}}
  const q={...p,id:6,amount:60000,date:'2024-01-20'}
  const contacts=source.contacts.map(c=>({...c,phone:'Téléphone ultérieur',idNumber:'IDENTITÉ ULTÉRIEURE'}))
  const docs=documents({...source,contacts,payments:[q,p]})
  const first=docs.receipt(5)
  assert.match(first,/PAIEMENT PARTIEL/)
  assert.match(first,/lp-paper-amount-num">40000</)
  assert.doesNotMatch(first,/caution|avance|solde restant|versements antérieurs|60000|100000|175000|95000/i)
  assert.doesNotMatch(first,/PAYÉ INTÉGRALEMENT|Téléphone ultérieur|IDENTITÉ ULTÉRIEURE/)
  const last=docs.receipt(6)
  assert.match(last,/PAYÉ INTÉGRALEMENT/)
  assert.match(last,/lp-paper-amount-num">60000</)
  assert.doesNotMatch(last,/caution|avance|40000|100000|175000|95000/i)
})
