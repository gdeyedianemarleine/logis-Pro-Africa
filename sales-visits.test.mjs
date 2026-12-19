import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-sales.js'
import './public/prospect-tools.js'

test('Visites EX298 · les projets de tournée ne majorent pas les freins constatés',()=>{
  const today='2026-12-19'
  const lot={id:4,number:'04',developmentId:8,status:'Disponible'}
  const tour={reference:'VIS-1',meeting:'Portail',vehicle:'AB-01',date:today,start:'08:30',end:'09:30',status:'Effectuée',barrier:'Budget'}
  const row=(id,date,status)=>({id,linkedId:4,stage:'approved',caseType:'salesTour',details:{...tour,date,status,reference:'VIS-'+id}})
  const state={lots:[lot],caseFiles:[row(2,'2026-12-21','Prévue'),row(3,'2026-12-18','Absence')]}
  const review=d=>caseTools.review(caseTools.find('salesTour'),d,{record:lot,state,today,id:1,stage:'approved'})
  const result=review(tour)
  assert.deepEqual(result.errors,[])
  const dashboard=prospectTools.crmReview({...state,caseFiles:[...state.caseFiles,row(1,today,tour.status)]},today)
  assert.deepEqual(dashboard.barriers,[['Budget',2]])
  assert.equal(result.metrics['Même frein, tournée incluse'],dashboard.barriers[0][1])
  assert.equal(review({...tour,status:'Prévue'}).metrics['Même frein, tournée incluse'],'—')
})
