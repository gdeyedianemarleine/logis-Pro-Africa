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
    assert.equal(plans.json.plans.Annuel.amount, 200000)
    assert.equal(plans.json.plans.Annuel.period, "yearly")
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
      body: { date: today, category: 'Entretien & Réparations', imputer: 'Propriétaire', amount: 25000, method: 'Virement', reference: 'FAC-2026-001', vendor: 'Artisan Ivoire', propertyId: firstProp.id }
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

    const unavailable = await callApp(app, 'POST', '/api/signup', {
      body: { agenceName: 'Cocody Immo', responsable: 'Jean Kouadio', email: 'contact@cocodyimmo.ci', telephone: '+225 07 00 11 22', ville: 'Abidjan', plan: 'annuel', paymentMethod: 'mobile-money', cgu: true, confidentialite: true }
    })
    assert.equal(unavailable.status, 422)
    const signupOk = await callApp(app, 'POST', '/api/signup', {
      body: { agenceName: 'Cocody Immo', responsable: 'Jean Kouadio', email: 'contact@cocodyimmo.ci', telephone: '+225 07 00 11 22', ville: 'Abidjan', plan: 'annuel', paymentMethod: 'virement', cgu: true, confidentialite: true }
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
    assert.ok(!vSess.json.pin && vSess.json.qrText.endsWith('#token='+vSess.json.token))
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
})

test('EX468 EX469 EX470 EX472 EX474 · Encaissement de loyer génère un reçu durable et rejoue sans doublon', async () => {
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
    const qr=payment.json.verificationToken
    assert.match(qr,/^1[.][a-f0-9]{64}$/)
    assert.equal(replay.json.verificationToken,qr)
    const verify=await callApp(app,'GET','/api/verify-receipt/'+qr)
    assert.equal(verify.raw,'Référence '+payment.json.receipt+' confirmée')
    const stock=await callApp(app,'GET','/api/stock-at?date='+today,{cookie})
    assert.equal(stock.status,200,stock.raw)
    assert.equal(stock.json.rows.length,state.json.lots.length)
    const grant={access:'Locataire',contact:lease.tenantId,source:lease.id,hours:1}
    const shared=await callApp(app,'POST','/api/client-links',{cookie,body:grant})
    assert.equal(shared.status,201,shared.raw)
    const {token,code,id}=shared.json
    const consult=(token,code)=>callApp(app,'POST','/api/shared-report',{body:{token,code}})
    assert.equal((await consult(token,'x'+code)).status,404)
    assert.equal((await consult(token.replace(/^1/,'2'),code)).status,404)
    const report=await consult(token,code)
    assert.equal(report.status,200,report.raw)
    assert.ok(report.json.lines.some(line=>line[1]===payment.json.receipt))
    assert.doesNotMatch(report.raw,/phone|idNumber|birthDate|snapshot|bank/i)
    assert.equal(report.json.label,'Espace locataire')
    const ownerId=payment.json.snapshot.owner.id
    const ownerGrant={...grant,access:'Bailleur',contact:ownerId}
    const create=body=>callApp(app,'POST','/api/client-links',{cookie,body})
    assert.equal((await create({...grant,contact:ownerId})).status,403)
    assert.equal((await create({...ownerGrant,contact:lease.tenantId})).status,403)
    const landlord=await create(ownerGrant)
    assert.equal(landlord.status,201)
    const summary=await consult(landlord.json.token,landlord.json.code)
    assert.equal(summary.json.label,'Espace propriétaire')
    const receipts=summary.json.lines.slice(0,-1).map(r=>r[1]).sort()
    const allowed=[...state.json.payments,payment.json].filter(p=>p.leaseId===lease.id&&p.snapshot?.owner?.id===ownerId)
    assert.deepEqual(receipts,allowed.map(p=>p.receipt).sort())
    assert.equal(summary.json.lines.at(-1)[1],allowed.reduce((sum,p)=>sum+p.amount,0).toLocaleString('fr-FR')+' FCFA')
    assert.equal(summary.headers.get('cache-control'),'no-store')
    assert.doesNotMatch(summary.raw,/phone|idNumber|birthDate|snapshot|bank|verificationToken/i)
    await callApp(app,'DELETE','/api/client-links/'+id,{cookie})
    assert.equal((await consult(token,code)).status,404)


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

    assert.equal(backup.json.data.stockEvents[0].lot,0)
    const after=await callApp(app,'GET','/api/backup/export',{cookie})
    assert.deepEqual(after.json.data.stockEvents,backup.json.data.stockEvents)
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

test('Foncier · surfaces, réservation nominative, concurrence et vente définitive', async () => {
  const app = await application(':memory:')
  try {
    const login = await callApp(app, 'POST', '/api/auth/login', {
      body: { login:'admin', code:'IMMO-DEMO-2026', password:'ImmoVia!2026' }
    })
    assert.equal(login.status, 200)
    const cookie = extractCookie(login.headers)
    const request = async (method, path, body, expected=200) => {
      const response = await callApp(app, method, '/api/'+path, {cookie, body})
      assert.equal(response.status, expected, method+' '+path+' '+(response.json?.error||''))
      return response.json
    }
    const client=await request('PATCH','contacts/35',{birthName:'Koffi',usageName:'Aya',postalAddress:'BP 10',landmark:'Après le marché'})
    assert.equal(client.landmark,'Après le marché')
    assert.equal(client.birthName,'Koffi')
    const project = await request('POST','developments',
      {name:'Baie',city:'Dabou',area:500.5,ownerId:27},201)
    const parcel = {developmentId:project.id,number:'A-1',usageType:'Commercialisable',area:250.25,status:'Disponible',price:9_000_000}
    const lot = await request('POST','lots',parcel,201)
    const path = 'lots/'+lot.id
    await request('POST','lots',{...parcel,number:' a-1 '},422)
    await request('POST','lots',{...parcel,number:'B',area:250.26},422)
    await request('POST','lots',{...parcel,number:'B'},201)
    await request('PATCH','developments/'+project.id,{area:500},422)
    await request('PATCH',path,{clientId:35},422)
    await request('PATCH',path,{status:'Réservé'},422)
    await request('PATCH',path,{status:'Réservé',clientId:35},409)
    await request('POST','mandates',{ownerId:27,start:'2020-01-01',end:'2099-12-31',commission:5,landRight:'Réservation et vente'},201)
    const projectPath='developments/'+project.id
    await request('PATCH',projectPath,{roadArea:0.01},422)
    await request('PATCH',projectPath,{planVersion:'V1',regime:'Urbain',sourceRef:'TF-007',visa:'VISA-1'})
    const revised=await request('PATCH',projectPath,{planVersion:'V2'})
    assert.equal(revised.visa,undefined)
    await request('PATCH',path,{status:'Réservé',clientId:35},409)
    await request('PATCH',projectPath,{visa:'VISA-2'})
    const reserved = await request('PATCH',path,{status:'Réservé',clientId:35,expectedRevision:lot.revision})
    await request('PATCH',path,{status:'Disponible',clientId:null,expectedRevision:lot.revision},409)
    await request('PATCH',path,{clientId:36},409)
    await request('PATCH',path,{price:1},409)
    await request('DELETE',path,undefined,409)
    await request('PATCH',path,{status:'Disponible',clientId:null,expectedRevision:reserved.revision})
    await request('PATCH',path,{status:'Réservé',clientId:36})
    await request('PATCH',path,{status:'Vendu'},422)
    await request('PATCH',path,{status:'Vendu',reference:'TF-1',price:0},422)
    await request('PATCH',path,{status:'Vendu',reference:'TF-1',clientId:35},409)
    await request('PATCH',projectPath,{planVersion:'V3',visa:'VISA-3'})
    await request('PATCH',path,{status:'Vendu',reference:'TF-1'},409)
    await request('PATCH',path,{status:'Disponible',clientId:null})
    await request('PATCH',path,{freeze:'Litige'})
    await request('PATCH',path,{status:'Réservé',clientId:35},409)
    await request('PATCH',path,{freeze:null,status:'Vendu',clientId:35,reference:'TF-1'},409)
    await request('PATCH',path,{freeze:null})
    await request('PATCH',path,{status:'Réservé',clientId:36})
    const sold = await request('PATCH',path,{status:'Vendu',reference:'TF-1'})
    assert.equal(sold.clientId,36)
    await request('PUT',path,{...parcel,clientId:35,status:'Vendu',reference:'TF-2'},409)
    await request('PATCH',path,{status:'Disponible',clientId:null},409)
    await request('DELETE',path,undefined,409)
    assert.deepEqual(await request('GET',path),sold)
    const extra=await request('POST','developments',{name:'Rive',city:'Dabou',area:1000,ownerId:27},201)
    const zone={...parcel,developmentId:extra.id,blockCode:'A',number:'12 bis',idufci:'CI-001',cadastralRef:'00012'}
    const first=await request('POST','lots',zone,201)
    assert.equal(first.cadastralRef,'00012')
    await request('POST','lots',{...zone,blockCode:'B',idufci:'ci-001'},409)
    await request('POST','lots',{...zone,blockCode:'B',idufci:'CI-002'},201)
    await request('POST','lots',{...zone,number:'12 ter',idufci:null,usageType:'Espace vert'},422)
    await request('POST','lots',{...zone,number:'12 ter',idufci:null,usageType:'Espace vert',price:0},201)
  } finally { app.close() }
})

test('Un versement partiel puis le solde donnent deux pièces définitives et des écritures équilibrées', async () => {
  const app = await application(':memory:')
  try {
    const login = await callApp(app, 'POST', '/api/auth/login', {
      body: { login: 'admin', code: 'IMMO-DEMO-2026', password: 'ImmoVia!2026' }
    })
    const cookie = extractCookie(login.headers)
    const create = async (kind, body) => {
      const result = await callApp(app, 'POST', '/api/' + kind, { cookie, body })
      assert.equal(result.status, 201, kind + ' : ' + result.json?.error)
      return result.json.id
    }
    const date = new Date().toISOString().slice(0, 10)
    const month = date.slice(0, 7)
    const dates = {start: month + '-01', end: (Number(date.slice(0,4))+1) + '-12-31'}
    const ownerId = await create('contacts', {name:'Bailleur', role:'Propriétaire', phone:'0123456789'})
    const tenantId = await create('contacts', {name:'Preneur', role:'Locataire', phone:'0123456788', idFrontImage:'data:image/png;base64,AAAA'})
    const propertyId = await create('properties', {name:'Villa', type:'Villa', address:'Cocody', city:'Abidjan', rooms:3, rent:100000, ownerId})
    const leaseId = await create('leases', {...dates, propertyId, tenantId, rent:100000, deposit:0, advance:0, dueDay:5})
    const mandateId = await create('mandates', {...dates, ownerId, scope:'owner_all', commission:7.5})
    const pay = (key, fields={}) => callApp(app, 'POST', '/api/payments', {
      cookie, headers:{'idempotency-key':key},
      body:{leaseId, month, date, method:'Virement', reference:'W123', amount:40000, ...fields}
    })
    const [a,b] = await Promise.all([pay('partial'), pay('partial')])
    assert.deepEqual([a.status,b.status].sort(), [200,201])
    assert.deepEqual(a.json,b.json)
    const first = a.json
    assert.equal(first.snapshot.balance,60000)
    assert.equal(first.snapshot.mandate.id,mandateId)
    assert.equal(first.snapshot.tenant.idFrontImage,undefined)
    assert.equal((await pay('partial',{amount:50000})).status,409)
    assert.equal((await pay('duplicate',{reference:' w 123 '})).status,409)
    assert.equal((await pay('final',{reference:'W456',amount:60001})).status,409)
    const final = await pay('final',{reference:'W456',amount:60000})
    assert.equal(final.status,201)
    assert.equal(final.json.id,first.id+1)
    assert.notEqual(final.json.receipt,first.receipt)
    assert.equal(final.json.snapshot.balance,0)
    assert.deepEqual((await pay('partial')).json,first)
    assert.equal((await callApp(app,'DELETE','/api/payments/'+first.id,{cookie})).status,405)
    const report = await callApp(app,'GET','/api/accounting?from='+date+'&to='+date,{cookie})
    assert.equal(report.status,200)
    for (const payment of [first,final.json]) {
      const entries = report.json.entries.filter(e=>e.piece===payment.receipt)
      assert.equal(entries.reduce((s,e)=>s+e.debit,0),payment.amount)
      assert.equal(entries.reduce((s,e)=>s+e.credit,0),payment.amount)
      assert.equal(entries.find(e=>e.account==='706100').credit,payment.amount*0.075)
    }
  } finally {
    app.close()
  }
})

test('Mobile Money suspendu sans perdre les reçus historiques ni effectuer de requête Paystack', async t => {
  const app = await application(':memory:')
  try {
    const login = await callApp(app,'POST','/api/auth/login',{
      body:{login:'admin', code:'IMMO-DEMO-2026', password:'ImmoVia!2026'}
    })
    const cookie = extractCookie(login.headers)
    const {json:state} = await callApp(app,'GET','/api/state',{cookie})
    const date = new Date().toISOString().slice(0,10)
    const month = date.slice(0,7)
    const lease = state.leases.find(l=>l.start.slice(0,7)<=month && l.end.slice(0,7)>=month &&
      !state.payments.some(p=>p.leaseId===l.id && p.month===month))
    assert.ok(lease)
    const verify = t.mock.method(globalThis,'fetch',async()=>{throw Error('Indisponible')})
    const suspended=['Wave','Orange Money','MTN Money','Moov Money',' Paystack ']
    for (const method of suspended) {
      const post = (kind,data)=>callApp(app,'POST','/api/'+kind,{
        cookie, body:{date,amount:100,method,reference:'rent-1',...data}
      })
      assert.equal((await post('payments',{leaseId:lease.id,month})).status,422)
      assert.equal((await post('expenses',{category:'Assurance',imputer:'Agence',vendor:'Test'})).status,422)
      assert.equal((await post('deposits',{leaseId:lease.id})).status,422)
    }
    assert.equal(verify.mock.callCount(),0)
    const history = await callApp(app,'GET','/api/payments',{cookie})
    assert.deepEqual(history.json,state.payments)
    const legacy = state.payments.find(p=>p.method==='Wave')
    assert.ok(legacy)
    const match = await callApp(app,'POST','/api/reconciliations',{
      cookie,body:{date,paymentId:legacy.id,amount:legacy.amount,reference:'bank-1'}
    })
    assert.equal(match.status,201)
    const transfer = method=>callApp(app,'POST','/api/payouts',{
      cookie,body:{date,paymentId:legacy.id,amount:100,reference:'bank-2',method}
    })
    for(const method of suspended)assert.equal((await transfer(method)).status,422)
    assert.equal((await transfer('Virement')).status,201)
  } finally {
    app.close()
  }
})

test('Arriérés FIFO : une transaction pour deux mois, sans doublon après coupure', async () => {
  const app=await application(':memory:')
  try {
    const login=await callApp(app,'POST','/api/auth/login',{
      body:{login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'}
    })
    const cookie=extractCookie(login.headers)
    const state=async()=>(await callApp(app,'GET','/api/state',{cookie})).json
    const initial=await state()
    const date=new Date().toISOString().slice(0,10)
    const lease=initial.leases.find(l=>l.id===16)
    const allocations=[]
    for(let d=new Date(lease.start);d.toISOString().slice(0,7)<date.slice(0,7);d.setUTCMonth(d.getUTCMonth()+1)){
      const month=d.toISOString().slice(0,7)
      if(!initial.payments.some(p=>p.month===month&&p.leaseId===lease.id))allocations.push({month,applied:lease.rent})
    }
    assert.ok(allocations.length>=2)
    allocations.length=2
    allocations[1].applied=100
    const payload={leaseId:lease.id,date,method:'Virement',reference:'M-123',amount:lease.rent+100,allocations}
    const post=patch=>callApp(app,'POST','/api/payments/fifo',{
      cookie,headers:{'idempotency-key':'fifo-test'},body:{...payload,...patch}
    })
    for(const method of ['Wave','Orange Money','MTN Money','Moov Money','Paystack'])
      assert.equal((await post({method})).status,422)
    assert.equal((await post({amount:lease.rent+200})).status,409)
    assert.equal((await state()).payments.length,initial.payments.length)
    const result=await post()
    assert.equal(result.status,201,result.json.error)
    assert.deepEqual(result.json.payments.map(p=>p.snapshot.balance),[0,lease.rent-100])
    assert.deepEqual((await post()).json,result.json)
    assert.equal((await post({reference:'other'})).status,409)
    assert.equal((await state()).payments.length,initial.payments.length+2)
  }finally{app.close()}
})

test('Patrimoine · séries louables séparément, mandat global et contrats historiques', async () => {
  const app=await application(':memory:')
  try {
    const login=await callApp(app,'POST','/api/auth/login',{body:{login:'agence',password:'EssaiAgence!2026'}})
    assert.equal(login.status,200)
    const cookie=extractCookie(login.headers)
    const api=async (kind,body,status=201,key,method='POST')=>{
      const result=await callApp(app,method,'/api/'+kind,{cookie,body,headers:key?{'idempotency-key':key}:{}})
      assert.equal(result.status,status,kind+' '+(result.json?.error||''))
      return result.json
    }
    const get=kind=>api(kind,undefined,200,null,'GET')
    const legacy=(await get('mandates'))[0]
    const old=await api('mandates/'+legacy.id,{notes:'Avenant'},200,null,'PATCH')
    assert.equal(old.propertyId,legacy.propertyId)
    assert.equal(old.scope,'property')
    const contact=(name,role='Locataire')=>api('contacts',{name,phone:'0700000000',role})
    const ownerId=(await contact('Awa','Propriétaire')).id
    const date=new Date().toISOString().slice(0,10)
    const dates={start:date.slice(0,7)+'-01',end:(Number(date.slice(0,4))+1)+'-12-31'}
    const mandate=await api('mandates',{...dates,ownerId,commission:8})
    const property={name:'Résidence',city:'Dabou',address:'Rue 1',rooms:2,ownerId,rent:80000,type:'Chambre salon',unitCount:2,splitUnits:true}
    const first=await api('properties',property,201,'serie')
    assert.equal((await api('properties',property,200,'serie')).id,first.id)
    await api('properties',{...property,unitCount:3},409,'serie')
    await api('properties',{...property,unitCount:501},422)
    await api('properties',property,409)
    const units=(await get('properties')).filter(p=>p.ownerId===ownerId)
    assert.equal(units.length,2)
    assert.notEqual(units[0].name,units[1].name)
    await api('mandates',{...dates,propertyId:first.id,commission:3},422)
    for(const p of units){
      assert.equal(p.unitCount,1)
      const tenantId=(await contact('Locataire '+p.id)).id
      const lease={...dates,tenantId,propertyId:p.id,rent:p.rent,deposit:0,advance:0,dueDay:5}
      await api('leases',{...lease,deposit:p.rent*3},422)
      const leaseId=(await api('leases',lease)).id
      const paid=await api('payments',{leaseId,date,month:date.slice(0,7),amount:p.rent,method:'Espèces'},201,'receipt-'+p.id)
      assert.equal(paid.snapshot.mandate.id,mandate.id)
      assert.equal(paid.snapshot.property.id,p.id)
    }
    const grouped=await api('properties',{...property,splitUnits:false,type:'Studio'})
    await api('properties/'+grouped.id,{splitUnits:true},200,null,'PATCH')
    await api('properties/'+grouped.id,{splitUnits:true},409,null,'PATCH')
    assert.equal((await get('properties')).filter(p=>p.ownerId===ownerId).length,4)
  } finally {app.close()}
})

test('Abonnement annuel : validation admin, proforma immuable et renouvellement à la date anniversaire', async () => {
  const app = await application(':memory:')
  try {
    const login = async body => extractCookie((await callApp(app, 'POST', '/api/auth/login', { body })).headers)
    const admin = await login({login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})
    const cookie = await login({login:'agence',password:'EssaiAgence!2026'})
    const clientDoc = async () => (await callApp(app, 'GET', '/api/subscription/receipt', { cookie })).json
    const path = '/api/admin/subscriptions/1'
    const {subscription,proforma} = await clientDoc()
    assert.equal(proforma, null)
    const legal = {companyName:'Société exemple',ncc:'TEST-01',rccm:'TEST-02'}
    const profile = await callApp(app, 'PUT', '/api/enterprise/config', { cookie, body:{legal} })
    assert.equal(profile.status, 200)
    const annual = {plan:'Annuel',status:'Actif',amount:200000,revision:subscription.revision,signatory:'TEST UNIQUEMENT'}
    const validate = (body, actor=admin) => callApp(app, 'PUT', path, {cookie:actor,body})
    assert.equal((await validate(annual,cookie)).status,403)
    assert.equal((await validate({...annual,amount:1})).status,422)
    const saved = await validate({...annual,client:{name:'Ne pas utiliser'},renewal:'1999-01-01'})
    assert.equal(saved.status,200)
    const doc = saved.json.proforma
    assert.equal(doc.amount,200000)
    assert.equal(doc.currency,'XOF')
    assert.equal(doc.client.name,legal.companyName)
    assert.equal(doc.client.ncc,legal.ncc)
    assert.equal(doc.client.rccm,legal.rccm)
    assert.equal(doc.start,doc.issuedAt.slice(0,10))
    assert.equal(Number(doc.renewal.slice(0,4)),Number(doc.start.slice(0,4))+1)
    assert.equal((await validate(annual)).status,409)
    await callApp(app, 'PUT', '/api/enterprise/config', {cookie,body:{legal:{companyName:'Nouveau nom'}}})
    assert.deepEqual((await clientDoc()).proforma,doc)
    assert.equal((await clientDoc()).receipt,null)
    const renewal = await validate({...annual,revision:saved.json.revision})
    assert.equal(renewal.json.proforma.start,doc.renewal)
    assert.notEqual(renewal.json.proforma.reference,doc.reference)
    assert.equal(renewal.json.proforma.client.name,'Nouveau nom')
  } finally { app.close() }
})

test('Les modèles de documents sont persistants, modifiables par les responsables et isolés par agence', async () => {
  const dir = mkdtempSync(join(tmpdir(),'logis-documents-'))
  const path = join(dir,'agency.sqlite')
  let app = await application(path)
  async function login(body) {
    const result = await callApp(app, 'POST', '/api/auth/login', { body })
    assert.equal(result.status, 200)
    return extractCookie(result.headers)
  }
  async function saveModel(cookie, documentTemplates) {
    return callApp(app, 'PUT', '/api/enterprise/config', { cookie, body: { documentTemplates } })
  }
  try {
    const admin = await login({ login:'admin', code:'IMMO-DEMO-2026', password:'ImmoVia!2026' })
    const first = await login({ login:'agence', code:'AGENCE-DEMO-2026', password:'EssaiAgence!2026' })
    async function addUser(role, loginId) {
      const body = { agencyId:2, login:loginId, name:'Équipe test', role, password:'DocumentSecure!2026' }
      const created = await callApp(app,'POST','/api/admin/users',{cookie:admin,body})
      assert.equal(created.status,200)
      return login({login:loginId,code:created.json.code,password:body.password})
    }
    const second = await addUser('manager','resp.docs')
    const agent = await addUser('agent','agent.docs')
    assert.equal((await saveModel(agent,{leaseTitle:'Interdit'})).status,403)
    assert.equal((await saveModel(first,{leaseTitle:'Bail A',showLogo:false})).status,200)
    assert.equal((await saveModel(first,{depositTitle:'Caution A',receiptAccentColor:'red;'})).status,200)
    assert.equal((await saveModel(second,{leaseTitle:'Bail B',advanceHeader:'En-tête B'})).status,200)
    app.close()
    app = await application(path)
    const a = (await callApp(app,'GET','/api/state?photos=0',{cookie:first})).json.documentSettings
    const b = (await callApp(app,'GET','/api/state?photos=0',{cookie:agent})).json.documentSettings
    assert.equal(a.agencyId,1)
    assert.equal(b.agencyId,2)
    assert.equal(a.documentTemplates.leaseTitle,'Bail A')
    assert.equal(a.documentTemplates.showLogo,false)
    assert.equal(a.documentTemplates.depositTitle,'Caution A')
    assert.equal(a.documentTemplates.receiptAccentColor,'#064E3B')
    assert.equal(a.documentTemplates.advanceHeader,'')
    assert.equal(b.documentTemplates.leaseTitle,'Bail B')
    assert.equal(b.documentTemplates.advanceHeader,'En-tête B')
    assert.notEqual(b.documentTemplates.depositTitle,'Caution A')
  } finally {
    app.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('Pièces scannées · identité structurée, conservation, anonymisation et galerie de biens', async () => {
  const app=await application(':memory:')
  try {
    const session=await callApp(app,'POST','/api/auth/login',{body:{login:'agence',password:'EssaiAgence!2026'}})
    assert.equal(session.status,200)
    const cookie=extractCookie(session.headers)
    async function request(method,path,body,status=200){
      const result=await callApp(app,method,'/api/'+path,{cookie,body})
      assert.equal(result.status,status,method+' '+path+' '+(result.json?.error||''))
      return result.json
    }
    const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    const identity={name:'Aya Konan',firstName:'Aya',lastName:'Konan',birthDate:'1993-02-06',birthPlace:'Bouaké',nationality:'Ivoirienne',idType:'CNI',idNumber:'CI2345',idFrontImage:image,idBackImage:image}
    const contact=await request('POST','contacts',{...identity,role:'Locataire',phone:'0751234567'},201)
    const changed=await request('PATCH','contacts/'+contact.id,{email:'aya@example.com'})
    for(const [key,value] of Object.entries(identity))assert.equal(changed[key],value)
    await request('PATCH','contacts/'+contact.id,{birthDate:'1997-02-31'},422)
    await request('POST','rgpd/anonymize/'+contact.id,{})
    const anonymous=await request('GET','contacts/'+contact.id)
    for(const key of Object.keys(identity))assert.notEqual(anonymous[key],identity[key])
    const attachments=[{category:'photo',image},{category:'document',image}]
    const p=await request('POST','properties',{ownerId:27,name:'Galerie',rent:30000,address:'Rue du centre',city:'Bouaké',rooms:1,type:'Studio',attachments},201)
    const slim=(await request('GET','state?photos=0')).properties.find(x=>x.id===p.id)
    assert.equal(slim.attachmentCount,2)
    assert.equal(slim.attachments,undefined)
    await request('PATCH','properties/'+p.id,{rent:40000})
    assert.deepEqual((await request('GET','properties/'+p.id)).attachments,attachments)
    await request('PATCH','properties/'+p.id,{attachments:[{category:'id_card',image}],attachmentRevision:p.attachmentRevision},422)
    await request('PATCH','properties/'+p.id,{attachments:[],attachmentRevision:p.attachmentRevision})
    await request('PATCH','properties/'+p.id,{attachments,attachmentRevision:p.attachmentRevision},409)
  } finally { app.close() }
})

test('EX010 • Restrictions individuelles du compte, révocation de session et conservation des justificatifs', async () => {
  const app=await application(':memory:')
  try {
    const login=async body=>{
      const result=await callApp(app,'POST','/api/auth/login',{body})
      assert.equal(result.status,200)
      return extractCookie(result.headers)
    }
    const admin=await login({login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
    const request=(cookie,method,path,body)=>callApp(app,method,'/api/'+path,{cookie,body})
    const overview=async()=>(await request(admin,'GET','admin/overview')).json
    const before=await overview()
    const manager=before.users.find(u=>u.login==='agence')
    const path='admin/users/'+manager.id
    const restrictions=['payments','expenses','payouts','lots','delete','scanner','exports']
    const managerLogin=()=>login({login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})
    const initial=await managerLogin()
    const pairing=await request(initial,'POST','scanner/sessions',{category:'id_card'})
    assert.equal(pairing.status,201)
    const image='data:image/png;base64,AAAA'
    const contact=await request(admin,'POST','contacts',{name:'Test pièces',role:'Prospect',phone:'0123456789',idFrontImage:image})
    assert.equal(contact.status,201)
    const contactPath='contacts/'+contact.json.id
    assert.equal((await request(initial,'GET',contactPath)).json.idFrontImage,image)
    assert.equal((await request(initial,'PUT',path,{restrictions})).status,403)
    assert.equal((await request(admin,'PUT',path,{restrictions:['inconnu']})).status,422)
    assert.equal((await request(admin,'PUT','admin/users/'+before.users.find(u=>u.role==='superadmin').id,{restrictions})).status,409)
    assert.equal((await request(admin,'PUT',path,{restrictions})).status,200)
    assert.equal((await request(initial,'GET','state')).status,401)
    assert.equal((await request('','GET','scanner/pair/'+pairing.json.token)).status,403)
    const restricted=await managerLogin()
    assert.deepEqual((await request(restricted,'GET','auth/me')).json.user.restrictions,restrictions)
    assert.equal((await request(restricted,'POST','export-check',{})).status,403)
    const audit=(await request(admin,'GET','audit')).json.rows
    assert.ok(audit.some(r=>r.action==='denied'&&r.kind==='contacts'&&r.actor==='agence'))
    const state=(await request(restricted,'GET','state')).json
    assert.ok(state.payments.length)
    assert.equal(state.contacts.find(c=>c.id===contact.json.id).idFrontImage,undefined)
    assert.equal((await request(restricted,'GET',contactPath)).json.idFrontImage,undefined)
    for(const resource of ['payments','payments/fifo','payouts','expenses','lots']) {
      assert.equal((await request(restricted,'POST',resource,{})).status,403,resource)
    }
    for(const resource of ['backup/export','rgpd/export/'+contact.json.id,'rgpd/'+contactPath+'/export','scanner/config']) {
      assert.equal((await request(restricted,'GET',resource)).status,403,resource)
    }
    assert.equal((await request(restricted,'DELETE',contactPath)).status,403)
    assert.equal((await request(restricted,'PATCH',contactPath,{idFrontImage:''})).status,403)
    const edit=await request(restricted,'PATCH',contactPath,{name:'Nouvelle identité'})
    assert.equal(edit.status,200)
    assert.equal(edit.json.idFrontImage,undefined)
    assert.equal((await request(admin,'GET',contactPath)).json.idFrontImage,image)
    assert.equal((await request(admin,'PUT',path,{restrictions:['readOnly']})).status,200)
    const readOnly=await managerLogin()
    assert.equal((await request(readOnly,'PATCH',contactPath,{name:'Interdit'})).status,403)
    assert.equal((await request(readOnly,'GET','accounting')).status,200)
    assert.equal((await request(admin,'PUT',path,{restrictions:[]})).status,200)
    const restored=await managerLogin()
    assert.equal((await request(restored,'DELETE',contactPath)).status,200)
    assert.ok((await overview()).events.some(e=>e.target==='agence'&&e.action.includes('Restrictions du compte')))
  } finally { app.close() }
})

test('EX011 • Contrôles métiers • cycle, double visa, refus des lectures et verrou de révision',async()=>{
  const app=await application(':memory:')
  try{
    const req=async(cookie,method,path,body,status=200)=>{
      const res=await callApp(app,method,'/api/'+path,{cookie,body})
      assert.equal(res.status,status,path+' '+(res.json?.error||''))
      return res.json
    }
    const login=async(login,password,code)=>{
      const result=await callApp(app,'POST','/api/auth/login',{body:{login,password,code}})
      assert.equal(result.status,200)
      return extractCookie(result.headers)
    }
    const admin=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
    const add=async role=>{
      const user={role,agencyId:1,login:'check.'+role,name:'Test '+role,password:'CheckManager!2026'}
      const {code}=await req(admin,'POST','admin/users',user)
      return login(user.login,user.password,code)
    }
    const manager=await add('manager'),agent=await add('agent')
    const financial={bankAccountNumber:'123456789',bankIban:'CI11223344'}
    await req(admin,'PUT','enterprise/config',{financial})
    const masked=await req(agent,'GET','enterprise/config')
    assert.equal(masked.financial.bankIban,'••••3344')
    assert.equal(masked.financial.bankAccountNumber,'••••6789')
    const initial={caseType:'clientProfile',linkedId:1,stage:'draft',details:{}}
    const draft=await req(admin,'POST','caseFiles',initial,201)
    const path='caseFiles/'+draft.id
    await req(agent,'GET',path,null,403)
    await req(agent,'POST','caseFiles',initial,403)
    assert.equal((await req(agent,'GET','state')).caseFiles,undefined)
    await req(admin,'POST','caseFiles',{...initial,linkedId:999999},404)
    await req(admin,'PATCH',path,{stage:'review',expectedRevision:1},422)
    const submit={stage:'review',expectedRevision:1,evidence:'PJ-001',details:{mobile:'0701020304',purpose:'Visite d’achat',identity:'Non demandée'}}
    await req(admin,'PATCH',path,submit)
    await req(admin,'PATCH',path,submit,409)
    const visa={stage:'approved',expectedRevision:2}
    await req(admin,'PATCH',path,visa,403)
    await req(manager,'PATCH',path,{...visa,evidence:'autre'},409)
    const approved=await req(manager,'PATCH',path,visa)
    assert.equal(approved.history.length,3)
    assert.equal(approved.approvedBy,'check.manager')
    await req(manager,'DELETE',path,null,403)
    await req(manager,'PATCH',path,{stage:'archived',expectedRevision:3},422)
    await req(manager,'PATCH',path,{stage:'archived',expectedRevision:3,closure:'Fin de visite, PJ-002'})
    await req(manager,'PATCH',path,{stage:'draft',expectedRevision:4},409)
    const original=await req(admin,'POST','caseFiles',{caseType:'originalLoan',stage:'review',linkedId:1,evidence:'PJ',
      details:{locker:'A-23',holder:'Chef',reference:'DOS-1',out:'2025-01-01',due:'2025-01-02'}},201)
    assert.equal(original.details.locker,'A-23')
    const file='caseFiles/'+original.id
    assert.equal((await req(manager,'GET',file)).details.locker,undefined)
    assert.equal((await req(manager,'PATCH',file,{stage:'approved',expectedRevision:1})).details.locker,undefined)
    assert.equal((await req(admin,'GET',file)).details.locker,'A-23')

  } finally {app.close()}
})

test('Registre • 25 modules, schémas de saisie et enregistrement par agence',async()=>{
  const app=await application(':memory:')
  try{
    const login=await callApp(app,'POST','/api/auth/login',{body:{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'}})
    const cookie=extractCookie(login.headers)
    const snapshot=(await callApp(app,'GET','/api/state',{cookie})).json
    const modules=new Set(), ids=new Set()
    for(const def of globalThis.logisCases){
      assert.ok(!ids.has(def.id),def.id)
      ids.add(def.id)
      modules.add(def.module)
      const record=snapshot[def.link]?.[0]
      assert.ok(record,def.link)
      const details={}
      for(const [key,label,type] of def.fields){
        assert.ok(label && /^[a-zA-Z][a-zA-Z0-9_]*$/.test(key),def.id+' '+key)
        assert.ok(!Object.hasOwn(details,key),def.id+' '+key)
        details[key]=Array.isArray(type)?type[0]:type==='date'?'2026-01-01':type==='text'?'Essai':1
      }
      const ctx={record,state:snapshot,id:null,stage:'review',today:'2026-01-01'}
      const result=caseTools.review(def,details,ctx)
      assert.ok(Array.isArray(result.errors)&&result.metrics,def.id)
      const body={caseType:def.id,linkedId:record.id,details,stage:'draft'}
      const output=await callApp(app,'POST','/api/caseFiles',{cookie,body})
      assert.equal(output.status,201,def.id+' '+output.json?.error)
      assert.deepEqual(output.json.details,details)
    }
    assert.deepEqual([...modules].sort((a,b)=>a-b),Array.from({length:25},(_,i)=>i+1))
    const after=(await callApp(app,'GET','/api/state',{cookie})).json
    assert.equal(after.caseFiles.length,ids.size)
    assert.deepEqual(after.payments,snapshot.payments)
    assert.deepEqual(after.lots,snapshot.lots)
  }finally{app.close()}
})

test('EX242 • import atomique, numéro de ligne et reprise du même fichier',async()=>{
  const app=await application(':memory:')
  try{
    const login=await callApp(app,'POST','/api/auth/login',{body:{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'}})
    const cookie=extractCookie(login.headers)
    const count=async()=>(await callApp(app,'GET','/api/lots',{cookie})).json.length
    const before=await count()
    const lot={developmentId:1,number:'ZZ-01',area:100,price:100000,status:'Disponible'}
    const submit=number=>callApp(app,'POST','/api/lots/import',{cookie,body:{batchId:'test-lots-00000001',rows:[lot,{...lot,number}]}})
    const failed=await submit('ZZ-01')
    assert.equal(failed.status,422)
    assert.match(failed.json.error,/Ligne 3/)
    assert.equal(await count(),before)
    assert.equal((await submit('ZZ-02')).status,201)
    assert.equal((await submit('ZZ-02')).json.replay,true)
    assert.equal((await submit('ZZ-03')).status,409)
    assert.equal(await count(),before+2)
  }finally{app.close()}
})

test('EX001 EX034 EX035 EX107 • contrôle de l’activité, dissociation et révocation de candidature',async()=>{
  const app=await application(':memory:')
  try{
    const req=async(cookie,method,path,body,status=200)=>{
      const res=await callApp(app,method,'/api/'+path,{cookie,body})
      assert.equal(res.status,status,path+' '+(res.json?.error||''))
      return res.json
    }
    const login=async(login,password,code)=>{
      const result=await callApp(app,'POST','/api/auth/login',{body:{login,password,code}})
      assert.equal(result.status,200)
      return extractCookie(result.headers)
    }
    const admin=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
    const add=async role=>{
      const user={role,agencyId:1,login:'check.'+role,name:'Test '+role,password:'CheckManager!2026'}
      const {code}=await req(admin,'POST','admin/users',user)
      return login(user.login,user.password,code)
    }
    const manager=await add('manager'),agent=await add('agent')

    const submit=(caseType,linkedId,details)=>req(admin,'POST','caseFiles',{caseType,linkedId,details,stage:'review',evidence:'PJ-TEST'},201)
    const approve=record=>req(manager,'PATCH','caseFiles/'+record.id,{expectedRevision:1,stage:'approved'})
    const state=()=>req(agent,'GET','state')
    const profile=await submit('branchLicense',1,{unit:'Siège',entity:'Agence CI',activity:'Transaction',license:'TEST',prefix:'AC',source:'Registre',controller:'Direction',checked:'2025-01-01'})
    assert.equal((await state()).transactionOnly,false)
    await approve(profile)
    assert.equal((await state()).transactionOnly,true)
    const before=await state()
    const tenant=before.payments.find(p=>p.snapshot?.tenant?.id).snapshot.tenant
    const secondary=await req(admin,'POST','contacts',{name:tenant.name,phone:'0701000304',role:'Prospect'},201)
    const union=await approve(await submit('identityUnion',tenant.id,{secondary:secondary.id,proof:'Original contrôlé',consent:'Oui'}))
    const close={expectedRevision:2,stage:'archived',closure:'Rectification visée'}
    await req(admin,'PATCH','caseFiles/'+union.id,close,409)
    const split=await submit('identitySplit',tenant.id,{unionId:union.id,reason:'Homonymie confirmée'})
    await req(admin,'PATCH','caseFiles/'+split.id,{expectedRevision:1,stage:'approved'},403)
    await approve(split)
    await req(admin,'PATCH','caseFiles/'+union.id,close)
    const after=await state()
    assert.deepEqual(after.payments,before.payments)
    assert.deepEqual(after.leases,before.leases)
    const journal=globalThis.identityDecisions((await req(admin,'GET','state')).caseFiles)
    assert.equal(journal[0].active,false)
    assert.equal(journal[0].split.id,split.id)
    const property=before.properties[0].id
    const applicationFile=await approve(await submit('tenantApplication',property,{candidate:secondary.id,company:'Non',wanted:'2035-05-01',decision:'En étude',reason:'Confidentiel'}))
    const body={access:'Candidature',source:applicationFile.id,contact:secondary.id,hours:1}
    await req(agent,'POST','client-links',body,403)
    await req(admin,'POST','client-links',{...body,contact:tenant.id},403)
    const {token,code}=await req(admin,'POST','client-links',body,201)
    const report=await req('','POST','shared-report',{token,code})
    assert.deepEqual(Object.keys(report).sort(),['expires','label','lines'])
    assert.deepEqual(report.lines.map(r=>r[0]),['Entrée souhaitée','Type de bail','Occupation'])
    assert.ok(!JSON.stringify(report).includes(tenant.name))
    assert.doesNotMatch(JSON.stringify(report),/Confidentiel|0701000304|dossier n°/)
    await approve(await submit('tenantWithdrawal',property,{file:applicationFile.id,withdrawn:'2025-04-01',reason:'Désistement écrit'}))
    await req('','POST','shared-report',{token,code},404)
    await req(admin,'POST','client-links',body,403)
  }finally{app.close()}
})

test('EX136 EX285 EX469 EX471 · travaux, accès privé expiré, stock retiré et progression financière de l’acquéreur',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2028-07-31T23:59:59.999Z')})
  const app=await application(':memory:')
  try{
    const req=async(cookie,method,path,body,status=200)=>{
      const res=await callApp(app,method,'/api/'+path,{cookie,body})
      assert.equal(res.status,status,path+' '+(res.json?.error||''))
      return res.json
    }
    const login=async(login,password,code)=>{
      const result=await callApp(app,'POST','/api/auth/login',{body:{login,password,code}})
      assert.equal(result.status,200)
      return extractCookie(result.headers)
    }
    const admin=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
    const add=async role=>{
      const user={role,agencyId:1,login:'check.'+role,name:'Test '+role,password:'CheckManager!2026'}
      const {code}=await req(admin,'POST','admin/users',user)
      return login(user.login,user.password,code)
    }
    const manager=await add('manager'),agent=await add('agent')

    const submit=(caseType,linkedId,details)=>req(admin,'POST','caseFiles',{caseType,linkedId,details,stage:'review',evidence:'PJ-TEST'},201)
    const approve=record=>req(manager,'PATCH','caseFiles/'+record.id,{expectedRevision:1,stage:'approved'})
    const state=()=>req(agent,'GET','state')

    const snapshotBefore=await state()
    const existing=snapshotBefore.leases[0]
    await approve(await submit('chargeClosure',existing.propertyId,{start:'2040-03-01',end:'2040-03-31',reason:'Travaux'}))
    const overlapping={...existing,start:'2040-03-31',end:'2041-03-30'}
    const blocked=await req(admin,'POST','leases',overlapping,409)
    assert.match(blocked.error,/fermé pour travaux/)
    const project=await req(admin,'POST','developments',{name:'Lagune',city:'Dabou',area:2000,ownerId:27},201)
    await req(admin,'PATCH','developments/'+project.id,{planVersion:'V1',regime:'Urbain',sourceRef:'TF-007',visa:'VISA-1'})
    const lot=await req(admin,'POST','lots',{developmentId:project.id,blockCode:'A',number:'12 bis',usageType:'Commercialisable',area:250,status:'Disponible',price:9000000},201)
    const issue=async expires=>{
      const f=await approve(await submit('salesSelection',35,{reference:'SEL'+expires,lots:String(lot.id),expires}))
      return req(admin,'POST','client-links',{access:'Sélection',contact:35,source:f.id,hours:24},201)
    }
    const read=({token,code},status=200)=>req('','POST','shared-report',{token,code},status)
    const first=await issue('2028-07-31')
    assert.match((await read(first)).lines[0][0],/12 bis/)
    t.mock.timers.tick(1)
    assert.doesNotMatch(JSON.stringify(await read(first,404)),/12 bis/)
    const fresh=await issue('2028-08-05')
    await req(admin,'POST','mandates',{ownerId:27,start:'2020-01-01',end:'2099-12-31',commission:5,landRight:'Réservation et vente'},201)
    await req(admin,'PATCH','lots/'+lot.id,{status:'Réservé',clientId:35})
    await read(fresh,404)
    const buyer={access:'Acquéreur',source:lot.id,contact:35,hours:24}
    await req(admin,'POST','client-links',{...buyer,contact:27},403)
    await approve(await submit('saleAllocation',lot.id,{reference:'PRIVE',buyer:35,payment:'PRIVE',received:500000,amount:500000}))
    const snapshot=await read(await req(admin,'POST','client-links',buyer,201))
    assert.equal(snapshot.label,'Espace acquéreur')
    assert.equal(new Map(snapshot.lines).get('Imputations visées'),(500000).toLocaleString('fr-FR')+' FCFA')
    assert.equal(new Map(snapshot.lines).get('Formalités'),'À confirmer auprès du notaire')
    assert.doesNotMatch(JSON.stringify(snapshot),/PRIVE|selectedLots|selectionId|buyer/)
  }finally{app.close()}
})
test('EX138 EX373 • visa, exécution unique de fusion, changement de bailleur et historique des loyers',async()=>{
  const app=await application(':memory:')
  try{
    const req=async(cookie,method,path,body,status=200)=>{
      const res=await callApp(app,method,'/api/'+path,{cookie,body})
      assert.equal(res.status,status,path+' '+(res.json?.error||''))
      return res.json
    }
    const login=async(login,password,code)=>{
      const result=await callApp(app,'POST','/api/auth/login',{body:{login,password,code}})
      assert.equal(result.status,200)
      return extractCookie(result.headers)
    }
    const admin=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
    const add=async role=>{
      const user={role,agencyId:1,login:'check.'+role,name:'Test '+role,password:'CheckManager!2026'}
      const {code}=await req(admin,'POST','admin/users',user)
      return login(user.login,user.password,code)
    }
    const manager=await add('manager'),agent=await add('agent')

    const submit=(caseType,linkedId,details)=>req(admin,'POST','caseFiles',{caseType,linkedId,details,stage:'review',evidence:'PJ-TEST'},201)
    const approve=record=>req(manager,'PATCH','caseFiles/'+record.id,{expectedRevision:1,stage:'approved'})
    const {contacts}=await req(admin,'GET','state')
    const [first,second]=contacts.filter(x=>x.role==='Propriétaire')
    const tenant=await req(admin,'POST','contacts',{name:'Locataire fusion',role:'Locataire',phone:'+225 07 10 20 31'},201)
    const make=name=>req(admin,'POST','properties',{name,type:'Studio',address:'Rue des Jardins',city:'Bouaké',rooms:1,rent:30000,ownerId:first.id},201)
    const a=await make('Est'),b=await make('Ouest')
    const c=await make("Nord"),d=await make("Sud")
    const stale=await approve(await submit("unitMerge",c.id,{second:d.id,visa:"Visa-12",effective:"2024-01-01",target:"Nord et Sud"}))
    await req(admin,"PATCH","properties/"+d.id,{rent:45000})
    await req(admin,"POST","case-executions/"+stale.id,{expectedRevision:stale.revision,confirmation:String(stale.id)},409)
    assert.equal((await req(admin,"GET","properties/"+c.id)).mergedInto,undefined)
    const file=await submit('unitMerge',a.id,{second:b.id,visa:'Visa-123',effective:'2024-01-01',target:'Est et Ouest'})
    const apply=(f,status=200,cookie=admin,confirmation=String(f.id))=>req(cookie,'POST','case-executions/'+f.id,{expectedRevision:f.revision,confirmation},status)
    await apply(file,409)
    const visa=await approve(file)
    await apply(visa,403,agent)
    await apply(visa,422,admin,'autre')
    await apply(file,409)
    const {execution}=await apply(visa)
    assert.deepEqual((await apply(visa)).execution,execution)
    const propertyId=execution.result.propertyId
    const props=(await req(admin,'GET','state')).properties
    assert.equal(props.filter(p=>p.mergedInto===propertyId).length,2)
    assert.equal(props.find(p=>p.id===propertyId).rent,60000)
    await req(admin,'PATCH','properties/'+b.id,{name:'Invalide'},409)
    await req(admin,'PATCH','caseFiles/'+file.id,{stage:'archived',closure:'Annulation',expectedRevision:3},409)
    const contract={tenantId:tenant.id,propertyId,start:'2024-02-01',end:'2028-03-31',rent:60000,deposit:0,advance:0,dueDay:5}
    await req(admin,'POST','leases',{...contract,propertyId:b.id},409)
    const lease=await req(admin,'POST','leases',contract,201)
    await req(admin,'PATCH','properties/'+propertyId,{ownerId:second.id},409)
    const transfer=await approve(await submit('leaseLandlordChange',lease.id,{owner:second.id,effective:'2024-05-01',deed:'Acte-1'}))
    await apply(transfer)
    const changed=await req(admin,'PATCH','properties/'+propertyId,{name:'Nouvelle désignation',ownerHistory:[]})
    assert.equal(changed.ownerId,second.id)
    assert.equal(changed.ownerHistory[0].from,first.id)
    assert.deepEqual(changed.mergedFrom,[a.id,b.id])
    for(const [month,owner] of [['2024-04',first],['2024-05',second]]){
      const response=await callApp(app,'POST','/api/payments',{cookie:admin,headers:{'idempotency-key':'payment-merge-'+month},body:{
        leaseId:lease.id,month,date:'2024-06-12',amount:60000,method:'Espèces',reference:'REC-'+month}})
      assert.equal(response.status,201,response.json?.error)
      assert.equal(response.json.snapshot.owner.id,owner.id)
    }
  }finally{app.close()}
})

test('Immeuble sous bail habitation · plafonds individuels identiques au contrat',async()=>{
  const app=await application(':memory:')
  try{
    const login=await callApp(app,'POST','/api/auth/login',{body:{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'}})
    const cookie=extractCookie(login.headers)
    const post=(kind,body)=>callApp(app,'POST','/api/'+kind,{cookie,body})
    const owner=await post('contacts',{name:'Propriétaire immeuble',role:'Propriétaire',phone:'0700001191'})
    const tenant=await post('contacts',{name:'Locataire immeuble',role:'Locataire',phone:'0700001192'})
    const property=await post('properties',{name:'Immeuble test',type:'Immeuble',address:'Cocody',city:'Abidjan',rooms:8,rent:500000,ownerId:owner.json.id})
    assert.equal(property.status,201)
    const lease={propertyId:property.json.id,tenantId:tenant.json.id,start:'2026-01-01',end:'2026-12-31',rent:500000,deposit:1000000,advance:1000000,dueDay:5}
    for(const field of ['advance','deposit']){
      const rejected=await post('leases',{...lease,[field]:1000001})
      assert.match(JSON.stringify(rejected.json),/deux mois/)
      assert.equal(rejected.status,422)
    }
    assert.equal((await post('leases',lease)).status,201)
  }finally{app.close()}
})

test('Location · un seul bien par locataire, jour de sortie inclus, changement le lendemain',async()=>{
  const app=await application(':memory:')
  try{
    const login=await callApp(app,'POST','/api/auth/login',{body:{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'}})
    const cookie=extractCookie(login.headers)
    const api=async(path,body,expected=201,method='POST')=>{
      const result=await callApp(app,method,'/api/'+path,{cookie,body})
      assert.equal(result.status,expected,path+' '+JSON.stringify(result.json?.error))
      return result.json
    }
    const {id:tenantId}=await api('contacts',{name:'Essai mobilité',role:'Locataire',phone:'0700000099'})
    const lease={tenantId,propertyId:1,rent:80000,deposit:0,advance:0,dueDay:5,start:'2001-01-01',end:'2001-12-31'}
    const a=await api('leases',lease)
    const next={...lease,propertyId:2,start:'2001-12-31',end:'2002-12-31'}
    assert.match((await api('leases',next,422)).error,/Un seul bien/)
    await api('leases',{...next,start:'2002-01-01'})
    await api('leases/'+a.id,{end:'2002-01-01'},422,'PATCH')
    await api('properties/1',{unitCount:2},409,'PATCH')
  }finally{app.close()}
})
