// Révocation des certificats d’une autorité d’horodatage · OCSP (RFC 6960) puis liste CRL (RFC 5280).
// Les adresses viennent du certificat ; la réponse est signée, donc contrôlée ici même si elle arrive en HTTP simple.
// Trois états seulement : « valide », « revoque », « inconnu ». Sans réponse contrôlée, l’état reste « inconnu ».
import {createHash,randomBytes,X509Certificate} from 'node:crypto'
import {node,kids,whole,is,oid,int,encode,certificate,signedBy,name,bad} from './tsa.mjs'
import {fetchOnce} from './outbound.mjs'

const need=(ok,text)=>{if(!ok)bad(text)},sha1=b=>createHash('sha1').update(b).digest()
const AIA='1.3.6.1.5.5.7.1.1',OCSP='1.3.6.1.5.5.7.48.1',POINTS='2.5.29.31',SIGNER='1.3.6.1.5.5.7.3.9',NONCE='1.3.6.1.5.5.7.48.1.2',BASIC='1.3.6.1.5.5.7.48.1.1',NOCHECK='1.3.6.1.5.5.7.48.1.5',IDP='2.5.29.28',REASON='2.5.29.21'
const SKEW=5*60000,OLD=7*86400000,ADDRESSES=3
const REASONS={0:'non précisé',1:'clé compromise',2:'autorité compromise',3:'changement d’organisme',4:'remplacé',5:'fin d’activité',6:'suspendu',9:'droits retirés',10:'autorité compromise'}
// RFC 3161, § 4 : avec ces motifs, un jeton antérieur à la révocation reste valable. Sans motif ou avec un autre, non.
const KEEPS=new Set([0,3,4,5])

// Heure DER, sous ses deux formes.
export function clock(n){
  const s=n.body.toString('latin1'),m=n.tag===0x17?/^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/.exec(s):n.tag===0x18?/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(?:\.\d+)?Z$/.exec(s):null;need(m,'Date illisible.')
  const y=n.tag===0x17?+m[1]+(+m[1]<50?2000:1900):+m[1],t=Date.UTC(y,m[2]-1,m[3],m[4],m[5],m[6]);need(new Date(t).getUTCDate()===+m[3]&&new Date(t).getUTCMonth()===m[2]-1,'Date impossible.');return t
}
const extensions=box=>{const out=new Map();for(const e of kids(box)){const p=kids(is(e,0x30,'extension')),id=oid(p[0]);need(!out.has(id),'Extension répétée.');out.set(id,{critical:p[1].tag===1&&p[1].body[0]!==0,value:is(p.at(-1),4,'extension').body})}return out}
const web=n=>{const u=n.body.toString('latin1');return n.tag===0x86&&/^https?:\/\/[^\s@]{1,400}$/i.test(u)&&URL.canParse(u)?u:null}
export function addresses(c){
  const ocsp=c.ext.has(AIA)?kids(whole(c.ext.get(AIA).value)).map(a=>kids(a)).filter(([id])=>oid(id)===OCSP).map(([,at])=>web(at)).filter(Boolean):[]
  const crl=c.ext.has(POINTS)?kids(whole(c.ext.get(POINTS).value)).flatMap(p=>{const parts=kids(p);if(parts.some(k=>k.tag===0xa1||k.tag===0x81||k.tag===0xa2))return [];const at=parts.find(k=>k.tag===0xa0),full=at&&kids(at)[0];return full?.tag===0xa0?kids(full).map(web).filter(Boolean):[]}):[]
  return {ocsp:[...new Set(ocsp)].slice(0,ADDRESSES),crl:[...new Set(crl)].slice(0,ADDRESSES)}
}
// Clé publique brute : troisième partie de SubjectPublicKeyInfo, sans l’octet des bits inutilisés.
const keyBytes=c=>kids(whole(c.x.publicKey.export({type:'spki',format:'der'})))[1].body.subarray(1)
const fresh=(from,to,now)=>{need(from<=now+SKEW,'Réponse datée du futur.');need(to?to>=now-SKEW:now-from<OLD,'Réponse périmée.')}

// --- OCSP -----------------------------------------------------------------------------------------
const SHA1=encode(0x30,Buffer.from('06052b0e03021a','hex'),Buffer.from('0500','hex'))
// « int » rend toujours un nombre pair de chiffres ; un premier bit à 1 demande un octet nul devant.
const serialDer=c=>encode(2,Buffer.from((parseInt(c.serial.slice(0,2),16)&128?'00':'')+c.serial,'hex'))
export function ocspRequest(c,issuer,nonce=randomBytes(16)){
  const id=encode(0x30,SHA1,encode(4,sha1(issuer.subject)),encode(4,sha1(keyBytes(issuer))),serialDer(c))
  const ask=encode(0xa2,encode(0x30,encode(0x30,encode(6,Buffer.from('2b0601050507300102','hex')),encode(4,encode(4,nonce)))))
  return {body:encode(0x30,encode(0x30,encode(0x30,encode(0x30,id)),ask)),nonce}
}
export function readOcsp(bytes,c,issuer,{nonce,now=Date.now()}={}){
  const [status,box]=kids(is(whole(bytes),0x30,'réponse OCSP'));is(status,0x0a,'état OCSP');need(status.body.length===1&&status.body[0]===0,'Le service OCSP n’a pas répondu à la demande.')
  const [type,content]=kids(is(kids(is(box,0xa0,'réponse OCSP'))[0],0x30,'réponse OCSP'));need(oid(type)===BASIC,'Type de réponse OCSP inconnu.')
  const [data,algo,signature,joined]=kids(is(whole(is(content,4,'réponse OCSP').body),0x30,'réponse OCSP'))
  // Signature par l’autorité elle-même, ou par un certificat qu’elle a délivré pour cet usage.
  const helpers=joined?kids(kids(is(joined,0xa0,'certificats'))[0]).slice(0,5).map(k=>certificate(k.raw)):[]
  const allowed=[issuer,...helpers.filter(h=>h.uses?.includes(SIGNER)&&Date.parse(h.x.validFrom)<=now&&now<=Date.parse(h.x.validTo)&&issued(h,issuer)&&[...h.ext].every(([k,e])=>!e.critical||['2.5.29.15','2.5.29.19','2.5.29.37','2.5.29.32'].includes(k)))]
  const parts=kids(is(data,0x30,'réponse OCSP')).filter(k=>k.tag!==0xa0),who=parts[0]
  const named=h=>who.tag===0xa1?kids(who)[0].raw.equals(h.subject):who.tag===0xa2&&kids(who)[0].body.equals(sha1(keyBytes(h)))
  need(allowed.some(h=>named(h)&&signedBy(h.x.publicKey,algo,data.raw,signature)),'Signature de la réponse OCSP refusée.')
  const more=parts.find(k=>k.tag===0xa1&&k!==who),ext=more?extensions(kids(more)[0]):new Map();need([...ext].every(([k,e])=>!e.critical||k===NONCE),'Extension OCSP inconnue.')
  // Beaucoup d’autorités ne renvoient pas ce nombre ; s’il est présent, il doit être le nôtre.
  if(nonce&&ext.has(NONCE)){const v=ext.get(NONCE).value;need(v.equals(encode(4,nonce))||v.equals(nonce),'La réponse OCSP ne correspond pas à la demande.')}
  const list=kids(is(parts.slice(1).find(k=>k.tag===0x30),0x30,'réponses')),mine=list.map(r=>kids(r)).filter(([id])=>{
    const [h,n,k,s]=kids(id),use={'1.3.14.3.2.26':'sha1','2.16.840.1.101.3.4.2.1':'sha256'}[oid(kids(h)[0])],print=b=>createHash(use).update(b).digest()
    return use&&int(s)===c.serial&&n.body.equals(print(issuer.subject))&&k.body.equals(print(keyBytes(issuer)))
  })
  need(mine.length===1,'La réponse OCSP concerne un autre certificat.')
  const [,state,from,...rest]=mine[0],to=rest.find(k=>k.tag===0xa0),single=rest.find(k=>k.tag===0xa1);if(single)need([...extensions(kids(single)[0]).values()].every(e=>!e.critical),'Extension OCSP inconnue.')
  const start=clock(from),end=to?clock(kids(to)[0]):null;fresh(start,end,now)
  if(state.tag===0x80)return {state:'valide',at:start}
  if(state.tag===0xa1){const [date,why]=kids(state);return {state:'revoque',at:start,since:clock(date),reason:why?kids(why)[0].body[0]:null}}
  return {state:'inconnu',at:start}
}
const issued=(c,issuer)=>{try{return c.issuer.equals(issuer.subject)&&c.x.checkIssued(issuer.x)&&c.x.verify(issuer.x.publicKey)}catch{return false}}

// --- CRL ------------------------------------------------------------------------------------------
export function readCrl(bytes,c,issuer,{now=Date.now(),authority=false}={}){
  if(bytes.subarray(0,11).toString('latin1')==='-----BEGIN ')bytes=Buffer.from(bytes.toString('latin1').replace(/-----[A-Z0-9 ]+-----/g,'').replace(/\s/g,''),'base64')
  const [tbs,algo,signature]=kids(is(whole(bytes),0x30,'liste')),parts=kids(is(tbs,0x30,'liste'));let i=parts[0].tag===2?1:0
  need(parts[i].raw.equals(algo.raw),'Algorithmes différents dans la liste.');need(parts[i+1].raw.equals(issuer.subject),'Liste d’une autre autorité.')
  const usage=issuer.ext.get('2.5.29.15');if(usage){const bits=whole(usage.value).body;need(bits[1]&2,'Cette autorité ne peut pas signer de liste.')}
  need(signedBy(issuer.x.publicKey,algo,tbs.raw,signature),'Signature de la liste refusée.')
  const dates=parts.slice(i+2).filter(k=>k.tag===0x17||k.tag===0x18).map(clock);need(dates.length,'Liste sans date.');fresh(dates[0],dates[1]??null,now)
  const more=parts.find(k=>k.tag===0xa0),ext=more?extensions(kids(more)[0]):new Map()
  for(const [k,e] of ext)if(e.critical)need(k===IDP,'Liste partielle ou inconnue.')
  // Une liste limitée à certains certificats ou motifs ne prouve rien pour les autres.
  if(ext.has(IDP))for(const p of kids(whole(ext.get(IDP).value))){
    if(p.tag===0xa0)continue
    const on=p.body[0]!==0;need(!on||p.tag===0x81&&!authority||p.tag===0x82&&authority,'Liste partielle.')
  }
  const at=dates[0],box=parts.slice(i+2).find(k=>k.tag===0x30)
  // Lecture au fil de l’eau : une grande liste peut compter des dizaines de milliers de lignes.
  if(box)for(let p=0;p<box.body.length;){
    const e=node(box.body,p);p+=e.raw.length;const [serial,date,x]=kids(is(e,0x30,'ligne'))
    const own=x?extensions(x):null;if(own)for(const [k,v] of own)need(!v.critical||k===REASON,'Liste indirecte ou inconnue.')
    if(int(serial)!==c.serial)continue
    return {state:'revoque',at,since:clock(date),reason:own?.has(REASON)?whole(own.get(REASON).value).body[0]:null}
  }
  return {state:'valide',at}
}

// --- Contrôle d’une chaîne --------------------------------------------------------------------------
async function one(c,issuer,{get,now,authority}){
  const at=addresses(c),out={nom:name(c.x),etat:'inconnu',source:null,detail:''},faults=[]
  if(!at.ocsp.length&&!at.crl.length)return {...out,detail:'Le certificat ne donne aucune adresse de contrôle.'}
  const done=(r,source,url)=>{
    if(r.state==='inconnu'){faults.push('Le service OCSP ne connaît pas ce certificat.');return null}
    // Une autorité peut retirer de ses réponses un certificat expiré : son silence ne prouve plus rien.
    if(r.state==='valide'&&Date.parse(c.x.validTo)<now){faults.push('Certificat expiré : son absence des listes ne prouve rien.');return null}
    return {...out,etat:r.state,source:source+' · '+new URL(url).host,date:new Date(r.at).toISOString(),...(r.state==='revoque'?{depuis:new Date(r.since).toISOString(),code:r.reason,motif:r.reason===null?'non indiqué':REASONS[r.reason]||'inconnu'}:{})}
  }
  for(const url of at.ocsp)try{
    const q=ocspRequest(c,issuer),r=await get(url,{method:'POST',body:q.body,headers:{'Content-Type':'application/ocsp-request',Accept:'application/ocsp-response'},max:200000});need(r.status===200,'Le service OCSP a répondu '+r.status+'.')
    const v=done(readOcsp(r.bytes,c,issuer,{nonce:q.nonce,now}),'OCSP',url);if(v)return v
  }catch(e){faults.push('OCSP : '+said(e))}
  for(const url of at.crl)try{
    const r=await get(url,{method:'GET',headers:{Accept:'application/pkix-crl'},max:5*1024*1024});need(r.status===200,'La liste a répondu '+r.status+'.')
    const v=done(readCrl(r.bytes,c,issuer,{now,authority}),'CRL',url);if(v)return v
  }catch(e){faults.push('CRL : '+said(e))}
  return {...out,detail:[...new Set(faults)].join(' ').slice(0,400)}
}
const said=e=>e.status?e.message:'service injoignable.'
// path : du signataire à la racine, tel que contrôlé par tsa.mjs. La racine est choisie par confiance, elle n’est pas interrogée.
export async function revocation(path,{time,get=(url,o)=>fetchOnce(url,{...o,timeout:4000}),now=Date.now(),budget=10000}={}){
  let stop;const late=new Promise(ok=>{stop=setTimeout(()=>ok(null),budget)}),list=[]
  try{
    const all=await Promise.all(path.slice(0,-1).map((c,i)=>Promise.race([one(c,path[i+1],{get,now,authority:i>0}).catch(()=>null),late]).then(r=>r||{nom:name(c.x),etat:'inconnu',source:null,detail:'Contrôle trop long ou impossible.'})));list.push(...all)
  }finally{clearTimeout(stop)}
  const gone=list.filter(c=>c.etat==='revoque'),etat=gone.length?'revoque':list.length&&list.every(c=>c.etat==='valide')?'valide':'inconnu'
  // Le jeton survit seulement si chaque révocation est postérieure, avec un motif prévu par la norme.
  const garde=gone.length>0&&gone.every(c=>c.code!==null&&KEEPS.has(c.code)&&Date.parse(c.depuis)>Date.parse(time))
  return {etat,controle:new Date(now).toISOString(),certificats:list.map(({code,...c})=>c),...(gone.length?{jetonConserve:garde}:{}),...(list.length?{}:{detail:'Le signataire est lui-même la racine choisie : aucun contrôle possible.'})}
}
