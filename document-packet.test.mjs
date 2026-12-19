import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/document-packet.js'

const def=caseTools.find('documentPacket')
const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64)
const details={reference:'ACTE 119',version:1,signed:'2026-02-13',pages:'30V 30R',hashes:b+' '+a,order:'Validé'}
const prior={id:1,linkedId:4,caseType:def.id,stage:'approved',details}
const check=(changes={},caseFiles=[],ctx={})=>caseTools.review(def,{...details,...changes},{
  id:2,record:{id:4},state:{caseFiles},today:'2026-03-25',stage:'review',...ctx
})
test('EX462 · recto et verso suivent l’ordre soumis et vérifié',()=>{
  const calls=[]
  const result=check({},[],{scanDigest:(id,face)=>{calls.push([id,face]);return face==='image'?a:b}})
  assert.deepEqual(result.errors,[])
  assert.deepEqual(calls,[[30,'backImage'],[30,'image']])
  assert.equal(result.metrics.Ordre,'30V → 30R')
  assert.match(check({order:'À contrôler'}).errors.join(),/Confirmez/)
  assert.match(check({pages:'0R 31V'}).errors.join(),/faces/)
  assert.match(check({},[],{scanDigest:()=>null}).errors.join(),/Page 1 absente/)
})
test('EX463 · détection par octets sans nom ni référence du tiers',async()=>{
  const hash=await logisPacket.digest('data:image/jpeg;base64,YWJj')
  assert.equal(hash,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  assert.equal(hash,await logisPacket.digest('data:image/png;base64,YWJj'))
  await assert.rejects(logisPacket.digest(''),/indisponible/)
  const other={...prior,linkedId:5,details:{...details,reference:'Dossier secret'}}
  const result=check({pages:'1R 2R'},[other])
  assert.deepEqual(result.errors,['Copie identique déjà enregistrée. Vérifiez les originaux.'])
  assert.doesNotMatch(JSON.stringify(result),/Dossier secret/)
  assert.match(check({hashes:a+' '+a}).errors.join(),/identique/)
})
test('EX467 · suite des versions, archives et immutabilité des originaux',()=>{
  const saved=structuredClone(prior)
  const replacement={reference:' acte   119 ',version:2,pages:'30V 31R',hashes:b+' '+c}
  assert.deepEqual(check(replacement,[prior]).errors,[])
  assert.deepEqual(prior,saved)
  assert.match(check({...replacement,version:1},[prior]).errors.join(),/version 2/)
  assert.match(check({version:2},[prior]).errors.join(),/identique/)
  assert.match(check({},[{...prior,stage:'review'}]).errors.join(),/attend déjà/)
  const archived={...prior,stage:'archived',approvedBy:'Direction'}
  assert.deepEqual(check(replacement,[archived]).errors,[])
  assert.equal(logisPacket.inUse([archived],'30'),true)
  assert.equal(logisPacket.inUse([archived],3),false)
  assert.equal(logisPacket.inUse([{...prior,stage:'archived'}],30),false)
})
