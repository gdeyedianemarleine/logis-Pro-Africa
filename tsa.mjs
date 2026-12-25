// Horodatage RFC 3161 : demande, lecture stricte du DER et contrôle complet du jeton, sans dépendance.
// Contrôlé : empreinte, nonce, attributs signés, signature, certificat signataire (ESSCertID), usage « horodatage »,
// chaîne jusqu’à une racine reconnue, dates de validité à l’heure du jeton. La révocation (OCSP, CRL) se contrôle à part, en ligne : revocation.mjs.
import {X509Certificate,constants,createHash,randomBytes,verify as checkSignature} from 'node:crypto'
import {rootCertificates} from 'node:tls'

export const bad=text=>{throw Object.assign(Error(text),{status:422})}
const need=(ok,text)=>{if(!ok)bad(text)}
const HASH={'2.16.840.1.101.3.4.2.1':'sha256','2.16.840.1.101.3.4.2.2':'sha384','2.16.840.1.101.3.4.2.3':'sha512'}
const SIGN={'1.2.840.113549.1.1.1':['rsa'],'1.2.840.113549.1.1.11':['rsa','sha256'],'1.2.840.113549.1.1.12':['rsa','sha384'],'1.2.840.113549.1.1.13':['rsa','sha512'],'1.2.840.113549.1.1.10':['pss'],
  '1.2.840.10045.4.3.2':['ec','sha256'],'1.2.840.10045.4.3.3':['ec','sha384'],'1.2.840.10045.4.3.4':['ec','sha512'],'1.3.101.112':['ed25519']}
const STAMPING='1.3.6.1.5.5.7.3.8',ANY='2.5.29.37.0'
// Extensions critiques que ce contrôle traite ; toute autre extension critique fait refuser le certificat.
const HANDLED=new Set(['2.5.29.15','2.5.29.19','2.5.29.37','2.5.29.32'])

// --- DER ---------------------------------------------------------------------------------------
export function node(b,at=0,end=b.length){
  need(at+2<=end,'Jeton tronqué.')
  const tag=b[at];need((tag&31)!==31,'Jeton illisible.')
  let size=b[at+1],start=at+2
  if(size&128){
    const n=size&127;need(n>=1&&n<=4&&start+n<=end,'Longueur illisible dans le jeton.')
    size=0;for(let i=0;i<n;i++)size=size*256+b[start+i]
    need(size>=128&&b[start]!==0,'Codage non strict dans le jeton.');start+=n
  }
  need(start+size<=end,'Jeton tronqué.')
  return {tag,start,end:start+size,raw:b.subarray(at,start+size),body:b.subarray(start,start+size)}
}
export function kids(n){const out=[];let at=0;while(at<n.body.length){need(out.length<2000,'Jeton trop long.');const k=node(n.body,at);out.push(k);at+=k.raw.length}return out}
export const whole=b=>{const n=node(b);need(n.raw.length===b.length,'Octets en trop dans le jeton.');return n}
export const is=(n,tag,what)=>{need(n?.tag===tag,'Structure inattendue : '+what+'.');return n}
export function oid(n){
  is(n,6,'identifiant');need(n.body.length&&n.body.length<40,'Identifiant illisible.')
  const out=[];let v=0n
  for(const x of n.body){v=v<<7n|BigInt(x&127);if(!(x&128)){if(!out.length){const a=v<80n?v/40n:2n;out.push(a,v-a*40n)}else out.push(v);v=0n}}
  return out.join('.')
}
export const int=n=>{is(n,2,'nombre');need(n.body.length,'Nombre vide.');return n.body.toString('hex').replace(/^(?:00)+(?=.)/,'')}
export const encode=(tag,...parts)=>{const body=Buffer.concat(parts),n=body.length;return Buffer.concat([Buffer.from(n<128?[tag,n]:n<256?[tag,129,n]:[tag,130,n>>8,n&255]),body])}
function when(n){
  is(n,0x18,'heure');const m=/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(?:\.(\d{1,9}))?Z$/.exec(n.body.toString('latin1'));need(m,'Heure du jeton illisible.')
  const t=Date.UTC(m[1],m[2]-1,m[3],m[4],m[5],m[6],Math.floor(Number('0.'+(m[7]||0))*1000));need(new Date(t).toISOString().startsWith(m[1]+'-'+m[2]+'-'+m[3]+'T'+m[4]),'Heure du jeton impossible.');return t
}

// --- Demande -------------------------------------------------------------------------------------
const SHA256=encode(0x30,Buffer.from('0609608648016503040201','hex'),Buffer.from('0500','hex'))
export function request(digest){
  need(/^[a-f0-9]{64}$/.test(digest),'Empreinte SHA-256 attendue.')
  const nonce=randomBytes(16);nonce[0]=nonce[0]&127|64
  return {nonce:nonce.toString('hex'),body:encode(0x30,Buffer.from('020101','hex'),encode(0x30,SHA256,encode(4,Buffer.from(digest,'hex'))),encode(2,nonce),Buffer.from('0101ff','hex'))}
}
// Réponse complète du serveur : rend le jeton seul, à conserver.
export function tokenOf(reply){
  const [info,token]=kids(is(whole(reply),0x30,'réponse')),status=parseInt(int(kids(is(info,0x30,'état'))[0]),16)
  need(status===0||status===1,'L’autorité a refusé la demande (code '+status+').');need(token,'Réponse sans jeton.')
  return Buffer.from(token.raw)
}

// --- Certificats -----------------------------------------------------------------------------------
export function certificate(raw){
  let x;try{x=new X509Certificate(raw)}catch{bad('Certificat illisible dans le jeton.')}
  const tbs=kids(is(kids(whole(raw))[0],0x30,'certificat')),shift=tbs[0].tag===0xa0?1:0,ext=new Map(),box=tbs.find(k=>k.tag===0xa3)
  if(box)for(const e of kids(kids(box)[0])){const p=kids(e),id=oid(p[0]),critical=p[1].tag===1&&p[1].body[0]!==0;need(!ext.has(id),'Extension répétée dans un certificat.');ext.set(id,{critical,value:p.at(-1).body})}
  const uses=ext.has('2.5.29.37')?kids(whole(ext.get('2.5.29.37').value)).map(oid):null,basic=ext.has('2.5.29.19')?kids(whole(ext.get('2.5.29.19').value)):[],path=basic.find(k=>k.tag===2)
  return {x,raw,print:createHash('sha256').update(raw).digest('hex'),serial:int(tbs[shift]),issuer:tbs[shift+2].raw,subject:tbs[shift+4].raw,ski:ext.has('2.5.29.14')?whole(ext.get('2.5.29.14').value).body:null,ext,uses,path:path?parseInt(int(path),16):Infinity}
}
export function readRoots(pem){
  const found=String(pem).match(/-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\s]+-----END CERTIFICATE-----/g)||[]
  need(found.length>=1&&found.length<=10,'Collez de un à dix certificats au format PEM.')
  return found.map(p=>{let raw;try{raw=new X509Certificate(p).raw}catch{bad('Certificat PEM illisible.')}const c=certificate(raw);need(c.x.ca,'« '+name(c.x)+' » n’est pas un certificat d’autorité.');return c})
}
export const name=x=>/(?:^|\n)CN=([^\n]+)/.exec(x.subject)?.[1]||/(?:^|\n)O=([^\n]+)/.exec(x.subject)?.[1]||'sans nom'
let system
const systemRoots=()=>system||=rootCertificates.flatMap(p=>{try{return [certificate(new X509Certificate(p).raw)]}catch{return []}})
const valid=(c,t)=>Date.parse(c.x.validFrom)<=t&&t<=Date.parse(c.x.validTo)
const processed=c=>[...c.ext].every(([id,e])=>!e.critical||HANDLED.has(id))
function chain(leaf,extra,roots,t){
  // Parcours en profondeur : un certificat croisé inutilisable ne masque pas un autre chemin correct.
  const trusted=new Set(roots.map(r=>r.print))
  let steps=0
  function climb(c,depth,seen){
    if(!valid(c,t)||!processed(c)||++steps>200)return null
    if(trusted.has(c.print))return [c]
    if(depth>8)return null
    for(const up of [...roots,...extra]){
      if(seen.has(up.print)||!up.x.ca||up.path<depth||up.uses&&!up.uses.includes(STAMPING)&&!up.uses.includes(ANY)&&!trusted.has(up.print))continue
      let ok=false;try{ok=c.x.checkIssued(up.x)&&c.x.verify(up.x.publicKey)}catch{}
      const rest=ok&&climb(up,depth+1,new Set([...seen,up.print]));if(rest)return [c,...rest]
    }
    return null
  }
  return climb(leaf,0,new Set([leaf.print]))
}

// Signature détachée d’une réponse OCSP ou d’une liste CRL. SHA-1 est refusé.
export function signedBy(key,algo,data,bits){
  const method=SIGN[oid(kids(algo)[0])],type=key.asymmetricKeyType,sig=is(bits,3,'signature').body.subarray(1)
  if(!method||method[0]==='rsa'&&!method[1])return false
  try{
    if(method[0]==='ed25519')return type==='ed25519'&&checkSignature(null,data,key,sig)
    if(method[0]==='ec')return type==='ec'&&checkSignature(method[1],data,key,sig)
    if(method[0]==='rsa')return type==='rsa'&&key.asymmetricKeyDetails.modulusLength>=2048&&checkSignature(method[1],data,{key,padding:constants.RSA_PKCS1_PADDING},sig)
    // PSS : l’empreinte est dans les paramètres ; absente, elle vaudrait SHA-1.
    const p=kids(algo)[1],h=p&&kids(p).find(k=>k.tag===0xa0),hash=h&&HASH[oid(kids(kids(h)[0])[0])];return !!hash&&/^rsa/.test(type)&&checkSignature(hash,data,{key,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:constants.RSA_PSS_SALTLEN_AUTO},sig)
  }catch{return false}
}

// --- Contrôle du jeton --------------------------------------------------------------------------------
// roots : certificats rendus par readRoots, ou rien pour les racines publiques livrées avec Node.
export const verifyToken=(token,options)=>examine(token,options).result
// path : du certificat signataire à la racine, pour le contrôle de révocation.
export function examine(token,{digest,nonce,roots}={}){
  need(Buffer.isBuffer(token)&&token.length<=200000,'Jeton illisible.')
  const [kind,box]=kids(is(whole(token),0x30,'jeton'));need(oid(kind)==='1.2.840.113549.1.7.2'&&box?.tag===0xa0,'Ce fichier n’est pas un jeton d’horodatage.')
  const signed=kids(is(whole(box.body),0x30,'données signées')),content=kids(is(signed[2],0x30,'contenu'))
  need(oid(content[0])==='1.2.840.113549.1.9.16.1.4'&&content[1]?.tag===0xa0,'Le contenu signé n’est pas un horodatage.')
  const inner=is(whole(content[1].body),4,'horodatage').body,tst=kids(is(whole(inner),0x30,'horodatage'))
  need(int(tst[0])==='01','Version d’horodatage inconnue.')
  const policy=oid(tst[1]),[algo,print]=kids(is(tst[2],0x30,'empreinte')),hash=HASH[oid(kids(algo)[0])];need(hash,'Empreinte trop faible ou inconnue.')
  const stamped=is(print,4,'empreinte').body.toString('hex');need(stamped.length===createHash(hash).digest('hex').length,'Taille d’empreinte incorrecte.')
  const serial=int(tst[3]),time=when(tst[4]),mark=tst.slice(5).find(k=>k.tag===2)
  if(digest!==undefined)need(hash==='sha256'&&stamped===digest,'Ce jeton concerne un autre fichier.')
  if(nonce!==undefined)need(mark&&int(mark)===nonce,'La réponse ne correspond pas à la demande.')
  // Un seul signataire, dont le certificat est joint.
  const certs=(signed.find(k=>k.tag===0xa0)?kids(signed.find(k=>k.tag===0xa0)):[]).filter(k=>k.tag===0x30).map(k=>certificate(k.raw)),signers=kids(is(signed.at(-1),0x31,'signataires'))
  need(certs.length<=20,'Trop de certificats dans le jeton.')
  need(signers.length===1,'Un seul signataire est attendu.')
  const s=kids(is(signers[0],0x30,'signataire')),sid=s[1],leaf=certs.find(c=>{
    if(sid.tag===0x30){const [issuer,n]=kids(sid);return issuer.raw.equals(c.issuer)&&int(n)===c.serial}
    return sid.tag===0x80&&c.ski?.equals(sid.body)
  })
  need(leaf,'Le certificat du signataire manque dans le jeton.')
  const digestName=HASH[oid(kids(s[2])[0])];need(digestName,'Empreinte de signature trop faible ou inconnue.')
  const attrs=is(s[3],0xa0,'attributs signés'),named=new Map()
  for(const a of kids(attrs)){const [id,set]=kids(is(a,0x30,'attribut')),k=oid(id),v=kids(is(set,0x31,'attribut'));need(!named.has(k)&&v.length===1,'Attribut signé répété.');named.set(k,v[0])}
  need(named.has('1.2.840.113549.1.9.3')&&oid(named.get('1.2.840.113549.1.9.3'))==='1.2.840.113549.1.9.16.1.4','Type de contenu signé incorrect.')
  need(named.get('1.2.840.113549.1.9.4')?.body.equals(createHash(digestName).update(inner).digest()),'Le contenu du jeton a été modifié.')
  // Le certificat signataire est lui-même désigné dans les attributs signés.
  const v2=named.get('1.2.840.113549.1.9.16.2.47'),v1=named.get('1.2.840.113549.1.9.16.2.12');need(v1||v2,'Le jeton ne désigne pas son certificat.')
  const ess=kids(kids(kids(v2||v1)[0])[0]),own=ess.find(k=>k.tag===4),essHash=v2?(ess[0].tag===0x30?HASH[oid(kids(ess[0])[0])]:'sha256'):'sha1'
  need(essHash&&own?.body.equals(createHash(essHash).update(leaf.raw).digest()),'Le certificat joint n’est pas celui désigné par le jeton.')
  const algoId=kids(s[4]),method=SIGN[oid(algoId[0])];need(method,'Algorithme de signature inconnu.')
  const data=Buffer.from(attrs.raw);data[0]=0x31
  const key=leaf.x.publicKey,type=key.asymmetricKeyType,use=method[1]||digestName,signature=is(s[5],4,'signature').body
  let ok=false
  try{
    if(method[0]==='ed25519')ok=type==='ed25519'&&checkSignature(null,data,key,signature)
    else if(method[0]==='ec')ok=type==='ec'&&checkSignature(use,data,key,signature)
    else if(method[0]==='pss')ok=/^rsa/.test(type)&&checkSignature(digestName,data,{key,padding:constants.RSA_PKCS1_PSS_PADDING,saltLength:constants.RSA_PSS_SALTLEN_AUTO},signature)
    else ok=type==='rsa'&&key.asymmetricKeyDetails.modulusLength>=2048&&checkSignature(use,data,{key,padding:constants.RSA_PKCS1_PADDING},signature)
  }catch{}
  need(ok,'Signature du jeton incorrecte.')
  need(leaf.uses?.length===1&&leaf.uses[0]===STAMPING&&leaf.ext.get('2.5.29.37').critical,'Le certificat n’est pas réservé à l’horodatage.')
  const path=chain(leaf,certs,roots||systemRoots(),time);need(path,'L’autorité ne remonte pas à une racine reconnue, ou un certificat était hors validité.')
  return {path,result:{time:new Date(time).toISOString(),digest:stamped,hash,serial,policy,authority:name(leaf.x),root:name(path.at(-1).x),until:new Date(leaf.x.validTo).toISOString()}}
}
