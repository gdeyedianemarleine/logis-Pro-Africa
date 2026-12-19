import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { mkdtempSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { application } from './server.mjs'
import { verifyPaystack } from './paystack.mjs'
import { dispatch as vercelDispatch } from './api/index.mjs'
import { signLicensePayload, verifyLicenseKey, sanitizeEnterpriseConfig } from './licensing.mjs'
import { FinancialStatements, validateDate } from './accountancy.mjs'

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
  if (!raw) return ''
  return String(raw).split(';')[0]
}

test('API intégration complète : santé, sécurité, RBAC, comptabilité SYSCOHADA, RGPD, sauvegardes et SaaS', async () => {
  const app = await application(':memory:')
  try {
    // 1. Health check & Security headers
    const health = await callApp(app, 'GET', '/api/health')
    assert.equal(health.status, 200)
    assert.equal(health.json.ok, true)
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(health.headers.get('x-frame-options'), 'DENY')
    assert.equal(health.headers.get('referrer-policy'), 'same-origin')
    assert.ok(health.headers.get('content-security-policy')?.includes("default-src 'self'"))

    // 2. Unauthenticated access blocked
    const unauth = await callApp(app, 'GET', '/api/state')
    assert.equal(unauth.status, 401)

    // 3. CSRF & Content-Type guards
    const csrf = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'admin', code: 'IMMO-DEMO-2026', password: 'ImmoVia!2026' },
      headers: { 'sec-fetch-site': 'cross-site' }
    })
    assert.equal(csrf.status, 403)

    const badCt = await callApp(app, 'POST', '/api/auth/login', {
      body: 'not-json',
      headers: { 'content-type': 'text/plain' }
    })
    assert.equal(badCt.status, 415)

    // 4. Super Admin login & Admin endpoints
    const loginRes = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'admin', code: 'IMMO-DEMO-2026', password: 'ImmoVia!2026' }
    })
    assert.equal(loginRes.status, 200)
    assert.equal(loginRes.json.user.role, 'superadmin')
    const adminCookie = extractCookie(loginRes.headers)
    assert.ok(adminCookie.startsWith('immovia='))

    const plans = await callApp(app, 'GET', '/api/admin/saas-plans', { cookie: adminCookie })
    assert.equal(plans.status, 200)
    assert.equal(plans.json.plans.Essentiel.amount, 25000)
    assert.equal(plans.json.plans.Pro.amount, 45000)

    const dash = await callApp(app, 'GET', '/api/admin/dashboard', { cookie: adminCookie })
    assert.equal(dash.status, 200)
    assert.ok(Array.isArray(dash.json.agencies))

    // 5. Create agency + comptable & agent users to verify RBAC
    const createComptable = await callApp(app, 'POST', '/api/admin/users', {
      cookie: adminCookie,
      body: { agencyId: 1, login: 'compta.test', name: 'Koffi Compta', role: 'comptable', password: 'ComptaSecure!2026' }
    })
    assert.equal(createComptable.status, 200)
    const comptableCode = createComptable.json.code
    assert.ok(comptableCode)

    const createAgent = await callApp(app, 'POST', '/api/admin/users', {
      cookie: adminCookie,
      body: { agencyId: 1, login: 'agent.test', name: 'Awa Agent', role: 'agent', password: 'AgentSecure!2026' }
    })
    assert.equal(createAgent.status, 200)
    const agentCode = createAgent.json.code

    const agentLogin = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'agent.test', code: agentCode, password: 'AgentSecure!2026' }
    })
    assert.equal(agentLogin.status, 200)
    const agentCookie = extractCookie(agentLogin.headers)

    // Agent blocked from accounting, backup, rgpd, conformite, reconciliations
    assert.equal((await callApp(app, 'GET', '/api/accounting', { cookie: agentCookie })).status, 403)
    assert.equal((await callApp(app, 'GET', '/api/backup/export', { cookie: agentCookie })).status, 403)
    assert.equal((await callApp(app, 'GET', '/api/rgpd', { cookie: agentCookie })).status, 403)
    assert.equal((await callApp(app, 'GET', '/api/conformite', { cookie: agentCookie })).status, 403)
    assert.equal((await callApp(app, 'POST', '/api/reconciliations', { cookie: agentCookie, body: { paymentId: 1, date: '2026-12-01', reference: 'X', amount: 1 } })).status, 403)

    // Comptable login & permissions
    const comptaLogin = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'compta.test', code: comptableCode, password: 'ComptaSecure!2026' }
    })
    assert.equal(comptaLogin.status, 200)
    const comptaCookie = extractCookie(comptaLogin.headers)

    // 6. Expenses & SYSCOHADA Accounting report
    const stateRes = await callApp(app, 'GET', '/api/state?photos=0', { cookie: comptaCookie })
    assert.equal(stateRes.status, 200)
    const firstProp = stateRes.json.properties[0]
    const today = new Date().toISOString().slice(0, 10)
    const monthStart = today.slice(0, 7) + '-01'

    // Owner expense without propertyId must fail 422
    const badExp = await callApp(app, 'POST', '/api/expenses', {
      cookie: comptaCookie,
      body: { date: today, category: 'Entretien & Réparations', imputer: 'Propriétaire', amount: 15000, method: 'Espèces', reference: 'FAC-ERR-1', vendor: 'Plombier' }
    })
    assert.equal(badExp.status, 422)

    const goodExp = await callApp(app, 'POST', '/api/expenses', {
      cookie: comptaCookie,
      body: { date: today, category: 'Entretien & Réparations', imputer: 'Propriétaire', amount: 25000, method: 'Wave', reference: 'FAC-2026-001', vendor: 'Artisan Ivoire', propertyId: firstProp.id }
    })
    assert.equal(goodExp.status, 201)
    assert.equal(goodExp.json.ownerId, firstProp.ownerId)

    // Duplicate reference rejected with 409
    const dupExp = await callApp(app, 'POST', '/api/expenses', {
      cookie: comptaCookie,
      body: { date: today, category: 'Assurance', imputer: 'Agence', amount: 10000, method: 'Virement', reference: '  fac-2026-001  ', vendor: 'Assureur' }
    })
    assert.equal(dupExp.status, 409)

    const accReport = await callApp(app, 'GET', `/api/accounting?from=${monthStart}&to=${today}`, { cookie: comptaCookie })
    assert.equal(accReport.status, 200)
    assert.equal(accReport.json.trialBalance.totals.debit, accReport.json.trialBalance.totals.credit)
    assert.ok(accReport.json.entries.length > 0)
    assert.ok(accReport.json.trialBalance.rows.length > 0)
    assert.ok(accReport.json.ownerBalances.some(o => o.ownerId === firstProp.ownerId && o.ownerExpenses >= 25000))

    // 7. RGPD & ARTCI Compliance
    const polUpdate = await callApp(app, 'PUT', '/api/rgpd/policy', {
      cookie: adminCookie,
      body: { contactRetentionMonths: 48, auditRetentionMonths: 120, dpoName: 'DPO ImmoVia', dpoEmail: 'dpo@immovia.ci' }
    })
    assert.equal(polUpdate.status, 200)
    assert.equal(polUpdate.json.contactRetentionMonths, 48)

    const consent = await callApp(app, 'POST', '/api/rgpd/consents', {
      cookie: adminCookie,
      body: { subjectType: 'Prospect', subjectRef: 'prospect@example.com', version: 'v1.0' }
    })
    assert.equal(consent.status, 200)

    const portRes = await callApp(app, 'GET', '/api/rgpd/export/1', { cookie: adminCookie })
    assert.equal(portRes.status, 200)
    assert.equal(portRes.json.schema, 'immovia.rgpd.portability.v1')
    assert.ok(portRes.json.leases.length > 0)

    // Cannot anonymize active tenant (#1)
    const anonActive = await callApp(app, 'POST', '/api/rgpd/anonymize/1', { cookie: adminCookie, body: {} })
    assert.equal(anonActive.status, 409)

    // Create inactive prospect and anonymize
    const prospect = await callApp(app, 'POST', '/api/contacts', {
      cookie: adminCookie,
      body: { name: 'Prospect Temporaire', role: 'Prospect', phone: '+225 07 11 22 33', email: 'temp@example.com' }
    })
    assert.equal(prospect.status, 201)
    const anonProspect = await callApp(app, 'POST', `/api/rgpd/anonymize/${prospect.json.id}`, { cookie: adminCookie, body: {} })
    assert.equal(anonProspect.status, 200)
    assert.equal(anonProspect.json.name, `Contact anonymisé #${prospect.json.id}`)
    assert.equal(anonProspect.json.email, '')

    // 8. Backup Export, Encrypted Snapshot, Dry-run, Restore & CSV Import
    const expPlain = await callApp(app, 'GET', '/api/backup/export', { cookie: adminCookie })
    assert.equal(expPlain.status, 200)
    assert.equal(expPlain.json.format, 'immovia-backup-v1')

    const expEnc = await callApp(app, 'POST', '/api/backup/export', {
      cookie: adminCookie,
      body: { encryptPassphrase: 'MotDePasseBackupTresLong!2026' }
    })
    assert.equal(expEnc.status, 200)
    assert.equal(expEnc.json.format, 'immovia-encrypted-backup-v1')

    const dryRun = await callApp(app, 'POST', '/api/backup/restore', {
      cookie: adminCookie,
      body: { snapshot: expEnc.json, passphrase: 'MotDePasseBackupTresLong!2026', mode: 'dry-run' }
    })
    assert.equal(dryRun.status, 200)
    assert.equal(dryRun.json.ok, true)

    // Add an extra contact, then restore from snapshot and verify rollback to snapshot state
    const extraContact = await callApp(app, 'POST', '/api/contacts', {
      cookie: adminCookie,
      body: { name: 'Avant Restauration', role: 'Prospect', phone: '+225 01 99 88 77' }
    })
    assert.equal(extraContact.status, 201)

    const restoreReplace = await callApp(app, 'POST', '/api/backup/restore', {
      cookie: adminCookie,
      body: { snapshot: expEnc.json, passphrase: 'MotDePasseBackupTresLong!2026', mode: 'replace' }
    })
    assert.equal(restoreReplace.status, 200)
    assert.equal(restoreReplace.json.mode, 'replace')

    const afterContacts = await callApp(app, 'GET', '/api/contacts', { cookie: adminCookie })
    assert.ok(!afterContacts.json.some(c => c.name === 'Avant Restauration'))

    const csvImport = await callApp(app, 'POST', '/api/backup/import', {
      cookie: adminCookie,
      body: {
        kind: 'contacts',
        rows: [
          { name: 'Import Valide', role: 'Prospect', phone: '+225 05 12 34 56', email: 'import@example.ci' },
          { name: '', role: 'InvalidRole', phone: '' }
        ]
      }
    })
    assert.equal(csvImport.status, 200)
    assert.equal(csvImport.json.imported, 1)
    assert.equal(csvImport.json.errors.length, 1)

    // 9. Public contact, signup & webhook endpoints
    const signupBad = await callApp(app, 'POST', '/api/signup', {
      body: { agenceName: 'A', responsable: 'B', email: 'bad', telephone: '12', plan: 'pro', cgu: false, confidentialite: false }
    })
    assert.equal(signupBad.status, 422)

    const signupOk = await callApp(app, 'POST', '/api/signup', {
      body: { agenceName: 'Cocody Immo', responsable: 'Jean Kouadio', email: 'contact@cocodyimmo.ci', telephone: '+225 07 00 11 22', ville: 'Abidjan', plan: 'pro', paymentMethod: 'mobile-money', cgu: true, confidentialite: true }
    })
    assert.equal(signupOk.status, 200)
    assert.equal(signupOk.json.status, 'success')
    assert.ok(signupOk.json.requestId > 0)

    const contactOk = await callApp(app, 'POST', '/api/contact', {
      body: { name: 'Aya Koné', email: 'aya@example.ci', telephone: '+225 07 00 00 00', message: 'Demande de démonstration entreprise.' }
    })
    assert.equal(contactOk.status, 200)
    assert.equal(contactOk.json.status, 'success')

    const webhookNoSig = await callApp(app, 'POST', '/api/webhook/paystack', {
      body: { event: 'charge.success' }
    })
    assert.equal(webhookNoSig.status, 401)
  } finally {
    app.close()
  }
})

test('Paystack verifyPaystack : validation stricte des réponses et montants XOF', async () => {
  const valid = await verifyPaystack(
    { reference: 'PSK-2026-001', amount: 250000 },
    {
      secret: 'sk_test_mocked_key_123',
      production: false,
      fetchImpl: async () => new Response(JSON.stringify({
        status: true,
        data: {
          id: 9007199254740993n.toString(),
          status: 'success',
          domain: 'test',
          reference: 'PSK-2026-001',
          currency: 'XOF',
          amount: 25000000,
          paid_at: '2026-12-10T10:15:00.000Z'
        }
      }), { status: 200 })
    }
  )
  assert.equal(valid.amount, 250000)
  assert.equal(valid.currency, 'XOF')
  assert.equal(valid.transactionId, '9007199254740993')

  await assert.rejects(
    () => verifyPaystack(
      { reference: 'PSK-2026-002', amount: 250000 },
      {
        secret: 'sk_test_mocked_key_123',
        production: false,
        fetchImpl: async () => new Response(JSON.stringify({
          status: true,
          data: {
            id: 12345,
            status: 'success',
            domain: 'test',
            reference: 'PSK-2026-002',
            currency: 'XOF',
            amount: 10000000,
            paid_at: '2026-12-10T10:15:00.000Z'
          }
        }), { status: 200 })
      }
    ),
    err => err.status === 409
  )
})

test('Non-régressions métier, sécurité, CORS mobile, licences et SYSCOHADA', async () => {
  const app = await application(':memory:')
  try {
    const loginRes = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'admin', code: 'IMMO-DEMO-2026', password: 'ImmoVia!2026' }
    })
    assert.equal(loginRes.status, 200)
    const adminCookie = extractCookie(loginRes.headers)

    // CORS preflight pour Capacitor Android (https://localhost)
    const preflight = await callApp(app, 'OPTIONS', '/api/health', {
      headers: { origin: 'https://localhost' }
    })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://localhost')

    // Rejet propre (409) lors de la création d'un second superadmin
    const secondSuper = await callApp(app, 'POST', '/api/admin/users', {
      cookie: adminCookie,
      body: { agencyId: 1, login: 'super2', name: 'Second Admin', role: 'superadmin', password: 'SuperPassword!2026' }
    })
    assert.equal(secondSuper.status, 409)

    // Création propriétaire + 2 biens + baux simultanés, puis modification du bien sans blocage inter-biens
    const owner = await callApp(app, 'POST', '/api/contacts', {
      cookie: adminCookie,
      body: { name: 'Proprio Multi', role: 'Propriétaire', phone: '+225 07 10 20 30' }
    })
    const tenant1 = await callApp(app, 'POST', '/api/contacts', {
      cookie: adminCookie,
      body: { name: 'Locataire Un', role: 'Locataire', phone: '+225 07 10 20 31' }
    })
    const tenant2 = await callApp(app, 'POST', '/api/contacts', {
      cookie: adminCookie,
      body: { name: 'Locataire Deux', role: 'Locataire', phone: '+225 07 10 20 32' }
    })
    assert.equal(owner.status, 201)

    const p1 = await callApp(app, 'POST', '/api/properties', {
      cookie: adminCookie,
      body: { name: 'Villa A', type: 'Villa', address: 'Cocody', city: 'Cocody', rooms: 4, rent: 500000, ownerId: owner.json.id }
    })
    const p2 = await callApp(app, 'POST', '/api/properties', {
      cookie: adminCookie,
      body: { name: 'Villa B', type: 'Villa', address: 'Marcory', city: 'Marcory', rooms: 3, rent: 350000, ownerId: owner.json.id }
    })
    assert.equal(p1.status, 201)
    assert.equal(p2.status, 201)

    // Bail à caution 0 et avance 0 conservées (non écrasées par 2*rent)
    const todayIso = new Date().toISOString().slice(0, 10)
    const nextYear = String(Number(todayIso.slice(0, 4)) + 1) + '-12-31'
    const zeroLease = await callApp(app, 'POST', '/api/leases', {
      cookie: adminCookie,
      body: { propertyId: p1.json.id, tenantId: tenant1.json.id, start: '2026-01-01', end: '2026-12-31', rent: 500000, deposit: 0, advance: 0, dueDay: 5 }
    })
    assert.equal(zeroLease.status, 201)
    assert.equal(zeroLease.json.deposit, 0)
    assert.equal(zeroLease.json.advance, 0)

    const l2 = await callApp(app, 'POST', '/api/leases', {
      cookie: adminCookie,
      body: { propertyId: p2.json.id, tenantId: tenant2.json.id, start: '2026-01-01', end: nextYear, rent: 350000, deposit: 350000, advance: 350000, dueDay: 5 }
    })
    assert.equal(l2.status, 201)

    // Bail futur de renouvellement autorisé sur un bien déjà loué sur la période courante
    const futureLease = await callApp(app, 'POST', '/api/leases', {
      cookie: adminCookie,
      body: { propertyId: p2.json.id, tenantId: tenant1.json.id, start: '2028-01-01', end: '2028-12-31', rent: 380000, deposit: 380000, advance: 380000, dueDay: 5 }
    })
    assert.equal(futureLease.status, 201)

    // Modification d'un bien d'un propriétaire possédant plusieurs baux actifs autorisée
    const updProp = await callApp(app, 'PUT', '/api/properties/' + p1.json.id, {
      cookie: adminCookie,
      body: { ...p1.json, address: 'Cocody Riviera' }
    })
    assert.equal(updProp.status, 200)

    // Suppression sans Content-Type (DELETE sans corps) autorisée
    const delContact = await callApp(app, 'POST', '/api/contacts', {
      cookie: adminCookie,
      body: { name: 'A Supprimer', role: 'Prospect', phone: '+225 01 02 03 04' }
    })
    const delRes = await callApp(app, 'DELETE', '/api/contacts/' + delContact.json.id, { cookie: adminCookie })
    assert.equal(delRes.status, 200)

    // Licence entreprise normalisée avec édition Pro
    const licPut = await callApp(app, 'PUT', '/api/enterprise/license', {
      cookie: adminCookie,
      body: { edition: 'Pro', holder: 'Agence Plateau' }
    })
    assert.equal(licPut.status, 200)
    assert.equal(licPut.json.license.organization, 'Agence Plateau')
    assert.equal(licPut.json.license.maxUsers, 5)
    assert.equal(licPut.json.license.maxProperties, 250)

    // Leads publics lisibles par Super Admin
    await callApp(app, 'POST', '/api/contact', {
      body: { name: 'Lead Test', email: 'lead@example.ci', message: 'Besoin d’une démo commerciale.' }
    })
    const leads = await callApp(app, 'GET', '/api/admin/leads', { cookie: adminCookie })
    assert.equal(leads.status, 200)
    assert.ok(leads.json.leads.some(l => l.email === 'lead@example.ci'))
  } finally {
    app.close()
  }

  // Vérification intégrité macAddress & blocage svg+xml dans licensing.mjs
  const secret = 'test-hmac-secret-logis-pro-2026'
  const signedMac = signLicensePayload({ edition: 'Pro', organization: 'Org', macAddress: 'AA:BB:CC:DD:EE:FF' }, secret)
  assert.equal(verifyLicenseKey(signedMac, secret).status, 'active')
  assert.equal(verifyLicenseKey({ ...signedMac, macAddress: '11:22:33:44:55:66' }, secret).status, 'invalid')

  const cleanedCfg = sanitizeEnterpriseConfig({
    branding: { logoDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }
  })
  assert.equal(cleanedCfg.branding.logoDataUrl, '')

  // Vérification BalanceSheet ('11...' en immobilisations) et validateDate ('2026-02-30' invalide)
  assert.equal(validateDate('2026-02-30').valid, false)
  const bal = FinancialStatements.generateBalanceSheet({
    getClosingBalances: () => ({
      '111000': { balance: 100000 },
      '101000': { balance: 50000 },
      '201000': { balance: 150000 }
    })
  })
  assert.equal(bal.assets.fixed, 100000)
  assert.equal(bal.assets.current, 50000)

  // Mode cloud=true utilise journal_mode=DELETE sans fichiers -wal/-shm résiduels
  const tmpCloud = mkdtempSync(join(tmpdir(), 'logis-cloud-'))
  const cloudDbPath = join(tmpCloud, 'agency.sqlite')
  try {
    const cloudApp = await application(cloudDbPath, true)
    cloudApp.close()
    assert.equal(existsSync(cloudDbPath + '-wal'), false)
    assert.equal(existsSync(cloudDbPath + '-shm'), false)
  } finally {
    rmSync(tmpCloud, { recursive: true, force: true })
  }

  // Vérification complète du handler Vercel serverless (api/index.mjs) avec mock Vercel Blob chiffré
  const prevEnv = {
    NODE_ENV: process.env.NODE_ENV,
    VAULT_KEY: process.env.VAULT_KEY,
    MFA_KEY: process.env.MFA_KEY,
    BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN
  }
  try {
    process.env.NODE_ENV = 'production'
    process.env.VAULT_KEY = '0123456789abcdef'.repeat(4)
    process.env.MFA_KEY = 'fedcba9876543210'.repeat(4)
    process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_test_token'

    let blobData = null
    let blobEtag = '"etag-1"'
    const mockStorage = {
      async head() { return blobData ? { etag: blobEtag } : null },
      async get() {
        if (!blobData) return null
        return { blob: { etag: blobEtag }, stream: new Response(blobData).body }
      },
      async put(_path, buf) {
        blobData = Buffer.from(buf)
        blobEtag = '"etag-' + Math.random().toString(16).slice(2) + '"'
      }
    }

    const callVercel = async (method, url, { body, cookie = '' } = {}) => {
      const headers = new Map()
      let raw = ''
      const res = {
        statusCode: 200,
        setHeader(k, v) { headers.set(k.toLowerCase(), v) },
        end(v = '') { raw = Buffer.isBuffer(v) ? v.toString('utf8') : String(v) }
      }
      await vercelDispatch(makeReq(method, url, { body, cookie }), res, mockStorage)
      return { status: res.statusCode, headers, json: raw ? JSON.parse(raw) : null }
    }

    const meEmpty = await callVercel('GET', '/api/auth/me')
    assert.equal(meEmpty.status, 200)
    assert.equal(meEmpty.json.user, null)

    const vLogin = await callVercel('POST', '/api/auth/login', {
      body: { login: 'admin', code: 'IMMO-DEMO-2026', password: 'ImmoVia!2026' }
    })
    assert.equal(vLogin.status, 200)
    assert.ok(blobData && blobData.length > 32)
    const vCookie = extractCookie(vLogin.headers)

    const vScannerCfg = await callVercel('GET', '/api/index?route=/scanner/config/', { cookie: vCookie })
    assert.equal(vScannerCfg.status, 200)
    assert.equal(vScannerCfg.json.enabled, true)

    const vSess = await callVercel('POST', '/api/index?route=scanner/sessions', {
      cookie: vCookie,
      body: { category: 'id_card', target: 'wizard' }
    })
    assert.equal(vSess.status, 201)
    assert.ok(vSess.json.pin)
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
})

test('Encaissement de loyer génère un reçu durable et rejoue sans doublon', async () => {
  const app = await application(':memory:')
  try {
    const login = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'admin', code: 'IMMO-DEMO-2026', password: 'ImmoVia!2026' }
    })
    assert.equal(login.status, 200)
    const cookie = extractCookie(login.headers)
    const state = await callApp(app, 'GET', '/api/state?photos=0', { cookie })
    assert.equal(state.status, 200)

    const today = new Date().toISOString().slice(0, 10)
    const month = today.slice(0, 7)
    const lease = state.json.leases.find(item => {
      const alreadyPaid = state.json.payments
        .filter(payment => payment.leaseId === item.id && payment.month === month)
        .reduce((sum, payment) => sum + payment.amount, 0)
      return item.start.slice(0, 7) <= month && item.end.slice(0, 7) >= month && alreadyPaid < item.rent
    })
    assert.ok(lease, 'Doit exister un bail avec un solde à encaisser')
    const alreadyPaid = state.json.payments
      .filter(payment => payment.leaseId === lease.id && payment.month === month)
      .reduce((sum, payment) => sum + payment.amount, 0)
    const key = 'rent-receipt-idempotency-test'
    const body = {
      leaseId: lease.id,
      month,
      amount: lease.rent - alreadyPaid,
      date: today,
      method: 'Espèces',
      agent: 'Agent test'
    }

    const payment = await callApp(app, 'POST', '/api/payments', {
      cookie,
      body,
      headers: { 'idempotency-key': key }
    })
    assert.equal(payment.status, 201)
    assert.match(payment.json.receipt, /^RL-\d{4}-\d{6}$/)
    assert.equal(payment.json.snapshot.balance, 0)

    const replay = await callApp(app, 'POST', '/api/payments', {
      cookie,
      body,
      headers: { 'idempotency-key': key }
    })
    assert.equal(replay.status, 200)
    assert.equal(replay.json.id, payment.json.id)
    assert.equal(replay.json.receipt, payment.json.receipt)

    const refreshed = await callApp(app, 'GET', '/api/state?photos=0', { cookie })
    assert.equal(refreshed.json.payments.filter(item => item.id === payment.json.id).length, 1)
  } finally {
    app.close()
  }
})

test('Les clés idempotentes protègent aussi les opérations hors ligne après restauration', async () => {
  const app = await application(':memory:')
  try {
    const login = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'admin', code: 'IMMO-DEMO-2026', password: 'ImmoVia!2026' }
    })
    const cookie = extractCookie(login.headers)
    const key = 'offline-contact-idempotency-test'
    const body = { name: 'Contact hors ligne', role: 'Prospect', phone: '+225 07 00 00 00 01' }

    const first = await callApp(app, 'POST', '/api/contacts', {
      cookie,
      body,
      headers: { 'idempotency-key': key }
    })
    assert.equal(first.status, 201)

    const replay = await callApp(app, 'POST', '/api/contacts', {
      cookie,
      body,
      headers: { 'idempotency-key': key }
    })
    assert.equal(replay.status, 200)
    assert.equal(replay.json.id, first.json.id)

    const conflict = await callApp(app, 'POST', '/api/contacts', {
      cookie,
      body: { ...body, name: 'Autre contact' },
      headers: { 'idempotency-key': key }
    })
    assert.equal(conflict.status, 409)

    const backup = await callApp(app, 'GET', '/api/backup/export', { cookie })
    assert.ok(backup.json.data.idempotencyKeys.some(entry => entry.token === key && entry.recordId === String(first.json.id)))
    const restored = await callApp(app, 'POST', '/api/backup/restore', {
      cookie,
      body: { snapshot: backup.json, mode: 'replace' }
    })
    assert.equal(restored.status, 200)

    const replayAfterRestore = await callApp(app, 'POST', '/api/contacts', {
      cookie,
      body,
      headers: { 'idempotency-key': key }
    })
    assert.equal(replayAfterRestore.status, 200)
    assert.equal(replayAfterRestore.json.id, first.json.id)

    const nextContact = await callApp(app, 'POST', '/api/contacts', {
      cookie,
      body: { name: 'Contact suivant', role: 'Prospect', phone: '+225 07 00 00 00 02' },
      headers: { 'idempotency-key': `${key}-next` }
    })
    assert.equal(nextContact.status, 201)
    assert.equal(nextContact.json.id, Number(first.json.id) + 1)
  } finally {
    app.close()
  }
})

test('La route de sauvegarde planifiée exige le secret Cron', async () => {
  const previousSecret = process.env.CRON_SECRET
  const previousBlobToken = process.env.BLOB_READ_WRITE_TOKEN
  const previousVaultKey = process.env.VAULT_KEY
  process.env.CRON_SECRET = 'f'.repeat(64)
  delete process.env.BLOB_READ_WRITE_TOKEN
  process.env.VAULT_KEY = 'a'.repeat(64)
  const app = await application(':memory:')
  try {
    const denied = await callApp(app, 'GET', '/api/cron/backup', {
      headers: { authorization: 'Bearer mauvais-secret' }
    })
    assert.equal(denied.status, 403)

    const acceptedCredential = await callApp(app, 'GET', '/api/cron/backup', {
      headers: { authorization: 'Bearer ' + process.env.CRON_SECRET }
    })
    assert.equal(acceptedCredential.status, 503)
    assert.match(acceptedCredential.json.error, /BLOB_READ_WRITE_TOKEN|stockage cloud/i)
  } finally {
    app.close()
    if (previousSecret === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = previousSecret
    if (previousBlobToken === undefined) delete process.env.BLOB_READ_WRITE_TOKEN
    else process.env.BLOB_READ_WRITE_TOKEN = previousBlobToken
    if (previousVaultKey === undefined) delete process.env.VAULT_KEY
    else process.env.VAULT_KEY = previousVaultKey
  }
})
