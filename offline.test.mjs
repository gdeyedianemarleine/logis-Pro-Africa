import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const offlineScript = readFileSync(new URL('./public/logis-offline.js', import.meta.url), 'utf8')

test('Un encaissement hors ligne conserve sa clé et ouvre son reçu après synchronisation', async () => {
  let online = false
  let submittedKey
  let openedReceipt
  const context = {
    navigator: { get onLine() { return online } },
    window: { addEventListener() {} },
    setTimeout,
    clearTimeout,
    toast() {}
  }
  vm.runInNewContext(offlineScript, context, { filename: 'public/logis-offline.js' })

  const payload = {
    leaseId: 7,
    month: '2026-12',
    date: '2026-12-18',
    amount: 125000,
    method: 'Espèces',
    reference: '',
    agent: 'Agent test'
  }
  const key = 'payment-retry-stable-key'
  await context.window.logisOffline.enqueue('payments', payload, 'Encaissement test', key)
  const [queued] = await context.window.logisOffline.listOutbox()

  assert.equal(queued.idempotencyKey, key)
  assert.deepEqual(JSON.parse(JSON.stringify(queued.data)), payload)

  online = true
  context.save = async (_kind, _data, _id, idempotencyKey) => {
    submittedKey = idempotencyKey
    return { id: 42, receipt: 'RL-2026-000042' }
  }
  context.showReceipt = id => { openedReceipt = id }

  const result = await context.window.logisOffline.syncOutbox({ silentIfEmpty: true })
  assert.equal(result.synced, 1)
  assert.equal(submittedKey, key)
  assert.equal(openedReceipt, 42)
})

function offlineFixture() {
  function storage() {
    const values = new Map()
    return {
      setItem: (key, value) => values.set(key, value),
      getItem: key => values.get(key) ?? null,
      removeItem: key => values.delete(key)
    }
  }
  const ctx = {
    navigator: { onLine: true },
    window: { addEventListener() {} },
    sessionUser: { id: 3, agencyId: 1, role: 'agent', active: true, login: 'location' },
    sessionStorage: storage(),
    localStorage: storage(),
    setTimeout() { return 1 },
    clearTimeout() {}
  }
  vm.runInNewContext(offlineScript, ctx)
  return { ctx, offline: ctx.window.logisOffline }
}

test('Les copies et paiements restent isolés par utilisateur, agence et serveur', async () => {
  const { ctx, offline } = offlineFixture()
  await offline.cacheState({ payments: [{ id: 1 }] })
  await offline.enqueue('payments', { amount: 500 }, 'Test')
  const user = ctx.sessionUser
  for (const other of [{ ...user, id: 5 }, { ...user, agencyId: 4 }]) {
    ctx.sessionUser = other
    assert.equal((await offline.listOutbox()).length, 0)
    assert.equal((await offline.loadCachedState()).state, null)
    assert.equal(await offline.removeItem(1), false)
  }
  ctx.sessionUser = user
  ctx.window.LOGIS_API_BASE = 'https://autre.test'
  assert.equal((await offline.listOutbox()).length, 0)
  assert.equal((await offline.loadCachedState()).state, null)
  ctx.window.LOGIS_API_BASE = ''
  assert.equal((await offline.listOutbox()).length, 1)
  assert.equal((await offline.loadCachedState()).state.payments[0].id, 1)
})

test('La consultation hors ligne exige une session non expirée du même onglet', async () => {
  const { ctx, offline } = offlineFixture()
  await offline.cacheState({ payments: [] })
  assert.equal(await offline.resumeSession(), null)
  offline.rememberSession(ctx.sessionUser, Date.now() - 1)
  assert.equal(await offline.resumeSession(), null)
  offline.rememberSession(ctx.sessionUser, Date.now() + 60000)
  assert.equal((await offline.resumeSession()).user.id, ctx.sessionUser.id)
  offline.forgetSession()
  assert.equal(await offline.resumeSession(), null)
})

test('Une seule synchronisation simultanée et aucun acquittement sans reçu', async () => {
  const { ctx, offline } = offlineFixture()
  await offline.enqueue('payments', { amount: 500 }, 'Test', 'cle-test-reprise')
  let writes = 0
  ctx.save = async () => { writes++; return {} }
  const [first, second] = await Promise.all([offline.syncOutbox(), offline.syncOutbox()])
  assert.equal(first.errors, 1)
  assert.equal(second.busy, true)
  assert.equal(writes, 1)
  assert.equal((await offline.listOutbox())[0].status, 'pending')
  let present
  ctx.el = id => id === 'dialog' && ({ open: true, addEventListener: (_, fn) => { present = fn } })
  ctx.save = async (_, __, ___, key) => {
    assert.equal(key, 'cle-test-reprise')
    return { id: 15, receipt: 'RL-15' }
  }
  let receipt
  ctx.showReceipt = (_, row) => { receipt = row.receipt }
  assert.equal((await offline.syncOutbox()).synced, 1)
  assert.equal(receipt, undefined)
  ctx.el = () => null
  present()
  assert.equal(receipt, 'RL-15')
})
