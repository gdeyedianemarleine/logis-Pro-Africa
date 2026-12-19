// Submit only the exact iOS build uploaded by this run, for an existing store listing.
import { createPrivateKey, sign } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const bundle = 'com.logisproafrica.app'
const base = 'https://api.appstoreconnect.apple.com/v1/'
const encoded = data => Buffer.from(JSON.stringify(data)).toString('base64url')
function appleRequest(env) {
  const key = createPrivateKey(Buffer.from(env.ASC_KEY_BASE64, 'base64'))
  if (key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw Error('Clé App Store Connect invalide.')
  return async (path, method='GET', data) => {
    const now = Math.floor(Date.now()/1000)
    const jwt = encoded({alg:'ES256',kid:env.ASC_KEY_ID,typ:'JWT'})+'.'+encoded({
      iss:env.ASC_ISSUER_ID, iat:now, exp:now+600, aud:'appstoreconnect-v1'
    })
    const signature = sign('sha256', Buffer.from(jwt), {key,dsaEncoding:'ieee-p1363'}).toString('base64url')
    const response = await fetch(base+path, {
      method, redirect:'error', signal:AbortSignal.timeout(30000),
      headers:{Authorization:'Bearer '+jwt+'.'+signature,'Content-Type':'application/json'},
      body:data ? JSON.stringify({data}) : undefined
    })
    const body = await response.json().catch(()=>null)
    if (!response.ok || !body?.data) {
      const code = String(body?.errors?.[0]?.code||'').replace(/[^A-Z0-9_.-]/g,'')
      throw Error('App Store Connect — '+method+' '+path.split('?')[0]+' HTTP '+response.status+' '+code)
    }
    return body.data
  }
}
const relation = (type,id) => ({data:{type,id}})
const one = (rows,name) => {
  if (rows?.length!==1 || !rows[0].id) throw Error(name+' absent ou ambigu dans App Store Connect.')
  return rows[0]
}
export async function submitReview({version,build,request,sleep=delay,checkHead}) {
  if (!/^\d+\.\d+\.\d+$/.test(version)||!/^\d+\.\d+$/.test(build)) throw Error('Version ou build invalide.')
  const app = one(await request('apps?filter[bundleId]='+bundle),'Dossier iOS')
  if (app.attributes.bundleId!==bundle) throw Error('Identifiant iOS inattendu.')
  const builds = 'builds?filter[app]='+app.id+'&filter[preReleaseVersion.version]='+version+'&filter[version]='+build
  let binary
  for (let attempt=0;attempt<60;attempt++) {
    const results = await request(builds)
    if (results.length) {
      const candidate = one(results,'Build')
      const {processingState,version:number,expired} = candidate.attributes
      if (number!==build || expired || !['PROCESSING','VALID'].includes(processingState)) throw Error('Build Apple inattendu, expiré ou invalide.')
      if (processingState==='VALID') { binary=candidate; break }
    }
    await sleep(30000)
  }
  if (!binary) throw Error('Traitement Apple toujours en cours après 30 minutes. Vérifiez App Store Connect.')
  if (binary.attributes.usesNonExemptEncryption == null) throw Error('Complétez la déclaration de conformité export dans App Store Connect.')
  const listing = one(await request('apps/'+app.id+'/appStoreVersions?filter[platform]=IOS&filter[versionString]='+version+'&include=build'),'Fiche de version')
  const info=listing.attributes
  if (info.versionString!==version || info.platform!=='IOS' ||
      (info.appVersionState||info.appStoreState)!=='PREPARE_FOR_SUBMISSION' || info.releaseType!=='AFTER_APPROVAL')
    throw Error('Préparez cette version iOS en mode publication automatique après approbation.')
  const existing = listing.relationships?.build?.data?.id
  if (existing && existing!==binary.id) throw Error('Un autre build est déjà sélectionné pour cette version.')
  await checkHead()
  if (!existing) await request('appStoreVersions/'+listing.id,'PATCH',{
    type:'appStoreVersions',id:listing.id,relationships:{build:relation('builds',binary.id)}
  })
  const review=await request('reviewSubmissions','POST',{
    type:'reviewSubmissions',attributes:{platform:'IOS'},relationships:{app:relation('apps',app.id)}
  })
  await request('reviewSubmissionItems','POST',{type:'reviewSubmissionItems',relationships:{
    reviewSubmission:relation('reviewSubmissions',review.id),appStoreVersion:relation('appStoreVersions',listing.id)
  }})
  for(let attempt=0;attempt<12;attempt++){
    const current=await request('appStoreVersions/'+listing.id+'?include=build')
    if (current.attributes.appVersionState==='READY_FOR_REVIEW') {
      if (current.relationships?.build?.data?.id!==binary.id || current.attributes.releaseType!=='AFTER_APPROVAL')
        throw Error('La fiche App Store a changé avant soumission.')
      await checkHead()
      return request('reviewSubmissions/'+review.id,'PATCH',{type:'reviewSubmissions',id:review.id,attributes:{submitted:true}})
    }
    await sleep(10000)
  }
  throw Error('Soumission préparée. Vérifiez les informations manquantes dans App Store Connect.')
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const env=process.env
  if(env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.IOS_AUTO_SUBMIT!=='true') throw Error('Publication App Store non activée.')
  const checkHead=async()=>{
    const res=await fetch('https://api.github.com/repos/'+env.GITHUB_REPOSITORY+'/commits/main',{
      headers:{Authorization:'Bearer '+env.GITHUB_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)
    })
    if(!res.ok || !env.GITHUB_SHA || (await res.json()).sha!==env.GITHUB_SHA) throw Error('Révision de main non confirmée. Soumission interrompue.')
  }
  await submitReview({version:env.VERSION,build:env.BUILD_NUMBER,request:appleRequest(env),checkHead})
  console.log('Soumission transmise à Apple. Diffusion soumise à son approbation.')
}
