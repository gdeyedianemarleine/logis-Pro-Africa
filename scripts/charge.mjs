// Essai de charge réel · un serveur séparé, une base temporaire, des lectures et des écritures vérifiées.
// Usage : node scripts/charge.mjs [clients=8] [secondes=8] [parcelles=2000]
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync,statSync} from 'node:fs'
import {tmpdir,cpus} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:net'
import {fileURLToPath} from 'node:url'

const num=(i,d,max)=>Math.min(max,Math.max(1,Number(process.argv[i])||d)),clients=num(2,8,64),seconds=num(3,8,60),plots=num(4,2000,20000)
const root=fileURLToPath(new URL('..',import.meta.url)),dir=mkdtempSync(join(tmpdir(),'charge-')),probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;probe.close();await once(probe,'close')
const token='charge-'.padEnd(40,'x'),server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{PATH:process.env.PATH,NODE_NO_WARNINGS:'1',PORT:port,HOST:'127.0.0.1',DB_PATH:join(dir,'base.sqlite'),METRICS_TOKEN:token},stdio:['ignore','pipe','inherit']})
const base='http://127.0.0.1:'+port;let cookie=''
const call=async(path,{data,headers={}}={})=>{const start=performance.now(),r=await fetch(base+path,{method:data?'POST':'GET',headers:{cookie,'X-Logis-Device':'c4'.repeat(16),...(data?{'Content-Type':'application/json'}:{}),...headers},body:data&&JSON.stringify(data)}),raw=await r.text();return {status:r.status,raw,ms:performance.now()-start,cookie:r.headers.get('set-cookie')}}
const ok=r=>{if(r.status!==200)throw Error(r.status+' '+r.raw.slice(0,200));return r}
let stamp=0;const write=ops=>call('/api/land-rows',{data:{ops},headers:{'Idempotency-Key':'charge-'+process.pid+'-'+(++stamp)}})
try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Le serveur ne démarre pas.')}),new Promise((_,no)=>setTimeout(()=>no(Error('Démarrage trop long.')),20000).unref())])
  cookie=ok(await call('/api/auth/login',{data:{space:'land',login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'}})).cookie.split(';')[0]
  const ids=[];for(let i=0;i<plots;i+=100){const ops=[];for(let k=i;k<Math.min(plots,i+100);k++){const x=390000+(k%100)*40,y=590000+Math.floor(k/100)*40;ops.push({op:'add',sheet:'parcelles',cells:{designation:'Charge '+k,contour:[[x,y],[x+30,y],[x+30,y+20],[x,y+20]].map(p=>p.map(n=>n.toFixed(2)).join(' ')).join('\n')}})}ids.push(...JSON.parse(ok(await write(ops)).raw).rows.map(r=>r.id))}
  const auth={Authorization:'Bearer '+JSON.parse(ok(await call('/api/open',{data:{action:'key',label:'Charge',scope:['parcelles'],writable:false,days:30}})).raw).secret}
  const size=['','-wal'].reduce((n,x)=>n+(statSync(join(dir,'base.sqlite'+x),{throwIfNoEntry:false})?.size||0),0),saved=new Map(),next=()=>ids[Math.floor(Math.random()*ids.length)]
  const cases=[
    ['Page d’accueil',()=>call('/')],
    ['État de l’agence',()=>call('/api/state?photos=0')],
    ['Tableur entier',()=>call('/api/land-rows')],
    ['Écriture d’une cellule',async()=>{const id=next(),note='n'+(++stamp),r=await write([{op:'set',id,cells:{note}}]);if(r.status===200)saved.set(id,(saved.get(id)||new Set()).add(note));return r}],
    ['Carte QGIS (emprise)',()=>{const x=390000+Math.floor(Math.random()*90)*40,y=590000;return call(`/api/v1/ogc/collections/parcelles/items?limit=100&bbox=${x},${y},${x+300},${y+300}&bbox-crs=http://www.opengis.net/def/crs/EPSG/0/32630`,{headers:auth})}]
  ]
  console.log(`Node ${process.version} · ${cpus().length} cœurs · ${clients} clients · ${seconds} s par essai · ${plots} parcelles · base ${(size/1048576).toFixed(1)} Mo`)
  for(const [name,run] of cases){
    const times=[],codes={},start=performance.now(),end=start+seconds*1000
    await Promise.all(Array.from({length:clients},async()=>{while(performance.now()<end){const r=await run();codes[r.status]=(codes[r.status]||0)+1;if(r.status===200)times.push(r.ms);else await new Promise(k=>setTimeout(k,50))}}))
    times.sort((a,b)=>a-b);const at=q=>times.length?times[Math.min(times.length-1,Math.floor(q*times.length))].toFixed(0):'—',spent=(performance.now()-start)/1000
    console.log(`${name.padEnd(24)} ${(times.length/spent).toFixed(1).padStart(7)} rép./s · médiane ${at(.5)} ms · 95 % ${at(.95)} ms · 99 % ${at(.99)} ms · max ${at(1)} ms · codes ${JSON.stringify(codes)}`)
  }
  // Chaque fiche modifiée doit porter l’une des valeurs que le serveur a acceptées.
  const rows=new Map(JSON.parse(ok(await call('/api/land-rows')).raw).map(r=>[r.id,r])),lost=[...saved].filter(([id,notes])=>!notes.has(rows.get(id)?.cells.note)).length
  const memory=/type="residente"\} (\d+)/.exec(ok(await call('/api/metrics',{headers:{Authorization:'Bearer '+token}})).raw)[1]
  console.log(`Écritures relues : ${saved.size} fiches, ${lost} perdue(s) · mémoire du serveur ${(memory/1048576).toFixed(0)} Mo`);if(lost)process.exitCode=1
}finally{server.kill();await Promise.race([once(server,'exit'),new Promise(r=>setTimeout(r,3000))]);rmSync(dir,{recursive:true,force:true})}
