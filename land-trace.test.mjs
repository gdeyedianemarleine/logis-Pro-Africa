// Trace hors ligne, empreinte des fichiers sortis et coffre de bout en bout : droits, unicité, sauvegarde.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {open} from './fixtures/agence-essai.mjs'
import './public/land-e2e.js'

const key=()=>randomBytes(12).toString('hex'),at='2026-12-20T08:30:00.000Z',sha=v=>createHash('sha256').update(v).digest('hex')
const lines=async boss=>(await boss('open',{action:'audit-export'})).data.lignes
test('hors ligne : une seule fois, compte de la session, heure de l’appareil dite, droits relus',async t=>{
  const {boss,root,staff,agent,add}=await open(t),plot=await add(boss,'parcelles',{designation:'P1',commune:'Cocody'}),a={view:plot,at,key:key()}
  // Sans la règle, une ouverture n’est pas notée ; un fichier sorti l’est toujours.
  assert.deepEqual((await staff('land-exports',{offline:[a]})).data,{ok:true,recues:1,inscrites:0})
  await boss('land-visa',{action:'rule',rule:'trace',active:true})
  const batch=[a,{list:'parcelles',at,key:key()},{view:99999,at,key:key()},{list:'couts',at,key:key()},{name:'sage.csv',digest:sha('x'),at,key:key()},{more:4,at,key:key()}]
  const first=await staff('land-exports',{offline:batch});assert.deepEqual(first.data,{ok:true,recues:6,inscrites:6});assert.equal((await staff('land-exports',{offline:batch})).data.inscrites,0,'renvoi ignoré')
  const seen=(await lines(boss)).filter(l=>/hors ligne/.test(l.id)&&l.kind.startsWith('land'));assert.equal(seen.length,6);assert.ok(seen.every(l=>l.actor==='terrain'&&l.id.includes('heure de l’appareil '+at)&&!l.at.startsWith('2026-12-20T08')))
  assert.ok(seen.find(l=>l.kind==='landRows'&&l.id.startsWith(plot+' · hors ligne')));assert.equal(seen.filter(l=>/accès refusé au retour/.test(l.id)).length,2)
  for(const bad of [[],[{}],[{view:1,at}],[{view:1,list:'parcelles',at,key:key()}],[{view:1,at:'hier',key:key()}],[{name:'x',digest:'zz',at,key:key()}],[{list:'a b',at,key:key()}],Array(101).fill(a)])assert.equal((await staff('land-exports',{offline:bad})).status,422)
  assert.equal((await agent()('land-exports',{offline:[a]})).status,401)
  // Quinze fichiers sortis hors ligne : la direction reçoit la même alerte qu’en ligne.
  assert.equal((await staff('land-exports',{offline:Array.from({length:15},(_,i)=>({name:'f'+i,at,key:key()}))})).data.alert,true);assert.ok((await boss('state')).data.landRows.some(r=>r.sheet==='alertes'&&/hors ligne/.test(r.cells.objet)))
  assert.equal((await boss('open',{action:'audit-verify'})).data.ok,true)
})
test('fichier comptable retrouvé par son empreinte, par la direction seulement',async t=>{
  const {boss,staff}=await open(t),digest=sha('\ufeffjournal;1')
  assert.equal((await boss('land-exports',{name:'journal-sage.csv',digest})).status,200);assert.equal((await staff('land-exports',{name:'copie.csv',digest,})).status,200);assert.equal((await boss('land-exports',{name:'x',digest:'%'})).status,422)
  const found=(await boss('open',{action:'file-check',digest})).data.found;assert.deepEqual(found.map(f=>[f.nom,f.compte]),[['copie.csv','terrain'],['journal-sage.csv','agence']]);assert.ok(Number.isFinite(Date.parse(found[0].date)))
  assert.deepEqual((await staff('open',{action:'file-check',digest})).data.found,[]);assert.deepEqual((await boss('open',{action:'file-check',digest:sha('autre')})).data.found,[])
})
test('coffre de bout en bout : rien de clair au serveur, contrôle, sauvegarde et anciens éléments',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'e2e-')),path=join(dir,'a.sqlite');let db,next
  const phrase='Quatre mots choisis à Bouaké',bytes=new Uint8Array(Buffer.from('%PDF-1.4 acte très confidentiel')),name='acte-zyx-secret.pdf'
  const sealed=await landE2e.lock(phrase,{name,mime:'application/pdf',bytes});assert.equal(sealed.e2e.rounds,600000);assert.ok(!JSON.stringify(sealed).includes('zyx-secret'))
  const {boss,root,stop}=await open(t,path)
  // Après l’arrêt du serveur : Windows n’efface pas un fichier encore ouvert.
  t.after(()=>{try{db.close()}catch{};try{next.stop()}catch{};rmSync(dir,{recursive:true,force:true})})
  const old=(await boss('land-vault',{action:'add',kind:'cle',label:'Ancien',secret:'valeur-ancienne'})).data.id
  const add=more=>boss('land-vault',{action:'add',kind:'acte',label:'Acte scellé',...sealed,...more})
  for(const more of [{name},{secret:'abcd'},{mime:'application/pdf'},{e2e:{...sealed.e2e,rounds:1000}},{e2e:{...sealed.e2e,salt:'AA=='}},{e2e:null},{file:'AAAA'}])assert.equal((await add(more)).status,422,JSON.stringify(more).slice(0,60))
  const id=(await add({})).data.id,item=(await boss('land-vault')).data.items.find(x=>x.id===id);assert.equal(item.e2e,true);assert.equal(item.name,null)
  const got=(await boss('land-vault',{action:'open',id})).data;assert.deepEqual(Object.keys(got).sort(),['e2e','file'])
  const clear=await landE2e.open(phrase,got);assert.equal(clear.name,name);assert.deepEqual(Buffer.from(clear.bytes),Buffer.from(bytes))
  await assert.rejects(landE2e.open(phrase+'.',got),/incorrecte/);const bent=Buffer.from(got.file,'base64');bent[9]^=1;await assert.rejects(landE2e.open(phrase,{...got,file:bent.toString('base64')}),/incorrecte/);await assert.rejects(landE2e.open(phrase,{...got,e2e:{...got.e2e,rounds:600001}}),/incorrecte/)
  await assert.rejects(landE2e.lock('court',{bytes}),/12 caractères/);await assert.rejects(landE2e.lock('aaaaaaaaaaaaaaaa',{bytes}),/simple/)
  assert.equal((await boss('land-vault',{action:'open',id:old})).data.secret,'valeur-ancienne')
  assert.equal((await boss('land-vault',{action:'watch'})).data.faults.length,0)
  db=new DatabaseSync(path);db.prepare('UPDATE office_vault SET sha=? WHERE id=?').run('0'.repeat(64),id);assert.equal((await boss('land-vault',{action:'watch'})).data.faults.length,1)
  const good=createHash('sha256').update(Buffer.from(got.file,'base64')).digest('hex');db.prepare('UPDATE office_vault SET sha=? WHERE id=?').run(good,id)
  // Aller et retour par une sauvegarde : effacé, restauré, puis rouvert avec la phrase.
  const snapshot=(await root('backup/export')).data;assert.ok(!JSON.stringify(snapshot).includes('zyx-secret'));db.prepare('DELETE FROM office_vault WHERE id=?').run(id)
  const back=await root('backup/restore',{snapshot,mode:'replace'});assert.equal(back.status,200,JSON.stringify(back.data));const again=(await boss('land-vault')).data.items.find(x=>x.e2e)
  assert.equal((await landE2e.open(phrase,(await boss('land-vault',{action:'open',id:again.id})).data)).name,name)
  // Une base d’avant cette version reçoit la colonne au démarrage, sans toucher aux éléments.
  stop();db.exec('DELETE FROM office_vault WHERE e2e IS NOT NULL;ALTER TABLE office_vault DROP COLUMN e2e');db.close();next=await open(t,path);assert.equal((await next.boss('land-vault',{action:'open',id:old})).data.secret,'valeur-ancienne')
})
