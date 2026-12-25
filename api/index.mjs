import {get,put,head,BlobNotFoundError,BlobPreconditionFailedError} from '@vercel/blob'
import {createHash,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
import {mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {gzipSync,gunzipSync} from 'node:zlib'
import {application} from '../server.mjs'

const path='immovia/v1.bin'
const filename=/^agency\.sqlite(?:\.(?:auth|agency-\d+)\.sqlite)?$/
const max=32*1024*1024
function seal(files,key){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
 const raw=Buffer.from(JSON.stringify(files))
 if(raw.length>max)throw Object.assign(Error('Limite du pilote atteinte.'),{status:413})
 const data=cipher.update(gzipSync(raw))
 return Buffer.concat([iv,data,cipher.final(),cipher.getAuthTag()])
}
function open(bytes,key){
 const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12))
 cipher.setAuthTag(bytes.subarray(-16))
 const files=JSON.parse(gunzipSync(Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]),{maxOutputLength:max}))
 if(!files['agency.sqlite.auth.sqlite']||!files['agency.sqlite']||Object.keys(files).some(n=>!filename.test(n)))throw Error('Invalid archive')
 return files
}
// Indicateur privé de changement. Aucune fiche, aucun cookie ni ETag global
// dans la réponse ou le cache. Une instance froide refait le contrôle complet.
// HEAD fournit une valeur JSON, GET un en-tête HTTP parfois entre guillemets.
// Un If-Match vide ou générique désactiverait la protection contre les écrasements.
function revision(value){
 if(typeof value!=='string')throw Error('Missing ETag')
 const tag=value.replace(/^"([^"]+)"$/,'$1')
 if(!tag||tag==='*'||/^W\//i.test(tag)||/["\s,]/.test(tag))throw Error('Invalid ETag')
 return tag
}
// Un intermédiaire HTTP peut servir W/"…" ou répéter le même en-tête.
// L'indicateur HTTP seul ne doit jamais autoriser une écriture.
function httpRevision(value){
 if(typeof value!=='string'||!value)return null
 try{
  const tags=value.split(',').map(v=>revision(v.trim().replace(/^W\/(?=")/i,'')))
  return tags.every(v=>v===tags[0])?tags[0]:null
 }catch{return null}
}
const checks=new Map()
function sessionKey(req){
 return createHash('sha256').update(JSON.stringify([req.headers.cookie,req.headers['x-user-id']])).digest('hex')
}
function rememberCheck(req,res,etag){
 const token=randomBytes(24).toString('hex')
 if(checks.size>=1024)checks.delete(checks.keys().next().value)
 checks.set(token,{session:sessionKey(req),etag,until:Date.now()+30000})
 res.setHeader('X-Logis-Revision',token)
}
export async function dispatch(req,res,storage={get,put,head}){
 res.setHeader('Content-Type','application/json; charset=utf-8')
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-ImmoVia-Sync','poll')
 function fail(status,error){res.statusCode=status;res.end(JSON.stringify({error}))}
 if(process.env.NODE_ENV!=='production'||!process.env.VAULT_KEY||!process.env.MFA_KEY||!process.env.BLOB_READ_WRITE_TOKEN)return fail(503,'Configuration privée incomplète.')
 if(!/^[a-f0-9]{64}$/i.test(process.env.VAULT_KEY)||!/^[a-f0-9]{64}$/i.test(process.env.MFA_KEY))return fail(503,'Clés cryptographiques invalides (64 caractères hexadécimaux requis).')
 const url=new URL(req.url,'https://localhost')
 if(url.pathname==='/api/index'||url.pathname==='/api/index.mjs'||url.pathname==='/api'){
  const route=(url.searchParams.get('route')||'').replace(/^\/+/,'')
  url.searchParams.delete('route')
  url.pathname='/api/'+route
 }
 if(!url.pathname.startsWith('/api/')||url.pathname==='/api/events')return fail(404,'Route inconnue.')
 if(req.method==='GET'&&url.pathname==='/api/health')return res.end(JSON.stringify({ok:true,status:'healthy',mode:'production'}))
 // Même normalisation que le routeur Node, y compris les réécritures Vercel.
 const pathname=url.pathname.replace(/\/+$/,'')
 const caseRequest=req.method==='POST'&&/^\/api\/case-applications\/[^/]+$/.test(pathname)
 // Lectures qui laissent une trace : pièce, fichier remis, sauvegarde et appels d’un logiciel tiers (journal et quota).
 const apiRead=req.method==='GET'&&/^\/api\/v1\/[a-z-]+$/i.test(pathname)
 const scanRead=req.method==='GET'&&(apiRead||/^\/api\/scanner\/scans\/[^/]+$/.test(pathname)||/^\/api\/land-files\/\d+$/.test(pathname)||/^\/api\/portal-media\/\d+(?:\/fichier)?$/.test(pathname)||pathname==='/api/backup/export')
 const persist=!['GET','HEAD','OPTIONS'].includes(req.method)&&pathname!=='/api/assistant-query'||['/api/cron/backup','/api/cron/messages','/api/cron/messages/envoi'].includes(pathname)
 const key=Buffer.from(process.env.VAULT_KEY,'hex')
 // Seule la connexion peut être recalculée sur une archive plus récente.
 // Chaque tentative abandonne sa base temporaire et ses cookies avant la suivante.
 const attempts=req.method==='POST'&&pathname==='/api/auth/login'&&req.body!==undefined||apiRead?3:1
 for(let attempt=1;attempt<=attempts;attempt++){
 if(attempt>1)await new Promise(resolve=>setTimeout(resolve,attempt*50+Math.random()*100))
 let dir,app
 try{
  const compact=req.method==='GET'&&url.pathname==='/api/state'&&url.searchParams.get('photos')==='0'&&req.headers.cookie&&req.headers['x-user-id']
  const check=compact&&checks.get(req.headers['x-logis-revision'])
  if(check&&storage.head&&check.until>Date.now()&&check.session===sessionKey(req)){
   // Même si le jeton est rejoué, ce chemin ne peut renvoyer aucune donnée.
   try{
    if(revision((await storage.head(path))?.etag)===check.etag){res.statusCode=204;return res.end()}
   }catch{/* En cas de doute, vérifier la session et relire le contenu. */}
  }
  // Une indication d’aperçu ne dispense que de HEAD. Le résultat du serveur
  // décide de la sauvegarde et toute écriture garde sa condition If-Match.
  const body=req.body
  let prior
  if(persist&&storage.head&&!(caseRequest&&body?.action==='preview')){
   try{prior=await storage.head(path)}
   catch(e){if(!(e instanceof BlobNotFoundError))throw e}
  }
  let saved=null
  try{saved=await storage.get(path,{access:'private',useCache:false})}
  catch(e){if(!(e instanceof BlobNotFoundError)&&e?.name!=='BlobNotFoundError')throw e}
  if(prior&&!saved)return fail(409,'État indisponible. Réessayez.')
  // La lecture anonyme et les consultations ne nécessitent pas de verrou.
  // Un ETag non utilisable interdit le PUT et le raccourci 204, pas la lecture.
  const rawTag=saved?.blob?.etag
  const etag=httpRevision(rawTag)
  const strong=etag&&(rawTag===etag||rawTag==='"'+etag+'"')
  if(prior&&etag&&revision(prior.etag)!==etag){
   await saved.stream?.cancel?.()
   if(attempt<attempts)continue
   return fail(409,'Modification simultanée. Actualisez avant de réessayer.')
  }
  if(!saved&&req.method==='GET'&&url.pathname==='/api/auth/me')return res.end(JSON.stringify({user:null,demo:false}))
  if(!saved&&!['/api/auth/login','/api/contact','/api/signup','/api/webhook/paystack'].includes(url.pathname))return fail(401,'Authentification requise.')
  dir=await mkdtemp(join(tmpdir(),'immovia-'))
  if(saved){
   const files=open(Buffer.from(await new Response(saved.stream).arrayBuffer()),key)
   for(const [name,data] of Object.entries(files))await writeFile(join(dir,name),Buffer.from(data,'base64'),{mode:0o600})
  }
  app=await application(join(dir,'agency.sqlite'),true)
  const headers=new Map()
  let payload,denialLogged=false
  const response={statusCode:200,setHeader:(k,v)=>headers.set(k,v),end:v=>{payload=v}}
  const input=body===undefined?req:Readable.from([Buffer.from(Buffer.isBuffer(body)||typeof body==='string'?body:JSON.stringify(body))])
  const request={headers:req.headers,method:req.method,url:url.pathname+url.search,socket:req.socket,[Symbol.asyncIterator]:()=>input[Symbol.asyncIterator]()}
  try{await app.respond(request,response)}
  catch(e){
   if(!e.status)throw e
   response.statusCode=e.status
   // Seuls ces refus sont journalisés avant de lever l’erreur. Ne pas
   // enregistrer un échec générique ou une requête sans session.
   denialLogged=e.status===403&&(
    (e.message==='Export interdit pour ce compte.'&&
     (pathname==='/api/export-check'||pathname.startsWith('/api/rgpd/')))||
    (e.message==='Partage réservé à la direction habilitée.'&&/^\/api\/client-links(?:\/[^/]+)?$/.test(pathname)))
   payload=JSON.stringify({error:e.message})
  }
  app.close();app=null
  const success=response.statusCode<400
  const preview=caseRequest&&success&&!!JSON.parse(payload).preview
  // La lecture d’une pièce doit être tracée avant de transmettre l’image.
  // Pour les GET, l’ETag du téléchargement suffit au PUT conditionnel.
  if(denialLogged||((persist||scanRead)&&success&&!preview)||(persist&&pathname.startsWith('/api/auth/'))){
   if(saved){
    if(!etag)throw Error('Invalid ETag')
    if(!strong){
     // Ne jamais promouvoir un validateur faible en If-Match. Vérifier la
     // version forte directement dans les métadonnées privées de Blob.
     const metadata=await storage.head(path)
     if(revision(metadata?.etag)!==etag){
      if(attempt<attempts)continue
      return fail(409,'Modification simultanée. Actualisez avant de réessayer.')
     }
    }
   }
   const files={}
   for(const name of await readdir(dir)){
    if(!filename.test(name))throw Error('SQLite checkpoint incomplete')
    files[name]=(await readFile(join(dir,name))).toString('base64')
   }
   await storage.put(path,seal(files,key),{access:'private',addRandomSuffix:false,allowOverwrite:!!saved,...(saved?{ifMatch:etag}:{})})
  }
  if(compact&&strong&&response.statusCode===200)rememberCheck(req,res,etag)
  for(const [k,v] of headers)res.setHeader(k,v)
  res.statusCode=response.statusCode
  return res.end(payload)
 }catch(e){
  if(e instanceof BlobPreconditionFailedError&&attempt<attempts)continue
  if(e instanceof BlobPreconditionFailedError)return fail(409,'Modification simultanée. Actualisez avant de réessayer.')
  console.error('ImmoVia storage',e.name,e.code||'')
  return fail(e.status===413?413:503,e.status===413?e.message:'Service indisponible. Vérifiez l’historique avant de réessayer.')
 }finally{
  app?.close()
  if(dir)await rm(dir,{recursive:true,force:true})
 }
 }
}
export default async function handler(req,res){return dispatch(req,res)}
