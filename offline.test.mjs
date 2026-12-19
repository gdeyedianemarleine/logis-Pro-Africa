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

test('EX488/489 · autre agence active ou autorisation retirée, ni lecture ni transmission',async()=>{
  const {ctx,offline}=offlineFixture()
  ctx.canWrite=()=>true
  offline.rememberSession(ctx.sessionUser,Date.now()+60000)
  await offline.cacheState({visits:[{id:7}]})
  const handle=offline.inspectionDraft(1,'Sortie')
  await handle.store({notes:'réserve'})
  await offline.enqueue('visits',{agent:'C'},'Visite','reprise-77')
  let writes=0
  ctx.save=async()=>{writes++;return {id:7}}
  const key='logis_active_account_v1'
  const original=ctx.localStorage.getItem(key)
  ctx.localStorage.setItem(key,'changement dans un autre onglet')
  assert.equal(await handle.load(),null)
  assert.equal((await offline.loadCachedState()).state,null)
  assert.equal((await offline.listOutbox()).length,0)
  assert.equal((await offline.syncOutbox()).synced,0)
  await assert.rejects(handle.store(null),/Session/)
  await assert.rejects(offline.saleIntent({status:'Vendu',number:'001'},1),/Session/)
  ctx.localStorage.setItem(key,original)
  ctx.canWrite=()=>false
  assert.equal((await offline.listOutbox()).length,0)
  assert.equal((await offline.syncOutbox()).synced,0)
  assert.equal(writes,0)
  ctx.canWrite=()=>true
  assert.equal((await offline.syncOutbox()).synced,1)
  assert.equal(writes,1)
})

test('EX489 · même clé, une seule entrée et rejet du contenu divergent',async()=>{
  const {offline}=offlineFixture()
  const enqueue=agent=>offline.enqueue('visits',{agent},'Visite','cle-stable-1')
  const first=await enqueue('Marie')
  assert.equal((await enqueue('Marie')).id,first.id)
  await assert.rejects(enqueue('Sophie'),/clé de reprise/)
  assert.equal((await offline.listOutbox()).length,1)
})

test('EX489 · si le compte change pendant une lecture, aucune donnée privée ne traverse la transition',async()=>{
  const {ctx,offline}=offlineFixture()
  await offline.cacheState({visits:[{id:12}]})
  await offline.enqueue('visits',{agent:'K.'},'Visite')
  const snapshot=offline.loadCachedState()
  const journal=offline.listOutbox()
  ctx.sessionUser={...ctx.sessionUser,agencyId:2}
  assert.equal((await snapshot).state,null)
  assert.equal((await journal).length,0)
})

test('EX491 · une intention répétée ne duplique pas le dossier et ne valide rien',async()=>{
  const {offline}=offlineFixture()
  const data={status:'Vendu',number:'02',clientId:3,price:1500000}
  const first=await offline.saleIntent(data,4)
  assert.equal((await offline.saleIntent(data,4)).id,first.id)
  assert.notEqual((await offline.saleIntent({...data,clientId:6},4)).id,first.id)
  assert.equal((await offline.listOutbox()).length,2)
  await assert.rejects(offline.saleIntent({...data,status:'Disponible'},4),/Intention/)
})

test('EX492 · ancienneté réelle des anomalies sans réinitialisation à chaque tentative',()=>{
  const {offline}=offlineFixture()
  const now=Date.parse('2026-04-05T08:06:00Z')
  const rows=[
    {status:'synced',firstFailureAt:'2020-01-01'},
    {status:'intent',createdAt:'2024-01-01'},
    {status:'pending',error:'coupure',firstFailureAt:'2026-04-03T06:00:00Z',lastAttemptAt:'2026-04-05T08:05:00Z'},
    {status:'error',createdAt:'2026-04-04T06:00:00Z'}
  ]
  assert.match(offline.oldestFailure(rows,now),/2 j 2 h 6 min/)
  assert.equal(offline.oldestFailure(rows.slice(0,2),now),'')
})

test('EX490 · le choix distant vérifie la révision puis remplace la copie hors ligne',async()=>{
  const {ctx,offline}=offlineFixture()
  ctx.state={visits:[{id:10,revision:1,notes:'Avant'}]}
  await offline.cacheState(ctx.state)
  ctx.navigator.onLine=false
  await offline.submitField('visits',{revision:1,notes:'Terrain'},10,'Visite')
  ctx.navigator.onLine=true
  ctx.save=async()=>{throw Object.assign(Error('Version périmée'),{status:409})}
  await offline.syncOutbox()
  const item=(await offline.listOutbox())[0]
  let remote={id:10,revision:2,notes:'Bureau'}
  ctx.api=async path=>path==='visits/10'?remote:{visits:[remote]}
  const comparison=await offline.compareConflict(item.id)
  remote={id:10,revision:3,notes:'Dernière'}
  await assert.rejects(comparison.resolve('remote'),/changé/)
  assert.equal((await offline.listOutbox())[0].conflict,true)
  assert.equal((await offline.loadCachedState()).state.visits[0].notes,'Avant')
  const latest=await offline.compareConflict(item.id)
  await latest.resolve('remote')
  assert.equal((await offline.listOutbox())[0].status,'synced')
  assert.equal(ctx.state.visits[0].revision,3)
  assert.equal((await offline.loadCachedState()).state.visits[0].notes,'Dernière')
})

test('Reprise · 20 ajouts concurrents de même clé ne conservent qu’une opération',async()=>{
  const {ctx,offline}=offlineFixture()
  ctx.navigator.onLine=false
  const add=name=>offline.enqueue('contacts',{name},'Client','meme-cle')
  const rows=await Promise.all(Array.from({length:20},()=>add('Client 1')))
  assert.equal(new Set(rows.map(r=>r.id)).size,1)
  await assert.rejects(add('Client 2'),/autre opération/)
  assert.equal((await offline.listOutbox()).length,1)
  ctx.save=async()=>({})
  ctx.navigator.onLine=true
  assert.equal((await offline.syncOutbox()).errors,1)
  assert.equal((await offline.listOutbox())[0].status,'pending')
})

test('Reprise · collision de stockage Vercel sans faux conflit de visite',async()=>{
  const {ctx,offline}=offlineFixture()
  let attempts=0,original
  ctx.save=async(kind,data,id,key)=>{
    if(!attempts++){
      original=key
      throw Object.assign(Error('Modification simultanée. Actualisez avant de réessayer.'),{status:409})
    }
    assert.equal(key,original)
    return {id:7,revision:2}
  }
  await offline.submitField('visits',{revision:1,agent:'Terrain'},7,'Visite')
  assert.equal((await offline.listOutbox())[0].status,'pending')
  assert.equal((await offline.syncOutbox()).synced,1)
})

test('Reprise · une réponse d’une autre agence ou dépassée par une écriture ne remplace jamais la copie',async()=>{
  const {ctx,offline}=offlineFixture()
  const row=(agencyId,name)=>({agency:[{id:1}],documentSettings:{agencyId},contacts:[{name}]})
  ctx.state=row(1,'Initial')
  ctx.save=async()=>({id:1})
  await offline.cacheState(ctx.state)
  await assert.rejects(offline.cacheState(row(2,'Autre')),/agence/)
  ctx.api=async()=>row(2,'Autre')
  await offline.syncOutbox({pull:true})
  assert.equal(ctx.state.contacts[0].name,'Initial')
  ctx.mutationEpoch=1
  ctx.api=async()=>{ctx.mutationEpoch++;return row(1,'Ancienne réponse')}
  await offline.syncOutbox({pull:true})
  assert.equal(ctx.state.contacts[0].name,'Initial')
  assert.equal((await offline.loadCachedState()).state.contacts[0].name,'Initial')
  ctx.api=async()=>row(1,'Bureau')
  await offline.syncOutbox({pull:true})
  assert.equal(ctx.state.contacts[0].name,'Bureau')
  assert.equal((await offline.loadCachedState()).state.contacts[0].name,'Bureau')
})

test('Reprise · fin d’une ancienne session sans invalider le nouveau compte actif',async()=>{
  const {ctx,offline}=offlineFixture()
  const key='logis_active_account_v1'
  offline.rememberSession(ctx.sessionUser,Date.now()+60000)
  ctx.localStorage.setItem(key,'nouveau compte')
  offline.forgetSession()
  assert.equal(ctx.localStorage.getItem(key),'nouveau compte')
  await assert.rejects(offline.enqueue('visits',{agent:'Terrain'},'Visite'),/Session/)
})

test('Hors ligne · bloquer un second bail en attente sur la même période sans empêcher la reprise',async()=>{
  const ctx={navigator:{onLine:false},window:{addEventListener(){}},setTimeout,clearTimeout,toast(){}}
  vm.runInNewContext(offlineScript,ctx)
  const {enqueue,listOutbox}=ctx.window.logisOffline
  const queue=(id,values)=>enqueue('leases',{tenantId:1,propertyId:2,start:'2027-01-01',end:'2027-06-30',...values},'Bail',id)
  await queue('first')
  await queue('first')
  await assert.rejects(queue('second',{propertyId:3}),/bail en attente/)
  await assert.rejects(queue('third',{tenantId:5}),/bail en attente/)
  await queue('next',{start:'2027-07-01',end:'2027-12-31'})
  assert.equal((await listOutbox()).length,2)
})
