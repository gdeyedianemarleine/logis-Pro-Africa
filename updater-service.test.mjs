import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import {
  compareSemver,
  parseSha256Sums,
  verifyFileSha256,
  normalizeGithubRelease,
  checkGithubUpdates,
  sanitizeUpdaterConfig
} from './updater-service.mjs'

test('compareSemver : compare correctement stable, patch, minor, major et prerelease', () => {
  assert.equal(compareSemver('1.0.0', '0.5.0'), 1)
  assert.equal(compareSemver('0.5.0', '0.5.0'), 0)
  assert.equal(compareSemver('0.5.1', '0.5.0'), 1)
  assert.equal(compareSemver('3.0.0', '3.0.0-beta.1'), 1)
  assert.equal(compareSemver('3.0.0-beta.1', '3.0.0'), -1)
  assert.equal(compareSemver('v2.1.0', '2.0.9'), 1)
})

test('parseSha256Sums et verifyFileSha256 : détectent correspondance et altération', () => {
  const dir = mkdtempSync(join(tmpdir(), 'logis-upd-'))
  try {
    const file = join(dir, 'LogisProAfrica_Setup.exe')
    const content = Buffer.from('binary-test-payload')
    writeFileSync(file, content)
    const hash = createHash('sha256').update(content).digest('hex')

    const parsed = parseSha256Sums(`${hash}  dist/windows/LogisProAfrica_Setup.exe\n`)
    assert.equal(parsed['LogisProAfrica_Setup.exe'], hash)

    const ok = verifyFileSha256(file, hash)
    assert.equal(ok.ok, true)

    const bad = verifyFileSha256(file, '0'.repeat(64))
    assert.equal(bad.ok, false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('normalizeGithubRelease & checkGithubUpdates : détecte une nouvelle version et ses assets Windows/Android', async () => {
  const fakeSha = 'a'.repeat(64)
  const fakeRelease = {
    tag_name: 'v3.1.0',
    prerelease: false,
    published_at: '2026-12-20T10:00:00Z',
    html_url: 'https://github.com/myorg/logis-pro/releases/tag/v3.1.0',
    body: 'Nouvelles fonctionnalités : OCR local et synchronisation améliorée.',
    assets: [
      { name: 'LogisProAfrica_Setup.exe', size: 42000000, browser_download_url: 'https://github.com/myorg/logis-pro/releases/download/v3.1.0/LogisProAfrica_Setup.exe' },
      { name: 'LogisProAfrica_Release.apk', size: 18000000, browser_download_url: 'https://github.com/myorg/logis-pro/releases/download/v3.1.0/LogisProAfrica_Release.apk' },
      { name: 'SHA256SUMS.txt', size: 120, browser_download_url: 'https://github.com/myorg/logis-pro/releases/download/v3.1.0/SHA256SUMS.txt' }
    ]
  }

  const norm = normalizeGithubRelease(fakeRelease, '0.5.0', { 'LogisProAfrica_Setup.exe': fakeSha })
  assert.equal(norm.updateAvailable, true)
  assert.equal(norm.latestVersion, '3.1.0')
  assert.equal(norm.assets.windowsSetup.sha256, fakeSha)
  assert.equal(norm.assets.androidApk.name, 'LogisProAfrica_Release.apk')

  const mockFetch = async (url) => {
    if (url.endsWith('SHA256SUMS.txt')) {
      return { ok: true, status: 200, text: async () => `${fakeSha}  LogisProAfrica_Setup.exe` }
    }
    return { ok: true, status: 200, json: async () => fakeRelease }
  }

  const res = await checkGithubUpdates(sanitizeUpdaterConfig({ githubOwner: 'myorg', githubRepo: 'logis-pro' }), mockFetch)
  assert.equal(res.ok, true)
  assert.equal(res.updateAvailable, true)
  assert.equal(res.latestVersion, '3.1.0')
  assert.equal(res.assets.windowsSetup.sha256, fakeSha)
})

test('Distribution : rejette un téléchargement sans preuve, tronqué ou modifié, sans conserver de binaire invalide', async () => {
  const { verifyPackageBytes, downloadAndVerifyAsset, resolvePackageForPlatform } = await import('./updater-service.mjs')
  const { readdirSync, readFileSync } = await import('node:fs')
  const bytes = Buffer.from('installer')
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const release = normalizeGithubRelease({
    tag_name: 'v3.2.0',
    assets: [{ name: 'LogisProAfrica_Setup.exe', size: bytes.length, digest: 'sha256:' + sha256 }]
  }, '3.1.0')
  const pkg = resolvePackageForPlatform(release, { os: 'Windows' })
  assert.equal(resolvePackageForPlatform(release, { os: 'Darwin' }).available, false)
  assert.equal(verifyPackageBytes(bytes, pkg), true)
  assert.equal(verifyPackageBytes(bytes, { ...pkg, size: bytes.length + 1 }), false)
  assert.equal(verifyPackageBytes(bytes, { ...pkg, sha256: null }), false)
  assert.equal(verifyPackageBytes(Buffer.from('installez'), pkg), false)
  const destDir = mkdtempSync(join(tmpdir(), 'logis-download-'))
  try {
    const options = { downloadUrl: 'https://example.org/setup.exe', fileName: 'setup.exe', destDir, expectedSha256: sha256 }
    await assert.rejects(downloadAndVerifyAsset(options, async () => new Response('invalid')), /SHA-256/)
    assert.deepEqual(readdirSync(destDir), [])
    const result = await downloadAndVerifyAsset(options, async () => new Response(bytes))
    assert.equal(result.verified, true)
    assert.deepEqual(readFileSync(result.path), bytes)
  } finally { rmSync(destDir, { recursive: true, force: true }) }
})

test('Mise à jour bureau : sauvegarde SQLite incluant le journal WAL et les agences, désactivation sans certificat', async () => {
  const { snapshotDesktop, createDesktopInstaller } = await import('./desktop/update.mjs')
  const { DatabaseSync } = await import('node:sqlite')
  const { mkdirSync } = await import('node:fs')
  const root = mkdtempSync(join(tmpdir(), 'logis-desktop-'))
  try {
    assert.equal(createDesktopInstaller(root), null)
    const dirs = { data: join(root, 'data'), backups: join(root, 'backups') }
    mkdirSync(dirs.data)
    mkdirSync(dirs.backups)
    const files = ['agency.sqlite', 'agency.sqlite.auth.sqlite', 'agency.sqlite.agency-2.sqlite']
    const handles = files.map(file => new DatabaseSync(join(dirs.data, file)))
    try {
      handles.forEach((db, i) => db.exec('PRAGMA journal_mode=WAL; CREATE TABLE snapshot AS SELECT ' + i + ' AS id'))
      const snapshot = await snapshotDesktop(dirs)
      files.forEach((file, i) => {
        const saved = new DatabaseSync(join(snapshot, file), { readOnly: true })
        try { assert.equal(saved.prepare('SELECT id FROM snapshot').get().id, i) }
        finally { saved.close() }
      })
    } finally { handles.forEach(db => db.close()) }
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('Publications séparées : chaque client récupère sa dernière version stable signée et son empreinte', async () => {
  const releases = [
    {tag_name:'v3.1.9', draft:true, assets:[{name:'Test_Setup.exe'}]},
    {tag_name:'v3.1.8', prerelease:true, assets:[{name:'test-release.apk'}]},
    {tag_name:'v3.1.7', assets:[{name:'LogisProAfrica_Setup.exe', digest:'sha256:'+'a'.repeat(64)}]},
    {tag_name:'v3.1.6', assets:[{name:'logis-release-unsigned.apk'}, {name:'logis-release-signed.apk', digest:'sha256:'+'b'.repeat(64)}]}
  ]
  const fetchReleases = async () => Response.json(releases)
  const android = await checkGithubUpdates({},fetchReleases,'Android')
  assert.equal(android.latestVersion, '3.1.6')
  assert.equal(android.assets.androidApk.sha256, 'b'.repeat(64))
  const windows = await checkGithubUpdates({},fetchReleases,'Windows')
  assert.equal(windows.latestVersion, '3.1.7')
  assert.equal(windows.assets.windowsSetup.sha256, 'a'.repeat(64))
})

test('Détection native partagée, revalidation ETag et installation sans cache',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,0,1)})
  const events=[]
  let latest='v8.1.0'
  const fetcher=async(url,{headers})=>{
    events.push({url,etag:headers['If-None-Match']})
    if(headers['If-None-Match']===latest)return new Response(null,{status:304})
    return Response.json([{tag_name:latest,assets:[
      {name:'logis-pro-africa-release.apk',digest:'sha256:'+'f'.repeat(64)},
      {name:'LogisProAfrica_Setup.exe',digest:'sha256:'+'b'.repeat(64)}
    ]}],{headers:{ETag:latest}})
  }
  const check=(os='Android',config={})=>checkGithubUpdates(config,fetcher,os,{cached:true})
  const checks=await Promise.all(Array.from({length:32},(_,i)=>check(i%2?'Windows':'Android')))
  assert.equal(events.length,1)
  assert.ok(checks.every(r=>r.latestVersion==='8.1.0'))
  checks[0].assets.windowsSetup.sha256='bad'
  assert.equal((await check('Windows')).assets.windowsSetup.sha256,'b'.repeat(64))
  t.mock.timers.tick(120001)
  assert.equal((await check()).latestVersion,'8.1.0')
  assert.equal(events[1].etag,'v8.1.0')
  latest='v8.1.1'
  assert.equal((await check()).latestVersion,'8.1.0')
  assert.equal((await checkGithubUpdates({},fetcher,'Windows')).latestVersion,'8.1.1')
  assert.equal(events[2].etag,undefined)
  assert.equal((await check('Android',{githubRepo:'different'})).latestVersion,'8.1.1')
  assert.equal(events[3].etag,undefined)
  t.mock.timers.tick(120001)
  assert.equal((await check()).latestVersion,'8.1.1')
  assert.equal(events.length,5)
})

test('Une limite GitHub suspend les contrôles natifs jusqu’à la reprise autorisée',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,0,1)})
  let requests=0
  const fetcher=async()=>++requests===1?new Response(null,{status:429,headers:{'Retry-After':'300'}}):Response.json([])
  const check=()=>checkGithubUpdates({},fetcher,'Android',{cached:true})
  await assert.rejects(check(),/429/)
  t.mock.timers.tick(299999)
  await assert.rejects(check(),/429/)
  assert.equal(requests,1)
  t.mock.timers.tick(1)
  assert.equal((await check()).updateAvailable,false)
  assert.equal(requests,2)
})
