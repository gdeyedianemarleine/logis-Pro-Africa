import test from 'node:test'
import assert from 'node:assert/strict'
import {guard,automate} from './automation-finance.mjs'
import {enforceActivities} from './business-automation.mjs'

const first='2026-01-01',middle='2026-01-02',last='2026-01-03'
function statement(id,date,held,archived=false){
  return {id,originEx:'EX429',caseType:'principalFunds',linkedId:4,stage:archived?'archived':'approved',approvedBy:'Direction',
    details:{date},application:{at:date+'T08:00:00Z',automation:{réserve:held}}}
}
function agency(...caseFiles){
  const payments=[first,last].map((date,i)=>({id:i+1,date,amount:i?60000:100000,
    snapshot:{owner:{id:4},mandate:{commission:0}}}))
  const state={caseFiles,payments,expenses:[],payouts:[],
    reconciliations:payments.map(({id,date,amount})=>({paymentId:id,date,amount}))}
  return {state,today:last,list:k=>state[k],snapshot:()=>state,check(ok,msg,status){
    if(!ok)throw Object.assign(new Error(msg),{status})
  }}
}
function payout(ctx,date,amount){
  enforceActivities('payouts',{ownerId:4,paymentId:1,date,amount},null,ctx)
}

test('EX429 · une dépense entre deux pointages entame la réserve même après archivage du relevé',()=>{
  const ctx=agency(statement(1,first,20000,true))
  ctx.state.expenses.push({date:middle,ownerId:4,imputer:'Propriétaire',amount:40000},
    {date:middle,ownerId:4,imputer:'Propriétaire',amount:10000,stage:'draft'},
    {date:first,ownerId:5,imputer:'Propriétaire',amount:50000})
  assert.throws(()=>payout(ctx,first,40001),{status:409,message:/2026-01-02 .*20000 FCFA/})
  payout(ctx,first,40000)
  payout(ctx,last,100000)
})

test('EX430 · la reprise n’efface pas la réserve des jours précédents',()=>{
  const ctx=agency(statement(1,first,20000),statement(2,last,0))
  ctx.state.payouts.push({ownerId:4,date:middle,amount:30000})
  assert.throws(()=>payout(ctx,first,50001),/2026-01-02/)
  payout(ctx,first,50000)
  payout(ctx,last,100000)
})

test('EX430 · reprise sur le solde le plus récent et nouveau contrôle à l’application',()=>{
  const ctx=agency(statement(1,first,20000,true),statement(2,middle,18000))
  const file={id:3,caseType:'principalFunds',stage:'review',linkedId:4,details:{date:last,held:18000}}
  guard('caseFiles',file,null,ctx)
  assert.throws(()=>guard('caseFiles',{...file,details:{date:first,held:18000}},null,ctx),/plus récent/)
  ctx.state.caseFiles.push(statement(4,middle,12000))
  assert.throws(()=>automate({...file,stage:'approved'},ctx,{values:{}}),/Reprendre 12000 FCFA/)
})

test('EX439 · mois clos protégé dans les deux sens, réouverture après archivage de la clôture',()=>{
  const lock={caseType:'monthLock',stage:'approved',details:{date:first},application:{automation:{}}}
  const ctx=agency(lock)
  const open={date:'2026-02-05'},closed={date:last}
  for(const [row,old] of [[null,closed],[open,closed],[closed,open]]){
    assert.throws(()=>guard('expenses',row,old,ctx),{status:409,message:/Mois clôturé/})
  }
  guard('expenses',null,open,ctx)
  lock.stage='archived'
  guard('expenses',null,closed,ctx)
})
