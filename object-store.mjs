// Stockage objet compatible S3 · AWS S3, Cloudflare R2, MinIO. Signature AWS version 4 sans dépendance.
// Chaque pièce est chiffrée ici (AES-256-GCM) avant l’envoi : l’hébergeur ne reçoit que des octets illisibles et un nom aléatoire.
import {createHash,createHmac,createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto'

const sha=v=>createHash('sha256').update(v).digest('hex'),mac=(k,v)=>createHmac('sha256',k).update(v).digest()
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const encode=v=>encodeURIComponent(v).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())

// Signature de requête · conforme à la suite de tests publiée par AWS.
export function sign({method,url,headers={},payload='',region,service='s3',accessKey,secretKey,date=new Date(),hashHeader=service==='s3'}){
  const u=new URL(url),stamp=date.toISOString().replace(/[-:]|\.\d{3}/g,''),day=stamp.slice(0,8),hash=payload==='UNSIGNED-PAYLOAD'?payload:sha(payload)
  const all={...headers,host:u.host,'x-amz-date':stamp,...(hashHeader?{'x-amz-content-sha256':hash}:{})}
  const names=Object.entries(all).map(([k,v])=>[k.toLowerCase(),String(v).trim().replace(/ +/g,' ')]).sort((a,b)=>a[0]<b[0]?-1:1)
  const path=u.pathname.split('/').map(p=>encode(decodeURIComponent(p))).join('/')
  const query=[...u.searchParams].map(([k,v])=>[encode(k),encode(v)]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:a[1]<b[1]?-1:1).map(p=>p.join('=')).join('&')
  const signed=names.map(n=>n[0]).join(';'),canonical=[method,path,query,...names.map(n=>n.join(':')),'',signed,hash].join('\n')
  const scope=[day,region,service,'aws4_request'].join('/'),text=['AWS4-HMAC-SHA256',stamp,scope,sha(canonical)].join('\n')
  const key=['aws4_request',service,region,day].reduceRight((k,part)=>mac(k,part),'AWS4'+secretKey),signature=createHmac('sha256',key).update(text).digest('hex')
  return {canonical,text,signature,headers:{...all,authorization:`AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signed}, Signature=${signature}`}}
}

const VARS=['S3_ENDPOINT','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY']
// Lit la configuration. Rien n’est deviné : une variable absente ou fausse est nommée, jamais sa valeur.
export function storageConfig(env=process.env){
  const missing=VARS.filter(k=>!env[k])
  if(missing.length===VARS.length)return {ready:false,reason:'Stockage objet non configuré.',missing}
  if(!/^[a-f0-9]{64}$/i.test(env.VAULT_KEY||''))missing.push('VAULT_KEY')
  if(missing.length)return {ready:false,reason:'Stockage objet incomplet. Variables à renseigner : '+missing.join(', ')+'.',missing}
  let u;try{u=new URL(env.S3_ENDPOINT)}catch{}
  const inside=u&&/^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9-]+)$/i.test(u.hostname)
  const bad=!u||u.username||u.search||u.hash||u.pathname!=='/'||!(u.protocol==='https:'||u.protocol==='http:'&&inside)?'S3_ENDPOINT (adresse HTTPS, sans chemin)':!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(env.S3_BUCKET)?'S3_BUCKET':!/^[a-z0-9-]{1,40}$/.test(env.S3_REGION||'auto')?'S3_REGION':''
  if(bad)return {ready:false,reason:'Stockage objet mal configuré : '+bad+'.',missing:[]}
  const aws=/\.amazonaws\.com$/.test(u.hostname)&&/^s3[.-]([a-z0-9-]+)\.amazonaws/.exec(u.hostname)?.[1]
  return {ready:true,endpoint:u.origin,host:u.host,bucket:env.S3_BUCKET,region:env.S3_REGION||aws||'auto',accessKey:env.S3_ACCESS_KEY_ID,secretKey:env.S3_SECRET_ACCESS_KEY,vault:Buffer.from(env.VAULT_KEY,'hex')}
}

export function objectStore(config,{timeout=60000}={}){
  async function call(method,key,payload='',headers={}){
    const url=config.endpoint+'/'+config.bucket+(key?(key[0]==='?'?'':'/')+key:''),signed=sign({method,url,headers,payload,region:config.region,accessKey:config.accessKey,secretKey:config.secretKey})
    const {host,...sent}=signed.headers
    let res
    try{res=await fetch(url,{method,headers:sent,body:method==='PUT'?payload:undefined,redirect:'error',signal:AbortSignal.timeout(timeout)})}
    catch(e){check(false,'Stockage objet injoignable ('+(e.name==='TimeoutError'?'délai dépassé':e.cause?.code||'réseau')+').',502)}
    if(res.ok)return res
    const code=/<Code>([A-Za-z0-9]{1,60})<\/Code>/.exec((await res.text()).slice(0,4000))?.[1]||''
    throw Object.assign(Error(code==='NoSuchBucket'?'L’espace S3_BUCKET n’existe pas chez l’hébergeur.':res.status===404?'Objet absent du stockage.':'Le stockage objet a refusé la demande ('+res.status+(code?' '+code:'')+').'),{status:res.status===404&&code!=='NoSuchBucket'?404:502,code})
  }
  // Une clé par pièce, dérivée de VAULT_KEY et du nom de l’objet. Le nom est aussi authentifié : deux objets ne s’échangent pas.
  const secret=key=>Buffer.from(hkdfSync('sha256',config.vault,'logis-objets-v1',key,32))
  const put=(agency,bytes)=>putAt('agence-'+agency+'/'+randomBytes(20).toString('hex'),bytes)
  async function putAt(key,bytes){
    const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',secret(key),iv);c.setAAD(Buffer.from(key))
    const body=Buffer.concat([Buffer.from('LPO1'),iv,c.update(bytes),c.final(),c.getAuthTag()])
    await call('PUT',key,body,{'content-type':'application/octet-stream'})
    return {key,stored:body.length}
  }
  async function get(key){
    const res=await call('GET',key),body=Buffer.from(await res.arrayBuffer())
    try{
      if(body.subarray(0,4).toString()!=='LPO1')throw 0
      const d=createDecipheriv('aes-256-gcm',secret(key),body.subarray(4,16));d.setAAD(Buffer.from(key));d.setAuthTag(body.subarray(-16))
      return Buffer.concat([d.update(body.subarray(16,-16)),d.final()])
    }catch{check(false,'Pièce altérée dans le stockage ou clé de chiffrement différente.',409)}
  }
  // Noms sous un dossier · ListObjectsV2, vingt pages au plus.
  async function list(prefix){
    const out=[];let next=''
    for(let page=0;page<20;page++){
      const text=await (await call('GET','?list-type=2&prefix='+encodeURIComponent(prefix)+(next?'&continuation-token='+encodeURIComponent(next):''))).text()
      const plain=v=>v.replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')
      out.push(...[...text.matchAll(/<Key>([^<]*)<\/Key>/g)].map(m=>plain(m[1])).filter(k=>k.startsWith(prefix)))
      next=/<IsTruncated>true<\/IsTruncated>/.test(text)?plain(/<NextContinuationToken>([^<]*)</.exec(text)?.[1]||''):'';if(!next)break
    }
    return out
  }
  const remove=async key=>{await call('DELETE',key)}
  // Écrit, relit, compare puis efface un petit objet : la seule preuve que la configuration fonctionne.
  async function probe(agency){const sample=randomBytes(64),{key}=await put(agency,sample);try{check((await get(key)).equals(sample),'Le stockage a rendu un contenu différent.',502)}finally{await remove(key)}return true}
  return {put,putAt,list,get,remove,probe}
}
