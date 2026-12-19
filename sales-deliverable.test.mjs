import {test} from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-sales.js'
import './public/sales-deliverable.js'

const {make}=globalThis.logisSalesDeliverable
function state(){
  return {lots:[{id:1,developmentId:9,phaseCode:'B',blockCode:'11',number:'007',price:1000000,area:400,status:'Disponible'},
    {id:2,developmentId:9,phaseCode:'B',blockCode:'2',number:'008',price:800000,area:250,status:'Disponible'}],
    caseFiles:[],contacts:[{id:9,phone:'Téléphone privé',email:'Privé@example.org'}]}
}
function add(db,caseType,details,linkedId=1,stage='approved'){
  const row={id:db.caseFiles.length+1,caseType,details,linkedId,stage}
  db.caseFiles.push(row)
  return row
}
function lines(file,db){
  const snapshot=structuredClone(db)
  const [headers,...rows]=make(file,db)
  assert.deepEqual(db,snapshot)
  assert.ok(rows.length)
  assert.equal(new Set(headers).size,headers.length)
  for(const row of rows){
    assert.equal(row.length,headers.length)
    assert.ok(row.every(v=>typeof v==='string'||Number.isFinite(v)))
  }
  return rows.map(row=>Object.fromEntries(row.map((value,i)=>[headers[i],value])))
}
const plan={reference:'P-1',count:3,price:120000,deposit:20000,paid:40000,fees:4000,first:'2024-01-31',
  period:'Mensuel',monthEnd:'Oui',freezeUntil:'2099-12-31'}

test('Export offres · comparaison par lot, antériorité, consentement et net vendeur',()=>{
  const db=state()
  const offer={buyer:9,reference:'A',price:1000000,fees:50000,date:'2025-01-01',until:'2025-01-02',delay:21,
    decision:'Verbale',signature:'Référence privée',written:'Acte privé'}
  const selected=add(db,'salesOffer',{...offer,reference:'B',date:'2025-01-04',until:'2099-01-02',decision:'Acceptée',previous:'A'})
  add(db,'salesOffer',offer)
  add(db,'salesOffer',{...offer,reference:'Autre lot'},2)
  add(db,'salesOffer',{...offer,reference:'Projet'},1,'review')
  const rows=lines(selected,db)
  assert.deepEqual(rows.map(r=>r.Offre),['A','B'])
  assert.deepEqual(rows.map(r=>r['Consentement signé']),['Non','Oui'])
  assert.equal(rows[1]['Offre précédente'],'A')
  assert.equal(rows[1]['Net vendeur (FCFA)'],950000)
  assert.equal(rows[1]['Délai de paiement (jours)'],21)
  assert.doesNotMatch(JSON.stringify(rows),/privé|@example/i)
  db.lots[0].geoHold=true
  assert.equal(make(selected,db),null)
})

test('Export visites · une étape par lot en ordre de secteur, sans les images contestées',()=>{
  const db=state()
  const visit=add(db,'salesTour',{reference:'V2',previous:'V1',date:'2025-06-05',start:'09:35',end:'10:25',
    vehicle:'AB-07',meeting:'Entrée nord',status:'Effectuée',others:'2'})
  add(db,'salesObservation',{tour:'V2',proof:'PHOTO-SECRET',photo:'Contestée'})
  const rows=lines(visit,db)
  assert.deepEqual(rows.map(r=>r.Lot),['008','007'])
  assert.deepEqual(rows.map(r=>r.Étape),[1,2])
  assert.equal(rows[0]['Durée (min)'],50)
  assert.equal(rows[0]['Visite initiale'],'V1')
  assert.doesNotMatch(JSON.stringify(rows),/PHOTO-SECRET/)
  db.withdrawals=[{listingId:17,lotId:2,status:'pending'}]
  assert.equal(make(visit,db),null)
  db.withdrawals=[]
  visit.details.status='Absence'
  assert.equal(make(visit,db),null)
  visit.details.status='Prévue'
  db.lots[1].held=true
  assert.equal(make(visit,db),null)
  db.lots.pop()
  assert.equal(make(visit,db),null)
})

test('Export échéancier · fin de mois bissextile, reliquat, règlement partiel, remise et appels suspendus',()=>{
  const db=state(),first=add(db,'salePlan',plan)
  const discount=add(db,'saleDiscount',{plan:first.id,amount:10000})
  const rows=lines(first,db)
  assert.deepEqual(lines(discount,db),rows)
  assert.deepEqual(rows.map(r=>r.Échéance),['2024-01-31','2024-02-29','2024-03-31'])
  assert.deepEqual(rows.map(r=>r['Principal (FCFA)']),[33333,33333,33334])
  assert.deepEqual(rows.map(r=>r['Versé sur principal (FCFA)']),[33333,6667,0])
  assert.deepEqual(rows.map(r=>r['Remise (FCFA)']),[0,10000,0])
  assert.deepEqual(rows.map(r=>r['Reste du terme (FCFA)']),[0,16666,33334])
  assert.deepEqual(rows.map(r=>r['Frais hors capital (FCFA)']),[4000,'',''])
  assert.equal(rows[0].Appel,'Aucun')
  assert.match(rows[1].Appel,/Suspendu/)
  assert.ok(rows[1]['Retard (jours)']>0)
})

test('Export échéancier · comparaison distincte, ancien plan inactif et remise héritée après avenant',()=>{
  const db=state(),first=add(db,'salePlan',{...plan,first:'2099-01-31',paid:0})
  add(db,'saleDiscount',{plan:first.id,amount:10000})
  const next=add(db,'salePlan',{...first.details,reference:'P-2',period:'Trimestriel',compare:'P-1'})
  const choices=lines(next,db)
  assert.equal(choices.length,6)
  assert.ok(choices.slice(3).every(r=>r.Situation==='Proposition non activée'&&r.Appel==='Aucun'))
  const amendment=add(db,'planAmendment',{initial:first.id,target:next.id})
  assert.equal(make(first,db),null)
  const active=lines(amendment,db)
  assert.deepEqual(active,lines(next,db))
  assert.equal(active.length,3)
  assert.equal(active[1].Échéance,'2099-04-30')
  assert.equal(active[0]['Remise (FCFA)'],10000)
})

test('Export acquéreur · une ventilation par lot et une ligne de crédit, sans reçu étranger',()=>{
  const db=state()
  db.lots.forEach(l=>Object.assign(l,{clientId:9,status:'Vendu'}))
  const receipt=add(db,'saleAllocation',{buyer:9,reference:'I-1',payment:'R-1',received:100000,amount:50000,split:'2:30000'})
  add(db,'saleAllocation',{buyer:9,reference:'I-2',payment:'R-2',received:500,amount:500})
  const rows=lines(receipt,db)
  assert.deepEqual(rows.map(r=>r.Lot),['007','008',''])
  assert.deepEqual(rows.map(r=>r['Imputé (FCFA)']),[50000,30000,0])
  assert.equal(rows[2]['Crédit non affecté (FCFA)'],20000)
  db.lots[1].clientId=10
  assert.equal(make(receipt,db),null)
})

test('Export métier · fermer les dossiers archivés, hors sujet ou absents de l’état courant',()=>{
  const db=state()
  const original=add(db,'salePlan',plan)
  const stale=structuredClone(original)
  original.stage='archived'
  assert.equal(make(stale,db),null)
  assert.equal(make(add(db,'salesObservation',{}),db),null)
  assert.equal(make(stale,{lots:db.lots}),null)
  assert.equal(make(null,db),null)
})

test('Export comparatif · les remises héritées et nouvelles survivent à une seconde simulation puis à son activation',()=>{
  const db=state()
  const initial=add(db,'salePlan',{...plan,first:'2099-01-31',paid:0})
  const discount=add(db,'saleDiscount',{plan:initial.id,amount:23000},1,'archived')
  discount.approvedBy='Direction'
  const active=add(db,'salePlan',{...initial.details,reference:'P-2',compare:'P-1',period:'Trimestriel'})
  add(db,'planAmendment',{initial:initial.id,target:active.id})
  add(db,'saleDiscount',{plan:active.id,amount:10000})
  add(db,'saleDiscount',{plan:active.id,amount:2000},1,'review')
  const proposed=add(db,'salePlan',{...active.details,reference:'P-3',compare:'P-2',count:4})
  const comparison=lines(proposed,db)
  const preview=comparison.filter(r=>r.Situation==='Proposition non activée')
  assert.equal(comparison.length,7)
  assert.deepEqual(preview.map(r=>r.Plan),['P-3','P-3','P-3','P-3'])
  assert.deepEqual(preview.map(r=>r['Remise (FCFA)']),[25000,8000,0,0])
  assert.deepEqual(preview.map(r=>r['Reste du terme (FCFA)']),[0,17000,25000,25000])
  const amendment=add(db,'planAmendment',{initial:active.id,target:proposed.id})
  const activated=lines(amendment,db)
  for(const key of ['Échéance','Principal (FCFA)','Remise (FCFA)','Reste du terme (FCFA)'])
    assert.deepEqual(activated.map(r=>r[key]),preview.map(r=>r[key]))
})
