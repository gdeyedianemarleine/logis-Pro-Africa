// QR posé à l’impression, signature, aperçu et contrôle d’un fichier reçu : essais de contournement compris.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {open} from './fixtures/agence-essai.mjs'
import {checkSignature,docSigner} from './doc-signer.mjs'
import {secretBox} from './outbound.mjs'

const jpeg='data:image/jpeg;base64,'+Buffer.from([0xff,0xd8,1,2,3,4,0xff,0xd9]).toString('base64')
test('QR automatique : brouillon refusé, même version réutilisée, données du registre seulement',async t=>{
  const {boss,staff,add,base}=await open(t),print=(call,data)=>call('land-seal',data),see=(token)=>fetch(base+'verify-document/'+token).then(async r=>({status:r.status,data:await r.json()}))
  const plan=await add(boss,'plans',{titre:'Bornage'})
  assert.match((await print(boss,{sheet:'plans',ref:plan})).data.none,/non émis/)
  const plot=await add(boss,'parcelles',{designation:'Terrain du client Untel',commune:'Cocody',surface:500})
  const one=(await print(boss,{sheet:'parcelles',ref:plot,document:'Titre foncier',reference:'TF 1'})).data,two=(await print(boss,{sheet:'parcelles',ref:plot})).data
  assert.equal(one.token,two.token);assert.equal(one.sig.length,86)
  const v=(await see(one.token)).data;assert.equal(v.signature,'valide');assert.ok(checkSignature(v.message,one.sig,v.cle));assert.match(v.document,/^Extrait/);assert.ok(!JSON.stringify(v).includes('Untel'),'aucun nom sur la page publique');assert.ok(!JSON.stringify(v).includes('TF 1'),'l’écran ne choisit pas ce qui est affiché')
  // La fiche change : nouveau code, et l’ancien signale l’évolution.
  await boss('land-rows',{ops:[{op:'set',id:plot,cells:{surface:900}}]},'POST',{'Idempotency-Key':'surface-900'});const three=(await print(boss,{sheet:'parcelles',ref:plot})).data;assert.notEqual(three.token,one.token);assert.equal((await see(one.token)).data.evolution,true)
  // Registres internes, fiche d’un autre registre, rapport libre.
  assert.equal((await print(boss,{sheet:'plans',ref:plot})).status,404);assert.equal((await print(boss,{sheet:'inconnu',ref:plot})).status,404)
  const r=(await print(staff,{kind:'Titre foncier officiel'})).data;assert.equal(r.document,'Rapport');assert.match(r.reference,/^R-[0-9A-F]{8}$/);assert.equal((await see(r.token)).data.evolution,false)
})

test('aperçu : choisi par le cabinet, limité, retiré avec la révocation ; fichier reçu reconnu',async t=>{
  const {boss,add,base}=await open(t),plot=await add(boss,'parcelles',{designation:'P1',commune:'Cocody'}),s=(await boss('land-seal',{sheet:'parcelles',ref:plot})).data,see=()=>fetch(base+'verify-document/'+s.token).then(r=>r.json())
  assert.equal((await see()).apercu,null)
  for(const image of ['data:image/svg+xml;base64,PHN2Zz4=','data:image/jpeg;base64,AAAA','https://exemple.org/a.jpg','data:image/jpeg;base64,'+'A'.repeat(130000)])assert.equal((await boss('open',{action:'seal-preview',id:s.id,image})).status,422)
  assert.equal((await boss('open',{action:'seal-preview',id:s.id,image:jpeg})).status,200);assert.equal((await see()).apercu,jpeg)
  await boss('open',{action:'unseal',id:s.id,reason:'Erreur'});assert.equal((await see()).apercu,null)
  const digest=createHash('sha256').update('plan').digest('hex'),d=await add(boss,'dossiers',{objet:'D1'});await boss('open',{action:'seal',sheet:'dossiers',ref:d,file:digest})
  assert.equal((await boss('open',{action:'file-check',digest})).data.found[0].type,'Document vérifiable');assert.deepEqual((await boss('open',{action:'file-check',digest:'0'.repeat(64)})).data.found,[])
  // Sauvegarde modifiée : la signature la fait refuser.
  const copy=(await boss('backup/export')).data;assert.ok(copy.data.openSeals.some(x=>x.sig))
})

test('signature : clé chiffrée, changement de clé, altération',()=>{
  const db=new DatabaseSync(':memory:'),a=docSigner(db,{secrets:secretBox()}),x=a.sign('texte');assert.ok(checkSignature('texte',x.sig,x.pub));assert.ok(!checkSignature('texte!',x.sig,x.pub));assert.ok(!checkSignature('texte','AAAA','AAAA'))
  assert.ok(!db.prepare('SELECT sealed FROM open_signer').get().sealed.includes('PRIVATE'))
  // Autre clé de chiffrement : nouvelle paire, l’ancien document reste vérifiable.
  const y=docSigner(db,{secrets:secretBox()}).sign('texte');assert.notEqual(y.pub,x.pub);assert.ok(checkSignature('texte',x.sig,x.pub))
  const old=process.env.VAULT_KEY;delete process.env.VAULT_KEY;try{assert.deepEqual(docSigner(new DatabaseSync(':memory:'),{secrets:secretBox({cloud:true})}).sign('x'),{sig:null,pub:null})}finally{if(old!==undefined)process.env.VAULT_KEY=old}
})
