import assert from 'node:assert/strict'
import test from 'node:test'
import {deflateSync} from 'node:zlib'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-gis.js'
import {header,decode} from './land-earth.mjs'
const G=globalThis.landGis,close=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<t,a+' ≠ '+b)

test('calage · similitude, affine, résidus et refus',()=>{
  const k=[.2,.05,395000,.05,-.2,593000],mark=(px,py,dx=0)=>{const [x,y]=G.at(k,[px,py]);return {px,py,x:x+dx,y}}
  const three=[mark(0,0),mark(1000,50),mark(300,900)],s=G.calibrate(three);s.matrix.forEach((v,i)=>close(v,k[i],1e-6));close(s.max,0,1e-6);assert.equal(s.free,2)
  // Une coordonnée fausse de 2 m apparaît dans les résidus, même avec trois points.
  const bad=G.calibrate([mark(0,0),mark(1000,50,2),mark(300,900)]);assert.ok(bad.max>.4);assert.ok(bad.residuals.every(r=>r.gap>0))
  const skew=[.2,.02,395000,.01,-.25,593000],four=[[0,0],[900,0],[880,700],[10,720]].map(([px,py])=>{const [x,y]=G.at(skew,[px,py]);return {px,py,x,y}})
  G.calibrate(four,'affine').matrix.forEach((v,i)=>close(v,skew[i],1e-6));assert.ok(G.calibrate(four).max>1)
  assert.throws(()=>G.calibrate(three.slice(0,2)),/Trois points/);assert.throws(()=>G.calibrate(three,'affine'),/Quatre points/);assert.throws(()=>G.calibrate([mark(0,0),mark(100,0),mark(200,0)]),/alignés/)
  assert.throws(()=>G.calibrate(four.map(p=>({...p,x:p.y,y:p.x})),'affine'),/miroir/)
  const back=G.at(G.inverse(k),G.at(k,[123,456]));close(back[0],123,1e-5);close(back[1],456,1e-5)
  G.world(G.worldText(k)).forEach((v,i)=>close(v,k[i],1e-5));assert.throws(()=>G.world('1 2 3'),/six nombres/)
})
test('GeoTIFF · relu par le lecteur des images satellite, compressé ou non',async()=>{
  const w=300,h=250,data=new Uint8ClampedArray(w*h*4).map((_,i)=>i*7&255),matrix=[10,0,395000,0,-10,593000]
  for(const pack of [null,b=>deflateSync(b)]){
    const file=Buffer.from(G.geotiff({width:w,height:h,data,matrix,epsg:32630,text:'Données © Copernicus',date:'2026-12-19'},pack))
    assert.equal(file.toString('latin1',0,4),'II*\0')
    const n=file.readUInt16LE(8),tags=new Map(Array.from({length:n},(_,i)=>{const o=10+i*12;return [file.readUInt16LE(o),[file.readUInt16LE(o+2),file.readUInt32LE(o+4),o+8]]})),read=id=>{const [t,c,o]=tags.get(id),z={2:1,3:2,4:4,12:8}[t],p=z*c>4?file.readUInt32LE(o):o;return Array.from({length:c},(_,i)=>t===3?file.readUInt16LE(p+i*2):t===4?file.readUInt32LE(p+i*4):t===12?file.readDoubleLE(p+i*8):file[p+i])}
    assert.deepEqual([...tags.keys()],[...tags.keys()].sort((a,b)=>a-b));assert.deepEqual(read(33550),[10,10,0]);assert.deepEqual(read(33922),[0,0,0,395000,593000,0]);const keys=read(34735);assert.equal(keys[keys.indexOf(3072)+3],32630)
    if(!pack){const at=read(273),len=read(279);assert.deepEqual(Buffer.concat(at.map((p,i)=>file.subarray(p,p+len[i]))),Buffer.from(data.buffer))}
  }
  const turned=G.geotiff({width:2,height:2,data:new Uint8ClampedArray(16),matrix:[1,.2,395000,.2,-1,593000],epsg:32629});assert.ok(Buffer.from(turned).includes(Buffer.from([0xd8,0x85])))
  assert.throws(()=>G.geotiff({width:1,height:1,data:new Uint8Array(4),matrix,epsg:4326}),/UTM/)
})
test('chaleur · la somme retrouve le nombre d’éléments, la moyenne reste entre les valeurs',()=>{
  const box=[0,0,4000,4000],r=G.heat([{x:2000,y:2000},{x:2100,y:2000}],box,500),total=r.data.reduce((n,v)=>n+(Number.isNaN(v)?0:v),0)*r.cell**2/1e6
  close(total,2,.02);assert.ok(Number.isNaN(r.data[0]))
  const m=G.heat([{x:1000,y:2000,v:10000},{x:1600,y:2000,v:30000}],box,800,'moyenne');assert.ok(m.min>=10000&&m.max<=30000);assert.equal(G.heat([],box,800).max,null)
})
test('tableau des bornes · formats courants, inversion, doutes et surface',()=>{
  const a=G.table('TABLEAU DES COORDONNEES\nBornes X Y\nB1 395 844,12 593 671,40\nB2  395869.12  593671.40\nB3 | 395.869,12 | 593.651,40\nB4 395844,l2 593651,4O\nSuperficie : 500,00 m²')
  assert.deepEqual(a.rows.map(r=>[r.name,r.x,r.y]),[['B1',395844.12,593671.4],['B2',395869.12,593671.4],['B3',395869.12,593651.4],['B4',395844.12,593651.4]]);assert.equal(a.area,500);assert.deepEqual(a.rows[3].doubt,['Caractère corrigé']);assert.deepEqual(a.rows[0].doubt,[])
  const b=G.table('1 385 123,45 1 093 210,12\n2 385 143,45 1 093 210,12\n3 385 143,45 1 093 190,12\n4 985 123,45 1 093 190,12\nContenance 04 a 00 ca')
  assert.equal(b.rows.length,4);assert.ok(b.rows[3].doubt.includes('Coordonnée hors du pays'));assert.equal(b.rows[0].y,1093210.12);assert.equal(b.rows[0].name,'1');assert.equal(b.area,400)
  const c=G.table('Point Nord Est\nA1 593671,40 395844,12');assert.deepEqual([c.rows[0].x,c.rows[0].y],[395844.12,593671.4])
  assert.deepEqual(G.table('385 123,45 593 210,12').rows.map(r=>[r.x,r.y]),[[385123.45,593210.12]]);assert.equal(G.table('Tél. 07 08 09 10 11\n12/05/2026').rows.length,0)
  // Vraie sortie du lecteur local : virgule avalée et barre parasite.
  const o=G.table('Bornes X(m) Y (m)\nB1 39590012 593771,40\nB2  395925,12  593771,40\nB3  395925,12  593751,40\nB4  395900,12 593/751,40');assert.deepEqual(o.rows.map(r=>[r.x,r.y]),[[395900.12,593771.4],[395925.12,593771.4],[395925.12,593751.4],[395900.12,593751.4]]);assert.deepEqual([o.rows[0].doubt,o.rows[3].doubt],[['Virgule rétablie'],['Caractère corrigé']])
  assert.deepEqual(G.table('B1 395844,12 59367~1#40').rows[0].doubt,['Ligne à ressaisir'])
  assert.ok(G.table('B1 395844,12 593671,40\nB2 395869,12 593671,40\nB3 395869,12 543651,40\nB4 395844,12 593651,40').rows[2].doubt.includes('Très éloigné des autres'))
})
test('caméra · nord au centre, est à droite, sol en bas, dos ignoré et paysage',()=>{
  const v=G.lens({alpha:0,beta:90,gamma:0,width:400,height:800}),n=v.point([0,20,0]);close(n[0],200,1e-6);close(n[1],400,1e-6)
  assert.ok(v.point([3,20,0])[0]>200);assert.ok(v.point([0,20,-1.5])[1]>400);assert.equal(v.point([0,-5,0]),null);assert.equal(v.line([0,-5,0],[1,-9,0]),null)
  const l=v.line([0,-5,-1.5],[0,30,-1.5]);assert.ok(l&&l.flat().every(Number.isFinite))
  // Face à l’est : alpha vaut −90° (270°).
  const e=G.lens({alpha:270,beta:90,gamma:0,width:400,height:800});close(e.point([20,0,0])[0],200,1e-6);assert.equal(e.point([0,20,0]),null)
  // Paysage, haut du téléphone à gauche, caméra vers le nord : bêta 0, gamma −90.
  const h=G.lens({alpha:90,beta:0,gamma:-90,turn:90,width:800,height:400});const p=h.point([0,20,0]);assert.ok(p,'nord visible');close(p[0],400,1e-3);assert.ok(h.point([3,20,0])[0]>400);assert.ok(h.point([0,20,-1.5])[1]>200)
})
test('marche GPS · bruit écarté, surface et marge',()=>{
  const track=[],put=(x,y,s,accuracy=4)=>G.step(track,{x,y,time:s*1000,accuracy});assert.equal(put(0,0,0),'ajoute');assert.equal(put(.5,0,1),'immobile');assert.equal(put(900,0,2),'saut');assert.equal(put(5,0,3,60),'imprecis')
  put(50,0,40);put(50,40,80);put(0,40,120);const r=G.walked(track);close(r.area,2000);close(r.open,140);close(r.closed,180);assert.ok(r.error>100&&r.error<400)
})
