// Cloisonnement par succursale : chaque chemin de lecture et d’écriture a son essai.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {open} from './fixtures/agence-essai.mjs'

test('un compte voit sa succursale et les fiches communes, sans contournement',async t=>{
  const {boss,root,staff,agent,add}=await open(t)
  const set=(call,id,cells)=>call('land-rows',{ops:[{op:'set',id,cells}]}),rows=async call=>(await call('land-rows')).data,has=async(call,id)=>(await rows(call)).some(r=>r.id===id)
  // L’équipe : le compte « terrain » à Bouaké, une autre personne à Abidjan.
  const bouake=await add(boss,'personnel',{nom:'Essai Bouaké',compte:'terrain',agence:'Bouaké',actif:true}),abidjan=await add(boss,'personnel',{nom:'Essai Abidjan',agence:'Abidjan',actif:true})
  const file=await add(boss,'dossiers',{objet:'Dossier caché',agent:abidjan}),bill=await add(boss,'factures',{reference:'F-CACHEE',type:'Facture',ht:1000,etat:'Émise',dossier:file}),common=await add(boss,'parcelles',{designation:'Terrain commun'}),here=await add(boss,'dossiers',{objet:'Dossier de Bouaké',agent:bouake}),direct=await add(boss,'parcelles',{designation:'Terrain Abidjan',agence:'abidjan'})
  for(const id of [file,bill,common,here,direct])assert.ok(await has(staff,id),'sans la règle, tout est partagé')
  assert.equal((await staff('land-visa',{action:'rule',rule:'branch',active:true})).status,403)
  assert.equal((await boss('land-visa',{action:'rule',rule:'branch',active:true})).status,200)
  const seen=(await boss('land-visa')).data.branches;assert.equal(seen.find(b=>b.login==='terrain').branch,'Bouaké');assert.equal(seen.find(b=>b.login==='agence').lead,true);assert.equal((await staff('land-visa')).data.branches,undefined)
  // Lecture : registre, état complet et lien indirect par le dossier.
  for(const id of [file,bill,direct,abidjan])assert.equal(await has(staff,id),false,'caché '+id)
  for(const id of [common,here,bouake])assert.ok(await has(staff,id),'visible '+id)
  const state=JSON.stringify((await staff('state')).data);for(const word of ['Dossier caché','F-CACHEE','Terrain Abidjan'])assert.ok(!state.includes(word),word)
  for(const id of [file,bill,direct])for(const call of [boss,root])assert.ok(await has(call,id),'la direction voit tout')
  // Écriture : ni modification, ni suppression, ni lien vers une fiche cachée, ni nom dans le refus.
  assert.equal((await set(staff,file,{objet:'X'})).status,404)
  for(const ops of [[{op:'del',id:direct}],[{op:'add',sheet:'dossiers',cells:{objet:'Lié',parent:file}}],[{op:'set',id:here,cells:{parent:file}}]]){const r=await staff('land-rows',{ops});assert.ok([404,422].includes(r.status),JSON.stringify(r.data));assert.ok(!/caché|Abidjan/i.test(r.data.error))}
  const wrong=await set(staff,here,{objet:'X',agence:'Abidjan'});assert.equal(wrong.status,403);assert.equal((await rows(boss)).find(r=>r.id===here).cells.objet,'Dossier de Bouaké','rien n’est écrit')
  // Personne ne change lui-même de succursale.
  assert.equal((await set(staff,bouake,{agence:'Abidjan'})).status,403);assert.equal((await staff('land-rows',{ops:[{op:'add',sheet:'personnel',cells:{nom:'Double',compte:'terrain',agence:'Toutes',actif:true}}]})).status,403)
  // Une fiche créée sans lien suit la succursale de son auteur.
  const mine=await add(staff,'parcelles',{designation:'Créée à Bouaké'});assert.equal(await has(staff,mine),true)
  await root('admin/users',{login:'lagune',name:'Agent Abidjan',role:'foncier',agencyId:1,password:'MotDePasse!2026'});const other=agent();await other('auth/login',{login:'lagune',password:'MotDePasse!2026',space:'land'})
  assert.equal(await has(other,file),false,'compte sans fiche Équipe : fiches communes seulement');assert.ok(await has(other,common))
  assert.equal((await set(boss,abidjan,{compte:'lagune'})).status,200)
  assert.ok(await has(other,file));assert.ok(await has(other,bill));assert.ok(await has(other,direct));assert.equal(await has(other,mine),false);assert.equal(await has(other,here),false)
  // Double visa actif : le refus ne livre pas le nom de la fiche.
  await boss('land-visa',{action:'rule',rule:'delete',active:true});const refused=await staff('land-rows',{ops:[{op:'del',id:file}]});assert.equal(refused.status,404);const asked=await staff('land-visa',{action:'ask',reason:'Essai',ops:[{op:'del',id:file}]});assert.ok(asked.status>=400);assert.ok(!/caché/.test(JSON.stringify(asked.data)))
  // Autres routes.
  assert.equal((await staff('open')).status,403);assert.equal((await boss('open')).status,200)
  assert.equal((await staff('land-seal',{sheet:'factures',ref:bill})).status,404);assert.equal((await staff('trade',{action:'invite',dossier:file})).status,404);assert.equal((await staff('trade',{action:'receipt',id:file})).status,404)
  assert.equal((await staff('land-exports',{view:file})).status,404)
  // « Toutes » : un compte du siège voit tout. Deux fiches pour un compte : fiches communes seulement.
  await set(boss,bouake,{agence:'toutes'});assert.ok(await has(staff,file))
  await set(boss,bouake,{agence:'Bouaké'});await add(boss,'personnel',{nom:'Doublon',compte:'terrain',agence:'Abidjan',actif:true});assert.equal(await has(staff,file),false);assert.equal(await has(staff,here),false)
  // La règle retirée, tout redevient partagé.
  assert.equal((await boss('land-visa',{action:'rule',rule:'branch',active:false})).status,200);assert.ok(await has(staff,file))
})

test('les liens de paiement et l’assistant suivent le cloisonnement',async t=>{
  const {boss,root,agent,add}=await open(t)
  await root('admin/users',{login:'caissier',name:'Caisse Essai',role:'comptable',agencyId:1,password:'MotDePasse!2026'});const desk=agent();await desk('auth/login',{login:'caissier',password:'MotDePasse!2026',space:'land'})
  await add(boss,'personnel',{nom:'Caisse Bouaké',compte:'caissier',agence:'Bouaké',actif:true});const far=await add(boss,'personnel',{nom:'Vente Abidjan',agence:'Abidjan',actif:true})
  const bill=await add(boss,'factures',{reference:'F-PAY',type:'Facture',ht:5000,etat:'Émise',agent:far}).catch(async()=>add(boss,'factures',{reference:'F-PAY',type:'Facture',ht:5000,etat:'Émise',dossier:await add(boss,'dossiers',{objet:'Lointain',agent:far})}))
  assert.equal((await desk('pay-links',{action:'quote',area:'facture',target:bill})).status,200)
  await boss('land-visa',{action:'rule',rule:'branch',active:true})
  assert.equal((await desk('pay-links',{action:'quote',area:'facture',target:bill})).status,404);assert.equal((await boss('pay-links',{action:'quote',area:'facture',target:bill})).status,200)
  const find=async call=>(await call('assistant-query',{action:'records',q:'F-PAY'})).data.records.length;assert.equal(await find(boss),1);assert.equal(await find(desk),0)
  assert.equal((await boss('assistant-query',{action:'preview',records:['l:'+bill]})).status,200);assert.equal((await desk('assistant-query',{action:'preview',records:['l:'+bill]})).status,404)
})
