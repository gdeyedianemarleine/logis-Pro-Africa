import test from 'node:test'
import assert from 'node:assert/strict'
import './public/agency-analysis.js'
const {forecast,opportunities}=globalThis.agencyAnalysis
const date='2027-01-31'
const leases=[{id:1,rent:100,start:'2026-09-01',end:'2027-02-28'},{id:2,rent:400,start:'2027-03-01',end:'2027-03-31'}]
test('Prévision sans reconduction fictive, sans plancher et sans double compte des versements',()=>{
 const payments=[
 {leaseId:1,date:'2026-09-10',month:'2026-09',amount:100},
 {leaseId:1,date:'2026-12-05',month:'2026-10',amount:100},
 {leaseId:1,date:'2026-11-10',month:'2026-11',amount:80,rejectedAt:'2026-11-20'},
 {leaseId:1,date:'2027-01-12',month:'2027-02',amount:20}]
 const f=forecast({leases,payments},date)
 assert.equal(f.count,4)
 assert.equal(f.ratio,0.25)
 assert.deepEqual(f.months.map(r=>[r.month,r.expected,r.remaining]),[['2027-02',5,80],['2027-03',100,400],['2027-04',0,0]])
 assert.equal(forecast({leases},date).ratio,0)
 assert.equal(forecast({leases},'2026-11-01').ratio,null)
})
test('Apprentissage local par canal et type sans aucun identifiant personnel',()=>{
 const rows=Array.from({length:24},(_,i)=>({source:i<12?'Agence':'Appel',desiredType:'Studio',stage:i<12?'Converti':'Perdu'}))
 rows.push({source:'Appel',desiredType:'Studio',stage:'Contacté',name:'PRIVÉ'}, {source:'Agence',desiredType:'Studio',stage:'Nouveau'},{source:'Autre',desiredType:'Studio',stage:'Nouveau'})
 const model=opportunities(rows)
 assert.equal(model.trained,true)
 assert.deepEqual(model.groups.map(g=>g.score),[93,7,null])
 assert.doesNotMatch(JSON.stringify(model),/PRIVÉ/)
 assert.equal(opportunities(rows.slice(5)).trained,false)
 assert.equal(opportunities(rows.slice(12)).groups[0].score,null)
 assert.equal(opportunities([]).groups.length,0)
})
