// LOGIS PRO AFRICA V3.0 — Service Scanner Smartphone (Android/iOS) & Extraction OCR Pièces d'Identité
// Supporte :
// 1. Parseur MRZ officiel ICAO 9303 (TD1 CNI biométrique ivoirienne/CEDEAO & TD3 Passeports)
// 2. Parseur texte/étiquettes CNI Côte d'Ivoire & documents administratifs
// 3. Extraction IA Vision côté serveur (Gemini Vision optionnel si clé configurée)
// 4. Appairage sécurisé temporaire Smartphone (Android / iOS) <-> PC Desktop

import './public/identity-parser.js'
import { createHash, randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'

export const { parseIdText, parseMrz, normalizeFrDate, titleCase } = globalThis.LogisIdentity

export const DEFAULT_SCANNER_CONFIG = Object.freeze({
  enabled: true,
  ocrMode: 'auto', // 'auto' | 'local' | 'cloud_ai' | 'freellmapi'
  maxPhotoKb: 1500,
  autoPrefill: true,
  allowMobileTerminal: true,
  sessionTtlMinutes: 15,
  defaultDocumentQuality: 0.85,
  keepOriginalImage: true,
  aiModel: 'gemini-2.5-flash',
  hasCustomApiKey: false,
  freellmapiPort: 9090
})

const OCR_MODES = ['auto', 'local', 'cloud_ai', 'freellmapi']
const DOC_CATEGORIES = ['id_card', 'photo', 'document']

export function sanitizeScannerConfig(input = {}, current = {}) {
  const base = { ...DEFAULT_SCANNER_CONFIG, ...current }
  const defaultFreellmapiPort = process.env.FREELLMAPI_PORT ? Number(process.env.FREELLMAPI_PORT) : 9090
  const localAiEnabled = process.env.LOCAL_AI_ENABLED === 'true'
  const defaultOcrMode = localAiEnabled ? 'freellmapi' : 'auto'
  const fallbackOcrMode = OCR_MODES.includes(base.ocrMode) ? base.ocrMode : defaultOcrMode
  const out = {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : Boolean(base.enabled),
    ocrMode: OCR_MODES.includes(input.ocrMode) ? input.ocrMode : fallbackOcrMode,
    maxPhotoKb: Math.min(4096, Math.max(256, Math.round(Number(input.maxPhotoKb ?? base.maxPhotoKb) || 1500))),
    autoPrefill: input.autoPrefill !== undefined ? Boolean(input.autoPrefill) : Boolean(base.autoPrefill),
    allowMobileTerminal: input.allowMobileTerminal !== undefined ? Boolean(input.allowMobileTerminal) : Boolean(base.allowMobileTerminal),
    sessionTtlMinutes: Math.min(60, Math.max(3, Math.round(Number(input.sessionTtlMinutes ?? base.sessionTtlMinutes) || 15))),
    defaultDocumentQuality: Math.min(0.95, Math.max(0.5, Number(input.defaultDocumentQuality ?? base.defaultDocumentQuality) || 0.85)),
    keepOriginalImage: input.keepOriginalImage !== undefined ? Boolean(input.keepOriginalImage) : Boolean(base.keepOriginalImage),
    aiModel: typeof input.aiModel === 'string' && !input.aiModel.includes('..') && /^[a-z0-9._-]{3,60}$/i.test(input.aiModel.trim())
      ? input.aiModel.trim()
      : (localAiEnabled ? 'llava:latest' : (base.aiModel || 'gemini-2.5-flash')),
    customApiKey: current.customApiKey || '',
    freellmapiPort: Math.max(1, Math.min(65535, Math.round(Number(input.freellmapiPort ?? base.freellmapiPort ?? defaultFreellmapiPort) || defaultFreellmapiPort)))
  }
  if (typeof input.customApiKey === 'string') {
    const trimmed = input.customApiKey.trim()
    if (trimmed === '__CLEAR__') out.customApiKey = ''
    else if (trimmed.length >= 10 && trimmed.length <= 256) out.customApiKey = trimmed
  }
  return out
}

export function publicScannerConfig(cfg = {}) {
  const clean = sanitizeScannerConfig(cfg, {})
  const hasEnvKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim())
  const hasCustomApiKey = Boolean(clean.customApiKey)
  return {
    enabled: clean.enabled,
    ocrMode: clean.ocrMode,
    maxPhotoKb: clean.maxPhotoKb,
    autoPrefill: clean.autoPrefill,
    allowMobileTerminal: clean.allowMobileTerminal,
    sessionTtlMinutes: clean.sessionTtlMinutes,
    defaultDocumentQuality: clean.defaultDocumentQuality,
    keepOriginalImage: clean.keepOriginalImage,
    aiModel: clean.aiModel,
    hasCustomApiKey,
    hasServerAiKey: hasEnvKey || hasCustomApiKey,
    freellmapiPort: clean.freellmapiPort
  }
}

/**
 * Extraction OCR 100 % open source en local via Tesseract.js (licence Apache-2.0, sans clé API).
 */
export async function extractWithTesseract(imageDataUrl) {
  if (!imageDataUrl) return null
  const match = String(imageDataUrl).match(/^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/)
  if (!match) return null
  const buffer = Buffer.from(match[1], 'base64')
  const mod = await import('tesseract.js')
  const createWorker = mod.createWorker || mod.default?.createWorker
  if (typeof createWorker !== 'function') throw Error('Module tesseract.js indisponible.')
  const worker = await createWorker('fra', 1, {
    logger: () => {},
    langPath: fileURLToPath(new URL('./public/ocr', import.meta.url)),
    gzip: false, cacheMethod: 'none'
  })
  try {
    const { data } = await worker.recognize(buffer)
    return {
      text: String(data?.text || '').trim(),
      confidence: Math.min(0.98, Math.max(0, (Number(data?.confidence) || 0) / 100))
    }
  } finally {
    await worker.terminate()
  }
}

/**
 * Extraction IA Vision via Gemini API (facultative, uniquement si mode cloud_ai + clé configurée).
 */
export async function extractWithGeminiVision({ imageDataUrl, apiKey, model = 'gemini-2.5-flash' }) {
  if (!apiKey || !imageDataUrl) return null
  const match = String(imageDataUrl).match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/)
  if (!match) return null
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1]
  const base64Data = match[2]

  const prompt = `Tu es un extracteur OCR strict pour pièces d'identité (CNI Côte d'Ivoire ONI, Passeport, Carte de séjour, Permis de conduire).
Extrais uniquement les informations visibles sur l'image et réponds UNIQUEMENT par un objet JSON valide sans markdown avec les clés exactes :
{
  "idType": "CNI" | "Passeport" | "Carte de séjour" | "Permis",
  "idNumber": "",
  "civilite": "M." | "Mme",
  "lastName": "",
  "firstName": "",
  "birthDate": "YYYY-MM-DD ou vide",
  "expiryDate": "YYYY-MM-DD ou vide",
  "nationality": "",
  "profession": "",
  "address": "",
  "mrz": "lignes MRZ si visibles sinon vide",
  "confidence": 0.0
}`

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType, data: base64Data } }
        ]
      }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    })
  })
  if (!resp.ok) throw Error(`Service IA Vision indisponible (${resp.status}).`)
  const data = await resp.json()
  const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text || ''
  const parsed = JSON.parse(rawJson.replace(/^```json\s*|\s*```$/g, '').trim())
  return parsed && typeof parsed === 'object' ? parsed : null
}

/**
 * Extraction IA Vision locale via freeLLMAPI (Ollama/Mistral/Mixtral, sans clé API).
 */
export async function extractWithFreellmapi({ imageDataUrl, port, model = 'llava:latest' }) {
  if (!imageDataUrl) return null
  const match = String(imageDataUrl).match(/^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/)
  if (!match) return null
  const base64Data = match[1]

  const prompt = `Tu es un extracteur OCR strict pour pièces d'identité (CNI Côte d'Ivoire ONI, Passeport, Carte de séjour, Permis de conduite).
Extrais uniquement les informations visibles sur l'image et réponds UNIQUEMENT par un objet JSON valide sans markdown avec les clés exactes :
{
  "idType": "CNI" | "Passeport" | "Carte de séjour" | "Permis",
  "idNumber": "",
  "civilite": "M." | "Mme",
  "lastName": "",
  "firstName": "",
  "birthDate": "YYYY-MM-DD ou vide",
  "expiryDate": "YYYY-MM-DD ou vide",
  "nationality": "",
  "profession": "",
  "address": "",
  "mrz": "lignes MRZ si visibles sinon vide",
  "confidence": 0.0
}`

  const endpoint = `http://127.0.0.1:${port || 9090}/api/chat/completions`
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      model: model,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image', image: base64Data }] }],
      max_tokens: 1024,
      temperature: 0.1
    })
  })
  if (!resp.ok) throw Error(`freeLLMAPI API error (${resp.status}).`)
  const data = await resp.json()
  const rawJson = data?.choices?.[0]?.message?.content || ''
  const parsed = JSON.parse(rawJson.replace(/^```json\s*|\s*```$/g, '').trim())
  return parsed && typeof parsed === 'object' ? parsed : null
}

/**
 * Orchestrateur principal d'extraction d'identité :
 * Combine Vision IA (si activée et clé présente) + MRZ ICAO 9303 + Parseur texte local.
 */
export async function extractIdentity({ imageDataUrl = '', rawText = '', mrzText = '', config = {} }) {
  const cfg = sanitizeScannerConfig({}, config)
  const warnings = []
  let fields = {}
  let source = 'local-none'
  let confidence = 0

  // 1. Parseur MRZ local (prioritaire sur les champs structurés car checksums ICAO)
  const mrzParsed = parseMrz(mrzText || rawText)
  if (mrzParsed) {
    fields = { ...fields, ...mrzParsed }
    source = 'mrz-icao'
    confidence = mrzParsed.mrzChecksValid ? 0.94 : 0.45
    if (!mrzParsed.mrzChecksValid) warnings.push('Contrôle MRZ non valide. Vérifiez les champs sur la pièce.')
  }

  // 2. Parseur texte local (étiquettes CNI / texte saisi)
  if (rawText) {
    const textParsed = parseIdText(rawText)
    for (const [k, v] of Object.entries(textParsed)) {
      if (v && !fields[k]) fields[k] = v
    }
    if (Object.keys(textParsed).length && source === 'local-none') {
      source = 'text-local'
      confidence = 0.78
    }
  }

  // 3. Extraction OCR open source locale (Tesseract.js, sans clé API ni licence commerciale)
  if (imageDataUrl && cfg.ocrMode !== 'cloud_ai' && cfg.ocrMode !== 'freellmapi' && (!fields.lastName || !fields.idNumber)) {
    try {
      const tess = await extractWithTesseract(imageDataUrl)
      if (tess && tess.text) {
        const tessMrz = parseMrz(tess.text)
        const tessText = parseIdText(tess.text)
        const combined = { ...tessText, ...(tessMrz || {}) }
        for (const [k, v] of Object.entries(combined)) {
          if (v && !fields[k]) fields[k] = v
        }
        if (Object.keys(combined).length) {
          source = tessMrz ? 'tesseract-oss+mrz' : 'tesseract-oss'
          confidence = Math.max(confidence, tessMrz ? (tessMrz.mrzChecksValid ? 0.92 : 0.45) : tess.confidence)
          if (tessMrz && !tessMrz.mrzChecksValid) warnings.push('Contrôle MRZ non valide. Vérifiez les champs sur la pièce.')
        } else {
          warnings.push('Image lue par Tesseract OCR open source, mais aucun champ d’identité structuré n’a été reconnu. Vérifiez l’éclairage ou la zone MRZ.')
        }
      }
    } catch (err) {
      warnings.push('OCR local Tesseract indisponible : ' + err.message)
    }
  }

  // 4. Extraction IA Vision distante (strictement optionnelle si mode cloud_ai + clé API configurée)
  const apiKey = cfg.customApiKey || process.env.GEMINI_API_KEY || ''
  if (imageDataUrl && cfg.ocrMode === 'cloud_ai') {
    if (apiKey) {
      try {
        const ai = await extractWithGeminiVision({ imageDataUrl, apiKey, model: cfg.aiModel })
        if (ai) {
          const aiMrz = ai.mrz ? parseMrz(ai.mrz) : null
          const merged = {
            idType: aiMrz?.idType || ai.idType || fields.idType || 'CNI',
            idNumber: aiMrz?.idNumber || ai.idNumber || fields.idNumber || '',
            civilite: aiMrz?.civilite || ai.civilite || fields.civilite || 'M.',
            lastName: (aiMrz?.lastName || ai.lastName || fields.lastName || '').toUpperCase(),
            firstName: titleCase(aiMrz?.firstName || ai.firstName || fields.firstName || ''),
            birthDate: aiMrz?.birthDate || normalizeFrDate(ai.birthDate) || fields.birthDate || '',
            expiryDate: aiMrz?.expiryDate || normalizeFrDate(ai.expiryDate) || fields.expiryDate || '',
            nationality: aiMrz?.nationality || ai.nationality || fields.nationality || '',
            profession: ai.profession || fields.profession || '',
            address: ai.address || fields.address || ''
          }
          fields = Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== '' && v != null))
          source = aiMrz ? 'gemini-vision+mrz' : 'gemini-vision'
          confidence = Math.min(0.99, Math.max(0.75, Number(ai.confidence) || 0.9))
        }
      } catch (err) {
        warnings.push('Extraction IA Vision indisponible : bascule sur le moteur local (' + err.message + ').')
      }
    } else {
      warnings.push('Mode cloud_ai sélectionné sans clé API : passez en mode « Automatique (Open Source) » pour utiliser Tesseract.js gratuitement sans clé.')
    }
  }

  // 5. Extraction IA Vision locale via freeLLMAPI (mode freellmapi)
  if (imageDataUrl && cfg.ocrMode === 'freellmapi' && (!fields.lastName || !fields.idNumber)) {
    const freellmapiPort = cfg.freellmapiPort || 9090
    try {
      const ai = await extractWithFreellmapi({ imageDataUrl, port: freellmapiPort, model: cfg.aiModel })
      if (ai) {
        const aiMrz = ai.mrz ? parseMrz(ai.mrz) : null
        const merged = {
          idType: aiMrz?.idType || ai.idType || fields.idType || 'CNI',
          idNumber: aiMrz?.idNumber || ai.idNumber || fields.idNumber || '',
          civilite: aiMrz?.civilite || ai.civilite || fields.civilite || 'M.',
          lastName: (aiMrz?.lastName || ai.lastName || fields.lastName || '').toUpperCase(),
          firstName: titleCase(aiMrz?.firstName || ai.firstName || fields.firstName || ''),
          birthDate: aiMrz?.birthDate || normalizeFrDate(ai.birthDate) || fields.birthDate || '',
          expiryDate: aiMrz?.expiryDate || normalizeFrDate(ai.expiryDate) || fields.expiryDate || '',
          nationality: aiMrz?.nationality || ai.nationality || fields.nationality || '',
          profession: ai.profession || fields.profession || '',
          address: ai.address || fields.address || ''
        }
        fields = Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== '' && v != null))
        source = aiMrz ? 'freellmapi+mrz' : 'freellmapi'
        confidence = Math.min(0.98, Math.max(0.7, Number(ai.confidence) || 0.85))
      }
    } catch (err) {
      warnings.push('Extraction IA locale freeLLMAPI indisponible : ' + err.message + '. Vérifiez que freeLLMAPI est lancé sur le port ' + freellmapiPort + '.')
    }
  }

  return { fields, source, confidence, warnings }
}

/**
 * Gestionnaire de sessions d'appairage temporaire Smartphone (Android/iOS) <-> Desktop.
 */
export function createScannerSessionManager(db = null) {
  const sessions = new Map()
  const generate = () => randomBytes(32).toString('hex')
  const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
    ? createHash('sha256').update(value).digest('hex') : null

  if (db) {
    // Les anciens appairages temporaires sont révoqués au changement de
    // format. L'historique des documents est dans une table distincte.
    db.exec('SAVEPOINT scanner_session_schema')
    try {
      const columns = db.prepare('PRAGMA table_info(scanner_sessions)').all()
      const qrColumns = db.prepare('PRAGMA table_info(scanner_sessions_qr)').all()
      if (qrColumns.length && !qrColumns.some(c => c.name === 'claimHash')) {
        db.exec('ALTER TABLE scanner_sessions_qr ADD COLUMN claimHash TEXT')
      }
      if (columns.some(c => c.name === 'pin')) db.exec('DROP TABLE scanner_sessions')
      else if (columns.length) {
        // Les versions QR précédentes utilisaient encore le nom historique.
        // Libérer ce nom et celui de l'index permet à une ancienne version de
        // rouvrir l'archive sans jamais lire les empreintes des jetons QR.
        if (!columns.some(c => c.name === 'claimHash')) {
          db.exec('ALTER TABLE scanner_sessions ADD COLUMN claimHash TEXT')
        }
        if (qrColumns.length) {
          // Retour temporaire à une version QR intermédiaire.
          const fields = 'token,agencyId,userId,actor,category,target,status,createdAt,expiresAt,receivedAt,result,claimHash'
          db.exec(`INSERT INTO scanner_sessions_qr (${fields})
            SELECT ${fields} FROM scanner_sessions WHERE true ON CONFLICT(token) DO NOTHING;
            DROP TABLE scanner_sessions;`)
        } else {
          db.exec(`ALTER TABLE scanner_sessions RENAME TO scanner_sessions_qr;
            DROP INDEX IF EXISTS scanner_sessions_exp;`)
        }
      }
      db.exec(`
        CREATE TABLE IF NOT EXISTS scanner_sessions_qr (
          token TEXT PRIMARY KEY NOT NULL,
          agencyId INTEGER NOT NULL,
          userId INTEGER NOT NULL,
          actor TEXT NOT NULL,
          category TEXT NOT NULL,
          target TEXT NOT NULL,
          status TEXT NOT NULL,
          createdAt TEXT NOT NULL,
          expiresAt INTEGER NOT NULL,
          receivedAt TEXT,
          result TEXT,
          claimHash TEXT
        );
        CREATE INDEX IF NOT EXISTS scanner_sessions_qr_exp ON scanner_sessions_qr(expiresAt);
      `)
      db.exec('RELEASE scanner_session_schema')
    } catch (error) {
      db.exec('ROLLBACK TO scanner_session_schema; RELEASE scanner_session_schema')
      throw error
    }
  }

  function cleanup() {
    const now = Date.now()
    if (db) db.prepare('DELETE FROM scanner_sessions_qr WHERE expiresAt <= ?').run(now)
    else for (const [key, s] of sessions) if (s.expiresAt <= now) sessions.delete(key)
  }

  function createSession({ agencyId, userId, actor, category = 'id_card', ttlMinutes = 15, target = 'wizard' }) {
    cleanup()
    const token = generate()
    const key = digest(token)
    const now = Date.now()
    const ttl = Number.isFinite(Number(ttlMinutes)) ? Math.min(60, Math.max(3, Number(ttlMinutes))) : 15
    const s = {
      agencyId, userId, actor, target,
      category: DOC_CATEGORIES.includes(category) ? category : 'id_card',
      status: 'waiting', createdAt: new Date(now).toISOString(),
      expiresAt: now + Math.round(ttl * 60000), result: null
    }
    if (db) {
      db.prepare(`INSERT INTO scanner_sessions_qr
        (token,agencyId,userId,actor,category,target,status,createdAt,expiresAt)
        VALUES (?,?,?,?,?,?,?,?,?)`).run(key, agencyId, userId, actor, s.category, target, s.status, s.createdAt, s.expiresAt)
    } else sessions.set(key, structuredClone(s))
    return { ...s, token }
  }

  function resolveSession(token) {
    const key = digest(token)
    if (!key) return null
    cleanup()
    const row = db ? db.prepare('SELECT * FROM scanner_sessions_qr WHERE token=?').get(key) : sessions.get(key)
    if (!row || row.expiresAt <= Date.now()) return null
    const { claimHash, ...data } = row
    return { ...data, token, receivedAt: row.receivedAt || undefined, result: row.result ? JSON.parse(row.result) : null }
  }

  // Réserver après l'OCR, juste avant l'enregistrement du document. Deux
  // requêtes concurrentes ne peuvent jamais obtenir le même appairage.
  function claimSession(token) {
    const key = digest(token)
    if (!key) return null
    const claim = generate()
    const hash = digest(claim)
    if (db) {
      const changed = db.prepare(`UPDATE scanner_sessions_qr SET status='processing',claimHash=?
        WHERE token=? AND status='waiting' AND expiresAt>?`).run(hash,key,Date.now())
      return changed.changes ? claim : null
    }
    const s = sessions.get(key)
    if (s?.status !== 'waiting' || s.expiresAt <= Date.now()) return null
    s.status = 'processing'
    s.claimHash = hash
    return claim
  }

  function completeClaim(token, claim, payload) {
    const key = digest(token), hash = digest(claim)
    if (!key || !hash) return null
    const result = JSON.stringify(payload ?? null)
    const now = Date.now()
    const receivedAt = new Date(now).toISOString()
    if (db) {
      const changed = db.prepare(`UPDATE scanner_sessions_qr
        SET status='received',receivedAt=?,result=?,claimHash=NULL
        WHERE token=? AND claimHash=? AND status='processing' AND expiresAt>?`)
        .run(receivedAt,result,key,hash,now)
      if (!changed.changes) return null
    } else {
      const s = sessions.get(key)
      if (s?.status !== 'processing' || s.claimHash !== hash || s.expiresAt <= now) return null
      Object.assign(s, {status:'received',receivedAt,result,claimHash:null})
    }
    return resolveSession(token)
  }

  function completeSession(token, payload) {
    const claim = claimSession(token)
    return claim ? completeClaim(token, claim, payload) : null
  }

  function cancelSession(token, agencyId, userId) {
    const key = digest(token)
    if (!key || !Number.isSafeInteger(agencyId) || !Number.isSafeInteger(userId)) return false
    if (db) return db.prepare(`DELETE FROM scanner_sessions_qr
      WHERE token=? AND agencyId=? AND userId=? AND expiresAt>?`).run(key,agencyId,userId,Date.now()).changes === 1
    const s = sessions.get(key)
    return !!s && s.agencyId === agencyId && s.userId === userId && s.expiresAt > Date.now() && sessions.delete(key)
  }

  cleanup()
  return { createSession, resolveSession, completeSession, claimSession, completeClaim, cancelSession, cleanup }
}
