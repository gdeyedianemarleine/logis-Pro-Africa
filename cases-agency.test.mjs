import test from 'node:test'
import assert from 'node:assert/strict'
import './public/land-rules.js'
globalThis.logisCases=[]
await import('./public/cases-core.js')
await import('./public/cases-agency.js')
const defs=new Map(globalThis.logisCases.map(d=>[d.id,d]))
await import('./public/cases-sales.js')
const today='2026-01-01'
const run=(id,data,ctx={})=>defs.get(id).evaluate(data,{stage:'approved',today,record:{id:1},state:{},...ctx})
const file=(caseType,details,id=2,linkedId=1)=>({caseType,details,id,linkedId,stage:'approved'})
const invalid=r=>assert.ok(r.errors.length>0)
const valid=r=>{assert.deepEqual(r.errors,[]);return r.metrics}

test('EX002/003/016 · contrôles et séries distincts par entité',()=>{
  const branch={entity:'Sud',unit:'Filiale',license:'S1',prefix:'SD',checked:today,source:'Registre',controller:'A',activity:'Transaction'}
  const ctx={record:{license:'S1'},state:{caseFiles:[file('branchLicense',{...branch,unit:'Siège',entity:'Abidjan'})]}}
  invalid(run('branchLicense',branch,ctx))
  invalid(run('branchLicense',{...branch,license:'S2'},ctx))
  const metrics=valid(run('branchLicense',{...branch,license:'S2',prefix:'SO'},ctx))
  assert.equal(metrics['Contrôle'],'2026-01-01 · A · Registre')
  assert.equal(metrics['Série'],'SO-2026-…')
})

test('EX008/009 · remise hors plafond et visa séparé',()=>{
  const d={role:'Agent',author:'Aya',base:10000,limit:5,discount:6}
  valid(run('discountReview',d,{stage:'review'}))
  invalid(run('discountReview',d))
  invalid(run('discountReview',{...d,reviewer:' AYA ',visa:'REF'}))
  assert.equal(valid(run('discountReview',{...d,reviewer:'Zoé',visa:'REF'})).Net,'9 400 FCFA')
  valid(run('discountReview',{...d,discount:5}))
})

test('EX020 · la simulation explique expiration, suspension et lecture seule',()=>{
  const d={holder:'B',substitute:'C',start:today,end:'2026-01-31',asOf:'2026-02-01',status:'Suspendu',right:'Lecture',scope:'Autre agence',action:'Modifier'}
  assert.match(valid(run('delegationCheck',d)).Simulation,/suspendu.*Hors période.*Lecture seule/)
  invalid(run('delegationCheck',{...d,right:'Lecture et modification'}))
  assert.match(valid(run('delegationCheck',{...d,action:'Consulter',asOf:d.end,status:'Actif'})).Simulation,/Compatible/)
})

test('EX012/017 · la rotation évite les absents et une fermeture exceptionnelle',()=>{
  const d={team:'Équipe A',sector:'Grand-Lahou',from:today,weekdays:'4',closure:today,roster:'A,B,C',last:'C',absent:'A'}
  const m=valid(run('dutyRotation',d))
  assert.equal(m['Prochain créneau'],'2026-01-08')
  assert.equal(m['Agent proposé'],'B')
  invalid(run('dutyRotation',{...d,absent:'A,B,C'}))
})

test('EX461/464/473 · pièces différentes selon opération et contrôle humain',()=>{
  const d={operation:'Bail',received:'Bail, État des lieux',control:'Accepté',ocr:'Incertaine',confirmedBy:'A'}
  valid(run('documentReview',d))
  invalid(run('documentReview',{...d,operation:'Vente'}))
  invalid(run('documentReview',{...d,confirmedBy:undefined}))
  invalid(run('documentReview',{...d,control:'À contrôler'}))
})

test('EX466 · retour attendu et conflit de prêt',()=>{
  const d={reference:'OR1',holder:'Client',out:'2025-11-01',due:'2025-12-31'}
  assert.equal(valid(run('originalLoan',d)).Retard,'1 j')
  invalid(run('originalLoan',d,{state:{caseFiles:[file('originalLoan',d)]}}))
  valid(run('originalLoan',d,{state:{caseFiles:[file('originalLoan',{...d,out:'2025-02-01',returned:'2025-03-01'})]}}))
})

test('EX477/478/479/480 · vérification avant remise, conservation obligatoire, horodatage',()=>{
  const access={request:'2025-12-31',redacted:'Oui',released:today}
  invalid(run('privacyAccess',access))
  valid(run('privacyAccess',{...access,checked:today,agent:'Agent'}))
  const d={category:'Pièces',purpose:'Instruction',since:'2025-01-01',duration:365,hold:'Non',action:'Proposer la purge',visa:'V1'}
  assert.equal(valid(run('retentionReview',d))['Échéance'],today)
  invalid(run('retentionReview',{...d,hold:'Oui'}))
  invalid(run('retentionReview',{...d,visa:''}))
  invalid(run('retentionReview',{...d,duration:366}))
  const event={incident:'D1',event:'2025-12-31',eventTime:'23:52',impact:'Perte',action:'Signalement',date:today,time:'00:08'}
  assert.equal(valid(run('privacyIncident',event))['Délai'],'16 min')
  invalid(run('privacyIncident',{...event,time:'24:15'}))
})

test('EX481/482/484 · rapprochement des registres et refus des ambiguïtés',()=>{
  const inventory={expected:'clients.json,biens.json',found:'clients.json',rows:10,imported:7,quarantine:1,duplicates:2}
  invalid(run('migrationInventory',inventory))
  valid(run('migrationInventory',{...inventory,found:inventory.expected,imported:8,quarantine:0}))
  const d={registry:'clients.json',legacy:'00061',matches:1,matchProof:'Référence vérifiée'}
  const ctx={record:{id:8,role:'Propriétaire'}}
  assert.equal(valid(run('legacyOwner',d,ctx))['Référence source'],'00061')
  invalid(run('legacyOwner',{...d,matches:2},ctx))
  invalid(run('legacyOwner',d,{...ctx,state:{caseFiles:[file('legacyOwner',d)]}}))
})

test('EX486 · un franc inexpliqué bloque la bascule',()=>{
  const d={ledger:'Dépôts',cutoff:today,before:-50,after:-51}
  invalid(run('migrationBalance',d))
  invalid(run('migrationBalance',{...d,justified:-1}))
  valid(run('migrationBalance',{...d,justified:-1,reason:'Régularisation documentée'}))
})

test('EX492 · âge du signalement ouvert le plus ancien',()=>{
  const d={device:'A',operation:'R1',since:today,kind:'Connexion'}
  const state={caseFiles:[file('syncAnomaly',{...d,since:'2025-12-20'}),file('syncAnomaly',{...d,since:'2025-07-22',fixed:today},3)]}
  assert.equal(valid(run('syncAnomaly',d,{state}))['Ancienneté maximale'],'12 j')
})

test('EX493 · un lot réservé et gelé est déduit une seule fois, option active exclue',()=>{
  const record={id:1,ownerId:1,regime:'Urbain',planVersion:'A',visa:'V',reviewedBy:'R'}
  const lot={status:'Disponible',usageType:'Commercialisable',developmentId:1,price:1000}
  const state={lots:[{...lot,id:1},{...lot,id:2,status:'Réservé',freeze:'Litige'},{...lot,id:3},{...lot,id:4,freeze:'Technique'}],
    mandates:[{ownerId:1,start:today,end:today,landRight:'Réservation et vente'}],
    caseFiles:[file('salesOption',{buyer:23,expires:today},2,3)]}
  const m=valid(run('marketableStock',{scope:'Tout le lotissement'},{state,record}))
  assert.equal(m.Commercialisables,'1')
  assert.equal(m['Réservés'],'1')
  assert.equal(m['Autres lots gelés'],'1')
})

test('EX495 · mutations non confirmées exclues du délai moyen',()=>{
  const cases=[file('urbanDeed',{reference:'A',issued:'2025-12-01',publication:'Accomplie',confirmed:'2025-12-20'}),
    file('urbanDeed',{reference:'B',issued:'2025-12-02',publication:'Dépôt'},3)]
  const state={caseFiles:cases,lots:[{id:1,developmentId:1}]}
  const m=valid(run('transferDuration',{start:'2025-01-01',end:today},{state}))
  assert.equal(m['Délai moyen'],'19 j')
  assert.equal(m['Dossiers ouverts exclus'],'1')
})

test('EX496/497 · échéances, versements anticipés et promesses non cumulées sur 90 jours',()=>{
  const state={leases:[{id:1,start:today,end:'2026-12-31',dueDay:1,rent:100}],
    payments:[{leaseId:1,date:today,month:'2026-01',amount:60},{leaseId:1,date:today,month:'2026-03',amount:15}],
    recoveries:[{status:'Promesse',promisedDate:'2026-03-31',promisedAmount:30},{status:'Promesse',promisedDate:'2026-04-01',promisedAmount:20}]}
  assert.equal(valid(run('rentCollection',{cutoff:today})).Recouvrement,'Non applicable')
  assert.equal(valid(run('rentCollection',{cutoff:today},{state})).Recouvrement,'60 %')
  const m=valid(run('rentForecast',{start:today},{state}))
  assert.equal(m['Fin incluse'],'2026-03-31')
  assert.equal(m['Reste prévisionnel'],'225 FCFA')
  assert.equal(m['Promesses distinctes, non additionnées'],'30 FCFA')
})

test('Le moteur commun relit les contrôles saisis et conserve les zéros des références',()=>{
  const ctx={stage:'review',today,record:{id:1,role:'Propriétaire'},state:{}}
  for(const def of defs.values()){
    assert.equal(caseTools.find(def.id),def)
    const data=Object.fromEntries(def.fields.filter(f=>!f[3]).map(([name,,type])=>
      [name,Array.isArray(type)?type[0]:type==='date'?today:type==='text'?'00012':'1']))
    const review=caseTools.review(def,data,ctx)
    assert.ok(Array.isArray(review.errors),def.id)
    assert.ok(Object.values(review.metrics).every(v=>typeof v==='string'),def.id)
    if(def.id==='legacyOwner')assert.equal(review.metrics['Référence source'],'00012')
    assert.doesNotThrow(()=>JSON.stringify(review))
  }
})
