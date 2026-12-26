import {rentDue,termBalances} from './rent-due.mjs'
import {enforceActivities} from './business-automation.mjs'
import './public/ex-domain.js'
import {salesSource} from './effects-sales.mjs'
import {applyCase,applicationHandler,digest} from './case-applications.mjs'
import {createGeoVault,hasGeoVault} from './geo-vault.mjs'
import './public/property-layout.js'
import {register} from './geo-register.mjs'
import {landSheets} from './land-sheets.mjs'
import {landOpen} from './land-open.mjs'
import {landVote} from './land-vote.mjs'
import {landTrade} from './land-trade.mjs'
import {landEarth} from './land-earth.mjs'
import {ntripRelay} from './land-ntrip.mjs'
import {landWatches} from './land-watch.mjs'
import {landOgc} from './land-ogc.mjs'
import {landFiles} from './land-files.mjs'
import {landBranch} from './land-branch.mjs'
import {landLedger} from './land-ledger.mjs'
import {landTeam,TEAM} from './land-team.mjs'
import {staging} from './stage.mjs'
import {landPhotos} from './land-photos.mjs'
import {landShowcase,showcaseActions,showcaseOpens} from './land-showcase.mjs'
import {landHealth} from './land-health.mjs'
import {landAnchors} from './land-anchors.mjs'
import {auditChain,place} from './audit-chain.mjs'
import {readClient,QUOTA} from './api-access.mjs'
import {MODULES,actionModule} from './plan-modules.mjs'
import {officeVault} from './office-vault.mjs'
import {objectStore} from './object-store.mjs'
import {backupCopies,copyConfig} from './backup-copies.mjs'
import {graphql,schemaText} from './land-graphql.mjs'
import {odata,odataError} from './land-odata.mjs'
import {fraudWatch,noteMove,openMoves} from './fraud-watch.mjs'
import {docWatch} from './doc-watch.mjs'
import {docSigner} from './doc-signer.mjs'
import {landStamps} from './land-stamps.mjs'
import {landGuard} from './land-guard.mjs'
import {receiveOffline,exporters} from './land-trace.mjs'
import {createJobs} from './jobs.mjs'
import {record,render,watchLoop} from './metrics.mjs'
import {landAround} from './land-around.mjs'
import overtureIndex from './land-around-index.mjs'
import {secretBox} from './outbound.mjs'
import {lifeSchema,lifeRefs,lifeNumbers,lifeDecimals,lifeDates,lifeChoices,validateLife,guardLife,PAPER_MAX} from './lease-life.mjs'
import {staySchema,stayNumbers,stayDecimals,stayDates,stayChoices,validateStay,guardStay} from './stays.mjs'
import {createCourier} from './courier.mjs'
import {createPush} from './push.mjs'
import {payOnline,agencyOf,MODE_ONLINE} from './pay-online.mjs'
import {rentPortal,ledger} from './rent-portal.mjs'
import {landPayable} from './land-pay.mjs'
import {createContactForm} from './contact-form.mjs'
import {createAssistant} from './assistant.mjs'
import {versionedWorker} from './shell-version.mjs'
import {createRentCalls} from './rent-calls.mjs'
import {applyLotDivision} from './lot-division.mjs'
import {applyMerge} from './property-merge.mjs'
import {applyOwnerTransfer,ownerForTerm} from './owner-transfer.mjs'
import {applyLandTransfer} from './land-transfer.mjs'
import {applyPurge,purgeTarget,deleteUnlinkedScan} from './document-purge.mjs'
import './public/land-rules.js'
import './public/cases-core.js'
import './public/ex-catalog.js'
const exTypes=new Map(globalThis.logisExCatalog.filter(e=>e.caseType).map(e=>[e.id,e.caseType]))
import './public/document-packet.js'
import './public/cases-agency.js'
import './public/cases-people.js'
import './public/cases-finance.js'
import './public/cases-land.js'
import './public/cases-property.js'
import './public/cases-sales.js'
import './public/lease-occupancy.js'
import './public/case-identity.js'
import './public/scan-engine.js'
import {PAYMENT_METHODS,financeSchema,validateFinance,verifyOperatorArchive,rejectedChecks,projectCheckReturns} from './finance.mjs'
import {expenseSchema,validateExpense,buildAccountingReport} from './accounting.mjs'
import {logisSchema,logisNumericFields,logisDateFields,logisChoices,assignCashDesk,deskKey,validateLogis} from './logis-domain.mjs'
import {prospectsSchema,prospectChoices,prospectNumericFields,validateProspect} from './logis-engine.mjs'
import {createScannerNetwork,webQr} from './scanner-network.mjs'
import './public/rent-months.js'
import {sanitizeScannerConfig,publicScannerConfig,extractIdentity,createScannerSessionManager} from './scanner-service.mjs'
import {EDITIONS,DEFAULT_LICENSE,sanitizeEnterpriseConfig,publicEnterpriseConfig,verifyLicenseKey} from './licensing.mjs'
import {verifyPackageBytes,sanitizeUpdaterConfig,checkGithubUpdates,downloadAndVerifyAsset,getCurrentAppVersion,resolvePackageForPlatform,sanitizeUpdateForClient} from './updater-service.mjs'
import {createConformite} from './conformite.mjs'
import {validateTarifs} from './tarifs.mjs'
import { DEFAULT_SAAS_PLANS } from './platform-store.mjs'
import { createBackupService, dailyBackups } from './backup.mjs'
import {createRgpd} from './rgpd.mjs'
import {brotliCompress,constants as zlib,gzip} from 'node:zlib'
import {promisify} from 'node:util'
import {existsSync,createReadStream} from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import {randomUUID, randomInt, randomBytes, createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { createAuth } from './auth.mjs'
import { readFile,stat } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { seed } from './seed.mjs'

const production = process.env.NODE_ENV === 'production'
staging() // Arrête le démarrage si APP_STAGE est mal écrit.
const day=ms=>new Date(ms).toISOString().slice(0,10)
const {DB_PATH = production ? 'agency.sqlite' : 'data.sqlite', HOST = '127.0.0.1', PORT = 5173} = process.env
process.umask(0o077)
function check(ok, message, status = 422) {
  if (!ok) throw Object.assign(Error(message), {status})
}
async function rawBody(req,kind) {
  const chunks = []
  let size = 0
  const maxKb = ['land-files','portal-file','portal-media'].includes(kind)?40*1024:kind==='land-photos'?900:kind==='courier'?256:['geo560','geo-vault','land-vault'].includes(kind)?4096:kind==='backup' ? 64*1024 : (kind==='inspections'||kind==='scanner') ? 6*1024 : kind==='rentals' ? 4*1024 : kind==='land-rows' ? 2*1024 : (kind==='contacts'||kind==='properties'||kind==='enterprise'||kind==='procedurePapers') ? 2*1024 : ['portal','open','v1','assistant'].includes(kind) ? 1024 : 128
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
async function readScan(data,category,cfg) {
  const identity=category==='id_card'
  function photo(value) {
    if(!value)return ''
    check(typeof value==='string' && /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value),'Image JPEG, PNG ou WebP requise.',422)
    check(value.length*0.75<=cfg.maxPhotoKb*1024,'Photo trop volumineuse.',413)
    return value
  }
  const imageDataUrl=photo(data.imageDataUrl)
  const backImageDataUrl=category==='photo'?'':photo(data.backImageDataUrl)
  const rawText=typeof data.rawText==='string'?data.rawText.slice(0,4000):''
  const mrzText=typeof data.mrzText==='string'?data.mrzText.slice(0,1000):''
  const pages=Array.isArray(data.pages)?data.pages.slice(0,3).map(p=>({text:String(p?.text||'').slice(0,4000)})):[]
  check(imageDataUrl||backImageDataUrl||identity&&(rawText||mrzText||pages.some(p=>p.text.trim())),'Scan vide.',422)
  let extracted={fields:{},source:'capture',confidence:1,warnings:[]}
  if(identity){
    if(pages.length)extracted=globalThis.LogisScan.extract(pages)
    else extracted=await extractIdentity({imageDataUrl,rawText,mrzText,config:{...cfg,ocrMode:'local'}})
  }
  return {imageDataUrl,backImageDataUrl,extracted}
}

const types = {
  '.traineddata':'application/octet-stream',
  '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript',
  '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg', '.webp':'image/webp', '.woff':'font/woff', '.woff2':'font/woff2', '.ico':'image/x-icon',
  '.webmanifest':'application/manifest+json', '.pdf':'application/pdf', '.vtt':'text/vtt; charset=utf-8'
}
const compressStatic=promisify(gzip),compressBrotli=b=>promisify(brotliCompress)(b,{params:{[zlib.BROTLI_PARAM_QUALITY]:5,[zlib.BROTLI_PARAM_SIZE_HINT]:b.length}})
const compressedAssets=new Map()
async function serveFile(req,res,path) {
  if(path==='/formation-locatif.mp4'||path==='/formation-foncier.mp4'){
    const source=new URL('./public'+path,import.meta.url)
    const {size}=await stat(source)
    const range=req.headers.range
    let start=0,end=size-1
    res.setHeader('Content-Type','video/mp4')
    res.setHeader('Accept-Ranges','bytes')
    if(range){
      const m=/^bytes=(\d*)-(\d*)$/.exec(range)
      if(m){
        start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]))
        if(m[1]&&m[2])end=Math.min(end,Number(m[2]))
      }
      if(!m||start>end){
        res.statusCode=416
        res.setHeader('Content-Range','bytes */'+size)
        return res.end()
      }
      res.statusCode=206
      res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`)
    }
    res.setHeader('Content-Length',end-start+1)
    if(req.method==='HEAD')return res.end()
    const stream=createReadStream(source,{start,end})
    res.once('close',()=>stream.destroy())
    stream.on('error',err=>res.destroy(err)).pipe(res)
    return
  }
  // Adresse lisible d’une page publique : /c/nom-du-cabinet. La page demande elle-même son contenu.
  const file = path === '/' ? '/index.html' : /^\/c\/[a-z0-9-]{3,40}$/.test(path) ? '/demarches.html' : path
  check(/^\/[\w./-]+$/.test(file) && !file.includes('..') && Object.hasOwn(types, extname(file)), 'Page introuvable.',404)
  const data = file==='/sw.js' ? await versionedWorker() : await readFile(new URL('./public' + file, import.meta.url))
  res.setHeader('Content-Type', types[extname(file)])
  res.setHeader('Cache-Control','no-cache')
  const tag='W/"'+createHash('sha256').update(data).digest('base64url')+'"'
  res.setHeader('ETag',tag)
  res.setHeader('Vary','Accept-Encoding')
  if(req.headers['if-none-match']===tag){res.statusCode=304;return res.end()}
  if(data.length>1024 && /\.(m?js|css|html|svg|json|vtt)$/.test(file) &&
     /(?:^|,)\s*(?:gzip|br)\s*(?:,|$)/i.test(req.headers['accept-encoding']||'')){
    // Brotli réduit encore le premier chargement sur une connexion lente ; gzip reste servi aux autres clients.
    const br=/(?:^|,)\s*br\s*(?:,|$)/i.test(req.headers['accept-encoding']),slot=(br?'br':'gz')+tag
    let entry=compressedAssets.get(slot)
    if(!entry){
      entry=await (br?compressBrotli:compressStatic)(data)
      if(compressedAssets.size>=320)compressedAssets.delete(compressedAssets.keys().next().value)
      compressedAssets.set(slot,entry)
    }
    res.setHeader('Content-Encoding',br?'br':'gzip')
    return res.end(entry)
  }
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
  caseFiles:'caseType linkedId stage details evidence? nextDate? assignee? note? reviewSector? originEx?',
  contacts:'name role phone email? address? postalAddress? landmark? birthName? usageName? identity? firstName? lastName? birthPlace? idType? idNumber? idExpiry? birthDate? nationality? gender? idFrontImage? idBackImage?',
  properties:'name type address city rooms salons? bedrooms? kitchens? bathrooms? terraces? frontYards? backYards? garages? gardens? pools? toilets? unitCount? latitude? longitude? area? rent ownerId attachments?',
  leases:'propertyId tenantId start end rent deposit advance dueDay notes? sourceDraftId?',
  mandates:'propertyId? ownerId? scope? start end commission notes? landRight?',
  developments:'name city reference? area ownerId village? formerName? regime? planVersion? visa? roadArea? facilityArea? sourceRef?',
  lots:'developmentId number area price status clientId? reference? blockCode? phaseCode? usageType? freeze? idufci? cadastralRef?',
  payments:'leaseId month amount date method reference? agent',
  agency:'name phone address email agent license? tarifs?',
  ...financeSchema,
  ...expenseSchema,
  ...logisSchema,
  ...prospectsSchema,
  ...workflow,
  ...staySchema,
  ...lifeSchema,
  // Lignes du tableur foncier · colonnes et contrôles dans public/land-schema.js
  landRows:'sheet cells'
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
    { agency: R, reconciliations: N, payouts: N, cashboxes: R, taxRules: R }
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
    for (const k of ['payments', 'reconciliations', 'payouts', 'cashboxes', 'recoveries', 'stays']) base[k] = W
    base['expenses'] = F
    base['taxRules'] = F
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
    for (const k of ['mandates', 'properties', 'lots', 'developments', 'recoveries', 'procedures', 'procedureSteps', 'procedurePapers', 'insurances', 'claims']) base[k] = W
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
    for (const k of ['meters', 'meterReadings']) base[k] = W
    base['reconciliations'] = N
    base['payouts'] = N
    return base
  })()
}

function can(kind, perm, user) {
  if (!user) return false
  const denied=user.restrictions||[]
  if(kind==='caseFiles')return ['manager','superadmin'].includes(user.role) && perm!=='del' &&
    denied.every(d=>d==='readOnly' && perm==='read')
  if (kind==='scanner') return !denied.includes('scanner')
  if (kind==='backup' && (denied.includes('backup') || denied.includes('exports') || denied.includes('scanner'))) return false
  if (perm!=='read') {
    if (denied.includes('readOnly') || denied.includes(kind)) return false
    if (perm==='del' && denied.includes('delete')) return false
    if (['returns','settlements'].includes(kind) && denied.includes('deposits')) return false
  }
  const perms = rolePermissions[user?.role] || {}
  const p = perms[kind]
  return p ? p[perm] || 0 : 0
}

function createStore(path, agencyName, demo, binding, cloud = false, agencyId=1) {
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
 CREATE INDEX IF NOT EXISTS payments_by_month
   ON records(json_extract(data,'$.leaseId'),json_extract(data,'$.month')) WHERE kind='payments';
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
 CREATE TABLE IF NOT EXISTS client_links (
   id INTEGER PRIMARY KEY AUTOINCREMENT, contact INTEGER NOT NULL, label TEXT NOT NULL,
   digest TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL, summary TEXT NOT NULL
 );
 CREATE TABLE IF NOT EXISTS stock_events (
   seq INTEGER PRIMARY KEY AUTOINCREMENT, stamp TEXT NOT NULL, lot INTEGER NOT NULL, snapshot TEXT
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

if (!db.prepare("PRAGMA table_info(scanner_scans)").all().some(c=>c.name==='backImage'))
  db.exec("ALTER TABLE scanner_scans ADD COLUMN backImage TEXT NOT NULL DEFAULT ''")

if(!db.prepare("PRAGMA table_info(audit)").all().some(c=>c.name==='actor'))
  db.exec('ALTER TABLE audit ADD COLUMN actor TEXT')
const chain=auditChain(db)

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
const geo=register(db,list)
const branch=landBranch({list,read:id=>get('landRows',id),on:()=>store.guard.on('branch')}),land=landSheets(db,list,{branch})
function get(kind, id) {
  const result = selectById.get(kind,String(id))
  check(result, 'Enregistrement introuvable.', 404)
  return JSON.parse(result.data)
}
const state = () => Object.fromEntries(kinds.map(k => [k, list(k)]))

const choices = {
  role:['Locataire','Propriétaire','Prospect'],
  'properties.type':globalThis.propertyLayout.types,
  'caseFiles.stage':['draft','review','approved','archived'],
  'mandates.landRight':['Gestion seule','Réservation et vente'],
  'developments.regime':['À qualifier','Urbain','Rural'],
  'lots.usageType':['Commercialisable','Espace vert','Équipement collectif','Compensation','Hors marché'],
  'lots.freeze':['Technique','Opposition','Litige'],
  'lots.status':['Disponible','Réservé','Vendu'],
  // Les anciens modes permettent de vérifier les clés des opérations déjà validées.
  'payments.method':['Espèces','Wave','Orange Money','MTN Money','Moov Money','Paystack','Virement','Chèque'],
  'deposits.method':['Espèces','Wave','Orange Money','MTN Money','Moov Money','Virement','Chèque','Aucun versement'],
  'returns.method':['Espèces','Wave','Orange Money','MTN Money','Moov Money','Virement','Chèque'],
  'visits.type':['Visite commerciale','Entrée','Pré-état des lieux','Sortie','Contrôle','Travaux'],
  'visits.status':['Planifiée','Effectuée','Annulée'],
  'inspections.type':['Entrée','Sortie'],
  'inspections.status':['Brouillon','Validé'],
  'quotes.status':['Brouillon','Validé'],
  ...logisChoices,
  ...stayChoices,
  ...lifeChoices,
  ...prospectChoices
}
const refs = {ownerId:'contacts',tenantId:'contacts',clientId:'contacts',propertyId:'properties',developmentId:'developments',leaseId:'leases',...lifeRefs}
const numeric = ['sourceDraftId','roadArea','facilityArea','paymentId','area','rooms','salons','bedrooms','kitchens','bathrooms','terraces','frontYards','backYards','garages','gardens','pools','toilets','unitCount','latitude','longitude','commission','rent','deposit','advance','dueDay','price','amount','keys','duration',...logisNumericFields,...stayNumbers,...lifeNumbers,...prospectNumericFields,...Object.keys(refs)]
function fields(kind,id,source) {
  if(kind==='properties'){
    const prepared=globalThis.propertyLayout.prepare(source)
    check(!prepared.errors.length,prepared.errors.join(' · '))
    source=prepared.row
  }
  const row = {id}
  for (const spec of schema[kind].split(' ')) {
    const field = spec.replace('?','')
    let v = source[field]
    if (typeof v === 'string') v = v.trim()
    if (v == null || v === '') {
      check(spec.endsWith('?'), 'Tous les champs obligatoires doivent être renseignés.')
      continue
    }
    if(kind==='caseFiles' && field==='details'){
      const def=caseTools.find(row.caseType)
      check(def && typeof v==='object' && !Array.isArray(v),'Contrôle métier inconnu.')
      try{v=caseTools.parse(def,v,false).data}catch(e){check(false,e.message)}
    } else if(kind==='caseFiles' && field==='linkedId'){
      v=Number(v)
      check(Number.isSafeInteger(v)&&v>0,'Fiche liée invalide.')
    } else if(field==='attachments'){
      check(Array.isArray(v) && v.length<=4,'Quatre pièces maximum par bien.')
      v=v.map(item=>{
        check(item && ['photo','document'].includes(item.category),'Catégorie de pièce invalide.')
        const image=item.image
        check(typeof image==='string' && image.length<=500000 &&
          /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image),'Image de bien invalide ou trop volumineuse.')
        return {category:item.category,image}
      })
    } else if(field==='tarifs') v=validateTarifs(v); else if (field==='items') {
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
          (['area','commission','roadArea','facilityArea',...stayDecimals,...lifeDecimals].includes(field) || Number.isSafeInteger(v)), 'Nombre invalide ou négatif.')
      }
      if (refs[field]) get(refs[field],v)
      if (['rent','rooms','area','unitCount'].includes(field) || (kind==='payments' && field==='amount')) check(v>0, 'Valeur positive requise.')
    } else {
      const maxLen = (field === 'idFrontImage' || field === 'idBackImage') ? 500000 : field==='paperFile' ? PAPER_MAX*4/3+100 : (field === 'notes' ? 8000 : 500)
      check(typeof v === 'string' && v.length <= maxLen, 'Texte invalide ou trop long.')
      if (field === 'idFrontImage' || field === 'idBackImage') {
        check(/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v), 'Format d’image de pièce d’identité non supporté.')
      }
      const options=choices[kind+'.'+field] ?? choices[field]
      if (options) check(options.includes(v), 'Option invalide.')
      if (['start','end','date','nextDate','birthDate','idExpiry',...logisDateFields,...stayDates,...lifeDates].includes(field)) {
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
function validate(kind,r,old,actor,role) {
  if (r.ownerId) check(get('contacts',r.ownerId).role === 'Propriétaire','Propriétaire requis.')
  if (r.tenantId) check(get('contacts',r.tenantId).role === 'Locataire','Locataire requis.')
  if(kind==='contacts' && r.birthDate)check(r.birthDate<=today(),'La naissance ne peut pas être future.')
  if (kind === 'contacts' && old && old.role !== r.role) {
    for (const k of ['properties','developments','leases','mandates'])
      check(!list(k).some(x=>x.ownerId===r.id || x.tenantId===r.id),'Ce contact est déjà lié à un dossier.')
  }
  if (kind === 'leases') {
    if(old)check(old.sourceDraftId===r.sourceDraftId,'Origine du bail verrouillée.',409)
    if(r.sourceDraftId!=null){
      if(old){
        check(old.propertyId===r.propertyId&&old.tenantId===r.tenantId&&old.start===r.start,'Origine du projet de bail verrouillée.',409)
      }else{
        const draft=get('caseFiles',r.sourceDraftId)
        check(draft.caseType==='tenantDraft'&&draft.stage==='approved'&&draft.linkedId===r.propertyId,'Projet de bail non visé ou logement différent.',409)
        const application=get('caseFiles',draft.details.application)
        const files=list('caseFiles')
        check(application.caseType==='tenantApplication'&&application.stage==='approved'&&application.linkedId===r.propertyId&&
          application.details.candidate===r.tenantId&&application.details.decision==='Admise'&&application.details.wanted===r.start&&
          (application.details.holdUntil||application.details.wanted)>=today()&&
          !files.some(c=>c.caseType==='tenantWithdrawal'&&c.approvedBy&&c.details.file===application.id),
          'Vérifiez l’admission, le candidat, la date d’entrée et la validité de la réservation.',409)
        const drafts=new Set(files.filter(c=>c.caseType==='tenantDraft'&&c.details.application===application.id).map(c=>c.id))
        check(!list('leases').some(l=>drafts.has(l.sourceDraftId)),'Cette candidature est déjà convertie.',409)
      }
    }
    check(r.start < r.end,'La fin doit suivre la date de début.')
    if(!old||['start','end','propertyId'].some(k=>r[k]!==old[k])){
      const conflicts=globalThis.logisLeaseConflicts(r,list('caseFiles'))
      check(!conflicts.length,conflicts.join(' · '),409)
    }
    check(!list(kind).some(x=>x.id !== r.id && x.propertyId === r.propertyId &&
      x.start <= r.end && x.end >= r.start),'Un contrat existe déjà sur cette période pour ce bien.')
  }
  if(['leases','mandates','visits'].includes(kind)&&r.propertyId){
    const p=get('properties',r.propertyId)
    check(!p.mergedInto,'Local déjà fusionné. Sélectionnez le bien issu de la fusion.',409)
    if(p.mergedFrom)check((r.start||r.date)>=p.mergedAt,'Date antérieure à la fusion.',409)
  }
  if (kind === 'mandates') {
    check(r.start < r.end,'La fin doit suivre la date de début.')
    const propertyOwner=r.propertyId && get('properties',r.propertyId).ownerId
    check(!propertyOwner || !r.ownerId || r.ownerId===propertyOwner,'Le bien ne correspond pas au propriétaire.')
    r.ownerId ??= propertyOwner
    check(r.ownerId,'Sélectionnez le propriétaire du mandat.')
    // Garder le périmètre d’un contrat historique, même lors d’une correction.
    if (old?.propertyId && old.scope!=='owner_all') {
      check(old.propertyId===r.propertyId,'Le bien du mandat historique ne peut pas être remplacé.')
      r.scope='property'
      check(!list('mandates').some(x=>x.id!==r.id && x.propertyId===r.propertyId &&
        x.start<=r.end && x.end>=r.start),'Un contrat existe déjà sur cette période pour ce bien.')
    } else {
      if(old)check(old.ownerId===r.ownerId,'Un mandat existant ne peut pas changer de propriétaire.')
      delete r.propertyId
      r.scope='owner_all'
      check(!list('mandates').some(x=>x.id!==r.id && (x.scope==='owner_all'||!x.propertyId) && x.ownerId===r.ownerId &&
        x.start<=r.end && x.end>=r.start),'Un mandat global existe déjà sur cette période pour ce propriétaire.')
    }
  }
  if (kind === 'leases') {
    if (old && (old.tenantId!==r.tenantId || old.propertyId!==r.propertyId)) {
      for (const k of Object.keys(workflow)) check(!linked(k,r.id),'Ce bail a des dossiers associés. Le bien et le locataire sont verrouillés.',409)
    }
    const deposit = linked('deposits',r.id)
    if (deposit) check(r.deposit>=deposit.amount,'Dépôt inférieur au montant déjà reçu.',409)
    check(r.dueDay >= 1 && r.dueDay <= 28, 'Échéance du 1 au 28.')
    const leasedUnit=get('properties',r.propertyId)
    if(old?.propertyId!==r.propertyId)check(!(leasedUnit.unitCount>1),'Séparez la série en biens individuels avant de créer un bail.')
    const propertyType = leasedUnit.type
    const isResidential = globalThis.propertyLayout.residential.includes(propertyType)
    if (isResidential) {
      check(r.deposit <= 2*r.rent && r.advance <= 2*r.rent,'Pour les biens résidentiels, le dépôt et l’avance sont limités chacun à deux mois de loyer.')
    }
    if (old) for (const p of list('payments')) if (p.leaseId === r.id)
      check(old.tenantId === r.tenantId && old.rent === r.rent && old.propertyId === r.propertyId && covers(r,p.month),
        'Modification incompatible avec les reçus déjà émis.')
    const stay=list('stays').find(s=>s.propertyId===r.propertyId&&stayCore.live(s)&&s.arrival<=r.end&&s.departure>r.start)
    if(!old||old.start!==r.start||old.end!==r.end||old.propertyId!==r.propertyId)
      check(!stay,'Ce bien a une réservation meublée du '+stay?.arrival+' au '+stay?.departure+'. Annulez-la ou changez les dates du bail.',409)
    const other=globalThis.leaseOccupancy.conflict({leases:list('leases'),caseFiles:list('caseFiles')},r)
    check(!other,'Un seul bien par locataire à la fois. Un autre bail couvre cette période'+
      (other?' du '+other.start+' au '+other.end+' inclus.':'.'))
  }
  const propertyId = kind === 'properties' ? r.id : r.propertyId
  if (kind === 'properties') {
    if(old&&r.unitCount>1&&old.unitCount!==r.unitCount)
      check(!list('leases').some(l=>l.propertyId===r.id),'Un bien avec un bail ne peut pas devenir une série.',409)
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
    if(r.status==='Disponible')check(!r.clientId,'Un lot disponible ne peut pas être attribué à un client.')
    if(r.status==='Réservé')check(r.clientId,'Sélectionnez le client de la réservation.')
    if(old?.status==='Réservé' && old.clientId && r.status!=='Disponible')
      check(r.clientId===old.clientId,'Ce lot est réservé à un autre client. Libérez la réservation avant de changer de client.',409)
    if(r.status==='Vendu')check(r.price>0&&r.clientId&&r.reference,'Une vente exige un acheteur, un prix positif et une référence foncière.')

    const project=get('developments',r.developmentId)
    const key=v=>(v||'').normalize('NFKC').toUpperCase().replace(/\s+/g,' ')
    const all=list(kind).filter(x=>x.id!==r.id)
    const others=all.filter(x=>x.developmentId===r.developmentId)
    check(!others.some(x=>key(x.blockCode)===key(r.blockCode)&&key(x.number)===key(r.number)),'Ce numéro existe déjà dans cet îlot.')
    check(!r.idufci || !all.some(x=>key(x.idufci)===key(r.idufci)),'IDUFCI déjà déclaré. Vérifiez les deux dossiers avant de continuer.',409)
    check(logisLand.balance(project,[...others,r]).residual>=0,'La surface cumulée des lots, voies et équipements dépasse la surface mère.')
    if(['Espace vert','Équipement collectif'].includes(r.usageType))check(!r.price,'Aucune tarification pour un espace vert ou collectif.')
    const manager=['superadmin','manager'].includes(role)
    if(old?.freeze)check(['developmentId','blockCode','number','area','phaseCode','idufci','cadastralRef'].every(k=>old[k]===r[k]),'Lot gelé. Identité et emprise verrouillées.',409)
    if(old?.freeze && old.freeze!==r.freeze) check(manager,'Seule la direction peut lever ou modifier un gel.',403)
    if(old?.status==='Réservé' && old.usageType && r.status==='Vendu'){
      check(old.reservedPlanRevision===(project.planRevision??0),'Plan modifié. Libérez puis réexaminez la réservation avant la vente.',409)
    }
    if(r.status==='Réservé')r.reservedPlanRevision=old?.status==='Réservé'?old.reservedPlanRevision:(project.planRevision??0)
    if(old?.status==='Réservé'){
      check(['price','area','number','blockCode','developmentId','usageType','phaseCode','idufci','cadastralRef'].every(k=>old[k]===r[k]),
        'Libérez la réservation avant de modifier le lot ou le prix convenu.',409)
    }
    if(r.status!=='Disponible' && old?.status!==r.status) {
      if(old)check(['developmentId','blockCode','number','area','usageType','freeze','idufci','phaseCode','cadastralRef'].every(k=>old[k]===r[k]),
        'Enregistrez les modifications du lot avant la transaction.',409)
      if(old)geo.guard([old.id])
      const issues=logisLand.reasons(project,r,list('mandates'),today())
      issues.push(...logisOptionLock(r,list('caseFiles'),today()))
      check(!issues.length,issues.join(' · '),409)
    }
  }
  if(['developments','lots'].includes(kind)){
    for(const k of ['roadArea','facilityArea','area'])if(r[k]!=null)
      check(Number.isSafeInteger(Math.round(r[k]*100)) && Math.round(r[k]*100)/100===r[k],'Surfaces limitées au centième de m².')
  }
  if(kind==='mandates' && r.landRight==='Réservation et vente' &&
      (old?.landRight!==r.landRight || old.start!==r.start || old.end!==r.end))
    check(['superadmin','manager'].includes(role),'La direction doit autoriser le mandat de vente.',403)
  if(kind==='developments') {
    const parcels=list('lots').filter(l=>l.developmentId===r.id)
    check(logisLand.balance(r,parcels).residual>=0,'Surface insuffisante pour les lots, voies et équipements.')
    if(old && old.ownerId!==r.ownerId)check(!parcels.some(l=>l.status!=='Disponible'),'Propriétaire verrouillé par un engagement.',409)
    const changed=old && ['ownerId','area','regime','city','village','reference','planVersion','roadArea','facilityArea','sourceRef'].some(k=>old[k]!==r[k])
    if(r.visa && old?.visa===r.visa && changed)delete r.visa
    if(r.visa){
      check(r.planVersion && r.regime && r.regime!=='À qualifier' && r.sourceRef,'Précisez régime, version du plan et pièce source avant le visa.')
      if(r.visa!==old?.visa){
        check(['superadmin','manager'].includes(role),'Visa réservé à la direction.',403)
        r.reviewedBy=actor
        r.reviewedOn=today()
      }else{
        r.reviewedBy=old.reviewedBy
        r.reviewedOn=old.reviewedOn
      }
    }
  }
}
function paymentReplay(token, data) {
  if (!token) return null
  const previous = db.prepare('SELECT payload,paymentId FROM receipts WHERE token=?').get(token)
  if (!previous) {
    // Le versement ventilé réserve sa clé dans idempotency_keys, le reçu simple dans receipts.
    check(!db.prepare("SELECT 1 FROM idempotency_keys WHERE kind='payments' AND token=?").get(token),
      'Clé déjà utilisée pour un versement ventilé.',409)
    return null
  }
  const row = fields('payments',0,data)
  check(previous.payload===JSON.stringify({...row,id:undefined}),'Clé déjà utilisée pour un autre encaissement.',409)
  return get('payments',previous.paymentId)
}
function receiptContact(id) {
  // Ne pas recopier deux pièces d’identité numérisées dans chaque reçu.
  const {idFrontImage,idBackImage,...contact} = get('contacts',id)
  return contact
}
// Les deux parcours encaissent sur la même créance, sous la transaction d'écriture.
function paidByMonth(leaseId,month) {
  const paid=new Map()
  const rows=db.prepare(`SELECT id,json_extract(data,'$.month') AS month,
    json_extract(data,'$.method') AS method,json_extract(data,'$.amount') AS amount
    FROM records WHERE kind='payments' AND json_extract(data,'$.leaseId')=?
    ${month?"AND json_extract(data,'$.month')=?":''}`).all(leaseId,...(month?[month]:[]))
  let rejected
  for(const p of rows){
    if(p.method==='Chèque' && (rejected??=rejectedChecks(list('caseFiles'))).has(Number(p.id)))continue
    paid.set(p.month,(paid.get(p.month)||0)+p.amount)
  }
  return paid
}
function receive(r,token,payload,sameTransfer) {
  const agency = get('agency',1)
  check(agency.phone,'Renseignez les coordonnées de votre agence dans les paramètres avant le premier encaissement.')
  const lease = get('leases',r.leaseId)
  check(/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month) && covers(lease,r.month),'Mois hors de la période du bail.')
  check(r.date <= new Date().toISOString().slice(0,10),'Date de paiement future.')
  const {attachments,...property} = get('properties',lease.propertyId)
  property.ownerId=ownerForTerm(property,r.month,r.date)
  delete property.ownerHistory
  if(!sameTransfer&&r.reference&&r.method==='Virement'){
    const fold=v=>v.normalize('NFKC').replace(/\s+/gu,'').toUpperCase()
    const reference=fold(r.reference)
    const references=db.prepare(`SELECT json_extract(data,'$.reference') AS ref FROM records
      WHERE kind='payments' AND json_extract(data,'$.method')=?`).all(r.method)
    check(!references.some(p=>p.ref&&fold(p.ref)===reference),
      'Référence déjà enregistrée pour ce mode de paiement. Vérifiez le reçu existant.',409)
  }
  const paid=paidByMonth(r.leaseId,r.month).get(r.month)||0
  const netRent=rentDue({caseFiles:list('caseFiles'),rentRevisions:list('rentRevisions')},lease,r.month)
  const balance = netRent - paid - r.amount
  check(balance>=0,'Le montant dépasse le solde de ce mois.',409)
  const mandates = list('mandates').filter(m=>m.start<=r.date && m.end>=r.date)
  const mandate = mandates.find(m=>m.ownerId===property.ownerId && (m.scope==='owner_all' || !m.propertyId))
    ?? mandates.find(m=>m.propertyId===property.id && (!m.ownerId||m.ownerId===property.ownerId) && m.scope!=='owner_all') ?? null
  r.snapshot = {lease,property,mandate,balance,netRent,agency,owner:receiptContact(property.ownerId),tenant:receiptContact(lease.tenantId)}
  const seq = db.prepare('INSERT INTO receipts(token,payload,paymentId) VALUES(?,?,?)').run(token,payload,String(r.id)).lastInsertRowid
  r.verificationToken=agencyId+'.'+randomBytes(32).toString('hex')
  r.receipt = 'RL-' + r.date.slice(0,4) + '-' + String(seq).padStart(6,'0')
}
// Un seul règlement, un reçu par échéance. Vérifier le solde de chaque
// mois dans la transaction, sans déplacer une somme vers un autre mois.
function arrears(data,key,user) {
  check(typeof key==='string' && key.length>0 && key.length<=128,'Clé d’encaissement requise.',400)
  const {leaseId,date,method,reference,amount,allocations}=data
  check(Number.isSafeInteger(leaseId)&&leaseId>0,'Bail requis.')
  check(Number.isSafeInteger(amount)&&amount>0 && Array.isArray(allocations) &&
    allocations.length>0 && allocations.length<=600,'Ventilation invalide.')
  const payload=JSON.stringify({leaseId,date,method,reference,amount,allocations,actor:user.id})
  const existing=db.prepare("SELECT payload,recordId FROM idempotency_keys WHERE kind='payments' AND token=?").get(key)
  if(existing){
    check(existing.payload===payload,'Cette clé a déjà servi à un autre versement.',409)
    return {replay:true,rows:JSON.parse(existing.recordId).map(id=>get('payments',id))}
  }
  check(!db.prepare('SELECT 1 FROM receipts WHERE token=?').get(key),'Clé déjà utilisée pour un encaissement simple.',409)
  check(typeof method==='string' && PAYMENT_METHODS.includes(method.trim()),'Mode de paiement indisponible.')
  const lease=get('leases',leaseId)
  const today=new Date().toISOString().slice(0,10)
  const paid=paidByMonth(lease.id)
  const terms={caseFiles:list('caseFiles'),rentRevisions:list('rentRevisions')}
  const rows=[]
  let remaining=amount
  const cursor=new Date(lease.start.slice(0,7)+'-01T00:00:00Z')
  while(remaining>0){
    const month=cursor.toISOString().slice(0,7)
    const due=month+'-'+String(lease.dueDay).padStart(2,'0')
    check(lease.start<=today && due<=today && covers(lease,month),'Les arriérés ont changé. Actualisez la ventilation.',409)
    cursor.setUTCMonth(cursor.getUTCMonth()+1)
    const applied=Math.min(remaining,rentDue(terms,lease,month)-(paid.get(month)||0))
    if(applied<=0)continue
    const plan=allocations[rows.length]
    check(plan?.month===month && plan?.applied===applied,'Solde modifié. Actualisez les arriérés.',409)
    const part={leaseId,month,date,method,reference,amount:applied,agent:user.name}
    rows.push(mutate('payments',null,part,null,user.login,rows.length>0,user.role,user.id).row)
    remaining-=applied
  }
  check(rows.length===allocations.length,'Ventilation incohérente.',409)
  db.prepare("INSERT INTO idempotency_keys(kind,token,payload,recordId) VALUES('payments',?,?,?)")
    .run(key,payload,JSON.stringify(rows.map(row=>row.id)))
  return {rows}
}
// Plusieurs mois choisis en une fois, échus ou réglés d’avance. Chaque mois
// garde son propre reçu. Seul le dernier de la sélection peut rester partiel.
function selectedMonths(data,key,user) {
  check(typeof key==='string' && key.length>0 && key.length<=128,'Clé d’encaissement requise.',400)
  const {leaseId,date,method,reference,amount,allocations}=data
  check(Number.isSafeInteger(leaseId)&&leaseId>0,'Bail requis.')
  check(Array.isArray(allocations) && allocations.length>0 && allocations.length<=60,'Sélectionnez de 1 à 60 mois de loyer.')
  check(allocations.every((a,i)=>a && typeof a.month==='string' && Number.isSafeInteger(a.applied) && a.applied>0 &&
    (!i || allocations[i-1].month<a.month)),'Ventilation invalide.')
  check(Number.isSafeInteger(amount) && allocations.reduce((sum,a)=>sum+a.applied,0)===amount,'Le total ne correspond pas aux mois choisis.')
  const payload='months:'+JSON.stringify({leaseId,date,method,reference,amount,allocations,actor:user.id})
  const existing=db.prepare("SELECT payload,recordId FROM idempotency_keys WHERE kind='payments' AND token=?").get(key)
  if(existing){
    check(existing.payload===payload,'Cette clé a déjà servi à un autre versement.',409)
    return {replay:true,rows:JSON.parse(existing.recordId).map(id=>get('payments',id))}
  }
  check(!db.prepare('SELECT 1 FROM receipts WHERE token=?').get(key),'Clé déjà utilisée pour un encaissement simple.',409)
  check(typeof method==='string' && PAYMENT_METHODS.includes(method.trim()),'Mode de paiement indisponible.')
  const lease=get('leases',leaseId)
  const paid=paidByMonth(lease.id)
  const terms={caseFiles:list('caseFiles'),rentRevisions:list('rentRevisions')}
  const rows=allocations.map(({month,applied},i)=>{
    check(/^\d{4}-(0[1-9]|1[0-2])$/.test(month) && covers(lease,month),'Mois hors de la période du bail.')
    const balance=rentDue(terms,lease,month)-(paid.get(month)||0)
    check(applied===balance || i===allocations.length-1 && applied<balance,'Le solde d’un mois a changé. Actualisez la sélection.',409)
    return mutate('payments',null,{leaseId,month,date,method,reference,amount:applied,agent:user.name},null,user.login,i>0,user.role,user.id).row
  })
  db.prepare("INSERT INTO idempotency_keys(kind,token,payload,recordId) VALUES('payments',?,?,?)")
    .run(key,payload,JSON.stringify(rows.map(row=>row.id)))
  return {rows}
}
// Mise en location en une transaction. Bailleur, bien, locataire, bail et premiers
// loyers sont tous enregistrés ou aucun. Les règles de chaque fiche restent appliquées.
function openRental(data,key,user) {
  check(typeof key==='string' && key.length>0 && key.length<=100,'Clé d’enregistrement requise.',400)
  const payload='rental:sha256:'+createHash('sha256').update(JSON.stringify([user.id,data],sortedFields)).digest('hex')
  const existing=db.prepare("SELECT payload,recordId FROM idempotency_keys WHERE kind='leases' AND token=?").get(key)
  if(existing){
    check(existing.payload===payload,'Clé déjà utilisée pour une autre location.',409)
    const ids=JSON.parse(existing.recordId)
    return {replay:true,property:get('properties',ids.property),tenant:get('contacts',ids.tenant),lease:get('leases',ids.lease),
      payments:ids.payments.map(id=>get('payments',id))}
  }
  const object=v=>v && typeof v==='object' && !Array.isArray(v)
  check(['property','tenant','lease'].every(k=>object(data[k])),'Renseignez le bien, le locataire et le bail.')
  const create=(kind,row)=>mutate(kind,null,row,null,user.login,false,user.role,user.id).row
  let property
  if(data.property.id)property=get('properties',data.property.id)
  else{
    check(!data.property.splitUnits && !(Number(data.property.unitCount)>1),'Ajoutez un seul bien à la fois pour le louer.')
    check(object(data.owner),'Sélectionnez le propriétaire du bien.')
    const owner=data.owner.id?get('contacts',data.owner.id):create('contacts',{...data.owner,role:'Propriétaire'})
    property=create('properties',{...data.property,ownerId:owner.id,unitCount:1})
  }
  const tenant=data.tenant.id?get('contacts',data.tenant.id):create('contacts',{...data.tenant,role:'Locataire'})
  const {sourceDraftId,...terms}=data.lease
  check(sourceDraftId==null,'Ouvrez ce projet de bail depuis son dossier.',409)
  const lease=create('leases',{...terms,propertyId:property.id,tenantId:tenant.id})
  const payments=data.payment?selectedMonths({...data.payment,leaseId:lease.id},'location:'+key,user).rows:[]
  db.prepare("INSERT INTO idempotency_keys(kind,token,payload,recordId) VALUES('leases',?,?,?)")
    .run(key,payload,JSON.stringify({property:property.id,tenant:tenant.id,lease:lease.id,payments:payments.map(p=>p.id)}))
  return {property,tenant,lease,payments}
}
// Nommer ce qui empêche une suppression, sans exposer le contenu des dossiers.
const usageNames={properties:['bien','biens'],leases:['bail','baux'],mandates:['mandat','mandats'],payments:['reçu de loyer','reçus de loyer'],
  deposits:['caution','cautions'],visits:['visite','visites'],inspections:['état des lieux','états des lieux'],tickets:['ticket de maintenance','tickets de maintenance'],
  expenses:['dépense','dépenses'],lots:['lot','lots'],developments:['lotissement','lotissements'],recoveries:['relance','relances'],quotes:['devis','devis'],stays:['séjour meublé','séjours meublés'],stayRates:['tarif de nuit','tarifs de nuit'],unitPlaces:['emplacement dans un immeuble','emplacements dans un immeuble'],rentRevisions:['révision de loyer','révisions de loyer'],meters:['compteur','compteurs'],meterReadings:['relevé','relevés'],insurances:['assurance','assurances'],claims:['sinistre','sinistres'],procedures:['procédure','procédures'],procedureSteps:['acte','actes'],procedurePapers:['pièce','pièces'],buildings:['immeuble','immeubles']}
// Deux sérialisations JSON d’un même constat peuvent ordonner différemment
// les propriétés d'un équipement. L’ordre des éléments du constat reste strict.
function sortedFields(_,v){
  return v&&typeof v==='object'&&!Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v
}
// Une empreinte suffit pour vérifier une nouvelle tentative, sans conserver
// de deuxième copie des pièces et données personnelles dans la file des clés.
function creationFingerprint(kind,payload) {
  if(kind==='inspections')payload=JSON.stringify(JSON.parse(payload),sortedFields)
  return ['properties','contacts','caseFiles','visits','inspections'].includes(kind)
    ? 'sha256:'+createHash('sha256').update(payload).digest('hex')
    : payload
}
// Une transaction et une clé pour toute la série, y compris après une reconnexion.
// Les anciens clients envoient unitCount sans demander de division en fiches.
function splitProperties(data,old,key,actor) {
  const base=fields('properties',0,{...old,...data})
  const count=base.unitCount
  if(old)check(old.unitCount>1 && old.unitCount===count,'Cette fiche a déjà été divisée ou sa quantité a changé.',409)
  check(count>=2 && count<=500,'La série doit comporter de 2 à 500 biens.')
  const payload=JSON.stringify({...base,id:undefined,splitUnits:true})
  if(key && !old){
    const previous=db.prepare("SELECT payload,recordId FROM idempotency_keys WHERE kind='properties' AND token=?").get(key)
    if(previous){
      check(previous.payload===payload || previous.payload===creationFingerprint('properties',payload),'Clé déjà utilisée pour un autre enregistrement.',409)
      return {row:get('properties',previous.recordId),replay:true}
    }
  }
  const names=new Set(list('properties').filter(x=>x.ownerId===base.ownerId && x.id!==old?.id &&
    x.city===base.city && x.address===base.address).map(x=>x.name.toUpperCase()))
  let first
  for(let i=1;i<=count;i++){
    const name=base.name+' · '+base.type+' '+String(i).padStart(String(count).length,'0')
    check(!names.has(name.toUpperCase()),'Cette série existe déjà à cette adresse. Modifiez la désignation.',409)
    const details={...base,name,unitCount:1}
    if(i>1 || (old && !Object.hasOwn(data,'attachments')))delete details.attachments
    else details.attachmentRevision=data.attachmentRevision
    const unit=mutate('properties',i===1?old?.id:null,details,null,actor).row
    first??=unit
  }
  if(key && !old)db.prepare("INSERT INTO idempotency_keys(kind,token,payload,recordId) VALUES('properties',?,?,?)")
    .run(key,creationFingerprint('properties',payload),String(first.id))
  return {row:first}
}
function recordLot(row,deleted=false){
  const {number,blockCode,developmentId,price,status,area,freeze,usageType}=row
  db.prepare('INSERT INTO stock_events(stamp,lot,snapshot) VALUES(?,?,?)').run(new Date().toISOString(),row.id,
    deleted?null:JSON.stringify({number,blockCode,developmentId,price,status,area,freeze,usageType}))
}
function importLots({rows,batchId},user){
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=200,'Import limité à 200 lignes.')
  check(typeof batchId==='string'&&/^[a-z0-9-]{16,64}$/i.test(batchId),'Identifiant d’import invalide.')
  const token='batch:'+batchId
  const payload='sha256:'+createHash('sha256').update(JSON.stringify(rows)).digest('hex')
  const existing=db.prepare("SELECT payload FROM idempotency_keys WHERE kind='lots' AND token=?").get(token)
  if(existing){
    check(existing.payload===payload,'Cet import correspond à un autre fichier.',409)
    return {count:rows.length,replay:true}
  }
  let first
  rows.forEach((row,index)=>{
    try{
      check(row && typeof row==='object' && !Array.isArray(row) && row.status==='Disponible' && !row.clientId &&
        row.developmentId===rows[0].developmentId,'Seuls les lots libres du même programme sont acceptés.')
      const {row:lot}=mutate('lots',null,row,null,user.login,false,user.role,user.id)
      first??=lot.id
    }catch(e){
      if(e.status)e.message='Ligne '+(index+2)+' · '+e.message
      throw e
    }
  })
  db.prepare("INSERT INTO idempotency_keys(kind,token,payload,recordId) VALUES('lots',?,?,?)").run(token,payload,String(first))
  return {count:rows.length}
}
// Bind each visa to the physical units reviewed by both operators.
function operationFingerprint(file){
  if(file.caseType==='lotReferences'&&file.details.change==='Projet de division'){
    const lot=get('lots',file.linkedId)
    return createHash('sha256').update(JSON.stringify([lot,get('developments',lot.developmentId)])).digest('hex')
  }
  const ids=file.caseType==='unitMerge'?[file.linkedId,file.details.second]:
    file.caseType==='leaseLandlordChange'?[get('leases',file.linkedId).propertyId]:[]
  if(!ids.length)return
  return createHash('sha256').update(JSON.stringify(ids.map(id=>get('properties',id)))).digest('hex')
}
function controlCase(row,old,data,actor,userId){
  const def=caseTools.find(row.caseType)
  check(def,'Contrôle inconnu.')
  if(old)check(old.originEx===row.originEx,'Le code activité initial doit être conservé.',409)
  if(row.originEx)check(exTypes.get(row.originEx)===row.caseType,'Cette activité ne correspond pas au contrôle.')
  const record=get(def.link,row.linkedId)
  if(row.reviewSector)check(typeof row.reviewSector==='string'&&row.reviewSector.length<=80,'Secteur limité à 80 caractères.')
  const transitions={draft:['draft','review','archived'],review:['draft','approved','archived'],approved:['archived'],archived:[]}
  check(old?transitions[old.stage].includes(row.stage):['draft','review'].includes(row.stage),'Transition non autorisée.',409)
  if(old){
    if(old.application){
      check(old.application.closed,'Clôturez le suivi avant archivage.',409)
      row.application=old.application
    }
    if(old.sourceAtVisa)row.sourceAtVisa=old.sourceAtVisa
    check(!old.execution,'Opération exécutée. La trace du visa est définitive.',409)
    if(['originalLoan','originalVault'].includes(old.caseType)&&old.authorId!==userId){
      check(!data.details?.locker,'Casier réservé au dépositaire.',403)
      if(old.details.locker)row.details={...old.details,locker:old.details.locker}
    }
    check(old.revision===data.expectedRevision,'Dossier modifié. Rechargez avant de poursuivre.',409)
    check(old.caseType===row.caseType && old.linkedId===row.linkedId,'La fiche liée doit rester identique.',409)
  }
  const stamp=new Date().toISOString()
  row.revision=(old?.revision||0)+1
  row.author=old?.author||actor
  row.authorId=old?.authorId??userId
  row.preparedId=userId
  row.preparedBy=actor
  if(row.stage==='approved'||row.stage==='archived'){
    for(const key of ['details','evidence','nextDate','note','assignee','reviewSector']){
      check(JSON.stringify(row[key])===JSON.stringify(old[key]),'Renvoyez le dossier en préparation avant modification.',409)
    }
    row.preparedBy=old.preparedBy
    row.preparedId=old.preparedId
    if(row.stage==='approved'){
      check(userId && userId!==old.authorId && userId!==old.preparedId && actor!==old.preparedBy && actor!==old.author,'Le visa exige un autre responsable.',403)
      row.approvedBy=actor
      if(applicationHandler(row.originEx))row.sourceAtVisa=digest(row.caseType==='salesOption'?salesSource(row,get,list):record)
    }else if(old.approvedBy)row.approvedBy=old.approvedBy
  }
  if(row.stage==='archived' && old.stage==='approved'){
    check(typeof data.closure==='string' && data.closure.trim().length>=3 && data.closure.length<=500,
      'Renseignez la décision de clôture et sa référence.')
    row.closure=data.closure.trim()
    if(row.caseType==='identityUnion')check(list('caseFiles').some(c=>
      c.caseType==='identitySplit'&&c.details.unionId===row.id&&c.approvedBy),
      'Dissociation visée requise.',409)
    if(row.caseType==='salesOption' && (row.details.received>0 || row.details.kind==='Réservation')){
      const ref=v=>v.trim().normalize('NFKC').toUpperCase().replace(/\s+/g,' ')
      check(record.status==='Vendu' && record.clientId===row.details.buyer && !row.details.others ||
        list('caseFiles').some(c=>c.stage==='approved' && c.caseType==='salesCancellation' &&
          c.linkedId===row.linkedId && ref(c.details.option)===ref(row.details.reference)),
        'Une annulation visée est requise avant de libérer cet engagement.',409)
    }
  }
  if(row.stage==='review'||row.stage==='approved'){
    check(row.evidence,'Référence justificative obligatoire.')
    const context=state()
    if(row.caseType==='salesPriceDrop')context.withdrawals=geo.withdrawals()
    projectCheckReturns(context)
    if(row.caseType==='checkDeposit'&&row.details.result==='Rejeté'){
      for(const kind of ['reconciliations','payouts'])check(!context[kind].some(r=>r.paymentId===row.linkedId),
        'Chèque déjà rapproché ou reversé. Rejet bloqué.',409)
    }
    const result=caseTools.review(def,row.details,{state:context,record,today:today(),id:row.id,stage:row.stage,nextDate:row.nextDate,
      verifyOperatorArchive:(details,receipt)=>verifyOperatorArchive(details,receipt,agencyId),
      scanDigest:(id,face)=>{
        const data=scanImages(id)?.[face]
        return data&&createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex')
      }})
    check(!result.errors.length,result.errors.join(' · '))
    if(row.caseType==="retentionReview"&&row.details.action==="Purger un scan"){
      const target=purgeTarget(db,row.details.targetScan,check)
      check(target.digest===row.details.targetDigest&&target.since===row.details.since&&target.category===row.details.category,"Vérifiez de nouveau la cible de purge.",409)
    }
    const fingerprint=operationFingerprint(row)
    if(fingerprint){
      if(row.stage==='approved'&&old.operationFingerprint)check(old.operationFingerprint===fingerprint,'Bien modifié. Renvoyez en préparation.',409)
      row.operationFingerprint=fingerprint
    }
    row.metrics=result.metrics
  }else if(row.stage==='archived')row.metrics=old.metrics
  row.history=[...(old?.history||[]),{stage:row.stage,actor,stamp,revision:row.revision}]
}
// Dans la même transaction que mutate. Vérifier la clé AVANT la révision,
// qui a déjà avancé si la première réponse s’est perdue en cours de transport.
// Ordre de clés JSON indifférent, ordre des lignes et révision attendue conservés.
function writeMutation(kind,id,data,key,actor,sameTransfer,role,userId){
  if(key!=null)check(typeof key==='string'&&key.trim()&&key.length<=128,'Clé d’idempotence invalide.',400)
  if(!key||!id||!data)return mutate(kind,id,data,key,actor,sameTransfer,role,userId)
  const payload='update:v1:'+createHash('sha256').update(JSON.stringify([userId??actor,data],sortedFields)).digest('hex')
  const previous=db.prepare('SELECT payload,recordId FROM idempotency_keys WHERE kind=? AND token=?').get(kind,key)
  if(previous){
    check(previous.recordId===String(id)&&previous.payload===payload,'Clé déjà utilisée pour une autre opération.',409)
    // Ne jamais remplacer une modification plus récente par une ancienne copie.
    return {row:get(kind,id),replay:true}
  }
  const result=mutate(kind,id,data,null,actor,sameTransfer,role,userId)
  db.prepare('INSERT INTO idempotency_keys(kind,token,payload,recordId) VALUES(?,?,?,?)')
    .run(kind,key,payload,String(result.row.id))
  return result
}
// Vrai seulement pendant l’écriture d’un paiement en ligne confirmé par le prestataire. Aucune saisie ordinaire n’y accède.
let onlineWrite=false
function payable(area,target,choice){
  if(area!=='loyer')return landPayable(landRowsAll(),area,target,choice,today())
  const lease=get('leases',target),rows=ledger({payments:list('payments'),caseFiles:list('caseFiles'),rentRevisions:list('rentRevisions')},lease,{today:today(),ahead:12}).filter(r=>r.rest>0)
  check(rows.length,'Aucun loyer à régler pour ce bail.',409)
  const late=rows.filter(r=>r.late).length,plan=[]
  if(choice?.montant){
    let left=choice.montant
    for(const r of rows){if(!left)break;const applied=Math.min(left,r.rest);plan.push({month:r.month,applied});left-=applied}
  }else{
    const n=choice?.mois===undefined?Math.max(1,late):choice.mois
    check(Number.isInteger(n)&&n>=1&&n<=Math.min(12,rows.length),'Nombre de mois invalide.')
    for(const r of rows.slice(0,n))plan.push({month:r.month,applied:r.rest})
  }
  const names=plan.map(r=>r.month.split('-').reverse().join('/'))
  return {amount:plan.reduce((n,r)=>n+r.applied,0),plan,contact:lease.tenantId,label:'Loyer '+(names.length>2?names[0]+' à '+names.at(-1):names.join(' et '))+' · '+get('properties',lease.propertyId).name,
    choices:rows.slice(0,12).map((r,i)=>({mois:i+1,montant:rows.slice(0,i+1).reduce((n,x)=>n+x.rest,0),jusqua:r.month,exigible:i<late}))}
}
const landRowsAll=()=>list('landRows')
// Écriture unique d’un paiement confirmé, dans la transaction ouverte par pay-online.mjs.
function recordOnline(link,plan,{date,reference,amount}){
  const actor='Paiement en ligne'
  check(plan.reduce((n,x)=>n+x.applied,0)===amount,'Ventilation incohérente.',409)
  onlineWrite=true
  try{
    if(link.area==='loyer')return plan.map((x,i)=>mutate('payments',null,{leaseId:link.target,month:x.month,date,method:'Paystack',reference,amount:x.applied,agent:actor},null,actor,i>0,'manager',null).row.id)
    const now=landPayable(landRowsAll(),link.area,link.target,{montant:amount},today());check(now.amount===amount,'Le solde a changé depuis la création du lien.',409)
    return land.batch([{op:'add',sheet:'reglements',cells:{reference,date,montant:amount,mode:MODE_ONLINE,[link.area]:link.target,...(link.contact?{client:link.contact}:{})}}],'paiement-'+reference,{id:'paiement',login:actor,name:actor,role:'manager'}).rows.map(r=>r.id)
  }finally{onlineWrite=false}
}
function mutate(kind,id,data,key,actor,sameTransfer=false,role,userId) {
  check(kind!=='landRows','Utilisez le tableur foncier.',405)
  const old = id ? get(kind,id) : null
  if(kind==='contacts' && old && (!data||data.role&&old.role!==data.role))
    check(!list('properties').some(p=>p.ownerHistory?.some(h=>h.from===old.id||h.to===old.id)),'Contact lié à une mutation de bailleur.',409)
  if(kind==='properties' && old){
    if(data && (data.type&&data.type!==old.type || data.rooms!=null&&Number(data.rooms)!==old.rooms)){
      data={bedrooms:null,salons:null,...data}
    }
    check(!old.mergedInto,'Local fusionné. Historique verrouillé.',409)
    if(old.mergedFrom||old.ownerHistory)check(data&&!data.splitUnits&&(!data.unitCount||data.unitCount===old.unitCount),'Historique de mutation ou de fusion à préserver.',409)
    if(data?.ownerId&&Number(data.ownerId)!==old.ownerId)
      check(!old.ownerHistory&&!list('leases').some(l=>l.propertyId===old.id),'Utilisez le contrôle de changement de bailleur.',409)
  }
  if(kind==='properties' && data?.splitUnits===true)return splitProperties(data,old,key,actor)
  if(Object.hasOwn(financeSchema,kind))check(!old&&data,'Écriture financière définitive.',405)
  check(kind!=='payments'|| !old,'Les reçus émis sont définitifs.',405)
  check(kind!=='agency'|| (old && data),'Agence unique.',405)
  if (kind==='lots' && old) {
    check(old.status!=='Inactif','Lot divisé. Historique verrouillé.',409)
    if(old.parentLotId)check(data&&(!data.developmentId||Number(data.developmentId)===old.developmentId),'Lot issu d’une division. Lotissement verrouillé.',409)
    check(old.status!=='Vendu','Ce lot est déjà vendu. La vente est définitive.',409)
    if(!data || (old.status==='Disponible' && (!data.status||data.status==='Disponible') &&
      ['number','area','price','developmentId','blockCode','usageType'].some(k=>Object.hasOwn(data,k)&&data[k]!==old[k]))){
      check(!logisOptionLock(old,list('caseFiles'),today()).length,'Engagement en cours sur ce lot.',409)
    }
    check(data || !geo.linked(old.id),'Lot rattaché au registre cadastral.',409)
    check(data || !old.freeze,'Un gel doit être levé avant suppression.',409)
    check(data || old.status!=='Réservé','Libérez la réservation avant de supprimer le lot.',409)
    if(data?.expectedRevision!==undefined)
      check(data.expectedRevision===(old.revision??0),'Ce lot a été modifié. Actualisez la fiche avant de continuer.',409)
  }
  if(kind==='leases'&&old?.sourceDraftId)check(data,'Conservez le lien avec le dossier de candidature.',409)
  if (old && workflow[kind]) guardChange(kind,old,data)
  if(old)guardStay(kind,old,data,check)
  if(old&&Object.hasOwn(lifeSchema,kind))guardLife(kind,old,data,{get,check})
  if (kind==='cashboxes' && !data && old?.status==='Clôturée') check(false,'Une caisse clôturée ne peut pas être supprimée.',409)
  let row = old
  if (!data) {
    if(kind==='contacts')check(!list('caseFiles').some(f=>f.caseType==='identityUnion'&&f.details.secondary===old.id),
      'Une liaison entre fiches fait référence à ce contact.',409)
    check(kind!=='caseFiles','Archivez le contrôle pour conserver sa trace.',405)
    check(!list('caseFiles').some(f=>f.linkedId===old.id&&caseTools.find(f.caseType)?.link===kind),'Fiche rattachée à un dossier de contrôle.',409)
    const links=Object.keys(refs).filter(fk=>refs[fk]===kind)
    const uses=[]
    if(links.length)for(const k of kinds){
      const n=list(k).filter(x=>links.some(fk=>x[fk]===old.id)).length
      if(n)uses.push(n+' '+(usageNames[k]?.[n>1?1:0]??(n>1?'dossiers liés':'dossier lié')))
    }
    const landUses=['contacts','lots','developments'].includes(kind)?land.uses(kind,old.id).length:0
    if(landUses)uses.push(landUses+(landUses>1?' lignes du tableur foncier':' ligne du tableur foncier'))
    check(!uses.length,'Ce dossier est encore utilisé · '+uses.join(', ')+'.',409)
    if(kind==='expenses')assignCashDesk(null,old,{list,check,actor,userId})
    if(kind==='expenses'||kind==='deposits')enforceActivities(kind,null,old,{get,list,check,actor,userId,role,agencyId,today:today(),snapshot:state})
    if(kind==='contacts'){db.prepare('DELETE FROM client_links WHERE contact=?').run(id);store.open.forget(Number(id));store.courier.forget(Number(id));store.portal.forget(Number(id));store.vote.forget(Number(id));store.pay.forget(Number(id));store.trade.forget(Number(id))}
    db.prepare('DELETE FROM records WHERE kind=? AND id=?').run(kind,id)
  } else {
    const token = key || null
    if (kind==='payments') {
      const replay = paymentReplay(token,data)
      if (replay) return {row:replay,replay:true}
    } else if (!old && token) {
      const candidate = fields(kind, 0, {...old,...data})
      const payload = JSON.stringify({...candidate,id:undefined})
      const existing = db.prepare('SELECT payload,recordId FROM idempotency_keys WHERE kind=? AND token=?').get(kind,token)
      if (existing) {
        check(existing.payload===payload || existing.payload===creationFingerprint(kind,payload),'Clé déjà utilisée pour un autre enregistrement.',409)
        return {row:get(kind,existing.recordId),replay:true}
      }
    }
    const nextId = old?.id ?? db.prepare('UPDATE counters SET n=n+1 WHERE kind=? RETURNING n').get(kind).n
    row = fields(kind,nextId,{...old,...data})
    const payload = JSON.stringify({...row,id:undefined})
    // Après recherche de la clé, afin de ne jamais facturer deux fois en cas de reprise.
    if (['payments','returns','deposits'].includes(kind)) {
      const zeroDeposit=kind==='deposits' && row.method==='Aucun versement' && row.amount===0
      check(zeroDeposit || PAYMENT_METHODS.includes(row.method) || onlineWrite&&kind==='payments'&&row.method==='Paystack','Choisissez espèces, virement ou chèque.')
    }
    if(kind==='caseFiles'){
      controlCase(row,old,data,actor,userId)
      if(['review','approved'].includes(row.stage)){
        const ids=value=>globalThis.prospectSales.list(value).map(Number)
        if(['salesOption','salesTour'].includes(row.caseType))geo.guard([Number(row.linkedId),...ids(row.details.others)])
        if(row.caseType==='salesSelection')geo.guard(ids(row.details.lots))
        if(['salesListing','salesOffer','deedClosing','salesPriceDrop'].includes(row.caseType))geo.guard([Number(row.linkedId)])
        if(['optionExtension','optionChange','optionNotice'].includes(row.caseType)){
          const parent=get('caseFiles',row.details.source)
          geo.guard([Number(parent.linkedId),...ids(parent.details.others),...(row.details.operation==='Substitution'?[Number(row.details.target)]:[])])
        }
      }
      if(row.caseType==='salesSelection'&&row.stage==='archived'){
        db.prepare("DELETE FROM client_links WHERE json_extract(summary,'$.selectionId')=? OR label=?")
          .run(row.id,'Sélection · dossier n° '+row.id)
      }
      const withdrawn=row.caseType==='tenantWithdrawal'&&row.stage==='approved'
      if(withdrawn||(row.caseType==='tenantApplication'&&row.stage==='archived')){
        const source=withdrawn?row.details.file:row.id
        const revoked=db.prepare("DELETE FROM client_links WHERE json_extract(summary,'$.applicationId')=? OR label=?")
          .run(source,'Candidature · dossier n° '+source)
        if(revoked.changes)db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('delete','client_links',?,?)").run(source,actor)
      }
    }
    validate(kind,row,old,actor,role)
    if(kind==='properties'){
      for(const k of ['ownerHistory','mergedFrom','mergedAt','mergeCaseId'])if(old?.[k]!==undefined)row[k]=old[k]
      if(old?.ownerHistory||old?.mergedFrom)check((row.unitCount||1)===(old.unitCount||1),'Quantité verrouillée.',409)
      if(old && Object.hasOwn(data,'attachments'))
        check(data.attachmentRevision===(old.attachmentRevision??0),'Les pièces ont changé. Rechargez la fiche avant de continuer.',409)
      if(row.attachments || old?.attachmentRevision)
        row.attachmentRevision=(old?.attachmentRevision||0)+(Object.hasOwn(data,'attachments')?1:0)
    }
    if(kind==='developments' && old && data.expectedRevision!==undefined)
      check(data.expectedRevision===(old.revision??0),'Le plan a changé. Rechargez le dossier avant de poursuivre.',409)
    if(kind==='lots'&&old?.parentLotId)for(const key of ['parentLotId','divisionFileId','divisionDate'])row[key]=old[key]
    if(kind==='contacts'&&old){
      const identityFields=['role','name','birthName','usageName','firstName','lastName','birthDate','birthPlace','nationality','gender','idType','idNumber','idExpiry','idFrontImage','idBackImage']
      const changed=identityFields.some(key=>row[key]!==old[key])
      if(changed||old.identityRevision)row.identityRevision=(old.identityRevision||1)+Number(changed)
    }
    if(kind==='lots'||kind==='developments')row.revision=(old?.revision??0)+1
    if(kind==='developments')row.planRevision=(old?.planRevision??0)+Number(!old ||
      ['planVersion','ownerId','area','city','village','reference','regime','visa','roadArea','facilityArea','sourceRef'].some(k=>old[k]!==row[k]))
    if(Object.hasOwn(financeSchema,kind))validateFinance(kind,row,{get,list,check,actor})
    if(['payments','expenses','payouts'].includes(kind))assignCashDesk(row,old,{list,check,actor,userId})
    if(kind==='expenses')validateExpense(row,{get,list,check,actor,old})
    if(Object.hasOwn(logisSchema,kind))validateLogis(kind,row,old,{get,list,check,actor,userId})
    if(Object.hasOwn(staySchema,kind))validateStay(kind,row,old,{get,list,check,actor,today:today()})
    if(Object.hasOwn(lifeSchema,kind))validateLife(kind,row,old,{get,list,check,actor,role,today:today()})
    if(kind==='prospects')validateProspect(row,old,{check,actor})
    if (workflow[kind]) validateWorkflow(kind,row,old,data)
    enforceActivities(kind,row,old,{get,list,check,actor,userId,role,agencyId,today:today(),snapshot:state})
    if (kind==='payments') {
      receive(row,token,payload,sameTransfer)
    }
    save.run(kind,String(row.id),JSON.stringify(row))
    if (!old && kind !== 'payments' && token) {
      db.prepare('INSERT INTO idempotency_keys(kind,token,payload,recordId) VALUES(?,?,?,?)')
        .run(kind,token,creationFingerprint(kind,payload),String(row.id))
    }
  }
  if(kind==='lots')recordLot(row,!data)
  db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(data ? old?'update':'create':'delete',kind,row.id,actor)
  if(data&&old)noteMove(db,kind,old,row,actor)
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
  const {attachments,ownerHistory,...property}=get('properties',lease.propertyId)
  return {lease,property,tenant:receiptContact(lease.tenantId),owner:receiptContact(property.ownerId),agency:get('agency',1)}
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
  const scanImages = id => db.prepare('SELECT image,backImage FROM scanner_scans WHERE id=?').get(Number(id))
  const listScans = () => db.prepare('SELECT id,createdAt,actor,category,label,source,confidence,extracted,length(image)+length(backImage) AS hasImages FROM scanner_scans ORDER BY id DESC LIMIT 60').all()
    .map(r => ({ ...r, extracted: r.extracted ? JSON.parse(r.extracted) : {} }))
  const addScan = ({ actor, category, label, source, confidence, extracted, image, backImage }) => {
    const createdAt = new Date().toISOString()
    const info = db.prepare('INSERT INTO scanner_scans(createdAt,actor,category,label,source,confidence,extracted,image,backImage) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(createdAt, actor || '', category || 'document', String(label || '').slice(0, 200), source || 'local', Number(confidence) || 0, JSON.stringify(extracted || {}), image || '', backImage || '')
    return { id: Number(info.lastInsertRowid), createdAt, actor, category, label, source, confidence, extracted, image }
  }
  const deleteScan = (scanId) => {
    check(!globalThis.logisPacket.inUse(list('caseFiles'),scanId),'Original rattaché à un document.',409)
    const info = db.prepare('DELETE FROM scanner_scans WHERE id=?').run(Number(scanId))
    check(info.changes > 0, 'Document scanné introuvable.', 404)
    return { ok: true, id: Number(scanId) }
  }

  const executeCase=(id,data,user)=>transaction(()=>{
    const file=get('caseFiles',id)
    check(data?.confirmation===String(file.id),'Confirmez le numéro du dossier.',422)
    if(file.execution)return {execution:file.execution,replay:true}
    check(file.stage==='approved'&&file.approvedBy&&file.approvedBy!==file.preparedBy,'Deux responsables distincts doivent viser ce dossier.',409)
    check(file.revision===data.expectedRevision,'Version du dossier périmée.',409)
    const run=new Map([['lotReferences',applyLotDivision],['portfolioTransfer',globalThis.applyPortfolioTransfer],['unitMerge',applyMerge],['leaseLandlordChange',applyOwnerTransfer],
      ['landTransfer',applyLandTransfer],['retentionReview',applyPurge]]).get(file.caseType)
    check(run,'Cette fiche ne permet pas une exécution.',422)
    check(operationFingerprint(file)===file.operationFingerprint,'Bien modifié ou ancien visa. Faites valider un nouveau dossier.',409)
    const actor=user.login
    const update=(kind,row)=>{
      const before=get(kind,row.id)
      if(kind==='lots')row.revision=(before.revision||0)+1
      save.run(kind,String(row.id),JSON.stringify(row))
      if(kind==='lots')recordLot(row,false)
      db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('update',?,?,?)").run(kind,row.id,actor)
    }
    if(['lotReferences','landTransfer'].includes(file.caseType))geo.guard([file.linkedId])
    const result=run(file,{db,get,list,check,actor,userId:user.id,role:user.role,today:today(),mutate,update,deleteScan})
    if(file.caseType==='retentionReview')db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('delete','scanner_scans',?,?)").run(result.id,actor)
    file.execution={at:new Date().toISOString(),actor,result}
    file.revision++
    update('caseFiles',file)
    return {execution:file.execution}
  })

  const getEnterpriseConfig = () => {
    const r = db.prepare('SELECT data FROM enterprise_settings WHERE id=1').get()
    return sanitizeEnterpriseConfig({}, r ? JSON.parse(r.data) : {})
  }
  const setEnterpriseConfig = (input,actor) => transaction(() => {
    const next = sanitizeEnterpriseConfig(input, getEnterpriseConfig())
    db.prepare('INSERT OR REPLACE INTO enterprise_settings(id,data) VALUES(1,?)').run(JSON.stringify(next))
    // Ne jamais remplacer les coordonnées déjà utilisées pour les quittances.
    if (input.location || input.legal || input.management) {
      const agency=get('agency',1)
      const values={phone:next.location.phone,email:next.location.email,address:next.location.address,
        license:next.legal.agrementNumber,name:next.legal.companyName,agent:next.management.managerName}
      const missing=Object.entries(values).filter(([k,v])=>!agency[k] && v &&
        (k!=='email' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)))
      if(missing.length){
        save.run('agency','1',JSON.stringify({...agency,...Object.fromEntries(missing)}))
        db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('update','agency','1',?)").run(actor)
      }
    }
    return next
  })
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

  transaction(()=>{
    if(!db.prepare('SELECT seq FROM stock_events LIMIT 1').get()){
      db.prepare("INSERT INTO stock_events(stamp,lot) VALUES(?,0)").run(new Date().toISOString())
      for(const lot of list('lots'))recordLot(lot)
    }
  })
  const syncRentCalls=createRentCalls(db)
  syncRentCalls()
  const processApplication=(id,data,user)=>applyCase(id,data,user,{
      db,get,list,check,save,agencyId,mutate,writable:kind=>can(kind,'write',user),
      valid:file=>exTypes.get(file.originEx)===file.caseType,
      context:()=>{
        const records=state()
        records.withdrawals=geo.withdrawals()
        projectCheckReturns(records)
        return {state:records,get,list,check,today:today(),agencyId,geoGuard:ids=>geo.guard(ids),
          geoBlocked:ids=>geo.blocked(ids),scanDigest:(id,face)=>{
            const data=scanImages(id)?.[face]
            return data&&createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex')
          }}
      }
  })
  // Vote en ligne et paiement confirmé restent protégés sur tous les chemins, y compris après l’accord d’un double visa.
  const landProtect=ops=>{
    check(!Array.isArray(ops)||ops.every(o=>o?.cells?.mode!==MODE_ONLINE),'Ce mode est réservé aux paiements confirmés par le prestataire.')
    store.vote.guard(ops)
  }
  // Un transfert de vente change aussi l’acquéreur inscrit sur la fiche du lot, s’il s’agit bien du même client.
  const moveLots=rows=>rows.filter(r=>r.sheet==='transferts'&&!r.deleted&&r.cells.ancien).flatMap(r=>{
    const id=get('landRows',r.cells.vente).cells.lot,lot=id&&list('lots').find(l=>l.id===id)
    if(!lot||lot.status==='Disponible'||lot.clientId!==r.cells.ancien)return []
    const next={...lot,clientId:r.cells.nouveau,revision:(lot.revision??0)+1}
    save.run('lots',String(id),JSON.stringify(next));recordLot(next);db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run('update','lots',String(id),r.editor)
    return [next]
  })
  const landApply=(ops,key,user)=>{
    landProtect(ops)
    const steps=store.courier.before(ops)
    const result=land.batch(ops,key,user)
    if(!result.replay){const lots=moveLots(ops.flatMap((op,i)=>op.op==='add'?[result.rows[i]]:[]));if(lots.length)result.lots=lots;store.open.notify(ops,result.rows);store.courier.after(steps,result.rows);store.push.rows(ops,result.rows,user?.id);result.rows=store.trade.after(ops,result.rows)}
    return result
  }
  const store = {db, chain, geo, geoWrite:(input,user)=>transaction(()=>geo.append(input,user)), syncRentCalls,state,list,get,kinds,close:()=>db.close(),conformite:createConformite(db),
    audit:()=>db.prepare("SELECT seq,at,action,kind,id,actor FROM audit ORDER BY seq DESC LIMIT 1000").all(),
    executeCase,
    applyCase:(id,data,user)=>transaction(()=>processApplication(id,data,user)),
    approveAndApply:(id,data,key,user)=>transaction(()=>{
      check(data.stage==='approved'&&id,'Visa requis.',422)
      const saved=writeMutation('caseFiles',id,data,key,user.login,false,user.role,user.id)
      if(saved.replay)return saved
      const expectedRevision=saved.row.revision
      const {preview}=processApplication(id,{expectedRevision,action:'preview'},user)
      check(preview.automation&&!preview.changes.length,
        'Une modification de fiche exige un aperçu. Utilisez le visa simple puis confirmez le traitement.',409)
      processApplication(id,{action:'apply',expectedRevision,confirmation:String(saved.row.id),token:preview.token},user)
      return {row:get('caseFiles',id)}
    }),
    write:(...args)=>transaction(()=>{if(args[1]&&!args[2])store.guard.guardDelete(args[0],args[1]);return writeMutation(...args)}),
    importLots:(...args)=>transaction(()=>importLots(...args)),
    landBatch:(ops,key,user)=>transaction(()=>{
      // Une fiche d’une autre succursale n’existe pas pour ce compte : son nom ne sort pas dans un refus.
      if(branch.strict(user)&&Array.isArray(ops))for(const op of ops)if(op&&['set','del'].includes(op.op)&&!branch.sees(user,op.id))check(false,'Cette ligne n’existe plus. Actualisez le registre.',404)
      store.guard.inspect(ops);store.team.keep(ops);const done=landApply(ops,key,user)
      // Une vérification terminée ne change plus : son contenu peut être daté.
      if(!done.replay)for(const r of done.rows)if(r.sheet==='verifications'&&r.cells?.resultat&&r.cells.resultat!=='En attente')store.stamps.queue('verifications',r.id)
      if(!done.replay)store.team.removed(done.rows)
      return done
    }),
    landRows:land.visible, branch, planNumbers:land.numbers,
    arrears:(...args)=>transaction(()=>arrears(...args)),
    selectedMonths:(...args)=>transaction(()=>selectedMonths(...args)),
    openRental:(...args)=>transaction(()=>openRental(...args)),
    getScannerConfig, setScannerConfig, listScans, scanImages, addScan, deleteScan,
    getEnterpriseConfig, setEnterpriseConfig, getEnterpriseLicense, setEnterpriseLicense,
    getUpdaterConfig, setUpdaterConfig
  }
  store.leads = () => []
  store.modulesOff = () => []
  store.guard = landGuard(db,{leads:()=>store.leads(),account:id=>store.account(id),host:{
    apply:landApply,dry:(ops,key,user)=>{landProtect(ops);return land.batch(ops,key,user)},atomic:transaction,
    may:(kind,user)=>check(kind==='officeVault'?['manager','superadmin'].includes(user.role):kind==='landFiles'?globalThis.landSheets.right('pieces',user,'del'):kinds.includes(kind)&&can(kind,'del',user),'Suppression non autorisée pour ce compte.',403),
    has:(kind,id)=>(kind==='officeVault'?store.vault:store.files).has(id),
    remove:(kind,id,user)=>{if(kind==='officeVault')return store.vault.remove(Number(id),user);if(kind==='landFiles')return store.files.remove(Number(id),user);check(can(kind,'del',user),'Suppression non autorisée pour ce compte.',403);return writeMutation(kind,String(id),null,null,user.login,false,user.role,user.id)}
  }})
  store.ledger = landLedger(db,{list,transaction})
  store.rgpd = createRgpd(db, {get,list,check})
  store.open = landOpen(db,{list,batch:(...args)=>store.landBatch(...args),agencyId,pay:()=>store.pay,signer:()=>store.signer,showcase:()=>store.showcase})
  store.vote = landVote(db,{list,batch:(...args)=>store.landBatch(...args),agencyId,siteUrl:()=>store.courier.siteUrl(),agency:()=>get('agency',1)})
  store.ogc = landOgc(db,{list,batch:(...args)=>store.landBatch(...args),robot:store.open.robot})
  store.jobs = createJobs(db)
  store.anchors = landAnchors(db,{jobs:store.jobs})
  store.stamps = landStamps(db,{jobs:store.jobs,list,head:()=>store.chain.head()})
  store.files = landFiles(db,{list,visible:(user,id)=>branch.sees(user,id),strict:branch.strict,jobs:store.jobs,agencyId,cloud})
  store.photos = landPhotos(db,{visible:u=>land.visible(u),cloud})
  store.names = null
  store.showcase = landShowcase(db,{list,batch:(...args)=>db.isTransaction?landApply(...args):store.landBatch(...args),jobs:store.jobs,agencyId,cloud,open:()=>store.open,names:()=>store.names})
  store.work = () => store.jobs.run({preuve:store.anchors.follow,horodatage:store.stamps.follow,...(store.watches?{veille:store.watches.follow}:{}),...(store.files.ready?{objet:store.files.erase,portail:store.showcase.erase}:{})})
  store.contact = createContactForm(db,{list,batch:(...args)=>store.landBatch(...args)})
  store.service = () => null
  store.secrets = secretBox({path,cloud,agencyId})
  store.signer = docSigner(db,{secrets:store.secrets})
  store.team = landTeam(db,{list,transaction,apply:landApply,secrets:store.secrets,agencyId,sees:(user,id)=>branch.sees(user,id),strict:branch.strict})
  store.vault = officeVault(db,{secrets:store.secrets,guard:()=>store.guard})
  openMoves(db)
  store.fraud = fraudWatch(db)
  store.copies = backupCopies(db,{agencyId,
    snapshot:()=>createBackupService(db,{agencyName:get('agency',1)?.name||'Agence',agencyId,kinds}).createSnapshot({actor:'Copie automatique'}),
    rehearse:envelope=>rehearseRestore(envelope,agencyId)})
  store.watch = docWatch(db,{open:store.open,stamps:store.stamps,vault:store.vault,files:store.files,warn:(title,detail)=>store.open.warn(title,detail)})
  store.assistant = createAssistant(db,{list,secrets:store.secrets,can,cloud,service:()=>store.service(),rows:u=>land.visible(u)})
  store.account = () => null
  store.push = createPush(db,{secrets:store.secrets,account:id=>store.account(id),
    contact:()=>{const mail=get('agency',1)?.email,site=store.courier.siteUrl();return mail?'mailto:'+mail:site.startsWith('https:')?site:null},
    sheetVisible:(id,u)=>store.service()!=='rental'&&land.visible(u).some(r=>r.id===id),
    crew:ids=>list('landRows').filter(r=>r.sheet==='personnel'&&ids.includes(r.id)&&r.cells.actif&&r.cells.compte).map(r=>String(r.cells.compte).trim().toLowerCase()),
    kindVisible:(kind,u)=>store.service()!=='land'&&can(kind,'read',u)})
  store.courier = createCourier(db,{list,agencyId,cloud,secrets:store.secrets,service:()=>store.service(),before:()=>{if(store.service()!=='rental')store.trade.tick()}})
  store.trade = landTrade(db,{list,uses:land.uses,batch:(...args)=>db.isTransaction?landApply(...args):store.landBatch(...args),agencyId,courier:()=>store.courier,push:()=>store.push,
    drop:id=>{db.prepare('DELETE FROM client_links WHERE contact=?').run(id);for(const part of [store.open,store.courier,store.portal,store.vote,store.pay])part.forget(id)}})
  store.pay = payOnline(db,{agencyId,secrets:store.secrets,transaction,quote:payable,record:recordOnline,cloud,siteUrl:()=>store.courier.siteUrl(),agency:()=>get('agency',1),service:()=>store.service()})
  store.portal = rentPortal(db,{list,agencyId,pay:store.pay,siteUrl:()=>store.courier.siteUrl(),service:()=>store.service()})
  return store
}
// Essai de restauration dans une base neuve en mémoire, fermée aussitôt. Les données réelles ne sont jamais touchées.
function rehearseRestore(envelope,agencyId){
  const spare=createStore(':memory:','Essai de restauration',false,{agencyId,uuid:randomUUID(),initialized:0},false,agencyId)
  try{
    const done=createBackupService(spare.db,{agencyName:'Essai de restauration',agencyId,kinds:spare.kinds}).restoreSnapshot(envelope,{mode:'replace',actor:'Essai de restauration'})
    const expected=envelope.counts||{},gaps=Object.keys(expected).filter(k=>Number.isFinite(expected[k])&&(done.backupCounts[k]??0)!==expected[k]).map(k=>({registre:k,attendu:expected[k],trouve:done.backupCounts[k]??0}))
    const damage=spare.db.prepare('PRAGMA integrity_check').get().integrity_check,docs=[spare.open.integrity(),spare.vault.integrity()],faults=docs.flatMap(d=>d.faults.map(f=>f.text))
    const total=Object.values(done.backupCounts).reduce((n,v)=>n+(Number(v)||0),0)
    return {ok:!gaps.length&&damage==='ok'&&!faults.length,total,gaps:gaps.slice(0,20),base:damage,documents:docs.reduce((n,d)=>n+d.count,0),faults:faults.slice(0,20),exportedAt:envelope.exportedAt}
  }finally{spare.close()}
}
export async function application(DB_PATH,cloud=false,desktopInstall=null,desktop=false){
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
    const store=createStore(path,auth.agency(id).name,id===1&&!production,auth.key(id),cloud,id)
    auth.mark(id)
    // Les images datent de plusieurs jours : seul un serveur permanent programme leur lecture.
    if(!cloud)store.watches=landWatches({list:store.list,jobs:store.jobs,agencyId:id,earth:{read:(...a)=>earth.read(...a)},batch:(ops,key,user)=>{store.landBatch(ops,key,user);broadcast(id,{kind:'landRows',method:'POST'});settle(store)}})
    store.service=()=>auth.service(id)
    store.names={of:()=>auth.names.of(id),take:name=>auth.names.take(id,name),release:()=>auth.names.release(id)}
    store.leads=()=>auth.leads(id);store.modulesOff=()=>auth.modulesOff(id)
    store.account=userId=>{const u=auth.account(userId);return u?.agencyId===id?u:null}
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
// Relais NTRIP · la session et le droit d’écrire au carnet sont relus pendant toute la liaison.
const ntrip=ntripRelay()
const publicHits=new Map(),earth=landEarth(),health=landHealth(),surroundings=landAround(overtureIndex)
scannerSessions=createScannerSessionManager(storeFor({agencyId:1}).db)
const terminal=desktop&&!cloud?createScannerNetwork((req,res)=>respond(req,res,true)):null
const scanTimer=!cloud&&setInterval(()=>scannerSessions.cleanup(),60000).unref()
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
const heartbeat=!cloud && setInterval(()=>broadcast(),5000).unref()
// Sur poste persistant, un seul passage par jour, rattrapage à l’ouverture.
let lastCallDay=day(Date.now())
const rentTimer=!cloud&&setInterval(()=>{
  const date=day(Date.now())
  if(date===lastCallDay)return
  try{
    for(const store of agencies.values())store.syncRentCalls(date)
    lastCallDay=date
    broadcast()
  }catch{console.warn('Appels de loyer différés. Nouvelle tentative dans une minute.')}
},60000).unref()
let backupTimer, closed=false
// Les comptes sont dans une base à part : une copie chiffrée par jour, conservée trente jours, rejoint le second stockage.
let accountsDay=''
async function copyAccounts(){
  const day=new Date().toISOString().slice(0,10),config=copyConfig();if(!config.ready||accountsDay===day)return
  const remote=objectStore(config),bytes=auth.dump(DB_PATH+'.comptes.tmp');await remote.putAt('plateforme/comptes/'+day+'.lpb',bytes);accountsDay=day
  const limit=new Date(Date.now()-30*86400000).toISOString().slice(0,10)
  for(const k of await remote.list('plateforme/comptes/'))if(/\d{4}-\d\d-\d\d\.lpb$/.test(k)&&k.slice(-14,-4)<limit)await remote.remove(k)
}
// Second exemplaire : chaque heure si les données ont changé, essai de restauration chaque semaine. Demande un serveur permanent.
const copyTimer=!cloud&&DB_PATH!==':memory:'&&setInterval(async()=>{for(const {agencyId} of auth.initializedAgencies()){if(closed)return;try{await storeFor({agencyId}).copies.tick()}catch{console.warn('Copie distante différée · agence',agencyId)}}try{await copyAccounts()}catch{console.warn('Copie des comptes différée')}},5*60000).unref()
// Avis aux logiciels tiers. Sur un poste, l’envoi ne retarde pas l’écriture ; en ligne, il précède la réponse, trois secondes au plus.
const settle=async store=>{const sent=Promise.all([store.modulesOff().includes('api')?0:store.open.flush(),store.push.flush(),cloud&&store.jobs.run({horodatage:store.stamps.follow},2)]).catch(()=>console.warn('Notifications différées'));if(cloud)await sent}
const hookTimer=!cloud&&setInterval(()=>{for(const store of agencies.values()){
  settle(store)
  try{store.anchors.sync();store.stamps.daily();if(store.service()!=='rental')store.watches?.sync();store.watch.daily().catch(()=>console.warn('Contrôle des documents différé'));store.work().catch(()=>console.warn('Travaux différés'))}catch{console.warn('Travaux différés')}
  if(!store.modulesOff().includes('messagerie'))store.courier.tick().catch(()=>console.warn('Messages différés'))
}},60000).unref()
function uploadBackup(agencyId){
  check(!closed,'Serveur arrêté.',503)
  const store=storeFor({agencyId})
  store.syncRentCalls()
  return createBackupService(store.db,{
    agencyName:store.get('agency',1)?.name||'Agence',agencyId,kinds:store.kinds
  }).createBackup({actor:'Sauvegarde automatique',encryptPassphrase:process.env.VAULT_KEY,type:'full'})
}
// Vercel utilise son propre cron. Sur un poste persistant, la copie distante
// nécessite un espace Blob privé dédié, configuré par l’administrateur.
if(!cloud && production && DB_PATH!==':memory:' && process.env.BLOB_READ_WRITE_TOKEN &&
    /^[a-f0-9]{64}$/i.test(process.env.VAULT_KEY||'')){
  const run=dailyBackups(()=>auth.initializedAgencies().map(row=>row.agencyId),uploadBackup)
  const tick=async()=>{
    try{
      const failures=await run()
      if(failures?.length)console.warn('Sauvegardes à réessayer pour les agences',failures)
    }catch{console.warn('Sauvegarde distante différée')}
    if(!closed)backupTimer=setTimeout(tick,300000).unref()
  }
  backupTimer=setTimeout(tick,10000).unref()
}
function linkDigest(token,code){
  check(typeof token==='string' && typeof code==='string' && /^\d{8}$/.test(code),'Partage indisponible ou code incorrect.',404)
  return createHash('sha256').update(token+'|'+code).digest('hex')
}
async function respond(req,res,localTerminal=false){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','same-origin')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Permissions-Policy','camera=(self), geolocation=(self), microphone=(self)')
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https://nominatim.openstreetmap.org https://tile.openstreetmap.org; media-src 'self' blob:; connect-src 'self' https://nominatim.openstreetmap.org; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  const origin=req.headers.origin
  if(origin && isAllowedOrigin(origin, req)){
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key, X-User-Id, X-Logis-Device')
    res.setHeader('Vary', 'Origin')
  }
  const url=new URL(req.url,'http://localhost')
  const pathname=url.pathname.length>5?url.pathname.replace(/\/+$/,''):url.pathname, method=req.method
  // QGIS demande les droits d’une couche par OPTIONS, sans origine de navigateur.
  const layers=/^\/api\/v1\/ogc(\/|$)/.test(pathname)
  if(method==='OPTIONS'&&!(layers&&!origin)){
    check(!origin || isAllowedOrigin(origin, req), 'Origine non autorisée.', 403)
    res.statusCode=204
    return res.end()
  }
  if(!pathname.startsWith('/api/'))return serveFile(req,res,pathname)
  res.setHeader('Content-Type','application/json; charset=utf-8')
  let redactImages
  // Serveur permanent : les longues lectures partent compressées. En ligne, l’hébergeur s’en charge déjà.
  const json=data=>{
    const text=JSON.stringify(data,redactImages)
    if(cloud||method!=='GET'||text.length<8192||!/(?:^|,)\s*gzip\s*(?:,|;|$)/i.test(req.headers['accept-encoding']||''))return res.end(text)
    return compressStatic(text).then(z=>{res.setHeader('Content-Encoding','gzip');res.setHeader('Vary',[res.getHeader('Vary'),'Accept-Encoding'].filter(Boolean).join(', '));res.end(z)})
  }
  const [, ,kind,id,...rest]=pathname.split('/')
  function tokenStore(token){
    if(typeof token!=='string'||!/^\d{1,15}\.[a-f0-9]{64}$/.test(token))return
    const agencyId=Number(token.split('.')[0])
    if(auth.initializedAgencies().some(a=>a.agencyId===agencyId)&&auth.agency(agencyId)?.active)return storeFor({agencyId})
  }
  if(kind==='shared-report' && method==='POST'&&!id){
    hitLimit(req,'shared-report',20)
    const {token,code}=await body(req,kind)
    const owner=tokenStore(token)
    const digest=linkDigest(token,code)
    const report=owner?.db.prepare('SELECT id,contact,summary FROM client_links WHERE digest=? AND expires>?').get(digest,Date.now())
    check(report,'Partage indisponible ou code incorrect.',404)
    const {label,lines,expires,selectionId,selectedLots}=JSON.parse(report.summary)
    if(selectionId){
      const files=owner.list('caseFiles')
      const stock=new Map(owner.list('lots').map(r=>[r.id,r]))
      const valid=files.some(f=>f.id===selectionId&&f.caseType==='salesSelection'&&f.stage==='approved'&&f.linkedId===report.contact)
        &&!owner.geo.blocked(selectedLots.map(l=>l.id)).size
        &&selectedLots.every(({id,price})=>stock.get(id)?.price===price&&globalThis.prospectSales.available(stock.get(id),{caseFiles:files},day(Date.now())))
      if(!valid){
        owner.db.prepare('DELETE FROM client_links WHERE id=?').run(report.id)
        check(false,'Partage indisponible ou code incorrect.',404)
      }
    }
    owner.db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('read','client_links',?,'Destinataire du lien')").run(report.id)
    return json({label,lines,expires})
  }
  if(kind==='verify-receipt'&&method==='GET'&&!rest.length){
    hitLimit(req,'verify-receipt',60)
    const issuer=tokenStore(id)
    const row=issuer?.db.prepare("SELECT id,json_extract(data,'$.receipt') AS receipt FROM records WHERE kind='payments' AND json_extract(data,'$.verificationToken')=?").get(id)
    res.setHeader('Content-Type','text/plain; charset=utf-8')
    if(!row || !/^RL-\d{4}-\d+$/.test(row.receipt)){
      res.statusCode=404
      return res.end('Référence inconnue')
    }
    if(rejectedChecks(issuer.list('caseFiles')).has(Number(row.id)))return res.end('Référence '+row.receipt+' · Chèque rejeté · Ne vaut pas quittance')
    return res.end('Référence '+row.receipt+' confirmée')
  }
  // --- Accès extérieurs au service foncier · voir land-open.mjs
  // Un module fermé par la formule ferme aussi ses adresses publiques.
  const outside=(agencyId,module,refusal='Accès indisponible.')=>{
    check(auth.initializedAgencies().some(a=>a.agencyId===agencyId)&&auth.agency(agencyId)?.active&&auth.service(agencyId)!=='rental'&&!(module&&auth.modulesOff(agencyId).includes(module)),refusal,404)
    return storeFor({agencyId})
  }
  // Page publique, par son lien ou par son nom court. Une seule réponse, que l’agence existe ou non.
  const published=input=>{
    const none='Cette page n’est pas publiée.',agencyId=input.nomPage!==undefined?auth.names.find(input.nomPage):typeof input.token==='string'&&/^\d{1,15}\./.test(input.token)?Number(input.token.split('.')[0]):null
    check(agencyId,none,404);const store=outside(agencyId,'portails',none),token=store.open.pageToken()
    check(token&&(input.nomPage!==undefined||input.token===token),none,404);return {agencyId,store,data:{...input,token}}
  }
  // Fichiers et médias des portails, en octets : jamais ouverts par le navigateur, toujours remis comme pièce jointe.
  const attach=f=>{res.setHeader('Content-Type','application/octet-stream');res.setHeader('X-Fichier-Type',f.type);res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(f.name));return res.end(f.bytes)}
  if(pathname==='/api/portal-file'){
    check(method==='POST','Méthode non autorisée.',405)
    const sending=req.headers['content-type']==='application/octet-stream',refusal='Accès indisponible ou code incorrect.'
    hitLimit(req,sending?'portal-send':'portal-file',sending?20:120)
    const data=sending?{token:String(req.headers['x-portail-lien']||''),code:String(req.headers['x-portail-code']||'')}:await body(req,'portal')
    if(data.vue!==undefined)return attach(await published(data).store.showcase.publicView(data.vue))
    check(typeof data.token==='string'&&/^\d{1,15}\./.test(data.token),refusal,404)
    const store=outside(Number(data.token.split('.')[0]),'portails',refusal),who=store.open.enter(data)
    if(!sending)return attach(await store.showcase.download(who,data))
    let name='';try{name=decodeURIComponent(String(req.headers['x-portail-nom']||''))}catch{}
    return json(await store.showcase.deposit(who,name,await rawBody(req,kind)))
  }
  if(pathname==='/api/portal'){
    check(method==='POST','Méthode non autorisée.',405)
    hitLimit(req,'portal',60)
    const data=await body(req,kind)
    check(typeof data.token==='string'&&/^\d{1,15}\./.test(data.token),'Accès indisponible ou code incorrect.',404)
    const agencyId=Number(data.token.split('.')[0]),store=outside(agencyId,'portails','Accès indisponible ou code incorrect.')
    const {changed,...result}=store.open.portal(data)
    if(changed){broadcast(agencyId,{kind:'landRows',method});await settle(store)}
    return json(result)
  }
  // --- Portails du propriétaire et du locataire · voir rent-portal.mjs
  if(pathname==='/api/rent-portal'){
    check(method==='POST','Méthode non autorisée.',405)
    hitLimit(req,'rent-portal',60)
    const data=await body(req,kind),store=tokenStore(data.token)
    // Un refus répond 200 : le nombre de codes faux est ainsi conservé, y compris en ligne.
    return json(store&&auth.service(Number(data.token.split('.')[0]))!=='land'?store.portal.open(data):{refus:'Accès indisponible ou code incorrect.'})
  }
  // Vote d’un copropriétaire · lien personnel et code, voir land-vote.mjs.
  if(pathname==='/api/vote'){
    check(method==='POST','Méthode non autorisée.',405)
    hitLimit(req,'vote',60)
    const data=await body(req,kind),store=tokenStore(data.token)
    return json(store&&auth.service(Number(data.token.split('.')[0]))!=='rental'?store.vote.page(data):{refus:'Lien indisponible ou code incorrect.'})
  }
  // Page du payeur · le montant et l’état viennent du serveur. Voir pay-online.mjs.
  // Avis d’un client après livraison · lien personnel, voir land-trade.mjs.
  if(pathname==='/api/avis'){
    check(method==='POST','Méthode non autorisée.',405)
    hitLimit(req,'avis',60)
    const data=await body(req,kind)
    check(typeof data.token==='string'&&/^\d{1,15}\./.test(data.token),'Ce lien n’est plus valable.',404)
    const agencyId=Number(data.token.split('.')[0]),store=outside(agencyId,undefined,'Ce lien n’est plus valable.'),out=store.trade.page(data)
    if(data.action)broadcast(agencyId,{kind:'landRows',method})
    return json(out)
  }
  if(pathname==='/api/pay-page'){
    check(method==='POST','Méthode non autorisée.',405)
    hitLimit(req,'pay-page',30)
    const data=await body(req,kind),agencyId=data.action==='retour'?agencyOf(data.reference):null
    const store=agencyId?auth.initializedAgencies().some(a=>a.agencyId===agencyId)&&auth.agency(agencyId)?.active&&storeFor({agencyId}):tokenStore(data.token)
    check(store,'Ce lien de paiement n’existe pas ou a été retiré.',404)
    const {recorded,...out}=await store.pay.page(data)
    if(recorded){broadcast(agencyId??Number(data.token.split('.')[0]),{kind:recorded==='loyer'?'payments':'landRows',method})}
    return json(out)
  }
  if(pathname==='/api/public-page'){
    check(method==='POST','Méthode non autorisée.',405)
    hitLimit(req,'public-page',60)
    const {data,store}=published(await body(req,kind)),page=store.open.publicPage(data)
    return json(data.tarif===undefined?{...page,...store.showcase.page(),formulaire:store.contact.active(),terrains:store.trade.catalog()}:page)
  }
  if(pathname==='/api/public-contact'){
    check(method==='POST','Méthode non autorisée.',405)
    const ask=await body(req,kind)
    hitLimit(req,ask.action==='ticket'?'contact-ticket':'contact',ask.action==='ticket'?30:6)
    const {data,agencyId,store}=published(ask),result=store.contact.receive(data)
    if(result.ok){broadcast(agencyId,{kind:'landRows',method});await settle(store)}
    return json(result)
  }
  if(kind==='verify-document'&&method==='GET'&&id&&!rest.length){
    hitLimit(req,'verify-document',60)
    check(/^\d{1,15}\.[a-f0-9]{32}$/.test(id),'Aucun document ne correspond à ce code.',404)
    const agencyId=Number(id.split('.')[0]),known=auth.initializedAgencies().some(a=>a.agencyId===agencyId)&&auth.agency(agencyId)?.active&&storeFor({agencyId})
    const store=known&&known.open.rentalSeal(id)?known:outside(agencyId,undefined,'Aucun document ne correspond à ce code.');return json({...store.open.verify(id),horodatage:store.stamps.ofSeal(id)})
  }
  if(kind==='v1'&&layers){
    hitLimit(req,'ogc',600)
    try{
      // QGIS et GDAL envoient la clé en mot de passe, les autres logiciels en jeton.
      const given=String(req.headers.authorization||''),basic=/^Basic ([A-Za-z0-9+/=]{1,400})$/i.exec(given)
      const secret=/^lp[at]_(\d{1,15})_[a-f0-9]{48}$/.exec(basic?Buffer.from(basic[1],'base64').toString().split(':').slice(1).join(':'):given.replace(/^Bearer /i,''))
      check(secret,'Clé requise : saisissez la clé d’accès comme mot de passe.',401)
      const agencyId=Number(secret[1]),store=outside(agencyId,'api'),key=store.open.access(secret[0])
      const data=['POST','PUT'].includes(method)?(check(/^application\/(geo\+)?json(?:;|$)/i.test(req.headers['content-type']||''),'Format GeoJSON requis.',415),await body(req,kind)):undefined
      const secure=String(req.headers['x-forwarded-proto']||'').split(',')[0].trim()==='https'||!!process.env.VERCEL
      const out=store.ogc.handle({key,method,path:pathname.split('/').slice(4).map(decodeURIComponent),query:url.searchParams,headers:req.headers,data,base:(secure?'https://':'http://')+req.headers.host+'/api/v1/ogc'})
      store.open.api.note(key,{route:'cartographie '+method,sheet:pathname.split('/')[5]?decodeURIComponent(pathname.split('/')[5]):'',lines:out.data?.features?.length??(out.data?.type==='Feature'?1:0),ip:clientIp(req)})
      if(out.changed){broadcast(agencyId,{kind:'landRows',method});await settle(store)}
      for(const [k,v] of Object.entries(out.headers))res.setHeader(k,v)
      res.statusCode=out.status
      return out.data===undefined?res.end():json(out.data)
    }catch(e){
      const status=e instanceof URIError?400:e.status
      if(!status)throw e
      if(status===401)res.setHeader('WWW-Authenticate','Basic realm="LOGIS PRO AFRICA", charset="UTF-8"')
      for(const [k,v] of Object.entries(e.headers||{}))res.setHeader(k,v)
      res.statusCode=status
      return json({code:String(status),description:e.message,error:e.message})
    }
  }
  // OData en lecture seule pour les outils d’analyse · clé en mot de passe ou en jeton. Voir land-odata.mjs.
  if(kind==='v1'&&id==='odata'){
    hitLimit(req,'api',240)
    try{
      const given=String(req.headers.authorization||''),basic=/^Basic ([A-Za-z0-9+/=]{1,400})$/i.exec(given)
      const secret=/^lp[at]_(\d{1,15})_[a-f0-9]{48}$/.exec(basic?Buffer.from(basic[1],'base64').toString().split(':').slice(1).join(':'):given.replace(/^Bearer /i,''))
      check(secret,'Clé requise : saisissez la clé d’accès comme mot de passe.',401);check(method==='GET','Lecture seule.',405)
      const store=outside(Number(secret[1]),'api'),key=store.open.access(secret[0]),used=store.open.api.used(key)
      if(used>=QUOTA)res.setHeader('Retry-After','60')
      check(used<QUOTA,'Quota de '+QUOTA+' appels par minute atteint.',429)
      const secure=String(req.headers['x-forwarded-proto']||'').split(',')[0].trim()==='https'||!!process.env.VERCEL
      const out=odata({key,path:rest.map(decodeURIComponent).filter((p,i,a)=>p||i<a.length-1),query:url.searchParams,base:(secure?'https://':'http://')+req.headers.host,all:store.open.reader().all})
      store.open.api.note(key,{route:'OData',sheet:out.sheet,lines:out.lines,ip:clientIp(req)})
      for(const [k,v] of Object.entries(out.headers))res.setHeader(k,v)
      return res.end(out.body)
    }catch(e){
      const status=e instanceof URIError?400:e.status;if(!status)throw e
      if(status===401)res.setHeader('WWW-Authenticate','Basic realm="LOGIS PRO AFRICA", charset="UTF-8"')
      res.statusCode=status;res.setHeader('OData-Version','4.0');res.setHeader('Content-Type','application/json;charset=utf-8');return res.end(odataError({status,message:e.message}))
    }
  }
  if(kind==='v1'){
    hitLimit(req,'api',240)
    // Jetons courts OAuth 2.0. Les erreurs suivent la RFC 6749.
    if(id==='oauth'){
      check(method==='POST'&&rest.length===1&&['token','revoke'].includes(rest[0]),'Ressource introuvable.',404)
      hitLimit(req,'oauth',30)
      res.setHeader('Pragma','no-cache')
      try{
        const ask=readClient(req.headers,(await rawBody(req,'oauth')).toString()),store=outside(ask.agencyId,'api')
        return json(rest[0]==='token'?store.open.api.issue(ask):store.open.api.revoke(ask))
      }catch(e){
        if(!e.status)throw e
        res.statusCode=e.oauth?e.status:401
        if(res.statusCode===401)res.setHeader('WWW-Authenticate','Basic realm="LOGIS PRO AFRICA", charset="UTF-8"')
        return json({error:e.oauth||'invalid_client',error_description:e.oauth?e.message:'Identifiant ou secret incorrect, expiré ou révoqué.'})
      }
    }
    const secret=/^Bearer (lp[at]_(\d{1,15})_[a-f0-9]{48})$/.exec(String(req.headers.authorization||''))
    check(secret,'Clé requise : Authorization: Bearer lpa_…',401)
    const agencyId=Number(secret[2]),store=outside(agencyId,'api'),key=store.open.access(secret[1])
    const used=store.open.api.used(key),note=(route,sheet,lines)=>store.open.api.note(key,{route,sheet,lines,ip:clientIp(req)})
    res.setHeader('X-RateLimit-Limit',String(QUOTA));res.setHeader('X-RateLimit-Remaining',String(Math.max(0,QUOTA-1-used)))
    if(used>=QUOTA)res.setHeader('Retry-After','60')
    check(used<QUOTA,'Quota de '+QUOTA+' appels par minute atteint.',429)
    if(id==='openapi.json'&&method==='GET'){note('description','',0);return json(store.open.openapi((req.headers['x-forwarded-proto']==='https'||production?'https://':'http://')+req.headers.host))}
    if(id==='graphql-schema'&&method==='GET'&&!rest.length){note('description','',0);res.setHeader('Content-Type','text/plain; charset=utf-8');return res.end(schemaText(key))}
    if(id==='graphql'&&!rest.length){
      check(method==='POST','GraphQL se demande en POST.',405);check(/^application\/json(?:;|$)/i.test(req.headers['content-type']||''),'Format JSON requis.',415)
      const ask=await body(req,kind)
      try{
        const out=graphql(store.open.reader(),key,ask);for(const [sheet,n] of Object.entries(out.lines))note('graphql',sheet,n);if(!Object.keys(out.lines).length)note('graphql','',0)
        return json({data:out.data,extensions:{cout:out.cost}})
      }catch(e){if(!e.graphql)throw e;note('graphql refusé','',0);res.statusCode=e.status;return json({errors:[{message:e.message}]})}
    }
    check(id&&!rest.length&&['GET','POST'].includes(method),'Ressource introuvable.',404)
    if(method==='POST'){
      check(/^application\/json(?:;|$)/i.test(req.headers['content-type']||''),'Format JSON requis.',415)
      const saved=store.open.push(key,id,await body(req,kind),req.headers['idempotency-key'])
      note('écriture',id,saved.lignes.length)
      if(!saved.rejoue)broadcast(agencyId,{kind:'landRows',method})
      await settle(store)
      return json(saved)
    }
    const q=url.searchParams,page=store.open.read(key,id,{limit:q.get('limit'),after:q.get('after'),since:q.get('since')})
    note('lecture',id,page.donnees.length)
    if(q.get('format')!=='csv')return json(page)
    const cols=['id','modifie',...globalThis.landSheets.sheets[id].columns.map(c=>c.key)]
    const cell=v=>{const s=v===null||v===undefined?'':String(v);return '"'+(typeof v==='string'&&/^[=+\-@\t\r]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}
    res.setHeader('Content-Type','text/csv; charset=utf-8')
    if(page.suivant)res.setHeader('X-Suivant',String(page.suivant))
    return res.end([cols.join(','),...page.donnees.map(r=>cols.map(c=>cell(r[c])).join(','))].join('\r\n'))
  }
  // Désinscription · page publique, ou geste direct du logiciel de courriel (RFC 8058).
  if(kind==='unsubscribe'){
    check(method==='POST'&&!rest.length,'Méthode non autorisée.',405)
    hitLimit(req,'unsubscribe',30)
    const data=id?{token:id,confirm:true}:await body(req,kind)
    check(/^\d{1,15}\./.test(String(data.token)),'Ce lien n’est plus valable. Contactez le cabinet.',404)
    const agencyId=Number(String(data.token).split('.')[0])
    check(auth.initializedAgencies().some(a=>a.agencyId===agencyId),'Ce lien n’est plus valable. Contactez le cabinet.',404)
    return json(storeFor({agencyId}).courier.unsubscribe(data.token,data.confirm===true))
  }
  if(method==='GET'&&pathname==='/api/health'){
    return json({ok:true,status:'healthy',mode:staging()?'preproduction':production?'production':'demo',timestamp:new Date().toISOString()})
  }
  // Mesures techniques pour Prometheus, protégées par un jeton propre. Aucune donnée d’agence.
  if(pathname==='/api/metrics'){
    check(method==='GET','Méthode non autorisée.',405)
    const token=process.env.METRICS_TOKEN||''
    check(token.length>=32,'Mesures non configurées : renseignez METRICS_TOKEN (32 caractères au moins).',503)
    const a=createHash('sha256').update('Bearer '+token).digest(),b=createHash('sha256').update(String(req.headers.authorization||'')).digest()
    check(timingSafeEqual(a,b),'Accès refusé.',401)
    if(!cloud)watchLoop()
    const sum=fn=>[...agencies.values()].reduce((n,s)=>n+fn(s),0),count=(s,sql)=>s.db.prepare(sql).get().n
    const size=s=>s.db.prepare('PRAGMA page_count').get().page_count*s.db.prepare('PRAGMA page_size').get().page_size,jobs=state=>sum(s=>s.jobs.counts()[state]||0)
    res.setHeader('Content-Type','text/plain; version=0.0.4; charset=utf-8')
    return res.end(render([
      ['logis_instance_info','Type d’hébergement de cette instance.',[[{hebergement:cloud?'sans_serveur':'permanent'},1]]],
      ['logis_base_octets','Taille des bases SQLite ouvertes, hors comptes.',[[{},sum(size)]]],
      ['logis_agences_ouvertes','Bases d’agence ouvertes par cette instance.',[[{},agencies.size]]],
      ['logis_file_attente','Travaux en attente ou abandonnés.',[[{file:'notifications',etat:'attente'},sum(s=>count(s,'SELECT count(*) AS n FROM open_queue'))],[{file:'travaux',etat:'attente'},jobs('attente')],[{file:'travaux',etat:'abandon'},jobs('abandon')]]],
      ['logis_connexions_directes','Écrans reliés en direct.',[[{},peers.size]]]
    ]))
  }
  if(kind==='cron'&&['/api/cron/backup','/api/cron/messages','/api/cron/messages/envoi'].includes(pathname)){
    check(method==='GET','Méthode non autorisée.',405)
    const secret=process.env.CRON_SECRET||''
    check(secret.length>=32,pathname==='/api/cron/backup'?'Sauvegarde automatique non configurée.':'Passage programmé non configuré.',503)
    const expected=Buffer.from('Bearer '+secret)
    const provided=Buffer.from(String(req.headers.authorization||''))
    check(provided.length===expected.length&&timingSafeEqual(provided,expected),'Accès refusé.',403)
    // En ligne, un premier passage réserve les messages et le suivant les envoie : jamais de doublon après un conflit.
    if(pathname!=='/api/cron/backup'){
      let count=0
      for(const {agencyId} of auth.initializedAgencies()){
        const {courier,modulesOff}=storeFor({agencyId});if(modulesOff().includes('messagerie'))continue
        count+=pathname.endsWith('/envoi')?(await courier.dispatch()).sent:courier.prepare().count
        await settle(storeFor({agencyId}))
      }
      return json({ok:true,count})
    }
    check(process.env.VAULT_KEY&&/^[a-f0-9]{64}$/i.test(process.env.VAULT_KEY),'Clé de chiffrement des sauvegardes invalide.',503)
    check(process.env.BLOB_READ_WRITE_TOKEN,'Stockage cloud Vercel Blob non configuré.',503)
    const backups=[]
    // Une invocation serverless ne charge initialement que l’agence principale.
    const failures=[]
    for(const {agencyId} of auth.initializedAgencies()){
      try {
        const saved=await uploadBackup(agencyId)
        backups.push({agencyId,key:saved.key,exportedAt:saved.exportedAt})
        const {copies}=storeFor({agencyId});if(copies.ready)await copies.copy()
      } catch {
        failures.push(agencyId)
      }
    }
    if(failures.length)res.statusCode=503
    return json({ok:!failures.length,created:backups.length,backups,failures})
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
    // Référence d’un lien d’agence : sa propre clé contrôle la signature, puis le prestataire est interrogé avant toute écriture.
    const payee=agencyOf(payload.data?.reference)
    if(payee){
      check(auth.initializedAgencies().some(a=>a.agencyId===payee),'Paiement inconnu.',404)
      const store=storeFor({agencyId:payee})
      store.pay.signed(raw,signature)
      if(payload.event==='charge.success'){
        try{
          const paid=await store.pay.confirm(payload.data.reference)
          if(paid.recorded)broadcast(payee,{kind:'payments',method})
        }catch(e){if(e.status!==409)throw e}
      }
      return json({status:'success'})
    }
    const secret=process.env.PAYSTACK_SECRET_KEY
    if(!secret||typeof secret!=='string')throw Object.assign(Error('Serveur non configuré pour les webhooks.'),{status:503})
    // Paystack signe le corps brut en HMAC SHA-512.
    const hmac=createHmac('sha512',secret)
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
      check(/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')||['/api/land-files','/api/portal-media'].includes(pathname)&&req.headers['content-type']==='application/octet-stream','Format JSON requis.',415)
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
    // Une connexion inhabituelle rejoint les alertes du cabinet foncier, et ses notifications.
    const warn=()=>{for(const a of auth.alerts())if(auth.service(a.agencyId)==='land'||!production)try{
      storeFor(a).open.warn('Connexion inhabituelle · '+a.name,a.reasons.join('. ')+'. Demandez à la personne si c’était elle.')
    }catch{console.warn('Alerte de connexion à relire dans l’écran Sécurité')}}
    let result
    try{result=await auth.handle(req,res,pathname,data,agencyId=>{
      // Lecture limitée aux coordonnées commerciales de l’agence validée.
      const store=storeFor({agencyId})
      const {legal,location}=store.getEnterpriseConfig()
      const profile=store.get('agency',1)
      return {agencyId,name:legal.companyName||profile.name,address:location.address||profile.address,
        phone:location.phone||profile.phone,email:location.email||profile.email,rccm:legal.rccm,ncc:legal.ncc}
    })}finally{warn()}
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
    if(data.service!==undefined)check(globalThis.servicePlans.open(data.service),'Choisissez un seul domaine : locatif ou foncier.')
    check(['annuel','entreprise'].includes(data.plan),'Formule invalide.',422)
    check(['virement','cheque'].includes(data.paymentMethod),'Choisissez un virement bancaire ou un chèque.',422)
    check(data.cgu===true&&data.confidentialite===true,'Acceptez les CGU et la politique de confidentialité.',422)
    const store1=storeFor({agencyId:1})
    store1.db.exec('CREATE TABLE IF NOT EXISTS public_leads(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, data TEXT NOT NULL, at TEXT DEFAULT CURRENT_TIMESTAMP)')
    const info=store1.db.prepare('INSERT INTO public_leads(kind,data) VALUES(?,?)').run('signup',JSON.stringify({
      agenceName:data.agenceName.trim(),responsable:data.responsable.trim(),email:data.email.trim().toLowerCase(),
      telephone:data.telephone.trim(),ville:String(data.ville||'').trim().slice(0,100),plan:data.plan,service:data.service,paymentMethod:String(data.paymentMethod||'').trim().slice(0,60)
    }))
    return json({status:'success',requestId:Number(info.lastInsertRowid),message:'Demande d’essai de 14 jours enregistrée. Vous recevrez vos accès d’activation par e-mail après vérification.'})
  }
  // Terminal par QR temporaire. Sur PC, seule la passerelle TLS reçoit les photos.
  if(kind==='scanner' && id==='pair' && rest.length>=1){
    check(!terminal||localTerminal,'Session indisponible.',404)
    hitLimit(req, 'scanner-pair', 30)
    const code=decodeURIComponent(rest[0])
    const sess=scannerSessions.resolveSession(code)
    check(sess,'Session d’appairage introuvable ou expirée. Générez un nouveau QR Code sur le poste principal.',404)
    check(auth.canScan(sess.userId),'Scanner désactivé pour ce compte.',403)
    const pairStore=storeFor({agencyId:sess.agencyId})
    const cfg=pairStore.getScannerConfig()
    check(cfg.enabled && cfg.allowMobileTerminal,'Le terminal smartphone est désactivé dans la configuration de l’agence.',403)
    if(method==='GET' && rest.length===1){
      return json({
        ok:true, category:sess.category, status:sess.status,
        expiresAt:sess.expiresAt,
        agencyName:pairStore.get('agency',1)?.name||'LOGIS PRO AFRICA',
        config:{defaultDocumentQuality:cfg.defaultDocumentQuality,maxPhotoKb:cfg.maxPhotoKb,ocrMode:cfg.ocrMode}
      })
    }
    if(method==='POST' && rest.length===2 && rest[1]==='upload'){
      check(sess.status==='waiting','Ce QR Code a déjà été utilisé. Générez une nouvelle session sur le poste principal.',409)
      const data=await body(req,'scanner')
      const category=sess.category
      check(!data.category || data.category===category,'Catégorie incompatible avec cette session.',422)
      const label=typeof data.label==='string'?data.label.trim().slice(0,200):''
      const {imageDataUrl,backImageDataUrl,extracted}=await readScan(data,category,cfg)
      check(auth.canScan(sess.userId),'Scanner désactivé pour ce compte.',403)
      check(!terminal||terminal.authorized(sess.token),'Session du poste fermée.',403)
      const current=pairStore.getScannerConfig()
      check(current.enabled&&current.allowMobileTerminal,'Terminal désactivé.',403)
      const claim=scannerSessions.claimSession(sess.token)
      check(claim,'Session déjà utilisée ou expirée.',409)
      const retain=current.keepOriginalImage&&cfg.keepOriginalImage
      const storedScan=pairStore.addScan({
        actor:`${sess.actor} (Mobile)`,
        category,
        label:label||(category==='id_card'?'Carte d’identité scannée':category==='photo'?'Photo terrain':'Document scanné'),
        source:extracted.source,
        confidence:extracted.confidence,
        extracted:extracted.fields,
        image:retain?imageDataUrl:'', backImage:retain?backImageDataUrl:''
      })
      check(scannerSessions.completeClaim(sess.token,claim,{
        scanId:storedScan.id,
        category,
        label:storedScan.label,
        imageDataUrl:retain?imageDataUrl:'',
        backImageDataUrl:retain?backImageDataUrl:'',
        extracted
      }),'Session expirée. Vérifiez l’historique avant tout nouvel envoi.',409)
      broadcast(sess.agencyId,{kind:'scanner',method:'UPLOAD',scanId:storedScan.id})
      return json({ok:true,scanId:storedScan.id,extracted})
    }
    check(false,'Action terminal mobile non supportée.',404)
  }
  check(!auth.held(req),'Activez la double authentification de votre compte pour continuer.',403)
  const user=auth.session(req)
  if(user&&place.getStore())place.getStore().device=auth.place(req)
  // La démonstration s’ouvre dans un seul domaine à la fois.
  const serviceOf=u=>auth.service(u.agencyId)??auth.demoSpace(req)
  check(user,'Authentification requise.',401)
  check(!req.headers['x-user-id'] || req.headers['x-user-id']===String(user.id),'Compte de session modifié.',401)

  const hideDetails=!can('agency','write',user)
  const noScanner=!can('scanner','read',user)
  redactImages=(key,value)=>{
    if(noScanner&&['idFrontImage','idBackImage','attachments'].includes(key))return undefined
    if(hideDetails&&['bank','bankIban','bankAccountNumber'].includes(key)&&typeof value==='string'&&value)
      return '••••'+(value.length>4?value.slice(-4):'')
    if(['originalLoan','originalVault'].includes(value?.caseType) && value.authorId!==user.id && value.details?.locker)
      return {...value,details:{...value.details,locker:undefined}}
    return value
  }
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
  const shutModules=auth.modulesOff(user.agencyId),needs=module=>check(!shutModules.includes(module),'Module fermé par votre formule · '+MODULES[module]+'. Contactez LOGIS PRO AFRICA.',403)
  if(kind==='assistant'||kind==='assistant-query')needs('assistant')
  if(kind==='courier'&&method!=='GET')needs('messagerie')
  if(kind==='land-earth'||kind==='land-around')needs('cartes')
  // Les fichiers déjà déposés restent lisibles et supprimables.
  if(kind==='land-files'&&method==='POST'&&!id)needs('fichiers')
  // Une agence locative n’accède à aucune fonction foncière, et inversement, y compris par l’API.
  const refuseForeign=(name=kind)=>check(!globalThis.servicePlans.foreign(serviceOf(user),name),
    'Cette fonction ne fait pas partie du domaine de votre agence.',403)
  refuseForeign()
  const foreignFile=file=>{
    const activity=globalThis.logisExCatalog.find(e=>e.id===file.originEx&&(!file.caseType||e.caseType===file.caseType))
    const link=caseTools.find(file.caseType)?.link,service=serviceOf(user)
    const domain=activity?globalThis.logisExDomain(activity,link):globalThis.servicePlans.only.land.includes(link)?'land':globalThis.servicePlans.only.rental.includes(link)?'rental':'both'
    return ['rental','land'].includes(service)&&domain!=='both'&&domain!==service
  }
  function checkActivityDomain(id){
      const file=store.get('caseFiles',id)
      const activity=globalThis.logisExCatalog.find(e=>e.id===file.originEx&&e.caseType===file.caseType)
      check(activity,'Activité non identifiée.',409)
      const service=serviceOf(user)
      const domain=globalThis.logisExDomain(activity,caseTools.find(file.caseType).link)
      const transaction=service==='land'||store.list('caseFiles').some(c=>c.caseType==='branchLicense'&&c.stage==='approved'&&
        c.details.unit==='Siège'&&c.details.activity==='Transaction'&&(!c.details.closed||c.details.closed>day(Date.now())))
      check(!(domain==='land'&&service==='rental'||domain==='rental'&&transaction),'Traitement hors du service activé.',403)
  }

  if(kind==='geo-vault'){
    check(!rest.length&&((method==='GET'&&!id)||method==='POST'),'Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,kind):null
    const current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental'&&can('caseFiles','write',current),'Coffre réservé à la direction habilitée.',403)
    res.setHeader('Cache-Control','private, no-store')
    const vault=createGeoVault(store.db,store.list,{cloud})
    if(!data)return json(vault.list(current))
    if(id){
      check(/^[1-9]\d*$/.test(id)&&Number.isSafeInteger(Number(id)),'Pièce introuvable.',404)
      return json(vault.read(Number(id),current))
    }
    const result=vault.save(data,current)
    if(!result.replay)broadcast(user.agencyId,{kind:'lots',method})
    return json(result)
  }
  if(kind==='geo560'&&!id){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const input=method==='POST'?await body(req,kind):null
    const current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    const terrain=current.role==='foncier'&&current.restrictions.every(r=>['readOnly','lots','exports','delete','backup'].includes(r))
    const writable=can('caseFiles','write',current)||(terrain&&can('lots','write',current))
    check(serviceOf(user)!=='rental'&&(terrain||can('caseFiles','read',current)),'Registre réservé aux responsables fonciers habilités.',403)
    if(input)check(writable&&(!terrain||['map','topo'].includes(input.kind)||(input.kind==='decision'&&input.data?.action==='resolve')),'Opération non autorisée sur le registre.',403)
    res.setHeader('Cache-Control','private, no-store')
    if(!input)return json({...store.geo.read({id:user.id,role:current.role,restrictions:current.restrictions}),writable})
    const result=store.geoWrite(input,current)
    broadcast(user.agencyId,{kind:'lots',method})
    return json(result)
  }
  if(kind==='agency-service'&&method==='POST'&&!id){
    const data=await body(req,kind)
    const current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId&&can('agency','write',current),'Responsable de l’agence requis.',403)
    const result=auth.chooseService(current,data.service)
    broadcast(user.agencyId,{kind:'agency',method})
    return json(result)
  }
  if(['case-executions','case-applications'].includes(kind)&&method==='POST'&&id&&!rest.length){
    const data=await body(req,kind)
    const current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId&&can('caseFiles','write',current),'Responsable habilité requis.',403)
    if(kind==='case-applications')checkActivityDomain(id)
    const result=kind==='case-applications'?store.applyCase(id,data,current):store.executeCase(id,data,current)
    if(!result.replay&&!result.preview)broadcast(user.agencyId,{kind:'caseFiles',id,method})
    return json(result)
  }
  if(kind==='export-check'&&method==='POST'&&!id){
    const allowed=can('contacts','read',user)&&!user.restrictions?.includes('exports')
    store.db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(allowed?'export':'denied','contacts',0,user.login)
    check(allowed,'Export interdit pour ce compte.',403)
    return json({allowed})
  }
  if(kind==='client-links' && !rest.length){
    if(!can('caseFiles','write',user) || user.restrictions?.includes('exports')){
      store.db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('denied','client_links',0,?)").run(user.login)
      check(false,'Partage réservé à la direction habilitée.',403)
    }
    const db=store.db
    db.prepare('DELETE FROM client_links WHERE expires<=?').run(Date.now())
    if(method==='GET'&&!id)return json(db.prepare('SELECT id,label,contact,expires FROM client_links ORDER BY id DESC').all())
    if(method==='DELETE'&&id){
      check(db.prepare('DELETE FROM client_links WHERE id=?').run(id).changes===1,'Lien introuvable.',404)
      db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('delete','client_links',?,?)").run(id,user.login)
      return json({revoked:true})
    }
    check(method==='POST'&&!id,'Méthode non autorisée.',405)
    const data=await body(req,kind)
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    const {contact,access,source,hours}=data
    check(Number.isSafeInteger(contact)&&Number.isSafeInteger(source)&&[1,24,72].includes(hours),'Paramètres de partage invalides.')
    check(!store.get('contacts',contact).anonymizedAt,'Contact anonymisé.',403)
    let expires=Date.now()+hours*3600000
    const lines=[], metadata={}
    if(access==='Bailleur'||access==='Locataire'){
      const lease=store.get('leases',source)
      const rejected=rejectedChecks(store.list('caseFiles'))
      const payments=store.list('payments').filter(p=>!rejected.has(p.id)&&p.leaseId===source &&
        (access==='Bailleur'?p.snapshot?.owner?.id:p.snapshot?.tenant?.id)===contact)
      check(payments.length && (access!=='Locataire'||lease.tenantId===contact),'Aucun reçu autorisé pour cette sélection.',403)
      payments.sort((a,b)=>b.month.localeCompare(a.month)||b.id-a.id)
      for(const p of payments)lines.push([p.month,p.receipt,p.amount.toLocaleString('fr-FR')+' FCFA'])
      const total=payments.reduce((sum,p)=>sum+p.amount,0)
      check(Number.isSafeInteger(total),'Montant cumulé hors plage.')
      lines.push(['Total des reçus',total.toLocaleString('fr-FR')+' FCFA'])
    }else if(access==='Acquéreur'){
      const lot=store.get('lots',source)
      check(lot.clientId===contact&&['Réservé','Vendu'].includes(lot.status),'Lot non attribué à cet acquéreur.',403)
      const statement=globalThis.prospectSales.buyerStatement(contact,{caseFiles:store.list('caseFiles')})
      const credited=statement.lines.filter(r=>r.lotId===source).reduce((sum,r)=>sum+r.value,0)
      check(Number.isSafeInteger(credited)&&credited>=0,'Imputations à contrôler.',409)
      const deeds=store.list('caseFiles').filter(f=>f.caseType==='deedClosing'&&f.linkedId===source&&f.stage==='approved'&&f.details.buyer===contact)
      const stage=deeds.some(f=>f.details.transfer)?'Mutation justifiée au dossier':
        deeds.some(f=>f.details.act)?'Acte signé au dossier':'À confirmer auprès du notaire'
      lines.push(['Lot',lot.number],['État commercial',lot.status],['Prix convenu',lot.price.toLocaleString('fr-FR')+' FCFA'],
        ['Imputations visées',credited.toLocaleString('fr-FR')+' FCFA'],
        ['Écart indicatif à rapprocher',(lot.price-credited).toLocaleString('fr-FR')+' FCFA'],
        ['Formalités',stage])
    }else if(access==='Sélection'){
      const file=store.get('caseFiles',source)
      check(file.caseType==='salesSelection'&&file.stage==='approved'&&file.linkedId===contact,'Sélection non autorisée.',403)
      expires=Math.min(expires,Date.parse(file.details.expires+'T00:00:00Z')+86400000)
      check(expires>Date.now(),'Sélection expirée.',409)
      metadata.selectionId=source
      metadata.selectedLots=[]
      const cases={caseFiles:store.list('caseFiles')}
      store.geo.guard(globalThis.prospectSales.list(file.details.lots).map(Number))
      for(const id of globalThis.prospectSales.list(file.details.lots)){
        const lot=store.get('lots',Number(id))
        check(globalThis.prospectSales.available(lot,cases,day(Date.now())),'Sélection à actualiser.',409)
        metadata.selectedLots.push({id:lot.id,price:lot.price})
        lines.push(['Lot '+lot.number,lot.price.toLocaleString('fr-FR')+' FCFA'])
      }
      lines.push(['Disponibilité indicative','À confirmer en agence'])
    }else if(access==='Candidature'){
      const file=store.get('caseFiles',source)
      const safe=globalThis.logisTenantSummary(file)
      check(safe&&file.details.candidate===contact&&!store.list('caseFiles').some(c=>
        c.caseType==='tenantWithdrawal'&&c.stage==='approved'&&c.details.file===source),
        'Candidature non partageable.',403)
      metadata.applicationId=source
      lines.push(...Object.entries(safe))
    }else check(false,'Type de partage non autorisé.')
    const label={Candidature:'Synthèse de candidature',Bailleur:'Espace propriétaire',Locataire:'Espace locataire',Acquéreur:'Espace acquéreur',Sélection:'Sélection de lots'}[access]
    const token=user.agencyId+'.'+randomBytes(32).toString('hex')
    const code=String(randomInt(10000000,100000000))
    const summary={label,expires,lines}
    const result=db.prepare('INSERT INTO client_links(contact,label,digest,expires,summary) VALUES(?,?,?,?,?)')
      .run(contact,label,linkDigest(token,code),expires,JSON.stringify({...summary,...metadata}))
    db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('create','client_links',?,?)").run(String(result.lastInsertRowid),user.login)
    res.statusCode=201
    return json({token,code,id:result.lastInsertRowid,...summary})
  }
  if(kind==='stock-at'&&method==='GET'){
    check(can('lots','read',user),'Consultation des lots interdite.',403)
    const date=url.searchParams.get('date')
    check(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date&&date<=day(Date.now()),'Date invalide.')
    const since=store.db.prepare('SELECT min(stamp) AS stamp FROM stock_events').get().stamp.slice(0,10)
    check(date>=since,'Historique disponible à compter du '+since+'.')
    const rows=store.db.prepare('SELECT snapshot FROM stock_events WHERE seq IN (SELECT max(seq) FROM stock_events WHERE stamp<=? GROUP BY lot) AND snapshot IS NOT NULL').all(date+'T23:59:59.999Z')
    return json({date,since,rows:rows.map(x=>JSON.parse(x.snapshot)).filter(l=>l.status!=='Inactif')})
  }
  if(kind==='scanner'){
    check(can('scanner','read',user),'Scanner désactivé pour ce compte.',403)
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
      const canScan=can('contacts','write',user) || (category!=='id_card' && (can('inspections','write',user)||can('properties','write',user)))
      check(canScan,'Droits insuffisants.',403)
      const {imageDataUrl,backImageDataUrl,extracted}=await readScan(data,category,cfg)
      check(auth.session(req)?.id===user.id,'Session expirée.',401)
      let scanId=null
      if(data.saveScan!==false){
        const saved=store.addScan({
          actor:user.name,
          category,
          label:String(data.label||(category==='id_card'?'Scan pièce d’identité':'Document scanné')).slice(0,200),
          source:extracted.source,
          confidence:extracted.confidence,
          extracted:extracted.fields,
          image:cfg.keepOriginalImage?imageDataUrl:'', backImage:cfg.keepOriginalImage?backImageDataUrl:''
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
        const canScan=can('contacts','write',user) || (category!=='id_card' && (can('inspections','write',user)||can('properties','write',user)))
        check(canScan,'Droits insuffisants.',403)
        check(auth.session(req)?.id===user.id,'Session expirée.',401)
        const sess=scannerSessions.createSession({
          agencyId:user.agencyId,
          userId:user.id,
          actor:user.name,
          category,
          ttlMinutes:cfg.sessionTtlMinutes,
          target:data.target||'wizard'
        })
        const loggedIn={headers:{cookie:req.headers.cookie}}
        const authorized=()=>auth.session(loggedIn)?.id===user.id&&auth.canScan(user.id)
        try{
          const qr=terminal?await terminal.open(sess,authorized):webQr(req,sess.token)
          res.statusCode=201
          return json({ok:true,token:sess.token,category:sess.category,expiresAt:sess.expiresAt,...qr})
        }catch(error){
          scannerSessions.cancelSession(sess.token,user.agencyId,user.id)
          throw error
        }
      }
      if((method==='GET'||method==='DELETE')&&rest.length===1){
        const sess=scannerSessions.resolveSession(decodeURIComponent(rest[0]))
        check(sess&&sess.agencyId===user.agencyId&&sess.userId===user.id,'Session d’appairage introuvable ou expirée.',404)
        if(method==='DELETE'){
          scannerSessions.cancelSession(sess.token,user.agencyId,user.id)
          terminal?.release(sess.token)
          return json({ok:true})
        }
        return json({status:sess.status,paired:terminal?.paired(sess.token)||false,category:sess.category,receivedAt:sess.receivedAt||null,expiresAt:sess.expiresAt,result:sess.result})
      }
      check(false,'Action session introuvable.',404)
    }
    if(id==='purge-target'&&method==='GET'&&rest.length===1){
      check(can('caseFiles','write',user),'Responsable habilité requis.',403)
      return json(purgeTarget(store.db,Number(rest[0]),check))
    }
    if(id==='scans'){
      if(method==='GET' && rest.length===1){
        check(can('contacts','read',user),'Droits insuffisants.',403)
        check(can('caseFiles','write',user)||!globalThis.logisPacket.quarantined(store.list('caseFiles'),Number(rest[0])),
          'Pièce en quarantaine.',403)
        const images=store.scanImages(rest[0])
        check(images,'Scan introuvable.',404)
        store.db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('read','scanner_scans',?,?)").run(String(Number(rest[0])),user.login)
        return json(images)
      }
      if(method==='GET' && !rest.length){
        check(can('contacts','read',user),'Droits insuffisants.',403)
        const scans=store.listScans()
        const files=can('caseFiles','write',user)?null:store.list('caseFiles')
        return json({scans:files?scans.filter(r=>!globalThis.logisPacket.quarantined(files,r.id)):scans})
      }
      if(method==='DELETE' && rest.length===1){
        check(can('contacts','del',user),'Droits insuffisants.',403)
        return json(deleteUnlinkedScan(Number(rest[0]),store,check))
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
        const data=await body(req,'enterprise')
        check(auth.session(req)?.id===user.id,'Session expirée.',401)
        const updated=store.setEnterpriseConfig(data,user.login)
        broadcast(user.agencyId,{kind:'enterprise',method:'PUT'})
        return json({...publicEnterpriseConfig(updated),agencyProfile:store.get('agency',1)})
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
      const rel=await checkGithubUpdates(cfg,globalThis.fetch,os)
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
      const buf=Buffer.from(await upstream.arrayBuffer())
      check(verifyPackageBytes(buf,pkg),'Paquet absent, incomplet ou empreinte SHA-256 invalide.',502)
      const safeName=String(pkg.fileName||'LogisProAfrica_Installer').replace(/[^\w.-]/g,'_')
      res.setHeader('Content-Type','application/octet-stream')
      res.setHeader('Content-Disposition',`attachment; filename="${safeName}"`)
      res.setHeader('Cache-Control','private, no-store')
      if(pkg.size>0) res.setHeader('Content-Length',String(pkg.size))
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
          return json({enabled:cfg.enabled,channel:cfg.channel,autoCheck:cfg.autoCheck,checkIntervalHours:cfg.checkIntervalHours,notifyUsers:cfg.notifyUsers,currentVersion:getCurrentAppVersion()})
        }
        return json({...cfg,desktopInstall:Boolean(desktopInstall),currentVersion:getCurrentAppVersion()})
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
        const os=url.searchParams.get('os')||''
        const native=/^(windows|android)$/i.test(os)
        const result=await checkGithubUpdates(cfg,globalThis.fetch,os,{cached:native})
        // Les clients natifs mettent à jour leur seule bannière. Un événement
        // métier ici forcerait tous les postes à recharger leur vue de saisie.
        if(!native && result.updateAvailable && cfg.notifyUsers){
          broadcast(user.agencyId,{kind:'updates',method:'AVAILABLE',latestVersion:result.latestVersion})
        }
        return json(user.role==='superadmin'?result:sanitizeUpdateForClient(result))
      }catch(e){
        return json({ok:false,currentVersion:getCurrentAppVersion(),updateAvailable:false,error:'Vérification des mises à jour indisponible.'})
      }
    }
    if(id==='install' && method==='POST' && !rest.length){
      check(!cloud && desktopInstall && user.role==='superadmin','Installation locale réservée au super administrateur.',403)
      check(req.socket.remoteAddress==='127.0.0.1' && origin==='http://127.0.0.1:'+req.socket.localPort,'Poste local requis.',403)
      const data=await body(req,'agency')
      try {
        await desktopInstall(data.version,()=>auth.session(req)?.id===user.id)
        return json({ok:true})
      } catch {
        check(false,'Installation non lancée. Vérifiez la version, la signature et la sauvegarde locale.',502)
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
    check(!user.restrictions?.length||(!hasGeoVault(store.db)&&id!=='restore'),'Coffre réservé à la direction habilitée.',403)
    check(can('backup','read',user),'Sauvegarde réservée aux responsables.',403)
    check(!user.restrictions?.includes('readOnly'),'Sauvegarde intégrale réservée à la direction habilitée.',403)
    // Une sauvegarde complète inclut les casiers et doit conserver sa somme de contrôle.
    redactImages=undefined
    const backupSvc = createBackupService(store.db, {
      agencyName: store.get('agency', 1)?.name || 'Agence',
      agencyId: user.agencyId,
      kinds: store.kinds,
      write: (...args) => store.write(...args)
    })

    const taken=()=>store.db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('export','backup','integrale',?)").run(user.login)
    if(id==='export' && !rest.length){
      check(!store.list('caseFiles').some(f=>['originalVault','originalLoan'].includes(f.caseType)&&
        f.details?.locker&&f.authorId!==user.id),'Cet export contient un casier réservé à un autre dépositaire. La sauvegarde automatique reste active.',403)
      if(method==='GET'){
        const snapshot=backupSvc.createSnapshot({ actor: user.login });taken();return json(snapshot)
      }
      if(method==='POST'){
        const postData = await body(req, kind)
        check(auth.session(req)?.id===user.id,'Session expirée.',401)
        const snapshot=backupSvc.createSnapshot({ actor: user.login, encryptPassphrase: postData.encryptPassphrase });taken();return json(snapshot)
      }
      check(false,'Méthode non autorisée.',405)
    }
    if(id==='restore' && method==='POST' && !rest.length){
      const postData = await body(req, kind)
      check(auth.session(req)?.id===user.id,'Session expirée.',401)
      const mode = postData.mode === 'replace' ? 'replace' : 'dry-run'
      // Une restauration remplace toutes les écritures, même celles qui sont restreintes.
      if(mode==='replace') check(can('backup','write',user) && !user.restrictions.length,'Restauration interdite pour ce compte.',403)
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
    // Second stockage et essai de restauration · direction sans restriction.
    if(id==='copies'&&!rest.length){
      check(['manager','superadmin'].includes(user.role)&&!user.restrictions?.length,'Réservé à la direction.',403)
      if(method==='GET')return json(store.copies.view())
      check(method==='POST','Méthode non autorisée.',405);const data=await body(req,kind);check(auth.session(req)?.id===user.id,'Session expirée.',401);hitLimit(req,'copies',6)
      check(['copy','drill'].includes(data.action),'Action inconnue.',404)
      const out=data.action==='copy'?await store.copies.copy():await store.copies.drill(user.name)
      store.db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(data.action==='copy'?'export':'read','backup',data.action==='copy'?'second stockage':'essai de restauration',user.login)
      return json(out)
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
    if((id==='export'||rest.includes('export'))&&(!can('rgpd','read',user)||user.restrictions.includes('exports'))){
      store.db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('denied','contacts',0,?)").run(user.login)
      check(false,'Export interdit pour ce compte.',403)
    }
    if(id==='anonymize' || rest.includes('anonymize')) check(can('contacts','del',user),'Anonymisation interdite pour ce compte.',403)
    check(can('rgpd','read',user),'Espace RGPD réservé aux responsables.',403)
    if(method!=='GET') check(can('rgpd','write',user),'Droits insuffisants.',403)
    const data=method==='GET'?undefined:await body(req,kind)
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    const result=store.rgpd.handle(method, id ? [id, ...rest] : [], data, user)
    if(method!=='GET')broadcast(user.agencyId,{kind,method})
    return json(result)
  }
  // Double visa : chacun demande, la direction décide. Toutes les vérifications sont dans land-guard.mjs.
  if(pathname==='/api/land-visa'){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,'land-rows'):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    if(!data)return json({...store.guard.overview(current),...(['manager','superadmin'].includes(current.role)?{branches:store.branch.overview(auth.team(user.agencyId))}:{})})
    check(!(current.restrictions||[]).includes('readOnly'),'Compte en lecture seule.',403)
    const result=data.action==='ask'?store.guard.ask(data,current):data.action==='rule'?store.guard.rule(data,current):['approve','refuse','cancel'].includes(data.action)?store.guard.decide(data,current):check(false,'Action inconnue.',404)
    if(result.changed){broadcast(user.agencyId,{kind:result.changed,method});await store.work();await settle(store)}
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
  // Le formulaire garde la version vue à l’ouverture, y compris si les images
  // ont été omises du tableau de bord. Aucun contenu privé dans le jeton.
  const guarded=['contacts','properties','leases','mandates']
  const versionOf=(resource,row)=>createHmac('sha256',process.env.VAULT_KEY)
    .update(JSON.stringify(['record-v1',user.agencyId,resource,row])).digest('base64url')
  if (method === 'GET' && pathname === '/api/state') {
    const records=store.state()
    if(cloud&&process.env.VAULT_KEY)records.editVersions=Object.fromEntries(guarded.map(resource=>[
      resource,Object.fromEntries(records[resource].map(row=>[row.id,versionOf(resource,row)]))
    ]))
    if(can('leases','read',user)&&can('payments','read',user)){
      records.rentCalls=store.syncRentCalls()
      records.rentTerms=termBalances(records)
    }
    // Les agents voient le statut du reçu, sans accès au justificatif bancaire.
    projectCheckReturns(records)
    const heldByGeo=store.geo.blocked()
    for(const lot of records.lots)if(heldByGeo.has(lot.id)){lot.held=true;lot.geoHold=true}
    for(const lot of records.lots)if(lot.status==='Disponible' && logisOptionLock(lot,records.caseFiles,new Date().toISOString().slice(0,10)).length)
      lot.held=true
    records.service=serviceOf(user)
    records.landRows=records.service==='rental'?[]:store.landRows(user)
    if(shutModules.length)records.modulesOff=shutModules
    if(records.service!=='rental')records.landGuard={trace:store.guard.on('trace'),waiting:store.guard.waiting(user)}
    for(const name of Object.keys(records))if(Array.isArray(records[name])&&globalThis.servicePlans.foreign(records.service,name))records[name]=[]
    // Le contenu d’une pièce se lit à l’ouverture, jamais avec tout le dossier.
    for(const paper of records.procedurePapers||[])delete paper.paperFile
    records.caseFiles=records.caseFiles.filter(f=>!foreignFile(f))
    records.webInstallRequired=production&&cloud&&user.role!=='superadmin'
    records.serviceRequired=records.service==='both'||!records.service&&(production||user.agencyId!==1)
    records.transactionOnly=records.service==='land'||records.caseFiles.some(c=>c.caseType==='branchLicense'&&c.stage==='approved'&&
      c.details.unit==='Siège'&&c.details.activity==='Transaction'&&(!c.details.closed||c.details.closed>day(Date.now())))
    if(!can('caseFiles','read',user))delete records.caseFiles
    else {
      const withdrawals=store.geo.withdrawals()
      if(withdrawals.length)records.withdrawals=withdrawals
    }
    // Transmettre les modèles du seul espace connecté, y compris pour l’impression hors ligne.
    const {documentTemplates,branding}=store.getEnterpriseConfig()
    records.documentSettings={agencyId:user.agencyId,documentTemplates,branding}
    if(can('conformite','read',user))records.conformite=store.conformite('GET',undefined,undefined,user).rows
    if(!can('reconciliations','read',user)){
      for(const cash of records.cashboxes)if(cash.status==='Ouverte')
        cash.cashPayouts=records.payouts.filter(p=>p.method==='Espèces'&&p.date===cash.date&&deskKey(p.cashDesk)===deskKey(cash.desk))
          .reduce((sum,p)=>sum+p.amount,0)
      for(const k of Object.keys(financeSchema))delete records[k]
    }
    if (new URL(req.url,'http://localhost').searchParams.get('photos')==='0') {
      for(const property of records.properties)if(property.attachments){
        property.attachmentCount=property.attachments.length
        delete property.attachments
      }
      for(const report of records.inspections) for(const item of report.items){
        if(item.photo){delete item.photo;item.hasPhoto=true}
      }
    }
    return json(records)
  }
  if(pathname==='/api/land-drafts'&&method==='POST'){
    const input=await body(req,'caseFiles')
    const current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    const e=globalThis.logisExCatalog.find(x=>x.id===input.originEx&&x.caseType===input.caseType)
    const link=e?.caseType&&caseTools.find(e.caseType)?.link
    check(globalThis.logisLandDraft(current,serviceOf(user),e,link)&&can(link,'write',current),
      'Préparation foncière non autorisée.',403)
    check(input.stage==='draft'&&Object.keys(input).every(k=>['originEx','caseType','stage','linkedId','details','evidence','note','nextDate'].includes(k)),
      'Seul un nouveau brouillon est autorisé.',403)
    const key=req.headers['idempotency-key']
    check(typeof key==='string'&&/^[a-zA-Z0-9-]{8,80}$/.test(key),'Identifiant de transmission requis.')
    check(typeof input.evidence==='string'&&input.evidence.trim()&&input.details&&typeof input.details==='object'&&!Array.isArray(input.details),
      'Indiquez la référence du justificatif et les données relevées.')
    const def=caseTools.find(e.caseType)
    let details
    try{details=caseTools.parse(def,input.details,false).data}catch(error){check(false,error.message)}
    check(Object.keys(details).length,'Renseignez au moins une donnée du contrôle.')
    const result=store.write('caseFiles',null,{...input,details},'terrain:'+current.id+':'+key,current.login,false,current.role,current.id)
    if(!result.replay){
      res.statusCode=201
      broadcast(user.agencyId,{kind:'caseFiles',method})
    }
    return json({id:result.row.id,originEx:e.id,replay:!!result.replay})
  }
  if(pathname==='/api/open'){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,kind):null
    const current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    const limits=current.restrictions||[],lead=['manager','superadmin'].includes(current.role)&&!limits.includes('exports')
    check(lead||current.role==='foncier','Accès réservé à la direction et au service foncier.',403)
    check(!store.branch.strict(current),'Accès réservé à la direction : ces listes couvrent toutes les succursales.',403)
    if(data&&actionModule(data.action))needs(actionModule(data.action))
    if(data&&showcaseOpens(data))needs('portails')
    if(!data)return json({...store.open.overview(lead),anchors:store.anchors.list(),tsa:store.stamps.state(),stamps:store.stamps.list(),form:store.contact.state(),showcase:store.showcase.overview(lead),...(lead?{jobs:store.jobs.list().filter(j=>j.state==='abandon')}:{}),...(lead?auth.devices.list(current,req):{})})
    // Le journal se contrôle en entier ; son export suffit à un tiers pour refaire le calcul.
    if(data.action==='audit-verify'){check(lead,'Journal réservé à la direction habilitée.',403);return json({...store.chain.verify(),past:store.chain.past(),stamped:store.stamps.heads(store.chain.holds)})}
    if(data.action==='audit-export'){
      check(lead,'Journal réservé à la direction habilitée.',403)
      store.db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('export','audit','journal',?)").run(current.login)
      return json({agence:store.get('agency',1)?.name||'',exporte:new Date().toISOString(),methode:'SHA-256 de l’empreinte précédente, d’un retour à la ligne, puis du tableau JSON [seq,at,action,kind,id,actor,device] en textes ; première empreinte précédente : 64 zéros.',controle:store.chain.verify(),lignes:store.chain.list(1e9).reverse(),reprises:{lots:store.chain.past(),lignes:store.chain.pastLines()}})
    }
    // Preuves d’antériorité : seule une empreinte brouillée sort, après confirmation à l’écran. Voir land-ots.mjs.
    if(data.action==='tsa-give')return json(store.stamps.give(data.id))
    if(['tsa-check','tsa-inspect'].includes(data.action)){hitLimit(req,'anchor',20);return json(data.action==='tsa-check'?await store.stamps.recheck(data.id):await store.stamps.inspect(data))}
    if(data.action==='file-check'){const {found}=store.open.fileCheck(data.digest);return json({found:lead?[...found,...exporters(store.db,data.digest)]:found})}
    if(['anchor-file','anchor-inspect'].includes(data.action)){
      if(data.action==='anchor-inspect')hitLimit(req,'anchor',20)
      return json(data.action==='anchor-file'?store.anchors.file(data.id):await store.anchors.inspect(data))
    }
    check(!limits.includes('readOnly')&&(lead||['seal','seal-preview','anchor','anchor-refresh','tsa-file'].includes(data.action)),'Action réservée à la direction habilitée.',403)
    if(/^(device|access)-/.test(String(data.action)))return json(auth.devices.act(current,data,req))
    if(['anchor','anchor-refresh'].includes(data.action)){hitLimit(req,'anchor',20);return json(data.action==='anchor'?await store.anchors.add(data,current):await store.anchors.refresh(data.id))}
    if(['tsa-set','tsa-file'].includes(data.action)){hitLimit(req,'anchor',20);return json(data.action==='tsa-set'?await store.stamps.set(data,current):await store.stamps.file(data,current))}
    if(data.action==='anchor-remove')return json(store.anchors.remove(data.id,current))
    if(data.action==='job-retry'){check(store.jobs.retry(data.id),'Travail introuvable.',404);return json({ok:true})}
    if(data.action==='form-set')return json(store.contact.manage(data,current))
    if(showcaseActions.includes(data.action)){
      if(data.action==='name-set')hitLimit(req,'public-name',10)
      const done=store.showcase.manage(data,current);if(data.action==='power-visa')broadcast(user.agencyId,{kind:'landRows',method})
      if(data.action==='media-remove')await store.work()
      return json(done)
    }
    const outcome=store.open.manage(data,current)
    if(['unfile','uninvite'].includes(data.action))await store.work()
    if(data.action==='seal'){store.stamps.queue('open_seals',outcome.id);await settle(store)}
    return json(outcome)
  }
  // Pièces volumineuses dans un stockage compatible S3. Le contenu est chiffré ici avant l’envoi. Voir land-files.mjs.
  if(kind==='land-files'){
    check(!rest.length&&['GET','POST','DELETE'].includes(method),'Méthode non autorisée.',405)
    const raw=method==='POST'&&!id?await rawBody(req,kind):null
    const current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    if(method==='GET'){check(!id,'Méthode non autorisée.',405);return json(store.files.overview(current))}
    if(raw){
      check(req.headers['content-type']==='application/octet-stream','Contenu du fichier requis.',415)
      const q=url.searchParams;return json(await store.files.save({name:q.get('name'),sheet:q.get('sheet')||undefined,ref:q.get('ref')||undefined},raw,current))
    }
    if(id==='test'&&method==='POST')return json(await store.files.probe(current))
    if(method==='DELETE'){store.guard.guardDelete('landFiles',Number(id));const out=store.files.remove(Number(id),current);await store.work();return json(out)}
    const f=await store.files.read(Number(id),current)
    res.setHeader('Content-Type','application/octet-stream');res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(f.name))
    return res.end(f.bytes)
  }
  // Médias publiables et fichiers lourds des portails, côté cabinet. Voir land-showcase.mjs.
  if(kind==='portal-media'){
    check(['GET','POST'].includes(method)&&(method==='GET'?/^\d+$/.test(id||'')&&(!rest.length||rest.join()==='fichier'):!id),'Méthode non autorisée.',405)
    const raw=method==='POST'?await rawBody(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    const limits=current.restrictions||[],lead=['manager','superadmin'].includes(current.role)&&!limits.includes('exports');check((lead||current.role==='foncier')&&!store.branch.strict(current),'Accès réservé à la direction et au service foncier.',403)
    if(!raw){check(lead||!rest.length,'Fichiers réservés à la direction habilitée.',403);const f=rest.length?await store.showcase.readFile(Number(id)):await store.showcase.content(Number(id));store.db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run('read',rest.length?'open_files':'portal_media',id,current.login);return attach(f)}
    check(!limits.includes('readOnly'),'Compte en lecture seule.',403);needs('portails');check(req.headers['content-type']==='application/octet-stream','Contenu du fichier requis.',415);hitLimit(req,'portal-media',60)
    const q=Object.fromEntries(url.searchParams)
    if(q.partner===undefined)return json(await store.showcase.add(q,raw,current))
    check(lead,'Envoi réservé à la direction habilitée.',403);const sent=await store.showcase.keepBig(Number(q.partner),q.accord==='1'?'accord':'envoyé',q.name,raw);store.db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('create','open_files',?,?)").run(String(sent),current.login);return json({id:sent})
  }
  // Photos réduites des messages, preuves et archives. Voir land-photos.mjs.
  if(kind==='land-photos'){
    check(!rest.length&&['GET','POST'].includes(method)&&(method==='GET'||!id),'Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    if(data){hitLimit(req,'land-photos',30);const saved=store.photos.save(data,current);await settle(store);return json(saved)}
    if(!id)return json(store.photos.overview(current))
    const bytes=store.photos.read(id,current)
    res.setHeader('Content-Type','image/jpeg');res.setHeader('Cache-Control','private, max-age=86400')
    return res.end(bytes)
  }
  // Disponibilité mesurée des sources ouvertes. Voir land-health.mjs.
  if(pathname==='/api/land-health'){
    check(method==='GET','Méthode non autorisée.',405)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    check(globalThis.landSheets.right('connecteurs',user),'Accès réservé au service foncier.',403)
    hitLimit(req,'land-health',10)
    return json(await health())
  }
  // Bâtiments et voies autour d’un terrain, lus chez Overture Maps · hôte fixe, taille et durée limitées, voir land-around.mjs.
  if(pathname==='/api/land-around'){
    check(method==='GET','Méthode non autorisée.',405)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    check(globalThis.landSheets.right('parcelles',user,'read'),'Accès réservé au service foncier.',403)
    const q=url.searchParams,number=k=>q.get(k)?.trim()?Number(q.get(k)):NaN,bucket='around:'+user.agencyId+':'+user.id,since=Date.now()-60000
    const recent=(publicHits.get(bucket)||[]).filter(t=>t>since)
    check(recent.length<12,'12 recherches par minute au maximum. Réessayez dans un instant.',429)
    publicHits.set(bucket,[...recent,Date.now()])
    return json(await surroundings({lon:number('lon'),lat:number('lat'),radius:number('radius')}))
  }
  // Messagerie · réservée à la direction, car elle écrit aux clients au nom de l’agence.
  if(pathname==='/api/courier'){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(['manager','superadmin'].includes(current.role)&&!(current.restrictions||[]).includes('exports'),'Messagerie réservée à la direction habilitée.',403)
    if(!data)return json(store.courier.overview())
    check(!(current.restrictions||[]).includes('readOnly'),'Compte en lecture seule.',403)
    if(['test','deliver'].includes(data.action))hitLimit(req,'courier',30)
    return json(await store.courier.manage(data,current))
  }
  // Portails locatifs · accès créés par la direction habilitée.
  if(pathname==='/api/votes-en-ligne'){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    check(['manager','superadmin'].includes(current.role)&&!(current.restrictions||[]).includes('exports'),'Vote en ligne réservé à la direction habilitée.',403)
    if(!data)return json(store.vote.overview())
    check(data.action==='prepare'||!(current.restrictions||[]).includes('readOnly'),'Compte en lecture seule.',403)
    return json(store.vote.manage(data,current))
  }
  if(pathname==='/api/trade'){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    if(!data){check(globalThis.landSheets.right('ventes',current),'Accès non autorisé.',403);const sees=globalThis.landSheets.right('reglements',current),strict=store.branch.strict(current),mine=id=>store.branch.sees(current,id),shown=store.trade.overview(current);return json({...shown,...(strict?{surveys:shown.surveys.filter(s=>s.dossier&&mine(s.dossier))}:{}),recus:sees?store.open.receipts().filter(r=>mine(r.ref)):[]})}
    if(store.branch.strict(current)){
      const known=data.action==='receipt'?data.id:data.action==='invite'?data.dossier:null
      check(known===null||store.branch.sees(current,known),'Fiche introuvable.',404)
      check(data.action!=='history','Messages réservés à la direction : ils couvrent toutes les succursales.',403)
    }
    if(data.action==='receipt')return json(store.open.receipt(data.id,current))
    if(data.action==='receipt-revoke'){check(['manager','superadmin'].includes(current.role),'Annulation réservée à la direction.',403);check(store.open.receipts().some(r=>r.id===data.id&&!r.revoked),'Reçu introuvable ou déjà annulé.',404);return json(store.open.manage({action:'unseal',id:data.id,reason:data.reason},current))}
    check(['compare','history'].includes(data.action)||!(current.restrictions||[]).includes('readOnly'),'Compte en lecture seule.',403)
    // Une fusion retire une fiche : elle ne contourne pas le double visa sur les suppressions.
    check(data.action!=='merge'||!store.guard.on('delete'),'Le double visa protège les suppressions : la fusion est bloquée tant que cette règle est active.',409)
    const out=store.trade.manage(data,current)
    if(!['compare','history'].includes(data.action))broadcast(user.agencyId,{kind:data.action==='merge'&&data.sheet==='contacts'?'contacts':'landRows',method});await settle(store)
    return json(out)
  }
  if(pathname==='/api/rental-access'){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='land','La gestion locative n’est pas activée pour cette agence.',403)
    check(['manager','superadmin'].includes(current.role)&&!(current.restrictions||[]).includes('exports'),'Portails réservés à la direction habilitée.',403)
    if(!data)return json(store.portal.overview())
    check(data.action==='preview'||!(current.restrictions||[]).includes('readOnly'),'Compte en lecture seule.',403)
    return json(store.portal.manage(data,current))
  }
  // Liens de paiement · clé réservée à la direction, liens ouverts à ceux qui encaissent.
  if(pathname==='/api/pay-links'){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    const lead=['manager','superadmin'].includes(current.role)&&!(current.restrictions||[]).includes('exports')
    check(can('payments','write',current)&&(lead||['comptable','caisse','agent'].includes(current.role)),'Encaissements non autorisés pour ce compte.',403)
    const mine=l=>l.area==='loyer'||store.branch.sees(current,l.target),only=v=>v.liens?{...v,liens:v.liens.filter(mine)}:v
    if(!data)return json(only(store.pay.overview(lead)))
    hitLimit(req,'pay-links',60)
    if(store.branch.strict(current)){
      const links=store.pay.overview(false).liens
      check(data.action==='verify'?links.some(l=>mine(l)&&l.essais.some(e=>e.reference===data.reference)):data.action==='cancel'?links.some(l=>l.id===Number(data.id)&&mine(l)):mine({area:data.area,target:Number(data.target)}),'Dossier introuvable.',404)
    }
    const {changed,...out}=only(await store.pay.manage(data,current,lead,serviceOf(user)))
    if(changed)broadcast(user.agencyId,{kind:serviceOf(user)==='land'?'landRows':'payments',method})
    return json(out)
  }
  // Assistant · textes importés et modèle réglés par la direction ; chacun interroge selon ses droits.
  if(pathname==='/api/assistant'||pathname==='/api/assistant-query'){
    check(method==='POST'||method==='GET'&&kind==='assistant','Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    if(!data)return json(store.assistant.overview())
    if(kind==='assistant-query'){
      hitLimit(req,'assistant',['answer','draft','minutes','translate'].includes(data.action)?20:120)
      return json(await store.assistant.query(data,current))
    }
    check(['manager','superadmin'].includes(current.role)&&!(current.restrictions||[]).includes('readOnly'),'Action réservée à la direction.',403)
    if(data.action==='test')hitLimit(req,'assistant',20)
    return json(await store.assistant.manage(data,current))
  }
  // Notifications de l’appareil · chaque compte gère les siens.
  if(pathname==='/api/push'){
    check(method==='POST','Méthode non autorisée.',405)
    hitLimit(req,'push',60)
    const data=await body(req,kind),current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    return json(await store.push.manage(data,current))
  }
  // Trace des fichiers et impressions sortis du service foncier. Le contenu n’est pas transmis.
  // Coffre du cabinet · direction habilitée seulement ; le contenu n’est jamais dans les listes. Voir office-vault.mjs.
  if(kind==='land-vault'){
    check(!rest.length&&(method==='DELETE'?id:!id&&['GET','POST'].includes(method)),'Méthode non autorisée.',405)
    const data=method==='POST'?await body(req,kind):null,current=auth.session(req),limits=current?.restrictions||[]
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    check(['manager','superadmin'].includes(current.role)&&!limits.includes('exports'),'Coffre réservé à la direction habilitée.',403)
    if(method==='GET')return json({...store.vault.list(),watch:store.watch.view()})
    if(data?.action==='open'){hitLimit(req,'land-vault',30);return json(store.vault.open(data.id,current))}
    if(data?.action==='watch'){hitLimit(req,'land-watch',6);const out=await store.watch.run();broadcast(user.agencyId,{kind:'landRows',method});return json(out)}
    check(!limits.includes('readOnly'),'Compte en lecture seule.',403)
    if(method==='DELETE')return json(store.vault.remove(Number(id),current))
    check(data.action==='add','Action inconnue.',404);return json(store.vault.add(data,current))
  }
  // QR posé à l’impression d’un document foncier. Les données publiques viennent du registre, jamais de l’écran.
  if(pathname==='/api/land-seal'){
    check(method==='POST','Méthode non autorisée.',405)
    const data=await body(req,kind),current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    check(!(current.restrictions||[]).includes('exports'),'Export non autorisé pour ce compte.',403)
    if(data.sheet!==undefined)check(store.landRows(current).some(r=>r.id===data.ref&&r.sheet===data.sheet),'Fiche introuvable.',404)
    hitLimit(req,'land-seal',60)
    const sealed=store.open.printed(data,current);if(sealed.id){store.stamps.queue('open_seals',sealed.id);await settle(store)}
    return json(sealed)
  }
  // Même preuve pour un bail, un état des lieux, un devis, un décompte ou un avis de révision.
  if(pathname==='/api/rental-seal'){
    check(method==='POST','Méthode non autorisée.',405)
    const data=await body(req,kind),current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(typeof data.kind==='string'&&Object.hasOwn(schema,data.kind)&&!globalThis.servicePlans.foreign(serviceOf(user),data.kind)&&can(data.kind,'read',current),'Document non accessible.',403)
    check(!(current.restrictions||[]).includes('exports'),'Export non autorisé pour ce compte.',403)
    hitLimit(req,'rental-seal',60)
    const sealed=store.open.rental(data.kind,data.ref,current);if(sealed.id)await settle(store)
    return json(sealed)
  }
  if(pathname==='/api/land-exports'){
    check(method==='POST','Méthode non autorisée.',405)
    const data=await body(req,kind),current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    if(data.offline!==undefined){
      hitLimit(req,'land-offline',60);const seen=new Set(store.landRows(current).map(r=>r.id)),out=receiveOffline(store.db,data.offline,current,{on:store.guard.on('trace'),visible:id=>seen.has(id),may:k=>globalThis.landSheets.right(k,current),warn:n=>store.open.warn('Téléchargement massif hors ligne · '+current.name,n+' fichiers sortis sans connexion, transmis ensemble. Vérifiez avec la personne.')})
      if(out.alert)broadcast(user.agencyId,{kind:'landRows',method});await settle(store);return json(out)
    }
    // Ouverture d’une fiche sensible, signalée par l’écran quand la direction a choisi cette trace.
    if(data.view!==undefined){
      const row=store.landRows(current).find(r=>r.id===data.view);check(row,'Fiche introuvable.',404)
      if(store.guard.on('trace'))store.db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('read','landRows',?,?)").run(String(row.id),current.login)
      return json({ok:true})
    }
    // Consultation d’un registre entier, notée une fois par ouverture.
    if(data.list!==undefined){
      check(typeof data.list==='string'&&globalThis.landSheets.right(data.list,current),'Registre non autorisé.',403)
      if(store.guard.on('trace'))store.db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('read','landSheet',?,?)").run(data.list,current.login)
      return json({ok:true})
    }
    const saved=store.open.exported(data,current)
    if(saved.alert)broadcast(user.agencyId,{kind:'landRows',method})
    await settle(store)
    return json(saved)
  }
  // Relief et images publiques · lecture seule. Aucun nom ni contour n’est reçu, aucune adresse libre n’est acceptée.
  if(pathname==='/api/land-ntrip'){
    check(method==='POST','Méthode non autorisée.',405)
    const data=await body(req,kind),allowed=()=>{const now=auth.session(req);return now?.id===user.id&&now.agencyId===user.agencyId&&serviceOf(now)!=='rental'&&globalThis.landSheets.right('points',now,'write')}
    check(allowed(),'Corrections réservées aux comptes qui écrivent au carnet de points.',403)
    hitLimit(req,'land-ntrip',40)
    const out=await ntrip.handle(res,user,data,allowed)
    return out?json(out.json):undefined
  }
  if(pathname==='/api/land-earth'){
    check(method==='GET','Méthode non autorisée.',405)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    check(globalThis.landSheets.right('parcelles',user),'Accès aux parcelles non autorisé.',403)
    hitLimit(req,'land-earth',60)
    return json(await earth.read(url.searchParams,user.agencyId))
  }
  // Signaux internes : la direction seule, sans restriction de compte.
  if(kind==='land-signals'){
    check(!id&&!rest.length&&['GET','POST'].includes(method),'Méthode non autorisée.',405);const data=method==='POST'?await body(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId&&['manager','superadmin'].includes(current.role)&&!current.restrictions?.length,'Réservé à la direction.',403)
    if(!data)return json(store.fraud.review())
    const out=store.fraud.judge(data,current);store.db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('update','signal',?,?)").run(String(data.key).slice(0,120),current.login);return json(out)
  }
  // Numéros des plans émis · contrôle d’intégrité et préfixe du cabinet.
  if(pathname==='/api/land-plans'){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const input=method==='POST'?await body(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    check(globalThis.landSheets.right('plans',current),'Accès aux plans non autorisé.',403)
    if(input)return json(store.planNumbers.setPrefix(input.prefix,current))
    const report=store.planNumbers.audit()
    return json(store.branch.strict(current)?{...report,problems:[],list:report.list.filter(r=>store.branch.sees(current,r.plan))}:report)
  }
  // Clôture mensuelle du journal comptable. Voir land-ledger.mjs.
  if(pathname==='/api/land-ledger'){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const input=method==='POST'?await body(req,kind):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    check(!store.branch.strict(current),'Le journal clos couvre toutes les succursales : accès réservé au siège.',403)
    if(!input)return json(url.searchParams.has('month')?store.ledger.read(url.searchParams.get('month'),current):store.ledger.overview(current))
    check(input.action==='close','Action inconnue.',404)
    const closed=store.ledger.close(input.month,current);await settle(store);return json(closed)
  }
  // Paie des journaliers, badges de pointage et comptabilité de syndic. Voir land-team.mjs.
  if(TEAM.includes(pathname)){
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const input=method==='POST'?await body(req,'land-team'):null,current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    const {out,changed}=store.team.answer(pathname,input,url.searchParams,current)
    if(input){if(changed)broadcast(user.agencyId,{kind:'landRows',method});await settle(store)}
    return json(out)
  }
  if(kind==='land-rows'||kind==='landRows'){
    check(pathname==='/api/land-rows','Ressource introuvable.',404)
    check(['GET','POST'].includes(method),'Méthode non autorisée.',405)
    const input=method==='POST'?await body(req,kind):null
    const current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId,'Session modifiée.',401)
    check(serviceOf(user)!=='rental','Le service foncier n’est pas activé pour cette agence.',403)
    if(!input)return json(store.landRows(current))
    const key=req.headers['idempotency-key']
    const result=store.landBatch(input.ops,key,current)
    // L’onglet à l’origine de l’écriture reconnaît sa clé et ne recharge pas tout.
    if(!result.replay){broadcast(user.agencyId,{kind:'landRows',method,origin:key});if(result.lots)broadcast(user.agencyId,{kind:'lots',method,origin:key});await settle(store)}
    return json(result)
  }
  if(pathname==='/api/lots/import' && method==='POST'){
    check(can('lots','write',user),'Import de lots interdit.',403)
    const batch=await body(req,kind)
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    const result=store.importLots(batch,user)
    if(!result.replay){
      res.statusCode=201
      broadcast(user.agencyId,{kind,method})
    }
    return json(result)
  }
  if(pathname==='/api/payments/fifo' && method==='POST'){
    check(can('payments','write',user),'Droits insuffisants.',403)
    const data=await body(req,kind)
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    const result=store.arrears(data,req.headers['idempotency-key'],user)
    if(!result.replay){
      res.statusCode=201
      broadcast(user.agencyId,{kind,method})
    }
    return json({payments:result.rows})
  }
  if(pathname==='/api/payments/months' && method==='POST'){
    check(can('payments','write',user),'Droits insuffisants.',403)
    const data=await body(req,kind)
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    const result=store.selectedMonths(data,req.headers['idempotency-key'],user)
    if(!result.replay){
      res.statusCode=201
      broadcast(user.agencyId,{kind,method})
    }
    return json({payments:result.rows})
  }
  if(pathname==='/api/rentals' && method==='POST'){
    check(can('leases','write',user),'Droits insuffisants.',403)
    const data=await body(req,kind)
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    const people=[data.property?.id?null:data.owner,data.tenant].filter(p=>p&&!p.id)
    if(people.length)check(can('contacts','write',user),'Création de client non autorisée.',403)
    if(!data.property?.id)check(can('properties','write',user),'Création de bien non autorisée.',403)
    if(data.payment)check(can('payments','write',user),'Encaissement non autorisé pour ce compte.',403)
    if(!can('scanner','read',user))check(!people.some(p=>Object.hasOwn(p,'idFrontImage')||Object.hasOwn(p,'idBackImage'))&&
      !Object.hasOwn(data.property??{},'attachments'),'Ajout de pièces interdit pour ce compte.',403)
    const {replay,...result}=store.openRental(data,req.headers['idempotency-key'],user)
    if(!replay){
      res.statusCode=201
      broadcast(user.agencyId,{kind:'leases',id:result.lease.id,method})
    }
    return json(result)
  }
  check(store.kinds.includes(kind) && !rest.length, 'Ressource introuvable.',404)
  if (method === 'GET') {
    check(can(kind,'read',user),'Droits insuffisants.',403)
    return json(id ? store.get(kind,id) : store.list(kind))
  }
  check(id ? ['PUT','DELETE','PATCH'].includes(method) : method === 'POST', 'Méthode non autorisée.',405)
  if(method==='DELETE') check(can(kind,'del',user),'Droits insuffisants.',403)
  else check(can(kind,'write',user),'Droits insuffisants.',403)
  const data=method==='DELETE'?null:await body(req,kind)
  // Bail d’un an renouvelable : l’échéance se déduit de la date d’entrée.
  if(kind==='leases'&&method==='POST'&&data.end===undefined&&/^\d{4}-\d\d-\d\d$/.test(data.start)&&Number.isFinite(Date.parse(data.start)))data.end=globalThis.rentMonths.yearEnd(data.start)
  check(auth.session(req)?.id===user.id,'Session expirée.',401)
  if(data && kind==='properties' && !can('scanner','read',user))
    check(!Object.hasOwn(data,'attachments'),'Modification des pièces interdite.',403)
  if(data && kind==='contacts' && !can('scanner','read',user)) {
    check(!Object.hasOwn(data,'idFrontImage') && !Object.hasOwn(data,'idBackImage'),'Modification des pièces interdite.',403)
  }
  if(data&&['payments','deposits','settlements','returns','expenses'].includes(kind))data.agent=user.name
  if(id&&cloud&&guarded.includes(kind)&&data?.expectedVersion!==undefined){
    check(process.env.VAULT_KEY&&data.expectedVersion===versionOf(kind,store.get(kind,id)),
      'Un autre poste a modifié cette fiche. Conservez votre saisie, puis rouvrez la fiche pour comparer les changements.',409)
    delete data.expectedVersion
  }
  if(kind==='caseFiles')check(!foreignFile(id?store.get('caseFiles',id):data),'Ce dossier ne fait pas partie du domaine de votre agence.',403)
  const instant=kind==='caseFiles'&&data?.applyOnApproval===true
  if(instant){
    const current=auth.session(req)
    check(current?.id===user.id&&current.agencyId===user.agencyId&&can('caseFiles','write',current),'Responsable habilité requis.',403)
    checkActivityDomain(id)
  }
  const result=instant?store.approveAndApply(id,data,req.headers['idempotency-key'],user):
    store.write(kind,id,data,req.headers['idempotency-key'],user.login,false,user.role,user.id)
  if(!result.replay){
    broadcast(user.agencyId,{kind,id:result.row.id,method})
    if(method==='POST'){res.statusCode=201;if(['tickets','stays'].includes(kind)){store.push.record(kind,user.id);await settle(store)}}
  }
  json(result.row)
}
// Chaque réponse est comptée une fois, y compris une erreur traitée par l’appelant.
async function measured(req,res){
  const began=performance.now();let status
  try{await place.run({device:'Serveur'},()=>respond(req,res));status=res.statusCode}
  catch(e){status=e.status||(e.code==='ENOENT'?404:500);throw e}
  finally{try{record({method:req.method,pathname:new URL(req.url,'http://localhost').pathname,status,seconds:(performance.now()-began)/1000})}catch{}}
}
return {respond:measured,close(){
  closed=true
  ntrip.close()
  terminal?.close()
  clearInterval(scanTimer)
  clearInterval(heartbeat)
  clearInterval(rentTimer)
  clearInterval(hookTimer)
  clearTimeout(backupTimer);clearInterval(copyTimer)
  for(const store of agencies.values())store.close()
  auth.close()
}}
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
