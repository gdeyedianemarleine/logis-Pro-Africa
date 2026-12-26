// Référentiels ouverts et environnement du terrain · extraits réels d’Overture Maps, voir fixtures/overture/LISEZMOI.txt.
import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {application} from './server.mjs'
import {landAround,wkb} from './land-around.mjs'
import live from './land-around-index.mjs'
import './public/land-geo.js'

const file=path=>readFileSync(new URL(path,import.meta.url)),json=path=>JSON.parse(file(path))
const R=globalThis.landRef,S=globalThis.landSheets,limites=json('./public/ref-ci/limites.json'),lieux=json('./public/ref-ci/lieux.json')
const index=json('./fixtures/overture/index.json'),HOST='https://overturemaps-us-west-2.s3.amazonaws.com/'
// Sert les extraits comme le ferait l’hôte d’Overture, par plages d’octets.
const asked=[]
const serve=async(url,{headers})=>{
  assert.ok(url.startsWith(HOST));const [,a,b]=/^bytes=(\d+)-(\d+)$/.exec(headers.Range);asked.push(url)
  return new Response(file('./fixtures/overture/'+url.slice(HOST.length)).subarray(+a,+b+1),{status:206})
}
const near=(a,b,e)=>assert.ok(Math.abs(a-b)<=e,a+' ≠ '+b)

test('référentiels · contenu réel, source, licence et manques écrits',()=>{
  assert.equal(limites.sousPrefectures.length,510);assert.equal(limites.regions.length,33);assert.equal(limites.districts.length,14)
  assert.ok(lieux.lieux.length>9000&&lieux.comptes.Village>6000);assert.equal(lieux.communes.length,13);assert.equal(lieux.departements.length,9)
  for(const f of [limites,lieux,json('./public/ref-ci/milieu.json')]){assert.ok(f.source&&f.attribution&&f.licence&&f.modifications&&f.prepare);assert.ok(f.manques.length)}
  assert.match(limites.manques.join(' '),/sans contour propre ni valeur officielle/);assert.equal(limites.departements.noms.length,108);assert.equal(limites.departements.sousPrefectures.length,510);assert.equal(lieux.version,live.release)
  assert.ok(!JSON.stringify(limites).includes('Ã'),'encodage réparé')
  const size=p=>statSync(new URL(p,import.meta.url)).size
  assert.ok(size('./public/ref-ci/limites.json')+size('./public/ref-ci/lieux.json')<700*1024)
  assert.deepEqual(readdirSync(new URL('./public/ref-ci/milieu/',import.meta.url)).map(n=>n.slice(0,-5)).sort(),json('./public/ref-ci/milieu.json').cases)
})
test('codage compact · aller et retour au mètre près',()=>{
  const pts=[[-7.35,4.42],[-7.351234,4.4256],[-2.5,10.7],[-8.6,4.2]],back=R.decode(R.encode(pts))
  back.forEach((p,i)=>{near(p[0],pts[i][0],1e-5);near(p[1],pts[i][1],1e-5)})
})
test('situation · avant chargement rien n’est affirmé, puis commune et sous-préfecture comparées',()=>{
  assert.equal(R.check('Cocody',-3.98,5.36),null);assert.deepEqual(R.suggest({key:'commune',open:true}),[])
  R.adopt(limites,lieux)
  const at=(x,y)=>R.locate(x,y)
  assert.deepEqual([at(-3.98,5.36).commune,at(-3.98,5.36).sousPrefecture],['Cocody','Abidjan'])
  assert.deepEqual([at(-5.03,7.69).sousPrefecture,at(-5.03,7.69).region,at(-5.03,7.69).district],['Bouaké','Gbêkê','Vallée du Bandama'])
  assert.deepEqual([at(-5.03,7.69).departement,at(-3.98,5.36).departement],['Bouaké','Abidjan'])
  assert.equal(at(-4,4.5),null)
  assert.equal(R.check('Cocody',-3.98,5.36).tone,'ok');assert.equal(R.check('Abidjan',-3.98,5.36).tone,'ok');assert.equal(R.check('Assinie',-3.29,5.13).tone,'ok')
  const bad=R.check('Bouaké',-3.98,5.36);assert.equal(bad.tone,'warn');assert.match(bad.detail,/Cocody.*mais la fiche indique Bouaké/)
  assert.equal(R.check('Ma zone interne',-3.98,5.36).tone,'off');assert.equal(R.check('',-3.98,5.36),null)
  // Chaque position reste dans une seule sous-préfecture malgré la simplification.
  for(let x=-8;x<-3;x+=.37)for(let y=5.5;y<9.5;y+=.31)assert.ok(R.data.sp.filter(s=>R.inPoly([x,y],s.rings)).length<=1)
})
test('près d’une limite simplifiée, l’écart n’est pas affirmé',()=>{
  const s=R.data.sp.find(z=>z.nom==='Bouaké'),[a,b]=s.rings[0],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2]
  for(const d of [.0005,-.0005])for(const e of [.0005,-.0005]){const p=[mid[0]+d,mid[1]+e],at=R.locate(...p);if(!at)continue;assert.equal(R.check('Korhogo',...p).tone,'off')}
})
test('villages homonymes · rattachement à la sous-préfecture',()=>{
  const v=R.data.lieux.find(l=>l.nom==='Yaakro'&&R.data.sp[l.sp].nom==='Tiébissou')
  assert.ok(v);assert.equal(R.village('Yaakro','Tiébissou').tone,'ok');assert.equal(R.village('Yaakro','Tabou').tone,'warn');assert.equal(R.village('Village inventé','Tabou').tone,'off')
})
test('registres · suggestions sans perdre une valeur déjà saisie',()=>{
  const col=(s,k)=>S.sheets[s].columns.find(c=>c.key===k)
  for(const [s,k] of [['parcelles','commune'],['ruraux','sousprefecture'],['ruraux','village'],['ayants','village']]){assert.equal(col(s,k).open,true);assert.ok(R.suggest(col(s,k)).length>500,s+k)}
  assert.deepEqual(R.suggest(col('parcelles','quartier')),[])
  assert.deepEqual({...S.clean('ruraux',{reference:'R1',village:'Campement Koffi',sousprefecture:'Zone libre'})},{reference:'R1',village:'Campement Koffi',sousprefecture:'Zone libre'})
  assert.equal(S.clean('parcelles',{designation:'P',commune:'Quartier libre'}).commune,'Quartier libre')
})
test('contrôle cadastral · la position est comparée à la commune',()=>{
  const ctx=S.context([{id:1,sheet:'parcelles',cells:{designation:'A',commune:'Bouaké',lat:5.36,lon:-3.98}}],'2026-12-23')
  const found=globalThis.landGeo.check({ctx,lots:[],developments:[]},'parcelles',ctx.rows('parcelles')[0]).find(c=>c.title==='Commune et position')
  assert.equal(found.tone,'warn')
})
test('milieu · distances calculées sur un extrait préparé',()=>{
  const meta=json('./public/ref-ci/milieu.json'),list=R.near(meta,json('./public/ref-ci/milieu/-4_5.json'),-3.98,5.36,3000)
  assert.ok(list.some(x=>x.groupe==='equipement')&&list.some(x=>x.groupe==='eau'));assert.ok(list.every((x,i)=>x.d<=3000&&(!i||list[i-1].d<=x.d)))
  const lagoon=R.near(meta,json('./public/ref-ci/milieu/-5_5.json'),-4.2,5.29,4000).find(x=>x.nature==='Lagune');assert.ok(lagoon)
})
test('Overture · lecture par plages d’un vrai extrait, distances et décomptes',async()=>{
  const around=landAround(index,{fetch:serve}),lon=-7.352,lat=4.4225,r=await around({lon,lat,radius:500})
  assert.ok(r.batiments.total>100&&r.voies.total>10,JSON.stringify([r.batiments.total,r.voies.total]))
  assert.deepEqual(r.batiments.paliers.map(p=>p[0]),[50,100,250,500]);assert.equal(r.batiments.paliers.at(-1)[1],r.batiments.total)
  assert.ok(r.voies.proches.every((v,i,a)=>v.d<=500&&v.pts.length>1&&(!i||a[i-1].d<=v.d)));assert.ok(r.mesure.octets>0&&r.mesure.requetes>1)
  near(R.toLine([lon,lat],r.voies.proches[0].pts),r.voies.proches[0].d,.3)
  const n=asked.length,again=await around({lon,lat,radius:500});assert.equal(again.memoire,true);assert.equal(asked.length,n)
  assert.ok(asked.every(u=>!u.includes('4.4225')&&!u.includes('7.352')),'position jamais transmise')
})
test('Overture · pannes dites clairement, entrées bornées',async()=>{
  const at={lon:-7.352,lat:4.4225,radius:500},failing=(fetch,status,text)=>assert.rejects(landAround(index,{fetch})(at),e=>e.status===status&&text.test(e.message))
  await failing(async()=>new Response('',{status:404}),410,/n’est plus publiée/);await failing(async()=>{throw TypeError('fetch failed')},504,/injoignable/)
  await failing(async()=>new Response('tout le fichier',{status:200}),502,/inattendue/);await failing(async()=>new Response('x',{status:206}),502,/incomplète/)
  const around=landAround(index,{fetch:serve})
  for(const bad of [{...at,lon:2},{...at,lat:NaN},{...at,radius:50000},{...at,radius:NaN}])await assert.rejects(around(bad),e=>e.status===422)
  assert.throws(()=>wkb(new Uint8Array([0,0,0,0,1])),/WKB/)
})
test('route · droits, quota et version retirée',async t=>{
  const native=globalThis.fetch
  globalThis.fetch=(u,o)=>String(u).startsWith(HOST)?Promise.resolve(new Response('',{status:404})):native(u,o)
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  http.listen(0,'127.0.0.1');await once(http,'listening');t.after(()=>{globalThis.fetch=native;http.closeAllConnections();http.close();app.close()})
  const base='http://127.0.0.1:'+http.address().port+'/api/',login=async space=>{const r=await native(base+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({space,login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})});return r.headers.get('set-cookie').split(';')[0]}
  const path='land-around?lon=-3.98&lat=5.36&radius=500',get=(cookie,p=path)=>native(base+p,{headers:cookie?{cookie}:{}})
  assert.equal((await get()).status,401);assert.equal((await get(await login('rental'))).status,403)
  const land=await login('land');assert.equal((await get(land)).status,410);assert.equal((await get(land,'land-around')).status,422)
  let last;for(let i=0;i<12;i++)last=await get(land);assert.equal(last.status,429)
})
