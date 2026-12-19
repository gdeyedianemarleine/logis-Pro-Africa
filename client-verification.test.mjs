import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-people.js'

const today='2026-06-15'
const client={id:20,role:'Propriétaire',idType:'CNI',idNumber:'FICTIF',idFrontImage:'data:image/jpeg;base64,YQ==',idBackImage:'data:image/jpeg;base64,Yg==',idExpiry:today}
const doc={id:1,caseType:'documentPacket',linkedId:20,stage:'approved',approvedBy:'visa',author:'auteur',
  details:{reference:'DOC 41',version:1,inspection:'Contrôlé',order:'Validé',signed:'2026-02-01',pages:'7R 7V',hashes:'a'.repeat(64)+' '+'b'.repeat(64)}}
const file={id:2,caseType:'clientVerification',linkedId:20,stage:'approved',approvedBy:'visa',preparedBy:'agent',
  details:{revision:1,packet:1,original:'Oui',consistent:'Oui',category:'Justificatif de domicile'}}
function check({record=client,packet=doc,other=[],review=file,scanDigest}={}){
  const state={caseFiles:[packet,review,...other]}
  const status=clientDocumentStatus(record,state,today,review)
  const {errors}=caseTools.find('clientVerification').evaluate(review.details,{record,state,today,stage:'approved',scanDigest})
  return {...status,verdict:errors.join(' ')}
}
test('Identité · propriétaire ou locataire, date incluse, renouvellement et anonymisation',()=>{
  for(const role of ['Propriétaire','Locataire']){
    const assess=patch=>check({record:{...client,role,...patch}})
    for(const idExpiry of [today,'2027-01-01',undefined]){
      assert.equal(assess({idExpiry}).valid,true)
      assert.equal(assess({idExpiry}).verdict,'')
    }
    assert.equal(assess({idExpiry:'2026-06-14'}).expired,true)
    for(const patch of [{idExpiry:'2026-06-14'},{idExpiry:'2026-02-30'},{identityRevision:2},
      {anonymizedAt:today},{idNumber:' '},{idType:' '},{role:'Prospect'}]){
      const result=assess(patch)
      assert.equal(result.valid,false)
      assert.ok(result.verdict)
    }
  }
})
test('Identité · recto et verso identiques malgré un autre type MIME, passeport sans verso',()=>{
  for(const idBackImage of [client.idFrontImage,'data:image/png;base64,YQ','data:image/jpg;base64,YQ==']){
    const result=check({record:{...client,idBackImage}})
    assert.equal(result.valid,false)
    assert.match(result.verdict,/verso distinct/)
  }
  const single={...client,idBackImage:''}
  assert.match(check({record:single}).verdict,/verso/)
  assert.equal(check({record:{...single,idType:' Passeport '}}).valid,true)
})
test('Justificatif · visa indépendant et dossier contrôlé du bon client',()=>{
  for(const patch of [{linkedId:99},{stage:'archived'},{stage:'draft'},{approvedBy:''},{approvedBy:doc.author},
    ...[{inspection:'Rejeté'},{inspection:'À contrôler'},{inspection:'',source:'Réception en ligne'},{order:'À contrôler'},
      {reference:''},{signed:'2026-06-16'},{ocrProposal:'P',ocrConfirmed:'Non'}].map(change=>({details:{...doc.details,...change}}))]){
    const result=check({packet:{...doc,...patch}})
    assert.equal(result.valid,false)
    assert.match(result.verdict,/justificatif/)
  }
  for(const patch of [{approvedBy:''},{approvedBy:file.preparedBy},{stage:'archived'},{linkedId:99},
    ...[{category:'Inconnue'},{original:'Non'},{consistent:'Non'}].map(change=>({details:{...file.details,...change}}))]){
    assert.equal(check({review:{...file,...patch}}).valid,false)
  }
})
test('Versions du justificatif · une nouvelle version visée puis archivée ne réactive pas la précédente',()=>{
  const v2={...doc,id:3,details:{...doc.details,reference:' doc  41 ',version:2}}
  assert.equal(check({other:[{...v2,stage:'review'}]}).valid,true)
  assert.equal(check({other:[{...v2,linkedId:99}]}).valid,true)
  assert.equal(check({other:[v2]}).valid,false)
  assert.equal(check({other:[v2],review:{...file,details:{...file.details,packet:3}}}).valid,true)
  assert.equal(check({other:[{...v2,stage:'archived'}]}).packets.length,0)
})
test('Visa · relire chaque face administrative au moment du contrôle',()=>{
  const seen=[]
  const result=check({scanDigest:(id,face)=>{seen.push([id,face]);return (face==='image'?'a':'b').repeat(64)}})
  assert.equal(result.verdict,'')
  assert.deepEqual(seen,[[7,'image'],[7,'backImage']])
  assert.match(check({scanDigest:()=>undefined}).verdict,/absent ou différent/)
  assert.match(check({scanDigest:()=>'a'.repeat(64)}).verdict,/absent ou différent/)
})
