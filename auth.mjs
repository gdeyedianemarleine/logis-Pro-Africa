import {platformStore} from './platform-store.mjs'
import {publicNames} from './public-names.mjs'
import {accessPolicy} from './access-policy.mjs'
import {planModules} from './plan-modules.mjs'
import { DatabaseSync } from 'node:sqlite'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { createHmac, createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual, scrypt } from 'node:crypto'
import { promisify } from 'node:util'
import { BlockList, isIP } from 'node:net'
import {staging} from './stage.mjs'

const derive=promisify(scrypt)
const day=ms=>new Date(ms).toISOString().slice(0,10)
const lifetime=8*60*60
const digest=value=>createHash('sha256').update(value).digest('hex')
const random=n=>randomBytes(n).toString('base64url')
const same=(a,b)=>timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'))
// Un compte ne peut que restreindre son rôle. Le Super Admin reste protégé.
const restrictionLabels = Object.freeze({
  readOnly:'Lecture seule pour les opérations métier',
  payments:'Encaissement des loyers et ventilation des arriérés',
  deposits:'Dépôts de garantie, décomptes et restitutions',
  expenses:'Saisie et modification des dépenses',
  reconciliations:'Rapprochements bancaires',
  payouts:'Reversements aux propriétaires',
  cashboxes:'Ouverture et clôture de caisse',
  lots:'Réservations, ventes et modifications de lots',
  delete:'Suppression des fiches et anonymisation',
  scanner:'Scanner, images des pièces d’identité et pièces jointes des biens',
  exports:'Exports de données, y compris les sauvegardes',
  backup:'Administration des sauvegardes et des imports'
})
function encodeRestrictions(values) {
  check(Array.isArray(values) && values.every(key=>typeof key==='string' && Object.hasOwn(restrictionLabels,key)),
    'Restriction de compte inconnue.')
  return JSON.stringify(Object.keys(restrictionLabels).filter(key=>values.includes(key)))
}
const publicUser=u=>u ? {id:u.id,name:u.name,login:u.login,role:u.role,restrictions:JSON.parse(u.restrictions||'[]'),agencyId:u.agencyId,active:!!u.active,mustChangePassword:!!u.mustChangePassword} : null
const publicAgency=a=>a ? {id:a.id,name:a.name,active:!!a.active} : null
const deny='Accès refusé. Vérifiez vos identifiants et, si activée, la double authentification. Utilisez un code temporaire neuf.'
function check(ok,message,status=422) {
  if (!ok) throw Object.assign(Error(message),{status})
}
function name(value) {
  check(typeof value==='string' && value.trim() && value.trim().length<=150,'Nom requis, limité à 150 caractères.')
  return value.trim()
}
function login(value) {
  check(typeof value==='string' && /^[a-zA-Z0-9_.@+-]{3,100}$/.test(value.trim()),'Identifiant invalide. Utilisez 3 à 100 lettres non accentuées, chiffres ou caractères ._@+-.')
  return value.trim().toLowerCase()
}
function role(value) {
  check(['superadmin','manager','agent','viewer','comptable','caisse','juriste','foncier','inspecteur'].includes(value),'Rôle non autorisé.')
  return value
}
function bool(value) {
  check(typeof value==='boolean','Valeur booléenne attendue.')
  return Number(value)
}
function keys(data,allowed) {
  check(Object.keys(data).length && Object.keys(data).every(k=>allowed.includes(k)),'Champ manquant ou modification interdite.')
}
function codeHash(code) {
  check(typeof code==='string' && code.trim().length>=8 && code.trim().length<=256,'ADMIN_CODE requis, entre 8 et 256 caractères.')
  return digest(code.trim())
}
async function hashPassword(password,salt=random(16)) {
  check(typeof password==='string' && password.trim().length>=12 && password.length<=256,'Mot de passe requis, entre 12 et 256 caractères.')
  const key=await derive(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024})
  return {salt,hash:key.toString('hex')}
}

export async function createAuth({path,production,agencyName,cloud=false}) {
  const db=new DatabaseSync(path)
  db.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=${cloud ? 'DELETE' : 'WAL'};
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS agencies(id INTEGER PRIMARY KEY,name TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS used_codes(hash TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY,agencyId INTEGER NOT NULL REFERENCES agencies(id),
      login TEXT NOT NULL UNIQUE,name TEXT NOT NULL,role TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1, salt TEXT NOT NULL, hash TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL REFERENCES used_codes(hash), version INTEGER DEFAULT 1 NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS sole_admin ON users(role) WHERE role='superadmin';
    CREATE TABLE IF NOT EXISTS sessions(
      token TEXT PRIMARY KEY,userId INTEGER NOT NULL REFERENCES users(id),expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(userId);
    CREATE TABLE IF NOT EXISTS limits(bucket TEXT PRIMARY KEY,attempts INTEGER NOT NULL,until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY,date TEXT NOT NULL,actor TEXT,action TEXT,target TEXT);
  `)
  if (!db.prepare("PRAGMA table_info(users)").all().some(c => c.name === 'mustChangePassword')) {
    db.exec('ALTER TABLE users ADD COLUMN mustChangePassword INTEGER NOT NULL DEFAULT 0')
  }
  if (!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='restrictions')) {
    db.exec("ALTER TABLE users ADD COLUMN restrictions TEXT NOT NULL DEFAULT '[]'")
  }
  function write(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result=fn()
      db.exec('COMMIT')
      return result
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  const log=(actor,action,target)=>db.prepare('INSERT INTO events(date,actor,action,target) VALUES(?,?,?,?)')
    .run(new Date().toISOString(),actor,action,target)
  const mode=production ? 2 : 1
  const currentMode=()=>db.prepare('PRAGMA application_id').get().application_id
  if (!currentMode()) {
    if(production){
      check(process.env.ADMIN_PASSWORD!=='ImmoVia!2026' && process.env.ADMIN_CODE!=='IMMO-DEMO-2026','Remplacez les secrets de démonstration.')
      check(process.env.ADMIN_PASSWORD!==process.env.ADMIN_CODE?.trim(),'Les deux secrets doivent être distincts.')
    }
    const admin=production ? login(process.env.ADMIN_LOGIN) : 'admin'
    const code=codeHash(production ? process.env.ADMIN_CODE : 'IMMO-DEMO-2026')
    const {salt,hash}=await hashPassword(production ? process.env.ADMIN_PASSWORD : 'ImmoVia!2026')
    write(()=>{
      if (currentMode()) return
      db.exec('PRAGMA application_id='+mode)
      db.prepare('INSERT INTO agencies(id,name) VALUES(1,?)').run(agencyName||'Mon agence')
      db.prepare('INSERT INTO used_codes VALUES(?)').run(code)
      db.prepare('INSERT INTO users(agencyId,login,name,role,salt,hash,code) VALUES(1,?,?,?,?,?,?)')
        .run(admin,'Administrateur','superadmin',salt,hash,code)
      log('Système','Création du compte administrateur',admin)
    })
  }
  check(currentMode()===mode,'Base d’authentification incompatible avec ce mode de lancement.')
  const agency=id=>publicAgency(db.prepare('SELECT * FROM agencies WHERE id=?').get(id))
  const user=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id)
  const byLogin=id=>db.prepare('SELECT * FROM users WHERE login=?').get(id)
  const cookieName=production?'__Host-immovia':'immovia'
  const token=req=>{
    const part=req.headers.cookie?.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='))
    return part ? digest(part.slice(cookieName.length+1)) : null
  }
  function cookie(res,value) {
    res.setHeader('Set-Cookie',cookieName+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+
      (value?lifetime:0)+(production?'; Secure':''))
  }
  const findSession=db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.userId
    JOIN agencies a ON a.id=u.agencyId WHERE s.token=? AND s.expires>? AND u.active=1 AND a.active=1`)
  const demoSpaces=new Map()
  const demoSpace=req=>demoSpaces.get(token(req))??null
  // Adresse du poste. Sur Vercel seulement, l’en-tête est posé par l’hébergeur ; ailleurs il serait falsifiable.
  const clientIp=req=>((process.env.VERCEL && typeof req.headers['x-forwarded-for']==='string' ? req.headers['x-forwarded-for'].split(',')[0].trim() : '') || req.socket?.remoteAddress || 'local').replace(/^::ffff:(?=\d+\.)/i,'')
  const networks=new Map(),leads=['manager','superadmin'],field=['agent','inspecteur']
  function network(agencyId){
    if(!networks.has(agencyId)){
      const row=db.prepare('SELECT ranges,field FROM network_rules WHERE agencyId=?').get(agencyId),ranges=JSON.parse(row?.ranges||'[]'),list=new BlockList()
      for(const r of ranges){const [ip,bits]=r.split('/'),v=isIP(ip);list.addSubnet(ip,Number(bits??(v===4?32:128)),v===4?'ipv4':'ipv6')}
      networks.set(agencyId,{ranges,field:!!row?.field,list})
    }
    return networks.get(agencyId)
  }
  // La direction n’est jamais enfermée dehors par une adresse mal saisie ou changée par le fournisseur.
  function outsideNetwork(req,u){
    const n=network(u.agencyId);if(!n.ranges.length||leads.includes(u.role)||n.field&&field.includes(u.role))return false
    const ip=clientIp(req),v=isIP(ip);return !v||!n.list.check(ip,v===4?'ipv4':'ipv6')
  }
  // Compte reconnu, même s’il doit encore activer sa double authentification.
  const signed=req=>{const t=token(req),u=findSession.get(t,Date.now());return u&&!outsideNetwork(req,u)&&!access.asleep(t,u.agencyId)?publicUser(u):null}
  // Un compte en attente d’inscription n’ouvre aucune donnée, par aucune route.
  const session=req=>{const u=signed(req);return u&&!access.held(u)?u:null}
  const held=req=>{const u=signed(req);return !!u&&access.held(u)}
  function requireAdmin(req) {
    const actor=session(req)
    check(actor,'Authentification requise.',401)
    check(actor.role==='superadmin','Accès réservé à l’administrateur.',403)
    return actor.login
  }
  function reserve(bucket,limit) {
    const now=Date.now()
    const row=db.prepare(`INSERT INTO limits VALUES(?,1,?)
      ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts`).get(bucket,now+60000)
    check(row.attempts<=limit,'Trop de tentatives. Réessayez dans une minute.',429)
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS factors(
      userId INTEGER PRIMARY KEY REFERENCES users(id),cipher BLOB NOT NULL,
      lastStep INTEGER NOT NULL,recovery TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS pending_factors(
      userId INTEGER PRIMARY KEY REFERENCES users(id),cipher BLOB NOT NULL,
      actor TEXT NOT NULL REFERENCES sessions(token) ON DELETE CASCADE,expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS demo_key(id INTEGER PRIMARY KEY,secret BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS devices(
      id TEXT PRIMARY KEY,userId INTEGER NOT NULL REFERENCES users(id),agencyId INTEGER NOT NULL,label TEXT NOT NULL,
      first TEXT NOT NULL,last TEXT NOT NULL,state TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS session_devices(token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE,device TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS network_rules(agencyId INTEGER PRIMARY KEY,ranges TEXT NOT NULL,field INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS device_rules(agencyId INTEGER PRIMARY KEY,strict INTEGER NOT NULL);
  `)
  let factorKey
  if (!production) {
    db.prepare('INSERT OR IGNORE INTO demo_key VALUES(1,?)').run(randomBytes(32))
    factorKey=db.prepare('SELECT secret FROM demo_key WHERE id=1').get().secret
  } else if (/^[a-f0-9]{64}$/i.test(process.env.MFA_KEY||'')) {
    factorKey=Buffer.from(process.env.MFA_KEY,'hex')
  }
  const factorFor=id=>db.prepare('SELECT * FROM factors WHERE userId=?').get(id)
  const access=accessPolicy(db,{log,factorFor,enforceable:()=>!!factorKey})
  function encrypt(id,key) {
    const iv=randomBytes(12)
    const cipher=createCipheriv('aes-256-gcm',factorKey,iv)
    cipher.setAAD(Buffer.from(String(id)))
    return Buffer.concat([iv,cipher.update(key),cipher.final(),cipher.getAuthTag()])
  }
  function decrypt({userId,cipher}) {
    check(factorKey,'Clé de protection MFA indisponible. Contactez l’exploitant.',503)
    try {
      const decipher=createDecipheriv('aes-256-gcm',factorKey,cipher.slice(0,12))
      decipher.setAAD(Buffer.from(String(userId)))
      decipher.setAuthTag(cipher.slice(-16))
      return Buffer.concat([decipher.update(cipher.slice(12,-16)),decipher.final()])
    } catch {
      check(false,'Clé de protection MFA incorrecte. Contactez l’exploitant.',503)
    }
  }
  function consumeFactor(current,value) {
    const f=factorFor(current.id)
    if (!f) return true
    const input=typeof value==='string'?value.trim():''
    if (input && same(digest(input),f.recovery)) {
      resetFactor(current.id)
      log(current.login,'Récupération MFA utilisée, double authentification retirée',current.login)
      return true
    }
    const step=totpStep(decrypt(f),input,f.lastStep)
    if (!step) return false
    db.prepare('UPDATE factors SET lastStep=? WHERE userId=?').run(step,current.id)
    return true
  }
  function resetFactor(id,keep=null) {
    db.prepare('DELETE FROM factors WHERE userId=?').run(id)
    db.prepare('UPDATE users SET version=version+1 WHERE id=?').run(id)
    db.prepare('DELETE FROM sessions WHERE userId=? AND token IS NOT ?').run(id,keep)
    db.prepare('DELETE FROM pending_factors WHERE userId=?').run(id)
  }
  async function mfa(req,path,data) {
    const u=signed(req)
    check(u,'Authentification requise.',401)
    check(!req.headers['x-user-id'] || String(u.id)===req.headers['x-user-id'],'Compte de session modifié.',401)
    if (req.method==='GET' && path==='status') return {enabled:!!factorFor(u.id),available:!!factorKey,required:access.required(u)}
    check(req.method==='POST' && ['start','enable','disable'].includes(path),'Ressource inconnue.',404)
    check(factorKey,'L’exploitant doit configurer la clé MFA_KEY.',503)
    const now=Date.now()
    db.prepare('DELETE FROM pending_factors WHERE expires<=?').run(now)
    db.prepare('DELETE FROM limits WHERE until<=?').run(now)
    reserve('mfa:'+u.id,8)
    if(path!=='enable'){
      const account=user(u.id)
      const derived=await hashPassword(data.password,account.salt)
      check(same(derived.hash,account.hash),'Mot de passe incorrect.',403)
    }
    return write(()=>{
      check(signed(req)?.id===u.id,'Session expirée.',401)
      const f=factorFor(u.id)
      const actor=token(req)
      if(path==='disable'){
        check(!access.required(u),'Votre agence impose la double authentification à votre rôle.',403)
        check(f && totpStep(decrypt(f),data.otp,f.lastStep),'Code invalide ou déjà utilisé.',422)
        resetFactor(u.id,actor)
        log(u.login,'Double authentification retirée',u.login)
        return {enabled:false}
      }
      check(!f,'Double authentification déjà activée.',409)
      if(path==='start'){
        const key=randomBytes(20)
        db.prepare('INSERT OR REPLACE INTO pending_factors VALUES(?,?,?,?)').run(u.id,encrypt(u.id,key),actor,Date.now()+600000)
        return {secret:base32(key)}
      }
      const p=db.prepare('SELECT * FROM pending_factors WHERE userId=?').get(u.id)
      check(p && p.actor===actor && p.expires>Date.now(),'Configuration expirée. Recommencez.',409)
      const step=totpStep(decrypt(p),data.otp,0)
      check(step,'Code incorrect. Vérifiez l’heure de votre téléphone.')
      const recovery=random(24)
      resetFactor(u.id,actor)
      db.prepare('INSERT INTO factors VALUES(?,?,?,?)').run(u.id,p.cipher,step,digest(recovery))
      log(u.login,'Double authentification activée',u.login)
      return {enabled:true,recovery}
    })
  }
  // Appareils · l’identifiant est tiré au hasard par l’application, seule son empreinte est conservée.
  const deviceOf=req=>{const v=req.headers['x-logis-device'];return typeof v==='string'&&/^[a-f0-9]{32}$/.test(v)?digest('device:'+v):null}
  const device=id=>id?db.prepare('SELECT * FROM devices WHERE id=?').get(id):undefined
  function deviceLabel(req){
    const ua=String(req.headers['user-agent']||''),find=list=>list.find(([re])=>re.test(ua))?.[1]
    return (find([[/iPad/,'iPad'],[/iPhone/,'iPhone'],[/Android/,/Mobile/.test(ua)?'Téléphone Android':'Tablette Android'],[/Windows/,'Windows'],[/Macintosh/,'Mac'],[/Linux/,'Linux']])||'Appareil')+' · '+
      (find([[/Edg\//,'Edge'],[/Firefox\//,'Firefox'],[/Chrome\//,'Chrome'],[/Safari\//,'Safari']])||'Application')
  }
  const strict=agencyId=>!!db.prepare('SELECT strict FROM device_rules WHERE agencyId=?').get(agencyId)?.strict
  // Renvoie un motif de refus, ou rien. Un appareil bloqué le reste, même avec un autre compte.
  function admitDevice(req,u){
    const id=deviceOf(req),old=device(id),now=new Date().toISOString()
    if(old&&['wipe','wiped'].includes(old.state))return 'Cet appareil a été bloqué par la direction.'
    const guard=strict(u.agencyId)&&!leads.includes(u.role)
    if(!id)return guard?'Votre agence limite l’accès aux appareils autorisés. Mettez l’application à jour.':''
    const state=guard&&(!old||old.agencyId!==u.agencyId||old.state==='wait')?'wait':'ok'
    db.prepare(`INSERT INTO devices VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET userId=excluded.userId,agencyId=excluded.agencyId,label=excluded.label,last=excluded.last,state=excluded.state`)
      .run(id,u.id,u.agencyId,deviceLabel(req),old?.first||now,now,state)
    return state==='wait'?'Appareil en attente d’autorisation. Prévenez la direction de votre agence.':''
  }
  const devices={
    list(actor,req){
      const here=deviceOf(req)
      const n=network(actor.agencyId)
      return {network:{ranges:n.ranges,field:n.field,here:clientIp(req)},strict:strict(actor.agencyId),access:access.state(actor),devices:db.prepare('SELECT d.id,d.label,d.first,d.last,d.state,u.name,u.role FROM devices d JOIN users u ON u.id=d.userId WHERE d.agencyId=? ORDER BY d.last DESC LIMIT 300').all(actor.agencyId).map(d=>({...d,here:d.id===here}))}
    },
    act(actor,data,req){
      return write(()=>{
        if(String(data.action).startsWith('access-'))return access.act(actor,data,token(req))
        if(data.action==='device-strict'){
          check(typeof data.value==='boolean','Choix invalide.')
          db.prepare('INSERT INTO device_rules VALUES(?,?) ON CONFLICT(agencyId) DO UPDATE SET strict=excluded.strict').run(actor.agencyId,data.value?1:0)
          log(actor.login,data.value?'Appareils autorisés seulement':'Tous les appareils acceptés','Agence '+actor.agencyId)
          return {ok:true}
        }
        if(data.action==='device-network'){
          check(Array.isArray(data.ranges)&&data.ranges.length<=20&&typeof data.field==='boolean','Choix invalide, 20 adresses au maximum.')
          const ranges=[...new Set(data.ranges.map(r=>{
            const [ip,bits,...rest]=String(r).trim().toLowerCase().split('/'),v=isIP(ip),n=bits===undefined?(v===4?32:128):/^\d{1,3}$/.test(bits)?Number(bits):-1
            check(v&&!rest.length&&n>=(v===4?16:32)&&n<=(v===4?32:128),'Adresse invalide : '+String(r).slice(0,50)+'. Exemple : 102.67.10.4 ou 102.67.10.0/24.')
            return ip+'/'+n
          }))]
          db.prepare('INSERT INTO network_rules VALUES(?,?,?) ON CONFLICT(agencyId) DO UPDATE SET ranges=excluded.ranges,field=excluded.field').run(actor.agencyId,JSON.stringify(ranges),data.field?1:0)
          networks.delete(actor.agencyId);log(actor.login,ranges.length?'Accès limité à des adresses IP':'Accès ouvert à toutes les adresses IP',ranges.join(', ').slice(0,200)||'Agence '+actor.agencyId)
          return {ok:true}
        }
        const d=typeof data.id==='string'&&device(data.id)
        check(d&&d.agencyId===actor.agencyId,'Appareil introuvable.',404)
        check(user(d.userId).role!=='superadmin'||actor.role==='superadmin','Appareil de l’administrateur : action refusée.',403)
        const cut=()=>db.prepare('DELETE FROM sessions WHERE token IN (SELECT token FROM session_devices WHERE device=?)').run(d.id)
        if(data.action==='device-allow')db.prepare("UPDATE devices SET state='ok' WHERE id=?").run(d.id)
        else if(data.action==='device-wipe'){
          check(d.id!==deviceOf(req),'Vous utilisez cet appareil. Déconnectez-vous plutôt.',409)
          db.prepare("UPDATE devices SET state='wipe' WHERE id=?").run(d.id);cut()
        }else if(data.action==='device-forget'){
          check(d.id!==deviceOf(req),'Vous utilisez cet appareil.',409)
          check(d.state!=='wipe','Effacement en attente : l’ordre serait perdu.',409)
          cut();db.prepare('DELETE FROM devices WHERE id=?').run(d.id)
        }else check(false,'Action inconnue.',404)
        log(actor.login,{'device-allow':'Appareil autorisé','device-wipe':'Effacement à distance demandé','device-forget':'Appareil retiré'}[data.action],d.label)
        return {ok:true}
      })
    }
  }
  let running=0
  async function signIn(req,res,data) {
    const id=typeof data.login==='string'?data.login.trim().toLowerCase().slice(0,101):''
    const bucket='login:'+digest(id)
    db.prepare('DELETE FROM limits WHERE until<=?').run(Date.now())
    reserve('ip:'+digest(clientIp(req)),50)
    reserve(bucket,8)
    check(running<4,'Serveur occupé, veuillez réessayer.',429)
    const u=byLogin(id)
    const pwd=typeof data.password==='string'?data.password:''
    const valid=pwd.trim().length>=12 && pwd.length<=256
    const hasCode=typeof data.code==='string' && data.code.trim().length>0
    const input=hasCode && data.code.length<=256 ? data.code.trim() : ''
    const candidate=u??user(1)
    let derived
    running++
    try {derived=await hashPassword(valid?pwd:'invalid-entry',candidate.salt)}
    finally {running--}
    const passwordOK=same(derived.hash,candidate.hash)
    const codeOK=hasCode ? same(digest(input),candidate.code) : true
    const secret=random(32)
    const expiresAt=Date.now()+lifetime*1000
    let refusal=''
    const observe=ok=>access.observe(u,{ip:clientIp(req),device:deviceOf(req),label:deviceLabel(req),ok})
    const authenticated=write(()=>{
      const current=u && user(u.id)
      if (!passwordOK || !codeOK || !valid || !current?.active || current.version!==u.version || !agency(current.agencyId)?.active) {
        log('Système','Connexion refusée',u?.login??'Compte inconnu')
        if(u)observe(false)
        return null
      }
      if (!consumeFactor(current,data.otp)) {
        log('Système','Vérification MFA refusée',current.login)
        observe(false)
        return null
      }
      db.prepare('DELETE FROM limits WHERE bucket=?').run(bucket)
      if(outsideNetwork(req,current)){refusal='Connexion refusée hors des adresses autorisées par votre agence. Prévenez la direction.';log(current.login,'Adresse IP refusée',clientIp(req));return null}
      refusal=admitDevice(req,current)
      if(refusal){log(current.login,'Appareil refusé',deviceLabel(req));return null}
      db.prepare('DELETE FROM sessions WHERE token=? OR expires<=?').run(token(req),Date.now())
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(secret),u.id,expiresAt)
      if(deviceOf(req))db.prepare('INSERT INTO session_devices VALUES(?,?)').run(digest(secret),deviceOf(req))
      if(!production&&u.agencyId===1&&['rental','land'].includes(data.space))demoSpaces.set(digest(secret),data.space)
      access.touch(digest(secret))
      observe(true)
      log(u.login,'Connexion',u.login)
      return publicUser(current)
    })
    check(!refusal,refusal,403)
    check(authenticated,deny,401)
    cookie(res,secret)
    return {user:authenticated,expiresAt,...access.notice(authenticated),idle:access.idle(authenticated.agencyId)}
  }
  function registerCode() {
    const code=random(18)
    db.prepare('INSERT INTO used_codes VALUES(?)').run(digest(code))
    db.prepare('DELETE FROM used_codes WHERE hash = ? AND rowid != last_insert_rowid()').run(digest(code))
    return code
  }
  function addUser(actor,data,credentials) {
    keys(data,['login','name','role','agencyId','password','restrictions'])
    const id=login(data.login)
    check(!byLogin(id),'Cet identifiant existe déjà.',409)
    check(Number.isSafeInteger(data.agencyId) && agency(data.agencyId)?.active,'Agence absente ou suspendue.')
    const nextRole=role(data.role)
    check(nextRole!=='superadmin','Un seul compte superadmin est autorisé.',409)
    const code=registerCode()
    const mustChange=actor==='Démonstration'?0:1
    const restrictions=encodeRestrictions(data.restrictions===undefined?[]:data.restrictions)
    const result=db.prepare('INSERT INTO users(agencyId,login,name,role,salt,hash,code,mustChangePassword,restrictions) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(data.agencyId,id,name(data.name),nextRole,credentials.salt,credentials.hash,digest(code),mustChange,restrictions)
    log(actor,'Création du compte',id)
    return {user:publicUser(user(result.lastInsertRowid)),code}
  }
  const platform=platformStore(db,{write,log,agency,production,day}),modules=planModules(db,{log})
  // Only populate an untouched demo. No seed data in existing customer registries.
  if(!production && db.prepare('SELECT COUNT(*) n FROM agencies').get().n===1 &&
     db.prepare('SELECT COUNT(*) n FROM users').get().n===1 && !db.prepare('SELECT 1 FROM subscriptions').get()){
    const credentials=await hashPassword('EssaiAgence!2026')
    write(()=>{
      const demoCode=codeHash('AGENCE-DEMO-2026')
      db.prepare('INSERT INTO used_codes VALUES(?)').run(demoCode)
      db.prepare('INSERT INTO users(agencyId,login,name,role,salt,hash,code) VALUES(1,?,?,?,?,?,?)')
        .run('agence','Aminata Koné','manager',credentials.salt,credentials.hash,demoCode)
      const examples=[
        [null,'Pro',45000,'Actif',12,4],['Ivoire Habitat','Essentiel',25000,'Actif',2,4],
        ['Abidjan Résidences','Pro',45000,'Actif',6,8],['Kora Immobilier','Essentiel',25000,'Essai',4,2],
        ['Ébène Gestion','Pro',45000,'Actif',-3,5],['Savanes Immobilier','Essentiel',25000,'Actif',24,3],
        ['Azur Foncier','Pro',45000,'Essai',10,1]]
      for(const [label,plan,amount,status,offset,n] of examples){
        const id=label?db.prepare('INSERT INTO agencies(name) VALUES(?)').run(label).lastInsertRowid:1
        if(label)platform.register(id)
        const renewal=new Date(Date.now()+offset*86400000).toISOString().slice(0,10)
        platform.record('Démonstration',id,{plan,amount,status,renewal,revision:0})
        for(let i=0;i<n;i++)addUser('Démonstration',{name:'Compte démo '+id+'-'+(i+1),agencyId:id,
          login:'exemple-'+id+'-'+i,role:i===0?'manager':i%3?'agent':'viewer'},
          {salt:random(16),hash:randomBytes(32).toString('hex')})
      }
    })
  }
  function updateUser(actor,id,data,credentials) {
    keys(data,['name','role','active','password','rotateCode','revoke','restrictions'])
    const u=user(id)
    check(u,'Compte introuvable.',404)
    check(actor!==u.login || (data.active!==false && (!Object.hasOwn(data,'role') || data.role===u.role)),
      'Impossible de désactiver, rétrograder ou modifier votre propre rôle.',409)
    const changes=[]
    if (Object.hasOwn(data,'restrictions')) {
      check(u.role!=='superadmin','Le compte Super Admin est protégé.',409)
      u.restrictions=encodeRestrictions(data.restrictions)
      changes.push('Restrictions du compte '+u.restrictions)
    }
    if (Object.hasOwn(data,'active')) {
      u.active=bool(data.active)
      changes.push(u.active?'Activation':'Suspension')
    }
    if (Object.hasOwn(data,'role') && data.role!==u.role) {
      const nextRole=role(data.role)
      check(nextRole!=='superadmin','Un seul compte superadmin est autorisé.',409)
      u.role=nextRole
      changes.push('Rôle '+u.role)
    }
    if (Object.hasOwn(data,'name')) {
      u.name=name(data.name)
      changes.push('Nom actualisé')
    }
    if (credentials) {
      Object.assign(u,credentials)
      if (actor!==u.login) u.mustChangePassword=1
      changes.push('Jeton renouvelé')
      db.prepare('UPDATE users SET version = version + 1 WHERE id = ?').run(id)
    }
    let code
    if (Object.hasOwn(data,'rotateCode') && bool(data.rotateCode)) {
      code=registerCode()
      u.code=digest(code)
      changes.push('Code renouvelé')
    }
    if (Object.hasOwn(data,'revoke') && bool(data.revoke)) changes.push('Sessions révoquées')
    check(changes.length,'Aucun changement demandé.')
    db.prepare('UPDATE users SET name=?,role=?,active=?,salt=?,hash=?,code=?,mustChangePassword=?,restrictions=?,version=version+1 WHERE id=?')
      .run(u.name,u.role,u.active,u.salt,u.hash,u.code,u.mustChangePassword?1:0,u.restrictions,id)
    db.prepare('DELETE FROM sessions WHERE userId=?').run(id)
    log(actor,changes.join(' · '),u.login)
    return {user:publicUser(u),...(code?{code}:{})}
  }
  async function changePassword(req,res,data) {
    const u=signed(req)
    check(u,'Authentification requise.',401)
    check(!req.headers['x-user-id'] || String(u.id)===req.headers['x-user-id'],'Compte de session modifié.',401)
    const curPwd=typeof data?.currentPassword==='string'?data.currentPassword:''
    const newPwd=typeof data?.newPassword==='string'?data.newPassword:''
    check(curPwd.length>=1,'Mot de passe actuel requis.')
    check(newPwd.trim().length>=12 && newPwd.length<=256,'Le nouveau mot de passe doit contenir entre 12 et 256 caractères.')
    check(newPwd!==curPwd,'Le nouveau mot de passe doit être différent de l’ancien.')
    const account=user(u.id)
    check(account && account.active,'Compte inactif ou introuvable.',403)
    const derivedCur=await hashPassword(curPwd.trim().length>=12?curPwd:'invalid-entry-0000',account.salt)
    check(curPwd.trim().length>=12 && same(derivedCur.hash,account.hash),'Mot de passe actuel incorrect.',403)
    const nextCreds=await hashPassword(newPwd)
    const freshSecret=random(32)
    const updated=write(()=>{
      check(signed(req)?.id===u.id,'Session expirée.',401)
      db.prepare('UPDATE users SET salt=?,hash=?,mustChangePassword=0,version=version+1 WHERE id=?')
        .run(nextCreds.salt,nextCreds.hash,u.id)
      db.prepare('DELETE FROM sessions WHERE userId=?').run(u.id)
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(freshSecret),u.id,Date.now()+lifetime*1000)
      if(deviceOf(req))db.prepare('INSERT INTO session_devices VALUES(?,?)').run(digest(freshSecret),deviceOf(req))
      access.touch(digest(freshSecret))
      log(u.login,'Changement de mot de passe',u.login)
      return publicUser(user(u.id))
    })
    cookie(res,freshSecret)
    return {user:updated,ok:true}
  }
  async function handle(req,res,pathname,data={},clientFor) {
    const method=req.method
    if (pathname.startsWith('/api/auth/mfa/')) return mfa(req,pathname.slice('/api/auth/mfa/'.length),data)
    if (pathname==='/api/auth/me' && method==='GET') {
      const user=signed(req)
      const expiresAt=user ? db.prepare('SELECT expires FROM sessions WHERE token=?').get(token(req)).expires : null
      return {user,demo:!production,...(staging()?{stage:'preproduction'}:{}),expiresAt,...(user?{...access.notice(user),idle:access.idle(user.agencyId),...(leads.includes(user.role)&&!access.held(user)?{alerts:access.open(user.agencyId)}:{})}:{}),...(device(deviceOf(req))?.state==='wipe'?{wipe:true}:{})}
    }
    // Geste réel signalé par l’écran. Une session déjà fermée ne se rouvre pas.
    if (pathname==='/api/auth/active' && method==='POST') {
      check(signed(req),'Session fermée après inactivité.',401)
      access.touch(token(req))
      return {ok:true}
    }
    // L’appareil confirme lui-même l’effacement de ses copies locales.
    if (pathname==='/api/auth/device-wiped' && method==='POST') {
      const d=device(deviceOf(req))
      check(d?.state==='wipe','Aucun effacement demandé.',404)
      db.prepare("UPDATE devices SET state='wiped' WHERE id=?").run(d.id)
      log('Système','Appareil effacé à distance',d.label)
      return {ok:true}
    }
    if (pathname==='/api/auth/login' && method==='POST') return signIn(req,res,data)
    if (pathname==='/api/auth/change-password' && method==='POST') return changePassword(req,res,data)
    if (pathname==='/api/auth/logout' && method==='POST') {
      const u=signed(req)
      db.prepare('DELETE FROM sessions WHERE token=?').run(token(req))
      if (u) log(u.login,'Déconnexion',u.login)
      cookie(res,'')
      return {ok:true}
    }
    check(pathname.startsWith('/api/admin/'),'Ressource introuvable.',404)
    const actor=requireAdmin(req)
    if(pathname==='/api/admin/dashboard'||pathname==='/api/admin/saas-plans'||pathname.startsWith('/api/admin/subscriptions/')||/^\/api\/admin\/agencies\/[1-9]\d*\/unsuspend$/.test(pathname)||/^\/api\/admin\/activations(\/[1-9]\d*\/revoke)?$/.test(pathname)||/^\/api\/admin\/workstations(\/[1-9]\d*\/(generate-code|revoke))?$/.test(pathname))
      return platform.route(pathname,method,actor,data,clientFor)
    if(pathname==='/api/admin/modules'){check(['GET','PUT'].includes(method),'Méthode non autorisée.',405);return method==='GET'?modules.list():write(()=>modules.set(actor,data))}
    if (pathname==='/api/admin/overview' && method==='GET') return {
      restrictionLabels,
      users:db.prepare('SELECT * FROM users ORDER BY id').all().map(publicUser),
      agencies:db.prepare('SELECT * FROM agencies ORDER BY id').all().map(publicAgency),
      events:db.prepare('SELECT date,actor,action,target FROM events ORDER BY seq DESC LIMIT 200').all()
    }
    const match=pathname.match(/^\/api\/admin\/(agencies|users)(?:\/([1-9]\d*))?$/)
    check(match,'Ressource introuvable.',404)
    const id=Number(match[2]||0)
    check(Number.isSafeInteger(id),'Identifiant invalide.')
    check(method===(id?'PUT':'POST'),'Méthode non autorisée.',405)
    if (match[1]==='agencies') {
      if (!id) return write(()=>{
        keys(data,['name'])
        const label=name(data.name)
        // Le pilote partagé doit rester unique, même si deux assistants le lancent en parallèle.
        const isPilot=value=>value.trim().replace(/\s+/g,' ').toUpperCase()==='PILOTE 312 · ESSAI FICTIF'
        if(isPilot(label))check(!db.prepare('SELECT name FROM agencies').all().some(a=>isPilot(a.name)),
          'Agence pilote déjà créée. Actualisez les agences pour reprendre.',409)
        const result=db.prepare('INSERT INTO agencies(name) VALUES(?)').run(label)
        platform.register(result.lastInsertRowid)
        log(actor,'Création de l’agence',label)
        return agency(result.lastInsertRowid)
      })
      keys(data,['active'])
      check(agency(id),'Agence introuvable.',404)
      check(id!==1,'Agence principale protégée.',409)
      const active=bool(data.active)
      if (active && db.prepare('SELECT 1 FROM agence_suspendre WHERE agencyId=?').get(id)) {
        platform.unsuspendAgency(actor,id)
        return agency(id)
      }
      return write(()=>{
        db.prepare('UPDATE agencies SET active=? WHERE id=?').run(active,id)
        if (!active) {
          db.prepare('UPDATE users SET version=version+1 WHERE agencyId=?').run(id)
          db.prepare('DELETE FROM sessions WHERE userId IN (SELECT id FROM users WHERE agencyId=?)').run(id)
        }
        const result=agency(id)
        log(actor,active?'Réactivation de l’agence':'Suspension de l’agence',result.name)
        return result
      })
    }
    const credentials=!id || Object.hasOwn(data,'password') ? await hashPassword(data.password) : null
    return write(()=>{
      // Recheck the actor after asynchronous password derivation.
      requireAdmin(req)
      return id ? updateUser(actor,id,data,credentials) : addUser(actor,data,credentials)
    })
  }
  const initializedAgencies=()=>db.prepare('SELECT agencyId FROM agency_keys WHERE initialized=1 ORDER BY agencyId').all()
  const unbound=()=>db.prepare('SELECT agencyId FROM agency_keys WHERE initialized=-1').all()
  const unused=id=>db.prepare('UPDATE agency_keys SET initialized=0 WHERE agencyId=? AND initialized=-1').run(id)
  const workstations={
    register:platform.registerWorkstation,
    status:platform.getWorkstationStatus,
    activate:platform.activateWorkstation,
    list:platform.listWorkstations,
    generateCode:platform.generateWorkstationCode,
    revoke:platform.revokeWorkstation
  }
  function canScan(id){
    const account=publicUser(user(id))
    return Boolean(account?.active && agency(account.agencyId)?.active &&
      !account.restrictions.includes('scanner') && !account.restrictions.includes('readOnly'))
  }
  const account=id=>{const u=publicUser(user(id));return u?.active&&agency(u.agencyId)?.active?u:null}
  // Appareil de la session, pour le journal : modèle déclaré par le navigateur et début de l’identifiant tiré au hasard.
  function place(req){
    const d=db.prepare('SELECT d.id,d.label FROM session_devices s JOIN devices d ON d.id=s.device WHERE s.token=?').get(token(req))
    return d?d.label+' · '+d.id.slice(0,6):deviceLabel(req)
  }
  const teamLeads=agencyId=>db.prepare("SELECT id,restrictions FROM users WHERE agencyId=? AND active=1 AND role IN ('manager','superadmin')").all(agencyId).filter(u=>!JSON.parse(u.restrictions||'[]').includes('readOnly'))
  // Copie cohérente de la base des comptes, sans arrêter le service.
  const dump=file=>{rmSync(file,{force:true});try{db.prepare('VACUUM INTO ?').run(file);return readFileSync(file)}finally{rmSync(file,{force:true})}}
  const team=agencyId=>db.prepare('SELECT name,login,role FROM users WHERE agencyId=? AND active=1 ORDER BY name').all(agencyId)
  return {names:publicNames(db),team,dump,modulesOff:modules.off,place,leads:teamLeads,account,devices,handle,session,held,alerts:access.drain,demoSpace,agency,canScan,close:()=>db.close(),initializedAgencies,unbound,unused,key:platform.key,mark:platform.mark,recordWebhookPayment:platform.recordWebhookPayment,workstations,service:platform.service,chooseService:platform.chooseService,subscriptionReceipt:platform.getSubscriptionReceipt}
}

// Cette fonction ne fait partie d’aucune route HTTP.
export async function provisionSuperAdmin({
  path,
  production = false,
  agencyName = 'Mon agence',
  login: rawLogin,
  password,
  code: rawCode,
  name: rawName = 'Administrateur',
  updateExisting = false,
  cloud = false
}) {
  check(typeof path === 'string' && path.trim().length > 0 && path !== ':memory:', 'Chemin de base SQLite valide requis.')
  const id = login(rawLogin)
  const displayName = name(rawName)
  const code = codeHash(rawCode)
  check(rawCode.trim() !== password, 'Le code d’accès et le mot de passe doivent être distincts.')
  if (production) {
    check(password !== 'ImmoVia!2026' && rawCode.trim() !== 'IMMO-DEMO-2026', 'Remplacez les secrets de démonstration en production.')
  }
  const { salt, hash } = await hashPassword(password)

  let hadMode = 0
  if (existsSync(path)) {
    const probe = new DatabaseSync(path, { readOnly: true })
    try {
      hadMode = probe.prepare('PRAGMA application_id').get().application_id
    } finally {
      probe.close()
    }
  }

  const expectedMode = production ? 2 : 1
  if (!hadMode) {
    const savedEnv = {
      ADMIN_LOGIN: process.env.ADMIN_LOGIN,
      ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
      ADMIN_CODE: process.env.ADMIN_CODE
    }
    try {
      if (production) {
        process.env.ADMIN_LOGIN = id
        process.env.ADMIN_PASSWORD = password
        process.env.ADMIN_CODE = rawCode.trim()
      }
      const auth = await createAuth({ path, production, agencyName, cloud })
      auth.close()
    } finally {
      for (const [k, v] of Object.entries(savedEnv)) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
    }
    if (production) {
      const db = new DatabaseSync(path)
      try {
        const admin = db.prepare("SELECT id, agencyId, login, name, role, active FROM users WHERE role='superadmin'").get()
        if (admin && admin.name !== displayName) {
          db.prepare('UPDATE users SET name=? WHERE id=?').run(displayName, admin.id)
          admin.name = displayName
        }
        return { created: true, updated: false, mode: 'production', path, user: publicUser(admin) }
      } finally {
        db.close()
      }
    }
  } else {
    check(hadMode === expectedMode, 'Base d’authentification incompatible avec ce mode de lancement.', 409)
  }

  const store = new DatabaseSync(path)
  try {
    store.exec('PRAGMA foreign_keys=ON; BEGIN IMMEDIATE')
    const admin = store.prepare("SELECT * FROM users WHERE role='superadmin'").get()
    check(admin, 'Compte Super Admin introuvable dans la base.', 404)
    if (hadMode && !updateExisting) {
      check(false, `Un compte Super Admin existe déjà (${admin.login}). Ajoutez --update pour le mettre à jour.`, 409)
    }
    const collision = store.prepare('SELECT id FROM users WHERE login=? AND id!=?').get(id, admin.id)
    check(!collision, 'Cet identifiant est déjà utilisé par un autre compte.', 409)
    const reusedCode = store.prepare('SELECT 1 FROM used_codes WHERE hash=?').get(code)
    check(!reusedCode, 'Utilisez un nouveau code d’accès personnel.', 409)

    store.prepare('INSERT INTO used_codes VALUES(?)').run(code)
    store.prepare('UPDATE users SET login=?, name=?, active=1, salt=?, hash=?, code=?, version=version+1 WHERE id=?')
      .run(id, displayName, salt, hash, code, admin.id)
    if (store.prepare("SELECT 1 FROM sqlite_master WHERE name='factors'").get()) {
      store.prepare('DELETE FROM factors WHERE userId=?').run(admin.id)
    }
    store.prepare('DELETE FROM sessions WHERE userId=?').run(admin.id)
    store.prepare('DELETE FROM limits WHERE bucket IN (?, ?)').run('login:' + digest(admin.login), 'login:' + digest(id))
    store.prepare('INSERT INTO events(date,actor,action,target) VALUES(?,?,?,?)')
      .run(new Date().toISOString(), 'Système', hadMode ? 'Mise à jour du Super Admin SaaS' : 'Création du Super Admin SaaS', id)
    store.exec('COMMIT')

    const updated = store.prepare('SELECT * FROM users WHERE id=?').get(admin.id)
    return {
      created: !hadMode,
      updated: Boolean(hadMode),
      mode: production ? 'production' : 'demo',
      path,
      user: publicUser(updated)
    }
  } catch (err) {
    try { store.exec('ROLLBACK') } catch {}
    throw err
  } finally {
    store.close()
  }
}

// Cette fonction ne fait partie d’aucune route HTTP.
export async function recoverAdmin(path,production,identifier,input,password) {
  const id=login(identifier),code=codeHash(input)
  check(input.trim()!==password,'Les deux secrets doivent être distincts.')
  const {salt,hash}=await hashPassword(password)
  const db=new DatabaseSync(path,{readOnly:true})
  try {
    check(db.prepare('PRAGMA application_id').get().application_id===(production?2:1),'Mode incompatible.')
    check(db.prepare("SELECT 1 FROM users WHERE role='superadmin' AND login=?").get(id),'Super Admin introuvable.')
  } finally {db.close()}
  const store=new DatabaseSync(path)
  try {
    store.exec('PRAGMA foreign_keys=ON; BEGIN IMMEDIATE')
    const admin=store.prepare("SELECT * FROM users WHERE login=? AND role='superadmin'").get(id)
    check(admin,'Super Admin introuvable.')
    check(!store.prepare('SELECT 1 FROM used_codes WHERE hash=?').get(code),'Utilisez un nouveau code.')
    store.prepare('INSERT INTO used_codes VALUES(?)').run(code)
    store.prepare('DELETE FROM used_codes WHERE hash = ? AND rowid != last_insert_rowid()').run(code)
    store.prepare('UPDATE users SET salt=?,hash=?,code=?,version=version+1 WHERE id=?').run(salt,hash,code,admin.id)
    if (store.prepare("SELECT 1 FROM sqlite_master WHERE name='factors'").get())
      store.prepare('DELETE FROM factors WHERE userId=?').run(admin.id)
    store.prepare('DELETE FROM sessions WHERE userId=?').run(admin.id)
    store.prepare('DELETE FROM limits WHERE bucket=?').run('login:'+digest(id))
    store.prepare('INSERT INTO events(date,actor,action,target) VALUES(?,?,?,?)').run(new Date().toISOString(),'Système','Récupération locale du compte',id)
    store.exec('COMMIT')
  } finally {store.close()}
}

// RFC 4648 Base32. A 160-bit secret fits exactly in 32 symbols.
function base32(secret) {
  const bits=Array.from(secret,n=>n.toString(2).padStart(8,'0')).join('')
  return bits.match(/.{5}/g).map(part=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(part,2)]).join('')
}
// RFC 6238 TOTP, SHA-1, 30 seconds, six digits. Reject previously accepted steps.
function totpStep(key,value,last) {
  if(typeof value!=='string' || !/^\d{6}$/.test(value))return null
  const current=Math.floor(Date.now()/30000)
  for(const step of [current,current-1,current+1]){
    if(step<=last)continue
    const bytes=Buffer.alloc(8)
    bytes.writeBigUInt64BE(BigInt(step))
    const h=createHmac('sha1',key).update(bytes).digest()
    const digits=String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
    if(timingSafeEqual(Buffer.from(value),Buffer.from(digits)))return step
  }
  return null
}
