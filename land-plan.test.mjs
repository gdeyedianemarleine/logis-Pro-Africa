import assert from 'node:assert/strict'
import test from 'node:test'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-plan.js'
const plan=globalThis.landPlan,land=globalThis.landSheets
const make=(rows,today='2026-05-15')=>land.context(rows.map(([sheet,cells],i)=>({id:i+1,sheet,cells})),today)

test('calendrier · semaines entières, missions à cheval, annulées et absences validées',()=>{
  const days=plan.month('2026-02')
  assert.equal(days[0],'2026-01-26');assert.equal(days.at(-1),'2026-03-01');assert.equal(days.length%7,0)
  assert.equal(plan.month('2026-06')[0],'2026-06-01')
  const ctx=make([['missions',{objet:'A',debut:'2026-04-29',fin:'2026-05-02'}],['missions',{objet:'B',debut:'2026-05-10',etat:'Annulée'}],['missions',{objet:'C',debut:'2026-05-31'}],
    ['absences',{personne:9,debut:'2026-05-03',fin:'2026-05-04',etat:'Validée'}],['absences',{personne:9,debut:'2026-05-06',etat:'Demandée'}]])
  assert.deepEqual(plan.missions(ctx,'2026-05-01','2026-05-31').map(m=>m.objet),['A','C'])
  assert.equal(plan.absences(ctx,'2026-05-01','2026-05-31').length,1)
})

test('utilisation · une journée partagée compte une fois et la période borne les missions',()=>{
  const ctx=make([['materiel',{nom:'GNSS'}],['materiel',{nom:'Station'}],['missions',{objet:'A',debut:'2026-04-28',fin:'2026-05-03',materiel:1}],['missions',{objet:'B',debut:'2026-05-03',fin:'2026-05-05',materiel:1}]])
  const [gnss,station]=plan.usage(ctx,'materiel','materiel','2026-05-01','2026-05-10')
  assert.deepEqual([gnss.days,gnss.count,gnss.rate],[5,2,50]);assert.deepEqual([station.days,station.rate],[0,0])
})

const sale={reference:'VTE-1',client:7,date:'2026-01-10',prix:1300000,apport:100000,mois:12,etat:'Réservation'}
test('relances · imputation sur les échéances anciennes et niveaux successifs',()=>{
  // Apport + 2 mensualités réglées : il manque avril et mai.
  const base=[['ventes',sale],['reglements',{vente:1,date:'2026-03-10',montant:250000}]]
  let [r]=plan.reminders(make(base))
  assert.deepEqual([r.since,r.late.length,r.amount,r.level,r.days],['2026-03-10',3,250000,'Rappel',66])
  assert.equal(r.late[0].rest,50000)
  assert.equal(r.amount,land.saleDue?land.saleDue(sale,{today:'2026-05-15'})-250000:250000)
  const mail=(objet,date,reponse,recu)=>['courriers',{objet,sens:'Départ',reference:'vte-1',date,reponse,...(recu?{recu}:{})}]
  ;[r]=plan.reminders(make([...base,mail('Rappel · X','2026-04-01','2026-04-09')]))
  assert.deepEqual([r.level,r.waiting],['Relance',false])
  ;[r]=plan.reminders(make([...base,mail('Rappel · X','2026-04-01','2026-04-09'),mail('Relance · X','2026-05-10','2026-05-25')]))
  assert.deepEqual([r.level,r.waiting],['Mise en demeure',true])
  // Une lettre d’un ancien retard ou un simple courrier ne fait pas monter le niveau.
  ;[r]=plan.reminders(make([...base,mail('Rappel · X','2026-02-20','2026-02-28'),mail('Attestation','2026-05-01','2026-05-20')]))
  assert.deepEqual([r.level,r.waiting],['Rappel',false])
})
test('relances · vente à jour, désistée ou échéance du jour exclue',()=>{
  assert.equal(plan.reminders(make([['ventes',{...sale,etat:'Désistement'}]])).length,0)
  assert.equal(plan.reminders(make([['ventes',{...sale,date:'2026-05-15'}]])).length,0)
  assert.equal(plan.reminders(make([['ventes',sale],['reglements',{vente:1,montant:1300000}]])).length,0)
  assert.equal(plan.reminders(make([['ventes',{reference:'X',date:'2026-05-01',prix:500}]]))[0].amount,500)
})

test('demandes · critères, ordre d’arrivée et lot déjà proposé',()=>{
  const developments=[{id:1,city:'Bingerville'},{id:2,city:'Grand-Bassam'}]
  const lots=[{id:1,developmentId:1,area:400,price:12000000},{id:2,developmentId:1,area:600,price:18000000},{id:3,developmentId:2,area:500,price:null},{id:4,developmentId:2,area:500,price:9000000}]
  const ctx=make([['attentes',{demandeur:'A',commune:'bingerville',surface:500,date:'2026-03-01'}],['attentes',{demandeur:'B',budget:12000000,date:'2026-01-01',lot:2}],['attentes',{demandeur:'C',etat:'Satisfaite'}],['attentes',{demandeur:'D',commune:'Bassam'}],['attentes',{demandeur:'E',commune:'Songon'}]])
  const list=plan.requests(ctx,lots,developments)
  assert.deepEqual(list.map(r=>[r.row.demandeur,r.rank,r.lots.map(x=>x.lot.id)]),[['B',1,[4,1]],['A',2,[2]],['D',3,[3,4]],['E',4,[]]])
  assert.deepEqual(list[1].lots[0].others.map(o=>o.demandeur),['B'])
  // Un lot moins cher mais bloqué passe après le lot vendable.
  const [held]=plan.requests(ctx,lots,developments,l=>l.id===4?['Visa']:[])
  assert.deepEqual([held.lots.map(x=>x.lot.id),held.free,held.lots[1].blocks],[[1,4],1,['Visa']])
})

test('objectifs · réalisé par lotissement, encaissements et attendu sans les retards',()=>{
  const ctx=make([['ventes',{...sale,lot:5}],['ventes',{reference:'V2',date:'2026-02-01',prix:900,lot:6,etat:'Désistement'}],['reglements',{vente:1,date:'2026-03-10',montant:400000}],['reglements',{date:'2025-03-10',montant:70}],['reglements',{date:'2026-04-01',montant:1000}],
    ['dossiers',{objet:'D',obtenu:'2026-04-02'}],['objectifs',{nom:'Agence',annee:2026,encaissement:1,lots:2,dossiers:1}],['objectifs',{nom:'Lot. 1',annee:2026,lotissement:1,encaissement:1}],['objectifs',{nom:'Lot. 2',annee:2026,lotissement:2,lots:1}],['objectifs',{nom:'Ancien',annee:2025,lots:1}]])
  assert.deepEqual(plan.collected(ctx,2026).slice(0,5),[0,0,400000,1000,0]);assert.equal(plan.collected(ctx,2025)[2],70)
  const lots=[{id:5,developmentId:1},{id:6,developmentId:2}]
  assert.deepEqual(plan.goals(ctx,2026,lots).map(g=>[g.goal.nom,g.cash,g.sold,g.files]),[['Agence',401000,1,1],['Lot. 1',400000,1,null],['Lot. 2',0,0,null]])
  // 12 mensualités de 100 000 · mai échu, juin à décembre à venir en 2026, janvier en 2027.
  const next=plan.forecast(ctx,2026)
  assert.equal(next[4],0);assert.equal(next.reduce((n,v)=>n+v,0),700000);assert.equal(plan.forecast(ctx,2027)[0],100000)
})

test('objectifs · année et chiffres obligatoires',()=>{
  const run=cells=>land.complete('objectifs',land.clean('objectifs',cells))
  assert.throws(()=>run({nom:'X',annee:26,lots:1}),/Année/);assert.throws(()=>run({nom:'X',annee:2026}),/objectif chiffré/)
  assert.throws(()=>run({nom:'X',annee:2026,lotissement:1,dossiers:3}),/toute l’agence/);run({nom:'X',annee:2026,lots:1})
})

test('dossier client · liens directs et dépendants, sans registre interdit ni doublon',()=>{
  const ctx=make([['parcelles',{designation:'P',proprietaire:7}],['dossiers',{objet:'D',client:7,parcelle:1}],['oppositions',{objet:'O',parcelle:1}],['pieces',{nom:'CNI',dossier:2,parcelle:1}],['ventes',{...sale}],['reglements',{vente:5,client:7,montant:1}],['parcelles',{designation:'Autre',proprietaire:8}]])
  const all=Object.fromEntries(plan.client(ctx,7).map(([k,rows])=>[k,rows.map(r=>r.id)]))
  assert.deepEqual(all,{parcelles:[1],pieces:[4],dossiers:[2],oppositions:[3],ventes:[5],reglements:[6]})
  assert.ok(!plan.client(ctx,7,k=>k!=='reglements').some(([k])=>k==='reglements'));assert.deepEqual(plan.client(ctx,99),[])
})
