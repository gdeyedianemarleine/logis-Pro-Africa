import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import './public/cases-core.js'
import './public/document-packet.js'
import './public/lot-import.js'
import './public/geo-files.js'
const geo=globalThis.geoFiles
test('GEO041 composant manquant, projection inconnue et projection déclarée',()=>{
 const names=['A.SHP','a.dbf','a.shx']
 assert.throws(()=>geo.shape(names.slice(1),''))
 assert.match(geo.shape(names,'').statut,/attente/)
 assert.match(geo.shape([...names,'a.prj'],'inconnu').statut,/attente/)
 assert.equal(geo.shape([...names,'a.prj'],'GEOGCS["WGS84",AUTHORITY["EPSG","4326"]]').projection,'EPSG:4326')
})
test('GEO042 GeoPackage · seules les couches explicitement admises sont proposées',async()=>{
 const {mkdtempSync,rmSync,readFileSync}=await import('node:fs')
 const {tmpdir}=await import('node:os')
 const {join}=await import('node:path')
 const folder=mkdtempSync(join(tmpdir(),'gpkg-'))
 try{
  const path=join(folder,'test.gpkg'),db=new DatabaseSync(path)
  db.exec("PRAGMA application_id=0x47504b47; CREATE TABLE gpkg_contents(table_name TEXT, data_type TEXT); INSERT INTO gpkg_contents VALUES ('lots','features'),('clients','features'),('bornes','tiles');")
  db.close()
  assert.deepEqual(geo.layers(readFileSync(path),new Set(['lots','bornes'])),['lots'])
 }finally{rmSync(folder,{recursive:true})}
})
test('GEO043 tri numérique par rang et rejet des doublons',()=>{
 const rows=logisLotImport.csv('borne;rang;x;y;crs\nB10;10;0;0;WGS84\nB2;2;2;5;WGS84\nB1;1;1;1;WGS84')
 assert.deepEqual(geo.survey(rows)[0].points.map(p=>p.borne),['B1','B2','B10'])
 assert.throws(()=>geo.survey([...rows,rows[1]]),/Doublon/)
})
test('GEO044 KML avec entité externe refusé avant lecture',()=>{
 assert.throws(()=>geo.kml('<!DOCTYPE kml SYSTEM "https://exemple.invalid">'),/interdites/)
})
test('GEO045 DXF exclut textes, cotes et polylignes ouvertes',()=>{
 const data=['TEXT','DIMENSION','LWPOLYLINE'].map(name=>'0\n'+name+'\n8\nL\n70\n1\n10\n1\n10\n2\n10\n3\n').join('')+'0\nLWPOLYLINE\n8\nL\n70\n0\n0\nEOF'
 assert.equal(geo.dxf(data).length,1)
})
test('GEO046 OCR · origine dans la page et rectangle dans les limites',()=>{
 assert.ok(logisPacket.validZone('1R:10:5:70:15',['1R']))
 assert.ok(!logisPacket.validZone('1V:10:5:70:15',['1R']))
 assert.ok(!logisPacket.validZone('1R:10:5:95:15',['1R']))
})
test('GEO047 un original, deux lots et refus d’un lien absent',()=>{
 const details={reference:'A',version:1,signed:'2025-03-01',pages:'1R',hashes:'a'.repeat(64),order:'Validé'}
 const run=planLots=>caseTools.review(caseTools.find('documentPacket'),{...details,planLots},{record:{id:6},state:{lots:[{id:1},{id:2}]},today:'2026-01-01'}).errors
 assert.deepEqual(run('1,2'),[])
 assert.ok(run('1,3').length)
})
test('GEO048 file de rapprochement des scans visibles',()=>{
 assert.deepEqual(geo.orphans([{id:1,hasImages:true},{id:2,hasImages:true}],[{caseType:'documentPacket',details:{pages:'2V'}}]),[1])
})
test('GEO050 distinction des originaux modifiés, absents et conformes',async()=>{
 const sha256=await logisPacket.digest('data:image/png;base64,YQ==')
 const files=[new File(['a'],'1R.png'),new File(['b'],'2R.png')]
 const report=await geo.verify({format:'LPA-1',pages:['1R.png','2R.png','3R.png'].map(name=>({name,sha256}))},files)
 assert.deepEqual(report.map(r=>r.état),['Conforme','Modifiée','Absente'])
})
