// Horodatage par une autorité choisie par la direction · fichiers, vérifications, documents et journal du cabinet.
// Seule une empreinte SHA-256 sort du cabinet. Un jeton n’est gardé qu’après un contrôle complet (tsa.mjs).
import {createHash} from 'node:crypto'
import {request,tokenOf,verifyToken,examine,readRoots,name} from './tsa.mjs'
import {revocation} from './revocation.mjs'
import {post} from './outbound.mjs'
import {hookUrl} from './land-open.mjs'

function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const sha=v=>createHash('sha256').update(v).digest('hex'),DAY=86400000
const columns=['subject','label','digest','body','token','time','authority','root','serial','policy','until','created','author']
export const SUBJECTS={fichier:'Fichier',verifications:'Vérification officielle',open_seals:'Document vérifiable',journal:'Journal du cabinet'}

export function landStamps(db,{jobs,list,head,revoked=revocation,send=(url,body)=>post(url,body,{'Content-Type':'application/timestamp-query',Accept:'application/timestamp-reply'},{timeout:8000,max:200000,binary:true})}){
  db.exec(`CREATE TABLE IF NOT EXISTS open_tsa(id INTEGER PRIMARY KEY CHECK(id=1),url TEXT NOT NULL,roots TEXT NOT NULL,auto INTEGER NOT NULL,updated TEXT NOT NULL,author TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS open_stamps(id INTEGER PRIMARY KEY AUTOINCREMENT,subject TEXT NOT NULL,label TEXT NOT NULL,digest TEXT UNIQUE NOT NULL,body TEXT,token TEXT NOT NULL,time TEXT NOT NULL,authority TEXT NOT NULL,root TEXT NOT NULL,serial TEXT NOT NULL,policy TEXT NOT NULL,until TEXT NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL,revocation TEXT);`)
  // Dernier état de révocation relevé. Absent d’une sauvegarde : après une restauration, il se contrôle de nouveau.
  if(!db.prepare('PRAGMA table_info(open_stamps)').all().some(c=>c.name==='revocation'))db.exec('ALTER TABLE open_stamps ADD COLUMN revocation TEXT')
  const now=()=>new Date().toISOString(),audit=(action,id,user,kind='open_stamps')=>db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,kind,String(id),user.login)
  const settings=()=>db.prepare('SELECT * FROM open_tsa').get()
  const roots=()=>{const s=settings();return s?.roots?readRoots(s.roots):undefined}
  const state=()=>{const s=settings();return s?{host:new URL(s.url).host,url:s.url,auto:!!s.auto,roots:s.roots?readRoots(s.roots).map(c=>({name:name(c.x),print:c.print})):[],updated:s.updated,author:s.author}:null}
  const view=({token,body,...s})=>({...s,json:!!body,revocation:s.revocation?JSON.parse(s.revocation):null})
  const all=()=>db.prepare('SELECT * FROM open_stamps ORDER BY id DESC LIMIT 300').all().map(view)
  const find=id=>{const s=Number.isSafeInteger(id)&&db.prepare('SELECT * FROM open_stamps WHERE id=?').get(id);check(s,'Horodatage introuvable.',404);return s}

  async function ask(digest,s,trusted){
    const q=request(digest);let r
    try{r=await send(s.url,q.body)}catch(e){if(e.status)throw e;check(false,'Autorité injoignable : '+new URL(s.url).host+'. Réessayez plus tard.',502)}
    check(r.status===200,'L’autorité a répondu '+r.status+'.',502)
    const token=tokenOf(r.bytes),{result:v,path}=examine(token,{digest,nonce:q.nonce,roots:trusted})
    check(Math.abs(Date.parse(v.time)-Date.now())<10*60000,'L’heure de l’autorité et celle du serveur diffèrent de plus de dix minutes.')
    // Un certificat révoqué fait refuser le jeton. Un service de contrôle muet laisse l’état « inconnu », affiché tel quel.
    const state=await revoked(path,{time:v.time});check(state.etat!=='revoque','Le certificat de l’autorité est révoqué. Le jeton est refusé.')
    return {token,v,state}
  }
  // Le réglage n’est gardé que si l’autorité rend un jeton entièrement contrôlé.
  async function set(data,user){
    if(data.url===''||data.url===null){db.prepare('DELETE FROM open_tsa').run();audit('delete',1,user,'open_tsa');return {state:null}}
    const url=hookUrl(String(data.url||'')),pem=typeof data.roots==='string'?data.roots.trim():'';check(pem.length<=40000,'Certificats trop longs.');const old=settings();check(typeof data.auto==='boolean','Choix de l’automatisme requis.')
    const trusted=pem?readRoots(pem):data.roots===undefined&&old?.url===url?roots():undefined,{v,state:known}=await ask(sha('essai '+now()),{url},trusted)
    db.prepare('INSERT INTO open_tsa VALUES(1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET url=excluded.url,roots=excluded.roots,auto=excluded.auto,updated=excluded.updated,author=excluded.author').run(url,trusted?trusted.map(c=>c.x.toString()).join(''):'',data.auto?1:0,now(),user.name)
    audit('update',1,user,'open_tsa');return {state:state(),test:{...v,revocation:known}}
  }
  async function keep({subject,label,digest,body=null},user){
    const s=settings();check(s,'Choisissez d’abord une autorité d’horodatage.',409)
    const known=()=>db.prepare('SELECT * FROM open_stamps WHERE digest=?').get(digest)
    if(known())return view(known())
    check(db.prepare('SELECT count(*) AS n FROM open_stamps WHERE created>=?').get(new Date(Date.now()-DAY).toISOString()).n<300,'Limite de 300 horodatages par jour atteinte.',429)
    const {token,v,state:held}=await ask(digest,s,roots());if(known())return view(known())
    const id=Number(db.prepare('INSERT INTO open_stamps('+columns.join(',')+',revocation) VALUES('+columns.map(()=>'?').join(',')+',?)').run(subject,label,digest,body,token.toString('base64'),v.time,v.authority,v.root,v.serial,v.policy,v.until,now(),user.name,JSON.stringify(held)).lastInsertRowid)
    audit('create',id,user);return view(find(id))
  }
  function file(data,user){
    check(typeof data.digest==='string'&&/^[a-f0-9]{64}$/.test(data.digest),'Empreinte SHA-256 attendue.')
    const label=typeof data.label==='string'?data.label.trim():'';check(label&&label.length<=150,'Nom du document requis, 150 caractères au maximum.')
    return keep({subject:'fichier',label,digest:data.digest},user)
  }
  // Contenu figé d’une fiche : l’empreinte porte sur ce texte, conservé et remis avec le jeton.
  function content(subject,ref){
    if(subject==='verifications'){
      const r=list('landRows').find(x=>x.id===Number(ref)&&x.sheet==='verifications');check(r,'Vérification introuvable.',404)
      const v=r.cells,plot=v.parcelle&&list('landRows').find(x=>x.id===v.parcelle&&x.sheet==='parcelles')
      // La référence de la parcelle est jointe sans le nom du propriétaire.
      const p=plot&&Object.fromEntries(['designation','commune','lotissement','ilot','lot','titre','surface','contour'].filter(k=>plot.cells[k]!=null).map(k=>[k,plot.cells[k]]))
      return {label:'Vérification '+v.plateforme+' · '+v.objet,body:{registre:'verifications',id:r.id,fiche:v,...(p?{parcelle:p}:{})}}
    }
    if(subject==='open_seals'){const s=db.prepare('SELECT id,token,sheet,ref,face,state,file,created,author FROM open_seals WHERE id=?').get(Number(ref));check(s,'Document introuvable.',404);const face=JSON.parse(s.face);return {label:face.document+' '+face.reference,body:{registre:'documents',...s,face}}}
    const h=head();check(h,'Journal vide.',409);return {label:'Journal au '+ref.split('-').reverse().join('/'),body:{registre:'journal',jour:ref,rang:h.seq,empreinte:h.digest}}
  }
  const sorted=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(sorted):Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v
  async function record(subject,ref,user){
    check(['verifications','open_seals','journal'].includes(subject),'Type de preuve inconnu.')
    const c=content(subject,String(ref)),body=JSON.stringify(sorted(c.body));return keep({subject:subject+':'+ref,label:c.label.slice(0,150),digest:sha(body),body},user)
  }
  // Les têtes déjà datées doivent se retrouver dans la chaîne : une réécriture complète du journal se voit ici.
  function heads(holds){const all=db.prepare("SELECT subject,body,time FROM open_stamps WHERE subject LIKE 'journal:%' ORDER BY id").all();return {count:all.length,last:all.at(-1)?.time||null,missing:all.filter(s=>!holds(JSON.parse(s.body).empreinte)).map(s=>s.subject.slice(8))}}
  const robot={login:'Horodatage automatique',name:'Horodatage automatique'}
  // Inscrit les fiches nouvelles ; la file réessaie tant que l’autorité est absente.
  function queue(subject,ref){if(settings()?.auto)jobs.add('horodatage',subject+':'+ref)}
  async function follow(ref){const s=settings();if(!s?.auto)return;const i=ref.indexOf(':');try{await record(ref.slice(0,i),ref.slice(i+1),robot)}catch(e){if(e.status!==404)throw e}}
  // Une fois par jour, la tête du journal en chaîne reçoit une date extérieure au cabinet.
  function daily(){if(!settings()?.auto||!head())return;const day=now().slice(0,10);if(!db.prepare('SELECT 1 FROM open_stamps WHERE subject=?').get('journal:'+day))jobs.add('horodatage','journal:'+day)}
  async function recheck(id){const s=find(id),{result:v,path}=examine(Buffer.from(s.token,'base64'),{digest:s.digest,roots:roots()});check(!s.body||sha(s.body)===s.digest,'Le contenu conservé a changé.')
    const state=settle(s.revocation&&JSON.parse(s.revocation),await revoked(path,{time:v.time}));db.prepare('UPDATE open_stamps SET revocation=? WHERE id=?').run(JSON.stringify(state),id)
    return {...v,ok:accepted(state),revocation:state}}
  // Une révocation constatée ne disparaît pas parce que le service ne répond plus.
  const settle=(old,next)=>old?.etat==='revoque'&&next.etat==='inconnu'?old:next
  const accepted=r=>r.etat!=='revoque'||r.jetonConserve===true
  async function inspect(data){
    check(typeof data.token==='string'&&data.token.length<=280000&&/^[A-Za-z0-9+/]+={0,2}$/.test(data.token),'Jeton requis.');check(typeof data.digest==='string'&&/^[a-f0-9]{64}$/.test(data.digest),'Choisissez aussi le fichier concerné.')
    let b=Buffer.from(data.token,'base64');try{b=tokenOf(b)}catch{}
    const {result:v,path}=examine(b,{digest:data.digest,roots:roots()}),state=await revoked(path,{time:v.time});return {...v,ok:accepted(state),revocation:state}
  }
  function integrity(){
    const faults=[];let count=0,known;try{known=roots()}catch{}
    for(const s of db.prepare('SELECT * FROM open_stamps').iterate()){
      count++
      try{check(!s.body||sha(s.body)===s.digest,'contenu modifié');const v=verifyToken(Buffer.from(s.token,'base64'),{digest:s.digest,roots:known});check(v.time===s.time,'date modifiée')}
      // Une racine changée depuis n’est pas une altération.
      catch(e){if(!/racine reconnue/.test(e.message))faults.push({key:'open_stamps:'+s.id,text:'Horodatage « '+s.label+' » : '+e.message})}
    }
    return {count,faults}
  }
  // Date certifiée montrée sur la page publique d’un document.
  const ofSeal=token=>{const s=db.prepare("SELECT time,authority,revocation FROM open_stamps WHERE subject LIKE 'open_seals:%' AND json_extract(body,'$.token')=? ORDER BY id LIMIT 1").get(token);return s&&(!s.revocation||accepted(JSON.parse(s.revocation)))?{date:s.time,autorite:s.authority}:null}
  const give=id=>{const s=find(id),n=s.label.replace(/[\\/:*?"<>|\p{Cc}]/gu,'_');return {name:n+'.tst',token:s.token,...(s.body?{jsonName:n+'.json',json:s.body}:{})}}
  return {heads,state,list:all,set,file,record,queue,follow,daily,recheck,inspect,give,integrity,ofSeal}
}

const present=(db,t='open_stamps')=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)
export function attachStamps(db,data){
  if(!present(db))return
  const rows=db.prepare('SELECT '+columns.join(',')+' FROM open_stamps ORDER BY id').all();if(rows.length)data.openStamps=rows
}
export function restoreStamps(db,rows){
  if(rows===undefined||!present(db))return
  check(Array.isArray(rows)&&rows.length<=200000,'Registre des horodatages invalide.')
  const insert=db.prepare('INSERT INTO open_stamps('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+') ON CONFLICT(digest) DO NOTHING')
  for(const r of rows){
    check(r&&columns.every(k=>typeof r[k]==='string'||k==='body'&&r[k]===null)&&/^[a-f0-9]{64}$/.test(r.digest)&&(!r.body||sha(r.body)===r.digest),'Horodatage invalide.')
    // La date affichée vient du jeton, jamais de la colonne de la sauvegarde.
    let v;try{v=verifyToken(Buffer.from(r.token,'base64'),{digest:r.digest,roots:settingsRoots(db,r)})}catch{v=null}
    insert.run(...columns.map(k=>v&&k in v?v[k]:k==='authority'&&!v?r.authority.replace(/ \(à recontrôler\)$/,'')+' (à recontrôler)':r[k]))
  }
}
function settingsRoots(db){const s=db.prepare('SELECT roots FROM open_tsa').get();return s?.roots?readRoots(s.roots):undefined}
