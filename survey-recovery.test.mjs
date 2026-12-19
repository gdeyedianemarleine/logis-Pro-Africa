import test from 'node:test'
import assert from 'node:assert/strict'
import polygonClipping from './public/polygon-clipping.min.js'
globalThis.polygonClipping=polygonClipping
await import('./public/survey.js')
const {checkpoint,recover,blank}=surveyTools
const fixture=()=>({...blank(),revision:9,crs:'local',rings:[[[0,0],[20,0],[20,25],[0,25],[0,0]]],markers:{'0-1':{photo:'data:image/jpeg;base64,YQ=='}}})
test('GEO060 • restauration avec surface et cliché, conservation de la révision et retour arrière',async()=>{
  const plan=fixture()
  plan.recovery=await checkpoint(plan)
  plan.markers={}; plan.rings[0][1][0]=22
  assert.deepEqual(await recover(plan),{areas:[500],photos:['0-1']})
  assert.equal(plan.revision,9)
  assert.equal(plan.markers['0-1'].photo,fixture().markers['0-1'].photo)
  assert.deepEqual(await recover(plan),{areas:[525],photos:[]})
})
test('GEO060 • cliché altéré ou orphelin, aucun remplacement',async()=>{
  const plan=fixture()
  plan.recovery=await checkpoint(plan)
  plan.recovery.payload=plan.recovery.payload.replace('YQ==','Yg==')
  const prior=structuredClone(plan)
  await assert.rejects(recover(plan),/échec/)
  assert.deepEqual(plan,prior)
  plan.markers['2-1']={}
  await assert.rejects(checkpoint(plan),/borne/)
})
