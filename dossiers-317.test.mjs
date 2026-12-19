import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/lease-occupancy.js'
import './public/cases-people.js'

const record={id:1}
const candidate={company:'Non',candidate:10,wanted:'2026-10-01',decision:'Admise'}
const file=(id,caseType,details)=>({id,caseType,details,linkedId:1,stage:'approved'})
const admitted=file(12,'tenantApplication',candidate)
const pending=file(13,'tenantApplication',{...candidate,candidate:11,decision:'En étude'})
const withdrawal={file:12,withdrawn:'2026-08-01',reason:'Courrier'}
const assess=(type,data,files=[],changes={},leases=[])=>caseTools.review(caseTools.find(type),data,{
  stage:'approved',today:'2026-09-01',record:{...record,...changes},
  state:{contacts:[{id:10},{id:11}],caseFiles:files,leases}
}).errors.join(' ')

test('Archiver un désistement visé ne rétablit ni le projet ni la réservation',()=>{
  const closed={...file(14,'tenantWithdrawal',withdrawal),approvedBy:'visa',stage:'archived'}
  const rows=[admitted,pending,closed]
  assert.match(assess('tenantDraft',{application:12},rows),/non retirée/)
  assert.match(assess('tenantWithdrawal',withdrawal,rows),/retirée/)
  assert.match(assess('tenantComparison',{first:12,second:13},rows),/retirée/)
  assert.equal(assess('tenantRetention',{file:12,policy:'P',days:30,closed:'2026-09-01'},rows),'')
  assert.equal(assess('tenantApplication',{...candidate,candidate:11},rows),'')
  assert.equal(assess('tenantDraft',{application:12},[admitted,{...closed,approvedBy:null}]),'')
})
test('Candidature et projet refusés sur série et avant fusion',()=>{
  for(const patch of [{unitCount:3},{mergedFrom:[20,30],mergedAt:'2026-10-02'}]){
    assert.match(assess('tenantApplication',candidate,[],patch),/indisponible/)
    assert.match(assess('tenantDraft',{application:12},[admitted],patch),/disponible/)
  }
  assert.equal(assess('tenantApplication',candidate,[],{mergedFrom:[20,30],mergedAt:'2026-10-01'}),'')
})
test('Date incluse et autre fiche rapprochée, puis dissociation visée',()=>{
  const lease={id:22,propertyId:2,tenantId:11,start:'2026-07-01',end:candidate.wanted}
  const union={...file(20,'identityUnion',{secondary:11}),linkedId:10}
  const split={...file(21,'identitySplit',{unionId:20}),linkedId:10,approvedBy:'visa',stage:'archived'}
  for(const [type,d] of [['tenantDraft',{application:12}],['tenantApplication',candidate]]){
    const rows=type==='tenantDraft'?[admitted,union]:[union]
    assert.match(assess(type,d,rows,{},[lease]),/déjà un bail/)
    assert.equal(assess(type,d,[...rows,split],{},[lease]),'')
    assert.equal(assess(type,d,rows,{},[{...lease,end:'2026-09-30'}]),'')
  }
})
