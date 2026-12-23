// Accès des logiciels tiers : jetons courts OAuth 2.0 (RFC 6749, « client credentials »), révocation (RFC 7009),
// journal des appels et quota par clé. Les clés remises par la direction restent la seule origine des droits.
import {createHash,randomBytes} from 'node:crypto'
import {networkOf} from './access-policy.mjs'

export const TOKEN_LIFE=900,QUOTA=120
const DAY=86400000,KEEP=90,MAX=20000
const sha=v=>createHash('sha256').update(v).digest('hex')
const refuse=(status,error,text)=>{throw Object.assign(Error(text),{status,oauth:error})}

export function apiAccess(db,{agencyId}){
  db.exec(`CREATE TABLE IF NOT EXISTS open_tokens(digest TEXT PRIMARY KEY,key INTEGER NOT NULL,scope TEXT NOT NULL,writable INTEGER NOT NULL,expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS open_reads(id INTEGER PRIMARY KEY AUTOINCREMENT,key INTEGER NOT NULL,label TEXT NOT NULL,at INTEGER NOT NULL,route TEXT NOT NULL,sheet TEXT NOT NULL,lines INTEGER NOT NULL,network TEXT NOT NULL,token INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS open_reads_key ON open_reads(key,at);`)
  if(!db.prepare('PRAGMA table_info(open_keys)').all().some(c=>c.name==='short'))db.exec('ALTER TABLE open_keys ADD COLUMN short INTEGER NOT NULL DEFAULT 0')
  const keyOf=secret=>db.prepare('SELECT * FROM open_keys WHERE digest=? AND expires>?').get(sha(String(secret)),Date.now())
  const clientId=id=>'lpa-'+agencyId+'-'+id

  // --- Jetons ------------------------------------------------------------------------------------
  function issue({grant,id,secret,scope}){
    if(grant!=='client_credentials')refuse(400,'unsupported_grant_type','Seul « client_credentials » est accepté.')
    const k=keyOf(secret)
    if(!k||id!==clientId(k.id))refuse(401,'invalid_client','Identifiant ou secret incorrect, expiré ou révoqué.')
    const mine=JSON.parse(k.scope),asked=String(scope||'').split(' ').filter(Boolean),sheets=asked.filter(s=>s!=='write')
    // Un jeton peut demander moins que la clé, jamais davantage.
    if(sheets.some(s=>!mine.includes(s))||asked.includes('write')&&!k.writable)refuse(400,'invalid_scope','Périmètre supérieur à celui de la clé.')
    const kept=sheets.length?[...new Set(sheets)]:mine,writable=asked.length?asked.includes('write'):!!k.writable
    const token='lpt_'+agencyId+'_'+randomBytes(24).toString('hex'),expires=Math.min(Date.now()+TOKEN_LIFE*1000,k.expires)
    db.prepare('DELETE FROM open_tokens WHERE expires<=?').run(Date.now())
    // Un client en boucle garde ses vingt derniers jetons seulement.
    db.prepare('DELETE FROM open_tokens WHERE key=? AND digest NOT IN (SELECT digest FROM open_tokens WHERE key=? ORDER BY expires DESC LIMIT 19)').run(k.id,k.id)
    db.prepare('INSERT INTO open_tokens VALUES(?,?,?,?,?)').run(sha(token),k.id,JSON.stringify(kept),writable?1:0,expires)
    note(k,{route:'jeton',lines:0})
    return {access_token:token,token_type:'Bearer',expires_in:Math.floor((expires-Date.now())/1000),scope:[...kept,...(writable?['write']:[])].join(' ')}
  }
  function revoke({id,secret,token}){
    const k=keyOf(secret);if(!k||id!==clientId(k.id))refuse(401,'invalid_client','Identifiant ou secret incorrect, expiré ou révoqué.')
    db.prepare('DELETE FROM open_tokens WHERE digest=? AND key=?').run(sha(String(token)),k.id);return {}
  }
  // Renvoie la clé, réduite au périmètre du jeton présenté. La clé est relue : révoquée, tous ses jetons cessent.
  function access(secret){
    const text=String(secret)
    if(!text.startsWith('lpt_')){
      const k=keyOf(text);if(!k)refuse(401,'invalid_token','Clé inconnue, expirée ou révoquée.')
      if(k.short)refuse(401,'invalid_token','Cette clé sert seulement à obtenir un jeton court : appelez /api/v1/oauth/token.')
      return {...k,scope:JSON.parse(k.scope)}
    }
    const t=db.prepare('SELECT * FROM open_tokens WHERE digest=? AND expires>?').get(sha(text),Date.now()),k=t&&db.prepare('SELECT * FROM open_keys WHERE id=? AND expires>?').get(t.key,Date.now())
    if(!k)refuse(401,'invalid_token','Jeton inconnu, expiré ou révoqué.')
    const mine=JSON.parse(k.scope)
    return {...k,scope:JSON.parse(t.scope).filter(s=>mine.includes(s)),writable:k.writable&&t.writable?1:0,viaToken:true}
  }

  // --- Journal et quota -----------------------------------------------------------------------------
  function note(k,{route,sheet='',lines=0,ip=''}){
    db.prepare('INSERT INTO open_reads(key,label,at,route,sheet,lines,network,token) VALUES(?,?,?,?,?,?,?,?)').run(k.id,k.label,Date.now(),route,String(sheet).slice(0,60),lines,ip?networkOf(ip):'',k.viaToken?1:0)
    db.prepare('DELETE FROM open_reads WHERE at<? OR id<=(SELECT max(id) FROM open_reads)-?').run(Date.now()-KEEP*DAY,MAX)
  }
  // Le journal est dans la base de l’agence : le quota vaut donc pour tous les serveurs qui la partagent.
  const used=k=>db.prepare("SELECT count(*) AS n FROM open_reads WHERE key=? AND at>? AND route<>'jeton'").get(k.id,Date.now()-60000).n
  function history(id){
    const since=Date.now()-30*DAY
    return {calls:db.prepare('SELECT at,route,sheet,lines,network,token FROM open_reads WHERE key=? ORDER BY id DESC LIMIT 200').all(id),
      totals:db.prepare("SELECT sheet,count(*) AS calls,sum(lines) AS lines FROM open_reads WHERE key=? AND at>? AND sheet<>'' GROUP BY sheet ORDER BY lines DESC").all(id,since)}
  }
  const drop=id=>db.prepare('DELETE FROM open_tokens WHERE key=?').run(id)
  return {issue,revoke,access,note,used,history,drop,clientId}
}
// Corps d’une demande de jeton : formulaire de la RFC, ou JSON. Identifiants dans l’en-tête Basic ou dans le corps, pas les deux.
export function readClient(headers,text){
  let body
  // Certains hébergeurs ont déjà lu le formulaire et le transmettent en JSON.
  if(/^application\/x-www-form-urlencoded(?:;|$)/i.test(headers['content-type']||'')&&!text.startsWith('{')){
    const p=new URLSearchParams(text),keys=[...p.keys()];if(new Set(keys).size!==keys.length)refuse(400,'invalid_request','Paramètre répété.')
    body=Object.fromEntries(p)
  }else{try{body=JSON.parse(text)}catch{}if(!body||typeof body!=='object'||Array.isArray(body))refuse(400,'invalid_request','Formulaire ou JSON requis.')}
  const basic=/^Basic ([A-Za-z0-9+/=]{1,600})$/i.exec(headers.authorization||'')
  let id=body.client_id,secret=body.client_secret
  if(basic){
    if(secret!==undefined)refuse(400,'invalid_request','Une seule méthode d’identification par demande.')
    const s=Buffer.from(basic[1],'base64').toString(),i=s.indexOf(':');try{id=decodeURIComponent(s.slice(0,i));secret=decodeURIComponent(s.slice(i+1))}catch{refuse(400,'invalid_request','Identifiants illisibles.')}
  }
  const agency=/^lpa_(\d{1,15})_[a-f0-9]{48}$/.exec(String(secret))
  if(!agency)refuse(401,'invalid_client','Identifiant ou secret incorrect, expiré ou révoqué.')
  return {agencyId:Number(agency[1]),id:String(id),secret:String(secret),grant:body.grant_type,scope:body.scope,token:body.token}
}
