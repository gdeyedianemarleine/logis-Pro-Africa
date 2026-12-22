import assert from 'node:assert/strict'
import test from 'node:test'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-geo.js'
const geo=globalThis.landGeo,land=globalThis.landSheets
const make=(rows,today='2026-05-15')=>land.context(rows.map(([sheet,cells],i)=>({id:i+1,sheet,cells})),today)
const X=395000,Y=593000
const box=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([a,b])=>[X+a,Y+b])
const text=ring=>ring.map(p=>p.join(' ')).join('\n')
const close=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<t,a+' ≠ '+b)

test('superposition · carrés, contact, sens inverse et forme concave',()=>{
  close(geo.overlap(box(0,0,20,20),box(10,10,20,20)),100);close(geo.overlap(box(0,0,20,20).reverse(),box(10,10,20,20)),100)
  close(geo.overlap(box(0,0,20,20),box(20,0,20,20)),0);assert.equal(geo.overlap(box(0,0,5,5),box(50,50,5,5)),0)
  close(geo.overlap(box(5,5,5,5),box(0,0,20,20)),25)
  // Un U n’occupe pas son creux.
  const u=[[0,0],[30,0],[30,30],[20,30],[20,10],[10,10],[10,30],[0,30]].map(([a,b])=>[X+a,Y+b])
  close(geo.overlap(u,box(10,10,10,20)),0);close(geo.overlap(box(0,20,30,5),u),100);close(geo.overlap(u,box(0,20,30,5)),100);close(geo.overlap(u,u),700)
})
test('distance · point, ligne, surface et croisement',()=>{
  const s=(pts,closed)=>({pts,closed}),road=s([[X-50,Y-12],[X+50,Y-12]],false)
  close(geo.gap(s(box(0,0,20,20),true),road),12);close(geo.gap(s([[X+5,Y+5]],false),s(box(0,0,20,20),true)),0)
  assert.equal(geo.gap(s(box(0,-20,20,20),true),road),0);close(geo.gap(s([[X,Y]],false),s([[X+3,Y+4]],false)),5)
})
const plot=(name,ring,more={})=>['parcelles',{designation:name,contour:text(ring),...more}]
test('zones · empiètement, recul, limite de référence et marge de levé',()=>{
  const ctx=make([plot('A',box(0,0,20,20)),plot('B',box(15,0,20,20)),plot('C',box(100,0,20,20)),plot('D',box(119.99,0,20,20)),
    ['zones',{nom:'Lagune',nature:'Domaine maritime ou lagunaire',contour:text(box(0,18,20,30))}],['zones',{nom:'Voie',nature:'Emprise de voie',forme:'Ligne',recul:10,contour:text([[X+90,Y-6],[X+150,Y-6]])}],
    ['zones',{nom:'TF 1',nature:'Titre mère',contour:text(box(90,-1,40,40))}]])
  const found=geo.spatial(ctx),titles=id=>(found.get(id)||[]).map(x=>x.title+(x.tone==='ok'?' ok':''))
  assert.deepEqual(titles(1),['Chevauche une autre parcelle','Empiète sur une zone']);assert.match(found.get(1)[0].detail,/100 m²/);assert.match(found.get(1)[1].detail,/40 m²/)
  assert.deepEqual(titles(2),['Chevauche une autre parcelle','Empiète sur une zone'])
  // Un centimètre de recouvrement reste dans la marge.
  assert.deepEqual(titles(3),['Recul insuffisant','Contenue dans la limite ok']);assert.deepEqual(titles(4),['Recul insuffisant','Dépasse la limite'])
  assert.equal(geo.spatial(ctx),found)
})
test('forme · fuseau 29, contour fermé, ligne illisible',()=>{
  const [x,y]=landCore.toUtm(-7.5,7,29),ring=[[x,y],[x+30,y],[x+30,y+30],[x,y+30],[x,y]]
  const s=geo.shape({contour:text(ring),lon:-7.5,lat:7});assert.equal(s.pts.length,4);const at=geo.lonlat(s.pts[0]);close(at[0],-7.5,1e-7);close(at[1],7,1e-7);close(s.surface,900,1e-3)
  // Man · la position se contrôle et l’import garde la surface d’origine.
  assert.equal(geo.check({ctx:make([]),lots:[],developments:[]},'parcelles',{id:1,contour:text(ring),lon:-7.5,lat:7}).find(x=>x.title==='Position').tone,'ok')
  close(geo.geojson(JSON.stringify({type:'Polygon',coordinates:[s.pts.map(geo.lonlat)]})).rows[0].area,900,.5)
  assert.equal(geo.shape({contour:'abc\ndef'}),null);assert.equal(geo.shape({}),null)
})
test('contrôle parcelle · lot vendu à un tiers, surface du contour et position étrangère',()=>{
  const rows=[plot('A',box(0,0,20,25),{commune:'Cocody',lotissement:'Les Rosiers',ilot:'04',lot:'12',titre:'ACD',numero:'1',controle:'Conforme',approuve:'Oui',litige:'Non',surface:500,levee:500,proprietaire:7}),['parcelles',{designation:'Z',lat:48.8,lon:2.3}]]
  const data={ctx:make(rows),developments:[{id:1,name:'LES ROSIERS',city:'Cocody'}],lots:[{id:9,developmentId:1,blockCode:'4',number:'12',area:500,status:'Vendu',clientId:8}]}
  const [a,z]=data.ctx.rows('parcelles'),list=geo.check(data,'parcelles',a)
  assert.deepEqual(list.filter(x=>x.tone==='danger').map(x=>x.title),['Lot du stock']);assert.equal(list.find(x=>x.title==='Surface du contour').tone,'ok');assert.equal(list.find(x=>x.title==='Zones protégées et servitudes').tone,'off')
  data.lots[0].clientId=7;assert.equal(geo.level(geo.check(data,'parcelles',a)),'ok')
  assert.equal(geo.check(data,'parcelles',z).find(x=>x.title==='Position').tone,'danger')
  assert.equal(geo.check({...data,blocks:()=>[]},'lots',data.lots[0]).find(x=>x.title==='Parcelle correspondante').id,1)
})
test('contrôle lotissement · doublon, dépassement et approbation prouvée',()=>{
  const ctx=make([]),d={id:1,name:'L',area:900,reference:'R'},lots=[1,2].map(id=>({id,developmentId:1,blockCode:'A',number:id===1?'1':'01',area:500,status:id===1?'Vendu':'Disponible'}))
  const bad=geo.check({ctx,lots,developments:[d]},'developments',d).filter(x=>x.tone==='danger').map(x=>x.title)
  assert.deepEqual(bad,['Bilan des surfaces','Numérotation des lots'])
  const proof=make([['verifications',{objet:'V',plateforme:'Journal officiel',lotissement:1,date:'2026-01-02',resultat:'Conforme',recherche:'AR-7'}]]),tone=c=>geo.check({ctx:c,lots,developments:[d]},'developments',d).find(x=>x.title==='Arrêté d’approbation').tone
  assert.deepEqual([tone(ctx),tone(proof)],['warn','ok'])
})
test('plateformes · dernier résultat, délai, adresse de l’agence et discordance',()=>{
  const v=(plateforme,date,resultat,more)=>['verifications',{objet:'V',plateforme,parcelle:1,date,resultat,...more}]
  const ctx=make([['parcelles',{designation:'A',titre:'ACD',numero:'ACD-1',section:'IDU-9'}],v('SIGFU','2025-01-01','Conforme'),v('IDUFCI','2026-05-01','Conforme'),v('Conservation foncière','2026-04-01','Conforme'),v('Conservation foncière','2026-05-02','Discordance'),
    ['connecteurs',{service:'sigfu',portail:'https://exemple.ci/x'}],['connecteurs',{service:'GUFH',portail:'javascript:alert(1)'}]])
  const row=ctx.rows('parcelles')[0],list=geo.services(ctx,'parcelles',row),by=n=>list.find(p=>p.name===n)
  assert.deepEqual([by('SIGFU').state,by('SIGFU').url,by('SIGFU').reference],['À refaire','https://exemple.ci/x','IDU-9'])
  assert.equal(by('IDUFCI').state,'Conforme');assert.deepEqual([by('Conservation foncière').state,by('Conservation foncière').count],['Discordance',2]);assert.deepEqual([by('GUFH').state,by('GUFH').url],['À faire','']);assert.equal(by('AFOR'),undefined)
  assert.ok(geo.check({ctx,lots:[],developments:[]},'parcelles',row).some(x=>x.tone==='danger'&&x.title==='Conservation foncière'))
})
test('vérification · cible obligatoire et résultat verrouillé',()=>{
  const d=land.sheets.verifications;assert.throws(()=>land.complete('verifications',{objet:'x',plateforme:'SIGFU',date:'2026-01-01'}),/parcelle/)
  assert.ok(d.locked({resultat:'Conforme'}));assert.ok(!d.locked({resultat:'En attente'}))
})
const lonlat=ring=>ring.map(p=>landCore.fromUtm(p[0],p[1],30))
test('import · GeoJSON multiple, trou, KML et refus',()=>{
  const ring=lonlat(box(0,0,20,20)),r=geo.geojson(JSON.stringify({type:'FeatureCollection',features:[{type:'Feature',properties:{nom:'Zone'},geometry:{type:'MultiPolygon',coordinates:[[[...ring,ring[0]],ring],[[...ring,ring[0]]]]}},{type:'Feature',properties:{},geometry:{type:'Point',coordinates:ring[0]}}]}))
  assert.deepEqual(r.rows.map(x=>[x.name,x.form]),[['Zone (1)','Surface'],['Zone (2)','Surface'],['Élément 2','Point']]);assert.equal(r.holes,1);close(r.rows[0].area,400,.5);assert.equal(r.rows[0].contour.split('\n').length,4)
  const k=geo.kml('<kml xmlns="x"><Placemark><name><![CDATA[A & B]]></name><Polygon><outerBoundaryIs><LinearRing><coordinates>'+[...ring,ring[0]].map(p=>p.join(',')+',0').join(' ')+'</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>')
  assert.equal(k.rows[0].name,'A & B');close(k.rows[0].area,400,.5)
  assert.throws(()=>geo.geojson('{'),/illisible/);assert.throws(()=>geo.geojson('{"type":"Point","coordinates":[5.3,-3.9]}'),/ordre longitude/);assert.throws(()=>geo.kml('<!DOCTYPE x><kml/>'),/invalide/)
  assert.throws(()=>geo.geojson('{"type":"Point","coordinates":[395000,593000]}'),/WGS 84/)
})
test('import · un tracé trop détaillé est réduit sans changer sa surface',()=>{
  const pts=Array.from({length:3000},(_,i)=>{const a=i/3000*2*Math.PI;return [X+500*Math.cos(a),Y+500*Math.sin(a)]}),r=geo.geojson(JSON.stringify({type:'Polygon',coordinates:[lonlat(pts)]}))
  assert.equal(r.reduced,1);assert.ok(r.rows[0].contour.length<=8000);close(r.rows[0].area/785398,1,.005)
})
test('proximité · un seul repère par nature, le plus proche',()=>{
  const [a,b]=lonlat([[X+100,Y],[X+300,Y]]),ctx=make([['reperes',{nom:'Loin',nature:'École',lon:b[0],lat:b[1]}],['reperes',{nom:'Près',nature:'École',lon:a[0],lat:a[1]}]])
  const list=geo.nearby(ctx,geo.shape({contour:text(box(0,0,20,20))}));assert.equal(list.length,1);assert.equal(list[0].row.nom,'Près');close(list[0].d,80,.1)
})
