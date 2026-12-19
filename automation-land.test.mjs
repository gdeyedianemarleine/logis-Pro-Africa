import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-sales.js'
import './public/cases-land.js'
import './public/land-rules.js'
import {automate,blockedByLand,guard} from './automation-land.mjs'
import {automate as report} from './automation-offline.mjs'

function setup(originEx,caseType,details){
  const project={id:1,ownerId:9,regime:'Urbain',planVersion:'V1',visa:'Plan',reviewedBy:'Direction'}
  const lot={id:3,developmentId:1,status:'Disponible',area:500,price:5000000,number:'07',usageType:'Commercialisable'}
  const file={id:10,linkedId:3,stage:'approved',caseType,originEx,details,application:{automation:{entries:[]}}}
  const state={caseFiles:[file],lots:[lot],developments:[project],
    mandates:[{ownerId:9,landRight:'Réservation et vente',start:'2025-01-01',end:'2027-12-31'}]}
  const ctx={state,today:'2026-11-05',get:(k,id)=>state[k].find(v=>v.id===id),check:(ok,msg)=>assert.ok(ok,msg)}
  const offer=(price,decision='Acceptée')=>guard('caseFiles',{stage:'approved',caseType:'salesOffer',linkedId:3,details:{decision,price}},null,ctx)
  const reserve=()=>guard('lots',{...lot,status:'Réservé'},lot,ctx)
  return {ctx,lot,file,offer,reserve}
}

test('EX256–257 · prix de l’offre acceptée, prix ferme et date de grille',()=>{
  const {file,lot,offer,reserve}=setup('EX256','lotEligibility',{start:'2026-01-01',rate:10000,rateTo:'2026-11-05'})
  offer(lot.price)
  assert.throws(()=>offer(1),/Prix incompatible/)
  offer(1,'Refusée')
  file.originEx='EX257'
  file.details.rateTo='2026-11-04'
  assert.throws(reserve,/Grille tarifaire échue/)
  lot.status='Réservé'
  offer(lot.price)
  assert.throws(()=>offer(1),/réservation ferme/)
})

test('EX253 et EX493 · les deux sources restent hors du stock mobilisable jusqu’à clôture',()=>{
  const {file,lot,ctx,reserve}=setup('EX253','lotRework',{})
  ctx.state.lots.push({...lot,id:4,number:'08'},{...lot,id:5,number:'09'})
  file.application.automation.entries=[{lot:3},{lot:4}]
  const available=()=>report({originEx:'EX493',linkedId:1,details:{}},ctx).entries.find(x=>x.label==='Commercialisables').value
  assert.equal(available(),1)
  assert.throws(reserve,/Regroupement/)
  file.application.closed={note:'Projet annulé'}
  assert.equal(available(),3)
  reserve()
})

test('EX168 et EX180 · îlot inconnu et correction limitée au code justifié',()=>{
  for(const origin of ['EX168','EX180']){
    const {file,ctx,lot,reserve}=setup(origin,'urbanCheck',{lot:'07',block:'04',blocks:'03;04',created:'2026-10-01',queryDate:'2026-10-15',approval:'APP',adu:'ADU'})
    const record=automate(file,ctx)
    assert.equal(record.entries[1].référence,'Non renseigné')
    assert.equal(record.entries[1].value,'À vérifier')
    assert.equal(blockedByLand(lot,ctx),true)
    assert.throws(reserve,/Îlot manquant/)
    assert.throws(()=>guard('lots',{...lot,blockCode:'05'},lot,ctx),/Référence/)
    guard('lots',{...lot,blockCode:'04'},lot,ctx)
    lot.blockCode='04'
    assert.equal(blockedByLand(lot,ctx),false)
    reserve()
  }
})
