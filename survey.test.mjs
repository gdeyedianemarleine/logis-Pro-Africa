import test from 'node:test'
import assert from 'node:assert/strict'
import polygonClipping from './public/polygon-clipping.min.js'
globalThis.polygonClipping=polygonClipping
await import('./public/survey.js')
const {readFile,project,model,analyse,tasks,renderSvg,blank,assignGeometry,changes}=surveyTools
const rectangle=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]
const geo=ring=>JSON.stringify({type:'Feature',properties:{name:'Nom privé'},geometry:{type:'Polygon',coordinates:[ring]}})
const parent=rectangle(-4,5,0.001,0.001)
const date='2026-01-03'

test('EX203, EX206 · anneaux fermés, avertissement sur les axes et absence de correction silencieuse',()=>{
  const g=readFile(geo(parent))
  assert.equal(g.outside,false)
  assert.deepEqual(g.shapes,[parent])
  assert.match(readFile(geo(parent.slice(0,-1))).errors[0],/fermé/)
  const reversed=parent.map(([lng,lat])=>[lat,lng])
  assert.equal(readFile(geo(reversed)).outside,true)
  assert.deepEqual(readFile(geo(reversed)).shapes,[reversed])
  const bow=[parent[0],parent[2],parent[1],parent[3],parent[0]]
  assert.match(readFile(geo(bow)).errors[0],/croisé/)
  assert.match(readFile(geo([[0,0],[181,0],[2,4],[0,0]])).errors[0],/WGS84/)
})
test('EX204 · blocage des entités XML avant interprétation, objets GeoJSON incompatibles signalés',()=>{
  assert.throws(()=>readFile('<!DOCTYPE test><kml/>'),/interdites/)
  const mixed=readFile(JSON.stringify({type:'GeometryCollection',geometries:[
    {type:'Point',coordinates:[-4,5]},JSON.parse(geo(parent)).geometry
  ]}))
  assert.match(mixed.errors[0],/Point/)
  assert.equal(mixed.shapes.length,1)
})
test('EX201 et EX205 · précision GPS visible et transformation métrique réversible par conservation des sources',()=>{
  const data=blank()
  data.rings=[parent]
  data.gps={point:[-4,5],accuracy:7}
  const v=model(data)
  const width=project([-3.999,5],v.origin)[0]
  assert.ok(width>110&&width<112)
  assert.deepEqual(data.rings[0],parent)
  assert.match(renderSvg(v,data,{date}),/stroke="#046fe2"/)
})
test('EX211 · une frontière commune ne compte pas comme intersection, une triple intersection est comptée une fois',()=>{
  const land=rectangle(0,0,20,25),a=rectangle(0,0,10,25)
  const adjacent=analyse(land,[a,rectangle(10,0,10,25)])
  assert.equal(adjacent.overlap,0)
  assert.equal(adjacent.unassigned,0)
  assert.equal(analyse(land,[a,a,a]).overlap,250)
})
test('EX212 et EX213 · calcul des saillies, du vide et des trous de la différence polygonale',()=>{
  const land=rectangle(0,0,20,25)
  const a=analyse(land,[rectangle(-1,0,11,25),rectangle(12,2,5,10)])
  assert.equal(a.area,500)
  assert.equal(a.outside[0].area,25)
  assert.equal(a.unassigned,200)
  assert.equal(a.gaps[0].length,2)
})
test('EX214 à EX216 · les clichés et les tâches restent associés aux bornes après comparaison',()=>{
  const data=blank()
  assignGeometry(data,'parent',[parent])
  data.markers['0-1']={missing:true,photo:'image-locale'}
  const moved=structuredClone(parent)
  moved[1][0]+=0.00001
  assignGeometry(data,'compare',[moved],0)
  assert.deepEqual(tasks(data),['0-1'])
  assert.equal(data.markers['0-1'].photo,'image-locale')
  assert.deepEqual(changes(data)[1].previous,parent[1])
  assert.ok(changes(data)[1].meters>1&&changes(data)[1].meters<1.2)
  assert.equal(changes(data)[2].meters,0)
  assert.throws(()=>assignGeometry(data,'compare',[moved.slice(1)]),/nombre de bornes/)
})
test('EX218–220 · fond vectoriel local, échelle, nord, date et absence de métadonnées nominatives à l’export',()=>{
  const data=blank()
  data.rings=[parent]
  data.markers['0-0']={photo:'Cliché privé',missing:true}
  data.gps={point:[-4,5],accuracy:8}
  data.report=['Nom privé']
  data.base=readFile(JSON.stringify({type:'LineString',coordinates:[parent[0],parent[2]]}),true).shapes
  const view=model(data)
  assert.match(renderSvg(view,data,{date}),/#96a6b3/)
  const svg=renderSvg(view,data,{date,anonymous:true})
  assert.match(svg,/Plan indicatif · 2026-01-03/)
  assert.match(svg,/>N<\/text>/)
  assert.match(svg,/\d+ m<\/text>/)
  assert.doesNotMatch(svg,/privé|data-marker|#046fe2|#96a6b3|metadata|https:/)
})

test('EX202/205/207–210 · contour métrique, codes uniques, côtés et sources UTM',()=>{
  const {addMetric,sides}=surveyTools
  const text='A 380000 550000;B 380020 550000;C 380020 550025;D 380000 550025'
  const d=blank()
  for(const crs of ['','EPSG:4326','DEGRÉS'])assert.throws(()=>addMetric(d,'parent',crs,text),/obligatoire/)
  assert.throws(()=>addMetric(d,'parent','UTM 30N',text.replace('B','a')),/même code/)
  assert.throws(()=>addMetric(d,'parent','LOCAL M','A 0 0;B 20 25;C 20 0;D 0 25'),/croisé/)
  addMetric(d,'parent','EPSG:32630',text)
  const v=model(d)
  assert.deepEqual(sides(v.rings[0]),[20,25,20,25])
  assert.equal(v.analysis.area,500)
  assert.deepEqual(d.rings[0][0],[380000,550000])
  assert.throws(()=>addMetric(d,'plots','EPSG:32629',text),/mélangez/)
  assert.throws(()=>addMetric(d,'plots','EPSG:32630',text),/déjà/)
  assert.throws(()=>addMetric(d,'compare','EPSG:32630',text.replace('A','X')),/ordre/)
  addMetric(d,'compare','EPSG:32630',text.replace('380020','380023'))
  assert.equal(changes(d)[1].meters,3)
})

test('EX203/205 · contrôle WGS84 imbriqué, octet initial et limite de points',()=>{
  assert.deepEqual(readFile('\ufeff'+geo(parent)).shapes,[parent])
  const nested=JSON.parse(geo(parent))
  nested.geometry.crs={properties:{name:'EPSG:14326'}}
  assert.throws(()=>readFile(JSON.stringify(nested)),/WGS84/)
  assert.throws(()=>readFile(geo(Array(3001).fill([-4,5]))),/3 000/)
})

test('EX219/220 · les références privées et les balises ne peuvent pas contaminer le plan public',()=>{
  const data=blank()
  surveyTools.addMetric(data,'parent','LOCAL M','NomPrive 0 0;B 20 0;C 20 25;D 0 25')
  const svg=renderSvg(model(data),data,{anonymous:true,date:'<script>privé</script>'})
  assert.doesNotMatch(svg,/script|nomprive|privé|metadata|data:/i)
  assert.match(svg,/Plan indicatif · \d{4}-\d{2}-\d{2}/)
})
