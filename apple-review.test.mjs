import test from 'node:test'
import assert from 'node:assert/strict'
import { submitReview } from './scripts/apple-review.mjs'

function simulation({otherBuild=false,manual=false,declared=true,stale=false,swapped=false}={}) {
  const calls=[]
  let checks=0,polls=0
  const request=async(path,method='GET',data)=>{
    if(method!=='GET'){
      calls.push({path,method,data})
      return {id:'review-1'}
    }
    if(path==='apps?filter[bundleId]=com.logisproafrica.app')
      return [{id:'app-1',attributes:{bundleId:'com.logisproafrica.app'}}]
    if(path==='builds?filter[app]=app-1&filter[preReleaseVersion.version]=3.0.1&filter[version]=12.1')
      return [{id:'build-1',attributes:{version:'12.1',processingState:++polls===1?'PROCESSING':'VALID',usesNonExemptEncryption:declared?false:null}}]
    const info={platform:'IOS',versionString:'3.0.1',releaseType:manual?'MANUAL':'AFTER_APPROVAL'}
    if(path==='apps/app-1/appStoreVersions?filter[platform]=IOS&filter[versionString]=3.0.1&include=build')
      return [{id:'version-1',attributes:{...info,appVersionState:'PREPARE_FOR_SUBMISSION'},relationships:{build:{data:otherBuild?{id:'other'}:null}}}]
    if(path==='appStoreVersions/version-1?include=build')
      return {attributes:{...info,appVersionState:'READY_FOR_REVIEW'},relationships:{build:{data:{id:swapped?'other':'build-1'}}}}
    throw Error(path)
  }
  const run=()=>submitReview({request,version:'3.0.1',build:'12.1',sleep:async()=>{},checkHead:async()=>{
    if(++checks===2 && stale)throw Error('Nouvelle révision')
  }})
  return {run,calls}
}
test('App Store : attend le build exact et soumet uniquement la fiche préparée',async()=>{
  const {run,calls}=simulation()
  await run()
  assert.deepEqual(calls.map(x=>x.path),['appStoreVersions/version-1','reviewSubmissions','reviewSubmissionItems','reviewSubmissions/review-1'])
  assert.equal(calls[0].data.relationships.build.data.id,'build-1')
  assert.equal(calls[2].data.relationships.appStoreVersion.data.id,'version-1')
  assert.deepEqual(calls[3].data.attributes,{submitted:true})
})
test('App Store : le mode manuel, un autre build ou une déclaration absente bloquent toute écriture',async()=>{
  for(const opts of [{manual:true},{otherBuild:true},{declared:false}]){
    const {run,calls}=simulation(opts)
    await assert.rejects(run,/publication automatique|autre build|déclaration/)
    assert.equal(calls.length,0)
  }
})
test('App Store : bloque la soumission si la révision ou le build a changé',async()=>{
  for(const opts of [{stale:true},{swapped:true}]){
    const {run,calls}=simulation(opts)
    await assert.rejects(run,/révision|changé/)
    assert.ok(!calls.some(x=>x.data.attributes?.submitted))
  }
})
