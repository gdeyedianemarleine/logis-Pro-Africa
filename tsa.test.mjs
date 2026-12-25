// Horodatage RFC 3161 contrôlé avec une autorité OpenSSL créée pour l’essai. Aucun appel réseau.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {request,tokenOf,verifyToken,readRoots} from './tsa.mjs'
import {landStamps,attachStamps,restoreStamps} from './land-stamps.mjs'
import {createJobs} from './jobs.mjs'

let have=true;try{execFileSync('openssl',['version'],{stdio:'pipe'})}catch{have=false}
const skip=have?false:'OpenSSL absent de ce poste',sha=v=>createHash('sha256').update(v).digest('hex')
// kind : usage du certificat signataire ; alg : clé ; hash : empreinte de signature.
function authority(t,{alg='rsa',usage='critical,timeStamping',days=30,hash='sha256'}={}){
  const dir=mkdtempSync(join(tmpdir(),'tsa-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const run=(...a)=>execFileSync('openssl',a,{cwd:dir,stdio:'pipe',env:{...process.env,OPENSSL_CONF:join(dir,'c.cnf')}})
  writeFileSync(join(dir,'serial'),'01')
  writeFileSync(join(dir,'c.cnf'),`[req]
distinguished_name=dn
prompt=no
[dn]
CN=Autorite de test
[ca]
basicConstraints=critical,CA:TRUE
keyUsage=critical,keyCertSign
subjectKeyIdentifier=hash
[leaf]
basicConstraints=CA:FALSE
${usage?'extendedKeyUsage='+usage:''}
subjectKeyIdentifier=hash
[tsa]
default_tsa=t
[t]
serial=serial
signer_digest=${hash}
default_policy=1.2.3.4.1
digests=sha256,sha384,sha512
accuracy=secs:1
ess_cert_id_chain=no
ess_cert_id_alg=sha256
`)
  const key=out=>alg==='rsa'?run('genrsa','-out',out,'2048'):run('ecparam','-name','prime256v1','-genkey','-noout','-out',out)
  key('ca.key');run('req','-x509','-new','-key','ca.key','-subj','/CN=Racine de test','-days','3650','-extensions','ca','-config','c.cnf','-out','ca.pem')
  key('t.key');run('req','-new','-key','t.key','-subj','/CN=Horodatage de test','-config','c.cnf','-out','t.csr')
  run('x509','-req','-in','t.csr','-CA','ca.pem','-CAkey','ca.key','-CAcreateserial','-days',String(days),'-extfile','c.cnf','-extensions','leaf','-out','t.pem')
  return {dir,run,root:readFileSync(join(dir,'ca.pem'),'utf8'),sign(body){writeFileSync(join(dir,'q'),body);run('ts','-reply','-config','c.cnf','-queryfile','q','-signer','t.pem','-inkey','t.key','-out','r');return readFileSync(join(dir,'r'))}}
}

test('jeton : contrôle complet, puis refus de chaque altération',{skip},t=>{
  const a=authority(t),roots=readRoots(a.root),digest=sha('plan de bornage'),q=request(digest),reply=a.sign(q.body),token=tokenOf(reply)
  const v=verifyToken(token,{digest,nonce:q.nonce,roots});assert.equal(v.authority,'Horodatage de test');assert.equal(v.root,'Racine de test');assert.equal(v.policy,'1.2.3.4.1');assert.ok(Math.abs(Date.parse(v.time)-Date.now())<60000)
  // Même verdict qu’OpenSSL sur le même jeton.
  writeFileSync(join(a.dir,'d'),'plan de bornage');writeFileSync(join(a.dir,'k'),token);assert.match(a.run('ts','-verify','-token_in','-in','k','-data','d','-CAfile','ca.pem').toString(),/OK/)
  const no=(b,o,re)=>assert.throws(()=>verifyToken(b,{digest,nonce:q.nonce,roots,...o}),re)
  no(token,{digest:sha('autre')},/autre fichier/);no(token,{nonce:'40'+'00'.repeat(15)},/ne correspond pas/);no(token,{roots:undefined},/racine reconnue/);no(token,{roots:readRoots(authority(t).root)},/racine reconnue/)
  // Chaque octet compte, sauf les champs que la norme ne signe pas : l’heure et l’empreinte ne peuvent jamais changer.
  let accepted=0
  for(let i=0;i<token.length;i+=3){const b=Buffer.from(token);b[i]^=1;try{const r=verifyToken(b,{digest,nonce:q.nonce,roots});accepted++;assert.deepEqual([r.time,r.digest,r.authority],[v.time,v.digest,v.authority])}catch(e){if(e.code==='ERR_ASSERTION')throw e;assert.equal(e.status,422,'octet '+i+' : '+e.message)}}
  assert.ok(accepted<20,accepted+' altérations sans effet')
  no(token.subarray(0,-1),{},/tronqué/);no(Buffer.concat([token,Buffer.from([0])]),{},/trop/);no(Buffer.from('3080'+'00'.repeat(10),'hex'),{},/Longueur|Structure/)
})

test('certificats refusés : autre usage, usage non critique ; ECDSA et SHA-512 acceptés',{skip},t=>{
  const digest=sha('x')
  for(const o of [{alg:'ec'},{hash:'sha512'}]){const a=authority(t,o),q=request(digest);assert.equal(verifyToken(tokenOf(a.sign(q.body)),{digest,nonce:q.nonce,roots:readRoots(a.root)}).digest,digest)}
  // OpenSSL refuse de signer avec un certificat inadapté : le jeton n’existe pas.
  const a=authority(t,{usage:'serverAuth'});assert.throws(()=>a.sign(request(digest).body))
  assert.throws(()=>readRoots('texte'),/PEM/);const b=authority(t);assert.throws(()=>readRoots(readFileSync(join(b.dir,'t.pem'),'utf8')),/autorité/)
  assert.throws(()=>tokenOf(Buffer.from('30053003020102','hex')),/refusé la demande/)
})

test('registre : réglage essayé, preuves automatiques, réessai, sauvegarde sans date inventée',{skip},async t=>{
  const a=authority(t),db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec('CREATE TABLE audit(action,kind,id,actor)')
  let up=true,fake=null;const sent=[],jobs=createJobs(db),user={login:'dir',name:'Direction'}
  const rows=[{id:7,sheet:'verifications',cells:{objet:'Titre',plateforme:'SIGFU',parcelle:3,resultat:'Conforme',date:'2026-12-01'}},{id:3,sheet:'parcelles',cells:{designation:'Lot 4',proprietaire:55}}]
  const s=landStamps(db,{jobs,list:()=>rows,head:()=>({seq:1,digest:'a'.repeat(64)}),send:async(url,body)=>{sent.push(body);if(!up)throw Error('panne');return {status:200,bytes:fake||a.sign(body)}}})
  await assert.rejects(s.file({digest:sha('a'),label:'A'},user),/Choisissez d’abord/)
  for(const url of ['http://exemple.org/tsa','https://127.0.0.1/tsa','https://serveur.local/tsa'])await assert.rejects(s.set({url,roots:a.root,auto:true},user))
  await assert.rejects(s.set({url:'https://exemple.org/tsa',roots:'',auto:true},user),/racine reconnue/);assert.equal(s.state(),null)
  await s.set({url:'https://exemple.org/tsa',roots:a.root,auto:true},user);assert.equal(s.state().host,'exemple.org')
  const one=await s.file({digest:sha('a'),label:'A'},user);assert.equal((await s.file({digest:sha('a'),label:'A'},user)).id,one.id,'pas de doublon');assert.equal((await s.recheck(one.id)).ok,true);assert.equal(s.list()[0].revocation.etat,'inconnu','aucune adresse de contrôle dans ce certificat')
  // Rejouer une ancienne réponse : le nonce la fait refuser.
  fake=a.sign(request(sha('b')).body);await assert.rejects(s.file({digest:sha('b'),label:'B'},user),/ne correspond pas/);fake=null
  // Panne : la vérification reste dans la file, puis elle est datée sans nom de propriétaire.
  up=false;s.queue('verifications',7);await jobs.run({horodatage:s.follow});assert.equal(jobs.list().length,1);up=true
  db.exec('UPDATE jobs SET next=0');await jobs.run({horodatage:s.follow});assert.equal(jobs.list().length,0)
  const got=s.list()[0];assert.match(got.label,/SIGFU · Titre/);const p=s.give(got.id);assert.equal(sha(p.json),got.digest);assert.ok(!p.json.includes('proprietaire'));assert.ok(!Buffer.concat(sent).includes('SIGFU'),'seule l’empreinte part')
  s.daily();await jobs.run({horodatage:s.follow});assert.deepEqual(s.heads(h=>h==='a'.repeat(64)).missing,[]);assert.equal(s.heads(()=>false).missing.length,1,'journal réécrit : visible')
  s.daily();assert.equal(jobs.list().length,0,'une fois par jour')
  // Document vérifiable : date liée au jeton du QR, pas à son numéro. Une vérification modifiée est datée de nouveau.
  db.exec("CREATE TABLE open_seals(id INTEGER PRIMARY KEY,token TEXT,sheet TEXT,ref INTEGER,face TEXT,state TEXT,file TEXT,created TEXT,author TEXT)")
  const seal=(id,token)=>db.prepare("INSERT INTO open_seals VALUES(?,?,'plans',1,?,'x',NULL,'2026-12-01','dir')").run(id,token,JSON.stringify({document:'Plan',reference:'P1'}))
  seal(1,'1.aaa');s.queue('open_seals',1);await jobs.run({horodatage:s.follow});assert.match(s.ofSeal('1.aaa').autorite,/Horodatage de test/);assert.ok(Date.parse(s.ofSeal('1.aaa').date));db.exec('DELETE FROM open_seals');seal(1,'1.bbb');assert.equal(s.ofSeal('1.bbb'),null)
  const n=s.list().length;s.queue('verifications',7);await jobs.run({horodatage:s.follow});assert.equal(s.list().length,n);rows[0].cells.resultat='Discordance';s.queue('verifications',7);await jobs.run({horodatage:s.follow});assert.equal(s.list().length,n+1)
  // Restauration : la date vient du jeton, pas du texte de la sauvegarde.
  const data={};attachStamps(db,data);const copy=new DatabaseSync(':memory:');t.after(()=>copy.close());copy.exec('CREATE TABLE audit(action,kind,id,actor)');const c=landStamps(copy,{jobs:createJobs(copy),list:()=>[],head:()=>null,send:async(u,b)=>({status:200,bytes:a.sign(b)})})
  await c.set({url:'https://exemple.org/tsa',roots:a.root,auto:false},user);restoreStamps(copy,data.openStamps.map(r=>({...r,time:'2001-01-01T00:00:00.000Z'})));assert.equal(c.list().at(-1).time,one.time)
  assert.throws(()=>restoreStamps(copy,[{...data.openStamps[1],body:'{}'}]),/invalide/);restoreStamps(copy,undefined)
})
