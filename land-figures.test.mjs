import assert from 'node:assert/strict'
import test from 'node:test'
import {createRequire} from 'node:module'
import {crc32} from 'node:zlib'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-figures.js'
import './public/land-xport.js'
const {fflate}=globalThis.fflate?globalThis:{fflate:globalThis.fflate=createRequire(import.meta.url)('./public/fflate.min.js')}
const S=globalThis.landSheets,F=globalThis.landFigures,X=globalThis.landXport,DAY='2026-06-30'
// Chaque cellule passe par le même contrôle que l’enregistrement.
const book=(rows,today=DAY,more={})=>({ctx:S.context(rows.map(([id,sheet,cells])=>{const c=S.clean(sheet,cells);for(const k of Object.keys(c))if(c[k]===null)delete c[k];S.complete(sheet,c);return {id,sheet,cells:c}}),today),lots:[{id:5,developmentId:9,number:'1',area:500}],developments:[{id:9,name:'Les Palmiers',city:'Bingerville'}],contacts:[],...more})

const base=[
  [1,'personnel',{nom:'Awa',agence:'Abidjan',actif:true}],[2,'personnel',{nom:'Koffi',agence:'Bouaké',actif:true}],
  [3,'dossiers',{objet:'Bornage A',procedure:'ACD',commune:'Cocody',agent:1,ouverture:'2026-01-05'}],
  [4,'couts',{objet:'Awa',personne:1,cout:5000,depuis:'2026-01-01'}],[41,'couts',{objet:'Awa',personne:1,cout:6000,depuis:'2026-06-01'}],
  [5,'factures',{reference:'F1',type:'Facture',etat:'Émise',client:7,dossier:3,prestation:'Bornage',date:'2026-05-10',echeance:'2026-05-31',ht:1000000,remise:10,tva:18,debours:50000}],
  [6,'factures',{reference:'A1',type:'Avoir',etat:'Émise',client:7,dossier:3,prestation:'Bornage',date:'2026-05-20',ht:100000,tva:18}],
  [7,'factures',{reference:'D1',type:'Devis',etat:'Accepté',client:7,vendeur:1,date:'2026-04-01',ht:400000}],
  [8,'temps',{tache:'Levé',personne:1,dossier:3,date:'2026-05-11',heures:10}],[9,'temps',{tache:'Dessin',personne:1,dossier:3,date:'2026-06-02',heures:5}],[10,'temps',{tache:'Dessin',personne:2,dossier:3,date:'2026-06-02',heures:2}],
  [11,'depenses',{objet:'Carburant',nature:'Carburant',dossier:3,date:'2026-05-11',montant:30000,etat:'Validé'}],[12,'depenses',{objet:'Cadastre',nature:'Débours client',dossier:3,date:'2026-05-12',montant:50000,etat:'Validé'}],
  [13,'depenses',{objet:'Loyer bureau',nature:'Loyer et charges',date:'2026-05-05',montant:118000,taxe:18000,etat:'Validé'}],[14,'depenses',{objet:'À voir',nature:'Péage',date:'2026-05-05',montant:9999,etat:'À valider'}],
  [15,'commandes',{objet:'Drone',fournisseur:'Sky',dossier:3,recu:'2026-05-15',montant:200000,etat:'Payée'}],[16,'depenses',{objet:'Règlement drone',nature:'Sous-traitance',commande:15,date:'2026-05-20',montant:200000,etat:'Validé'}],
  [17,'reglements',{reference:'R1',date:'2026-06-10',facture:5,montant:600000,mode:'Virement'}]]

test('dossier · honoraires, temps au coût du jour, frais et sous-traitance, sans double compte',()=>{
  const m=F.caseMargin(book(base).ctx,3)
  assert.equal(m.ca,800000);assert.equal(m.temps,10*5000+5*6000);assert.equal(m.sansCout,2);assert.equal(m.frais,30000);assert.equal(m.soustraitance,200000)
  assert.equal(m.marge,800000-80000-30000-200000);assert.equal(m.debours,50000);assert.equal(m.refactures,50000)
})
test('résultat, trésorerie, créances et dettes · les mêmes pièces, une seule fois',()=>{
  const d=book([...base,[20,'comptes',{nom:'Banque A',type:'Banque',depuis:'2026-06-01',initial:-100000}]]),r=F.result(d,'2026-05-01','2026-06-30')
  assert.equal(r.income,800000);assert.equal(r.direct,230000);assert.equal(r.general,100000);assert.equal(r.net,470000);assert.equal(r.waiting.count,1)
  assert.equal(F.monthly(d,'2026-05-01','2026-06-30').reduce((n,x)=>n+x.net,0),470000)
  const c=F.cash(d,'2026-06-01','2026-06-30'),bank=c.rows.find(x=>x.type==='Banque');assert.equal(bank.start,-100000);assert.equal(bank.end,500000);assert.ok(c.notes.some(n=>/compte débité/.test(n)))
  assert.equal(F.moves(d.ctx).filter(m=>m.montant===-200000).length,1)
  const q=F.receivables(d);assert.equal(q.total,900000+162000+50000-600000);assert.equal(q.ages.find(a=>a[0]==='1 à 30 j')[1],q.total);assert.equal(F.payables(d).total,0)
  const s=F.split(d,'2026-05-01','2026-06-30','activite');assert.equal(s.find(x=>x.nom==='Urbain').ca,800000);assert.equal(s.reduce((n,x)=>n+x.ca,0),800000)
  assert.equal(F.split(d,'2026-05-01','2026-06-30','commune').find(x=>x.nom==='Cocody').marge,F.caseMargin(d.ctx,3).marge)
  const a=F.agencies(d,'2026-05-01','2026-06-30');assert.equal(a.find(x=>x.nom==='Abidjan').encaisse,600000);assert.equal(a.find(x=>x.nom==='Bouaké').equipe,1)
})
test('pénalités · reste dû dans le temps, grâce, plafond et pénalité déjà facturée',()=>{
  const inv=[1,'factures',{reference:'F',type:'Facture',etat:'Émise',date:'2026-01-01',echeance:'2026-01-31',ht:1000000}],half=[2,'reglements',{reference:'R',date:'2026-04-10',facture:1,montant:500000,mode:'Chèque'}],rule={taux:36.5,rythme:'Par an au nombre de jours',franchise:9}
  let d=book([inv,half]),f=d.ctx.rows('factures')[0],p=F.penalty(d.ctx,f,rule,'2026-04-20')
  // Du 10 février au 9 avril : 60 jours sur 1 000 000, puis 10 jours sur 500 000, à 0,1 % par jour.
  assert.deepEqual(p.steps.map(s=>[s.jours,s.base]),[[60,1000000],[10,500000]]);assert.equal(p.total,65000)
  assert.equal(F.penalty(d.ctx,f,{...rule,plafond:5},'2026-04-20').total,50000);assert.equal(F.penalty(d.ctx,f,rule,'2026-02-09'),null)
  assert.equal(F.penalty(d.ctx,f,{taux:2,rythme:'Par mois commencé'},'2026-03-01').total,40000)
  d=book([inv,half,[3,'factures',{reference:'P',type:'Facture',etat:'Brouillon',origine:1,ht:65000}]]);assert.equal(F.penalty(d.ctx,d.ctx.rows('factures')[0],rule,'2026-04-20').reste,0)
  // Un avoir relié réduit le reste dû et la base de la pénalité à partir de sa date ; un brouillon ne compte pas.
  const credit=etat=>book([inv,[4,'factures',{reference:'AV',type:'Avoir',etat,date:'2026-02-19',origine:1,ht:400000}]]);d=credit('Émise');f=d.ctx.rows('factures')[0];assert.equal(d.ctx.get('factures','reste',f),600000);assert.deepEqual(F.penalty(d.ctx,f,rule,'2026-03-01').steps.map(s=>[s.jours,s.base]),[[10,1000000],[10,600000]]);d=credit('Brouillon');assert.equal(d.ctx.get('factures','reste',d.ctx.rows('factures')[0]),1000000)
})
test('AIRSI · base choisie, total et état fiscal',()=>{
  const f={reference:'F',type:'Facture',etat:'Émise',date:'2026-05-02',ht:100000,tva:18,airsi:5};assert.throws(()=>S.complete('factures',S.clean('factures',f)),/base de l’AIRSI/)
  assert.equal(S.amounts({...f,airsibase:'Montant TTC'}).total,123900);assert.equal(S.amounts({...f,airsibase:'Montant HT'}).total,123000)
  const d=book([[1,'factures',{...f,airsibase:'Montant TTC'}],[2,'reglements',{reference:'R',date:'2026-05-03',facture:1,montant:61950,mode:'Espèces'}],[3,'depenses',{objet:'Achat',nature:'Fournitures',date:'2026-05-03',montant:11800,taxe:1800,etat:'Validé'}]]),t=F.tax(d,'2026-05-01','2026-05-31')
  assert.equal(t.collected,18000);assert.equal(t.deductible,1800);assert.equal(t.balance,16200);assert.equal(t.encaissee,9000);assert.equal(t.retenue,5900)
})
test('journal · chaque écriture est équilibrée et un compte manquant est signalé',()=>{
  const d=book([...base,[20,'comptes',{nom:'B',type:'Banque'}],[21,'depenses',{objet:'Encre',nature:'Fournitures',date:'2026-05-02',montant:5000,compte:20,etat:'Validé'}],[22,'postes',{poste:'Clients',numero:'411'}],
    [23,'ventes',{reference:'V1',lot:5,client:7,date:'2026-06-15',prix:5000000,taux:5,apporteur:'Yao',etat:'Vente définitive'}],[24,'reglements',{reference:'R2',date:'2026-06-01',vente:23,montant:1000000,mode:'Mobile Money (constaté)'}],[25,'commissions',{beneficiaire:'Yao',vente:23,date:'2026-06-20',montant:100000,mode:'Espèces'}],
    [26,'travaux',{poste:'Bornage',programme:9,engage:900000}],[27,'decomptes',{objet:'D1',entreprise:'BTP',travaux:26,programme:9,date:'2026-06-10',retenue:5,avance:10000,etat:'Validé'}],[28,'attachements',{designation:'Bornes',decompte:27,quantite:100,prix:2000}]])
  const j=F.journal(d,'2026-01-01','2026-12-31');assert.equal(j.debit,j.credit);assert.deepEqual(j.wrong,[]);assert.ok(j.missing.includes('Honoraires')&&!j.missing.includes('Clients'));assert.equal(j.unpaid,4)
  assert.ok(j.entries.some(e=>e.libelle==='Imputation des avances'&&e.lines[0].debit===1000000))
  assert.equal(d.ctx.get('decomptes','net',d.ctx.rows('decomptes')[0]),180000);const pay=F.payables(d);assert.deepEqual(pay.rows.map(r=>r.montant),[180000,10000,150000])
  const op={id:1,nom:'O',programme:9,terrain:1000000,vrd:900000,cessible:500,prix:10000},o=F.operation(d,op);assert.equal(o.recettes,5000000);assert.equal(o.depense,200000+250000);assert.equal(o.marge,4550000);assert.equal(o.plan.marge,3100000)
})
test('commerce · canaux, vendeurs, objectifs par mois et prix conseillé',()=>{
  const d=book([[1,'personnel',{nom:'Awa',actif:true}],[2,'attentes',{demandeur:'X',client:7,date:'2026-05-01',origine:'Site web'}],[3,'attentes',{demandeur:'Y',date:'2026-05-02',origine:'Site web'}],[4,'depenses',{objet:'Annonce',nature:'Publicité',canal:'Site web',date:'2026-05-01',montant:100000,etat:'Validé'}],
    [5,'ventes',{reference:'V',client:7,lot:5,vendeur:1,date:'2026-05-20',prix:5000000,etat:'Réservation'}],[6,'objectifs',{nom:'Mai Awa',annee:2026,periode:5,vendeur:1,lots:2,ventes:10000000}],[7,'objectifs',{nom:'An',annee:2026,lots:9}],
    [8,'comparables',{reference:'C1',commune:'Bingerville',type:'Terrain nu',surface:100,prix:1200000,date:'2026-01-01'}],[9,'comparables',{reference:'C2',commune:'Bingerville',type:'Terrain nu',surface:100,prix:1400000,date:'2026-01-01'}]])
  const c=F.channels(d,'2026-01-01','2026-12-31'),w=c.rows.find(r=>r.canal==='Site web');assert.equal(w.demandes,2);assert.equal(w.converties,1);assert.equal(w.clients,1);assert.equal(w.cout,100000);assert.equal(w.retour,50)
  assert.equal(F.sellers(d,'2026-01-01','2026-12-31')[0].panier,5000000);const g=F.targets(d,2026);assert.equal(g.length,1);assert.equal(g[0].lots,1)
  assert.equal(F.price(d,{commune:'bingerville'}).median,12000);assert.equal(F.price(d,{commune:'Cocody'}).enough,false)
})
test('option · expiration à l’heure, acompte et lot libéré',()=>{
  const v={reference:'V',lot:5,prix:100,etat:'Option',expiration:'2026-06-30',heure:'12:30'},c=book([[1,'ventes',v]]).ctx,r=c.rows('ventes')[0]
  assert.equal(S.optionState(r,c,'2026-06-30T12:30:00Z'),'Expire bientôt');assert.equal(S.optionState(r,c,'2026-06-30T12:31:00Z'),'Expirée')
  const p=book([[1,'ventes',{...v,acompte:50}],[2,'reglements',{reference:'R',vente:1,date:'2026-06-01',montant:50,mode:'Espèces'}]]).ctx;assert.equal(S.optionState(p.rows('ventes')[0],p,'2026-07-30T12:31:00Z'),'Acompte reçu')
})
test('satisfaction et mesures suivies',()=>{
  const d=book([10,9,8,3].map((n,i)=>[i+1,'reclamations',{objet:'Avis '+i,date:'2026-05-0'+(i+1),nps10:n,note10:n}]).concat([[9,'reclamations',{objet:'R',motif:'Délai',date:'2026-05-01',resolue:'2026-05-11',etat:'Résolue'}]])),s=F.satisfaction(d,'2026-01-01','2026-12-31')
  assert.equal(s.nps,25);assert.equal(s.note,7.5);assert.equal(s.reclamations,1);assert.equal(s.delai,10);assert.equal(F.measure(d,'nps'),25)
  for(const m of F.MEASURES)assert.doesNotThrow(()=>F.measure(d,m.key),m.key);assert.ok(F.crossed({sens:'En dessous de',limite:30},25));assert.ok(!F.crossed({sens:'En dessous de',limite:30},null))
})
test('rapport · mesures, regroupements, filtres, total et refus d’un champ inconnu',()=>{
  const d=book(base),def=S.sheets.factures,run=s=>F.report(s,{def,rows:d.ctx.rows('factures'),ctx:d.ctx})
  const r=run({measures:[{fn:'somme',col:'ht'},{fn:'nombre'},{fn:'part',col:'ht'}],groups:[{col:'type'}],filters:[{col:'date',op:'sup',value:'2026-05-01'}]});assert.deepEqual(r.lines.map(l=>[l.keys[0],l.values[0],l.values[1]]),[['Facture',1000000,1],['Avoir',100000,1]]);assert.equal(r.total.values[0],1100000);assert.ok(Math.abs(r.lines[0].values[2]-90.909)<.01)
  assert.deepEqual(run({measures:[{fn:'nombre'}],groups:[{col:'date',grain:'mois'}]}).lines.map(l=>l.keys[0]),['04/2026','05/2026']);assert.throws(()=>run({measures:[{fn:'somme',col:'secret'}]}),/absent/);assert.throws(()=>run({measures:[{fn:'somme',col:'type'}]}),/nombre/)
  assert.equal(run({mode:'liste',columns:['reference','total']}).list.rows.length,3)
  const w=book([...base,[99,'rapports',{nom:'HT',source:'factures',modele:JSON.stringify({source:'factures',measures:[{fn:'somme',col:'ht'}]})}]]);assert.equal(F.watch(w,{mesure:'rapport:99'}).value,1500000)
})
test('fichiers Excel et PowerPoint · structure, texte protégé et suite d’un long tableau',()=>{
  const files=fflate.unzipSync(X.xlsx({title:'T',sheets:[{name:'A/B',heads:['Nom','Montant','Date'],types:['t','m','d'],rows:[['=1+1 & <x>',1500000,'2026-01-02'],['',-3,null]]},{name:'A/B',heads:['X'],rows:[]}]})),s=fflate.strFromU8(files['xl/worksheets/sheet1.xml'])
  assert.match(s,/inlineStr"><is><t xml:space="preserve">=1\+1 &amp; &lt;x&gt;/);assert.match(s,/<v>46024<\/v>/);assert.ok(!s.includes('<f>'));assert.match(fflate.strFromU8(files['xl/workbook.xml']),/name="A B 2"/)
  const p=fflate.unzipSync(X.pptx({title:'T',slides:[{title:'L',table:{heads:['a'],rows:Array.from({length:23},(_,i)=>[i])}}]}));assert.equal(Object.keys(p).filter(k=>/slides\/slide\d+\.xml$/.test(k)).length,4)
})
test('appareils · jours d’emploi distincts, coût depuis l’achat et résultat',()=>{
  const {ctx}=book([[1,'materiel',{nom:'GNSS',valeur:3652500,duree:10,achat:'2025-06-30',tarif:20000}],[2,'materiel',{nom:'Sans prix',tarif:1000}],
    [3,'missions',{objet:'M1',materiel:1,debut:'2026-06-01',fin:'2026-06-03',etat:'Terminée'}],[4,'missions',{objet:'M2',materiel:1,debut:'2026-06-10',etat:'Planifiée'}],[5,'missions',{objet:'M3',materiel:1,debut:'2026-06-29',fin:'2026-07-05',etat:'En cours'}],
    [6,'leves',{chantier:'L',materiel:1,date:'2026-06-03',etat:'Validé'}],[7,'leves',{chantier:'L2',materiel:1,date:'2026-06-15',etat:'Livré'}],[8,'entretiens',{objet:'Révision',materiel:1,cout:35000}],[9,'entretiens',{objet:'Écran',materiel:1,cout:90000,garantie:true}]])
  const [g,none]=F.gear(ctx);assert.deepEqual([g.jours,g.amorti,g.entretien,g.cout,g.parJour,g.resultat],[6,365000,35000,400000,66667,-280000]);assert.deepEqual([none.cout,none.parJour,none.resultat],[null,null,null])
})
test('expropriation · total par nature et par personne, redevance à part, lignes à justifier',()=>{
  const {ctx}=book([[1,'baremes',{libelle:'Cacao',nature:'Cultures',unite:'pied',montant:2000,source:'Texte essai'}],[2,'indemnites',{objet:'Sol',operation:'Route',beneficiaire:'Koffi',nature:'Sol',quantite:500,unitaire:3000,justification:'Avis',accord:'2026-06-01',paye:'2026-06-10'}],
    [3,'indemnites',{objet:'Cacaoyers',operation:'Route',beneficiaire:'Koffi',nature:'Cultures',bareme:1,quantite:100,etat:50,accord:'2026-06-01'}],[4,'indemnites',{objet:'Trouble',operation:'Route',beneficiaire:'Awa',nature:'Préjudice moral',unitaire:50000}],[5,'indemnites',{objet:'Loyer',operation:'Route',beneficiaire:'Awa',nature:'Redevance annuelle',unitaire:10000,justification:'Bail'}],[6,'indemnites',{objet:'Autre',nature:'Sol',unitaire:1}],[7,'indemnites',{objet:'Bâti',operation:'Route',beneficiaire:'Awa',nature:'Bâti'}]])
  const c=F.compensation(ctx,'Route');assert.deepEqual([c.total,c.paid,c.yearly,c.unknown,c.weak],[1650000,1500000,10000,1,2]);assert.deepEqual(c.natures.map(n=>n.nom),['Sol','Bâti','Cultures','Préjudice moral'])
  const koffi=c.people[0];assert.deepEqual([koffi.nom,koffi.Sol,koffi.Cultures,koffi.montant,koffi.accord],['Koffi',1500000,100000,1600000,true]);assert.equal(c.people[1].accord,false)
  assert.equal(F.compensation(ctx,'').total,1);assert.equal(F.compensation(ctx).total,1650001)
})
test('travaux et stages · retard prévu au rythme constaté, suivi du stage et droits',()=>{
  const {ctx}=book([[1,'travaux',{poste:'Bornage',debut:'2026-06-01',constat:'2026-06-21',avancement:25,fin:'2026-07-31',etat:'En cours'}],[2,'travaux',{poste:'Clôture',debut:'2026-06-01',constat:'2026-06-21',avancement:5,fin:'2026-07-31',etat:'En cours'}],[3,'travaux',{poste:'Décapage',debut:'2026-06-01',constat:'2026-06-21',avancement:50,fin:'2026-07-31',etat:'En cours',budget:1000,engage:700}],
    [4,'personnel',{nom:'Stagiaire'}],[5,'personnel',{nom:'Encadreur'}],[6,'missions',{objet:'M',portemire:4,debut:'2026-05-02',etat:'Terminée'}],[7,'stages',{sujet:'Bornage',personne:4,encadreur:5,ecole:'INP-HB',debut:'2026-05-01',fin:'2026-06-15',convention:'C1',signee:'2026-04-20'}],[8,'stages',{sujet:'Dessin',personne:4,ecole:'INP-HB',debut:'2026-05-01',fin:'2026-06-15'}]])
  const w=k=>ctx.rows('travaux').map(r=>ctx.get('travaux',k,r));assert.deepEqual(w('estimee'),['2026-08-20',null,'2026-07-11']);assert.deepEqual(w('derive'),[20,null,0]);assert.deepEqual(w('alerte'),['Retard probable','','Budget sous tension'])
  assert.deepEqual(ctx.rows('stages').map(r=>[ctx.get('stages','suivi',r),ctx.get('stages','missions',r)]),[['À évaluer',1],['Convention manquante',1]])
  assert.throws(()=>S.complete('stages',{sujet:'x',personne:4,encadreur:4,ecole:'e',debut:'2026-01-01',fin:'2026-02-01'}),/encadreur/);assert.throws(()=>S.complete('stages',{sujet:'x',personne:4,ecole:'e',debut:'2026-01-01',fin:'2026-02-01',note20:21}),/20/)
  assert.equal(S.right('stages',{role:'foncier'}),false);assert.equal(S.right('stages',{role:'manager'}),true)
})
test('exports · nom de l’exportateur dans Excel, PNG et JPEG, image inchangée',()=>{
  const who='Export LOGIS PRO · Awa Koné · compte 7',read=b=>new TextDecoder().decode(b),z=fflate.unzipSync(X.xlsx({title:'T',author:'A',mark:who+' <x>',sheets:[{name:'F',heads:['a'],types:['t'],rows:[['b']]}]}))
  assert.match(read(z['docProps/core.xml']),/<dc:description>Export LOGIS PRO · Awa Koné · compte 7 &lt;x&gt;<\/dc:description>/)
  const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')),out=X.markImage(png,who),chunks=[]
  for(let at=8,v=new DataView(out.buffer);at<out.length;){const n=v.getUint32(at),type=read(out.subarray(at+4,at+8));assert.equal(v.getUint32(at+8+n),crc32(out.subarray(at+4,at+8+n)));chunks.push([type,out.slice(at+8,at+8+n)]);at+=12+n}
  assert.deepEqual(chunks.map(c=>c[0]),['IHDR','iTXt','IDAT','IEND']);assert.equal(read(chunks[1][1]),'Comment\0\0\0\0\0'+who);assert.deepEqual(Buffer.from(chunks[2][1]),Buffer.from(png.subarray(41,54)))
  const jpg=new Uint8Array([255,216,255,224,0,4,1,2,255,219,0,3,9,255,217]),j=X.markImage(jpg,who);assert.deepEqual([...j.subarray(0,8)],[...jpg.subarray(0,8)]);assert.deepEqual([j[8],j[9],j[10]*256+j[11]],[255,254,Buffer.byteLength(who)+2]);assert.deepEqual([...j.subarray(-7)],[...jpg.subarray(8)]);assert.equal(X.markImage(jpg.subarray(3),who).length,12)
})
