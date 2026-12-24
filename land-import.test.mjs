import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-ref.js'
import './public/land-geo.js'
import './public/land-files.js'
import './public/land-office.js'
vm.runInThisContext(readFileSync(new URL('./public/fflate.min.js',import.meta.url),'utf8'))
const F=globalThis.landFiles,O=globalThis.landOffice,enc=s=>new TextEncoder().encode(s),ring=[[395844.12,593671.4],[395869.12,593671.4],[395869.12,593651.4],[395844.12,593651.4]]
const first=r=>r.rows[0].contour.split('\n').map(l=>l.split(' ').map(Number)),near=(a,b,t=.011)=>a.forEach((p,i)=>p.forEach((v,k)=>assert.ok(Math.abs(v-b[i][k])<=t,v+' ≠ '+b[i][k])))
// Texte .prj écrit par GDAL 3.12 pour EPSG 2041.
const ABJ='PROJCS["Abidjan_1987_UTM_Zone_30N",GEOGCS["GCS_Abidjan_1987",DATUM["D_Abidjan_1987",SPHEROID["Clarke_1880_RGS",6378249.145,293.465]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["Central_Meridian",-3.0],UNIT["Meter",1.0]]'

test('Shapefile · aller et retour au centimètre, projection lue dans le .prj',()=>{
  const parts=O.shapefile([{nom:'Lot 12',commune:'Cocody',titre:'ACD',surface:500,ring}]),files=Object.entries(parts).map(([name,bytes])=>({name,bytes}))
  const r=F.read(files);assert.equal(r.epsg,32630);assert.equal(r.declared,true);assert.equal(r.rows[0].name,'Lot 12');near(first(r),ring)
  const zip=globalThis.fflate.zipSync(parts);near(first(F.read([{name:'couche.zip',bytes:zip}])),ring)
  // Sans .prj, rien n’est supposé.
  const bare=files.filter(f=>!/prj$/.test(f.name));assert.deepEqual([F.read(bare).need,F.read(bare).count],[true,1]);near(first(F.read(bare,32630)),ring)
  // Abidjan 1987 : mêmes résultats que PROJ pour EPSG 2041.
  const old=files.map(f=>/prj$/.test(f.name)?{...f,bytes:enc(ABJ)}:f),q=F.read(old);assert.equal(q.epsg,2041);const [lon,lat]=globalThis.landGeo.lonlat(first(q)[0]);assert.ok(Math.abs(lon+3.939663970792)<2e-7&&Math.abs(lat-5.374466943860)<2e-7)
  assert.throws(()=>F.read([{name:'a.shp',bytes:parts['terrains.shp']}]),/ensemble/);assert.throws(()=>F.read(files.map(f=>/shp$/.test(f.name)?{...f,bytes:f.bytes.slice(0,150)}:f)),/incomplet/)
})
test('projections · codes EPSG et noms ESRI',()=>{
  assert.equal(F.projection(ABJ),2041);assert.equal(F.projection('GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984"]]'),4326);assert.equal(F.projection('PROJCS["WGS 84 / UTM zone 29N",AUTHORITY["EPSG","32629"]]'),32629);assert.equal(F.projection('PROJCS["Lambert"]'),null)
  assert.throws(()=>F.convert(32630)([5.3,-3.9]),/incompatibles/)
})
test('GeoJSON projeté, KMZ et DXF',()=>{
  const g={type:'FeatureCollection',crs:{type:'name',properties:{name:'urn:ogc:def:crs:EPSG::32630'}},features:[{type:'Feature',properties:{nom:'A'},geometry:{type:'Polygon',coordinates:[[...ring,ring[0]]]}}]};near(first(F.read([{name:'a.geojson',bytes:enc(JSON.stringify(g))}])),ring)
  g.crs.properties.name='EPSG:3857';assert.throws(()=>F.read([{name:'a.geojson',bytes:enc(JSON.stringify(g))}]),/non prise en charge/)
  const ll=ring.map(globalThis.landGeo.lonlat),kml='<kml><Placemark><name>K</name><Polygon><outerBoundaryIs><LinearRing><coordinates>'+[...ll,ll[0]].map(p=>p.join(',')).join(' ')+'</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>';near(first(F.read([{name:'a.kmz',bytes:globalThis.fflate.zipSync({'doc.kml':enc(kml)})}])),ring)
  const dxf=['0','SECTION','2','ENTITIES','0','LWPOLYLINE','8','LOTS','90','4','70','1',...ring.flatMap(p=>['10',String(p[0]),'20',String(p[1])]),'0','CIRCLE','8','X','10','1','20','1','40','2','0','ENDSEC','0','EOF'].join('\r\n'),f=[{name:'a.dxf',bytes:enc(dxf)}]
  assert.deepEqual([F.read(f).need,F.read(f).skipped],[true,1]);const r=F.read(f,32630);near(first(r),ring);assert.equal(r.rows[0].name,'LOTS 1');assert.equal(r.declared,false)
  assert.throws(()=>F.read([{name:'a.dwg',bytes:enc('x')}]),/DWG/)
})
