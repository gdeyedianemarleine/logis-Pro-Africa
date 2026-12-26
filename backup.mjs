import {attachLaws,restoreLaws} from './assistant.mjs'
import {attachJournal,restoreJournal} from './audit-chain.mjs'
import {attachCourier,restoreCourier} from './courier.mjs'
import {attachVote,restoreVote} from './land-vote.mjs'
import {attachTrade,restoreTrade} from './land-trade.mjs'
import {attachPay,restorePay} from './pay-online.mjs'
import { createHash, createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import './public/lease-occupancy.js'
import { attachGeoVault, hasGeoVault, planGeoVaultRestore, verifyGeoVault } from './geo-vault.mjs'
import { createRentCalls } from './rent-calls.mjs'
import { attachAnchors, restoreAnchors } from './land-anchors.mjs'
import { attachFiles, restoreFiles } from './land-files.mjs'
import {attachPhotos,restorePhotos} from './land-photos.mjs'
import {attachShowcase,restoreShowcase} from './land-showcase.mjs'
import { sealText } from './land-open.mjs'
import { checkSignature } from './doc-signer.mjs'
import { attachStamps, restoreStamps } from './land-stamps.mjs'
import { attachVault, restoreVault as restoreOffice } from './office-vault.mjs'
import { attachMoves, restoreMoves } from './fraud-watch.mjs'
import { attachGuard, restoreGuard } from './land-guard.mjs'
import { attachPlans, restorePlans } from './plan-numbers.mjs'
import { attachLedger, restoreLedger } from './land-ledger.mjs'
import { attachTeam, restoreTeam } from './land-team.mjs'

export const BACKUP_FORMAT = 'immovia-backup-v1'
export const ENCRYPTED_BACKUP_FORMAT = 'immovia-encrypted-backup-v1'

const rentColumns=['leaseId','month','dueDate','generatedOn','propertyId','tenantId','rent','amount','mandateId','caseId']
// Les originaux référencés par empreinte restent dans le coffre de l'agence.
function geoRows(db){
  return db.prepare('SELECT payload FROM geo_register ORDER BY seq').all().map(r=>JSON.parse(r.payload))
}
function witnessGeo(events,lots){
  const stock=new Map(lots.map(l=>[l.id,l.area]))
  const shapes=new Map(),links=[]
  check(Array.isArray(events),'Historique géographique illisible.')
  for(const [i,e] of events.entries()){
    check(e?.id===i+1&&stock.has(e.lotId)&&['refs','checks','map','topo','files','decision'].includes(e.kind)&&
      isPlainObject(e.data)&&Number.isSafeInteger(e.userId),'Événement géographique ou lot incohérent.')
    if(e.kind==='map'){
      const c=e.data.contour
      check(Array.isArray(c)&&c.length>=3&&c.length<=200&&c.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)),'Contour invalide.')
      shapes.set(e.lotId,[e.lotId,stock.get(e.lotId),sha256Hex(JSON.stringify(c))])
    }
    if(e.kind==='files'){
      for(const id of e.data.lotIds||[]){
        check(stock.has(id),'Lot absent du registre des pièces.')
        links.push([id,e.id])
      }
    }
  }
  return {events:events.length,contours:shapes.size,links:links.length,witness:sha256Hex(JSON.stringify([[...shapes.values()],links,events]))}
}
// Les QR déjà imprimés doivent rester vérifiables après une restauration.
const sealColumns=['token','sheet','ref','face','state','file','created','author','revoked','reason','sig','signer','preview','auto']
function attachSeals(db,data){
  if(!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='open_seals'").get())return
  const rows=db.prepare('SELECT '+sealColumns.join(',')+' FROM open_seals ORDER BY id').all()
  if(rows.length)data.openSeals=rows
}
function restoreSeals(db,rows){
  if(rows===undefined||!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='open_seals'").get())return
  check(Array.isArray(rows)&&rows.length<=100000,'Registre des documents vérifiables invalide.')
  const insert=db.prepare('INSERT INTO open_seals('+sealColumns.join(',')+') VALUES('+sealColumns.map(()=>'?').join(',')+') ON CONFLICT(token) DO UPDATE SET revoked=coalesce(open_seals.revoked,excluded.revoked),reason=coalesce(open_seals.reason,excluded.reason)')
  for(const r of rows){
    check(isPlainObject(r)&&/^\d{1,15}\.[a-f0-9]{32}$/.test(r.token)&&Number.isSafeInteger(r.ref)&&isPlainObject(JSON.parse(r.face))&&(r.file===null||/^[a-f0-9]{64}$/.test(r.file))&&(!r.preview||typeof r.preview==='string'&&r.preview.length<=120000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(r.preview)),'Document vérifiable invalide.')
    if(r.sig)check(checkSignature(sealText(r),r.sig,r.signer),'Document vérifiable modifié dans la sauvegarde.')
    insert.run(...sealColumns.map(k=>k==='auto'?r.auto?1:0:r[k]??null))
  }
}
function attachGeo(db,data){
  attachSeals(db,data)
  attachAnchors(db,data)
  attachStamps(db,data)
  attachVault(db,data)
  attachPlans(db,data)
  attachLedger(db,data)
  attachTeam(db,data)
  attachFiles(db,data)
  attachPhotos(db,data)
  attachShowcase(db,data)
  attachGuard(db,data)
  attachMoves(db,data)
  if(!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='geo_register'").get())return
  const events=geoRows(db)
  if(events.length)data.geo560={events,control:witnessGeo(events,data.records.lots||[])}
}
function attachRentCalls(db,data){
  if(db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='rent_calls'").get())
    data.rentCalls=db.prepare('SELECT '+rentColumns.join(',')+' FROM rent_calls ORDER BY leaseId,month').all()
}
function validateRentCalls(data){
  if(data.rentCalls===undefined)return
  check(Array.isArray(data.rentCalls),'Registre des appels de loyer invalide.')
  const leases=new Set((data.records.leases||[]).map(l=>String(l.id)))
  const seen=new Set()
  const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
  const positive=n=>Number.isSafeInteger(n)&&n>0
  for(const row of data.rentCalls){
    check(isPlainObject(row)&&Object.keys(row).length===rentColumns.length&&rentColumns.every(k=>Object.hasOwn(row,k)),
      'Structure d’appel de loyer invalide.')
    check(positive(row.leaseId)&&leases.has(String(row.leaseId))&&positive(row.propertyId)&&positive(row.tenantId),
      'Référence de bail, bien ou locataire invalide dans les appels.')
    check(validDate(row.dueDate)&&validDate(row.generatedOn)&&row.month===row.dueDate.slice(0,7)&&row.generatedOn>=row.dueDate,
      'Dates incohérentes dans les appels de loyer.')
    check(positive(row.rent)&&Number.isSafeInteger(row.amount)&&row.amount>=0,'Montant d’appel de loyer invalide.')
    // Une référence peut être historique. Ne pas réattribuer le terme au contrat actuel.
    check((row.mandateId===null||positive(row.mandateId))&&(row.caseId===null||positive(row.caseId))&&(row.mandateId||row.caseId),
      'Mandat ou dossier manquant sur un appel de loyer.')
    const key=row.leaseId+'/'+row.month
    check(!seen.has(key),'Appel de loyer en double pour le même bail et le même mois.')
    seen.add(key)
  }
}
function restoreRentCalls(db,rows){
  if(rows!==undefined)createRentCalls(db)
  db.exec('DELETE FROM rent_calls')
  if(!rows?.length)return
  const insert=db.prepare('INSERT INTO rent_calls('+rentColumns.join(',')+') VALUES('+rentColumns.map(()=>'?').join(',')+')')
  for(const row of rows)insert.run(...rentColumns.map(key=>row[key]))
}

export const DEFAULT_KINDS = [
  'contacts', 'properties', 'leases', 'mandates',
  'developments', 'lots', 'payments', 'agency',
  'reconciliations', 'payouts', 'expenses', 'visits', 'inspections',
  'quotes', 'deposits', 'settlements', 'returns',
  'tickets', 'cashboxes', 'recoveries', 'prospects', 'caseFiles', 'landRows', 'stays', 'stayRates', 'taxRules',
  'buildings', 'unitPlaces', 'rentRevisions', 'meters', 'meterReadings', 'insurances', 'claims', 'procedures', 'procedureSteps', 'procedurePapers'
]

const SCRYPT_OPTS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const MAX_DECOMPRESSED_BYTES = 64 * 1024 * 1024

function fail(message, status = 422) {
  throw Object.assign(Error(message), { status })
}

function check(ok, message, status = 422) {
  if (!ok) fail(message, status)
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex')
}

export function sealEncrypted(envelope, passphrase) {
  check(
    typeof passphrase === 'string' && passphrase.length >= 12 && passphrase.length <= 256,
    'La phrase secrète doit contenir entre 12 et 256 caractères.'
  )
  const salt = randomBytes(16)
  const key = scryptSync(passphrase, salt, 32, SCRYPT_OPTS)
  const iv = randomBytes(12)
  const source = Buffer.from(JSON.stringify(envelope), 'utf8')
  check(source.length <= MAX_DECOMPRESSED_BYTES, 'La taille de la sauvegarde dépasse la capacité de restauration de 64 Mio.', 413)
  const compressed = gzipSync(source)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    format: ENCRYPTED_BACKUP_FORMAT,
    agencyId: envelope.agencyId,
    agencyName: envelope.agencyName,
    exportedAt: envelope.exportedAt,
    kdf: 'scrypt',
    cipher: 'aes-256-gcm',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    payload: encrypted.toString('base64')
  }
}

export function openEncrypted(input, passphrase) {
  check(
    typeof passphrase === 'string' && passphrase.length > 0,
    'Phrase secrète requise pour déchiffrer la sauvegarde.',
    403
  )
  check(
    typeof input.salt === 'string' && typeof input.iv === 'string' &&
    typeof input.tag === 'string' && typeof input.payload === 'string',
    'Archive chiffrée incomplète ou invalide.'
  )
  const salt = Buffer.from(input.salt, 'base64')
  const iv = Buffer.from(input.iv, 'base64')
  const tag = Buffer.from(input.tag, 'base64')
  const payload = Buffer.from(input.payload, 'base64')
  check(salt.length === 16 && iv.length === 12 && tag.length === 16 && payload.length > 0, 'En-tête cryptographique invalide.')

  let gunzipped
  try {
    const key = scryptSync(passphrase, salt, 32, SCRYPT_OPTS)
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAuthTag(tag)
    const plain = Buffer.concat([decipher.update(payload), decipher.final()])
    gunzipped = gunzipSync(plain, { maxOutputLength: MAX_DECOMPRESSED_BYTES })
  } catch {
    fail('Phrase secrète incorrecte ou archive chiffrée altérée.', 403)
  }

  try {
    return JSON.parse(gunzipped.toString('utf8'))
  } catch {
    fail('Contenu JSON déchiffré invalide.')
  }
}

function computeDataCounts(data, allowedKinds) {
  const counts = {}
  for (const kind of allowedKinds) {
    counts[kind] = Array.isArray(data.records?.[kind]) ? data.records[kind].length : 0
  }
  const conformiteIds = new Set()
  if (Array.isArray(data.conformite)) {
    for (const row of data.conformite) {
      if (row && row.id != null) conformiteIds.add(row.id)
    }
  }
  counts.conformite = conformiteIds.size
  counts.receipts = Array.isArray(data.receipts) ? data.receipts.length : 0
  counts.rentCalls = data.rentCalls?.length ?? 0
  if(data.geoVault?.length)counts.geoVault=data.geoVault.length
  return counts
}

/**
 * Validates and optionally decrypts an ImmoVia backup snapshot.
 * Throws an Error with `.status` (422 for integrity/schema errors, 403 for wrong passphrase).
 */
export function verifySnapshot(input, passphrase, allowedKinds = DEFAULT_KINDS) {
  check(isPlainObject(input), 'Objet de sauvegarde JSON requis.')
  const envelope = input.format === ENCRYPTED_BACKUP_FORMAT
    ? openEncrypted(input, passphrase)
    : input

  check(isPlainObject(envelope) && envelope.format === BACKUP_FORMAT, 'Format de sauvegarde non reconnu.')
  check(isPlainObject(envelope.data), 'Bloc de données manquant dans la sauvegarde.')
  check(typeof envelope.checksum === 'string' && /^[0-9a-f]{64}$/i.test(envelope.checksum), 'Somme de contrôle SHA-256 manquante ou invalide.')

  let serializedData
  try {
    serializedData = JSON.stringify(envelope.data)
  } catch {
    fail('Sérialisation des données de sauvegarde impossible.')
  }
  const expectedHex = sha256Hex(serializedData)
  const providedHex = envelope.checksum.toLowerCase()
  const matches = timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(providedHex, 'hex'))
  check(matches, 'Somme de contrôle SHA-256 invalide : sauvegarde corrompue ou modifiée.')

  const { records, counters, receipts, idempotencyKeys, conformite, audit } = envelope.data
  check(isPlainObject(records), 'Table records invalide dans la sauvegarde.')
  for (const [kind, rows] of Object.entries(records)) {
    check(allowedKinds.includes(kind), `Ressource non autorisée dans la sauvegarde : ${kind}.`)
    check(Array.isArray(rows), `Liste attendue pour la ressource ${kind}.`)
    for (const row of rows) {
      check(isPlainObject(row), `Enregistrement invalide dans ${kind}.`)
      check(row.id != null && (typeof row.id === 'number' || typeof row.id === 'string') && String(row.id) !== '', `Identifiant manquant dans ${kind}.`)
      try {
        JSON.parse(JSON.stringify(row))
      } catch {
        fail(`Contenu JSON invalide dans ${kind}.`)
      }
    }
  }

  validateRentCalls(envelope.data)
  verifyGeoVault(envelope.data,envelope.agencyId)

  if (counters !== undefined) {
    check(isPlainObject(counters), 'Compteurs invalides dans la sauvegarde.')
    for (const [kind, value] of Object.entries(counters)) {
      check(allowedKinds.includes(kind), `Compteur inconnu : ${kind}.`)
      check(Number.isSafeInteger(value) && value >= 0, `Compteur invalide pour ${kind}.`)
    }
  }

  if (receipts !== undefined) {
    check(Array.isArray(receipts), 'Table receipts invalide dans la sauvegarde.')
    for (const r of receipts) {
      check(isPlainObject(r), 'Entrée de quittance invalide.')
      check(Number.isSafeInteger(r.seq) && r.seq > 0, 'Numéro de séquence de quittance invalide.')
      check(r.paymentId != null && String(r.paymentId) !== '', 'Identifiant de paiement manquant sur une quittance.')
      check(r.token == null || typeof r.token === 'string', 'Jeton d’idempotence invalide sur une quittance.')
      check(r.payload == null || typeof r.payload === 'string', 'Payload de quittance invalide.')
    }
  }

  if (idempotencyKeys !== undefined) {
    check(Array.isArray(idempotencyKeys), 'Table idempotency_keys invalide dans la sauvegarde.')
    for (const entry of idempotencyKeys) {
      check(isPlainObject(entry), 'Entrée de clé idempotente invalide.')
      check(allowedKinds.includes(entry.kind), 'Ressource invalide pour une clé idempotente.')
      check(typeof entry.token === 'string' && entry.token.length > 0, 'Jeton d’idempotence manquant.')
      check(typeof entry.payload === 'string', 'Payload d’idempotence invalide.')
      check(entry.recordId != null && String(entry.recordId) !== '', 'Enregistrement associé à la clé idempotente manquant.')
    }
  }

  if (conformite !== undefined) {
    check(Array.isArray(conformite), 'Table conformite invalide dans la sauvegarde.')
    for (const c of conformite) {
      check(isPlainObject(c), 'Entrée de conformité invalide.')
      check(Number.isSafeInteger(c.id) && c.id > 0, 'Identifiant d’obligation invalide.')
      check(Number.isSafeInteger(c.revision) && c.revision > 0, 'Révision d’obligation invalide.')
      check(typeof c.actor === 'string' && c.actor.length > 0, 'Auteur de révision manquant en conformité.')
      const rawData = typeof c.data === 'string' ? c.data : JSON.stringify(c.data)
      check(typeof rawData === 'string', 'Données de conformité invalides.')
      try {
        const parsed = JSON.parse(rawData)
        check(isPlainObject(parsed), 'Objet de conformité attendu.')
      } catch {
        fail('JSON de conformité corrompu.')
      }
    }
  }

  if (audit !== undefined) {
    check(Array.isArray(audit), 'Journal d’audit invalide dans la sauvegarde.')
  }

  return envelope
}

/**
 * Imports a validated batch of CSV rows into `contacts` or `properties`
 * using the store's `writeFn(kind, id, data, key, actor)` validation & persistence logic.
 */
export function importCsvBatch({ kind, rows, writeFn, actor } = {}) {
  check(kind === 'contacts' || kind === 'properties', 'Type d’importation non pris en charge (contacts ou properties).')
  check(Array.isArray(rows) && rows.length > 0, 'Aucune ligne à importer.')
  check(rows.length <= 1000, 'Importation limitée à 1 000 lignes par lot.')
  check(typeof writeFn === 'function', 'Fonction d’écriture indisponible.', 500)

  const numericProps = new Set(['rooms', 'area', 'rent', 'ownerId'])
  let imported = 0
  const ids = []
  const errors = []

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i]
    const rowNum = Number.isInteger(raw?._line) ? raw._line : i + 1
    try {
      check(isPlainObject(raw), 'Ligne invalide.')
      const payload = {}
      for (const [k, v] of Object.entries(raw)) {
        if (k === '_line' || k === 'id') continue
        if (v == null) continue
        if (typeof v === 'string') {
          const trimmed = v.trim()
          if (trimmed === '') continue
          if (kind === 'properties' && numericProps.has(k)) {
            const normalized = trimmed.replace(/\s+/g, '').replace(',', '.')
            const num = Number(normalized)
            payload[k] = Number.isFinite(num) ? num : trimmed
          } else {
            payload[k] = trimmed
          }
        } else {
          payload[k] = v
        }
      }
      const res = writeFn(kind, null, payload, null, actor || 'Système')
      imported++
      if (res?.row?.id != null) ids.push(res.row.id)
    } catch (error) {
      errors.push({ row: rowNum, message: error?.message || 'Erreur de validation.' })
    }
  }

  return { ok: true, kind, imported, failed: errors.length, ids, errors }
}

// Une sauvegarde transporte uniquement les faces rattachées à un contrôle soumis ou visé.
function linkedFaces(records) {
  const refs=new Map()
  for(const row of records.caseFiles||[]){
    if(row.caseType!=='documentPacket'||!(['approved','review'].includes(row.stage)||row.approvedBy))continue
    const pages=String(row.details?.pages||'').split(' ')
    const hashes=String(row.details?.hashes||'').split(' ')
    check(pages.length<=7&&pages.length===hashes.length,'Document multipage incomplet.')
    pages.forEach((key,i)=>{
      check(/^[1-9]\d{0,14}[RV]$/.test(key)&&/^[a-f0-9]{64}$/.test(hashes[i]),'Référence de page invalide.')
      check(!refs.has(key)||refs.get(key)===hashes[i],'Deux empreintes divergent pour une même face.')
      refs.set(key,hashes[i])
    })
  }
  return refs
}

function checkFace(value,digest) {
  check(typeof value==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)&&
    sha256Hex(Buffer.from(value.split(',')[1],'base64'))===digest,'Page manquante ou différente de la pièce contrôlée.')
}

function attachFaces(db,data){
  const refs=linkedFaces(data.records)
  if(!refs.size)return
  const read=db.prepare('SELECT image,backImage FROM scanner_scans WHERE id=?')
  data.documentFaces={}
  for(const [key,digest] of refs){
    const value=read.get(Number(key.slice(0,-1)))?.[key.endsWith('R')?'image':'backImage']
    checkFace(value,digest)
    data.documentFaces[key]=value
  }
}

function checkLinkedScans(db,data){
  const refs=linkedFaces(data.records)
  const faces=data.documentFaces||{}
  check(isPlainObject(faces)&&Object.keys(faces).every(key=>refs.has(key)),'Pièce sans dossier dans la sauvegarde.')
  const additions=new Map()
  if(!refs.size)return additions
  const read=db.prepare('SELECT image,backImage FROM scanner_scans WHERE id=?')
  for(const [key,digest] of refs){
    const id=Number(key.slice(0,-1)),field=key.endsWith('R')?'image':'backImage'
    const existing=read.get(id)
    if(data.documentFaces)checkFace(faces[key],digest)
    if(existing){
      checkFace(existing[field],digest)
      continue
    }
    checkFace(faces[key],digest)
    if(!additions.has(id))additions.set(id,{image:'',backImage:''})
    additions.get(id)[field]=faces[key]
  }
  return additions
}

/**
 * Standalone helper to export an agency backup from a `store` object (and optional `db` handle).
 */
export function exportAgencyBackup(store, agencyMeta = {}, { actor, encryptPassphrase, db } = {}) {
  check(store && typeof store.state === 'function', 'Store d’agence invalide.', 500)
  const allowedKinds = Array.isArray(store.kinds) && store.kinds.length ? store.kinds : DEFAULT_KINDS
  const records = store.state()
  const audit = typeof store.audit === 'function' ? store.audit() : []
  let conformite = []

  if (db) {
    const hasConformite = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='conformite'").get()
    if (hasConformite) {
      conformite = db.prepare('SELECT id, revision, data, actor, at FROM conformite ORDER BY id ASC, revision ASC')
        .all()
        .map(r => ({ id: r.id, revision: r.revision, data: JSON.parse(r.data), actor: r.actor, at: r.at }))
    }
  } else if (typeof store.conformite === 'function') {
    const rows = store.conformite('GET', undefined, undefined, { role: 'superadmin' })?.rows || []
    conformite = rows.map(({ id, revision, actor: rowActor, at, ...rest }) => ({
      id,
      revision: revision || 1,
      data: rest,
      actor: rowActor || 'Système',
      at: at || new Date().toISOString()
    }))
  }

  let counters = {}
  let receipts = []
  let idempotencyKeys = []
  if (db) {
    for (const row of db.prepare('SELECT kind, n FROM counters ORDER BY kind').all()) {
      counters[row.kind] = row.n
    }
    receipts = db.prepare('SELECT seq, token, payload, paymentId FROM receipts ORDER BY seq ASC').all()
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='idempotency_keys'").get()) {
      idempotencyKeys = db.prepare('SELECT kind, token, payload, recordId FROM idempotency_keys ORDER BY kind, token').all()
    }
  } else {
    for (const kind of allowedKinds) {
      const rows = records[kind] || []
      counters[kind] = rows.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0)
    }
    receipts = (records.payments || []).map((p, idx) => {
      const match = typeof p.receipt === 'string' && /-(\d+)$/.exec(p.receipt)
      const seq = match ? Number(match[1]) : idx + 1
      return { seq, token: null, payload: JSON.stringify({ ...p, id: undefined }), paymentId: String(p.id) }
    })
  }

  const agencyName = agencyMeta.agencyName || agencyMeta.name || records.agency?.[0]?.name || 'Agence'
  const agencyId = agencyMeta.agencyId ?? agencyMeta.id ?? 1
  const data = { records, counters, receipts, idempotencyKeys, conformite, audit }
  if(db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='stock_events'").get())
    data.stockEvents=db.prepare('SELECT stamp,lot,snapshot FROM stock_events ORDER BY seq').all()
  attachGeo(db??store.db,data)
  attachGeoVault(db??store.db,data,agencyId)
  attachRentCalls(db??store.db,data)
  if(db)attachFaces(db,data)
  const counts = computeDataCounts(data, allowedKinds)
  const checksum = sha256Hex(JSON.stringify(data))
  const envelope = {
    format: BACKUP_FORMAT,
    agencyId,
    agencyName,
    exportedAt: new Date().toISOString(),
    actor: actor || 'Système',
    counts,
    data,
    checksum
  }

  return encryptPassphrase ? sealEncrypted(envelope, encryptPassphrase) : envelope
}

/**
 * Configuration du stockage Vercel Blob
 */
const BLOB_CONFIG = {
  bucketPrefix: 'immovia-backups',
  retentionDays: 90,
  maxBackupsPerAgency: 30
}

function getBlobBucket(agencyId) {
  return `${BLOB_CONFIG.bucketPrefix}-${agencyId}`
}

function formatBackupKey(date, type = 'full', increment = null) {
  const iso = new Date(date).toISOString()
  const d = iso.slice(0, 10)
  const time = iso.slice(11, 19).replace(/:/g, '')
  const suffix = increment ? `-${increment}` : ''
  return `${d}/${type}-${time}${suffix}.json`
}

function assertSafeBackupKey(key) {
  check(
    typeof key === 'string' && key.length > 0 && !key.includes('..') && /^[a-zA-Z0-9._/-]+$/.test(key) && !key.startsWith('/'),
    'Clé de sauvegarde invalide.',
    400
  )
}

function requireBlobToken() {
  check(
    Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    'Stockage cloud Vercel Blob non configuré pour les sauvegardes distantes.',
    503
  )
}

function stripBucketPrefix(bucket, keyOrPathname) {
  const prefix = `${bucket}/`
  return keyOrPathname.startsWith(prefix) ? keyOrPathname.slice(prefix.length) : keyOrPathname
}

// Traiter toutes les pages avant de décider de la rétention ou de la restauration.
async function listAgencyBlobs(bucket) {
  const { list } = await import('@vercel/blob')
  const prefix = bucket + '/'
  const blobs = []
  const seen = new Set()
  let cursor
  do {
    const page = await list({ prefix, cursor })
    check(Array.isArray(page?.blobs), 'Liste des sauvegardes indisponible.', 503)
    for (const blob of page.blobs) {
      check(blob.pathname?.startsWith(prefix), 'Sauvegarde hors agence.', 403)
      blobs.push(blob)
    }
    if (!page.hasMore) break
    cursor = page.cursor
    check(cursor && !seen.has(cursor), 'Liste des sauvegardes incomplète.', 503)
    seen.add(cursor)
  } while (cursor)
  return blobs
}

async function uploadToBlob(agencyId, backupData) {
  requireBlobToken()
  const { put } = await import('@vercel/blob')
  const bucket = getBlobBucket(agencyId)
  const key = formatBackupKey(new Date(), backupData.format === ENCRYPTED_BACKUP_FORMAT ? 'encrypted' : 'full')
  const uploaded = await put(`${bucket}/${key}`, JSON.stringify(backupData), {
    access: 'private',
    addRandomSuffix: true,
    contentType: 'application/json'
  })
  const uploadedKey = stripBucketPrefix(bucket, uploaded.pathname)
  const { del } = await import('@vercel/blob')
  const backups = (await listAgencyBlobs(bucket)).sort((a, b) =>
    new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime()
  )
  const cutoff = Date.now() - BLOB_CONFIG.retentionDays * 24 * 60 * 60 * 1000
  for (const [index, backup] of backups.entries()) {
    if (backup.pathname === uploaded.pathname || !backup.uploadedAt) continue
    const uploadedAt = new Date(backup.uploadedAt).getTime()
    if (!Number.isFinite(uploadedAt)) continue
    if (uploadedAt < cutoff || index >= BLOB_CONFIG.maxBackupsPerAgency) {
      await del(backup.pathname)
    }
  }
  return { bucket, key: uploadedKey, pathname: uploaded.pathname, url: uploaded.url }
}

async function downloadFromBlob(agencyId, key) {
  requireBlobToken()
  const { get } = await import('@vercel/blob')
  const bucket = getBlobBucket(agencyId)
  const cleanKey = stripBucketPrefix(bucket, String(key || '').trim())
  const saved = await get(`${bucket}/${cleanKey}`, { access: 'private', useCache: false })
  if (!saved || !saved.stream) return null
  return JSON.parse(await new Response(saved.stream).text())
}

/**
 * Creates a full backup, saves it to Vercel Blob,
 * handles automatic scheduling, and provides restore functionality.
 */
export function createBackupService(db, optsOrStore = {}, maybeAgencyId) {
  const isStore = optsOrStore && typeof optsOrStore.state === 'function'
  const agencyId = isStore ? (maybeAgencyId ?? 1) : (optsOrStore.agencyId ?? 1)
  const allowedKinds = isStore
    ? (optsOrStore.kinds || DEFAULT_KINDS)
    : (optsOrStore.kinds || DEFAULT_KINDS)
  const explicitName = isStore ? undefined : optsOrStore.agencyName
  const getStateFn = isStore ? optsOrStore.state : optsOrStore.getState
  const auditFn = isStore ? optsOrStore.audit : optsOrStore.audit
  const defaultWriteFn = isStore ? optsOrStore.write : optsOrStore.write

  function hasTable(name) {
    return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name))
  }

  function readCurrentRecords() {
    if (db) {
      const selectKind = db.prepare('SELECT data FROM records WHERE kind=? ORDER BY rowid')
      const out = {}
      for (const kind of allowedKinds) {
        out[kind] = selectKind.all(kind).map(r => JSON.parse(r.data))
      }
      return out
    }
    return getStateFn()
  }

  function readCurrentAgencyName(records) {
    if (records?.agency?.[0]?.name) return records.agency[0].name
    if (explicitName) return explicitName
    return 'Agence'
  }

  function readCurrentCounts() {
    const counts = {}
    const countStmt = db.prepare('SELECT COUNT(*) AS n FROM records WHERE kind=?')
    for (const kind of allowedKinds) {
      counts[kind] = countStmt.get(kind).n
    }
    counts.conformite = hasTable('conformite')
      ? db.prepare('SELECT COUNT(DISTINCT id) AS n FROM conformite').get().n
      : 0
    counts.receipts = hasTable('receipts')
      ? db.prepare('SELECT COUNT(*) AS n FROM receipts').get().n
      : 0
    if(hasGeoVault(db))counts.geoVault=db.prepare('SELECT COUNT(*) AS n FROM geo_vault').get().n
    counts.rentCalls=hasTable('rent_calls')?db.prepare('SELECT COUNT(*) AS n FROM rent_calls').get().n:0
    return counts
  }

  function createSnapshot({ actor, encryptPassphrase } = {}) {
    const records = readCurrentRecords()
    const counters = {}
    if (hasTable('counters')) {
      for (const row of db.prepare('SELECT kind, n FROM counters ORDER BY kind').all()) {
        counters[row.kind] = row.n
      }
    }
    for (const kind of allowedKinds) {
      if (!Object.hasOwn(counters, kind)) {
        counters[kind] = (records[kind] || []).reduce((max, r) => Math.max(max, Number(r.id) || 0), 0)
      }
    }

    const receipts = hasTable('receipts')
      ? db.prepare('SELECT seq, token, payload, paymentId FROM receipts ORDER BY seq ASC').all()
      : []
    const idempotencyKeys = hasTable('idempotency_keys')
      ? db.prepare('SELECT kind, token, payload, recordId FROM idempotency_keys ORDER BY kind, token').all()
      : []

    const conformite = hasTable('conformite')
      ? db.prepare('SELECT id, revision, data, actor, at FROM conformite ORDER BY id ASC, revision ASC')
        .all()
        .map(r => ({ id: r.id, revision: r.revision, data: JSON.parse(r.data), actor: r.actor, at: r.at }))
      : []

    const audit = hasTable('audit')
      ? db.prepare('SELECT seq, at, action, kind, id, actor FROM audit ORDER BY seq ASC').all()
      : (typeof auditFn === 'function' ? auditFn() : [])

    const data = { records, counters, receipts, idempotencyKeys, conformite, audit }
    if(hasTable('stock_events'))data.stockEvents=db.prepare('SELECT stamp,lot,snapshot FROM stock_events ORDER BY seq').all()
    attachGeo(db,data)
    attachGeoVault(db,data,agencyId)
    attachRentCalls(db,data)
    attachCourier(db,data)
    attachPay(db,data)
    attachVote(db,data)
    attachTrade(db,data)
    attachLaws(db,data)
    attachFaces(db,data)
    attachJournal(db,data)
    const counts = computeDataCounts(data, allowedKinds)
    const checksum = sha256Hex(JSON.stringify(data))
    const envelope = {
      format: BACKUP_FORMAT,
      agencyId,
      agencyName: readCurrentAgencyName(records),
      exportedAt: new Date().toISOString(),
      actor: actor || 'Système',
      counts,
      data,
      checksum
    }

    if (encryptPassphrase !== undefined && encryptPassphrase !== null && encryptPassphrase !== '') {
      return sealEncrypted(envelope, encryptPassphrase)
    }
    return envelope
  }

  function verify(input, passphrase) {
    return verifySnapshot(input, passphrase, allowedKinds)
  }

  function restoreSnapshot(input, { mode = 'dry-run', passphrase, actor } = {}) {
    check(mode === 'dry-run' || mode === 'replace', 'Mode de restauration invalide (dry-run ou replace).')
    const envelope = verify(input, passphrase)
    check(String(envelope.agencyId)===String(agencyId),'Sauvegarde destinée à une autre agence.',403)
    // Même contrôle pour la simulation et le remplacement, avant toute suppression.
    const {leases=[],caseFiles=[]}=envelope.data.records
    const positive=n=>Number.isSafeInteger(n)&&n>0
    const date=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
    for(const l of leases)check(positive(l.tenantId)&&positive(l.propertyId)&&date(l.start)&&date(l.end)&&l.start<l.end,
      'Bail n° '+l.id+' invalide. Vérifiez le locataire, le bien et les dates.')
    const tenant=globalThis.leaseOccupancy.tenantIndex(caseFiles)
    for(const [label,key] of [['locataire',l=>tenant(l.tenantId)],['bien',l=>l.propertyId]]){
      const pair=globalThis.leaseOccupancy.overlap(leases,key)
      if(pair)fail('Restauration impossible. Baux n° '+pair[0].id+' et n° '+pair[1].id+' simultanés pour le même '+label+'.')
    }
    const archive=envelope.data.geo560
    const currentGeo=hasTable('geo_register')?geoRows(db):[]
    const incoming=archive?.events??[]
    const control=witnessGeo(incoming,envelope.data.records.lots||[])
    if(archive)check(hasTable('geo_register')&&JSON.stringify(control)===JSON.stringify(archive.control),'Contrôle géographique de la sauvegarde divergent.')
    check(currentGeo.every((e,i)=>JSON.stringify(e)===JSON.stringify(incoming[i])),
      'La restauration écraserait des contrôles cadastraux. Utilisez un espace isolé pour examiner cette archive.',409)
    const restoreVault=planGeoVaultRestore(db,envelope.data,agencyId)
    const scans=checkLinkedScans(db,envelope.data)
    const currentCounts = readCurrentCounts()
    const backupCounts = computeDataCounts(envelope.data, allowedKinds)

    if (mode === 'dry-run') {
      return {
        ok: true,
        mode: 'dry-run',
        ...(archive?{geo560:control}:{}),
        agencyId: envelope.agencyId ?? null,
        agencyName: envelope.agencyName || 'Agence',
        exportedAt: envelope.exportedAt || null,
        checksum: envelope.checksum,
        currentCounts,
        backupCounts
      }
    }

    const bindingBefore = hasTable('agency_binding')
      ? db.prepare('SELECT agencyId, uuid FROM agency_binding').get()
      : null

    db.exec('BEGIN IMMEDIATE')
    try {
      for(const [id,faces] of scans){
        db.prepare("INSERT INTO scanner_scans(id,createdAt,actor,category,label,source,image,backImage) VALUES(?,?,?,'document','Pièce restaurée','backup',?,?)")
          .run(id,new Date().toISOString(),actor||'Système',faces.image,faces.backImage)
      }
      db.exec('DELETE FROM records')
      db.exec('DELETE FROM counters')
      db.exec('DELETE FROM receipts')
      if (hasTable('idempotency_keys')) db.exec('DELETE FROM idempotency_keys')
      if (hasTable('conformite')) db.exec('DELETE FROM conformite')

      const insertRecord = db.prepare('INSERT INTO records(kind, id, data) VALUES(?,?,?)')
      const insertCounter = db.prepare('INSERT INTO counters(kind, n) VALUES(?,?)')
      const insertReceipt = db.prepare('INSERT INTO receipts(seq, token, payload, paymentId) VALUES(?,?,?,?)')
      const insertIdempotencyKey = hasTable('idempotency_keys')
        ? db.prepare('INSERT INTO idempotency_keys(kind, token, payload, recordId) VALUES(?,?,?,?)')
        : null

      const maxIds = {}
      for (const kind of allowedKinds) {
        const rows = envelope.data.records[kind] || []
        let maxId = 0
        for (const row of rows) {
          insertRecord.run(kind, String(row.id), JSON.stringify(row))
          const numId = Number(row.id)
          if (Number.isSafeInteger(numId) && numId > maxId) maxId = numId
        }
        maxIds[kind] = maxId
      }

      const savedCounters = envelope.data.counters || {}
      for (const kind of allowedKinds) {
        const counterVal = Math.max(Number(savedCounters[kind] || 0), maxIds[kind] || 0)
        insertCounter.run(kind, counterVal)
      }

      for (const r of (envelope.data.receipts || [])) {
        insertReceipt.run(r.seq, r.token ?? null, r.payload ?? null, String(r.paymentId))
      }
      if (insertIdempotencyKey) {
        for (const entry of (envelope.data.idempotencyKeys || [])) {
          insertIdempotencyKey.run(entry.kind, entry.token, entry.payload, String(entry.recordId))
        }
      }

      if (hasTable('conformite')) {
        const insertConformite = db.prepare('INSERT INTO conformite(id, revision, data, actor, at) VALUES(?,?,?,?,?)')
        for (const c of (envelope.data.conformite || [])) {
          const payload = typeof c.data === 'string' ? c.data : JSON.stringify(c.data)
          insertConformite.run(c.id, c.revision, payload, c.actor, c.at || new Date().toISOString())
        }
      }

      if(hasTable('rent_calls')||envelope.data.rentCalls!==undefined)restoreRentCalls(db,envelope.data.rentCalls)

      // Les autorisations temporaires et les événements de l'ancien jeu sont caducs.
      if(hasTable('client_links')) db.exec('DELETE FROM client_links')
      for(const t of ['open_partners','open_log','open_files','open_queue','ogc_writes','rental_access','rental_access_log'])if(hasTable(t))db.exec('DELETE FROM '+t)
      restoreSeals(db,envelope.data.openSeals)
      restoreAnchors(db,envelope.data.openAnchors)
      restoreStamps(db,envelope.data.openStamps)
      restoreOffice(db,envelope.data.officeVault)
      restorePlans(db,envelope.data.planNumbers)
      restoreLedger(db,envelope.data.ledgerMonths)
      restoreTeam(db,envelope.data)
      restoreFiles(db,envelope.data.landFiles,agencyId)
      restorePhotos(db,envelope.data.landPhotos)
      restoreShowcase(db,envelope.data.showcase,agencyId)
      restoreGuard(db,envelope.data.guardRules)
      restoreMoves(db,envelope.data.valueMoves)
      restoreCourier(db,envelope.data.courier)
      restorePay(db,envelope.data.pay)
      restoreVote(db,envelope.data.votes)
      restoreTrade(db,envelope.data.trade)
      restoreLaws(db,envelope.data.lawTexts)
      if(hasTable('stock_events')){
        db.exec('DELETE FROM stock_events')
        const events=envelope.data.stockEvents
        if(events!==undefined){
          check(Array.isArray(events)&&events[0]?.lot===0,'Historique de stock invalide.')
          const insert=db.prepare('INSERT INTO stock_events(stamp,lot,snapshot) VALUES(?,?,?)')
          for(const {stamp,lot,snapshot} of events){
            check(Number.isSafeInteger(lot)&&lot>=0&&typeof stamp==='string'&&Number.isFinite(Date.parse(stamp))&&
              new Date(stamp).toISOString()===stamp,'Événement de stock invalide.')
            if(snapshot!==null){
              check(typeof snapshot==='string'&&lot>0,'État de stock invalide.')
              const allowed=['number','blockCode','developmentId','price','status','area','freeze','usageType']
              const item=JSON.parse(snapshot)
              check(item?.status&&Object.keys(item).every(k=>allowed.includes(k)&&typeof item[k]!=='object'),'Lot historique invalide.')
            }
            insert.run(stamp,lot,snapshot)
          }
        }else{
          const stamp=new Date().toISOString()
          db.prepare('INSERT INTO stock_events(stamp,lot) VALUES(?,0)').run(stamp)
          const insert=db.prepare('INSERT INTO stock_events(stamp,lot,snapshot) VALUES(?,?,?)')
          for(const lot of db.prepare("SELECT id,data FROM records WHERE kind='lots'").all()){
            const {number,blockCode,developmentId,price,status,area,freeze,usageType}=JSON.parse(lot.data)
            insert.run(stamp,lot.id,JSON.stringify({number,blockCode,developmentId,price,status,area,freeze,usageType}))
          }
        }
      }
      restoreVault()
      if(archive){
        const append=db.prepare('INSERT INTO geo_register(seq,lot,payload) VALUES(?,?,?)')
        for(const e of incoming.slice(currentGeo.length))append.run(e.id,e.lotId,JSON.stringify(e))
        const restored=db.prepare("SELECT data FROM records WHERE kind='lots'").all().map(r=>JSON.parse(r.data))
        check(JSON.stringify(witnessGeo(geoRows(db),restored))===JSON.stringify(control),'Restauration des contours, surfaces ou pièces incomplète.')
      }
      restoreJournal(db,envelope.data,actor)
      db.prepare('INSERT INTO audit(action, kind, id, actor) VALUES(?,?,?,?)')
        .run('restore', 'agency', String(agencyId), actor || 'Système')

      if (bindingBefore) {
        const bindingAfter = db.prepare('SELECT agencyId, uuid FROM agency_binding').get()
        check(
          bindingAfter && bindingAfter.agencyId === bindingBefore.agencyId && bindingAfter.uuid === bindingBefore.uuid,
          'Intégrité de la liaison agence compromise lors de la restauration.',
          500
        )
      }

      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }

    return {
      ok: true,
      mode: 'replace',
      agencyId: envelope.agencyId ?? null,
      agencyName: envelope.agencyName || 'Agence',
      exportedAt: envelope.exportedAt || null,
      checksum: envelope.checksum,
      currentCounts,
      backupCounts: readCurrentCounts()
    }
  }

  function importBatch({ kind, rows, writeFn = defaultWriteFn, actor } = {}) {
    return importCsvBatch({ kind, rows, writeFn, actor })
  }

  async function createBackup({ actor, encryptPassphrase, schedule, type = 'full' } = {}) {
    const snapshot = createSnapshot({ actor, encryptPassphrase })
    const result = await uploadToBlob(agencyId, snapshot, encryptPassphrase)
    return {
      ok: true,
      format: snapshot.format,
      agencyId,
      agencyName: snapshot.agencyName,
      exportedAt: snapshot.exportedAt,
      counts: snapshot.counts,
      bucket: result.bucket,
      key: result.key,
      url: result.url,
      schedule: schedule || null
    }
  }

  async function listBackups() {
    const bucket = getBlobBucket(agencyId)
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return { agencyId, bucket, configured: false, backups: [], total: 0 }
    }
    const backups = (await listAgencyBlobs(bucket))
      .map(b => ({
        key: b.pathname.replace(`${bucket}/`, ''),
        pathname: b.pathname,
        size: b.size,
        uploadedAt: b.uploadedAt,
        url: b.url
      }))
      .sort((a, b) => new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime())
    return { agencyId, bucket, configured: true, backups, total: backups.length }
  }

  async function restoreBackup(keyOrDate, { passphrase, mode = 'replace', actor = 'Système' } = {}) {
    requireBlobToken()
    const raw = String(keyOrDate || '').trim()
    check(raw.length > 0, 'Clé ou date de sauvegarde requise.', 400)
    const bucket = getBlobBucket(agencyId)
    const cleanKey = stripBucketPrefix(bucket, raw)
    assertSafeBackupKey(cleanKey)
    // Une clé complète désigne une seule version, même si elle a été supprimée
    // entre la simulation et la confirmation. Ne jamais substituer une voisine.
    let key = cleanKey
    if (/^\d{4}-\d{2}-\d{2}$/.test(cleanKey)) {
      const candidates = (await listAgencyBlobs(bucket))
        .filter(blob => blob.pathname.startsWith(bucket + '/' + cleanKey + '/'))
      check(candidates.length > 0, 'Sauvegarde non trouvée.', 404)
      check(candidates.length === 1, 'Plusieurs sauvegardes ce jour. Sélectionnez la clé exacte.', 409)
      key = stripBucketPrefix(bucket, candidates[0].pathname)
      assertSafeBackupKey(key)
    }
    const parsed = await downloadFromBlob(agencyId, key)
    check(parsed, 'Sauvegarde non trouvée.', 404)
    return restoreSnapshot(parsed, { mode, passphrase, actor })
  }

  async function deleteBackup(backupKey) {
    requireBlobToken()
    const raw = String(backupKey || '').trim()
    check(raw.length > 0, 'Clé de sauvegarde requise.', 400)
    const bucket = getBlobBucket(agencyId)
    const cleanKey = stripBucketPrefix(bucket, raw)
    assertSafeBackupKey(cleanKey)
    const { del } = await import('@vercel/blob')
    await del(`${bucket}/${cleanKey}`)
    return { ok: true, agencyId, deletedKey: cleanKey }
  }

  async function scheduleBackup({ frequency = 'daily', time = '02:00', type = 'full' } = {}) {
    const schedules = {
      daily: '0 0 * * *',
      weekly: '0 0 * * 0',
      monthly: '0 0 1 * *'
    }
    const validFrequency = ['daily', 'weekly', 'monthly'].includes(frequency)
    if (!validFrequency) return { error: 'Fréquence invalide' }
    const snapshot = createSnapshot({ encryptPassphrase: process.env.VAULT_KEY })
    const result = await uploadToBlob(agencyId, snapshot, process.env.VAULT_KEY)
    return {
      ok: true,
      scheduled: true,
      frequency,
      time,
      nextBackup: new Date(),
      bucket: result.bucket,
      key: result.key
    }
  }

  async function getBackupReport() {
    const listResult = await listBackups()
    const backups = listResult.backups || []
    const agencyName = readCurrentAgencyName(readCurrentRecords())
    return {
      agencyId,
      agencyName,
      backupCount: backups.length,
      lastBackup: backups[0]?.uploadedAt || null,
      totalBytes: backups.reduce((sum, b) => sum + (b.size || 0), 0),
      retentionDays: BLOB_CONFIG.retentionDays
    }
  }

  return {
    createSnapshot,
    verifySnapshot: verify,
    restoreSnapshot,
    importCsvBatch: importBatch,
    createBackup,
    listBackups,
    restoreBackup,
    deleteBackup,
    scheduleBackup,
    getBackupReport
  }
}

// Serveurs persistants uniquement. Un échec ne décale pas les autres agences.
export function dailyBackups(agencyIds, upload, now = Date.now) {
  const completed = new Map()
  let active = false
  return async function run() {
    if (active) return
    active = true
    const failures = []
    try {
      const today = new Date(now()).toISOString().slice(0, 10)
      for (const id of agencyIds()) {
        if (completed.get(id) === today) continue
        try {
          await upload(id)
          completed.set(id, today)
        } catch { failures.push(id) }
      }
      return failures
    } finally { active = false }
  }
}
