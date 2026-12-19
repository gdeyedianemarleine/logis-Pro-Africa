import test from 'node:test'
import assert from 'node:assert/strict'
import './public/voice.js'

const identify=globalThis.logisVoiceIntent

test('Intentions françaises locales, accents et formulations inédites',()=>{
  for(const [text,key] of [
    ['Affiche les reçus','payments'],['OUVRE LA COMPTABILITE','accounting'],
    ['Montre-moi tous mes lotissements','developments'],['Voir mon tableau de bord','dashboard'],
    ['Je voudrais consulter mes propriétaires','proprietaires'],['Suivi des loyers','dues'],
    ['Où sont les impayés ?','recovery'],['Plan des terrains et lots','lots']
  ])assert.deepEqual(identify(text),{kind:'route',key},text)
  assert.deepEqual(identify('Cherche Kouamé Cocody.'),{kind:'search',query:'Kouamé Cocody'})
  assert.equal(identify('Comment encaisser un loyer ?').kind,'help')
})

test('Refus de commande financière, sensible, ambiguë ou inconnue',()=>{
  for(const text of ['Encaisse ce loyer','Payer le propriétaire','Supprime les clients','Valide la vente','Réserve le lot 22','Transfère les fonds','Signe le bail'])
    assert.equal(identify(text).kind,'blocked',text)
  for(const text of ['','lots baux','inconnu','ne montre pas les clients','crée un client','rappel demain','x'.repeat(241)])
    assert.equal(identify(text).kind,'unknown',text)
})

test('Dates relatives et heures explicites, sans retranscription des notes de visite',()=>{
  const visit=(phrase,day='2028-02-28')=>identify('Organise une visite '+phrase,day)
  assert.deepEqual(visit('demain à 10 h'),{kind:'visit',date:'2028-02-29',time:'10:00'})
  assert.deepEqual(visit('après-demain à 08:45'),{kind:'visit',date:'2028-03-01',time:'08:45'})
  assert.deepEqual(visit('à 25 h'),{kind:'visit',date:'',time:''})
  assert.deepEqual(visit('à 14h65'),{kind:'visit',date:'',time:''})
  assert.deepEqual(identify('Rappelle-moi de vérifier le dossier demain','2026-12-31'),{kind:'task',date:'2027-01-01',title:'vérifier le dossier',time:''})
})
