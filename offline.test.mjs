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

test('EX488 · redémarrage, cloisonnement et effacement du constat avec ses photos',async()=>{
  const {ctx,offline}=offlineFixture()
  const handle=offline.inspectionDraft(42,'Entrée')
  const data={agent:'Mariame',items:[{label:'Mur',photo:'data:image/jpeg;base64,YWJj'}]}
  await handle.store(data)
  const restart=offlineFixture()
  restart.ctx.localStorage=ctx.localStorage
  const restored=restart.offline.inspectionDraft(42,'Entrée')
  assert.deepEqual(JSON.parse(JSON.stringify(await restored.load())),data)
  for(const [lease,type] of [[1,'Entrée'],[42,'Sortie']])
    assert.equal(await restart.offline.inspectionDraft(lease,type).load(),null)
  const user=restart.ctx.sessionUser
  for(const change of [{agencyId:2},{id:9},{role:'viewer'}]){
    restart.ctx.sessionUser={...user,...change}
    assert.equal(await restart.offline.inspectionDraft(42,'Entrée').load(),null)
  }
  restart.ctx.sessionUser={...user,agencyId:4}
  await assert.rejects(restored.store(null),/Session/)
  restart.ctx.sessionUser=user
  await restored.store(null)
  assert.equal(await handle.load(),null)
})

test('EX489 · confirmation perdue, reprise de la même visite avec la même clé et un seul enregistrement',async()=>{
  const {ctx,offline}=offlineFixture()
  const server=new Map()
  let attempts=0
  ctx.save=async(kind,data,id,key)=>{
    assert.equal(kind,'visits')
    assert.equal(id,null)
    assert.ok(key)
    if(!server.has(key))server.set(key,{...data,id:server.size+1})
    if(++attempts===1)throw Object.assign(Error('coupure'),{network:true})
    return server.get(key)
  }
  assert.equal(await offline.submitField('visits',{notes:'Terrain'},null,'Visite'),null)
  assert.equal((await offline.listOutbox())[0].data.notes,'Terrain')
  ctx.sessionUser.agencyId=7
  assert.equal((await offline.syncOutbox()).synced,0)
  ctx.sessionUser.agencyId=1
  assert.equal((await offline.syncOutbox()).synced,1)
  assert.equal((await offline.syncOutbox()).synced,0)
  assert.equal(attempts,2)
  assert.equal(server.size,1)
})

test('EX490 · modification concurrente, arbitrage explicite et nouvelle vérification de révision',async()=>{
  const {ctx,offline}=offlineFixture()
  ctx.navigator.onLine=false
  await offline.submitField('visits',{revision:1,agent:'A'},5,'Visite')
  ctx.navigator.onLine=true
  ctx.canWrite=()=>true
  ctx.save=async()=>{throw Object.assign(Error('Cette fiche a changé.'),{status:409})}
  ctx.api=async path=>{assert.equal(path,'visits/5');return {id:5,revision:2,agent:'B'}}
  assert.equal((await offline.syncOutbox()).errors,1)
  const [item]=await offline.listOutbox()
  assert.equal(item.method,'PUT')
  assert.equal(await offline.retryItem(item.id),false)
  const conflict=await offline.compareConflict(item.id)
  assert.equal(conflict.local.agent,'A')
  assert.equal(conflict.remote.agent,'B')
  await assert.rejects(conflict.resolve('local'),/direction/)
  ctx.sessionUser.role='manager'
  await assert.rejects(conflict.resolve('local'),/changé/)
  assert.equal((await offline.listOutbox())[0].status,'error')
  ctx.save=async(kind,data,id)=>{
    assert.equal(id,5)
    assert.equal(data.agent,'A')
    assert.equal(data.revision,2)
    return {...data,id,revision:3}
  }
  await conflict.resolve('local')
  assert.equal((await offline.listOutbox())[0].status,'synced')
  await assert.rejects(conflict.resolve('remote'),/obsolète/)
})

test('EX491 · une intention ne peut devenir une vente, même après reconnexion et relance',async()=>{
  const {ctx,offline}=offlineFixture()
  let writes=0
  ctx.save=async()=>{writes++}
  ctx.navigator.onLine=false
  const data={status:'Vendu',number:'008',clientId:8}
  await assert.rejects(offline.enqueue('lots',data),/en ligne/)
  await assert.rejects(offline.enqueue('inspections',{status:'Validé'}),/en ligne/)
  const intent=await offline.saleIntent(data,2)
  assert.equal(intent.status,'intent')
  assert.equal(intent.data.status,'Intention')
  assert.equal(data.status,'Vendu')
  ctx.navigator.onLine=true
  assert.equal(await offline.retryItem(intent.id),false)
  assert.equal((await offline.syncOutbox()).synced,0)
  assert.equal(writes,0)
  assert.equal((await offline.listOutbox()).length,1)
})
