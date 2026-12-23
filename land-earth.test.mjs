import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {landEarth,squares,scenePath,header} from './land-earth.mjs'
import './public/surveyor-core.js'
const E=globalThis.landEarth,dir=new URL('./fixtures/terre/',import.meta.url),raw=readFileSync(new URL('plages.bin',dir)),index=JSON.parse(readFileSync(new URL('plages.json',dir)))
const real=JSON.parse(gunzipSync(readFileSync(new URL('akouedo.json.gz',dir))))
// Rejoue les plages réelles. Les mois et les scènes non enregistrés répondent vide ou 404.
const replay=log=>async(url,o)=>{
  log?.push([url,o]);const hit=index[url+' '+(o.headers.Range||'')]
  if(hit)return new Response(raw.subarray(hit[1],hit[1]+hit[2]),{status:hit[0]})
  return url.includes('list-type')?new Response('<ListBucketResult/>'):new Response('',{status:404})
}
const now=()=>new Date('2026-11-30T12:00:00Z'),make=(more={})=>landEarth({fetch:replay(),now,...more}),ask=(e,o,who=1)=>e.read(new URLSearchParams(o),who)
const pick=(what,id='')=>Object.entries(real).find(([k])=>k.startsWith('what='+what)&&k.includes(id))[1]
const unpack=s=>({...s,layers:Object.fromEntries(Object.entries(s.layers).map(([k,l])=>[k,E.layer(l)]))})

test('grille Sentinel-2 · carrés réels, chevauchement et fuseau',()=>{
  const names=(lon,lat,half=2560)=>{const z=Math.min(30,landCore.zoneOf(lon)),[x,y]=landCore.toUtm(lon,lat,z);return squares(x,y,half,z).map(s=>s.zone+s.square)}
  assert.equal(names(-3.94,5.37)[0],'30UL');assert.equal(names(-3.85,5.356)[0],'30VL');assert.equal(names(-5.03,7.69)[0],'30TP');assert.equal(names(-7.57,9.51)[0],'29PL')
  // À 2 km à l’est du carré VL, seule l’image voisine contient toute la vue.
  assert.deepEqual(names(-3.8852,5.3559),['30UL'])
  assert.equal(scenePath('S2A_30NVL_20260901_0_L2A'),'sentinel-s2-l2a-cogs/30/N/VL/2026/9/S2A_30NVL_20260901_0_L2A/')
  for(const bad of ['../x','S2A_30NVL_20261101_0_L2A/..','S2A_31NVL_20261101_0_L2A',''])assert.throws(()=>scenePath(bad),/inconnue/)
})
test('nuages · dates réelles et classes identiques à celles lues par GDAL',async()=>{
  const log=[],e=make({fetch:replay(log)}),r=await ask(e,{what:'dates',lat:5.35,lon:-3.82,size:1280,year:2026})
  assert.equal(r.total,17);assert.equal(r.next,null);assert.equal(r.scenes.filter(s=>s.scl).length,1)
  const s=r.scenes.find(x=>x.scl),l=E.layer(s.scl),count={};for(const v of l.data)count[v]=(count[v]||0)+1
  assert.equal(s.date,'2026-11-01');assert.deepEqual(count,{3:1654,4:10,5:21,8:471,9:1940});assert.deepEqual([l.w,l.h,l.dx,l.x0,l.y0],[64,64,20,408500,592060])
  // Deux petites lectures pour l’image : en-tête, puis un seul carreau.
  const ranges=log.filter(([u])=>u.includes('20261101_0')&&u.endsWith('SCL.tif'));assert.equal(ranges.length,2);assert.ok(ranges.every(([,o])=>/^bytes=\d+-\d+$/.test(o.headers.Range)&&o.redirect==='error'))
  const n=log.length;await ask(e,{what:'dates',lat:5.35,lon:-3.82,size:1280,year:2026});assert.ok(log.slice(n).every(([u])=>!u.includes('20261101_0')&&!u.includes('list-type')))
})
test('relief · altitudes GDAL au pixel près, pentes, eau et bassin versant',async()=>{
  const r=await ask(make(),{what:'relief',lat:5.127,lon:-3.29,size:2000}),z=new Float32Array(Uint8Array.from(Buffer.from(r.z,'base64')).buffer)
  assert.equal(r.w,65);assert.ok(Math.abs(r.lon0+3.298888888888889)<1e-12);assert.ok(Math.abs(r.lat0-5.135833333333333)<1e-12)
  assert.equal(z[10*65+20],2.6878457069396973);assert.equal(z[30*65+40],1.4357473850250244);assert.equal(z[0],0)
  const [x,y]=landCore.toUtm(-3.29,5.127,30),ring=[[-60,-60],[60,-60],[60,60],[-60,60]].map(d=>[x+d[0],y+d[1]]),a=E.analyse(r,ring),b=E.analyse(r,ring,{rain:100,runoff:.5})
  assert.ok(a.plot.low>=-1&&a.plot.high<16);assert.equal(a.upstream.volume,null);assert.equal(a.upstream.area,b.upstream.area);assert.ok(Math.abs(b.upstream.volume-b.upstream.area*.05)<1e-6);assert.ok(a.sea.includes(1))
  const lines=surveyCore.contours(a.model,5),dxf=E.dxf(a,lines,ring);assert.ok(lines.length);assert.match(dxf,/COURBES/);assert.match(dxf,/Airbus Defence/);assert.match(E.csv(a),/EAU/);assert.match(E.linesCsv(lines).split('\r\n')[1],/WorldDEM/)
})
test('bassin versant · versant théorique plan, toute la bande amont rejoint la parcelle',()=>{
  const n=41,z=new Float32Array(n*n);for(let j=0;j<n;j++)for(let i=0;i<n;i++)z[j*n+i]=100-i*1.5+Math.abs(j-20)*3
  const r={w:n,h:n,lon0:-4,lat0:5.4,step:1/3600,zone:30,z:Buffer.from(z.buffer).toString('base64'),water:Buffer.alloc(n*n).toString('base64')},[x,y]=landCore.toUtm(-4+30/3600,5.4-20/3600,30),a=E.analyse(r,[[-40,-40],[40,-40],[40,40],[-40,40]].map(d=>[x+d[0],y+d[1]]))
  // Vallée droite : l’amont couvre l’essentiel des 30 colonnes de l’ouest et touche le bord.
  assert.ok(a.upstream.open);assert.ok(a.upstream.area>.5*30*41*900&&a.upstream.area<31*41*960,String(a.upstream.area));assert.ok(a.plot.slope>4&&a.plot.slope<13)
})
test('couverture · part exacte des pixels, petite parcelle comprise',()=>{
  const g={x0:0,y0:100,dx:10,dy:10,w:10,h:10},sum=r=>E.cover(r,g).reduce((n,v)=>n+v,0)*100
  assert.equal(sum([[10,10],[40,10],[40,30],[10,30]]),600);assert.ok(Math.abs(sum([[12,12],[17,12],[17,17],[12,17]])-25)<4)
})
test('changement · vraies images d’Akouédo, défrichement retrouvé et voile refusé',()=>{
  const scenes=Object.entries(real).filter(([k])=>k.includes('bands=1')).map(([,v])=>unpack(v)).sort((a,b)=>a.date.localeCompare(b.date));assert.equal(scenes.length,2)
  const [a,b]=scenes.map(s=>E.indices(s)),[x,y]=[395832.5,593665.97],ring=[[-12.5,-9.97],[12.5,-9.97],[12.5,9.97],[-12.5,9.97]].map(d=>[x+d[0],y+d[1]]),r=E.change(a,b,E.cover(ring,a))
  assert.ok(r.inner.before>.6&&r.inner.after<.3,JSON.stringify(r.inner));assert.ok(r.inner.parts[1]>400);assert.ok(Math.abs(r.inner.area-498.5)<30)
  const same=E.change(a,a,E.cover(ring,a));assert.equal(same.inner.changed,0);assert.equal(same.drift,0)
  const white={w:20,h:20,data:new Uint8Array(1200).fill(200)};assert.equal(E.sharp(white).state,'veil');assert.ok(E.blots(white).every(Boolean))
})
test('sources bornées · hôte, taille, délai, position, étendue et quota',async()=>{
  const e=make();await assert.rejects(ask(e,{what:'relief',lat:48,lon:2,size:2000}),/hors de Côte/);await assert.rejects(ask(e,{what:'relief',lat:5,lon:-3.5,size:9999}),/Étendue/);await assert.rejects(ask(e,{what:'constructor'}),/inconnue/)
  await assert.rejects(ask(e,{what:'scene',lat:5.35,lon:-3.82,size:640,id:'S2A_29PPL_20260101_0_L2A'}),/ne couvre pas/)
  await assert.rejects(ask(make({fetch:async()=>{throw Error('refus')}}),{what:'relief',lat:5.127,lon:-3.29,size:2000}),e=>e.status===502&&/ne répond pas/.test(e.message))
  await assert.rejects(ask(make({fetch:async()=>new Response(Buffer.alloc(1<<20),{status:206})}),{what:'relief',lat:5.127,lon:-3.29,size:2000}),/ne répond pas/)
  await assert.rejects(ask(make({fetch:async()=>new Response('',{status:404})}),{what:'relief',lat:4.2,lon:-3.29,size:2000}),e=>e.status===404)
  const q=make();for(let i=0;i<150;i++)await ask(q,{what:'relief',lat:5.127,lon:-3.29,size:2000},7);await assert.rejects(ask(q,{what:'relief',lat:5.127,lon:-3.29,size:2000},7),e=>e.status===429);await ask(q,{what:'relief',lat:5.127,lon:-3.29,size:2000},8)
  assert.throws(()=>header(Buffer.from('bonjour tout le monde')),/inattendu/)
  assert.ok(q.bytes<=48<<20)
})
test('route · session exigée, lecture seule et service foncier',async()=>{
  const {application}=await import('./server.mjs'),app=await application(':memory:'),http=createServer((q,s)=>app.respond(q,s).catch(e=>s.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  http.listen(0,'127.0.0.1');await once(http,'listening');const base='http://127.0.0.1:'+http.address().port
  try{assert.equal((await fetch(base+'/api/land-earth?what=relief&lat=5&lon=-4&size=2000')).status,401)}finally{http.closeAllConnections();http.close();app.close()}
})
