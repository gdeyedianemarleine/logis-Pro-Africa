import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync,readdirSync} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {sign,storageConfig,objectStore} from './object-store.mjs'

const root=new URL('./fixtures/aws-sigv4/',import.meta.url),read=(c,f)=>readFileSync(new URL(c+'/'+f,root),'utf8').replaceAll('\r','')
test('signature · vecteurs officiels AWS version 4',()=>{
  const cases=readdirSync(root);assert.equal(cases.length,8)
  for(const name of cases){
    const c=JSON.parse(read(name,'context.json')),[head,...rest]=read(name,'request.txt').split('\n\n'),[line,...lines]=head.split('\n'),[,method,path]=/^(\S+) (.*) HTTP\/1\.1$/.exec(line)
    const headers=Object.fromEntries(lines.filter(Boolean).map(l=>[l.slice(0,l.indexOf(':')),l.slice(l.indexOf(':')+1)])),host=headers.Host;delete headers.Host
    const out=sign({method,url:'https://'+host+path,headers,payload:rest.join('\n\n'),region:c.region,service:c.service,accessKey:c.credentials.access_key_id,secretKey:c.credentials.secret_access_key,date:new Date(c.timestamp),hashHeader:c.sign_body})
    assert.equal(out.canonical,read(name,'header-canonical-request.txt'),name);assert.equal(out.text,read(name,'header-string-to-sign.txt'),name);assert.equal(out.signature,read(name,'header-signature.txt').trim(),name)
  }
})
const env={S3_ENDPOINT:'http://127.0.0.1:9000',S3_BUCKET:'pieces',S3_ACCESS_KEY_ID:'a',S3_SECRET_ACCESS_KEY:'b',VAULT_KEY:'1'.repeat(64)}
test('configuration · absente, incomplète, fausse et complète',()=>{
  assert.deepEqual([storageConfig({}).ready,storageConfig({}).reason],[false,'Stockage objet non configuré.'])
  assert.match(storageConfig({...env,S3_BUCKET:''}).reason,/S3_BUCKET/);assert.match(storageConfig({...env,VAULT_KEY:'x'}).reason,/VAULT_KEY/)
  for(const S3_ENDPOINT of ['http://s3.exemple.ci','https://u:p@s3.exemple.ci','https://s3.exemple.ci/chemin','ftp://x','rien'])assert.match(storageConfig({...env,S3_ENDPOINT}).reason,/S3_ENDPOINT/,S3_ENDPOINT)
  assert.equal(storageConfig({...env,S3_ENDPOINT:'https://s3.eu-west-3.amazonaws.com'}).region,'eu-west-3');assert.equal(storageConfig(env).region,'auto')
  assert.ok(!JSON.stringify(storageConfig({...env,S3_ENDPOINT:'x',S3_SECRET_ACCESS_KEY:'secret-visible'})).includes('secret-visible'))
})
// Serveur minimal d’essai : il contrôle ce qui sort réellement. La compatibilité a été vérifiée à part avec MinIO.
test('pièce · chiffrée avant l’envoi, relue, altération et échange refusés',async t=>{
  const box=new Map(),http=createServer(async(q,r)=>{const c=[];for await(const x of q)c.push(x);if(q.method==='PUT'){box.set(q.url,Buffer.concat(c));r.end()}else if(q.method==='DELETE'){box.delete(q.url);r.writeHead(204).end()}else box.has(q.url)?r.end(box.get(q.url)):r.writeHead(404).end('<Error><Code>NoSuchKey</Code></Error>')})
  http.listen(0,'127.0.0.1');await once(http,'listening');t.after(()=>{http.closeAllConnections();http.close()})
  const store=objectStore(storageConfig({...env,S3_ENDPOINT:'http://127.0.0.1:'+http.address().port})),text=Buffer.from('Titre foncier confidentiel '.repeat(50))
  const a=await store.put(3,text),b=await store.put(3,text),path=k=>'/pieces/'+k
  assert.match(a.key,/^agence-3\/[a-f0-9]{40}$/);assert.ok(!box.get(path(a.key)).includes('confidentiel'));assert.ok(!box.get(path(a.key)).equals(box.get(path(b.key))));assert.ok((await store.get(a.key)).equals(text))
  const kept=box.get(path(a.key));box.set(path(a.key),box.get(path(b.key)));await assert.rejects(store.get(a.key),/altérée/);const bent=Buffer.from(kept);bent[40]^=1;box.set(path(a.key),bent);await assert.rejects(store.get(a.key),/altérée/)
  await store.remove(b.key);await assert.rejects(store.get(b.key),e=>e.status===404);assert.equal(await store.probe(3),true);assert.equal(box.size,1)
  await assert.rejects(objectStore(storageConfig({...env,S3_ENDPOINT:'http://127.0.0.1:1'})).get('x'),/injoignable/)
})
