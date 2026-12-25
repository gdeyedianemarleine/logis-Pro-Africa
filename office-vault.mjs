// Coffre du cabinet · actes authentiques, pièces maîtresses, certificats et clés d’accès aux services.
// Chaque contenu est chiffré en AES-256-GCM avant d’entrer dans la base. Ce n’est pas un module matériel (HSM) :
// la clé maîtresse est celle du serveur (VAULT_KEY, ou un fichier séparé de la base sur un poste).
// Un élément « de bout en bout » arrive déjà chiffré par le navigateur (public/land-e2e.js) : le serveur ne reçoit ni la phrase,
// ni le contenu, ni le nom du fichier. L’empreinte gardée est celle du contenu chiffré : le contrôle se fait sans la phrase.
import {X509Certificate,createHash} from 'node:crypto'

function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const sha=v=>createHash('sha256').update(v).digest('hex'),MAX=2.9*1024*1024
export const KINDS={acte:'Acte ou pièce maîtresse',certificat:'Certificat numérique',cle:'Clé ou mot de passe de service'}
const TYPES=[[/\.pdf$/i,b=>b.subarray(0,5).toString()==='%PDF-','application/pdf'],[/\.jpe?g$/i,b=>b[0]===0xff&&b[1]===0xd8,'image/jpeg'],[/\.png$/i,b=>b.length>8&&b.readUInt32BE(0)===0x89504e47,'image/png'],[/\.(p7m|p7s|asice|xml)$/i,()=>true,'application/octet-stream']]
const CERT=/\.(pem|crt|cer|der|p12|pfx)$/i
const columns=['kind','label','note','name','mime','size','sha','sealed','subject','issuer','expires','created','author','e2e']

// Seuls ces réglages sont acceptés : ils sont publics et servent à rouvrir l’élément.
function envelope(e){
  const b64=(v,n)=>typeof v==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(v)&&Buffer.from(v,'base64').length===n&&Buffer.from(v,'base64').toString('base64')===v
  check(e&&typeof e==='object'&&e.v===1&&e.alg==='AES-256-GCM'&&e.kdf==='PBKDF2'&&e.hash==='SHA-256'&&Number.isInteger(e.rounds)&&e.rounds>=600000&&e.rounds<=5000000&&b64(e.salt,16)&&b64(e.iv,12),'Réglages de chiffrement refusés.')
  return JSON.stringify({v:1,alg:e.alg,kdf:e.kdf,hash:e.hash,rounds:e.rounds,salt:e.salt,iv:e.iv})
}

export function officeVault(db,{secrets,guard}){
  db.exec(`CREATE TABLE IF NOT EXISTS office_vault(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,label TEXT NOT NULL,note TEXT NOT NULL,name TEXT,mime TEXT,size INTEGER NOT NULL,sha TEXT NOT NULL,sealed TEXT NOT NULL,subject TEXT,issuer TEXT,expires TEXT,created TEXT NOT NULL,author TEXT NOT NULL,e2e TEXT)`)
  // Les coffres d’avant le chiffrement de bout en bout reçoivent la colonne ; leurs éléments ne changent pas.
  if(!db.prepare('PRAGMA table_info(office_vault)').all().some(c=>c.name==='e2e'))db.exec('ALTER TABLE office_vault ADD COLUMN e2e TEXT')
  const now=()=>new Date().toISOString(),audit=(action,id,user)=>db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,'office_vault',String(id),user.login)
  const find=id=>{const r=Number.isSafeInteger(id)&&db.prepare('SELECT * FROM office_vault WHERE id=?').get(id);check(r,'Élément introuvable.',404);return r}
  // La liste ne contient jamais le contenu, même chiffré.
  const list=()=>({kinds:KINDS,max:MAX,items:db.prepare('SELECT id,kind,label,note,name,mime,size,sha,subject,issuer,expires,created,author,e2e IS NOT NULL AS e2e FROM office_vault ORDER BY kind,label').all().map(r=>({...r,e2e:!!r.e2e,days:r.expires?Math.ceil((Date.parse(r.expires)-Date.now())/86400000):null}))})
  function add(data,user){
    check(typeof data.kind==='string'&&Object.hasOwn(KINDS,data.kind),'Choisissez le type d’élément.')
    const label=String(data.label||'').trim(),note=String(data.note||'').trim();check(label&&label.length<=150,'Nom requis, 150 caractères au maximum.');check(note.length<=500,'Note trop longue.')
    check(db.prepare('SELECT count(*) AS n FROM office_vault').get().n<500,'Limite de 500 éléments atteinte.',409)
    let bytes,name=null,mime=null,cert={},expires=null,e2e=null
    if(data.expires){check(/^\d{4}-\d\d-\d\d$/.test(data.expires)&&!Number.isNaN(Date.parse(data.expires)),'Date d’expiration invalide.');expires=data.expires}
    if(data.e2e!==undefined){
      // Rien de clair n’est accepté ici, même par erreur de l’appelant.
      check(data.name===undefined&&data.secret===undefined&&data.mime===undefined,'Un élément chiffré de bout en bout s’envoie sans son nom ni son contenu.')
      e2e=envelope(data.e2e);check(typeof data.file==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(data.file),'Contenu chiffré requis.');bytes=Buffer.from(data.file,'base64');check(bytes.length>=21,'Contenu chiffré requis.');check(bytes.length<=MAX+4096,'Fichier trop lourd : 2,9 Mo au maximum.',413)
    }else if(data.kind==='cle'){check(typeof data.secret==='string'&&data.secret.length>=4&&data.secret.length<=8000,'Valeur secrète requise.');bytes=Buffer.from(data.secret)}
    else{
      name=String(data.name||'').trim();check(name&&name.length<=160&&!/[\\/:*?"<>|\p{Cc}\p{Cf}]/u.test(name)&&!name.startsWith('.'),'Nom de fichier invalide.')
      check(typeof data.file==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(data.file),'Fichier requis.');bytes=Buffer.from(data.file,'base64');check(bytes.length&&bytes.length<=MAX,'Fichier trop lourd : 2,9 Mo au maximum.',413)
      if(data.kind==='certificat'){
        check(CERT.test(name),'Formats acceptés : PEM, CRT, CER, DER, P12 ou PFX.');mime='application/octet-stream'
        // Un .p12 est protégé par son propre mot de passe : il est gardé tel quel, sans être lu.
        if(!/\.(p12|pfx)$/i.test(name)){let x;try{x=new X509Certificate(bytes)}catch{check(false,'Certificat illisible.')}cert={subject:x.subject.replaceAll('\n',', ').slice(0,300),issuer:x.issuer.replaceAll('\n',', ').slice(0,300)};expires=new Date(x.validTo).toISOString().slice(0,10)}
      }else{const t=TYPES.find(([e,ok])=>e.test(name)&&ok(bytes));check(t,'Formats acceptés : PDF, JPEG, PNG, P7M, P7S, ASiC-E ou XML signé.');mime=t[2]}
    }
    const id=Number(db.prepare('INSERT INTO office_vault('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+')').run(data.kind,label,note,name,mime,bytes.length,sha(bytes),secrets.seal('coffre',bytes.toString('base64')),cert.subject??null,cert.issuer??null,expires,now(),user.name,e2e).lastInsertRowid)
    audit('create',id,user);return {id}
  }
  const content=r=>{const b=Buffer.from(secrets.open('coffre',r.sealed),'base64');check(sha(b)===r.sha,'Élément altéré. Ouverture bloquée.',409);return b}
  function open(id,user){const r=find(id),b=content(r);audit('read',id,user);if(r.e2e)return {e2e:JSON.parse(r.e2e),file:b.toString('base64')}
    return r.kind==='cle'?{secret:b.toString('utf8')}:{name:r.name,mime:r.mime,file:b.toString('base64')}}
  // La suppression suit la règle des deux personnes, si la direction l’a choisie.
  function remove(id,user){find(id);guard()?.guardDelete('officeVault',id);db.prepare('DELETE FROM office_vault WHERE id=?').run(id);audit('delete',id,user);return {ok:true}}
  function integrity(){const faults=[];let count=0;for(const r of db.prepare('SELECT * FROM office_vault').iterate()){count++;try{content(r)}catch(e){faults.push({key:'office_vault:'+r.id,text:'Coffre du cabinet, « '+r.label+' » : '+(e.status===503?'clé de chiffrement différente':'contenu altéré')})}}return {count,faults}}
  // Échéances à trente jours, pour l’alerte de la direction.
  const expiring=()=>db.prepare('SELECT id,label,expires FROM office_vault WHERE expires IS NOT NULL AND expires<=?').all(new Date(Date.now()+30*86400000).toISOString().slice(0,10))
  return {list,add,open,remove,integrity,expiring,has:id=>!!db.prepare('SELECT 1 FROM office_vault WHERE id=?').get(id)}
}
const present=db=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='office_vault'").get()
// La sauvegarde garde le contenu chiffré : il ne se rouvre qu’avec la même clé de serveur.
export function attachVault(db,data){if(!present(db))return;const rows=db.prepare('SELECT '+columns.join(',')+' FROM office_vault ORDER BY id').all();if(rows.length)data.officeVault=rows}
export function restoreVault(db,rows){
  if(rows===undefined||!present(db))return
  check(Array.isArray(rows)&&rows.length<=500,'Coffre du cabinet invalide.')
  const known=db.prepare('SELECT 1 FROM office_vault WHERE sha=? AND label=? AND created=?'),insert=db.prepare('INSERT INTO office_vault('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+')')
  for(const r of rows){
    check(r&&Object.hasOwn(KINDS,r.kind)&&typeof r.label==='string'&&typeof r.note==='string'&&/^[a-f0-9]{64}$/.test(r.sha)&&typeof r.sealed==='string'&&/^[A-Za-z0-9+/=]+$/.test(r.sealed)&&Number.isSafeInteger(r.size)&&typeof r.author==='string'&&Number.isFinite(Date.parse(r.created)),'Coffre du cabinet invalide.')
    if(r.e2e!==undefined&&r.e2e!==null){let e;try{e=JSON.parse(r.e2e)}catch{}envelope(e);check(!r.name&&!r.mime,'Coffre du cabinet invalide.')}
    if(!known.get(r.sha,r.label,r.created))insert.run(...columns.map(k=>r[k]??null))
  }
}
