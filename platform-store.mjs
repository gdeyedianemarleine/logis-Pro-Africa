import {randomUUID,randomBytes} from 'node:crypto'
import {signLicensePayload,EDITION_NAMES} from './licensing.mjs'

function requireValue(ok,message,status=422){
 if(!ok)throw Object.assign(Error(message),{status})
}

// Plans SaaS par défaut (configurables par Super Admin)
export const DEFAULT_SAAS_PLANS = {
  'Essentiel': { amount: 25000, currency: 'XOF', period: 'monthly', features: ['Contacts, biens, baux', 'Paiements & quittances', 'Visites & états des lieux', 'Journaux d\'audit', 'Support email'] },
  'Pro': { amount: 45000, currency: 'XOF', period: 'monthly', features: ['Tout Essentiel +', 'Rapprochements bancaires', 'Reversements propriétaires', 'Conformité ARTCI', 'Comptabilité SYSCOHADA', 'Devis & réparations', 'Garanties (dépôts/retours)', 'Support prioritaire'] },
  'Entreprise': { amount: null, currency: 'XOF', period: 'custom', features: ['Tout Pro +', 'Multi-agences illimité', 'API & webhooks', 'SSO / SAML', 'SLA garanti', 'Formation incluse', 'Account manager dédié'] }
}

export function platformStore(db,{write,log,agency,production,day}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS agency_keys(agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),uuid TEXT UNIQUE NOT NULL,initialized INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS subscriptions(
  agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),plan TEXT NOT NULL,amount INTEGER NOT NULL,
  status TEXT NOT NULL,renewal TEXT NOT NULL,revision INTEGER NOT NULL,
  suspendedAt TEXT);
 CREATE TABLE IF NOT EXISTS agence_suspendre(
  agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),suspendAt TEXT NOT NULL
 );
 CREATE TABLE IF NOT EXISTS subscription_history(
  agencyId INTEGER NOT NULL,revision INTEGER NOT NULL,actor TEXT NOT NULL,at TEXT DEFAULT CURRENT_TIMESTAMP,
  details TEXT NOT NULL,PRIMARY KEY(agencyId,revision));
 CREATE INDEX IF NOT EXISTS events_activity ON events(action,date);
 CREATE TABLE IF NOT EXISTS enterprise_activations(
  id INTEGER PRIMARY KEY,
  licenseId TEXT NOT NULL,
  postName TEXT NOT NULL,
  macAddress TEXT UNIQUE NOT NULL,
  edition TEXT NOT NULL,
  agencyId INTEGER REFERENCES agencies(id),
  license TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  revokedAt TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
 );
 `)
 const key=id=>db.prepare('SELECT * FROM agency_keys WHERE agencyId=?').get(id)
 const register=(id,legacy=false)=>db.prepare('INSERT INTO agency_keys VALUES(?,?,?)').run(id,randomUUID(),legacy?-1:0)
 write(()=>{
   for(const a of db.prepare('SELECT id FROM agencies').all())if(!key(a.id))register(a.id,true)
 })
 const mark=id=>db.prepare('UPDATE agency_keys SET initialized=1 WHERE agencyId=?').run(id)
 const current=id=>db.prepare('SELECT * FROM subscriptions WHERE agencyId=?').get(id)
 const record=(actor,id,{plan,amount,status,renewal,revision,suspendedAt})=>{
   requireValue(agency(id),'Agence introuvable.',404)
   requireValue(revision===(current(id)?.revision??0),'Abonnement modifié entre-temps. Actualisez la liste.',409)
   requireValue(typeof plan==='string'&&plan.trim()&&plan.length<=80,'Indiquez une formule de 80 caractères maximum.')
   requireValue(['Actif','Essai','Résilié'].includes(status),'Statut incorrect.')
   requireValue(Number.isSafeInteger(amount)&&amount>=0&&amount<=1e10,'Tarif mensuel invalide.')
   requireValue(typeof renewal==='string'&&/^\d{4}-\d\d-\d\d$/.test(renewal)&&Number.isFinite(Date.parse(renewal))&&day(renewal)===renewal,'Date incorrecte.')
   db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?,?,?,?)').run(id,plan.trim(),amount,status,renewal,revision+1,suspendedAt||null)
   const result=current(id)
   db.prepare('INSERT INTO subscription_history(agencyId,revision,actor,details) VALUES(?,?,?,?)').run(id,revision+1,actor,JSON.stringify(result))
   log(actor,'Abonnement · '+status,agency(id).name)
   return result
 }
 const syncOverdue=(actor, overdueDays=15)=>{
   const today = day(Date.now())
   const overdueSubs = db.prepare(`
     SELECT s.*, a.name as agencyName
     FROM subscriptions s
     JOIN agencies a ON s.agencyId = a.id
     WHERE s.status IN ('Actif','Essai')
     AND s.renewal < ?
     AND (julianday('now') - julianday(s.renewal)) >= ?
   `).all(today, overdueDays)
   const results = []
   for(const sub of overdueSubs){
     write(()=>{
       const ag = agency(sub.agencyId)
       const suspendedAt = day(Date.now())
       db.prepare('UPDATE agencies SET active=0 WHERE id=?').run(sub.agencyId)
       db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?,?,?,?)').run(
         sub.agencyId, sub.plan, sub.amount, 'Échu', sub.renewal, sub.revision+1, suspendedAt
       )
       db.prepare('INSERT OR REPLACE INTO agence_suspendre(agencyId,suspendAt) VALUES(?,?)').run(sub.agencyId, suspendedAt)
       db.prepare('UPDATE users SET version=version+1 WHERE agencyId=?').run(sub.agencyId)
       db.prepare('DELETE FROM sessions WHERE userId IN (SELECT id FROM users WHERE agencyId=?)').run(sub.agencyId)
       log(actor,'Suspension automatique - abonnement Échu',`${ag.name} (échéance: ${sub.renewal})`)
     })
     results.push({agencyId: sub.agencyId, agencyName: sub.agencyName, renewal: sub.renewal})
   }
   return results
 }
 const unsuspendAgency=(actor,id)=>{
   const ag = agency(id)
   if(!ag)throw Object.assign(Error('Agence introuvable.'),{status:404})
   const susp = db.prepare('SELECT * FROM agence_suspendre WHERE agencyId=?').get(id)
   if(!susp)throw Object.assign(Error('Agence pas suspendue ou réactivation manuelle autorisée.'),{status:403})
   const suspendedAt = new Date(susp.suspendAt)
   const now = Date.now()
   const retention = 90*24*60*60*1000 // 90 jours en ms
   if(now - suspendedAt > retention){
     throw Object.assign(Error('Période de rétention (90 jours) écoulée. Suppression définitive nécessaire.'),{status:410})
   }
   write(()=>{
     db.prepare('UPDATE agencies SET active=1 WHERE id=?').run(id)
     db.prepare('DELETE FROM agence_suspendre WHERE agencyId=?').run(id)
     db.prepare("UPDATE subscriptions SET suspendedAt=NULL, status=CASE WHEN status='Échu' THEN 'Actif' ELSE status END WHERE agencyId=?").run(id)
     log(actor,'Réactivation',ag.name)
   })
   return {agencyId: id, agencyName: ag.name}
 }
 const recordWebhookPayment=(data)=>{
   const metaAgencyId=Number(data?.metadata?.agencyId||data?.subscription?.metadata?.agencyId||0)
   const subKey=data?.subscription?.plan?.plan_code?.replace(/^SUB/,'')
   const planName=Object.hasOwn(DEFAULT_SAAS_PLANS,subKey)?subKey:null
   const renewal=day(Date.now()+30*86400000)
   if(Number.isSafeInteger(metaAgencyId)&&metaAgencyId>0&&agency(metaAgencyId)){
     write(()=>{
       const cur=current(metaAgencyId)
       const nextPlan=planName||cur?.plan||'Pro'
       const nextAmount=DEFAULT_SAAS_PLANS[nextPlan]?.amount ?? cur?.amount ?? 45000
       const nextRev=(cur?.revision??0)+1
       db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?,?,?,NULL)').run(metaAgencyId,nextPlan,nextAmount,'Actif',renewal,nextRev)
       db.prepare('UPDATE agencies SET active=1 WHERE id=?').run(metaAgencyId)
       db.prepare('DELETE FROM agence_suspendre WHERE agencyId=?').run(metaAgencyId)
       log('Paystack','Webhook paiement reçu · '+nextPlan,agency(metaAgencyId).name)
     })
     return true
   }
   return false
 }
 function listActivations(){
  const rows=db.prepare(`
   SELECT ea.*, a.name AS agencyName
   FROM enterprise_activations ea
   LEFT JOIN agencies a ON ea.agencyId=a.id
   ORDER BY ea.revoked ASC, ea.createdAt DESC
  `).all()
  return rows.map(r=>({
   id:r.id, licenseId:r.licenseId, postName:r.postName,
   macAddress:r.macAddress, edition:r.edition,
   agencyId:r.agencyId, agencyName:r.agencyName,
   license:r.license,
   active:!r.revoked,
   createdAt:r.createdAt, revokedAt:r.revokedAt||null
  }))
 }
 const MAC_RE=/^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/
 const createActivation=(actor,data)=>{
  requireValue(typeof data?.postName==='string'&&data.postName.trim().length>=2&&data.postName.trim().length<=120,
   "Le nom du poste doit contenir 2 à 120 caractères.")
  const mac=String(data?.macAddress||'').toUpperCase().trim()
  requireValue(MAC_RE.test(mac),'Adresse MAC invalide. Format attendu : AA:BB:CC:DD:EE:FF')
  const edition=String(data?.edition||'').trim()
  requireValue(EDITION_NAMES.includes(edition),'Édition invalide. Éditions valides : '+EDITION_NAMES.join(', '))
  const agencyId=data?.agencyId?Number(data.agencyId):null
  if(agencyId!==null)requireValue(agency(agencyId),'Agence introuvable.',404)
  requireValue(!db.prepare('SELECT 1 FROM enterprise_activations WHERE macAddress=? AND revoked=0').get(mac),
   'Un poste actif utilise déjà cette adresse MAC.',409)
  const organization=agencyId?agency(agencyId).name:'Poste indépendant'
  const secret=process.env.LICENSE_SECRET||process.env.VAULT_KEY||(production?'':'logis-pro-local-eval-key')
  requireValue(secret,'Clé LICENSE_SECRET requise en production pour émettre une licence.',503)
  const license=signLicensePayload({
   edition,
   organization,
   macAddress:mac,
   expiresAt:null,
   licenseId:`LPA-${edition.toUpperCase()}-${Date.now()}`
  },secret)
  const postName=data.postName.trim()
  db.prepare('INSERT INTO enterprise_activations(licenseId,postName,macAddress,edition,agencyId,license,revoked,createdAt) VALUES(?,?,?,?,?,?,0,?)')
   .run(license.licenseId,postName,mac,edition,agencyId,JSON.stringify(license),day(Date.now()))
  log(actor,'Clé d’activation générée',postName+' · '+mac)
  return {license}
}
 const revokeActivation=(actor,id)=>{
  const row=db.prepare('SELECT * FROM enterprise_activations WHERE id=?').get(id)
  requireValue(row,'Activation introuvable.',404)
  requireValue(!row.revoked,'Cette clé a déjà été révoquée.',409)
  db.prepare('UPDATE enterprise_activations SET revoked=1,revokedAt=? WHERE id=?').run(day(Date.now()),id)
  log(actor,'Clé d’activation révoquée',row.postName+' · '+row.macAddress)
  return {id,revoked:true}
 }
 function overview(){
   const rows=db.prepare(`SELECT a.id,a.name,a.active,count(u.id) AS members,
     coalesce(sum(u.active),0) AS enabled,coalesce(sum(u.active AND u.role IN ('manager','superadmin')),0) AS managers
     FROM agencies a LEFT JOIN users u ON a.id=u.agencyId GROUP BY a.id ORDER BY a.id`).all()
   const subscriptions=new Map(db.prepare('SELECT * FROM subscriptions').all().map(s=>[s.agencyId,s]))
   const since=new Date(Date.now()-86400000).toISOString()
   const failures=db.prepare("SELECT count(*) AS n FROM events WHERE action='Connexion refusée' AND date>=?").get(since).n
   const sessions=db.prepare('SELECT count(DISTINCT userId) AS n FROM sessions WHERE expires>?').get(Date.now()).n
   return {demo:!production,asOf:day(Date.now()),failures,sessions,
     agencies:rows.map(a=>({...a,active:!!a.active,subscription:subscriptions.get(a.id)||null})),
     events:db.prepare('SELECT date,actor,action,target FROM events ORDER BY seq DESC LIMIT 6').all()}
 }
 function route(path,method,actor,data){
   if(path==='/api/admin/dashboard'&&method==='GET')return overview()
   if(path==='/api/admin/saas-plans'&&method==='GET')return {plans: DEFAULT_SAAS_PLANS}
   if(path==='/api/admin/subscriptions/sync'&&method==='POST')return syncOverdue(actor)
   const unsuspendMatch=path.match(/^\/api\/admin\/agencies\/([1-9]\d*)\/unsuspend$/)
   if(unsuspendMatch){
     requireValue(method==='POST','Méthode non autorisée.',405)
     const aid=Number(unsuspendMatch[1])
     requireValue(Number.isSafeInteger(aid)&&agency(aid),'Agence introuvable.',404)
     return unsuspendAgency(actor,aid)
   }
   const listMatch=path.match(/^\/api\/admin\/activations$/)
   if(listMatch){
    if(method==='GET')return {activations:listActivations()}
    requireValue(method==='POST','Méthode non autorisée.',405)
    return write(()=>createActivation(actor,data))
   }
   const revokeMatch=path.match(/^\/api\/admin\/activations\/([1-9]\d*)\/revoke$/)
   if(revokeMatch){
    requireValue(method==='POST','Méthode non autorisée.',405)
    const id=Number(revokeMatch[1])
    requireValue(Number.isSafeInteger(id),'Activation introuvable.',404)
    return write(()=>revokeActivation(actor,id))
   }
   const match=path.match(/^\/api\/admin\/subscriptions\/([1-9]\d*)$/)
   requireValue(match,'Ressource introuvable.',404)
   const id=Number(match[1])
   requireValue(Number.isSafeInteger(id)&&agency(id),'Agence introuvable.',404)
   if(method==='GET')return {history:db.prepare('SELECT * FROM subscription_history WHERE agencyId=? ORDER BY revision DESC').all(id).map(r=>({...JSON.parse(r.details),at:r.at,actor:r.actor}))}
   requireValue(method==='PUT','Méthode non autorisée.',405)
   return write(()=>record(actor,id,data))
 }
 return {route,key,mark,register,record,current,syncOverdue,unsuspendAgency,recordWebhookPayment,listActivations,createActivation,revokeActivation}
}