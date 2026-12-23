// Règles d’accès d’une agence : double authentification selon le rôle, inactivité, connexions inhabituelles.
// Tout est contrôlé ici, côté serveur. L’écran ne fait qu’afficher ces décisions.
import {createHash,randomBytes} from 'node:crypto'
import {isIP} from 'node:net'

const MINUTE=60000,DAY=86400000,KEEP=180*DAY
export const ROLES=['superadmin','manager','comptable','caisse','juriste','foncier','agent','inspecteur','viewer']
export const GRACES=[0,3,7,14,30],IDLES=[0,5,10,15,30,60,120]
const LIFE=8*60*MINUTE
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}

// Réseau /24 en IPv4, /48 en IPv6 : un téléphone change souvent d’adresse sans changer de réseau.
export function networkOf(ip){
  if(isIP(ip)===4)return ip.split('.').slice(0,3).join('.')+'.x'
  if(isIP(ip)===6){
    const [a,b='']=ip.toLowerCase().split('::'),left=a.split(':').filter(Boolean),right=b.split(':').filter(Boolean)
    const all=ip.includes('::')?[...left,...Array(Math.max(0,8-left.length-right.length)).fill('0'),...right]:left
    return all.slice(0,3).map(x=>x.replace(/^0+(?=.)/,'')).join(':')+'::x'
  }
  return 'inconnu'
}

export function accessPolicy(db,{log,factorFor,enforceable,now=()=>Date.now()}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS access_rules(agencyId INTEGER PRIMARY KEY,roles TEXT NOT NULL,since INTEGER NOT NULL,grace INTEGER NOT NULL,idle INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS session_seen(token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE,seen INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS login_salt(id INTEGER PRIMARY KEY CHECK(id=1),salt BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS login_trail(id INTEGER PRIMARY KEY AUTOINCREMENT,userId INTEGER NOT NULL,at INTEGER NOT NULL,source TEXT NOT NULL,network TEXT NOT NULL,device TEXT NOT NULL,ok INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS login_trail_user ON login_trail(userId,at);
    CREATE TABLE IF NOT EXISTS login_alerts(id INTEGER PRIMARY KEY AUTOINCREMENT,agencyId INTEGER NOT NULL,userId INTEGER NOT NULL,at INTEGER NOT NULL,reasons TEXT NOT NULL,network TEXT NOT NULL,label TEXT NOT NULL,closed INTEGER,closedBy TEXT);
  `)
  db.prepare('INSERT OR IGNORE INTO login_salt VALUES(1,?)').run(randomBytes(32))
  const salt=db.prepare('SELECT salt FROM login_salt').get().salt
  const none={roles:[],since:0,grace:0,idle:0}
  const rules=agencyId=>{const r=db.prepare('SELECT * FROM access_rules WHERE agencyId=?').get(agencyId);return r?{...r,roles:JSON.parse(r.roles)}:none}

  // --- Double authentification obligatoire ------------------------------------------------------
  const required=u=>rules(u.agencyId).roles.includes(u.role)
  // Sans clé MFA_KEY, personne ne pourrait s’inscrire : l’obligation est alors suspendue, et l’écran le dit.
  function held(u){
    if(!required(u)||!enforceable()||factorFor(u.id))return false
    const r=rules(u.agencyId);return now()>=r.since+r.grace*DAY
  }
  function notice(u){
    if(!required(u)||!enforceable()||factorFor(u.id))return {}
    const r=rules(u.agencyId),until=r.since+r.grace*DAY
    return held(u)?{enrol:true}:{enrolBefore:until}
  }

  // --- Inactivité --------------------------------------------------------------------------------
  // Seul un geste signalé par l’écran compte. Les lectures automatiques ne prolongent rien.
  function asleep(token,agencyId){
    const {idle}=rules(agencyId);if(!idle)return false
    const seen=db.prepare('SELECT seen FROM session_seen WHERE token=?').get(token)?.seen??(db.prepare('SELECT expires FROM sessions WHERE token=?').get(token)?.expires??0)-LIFE
    return now()-seen>=idle*MINUTE
  }
  const touch=token=>db.prepare('INSERT INTO session_seen VALUES(?,?) ON CONFLICT(token) DO UPDATE SET seen=excluded.seen').run(token,now())

  // --- Connexions inhabituelles -------------------------------------------------------------------
  // Quatre règles lisibles. L’adresse complète n’est pas gardée : réseau tronqué et empreinte salée.
  const fresh=[]
  function raise(u,reasons,network,label){
    // Un même motif ne se répète pas pendant une heure.
    const text=JSON.stringify(reasons)
    if(db.prepare('SELECT 1 FROM login_alerts WHERE userId=? AND at>? AND reasons=? AND network=?').get(u.id,now()-3600000,text,network))return
    db.prepare('INSERT INTO login_alerts(agencyId,userId,at,reasons,network,label) VALUES(?,?,?,?,?,?)').run(u.agencyId,u.id,now(),text,network,label)
    log('Surveillance','Connexion inhabituelle · '+reasons.join(' ; '),u.login)
    fresh.push({agencyId:u.agencyId,name:u.name,reasons})
  }
  function observe(u,{ip,device,label,ok}){
    const t=now(),network=networkOf(ip),source=createHash('sha256').update(salt).update(network).digest('hex').slice(0,32),dev=device||''
    const past=db.prepare('SELECT at,source,device FROM login_trail WHERE userId=? AND ok=1 ORDER BY id DESC LIMIT 200').all(u.id)
    const failed=db.prepare('SELECT count(*) AS n FROM login_trail WHERE userId=? AND ok=0 AND at>?').get(u.id,t-15*MINUTE).n
    const spread=db.prepare('SELECT count(DISTINCT userId) AS n FROM login_trail WHERE source=? AND ok=0 AND at>? AND userId<>?').get(source,t-15*MINUTE,u.id).n
    db.prepare('INSERT INTO login_trail(userId,at,source,network,device,ok) VALUES(?,?,?,?,?,?)').run(u.id,t,source,network,dev,ok?1:0)
    db.prepare('DELETE FROM login_trail WHERE at<?').run(t-KEEP)
    db.prepare('DELETE FROM login_alerts WHERE at<? AND closed IS NOT NULL').run(t-KEEP)
    const reasons=[]
    if(ok){
      if(failed>=4)reasons.push('Connexion réussie après '+failed+' essais refusés en 15 minutes')
      if(past.length>=5){
        const knownNet=past.some(p=>p.source===source),knownDev=dev&&past.some(p=>p.device===dev)
        if(!knownNet&&!knownDev)reasons.push('Appareil et réseau jamais vus pour ce compte')
        const last=past[0]
        if(last.source!==source&&last.device!==dev&&t-last.at<10*MINUTE)reasons.push('Deux réseaux et deux appareils en moins de 10 minutes')
      }
      if(past.length>=20){
        // Heures UTC, identiques à l’heure d’Abidjan. Une marge d’une heure évite les fausses alertes.
        const hour=new Date(t).getUTCHours(),near=past.some(p=>{const d=Math.abs(new Date(p.at).getUTCHours()-hour);return Math.min(d,24-d)<=1})
        if(!near)reasons.push('Heure inhabituelle pour ce compte')
      }
    }else{
      if(failed+1>=6)reasons.push('Essais refusés répétés')
      if(spread>=4)reasons.push('Même réseau : essais refusés sur plusieurs comptes')
    }
    if(reasons.length)raise(u,reasons,network,label)
  }

  // --- Réglages de la direction ---------------------------------------------------------------------
  const people=db.prepare('SELECT id,name,role,restrictions FROM users WHERE agencyId=? AND active=1 ORDER BY name')
  function state(actor){
    const r=rules(actor.agencyId)
    return {roles:r.roles,grace:r.grace,since:r.since,idle:r.idle,available:enforceable(),mine:!!factorFor(actor.id),choices:{roles:ROLES.filter(x=>x!=='superadmin'||actor.role==='superadmin'),graces:GRACES,idles:IDLES},
      people:people.all(actor.agencyId).filter(p=>p.role!=='superadmin'||actor.role==='superadmin').map(p=>({id:p.id,name:p.name,role:p.role,factor:!!factorFor(p.id)})),
      alerts:db.prepare('SELECT a.id,a.at,a.reasons,a.network,a.label,a.closed,a.closedBy,u.name FROM login_alerts a JOIN users u ON u.id=a.userId WHERE a.agencyId=? ORDER BY a.closed IS NOT NULL,a.id DESC LIMIT 100').all(actor.agencyId).map(a=>({...a,reasons:JSON.parse(a.reasons)}))}
  }
  const open=agencyId=>db.prepare('SELECT count(*) AS n FROM login_alerts WHERE agencyId=? AND closed IS NULL').get(agencyId).n
  function act(actor,data,token){
    if(data.action==='access-ack'){
      check(db.prepare('UPDATE login_alerts SET closed=?,closedBy=? WHERE id=? AND agencyId=? AND closed IS NULL').run(now(),actor.name,Number(data.id)||0,actor.agencyId).changes,'Alerte introuvable ou déjà traitée.',404)
      log(actor.login,'Alerte de connexion traitée','N° '+data.id);return {ok:true}
    }
    check(data.action==='access-set','Action inconnue.',404)
    const old=rules(actor.agencyId)
    check(Array.isArray(data.roles)&&data.roles.every(r=>ROLES.includes(r)),'Rôle inconnu.')
    check(GRACES.includes(data.grace),'Délai invalide.');check(IDLES.includes(data.idle),'Durée d’inactivité invalide.')
    const roles=ROLES.filter(r=>data.roles.includes(r))
    check(actor.role==='superadmin'||roles.includes('superadmin')===old.roles.includes('superadmin'),'Le compte Super Admin règle sa propre protection.',403)
    if(roles.length)check(enforceable(),'L’exploitant doit d’abord configurer la clé MFA_KEY.',409)
    if(roles.includes(actor.role))check(factorFor(actor.id),'Activez d’abord la double authentification de votre propre compte.',409)
    const wider=roles.some(r=>!old.roles.includes(r))||data.grace!==old.grace
    db.prepare('INSERT INTO access_rules VALUES(?,?,?,?,?) ON CONFLICT(agencyId) DO UPDATE SET roles=excluded.roles,since=excluded.since,grace=excluded.grace,idle=excluded.idle')
      .run(actor.agencyId,JSON.stringify(roles),wider?now():old.since,data.grace,data.idle)
    // Les personnes déjà au travail repartent de maintenant.
    if(data.idle!==old.idle){
      db.prepare('INSERT INTO session_seen SELECT s.token,? FROM sessions s JOIN users u ON u.id=s.userId WHERE u.agencyId=? AND s.expires>? ON CONFLICT(token) DO UPDATE SET seen=excluded.seen').run(now(),actor.agencyId,now())
    }else touch(token)
    log(actor.login,'Règles d’accès · double authentification : '+(roles.join(', ')||'facultative')+' · inactivité : '+(data.idle?data.idle+' min':'8 h'),'Agence '+actor.agencyId)
    return {ok:true}
  }
  return {held,required,notice,asleep,touch,observe,state,act,open,idle:id=>rules(id).idle,drain:()=>fresh.splice(0)}
}
