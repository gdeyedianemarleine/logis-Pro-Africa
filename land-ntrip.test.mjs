// Relais NTRIP · les stations sont des serveurs d’essai locaux. La trame 1005 est l’exemple publié dans la norme RTCM 10403.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer as tcp} from 'node:net'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import './public/land-core.js'
import './public/land-schema.js'
import './public/gnss-core.js'
import {openNtrip,readTarget,sourceTable} from './land-ntrip.mjs'
import {application} from './server.mjs'

const FRAME=Buffer.from('D300133ED7D30202980EDEEF34B4BD62AC0941986F33360B98','hex')
const GGA=gnssCore.gga({lat:5.36,lon:-3.95,quality:1,sats:9,hdop:.8,alt:12,sep:25},new Date('2026-01-02T03:04:05Z'))
const TABLE='SOURCETABLE 200 OK\r\nContent-Type: text/plain\r\n\r\nSTR;ABJ1;Abidjan;RTCM 3.2;1005(10),1077(1);2;GPS+GLO;Essai;CIV;5.36;356.05;1;0;Test;none;B;N;9600;\r\nNET;X;;;\r\nENDSOURCETABLE\r\n'
async function caster(t,answer){
  const seen=[],server=tcp(s=>{let head='';const say={text:''};seen.push(say);s.on('error',()=>{});s.on('data',c=>{say.text+=c;if(!head&&say.text.includes('\r\n\r\n')){head=say.text;answer(s,head)}})})
  server.listen(0,'127.0.0.1');await once(server,'listening');const port=server.address().port,before=process.env.LOGIS_PRIVATE_HOSTS;process.env.LOGIS_PRIVATE_HOSTS='127.0.0.1:'+port
  t.after(()=>{if(before===undefined)delete process.env.LOGIS_PRIVATE_HOSTS;else process.env.LOGIS_PRIVATE_HOSTS=before;server.close()})
  return {port,seen,target:more=>readTarget({host:'127.0.0.1',port,mount:'ABJ1',user:'geo',password:'secret',...more})}
}
const collect=async(link,size)=>{let got=Buffer.from(link.first);link.socket.on('data',c=>{got=Buffer.concat([got,c])});link.socket.resume();for(let i=0;i<100&&got.length<size;i++)await wait(10);link.socket.destroy();return got}

test('RTCM 3 · exemple de la norme, flux coupé, trame abîmée',()=>{
  const r=gnssCore.rtcm(),noise=Buffer.concat([Buffer.from('$GP bruit\xd3','latin1'),FRAME,FRAME]);for(const b of noise)r.feed(new Uint8Array([b]))
  assert.equal(r.stats.frames,2);assert.deepEqual(r.stats.types,{1005:2});assert.equal(r.stats.station,2003)
  const p=gnssCore.cartesian(r.stats.base);[1114104.5999,-4850729.7108,3975521.4643].forEach((v,i)=>assert.ok(Math.abs(p[i]-v)<.001,p[i]+' '+v))
  const bent=Buffer.from(FRAME);bent[9]^=1;const b=gnssCore.rtcm();b.feed(bent);assert.equal(b.stats.frames,0);assert.ok(b.stats.bad>=1);assert.equal(b.stats.base,null)
})
test('position envoyée · phrase GGA relue à l’identique',()=>{
  const e=gnssCore.readNmea(GGA+'\r\n').epochs[0];assert.ok(Math.abs(e.lat-5.36)<1e-6&&Math.abs(e.lon+3.95)<1e-6);assert.equal(e.time,'030405.00')
  assert.match(gnssCore.gga({lat:5.9999999999,lon:-3.9999999999}),/,0600\.00000,N,00400\.00000,W,/)
})
test('adresse, port et identifiants contrôlés',()=>{
  const ok={host:'rtk.exemple.org',port:2101,mount:'A'};assert.equal(readTarget({...ok,mount:'/A'}).mount,'A')
  for(const bad of [{host:'a b'},{host:'a\r\nX: y'},{host:''},{port:25},{port:22},{port:70000},{mount:'A B'},{mount:'A\r\nB'},{user:'a:b'},{user:'a\nb'},{password:'a\r\nb'},{gga:'$GPGGA\r\nGET /'},{gga:7}])assert.throws(()=>readTarget({...ok,...bad}),e=>e.status===422,JSON.stringify(bad))
})
test('liste des points de montage',async t=>{
  const c=await caster(t,s=>s.end(TABLE)),out=await openNtrip(c.target({mount:''}));assert.equal(out.missing,false)
  assert.deepEqual(out.table.map(x=>[x.mount,x.city,x.country,x.lat,Math.round(x.lon*100)/100,x.nmea,x.auth,x.fee]),[['ABJ1','Abidjan','CIV',5.36,-3.95,true,true,false]])
  assert.equal((await openNtrip(c.target())).missing,true,'point inconnu : la station renvoie sa liste');assert.deepEqual(sourceTable('rien'),[])
})
test('corrections transmises à l’octet près, avec ou sans ligne vide, position envoyée',async t=>{
  for(const head of ['ICY 200 OK\r\n','ICY 200 OK\r\n\r\n','HTTP/1.1 200 OK\r\nContent-Type: gnss/data\r\n\r\n']){
    const c=await caster(t,s=>{s.write(head);setTimeout(()=>s.write(FRAME),30)}),link=await openNtrip(c.target({gga:GGA})),got=await collect(link,FRAME.length)
    const r=gnssCore.rtcm();r.feed(got);assert.equal(r.stats.frames,1,head);assert.deepEqual(got.subarray(-FRAME.length),FRAME)
    assert.match(c.seen[0].text,/^GET \/ABJ1 HTTP\/1\.0\r\n/);assert.ok(c.seen[0].text.includes('Basic '+Buffer.from('geo:secret').toString('base64')));assert.ok(c.seen[0].text.endsWith(GGA+'\r\n'))
  }
})
test('refus en clair : compte, page web, silence, adresse privée',async t=>{
  for(const [answer,why] of [['HTTP/1.0 401 Unauthorized\r\n\r\n',/identifiant/],['ERROR - Bad Password\r\n',/identifiant/],['HTTP/1.1 200 OK\r\nContent-Type: text/html\r\n\r\n<p>',/station NTRIP/],['SSH-2.0-x\r\n',/station NTRIP/],['HTTP/1.1 404 X\r\n\r\n',/point de montage/]]){const c=await caster(t,s=>s.end(answer));await assert.rejects(openNtrip(c.target()),why)}
  const mute=await caster(t,()=>{});await assert.rejects(openNtrip(mute.target(),{timeout:80}),/ne répond pas/)
  process.env.LOGIS_PRIVATE_HOSTS='';await assert.rejects(openNtrip(mute.target()),/Adresse privée refusée/)
})
test('route · session et domaine foncier exigés, flux coupé à la déconnexion',async t=>{
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  http.listen(0,'127.0.0.1');await once(http,'listening');t.after(()=>{http.closeAllConnections();http.close();app.close()})
  const base='http://127.0.0.1:'+http.address().port,post=(path,data,cookie='')=>fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Logis-Device':'a1'.repeat(16),cookie},body:JSON.stringify(data)})
  let gone=0;const c=await caster(t,s=>{s.write('ICY 200 OK\r\n\r\n');const beat=setInterval(()=>s.write(FRAME),20);s.on('close',()=>{clearInterval(beat);gone++})}),want={host:'127.0.0.1',port:c.port,mount:'ABJ1'}
  assert.equal((await post('land-ntrip',want)).status,401)
  const login=async space=>{const r=await post('auth/login',{space,login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]},cookie=await login('land')
  {const r=await post('land-ntrip',{...want,port:25},cookie);assert.equal(r.status,422,await r.text())}
  const stream=async()=>{const r=await post('land-ntrip',want,cookie);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/octet-stream/);const body=r.body.getReader(),check=gnssCore.rtcm();while(check.stats.frames<3)check.feed((await body.read()).value);assert.equal(check.stats.bad,0);return body}
  const first=await stream(),second=await stream();for(;;)if((await first.read()).done)break
  assert.equal(gone,1,'une seule liaison par compte');await second.cancel();for(let i=0;i<100&&gone<2;i++)await wait(10);assert.equal(gone,2,'station libérée quand l’écran se ferme')
})
