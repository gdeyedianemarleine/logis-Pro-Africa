import assert from 'node:assert/strict'
import test from 'node:test'
import './public/land-core.js'
import './public/surveyor-core.js'
import './public/land-vision.js'

const s=globalThis.surveyCore,V=globalThis.landVision
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,(m||'')+' '+a+' ≠ '+b)
const field=(n,step,z)=>{const p=[];for(let i=0;i<=n;i++)for(let j=0;j<=n;j++)p.push({name:'P'+p.length,x:i*step,y:j*step,z:z(i*step,j*step)});return s.triangulate(p)}

test('pentes · plan incliné et parts par classe',()=>{
  const m=field(10,10,x=>x*.08),t=s.slopes(m)
  for(const q of t)near(q.slope,8,1e-6)
  near(t.reduce((n,q)=>n+q.flat,0),10000,1e-6)
  assert.ok(s.slopes(field(3,10,()=>5)).every(q=>q.slope===0))
})
test('eaux de pluie · un versant régulier évacue tout, sans creux',()=>{
  const d=s.drain(field(10,10,x=>x*.05),{rain:100,runoff:.5})
  assert.equal(d.pools.length,0);assert.equal(d.ponded,0);near(d.area,10000,150);near(d.volume,d.area*.05,1e-6)
  assert.ok(d.exits.every(e=>e.at[0]<2),'l’eau sort par le bas de la pente')
  for(const f of d.flows)assert.ok(f.line[0][0]>=f.line.at(-1)[0]-1e-9)
})
test('eaux de pluie · cuvette : volume, remplissage limité par la pluie et débordement',()=>{
  // Cône de 20 m de rayon et 1 m de profondeur au centre d’un plateau : π·r²·h/3 ≈ 419 m³.
  const bowl=field(40,2.5,(x,y)=>10+Math.min(0,Math.hypot(x-50,y-50)/20-1)),wet=s.drain(bowl,{rain:1000,runoff:1})
  assert.equal(wet.pools.length,1);const p=wet.pools[0]
  near(p.volume,Math.PI*400/3,12);near(p.at[0],50,2);near(p.at[1],50,2);assert.ok(p.catchment>=Math.PI*400*.95)
  const little=s.drain(bowl,{rain:20,runoff:.5}).pools[0]
  assert.equal(little.full,false);near(little.water,little.inflow,1e-6);assert.ok(little.depth<p.volume&&little.depth<1&&little.depth>.05)
  // Le niveau d’eau rend bien le volume reçu : cône de hauteur h → π·(20h)²·h/3.
  near(little.depth,Math.cbrt(little.water*3/Math.PI/400),.06)
  assert.throws(()=>s.drain(bowl,{rain:0,runoff:.5}),/Pluie/);assert.throws(()=>s.drain(bowl,{rain:50,runoff:2}),/ruissellement/);assert.throws(()=>s.drain(bowl,{rain:50,runoff:.5,size:.1}),/Maille/)
})
test('eaux de pluie · toute l’eau tombée sort ou reste dans un creux',()=>{
  const d=s.drain(field(20,5,(x,y)=>12-x*.02+Math.sin(x/5)*.4+Math.cos(y/6)*.5),{rain:60,runoff:.7})
  assert.ok(d.pools.length>1);assert.ok(d.exits[0].area<=d.area+1e-6);for(const p of d.pools){assert.ok(p.water<=p.volume+1e-6&&p.catchment<=d.area+1e-6);assert.ok(p.depth>=0)}
})

const O={save:10,restore:11,transform:12,stroke:20,closeStroke:21,fill:22,eoFill:23,fillStroke:24,eoFillStroke:25,closeFillStroke:26,closeEOFillStroke:27,endPath:28,constructPath:91,paintFormXObjectBegin:74,paintFormXObjectEnd:75}
test('PDF vectoriel · repères imbriqués, courbes, fermetures et surfaces pleines',()=>{
  const ops=[[O.save,null],[O.transform,[2,0,0,2,10,20]],[O.constructPath,[O.stroke,[[0,0,0,1,5,0,1,5,5,4]],null]],[O.paintFormXObjectBegin,[[1,0,0,1,100,0],null]],[O.constructPath,[O.stroke,[[0,0,0,1,1,0]],null]],[O.paintFormXObjectEnd,[]],
    [O.constructPath,[O.stroke,[[0,10,0,2,10,5.523,5.523,10,0,10]],null]],[O.restore,null],[O.constructPath,[O.fill,[[0,0,0,1,3,0,1,3,3]],null]],[O.constructPath,[O.endPath,[[0,0,0,1,9,9]],null]]]
  const l=V.pdfLines({fnArray:ops.map(o=>o[0]),argsArray:ops.map(o=>o[1])},O)
  assert.equal(l.length,4,'le tracé de découpe est ignoré')
  assert.deepEqual(l[0].points,[[10,20],[20,20],[20,30],[10,20]]);assert.deepEqual(l[1].points,[[210,20],[212,20]])
  for(const p of l[2].points)near(Math.hypot(p[0]-10,p[1]-20),20,.05,'quart de cercle')
  assert.equal(l[3].fill,true);assert.deepEqual(l[3].points[1],[3,0])
  assert.throws(()=>V.pdfLines({fnArray:ops.map(o=>o[0]),argsArray:ops.map(o=>o[1])},O,5),/trop chargé/)
})
test('DXF · les textes accentués restent lisibles en ASCII',()=>{
  const d=V.dxf([[[0,0],[1,1]]],[{text:'Îlot 4\nN° 12',at:[2,3],size:.5,angle:30}])
  assert.ok(!/[^\x00-\x7f]/.test(d));assert.match(d,/TEXT\r\n8\r\nTEXTES\r\n10\r\n2\.000/);assert.match(d,/\\U\+00CElot 4 N\\U\+00B0 12/)
})

await import('./public/land-schema.js');await import('./public/land-geo.js');await import('./public/land-office.js');await import('./public/land-studio.js')
const S=globalThis.landStudio,NOW='2026-06-15'
let id=0
const ctx=o=>landSheets.context(Object.entries(o).flatMap(([sheet,list])=>list.map(cells=>({id:cells.id||++id+1000,sheet,cells}))),NOW)

test('visée · distance, azimut, cap du téléphone et place sur l’image',()=>{
  const a={lat:5.35,lon:-3.98},n=S.toward(a,{lat:5.351,lon:-3.98}),e=S.toward(a,{lat:5.35,lon:-3.979})
  near(n.distance,111.2,.2);near(n.bearing,0,1e-6);near(e.bearing,90,.01)
  // Téléphone vertical : l’appareil arrière vise le nord, puis l’est quand alpha diminue de 90°.
  near(S.heading(0,90,0),0,1e-9);near(S.heading(270,90,0),90,1e-9);near(S.heading(90,90,0),270,1e-9);assert.equal(S.heading(0,0,0),null)
  const c=S.aim(a,{lat:5.351,lon:-3.98},350);near(c.turn,10,1e-6);assert.ok(c.visible&&c.at>0&&c.at<1);assert.equal(S.aim(a,{lat:5.349,lon:-3.98},0).visible,false);near(S.aim(a,{lat:5.351,lon:-3.98},30).at,-1,1e-6)
})
test('prospects · répartition équilibrée, commune connue d’abord, demandes closes ignorées',()=>{
  const c=ctx({personnel:[{id:1,nom:'Awa',fonction:'Chargé d’affaires',actif:true,competences:'Cocody, Bingerville'},{id:2,nom:'Koffi',fonction:'Chargé d’affaires',actif:true},{id:3,nom:'Parti',fonction:'Chargé d’affaires'},{id:4,nom:'Chef',fonction:'Chef de brigade',actif:true}],
    attentes:[{demandeur:'A',commune:'Cocody',date:'2026-01-02'},{demandeur:'B',commune:'Cocody',date:'2026-01-03'},{demandeur:'C',date:'2026-01-01'},{demandeur:'D',etat:'Satisfaite'},{demandeur:'E',agent:2}]})
  const r=S.assign(c);assert.deepEqual(r.map(x=>x.demandeur+x.nom),['CAwa','AAwa','BKoffi'].map(x=>x));assert.equal(r[1].proche,true);assert.ok(S.assign(c,[4]).every(x=>x.nom==='Chef'))
  assert.throws(()=>S.assign(ctx({attentes:[{demandeur:'A'}]})),/Aucun chargé/)
})
test('tournée · toutes les visites, trajet au plus aussi long que l’ordre saisi',()=>{
  const p=[0,5,1,4,2,3].map(k=>({id:k,lat:5.3,lon:-4+k*.01})),r=S.tour(p,{lat:5.3,lon:-4.01});assert.deepEqual(r.points.map(x=>x.id),[0,1,2,3,4,5]);near(r.length,6*S.toward(p[0],p[2]).distance,1)
  assert.equal(S.tour([p[0]]).length,0);assert.throws(()=>S.tour(Array(61).fill(p[0])),/60/)
})
test('zones · même période de l’an dernier, avoirs déduits, brouillons exclus',()=>{
  const d=(id,commune,ouverture)=>({id,objet:'D'+id,commune,ouverture}),c=ctx({dossiers:[d(1,'Cocody','2026-02-01'),d(2,'Cocody','2026-03-01'),d(3,'Cocody','2026-04-01'),d(4,'Cocody','2026-05-01'),d(5,'Cocody','2025-02-01'),d(6,'Cocody','2025-03-01'),d(7,'Cocody','2025-04-01'),d(8,'Cocody','2025-12-01'),d(9,'Yopougon','2026-01-05')],
    factures:[{reference:'1',type:'Facture',dossier:1,date:'2026-02-02',ht:300000,etat:'Émise'},{reference:'2',type:'Avoir',dossier:1,date:'2026-02-03',ht:100000,etat:'Émise'},{reference:'3',type:'Facture',dossier:2,date:'2026-02-03',ht:900000,etat:'Brouillon'},{reference:'4',type:'Devis',dossier:2,date:'2026-02-03',ht:900000,etat:'Envoyé'},{reference:'5',type:'Facture',dossier:9,date:'2026-02-03',ht:200000,remise:50,etat:'Émise'}]})
  const z=S.zones(c,NOW),k=z.list.find(x=>x.commune==='Cocody');assert.deepEqual([k.dossiers,k.avant,k.honoraires,k.tendance,k.avis],[4,3,200000,33,'En croissance']);near(k.part,66.67,.01);assert.equal(z.total,300000)
  assert.deepEqual(S.zones(ctx({}),'2024-02-29').old,['2023-01-01','2023-02-28'])
})
test('offre · prix de la grille, planning complet et références sans nom de client',()=>{
  const c=ctx({tarifs:[{id:1,prestation:'Bornage',forfait:100000,borne:5000}],dossiers:[{id:2,objet:'Terrain de M. Secret',procedure:'ACD',commune:'Cocody',etape:'Obtenu'}],personnel:[{id:3,nom:'Awa',fonction:'Géomètre-expert'}],materiel:[]})
  const o=S.offer(c,{lines:[{tarif:1,bornes:10}],team:[3],gear:[],weeks:12,tva:18,prestation:'Bornage'});assert.deepEqual([o.ht,o.tax,o.total],[150000,27000,177000]);assert.deepEqual([o.planning[0].debut,o.planning.at(-1).fin],[1,12]);assert.ok(o.planning.every((p,i)=>!i||p.debut===o.planning[i-1].fin+1))
  assert.ok(!JSON.stringify(o.refs).includes('Secret'));for(const p of S.offer(c,{lines:[{tarif:1}],team:[],gear:[],weeks:2,tva:0}).planning)assert.ok(p.debut>=1&&p.fin<=2)
  assert.throws(()=>S.offer(c,{lines:[],team:[],gear:[],weeks:2,tva:0}),/prestation/)
})
test('présentation et légende de photo',()=>{
  const f=S.figures(ctx({dossiers:[{objet:'a',etape:'Levé'},{objet:'b',etape:'Obtenu',obtenu:'2026-02-01'}],reglements:[{reference:'r',date:'2026-01-01',montant:5000},{reference:'v',date:'2025-01-01',montant:9000}],reclamations:[{objet:'n',note10:8},{objet:'m',note10:9}]}),NOW)
  assert.deepEqual([f.open,f.won,f.cash,f.note],[1,1,5000,8.5]);assert.equal(f.steps.find(x=>x[0]==='Levé')[1],1)
  assert.deepEqual(S.caption({cabinet:'Cab',objet:'Angle',borne:'B1',at:'15/06/2026 08:00'}),['Cab · Angle · Borne B1','15/06/2026 08:00 · Position non relevée'])
})
