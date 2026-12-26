import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {application} from './server.mjs'
import {pierce} from './land-ogc.mjs'
import './public/land-qgis.js'

const DEVICE='a1'.repeat(16),UTM='http://www.opengis.net/def/crs/EPSG/0/32630'
async function open(t){
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  http.listen(0,'127.0.0.1');await once(http,'listening');t.after(()=>{http.closeAllConnections();http.close();app.close()})
  const base='http://127.0.0.1:'+http.address().port;let cookie=''
  const lead=async(path,data,headers={})=>{const r=await fetch(base+'/api/'+path,{method:data?'POST':'GET',headers:{cookie,'X-Logis-Device':DEVICE,...(data?{'Content-Type':'application/json'}:{}),...headers},body:data&&JSON.stringify(data)});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const out=await r.json();assert.equal(r.status,200,path+' '+out.error);return out}
  await lead('auth/login',{space:'land',login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})
  const key=async(scope,writable)=>(await lead('open',{action:'key',label:'QGIS '+(writable?'dessin':'lecture'),scope,writable,days:30})).secret
  const ogc=secret=>async(path,{method='GET',data,headers={},status=200}={})=>{
    const r=await fetch(base+'/api/v1/ogc'+path,{method,headers:{Authorization:'Basic '+Buffer.from('qgis:'+secret).toString('base64'),...(data?{'Content-Type':'application/geo+json'}:{}),...headers},body:data&&JSON.stringify(data)}),raw=await r.text(),out=raw?JSON.parse(raw):null
    assert.equal(r.status,status,method+' '+path+' → '+raw.slice(0,300));return {data:out,headers:r.headers}
  }
  const edit=(id,cells)=>lead('land-rows',{ops:[{op:'set',id,cells}]},{'Idempotency-Key':'bureau-'+Math.random().toString(36).slice(2,12)})
  return {base,lead,key,ogc,edit,rows:async s=>(await lead('land-rows')).filter(r=>r.sheet===s)}
}
const ring=(x,y,w,h)=>({type:'Polygon',coordinates:[[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]]}),inUtm={'Content-Crs':'<'+UTM+'>'}

test('lecture · accueil, droits de la clé, emprise, système, pages et paramètres refusés',async t=>{
  const {base,key,ogc,rows}=await open(t),q=ogc(await key(['parcelles','zones','points','leves'],false)),part=ogc(await key(['zones'],false))
  const refused=await fetch(base+'/api/v1/ogc');assert.equal(refused.status,401);assert.match(refused.headers.get('www-authenticate'),/^Basic /)
  const home=(await q('')).data;for(const rel of ['service-desc','conformance','data'])assert.ok(home.links.some(l=>l.rel===rel))
  assert.ok((await q('/conformance')).data.conformsTo.some(c=>c.endsWith('/conf/geojson')));assert.equal((await q('/api')).data.openapi,'3.0.3')
  assert.deepEqual((await q('/collections')).data.collections.map(c=>c.id),['parcelles','parcelles-points','zones','zones-lignes','bornes']);assert.deepEqual((await part('/collections')).data.collections.map(c=>c.id),['zones','zones-lignes']);await part('/collections/parcelles/items',{status:404})
  const all=(await q('/collections/parcelles/items')).data;assert.equal(all.numberMatched,(await rows('parcelles')).length)
  // Suivre « next » donne chaque objet une fois, ceux sans tracé en dernier.
  const seen=[];for(let url='/collections/parcelles/items?limit=2';url;){const {data}=await q(url);seen.push(...data.features);const next=data.links.find(l=>l.rel==='next');url=next?.href.slice((base+'/api/v1/ogc').length)}
  assert.equal(new Set(seen.map(f=>f.id)).size,all.numberMatched);assert.equal(seen.length,all.numberMatched);assert.ok(seen.findIndex(f=>!f.geometry)>=seen.filter(f=>f.geometry).length)
  const f=all.features.find(x=>x.geometry),p=f.geometry.coordinates[0];assert.deepEqual(p[0],p.at(-1));assert.ok(!('contour' in f.properties)&&f.properties.version)
  const [x,y]=p[0],near=await q(`/collections/parcelles/items?bbox=${x-1e-5},${y-1e-5},${x+1e-5},${y+1e-5}`);assert.ok(near.data.features.some(v=>v.id===f.id)&&near.data.numberMatched<all.numberMatched)
  const metric=await q('/collections/parcelles/items/'+f.id+'?crs='+UTM),[e,n]=metric.data.geometry.coordinates[0][0];assert.equal(metric.headers.get('content-crs'),'<'+UTM+'>');assert.ok(e>3e5&&n>5e5)
  assert.ok((await q(`/collections/parcelles/items?bbox=${e-1},${n-1},${e+1},${n+1}&bbox-crs=${UTM}`)).data.features.some(v=>v.id===f.id))
  assert.equal((await q('/collections/zones/items?datetime=2999-01-01T00:00:00Z/..')).data.numberMatched,0);assert.ok((await q('/collections/zones/items?datetime=../2999-01-01T00:00:00Z')).data.numberMatched>0)
  for(const bad of ['limit=0','limit=x','bbox=1,2,3','bbox=1,9,2,3','crs=EPSG:4326','datetime=hier','datetime=../..','after=z','inconnu=1','f=html'])await q('/collections/zones/items?'+bad,{status:400})
  assert.equal((await q('/collections/zones/items?limit=99999')).data.numberReturned,2);await q('/collections/zones/items/999999',{status:404});await q('/collections/toString/items',{status:404})
  assert.equal((await q('/collections/zones/items',{method:'OPTIONS',status:204})).headers.get('allow'),'GET, OPTIONS');await q('/collections/zones/items',{method:'POST',data:{type:'Feature',properties:{}},status:403});await q('/collections/zones/items/1',{method:'DELETE',status:405})
})
test('écriture · création, version, conflit, contrôle du tracé et décimales conservées',async t=>{
  const {lead,key,ogc,edit,rows}=await open(t),q=ogc(await key(['parcelles','zones','points'],true)),items='/collections/parcelles/items'
  assert.equal((await q(items+'/1',{method:'OPTIONS',status:204})).headers.get('allow'),'GET, PUT, OPTIONS');await q(items+'/1',{method:'DELETE',status:405})
  const made=await q(items,{method:'POST',data:{type:'Feature',properties:{designation:'Dessinée',surface:600},geometry:ring(396000,593600,30,20)},headers:inUtm,status:201}),id=made.data.id
  assert.match(made.headers.get('location'),new RegExp('/items/'+id+'$'));const cells=async()=>(await rows('parcelles')).find(r=>r.id===id).cells;let c=await cells()
  assert.equal(c.levee,600);assert.equal(c.contour.split('\n')[0],'396000.00 593600.00');assert.ok(c.lat&&c.lon)
  // Même copie locale, comme QGIS : une première modification n’empêche pas la suivante.
  const first=made.data.properties.version,put=(properties,more={})=>q(items+'/'+id,{method:'PUT',data:{type:'Feature',properties,...more.body},headers:{...inUtm,...more.headers},status:more.status||200})
  const same={geometry:ring(396000.004,593600.003,30,20)};await put({version:first,quartier:'A'},{body:same});await put({version:first,quartier:'B'},{body:same});c=await cells();assert.deepEqual([c.quartier,c.contour.split('\n')[0],c.surface],['B','396000.00 593600.00',600])
  await put({quartier:'C',version:'0000000000000000'},{body:same,status:409})
  // Le cabinet modifie la fiche : la copie de QGIS est dépassée et rien n’est écrasé.
  await edit(id,{note:'Vu au bureau'});const refused=await put({version:first,quartier:'Écrasé',note:null},{body:same,status:409});assert.match(refused.data.description,/modifié par .*Rechargez/);c=await cells();assert.deepEqual([c.quartier,c.note],['B','Vu au bureau'])
  const now=await q(items+'/'+id),tag=now.headers.get('etag');await put({quartier:'D'},{body:same,headers:{'If-Match':'"autre"'},status:412});await put({quartier:'D'},{body:{geometry:ring(396000,593600,40,20)},headers:{'If-Match':tag}});c=await cells();assert.deepEqual([c.quartier,c.levee,c.note],['D',800,'Vu au bureau'])
  // Refus identiques à ceux du tableur, sans rien enregistrer.
  const count=(await rows('parcelles')).length,add=(properties,geometry,status=422,headers=inUtm)=>q(items,{method:'POST',data:{type:'Feature',properties,geometry},headers,status})
  await add({designation:'X'},{type:'Polygon',coordinates:[[[396000,593600],[396030,593620],[396030,593600],[396000,593620],[396000,593600]]]});await add({designation:'X'},{type:'Polygon',coordinates:[ring(396000,593600,30,20).coordinates[0],ring(396025,593605,9,3).coordinates[0]]});await add({designation:'X'},{type:'MultiPolygon',coordinates:[ring(396000,593600,9,9).coordinates,ring(396004,593600,9,9).coordinates]})
  await add({designation:'X'},ring(2,48,.001,.001),422,{});await add({commune:'Cocody'},ring(396000,593600,3,3));await add({designation:'X',titre:'Inventé'},ring(396000,593600,3,3));await add({designation:'X',colonne:1},ring(396000,593600,3,3));await add({designation:'X'},{type:'Point',coordinates:[396000,593600]});await add({designation:'X'},ring(396000,593600,3,3),400,{'Content-Crs':'<http://www.opengis.net/def/crs/EPSG/0/4326>'})
  assert.equal((await rows('parcelles')).length,count);await put({version:(await q(items+'/'+id)).data.properties.version},{body:{geometry:null},status:422})
  const audit=(await lead('land-rows')).find(r=>r.id===id);assert.match(audit.editor,/^API · QGIS/)
})
test('contour multiple · une fiche par partie, reliées, sans doublon ni surface fausse',async t=>{
  const {key,ogc,rows}=await open(t),q=ogc(await key(['parcelles','zones','points'],true)),items='/collections/parcelles/items',two=(x=396000)=>({type:'MultiPolygon',coordinates:[ring(x,593600,30,20).coordinates,ring(x+100,593600,10,20).coordinates]})
  const send=(properties,geometry,status=201,more={},path=items)=>q(path,{method:'POST',data:{type:'Feature',properties,geometry},headers:{...inUtm,...more},status}),count=(await rows('parcelles')).length
  const props={designation:'Domaine coupé',commune:'Cocody',lotissement:'Essai multiple',ilot:'1',lot:'7'},tag={'Idempotency-Key':'multiple-0001'},a=await send(props,two(),201,tag),again=await send(props,two(),201,tag)
  assert.deepEqual(again.data.parties,a.data.parties);assert.equal(a.data.parties.length,2);assert.equal(a.data.id,a.data.parties[0]);assert.equal((await rows('parcelles')).length,count+2)
  const made=(await rows('parcelles')).filter(r=>a.data.parties.includes(r.id)).map(r=>r.cells);assert.deepEqual(made.map(c=>[c.designation,c.levee]),[['Domaine coupé (1)',600],['Domaine coupé (2)',200]]);assert.ok(made[0].ensemble&&made[0].ensemble===made[1].ensemble)
  // Une partie se modifie ensuite comme toute autre fiche, avec la version reçue.
  await q(items+'/'+a.data.id,{method:'PUT',data:{type:'Feature',properties:{version:a.data.properties.version,quartier:'Nord'},geometry:ring(396000,593600,30,20)},headers:inUtm})
  const all=(await rows('parcelles')).map(r=>({...r.cells,id:r.id})),ctx=landSheets.context((await rows('parcelles')),'2026-01-01'),own=ctx.rows('parcelles').find(r=>r.id===a.data.id);assert.ok(all.length);assert.ok(!ctx.risk(own).flags.some(f=>/déjà enregistrés/.test(f)))
  // Refus clairs : surface de l’ensemble, vide, trop de parties, fiche existante.
  for(const [p,g,why] of [[{designation:'X',surface:800},two(396500),/Surface déclarée/],[{designation:'X'},{type:'MultiPolygon',coordinates:Array.from({length:51},(_,i)=>ring(396500+i*10,593600,5,5).coordinates)},/50 parties/]])assert.match((await send(p,g,422)).data.description,why)
  const v=(await q(items+'/'+a.data.id)).data.properties.version;assert.match((await q(items+'/'+a.data.id,{method:'PUT',data:{type:'Feature',properties:{version:v},geometry:two()},headers:inUtm,status:422})).data.description,/fiche existante/);assert.equal((await rows('parcelles')).length,count+2)
  const line=await send({nom:'Réseau',nature:'Canalisation'},{type:'MultiLineString',coordinates:[[[395700,593640],[395800,593700]],[[395900,593640],[395950,593700]]]},201,{},'/collections/zones-lignes/items');assert.equal(line.data.parties.length,2);assert.equal((await rows('zones')).filter(r=>r.cells.ensemble).length,2)
})
test('contour avec trou · coupé en parties simples, surface exacte, sommets d’origine seulement',()=>{
  const {area,defects}=landCore,sq=(x,y,w,h=w)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],round=(x,y,r,n)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(i/n*2*Math.PI),y+r*Math.sin(i/n*2*Math.PI)])
  const ell=[[0,0],[60,0],[60,60],[40,60],[40,20],[0,20]],cases=[[sq(0,0,30,20),[sq(5,5,3)]],[sq(0,0,30).reverse(),[sq(5,5,20)]],[sq(0,0,30),[sq(3,3,4),sq(12,12,4),sq(22,5,4),sq(5,22,3)]],[ell,[sq(45,30,10),sq(5,5,8)]],[round(0,0,50,60),[round(5,3,20,40)]],[sq(0,0,40),[[[10,10],[30,10],[30,30],[10,30],[10,25],[25,25],[25,15],[10,15]]]]]
  for(const [outer,holes] of cases){
    const parts=pierce(outer,holes),known=new Set([outer,...holes].flat().map(String)),want=area(outer)-holes.reduce((n,h)=>n+area(h),0)
    assert.equal(parts.length,holes.length+1);assert.ok(Math.abs(parts.reduce((n,p)=>n+area(p),0)-want)<1e-6)
    for(const p of parts){assert.deepEqual(defects(p),[]);assert.ok(p.every(v=>known.has(String(v))));for(const h of holes)assert.ok(landGeo.overlap(p,h)<1e-6,'le vide reste vide')}
    parts.forEach((p,i)=>parts.slice(i+1).forEach(q=>assert.ok(landGeo.overlap(p,q)<1e-6)))
  }
})
test('parcelle trouée dessinée dans QGIS · deux fiches qui entourent le vide, fiche existante intacte',async t=>{
  const {key,ogc,rows}=await open(t),q=ogc(await key(['parcelles'],true)),items='/collections/parcelles/items',holed={type:'Polygon',coordinates:[ring(396000,593600,30,20).coordinates[0],ring(396010,593606,5,4).coordinates[0]]},count=(await rows('parcelles')).length
  const a=(await q(items,{method:'POST',data:{type:'Feature',properties:{designation:'Domaine troué'},geometry:holed},headers:inUtm,status:201})).data,own=(await rows('parcelles')).filter(r=>a.parties.includes(r.id)).map(r=>r.cells)
  assert.equal(a.parties.length,2);assert.equal(own.reduce((n,c)=>n+c.levee,0),580);assert.ok(own[0].ensemble&&own[0].ensemble===own[1].ensemble)
  const multi=(await q(items,{method:'POST',data:{type:'Feature',properties:{designation:'Mixte'},geometry:{type:'MultiPolygon',coordinates:[holed.coordinates,ring(396100,593600,9,9).coordinates]}},headers:inUtm,status:201})).data;assert.equal(multi.parties.length,3);assert.equal((await rows('parcelles')).length,count+5)
  const two={type:'Polygon',coordinates:[...holed.coordinates,ring(396012,593607,6,2).coordinates[0]]};assert.match((await q(items,{method:'POST',data:{type:'Feature',properties:{designation:'X'},geometry:two},headers:inUtm,status:422})).data.description,/se recouvrent/)
  assert.match((await q(items+'/'+a.id,{method:'PUT',data:{type:'Feature',properties:{version:a.properties.version},geometry:holed},headers:inUtm,status:422})).data.description,/fiche existante/)
})
test('suppression · droit distinct, objet lié ou dépassé refusé, trace au journal',async t=>{
  const {base,lead,key,ogc,edit,rows}=await open(t),scope=['parcelles','zones','points'],items='/collections/parcelles/items/',secret=async more=>(await lead('open',{action:'key',label:'QGIS',scope,days:30,...more})).secret
  const plain=ogc(await secret({writable:true}));await plain(items+'1',{method:'DELETE',status:405})
  // Le droit de suppression seul ne suffit pas.
  const lone=ogc(await secret({removable:true}));await lone(items+'1',{method:'DELETE',status:405})
  const q=ogc(await secret({writable:true,removable:true})),polygon=async name=>(await q('/collections/parcelles/items',{method:'POST',data:{type:'Feature',properties:{designation:name},geometry:ring(396000,593600,30,20)},headers:inUtm,status:201})).data.id
  const a=await polygon('A'),b=await polygon('B');assert.equal((await q(items+a,{method:'OPTIONS',status:204})).headers.get('allow'),'GET, PUT, DELETE, OPTIONS')
  await edit(b,{mere:a});const linked=await q(items+a,{method:'DELETE',status:409});assert.match(linked.data.description,/Ligne utilisée/)
  await q(items+b,{method:'DELETE',headers:{'If-Match':'"autre"'},status:412});assert.equal((await rows('parcelles')).filter(r=>[a,b].includes(r.id)).length,2)
  await q(items+b,{method:'DELETE',status:204});await q(items+a,{method:'DELETE',status:204});await q(items+a,{method:'DELETE',status:404});assert.equal((await rows('parcelles')).some(r=>[a,b].includes(r.id)),false)
  await q('/collections/parcelles/items',{method:'DELETE',status:405})
  assert.ok(JSON.stringify(await lead('audit')).includes('API · QGIS'))
})
test('bornes et lignes · système du levé, déplacement et refus hors WGS 84',async t=>{
  const {lead,key,ogc,rows}=await open(t),q=ogc(await key(['zones','points','leves'],true)),leve=(await lead('land-rows',{ops:[{op:'add',sheet:'leves',cells:{chantier:'Ancien',systeme:'Abidjan 1987 / UTM 30N'}}]},{'Idempotency-Key':'leve-0001'})).rows[0].id
  const old=(await lead('land-rows',{ops:[{op:'add',sheet:'points',cells:{nom:'A1',code:'BD',leve,x:395844,y:593671}}]},{'Idempotency-Key':'point-0001'})).rows[0].id,items='/collections/bornes/items/'
  const a=(await q(items+old+'?crs='+UTM)).data;assert.equal(a.properties.systeme,'Abidjan 1987 / UTM 30N');const gap=Math.hypot(a.geometry.coordinates[0]-395844,a.geometry.coordinates[1]-593671);assert.ok(gap>50&&gap<1000,'écart de datum '+gap)
  await q(items+old,{method:'PUT',data:{type:'Feature',properties:{version:a.properties.version},geometry:{type:'Point',coordinates:[395000,593000]}},headers:inUtm,status:409})
  const b=(await q('/collections/bornes/items')).data.features.find(f=>f.properties.nom==='B1');await q(items+b.id,{method:'PUT',data:{type:'Feature',properties:{...b.properties,borne:'Détruite'},geometry:{type:'Point',coordinates:[395850.1234,593670.5]}},headers:inUtm})
  const kept=(await rows('points')).find(r=>r.id===b.id).cells;assert.deepEqual([kept.x,kept.y,kept.borne],[395850.123,593670.5,'Détruite'])
  const line=await q('/collections/zones-lignes/items',{method:'POST',data:{type:'Feature',properties:{nom:'Piste',nature:'Piste rurale'},geometry:{type:'LineString',coordinates:[[395700,593640],[395800,593700]]}},headers:inUtm,status:201});assert.equal((await rows('zones')).find(r=>r.id===line.data.id).cells.forme,'Ligne')
})
test('projet QGIS · couches autorisées, titre protégé, aucune clé',()=>{
  const text=landQgis.project('https://exemple.ci/api/v1/ogc','Cabinet <A> & "B"',['zones']);assert.match(text,/typename=&#39;zones&#39;/);assert.ok(!text.includes('typename=&#39;parcelles&#39;')&&!text.includes('<A>')&&!/lpa_|password/.test(text))
})
