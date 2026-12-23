import assert from 'node:assert/strict'
import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {landPhotos,attachPhotos,restorePhotos} from './land-photos.mjs'
import {landHealth,SOURCES} from './land-health.mjs'
import {application} from './server.mjs'

const image=n=>Buffer.concat([Buffer.from('ffd8ffe0','hex'),Buffer.alloc(400,n),Buffer.from('ffd9','hex')])
const base=()=>{const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE records(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(kind,id));CREATE TABLE audit(action,kind,id,actor)');return db}
const boss={id:1,role:'manager',name:'Essai',login:'essai'}
test('photos · format, droits par la ligne, orphelines retirées et plafond',()=>{
  const db=base(),visible=()=>db.prepare("SELECT data FROM records WHERE kind='landRows'").all().map(r=>JSON.parse(r.data)),p=landPhotos(db,{visible,cloud:true})
  assert.throws(()=>p.save({image:Buffer.from('<svg onload=1>').toString('base64')},boss),/JPEG/);assert.throws(()=>p.save({image:'A'.repeat(900000)},boss),/trop lourde/);assert.throws(()=>p.save({image:'x'},{...boss,role:'inconnu'}),/autorisé/)
  const a=p.save({image:image(1).toString('base64')},boss,'2026-01-01T00:00:00Z'),b=p.save({image:image(2).toString('base64')},boss,'2026-01-01T00:00:00Z')
  assert.throws(()=>p.read(a.sha,boss),/introuvable/)
  db.prepare("INSERT INTO records VALUES('landRows','1',?)").run(JSON.stringify({id:1,sheet:'messages',cells:{photo:a.sha}}));assert.deepEqual(p.read(a.sha,boss),image(1))
  p.save({image:image(3).toString('base64')},boss,'2026-01-03T00:00:00Z');assert.equal(p.overview(boss).count,2);assert.throws(()=>p.read(b.sha,boss),/introuvable/)
  const data={};attachPhotos(db,data);assert.equal(data.landPhotos.length,2)
  const other=base(),q=landPhotos(other,{visible});restorePhotos(other,data.landPhotos);restorePhotos(other,undefined);assert.equal(q.overview(boss).count,2);assert.deepEqual(q.read(a.sha,boss),image(1))
  assert.throws(()=>restorePhotos(other,[{...data.landPhotos[0],sha:'0'.repeat(64)}]),/invalide/)
  const full=base(),r=landPhotos(full,{visible,cloud:true});full.prepare('INSERT INTO land_photos VALUES(?,zeroblob(?),?,?)').run('z',6*1024*1024-10,'x','2099-01-01T00:00:00Z');assert.throws(()=>r.save({image:image(1).toString('base64')},boss),/plein/)
})
test('photos · la route sert l’image de la ligne citée seulement',async t=>{
  const app=await application(':memory:'),server=createServer((q,s)=>app.respond(q,s).catch(e=>{s.statusCode=e.status||500;s.end(JSON.stringify({error:e.message}))}))
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.close();app.close()})
  const url='http://127.0.0.1:'+server.address().port+'/api/',json={'Content-Type':'application/json'}
  assert.equal((await fetch(url+'land-photos')).status,401);assert.equal((await fetch(url+'land-health')).status,401)
  const login=await fetch(url+'auth/login',{method:'POST',headers:json,body:JSON.stringify({login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})}),cookie=login.headers.get('set-cookie').split(';')[0]
  const {sha}=await (await fetch(url+'land-photos',{method:'POST',headers:{...json,cookie},body:JSON.stringify({image:image(5).toString('base64')})})).json()
  assert.equal((await fetch(url+'land-photos/'+sha,{headers:{cookie}})).status,404)
  const add=await fetch(url+'land-rows',{method:'POST',headers:{...json,cookie,'Idempotency-Key':'essai-photo-1'},body:JSON.stringify({ops:[{op:'add',sheet:'preuves',cells:{objet:'Borne',date:'2026-06-01',photo:sha}}]})});assert.equal(add.status,200)
  const got=await fetch(url+'land-photos/'+sha,{headers:{cookie}});assert.equal(got.headers.get('content-type'),'image/jpeg');assert.deepEqual(Buffer.from(await got.arrayBuffer()),image(5))
})
test('sources ouvertes · mesure bornée, sans donnée de l’agence, jamais inventée',async()=>{
  const seen=[];let now=1e12,calls=0
  const call=async url=>{seen.push(url);calls++;const host=new URL(url).host;if(/blockstream/.test(host))throw Object.assign(Error('x'),{name:'TimeoutError'});if(/overture/.test(host))return new Response('non',{status:503});return new Response(/s3\./.test(host)||/s3-/.test(host)?'<ListBucketResult>':'ok')}
  const health=landHealth({call,clock:()=>now}),a=await health(),state=k=>a.sources.find(s=>s.key===k)
  assert.deepEqual(seen.sort(),SOURCES.map(s=>s.url).sort());assert.ok(SOURCES.every(s=>s.url.startsWith('https://')))
  assert.equal(state('sentinel').etat,'Répond');assert.equal(state('overture').etat,'Réponse inattendue');assert.equal(state('overture').code,503);assert.equal(state('chaine').cause,'Délai dépassé')
  await health();assert.equal(calls,SOURCES.length);now+=61000;await health();assert.equal(calls,SOURCES.length*2)
})
