import test from 'node:test'
import assert from 'node:assert/strict'
import './public/land-rules.js'
import './public/cases-core.js'
import './public/ex-catalog.js'
import './public/cases-agency.js'
import './public/cases-finance.js'
import './public/cases-sales.js'
import {apply} from './effects-offline.mjs'
import {automate,guard} from './automation-offline.mjs'

const today='2026-01-10'
const ctx=state=>({today,state,role:'manager',userId:2,get:(kind,id)=>state[kind].find(x=>x.id===id),
  check:(ok,message)=>{if(!ok)throw Error(message)}})
const file=(originEx,linkedId,details,id=100)=>({originEx,id,linkedId,details,stage:'approved',approvedBy:2,author:1,preparedBy:1,
  caseType:globalThis.logisExCatalog.find(x=>x.id===originEx).caseType})
function execute(f,state){
  const result=apply(f,ctx(state))
  const {entries}=automate(f,ctx(state),result)
  return {values:result.values,entries}
}
const money=s=>Number(s.replace(/\D/g,''))
function rental(){
  const lease={id:1,rent:100000,dueDay:5,start:'2026-01-01',end:'2026-02-28'}
  const jan={id:33,caseType:'leaseTermCheck',linkedId:1,stage:'archived',approvedBy:2,
    details:{period:'2026-01-01',prepaid:15000},metrics:{'Loyer proratisé':'60 000 FCFA'}}
  const feb={...jan,id:34,stage:'approved',details:{period:'2026-02-01',waived:'Oui'}}
  const paid={id:7,leaseId:1,month:'2026-01',date:'2026-01-06',method:'Espèces',amount:10000}
  return {leases:[lease],caseFiles:[jan,feb],payments:[paid],recoveries:[],
    reconciliations:[{paymentId:7,date:paid.date,amount:paid.amount}]}
}
test('EX496 et EX497 · prorata archivé, prépaiement, exonération et paiement unique',()=>{
  const state=rental()
  const jan=execute(file('EX496',0,{cutoff:today}),state)
  assert.equal(money(jan.values['Solde mensuel']),35000)
  assert.equal(jan.entries[0].Exigible,45000)
  assert.equal(jan.entries[0].Couvert,10000)
  const forecast=execute(file('EX497',0,{start:today}),state)
  assert.equal(money(forecast.values['Total attendu']),0)
  assert.equal(forecast.entries.reduce((s,e)=>s+e.Exigible,0),0)
  state.leases[0].dueDay=12
  const revised=execute(file('EX497',0,{start:today}),state)
  assert.equal(money(revised.values['Total attendu']),35000)
  assert.equal(revised.entries.reduce((s,e)=>s+e.value,0),35000)
})
test('EX445 · deux contestations sans lien bloquent la relance, une clôture la débloque',()=>{
  const state=rental()
  const f=file('EX445',1,{term:'2026-01-01',disputed:5000,scheduled:today})
  const active={automation:{entries:[]}}
  state.caseFiles.push({...f,application:active})
  assert.equal(execute(f,state).entries[0].value,30000)
  const other=file('EX446',1,{term:'2026-01-09',disputed:12000,date:today},101)
  other.application={...active}
  state.caseFiles.push(other)
  const suspended=execute(f,state)
  assert.equal(suspended.values['Décision'],'Suspendue')
  assert.equal(suspended.entries[0].value,0)
  assert.equal(suspended.entries[1].value,35000)
  const promise={...file('EX448',1,{term:today,amount:100},102),stage:'review'}
  assert.throws(()=>guard('caseFiles',promise,null,ctx(state)),/Plusieurs contestations/)
  other.application.closed={note:'Résolue'}
  assert.equal(execute(f,state).entries[0].value,30000)
  guard('caseFiles',promise,null,ctx(state))
})
test('EX493 · un lot en regroupement est exclu du stock et de sa valorisation',()=>{
  const lot={id:3,developmentId:1,status:'Disponible',area:250,price:2000000,usageType:'Commercialisable'}
  const grouped={originEx:'EX253',stage:'approved',caseType:'landGrouping',details:{},linkedId:1,
    application:{automation:{entries:[{lot:3}]}}}
  const state={caseFiles:[grouped],developments:[{id:1,regime:'Urbain',planVersion:'v1',visa:'Oui',reviewedBy:1,ownerId:4}],
    lots:[lot,{...lot,id:4}],mandates:[{ownerId:4,start:'2025-01-01',end:'2026-02-01',landRight:'Réservation et vente'}]}
  const f=file('EX493',1,{})
  const {values,entries}=execute(f,state)
  assert.equal(values['Lots mobilisables'],1)
  assert.equal(money(values['Valeur mobilisable']),2000000)
  assert.equal(entries.at(-1).value,1)
  assert.equal(entries.at(-1)['Valeur affichable en FCFA'],2000000)
  grouped.application.closed={note:'Fin'}
  assert.equal(execute(f,state).values['Lots mobilisables'],2)
})

test('Relance après promesse · même solde en revue, au visa et après règlement',()=>{
  const state=rental()
  const promise=file('EX448',1,{term:today,made:'2026-01-04',deadline:'2026-01-14',amount:30000,date:today},99)
  promise.application={automation:{entries:[]}}
  state.caseFiles.push(promise)
  const reminder=file('EX447',1,{term:today,scheduled:today})
  const check=expected=>{
    const next={...reminder,metrics:{},stage:'review'}
    guard('caseFiles',next,null,ctx(state))
    assert.equal(money(next.metrics['Montant à relancer']),expected)
    const {values,entries}=execute(reminder,state)
    assert.equal(money(values['Principal à relancer']),expected)
    assert.equal(entries[0].value,expected)
  }
  check(15000) // 45 000 exigibles, 10 000 reçus, 20 000 promis restant à régler
  reminder.details.scheduled='2026-01-15'
  check(35000)
  state.payments.push({...state.payments[0],id:8,amount:35000})
  state.reconciliations.push({paymentId:8,date:today,amount:35000})
  check(0)
})
