// LOGIS PRO AFRICA V3.0 — Service de Mises à Jour Automatiques via GitHub Releases
// - Comparaison SemVer stricte
// - Interrogation GitHub Releases (canaux stable / beta, 100 % open source)
// - Vérification obligatoire des empreintes SHA-256 avant installation
// - Sauvegarde de sécurité avant toute application de mise à jour

import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { join } from 'node:path'

export const DEFAULT_UPDATER_CONFIG = Object.freeze({
  enabled: true,
  githubOwner: 'gdeyedianemarleine',
  githubRepo: 'logis-Pro-Africa',
  channel: 'stable', // 'stable' | 'beta'
  autoCheck: true,
  autoDownload: false,
  checkIntervalHours: 6,
  notifyUsers: true
})

const CHANNELS = ['stable', 'beta']

export function sanitizeUpdaterConfig(input = {}, current = {}) {
  const base = { ...DEFAULT_UPDATER_CONFIG, ...current }
  const cleanSlug = (v, fallback) => {
    if (typeof v !== 'string') return fallback
    const t = v.trim()
    if (!t) return ''
    return /^[a-zA-Z0-9_.-]{1,100}$/.test(t) ? t : fallback
  }
  return {
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : Boolean(base.enabled),
    githubOwner: input.githubOwner !== undefined ? cleanSlug(input.githubOwner, base.githubOwner) : base.githubOwner,
    githubRepo: input.githubRepo !== undefined ? cleanSlug(input.githubRepo, base.githubRepo) : base.githubRepo,
    channel: CHANNELS.includes(input.channel) ? input.channel : base.channel,
    autoCheck: input.autoCheck !== undefined ? Boolean(input.autoCheck) : Boolean(base.autoCheck),
    autoDownload: input.autoDownload !== undefined ? Boolean(input.autoDownload) : Boolean(base.autoDownload),
    checkIntervalHours: Math.min(168, Math.max(1, Math.round(Number(input.checkIntervalHours ?? base.checkIntervalHours) || 6))),
    notifyUsers: input.notifyUsers !== undefined ? Boolean(input.notifyUsers) : Boolean(base.notifyUsers)
  }
}

export function parseSemver(version) {
  const clean = String(version || '').trim().replace(/^v/i, '')
  const m = clean.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/)
  if (!m) return null
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] || '',
    raw: `${m[1]}.${m[2]}.${m[3]}${m[4] ? '-' + m[4] : ''}`
  }
}

/**
 * Retourne 1 si a > b, -1 si a < b, 0 si égaux.
 */
export function compareSemver(a, b) {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) return 0
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1
  if (pa.prerelease === pb.prerelease) return 0
  if (!pa.prerelease && pb.prerelease) return 1 // stable > prerelease
  if (pa.prerelease && !pb.prerelease) return -1
  return pa.prerelease.localeCompare(pb.prerelease) > 0 ? 1 : -1
}

export function getCurrentAppVersion() {
  try {
    const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
    return pkg.version || '0.5.0'
  } catch {
    return '0.5.0'
  }
}

export function parseSha256Sums(text) {
  const map = {}
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/)
    if (m) {
      const fileName = m[2].trim().split(/[\\/]/).pop()
      map[fileName] = m[1].toLowerCase()
    }
  }
  return map
}

export function verifyFileSha256(filePath, expectedHash) {
  if (!expectedHash || !/^[a-fA-F0-9]{64}$/.test(expectedHash)) {
    return { ok: false, error: 'Empreinte SHA-256 attendue absente ou invalide.' }
  }
  const actual = createHash('sha256').update(readFileSync(filePath)).digest('hex').toLowerCase()
  const expected = expectedHash.toLowerCase()
  return {
    ok: actual === expected,
    actual,
    expected,
    error: actual === expected ? '' : `Empreinte SHA-256 non conforme (reçu ${actual.slice(0, 12)}…, attendu ${expected.slice(0, 12)}…).`
  }
}

/**
 * Normalise une réponse GitHub Releases API en objet de mise à jour exploitable.
 */
export function normalizeGithubRelease(release, currentVersion, shaMap = {}) {
  const tag = String(release?.tag_name || '').trim()
  const latestVersion = parseSemver(tag)?.raw || tag.replace(/^v/i, '')
  const updateAvailable = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0)
  const rawAssets = Array.isArray(release?.assets) ? release.assets : []

  const pickAsset = (matcher) => {
    const a = rawAssets.find(x => matcher(String(x.name || '')))
    if (!a) return null
    return {
      name: a.name,
      size: Number(a.size) || 0,
      downloadUrl: a.browser_download_url,
      sha256: shaMap[a.name] || (/^sha256:[a-f0-9]{64}$/i.test(a.digest) ? a.digest.slice(7) : null)
    }
  }

  return {
    currentVersion,
    latestVersion,
    updateAvailable,
    channel: release?.prerelease ? 'beta' : 'stable',
    publishedAt: release?.published_at || new Date().toISOString(),
    releaseUrl: release?.html_url || '',
    releaseNotes: String(release?.body || 'Améliorations et correctifs de sécurité.').slice(0, 8000),
    assets: {
      windowsSetup: pickAsset(n => /Setup\.exe$/i.test(n)),
      windowsPortable: pickAsset(n => /Portable\.zip$/i.test(n)),
      windowsExe: pickAsset(n => /^LogisProAfrica\.exe$/i.test(n)),
      windowsLauncher: pickAsset(n => /^LogisProAfrica\.cmd$/i.test(n)),
      androidApk: pickAsset(n => /-signed\.apk$/i.test(n)) || pickAsset(n => /\.apk$/i.test(n) && !/(?:debug|unsigned)\.apk$/i.test(n)),
      androidAab: pickAsset(n => /\.aab$/i.test(n)),
      checksums: pickAsset(n => /SHA256SUMS\.txt$/i.test(n)),
      manifest: pickAsset(n => /update-manifest\.json$/i.test(n))
    }
  }
}

/**
 * Sélectionne le binaire exact correspondant à l'OS et à l'architecture du poste client.
 */
export function resolvePackageForPlatform(release, { os = '', arch = '' } = {}) {
  const osNorm = String(os || '').toLowerCase()
  const archNorm = String(arch || '').toLowerCase()
  const assets = release?.assets || {}
  let selected = null
  let installerType = 'pwa'
  if (/^(windows|win32|win64|win$)/.test(osNorm)) {
    selected = assets.windowsSetup || assets.windowsExe || assets.windowsPortable || null
    installerType = 'windows-exe'
  } else if (osNorm.includes('android')) {
    selected = assets.androidApk || null
    installerType = 'android-apk'
  }
  if (!selected) {
    return { available: false, installerType, os: os || 'Inconnu', arch: arch || 'Standard', version: release?.latestVersion || getCurrentAppVersion() }
  }
  return {
    available: true,
    installerType,
    os: os || 'Inconnu',
    arch: archNorm || '64 bits',
    version: release?.latestVersion || getCurrentAppVersion(),
    fileName: selected.name,
    size: selected.size || 0,
    sha256: selected.sha256 || null,
    downloadUrl: selected.downloadUrl
  }
}

/**
 * Supprime toute référence directe au dépôt GitHub avant de répondre au navigateur client.
 */
export function sanitizeUpdateForClient(result) {
  if (!result || typeof result !== 'object') return result
  const copy = { ...result }
  delete copy.releaseUrl
  delete copy.githubOwner
  delete copy.githubRepo
  if (copy.assets && typeof copy.assets === 'object') {
    const cleanAssets = {}
    for (const [k, v] of Object.entries(copy.assets)) {
      if (!v) { cleanAssets[k] = null; continue }
      cleanAssets[k] = {
        name: v.name,
        size: v.size || 0,
        sha256: v.sha256 || null,
        proxyUrl: k.startsWith('android')
          ? '/api/downloads/package?os=Android'
          : k.startsWith('windows')
            ? '/api/downloads/package?os=Windows&arch=64'
            : null
      }
    }
    copy.assets = cleanAssets
  }
  return copy
}

// Les appareils d'un même serveur partagent uniquement les métadonnées
// publiques. Un téléchargement ou une installation vérifie toujours à neuf.
const discoveryCaches = new WeakMap()
function discover(fetchImpl,url,options,format,ttl) {
  let cache=discoveryCaches.get(fetchImpl)
  if(!cache)discoveryCaches.set(fetchImpl,cache=new Map())
  const old=cache.get(url)
  if(old?.until>Date.now())return old.pending
  const entry={until:Infinity}
  async function request(){
    const headers={...options.headers}
    if(old?.etag)headers['If-None-Match']=old.etag
    let delay=60000
    try{
      const res=await fetchImpl(url,{...options,headers})
      if(res.status===304&&old?.etag){
        entry.etag=old.etag
        entry.payload=old.payload
      }else{
        if(res.status===429||res.status===403){
          const retry=Number(res.headers?.get('retry-after'))*1000
          const reset=Number(res.headers?.get('x-ratelimit-reset'))*1000-Date.now()
          delay=Math.min(3600000,Math.max(180000,retry||0,reset||0))
        }
        if(res.status===404){delay=ttl;return {status:404,ok:false}}
        if(!res.ok)throw Error('GitHub Releases inaccessible (HTTP '+res.status+').')
        const body=await res[format]()
        entry.payload={ok:true,status:res.status,[format]:async()=>body}
        entry.etag=res.headers?.get('etag')
      }
      delay=ttl
      return entry.payload
    }finally{entry.until=Date.now()+delay}
  }
  cache.delete(url)
  if(cache.size>=32)cache.delete(cache.keys().next().value)
  cache.set(url,entry)
  entry.pending=request()
  return entry.pending
}

/**
 * Interroge GitHub Releases pour vérifier les nouvelles versions disponibles.
 */
export async function checkGithubUpdates(config, fetchImpl = globalThis.fetch, os = '', {cached=false}={}) {
  const cfg = sanitizeUpdaterConfig({}, config)
  const currentVersion = getCurrentAppVersion()
  if (!cfg.enabled) {
    return { ok: true, disabled: true, currentVersion, updateAvailable: false, message: 'Vérification des mises à jour désactivée.' }
  }
  if (!cfg.githubOwner || !cfg.githubRepo) {
    return {
      ok: true,
      configured: false,
      currentVersion,
      updateAvailable: false,
      message: 'Configurez votre dépôt GitHub (Propriétaire / Nom du dépôt) pour activer les mises à jour automatiques.'
    }
  }

  const headers = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': `LogisProAfrica/${currentVersion}`
  }

  const base = `https://api.github.com/repos/${encodeURIComponent(cfg.githubOwner)}/${encodeURIComponent(cfg.githubRepo)}/releases`
  // A signed build may ship for only one platform. Never pair its tag or
  // checksum file with the installer from a different release.
  const platform = /^(?:windows|win32|win64|win|android)$/i.test(os) ? os : ''
  const listing = Boolean(platform) || cfg.channel === 'beta'
  let release
  const timeout = AbortSignal.timeout(12000)
  for (let page = 1; page <= 5; ++page) {
    const endpoint = listing ? `${base}?per_page=100&page=${page}` : base + '/latest'
    const options={ headers, signal: timeout }
    const resp = cached && platform
      ? await discover(fetchImpl, endpoint, options, 'json', page===1 ? 120000 : 900000)
      : await fetchImpl(endpoint, options)
    if (resp.status === 404) break
    if (!resp.ok) throw Error(`GitHub Releases inaccessible (HTTP ${resp.status}).`)
    const json = await resp.json()
    const releases = Array.isArray(json) ? json : [json]
    release = releases.find(candidate => {
      if (candidate.draft || (cfg.channel !== 'beta' && candidate.prerelease)) return false
      if (!platform) return true
      const normalized = normalizeGithubRelease(candidate, currentVersion)
      return resolvePackageForPlatform(normalized, {os:platform}).available
    })
    if (release || !listing || releases.length < 100) break
  }
  if (!release) {
    return { ok: true, configured: true, currentVersion, updateAvailable: false, checkedAt: new Date().toISOString(), message: 'Aucune version publiée.' }
  }

  let shaMap = {}
  const shaAsset = (release.assets || []).find(a => /SHA256SUMS\.txt$/i.test(a.name || ''))
  if (shaAsset?.browser_download_url) {
    try {
      const options={headers,signal:AbortSignal.timeout(10000)}
      const shaResp = cached && platform
        ? await discover(fetchImpl,shaAsset.browser_download_url,options,'text',120000)
        : await fetchImpl(shaAsset.browser_download_url,options)
      if (shaResp.ok) shaMap = parseSha256Sums(await shaResp.text())
    } catch {}
  }

  const normalized = normalizeGithubRelease(release, currentVersion, shaMap)
  return {
    ok: true,
    configured: true,
    checkedAt: new Date().toISOString(),
    ...normalized
  }
}

/**
 * Télécharge un asset de mise à jour dans destDir et vérifie son empreinte SHA-256.
 */
export async function downloadAndVerifyAsset({ downloadUrl, fileName, expectedSha256, destDir }, fetchImpl = globalThis.fetch) {
  if (!downloadUrl || !/^https:\/\//i.test(downloadUrl)) {
    throw Error('URL de téléchargement HTTPS requise.')
  }
  const rawName = String(fileName || 'update.bin').split(/[\\/]/).pop()
  const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '') || 'update.bin'
  if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true })
  if (!/^[a-f0-9]{64}$/i.test(expectedSha256)) throw Error('Empreinte SHA-256 obligatoire.')
  const dir = await mkdtemp(join(destDir, 'verified-'))
  const destPath = join(dir, safeName)
  try {
    const resp = await fetchImpl(downloadUrl, { signal: AbortSignal.timeout(120000) })
    if (!resp.ok || !resp.body) throw Error(`Échec du téléchargement (HTTP ${resp.status}).`)

    await pipeline(Readable.fromWeb(resp.body), createWriteStream(destPath))

    const check = verifyFileSha256(destPath, expectedSha256)
    if (!check.ok) throw Error(check.error)
    return { ok: true, path: destPath, sha256: check.actual, verified: true }
  } catch (err) {
    await rm(dir, { force: true, recursive: true })
    throw err
  }
}

export function verifyPackageBytes(bytes, pkg) {
  if (!/^[a-f0-9]{64}$/i.test(pkg.sha256) || (pkg.size && pkg.size !== bytes.length)) return false
  return createHash('sha256').update(bytes).digest('hex') === pkg.sha256.toLowerCase()
}
