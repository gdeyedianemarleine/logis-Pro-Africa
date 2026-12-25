// Révocation contrôlée par CRL et OCSP auprès d’une autorité OpenSSL créée pour l’essai, sur cette machine seulement.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {request,tokenOf,examine,readRoots,certificate} from './tsa.mjs'
import {revocation,readCrl,readOcsp,ocspRequest,addresses} from './revocation.mjs'
import {landStamps} from './land-stamps.mjs'
import {createJobs} from './jobs.mjs'
import {X509Certificate} from 'node:crypto'

let have=true;try{execFileSync('openssl',['version'],{stdio:'pipe'})}catch{have=false}
const skip=have?false:'OpenSSL absent de ce poste',sha=v=>createHash('sha256').update(v).digest('hex')
async function authority(t,{links='both'}={}){
  const dir=mkdtempSync(join(tmpdir(),'revoc-')),run=(...a)=>execFileSync('openssl',a,{cwd:dir,stdio:'pipe',env:{...process.env,OPENSSL_CONF:join(dir,'c.cnf')}})
  const state={crl:true,ocsp:true,hits:[],signer:['ca.pem','ca.key'],replay:null}
  // Le service OCSP est celui d’OpenSSL, appelé demande par demande.
  const http=createServer(async(q,r)=>{
    const parts=[];for await(const p of q)parts.push(p);state.hits.push(q.method+' '+q.url)
    try{
      if(q.url==='/liste.crl'&&state.crl)return r.end(readFileSync(join(dir,'liste.crl')))
      if(q.url==='/ocsp'&&state.ocsp){if(state.replay)return r.end(state.replay);writeFileSync(join(dir,'oq'),Buffer.concat(parts));run('ocsp','-index','index.txt','-CA','ca.pem','-rsigner',state.signer[0],'-rkey',state.signer[1],'-reqin','oq','-respout','or','-ndays','1');return r.end(readFileSync(join(dir,'or')))}
    }catch(e){state.error=String(e.stderr||e)}
    r.writeHead(503).end()
  }).listen(0,'127.0.0.1');await once(http,'listening');const at='127.0.0.1:'+http.address().port,before=process.env.LOGIS_PRIVATE_HOSTS
  process.env.LOGIS_PRIVATE_HOSTS=at
  t.after(()=>{http.closeAllConnections();http.close();if(before===undefined)delete process.env.LOGIS_PRIVATE_HOSTS;else process.env.LOGIS_PRIVATE_HOSTS=before;rmSync(dir,{recursive:true,force:true})})
  const link=links==='none'?'':(links!=='crl'?`authorityInfoAccess=OCSP;URI:http://${at}/ocsp\n`:'')+(links!=='ocsp'?`crlDistributionPoints=URI:http://${at}/liste.crl\n`:'')
  writeFileSync(join(dir,'index.txt'),'');writeFileSync(join(dir,'serial'),'8F01');writeFileSync(join(dir,'crlnumber'),'01');writeFileSync(join(dir,'ts'),'01')
  writeFileSync(join(dir,'c.cnf'),`[req]
distinguished_name=dn
prompt=no
[dn]
CN=x
[ca]
default_ca=d
[d]
database=index.txt
serial=serial
crlnumber=crlnumber
new_certs_dir=.
certificate=ca.pem
private_key=ca.key
default_md=sha256
policy=p
unique_subject=no
default_crl_days=2
default_days=30
[p]
commonName=supplied
[root]
basicConstraints=critical,CA:TRUE
keyUsage=critical,keyCertSign,cRLSign
subjectKeyIdentifier=hash
[leaf]
basicConstraints=CA:FALSE
extendedKeyUsage=critical,timeStamping
${link}
[helper]
basicConstraints=CA:FALSE
extendedKeyUsage=OCSPSigning
[plain]
basicConstraints=CA:FALSE
[tsa]
default_tsa=t
[t]
serial=ts
signer_digest=sha256
default_policy=1.2.3.4.1
digests=sha256
ess_cert_id_alg=sha256
`)
  const issue=(n,ext)=>{run('genrsa','-out',n+'.key','2048');run('req','-new','-key',n+'.key','-subj','/CN='+n,'-out',n+'.csr');run('ca','-batch','-notext','-in',n+'.csr','-extensions',ext,'-out',n+'.pem')}
  run('genrsa','-out','ca.key','2048');run('req','-x509','-new','-key','ca.key','-subj','/CN=Racine','-days','3650','-extensions','root','-out','ca.pem')
  issue('horodatage','leaf')
  const list=()=>run('ca','-gencrl','-out','liste.crl');list()
  const cert=n=>certificate(new X509Certificate(readFileSync(join(dir,n+'.pem'))).raw)
  return {dir,run,state,issue,list,cert,root:readFileSync(join(dir,'ca.pem'),'utf8'),revoke(why){run('ca','-revoke','horodatage.pem',...(why?['-crl_reason',why]:[]));list()},
    sign(body){writeFileSync(join(dir,'q'),body);run('ts','-reply','-queryfile','q','-signer','horodatage.pem','-inkey','horodatage.key','-out','r');return readFileSync(join(dir,'r'))}}
}
const stamped=a=>{const digest=sha('acte');return examine(tokenOf(a.sign(request(digest).body)),{digest,roots:readRoots(a.root)})}

test('certificat valide, puis révoqué : OCSP et CRL donnent le même verdict',{skip},async t=>{
  const a=await authority(t),{path,result}=stamped(a),look=o=>revocation(path,{time:result.time,...o})
  assert.equal(addresses(path[0]).ocsp.length,1);assert.equal(addresses(path[0]).crl.length,1)
  let r=await look();assert.equal(r.etat,'valide',JSON.stringify(r)+a.state.error);assert.match(r.certificats[0].source,/^OCSP · 127/);assert.equal(r.certificats.length,1,'la racine choisie n’est pas interrogée')
  // Sans OCSP, la liste CRL prend le relais ; sans aucun service, l’état est inconnu.
  a.state.ocsp=false;r=await look();assert.equal(r.etat,'valide');assert.match(r.certificats[0].source,/^CRL/)
  a.state.crl=false;r=await look();assert.equal(r.etat,'inconnu');assert.match(r.certificats[0].detail,/503/)
  a.state.crl=true;a.revoke('keyCompromise');r=await look();assert.equal(r.etat,'revoque');assert.equal(r.jetonConserve,false);assert.equal(r.certificats[0].motif,'clé compromise')
  a.state.ocsp=true;a.state.crl=false;r=await look();assert.equal(r.etat,'revoque');assert.match(r.certificats[0].source,/^OCSP/);assert.equal(r.jetonConserve,false)
})
test('motif : un jeton antérieur survit au remplacement du certificat, pas à une révocation sans motif',{skip},async t=>{
  const a=await authority(t,{links:'crl'}),{path}=stamped(a);a.revoke('superseded')
  assert.equal((await revocation(path,{time:new Date(Date.now()-3600000).toISOString()})).jetonConserve,true);assert.equal((await revocation(path,{time:new Date(Date.now()+3600000).toISOString()})).jetonConserve,false)
  const b=await authority(t,{links:'crl'}),p=stamped(b).path;b.revoke();const r=await revocation(p,{time:new Date(Date.now()-3600000).toISOString()});assert.equal(r.etat,'revoque');assert.equal(r.certificats[0].motif,'non indiqué');assert.equal(r.jetonConserve,false)
})
test('réponses refusées : autre autorité, altérée, périmée, rejouée, signataire sans droit',{skip},async t=>{
  const a=await authority(t),b=await authority(t),c=a.cert('horodatage'),ca=a.cert('ca'),crl=readFileSync(join(a.dir,'liste.crl'))
  assert.equal(readCrl(crl,c,ca).state,'valide')
  assert.throws(()=>readCrl(readFileSync(join(b.dir,'liste.crl')),c,ca),/refusée/);assert.throws(()=>readCrl(crl,c,ca,{now:Date.now()+3*86400000}),/périmée/);assert.throws(()=>readCrl(crl,c,ca,{now:Date.now()-86400000}),/futur/)
  const bent=Buffer.from(a.run('crl','-in','liste.crl','-outform','DER'));bent[60]^=1;assert.throws(()=>readCrl(bent,c,ca))
  const ask=ocspRequest(c,ca),reply=async(signer,q=ask)=>{a.state.signer=signer;const r=await fetch(addresses(c).ocsp[0],{method:'POST',body:q.body});assert.equal(r.status,200,a.state.error);return Buffer.from(await r.arrayBuffer())}
  const good=await reply(['ca.pem','ca.key']);assert.equal(readOcsp(good,c,ca,{nonce:ask.nonce}).state,'valide')
  assert.throws(()=>readOcsp(good,c,ca,{nonce:ocspRequest(c,ca).nonce}),/ne correspond pas/);assert.throws(()=>readOcsp(good,c,ca,{now:Date.now()+3*86400000}),/périmée/)
  for(let i=0;i<good.length;i+=9){const x=Buffer.from(good);x[i]^=1;try{assert.equal(readOcsp(x,c,ca,{nonce:ask.nonce}).state,'valide')}catch(e){assert.equal(e.status,422,'octet '+i+' : '+e.message)}}
  // Un signataire délégué doit porter l’usage OCSP ; un certificat ordinaire de la même autorité ne suffit pas.
  a.issue('delegue','helper');a.issue('ordinaire','plain')
  assert.equal(readOcsp(await reply(['delegue.pem','delegue.key']),c,ca,{nonce:ask.nonce}).state,'valide');const wrong=await reply(['ordinaire.pem','ordinaire.key']);assert.throws(()=>readOcsp(wrong,c,ca,{nonce:ask.nonce}),/Signature/)
  assert.throws(()=>readOcsp(good,a.cert('delegue'),ca),/autre certificat/)
  // Un « inconnu » renvoyé ou une ancienne réponse valide ne donnent jamais « valide ».
  a.state.replay=good;a.state.crl=false;assert.equal((await revocation([c,ca],{time:new Date().toISOString()})).etat,'inconnu')
})
test('adresse interne refusée, certificat sans adresse ou expiré : état inconnu',{skip},async t=>{
  const a=await authority(t),{path,result}=stamped(a);delete process.env.LOGIS_PRIVATE_HOSTS
  const r=await revocation(path,{time:result.time});assert.equal(r.etat,'inconnu');assert.match(r.certificats[0].detail,/Adresse privée refusée/);assert.equal(a.state.hits.length,0,'aucune connexion ouverte')
  const n=await authority(t,{links:'none'}),q=stamped(n);assert.match((await revocation(q.path,{time:q.result.time})).certificats[0].detail,/aucune adresse/)
  const later=Date.now()+40*86400000,x=await revocation(path,{time:result.time,now:later,get:async()=>({status:200,bytes:Buffer.alloc(3)})});assert.equal(x.etat,'inconnu')
})
test('registre : jeton refusé si révoqué, état relevé au contrôle et gardé si le service se tait',{skip},async t=>{
  const a=await authority(t),db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec('CREATE TABLE audit(action,kind,id,actor)');const user={login:'dir',name:'Direction'}
  const s=landStamps(db,{jobs:createJobs(db),list:()=>[],head:()=>null,send:async(u,b)=>({status:200,bytes:a.sign(b)})})
  await s.set({url:'https://exemple.org/tsa',roots:a.root,auto:false},user);const one=await s.file({digest:sha('a'),label:'A'},user);assert.equal(one.revocation.etat,'valide');assert.equal((await s.recheck(one.id)).ok,true)
  a.revoke('keyCompromise');await assert.rejects(s.file({digest:sha('b'),label:'B'},user),/révoqué/);assert.equal(s.list().length,1)
  assert.equal((await s.recheck(one.id)).ok,false);a.state.crl=a.state.ocsp=false;assert.equal((await s.recheck(one.id)).revocation.etat,'revoque');assert.equal(s.list()[0].revocation.etat,'revoque')
})
