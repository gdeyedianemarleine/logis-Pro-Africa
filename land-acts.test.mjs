import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {createServer} from 'node:http'
import {application} from './server.mjs'
await import('./public/land-core.js');await import('./public/land-schema.js');await import('./public/land-office.js');await import('./public/land-acts.js')
const {landSheets:L,landActs:A,landOffice:office}=globalThis
const sha=t=>createHash('sha256').update(t,'utf8').digest('hex')
const make=(rows,today='2026-06-15')=>L.context(rows.map(([sheet,cells],i)=>({id:i+1,sheet,cells})),today)

async function agency(t){
  const app=await application(':memory:'),server=createServer((q,s)=>app.respond(q,s).catch(e=>{s.statusCode=e.status||500;s.end(JSON.stringify({error:e.message}))}))
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.close();app.close()})
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  const login=await fetch(url+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})}),cookie=login.headers.get('set-cookie').split(';')[0]
  let n=0
  const send=async(ops,status=200)=>{const r=await fetch(url+'land-rows',{method:'POST',headers:{cookie,'Content-Type':'application/json','Idempotency-Key':'essai-actes-'+(++n)},body:JSON.stringify({ops:[ops].flat()})}),v=await r.json();assert.equal(r.status,status,v.error);return status===200?v.rows[0]:v.error}
  return {app,url,cookie,send}
}
const pv={modele:'Palabre villageoise',titre:'Palabre essai',date:'2026-06-01',heure:'09:30',lieu:'Village essai',parties:'Chef Essai ; Chef de village ; Présent\nNotable Essai ; Notable ; Absent',contenu:'Village : Essai',etat:'À signer'}
const sign=(proces,empreinte,more={})=>{const c={proces,empreinte,nom:'Chef Essai',qualite:'Chef de village',action:'Signé',date:'2026-06-01',heure:'10:00',trace:'10,20 30,40;50,60 70,80',...more};return {op:'add',sheet:'signatures',cells:{...c,sceau:sha(L.signText(c))}}}

test('procès-verbal · contenu verrouillé, signature liée et clôture contrôlée par le serveur',async t=>{
  const {send}=await agency(t),mark=sha(L.pvText(pv))
  assert.match(await send({op:'add',sheet:'proces',cells:{...pv,empreinte:'0'.repeat(64)}},422),/empreinte/)
  const row=await send({op:'add',sheet:'proces',cells:{...pv,empreinte:mark}})
  assert.match(await send({op:'set',id:row.id,cells:{contenu:'Autre'}},409),/verrouillée/)
  assert.match(await send({op:'set',id:row.id,cells:{etat:'Clos',contenu:'Autre'}},409),/verrouillée/)
  assert.match(await send({op:'set',id:row.id,cells:{etat:'Brouillon'}},409),/verrouillée/)
  assert.match(await send({op:'set',id:row.id,cells:{etat:'Clos'}},422),/Chef Essai/)
  assert.match(await send(sign(row.id,mark,{nom:'Inconnu'}),422),/ne figure pas/)
  assert.match(await send(sign(row.id,'1'.repeat(64)),422),/n’est plus/)
  const bad=sign(row.id,mark);bad.cells.trace='1,2 3,4';assert.match(await send(bad,422),/Empreinte de la signature/)
  assert.match(await send(sign(row.id,mark,{trace:'<svg>'}),422),/Tracé/)
  const done=await send(sign(row.id,mark));assert.match(await send(sign(row.id,mark),422),/déjà signé/)
  assert.match(await send({op:'set',id:done.id,cells:{nom:'X'}},409),/définitive/);await send({op:'del',id:done.id},403)
  assert.equal((await send({op:'set',id:row.id,cells:{etat:'Clos'}})).cells.etat,'Clos')
  assert.match(await send({op:'set',id:row.id,cells:{etat:'Annulé',motif:'x'}},409),/verrouillée/)
  assert.match(await send(sign(row.id,mark,{nom:'Notable Essai',qualite:'Notable'}),422),/pas ouvert/)
})
test('procès-verbal · refus motivé et annulation motivée',async t=>{
  const {send}=await agency(t),mark=sha(L.pvText(pv)),row=await send({op:'add',sheet:'proces',cells:{...pv,empreinte:mark}})
  assert.match(await send(sign(row.id,mark,{action:'Refus de signer',trace:undefined}),422),/motif du refus/)
  await send(sign(row.id,mark,{action:'Refus de signer',trace:undefined,motif:'Limite contestée'}))
  assert.match(await send({op:'set',id:row.id,cells:{etat:'Annulé'}},422),/motif/)
  assert.equal((await send({op:'set',id:row.id,cells:{etat:'Annulé',motif:'Erreur de lieu'}})).cells.motif,'Erreur de lieu')
})
test('archives et dossiers · conservation et boucles refusées',async t=>{
  const {send}=await agency(t),a=await send({op:'add',sheet:'dossiers',cells:{objet:'Parent',procedure:'Approbation de lotissement'}}),b=await send({op:'add',sheet:'dossiers',cells:{objet:'Enfant',procedure:'ACD',parent:a.id}})
  assert.match(await send({op:'set',id:a.id,cells:{parent:b.id}},422),/boucle/)
  const x=await send({op:'add',sheet:'archives',cells:{piece:'ACD',dossier:b.id,debut:'2026-01-01',annees:10}})
  assert.match(await send({op:'del',id:b.id},409),/Archives/);assert.match(await send({op:'del',id:x.id},409),/01\/01\/2036/)
  assert.match(await send({op:'set',id:x.id,cells:{annees:1}},422),/raccourcie/);assert.match(await send({op:'set',id:x.id,cells:{dossier:null}},422),/détachée/);await send({op:'set',id:x.id,cells:{annees:12}})
})
test('modèles de PV · aller-retour du contenu et champs obligatoires',()=>{
  for(const model of Object.keys(A.models)){
    const v=Object.fromEntries(A.fields(model).map(f=>[f.label,f.type==='date'?'2026-07-01':f.options?f.options[0]:f.type==='long'?'Ligne 1 : a\nLigne 2\n  décalée':'Valeur : x']))
    assert.deepEqual(A.readContent(model,A.writeContent(model,v)),v,model);assert.deepEqual(A.gaps(model,v),[]);assert.ok(A.gaps(model,{}).length)
    assert.ok(L.sheets.proces.columns.find(c=>c.key==='modele').options.includes(model))
  }
  const list=[{nom:'A;B',qualite:'Riverain',presence:'Représenté',convoque:'01/06/2026',moyen:'Lettre',represente:'C',observation:'ligne\n2'}]
  assert.deepEqual(L.partiesOf(L.partiesText(list)),[{...list[0],nom:'A,B',observation:'ligne,2'}])
  assert.equal(A.pack([Array.from({length:9000},(_,i)=>[i%1000,(i*7)%333])]).length<=7600,true);assert.ok(L.strokesOk(A.pack([[[1,2],[90,80]],[[5,5]]])))
})
test('courriers · aucun blanc caché, modèle de l’agence prioritaire',()=>{
  const m=A.merge('{client} · {recepisse} · {autre}',{client:'Awa',recepisse:''});assert.equal(m.text,'Awa · [recepisse à compléter] · {autre}');assert.deepEqual(m.left,['recepisse'])
  const c=make([['modeles',{titre:'Le mien',usage:'Demande d’audience',texte:'x',actif:true}]]);assert.equal(A.letters(c).filter(l=>l.usage==='Demande d’audience').length,1);assert.equal(A.letters(c)[0].titre,'Le mien')
  // Les listes de mots annoncées dans le registre correspondent à l’écran.
  for(const l of A.standard)for(const [,k] of l.texte.matchAll(/\{([a-z]+)\}/g))assert.match(L.sheets.modeles.hint,new RegExp('\\{'+k+'\\}'))
})
test('délais · taux sur les dossiers terminés, moyenne et bureaux',()=>{
  const d=(commune,etape,obtenu)=>['dossiers',{objet:'x',procedure:'ACD',commune,etape,depot:'2026-01-01',obtenu}],c=make([d('Cocody','Obtenu','2026-01-11'),d('Cocody','Remis','2026-01-31'),d('Cocody','Abandonné'),d('Cocody','Déposé'),d('Songon','Déposé'),['passages',{bureau:'Mairie',dossier:1,entree:'2026-01-01',sortie:'2026-01-05'}],['passages',{bureau:'Mairie',dossier:1,entree:'2026-06-05'}]])
  const [a,b]=A.outcomes(c,{procedure:'ACD'});assert.equal(Math.round(a.taux),67);assert.equal(a.moyen,20);assert.equal(a.encours,1);assert.equal(a.fiable,false);assert.equal(b.taux,null)
  assert.deepEqual(A.offices(c)[0],{nom:'Mairie',passages:2,ouverts:1,rejets:0,attente:10,mesures:1,moyen:4,median:4})
})
test('familles, frais, pièces exigées et enquête publique',()=>{
  const c=make([['dossiers',{objet:'P',procedure:'Approbation de lotissement'}],['dossiers',{objet:'E',procedure:'ACD',parent:1,etape:'Obtenu',commune:'Cocody'}],['fraisdossier',{objet:'t',dossier:2,nature:'Timbre',montant:500,paye:'2026-01-01'}],['fraisdossier',{objet:'c',dossier:2,nature:'Prix de cession du terrain',montant:1500}],['exigences',{piece:'ACD ou Titre foncier',procedure:'ACD',obligatoire:'Obligatoire'}],['dossiers',{objet:'Z',procedure:'ACD'}],['pieces',{nom:'t',nature:'Titre foncier',dossier:6}],['enquetes',{objet:'q',ouverture:'2026-06-01',cloture:'2026-06-30'}],['observations',{objet:'o',enquete:8,date:'2026-06-02',sens:'Défavorable'}]])
  const f=A.family(c,1);assert.equal(f.total,2);assert.equal(f.frais,2000);assert.equal(f.paye,500);assert.deepEqual(A.roots(c).map(d=>d.id),[1,6]);assert.equal(c.get('dossiers','manquantes',c.rows('dossiers')[2]),'')
  assert.deepEqual(L.required({procedure:'ACD'},c),['ACD|Titre foncier']);assert.equal(c.get('enquetes','suivi',c.rows('enquetes')[0]),'En cours');assert.equal(c.get('enquetes','attente',c.rows('enquetes')[0]),1)
})
test('partage · fractions exactes et total contrôlé',()=>{
  const s=A.shares('A ; 1/3\nB ; 1/3\nC ; 1/3',100);assert.equal(s.exact,true);assert.equal(s.list.reduce((n,x)=>n+x.montant,0),100)
  assert.equal(A.shares('A ; 12,5 %\nB ; 7/8').exact,true);const bad=A.shares('A ; 1/2\nB ; 2/3',900);assert.equal(bad.over,true);assert.equal(bad.total,'7/6');assert.equal(bad.list[0].montant,null);assert.throws(()=>A.shares('A ; beaucoup'),/Ligne 1/)
})
test('honoraires par tranches',()=>{
  const b=A.brackets('10 000 000 ; 1,5\nau-delà ; 0,5',30000000);assert.deepEqual(b.lines.map(l=>l.montant),[150000,100000]);assert.equal(b.total,250000)
  assert.throws(()=>A.brackets('100 ; 1',200),/ne couvre pas/);assert.throws(()=>A.brackets('200 ; 1\n100 ; 1',50),/croissantes/)
})
test('expertise · coefficients, décote du titre, aménagements et trois valeurs',()=>{
  const c=make([['comparables',{reference:'r',commune:'Cocody',type:'Villa',surface:100,prix:10000000,date:'2024-02-01'}],['comparables',{reference:'s',commune:'Cocody',type:'Villa',surface:100,prix:12100000,date:'2026-02-01',quartier:'Q'}],['decotes',{titre:'Attestation villageoise',decote:20,justification:'x'}],['expertises',{objet:'e',commune:'Cocody',type:'Villa',surface:100,titre:'Attestation villageoise',cvue:10,decote:30,bati:50,construction:200000,vetuste:10,terrain:5000000}],['amenagements',{designation:'Forage',expertise:4,unitaire:1000000,vetuste:50}],['expertises',{objet:'f',commune:'Cocody',type:'Villa',surface:100,titre:'ACD',conteste:4}]])
  const [e,f]=c.rows('expertises'),g=k=>c.get('expertises',k,e);assert.equal(g('effet'),-20);assert.equal(g('coefficient'),.88);assert.equal(g('comparaison'),Math.round(110500*100*.88));assert.equal(g('liquidation'),Math.round(g('marche')*.7));assert.equal(g('cout'),5000000+9000000+500000);assert.equal(g('assurable'),11000000)
  const s=A.sideBySide(c,[e.id,f.id]);assert.ok(Math.abs(s.rows.find(r=>r.key==='comparaison').gaps[1]-(1/.88-1)*100)<.001);assert.equal(s.rows.find(r=>r.key==='commune').differs,false)
  const t=A.trend(c,{commune:'Cocody'});assert.deepEqual(t.list.map(x=>x.prix),[100000,null,121000]);assert.ok(Math.abs(t.growth-10)<1e-9);assert.equal(t.reliable,false)
  assert.ok(A.reserves(c,e).some(x=>/Aucune parcelle/.test(x)));assert.throws(()=>L.complete('expertises',{objet:'x',relecteur:2,auteur:2}),/autre personne/);assert.throws(()=>L.complete('expertises',{objet:'x',relecteur:2,etat:'Validée'}),/agrément/)
})
test('urbanisme et scénarios · règles saisies contrôlées, valeur du terrain admissible',()=>{
  const c=make([['regles',{reference:'CU',source:'x',niveaux:2,emprise:50,cos:1.2,voie:4}],['scenarios',{nom:'A',regle:1,surface:500,niveaux:2,emprise:200,rendement:80,construction:100000,honoraires:10,commerciaux:5,visee:20,prix:400000,foncier:20000000,voie:4}],['scenarios',{nom:'B',regle:1,surface:500,niveaux:5,emprise:300,voie:2}],['scenarios',{nom:'C'}]]),[a,b,d]=c.rows('scenarios'),g=(k,r=a)=>c.get('scenarios',k,r)
  assert.equal(g('plancherr'),600);assert.equal(g('vendable'),480);assert.equal(g('conformite'),'Conforme');assert.equal(g('recettes'),192000000);assert.equal(g('cout'),66000000+20000000+9600000);assert.equal(g('residuel'),192000000*.75-66000000)
  assert.equal(g('conformite',b),'Non conforme');assert.equal(g('motifs',b).split(' ; ').length,4);assert.equal(g('conformite',d),'Règles à saisir')
})
test('rural · agrément, blocs, cessions, indemnités et export du bailleur',()=>{
  const c=make([['operateurs',{nom:'OTA',agrement:'1',expire:'2026-01-01'}],['ruraux',{reference:'R',ota:1,surface:3000,enquete:'2025-06-01'}],['blocs',{nom:'b1',rural:2,surface:1200}],['cessions',{reference:'c',quittance:'q',attestation:'a',chef:'x',chefle:'2026-01-01'}],['baremes',{libelle:'b',nature:'Cultures',unite:'hectare',montant:1000,source:'Texte'}],['indemnites',{objet:'i',nature:'Cultures',bareme:5,quantite:3,etat:50}],['indemnites',{objet:'j',nature:'Préjudice moral',unitaire:9}]])
  const r=c.rows('ruraux')[0];assert.equal(c.get('operateurs','controle',c.rows('operateurs')[0]),'Expiré');assert.equal(c.get('ruraux','agrement',r),'À vérifier');assert.equal(c.get('ruraux','couvert',r),1200);assert.match(c.get('ruraux','controle',r),/PV d’ouverture/)
  assert.equal(c.get('cessions','manque',c.rows('cessions')[0]),'signature du comité');assert.deepEqual(c.rows('indemnites').map(i=>[c.get('indemnites','total',i),c.get('indemnites','controle',i)]),[[1500,'Documenté'],[9,'Source à préciser']])
  assert.deepEqual(A.exportRows(c,{registre:'ruraux',colonnes:'reference ; Code\nenquete ; Start\nid',dates:'AAAA-MM-JJ'}),[['Code','Start','id'],['R','2025-06-01',2]]);assert.throws(()=>A.exportRows(c,{registre:'ruraux',colonnes:'zzz ; a'}),/Colonne inconnue/)
})
test('lecture d’un QR · contenu décrit sans conclure',()=>{
  const q=A.describe('https://exemple.gouv.ci.piege.test/v?ref=12');assert.equal(q.hote,'exemple.gouv.ci.piege.test');assert.equal(q.official,false);assert.deepEqual(q.champs.at(-1),['ref','12'])
  assert.deepEqual(A.describe('N° : 45\nLot : 3').champs,[['N°','45'],['Lot','3']]);assert.deepEqual(A.spot('TITRE FONCIER N° 12345 Îlot 12 Lot 7 Superficie : 600 m²').map(x=>x[1]),['12345','12','7','600 m²'])
})

test('expertise validée · valeurs figées par le serveur, sources modifiées signalées, sauvegarde et restauration',async t=>{
  const {url,cookie,send}=await agency(t),add=(sheet,cells)=>send({op:'add',sheet,cells}),set=(id,cells,status)=>send({op:'set',id,cells},status)
  const call=async(path,body)=>{const r=await fetch(url+path,{method:body?'POST':'GET',headers:{cookie,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),v=await r.json();assert.equal(r.status,200,JSON.stringify(v).slice(0,300));return v}
  const rows=()=>call('land-rows'),open=async()=>{const c=L.context(await rows(),'2026-06-15');return {c,find:id=>c.rows('expertises').find(e=>e.id===id)}}
  const base={commune:'Essaiville',type:'Villa',surface:100},one=await add('comparables',{...base,reference:'A',prix:9e6,date:'2025-01-01'});await add('comparables',{...base,reference:'B',prix:12e6,date:'2025-02-01'})
  const grid=await add('decotes',{titre:'ACD',decote:10,justification:'Essai'}),pack=await add('portefeuilles',{nom:'Banque essai'})
  const e=await add('expertises',{...base,objet:'Rapport figé',titre:'ACD',cvue:10,decote:30,etat:'Brouillon'}),gear=await add('amenagements',{designation:'Forage',expertise:e.id,quantite:1,unitaire:500000})
  const calc=(o,id)=>Object.fromEntries(['references','median','effet','coefficient','comparaison','equipements','marche','assurable','liquidation'].map(k=>[k,o.c.get('expertises',k,o.find(id))]))
  const draft=calc(await open(),e.id);assert.ok(draft.marche>0);assert.equal(draft.references,2)
  assert.match(await set(e.id,{instantane:'faux'},422),/inconnue/)
  const done=await set(e.id,{etat:'Validée'}),snap=done.cells.instantane
  assert.ok(snap,'le serveur enregistre un instantané');assert.deepEqual(snap.comparables.map(x=>x.reference),['A','B']);assert.equal(snap.decotes[0].decote,10);assert.equal(snap.coefficients.cvue,10);assert.equal(snap.date,done.updatedAt)
  assert.equal(snap.empreinte,sha(L.snapshotText(snap)));assert.equal((await open()).c.get('expertises','gel',{...done.cells,id:e.id}),'Figées')
  // Les sources changent : le rapport, la comparaison et le portefeuille gardent leurs valeurs.
  await set(e.id,{portefeuille:pack.id});await set(one.id,{prix:30e6});await set(grid.id,{decote:50});await set(gear.id,{unitaire:9e6});await add('comparables',{...base,reference:'C',prix:80e6})
  const twin=await add('expertises',{...base,objet:'Contre-rapport',titre:'ACD',cvue:10,decote:30,conteste:e.id,etat:'Brouillon'})
  const check=async()=>{
    const o=await open(),row=o.find(e.id);assert.deepEqual(calc(o,e.id),draft);assert.equal(o.c.get('portefeuilles','marche',o.c.rows('portefeuilles')[0]),draft.marche);assert.equal(o.c.get('portefeuilles','forcee',o.c.rows('portefeuilles')[0]),draft.liquidation)
    const side=A.sideBySide(o.c,[e.id,twin.id]).rows.find(r=>r.key==='marche');assert.equal(side.cells[0],draft.marche);assert.notEqual(side.cells[1],draft.marche)
    assert.deepEqual(L.valuationDrift(row,o.c),['comparables','grille des décotes','aménagements']);assert.equal(o.c.get('expertises','gel',row),'Figées, sources modifiées');assert.equal(row.instantane.empreinte,sha(L.snapshotText(row.instantane)))
  }
  await check()
  for(const cells of [{surface:200},{etat:'En relecture'},{retenue:1}])assert.match(await set(e.id,cells,409),/nouvelle version/)
  await send({op:'del',id:e.id},409)
  // Sauvegarde, restauration, puis ancienne sauvegarde sans instantané.
  const copy=await call('backup/export');await add('comparables',{...base,reference:'D',prix:1e6})
  await call('backup/restore',{snapshot:copy,mode:'replace'});await check()
  const old=JSON.parse(JSON.stringify(copy));delete old.data.records.landRows.find(r=>r.id===e.id).cells.instantane;old.checksum=sha(JSON.stringify(old.data))
  await call('backup/restore',{snapshot:old,mode:'replace'})
  const past=await open(),row=past.find(e.id);assert.equal(past.c.get('expertises','gel',row),'Non figées');assert.ok(past.c.get('expertises','marche',row)>0);assert.deepEqual(L.valuationDrift(row,past.c),[])
})
