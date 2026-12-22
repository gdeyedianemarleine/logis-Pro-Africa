import './public/service-plan.js'
import brand from './public/saas-branding.json' with { type: 'json' }
import {randomUUID,randomBytes,timingSafeEqual} from 'node:crypto'
import {signLicensePayload,EDITION_NAMES} from './licensing.mjs'

function requireValue(ok,message,status=422){
 if(!ok)throw Object.assign(Error(message),{status})
}

// Plans SaaS par défaut (configurables par Super Admin)
export const DEFAULT_SAAS_PLANS = {
  'Annuel': { amount: 200000, currency: 'XOF', period: 'yearly', features: ['Installation complète', 'Activation', 'Service après-vente pendant un an'] },
  'Essentiel': { amount: 25000, currency: 'XOF', period: 'monthly', features: ['Contacts, biens, baux', 'Paiements & quittances', 'Visites & états des lieux', 'Journaux d\'audit', 'Support email'] },
  'Pro': { amount: 45000, currency: 'XOF', period: 'monthly', features: ['Tout Essentiel +', 'Rapprochements bancaires', 'Reversements propriétaires', 'Conformité ARTCI', 'Comptabilité SYSCOHADA', 'Devis & réparations', 'Garanties (dépôts/retours)', 'Support prioritaire'] },
  'Entreprise': { amount: null, currency: 'XOF', period: 'custom', features: ['Tout Pro +', 'Multi-agences illimité', 'API & webhooks', 'SSO / SAML', 'SLA garanti', 'Formation incluse', 'Account manager dédié'] }
}

export function platformStore(db,{write,log,agency,production,day}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS agency_services(agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),service TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS agency_keys(agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),uuid TEXT UNIQUE NOT NULL,initialized INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS subscriptions(
  agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),plan TEXT NOT NULL,amount INTEGER NOT NULL,
  status TEXT NOT NULL,renewal TEXT NOT NULL,revision INTEGER NOT NULL,
  suspendedAt TEXT);
 CREATE TABLE IF NOT EXISTS agence_suspendre(
  agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),suspendAt TEXT NOT NULL
 );
 CREATE TABLE IF NOT EXISTS subscription_proformas(
  agencyId INTEGER NOT NULL REFERENCES agencies(id),revision INTEGER NOT NULL,
  document TEXT NOT NULL,PRIMARY KEY(agencyId,revision));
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
 CREATE TABLE IF NOT EXISTS workstations(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agencyId INTEGER NOT NULL REFERENCES agencies(id),
  userId INTEGER NOT NULL REFERENCES users(id),
  userName TEXT NOT NULL,
  userLogin TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  os TEXT NOT NULL,
  arch TEXT NOT NULL DEFAULT '',
  browser TEXT NOT NULL DEFAULT '',
  deviceLabel TEXT NOT NULL DEFAULT '',
  installerType TEXT NOT NULL DEFAULT 'pwa',
  status TEXT NOT NULL DEFAULT 'pending',
  activationCode TEXT UNIQUE,
  activatedAt TEXT,
  revokedAt TEXT,
  createdAt TEXT NOT NULL,
  lastSeenAt TEXT NOT NULL,
  UNIQUE(agencyId, fingerprint)
 );
 `)
 const service=id=>db.prepare('SELECT service FROM agency_services WHERE agencyId=?').get(id)?.service??null
 const setService=(id,key)=>db.prepare('INSERT OR REPLACE INTO agency_services VALUES(?,?)').run(id,key)
 const chooseService=(user,key)=>write(()=>{
   requireValue(['manager','superadmin'].includes(user.role),'Responsable requis.',403)
   requireValue(globalThis.servicePlans.open(key),'Choisissez le domaine de votre agence : locatif ou foncier.')
   requireValue([null,'both'].includes(service(user.agencyId)),'Service déjà choisi. Contactez la plateforme pour le modifier.',409)
   setService(user.agencyId,key)
   log(user.login,'Installation · '+globalThis.servicePlans.find(key).title,agency(user.agencyId).name)
   return {service:key}
 })
 const key=id=>db.prepare('SELECT * FROM agency_keys WHERE agencyId=?').get(id)
 const register=(id,legacy=false)=>db.prepare('INSERT INTO agency_keys VALUES(?,?,?)').run(id,randomUUID(),legacy?-1:0)
 write(()=>{
   for(const a of db.prepare('SELECT id FROM agencies').all())if(!key(a.id))register(a.id,true)
 })
 const mark=id=>db.prepare('UPDATE agency_keys SET initialized=1 WHERE agencyId=?').run(id)
 const current=id=>db.prepare('SELECT * FROM subscriptions WHERE agencyId=?').get(id)
 const latestProforma=id=>{
   const row=db.prepare('SELECT document FROM subscription_proformas WHERE agencyId=? ORDER BY revision DESC LIMIT 1').get(id)
   return row ? JSON.parse(row.document) : null
 }
 const record=(actor,id,{plan,amount,status,renewal,revision,suspendedAt,signatory,service:requested},client)=>{
   requireValue(agency(id),'Agence introuvable.',404)
   requireValue(revision===(current(id)?.revision??0),'Abonnement modifié entre-temps. Actualisez la liste.',409)
   requireValue(typeof plan==='string'&&plan.trim()&&plan.length<=80,'Indiquez une formule de 80 caractères maximum.')
   requireValue(['Actif','Essai','Résilié'].includes(status),'Statut incorrect.')
   requireValue(Number.isSafeInteger(amount)&&amount>=0&&amount<=1e10,'Tarif invalide.')
   plan=plan.trim()
   const selected=requested??service(id)
   if(production&&plan==='Annuel'&&!selected)requireValue(current(id)?.plan==='Annuel','Sélectionnez le volet à installer.')
   const scope=globalThis.servicePlans.find(selected)
   requireValue(!selected||scope,'Volet de service inconnu.')
   if(requested!==undefined){
     requireValue(globalThis.servicePlans.open(requested),'Choisissez un seul domaine : locatif ou foncier.')
     setService(id,requested)
   }
   const annual=plan==='Annuel'
   let proforma=null
   if(annual){
     const offer=DEFAULT_SAAS_PLANS.Annuel
     if(scope)requireValue(amount>=scope.min&&amount<=scope.max,'Tarif attendu de '+globalThis.servicePlans.range(selected)+'.')
     else requireValue(amount===offer.amount,'Le forfait annuel est fixé à 200 000 FCFA.')
     if(status==='Actif'){
       const signature=process.env.PROFORMA_SIGNATURE_DATA_URL||''
       requireValue(!signature||(signature.length<=100000 && /^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(signature)),'Signature PNG ou JPEG mal configurée.')
       const signer=process.env.PROFORMA_SIGNATORY||signatory
       requireValue(typeof signer==='string' && signer.trim().length>=2 && signer.length<=120,'Renseignez le signataire habilité.')
       requireValue(client?.name,'Identité client manquante.')
       const issuedAt=new Date().toISOString()
       const previous=current(id)
       const start=previous?.plan==='Annuel'&&previous.status==='Actif'&&previous.renewal>day(issuedAt)?previous.renewal:day(issuedAt)
       const end=new Date(start)
       end.setUTCFullYear(end.getUTCFullYear()+1)
       if(end.getUTCMonth()!==new Date(start).getUTCMonth())end.setUTCDate(0)
       renewal=day(end)
       proforma={
         reference:`PF-${issuedAt.slice(0,4)}-${String(id).padStart(4,'0')}-${String(revision+1).padStart(4,'0')}`,
         issuedAt, start, renewal, amount, demo:!production, currency:offer.currency, services:scope?[scope.title,...offer.features]:offer.features,
         client, issuer:{name:brand.name,address:brand.address,phone:brand.phone,email:brand.email,
           rccm:process.env.PROFORMA_RCCM||'',ncc:process.env.PROFORMA_NCC||'',signatory:signer.trim(),signature},
         clauses:[
           'Le forfait comprend l’installation complète, l’activation et le service après-vente pour une année.',
           'Règlement en FCFA par virement bancaire ou chèque. Taxes applicables selon le régime fiscal.',
           'Renouvellement à la date anniversaire selon les CGU/CGV. Préavis de résiliation de quinze jours avant le renouvellement.',
           'Document commercial indicatif. Ne vaut ni preuve de paiement, ni facture normalisée électronique (FNE).'
         ]
       }
     }
   }
   requireValue(typeof renewal==='string'&&/^\d{4}-\d\d-\d\d$/.test(renewal)&&Number.isFinite(Date.parse(renewal))&&day(renewal)===renewal,'Date incorrecte.')
   db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?,?,?,?)').run(id,plan.trim(),amount,status,renewal,revision+1,suspendedAt||null)
   const result={...current(id),...(scope?{service:selected}:{})}
   db.prepare('INSERT INTO subscription_history(agencyId,revision,actor,details) VALUES(?,?,?,?)').run(id,revision+1,actor,JSON.stringify(result))
   if(proforma){
     db.prepare('INSERT INTO subscription_proformas VALUES(?,?,?)').run(id,result.revision,JSON.stringify(proforma))
     result.proforma=proforma
   }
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
   // Les notifications historiques peuvent être authentifiées sans réactiver un abonnement mobile.
   if(!['bank_transfer','bank','eft'].includes(data?.channel))return false
   const metaAgencyId=Number(data?.metadata?.agencyId||data?.subscription?.metadata?.agencyId||0)
   const subKey=data?.subscription?.plan?.plan_code?.replace(/^SUB/,'')
   const planName=Object.hasOwn(DEFAULT_SAAS_PLANS,subKey)?subKey:null
   const renewal=day(Date.now()+30*86400000)
   if(Number.isSafeInteger(metaAgencyId)&&metaAgencyId>0&&agency(metaAgencyId)){
     return write(()=>{
       const cur=current(metaAgencyId)
       const nextPlan=planName||cur?.plan||'Pro'
       // Une validation explicite est exigée pour le forfait annuel.
       if(nextPlan==='Annuel'||cur?.plan==='Annuel')return false
       const nextAmount=DEFAULT_SAAS_PLANS[nextPlan]?.amount ?? cur?.amount ?? 45000
       const nextRev=(cur?.revision??0)+1
       db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?,?,?,NULL)').run(metaAgencyId,nextPlan,nextAmount,'Actif',renewal,nextRev)
       db.prepare('UPDATE agencies SET active=1 WHERE id=?').run(metaAgencyId)
       db.prepare('DELETE FROM agence_suspendre WHERE agencyId=?').run(metaAgencyId)
       log('Paystack','Webhook paiement reçu · '+nextPlan,agency(metaAgencyId).name)
       return true
     })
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

 const CODE_ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
 const makeUniqueCode=()=>{
  const block=()=>{
   const bytes=randomBytes(4)
   let out=''
   for(let i=0;i<4;i++)out+=CODE_ALPHABET[bytes[i]%CODE_ALPHABET.length]
   return out
  }
  for(let tries=0;tries<10;tries++){
   const candidate=`LPA-${block()}-${block()}-${block()}`
   if(!db.prepare('SELECT 1 FROM workstations WHERE activationCode=?').get(candidate))return candidate
  }
  return `LPA-${randomBytes(6).toString('hex').toUpperCase()}`
 }
 const mapWorkstation=(r,includeCode=false)=>r?{
  id:r.id,
  agencyId:r.agencyId,
  agencyName:r.agencyName||agency(r.agencyId)?.name||'',
  userId:r.userId,
  userName:r.userName,
  userLogin:r.userLogin,
  fingerprint:r.fingerprint,
  os:r.os,
  arch:r.arch,
  browser:r.browser,
  deviceLabel:r.deviceLabel,
  installerType:r.installerType,
  status:r.status,
  hasActivationCode:!!r.activationCode,
  ...(includeCode?{activationCode:r.activationCode||null}:{}),
  activatedAt:r.activatedAt||null,
  revokedAt:r.revokedAt||null,
  createdAt:r.createdAt,
  lastSeenAt:r.lastSeenAt
 }:null
 const registerWorkstation=(user,data={})=>{
  const fp=String(data?.fingerprint||'').trim().slice(0,120)
  requireValue(fp.length>=6,'Empreinte de poste invalide (6 caractères minimum).')
  const os=String(data?.os||'Inconnu').trim().slice(0,60)||'Inconnu'
  const arch=String(data?.arch||'').trim().slice(0,40)
  const browser=String(data?.browser||'').trim().slice(0,80)
  const deviceLabel=String(data?.deviceLabel||`${os}${browser?' · '+browser:''}`).trim().slice(0,120)
  const installerType=['windows-exe','android-apk','macos-pwa','linux-pwa','ios-pwa','pwa'].includes(data?.installerType)?data.installerType:'pwa'
  const now=new Date().toISOString()
  return write(()=>{
   const existing=db.prepare('SELECT * FROM workstations WHERE agencyId=? AND fingerprint=?').get(user.agencyId,fp)
   if(existing){
    db.prepare('UPDATE workstations SET userId=?,userName=?,userLogin=?,os=?,arch=?,browser=?,deviceLabel=?,installerType=?,lastSeenAt=? WHERE id=?')
     .run(user.id,user.name,user.login,os,arch,browser,deviceLabel,installerType,now,existing.id)
    const updated=db.prepare('SELECT * FROM workstations WHERE id=?').get(existing.id)
    return {workstation:mapWorkstation(updated,false),created:false}
   }
   const res=db.prepare(`INSERT INTO workstations(agencyId,userId,userName,userLogin,fingerprint,os,arch,browser,deviceLabel,installerType,status,createdAt,lastSeenAt)
    VALUES(?,?,?,?,?,?,?,?,?,?,'pending',?,?)`)
    .run(user.agencyId,user.id,user.name,user.login,fp,os,arch,browser,deviceLabel,installerType,now,now)
   log(user.login,'Poste enregistré',`${deviceLabel} (${os})`)
   const created=db.prepare('SELECT * FROM workstations WHERE id=?').get(res.lastInsertRowid)
   return {workstation:mapWorkstation(created,false),created:true}
  })
 }
 const getWorkstationStatus=(user,fingerprint)=>{
  const fp=String(fingerprint||'').trim().slice(0,120)
  if(!fp)return {workstation:null}
  const row=db.prepare('SELECT * FROM workstations WHERE agencyId=? AND fingerprint=?').get(user.agencyId,fp)
  return {workstation:mapWorkstation(row,false)}
 }
 const listWorkstations=()=>{
  const rows=db.prepare(`
   SELECT w.*, a.name AS agencyName
   FROM workstations w
   LEFT JOIN agencies a ON w.agencyId=a.id
   ORDER BY CASE w.status WHEN 'pending' THEN 0 WHEN 'activated' THEN 1 ELSE 2 END, w.lastSeenAt DESC
  `).all()
  return rows.map(r=>mapWorkstation(r,true))
 }
 const generateWorkstationCode=(actor,id)=>{
  const row=db.prepare('SELECT * FROM workstations WHERE id=?').get(id)
  requireValue(row,'Poste introuvable.',404)
  requireValue(row.status!=='revoked','Ce poste a été révoqué. Réactivez-le ou enregistrez un nouveau poste.',409)
  const code=makeUniqueCode()
  db.prepare('UPDATE workstations SET activationCode=? WHERE id=?').run(code,id)
  log(actor,'Code d’activation poste généré',`${row.deviceLabel} · ${row.userLogin}`)
  const updated=db.prepare('SELECT w.*, a.name AS agencyName FROM workstations w LEFT JOIN agencies a ON w.agencyId=a.id WHERE w.id=?').get(id)
  return {workstation:mapWorkstation(updated,true),activationCode:code}
 }
 const activateWorkstation=(user,data={})=>{
  const fp=String(data?.fingerprint||'').trim().slice(0,120)
  const code=String(data?.code||'').trim().toUpperCase()
  requireValue(fp.length>=6,'Empreinte de poste requise.')
  requireValue(code.length>=8&&code.length<=64,'Code d’activation invalide.')
  return write(()=>{
   const row=db.prepare('SELECT * FROM workstations WHERE agencyId=? AND fingerprint=?').get(user.agencyId,fp)
   requireValue(row,'Poste non enregistré. Actualisez la page pour l’enregistrer.',404)
   requireValue(row.status!=='revoked','Ce poste a été révoqué par le Super Admin.',403)
   requireValue(row.activationCode,'Aucun code d’activation n’a encore été généré par le Super Admin pour ce poste.',409)
   const a=Buffer.from(row.activationCode,'utf8')
   const b=Buffer.from(code,'utf8')
   const match=a.length===b.length && timingSafeEqual(a,b)
   requireValue(match,'Code d’activation incorrect pour ce poste.',403)
   const now=new Date().toISOString()
   db.prepare("UPDATE workstations SET status='activated',activatedAt=?,lastSeenAt=? WHERE id=?").run(now,now,row.id)
   log(user.login,'Poste activé',`${row.deviceLabel} (${row.os})`)
   const updated=db.prepare('SELECT * FROM workstations WHERE id=?').get(row.id)
   return {ok:true,workstation:mapWorkstation(updated,false)}
  })
 }
 const revokeWorkstation=(actor,id)=>{
  const row=db.prepare('SELECT * FROM workstations WHERE id=?').get(id)
  requireValue(row,'Poste introuvable.',404)
  requireValue(row.status!=='revoked','Ce poste est déjà révoqué.',409)
  const now=new Date().toISOString()
  db.prepare("UPDATE workstations SET status='revoked',revokedAt=? WHERE id=?").run(now,id)
  log(actor,'Poste révoqué',`${row.deviceLabel} · ${row.userLogin}`)
  return {ok:true,id,status:'revoked',revokedAt:now}
 }
 function overview(){
   const rows=db.prepare(`SELECT a.id,a.name,a.active,count(u.id) AS members,
     coalesce(sum(u.active),0) AS enabled,coalesce(sum(u.active AND u.role IN ('manager','superadmin')),0) AS managers
     FROM agencies a LEFT JOIN users u ON a.id=u.agencyId GROUP BY a.id ORDER BY a.id`).all()
   const subscriptions=new Map(db.prepare('SELECT * FROM subscriptions').all().map(s=>[s.agencyId,s]))
   const since=new Date(Date.now()-86400000).toISOString()
   const failures=db.prepare("SELECT count(*) AS n FROM events WHERE action='Connexion refusée' AND date>=?").get(since).n
   const sessions=db.prepare('SELECT count(DISTINCT userId) AS n FROM sessions WHERE expires>?').get(Date.now()).n
   const workstations=listWorkstations()
   return {demo:!production,asOf:day(Date.now()),failures,sessions,
     workstations,
     pendingWorkstations:workstations.filter(w=>w.status==='pending').length,
     agencies:rows.map(a=>({...a,active:!!a.active,service:service(a.id),subscription:subscriptions.get(a.id)||null})),
     events:db.prepare('SELECT date,actor,action,target FROM events ORDER BY seq DESC LIMIT 6').all()}
 }
 function route(path,method,actor,data,clientFor){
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
   if(path==='/api/admin/workstations'){
    requireValue(method==='GET','Méthode non autorisée.',405)
    return {workstations:listWorkstations()}
   }
   const wsGenMatch=path.match(/^\/api\/admin\/workstations\/([1-9]\d*)\/generate-code$/)
   if(wsGenMatch){
    requireValue(method==='POST','Méthode non autorisée.',405)
    const id=Number(wsGenMatch[1])
    requireValue(Number.isSafeInteger(id),'Poste introuvable.',404)
    return write(()=>generateWorkstationCode(actor,id))
   }
   const wsRevokeMatch=path.match(/^\/api\/admin\/workstations\/([1-9]\d*)\/revoke$/)
   if(wsRevokeMatch){
    requireValue(method==='POST','Méthode non autorisée.',405)
    const id=Number(wsRevokeMatch[1])
    requireValue(Number.isSafeInteger(id),'Poste introuvable.',404)
    return write(()=>revokeWorkstation(actor,id))
   }
   const match=path.match(/^\/api\/admin\/subscriptions\/([1-9]\d*)$/)
   requireValue(match,'Ressource introuvable.',404)
   const id=Number(match[1])
   requireValue(Number.isSafeInteger(id)&&agency(id),'Agence introuvable.',404)
   if(method==='GET')return {proforma:latestProforma(id),signatory:process.env.PROFORMA_SIGNATORY||'',history:db.prepare('SELECT * FROM subscription_history WHERE agencyId=? ORDER BY revision DESC').all(id).map(r=>({...JSON.parse(r.details),at:r.at,actor:r.actor}))}
   requireValue(method==='PUT','Méthode non autorisée.',405)
   const client=typeof data.plan==='string'&&data.plan.trim()==='Annuel'&&data.status==='Actif'?clientFor?.(id):null
   return write(()=>record(actor,id,data,client))
 }
 const getSubscriptionReceipt=(agencyId)=>{
  const ag=agency(agencyId)
  if(!ag)return null
  const sub=current(agencyId)
  if(!sub)return {agency:ag,subscription:null,receipt:null,history:[]}
  const history=db.prepare('SELECT * FROM subscription_history WHERE agencyId=? ORDER BY revision DESC LIMIT 12').all(agencyId)
   .map(r=>({...JSON.parse(r.details),at:r.at,actor:r.actor}))
  const latestAt=history[0]?.at || new Date().toISOString()
  return {
   agency:ag,
   subscription:sub,
   proforma:sub.plan==='Annuel'?latestProforma(agencyId):null,
   receipt:sub.plan==='Annuel'?null:{
    reference:`SUB-${String(agencyId).padStart(4,'0')}-R${String(sub.revision||1).padStart(3,'0')}`,
    issuedAt:latestAt,
    plan:sub.plan,
    amount:sub.amount,
    currency:'FCFA',
    status:sub.status,
    renewal:sub.renewal,
    period:'Mensuel'
   },
   history
  }
 }
 return {
   service,chooseService,route,key,mark,register,record,current,syncOverdue,unsuspendAgency,recordWebhookPayment,
   listActivations,createActivation,revokeActivation,
   registerWorkstation,getWorkstationStatus,listWorkstations,generateWorkstationCode,activateWorkstation,revokeWorkstation,
   getSubscriptionReceipt
 }
}