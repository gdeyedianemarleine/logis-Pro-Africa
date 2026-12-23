import assert from 'node:assert/strict'
import test from 'node:test'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-office.js'
const office=globalThis.landOffice,land=globalThis.landSheets
const make=(rows,today='2026-05-15')=>land.context(rows.map(([sheet,cells],i)=>({id:i+1,sheet,cells})),today)
const sum=a=>a.reduce((n,v)=>n+v,0)

test('répartition · total exact et reliquat aux plus forts restes',()=>{
  assert.deepEqual(land.split(100,[1,1,1]),[34,33,33]);assert.deepEqual(land.split(10,[0,0]),[0,0]);assert.deepEqual(land.split(7,[3,0,1]),[5,0,2])
  assert.equal(sum(land.split(10000,[62.4,84.2,84.2,12.5])),10000)
})
const building=[['copros',{nom:'R',base:1000,budget:1000000,fonds:5}],['coprolots',{numero:'10',copro:1,surface:50,tantiemes:400}],['coprolots',{numero:'2',copro:1,surface:50,coefficient:2,tantiemes:600}]]
test('copropriété · tantièmes proposés, contrôle de la base et appel de fonds',()=>{
  const c=make(building),[a,b]=c.rows('coprolots'),co=c.rows('copros')[0]
  assert.deepEqual([c.get('coprolots','propose',a),c.get('coprolots','propose',b)],[333,667])
  assert.deepEqual([c.get('coprolots','quote',a),c.get('copros','controle',co),c.get('copros','annuel',co)],[40,'Complète',1050000])
  assert.deepEqual(office.lotsOf(c,1).map(l=>l.numero),['2','10'])
  const opt={objet:'T1',date:'2026-04-01',echeance:'2026-05-01'},calls=office.calls(c,1,262501,opt)
  assert.deepEqual(calls.map(x=>[x.lot,x.montant]),[[3,157501],[2,105000]])
  const done=make([...building,['appels',{...calls[0],regle:57501}]])
  assert.deepEqual([done.get('copros','solde',done.rows('copros')[0]),done.get('appels','suivi',done.rows('appels')[0])],[100000,'En retard'])
  assert.throws(()=>office.calls(done,1,1000,{...opt,objet:'t1'}),/existe déjà/)
  assert.throws(()=>office.calls(c,1,1000,{...opt,echeance:'2026-03-01'}),/précède/)
  assert.throws(()=>office.calls(make([building[0],building[1]]),1,1000,opt),/400 sur 1/)
})
test('assemblées · convocation, quorum et quatre majorités',()=>{
  const c=make([...building,['assemblees',{objet:'AG',copro:1,date:'2026-06-10',convocation:'2026-06-01',delai:15,presents:500,quorum:50}],...[['Simple des voix exprimées',300,299],['Absolue de tous les tantièmes',500,0],['Absolue de tous les tantièmes',501,0],['Deux tiers de tous les tantièmes',667,0],['Deux tiers de tous les tantièmes',666,0],['Unanimité',1000,0],['Unanimité',999,0],['Simple des voix exprimées',900,200]].map(([majorite,pour,contre])=>['votes',{resolution:'x',assemblee:4,majorite,pour,contre}])])
  const ag=c.rows('assemblees')[0]
  assert.deepEqual([c.get('assemblees','respect',ag),c.get('assemblees','atteint',ag)],['Délai trop court','Atteint'])
  assert.deepEqual(c.rows('votes').map(v=>c.get('votes','resultat',v)),['Adoptée','Rejetée','Adoptée','Adoptée','Rejetée','Adoptée','Rejetée','Voix à corriger'])
})
test('registres · contrats, garanties, vols, droits démembrés et contre-expertise',()=>{
  const c=make([['contrats',{objet:'A',fin:'2026-07-01',preavis:30}],['contrats',{objet:'B',fin:'2026-01-01',reconduction:true}],['garanties',{objet:'M',montant:40000000,taux:5,reception:'2025-05-15',mois:12}],['vols',{objet:'V',batterie:'B-1',minutes:20,date:'2026-05-01',autorisation:'X',expiration:'2026-04-30'}],['vols',{objet:'V2',batterie:'b 1',minutes:25}],
    ['droits',{objet:'U',droit:'Usufruit',pleine:10000000,bareme:40}],['droits',{objet:'N',droit:'Nue-propriété',pleine:10000000,bareme:40}],['droits',{objet:'P',droit:'Droit du preneur emphytéotique',loyer:3000000,redevance:1000000,annees:2,taux:10}],['droits',{objet:'B',droit:'Droit du bailleur emphytéotique',pleine:12100000,redevance:1000000,annees:2,taux:10}],
    ['comparables',{reference:'C',commune:'Cocody',type:'Villa',surface:100,prix:1000000}],['expertises',{objet:'E',commune:'Cocody',type:'Villa',surface:100}],['expertises',{objet:'E2',commune:'Cocody',type:'Villa',surface:100,ajustement:-10,conteste:11}]])
  assert.deepEqual(c.rows('contrats').map(r=>[c.get('contrats','echeance',r),c.get('contrats','suivi',r)]),[['2026-06-01','À renouveler'],['2026-01-01','Reconduit']])
  const g=c.rows('garanties')[0];assert.deepEqual([c.get('garanties','retenue',g),c.get('garanties','suivi',g)],[2000000,'À réclamer'])
  const [v]=c.rows('vols');assert.deepEqual([c.get('vols','cycles',v),c.get('vols','validite',v)],[2,'Expiré'])
  assert.deepEqual(c.rows('droits').map(r=>c.get('droits','valeur',r)),[4000000,6000000,3471074,11735537])
  assert.equal(c.get('expertises','divergence',c.rows('expertises')[1]),-10)
})
test('identité · nom comparé sans ordre ni accent, et numéro signalé',()=>{
  assert.equal(land.sameName('M. Koné Aminata','AMINATA KONE'),'Concordant');assert.equal(land.sameName('Koné Aminata Rose','Koné Aminata'),'À vérifier');assert.equal(land.sameName('Koné Issa','Koné Aminata'),'Discordance')
  const c=make([['pieces',{nom:'CNI',nature:'CNI',titulaire:'Koné Issa',dossier:9}],['pieces',{nom:'LA',nature:'Lettre d’attribution',titulaire:'Koné Aminata',dossier:9}],['pieces',{nom:'LA2',nature:'ACD',titulaire:'X Y',dossier:8}],['parcelles',{designation:'P',numero:'la-0012'}],['signalements',{numero:'LA 12',etat:'Confirmé'}],['signalements',{numero:'LA 13',etat:'Écarté'}]])
  assert.deepEqual(c.rows('pieces').map(p=>c.get('pieces','concordance',p)),['Discordance','Discordance','Non comparé'])
  assert.ok(c.risk(c.rows('parcelles')[0]).flags.some(f=>/documents signalés/.test(f)));assert.equal(c.get('signalements','touchees',c.rows('signalements')[0]),1)
})
test('seuils · la dernière valeur remplace le standard',()=>{
  const plot=['parcelles',{designation:'P',surface:100,levee:103}],flag=c=>c.risk(c.rows('parcelles')[0]).flags.some(f=>/Écart/.test(f))
  assert.ok(flag(make([plot])));assert.ok(!flag(make([plot,['seuils',{seuil:'Écart de superficie à vérifier (%)',valeur:4}]])))
})
test('pointage · heures, pause, distance et heure invalide',()=>{
  const c=make([['parcelles',{designation:'P',lat:5,lon:-4}],['missions',{objet:'M',parcelle:1}],['pointages',{objet:'x',mission:2,arrivee:'8h15',depart:'16:45',pause:60,lat:5.001,lon:-4}]]),p=c.rows('pointages')[0]
  assert.deepEqual([c.get('pointages','heures',p),c.get('pointages','distance',p)],[7.5,111])
  assert.throws(()=>land.complete('pointages',{objet:'x',personne:1,date:'2026-01-01',arrivee:'25:00'}),/08:30/);assert.throws(()=>land.complete('pointages',{objet:'x',personne:1,date:'2026-01-01',arrivee:'10:00',depart:'09:00'}),/précède/)
})
test('honoraires, devises, flux et vétusté',()=>{
  const r=office.fee({forfait:100000,borne:10000,lot:50000},{bornes:4,lots:2,remise:10,tva:18})
  assert.deepEqual([r.gross,r.net,r.tax,r.total],[240000,216000,38880,254880]);assert.equal(office.fee({forfait:10,minimum:500}).gross,500)
  assert.equal(office.toEuro(655957),1000)
  assert.equal(office.dcf({income:1100,rate:10,years:1,exit:1100}).value,2000);assert.equal(office.dcf({income:100,rate:0,years:5}).value,500);assert.throws(()=>office.dcf({income:1,rate:5,years:0}),/Durée/)
  assert.deepEqual([office.wear(12,60),office.wear(12,60,'Bon'),office.wear(90,60)],[20,16,80])
})
test('tirage · reproductible, complet, soultes nulles en somme',()=>{
  const heirs=[{name:'A',parts:2},{name:'B',parts:1},{name:'C',parts:1}],lots=[12,9,7,8,5].map((v,i)=>({name:'Lot '+(i+1),value:v*1e6}))
  const a=office.draw(heirs,lots,'phrase commune'),b=office.draw(heirs,[...lots].reverse(),'phrase commune')
  assert.deepEqual(a.order,b.order);assert.equal(sum(a.heirs.map(h=>h.balance)),0);assert.equal(a.heirs.flatMap(h=>h.lots).length,5)
  assert.ok(new Set(Array.from({length:12},(_,i)=>office.draw(heirs,lots,'phrase n° '+i).order.join())).size>8)
  assert.throws(()=>office.draw(heirs,lots,'abc'),/6 caractères/);assert.throws(()=>office.draw([heirs[0],{name:'a',parts:1}],lots,'phrase commune'),/même nom/)
})
test('délais · médiane, repli sur toutes les communes',()=>{
  const d=(commune,n)=>['dossiers',{objet:'x',procedure:'ACD',commune,depot:'2026-01-01',obtenu:land.addDays('2026-01-01',n)}]
  const c=make([d('Cocody',10),d('Cocody',20),d('Cocody',30),d('Songon',100),d('Songon',200)])
  assert.deepEqual(office.delays(c,{procedure:'ACD',commune:'cocody'}),{count:3,wide:false,median:20,safe:30,reliable:false})
  const w=office.delays(c,{commune:'Songon'});assert.deepEqual([w.count,w.wide,w.median],[5,true,30]);assert.equal(office.delays(c,{procedure:'CPF'}).median,null)
})
test('signaux · annulation, remise, doublon, justificatif et lot vendu deux fois',()=>{
  const c=make([['factures',{reference:'F1',type:'Facture',ht:100,remise:30}],['factures',{reference:'f-1',type:'Facture',ht:100}],['factures',{reference:'F 1',type:'Facture',ht:100}],['reglements',{reference:'R',montant:-50,motif:'erreur',facture:1}],['depenses',{objet:'G',etat:'Validé',montant:9}],['ventes',{reference:'V1',lot:3}],['ventes',{reference:'V2',lot:3}],['ventes',{reference:'V3',lot:3,etat:'Désistement'}]])
  assert.deepEqual(office.signals(c).map(s=>s.title).sort(),['Frais sans justificatif','Lot vendu deux fois','Remise élevée','Règlement annulé','Référence en double'])
})
test('équipe · production, paie validée et choix du chef disponible',()=>{
  const c=make([['personnel',{nom:'A',actif:true,competences:'drone, rural'}],['personnel',{nom:'B',actif:true,competences:'drone'}],['personnel',{nom:'C',actif:false}],['leves',{chantier:'x',chef:1,date:'2026-05-02',etat:'Validé'}],['temps',{tache:'Retouche',personne:1,date:'2026-05-02',heures:2}],['temps',{tache:'Levé',personne:1,date:'2026-05-02',heures:6,facturable:true}],
    ['absences',{objet:'c',personne:1,etat:'Validée',nature:'Congé',debut:'2026-04-29',fin:'2026-05-03'}],['variables',{objet:'p',personne:1,nature:'Prime de mission',mois:'2026-05-01',quantite:2,unitaire:5000,etat:'Validé'}],['variables',{objet:'q',personne:1,nature:'Retenue',mois:'2026-05-01',unitaire:3000,etat:'Validé'}],['variables',{objet:'r',personne:1,nature:'Retenue',mois:'2026-05-01',unitaire:900,etat:'À valider'}],['missions',{objet:'m',chef:2,debut:'2026-05-20',fin:'2026-05-22',etat:'Planifiée'}]])
  const [a]=office.productivity(c,'2026-05-01','2026-05-31');assert.deepEqual([a.row.nom,a.surveys,a.hours,a.billable,a.redo],['A',1,8,6,25])
  const pay=office.payroll(c,'2026-05');assert.equal(pay.length,2);assert.deepEqual([pay[0].off,pay[0].bonus,pay[0].held,pay[0].net],[3,10000,-3000,7000])
  assert.deepEqual(office.crew(c,{debut:'2026-05-22',skill:'Drone'}).map(r=>[r.row.nom,r.free,r.fit]),[['A',true,1],['B',false,1]])
})
test('matériel · sortie en retard, retour incomplet et inventaire',()=>{
  const c=make([['materiel',{nom:'G'}],['mouvements',{objet:'a',materiel:1,nature:'Sortie',date:'2026-05-01',retour:'2026-05-10'}],['mouvements',{objet:'i',materiel:1,nature:'Inventaire',date:'2026-05-12'}]]),[out]=c.rows('mouvements')
  assert.equal(c.get('mouvements','situation',out),'En retard');assert.equal(office.inventory(c,'2026-05-01')[0].seen.objet,'i');assert.equal(office.inventory(c,'2026-05-13')[0].seen,null)
  const d=make([['materiel',{nom:'G'}],['mouvements',{objet:'a',materiel:1,nature:'Sortie',date:'2026-05-01',retour:'2026-05-10'}],['mouvements',{objet:'b',materiel:1,nature:'Retour',date:'2026-05-11',manquants:'Canne'}]])
  assert.deepEqual(d.rows('mouvements').map(r=>d.get('mouvements','situation',r)),['Clos','Incomplet'])
})
test('recherche · surfaces, montants, communes et phrase sans critère',()=>{
  const p=(designation,commune,surface,prix,more={})=>['parcelles',{designation,commune,surface,prix,...more}]
  const c=make([p('A','Songon',700,9000000,{litige:'Oui',titre:'ACD'}),p('B','Songon',500,30000000),p('C','Port-Bouët',12000,20000000),p('D','Songon',650,5000000)]),names=q=>office.ask(c,q).rows.map(r=>r.designation).join('')
  assert.equal(names('Montre-moi tous les lots litigieux de plus de 600 m² à Songon'),'A');assert.equal(names('plus d’un hectare'),'');assert.equal(names('plus de 1 hectare'),'C');assert.equal(names('à Port Bouet'),'C')
  assert.equal(names('entre 500 et 650 m²'),'BD');assert.equal(names('moins de 10 millions'),'AD');assert.equal(names('plus de 25 000 000 FCFA'),'B');assert.equal(names('moins de 1 000 m² avec ACD'),'A');assert.equal(names('bonjour'),'')
})
test('résumé et annonce · faits enregistrés, titre jamais tu',()=>{
  const c=make([['parcelles',{designation:'P',piece:'2026-01-05'}],['oppositions',{objet:'o',parcelle:1,nature:'Limites',date:'2026-02-01',etat:'Ouverte'}],['depenses',{objet:'secret',date:'2026-02-02'}]]),d=office.digest(c,'parcelles',1)
  assert.deepEqual(d.events.map(e=>e.date),['2026-01-05','2026-02-01']);assert.match(d.lines.join(' '),/1 litige ouvert : Limites signalé le 01\/02\/2026/);assert.equal(office.digest(c,'parcelles',1,()=>false).events.length,1);assert.equal(office.digest(c,'parcelles',99),null)
  assert.match(office.pitch({name:'Lot 1',price:655957}),/environ 1.000 EUR[\s\S]*non communiqué/);assert.match(office.pitch({name:'Lot 1',titre:'ACD'},'en'),/on request[\s\S]*confirmed with the land registry/)
})
test('export anonyme · ni nom, ni numéro, ni position exacte',()=>{
  const c=make([['parcelles',{designation:'Terrain Koné',numero:'ACD-9',lat:5.37021,lon:-3.94022,surface:500,commune:'Cocody',lotissement:'Rosiers'}]]),text=JSON.stringify(office.anonymous(c)[1])
  assert.ok(!/Koné|ACD-9|5\.370|Rosiers/.test(text));assert.match(text,/500 à 999/)
})
test('shapefile · tailles, sens horaire, index et accents tronqués proprement',()=>{
  const files=office.shapefile([{ring:[[0,0],[10,0],[10,10],[0,10]],nom:'é'.repeat(60),commune:'Cocody',surface:100},{ring:[[0,0],[1,1]]}]),v=new DataView(files['terrains.shp'].buffer),x=new DataView(files['terrains.shx'].buffer)
  assert.equal(v.byteLength,100+8+48+80);assert.equal(v.getInt32(24)*2,v.byteLength);assert.equal(x.getInt32(100)*2,100);assert.equal(x.getInt32(104)*2,128)
  const pts=Array.from({length:5},(_,i)=>[v.getFloat64(156+16*i,true),v.getFloat64(164+16*i,true)]);assert.ok(sum(pts.slice(0,4).map((p,i)=>p[0]*pts[i+1][1]-pts[i+1][0]*p[1]))<0);assert.deepEqual(pts[0],pts[4])
  const dbf=files['terrains.dbf'],head=new DataView(dbf.buffer).getUint16(8,true),name=new TextDecoder('utf-8',{fatal:true}).decode(dbf.slice(head+1,head+81));assert.equal(name.trim(),'é'.repeat(40));assert.equal(dbf.at(-1),26)
  assert.throws(()=>office.shapefile([]),/Aucun contour/)
})
test('droits · paie, évaluations, seuils et messages',()=>{
  const can=(sheet,role,perm='read')=>land.right(sheet,{role},perm)
  assert.deepEqual(['manager','comptable','foncier','agent','viewer','caisse'].map(r=>can('variables',r)),[true,true,false,false,false,false]);assert.equal(can('variables','comptable','write'),true)
  assert.deepEqual(['manager','comptable','foncier'].map(r=>can('evaluations',r)),[true,false,false]);assert.equal(can('seuils','foncier'),true);assert.equal(can('seuils','foncier','write'),false);assert.equal(can('seuils','foncier','del'),false)
  assert.equal(can('pointages','inspecteur','write'),true);assert.equal(can('alertes','viewer','write'),false);assert.equal(can('messages','manager','del'),false);assert.equal(can('messages','foncier','del'),false)
})
test('équipe · tous les membres, distance, remplacement, organigramme et échéancier de prêt',()=>{
  const c=make([['personnel',{nom:'A',actif:true,fonction:'Opérateur',competences:'drone'}],['personnel',{nom:'B',actif:true,fonction:'Opérateur',competences:'drone',responsable:1,lat:5.30,lon:-4.0}],['personnel',{nom:'C',actif:true,fonction:'Chauffeur',responsable:2,lat:5.40,lon:-4.0}],
    ['parcelles',{designation:'P',lat:5.31,lon:-4.0}],['missions',{objet:'M',debut:'2026-05-20',fin:'2026-05-21',operateur:1,parcelle:4}],['missions',{objet:'N',debut:'2026-05-21',fin:'2026-05-21',portemire:1}],
    ['absences',{objet:'x',personne:1,etat:'Validée',debut:'2026-05-20',fin:'2026-05-20'}],['personnel',{nom:'D',actif:true,responsable:9}],['personnel',{nom:'E',actif:true,responsable:8}]])
  const [m,n]=c.rows('missions');assert.equal(c.get('missions','conflit',m),'Conflit');assert.equal(c.get('missions','conflit',n),'Conflit');assert.equal(office.crew(c,{debut:'2026-05-21'}).find(r=>r.row.nom==='A').free,false)
  const near=office.crew(c,{debut:'2026-06-01',plot:c.rows('parcelles')[0]});assert.deepEqual(near.filter(r=>r.km!==null).map(r=>[r.row.nom,Math.round(r.km)]),[['B',1],['C',10]])
  const g=office.gaps(c,'2026-05-15');assert.equal(g.length,1);assert.equal(g[0].slot,'operateur');assert.equal(g[0].list[0].row.nom,'B');assert.ok(g[0].list.every(r=>r.row.nom!=='A'))
  const o=office.chart(c);assert.deepEqual(o.rows.slice(0,3).map(r=>[r.row.nom,r.depth]),[['A',0],['B',1],['C',2]]);assert.equal(o.loops.length,2);assert.equal(o.rows.length,5)
  const loan={id:1,objet:'Prêt',personne:2,unitaire:100000},plan=office.repay(loan,3,'2026-11');assert.deepEqual(plan.map(p=>[p.mois,p.unitaire]),[['2026-11-01',33333],['2026-12-01',33333],['2027-01-01',33334]]);assert.throws(()=>office.repay(loan,0,'2026-11'))
  const v=make([['variables',{objet:'Prêt',personne:2,nature:'Prêt au salarié',mois:'2026-05-01',unitaire:100000,etat:'Validé'}],...plan.map((p,i)=>['variables',{...p,etat:i?'À valider':'Validé'}])]);assert.equal(v.get('variables','restant',v.rows('variables')[0]),66667)
})
