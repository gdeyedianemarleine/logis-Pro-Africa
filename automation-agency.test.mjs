import test from 'node:test'
import assert from 'node:assert/strict'
import {guard} from './automation-agency.mjs'
import {effectiveConsent} from './effects-agency.mjs'

const today='2026-06-30'
const record=(id,caseType,details)=>({id,caseType,details,linkedId:7,stage:'approved',application:{automation:{}}})
const check=(caseFiles,caseType,details)=>{
  const row={caseType,details,stage:'review',linkedId:7,metrics:{}}
  guard('caseFiles',row,null,{today,state:{caseFiles},check:(ok,msg)=>assert.ok(ok,msg)})
  return row.metrics
}

test('EX037 – refus prioritaire par usage à date égale, y compris après saisie tardive',()=>{
  const consent=(id,effective,commercial,notices='Oui')=>record(id,'clientCommunication',{channel:'Téléphone',effective,commercial,notices})
  const files=[consent(1,'2026-06-10','Non'),consent(2,'2026-06-01','Oui')]
  const send=purpose=>check(files,'clientMainContact',{channel:'Téléphone',purpose})
  assert.throws(()=>send('Prospection'),/Usage refusé/)
  send('Avis contractuels')
  files.push(consent(3,'2026-06-10','Oui','Non'))
  assert.throws(()=>send('Prospection'),/Usage refusé/)
  assert.throws(()=>send('Avis contractuels'),/Usage refusé/)
  assert.equal(effectiveConsent(files,7,'Téléphone',today).commercial,'Non')
  files.push(consent(4,'2026-06-11','Oui','Oui'))
  send('Prospection')
  send('Avis contractuels')
})

test('EX053 – parts successives depuis la répartition, acquisitions et cessions au centième',()=>{
  const transfer=(seller,recipient,before,transferred,effective)=>({seller,recipient,before,transferred,effective})
  const files=[
    record(1,'ownerShares',{owners:'1:60:A;2:40:B',from:'2026-01-01',right:'Indivision',signed:2}),
    record(2,'ownerTransfer',transfer(1,2,90,20,'2025-12-31')),
    record(3,'ownerTransfer',transfer(1,2,60,10,'2026-02-01'))]
  const submit=(seller,recipient,before)=>check(files,'ownerTransfer',transfer(seller,recipient,before,5,today))
  assert.throws(()=>submit(1,2,60),/Part du cédant/)
  assert.equal(submit(1,2,50)['Signatures vérifiées'],'2')
  submit(2,1,50)
  files.push(record(4,'ownerTransfer',transfer(2,1,50,0.09,'2026-03-01')))
  submit(1,2,50.09)
  submit(2,1,49.91)
  assert.throws(()=>submit(1,2,50),/Part du cédant/)
})

test('EX053 – sans répartition, le premier solde déclaré est corrigé des mouvements datés',()=>{
  const tx=(id,effective,seller,recipient,before,transferred)=>record(id,'ownerTransfer',{effective,seller,recipient,before,transferred})
  const files=[tx(1,'2026-05-01',2,1,50,10),tx(2,'2026-01-01',1,2,60,10)]
  const submit=before=>check(files,'ownerTransfer',{seller:1,recipient:2,before,transferred:5,effective:today})
  submit(60)
  assert.throws(()=>submit(50),/solde du cédant/)
})
