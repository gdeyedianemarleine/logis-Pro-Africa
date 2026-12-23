// NMEA, seuils, moyenne, UTM et RTKLIB · extraits réels, origine dans fixtures/gnss/LISEZMOI.md.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import './public/land-core.js'
import './public/land-schema.js'
import './public/gnss-core.js'
const g=gnssCore,file=n=>readFileSync(new URL('./fixtures/gnss/'+n,import.meta.url)),raw=file('f9p-autonome.nmea').toString('latin1')
const sign=body=>'$'+body+'*'+g.checksum(body)
// Trames construites pour l’essai seulement : aucun journal RTK fixe sous licence libre n’a été trouvé.
const gga=(t,q,{lat='0521.5960000',lon='00357.0720000',alt='12.340',age='1.0'}={})=>sign(`GNGGA,${t},${lat},N,${lon},W,${q},14,0.70,${alt},M,25.100,M,${age},0001`)
const gst=(t,h='0.010',v='0.018')=>sign(`GNGST,${t},,,,,${h},${h},${v}`)
const epochs=list=>g.readNmea(list.join('\r\n')+'\r\n').epochs

test('lit un journal réel de ZED-F9P et concorde avec les champs bruts',()=>{
  const {epochs:list,stats}=g.readNmea(raw)
  assert.equal(list.length,29);assert.equal(stats.bad,0)
  const e=list[0];assert.equal(e.time,'003956.00');assert.equal(e.date,'2019-04-12')
  assert.ok(Math.abs(e.lat+(45+52.65403/60))<1e-12);assert.ok(Math.abs(e.lon-(170+30.00668/60))<1e-12)
  assert.deepEqual([e.quality,e.sats,e.alt,e.sep,e.pdop,e.sn,e.se,e.vrms],[1,12,14.2,1.8,1.05,2.3,3.5,4])
  // Le point de référence écrit dans l’entête du journal, à la dispersion près.
  const a=g.average(list);assert.ok(Math.hypot((a.lat+45.8775915)*111000,(a.lon-170.500124833)*77500)<5)
})
test('un flux coupé n’importe où et mêlé à du binaire donne les mêmes époques',()=>{
  const list=[],r=g.reader(e=>list.push(e)),text=raw.replace(/\$GNGGA/g,'\xd3\x00\x13µb$$GNGGA')
  for(let i=0;i<text.length;i+=17)r.feed(text.slice(i,i+17));r.end()
  assert.deepEqual(list,g.readNmea(raw).epochs)
})
test('une somme fausse ou absente écarte la phrase',()=>{
  const ok=gga('101010.00',4);assert.equal(epochs([ok]).length,1)
  const bad=g.readNmea([ok.replace('0521','0522'),ok.replace(/\*.*/,''),''].join('\n'));assert.equal(bad.epochs.length,0);assert.deepEqual([bad.stats.bad,bad.stats.unsigned],[1,1])
  // Exemple public de la phrase GGA, dont la somme est 47.
  assert.equal(g.checksum('GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,'),'47')
})
test('les seuils refusent le flottant, l’imprécis, le simulé et la précision absente',()=>{
  const [ok]=epochs([gga('101010.00',4),gst('101010.00')]);assert.deepEqual(g.refuse(ok),[])
  const why=(q,h,more)=>g.refuse(epochs([gga('101010.00',q,more),...(h?[gst('101010.00',h)]:[])])[0])[0]
  assert.match(why(5,'0.010'),/fixe RTK exigée/);assert.match(why(4,'0.050'),/plan/);assert.match(why(4),/GST/);assert.match(why(8,'0.001'),/Simulateur/);assert.match(why(4,'0.010',{age:'45'}),/45 s/)
  const [invalid]=epochs([sign('GNRMC,101010.00,V,,,,,,,231226,,,N'),gga('101010.00',4)]);assert.deepEqual(g.refuse(invalid),['Aucune position'])
})
test('la moyenne garde la plus mauvaise solution et ne divise pas la précision',()=>{
  const list=epochs(['10.00','11.00','12.00'].flatMap((s,i)=>[gga('1010'+s,i===1?5:4,{alt:(12.34+i*.01).toFixed(3)}),gst('1010'+s)])),a=g.average(list)
  assert.equal(a.n,3);assert.equal(a.statut,'Float');assert.ok(Math.abs(a.alt-12.35)<1e-9);assert.ok(Math.abs(a.hrms-Math.hypot(.01,.01))<1e-9)
})
test('le point suit le système du levé, retire la canne et entre au registre',()=>{
  const p=g.average(epochs([gga('101010.00',4),gst('101010.00')])),c=landSheets.clean('points',g.cells(p,{name:'B1',antenna:2,origin:'GNSS direct'}))
  const [x,y]=landCore.toUtm(-(3+57.072/60),5+21.596/60,30);assert.ok(Math.hypot(c.x-x,c.y-y)<1e-3);assert.equal(c.z,10.34);assert.equal(c.statut,'Fix')
  assert.equal(landSheets.sheets.points.calc.qualite(c),'Conforme');assert.match(c.note,/antenne 2 m.*UTM 30N/)
  assert.equal(g.cells(p,{name:'B1',antenna:2,height:'ellipsoide'}).z,35.44)
  const old=g.cells(p,{name:'B1',system:'Abidjan 1987 / UTM 30N'}),d=Math.hypot(old.x-c.x,old.y-c.y);assert.ok(d>100&&d<700,'écart de système '+d)
  assert.throws(()=>g.cells(p,{name:'B1',system:'Local'}),/local/);assert.throws(()=>g.cells({...p,lon:139,lat:35},{name:'B1'}),/fuseaux/)
  assert.deepEqual(['P9','B-007','Angle'].map(g.next),['P10','B-008','Angle'])
})
test('les entêtes RINEX sont lues et les formats non pris en charge expliqués',()=>{
  const h=g.rinex(gunzipSync(file('07590920.05o.gz')).toString('latin1'));assert.deepEqual([h.type,h.version,h.marker,h.dual,h.start],['obs',2.1,'0759',true,'2005-04-02 00:00:00'])
  assert.equal(g.rinex(gunzipSync(file('30400920.05n.gz')).toString('latin1')).type,'nav')
  assert.throws(()=>g.rinex('1.0                 COMPACT RINEX FORMAT                    CRINEX VERS   / TYPE'),/Hatanaka/);assert.throws(()=>g.rinex('bonjour'),/RINEX/)
  const c={lat:5.36,lon:-3.95,h:60},back=g.geodetic(g.cartesian(c));assert.ok(Math.abs(back.lat-c.lat)<1e-11&&Math.abs(back.h-60)<1e-6)
})
const base=g.geodetic([-3978241.958,3382840.234,3649900.853]),inputs=['07590920.05o.gz','30400920.05o.gz','30400920.05n.gz'].map(n=>gunzipSync(file(n)))
async function solve(conf){
  const lib=await createRequire(import.meta.url)('./public/rtklib/rtklib.js')({print(){},printErr(){}})
  lib.FS.writeFile('/o.conf',g.config({base,systems:['G'],...conf}));const names=inputs.map((b,i)=>{lib.FS.writeFile('/e'+i,b);return '/e'+i})
  lib.callMain(['-k','/o.conf','-o','/s.pos',...names]);return g.positions(lib.FS.readFile('/s.pos',{encoding:'utf8'}))
}
test('RTKLIB compilé retrouve la solution du programme natif sur le jeu GEONET',async()=>{
  // Référence : rnx2rtkp 2.4.3 b34 natif (gcc 64 bits), mêmes options, dernière époque.
  const ref={lat:35.160865963,lon:139.613843011,h:68.3840},ahead=await solve({mode:'static'}),back=await solve({mode:'static',direction:'backward'}),p=g.staticPoint(ahead,back)
  const d=g.gap({lat:p.lat,lon:p.lon,h:p.alt},ref);assert.ok(Math.hypot(d.e,d.n,d.u)<.001,JSON.stringify(d))
  assert.equal(p.statut,'Fix');assert.ok(p.gap<.005&&p.ratio>3&&p.share===1)
  const mast=(await solve({mode:'static',antenna:1.5})).at(-1);assert.ok(Math.abs(p.alt-mast.h-1.5)<.003)
  const list=await solve({mode:'kinematic',direction:'combined'}),o=g.occupy(list,{name:'A',from:600,to:900}),k=g.gap({lat:o.lat,lon:o.lon,h:o.alt},ref);assert.equal(o.n,11);assert.ok(Math.hypot(k.e,k.n)<.01&&Math.abs(k.u)<.02)
  assert.equal(g.occupy(list,{name:'B',from:80000,to:80010}).missing,true)
})
test('le différentiel de code n’est jamais dit fixe',async()=>{
  const list=await solve({mode:'dgps'}),ref={lat:35.160865963,lon:139.613843011,h:68.384};assert.ok(list.length>100&&list.every(p=>p.q===4))
  const h=list.map(p=>{const d=g.gap(p,ref);return Math.hypot(d.e,d.n)}).sort((a,b)=>a-b);assert.ok(h[57]>.05&&h[57]<.6,'médiane '+h[57])
})
test('une solution fixe démentie au retour redevient flottante',()=>{
  const p={day:'2026-01-01',clock:'10:00:00.000',lat:5.36,lon:-3.95,h:60,q:1,ns:9,sn:.002,se:.002,su:.004,ratio:9}
  assert.equal(g.staticPoint([p],[p]).statut,'Fix');const far=g.staticPoint([p],[{...p,lat:5.360002}]);assert.equal(far.statut,'Float');assert.match(far.doubt,/concordent/);assert.ok(far.hrms>.1)
  assert.equal(g.staticPoint([{...p,ratio:2}],[p]).statut,'Float');assert.equal(g.staticPoint([{...p,q:2}],[p]).statut,'Float')
})
test('les options RTKLIB n’acceptent que des nombres bornés',()=>{
  assert.throws(()=>g.config({base:{lat:NaN,lon:0,h:0}}),/Latitude/);assert.throws(()=>g.config({base,mode:'x\nfile-tracefile=a'}),/Mode/);assert.throws(()=>g.config({base,systems:[]}),/constellation/)
  assert.throws(()=>g.occupations('B1 ; 08:15 ; 08:16'),/Ligne 1/);assert.deepEqual(g.occupations('B1 ; 08:15:00 ; 08:15:30'),[{name:'B1',from:29700,to:29730}])
})
