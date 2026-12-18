import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { createAuth, provisionSuperAdmin } from './auth.mjs'

const runExecFile = promisify(execFile)

function makeReq(method, headers = {}) {
  return {
    method,
    headers,
    socket: { remoteAddress: '127.0.0.1' }
  }
}

test('provisionSuperAdmin : création production, refus doublon sans update, mise à jour et connexion', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'immovia-sa-'))
  try {
    const authPath = join(dir, 'agency.sqlite.auth.sqlite')

    // 1. Refuse les secrets de démonstration en production
    await assert.rejects(
      () => provisionSuperAdmin({
        path: authPath,
        production: true,
        login: 'admin@immovia.ci',
        password: 'ImmoVia!2026',
        code: 'CODE-PROD-2026'
      }),
      err => err.status === 422
    )

    // 2. Création initiale en mode production
    const created = await provisionSuperAdmin({
      path: authPath,
      production: true,
      agencyName: 'ImmoVia CI',
      login: 'SuperAdmin@ImmoVia.ci',
      name: 'Directeur SaaS',
      password: 'ProdPassword!2026',
      code: 'SAAS-PROD-CODE-2026'
    })
    assert.equal(created.created, true)
    assert.equal(created.updated, false)
    assert.equal(created.mode, 'production')
    assert.equal(created.user.login, 'superadmin@immovia.ci')
    assert.equal(created.user.role, 'superadmin')

    // 3. Connexion réelle via createAuth
    const auth = await createAuth({ path: authPath, production: true, agencyName: 'ImmoVia CI' })
    const loginRes = await auth.handle(
      makeReq('POST'),
      { setHeader() {} },
      '/api/auth/login',
      { login: 'superadmin@immovia.ci', code: 'SAAS-PROD-CODE-2026', password: 'ProdPassword!2026' }
    )
    assert.equal(loginRes.user.role, 'superadmin')
    assert.equal(loginRes.user.name, 'Directeur SaaS')
    auth.close()

    // 4. Sans updateExisting, refuse d'écraser
    await assert.rejects(
      () => provisionSuperAdmin({
        path: authPath,
        production: true,
        login: 'autre@immovia.ci',
        password: 'AnotherPassword!2026',
        code: 'SAAS-OTHER-CODE-2026'
      }),
      err => err.status === 409
    )

    // 5. Avec updateExisting=true, met à jour identifiant, mot de passe et code
    const updated = await provisionSuperAdmin({
      path: authPath,
      production: true,
      login: 'root@immovia.ci',
      name: 'Nouveau Super Admin',
      password: 'NewProdPassword!2026',
      code: 'SAAS-NEW-CODE-2026',
      updateExisting: true
    })
    assert.equal(updated.created, false)
    assert.equal(updated.updated, true)
    assert.equal(updated.user.login, 'root@immovia.ci')

    const auth2 = await createAuth({ path: authPath, production: true, agencyName: 'ImmoVia CI' })
    // Anciens identifiants rejetés
    await assert.rejects(
      () => auth2.handle(
        makeReq('POST'),
        { setHeader() {} },
        '/api/auth/login',
        { login: 'superadmin@immovia.ci', code: 'SAAS-PROD-CODE-2026', password: 'ProdPassword!2026' }
      ),
      err => err.status === 401
    )
    // Nouveaux identifiants acceptés
    const login2 = await auth2.handle(
      makeReq('POST'),
      { setHeader() {} },
      '/api/auth/login',
      { login: 'root@immovia.ci', code: 'SAAS-NEW-CODE-2026', password: 'NewProdPassword!2026' }
    )
    assert.equal(login2.user.login, 'root@immovia.ci')
    assert.equal(login2.user.name, 'Nouveau Super Admin')
    auth2.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('CLI create-superadmin.mjs : --production --generate --env-out --json et authentification', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'immovia-cli-'))
  try {
    const dbBase = join(dir, 'saas.sqlite')
    const envFile = join(dir, '.env.prod')
    const { stdout } = await runExecFile(process.execPath, [
      'create-superadmin.mjs',
      '--production',
      '--login', 'pilotage@immovia.ci',
      '--name', 'Admin Global',
      '--agency', 'ImmoVia Holding',
      '--db', dbBase,
      '--generate',
      '--env-out', envFile,
      '--json'
    ], { cwd: process.cwd() })

    const out = JSON.parse(stdout)
    assert.equal(out.ok, true)
    assert.equal(out.created, true)
    assert.equal(out.user.login, 'pilotage@immovia.ci')
    assert.ok(out.credentials.password.length >= 20)
    assert.ok(out.credentials.code.startsWith('SAAS-'))
    assert.equal(existsSync(dbBase + '.auth.sqlite'), true)
    assert.equal(existsSync(envFile), true)

    const envText = readFileSync(envFile, 'utf8')
    assert.ok(envText.includes('NODE_ENV=production'))
    assert.ok(envText.includes('ADMIN_LOGIN=pilotage@immovia.ci'))
    assert.ok(/MFA_KEY=[a-f0-9]{64}/.test(envText))
    assert.ok(/VAULT_KEY=[a-f0-9]{64}/.test(envText))

    // Vérifie que la base générée permet bien la connexion via createAuth
    const auth = await createAuth({ path: dbBase + '.auth.sqlite', production: true, agencyName: 'ImmoVia Holding' })
    const res = await auth.handle(
      makeReq('POST'),
      { setHeader() {} },
      '/api/auth/login',
      {
        login: out.credentials.login,
        code: out.credentials.code,
        password: out.credentials.password
      }
    )
    assert.equal(res.user.role, 'superadmin')
    auth.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
