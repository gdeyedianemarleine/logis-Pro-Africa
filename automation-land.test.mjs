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

test('EX254 · les numéros réservés restent utilisables par la division qui les a approuvés',()=>{
  const {file,ctx,lot}=setup('EX254','lotReferences',{change:'Projet de division'})
  file.application.automation.entries=[{label:'07 bis',parent:lot.id}]
  const proposed={...lot,id:45,number:'07 bis',area:250,price:0,freeze:'Technique'}
  assert.throws(()=>guard('lots',proposed,null,ctx),/Numéro réservé/)
  lot.status='Inactif'
  lot.divisionFileId=file.id+1
  assert.throws(()=>guard('lots',proposed,null,ctx),/Numéro réservé/)
  lot.divisionFileId=file.id
  guard('lots',proposed,null,ctx)
})

test('EX236–238 · V3 remplace V2 sans devoir aussi remplacer V1',()=>{
  const {file,ctx}=setup('EX236','landPlan',{phase:'T1',version:'V1',approval:'A1',end:'2025-01-31'})
  const next={...file,id:5,details:{phase:'t1',version:'V2',approval:'A2',end:'2025-02-28'}}
  const outside={...file,id:15,details:{phase:'T2',version:'Autre',approval:'B1',end:'2025-03-01'}}
  const row={id:16,stage:'review',caseType:'landPlan',linkedId:3,details:{
    phase:'T1',version:'V3',approval:'A3',start:'2025-04-01',previous:'V2'}}
  ctx.state.caseFiles.push(next,outside,{...outside,id:17,details:{...outside.details,phase:'T1'},stage:'draft'})
  const submit=()=>guard('caseFiles',row,null,ctx)
  submit()
  delete next.application
  row.stage='approved'
  submit()
  row.details.previous='V1'
  assert.throws(submit,/continuité/)
  row.details.previous='V2'
  row.details.approval='A1'
  assert.throws(submit,/Décision déjà rattachée/)
})

test('EX189–193, EX200 · la dernière version signée et visée détermine la disponibilité du bordereau',()=>{
  const {ctx,file}=setup('EX192','ruralInquiry',{request:'D1',signed:'Oui',version:1})
  const packet={id:22,stage:'review',caseType:'ruralPacket',linkedId:3,details:{request:'D1'}}
  const submit=()=>guard('caseFiles',packet,null,ctx)
  const complete={...file,id:8,details:{request:'d1',signed:'Oui',version:2,end:'2026-01-01',result:'Examiné'}}
  ctx.state.caseFiles.push({...complete,id:12,linkedId:4},{...complete,id:13,stage:'review'})
  assert.throws(submit,/fin de publicité/)
  ctx.state.caseFiles.push(complete)
  submit()
  delete complete.application
  packet.stage='approved'
  const later={...file,id:14,details:{request:'D1',signed:'Non',version:3}}
  ctx.state.caseFiles.push(later)
  submit()
  later.details.signed='Oui'
  assert.throws(submit,/fin de publicité/)
  later.stage='archived'
  submit()
})
