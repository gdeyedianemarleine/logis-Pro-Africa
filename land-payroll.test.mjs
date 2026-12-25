// Paie des journaliers : calcul, arrêt, double paiement, annulation et droits.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {open} from './fixtures/agence-essai.mjs'
import {minutesOf,dayPay,rateOn} from './land-payroll.mjs'

const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10)
test('minutes, tarif du jour et heures supplémentaires',()=>{
  assert.equal(minutesOf([{arrivee:'08:00',depart:'17:00',pause:60}]),480)
  assert.equal(minutesOf([{arrivee:'08:00',depart:'12:00'},{arrivee:'10:00',depart:'14:00'}]),360,'recouvrement compté une fois')
  const r={jour:8000,duree:8,partielle:'Au prorata des heures',heuresup:1500,prime:1000}
  assert.deepEqual(dayPay(570,r,true),{base:8000,over:90,sup:2250,prime:1000,total:11250});assert.equal(dayPay(240,r,false).total,4000)
  assert.equal(dayPay(240,{...r,partielle:'Non payée'},true).total,0);assert.equal(dayPay(240,{...r,partielle:'Payée entière'},false).total,8000);assert.equal(dayPay(600,{...r,heuresup:null},false).sup,0)
  const rates=[{id:1,fonction:'Journalier',depuis:'2026-01-01',jour:1},{id:2,fonction:'Journalier',depuis:'2026-02-01',jour:2},{id:3,personne:9,depuis:'2026-01-10',fin:'2026-01-20',jour:3}],p={id:9,fonction:'Journalier'}
  assert.deepEqual(['2025-12-31','2026-01-05','2026-01-15','2026-01-25','2026-02-02'].map(d=>rateOn(rates,p,d)?.id),[undefined,1,3,1,2])
})
test('feuille : sans taux, avec taux, paiement unique, annulation, sauvegarde et droits',async t=>{
  const {boss,staff,root,agent,add}=await open(t),from=day(-6),to=day(-1),post=(b,s=200)=>boss('land-pay-sheets',b).then(r=>{assert.equal(r.status,s,JSON.stringify(r.data));return r.data})
  const ali=await add(boss,'personnel',{nom:'Ali Essai',fonction:'Journalier',actif:true}),awa=await add(boss,'personnel',{nom:'Awa Essai',fonction:'Journalier',actif:true})
  const clockIn=(personne,date,arrivee='08:00',depart='17:00')=>add(boss,'pointages',{objet:'Présence',personne,date,lieu:'Terrain',arrivee,...(depart?{depart}:{}),pause:60})
  await clockIn(ali,day(-6));await clockIn(ali,day(-5),'08:00','19:00');await clockIn(ali,day(-4),'08:00',null);const awaDay=await clockIn(awa,day(-6))
  let p=await post({action:'preview',from,to});assert.equal(p.lines.length,0);assert.ok(p.notes.some(n=>/sans tarif/.test(n.text)))
  const bad=await boss('land-rows',{ops:[{op:'add',sheet:'journaliers',cells:{libelle:'x',jour:5000,duree:8,partielle:'Non payée',depuis:day(-30),source:'x'}}]});assert.equal(bad.status,422)
  await add(boss,'journaliers',{libelle:'Manœuvre',fonction:'Journalier',jour:6000,duree:8,partielle:'Au prorata des heures',heuresup:1000,depuis:day(-30),source:'Accord écrit d’essai'})
  const adv=await add(boss,'variables',{objet:'Avance',personne:ali,nature:'Avance sur salaire',mois:to,unitaire:3000,etat:'Validé'})
  p=await post({action:'preview',from,to});const a=p.lines.find(l=>l.person===ali);assert.equal(p.rated,false);assert.deepEqual([a.jours,a.base,a.sup,a.brut,a.legal,a.avances,a.net],[2,12000,2000,14000,0,3000,11000]);assert.ok(p.notes.some(n=>/sans heure/.test(n.text)))
  // Un taux saisi avec sa source ; un changement au milieu de la période bloque.
  const tax=await add(boss,'cotisations',{nom:'Caisse d’essai',salarie:5,employeur:10,plafond:5000,depuis:day(-30),source:'Avis fictif pour l’essai'});assert.equal((await boss('land-pay-sheets',{action:'close',from,to,digest:p.digest})).status,409,'calcul périmé')
  p=await post({action:'preview',from,to});assert.equal(p.lines.find(l=>l.person===ali).legal,500);assert.equal(p.lines.find(l=>l.person===ali).charge,1000)
  await boss('land-rows',{ops:[{op:'set',id:tax,cells:{depuis:day(-3)}}]});p=await post({action:'preview',from,to});assert.match(p.stops[0],/change pendant/);await post({action:'close',from,to,digest:p.digest},409);await boss('land-rows',{ops:[{op:'set',id:tax,cells:{depuis:day(-30)}}]})
  p=await post({action:'preview',from,to});const one=await post({action:'close',from,to,digest:p.digest,people:[ali]});assert.equal(one.lines.length,1);assert.equal(one.sound,true);assert.equal(one.lines[0].net,10500)
  assert.equal((await boss('state')).data.landRows.find(r=>r.id===adv).cells.etat,'Transmis')
  // Les mêmes journées, même ressaisies, ne reviennent pas. L’avance non plus.
  await clockIn(ali,day(-6),'06:00','07:00');p=await post({action:'preview',from,to});assert.deepEqual(p.lines.map(l=>l.person),[awa]);assert.ok(p.notes.some(n=>n.person===ali&&/déjà payée/.test(n.text)))
  await post({action:'pay',id:one.id,person:ali,date:to,mode:'Espèces'});await post({action:'pay',id:one.id,person:ali,date:to,mode:'Espèces'},409);await post({action:'cancel',id:one.id,reason:'essai'},409)
  // Annulation avant paiement : la journée redevient à payer.
  const two=await post({action:'close',from,to,digest:p.digest});assert.equal((await post({action:'preview',from,to})).lines.length,0);await post({action:'cancel',id:two.id,reason:'Erreur de tarif'});assert.equal((await post({action:'preview',from,to})).lines.length,1)
  // Une journée saisie à la main le même mois suspend le calcul de la personne.
  await add(boss,'variables',{objet:'Journées',personne:awa,nature:'Journée de journalier',mois:day(-6),quantite:1,unitaire:6000,etat:'Validé'});p=await post({action:'preview',from,to});assert.equal(p.lines.length,0);assert.ok(p.notes.some(n=>/saisies à la main/.test(n.text)))
  await post({action:'preview',from,to:day(2)},422);await post({action:'preview',from:day(-90),to},422)
  // Droits.
  assert.equal((await staff('land-pay-sheets')).status,403);assert.equal((await staff('land-pay-sheets',{action:'preview',from,to})).status,403)
  await root('admin/users',{login:'compta',name:'Compta Essai',role:'comptable',agencyId:1,password:'MotDePasse!2026'});const desk=agent();await desk('auth/login',{login:'compta',password:'MotDePasse!2026',space:'land'});assert.equal((await desk('land-pay-sheets')).data.sheets.length,2)
  assert.ok(!(await staff('state')).data.landRows.some(r=>['journaliers','cotisations'].includes(r.sheet)))
  await boss('land-visa',{action:'rule',rule:'branch',active:true});assert.equal((await desk('land-pay-sheets')).status,403);await boss('land-visa',{action:'rule',rule:'branch',active:false})
  // Sauvegarde, restauration, puis effacement volontaire du nom.
  const copy=(await boss('backup/export')).data;assert.equal(copy.data.payroll.pay_days.length,2);const back=await boss('backup/restore',{mode:'replace',envelope:copy,snapshot:copy,backup:copy});assert.equal(back.status,200,JSON.stringify(back.data));assert.equal((await boss('land-pay-sheets?id='+one.id)).data.lines[0].paid,to)
  const rows=(await boss('state')).data.landRows,links=rows.filter(r=>r.cells.personne===ali).map(r=>({op:'del',id:r.id}));const stay=await boss('land-rows',{ops:[...links,{op:'del',id:ali}]});assert.equal(stay.status,409);assert.match(JSON.stringify(stay.data),/bulletin/)
  assert.equal((await boss('land-pay-sheets?id='+one.id)).data.lines[0].name,'Ali Essai');assert.equal((await desk('land-pay-sheets',{action:'erase',id:one.id,person:ali})).status,403);await post({action:'erase',id:one.id,person:ali});await post({action:'erase',id:one.id,person:ali},404)
  assert.equal((await boss('land-rows',{ops:[...links,{op:'del',id:ali}]})).status,200)
  const kept=(await boss('land-pay-sheets?id='+one.id)).data;assert.equal(kept.lines[0].name,'Personne supprimée');assert.equal(kept.sound,true);assert.ok(awaDay)
})
