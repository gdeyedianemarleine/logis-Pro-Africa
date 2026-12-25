import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {open} from './fixtures/agence-essai.mjs'
import {cleanJpeg,cleanPng,cleanVideo} from './media-clean.mjs'
import {publicNames} from './public-names.mjs'

// Image de 64 × 32 dessinée par un navigateur, au format 2 pour 1.
const JPEG=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAAgAEADASIAAhEBAxEB/8QAGAABAAMBAAAAAAAAAAAAAAAAAAIEBgX/xAAiEAEAAQIEBwAAAAAAAAAAAAAAAwIRARRTkgUSEzFDgsH/xAAXAQEBAQEAAAAAAAAAAAAAAAAABAEC/8QAGhEBAAEFAAAAAAAAAAAAAAAAAAIBERITUf/aAAwDAQACEQMRAD8A0wzuZn15N+JmZ9eTfiJ99OL3GvD7fHMSrlkkt1K6qrdubG9kWJ5yylcAHIAAAAAAAAAD/9k=','base64')
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAAAgCAYAAACinX6EAAAAgklEQVR4AeyTsQ2AQAwDo4wCQ8JMMOTTu6EgjfFFSpHiX7F96TVc23Usp+4KLwwIB6AgAALCHeAEwgGo3u+zJtvNUE7ALbHpfSFg2lG3/yDALbGv++p7CFBH0mYISEtc9UKAOpI2Q0Ba4qoXAtSRtBkC0hJXvRCgjqTNEPD3xN/0PQAAAP//wMcvHgAAAAZJREFUAwDxMszBJHtBNgAAAABJRU5ErkJggg==','base64')
const VIDEO=readFileSync(new URL('./fixtures/video-position.mp4',import.meta.url)),octets='application/octet-stream'
const segment=(mark,text)=>{const b=Buffer.from(text,'latin1'),h=Buffer.alloc(4);h[0]=255;h[1]=mark;h.writeUInt16BE(b.length+2,2);return Buffer.concat([h,b])}
const spy=Buffer.concat([JPEG.subarray(0,2),segment(0xe1,'Exif\0\0GPSPOSITION'),segment(0xfe,'<script>GPSPOSITION'),JPEG.subarray(2),Buffer.from('GPSPOSITION après la fin')])
const chunk=(type,text)=>{const b=Buffer.alloc(12+text.length);b.writeUInt32BE(text.length,0);b.write(type+text,4,'latin1');return b}

test('image et vidéo · position et métadonnées retirées, dessin inchangé, fichiers trompeurs refusés',()=>{
  const j=cleanJpeg(spy);assert.deepEqual([j.width,j.height],[64,32]);assert.ok(j.bytes.equals(JPEG));assert.ok(!j.bytes.includes('GPSPOSITION'))
  const p=cleanPng(Buffer.concat([PNG.subarray(0,33),chunk('eXIf','GPSPOSITION'),chunk('tEXt','GPSPOSITION'),PNG.subarray(33)]));assert.ok(p.bytes.equals(PNG));assert.deepEqual([p.width,p.height],[64,32])
  const v=cleanVideo(VIDEO).bytes;assert.ok(VIDEO.includes('GPS(-4.0083'));assert.ok(!v.includes('GPS')&&!v.includes('05.35'));assert.equal(v.length,VIDEO.length)
  assert.ok(cleanVideo(v).bytes.equals(v),'déjà propre : rien ne change')
  for(const bad of [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">'.padEnd(400)),JPEG.subarray(0,300),Buffer.alloc(400)])assert.throws(()=>cleanJpeg(bad),/illisible/)
  for(let i=8;i<VIDEO.length;i+=97)try{cleanVideo(VIDEO.subarray(0,i))}catch(e){assert.equal(e.status,422)}
  const broken=Buffer.from(VIDEO);broken.write('moof',broken.indexOf('mdat'),'latin1');assert.throws(()=>cleanVideo(broken),/fragments|illisible/)
})
test('nom court · unique entre agences, réservé, retiré puis bloqué un an, réponse identique',()=>{
  let now=1e12;const db=new DatabaseSync(':memory:'),n=publicNames(db,{clock:()=>now})
  assert.equal(n.take(1,'cabinet-kone'),'cabinet-kone');assert.equal(n.find('cabinet-kone'),1);assert.equal(n.of(1),'cabinet-kone')
  const refusal=f=>{try{f()}catch(e){return e.status+e.message}},taken=refusal(()=>n.take(2,'cabinet-kone'));assert.match(taken,/^409/);assert.equal(refusal(()=>n.take(2,'sigfu')),taken)
  for(const bad of ['ab','Koné','a--b','-abc','123456','a'.repeat(41),'a/b',null,{}])assert.throws(()=>n.take(1,bad),/3 à 40/)
  n.take(1,'kone-geometre');assert.equal(n.find('cabinet-kone'),null,'un seul nom actif');assert.equal(refusal(()=>n.take(2,'cabinet-kone')),taken)
  assert.equal(n.release(1),true);assert.equal(n.find('kone-geometre'),null);assert.equal(n.of(1),null);n.take(1,'cabinet-kone')
  for(const x of ['un-a','un-b','un-c'])n.take(1,x);assert.throws(()=>n.take(1,'un-d'),/5 noms/)
  now+=366*864e5;assert.equal(n.take(2,'cabinet-kone'),'cabinet-kone');assert.equal(n.find('un-c'),1)
})

const NAMES=['S3_ENDPOINT','S3_BUCKET','S3_REGION','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY','VAULT_KEY']
async function bench(t,env={}){
  const before=NAMES.map(k=>[k,process.env[k]]);for(const k of NAMES)delete process.env[k];Object.assign(process.env,env);t.after(()=>{for(const [k,v] of before)if(v===undefined)delete process.env[k];else process.env[k]=v})
  const kit=await open(t),guest=kit.agent();let cookie=''
  // Les envois binaires passent par la même session que la direction.
  const login=async(login,password,code)=>{const r=await fetch(kit.base+'auth/login',{method:'POST',headers:{'Content-Type':'application/json','User-Agent':'Mozilla/5.0 (Windows NT 10.0) Chrome/130'},body:JSON.stringify({login,code,password,space:'land'})});return r.headers.get('set-cookie').split(';')[0]}
  cookie=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026');const staffCookie=await login('terrain','MotDePasse!2026')
  const raw=async(path,bytes,headers={},who=cookie)=>{const r=await fetch(kit.base+path,{method:bytes===undefined?'GET':'POST',headers:{cookie:who,'User-Agent':'Mozilla/5.0 (Windows NT 10.0) Chrome/130',...(bytes===undefined?{}:{'Content-Type':octets}),...headers},body:bytes}),body=Buffer.from(await r.arrayBuffer());let data;try{data=JSON.parse(body)}catch{};return {status:r.status,body,data,headers:r.headers}}
  const ok=async(call,...a)=>{const r=await call(...a);assert.ok(r.status<300,JSON.stringify([a,r.data]).slice(0,400));return r.data}
  const rows=async sheet=>(await ok(kit.boss,'land-rows')).filter(r=>r.sheet===sheet)
  const access=async(profile,scope,more={})=>{const a=await ok(kit.boss,'open',{action:'invite',profile,name:profile+' essai',days:30,scope,...more});return {...a,key:{token:a.token,code:a.code}}}
  const file=(key,what)=>raw('portal-file',JSON.stringify({...key,...what}),{'Content-Type':'application/json',cookie:''})
  const send=(key,name,bytes)=>raw('portal-file',bytes,{'X-Portail-Lien':key.token,'X-Portail-Code':key.code,'X-Portail-Nom':encodeURIComponent(name),cookie:''})
  return {...kit,guest,raw,ok,rows,access,file,send,staffCookie}
}
const q=o=>'portal-media?'+new URLSearchParams(o),pdf='data:application/pdf;base64,'+Buffer.from('%PDF-1.4 procuration').toString('base64'),day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10)

test('avancement et 360° · rien par défaut, chaque client ne voit que ses fiches, page publique au choix',async t=>{
  const {boss,staff,guest,raw,ok,rows,access,file,add,staffCookie}=await bench(t),[one,two]=await rows('parcelles')
  const a=await access('Diaspora',{parcelles:[one.id]}),b=await access('Client',{parcelles:[two.id]}),shot={kind:'photo',sheet:'parcelles',ref:one.id,title:'Clôture posée',day:day(-1)}
  const made=await raw(q(shot),spy);assert.equal(made.status,200,JSON.stringify(made.data));const id=made.data.id
  assert.deepEqual((await ok(guest,'portal',a.key)).medias,[]);assert.equal((await file(a.key,{media:id})).status,404)
  assert.deepEqual((await ok(boss,'open')).showcase.medias.map(m=>[m.portal,m.public,m.who]),[[0,0,['Diaspora essai']]])
  assert.equal((await boss('open',{action:'media-show',id,portal:true,public:true})).status,422);await ok(boss,'open',{action:'media-show',id,portal:true,public:false})
  const seen=(await ok(guest,'portal',a.key)).medias;assert.deepEqual([seen.length,seen[0].titre,seen[0].date],[1,'Clôture posée',day(-1)]);assert.ok(!JSON.stringify(seen).includes('author'))
  const got=await file(a.key,{media:id});assert.ok(got.body.equals(JPEG),'image nettoyée');assert.equal(got.headers.get('content-type'),octets);assert.match(got.headers.get('content-disposition'),/^attachment/)
  assert.deepEqual((await ok(guest,'portal',b.key)).medias,[]);assert.equal((await file(b.key,{media:id})).status,404);assert.equal((await file({...a.key,code:'00000000'},{media:id})).status,404)
  for(const [bad,bytes,status] of [[{day:day(3)},spy,422],[{ref:999999},spy,404],[{sheet:'contacts'},spy,422],[{},Buffer.from('<svg onload="alert(1)"/>'.padEnd(500)),422],[{},Buffer.alloc(700*1024),413],[{kind:'video'},VIDEO,503]])assert.equal((await raw(q({...shot,...bad}),bytes)).status,status,JSON.stringify(bad))
  // Un agent foncier prépare, la direction publie.
  assert.equal((await raw(q({...shot,title:'Terrain'}),JPEG,{},staffCookie)).status,200);assert.equal((await staff('open',{action:'media-show',id,portal:true,public:false})).status,403)
  // Photo 360° : points d’intérêt vérifiés, page publique au choix de la direction.
  const pano=await add(boss,'panoramas',{titre:'Entrée',parcelle:one.id,date:day(-1),cap:90}),spin={kind:'pano',sheet:'parcelles',ref:one.id,source:pano,title:'Entrée du terrain',day:day(-1),points:JSON.stringify([{yaw:10,pitch:-5,label:'Borne <b>B1</b>'}])}
  assert.equal((await raw(q({...spin,ref:two.id}),JPEG)).status,404);assert.equal((await raw(q({...spin,points:'[{"yaw":900,"pitch":0,"label":"x"}]'}),JPEG)).status,422)
  const view=(await raw(q(spin),JPEG)).data.id,token=(await ok(boss,'open',{action:'publish'})).token
  assert.deepEqual((await ok(guest,'public-page',{token})).vues,[]);assert.equal((await file({token},{vue:view})).status,404)
  await ok(boss,'open',{action:'media-show',id:view,portal:false,public:true});const vues=(await ok(guest,'public-page',{token})).vues;assert.deepEqual([vues.length,vues[0].cap,vues[0].points[0].label],[1,90,'Borne <b>B1</b>'])
  assert.ok((await file({token},{vue:view})).body.equals(JPEG));assert.equal((await file({token},{vue:id})).status,404,'une photo de client ne sort pas');assert.equal((await ok(guest,'portal',a.key)).medias.length,1)
  // Republier remplace l’image, garde le choix, et la suppression coupe tout.
  const again=(await raw(q(spin),JPEG)).data.id;assert.equal((await ok(guest,'public-page',{token})).vues[0].id,again);await ok(boss,'open',{action:'media-remove',id:again});assert.deepEqual((await ok(guest,'public-page',{token})).vues,[])
  // Sauvegarde : les images reviennent, sans être republiées.
  const snapshot=await ok(boss,'backup/export');assert.equal(snapshot.data.showcase.medias.length,2);const {root}={root:boss};await ok(root,'backup/restore',{mode:'replace',snapshot});const after=(await ok(boss,'open')).showcase.medias;assert.deepEqual(after.map(m=>[m.portal,m.public]),[[0,0],[0,0]])
  snapshot.data.showcase.medias[0].bytes=spy.toString('base64');assert.ok((await boss('backup/restore',{mode:'replace',snapshot})).status>=400)
})
test('lot acheté · l’acquéreur suit son lot et son lotissement, pas ceux des autres',async t=>{
  const {boss,guest,raw,ok,rows,access,add}=await bench(t),state=await ok(boss,'state'),lot=state.lots.find(l=>l.status==='Disponible'),other=state.lots.find(l=>l.id!==lot.id&&l.status==='Disponible'),client=state.contacts[0].id,sale={id:await add(boss,'ventes',{reference:'V-ESSAI',client,lot:lot.id,prix:1e6,date:day(0)})}
  const a=await access('Diaspora',{ventes:[sale.id]})
  for(const [sheet,ref,title] of [['lots',lot.id,'Mon lot'],['lots',other.id,'Lot voisin'],['developments',lot.developmentId,'Voirie']]){const {id}=(await raw(q({kind:'photo',sheet,ref,title,day:day(0)}),JPEG)).data;await ok(boss,'open',{action:'media-show',id,portal:true,public:false})}
  assert.deepEqual((await ok(guest,'portal',a.key)).medias.map(m=>m.titre).sort(),['Mon lot','Voirie'])
})
test('procuration · dépôt unique, validité, visa, révocation par le client',async t=>{
  const {boss,staff,guest,ok,rows,access}=await bench(t),[plot,far]=await rows('parcelles'),contact=(await ok(boss,'contacts',{name:'Client Diaspora',phone:'0700000000',role:'Prospect'})).id
  const a=await access('Diaspora',{parcelles:[plot.id]},{contact}),b=await access('Notaire',{parcelles:[plot.id]}),had=(await rows('pieces')).length
  const ask={...a.key,action:'procuration',mandant:'Awa Essai',mandataire:'Yao Essai',objet:'Signer le procès-verbal de bornage',debut:day(-1),fin:day(90),parcelle:plot.id,compris:true,file:{name:'procuration.pdf',data:pdf},key:'procuration-0001'}
  for(const [bad,status] of [[{compris:false},422],[{fin:day(-5)},422],[{fin:day(4000)},422],[{debut:'2026-02-31'},422],[{parcelle:far.id},403],[{file:{name:'x.svg',data:'data:image/svg+xml;base64,PHN2Zz4='}},422],[{file:undefined,fichier:999},404]])assert.equal((await guest('portal',{...ask,...bad})).status,status,JSON.stringify(bad))
  assert.equal((await rows('pieces')).length,had);assert.equal((await ok(guest,'portal',a.key)).fichiers.length,0,'rien ne reste après un refus')
  assert.equal((await guest('portal',{...ask,...b.key})).status,403)
  const sent=await ok(guest,'portal',ask);await ok(guest,'portal',ask);assert.equal((await rows('pieces')).length,had+1);assert.deepEqual([sent.procurations.length,sent.procurations[0].etat,sent.procurations[0].original],[1,'À examiner',false])
  const piece=(await rows('pieces')).at(-1);assert.deepEqual([piece.cells.nature,piece.cells.controle,piece.cells.expiration,piece.cells.client],['Procuration','À contrôler',day(90),contact]);assert.ok((await rows('echanges')).some(e=>/à viser/.test(e.cells.objet)))
  const id=sent.procurations[0].id;assert.equal((await staff('open',{action:'power-visa',id,accord:true,lu:true})).status,403);assert.equal((await boss('open',{action:'power-visa',id,accord:true})).status,422);assert.equal((await boss('open',{action:'power-visa',id,accord:false})).status,422)
  await ok(boss,'open',{action:'power-visa',id,accord:true,lu:true,original:false});let p=(await ok(guest,'portal',a.key)).procurations[0];assert.deepEqual([p.etat,p.original,!!p.visa],['Visée',false,true]);assert.ok(!JSON.stringify(p).includes('decide'))
  // Validité lue dans le registre du cabinet.
  await ok(boss,'land-rows',{ops:[{op:'set',id:piece.id,cells:{expiration:day(-1)}}]});assert.equal((await ok(guest,'portal',a.key)).procurations[0].etat,'Expirée');await ok(boss,'land-rows',{ops:[{op:'set',id:piece.id,cells:{expiration:day(30)}}]})
  assert.equal((await guest('portal',{...b.key,action:'revoquer',id,key:'revocation-0001'})).status,404)
  p=(await ok(guest,'portal',{...a.key,action:'revoquer',id,key:'revocation-0002'})).procurations[0];assert.equal(p.etat,'Révoquée');assert.equal((await rows('pieces')).find(r=>r.id===piece.id).cells.controle,'Rejetée')
  assert.equal((await boss('open',{action:'power-visa',id,accord:true,lu:true})).status,409);assert.equal((await ok(boss,'open')).showcase.powers.length,1)
  await ok(boss,'open',{action:'uninvite',id:a.id});assert.equal((await ok(boss,'open')).showcase.powers.length,0,'les noms partent avec l’accès')
  // Effacement demandé par le client : le registre et les échanges perdent aussi ces noms.
  await ok(boss,'rgpd/anonymize/'+contact,{});assert.doesNotMatch(JSON.stringify(await ok(boss,'land-rows')),/Awa Essai|Yao Essai/)
})
test('identité et nom court · contraste, image seule, plusieurs agences, réponse unique',async t=>{
  const {boss,root,agent,guest,ok,access,rows,base}=await bench(t),[plot]=await rows('parcelles'),png='data:image/png;base64,'+PNG.toString('base64')
  assert.equal((await boss('open',{action:'look-set',couleur:'#ffee00',logo:null})).status,422);assert.equal((await boss('open',{action:'look-set',couleur:'red;}',logo:null})).status,422)
  for(const logo of ['data:image/svg+xml;base64,PHN2Zz4=','data:image/png;base64,'+Buffer.from('<svg/>'.padEnd(99)).toString('base64'),'https://exemple.ci/logo.png'])assert.equal((await boss('open',{action:'look-set',couleur:null,logo})).status,422)
  await ok(boss,'open',{action:'look-set',couleur:'#7a1f3d',logo:png});const a=await access('Client',{parcelles:[plot.id]});assert.deepEqual((await ok(guest,'portal',a.key)).identite,{couleur:'#7a1f3d',logo:png})
  assert.equal((await boss('open',{action:'name-set',nom:'cabinet-demo'})).status,409,'page non publiée');const {token}=await ok(boss,'open',{action:'publish'});await ok(boss,'open',{action:'name-set',nom:'cabinet-demo'})
  const page=await ok(guest,'public-page',{nomPage:'cabinet-demo'});assert.equal(page.identite.couleur,'#7a1f3d');assert.ok(!JSON.stringify(page).includes(token),'le lien secret ne sort pas')
  // Seconde agence sur le même serveur.
  await ok(root,'admin/agencies',{name:'Agence Deux'});const list=(await ok(root,'admin/overview')).agencies,two=list.find(x=>x.name==='Agence Deux').id
  await ok(root,'admin/users',{login:'deux',name:'Direction Deux',role:'manager',agencyId:two,password:'MotDePasse!2026'});const second=agent();await ok(second,'auth/login',{login:'deux',password:'MotDePasse!2026'});await ok(second,'agency-service',{service:'land'})
  await ok(second,'open',{action:'publish'});const refused=await second('open',{action:'name-set',nom:'cabinet-demo'});assert.equal(refused.status,409);assert.equal(refused.data.error,(await second('open',{action:'name-set',nom:'cadastre'})).data.error)
  await ok(second,'open',{action:'name-set',nom:'agence-deux'});assert.equal((await ok(guest,'public-page',{nomPage:'agence-deux'})).cabinet.nom,'Agence Deux');assert.equal((await ok(guest,'public-page',{nomPage:'agence-deux'})).identite,null)
  // Agence absente, page retirée, faux jeton : la même réponse, mot pour mot.
  await ok(second,'open',{action:'unpublish',id:1});const said=[];for(const body of [{nomPage:'agence-deux'},{nomPage:'inconnue'},{nomPage:'sigfu'},{nomPage:'../x'},{nomPage:7},{token:two+'.'+'0'.repeat(24)},{token:'987.'+'0'.repeat(24)},{token:'1.'+'0'.repeat(24)},{}]){const r=await guest('public-page',body);said.push(r.status+r.data.error)}
  assert.deepEqual([...new Set(said)],['404Cette page n’est pas publiée.']);const doors=[];for(const token of [two,987,1].map(n=>n+'.'+'0'.repeat(64))){const r=await guest('portal',{token,code:'12345678'});doors.push(r.status+r.data.error)}assert.equal(new Set(doors).size,1)
  await ok(boss,'open',{action:'name-drop'});assert.equal((await guest('public-page',{nomPage:'cabinet-demo'})).status,404);assert.equal((await second('open',{action:'name-set',nom:'cabinet-demo'})).status,409)
  // L’adresse courte rend toujours la même page, que le nom existe ou non.
  const home=base.replace(/api\/$/,''),pages=await Promise.all(['c/cabinet-demo','c/personne'].map(p=>fetch(home+p).then(async r=>r.status+await r.text())));assert.equal(pages[0],pages[1]);assert.match(pages[0],/^200[\s\S]*demarches\.js/)
})
test('fichiers lourds · dépôt et retrait chiffrés, type contrôlé, cloisonnés, effacés avec l’accès',async t=>{
  const box=new Map(),s3=createServer(async(r,w)=>{const c=[];for await(const x of r)c.push(x);if(r.method==='PUT'){box.set(r.url,Buffer.concat(c));w.end()}else if(r.method==='DELETE'){box.delete(r.url);w.writeHead(204).end()}else box.has(r.url)?w.end(box.get(r.url)):w.writeHead(404).end()});s3.listen(0,'127.0.0.1');await once(s3,'listening');t.after(()=>{s3.closeAllConnections();s3.close()})
  const {boss,guest,raw,ok,rows,access,file,send,staffCookie}=await bench(t,{S3_ENDPOINT:'http://127.0.0.1:'+s3.address().port,S3_BUCKET:'pieces',S3_ACCESS_KEY_ID:'a',S3_SECRET_ACCESS_KEY:'b',VAULT_KEY:'c'.repeat(64)}),[plot]=await rows('parcelles')
  const a=await access('Notaire',{parcelles:[plot.id]}),b=await access('Client',{parcelles:[plot.id]}),big=Buffer.concat([Buffer.from('%PDF-1.7 '),Buffer.alloc(3*1024*1024,7)])
  assert.equal((await ok(guest,'portal',a.key)).depot.lourd,true)
  const done=await send(a.key,'Acte signé.pdf',big);assert.equal(done.status,200,JSON.stringify(done.data));assert.equal(box.size,1);assert.ok(![...box.values()][0].includes('%PDF'));const id=done.data.id
  for(const [name,bytes,status] of [['a.html',Buffer.from('<script>alert(1)</script>'.padEnd(50)),422],['a.svg',Buffer.from('<svg/>'.padEnd(50)),422],['a.pdf',Buffer.from('<script>'.padEnd(50)),422],['a.zip',Buffer.from('PK\x03\x04'.padEnd(50)),422],['a.exe',big,422]])assert.equal((await send(a.key,name,bytes)).status,status,name)
  assert.equal((await send({...a.key,code:'11111111'},'a.pdf',big)).status,404);assert.equal(box.size,1)
  const back=await file(a.key,{fichier:id});assert.ok(back.body.equals(big));assert.equal(back.headers.get('content-type'),octets);assert.equal((await file(b.key,{fichier:id})).status,404);assert.equal((await guest('portal',{...a.key,action:'fichier',id})).status,409)
  assert.ok((await raw('portal-media/'+id+'/fichier')).body.equals(big));assert.equal((await raw('portal-media/'+id+'/fichier',undefined,{},staffCookie)).status,403)
  // Envoi du cabinet pour accord : l’empreinte lie la réponse au fichier.
  const deal=(await raw(q({partner:b.id,name:'Mandat.pdf',accord:'1'}),big)).data.id;assert.ok(deal);assert.equal((await raw(q({partner:b.id,name:'x.jpg',accord:'1'}),JPEG)).status,422);const sum=createHash('sha256').update(big).digest('hex'),yes={...b.key,action:'accorder',id:deal,sha:sum,accord:true,lu:true,nom:'Client Essai'}
  {const r=await guest('portal',yes);assert.equal(r.status,422,r.data.error);assert.match(r.data.error,/lisez le document/)};await file(b.key,{fichier:deal});await ok(guest,'portal',yes)
  // Vidéo : nettoyée avant l’envoi au stockage.
  const film=(await raw(q({kind:'video',sheet:'parcelles',ref:plot.id,title:'Survol',day:day(0)}),VIDEO)).data.id;await ok(boss,'open',{action:'media-show',id:film,portal:true,public:false});const seen=await file(a.key,{media:film});assert.equal(seen.headers.get('x-fichier-type'),'video/mp4');assert.ok(!seen.body.includes('GPS'));assert.equal(box.size,3)
  await ok(boss,'open',{action:'uninvite',id:a.id});assert.equal(box.size,2);await ok(boss,'open',{action:'unfile',id:deal});await ok(boss,'open',{action:'media-remove',id:film});assert.equal(box.size,0)
})
