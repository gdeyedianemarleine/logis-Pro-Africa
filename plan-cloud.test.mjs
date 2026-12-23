import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import './public/land-core.js'
import './public/surveyor-core.js'
import './public/plan-cloud.js'
const cloud=globalThis.planCloud,near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,a+' ≠ '+b)
const real=new Uint8Array(readFileSync(new URL('./fixtures/nuages/simple.las',import.meta.url))),read=(a,b)=>real.slice(a,b).buffer
// Moteur WebAssembly réel, chargé comme dans le worker.
async function engine(){
  const box={self:{}};new Function('self',readFileSync(new URL('./public/laz/laz-perf.wasm.js',import.meta.url),'utf8'))(box.self)
  const make=new Function('importScripts','self','process','require',readFileSync(new URL('./public/laz/laz-perf.js',import.meta.url),'utf8')+';return createLazPerf')(()=>{},{location:{href:''}},undefined,undefined)
  return make({wasmBinary:Buffer.from(box.self.LAZ_WASM,'base64')})
}

test('LAS réel · tous les points, classes du fichier et filtres',async()=>{
  const r=await cloud.las(read,real.length,{cell:.01})
  assert.equal(r.total,1065);assert.equal(r.format,'LAS 1.2');assert.equal(r.points.length,r.cells);assert.ok(r.cells>=1060);assert.equal(r.classes.reduce((n,c)=>n+c.count,0),1065)
  const old=surveyCore.las(real.buffer.slice(real.byteOffset,real.byteOffset+real.length));assert.equal(old.total,1065)
  const sol=await cloud.las(read,real.length,{classes:'sol',cell:.01});assert.equal(sol.used,r.classes.find(c=>c.code===2).count);assert.ok(sol.points.every(p=>p.code==='SOL'))
  await assert.rejects(cloud.las(read,real.length,{classes:'batiment'}),/filtres/)
  await assert.rejects(cloud.las(async()=>new ArrayBuffer(300),300,{}),/illisible/)
  const cut=await cloud.las(read,real.length-3400,{cell:.01});assert.equal(cut.cut,true)
})
test('LAZ réel · mêmes points que le LAS non compressé',async t=>{
  const bytes=readFileSync(new URL('./fixtures/nuages/simple.laz',import.meta.url)),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length)
  const a=await cloud.laz(buffer,{cell:.01},null,engine),b=await cloud.las(read,real.length,{cell:.01})
  assert.equal(a.format,'LAZ 1.2');assert.deepEqual(a.points,b.points);assert.deepEqual(a.classes,b.classes)
})
test('filtres · bruit isolé, terrain et hauteur au-dessus du sol',async()=>{
  // Terrain en pente de 10 %, bâtiment de 6 m et deux points aberrants.
  const v=[];for(let x=0;x<60;x++)for(let y=0;y<60;y++)v.push([x,y,x*.1+(x>=20&&x<30&&y>=20&&y<30?6:0)])
  v[125][2]=80;v[2222][2]=-40;const text=v.map(p=>'v '+p.join(' ')).join('\n')+'\nf 1 2 3\n'
  const all=await cloud.obj(text,{cell:.5}),clean=await cloud.obj(text,{cell:.5,noise:true});assert.equal(all.points.length,3600);assert.equal(clean.noise,2);assert.equal(all.faces,1)
  const flat=await cloud.obj(text,{cell:.5,noise:true,ground:true});assert.ok(flat.points.every(p=>Math.abs(p.z-p.x*.1)<.01));assert.ok(flat.points.length>=3400,String(flat.points.length))
  const roof=await cloud.obj(text,{cell:.5,noise:true,ground:true,height:2});assert.equal(roof.points.length,100)
})
test('OBJ · axe vertical, commentaires et erreurs',async()=>{
  const r=await cloud.obj('# maison\nv 1 2 3\nvn 0 0 1\n  v 4 5 6 1.0\n',{up:'y',cell:.1});assert.deepEqual(r.points.map(p=>[p.x,p.y,p.z]),[[1,-3,2],[4,-6,5]])
  await assert.rejects(cloud.obj('f 1 2 3',{}),/Aucun sommet/);await assert.rejects(cloud.obj('v 1 a 3',{}),/illisible/)
})
test('Topcon GTS et Nikon RAW · mesures, unités et contrôle de la distance réduite',()=>{
  const line=(d,z,h,hd)=>'?+'+String(Math.round(d*1e3)).padStart(8,'0')+'m'+z+'+'+h+'g+'+String(Math.round(hd*1e3)).padStart(8,'0')+'t**+00+00111'
  const top=surveyCore.parse('a.txt','\x02_\'S1_(R1_)1.540_+1_ '+line(100,'1000000','0500000',100)+'_*BD_,1.500_+2_ '+line(50,'0900000','1000000',49.384)+'_*_,1.600_+3_ '+line(50,'0900000','1000000',20)+'_*_,1.500_1081\x03\r\n')
  assert.equal(top.format,'Topcon GTS');assert.equal(top.shots.length,2);assert.deepEqual([top.shots[0].from,top.shots[0].name,top.shots[0].hz,top.shots[0].v,top.shots[0].code],['S1','1',50,100,'BD'])
  const nikon=surveyCore.parse('b.raw','CO,Nikon RAW data format V2.00\nCO,Dist Units: Metres\nCO,Angle Units: DDDMMSS\nCO,Zero VA: Zenith\nCO,Coord Order: NEZ\nMP,1,,600.000,400.000,12.500,ST\nST,1,,,,1.500,0.0000,0.0000\nSS,2,1.800,30.000,45.3000,90.0000,10:00:00,AR\n')
  assert.deepEqual(nikon.stations,[{name:'1',x:400,y:600,z:12.5,hi:1.5}]);near(nikon.shots[0].hz,45.5/.9);near(nikon.shots[0].v,100);assert.equal(nikon.shots[0].code,'AR')
})
test('Leica GSI · blocs écrits sur une seule ligne',()=>{
  const r=surveyCore.parse('a.gsi','110001+00000100 21.102+10000000 22.102+10000000 31..00+00005000 110002+00000101 21.102+20000000 22.102+10000000 31..00+00006000')
  assert.deepEqual(r.shots.map(s=>[s.name,s.hz,s.d]),[['100',100,5],['101',200,6]])
})
test('RINEX et DWG · orientation claire, sans lecture hasardeuse',()=>{
  const rinex=gunzipSync(readFileSync(new URL('./fixtures/gnss/30400920.05o.gz',import.meta.url))).toString('latin1')
  assert.throws(()=>surveyCore.parse('30400920.05o',rinex),/Récepteur GNSS/);assert.throws(()=>surveyCore.parse('plan.dwg','AC1032\0\0'),/DXF/)
})
