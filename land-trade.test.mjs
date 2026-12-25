// Vente et relation client · droits, transactions, doublons, enquêtes, alertes, relances de devis et sauvegarde.
import assert from 'node:assert/strict'
import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {lab} from './fixtures/portails-lab.mjs'
import {attachTrade,forgetTrade,landTrade,restoreTrade} from './land-trade.mjs'
import {createCourier} from './courier.mjs'
import './public/land-core.js'
import './public/land-schema.js'

const S=globalThis.landSheets,day=n=>S.addDays(new Date().toISOString().slice(0,10),n)
const tools=async login=>{const land=await login('land'),rows=async sheet=>(await land('GET','state?photos=0')).landRows.filter(r=>r.sheet===sheet).map(r=>({id:r.id,...r.cells})),add=async(sheet,cells,status)=>{const r=await land('POST','land-rows',{ops:[{op:'add',sheet,cells}]},status);return r.rows?.[0].id};return {land,rows,add,set:(id,cells,status)=>land('POST','land-rows',{ops:[{op:'set',id,cells}]},status),person:async(name,more={})=>(await land('POST','contacts',{name,role:'Prospect',phone:'0700000000',...more},201)).id}}

test('Rapprochement : règlement et lien dans un seul envoi, jamais deux fois',()=>lab(async({login})=>{
  const {land,rows,add,set,person}=await tools(login),client=await person('Client Relevé'),bill=await add('factures',{reference:'F-RAP',type:'Facture',client,date:day(-20),ht:100000,tva:0,etat:'Émise'}),bank=await add('comptes',{nom:'Banque',type:'Banque',actif:true})
  const line=await add('releves',{libelle:'VIR CLIENT',compte:bank,date:day(-2),montant:60000,empreinte:'a1'});await add('releves',{libelle:'VIR CLIENT',compte:bank,date:day(-2),montant:60000,empreinte:'a1'},422)
  const ops=[{op:'add',sheet:'reglements',as:-1,cells:{reference:'R-RAP',facture:bill,client,date:day(-2),montant:60000,mode:'Virement'}},{op:'add',sheet:'rapprochements',cells:{objet:'VIR CLIENT',releve:line,reglement:-1,montant:60000,date:day(0)}}]
  // Un rapprochement refusé annule aussi le règlement du même envoi.
  const count=(await rows('reglements')).length;await land('POST','land-rows',{ops:[ops[0],{...ops[1],cells:{...ops[1].cells,montant:70000}}]},422);assert.equal((await rows('reglements')).length,count)
  await land('POST','land-rows',{ops});const link=(await rows('rapprochements')).at(-1);assert.equal(link.reglement,(await rows('reglements')).find(r=>r.reference==='R-RAP').id)
  await land('POST','land-rows',{ops},422);await set(link.id,{montant:1},422);assert.equal((await rows('reglements')).length,count+1)
}))
test('Lots : double vente, réserve et transfert refusés quand il le faut',()=>lab(async({login})=>{
  const {land,rows,add,set,person}=await tools(login),a=await person('Acheteur Un'),b=await person('Acheteur Deux'),free=(await land('GET','trade')).libres;assert.ok(free.length>=2)
  const sale=await add('ventes',{reference:'V-1',client:a,lot:free[0],date:day(0),prix:5e6,etat:'Réservation'});await add('ventes',{reference:'V-2',client:b,lot:free[0],date:day(0),prix:5e6,etat:'Réservation'},422)
  const held=await add('reserves',{objet:'Part du propriétaire',lot:free[1],etat:'Conservée'});await add('ventes',{reference:'V-3',client:b,lot:free[1],date:day(0),prix:5e6,etat:'Option'},422);await set(held,{etat:'Libérée'});await add('ventes',{reference:'V-3',client:b,lot:free[1],date:day(0),prix:5e6,etat:'Option',expiration:day(3)})
  const move=[{op:'add',sheet:'transferts',cells:{acte:'Transfert V-1',vente:sale,ancien:a,nouveau:b,date:day(0)}},{op:'set',id:sale,cells:{client:b}}];await land('POST','land-rows',{ops:move});assert.equal((await rows('ventes')).find(v=>v.id===sale).client,b)
  await land('POST','land-rows',{ops:move},422)
  await set(sale,{taux:5});await set(sale,{etat:'Vente définitive'});await add('commissions',{beneficiaire:'Agent',vente:sale,date:day(0),montant:300000},422);await add('commissions',{beneficiaire:'Agent',vente:sale,date:day(0),montant:250000});await add('commissions',{beneficiaire:'Agent',vente:sale,date:day(0),montant:1},422)
}))
test('Option échue, attribution et alerte : réglages de la direction, un seul effet',()=>lab(async({login})=>{
  const {land,rows,add,person}=await tools(login),client=await person('Client Option'),lot=(await land('GET','trade')).libres[0],late=await add('ventes',{reference:'O-1',client,lot,date:day(-9),prix:4e6,acompte:200000,etat:'Option',expiration:day(-1)})
  assert.equal((await rows('ventes')).find(v=>v.id===late).etat,'Option')
  await land('POST','trade',{action:'settings',options:true});const v=(await rows('ventes')).find(v=>v.id===late);assert.equal(v.etat,'Désistement');assert.equal(v.clos,day(0));assert.match(v.motif,/sans acompte/)
  const one=await add('personnel',{nom:'Agent Cocody',actif:true}),two=await add('personnel',{nom:'Agent Général',actif:true});await land('POST','trade',{action:'settings',assign:{active:true,people:[]}},422)
  await land('POST','trade',{action:'settings',assign:{active:true,people:[{id:one,communes:['Cocody']},{id:two,communes:[]}]}})
  await add('attentes',{demandeur:'Demande A',commune:'Cocody',date:day(0)});await add('attentes',{demandeur:'Demande B',commune:'Yopougon',date:day(0)});await add('attentes',{demandeur:'Demande C',commune:'Cocody',agent:two,date:day(0)})
  const who=Object.fromEntries((await rows('attentes')).map(a=>[a.demandeur,a.agent]));assert.equal(who['Demande A'],one);assert.equal(who['Demande B'],two);assert.equal(who['Demande C'],two)
}))
test('Enquête : lien personnel, une réponse, réclamation ouverte si le client est déçu',()=>lab(async({login,open})=>{
  const {land,rows,add,set,person}=await tools(login),client=await person('Client Livré'),file=await add('dossiers',{objet:'Bornage livré',client,etape:'Constitution'});await land('POST','trade',{action:'invite',dossier:file},409)
  await set(file,{etape:'Remis'});await land('POST','trade',{action:'invite',dossier:file,mail:true},409)
  const old=await land('POST','trade',{action:'invite',dossier:file}),s=await land('POST','trade',{action:'invite',dossier:file});await open('avis',{token:old.token},404)
  assert.equal((await open('avis',{token:s.token})).dossier,'Bornage livré');await open('avis',{token:s.token,action:'repondre',recommander:11,note:5},422)
  await open('avis',{token:s.token,action:'repondre',recommander:4,note:5,avis:'Trop long\u0000 <b>'});assert.equal((await open('avis',{token:s.token,action:'repondre',recommander:10,note:10})).repondu,true)
  const r=(await rows('reclamations')).filter(x=>x.dossier===file);assert.equal(r.length,1);assert.equal(r[0].nps10,4);assert.equal(r[0].etat,'Ouverte');await land('POST','trade',{action:'invite',dossier:file},409)
}))
test('Fusion : liens déplacés, trace gardée, fiches validées protégées',()=>lab(async({login})=>{
  const {land,rows,add,set,person}=await tools(login),keep=await person('Awa Double'),drop=await person('AWA Double',{email:'awa@exemple.ci'}),file=await add('dossiers',{objet:'Dossier Awa',client:drop}),ask={action:'merge',sheet:'contacts',keep,drop,confirm:true,reason:'Même téléphone et même pièce'}
  assert.deepEqual((await land('POST','trade',{...ask,action:'compare'})).fill.email,'awa@exemple.ci');await land('POST','trade',{...ask,confirm:false},422);await land('POST','trade',ask)
  const st=await land('GET','state?photos=0');assert.ok(!st.contacts.some(c=>c.id===drop));assert.equal(st.contacts.find(c=>c.id===keep).email,'awa@exemple.ci');assert.equal((await rows('dossiers')).find(d=>d.id===file).client,keep)
  const log=(await land('GET','trade')).merges;assert.equal(log[0].liens,1);assert.equal(log[0].motif,ask.reason);await land('POST','trade',ask,404)
  const bill=await add('factures',{reference:'F-D',type:'Facture',client:keep,date:day(-3),ht:1000,etat:'Émise'}),pay=await add('reglements',{reference:'R-D',facture:bill,client:keep,date:day(-1),montant:1000,mode:'Espèces'});assert.ok(pay);const other=await person('Awa Double');await land('POST','trade',{action:'merge',sheet:'contacts',keep:other,drop:keep,confirm:true,reason:'Essai inversé'},409)
  const a=await add('attentes',{demandeur:'Koffi',telephone:'0701',date:day(-5)}),b=await add('attentes',{demandeur:'Koffi',commune:'Cocody',note:'Rappeler',date:day(-1)}),call=await add('telephones',{objet:'Rappel',sens:'Passé',date:day(0),demande:b});await land('POST','trade',{action:'merge',sheet:'attentes',keep:a,drop:b,confirm:true,reason:'Même demandeur'})
  const left=await rows('attentes');assert.ok(!left.some(x=>x.id===b));assert.equal(left.find(x=>x.id===a).commune,'Cocody');assert.equal((await rows('telephones')).find(x=>x.id===call).demande,a)
  await (await login('rental'))('GET','trade',null,403)
}))

test('Reçu : un numéro par règlement, vérifiable, jamais réattribué',()=>lab(async({login,origin})=>{
  const {land,add,person}=await tools(login),client=await person('Client Reçu'),bill=await add('factures',{reference:'F-REC',type:'Facture',client,date:day(-3),ht:9000,etat:'Émise'}),pay=async m=>add('reglements',{reference:'R'+m,facture:bill,date:day(0),montant:m,mode:'Espèces',...(m<0?{motif:'Erreur'}:{})})
  const a=await pay(1000),b=await pay(2000),bad=await pay(-500),make=(id,status)=>land('POST','trade',{action:'receipt',id},status),one=await make(a),two=await make(b);assert.match(one.numero,/-000001$/);assert.match(two.numero,/-000002$/);assert.deepEqual(await make(a),one);await make(bad,409)
  const view=await (await fetch(origin+'/api/verify-document/'+one.token)).json();assert.equal(view.montant,1000);assert.equal(view.reference,one.numero);assert.ok(!JSON.stringify(view).includes('Client Reçu'))
  await land('POST','trade',{action:'receipt-revoke',id:two.id,reason:'Doublon papier'});await make(b,409);assert.match((await make(await pay(300))).numero,/-000003$/);assert.equal((await (await fetch(origin+'/api/verify-document/'+two.token)).json()).etat,'Révoqué');assert.equal((await land('GET','open')).seals.length,0)
}))

const book=()=>{
  const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE audit(at TEXT,action TEXT,kind TEXT,id TEXT,actor TEXT);CREATE TABLE records(kind TEXT,id TEXT,data TEXT)')
  const rec={landRows:[],contacts:[],lots:[],developments:[],payments:[],agency:[{id:1,name:'Cabinet essai',phone:'0700'}],caseFiles:[],leases:[],properties:[],rentRevisions:[]};return {db,rec,list:k=>rec[k]||[]}
}
test('Alerte : un avis au franchissement, puis un autre après le retour dans la limite',()=>{
  const {db,rec,list}=book(),mails=[],notes=[];let now=Date.parse('2026-06-10T09:00:00Z');const t=landTrade(db,{list,batch(){},uses:()=>[],clock:()=>now,courier:()=>({siteUrl:()=>'',alert:(...a)=>mails.push(a),allowed:()=>false}),push:()=>({notice:(...a)=>notes.push(a)})})
  rec.landRows.push({id:1,sheet:'comptes',cells:{nom:'Banque',type:'Banque',depuis:'2026-01-01',initial:500000,actif:true}},{id:2,sheet:'veilles',cells:{nom:'Trésorerie basse',mesure:'tresorerie',sens:'En dessous de',limite:1000000,canal:'Notification et courriel',courriel:'chef@exemple.ci',actif:true}})
  t.tick();t.tick();assert.equal(mails.length,1);assert.equal(notes.length,1);assert.equal(mails[0][1].valeur,500000)
  rec.landRows[0].cells.initial=2e6;t.tick();now+=60000;rec.landRows[0].cells.initial=100;t.tick();assert.equal(mails.length,2)
  // Sauvegarde, restauration et anciennes sauvegardes.
  db.prepare("INSERT INTO trade_surveys(contact,dossier,digest,created,author,closes) VALUES(7,1,'x','2026','A',1)").run();db.prepare("INSERT INTO trade_merges(sheet,kept,removed,copy,moved,author,at) VALUES('contacts',7,8,?,'[]','A','2026')").run(JSON.stringify({fiche:{id:8,name:'Nom'}}))
  const data={};attachTrade(db,data);restoreTrade(db,JSON.parse(JSON.stringify(data.trade)));const again={};attachTrade(db,again);assert.deepEqual(again,data);forgetTrade(db,7);assert.ok(!JSON.stringify(db.prepare('SELECT * FROM trade_merges').all()).includes('Nom'));restoreTrade(db,undefined);assert.equal(db.prepare('SELECT count(*) AS n FROM trade_surveys').get().n,0)
})
test('Relance d’un devis : accord requis, un message par délai, annulée si le devis est accepté',async()=>{
  const {db,rec,list}=book(),sent=[];let now=Date.parse('2026-06-10T09:00:00Z');rec.contacts.push({id:5,name:'Client',email:'c@exemple.ci',role:'Prospect'});rec.landRows.push({id:9,sheet:'factures',cells:{reference:'D-9',type:'Devis',client:5,date:'2026-06-02',ht:100000,tva:18,etat:'Envoyé'}},{id:10,sheet:'factures',cells:{reference:'D-10',type:'Devis',client:5,date:'2026-01-02',ht:1,etat:'Envoyé'}})
  const c=createCourier(db,{list,clock:()=>now,secrets:{seal:(a,b)=>b,open:(a,b)=>b},transport:async()=>({alive:true,send:async m=>{sent.push(m);return {reply:'250'}},close:async()=>{}})}),u={login:'d',name:'D'}
  await c.manage({action:'server',host:'smtp.exemple.ci',port:587,from:'a@exemple.ci'},u);await c.manage({action:'options',rules:{devis:true},chase:[7,15],site:'https://exemple.ci'},u);await assert.rejects(async()=>c.manage({action:'options',chase:[15,7]},u))
  assert.equal(c.schedule(),0);await c.manage({action:'allow',contacts:[5],purposes:['dossier'],source:'Fiche signée'},u);assert.equal(c.schedule(),1);assert.equal(c.schedule(),0);await c.tick();assert.equal(sent.length,1);assert.match(sent[0].text,/118 000 FCFA/)
  now+=8*86400000;assert.equal(c.schedule(),1);rec.landRows[0].cells.etat='Accepté';await c.tick();assert.equal(sent.length,1)
})
test('Contrat à renouveler : un seul avis par échéance',()=>{
  const {db,rec,list}=book(),notes=[],t=landTrade(db,{list,batch(){},uses:()=>[],clock:()=>Date.parse('2026-06-10T09:00:00Z'),courier:()=>({siteUrl:()=>'',alert(){},allowed:()=>false}),push:()=>({notice:(...a)=>notes.push(a)})}),fin=v=>{rec.landRows[0].cells.fin=v;t.tick();t.tick()}
  rec.landRows.push({id:1,sheet:'contrats',cells:{objet:'Assurance',fin:'2026-12-31',preavis:15}});fin('2026-12-31');assert.equal(notes.length,0)
  fin('2026-07-01');assert.equal(notes.length,1);assert.equal(notes[0][1],'contrats');fin('2027-07-01');assert.equal(notes.length,1);fin('2026-07-10');assert.equal(notes.length,2)
})
test('Historique des messages : client connu et droit sur les ventes',()=>lab(async({login})=>{
  const {land,person}=await tools(login),client=await person('Client Historique');assert.deepEqual((await land('POST','trade',{action:'history',contact:client})).messages,[])
  await land('POST','trade',{action:'history',contact:999999},404);await land('POST','trade',{action:'history'},404)
  const {db,list}=book(),t=landTrade(db,{list,batch(){},uses:()=>[],courier:()=>({}),push:()=>({})});for(const u of [{role:'viewer'},{role:'inspecteur'},{role:'comptable'},{role:'agent',restrictions:['readOnly']}])assert.throws(()=>t.manage({action:'history',contact:1},u),e=>e.status===403)
}))
test('Transfert : la fiche du lot suit la vente, sans toucher à un lot tenu par un autre client',()=>lab(async({login})=>{
  const {land,add,person}=await tools(login),b=await person('Repreneur'),other=await person('Autre acheteur'),lots=async()=>(await land('GET','state?photos=0')).lots
  const [one,two]=(await lots()).filter(l=>l.status==='Réservé')
  const go=async(lot,client)=>{const sale=await add('ventes',{reference:'T-'+lot.id,client,lot:lot.id,date:day(0),prix:5e6,etat:'Réservation'}),ops=[{op:'add',sheet:'transferts',cells:{acte:'Acte '+lot.id,vente:sale,ancien:client,nouveau:b,date:day(0)}},{op:'set',id:sale,cells:{client:b}}],r=await land('POST','land-rows',{ops});return {r,after:(await lots()).find(l=>l.id===lot.id)}}
  const x=await go(one,one.clientId);assert.equal(x.after.clientId,b);assert.equal(x.after.status,'Réservé');assert.equal(x.after.revision,(one.revision||0)+1);assert.equal(x.r.lots.length,1)
  const y=await go(two,other);assert.deepEqual(y.after,two);assert.equal(y.r.lots,undefined)
}))
