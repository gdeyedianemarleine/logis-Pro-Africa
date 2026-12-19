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

test('EX004/006/013/014 · équipes multiples, blocage des transferts et commissions',()=>{
  const team={member:'A',sector:'Grand-Lahou',team:'Nord',date:'2025-01-01'}
  const target={...team,team:'Sud',member:'B'}
  const caseFiles=[file('sectorTeam',team)]
  const ctx={state:{caseFiles}}
  assert.equal(valid(run('sectorTeam',target,ctx))['Équipes à la date d’effet'],'NORD, SUD')
  caseFiles.push(file('sectorTeam',target))
  const transfer={portfolio:'001',date:today,sector:team.sector,team:'Sud',from:'A',to:'B',original:'A',earned:90,open:'101,102',closed:'100'}
  const m=valid(run('portfolioTransfer',transfer,ctx))
  assert.equal(m['Ouvertes à transférer'],'B · 101, 102')
  assert.equal(m['Closes sans changement'],'100')
  invalid(run('portfolioTransfer',{...transfer,closed:'101'},ctx))
  caseFiles.push(file('brokerStatus',{member:'B',date:today,status:'Suspendu'}))
  invalid(run('portfolioTransfer',transfer,ctx))
  invalid(run('sectorTeam',{...target,team:'Est',date:today},ctx))
  caseFiles.push(file('brokerStatus',{member:'B',date:'2026-01-02',status:'Actif'}))
  valid(run('portfolioTransfer',{...transfer,date:'2026-01-02'},ctx))
  caseFiles.push(file('portfolioTransfer',{...transfer,date:'2026-01-02'}))
  const next={...transfer,from:'B',to:'A',team:'Nord',date:'2026-01-03'}
  valid(run('portfolioTransfer',next,ctx))
  invalid(run('portfolioTransfer',{...next,original:'B'},ctx))
  invalid(run('portfolioTransfer',{...next,earned:0},ctx))
})

test('EX007/015 · la simulation respecte le registre et la fin de suppléance',()=>{
  const d={holder:'A',substitute:'B',start:'2025-01-01',end:'2025-12-31',asOf:'2025-12-31',status:'Actif',action:'Consulter',scope:'Autre agence',right:'Lecture'}
  assert.equal(valid(run('delegationCheck',d))['Validité aujourd’hui'],'Terminée')
  assert.match(valid(run('delegationCheck',{...d,action:'Modifier'})).Simulation,/Lecture seule/)
  const ctx={state:{caseFiles:[file('brokerStatus',{member:'B',date:d.start,status:'Suspendu'})]}}
  assert.match(valid(run('delegationCheck',d,ctx)).Simulation,/suspendu/)
})

test('EX005/498 · fermeture et comparaison des seules journées communes au même secteur',()=>{
  const caseFiles=[file('branchLicense',{entity:'Sud',unit:'Antenne',checked:today,closed:today})]
  const ctx={state:{caseFiles}}
  const entry={date:'2025-12-25',entity:'Sud',sector:'Port',amount:70}
  valid(run('branchActivity',entry,ctx))
  invalid(run('branchActivity',{...entry,date:today},ctx))
  caseFiles.push({...file('branchActivity',entry),stage:'archived',approvedBy:'A'})
  for(const entity of ['Nord','Sud']){
    for(const delta of [{date:'2025-12-01'},{sector:'Route'}])caseFiles.push(file('branchActivity',{...entry,entity,...delta,amount:100}))
  }
  caseFiles.push(file('branchActivity',{...entry,entity:'Nord',amount:90}),file('branchActivity',{...entry,date:'2025-12-24'}))
  const m=valid(run('branchComparison',{a:'Nord',b:'Sud',sector:'Port',start:'2025-12-24',end:'2025-12-31'},ctx))
  assert.equal(m.A,'Nord · 90 FCFA')
  assert.equal(m.B,'Sud · 70 FCFA')
  assert.equal(m['Journées sans équivalent exclues'],'1')
})

test('EX485 · reprise limitée aux références non importées du même registre',()=>{
  const d={registry:'Sud',batch:'1',rows:'00,01,02,1,1',done:'00'}
  const ctx={state:{caseFiles:[file('migrationReplay',{registry:'Sud',done:'01'}),file('legacyOwner',{registry:'Sud',legacy:'02'}),file('legacyOwner',{registry:'Est',legacy:'1'})]}}
  assert.equal(valid(run('migrationReplay',d,ctx))['À reprendre une seule fois'],'1')
  invalid(run('migrationReplay',{...d,done:'03'},ctx))
})

test('EX487 · ouverture attestée de chaque pièce liée après restauration',()=>{
  const d={snapshot:'1',documents:1,photos:0,opened:1}
  const ctx={record:{id:7,attachments:[{category:'document',image:'data:image/png;base64,YWJj'}]}}
  valid(run('restoreCheck',d,ctx))
  invalid(run('restoreCheck',d))
  invalid(run('restoreCheck',{...d,opened:0},ctx))
  invalid(run('restoreCheck',{...d,photos:1},ctx))
})

test('EX490 · les deux versions sont conservées avec la proposition de fusion',()=>{
  const d={local:'Est',remote:'Sud',choice:'Fusion'}
  invalid(run('conflictReview',d))
  assert.deepEqual(valid(run('conflictReview',{...d,merged:'Sud-Est'})),{Locale:'Est',Distante:'Sud','Valeur proposée':'Sud-Est'})
})

test('EX001 · une seule déclaration active au siège',()=>{
  const d={unit:'Siège',activity:'Transaction',entity:'Abidjan',license:'ABC',prefix:'AB',checked:today}
  assert.match(valid(run('branchLicense',d)).Navigation,/accueil commercial/)
  const ctx={state:{caseFiles:[file('branchLicense',d)]}}
  invalid(run('branchLicense',{...d,activity:'Gestion locative'},ctx))
  ctx.state.caseFiles[0].stage='archived'
  valid(run('branchLicense',{...d,activity:'Gestion locative'},ctx))
})

test('EX465, EX466 · registre actif, retard et restitution archivée',()=>{
  const vault=file('originalVault',{reference:'R1',received:'2025-01-01',locker:'PRIVÉ'})
  const loan=file('originalLoan',{reference:'R1',out:'2025-01-02',due:'2025-01-03'},4)
  const files=[vault,loan]
  assert.equal(logisLoans(files,today)[0].status,'En retard')
  assert.doesNotMatch(JSON.stringify(logisLoans(files,today)),/PRIVÉ/)
  const returned={loanId:4,returned:'2025-01-05',condition:'Bon état'}
  const ctx={state:{caseFiles:files}}
  invalid(run('originalReturn',returned,{...ctx,record:{id:2}}))
  assert.equal(valid(run('originalReturn',returned,ctx)).Retard,'2 j')
  files.push({...file('originalReturn',returned,5),stage:'archived',approvedBy:'Direction'})
  assert.equal(logisLoans(files,today)[0].status,'Restitué')
  valid(run('originalLoan',{...loan.details,out:'2025-01-06',due:'2025-01-07'},ctx))
})
test('EX478–480 · conservation active prioritaire et mesures chronologiques',()=>{
  const d={category:'Pièces',purpose:'Instruction',since:'2025-01-01',duration:365,hold:'Non',action:'Proposer la purge',visa:'V1'}
  invalid(run('retentionReview',d,{state:{caseFiles:[file('retentionReview',{...d,hold:'Oui',action:'Conserver'})]}}))
  const event={incident:'D1',event:'2025-12-31',eventTime:'23:52',impact:'Perte',action:'Signalement',date:today,time:'00:08'}
  const ctx={state:{caseFiles:[file('privacyIncident',event)]}}
  invalid(run('privacyIncident',event,ctx))
  assert.equal(valid(run('privacyIncident',{...event,time:'00:10',action:'Suspension'},ctx))['Mesures consignées'],'2')
})
