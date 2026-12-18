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
