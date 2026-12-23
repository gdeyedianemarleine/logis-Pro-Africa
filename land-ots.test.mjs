import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {parse,serialize,marks,stamp,upgrade,verify,readHeader,POOLS,CALENDARS} from './land-ots.mjs'
import {landAnchors,attachAnchors,restoreAnchors} from './land-anchors.mjs'
import {createJobs} from './jobs.mjs'

const dir=new URL('./fixtures/ots/',import.meta.url),read=f=>readFileSync(new URL(f,dir)),sha=b=>createHash('sha256').update(b).digest()
// En-tête réel du bloc Bitcoin 0.
const GENESIS='0100000000000000000000000000000000000000000000000000000000000000000000003ba3edfd7a7b12b27ac72c3e67768f617fc81bc3888a51323a9fb8aa4b1e5e4a29ab5f49ffff001d1dac2b7c',NAME='000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f'
const explorer=async url=>Buffer.from(url.includes('block-height')?NAME:GENESIS)
const uint=n=>Buffer.from([n]),mark=(kind,body)=>Buffer.concat([Buffer.from([0]),Buffer.from(kind,'hex'),uint(body.length),body]),pending=uri=>mark('83dfe30d2ef90c8e',Buffer.concat([uint(uri.length),Buffer.from(uri)]))

test('format · exemples officiels relus, liés à leur document et réécrits à l’identique',()=>{
  const files=readdirSync(dir).filter(f=>f.endsWith('.ots'));assert.equal(files.length,6)
  for(const f of files){const b=read(f),p=parse(b);assert.equal(p.digest,sha(read(f.slice(0,-4))).toString('hex'),f);assert.ok(serialize(p).equals(b),f)}
  assert.deepEqual(marks(parse(read('hello-world.txt.ots')).root).map(m=>m.height),[358391]);assert.deepEqual(marks(parse(read('two-calendars.txt.ots')).root).map(m=>m.uri),CALENDARS.slice(0,2))
  const good=read('hello-world.txt.ots');for(const bad of [Buffer.alloc(0),good.subarray(0,-1),Buffer.concat([good,Buffer.from([0])]),Buffer.from('texte'.repeat(20))])assert.throws(()=>parse(bad),e=>e.status===422)
})
test('en-tête Bitcoin · bloc réel accepté, falsification refusée',()=>{
  const h=readHeader(Buffer.from(GENESIS,'hex'),0);assert.deepEqual([h.hash,h.time],[NAME,1231006505])
  const fake=Buffer.from(GENESIS,'hex');fake[40]^=1;assert.throws(()=>readHeader(fake,0),/travail/);assert.throws(()=>readHeader(Buffer.from(GENESIS,'hex'),700000),/travail/)
})
test('état · jamais « ancré » sans bloc concordant',async()=>{
  const down=async()=>{throw Error('coupé')},hello=read('hello-world.txt.ots')
  assert.equal((await verify(hello,undefined,{fetcher:down})).state,'averifier');assert.equal((await verify(hello,undefined,{fetcher:explorer})).state,'averifier','le bloc 0 n’a pas la difficulté du bloc 358391')
  assert.equal((await verify(read('incomplete.txt.ots'),undefined,{fetcher:down})).state,'attente');assert.equal((await verify(read('unknown-notary.txt.ots'),undefined,{fetcher:down})).state,'inconnu');assert.equal((await verify(hello,'0'.repeat(64),{fetcher:explorer})).state,'different')
  // Racine de Merkle réelle du bloc 0, attestée directement à la hauteur 0.
  const root=Buffer.from(GENESIS.slice(72,136),'hex'),of=(msg,height)=>Buffer.concat([hello.subarray(0,31),Buffer.from([1,8]),msg,mark('0588960d73d71901',uint(height))])
  const ok=await verify(of(root,0),root.toString('hex'),{fetcher:explorer});assert.deepEqual([ok.state,ok.time,ok.sources.length],['ancre','2009-01-03T18:15:05.000Z',2]);assert.equal((await verify(of(sha('autre'),0),undefined,{fetcher:explorer})).state,'invalide')
  // Une seule source répond : le nom de la source est donné ; deux réponses différentes : rien n’est affirmé.
  assert.deepEqual((await verify(of(root,0),undefined,{fetcher:async u=>u.includes('mempool')?down():explorer(u)})).sources,['blockstream.info'])
})
test('demande · empreinte brouillée seule, réponses réunies, suite demandée aux calendriers connus',async()=>{
  const digest=sha('document').toString('hex'),sent=[]
  const pool=async(url,o)=>{sent.push([url,o.body]);const i=POOLS.indexOf(url.slice(0,-7));if(i>1)throw Error('panne');return pending(CALENDARS[i])}
  const s=await stamp(digest,{fetcher:pool});assert.deepEqual([s.accepted.length,s.refused.length],[2,2]);assert.equal(sent.length,4)
  for(const [url,body] of sent){assert.ok(url.endsWith('/digest'));assert.equal(body.length,32);assert.notEqual(body.toString('hex'),digest);assert.notEqual(body.toString('hex'),sha(Buffer.from(digest,'hex')).toString('hex'))}
  const p=parse(s.ots);assert.equal(p.digest,digest);assert.deepEqual(marks(p.root).map(m=>m.uri).sort(),CALENDARS.slice(0,2).sort());assert.equal((await verify(s.ots,digest)).state,'attente')
  await assert.rejects(stamp(digest,{fetcher:async()=>{throw Error('x')}}),e=>e.status===502&&/Rien n’est enregistré/.test(e.message))
  // Suite réelle : la fin de hello-world.txt.ots est rendue comme le ferait un calendrier.
  const hello=read('hello-world.txt.ots'),whole=parse(hello),cut=65;let head;const node=whole.root.ops[0]
  const inner=node.next,arg=node.arg?Buffer.concat([Buffer.from([node.arg.length]),node.arg]):Buffer.alloc(0),at=cut+1+arg.length;head=Buffer.concat([hello.subarray(0,at),pending(CALENDARS[0])])
  const asked=[],up=await upgrade(head,{fetcher:async u=>{asked.push(u);return hello.subarray(at)}});assert.deepEqual(asked,[CALENDARS[0]+'/timestamp/'+inner.msg.toString('hex')]);assert.equal(up.changed,true);assert.ok(marks(parse(up.ots).root).some(m=>m.height===358391))
  const other=[],odd=await upgrade(Buffer.concat([hello.subarray(0,cut),pending('https://interne.exemple')]),{fetcher:async u=>other.push(u)});assert.equal(other.length,0);assert.match(odd.notes[0].state,/non contacté/)
  assert.match((await upgrade(head,{fetcher:async()=>null})).notes[0].state,/pas encore/)
})
test('registre · accord exigé, doublon, file de suivi, sauvegarde sans fausse vérification',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec('CREATE TABLE audit(action,kind,id,actor)');let clock=Date.now();const jobs=createJobs(db,{now:()=>clock}),user={name:'D',login:'d'}
  let answer=async(url)=>url.endsWith('/digest')?pending(CALENDARS[0]):null;const a=landAnchors(db,{jobs,net:{fetcher:(...x)=>answer(...x)}}),digest=sha('plan').toString('hex')
  await assert.rejects(a.add({digest,label:'Plan'},user),/Confirmez/);assert.equal(a.list().length,0);const r=await a.add({digest,label:'Plan',accord:true},user);assert.equal(r.state,'attente');await assert.rejects(a.add({digest,label:'Plan',accord:true},user),e=>e.status===409)
  assert.equal(await jobs.run({preuve:a.follow}),0);clock+=3*3600000;assert.equal(await jobs.run({preuve:a.follow}),1);assert.deepEqual([jobs.list()[0].tries,a.list()[0].state],[0,'attente'])
  db.prepare("UPDATE open_anchors SET state='ancre',height=1,time='2026-01-01T00:00:00.000Z'").run();const data={};attachAnchors(db,data);const copy=new DatabaseSync(':memory:');t.after(()=>copy.close());copy.exec('CREATE TABLE audit(action,kind,id,actor)');const b=landAnchors(copy,{jobs:createJobs(copy)});restoreAnchors(copy,data.openAnchors)
  assert.deepEqual([b.list()[0].state,b.list()[0].time],['averifier',null]);assert.throws(()=>restoreAnchors(copy,[{...data.openAnchors[0],digest:'0'.repeat(64)}]),/invalide/);assert.equal(Buffer.from(a.file(r.id).data,'base64').subarray(1,15).toString(),'OpenTimestamps')
})
