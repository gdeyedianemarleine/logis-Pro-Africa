// Second stockage et essai de restauration, avec un stockage S3 local. Aucun appel réseau.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {expired,copyConfig} from './backup-copies.mjs'
import {open} from './fixtures/agence-essai.mjs'

async function bucket(t){
  const box=new Map(),state={down:false}
  const s=createServer(async(q,r)=>{
    const parts=[];for await(const x of q)parts.push(x);if(state.down)return r.writeHead(503).end()
    const u=new URL(q.url,'http://x');assert.match(q.headers.authorization||'',/^AWS4-HMAC-SHA256 /)
    if(q.method==='GET'&&u.searchParams.has('list-type')){const p=u.searchParams.get('prefix'),all=[...box.keys()].map(k=>k.slice(8)).filter(k=>k.startsWith(p)).sort(),from=+(u.searchParams.get('continuation-token')||0);return r.end('<R><IsTruncated>'+(from+2<all.length)+'</IsTruncated>'+all.slice(from,from+2).map(k=>'<Key>'+k+'</Key>').join('')+(from+2<all.length?'<NextContinuationToken>'+(from+2)+'</NextContinuationToken>':'')+'</R>')}
    if(q.method==='PUT'){box.set(u.pathname,Buffer.concat(parts));return r.end()}
    if(q.method==='DELETE'){box.delete(u.pathname);return r.writeHead(204).end()}
    box.has(u.pathname)?r.end(box.get(u.pathname)):r.writeHead(404).end()
  });s.listen(0,'127.0.0.1');await once(s,'listening');t.after(()=>{s.closeAllConnections();s.close()})
  const env={BACKUP_S3_ENDPOINT:'http://127.0.0.1:'+s.address().port,BACKUP_S3_BUCKET:'copies',BACKUP_S3_ACCESS_KEY_ID:'a',BACKUP_S3_SECRET_ACCESS_KEY:'b',VAULT_KEY:'d'.repeat(64)}
  for(const [k,v] of Object.entries(env)){const old=process.env[k];process.env[k]=v;t.after(()=>{if(old===undefined)delete process.env[k];else process.env[k]=old})}
  return {box,state}
}
test('conservation : 48 heures, puis un jour, puis un mois',()=>{
  const now=Date.parse('2026-12-23T12:00:00Z'),key=h=>'agence-1/sauvegardes/'+new Date(now-h*3600000).toISOString().slice(0,19).replace(/:/g,'-')+'Z.lpb'
  const keys=Array.from({length:24*400},(_,h)=>key(h)),gone=new Set(expired(keys,now)),left=keys.filter(k=>!gone.has(k))
  assert.ok(keys.slice(0,48).every(k=>!gone.has(k)));assert.ok(left.length>=48+28+10&&left.length<=48+31+13,String(left.length));assert.deepEqual(expired(['agence-1/sauvegardes/autre.txt'],now),[])
  assert.match(copyConfig({BACKUP_S3_ENDPOINT:'https://s3.exemple.org'}).reason,/BACKUP_S3_BUCKET/)
})
test('copie relue, essai sur base jetable, altération, panne, reprise par le script',async t=>{
  const {box,state}=await bucket(t),{boss,staff,add,stop}=await open(t);await add(boss,'parcelles',{designation:'Avant copie'});await boss('land-vault',{action:'add',kind:'cle',label:'Clé',secret:'valeur'})
  assert.equal((await staff('backup/copies')).status,403)
  const one=await boss('backup/copies',{action:'copy'});assert.equal(one.status,200,JSON.stringify(one.data));assert.equal(box.size,1);const [url,bytes]=[...box][0];assert.match(url,/^\/copies\/agence-1\/sauvegardes\/\d{4}-/);assert.ok(!bytes.includes('Avant copie'))
  const rows=(await boss('state')).data.landRows.length
  const d=(await boss('backup/copies',{action:'drill'})).data.drills[0];assert.equal(d.ok,1,JSON.stringify(d.report));assert.ok(d.report.total>50,JSON.stringify(d.report));assert.ok(d.report.documents>=1);assert.equal((await boss('state')).data.landRows.length,rows,'la base réelle ne change pas')
  // Un octet changé chez l’hébergeur : essai échoué et dit comme tel.
  const bad=Buffer.from(bytes);bad[100]^=1;box.set(url,bad);const f=(await boss('backup/copies',{action:'drill'})).data.drills[0];assert.equal(f.ok,0);assert.match(f.report.error,/altérée/);box.set(url,bytes)
  state.down=true;assert.equal((await boss('backup/copies',{action:'copy'})).status,502);assert.match((await boss('backup/copies')).data.trouble.text,/503/);state.down=false
  // Reprise : le script rend une sauvegarde acceptée par l’écran de restauration.
  const dir=mkdtempSync(join(tmpdir(),'reprise-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const file=join(dir,'s.json')
  await promisify(execFile)(process.execPath,['scripts/restaurer-copie.mjs','agence','1',file],{env:process.env});const check=await boss('backup/restore',{snapshot:JSON.parse(readFileSync(file,'utf8')),mode:'dry-run'});assert.equal(check.status,200)
  await assert.rejects(promisify(execFile)(process.execPath,['scripts/restaurer-copie.mjs','agence','1',file],{env:process.env}),'n’écrase pas un fichier')
})
test('copie de la base des comptes : lisible et complète',async t=>{
  const {createAuth}=await import('./auth.mjs'),dir=mkdtempSync(join(tmpdir(),'comptes-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const auth=await createAuth({path:join(dir,'a.sqlite'),production:false,agencyName:'Essai'}),bytes=auth.dump(join(dir,'tmp'));auth.close()
  const {writeFileSync,existsSync}=await import('node:fs');assert.ok(!existsSync(join(dir,'tmp')));writeFileSync(join(dir,'b.sqlite'),bytes);const db=new DatabaseSync(join(dir,'b.sqlite'));assert.ok(db.prepare('SELECT count(*) AS n FROM users').get().n>0);db.close()
})
