import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createHash,randomBytes} from 'node:crypto'
import {application} from './server.mjs'

const NAMES=['S3_ENDPOINT','S3_BUCKET','S3_REGION','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY','VAULT_KEY']
async function open(t,env={}){
  const before=NAMES.map(k=>[k,process.env[k]]);for(const k of NAMES)delete process.env[k];Object.assign(process.env,env)
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))));http.listen(0,'127.0.0.1');await once(http,'listening')
  t.after(()=>{http.closeAllConnections();http.close();app.close();for(const [k,v] of before)if(v===undefined)delete process.env[k];else process.env[k]=v})
  const base='http://127.0.0.1:'+http.address().port;let cookie=''
  const call=async(path,{method='GET',body,type='application/json',status=200,headers={}}={})=>{const r=await fetch(base+'/api/'+path,{method,headers:{cookie,'X-Logis-Device':'b2'.repeat(16),...(body?{'Content-Type':type}:{}),...headers},body});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const raw=Buffer.from(await r.arrayBuffer());assert.equal(r.status,status,path+' '+raw.subarray(0,200));return r.headers.get('content-type').includes('json')?JSON.parse(raw):raw}
  await call('auth/login',{method:'POST',body:JSON.stringify({space:'land',login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})});return call
}
const pdf=Buffer.concat([Buffer.from('%PDF-1.7 '),randomBytes(5*1024*1024)]),octets='application/octet-stream'
test('sans stockage · message clair, dépôt refusé, coffre inchangé',async t=>{
  const call=await open(t),s=await call('land-files');assert.deepEqual([s.ready,s.reason,s.files],[false,'Stockage objet non configuré.',[]])
  assert.match((await call('land-files?name=a.pdf',{method:'POST',body:pdf.subarray(0,2000),type:octets,status:503})).error,/non configuré/);assert.equal((await call('geo-vault')).maxPiece,2900000)
})
test('avec stockage · dépôt chiffré, rattachement, relecture, type contrôlé, suppression reprise',async t=>{
  const box=new Map();let down=false;const s3=createServer(async(q,r)=>{const c=[];for await(const x of q)c.push(x);if(down)return r.writeHead(503).end();if(q.method==='PUT'){box.set(q.url,Buffer.concat(c));r.end()}else if(q.method==='DELETE'){box.delete(q.url);r.writeHead(204).end()}else box.has(q.url)?r.end(box.get(q.url)):r.writeHead(404).end()});s3.listen(0,'127.0.0.1');await once(s3,'listening');t.after(()=>{s3.closeAllConnections();s3.close()})
  const call=await open(t,{S3_ENDPOINT:'http://127.0.0.1:'+s3.address().port,S3_BUCKET:'pieces',S3_ACCESS_KEY_ID:'a',S3_SECRET_ACCESS_KEY:'b',VAULT_KEY:'c'.repeat(64)}),plot=(await call('land-rows')).find(r=>r.sheet==='parcelles').id
  const put=(q,body,status=200)=>call('land-files?'+new URLSearchParams(q),{method:'POST',body,type:octets,status});await call('land-files/test',{method:'POST',body:'{}'});assert.equal(box.size,0)
  const a=await put({name:'Ortho Akouédo.pdf',sheet:'parcelles',ref:plot},pdf);assert.equal((await put({name:'Ortho Akouédo.pdf',sheet:'parcelles',ref:plot},pdf)).replay,true);assert.equal(box.size,1);const [url,kept]=[...box][0];assert.match(url,/^\/pieces\/agence-\d+\/[a-f0-9]{40}$/);assert.ok(!kept.includes('%PDF')&&!kept.includes(pdf.subarray(100,140)))
  const list=(await call('land-files')).files[0];assert.deepEqual([list.size,list.sha,list.ref,list.key],[pdf.length,createHash('sha256').update(pdf).digest('hex'),plot,undefined]);assert.ok((await call('land-files/'+a.id,{method:'POST',body:'{}'})).equals(pdf))
  await put({name:'a.png'},pdf,422);await put({name:'a.exe'},pdf,422);await put({name:'../a.pdf'},pdf,422);await put({name:'b.pdf',sheet:'parcelles',ref:999999},pdf,404);await put({name:'c.dxf'},Buffer.from('0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nEOF\n'));await call('land-files?name=a.pdf',{method:'POST',body:'x',type:'text/plain',status:415})
  // Hébergeur en panne : la fiche disparaît, l’effacement reste dans la file.
  down=true;await call('land-files/'+a.id,{method:'DELETE'});assert.equal((await call('land-files')).files.length,1);assert.equal(box.size,2);await call('land-files/'+a.id,{method:'POST',body:'{}',status:404})
})
