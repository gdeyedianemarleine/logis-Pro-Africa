// Preuve d’antériorité · protocole ouvert OpenTimestamps (opentimestamps.org), format .ots standard.
// Le document ne quitte jamais l’appareil. Les calendriers publics reçoivent SHA-256(empreinte + aléa), jamais l’empreinte elle-même.
// « Ancré » n’est écrit qu’après contrôle de la racine de Merkle dans un en-tête de bloc Bitcoin dont la preuve de travail est vérifiée.
import {createHash,randomBytes} from 'node:crypto'

const MAGIC=Buffer.from('004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294','hex')
const PENDING='83dfe30d2ef90c8e',BITCOIN='0588960d73d71901',DEEP=256,MAX=100000
export const POOLS=['https://a.pool.opentimestamps.org','https://b.pool.opentimestamps.org','https://a.pool.eternitywall.com','https://ots.btc.catallaxy.com']
export const CALENDARS=['https://alice.btc.calendar.opentimestamps.org','https://bob.btc.calendar.opentimestamps.org','https://finney.calendar.eternitywall.com','https://btc.calendar.catallaxy.com']
export const EXPLORERS=['https://blockstream.info/api','https://mempool.space/api']
const HASHES={2:['sha1',20],3:['ripemd160',20],8:['sha256',32]}
const hash=(name,v)=>createHash(name).update(v).digest(),sha=v=>hash('sha256',v)
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const bad=()=>check(false,'Fichier .ots illisible ou incomplet.')

// --- Format binaire -------------------------------------------------------------------------------
function reader(bytes){
  let at=0
  const take=n=>{if(at+n>bytes.length)bad();return bytes.subarray(at,at+=n)}
  const uint=()=>{let v=0,k=1;for(let i=0;i<7;i++){const b=take(1)[0];v+=(b&127)*k;if(b<128)return v;k*=128}return bad()}
  return {take,uint,byte:()=>take(1)[0],bytes:(max,min=0)=>{const n=uint();if(n>max||n<min)bad();return take(n)},left:()=>bytes.length-at}
}
const uint=v=>{const out=[];do{const b=v%128;v=Math.floor(v/128);out.push(v?b|128:b)}while(v);return Buffer.from(out)}
const bytes=b=>Buffer.concat([uint(b.length),b])
// Une étape = un message, ses attestations et les opérations qui en partent.
const node=msg=>({msg,marks:[],ops:[]})
function run(tag,arg,msg){
  if(tag===0xf0)return Buffer.concat([msg,arg])
  if(tag===0xf1)return Buffer.concat([arg,msg])
  if(tag===0xf2)return Buffer.from(msg).reverse()
  if(tag===0xf3)return Buffer.from(msg.toString('hex'))
  // Keccak-256 (0x67) appartient à la norme mais Node ne le fournit pas : cette branche est refusée, pas ignorée.
  check(HASHES[tag],'Opération .ots non prise en charge.')
  return hash(HASHES[tag][0],msg)
}
function readNode(r,msg,deep=DEEP){
  if(!deep)bad()
  const n=node(msg)
  const one=tag=>{
    if(tag===0){
      const kind=r.take(8).toString('hex'),body=Buffer.from(r.bytes(8192)),p=reader(body)
      if(kind===PENDING){const uri=p.bytes(1000).toString('latin1');if(p.left()||!/^[A-Za-z0-9\-._/:]*$/.test(uri))bad();n.marks.push({kind,body,uri})}
      else if(kind===BITCOIN){const height=p.uint();if(p.left()||height>4294967295)bad();n.marks.push({kind,body,height})}
      else n.marks.push({kind,body})
      return
    }
    const arg=tag===0xf0||tag===0xf1?Buffer.from(r.bytes(4096,1)):null,next=run(tag,arg,msg)
    if(!next.length||next.length>4096)bad()
    if(n.ops.some(o=>o.tag===tag&&(!arg||o.arg.equals(arg))))bad()
    n.ops.push({tag,arg,next:readNode(r,next,deep-1)})
  }
  let tag=r.byte()
  while(tag===0xff){one(r.byte());tag=r.byte()}
  one(tag)
  return n
}
// Même ordre que la bibliothèque de référence : un fichier relu puis réécrit est identique, octet pour octet.
function order(a,b){
  if(a.kind===b.kind&&a.uri!==undefined)return a.uri<b.uri?-1:1
  if(a.kind===b.kind&&a.height!==undefined)return a.height-b.height
  return Buffer.compare(Buffer.from(a.kind,'hex'),Buffer.from(b.kind,'hex'))||Buffer.compare(a.body,b.body)
}
function writeNode(n){
  const marks=[...n.marks].sort(order).map(m=>Buffer.concat([Buffer.from([0]),Buffer.from(m.kind,'hex'),bytes(m.body)]))
  const ops=[...n.ops].sort((a,b)=>a.tag-b.tag||Buffer.compare(a.arg||Buffer.alloc(0),b.arg||Buffer.alloc(0))).map(o=>Buffer.concat([Buffer.from([o.tag]),...(o.arg?[bytes(o.arg)]:[]),writeNode(o.next)]))
  const all=[...marks,...ops];if(!all.length)bad()
  return Buffer.concat(all.flatMap((b,i)=>i<all.length-1?[Buffer.from([0xff]),b]:[b]))
}
export function parse(data){
  check(data.length<=MAX,'Fichier .ots trop volumineux.',413)
  const r=reader(data);check(data.length>MAGIC.length&&r.take(MAGIC.length).equals(MAGIC),'Ce fichier n’est pas une preuve OpenTimestamps.')
  check(r.uint()===1,'Version de preuve non prise en charge.')
  const tag=r.byte();check(HASHES[tag],'Empreinte de fichier non prise en charge.')
  const root=readNode(r,Buffer.from(r.take(HASHES[tag][1])));if(r.left())bad()
  return {tag,algorithm:HASHES[tag][0],digest:root.msg.toString('hex'),root}
}
export const serialize=f=>Buffer.concat([MAGIC,Buffer.from([1,f.tag]),f.root.msg,writeNode(f.root)])
export function marks(n,out=[]){for(const m of n.marks)out.push({...m,msg:n.msg,node:n});for(const o of n.ops)marks(o.next,out);return out}
function merge(a,b){
  if(!a.msg.equals(b.msg))bad()
  for(const m of b.marks)if(!a.marks.some(x=>x.kind===m.kind&&x.body.equals(m.body)))a.marks.push(m)
  for(const o of b.ops){const own=a.ops.find(x=>x.tag===o.tag&&(!o.arg||x.arg.equals(o.arg)));if(own)merge(own.next,o.next);else a.ops.push(o)}
  return a
}
function fragment(data,msg){const r=reader(data),n=readNode(r,msg);if(r.left())bad();return n}

// --- Réseau · hôtes fixes, HTTPS, dix secondes et 100 Ko au plus, aucune redirection --------------------
async function call(url,options={}){
  const res=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000),headers:{Accept:'application/vnd.opentimestamps.v1','User-Agent':'OpenTimestamps-client',...options.headers}})
  if(res.status===404){await res.body?.cancel();return null}
  if(!res.ok)throw Error('réponse '+res.status)
  const parts=[];let size=0
  for await(const c of res.body){size+=c.length;if(size>MAX)throw Error('réponse trop longue');parts.push(c)}
  return Buffer.concat(parts)
}
const host=u=>new URL(u).host
const why=e=>e.name==='TimeoutError'?'délai dépassé':e.cause?.code||e.message?.slice(0,60)||'injoignable'

export async function stamp(digest,{fetcher=call,nonce=randomBytes(16)}={}){
  check(/^[a-f0-9]{64}$/.test(digest),'Empreinte SHA-256 attendue.')
  const root=node(Buffer.from(digest,'hex')),mixed=node(Buffer.concat([root.msg,nonce])),sent=node(sha(mixed.msg))
  root.ops.push({tag:0xf0,arg:nonce,next:mixed});mixed.ops.push({tag:8,arg:null,next:sent})
  const answers=await Promise.all(POOLS.map(async u=>{
    try{const data=await fetcher(u+'/digest',{method:'POST',body:sent.msg,headers:{'Content-Type':'application/x-www-form-urlencoded'}});if(!data)throw Error('réponse vide');return {host:host(u),part:fragment(data,sent.msg)}}
    catch(e){return {host:host(u),error:why(e)}}
  }))
  const good=answers.filter(a=>a.part)
  check(good.length,'Aucun calendrier public n’a répondu : '+answers.map(a=>a.host+' ('+a.error+')').join(', ')+'. Rien n’est enregistré.',502)
  for(const a of good)merge(sent,a.part)
  return {ots:serialize({tag:8,root}),accepted:good.map(a=>a.host),refused:answers.filter(a=>a.error).map(({host,error})=>({host,error}))}
}
// Demande aux calendriers la suite des preuves en attente. Une adresse hors liste n’est jamais appelée.
export async function upgrade(data,{fetcher=call}={}){
  const file=parse(data),waiting=marks(file.root).filter(m=>m.uri!==undefined),notes=[]
  if(marks(file.root).some(m=>m.height!==undefined))return {ots:data,changed:false,notes}
  await Promise.all(waiting.slice(0,12).map(async m=>{
    const base=m.uri.replace(/\/+$/,'')
    if(!CALENDARS.includes(base)){notes.push({host:m.uri.slice(0,80),state:'calendrier inconnu, non contacté'});return}
    try{
      const more=await fetcher(base+'/timestamp/'+m.msg.toString('hex'))
      if(!more){notes.push({host:host(base),state:'pas encore inscrit dans un bloc'});return}
      merge(m.node,fragment(more,m.msg));notes.push({host:host(base),state:'preuve complétée'})
    }catch(e){notes.push({host:host(base),state:'injoignable ('+why(e)+')',failed:true})}
  }))
  const next=serialize(file)
  return {ots:next,changed:!next.equals(data),notes}
}

// --- Bitcoin ------------------------------------------------------------------------------------------
// Cible publiée dans l’en-tête. La difficulté minimale exigée rend un faux en-tête hors de portée après 2014.
export function readHeader(raw,height){
  check(raw.length===80,'En-tête de bloc invalide.')
  const id=sha(sha(raw)),bits=raw.readUInt32LE(72),size=bits>>>24,part=bits&0x7fffff
  check(!(bits&0x800000)&&size>=3&&size<=32,'En-tête de bloc invalide.')
  const target=BigInt(part)<<BigInt(8*(size-3)),value=BigInt('0x'+Buffer.from(id).reverse().toString('hex'))
  check(value<=target&&target<1n<<(height>=300000?192n:224n),'Preuve de travail du bloc invalide.')
  return {hash:Buffer.from(id).reverse().toString('hex'),root:Buffer.from(raw.subarray(36,68)),time:raw.readUInt32LE(68)}
}
async function block(height,fetcher){
  const found=await Promise.all(EXPLORERS.map(async u=>{
    try{
      const name=(await fetcher(u+'/block-height/'+height))?.toString().trim();if(!/^[a-f0-9]{64}$/.test(name||''))throw Error('bloc inconnu')
      const h=readHeader(Buffer.from((await fetcher(u+'/block/'+name+'/header'))?.toString().trim()||'','hex'),height)
      if(h.hash!==name)throw Error('en-tête différent du bloc')
      return {...h,source:host(u)}
    }catch(e){return {source:host(u),error:why(e)}}
  })),good=found.filter(h=>h.hash)
  return {error:!good.length?'Vérification impossible : '+found.map(f=>f.source+' ('+f.error+')').join(', ')+'.':good.some(h=>h.hash!==good[0].hash)?'Les sources Bitcoin ne donnent pas le même bloc.':'',header:good[0],sources:good.map(h=>h.source)}
}
// État honnête d’une preuve : « ancré » exige un en-tête concordant, sinon « à vérifier », « en attente » ou « invalide ».
export async function verify(data,digest,{fetcher=call}={}){
  const file=parse(data),all=marks(file.root),out={digest:file.digest,algorithm:file.algorithm,calendars:all.filter(m=>m.uri!==undefined).map(m=>m.uri)}
  if(digest&&digest!==file.digest)return {...out,state:'different',detail:'Cette preuve concerne un autre fichier.'}
  const anchors=all.filter(m=>m.height!==undefined).sort((a,b)=>a.height-b.height).slice(0,4)
  if(!anchors.length)return {...out,state:out.calendars.length?'attente':'inconnu',detail:out.calendars.length?'Aucune attestation Bitcoin pour le moment.':'Attestation d’un type non vérifiable ici.'}
  let last=''
  for(const m of anchors){
    const {error,header,sources}=await block(m.height,fetcher)
    if(error){last=error;continue}
    if(m.msg.length===32&&header.root.equals(m.msg))return {...out,state:'ancre',height:m.height,hash:header.hash,time:new Date(header.time*1000).toISOString(),sources}
    return {...out,state:'invalide',height:m.height,detail:'La preuve ne correspond pas au bloc '+m.height+'.'}
  }
  return {...out,state:'averifier',height:anchors[0].height,detail:last}
}
