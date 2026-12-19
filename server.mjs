import {financeSchema,validateFinance} from './finance.mjs'
import {expenseSchema,validateExpense,buildAccountingReport} from './accounting.mjs'
import {logisSchema,logisNumericFields,logisDateFields,logisChoices,validateLogis} from './logis-domain.mjs'
import {prospectsSchema,prospectChoices,prospectNumericFields,validateProspect} from './logis-engine.mjs'
import {sanitizeScannerConfig,publicScannerConfig,extractIdentity,createScannerSessionManager} from './scanner-service.mjs'
import {EDITIONS,DEFAULT_LICENSE,sanitizeEnterpriseConfig,publicEnterpriseConfig,verifyLicenseKey} from './licensing.mjs'
import {sanitizeUpdaterConfig,checkGithubUpdates,downloadAndVerifyAsset,getCurrentAppVersion,resolvePackageForPlatform,sanitizeUpdateForClient} from './updater-service.mjs'
import {createConformite} from './conformite.mjs'
import {validateTarifs} from './tarifs.mjs'
import {verifyPaystack} from './paystack.mjs'
import { DEFAULT_SAAS_PLANS } from './platform-store.mjs'
import { createBackupService } from './backup.mjs'
import {createRgpd} from './rgpd.mjs'
import {existsSync} from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { createAuth } from './auth.mjs'
import { readFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { seed } from './seed.mjs'

const production = process.env.NODE_ENV === 'production'
const day=ms=>new Date(ms).toISOString().slice(0,10)
const {DB_PATH = production ? 'agency.sqlite' : 'data.sqlite', HOST = '127.0.0.1', PORT = 5173} = process.env
process.umask(0o077)
function check(ok, message, status = 422) {
  if (!ok) throw Object.assign(Error(message), {status})
}
async function rawBody(req,kind) {
  const chunks = []
  let size = 0
  const maxKb = kind==='backup' ? 8*1024 : (kind==='inspections'||kind==='scanner') ? 6*1024 : kind==='contacts' ? 2*1024 : 128
  for await (const chunk of req) {
    size += chunk.length
    check(size <= maxKb * 1024, 'Requête trop volumineuse.', 413)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
async function body(req,kind) {
  const buf = await rawBody(req,kind)
  let value
  try { value = JSON.parse(buf.toString()) } catch {}
  check(value && typeof value === 'object' && !Array.isArray(value), 'Objet JSON requis.', 400)
  return value
}
const types = {
  '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript',
  '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg', '.webp':'image/webp', '.woff':'font/woff', '.woff2':'font/woff2', '.ico':'image/x-icon',
  '.webmanifest':'application/manifest+json', '.pdf':'application/pdf'
}
async function serveFile(res, path) {
  const file = path === '/' ? '/index.html' : path
  check(/^\/[\w./-]+$/.test(file) && !file.includes('..') && Object.hasOwn(types, extname(file)), 'Page introuvable.',404)
  const data = await readFile(new URL('./public' + file, import.meta.url))
  res.setHeader('Content-Type', types[extname(file)])
  res.setHeader('Cache-Control','no-cache')
  res.end(data)
}

const workflow = {
  visits:'propertyId clientId leaseId? date time duration type status agent notes?',
  inspections:'leaseId type date agent notes? water? electricity? keys status items',
  quotes:'leaseId date agent status notes? items',
  deposits:'leaseId date amount method reference agent',
  settlements:'leaseId date amount reference notes? agent',
  returns:'leaseId date method reference agent'
}
const schema = {
  contacts:'name role phone email? address? identity? idType? idNumber? idExpiry? birthDate? nationality? gender? idFrontImage? idBackImage?',
  properties:'name type address city rooms salons? bedrooms? kitchens? bathrooms? terraces? unitCount? latitude? longitude? area? rent ownerId',
  leases:'propertyId tenantId start end rent deposit advance dueDay notes?',
  mandates:'propertyId? ownerId? scope? start end commission notes?',
  developments:'name city reference? area ownerId',
  lots:'developmentId number area price status clientId? reference?',
  payments:'leaseId month amount date method reference? agent',
  agency:'name phone address email agent license? tarifs?',
  ...financeSchema,
  ...expenseSchema,
  ...logisSchema,
  ...prospectsSchema,
  ...workflow
}
const kinds = Object.keys(schema)
const adminKinds = ['backup', 'conformite', 'rgpd', 'audit', 'accounting', 'finance']

const N = { read: 0, write: 0, del: 0 }
const R = { read: 1, write: 0, del: 0 }
const W = { read: 1, write: 1, del: 0 }
const F = { read: 1, write: 1, del: 1 }

const rolePermissions = {
  superadmin: Object.fromEntries([...kinds, ...adminKinds].map(k => [k, F])),
  manager: Object.fromEntries([...kinds, ...adminKinds].map(k => [k, F])),
  agent: Object.assign(
    Object.fromEntries(adminKinds.map(k => [k, N])),
    Object.fromEntries(kinds.map(k => [k, W])),
    { agency: R, reconciliations: N, payouts: N, cashboxes: R }
  ),
  viewer: Object.assign(
    Object.fromEntries(adminKinds.map(k => [k, N])),
    Object.fromEntries(kinds.map(k => [k, R])),
    { reconciliations: N, payouts: N }
  ),
  comptable: (function() {
    const base = Object.assign(
      Object.fromEntries(adminKinds.map(k => [k, N])),
      Object.fromEntries(kinds.map(k => [k, R]))
    )
    for (const k of ['payments', 'reconciliations', 'payouts', 'cashboxes', 'recoveries']) base[k] = W
    base['expenses'] = F
    base['agency'] = R
    base['mandates'] = R
    base['accounting'] = R
    base['finance'] = W
    base['audit'] = R
    return base
  })(),
  caisse: (function() {
    const base = Object.assign(
      Object.fromEntries(adminKinds.map(k => [k, N])),
      Object.fromEntries(kinds.map(k => [k, R]))
    )
    const writeKinds = ['payments', 'deposits', 'settlements', 'returns', 'expenses', 'cashboxes']
    for (const k of kinds) if (writeKinds.includes(k)) base[k] = W
    base['agency'] = R
    base['mandates'] = R
    base['reconciliations'] = N
    base['payouts'] = N
    return base
  })(),
  juriste: (function() {
    const base = Object.assign(
      Object.fromEntries(adminKinds.map(k => [k, N])),
      Object.fromEntries(kinds.map(k => [k, R]))
    )
    for (const k of ['mandates', 'properties', 'lots', 'developments', 'recoveries']) base[k] = W
    base['reconciliations'] = N
    base['payouts'] = N
    return base
  })(),
  foncier: (function() {
    const base = Object.assign(
      Object.fromEntries(adminKinds.map(k => [k, N])),
      Object.fromEntries(kinds.map(k => [k, R]))
    )
    for (const k of ['properties', 'lots', 'developments', 'mandates']) base[k] = F
    for (const k of ['contacts', 'leases']) base[k] = W
    base['reconciliations'] = N
    base['payouts'] = N
    return base
  })(),
  inspecteur: (function() {
    const base = Object.assign(
      Object.fromEntries(adminKinds.map(k => [k, N])),
      Object.fromEntries(kinds.map(k => [k, R]))
    )
    for (const k of ['inspections', 'visits', 'tickets']) base[k] = F
    base['reconciliations'] = N
    base['payouts'] = N
    return base
  })()
}

function can(kind, perm, user) {
  const perms = rolePermissions[user?.role] || {}
  const p = perms[kind]
  return p ? p[perm] || 0 : 0
}

function createStore(path, agencyName, demo, binding, cloud = false) {
const exists=path!==':memory:'&&existsSync(path)
check(binding && !(binding.initialized===1 && !exists),'Base liée introuvable. Vérifiez la restauration.',503)
const db = new DatabaseSync(path)
const linkedFile=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='agency_binding'").get()
if(linkedFile){
  const saved=db.prepare("SELECT * FROM agency_binding").get()
  check(saved?.agencyId===binding.agencyId&&saved.uuid===binding.uuid,'L’identité de la base ne correspond pas à cette agence.',503)
}else{
  check(binding.initialized!==1&&(!exists||binding.initialized===-1),'Fichier non associé à cette agence.',503)
}
db.exec(`
 PRAGMA busy_timeout = 5000;
 PRAGMA journal_mode = ${cloud ? 'DELETE' : 'WAL'};
 PRAGMA synchronous = FULL;
 CREATE TABLE IF NOT EXISTS records (
   kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
   PRIMARY KEY(kind, id)
 );
 CREATE TABLE IF NOT EXISTS receipts (
   seq INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT UNIQUE, payload TEXT, paymentId TEXT UNIQUE NOT NULL
 );
 CREATE TABLE IF NOT EXISTS idempotency_keys (
   kind TEXT NOT NULL, token TEXT NOT NULL, payload TEXT NOT NULL, recordId TEXT NOT NULL,
   PRIMARY KEY(kind, token)
 );
 CREATE TABLE IF NOT EXISTS audit (
   seq INTEGER PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP, action TEXT, kind TEXT, id TEXT
 );
 CREATE TABLE IF NOT EXISTS scanner_settings (
   id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL CHECK(json_valid(data))
 );
 CREATE TABLE IF NOT EXISTS scanner_scans (
   id INTEGER PRIMARY KEY AUTOINCREMENT, createdAt TEXT NOT NULL, actor TEXT, category TEXT NOT NULL,
   label TEXT, source TEXT, confidence REAL, extracted TEXT, image TEXT
 );
 CREATE TABLE IF NOT EXISTS enterprise_settings (
   id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL CHECK(json_valid(data))
 );
 CREATE TABLE IF NOT EXISTS enterprise_license (
   id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL CHECK(json_valid(data))
 );
 CREATE TABLE IF NOT EXISTS updater_settings (
   id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL CHECK(json_valid(data))
 );
`)

if(!db.prepare("PRAGMA table_info(audit)").all().some(c=>c.name==='actor'))
  db.exec('ALTER TABLE audit ADD COLUMN actor TEXT')

function transaction(fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
const selectAll = db.prepare('SELECT data FROM records WHERE kind=? ORDER BY rowid')
const selectById = db.prepare('SELECT data FROM records WHERE kind=? AND id=?')
const save = db.prepare('INSERT INTO records VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data')
const list = kind => selectAll.all(kind).map(r => JSON.parse(r.data))
function get(kind, id) {
  const result = selectById.get(kind,String(id))
  check(result, 'Enregistrement introuvable.', 404)
  return JSON.parse(result.data)
}
const state = () => Object.fromEntries(kinds.map(k => [k, list(k)]))

const choices = {
  role:['Locataire','Propriétaire','Prospect'],
  'properties.type':['Appartement','Villa','Studio','Commerce','Maison','Immeuble'],
  'lots.status':['Disponible','Réservé','Vendu'],
  'payments.method':['Espèces','Wave','Orange Money','MTN Money','Moov Money','Paystack','Virement','Chèque'],
  'deposits.method':['Espèces','Wave','Orange Money','MTN Money','Moov Money','Virement','Chèque','Aucun versement'],
  'returns.method':['Espèces','Wave','Orange Money','MTN Money','Moov Money','Virement','Chèque'],
  'visits.type':['Visite commerciale','Entrée','Pré-état des lieux','Sortie','Contrôle','Travaux'],
  'visits.status':['Planifiée','Effectuée','Annulée'],
  'inspections.type':['Entrée','Sortie'],
  'inspections.status':['Brouillon','Validé'],
  'quotes.status':['Brouillon','Validé'],
  ...logisChoices,
  ...prospectChoices
}
const refs = {ownerId:'contacts',tenantId:'contacts',clientId:'contacts',propertyId:'properties',developmentId:'developments',leaseId:'leases'}
const numeric = ['paymentId','area','rooms','salons','bedrooms','kitchens','bathrooms','terraces','unitCount','latitude','longitude','commission','rent','deposit','advance','dueDay','price','amount','keys','duration',...logisNumericFields,...prospectNumericFields,...Object.keys(refs)]
function fields(kind,id,source) {
  const row = {id}
  for (const spec of schema[kind].split(' ')) {
    const field = spec.replace('?','')
    let v = source[field]
    if (typeof v === 'string') v = v.trim()
    if (v == null || v === '') {
      check(spec.endsWith('?'), 'Tous les champs obligatoires doivent être renseignés.')
      continue
    }
    if(field==='tarifs') v=validateTarifs(v); else if (field==='items') {
      check(Array.isArray(v),'Liste de lignes requise.')
    } else if (numeric.includes(field)) {
      check(typeof v === 'number' || typeof v === 'string', 'Nombre attendu.')
      v = Number(v)
      if (field === 'latitude') {
        check(Number.isFinite(v) && v >= -90 && v <= 90, 'Latitude invalide (-90 à 90).')
      } else if (field === 'longitude') {
        check(Number.isFinite(v) && v >= -180 && v <= 180, 'Longitude invalide (-180 à 180).')
      } else {
        check(Number.isFinite(v) && v <= Number.MAX_SAFE_INTEGER && v >= 0 &&
          (['area','commission'].includes(field) || Number.isSafeInteger(v)), 'Nombre invalide ou négatif.')
      }
      if (refs[field]) get(refs[field],v)
      if (['rent','rooms','area','unitCount'].includes(field) || (kind==='payments' && field==='amount')) check(v>0, 'Valeur positive requise.')
    } else {
      const maxLen = (field === 'idFrontImage' || field === 'idBackImage') ? 500000 : (field === 'notes' ? 8000 : 500)
      check(typeof v === 'string' && v.length <= maxLen, 'Texte invalide ou trop long.')
      if (field === 'idFrontImage' || field === 'idBackImage') {
        check(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v), 'Format d’image de pièce d’identité non supporté.')
      }
      const options=choices[kind+'.'+field] ?? choices[field]
      if (options) check(options.includes(v), 'Option invalide.')
      if (['start','end','date',...logisDateFields].includes(field)) {
        check(/^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) &&
          new Date(v).toISOString().slice(0,10) === v,'Date invalide.')
      }
      if (field === 'email') check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v),'Courriel invalide.')
    }
    row[field] = v
  }
  return row
}
function covers(lease,month) {
  return month >= lease.start.slice(0,7) && month <= lease.end.slice(0,7)
}
const today = () => new Date().toISOString().slice(0,10)
function active(lease) {
  return lease.start <= today() && today() <= lease.end
}
function validate(kind,r,old) {
  if (r.ownerId) check(get('contacts',r.ownerId).role === 'Propriétaire','Propriétaire requis.')
  if (r.tenantId) check(get('contacts',r.tenantId).role === 'Locataire','Locataire requis.')
  if (kind === 'contacts' && old && old.role !== r.role) {
    for (const k of ['properties','developments','leases'])
      check(!list(k).some(x=>x.ownerId===r.id || x.tenantId===r.id),'Ce contact est déjà lié à un dossier.')
  }
  if (kind === 'leases') {
    check(r.start < r.end,'La fin doit suivre la date de début.')
    check(!list(kind).some(x=>x.id !== r.id && x.propertyId === r.propertyId &&
      x.start <= r.end && x.end >= r.start),'Un contrat existe déjà sur cette période pour ce bien.')
  }
  if (kind === 'mandates') {
    check(r.start < r.end,'La fin doit suivre la date de début.')
    check(r.ownerId || r.propertyId,'Sélectionnez un propriétaire ou un bien immobilier.')
    if (r.propertyId && !r.ownerId) r.ownerId = get('properties', r.propertyId).ownerId
    if (!r.scope) r.scope = r.propertyId ? 'property' : 'owner_all'
    if (r.scope === 'owner_all' || !r.propertyId) {
      r.scope = 'owner_all'
      check(!list('mandates').some(x=>x.id !== r.id && (x.scope === 'owner_all' || !x.propertyId) && x.ownerId === r.ownerId &&
        x.start <= r.end && x.end >= r.start),'Un mandat global existe déjà sur cette période pour ce propriétaire.')
    } else {
      check(!list('mandates').some(x=>x.id !== r.id && x.propertyId === r.propertyId &&
        x.start <= r.end && x.end >= r.start),'Un contrat existe déjà sur cette période pour ce bien.')
    }
  }
  if (kind === 'leases') {
    if (old && (old.tenantId!==r.tenantId || old.propertyId!==r.propertyId)) {
      for (const k of Object.keys(workflow)) check(!linked(k,r.id),'Ce bail a des dossiers associés. Le bien et le locataire sont verrouillés.',409)
    }
    const deposit = linked('deposits',r.id)
    if (deposit) check(r.deposit>=deposit.amount,'Dépôt inférieur au montant déjà reçu.',409)
    check(r.dueDay >= 1 && r.dueDay <= 28, 'Échéance du 1 au 28.')
    const propertyType = get('properties',r.propertyId).type
    const isResidential = ['Appartement', 'Villa', 'Studio', 'Maison'].includes(propertyType)
    if (isResidential) {
      check(r.deposit <= 2*r.rent && r.advance <= 2*r.rent,'Pour les biens résidentiels, le dépôt et l’avance sont limités chacun à deux mois de loyer.')
    }
    if (old) for (const p of list('payments')) if (p.leaseId === r.id)
      check(old.tenantId === r.tenantId && old.rent === r.rent && old.propertyId === r.propertyId && covers(r,p.month),
        'Modification incompatible avec les reçus déjà émis.')
    check(!list('leases').some(l => l.tenantId === r.tenantId && l.id !== r.id && l.start <= r.end && l.end >= r.start),
      'Ce locataire a déjà un bail qui se chevauche avec les dates sélectionnées.')
  }
  const propertyId = kind === 'properties' ? r.id : r.propertyId
  if (kind === 'properties') {
    if (old && r.ownerId && old.ownerId !== r.ownerId) {
      const hasActiveLease = list('leases').some(l => l.propertyId === r.id && active(l))
      check(!hasActiveLease, 'Impossible de changer de propriétaire : ce bien a un bail en cours.',409)
    }
    if (old && old.ownerId !== r.ownerId) {
      check(!['leases','mandates'].some(k=>list(k).some(x=>x.propertyId===r.id)),
        'Changement de propriétaire impossible tant qu\'un bail ou un mandat reste associé, même échu.',409)
    }
  }
  if (kind==='mandates') check(r.commission<=100,'Commission supérieure à 100 %.')
  if (kind==='lots') {
    if(r.status==='Vendu')check(r.price>0&&r.clientId&&r.reference,'Une vente exige un acheteur, un prix positif et une référence foncière.')

    const others = list(kind).filter(x=>x.developmentId===r.developmentId && x.id!==r.id)
    check(!others.some(x=>x.number.toUpperCase()===r.number.toUpperCase()),'Ce numéro de lot existe déjà.')
    check(others.reduce((total,x)=>total+x.area,r.area) <= get('developments',r.developmentId).area + 1e-6,'La superficie totale dépasse celle du lotissement.')
  }
  if (kind==='developments') check(list('lots').filter(l=>l.developmentId===r.id).reduce((s,l)=>s+l.area,0)<=r.area+1e-6,'Superficie inférieure à celle des lots.')
}
function receive(r,token,payload) {
  check(get('agency',1).phone,'Renseignez les coordonnées de votre agence dans les paramètres avant le premier encaissement.')
  const lease = get('leases',r.leaseId)
  check(/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month) && covers(lease,r.month),'Mois hors de la période du bail.')
  check(r.date <= new Date().toISOString().slice(0,10),'Date de paiement future.')
  const property = get('properties',lease.propertyId)
  if(r.reference&&['Wave','Orange Money','MTN Money','Moov Money','Paystack','Virement'].includes(r.method)){
    const fold=v=>v.trim().toUpperCase()
    check(!list('payments').some(p=>p.method===r.method&&p.reference&&fold(p.reference)===fold(r.reference)),
      'Référence déjà enregistrée pour ce mode de paiement. Vérifiez le reçu existant.',409)
  }
  const paid = list('payments').filter(p=>p.leaseId===r.leaseId && p.month===r.month).reduce((s,p)=>s+p.amount,0)
  const balance = lease.rent - paid - r.amount
  check(balance>=0,'Le montant dépasse le solde de ce mois.',409)
  const mandate = list("mandates").find(m=>(m.propertyId===property.id || (m.ownerId===property.ownerId && (m.scope==='owner_all' || !m.propertyId))) && m.start<=r.date && m.end>=r.date) ?? null
  r.snapshot = {lease,property,mandate,balance,agency:get('agency',1),owner:get('contacts',property.ownerId),tenant:get('contacts',lease.tenantId)}
  const seq = db.prepare('INSERT INTO receipts(token,payload,paymentId) VALUES(?,?,?)').run(token,payload,String(r.id)).lastInsertRowid
  r.receipt = 'RL-' + r.date.slice(0,4) + '-' + String(seq).padStart(6,'0')
}
function mutate(kind,id,data,key,actor) {
  const old = id ? get(kind,id) : null
  if(Object.hasOwn(financeSchema,kind))check(!old&&data,'Écriture financière définitive.',405)
  check(kind!=='payments'|| !old,'Les reçus émis sont définitifs.',405)
  check(kind!=='agency'|| (old && data),'Agence unique.',405)
  if (old && workflow[kind]) guardChange(kind,old,data)
  if (kind==='cashboxes' && !data && old?.status==='Clôturée') check(false,'Une caisse clôturée ne peut pas être supprimée.',409)
  let row = old
  if (!data) {
    for (const [fk,target] of Object.entries(refs)) if (kind===target) {
      for (const k of kinds) if (schema[k].includes(fk))
        check(!list(k).some(x=>x[fk]===old.id),'Ce dossier est encore utilisé.',409)
    }
    db.prepare('DELETE FROM records WHERE kind=? AND id=?').run(kind,id)
  } else {
    const token = key || null
    if (!old && kind !== 'payments' && token) {
      const candidate = fields(kind, 0, {...old,...data})
      const payload = JSON.stringify({...candidate,id:undefined})
      const existing = db.prepare('SELECT payload,recordId FROM idempotency_keys WHERE kind=? AND token=?').get(kind,token)
      if (existing) {
        check(existing.payload===payload,'Clé déjà utilisée pour un autre enregistrement.',409)
        return {row:get(kind,existing.recordId),replay:true}
      }
    }
    const nextId = old?.id ?? db.prepare('UPDATE counters SET n=n+1 WHERE kind=? RETURNING n').get(kind).n
    row = fields(kind,nextId,{...old,...data})
    const payload = JSON.stringify({...row,id:undefined})
    validate(kind,row,old)
    if(Object.hasOwn(financeSchema,kind))validateFinance(kind,row,{get,list,check,actor})
    if(kind==='expenses')validateExpense(row,{get,list,check,actor,old})
    if(Object.hasOwn(logisSchema,kind))validateLogis(kind,row,old,{get,list,check,actor})
    if(kind==='prospects')validateProspect(row,old,{check,actor})
    if (workflow[kind]) validateWorkflow(kind,row,old,data)
    if (kind==='payments') {
      if (token) {
        const existing = db.prepare('SELECT * FROM receipts WHERE token=?').get(token)
        if (existing) {
          check(existing.payload===payload,'Clé déjà utilisée pour un autre encaissement.',409)
          return {row:get(kind,existing.paymentId),replay:true}
        }
      }
      if(row.method==='Paystack')row.verification=data.proof
      receive(row,token,payload)
    }
    save.run(kind,String(row.id),JSON.stringify(row))
    if (!old && kind !== 'payments' && token) {
      db.prepare('INSERT INTO idempotency_keys(kind,token,payload,recordId) VALUES(?,?,?,?)')
        .run(kind,token,payload,String(row.id))
    }
  }
  db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(data ? old?'update':'create':'delete',kind,row.id,actor)
  return {row}
}
transaction(()=>{
  db.exec('CREATE TABLE IF NOT EXISTS counters(kind TEXT PRIMARY KEY, n INTEGER)')
  const mode = production ? 2 : 1
  const version = db.prepare('PRAGMA application_id').get().application_id
  check(!version || version===mode,'Base de données incompatible avec le mode de lancement.')
  if (!version) {
    if (production && list('agency').length) throw Error('Choisissez une nouvelle base de production via DB_PATH.')
    db.exec('PRAGMA application_id = ' + mode)
  }
  if(!linkedFile){
    db.exec('CREATE TABLE agency_binding(agencyId INTEGER PRIMARY KEY,uuid TEXT UNIQUE NOT NULL)')
    db.prepare('INSERT INTO agency_binding VALUES(?,?)').run(binding.agencyId,binding.uuid)
  }
  const agency = [{id:1,name:agencyName,agent:'Gestionnaire',address:'',phone:'',email:''}]
  const existing = new Set(db.prepare('SELECT kind FROM counters').all().map(r=>r.kind))
  const fresh = !existing.size
  const migrateDemo = demo && !fresh && !Object.keys(workflow).some(k=>existing.has(k)) &&
    ['agency','properties','contacts','leases'].every(k=>isDeepStrictEqual(list(k),seed[k]))
  for (const k of kinds) {
    if (existing.has(k)) continue
    let rows = list(k)
    if (!rows.length) {
      if (fresh && !demo && k==='agency') rows=agency
      if ((fresh && demo) || (migrateDemo && workflow[k])) rows=seed[k]??[]
      for (const record of rows) {
        const row={...record}
        if (workflow[k]) validateWorkflow(k,row,null,row)
        save.run(k,String(row.id),JSON.stringify(row))
      }
    }
    db.prepare('INSERT INTO counters VALUES (?,?)').run(k,rows.reduce((n,r)=>Math.max(n,r.id),0))
  }
})

function linked(kind,leaseId,type) {
  const result=db.prepare(`SELECT data FROM records WHERE kind=? AND json_extract(data,'$.leaseId')=?
    AND (? IS NULL OR json_extract(data,'$.type')=?) LIMIT 1`).get(kind,leaseId,type??null,type??null)
  return result && JSON.parse(result.data)
}
function partySnapshot(lease) {
  const property=get('properties',lease.propertyId)
  return {lease,property,tenant:get('contacts',lease.tenantId),owner:get('contacts',property.ownerId),agency:get('agency',1)}
}
function rowText(value,required=false,max=500) {
  check(value==null || typeof value==='string','Texte attendu.')
  const text=value?.trim() ?? ''
  check(!required || text,'Ligne incomplète.')
  check(text.length<=max,'Texte trop long.')
  return text
}
function inspectionItem(item,final) {
  check(item && typeof item==='object' && !Array.isArray(item),'Élément invalide.')
  check(!item.hasPhoto,'Rechargez la fiche complète avec les photos avant de la modifier.')
  const room=rowText(item.room,final)
  const label=rowText(item.label,final)
  const notes=rowText(item.notes,false,8000)
  const condition=item.condition || 'À vérifier'
  check(['Bon','Usé','Dégradé','Manquant','À vérifier'].includes(condition),'État invalide.')
  check(!final || condition!=='À vérifier','Vérifiez chaque élément avant validation.')
  const result={room,label,notes,condition}
  if (item.photo!=null && item.photo!=='') {
    const prefix='data:image/jpeg;base64,'
    check(typeof item.photo==='string' && item.photo.startsWith(prefix),'Photo JPEG requise.')
    const src=item.photo.slice(prefix.length)
    check(src.length<=120*1024*4/3,'Chaque photo doit peser au maximum 120 Ko.')
    const bytes=Buffer.from(src,'base64')
    check(bytes.toString('base64')===src && bytes[0]===255 && bytes[1]===216 && bytes[2]===255 &&
      bytes.at(-2)===255 && bytes.at(-1)===217,'Photo JPEG invalide.')
    result.photo=item.photo
  }
  return result
}
function quoteItem(item,final,exit) {
  check(item && typeof item==='object' && !Array.isArray(item),'Ligne de devis invalide.')
  const {index,quantity,price,payer}=item
  check(Number.isInteger(index) && index>=0 && index<exit.items.length,'Élément absent de l’état des lieux de sortie.')
  check(Number.isSafeInteger(quantity) && quantity>0 && Number.isSafeInteger(price) && price>=0,'Prix ou quantité invalide.')
  check(['Locataire','Propriétaire','À déterminer'].includes(payer) && (!final || payer!=='À déterminer'),'Indiquez qui prend les travaux en charge.')
  const reason=rowText(item.reason,final && payer==='Locataire',8000)
  return {index,quantity,price,payer,reason,work:rowText(item.work,final)}
}
function guardChange(kind,old,data) {
  check(!['settlements','returns'].includes(kind) && old.status!=='Validé','Ce document définitif ne peut plus être modifié.',409)
  if (kind==='deposits') check(!linked('settlements',old.leaseId),'Décompte déjà établi.',409)
  if (kind==='inspections' && old.type==='Entrée') {
    check(linked('inspections',old.leaseId,'Sortie')?.status!=='Validé','Sortie déjà validée.',409)
  }
  if (data) check(old.revision===data.revision,'Cette fiche a changé. Rechargez-la avant de poursuivre.',409)
}
function validateWorkflow(kind,r,old,data) {
  r.revision=(old?.revision ?? 0)+1
  const lease=r.leaseId ? get('leases',r.leaseId) : null
  if (kind==='visits') {
    check(/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time),'Heure invalide.')
    check(r.duration>=5 && r.duration<=480,'Durée attendue entre 5 et 480 minutes.')
    check(!lease || (lease.propertyId===r.propertyId && lease.tenantId===r.clientId),'Le bien et le client doivent correspondre au bail.')
    return
  }
  const final=r.status!=='Brouillon'
  if (final) check(r.date<=new Date().toISOString().slice(0,10),'La date ne peut pas être future.')
  check(!old || (old.leaseId===r.leaseId && old.type===r.type),'Bail ou type incompatible avec la fiche existante.',409)
  const existing=linked(kind,r.leaseId,r.type)
  check(!existing || existing.id===r.id,'Ce dossier existe déjà pour ce bail.',409)
  if (kind==='deposits') {
    check(r.amount<=lease.deposit,'Le montant dépasse le dépôt prévu au bail.')
    return
  }
  if (kind==='returns') {
    const settlement=linked('settlements',r.leaseId)
    check(settlement && (settlement.refund>0 || settlement.extra>0),'Aucun montant à régler pour ce bail.')
    check(r.date>=settlement.date,'Le règlement précède le décompte.')
    r.amount=settlement.refund || settlement.extra
    r.type=settlement.refund ? 'Restitution' : 'Complément'
    return
  }
  if (final) r.snapshot=partySnapshot(lease)
  if (kind==='inspections') {
    if (r.type==='Entrée') {
      check(linked(kind,r.leaseId,'Sortie')?.status!=='Validé','Sortie déjà validée.',409)
    } else if (final) {
      const entry=linked(kind,r.leaseId,'Entrée')
      if (entry?.status==='Validé') check(r.date>=entry.date,'La sortie précède l’entrée.')
      else check(r.notes,'Justifiez l’absence d’état des lieux d’entrée validé.')
    }
    check(!final || r.items.length>0,'Ajoutez au moins un élément.')
    r.items=r.items.map(item=>inspectionItem(item,final))
    if(final){
      const key=i=>JSON.stringify([i.room.toLowerCase(),i.label.toLowerCase()])
      const present=new Set(r.items.map(key))
      check(present.size===r.items.length,'Précisez un nom unique pour chaque équipement de la pièce.')
      if(r.type==='Sortie'){
        const entry=linked(kind,r.leaseId,'Entrée')
        if(entry?.status==='Validé')check(entry.items.every(i=>present.has(key(i))),'Chaque équipement de l’entrée doit être vérifié à la sortie.')
      }
    }
    return
  }
  if (kind==='quotes') {
    const exit=linked('inspections',r.leaseId,'Sortie')
    check(exit?.status==='Validé','Validez d’abord l’état des lieux de sortie.')
    check(!final || r.date>=exit.date,'Le devis précède la sortie.')
    r.items=r.items.map(item=>quoteItem(item,final,exit))
    r.total=0
    r.tenantTotal=0
    for (const line of r.items) {
      const cost=line.quantity*line.price
      r.total+=cost
      if (line.payer==='Locataire') r.tenantTotal+=cost
    }
    check(Number.isSafeInteger(r.total),'Le montant total est trop élevé.')
    return
  }
  const deposit=linked('deposits',r.leaseId)
  const quote=linked('quotes',r.leaseId)
  check(deposit && quote?.status==='Validé','Enregistrez le dépôt et validez le devis avant le décompte.')
  check(data.depositRevision===undefined || data.depositRevision===deposit.revision,'Dépôt modifié entre-temps. Vérifiez les montants.',409)
  check(r.date>=deposit.date && r.date>=quote.date,'La date précède celle du dépôt ou du devis.')
  check(r.amount<=quote.tenantTotal,'Retenue supérieure à la part du locataire.')
  r.retained=Math.min(deposit.amount,r.amount)
  r.refund=deposit.amount-r.retained
  r.extra=r.amount-r.retained
  Object.assign(r.snapshot,{deposit,quote})
}

  const getScannerConfig = () => {
    const r = db.prepare('SELECT data FROM scanner_settings WHERE id=1').get()
    return sanitizeScannerConfig({}, r ? JSON.parse(r.data) : {})
  }
  const setScannerConfig = (input) => {
    const next = sanitizeScannerConfig(input, getScannerConfig())
    db.prepare('INSERT OR REPLACE INTO scanner_settings(id,data) VALUES(1,?)').run(JSON.stringify(next))
    return next
  }
  const listScans = () => db.prepare('SELECT id,createdAt,actor,category,label,source,confidence,extracted,image FROM scanner_scans ORDER BY id DESC LIMIT 60').all()
    .map(r => ({ ...r, extracted: r.extracted ? JSON.parse(r.extracted) : {} }))
  const addScan = ({ actor, category, label, source, confidence, extracted, image }) => {
    const createdAt = new Date().toISOString()
    const info = db.prepare('INSERT INTO scanner_scans(createdAt,actor,category,label,source,confidence,extracted,image) VALUES(?,?,?,?,?,?,?,?)')
      .run(createdAt, actor || '', category || 'document', String(label || '').slice(0, 200), source || 'local', Number(confidence) || 0, JSON.stringify(extracted || {}), image || '')
    return { id: Number(info.lastInsertRowid), createdAt, actor, category, label, source, confidence, extracted, image }
  }
  const deleteScan = (scanId) => {
    const info = db.prepare('DELETE FROM scanner_scans WHERE id=?').run(Number(scanId))
    check(info.changes > 0, 'Document scanné introuvable.', 404)
    return { ok: true, id: Number(scanId) }
  }

  const getEnterpriseConfig = () => {
    const r = db.prepare('SELECT data FROM enterprise_settings WHERE id=1').get()
    return sanitizeEnterpriseConfig({}, r ? JSON.parse(r.data) : {})
  }
  const setEnterpriseConfig = (input) => {
    const next = sanitizeEnterpriseConfig(input, getEnterpriseConfig())
    db.prepare('INSERT OR REPLACE INTO enterprise_settings(id,data) VALUES(1,?)').run(JSON.stringify(next))
    return next
  }
  const getEnterpriseLicense = () => {
    const r = db.prepare('SELECT data FROM enterprise_license WHERE id=1').get()
    return r ? JSON.parse(r.data) : { ...DEFAULT_LICENSE }
  }
  const setEnterpriseLicense = (licenseObj) => {
    db.prepare('INSERT OR REPLACE INTO enterprise_license(id,data) VALUES(1,?)').run(JSON.stringify(licenseObj))
    return licenseObj
  }
  const getUpdaterConfig = () => {
    const r = db.prepare('SELECT data FROM updater_settings WHERE id=1').get()
    return sanitizeUpdaterConfig({}, r ? JSON.parse(r.data) : {})
  }
  const setUpdaterConfig = (input) => {
    const next = sanitizeUpdaterConfig(input, getUpdaterConfig())
    db.prepare('INSERT OR REPLACE INTO updater_settings(id,data) VALUES(1,?)').run(JSON.stringify(next))
    return next
  }

  const store = {db, state,list,get,kinds,close:()=>db.close(),conformite:createConformite(db),
    audit:()=>db.prepare("SELECT seq,at,action,kind,id,actor FROM audit ORDER BY seq DESC LIMIT 1000").all(),
    write:(...args)=>transaction(()=>mutate(...args)),
    getScannerConfig, setScannerConfig, listScans, addScan, deleteScan,
    getEnterpriseConfig, setEnterpriseConfig, getEnterpriseLicense, setEnterpriseLicense,
    getUpdaterConfig, setUpdaterConfig
  }
  store.rgpd = createRgpd(db, {get,list,check})
  return store
}
export async function application(DB_PATH,cloud=false){
const auth = await createAuth({
  path:DB_PATH===':memory:' ? DB_PATH : DB_PATH+'.auth.sqlite', production,
  agencyName:production?'Mon agence':seed.agency[0].name, cloud
})
const agencies=new Map()
let scannerSessions
try {
function storeFor(user){
  const id=user.agencyId
  if(!agencies.has(id)){
    const path=DB_PATH===':memory:'||id===1 ? DB_PATH : DB_PATH+'.agency-'+id+'.sqlite'
    const store=createStore(path,auth.agency(id).name,id===1&&!production,auth.key(id),cloud)
    auth.mark(id)
    agencies.set(id,store)
  }
  return agencies.get(id)
}
storeFor({agencyId:1})
for(const {agencyId} of auth.unbound()){
  if(existsSync(DB_PATH+'.agency-'+agencyId+'.sqlite'))storeFor({agencyId})
  else auth.unused(agencyId)
}
const peers=new Map()
const publicHits=new Map()
scannerSessions=createScannerSessionManager(storeFor({agencyId:1}).db)
function clientIp(req){
  const fwd = process.env.VERCEL && typeof req.headers['x-forwarded-for']==='string' ? req.headers['x-forwarded-for'].split(',')[0].trim() : ''
  return fwd || req.socket?.remoteAddress || 'local'
}
function hitLimit(req, scope, limit){
  const now=Date.now()
  const key=`${scope}:${clientIp(req)}`
  const bucket=publicHits.get(key)||[]
  const recent=bucket.filter(t=>t>now-60000)
  check(recent.length<limit,'Trop de demandes. Réessayez dans une minute.',429)
  recent.push(now)
  publicHits.set(key,recent)
}
function isAllowedOrigin(origin, req){
  if(!origin||origin==='null')return false
  if(['capacitor://localhost','https://localhost','http://localhost'].includes(origin))return true
  try{return new URL(origin).host===req.headers.host}catch{return false}
}
function broadcast(agencyId,event) {
  for(const [res,peer] of peers){
    if(event && peer.agencyId!==agencyId)continue
    if(!auth.session(peer.req)){
      res.end('event: expired\ndata: {}\n\n')
      peers.delete(res)
    }else res.write(event?'data: '+JSON.stringify(event)+'\n\n':': ping\n\n')
  }
}
if(!cloud)setInterval(()=>broadcast(),5000).unref()
async function respond(req,res){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','same-origin')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Permissions-Policy','camera=(self), geolocation=(self), microphone=()')
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https://nominatim.openstreetmap.org; media-src 'self' blob:; connect-src 'self' https://nominatim.openstreetmap.org; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  const origin=req.headers.origin
  if(origin && isAllowedOrigin(origin, req)){
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key, X-User-Id')
    res.setHeader('Vary', 'Origin')
  }
  const url=new URL(req.url,'http://localhost')
  const pathname=url.pathname.length>5?url.pathname.replace(/\/+$/,''):url.pathname, method=req.method
  if(method==='OPTIONS'){
    check(!origin || isAllowedOrigin(origin, req), 'Origine non autorisée.', 403)
    res.statusCode=204
    return res.end()
  }
  if(!pathname.startsWith('/api/'))return serveFile(res,pathname)
  res.setHeader('Content-Type','application/json; charset=utf-8')
  const json=data=>res.end(JSON.stringify(data))
  const [, ,kind,id,...rest]=pathname.split('/')
  if(method==='GET'&&pathname==='/api/health'){
    return json({ok:true,status:'healthy',mode:production?'production':'demo',timestamp:new Date().toISOString()})
  }
  if(pathname==='/api/cron/backup'){
    check(method==='GET','Méthode non autorisée.',405)
    const secret=process.env.CRON_SECRET||''
    check(secret.length>=32,'Sauvegarde automatique non configurée.',503)
    const expected=Buffer.from('Bearer '+secret)
    const provided=Buffer.from(String(req.headers.authorization||''))
    check(provided.length===expected.length&&timingSafeEqual(provided,expected),'Accès refusé.',403)
    check(process.env.VAULT_KEY&&/^[a-f0-9]{64}$/i.test(process.env.VAULT_KEY),'Clé de chiffrement des sauvegardes invalide.',503)
    check(process.env.BLOB_READ_WRITE_TOKEN,'Stockage cloud Vercel Blob non configuré.',503)
    const backups=[]
    for(const [agencyId,agencyStore] of agencies){
      const backupSvc=createBackupService(agencyStore.db,{
        agencyName:agencyStore.get('agency',1)?.name||'Agence',
        agencyId,
        kinds:agencyStore.kinds
      })
      const saved=await backupSvc.createBackup({
        actor:'Sauvegarde automatique',
        encryptPassphrase:process.env.VAULT_KEY,
        type:'full'
      })
      backups.push({agencyId,key:saved.key,exportedAt:saved.exportedAt})
    }
    return json({ok:true,created:backups.length,backups})
  }
  if(kind==='webhook'&&pathname==='/api/webhook/paystack'){
    check(method==='POST','Méthode non autorisée.',405)
    check(/^application\/json(?:;|$)/i.test(req.headers['content-type']||''),'Format JSON requis.',415)
    const raw=await rawBody(req,'webhook')
    let payload
    try{payload=JSON.parse(raw.toString('utf8'))}catch{}
    check(payload && typeof payload==='object' && !Array.isArray(payload),'Objet JSON requis.',400)
    const signature=req.headers['x-paystack-signature']
    if(!signature)throw Object.assign(Error('Signature manquante.'),{status:401})
    const secret=process.env.PAYSTACK_SECRET_KEY
    if(!secret||typeof secret!=='string')throw Object.assign(Error('Serveur non configuré pour les webhooks.'),{status:503})
    const hmac=createHmac('sha256',secret)
    hmac.update(raw)
    const expected=hmac.digest('hex')
    const sigBuf=Buffer.from(String(signature))
    const expBuf=Buffer.from(expected)
    if(sigBuf.length!==expBuf.length||!timingSafeEqual(sigBuf,expBuf))throw Object.assign(Error('Signature invalide.'),{status:401})
    const event=payload?.event
    if(event==='charge.success'){
      auth.recordWebhookPayment(payload?.data)
    }
    return json({status:'success'})
  }
  if(method!=='GET'){
    check(!origin || (origin!=='null' && (req.headers['sec-fetch-site']==='same-origin' || isAllowedOrigin(origin, req))), 'Origine non autorisée.',403)
    check(!['cross-site','same-site'].includes(req.headers['sec-fetch-site']),'Origine non autorisée.',403)
    if(['POST','PUT','PATCH'].includes(method)){
      check(/^application\/json(?:;|$)/i.test(req.headers['content-type']||''),'Format JSON requis.',415)
    }
  }
  if(kind==='admin'&&req.headers['x-user-id'])check(String(auth.session(req)?.id)===req.headers['x-user-id'],'Compte de session modifié.',401)
  if(pathname==='/api/admin/leads' && method==='GET'){
    const adminUser=auth.session(req)
    check(adminUser,'Authentification requise.',401)
    check(adminUser.role==='superadmin','Accès réservé à l’administrateur.',403)
    const store1=storeFor({agencyId:1})
    const hasTable=store1.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='public_leads'").get()
    if(!hasTable) return json({leads:[]})
    const rows=store1.db.prepare('SELECT id,kind,data,at FROM public_leads ORDER BY id DESC LIMIT 200').all()
      .map(r=>({id:r.id,kind:r.kind,at:r.at,...JSON.parse(r.data)}))
    return json({leads:rows})
  }
  if(kind==='auth'||kind==='admin'){
    const data=method==='GET'?undefined:await body(req,kind)
    const result=await auth.handle(req,res,pathname,data)
    if(method!=='GET')broadcast()
    return json(result)
  }
  if(pathname==='/api/contact'||pathname==='/api/signup'){
    check(method==='POST','Méthode non autorisée.',405)
    hitLimit(req, 'public', 15)
  }
  if(pathname==='/api/contact'){
    check(method==='POST','Méthode non autorisée.',405)
    const data=await body(req,'messages')
    check(typeof data.name==='string'&&data.name.trim().length>=2&&data.name.trim().length<=150,'Nom requis.',422)
    check(typeof data.email==='string'&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email.trim()),'Courriel invalide.',422)
    check(typeof data.message==='string'&&data.message.trim().length>=5&&data.message.trim().length<=4000,'Message requis.',422)
    const store1=storeFor({agencyId:1})
    store1.db.exec('CREATE TABLE IF NOT EXISTS public_leads(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, data TEXT NOT NULL, at TEXT DEFAULT CURRENT_TIMESTAMP)')
    store1.db.prepare('INSERT INTO public_leads(kind,data) VALUES(?,?)').run('contact',JSON.stringify({name:data.name.trim(),email:data.email.trim(),telephone:String(data.telephone||'').trim().slice(0,40),agence:String(data.agence||'').trim().slice(0,150),message:data.message.trim()}))
    return json({status:'success',message:'Votre demande a bien été enregistrée. Notre équipe vous répondra sous 24 h ouvrées.'})
  }
  if(pathname==='/api/signup'){
    check(method==='POST','Méthode non autorisée.',405)
    const data=await body(req,'signup')
    check(typeof data.agenceName==='string'&&data.agenceName.trim().length>=2&&data.agenceName.trim().length<=150,'Nom de l’agence requis.',422)
    check(typeof data.responsable==='string'&&data.responsable.trim().length>=2&&data.responsable.trim().length<=150,'Nom du responsable requis.',422)
    check(typeof data.email==='string'&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email.trim()),'Courriel professionnel invalide.',422)
    check(typeof data.telephone==='string'&&data.telephone.trim().length>=6&&data.telephone.trim().length<=40,'Téléphone requis.',422)
    check(['essentiel','pro','entreprise'].includes(data.plan),'Formule invalide.',422)
    check(data.cgu===true&&data.confidentialite===true,'Acceptez les CGU et la politique de confidentialité.',422)
    const store1=storeFor({agencyId:1})
    store1.db.exec('CREATE TABLE IF NOT EXISTS public_leads(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, data TEXT NOT NULL, at TEXT DEFAULT CURRENT_TIMESTAMP)')
    const info=store1.db.prepare('INSERT INTO public_leads(kind,data) VALUES(?,?)').run('signup',JSON.stringify({
      agenceName:data.agenceName.trim(),responsable:data.responsable.trim(),email:data.email.trim().toLowerCase(),
      telephone:data.telephone.trim(),ville:String(data.ville||'').trim().slice(0,100),plan:data.plan,paymentMethod:String(data.paymentMethod||'').trim().slice(0,60)
    }))
    return json({status:'success',requestId:Number(info.lastInsertRowid),message:'Demande d’essai de 14 jours enregistrée. Vous recevrez vos accès d’activation par e-mail après vérification.'})
  }
  // Terminal Smartphone (Android / iOS) — appairage par jeton/PIN temporaire
  if(kind==='scanner' && id==='pair' && rest.length>=1){
    hitLimit(req, 'scanner-pair', 30)
    const code=decodeURIComponent(rest[0])
    const sess=scannerSessions.resolveSession(code)
    check(sess,'Session d’appairage introuvable ou expirée. Générez un nouveau QR Code sur le poste principal.',404)
    const pairStore=storeFor({agencyId:sess.agencyId})
    const cfg=pairStore.getScannerConfig()
    check(cfg.enabled && cfg.allowMobileTerminal,'Le terminal smartphone est désactivé dans la configuration de l’agence.',403)
    if(method==='GET' && rest.length===1){
      return json({
        ok:true, pin:sess.pin, category:sess.category, status:sess.status,
        expiresAt:sess.expiresAt,
        agencyName:pairStore.get('agency',1)?.name||'LOGIS PRO AFRICA',
        config:{defaultDocumentQuality:cfg.defaultDocumentQuality,maxPhotoKb:cfg.maxPhotoKb,ocrMode:cfg.ocrMode,freellmapiPort:cfg.freellmapiPort}
      })
    }
    if(method==='POST' && rest.length===2 && rest[1]==='upload'){
      check(sess.status==='waiting','Ce QR Code a déjà été utilisé. Générez une nouvelle session sur le poste principal.',409)
      const data=await body(req,'scanner')
      const imageDataUrl=typeof data.imageDataUrl==='string'?data.imageDataUrl:''
      if(imageDataUrl){
        check(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageDataUrl),'Format d’image non supporté (JPEG, PNG ou WebP requis).',422)
        const approxKb=Math.round((imageDataUrl.length*3/4)/1024)
        check(approxKb<=cfg.maxPhotoKb,`Image trop volumineuse (${approxKb} Ko > limite ${cfg.maxPhotoKb} Ko).`,413)
      }
      const category=['id_card','photo','document'].includes(data.category)?data.category:sess.category
      const rawText=typeof data.rawText==='string'?data.rawText.slice(0,4000):''
      const mrzText=typeof data.mrzText==='string'?data.mrzText.slice(0,1000):''
      const label=typeof data.label==='string'?data.label.trim().slice(0,200):''
      const extracted=category==='id_card'||mrzText||rawText
        ? await extractIdentity({imageDataUrl,rawText,mrzText,config:cfg})
        : {fields:{},source:'capture-mobile',confidence:1,warnings:[]}
      const storedScan=pairStore.addScan({
        actor:`${sess.actor} (Mobile)`,
        category,
        label:label||(category==='id_card'?'Carte d’identité scannée':category==='photo'?'Photo terrain':'Document scanné'),
        source:extracted.source,
        confidence:extracted.confidence,
        extracted:extracted.fields,
        image:cfg.keepOriginalImage?imageDataUrl:''
      })
      scannerSessions.completeSession(sess.token,{
        scanId:storedScan.id,
        category,
        label:storedScan.label,
        imageDataUrl:cfg.keepOriginalImage?imageDataUrl:'',
        extracted
      })
      broadcast(sess.agencyId,{kind:'scanner',method:'UPLOAD',scanId:storedScan.id})
      return json({ok:true,scanId:storedScan.id,extracted})
    }
    check(false,'Action terminal mobile non supportée.',404)
  }
  const user=auth.session(req)
  check(user,'Authentification requise.',401)
  check(!req.headers['x-user-id'] || req.headers['x-user-id']===String(user.id),'Compte de session modifié.',401)

  if(kind==='workstations'){
    if(id==='register' && method==='POST' && !rest.length){
      const data=await body(req,'agency')
      check(auth.session(req)?.id===user.id,'Session expirée.',401)
      const result=auth.workstations.register(user,data)
      if(result.created) broadcast()
      return json(result)
    }
    if(id==='status' && method==='GET' && !rest.length){
      const fp=url.searchParams.get('fingerprint')||''
      return json(auth.workstations.status(user,fp))
    }
    if(id==='activate' && method==='POST' && !rest.length){
      const data=await body(req,'agency')
      check(auth.session(req)?.id===user.id,'Session expirée.',401)
      const result=auth.workstations.activate(user,data)
      broadcast()
      return json(result)
    }
    check(false,'Route poste client introuvable.',404)
  }

  const store=storeFor(user)

  if(kind==='scanner'){
    if(id==='config' && !rest.length){
      if(method==='GET') return json(publicScannerConfig(store.getScannerConfig()))
      if(method==='PUT'){
        check(can('agency','write',user),'Configuration du scanner réservée aux responsables.',403)
        const data=await body(req,'scanner')
        check(auth.session(req)?.id===user.id,'Session expirée.',401)
        const updated=store.setScannerConfig(data)
        return json(publicScannerConfig(updated))
      }
      check(false,'Méthode non autorisée.',405)
    }
    if(id==='extract' && method==='POST' && !rest.length){
      const cfg=store.getScannerConfig()
      check(cfg.enabled,'Le module scanner/OCR est désactivé dans la configuration.',403)
      const data=await body(req,'scanner')
      const category=['id_card','photo','document'].includes(data.category)?data.category:'id_card'
      const canScan=can('contacts','write',user) || (category!=='id_card' && can('inspections','write',user))
      check(canScan,'Droits insuffisants.',403)
      const imageDataUrl=typeof data.imageDataUrl==='string'?data.imageDataUrl:''
      if(imageDataUrl){
        check(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageDataUrl),'Format d’image non supporté.',422)
        const approxKb=Math.round((imageDataUrl.length*3/4)/1024)
        check(approxKb<=cfg.maxPhotoKb,`Image trop volumineuse (${approxKb} Ko > limite ${cfg.maxPhotoKb} Ko).`,413)
      }
      const rawText=typeof data.rawText==='string'?data.rawText.slice(0,4000):''
      const mrzText=typeof data.mrzText==='string'?data.mrzText.slice(0,1000):''
      const extracted=await extractIdentity({imageDataUrl,rawText,mrzText,config:cfg})
      let scanId=null
      if(data.saveScan!==false){
        const saved=store.addScan({
          actor:user.name,
          category,
          label:String(data.label||(category==='id_card'?'Scan pièce d’identité':'Document scanné')).slice(0,200),
          source:extracted.source,
          confidence:extracted.confidence,
          extracted:extracted.fields,
          image:cfg.keepOriginalImage?imageDataUrl:''
        })
        scanId=saved.id
      }
      return json({ok:true,scanId,extracted})
    }
    if(id==='sessions'){
      if(method==='POST' && !rest.length){
        const cfg=store.getScannerConfig()
        check(cfg.enabled && cfg.allowMobileTerminal,'Le terminal mobile est désactivé dans la configuration.',403)
        const data=await body(req,'scanner')
        const category=['id_card','photo','document'].includes(data.category)?data.category:'id_card'
        const canScan=can('contacts','write',user) || (category!=='id_card' && can('inspections','write',user))
        check(canScan,'Droits insuffisants.',403)
        const sess=scannerSessions.createSession({
          agencyId:user.agencyId,
          userId:user.id,
          actor:user.name,
          category,
          ttlMinutes:cfg.sessionTtlMinutes,
          target:data.target||'wizard'
        })
        res.statusCode=201
        return json({
          ok:true,
          token:sess.token,
          pin:sess.pin,
          category:sess.category,
          expiresAt:sess.expiresAt,
          urlPath:`/scanner.html?token=${sess.token}`
        })
      }
      if(method==='GET' && rest.length===1){
        const sess=scannerSessions.resolveSession(decodeURIComponent(rest[0]))
        check(sess && sess.agencyId===user.agencyId && (sess.userId===user.id || can('agency','write',user)),'Session d’appairage introuvable ou expirée.',404)
        return json({status:sess.status,pin:sess.pin,category:sess.category,receivedAt:sess.receivedAt||null,expiresAt:sess.expiresAt,result:sess.result})
      }
      check(false,'Action session introuvable.',404)
    }
    if(id==='scans'){
      if(method==='GET' && !rest.length){
        check(can('contacts','read',user),'Droits insuffisants.',403)
        return json({scans:store.listScans()})
      }
      if(method==='DELETE' && rest.length===1){
        check(can('contacts','del',user),'Droits insuffisants.',403)
        return json(store.deleteScan(rest[0]))
      }
      check(false,'Action historique scanner introuvable.',404)
    }
    check(false,'Route scanner introuvable.',404)
  }

  if(kind==='enterprise'){
    if(id==='config' && !rest.length){
      if(method==='GET') return json(publicEnterpriseConfig(store.getEnterpriseConfig()))
      if(method==='PUT'){
        check(can('agency','write',user),'Configuration entreprise réservée aux responsables.',403)
        const data=await body(req,'agency')
        check(auth.session(req)?.id===user.id,'Session expirée.',401)
        const updated=store.setEnterpriseConfig(data)
        return json(publicEnterpriseConfig(updated))
      }
      check(false,'Méthode non autorisée.',405)
    }
    if(id==='license' && !rest.length){
      const secret=process.env.LICENSE_SECRET||process.env.VAULT_KEY||(production?'':'logis-pro-local-eval-key')
      if(method==='GET'){
        const lic=store.getEnterpriseLicense()
        const ed=Object.hasOwn(EDITIONS,lic.edition)?lic.edition:'Standard'
        const status=lic.signature?(secret?verifyLicenseKey(lic,secret):{valid:false,status:'invalid',reason:'Clé serveur manquante',readOnlyExportAllowed:true,edition:ed,limits:EDITIONS[ed].limits,features:EDITIONS[ed].features}):{valid:true,status:'active',readOnlyExportAllowed:true,edition:ed,limits:EDITIONS[ed].limits,features:EDITIONS[ed].features}
        return json({license:lic,verification:status,editions:EDITIONS})
      }
      if(method==='PUT'){
        check(can('agency','write',user),'Gestion des licences réservée aux responsables.',403)
        const data=await body(req,'agency')
        check(auth.session(req)?.id===user.id,'Session expirée.',401)
        if(data.signature){
          check(secret,'Clé LICENSE_SECRET requise en production pour vérifier les licences signées.',503)
          const v=verifyLicenseKey(data,secret)
          check(v.status!=='invalid','Signature de licence invalide.',422)
          const saved=store.setEnterpriseLicense(data)
          return json({license:saved,verification:v,editions:EDITIONS})
        }
        const edition=Object.hasOwn(EDITIONS,data.edition)?data.edition:'Standard'
        const org=String(data.organization||data.holder||store.get('agency',1)?.name||'Entreprise').trim().slice(0,150)
        const saved=store.setEnterpriseLicense({
          ...DEFAULT_LICENSE,
          licenseId:`EVAL-LOCAL-${edition.toUpperCase()}`,
          edition,
          organization:org,
          maxUsers:EDITIONS[edition].limits.maxUsers,
          maxAgencies:EDITIONS[edition].limits.maxAgencies,
          maxProperties:EDITIONS[edition].limits.maxProperties,
          issuedAt:new Date().toISOString(),
          activatedAt:new Date().toISOString().slice(0,10)
        })
        return json({license:saved,verification:{valid:true,status:'active',readOnlyExportAllowed:true,edition,limits:EDITIONS[edition].limits,features:EDITIONS[edition].features},editions:EDITIONS})
      }
      check(false,'Méthode non autorisée.',405)
    }
    check(false,'Route entreprise introuvable.',404)
  }

  if(kind==='subscription' && id==='receipt' && method==='GET' && !rest.length){
    const receipt=auth.subscriptionReceipt(user.agencyId)
    check(receipt,'Agence introuvable.',404)
    return json(receipt)
  }

  if(kind==='downloads' && method==='GET' && !rest.length && (id==='resolve' || id==='package')){
    const os=url.searchParams.get('os')||''
    const arch=url.searchParams.get('arch')||''
    const cfg=store.getUpdaterConfig()
    try{
      const rel=await checkGithubUpdates(cfg)
      const pkg=resolvePackageForPlatform(rel,{os,arch})
      if(id==='resolve'){
        return json({
          ok:true,
          available:pkg.available,
          installerType:pkg.installerType,
          os:pkg.os,
          arch:pkg.arch,
          version:pkg.version,
          fileName:pkg.fileName||null,
          size:pkg.size||0,
          sha256:pkg.sha256||null,
          downloadPath:pkg.available?`/api/downloads/package?os=${encodeURIComponent(os)}&arch=${encodeURIComponent(arch)}`:null
        })
      }
      check(pkg.available && pkg.downloadUrl,'Aucun installateur natif disponible pour ce système. Utilisez l’installation PWA.',404)
      const headers={'User-Agent':'LOGIS-PRO-AFRICA-Distribution/3.0'}
      if(process.env.GITHUB_TOKEN) headers.Authorization=`Bearer ${process.env.GITHUB_TOKEN}`
      const upstream=await fetch(pkg.downloadUrl,{headers,redirect:'follow'})
      check(upstream.ok,`Téléchargement temporairement indisponible (${upstream.status}).`,502)
      const safeName=String(pkg.fileName||'LogisProAfrica_Installer').replace(/[^\w.-]/g,'_')
      res.setHeader('Content-Type','application/octet-stream')
      res.setHeader('Content-Disposition',`attachment; filename="${safeName}"`)
      res.setHeader('Cache-Control','private, no-store')
      if(pkg.size>0) res.setHeader('Content-Length',String(pkg.size))
      const buf=Buffer.from(await upstream.arrayBuffer())
      return res.end(buf)
    }catch(err){
      if(err.status) throw err
      check(false,'Service de distribution temporairement indisponible.',502)
    }
  }

  if(kind==='updates'){
    if(id==='config' && !rest.length){
      if(method==='GET'){
        const cfg=store.getUpdaterConfig()
        if(user.role!=='superadmin'){
          return json({enabled:cfg.enabled,channel:cfg.channel,autoCheck:cfg.autoCheck,notifyUsers:cfg.notifyUsers,currentVersion:getCurrentAppVersion()})
        }
        return json({...cfg,currentVersion:getCurrentAppVersion()})
      }
      if(method==='PUT'){
        check(user.role==='superadmin','Configuration des mises à jour réservée au Super Admin.',403)
        const data=await body(req,'agency')
        check(auth.session(req)?.id===user.id,'Session expirée.',401)
        return json({...store.setUpdaterConfig(data),currentVersion:getCurrentAppVersion()})
      }
      check(false,'Méthode non autorisée.',405)
    }
    if(id==='check' && method==='GET' && !rest.length){
      const cfg=store.getUpdaterConfig()
      try{
        const result=await checkGithubUpdates(cfg)
        if(result.updateAvailable && cfg.notifyUsers){
          broadcast(user.agencyId,{kind:'updates',method:'AVAILABLE',latestVersion:result.latestVersion})
        }
        return json(user.role==='superadmin'?result:sanitizeUpdateForClient(result))
      }catch(e){
        return json({ok:false,currentVersion:getCurrentAppVersion(),updateAvailable:false,error:'Vérification des mises à jour indisponible.'})
      }
    }
    if(id==='download' && method==='POST' && !rest.length){
      check(!cloud,'Téléchargement direct disponible uniquement en mode Desktop / Serveur local.',400)
      check(can('agency','write',user),'Téléchargement réservé aux responsables.',403)
      const data=await body(req,'agency')
      check(auth.session(req)?.id===user.id,'Session expirée.',401)
      const cfg=store.getUpdaterConfig()
      check(cfg.githubOwner && cfg.githubRepo,'Dépôt GitHub des mises à jour non configuré.',422)
      const allowedPrefix=`https://github.com/${cfg.githubOwner}/${cfg.githubRepo}/releases/download/`
      check(typeof data.downloadUrl==='string' && data.downloadUrl.startsWith(allowedPrefix),'URL GitHub Releases invalide pour le dépôt configuré.',422)
      check(typeof data.sha256==='string' && /^[a-fA-F0-9]{64}$/.test(data.sha256),'Empreinte SHA-256 valide requise pour la vérification de mise à jour.',422)
      const destDir=resolve(process.env.LOCALAPPDATA||process.cwd(),'LogisProAfrica','updates')
      const downloaded=await downloadAndVerifyAsset({
        downloadUrl:data.downloadUrl,
        fileName:data.fileName||'LogisProAfrica_Setup.exe',
        expectedSha256:data.sha256,
        destDir
      })
      return json(downloaded)
    }
    check(false,'Route mises à jour introuvable.',404)
  }

  if(kind==='accounting'){
    check(can('accounting','read',user),'Comptabilité réservée aux responsables et comptables.',403)
    check(method==='GET' && !id && !rest.length,'Route comptable introuvable.',404)
    const now=day(Date.now())
    const from=url.searchParams.get('from')||(now.slice(0,7)+'-01')
    const to=url.searchParams.get('to')||now
    const isDate=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
    check(isDate(from)&&isDate(to)&&from<=to,'Période comptable invalide.')
    return json(buildAccountingReport(store.state(),{from,to,today:now}))
  }

  if(kind==='backup'){
    check(can('backup','read',user),'Sauvegarde réservée aux responsables.',403)
    const backupSvc = createBackupService(store.db, {
      agencyName: store.get('agency', 1)?.name || 'Agence',
      agencyId: user.agencyId,
      kinds: store.kinds,
      write: (...args) => store.write(...args)
    })

    if(id==='export' && !rest.length){
      if(method==='GET'){
        return json(backupSvc.createSnapshot({ actor: user.login }))
      }
      if(method==='POST'){
        const postData = await body(req, kind)
        check(auth.session(req)?.id===user.id,'Session expirée.',401)
        return json(backupSvc.createSnapshot({ actor: user.login, encryptPassphrase: postData.encryptPassphrase }))
      }
      check(false,'Méthode non autorisée.',405)
    }
    if(id==='restore' && method==='POST' && !rest.length){
      const postData = await body(req, kind)
      check(auth.session(req)?.id===user.id,'Session expirée.',401)
      const mode = postData.mode === 'replace' ? 'replace' : 'dry-run'
      if(mode==='replace') check(can('backup','write',user),'Droits insuffisants.',403)
      const result = postData.key && !postData.snapshot
        ? await backupSvc.restoreBackup(postData.key, { mode, passphrase: postData.passphrase, actor: user.login })
        : backupSvc.restoreSnapshot(postData.snapshot, { mode, passphrase: postData.passphrase, actor: user.login })
      if(mode==='replace') broadcast(user.agencyId, { kind: 'backup', method: 'RESTORE' })
      return json(result)
    }
    if(id==='import' && method==='POST' && !rest.length){
      check(can('backup','write',user),'Droits insuffisants.',403)
      const postData = await body(req, kind)
      check(auth.session(req)?.id===user.id,'Session expirée.',401)
      check(['contacts','properties'].includes(postData.kind),'Type d’importation non supporté (contacts ou properties).')
      const result = backupSvc.importCsvBatch({ kind: postData.kind, rows: postData.rows, actor: user.login })
      if(result.imported>0) broadcast(user.agencyId, { kind: postData.kind, method: 'IMPORT' })
      return json(result)
    }
    if(method==='GET' && !id && !rest.length){
      return json(await backupSvc.listBackups())
    }
    if(method==='GET' && id && id!=='export' && id!=='restore' && id!=='import'){
      const backupKey = decodeURIComponent(pathname.slice('/api/backup/'.length))
      return json(await backupSvc.restoreBackup(backupKey, {mode: 'dry-run'}))
    }
    if(method==='POST' && !id && !rest.length){
      check(can('backup','write',user),'Droits insuffisants.',403)
      const postData = await body(req, kind)
      check(auth.session(req)?.id===user.id,'Session expirée.',401)
      const { type='full', encrypt } = postData
      return json(await backupSvc.createBackup({ actor: user.login, encryptPassphrase: encrypt || process.env.VAULT_KEY, type }))
    }
    if(method==='DELETE' && id){
      check(can('backup','del',user),'Droits insuffisants.',403)
      const backupKey = decodeURIComponent(pathname.slice('/api/backup/'.length))
      return json(await backupSvc.deleteBackup(backupKey))
    }
    check(false,'Action non supportée.',404)
  }
  if(kind==='conformite'){
    check(can('conformite','read',user),'Réservé aux responsables.',403)
    if(method!=='GET') check(can('conformite','write',user),'Droits insuffisants.',403)
    check(!rest.length,'Introuvable.',404)
    const data=method==='GET'?undefined:await body(req,kind)
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    const result=store.conformite(method,id,data,user)
    if(method!=='GET')broadcast(user.agencyId,{kind,method})
    return json(result)
  }
  if(kind==='rgpd'){
    check(can('rgpd','read',user),'Espace RGPD réservé aux responsables.',403)
    if(method!=='GET') check(can('rgpd','write',user),'Droits insuffisants.',403)
    const data=method==='GET'?undefined:await body(req,kind)
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    const result=store.rgpd.handle(method, id ? [id, ...rest] : [], data, user)
    if(method!=='GET')broadcast(user.agencyId,{kind,method})
    return json(result)
  }
  if(method==='GET'&&pathname==='/api/audit'){
    check(can('audit','read',user),'Journal réservé aux responsables.',403)
    return json({rows:store.audit()})
  }
  if (method === 'GET' && pathname === '/api/events') {
    res.writeHead(200, {'Content-Type':'text/event-stream','X-Accel-Buffering':'no'})
    res.write('retry: 3000\n\n')
    peers.set(res,{req,agencyId:user.agencyId})
    res.once('close', () => peers.delete(res))
    return
  }
  if (method === 'GET' && pathname === '/api/state') {
    const records=store.state()
    if(can('conformite','read',user))records.conformite=store.conformite('GET',undefined,undefined,user).rows
    if(!can('reconciliations','read',user))for(const k of Object.keys(financeSchema))delete records[k]
    if (new URL(req.url,'http://localhost').searchParams.get('photos')==='0') {
      for(const report of records.inspections) for(const item of report.items){
        if(item.photo){delete item.photo;item.hasPhoto=true}
      }
    }
    return json(records)
  }
  check(store.kinds.includes(kind) && !rest.length, 'Ressource introuvable.',404)
  if (method === 'GET') return json(id ? store.get(kind,id) : store.list(kind))
  check(id ? ['PUT','DELETE','PATCH'].includes(method) : method === 'POST', 'Méthode non autorisée.',405)
  if(method==='DELETE') check(can(kind,'del',user),'Droits insuffisants.',403)
  else check(can(kind,'write',user),'Droits insuffisants.',403)
  const data=method==='DELETE'?null:await body(req,kind)
  check(auth.session(req)?.id===user.id,'Session expirée.',401)
  if(data&&['payments','deposits','settlements','returns','expenses'].includes(kind))data.agent=user.name
  if(kind==='payments'&&data?.method==='Paystack'){
    check(['superadmin','manager','comptable'].includes(user.role),'Vérification Paystack réservée aux responsables et comptables.',403)
    const secret=process.env['PAYSTACK_SECRET_KEY_'+user.agencyId]||(user.agencyId===1?process.env.PAYSTACK_SECRET_KEY:'')
    const proof=await verifyPaystack({reference:data.reference,amount:Number(data.amount)},{secret})
    check(proof.paidAt.slice(0,10)===data.date,'La date diffère de celle de Paystack.')
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    data.proof=proof
  }
  const result=store.write(kind,id,data,req.headers['idempotency-key'],user.login)
  if(!result.replay){
    broadcast(user.agencyId,{kind,id:result.row.id,method})
    if(method==='POST')res.statusCode=201
  }
  json(result.row)
}
return {respond,close(){for(const store of agencies.values())store.close();auth.close()}}
} catch (err) {
  for (const store of agencies.values()) { try { store.close() } catch {} }
  try { auth.close() } catch {}
  throw err
}
}
async function start() {
  const {respond}=await application(DB_PATH)
  createServer((req,res) => respond(req,res).catch(err => {
    if (res.headersSent) return res.end()
    const status = err.status || (err.code === 'ENOENT' ? 404 : 500)
    if (status === 500) console.error(err)
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify({error:err.status ? err.message : status === 404 ? 'Page introuvable.' : 'Erreur interne.'}))
  })).listen(Number(PORT), HOST, function () { console.log('http://' + HOST + ':' + this.address().port) })
}

const isMain = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if(isMain && !process.env.VERCEL && process.env.IMMOVIA_LIBRARY!=='1')await start()
