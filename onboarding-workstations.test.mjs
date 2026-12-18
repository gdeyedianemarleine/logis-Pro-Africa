import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { application } from './server.mjs'
import { applySaasBranding } from './scripts/configure-saas.mjs'

process.env.IMMOVIA_LIBRARY = '1'

function makeReq(method, url, { body, cookie = '', headers = {} } = {}) {
  const payload = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')
  const stream = Readable.from(payload ? [payload] : [])
  return {
    method,
    url,
    headers: {
      host: '127.0.0.1:5173',
      ...(cookie ? { cookie } : {}),
      ...(payload ? { 'content-type': 'application/json' } : {}),
      ...headers
    },
    socket: { remoteAddress: '127.0.0.1' },
    [Symbol.asyncIterator]: () => stream[Symbol.asyncIterator]()
  }
}

async function callApp(app, method, url, opts = {}) {
  const req = makeReq(method, url, opts)
  const headers = new Map()
  let raw = ''
  const res = {
    statusCode: 200,
    setHeader(k, v) { headers.set(k.toLowerCase(), v) },
    end(v = '') { raw = Buffer.isBuffer(v) ? v.toString('utf8') : String(v) }
  }
  try {
    await app.respond(req, res)
  } catch (err) {
    res.statusCode = err.status || 500
    raw = JSON.stringify({ error: err.message })
  }
  let json = null
  try { json = raw ? JSON.parse(raw) : null } catch {}
  return { status: res.statusCode, headers, json, raw }
}

function extractCookie(headers) {
  const raw = headers.get('set-cookie')
  return raw ? String(raw).split(';')[0] : ''
}

test('Onboarding complet : Login+Mot de passe, changement obligatoire, postes OS & code unique Super-Admin', async () => {
  const app = await application(':memory:')
  try {
    // 1. Connexion Super Admin (Login + Mot de passe sans code)
    const adminLogin = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'admin', password: 'ImmoVia!2026' }
    })
    assert.equal(adminLogin.status, 200)
    assert.equal(adminLogin.json.user.role, 'superadmin')
    const adminCookie = extractCookie(adminLogin.headers)

    // 2. Super Admin crée un compte responsable d'agence avec mot de passe généré
    const created = await callApp(app, 'POST', '/api/admin/users', {
      cookie: adminCookie,
      body: { agencyId: 1, login: 'client.abidjan', name: 'Kouadio Marc', role: 'manager', password: 'TempPassword!2026' }
    })
    assert.equal(created.status, 200)
    assert.equal(created.json.user.mustChangePassword, true)

    // 3. Connexion du client avec Login + Mot de passe généré uniquement
    const clientLogin = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'client.abidjan', password: 'TempPassword!2026' }
    })
    assert.equal(clientLogin.status, 200)
    assert.equal(clientLogin.json.user.mustChangePassword, true)
    let clientCookie = extractCookie(clientLogin.headers)

    // 4. Changement de mot de passe obligatoire (rejet mauvais mot de passe actuel)
    const badChange = await callApp(app, 'POST', '/api/auth/change-password', {
      cookie: clientCookie,
      body: { currentPassword: 'WrongPassword!2026', newPassword: 'NewPersonalPwd!2026' }
    })
    assert.equal(badChange.status, 403)

    const okChange = await callApp(app, 'POST', '/api/auth/change-password', {
      cookie: clientCookie,
      body: { currentPassword: 'TempPassword!2026', newPassword: 'NewPersonalPwd!2026' }
    })
    assert.equal(okChange.status, 200)
    assert.equal(okChange.json.user.mustChangePassword, false)
    clientCookie = extractCookie(okChange.headers)
    assert.ok(clientCookie.startsWith('immovia='))

    // 5. Enregistrement automatique du poste client avec détection OS
    const fp = 'POSTE-WIN64-ABJ1'
    const reg = await callApp(app, 'POST', '/api/workstations/register', {
      cookie: clientCookie,
      body: {
        fingerprint: fp,
        os: 'Windows',
        arch: '64 bits',
        browser: 'Google Chrome',
        deviceLabel: 'Windows 64 bits · Google Chrome',
        installerType: 'windows-exe'
      }
    })
    assert.equal(reg.status, 200)
    assert.equal(reg.json.created, true)
    assert.equal(reg.json.workstation.status, 'pending')
    assert.equal(reg.json.workstation.activationCode, undefined)

    // 6. Vérifier que le poste apparaît sur le tableau de bord Super-Admin
    const dash = await callApp(app, 'GET', '/api/admin/dashboard', { cookie: adminCookie })
    assert.equal(dash.status, 200)
    assert.equal(dash.json.pendingWorkstations, 1)
    assert.equal(dash.json.workstations.length, 1)
    const wsId = dash.json.workstations[0].id

    // 7. Super Admin génère un code unique d'activation pour ce poste
    const gen = await callApp(app, 'POST', `/api/admin/workstations/${wsId}/generate-code`, {
      cookie: adminCookie,
      body: {}
    })
    assert.equal(gen.status, 200)
    assert.match(gen.json.activationCode, /^LPA-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/)

    // 8. Rejet d'un mauvais code puis activation réussie avec le code unique
    const badAct = await callApp(app, 'POST', '/api/workstations/activate', {
      cookie: clientCookie,
      body: { fingerprint: fp, code: 'LPA-0000-0000-0000' }
    })
    assert.equal(badAct.status, 403)

    const okAct = await callApp(app, 'POST', '/api/workstations/activate', {
      cookie: clientCookie,
      body: { fingerprint: fp, code: gen.json.activationCode }
    })
    assert.equal(okAct.status, 200)
    assert.equal(okAct.json.workstation.status, 'activated')
    assert.ok(okAct.json.workstation.activatedAt)

    // 9. Révocation du poste par le Super Admin
    const rev = await callApp(app, 'POST', `/api/admin/workstations/${wsId}/revoke`, {
      cookie: adminCookie,
      body: {}
    })
    assert.equal(rev.status, 200)
    assert.equal(rev.json.status, 'revoked')
  } finally {
    app.close()
  }
})

test('Script configure-saas.mjs : configuration contacts, email, téléphone et copie du logo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'logis-saas-cfg-'))
  try {
    const brandingPath = join(dir, 'saas-branding.json')
    const manifestPath = join(dir, 'manifest.webmanifest')
    const fakeLogoSrc = join(dir, 'custom-logo.svg')
    writeFileSync(manifestPath, JSON.stringify({ name: 'Old', short_name: 'Old' }), 'utf8')
    writeFileSync(fakeLogoSrc, '<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8')

    const saved = applySaasBranding({
      name: 'IMMO PRESTIGE CI',
      'short-name': 'IMMO CI',
      tagline: 'Gestion locative intelligente',
      email: 'direction@immoprestige.ci',
      'support-email': 'aide@immoprestige.ci',
      phone: '+225 07 11 22 33 44',
      whatsapp: '+225 07 11 22 33 44',
      address: 'Plateau, Abidjan',
      logo: fakeLogoSrc
    }, { brandingPath, manifestPath, publicDir: dir })

    assert.equal(saved.name, 'IMMO PRESTIGE CI')
    assert.equal(saved.email, 'direction@immoprestige.ci')
    assert.equal(saved.supportEmail, 'aide@immoprestige.ci')
    assert.equal(saved.phone, '+225 07 11 22 33 44')
    assert.equal(saved.logo, '/saas-logo.svg')
    assert.ok(existsSync(join(dir, 'saas-logo.svg')))

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    assert.equal(manifest.short_name, 'IMMO CI')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Nouvelles fonctionnalités : biens détaillés, CNI recto-verso, mandat global 10%, reçu abonnement et sécurité téléchargement', async () => {
  const { resolvePackageForPlatform, sanitizeUpdateForClient } = await import('./updater-service.mjs')

  // 1. Vérification resolvePackageForPlatform & sanitizeUpdateForClient (aucune URL GitHub exposée)
  const fakeRelease = {
    latestVersion: '3.1.0',
    releaseUrl: 'https://github.com/secret/repo/releases/tag/v3.1.0',
    assets: {
      windowsSetup: { name: 'LogisProAfrica_Setup.exe', size: 12000000, downloadUrl: 'https://github.com/secret/repo/releases/download/v3.1.0/LogisProAfrica_Setup.exe', sha256: 'a'.repeat(64) },
      androidApk: { name: 'LogisProAfrica_Release.apk', size: 8000000, downloadUrl: 'https://github.com/secret/repo/releases/download/v3.1.0/LogisProAfrica_Release.apk', sha256: 'b'.repeat(64) }
    }
  }
  const winPkg = resolvePackageForPlatform(fakeRelease, { os: 'Windows', arch: '64 bits' })
  assert.equal(winPkg.available, true)
  assert.equal(winPkg.fileName, 'LogisProAfrica_Setup.exe')
  const andPkg = resolvePackageForPlatform(fakeRelease, { os: 'Android', arch: 'ARM64' })
  assert.equal(andPkg.available, true)
  assert.equal(andPkg.fileName, 'LogisProAfrica_Release.apk')
  const sanitized = sanitizeUpdateForClient(fakeRelease)
  assert.equal(sanitized.releaseUrl, undefined)
  assert.equal(sanitized.assets.windowsSetup.downloadUrl, undefined)
  assert.ok(sanitized.assets.windowsSetup.proxyUrl.startsWith('/api/downloads/package'))

  // 2. API : Contact CNI recto-verso, bien détaillé + unitCount + GPS, mandat global propriétaire, reçu abonnement
  const app = await application(':memory:')
  try {
    const loginRes = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'agence', password: 'EssaiAgence!2026' }
    })
    assert.equal(loginRes.status, 200)
    const cookie = extractCookie(loginRes.headers)

    // Reçu automatique d'abonnement
    const subRec = await callApp(app, 'GET', '/api/subscription/receipt', { cookie })
    assert.equal(subRec.status, 200)
    assert.ok(subRec.json.receipt.reference.startsWith('SUB-'))
    assert.equal(subRec.json.receipt.currency, 'FCFA')

    // Contact propriétaire avec pièce d'identité recto-verso compressée
    const tinyJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q=='
    const ownerRes = await callApp(app, 'POST', '/api/contacts', {
      cookie,
      body: {
        name: 'Konan Yao',
        role: 'Propriétaire',
        phone: '+2250701020304',
        idType: 'CNI',
        idNumber: 'CI00998877',
        idFrontImage: tinyJpeg,
        idBackImage: tinyJpeg
      }
    })
    assert.equal(ownerRes.status, 201)
    assert.equal(ownerRes.json.idNumber, 'CI00998877')
    assert.ok(ownerRes.json.idFrontImage.startsWith('data:image/jpeg;base64,'))

    // Bien immobilier détaillé avec salons, chambres, cuisine, douche, terrasse, unitCount et GPS
    const propRes = await callApp(app, 'POST', '/api/properties', {
      cookie,
      body: {
        name: 'Résidence Grand-Lahou',
        type: 'Appartement',
        address: 'Quartier Résidentiel',
        city: 'Grand-Lahou',
        rooms: 4,
        salons: 1,
        bedrooms: 3,
        kitchens: 1,
        bathrooms: 2,
        terraces: 1,
        unitCount: 6,
        latitude: 5.2506,
        longitude: -5.0033,
        rent: 150000,
        ownerId: ownerRes.json.id
      }
    })
    assert.equal(propRes.status, 201)
    assert.equal(propRes.json.salons, 1)
    assert.equal(propRes.json.bedrooms, 3)
    assert.equal(propRes.json.unitCount, 6)
    assert.equal(propRes.json.latitude, 5.2506)

    // Mandat global 10 % sur TOUS les biens du propriétaire
    const mandateRes = await callApp(app, 'POST', '/api/mandates', {
      cookie,
      body: {
        ownerId: ownerRes.json.id,
        commission: 10,
        start: '2026-01-01',
        end: '2027-12-31'
      }
    })
    assert.equal(mandateRes.status, 201)
    assert.equal(mandateRes.json.scope, 'owner_all')
    assert.equal(mandateRes.json.commission, 10)
  } finally {
    app.close()
  }
})
