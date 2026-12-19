import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import './public/cases-core.js'
import './public/survey.js'
import './public/geo-files.js'
import './public/document-packet.js'
const {zipSync,strToU8}=createRequire(import.meta.url)('./public/fflate.min.js')
test('GEO041 · ZIP avec répertoire commun, PRJ absent, invalide ou UTM30',async()=>{
  const parts=Object.fromEntries(['shp','dbf','shx'].map(e=>['plans/a.'+e,new Uint8Array(100)]))
  const read=()=>geoFiles.packedShape(zipSync(parts).buffer)
  assert.match((await read()).statut,/attente/)
  parts['plans/a.prj']=strToU8('INCONNU')
  assert.match((await read()).statut,/attente/)
  parts['plans/a.prj']=strToU8('PROJCS["WGS 84 UTM 30N",AUTHORITY["EPSG","32630"]]')
  assert.equal((await read()).projection,'EPSG:32630')
  parts['other/a.dbf']=new Uint8Array(100)
  await assert.rejects(read())
})
test('GEO045 · aucun bloc de cotation, texte ou arc ne devient un contour à qualifier',()=>{
  const line='0\nLWPOLYLINE\n8\nParcelles\n70\n1\n10\n0\n20\n0\n10\n20\n20\n0\n10\n20\n20\n10\n'
  const text='0\nSECTION\n2\nBLOCKS\n'+line+'0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nTEXT\n1\nLieu\n0\nDIMENSION\n8\nCotes\n'+line+line+'42\n1\n0\nENDSEC\n0\nEOF'
  const r=geoFiles.convertDxf(text)
  assert.deepEqual(r.polygonesÀQualifier,[{calque:'Parcelles',contour:[[0,0],[20,0],[20,10],[0,0]]}])
  assert.equal(r.rejets.length,1)
})
test('GEO046 EX464 · un contrôle lié à des originaux ne peut omettre la zone OCR ou la confirmation',()=>{
  const d={reference:'R',version:1,signed:'2025-01-01',pages:'1R',hashes:'a'.repeat(64),order:'Validé',ocrProposal:'AB-001',ocrConfirmed:'Oui'}
  const review=x=>caseTools.review(caseTools.find('documentPacket'),{...d,...x},{record:{id:1},state:{caseFiles:[]},scanDigest:()=>d.hashes,today:'2026-01-01'}).errors
  assert.match(review({}).join(),/Zone OCR/)
  assert.match(review({ocrZone:'1R:0:5:50:15',ocrConfirmed:'Non'}).join(),/confirmez/)
  assert.deepEqual(review({ocrZone:'1R:0:5:50:15'}),[])
})
