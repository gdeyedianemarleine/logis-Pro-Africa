// Coffre du cabinet et contrôle des documents : droits, chiffrement, altération, double visa, sauvegarde.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {open} from './fixtures/agence-essai.mjs'

const pdf=Buffer.from('%PDF-1.4 acte authentique').toString('base64')
test('coffre : direction seule, contenu chiffré, ouverture journalisée, altération signalée une fois',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'coffre-'));const path=join(dir,'a.sqlite');t.after(()=>{try{rmSync(dir,{recursive:true,force:true})}catch{}})
  const {boss,root,staff,add}=await open(t,path)
  assert.equal((await staff('land-vault')).status,403);assert.equal((await staff('land-vault',{action:'open',id:1})).status,403)
  const key=(await boss('land-vault',{action:'add',kind:'cle',label:'Service cadastral',secret:'secret-tres-long',expires:'2026-01-01'})).data.id,deed=(await boss('land-vault',{action:'add',kind:'acte',label:'Acte n° 12',name:'acte.pdf',file:pdf})).data.id
  for(const [bad,re] of [[{kind:'acte',label:'x',name:'acte.pdf',file:Buffer.from('MZ').toString('base64')},/Formats/],[{kind:'acte',label:'x',name:'../a.pdf',file:pdf},/Nom de fichier/],[{kind:'certificat',label:'x',name:'c.pem',file:pdf},/illisible/],[{kind:'autre',label:'x'},/type/]]){const r=await boss('land-vault',{action:'add',...bad});assert.equal(r.status,422);assert.match(r.data.error,re)}
  const list=(await boss('land-vault')).data;assert.ok(!JSON.stringify(list).includes('secret-tres-long')&&!('sealed' in list.items[0]));assert.ok(list.items.find(x=>x.id===key).days<0)
  assert.equal((await boss('land-vault',{action:'open',id:key})).data.secret,'secret-tres-long');assert.equal((await boss('land-vault',{action:'open',id:deed})).data.file,pdf)
  const db=new DatabaseSync(path);t.after(()=>{try{db.close()}catch{}})
  assert.ok(!db.prepare('SELECT sealed FROM office_vault WHERE id=?').get(key).sealed.includes(Buffer.from('secret-tres-long').toString('base64')))
  assert.equal(db.prepare("SELECT count(*) AS n FROM audit WHERE kind='office_vault' AND action='read'").get().n,2)
  // Altération directe dans la base : coffre et document signé.
  const plot=await add(boss,'parcelles',{designation:'P1',commune:'Cocody'}),s=(await boss('land-seal',{sheet:'parcelles',ref:plot})).data
  assert.equal((await boss('land-vault',{action:'watch'})).data.faults.length,0)
  db.prepare("UPDATE office_vault SET sealed=(SELECT sealed FROM office_vault WHERE id=?) WHERE id=?").run(key,deed);db.prepare("UPDATE open_seals SET face=replace(face,'Cocody','Plateau') WHERE id=?").run(s.id)
  for(let i=0;i<2;i++)assert.equal((await boss('land-vault',{action:'watch'})).data.faults.length,2)
  assert.equal((await boss('state')).data.landRows.filter(r=>r.sheet==='alertes'&&/^Document altéré/.test(r.cells.objet)).length,2)
  assert.equal((await boss('land-vault',{action:'open',id:deed})).status,409)
  // Double visa sur la suppression du coffre.
  await root('admin/users',{login:'adjoint',name:'Adjoint',role:'manager',agencyId:1,password:'MotDePasse!2026'});await boss('land-visa',{action:'rule',rule:'delete',active:true})
  assert.equal((await boss('land-vault/'+key,null,'DELETE')).status,428);assert.equal((await boss('land-visa',{action:'ask',kind:'officeVault',id:9999,reason:'essai'})).status,404)
  const ask=(await boss('land-visa',{action:'ask',kind:'officeVault',id:key,reason:'Service fermé'})).data;assert.equal((await boss('land-visa',{action:'approve',id:ask.id})).status,403);assert.equal((await root('land-visa',{action:'approve',id:ask.id})).status,200)
  assert.equal((await boss('land-vault')).data.items.length,1)
  const kept=(await root('backup/export')).data.data.officeVault;assert.equal(kept.length,1);assert.ok(kept[0].sealed)
})
