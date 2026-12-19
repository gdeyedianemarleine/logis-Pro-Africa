import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import {generateKeyPairSync,sign} from 'node:crypto'
import {archiveMessage} from './finance.mjs'
import { allocateFifoPayment, simulateEntryFees, simulateOwnerPayout } from './logis-domain.mjs'
import { application } from './server.mjs'

test('Ventilation FIFO : répartition exacte sur les échéances les plus anciennes', () => {
  const schedule = [
    { month: '2026-03', due: 75000, paid: 0 },
    { month: '2026-01', due: 75000, paid: 0 },
    { month: '2026-02', due: 75000, paid: 0 }
  ]
  const res = allocateFifoPayment(schedule, 160000)
  assert.equal(res.creditExcess, 0)
  assert.equal(res.allocations.length, 3)
  assert.deepEqual(res.allocations.map(a => [a.month, a.applied, a.remainingAfter]), [
    ['2026-01', 75000, 0],
    ['2026-02', 75000, 0],
    ['2026-03', 10000, 65000]
  ])
})

test('Ventilation FIFO : calcul du trop-perçu (crédit locatif)', () => {
  const schedule = [{ month: '2026-01', due: 100000, paid: 50000 }]
  const res = allocateFifoPayment(schedule, 80000)
  assert.equal(res.allocations[0].applied, 50000)
  assert.equal(res.allocations[0].remainingAfter, 0)
  assert.equal(res.creditExcess, 30000)
})

test('Simulateur frais d’entrée : conformité Loi ivoirienne n° 2019-576', () => {
  const ok = simulateEntryFees({ rent: 150000, depositMonths: 2, advanceMonths: 2, charges: 0, residential: true })
  assert.equal(ok.deposit, 300000)
  assert.equal(ok.advance, 300000)
  assert.equal(ok.total, 600000)
  assert.equal(ok.compliant, true)

  const ko = simulateEntryFees({ rent: 150000, depositMonths: 3, advanceMonths: 2, residential: true })
  assert.equal(ko.compliant, false)

  const commercial = simulateEntryFees({ rent: 500000, depositMonths: 3, advanceMonths: 3, residential: false })
  assert.equal(commercial.compliant, true)
})

test('Simulateur reversement propriétaire : calcul du net à reverser', () => {
  const r = simulateOwnerPayout({ collected: 2500000, commissionRate: 10, expenses: 175000, previousBalance: 0 })
  assert.equal(r.commission, 250000)
  assert.equal(r.net, 2075000)
})

async function agencyApp() {
  const app = await application(':memory:')
  let cookie = ''

  async function req(method, url, body, token) {
    const headers = { host: 'localhost' }
    if(token)headers['idempotency-key']=token
    if (cookie) headers.cookie = cookie
    let stream
    if (method !== 'GET') headers['content-type'] = 'application/json'
    if (body !== undefined) {
      stream = Readable.from([Buffer.from(JSON.stringify(body))])
    } else {
      stream = Readable.from([])
    }
    const resHeaders = new Map()
    let raw = ''
    const res = {
      statusCode: 200,
      setHeader(k, v) { resHeaders.set(k.toLowerCase(), v) },
      end(v) { raw = Buffer.isBuffer(v) ? v.toString('utf8') : String(v || '') }
    }
    const request = {
      method, url, headers, socket: { remoteAddress: '127.0.0.1' },
      [Symbol.asyncIterator]: () => stream[Symbol.asyncIterator]()
    }
    try {
      await app.respond(request, res)
    } catch (e) {
      res.statusCode = e.status || 500
      raw = JSON.stringify({ error: e.message })
    }
    const sc = resHeaders.get('set-cookie')
    if (sc) {
      const first = Array.isArray(sc) ? sc[0] : sc
      cookie = first.split(';')[0]
    }
    return { status: res.statusCode, data: raw ? JSON.parse(raw) : null }
  }

  try {
    // Connexion démo agence (rôle manager)
    const login = await req('POST', '/api/auth/login', {
      login: 'agence', code: 'AGENCE-DEMO-2026', password: 'EssaiAgence!2026'
    })
    assert.equal(login.status, 200)
    return {app,req}
  }catch(error){app.close();throw error}
}

test('Intégration API LOGIS PRO : Maintenance, Caisse verrouillée et Recouvrement', async () => {
  const {app,req}=await agencyApp()
  try{
    const st = await req('GET', '/api/state?photos=0')
    assert.equal(st.status, 200)
    const propId = st.data.properties[0].id
    const leaseId = st.data.leases[0].id
    const todayIso = new Date().toISOString().slice(0, 10)

    // 1. Ticket de maintenance : création + clôture
    const tCreate = await req('POST', '/api/tickets', {
      propertyId: propId,
      title: 'Fuite tuyauterie salle de bain',
      category: 'Plomberie',
      priority: 'Urgente',
      status: 'Ouvert',
      technician: 'Kouassi Plomberie',
      estimatedCost: 45000,
      payer: 'Propriétaire',
      date: todayIso
    })
    assert.equal(tCreate.status, 201)
    assert.match(tCreate.data.reference, /^MNT-\d{4}-\d{4}$/)

    const tClose = await req('PUT', '/api/tickets/' + tCreate.data.id, {
      ...tCreate.data, status: 'Terminé', actualCost: 42000
    })
    assert.equal(tClose.status, 200)
    assert.equal(tClose.data.status, 'Terminé')
    assert.equal(tClose.data.resolvedDate, todayIso)

    // 2. Caisse journalière : ouverture, doublon interdit, clôture + verrouillage
    const cOpen = await req('POST', '/api/cashboxes', {
      date: todayIso, openingBalance: 50000, status: 'Ouverte', notes: 'Ouverture matin'
    })
    assert.equal(cOpen.status, 201)
    assert.equal(cOpen.data.status, 'Ouverte')

    const cDup = await req('POST', '/api/cashboxes', {
      date: todayIso, openingBalance: 10000, status: 'Ouverte'
    })
    assert.equal(cDup.status, 409)
    assert.equal(cOpen.data.desk,'Principal')
    const second={date:todayIso,desk:' Guichet    B ',openingBalance:7500,status:'Ouverte'}
    const other=await req('POST','/api/cashboxes',second)
    assert.equal(other.status,201)
    assert.equal(other.data.desk,'Guichet B')
    assert.equal(other.data.theoreticalBalance,7500)
    assert.equal((await req('POST','/api/cashboxes',{...second,desk:'guichet B'})).status,409)
    assert.equal((await req('PUT','/api/cashboxes/'+other.data.id,{...second,desk:'C'})).status,409)
    assert.equal((await req('PUT','/api/cashboxes/'+other.data.id,{...second,countedBalance:7500,status:'Clôturée'})).status,200)

    const cClose = await req('PUT', '/api/cashboxes/' + cOpen.data.id, {
      date: todayIso,
      openingBalance: 50000,
      countedBalance: cOpen.data.theoreticalBalance - 2000,
      status: 'Clôturée'
    })
    assert.equal(cClose.status, 200)
    assert.equal(cClose.data.variance, -2000)

    // Modification et suppression d'une caisse clôturée interdites
    const cReedit = await req('PUT', '/api/cashboxes/' + cOpen.data.id, {
      date: todayIso, openingBalance: 50000, countedBalance: 50000, status: 'Clôturée'
    })
    assert.equal(cReedit.status, 409)

    const cDel = await req('DELETE', '/api/cashboxes/' + cOpen.data.id)
    assert.equal(cDel.status, 409)

    // 3. Recouvrement : validation promesse de paiement
    const rBad = await req('POST', '/api/recoveries', {
      leaseId, date: todayIso, channel: 'WhatsApp', status: 'Promesse'
    })
    assert.equal(rBad.status, 422)

    const rOk = await req('POST', '/api/recoveries', {
      leaseId, date: todayIso, channel: 'WhatsApp', status: 'Promesse',
      promisedDate: todayIso, promisedAmount: 75000, notes: 'Engagement confirmé'
    })
    assert.equal(rOk.status, 201)
    assert.equal(rOk.data.promisedAmount, 75000)
  } finally {
    app.close()
  }
})

test('EX401 • séparation des guichets par caissier et agrégation sans doublon',async()=>{
  const {assignCashDesk,validateLogis}=await import('./logis-domain.mjs')
  const date='2026-01-02'
  const boxes=[1,2].map(cashierId=>({date,cashierId,desk:'G'+cashierId,status:'Ouverte',openingBalance:500}))
  const payments=[{date,amount:1000,method:'Espèces'}],expenses=[]
  const ctx={list:k=>({cashboxes:boxes,payments,expenses})[k],check:(ok,msg)=>assert.ok(ok,msg)}
  for(const userId of [1,2]){
    const p={date,amount:userId*800,method:'Espèces'},e={date,amount:100,method:'Espèces'}
    assignCashDesk(p,null,{...ctx,userId})
    assignCashDesk(e,null,{...ctx,userId})
    payments.push(p)
    expenses.push(e)
  }
  for(const b of boxes){
    const closed={...b,status:'Clôturée',countedBalance:0}
    validateLogis('cashboxes',closed,b,ctx)
    assert.equal(closed.expectedCash,b.cashierId*800)
    assert.equal(closed.theoreticalBalance,b.cashierId*800+400)
    assert.equal(closed.receiptCount,1)
  }
})

test('EX401 et EX415 • ouvertures concurrentes, reçu et dépense au guichet actif puis clôture et rejeu',async t=>{
  const {app,req}=await agencyApp()
  t.after(()=>app.close())
  const date=new Date().toISOString().slice(0,10)
  const session={date,desk:'Point 1',openingBalance:5000,status:'Ouverte'}
  const starts=await Promise.all(['Point 1','  point   1  '].map(desk=>req('POST','/api/cashboxes',{...session,desk})))
  assert.deepEqual(starts.map(r=>r.status).sort(),[201,409])
  const first=starts.find(r=>r.status===201).data
  const second=await req('POST','/api/cashboxes',{...session,desk:'Point 2'})
  assert.equal(second.status,201)
  const {payments,leases}=(await req('GET','/api/state?photos=0')).data
  const month=date.slice(0,7)
  const lease=leases.find(l=>l.start<=date&&l.end>=date&&payments.filter(p=>p.leaseId===l.id&&p.month===month).reduce((s,p)=>s+p.amount,0)+1500<=l.rent)
  const payload={leaseId:lease.id,month,date,amount:1500,method:'Espèces',agent:'Manager'}
  const result=await req('POST','/api/payments',payload,'guichet-paiement-1')
  assert.equal(result.status,201,result.data.error)
  assert.equal(result.data.cashDesk,'Point 2')
  const expense=await req('POST','/api/expenses',{date,category:'Autre',imputer:'Agence',vendor:'Papeterie',amount:300,method:'Espèces',reference:'F-01',agent:'Manager'})
  assert.equal(expense.status,201,expense.data.error)
  assert.equal(expense.data.cashDesk,'Point 2')
  const closed=await req('PUT','/api/cashboxes/'+second.data.id,{...session,desk:'Point 2',status:'Clôturée',countedBalance:6200})
  assert.equal(closed.status,200)
  assert.equal(closed.data.variance,0)
  assert.equal(closed.data.receiptCount,1)
  const replay=await req('POST','/api/payments',payload,'guichet-paiement-1')
  assert.equal(replay.data.receipt,result.data.receipt)
  assert.equal(replay.data.cashDesk,'Point 2')
  const back=await req('POST','/api/payments',{...payload,amount:100},'guichet-paiement-2')
  assert.equal(back.data.cashDesk,first.desk)
  const firstClosed=await req('PUT','/api/cashboxes/'+first.id,{...session,status:'Clôturée',countedBalance:5100})
  assert.equal(firstClosed.data.variance,0)
})

test('EX403, EX404, EX405, EX407, EX408, EX409 et EX411 • API de contrôle de provenance, rejeu et isolement des archives',async t=>{
  const {app,req}=await agencyApp()
  t.after(()=>app.close())
  const original=process.env.LOGIS_ARCHIVE_PUBLIC_KEYS
  t.after(()=>{if(original===undefined)delete process.env.LOGIS_ARCHIVE_PUBLIC_KEYS;else process.env.LOGIS_ARCHIVE_PUBLIC_KEYS=original})
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  const pem=publicKey.export({format:'pem',type:'spki'})
  const operators=['Wave','Orange Money','MTN Money','Moov Money']
  process.env.LOGIS_ARCHIVE_PUBLIC_KEYS=JSON.stringify({1:Object.fromEntries(operators.map(name=>[name,{Collecte:pem}]))})
  const state=async()=>(await req('GET','/api/state?photos=0')).data
  const before=await state()
  for(const operator of operators){
    const p=before.payments.find(p=>p.method===operator)
    const details={operator,wallet:'Collecte',event:p.reference,date:p.date,gross:p.amount,fees:150,proof:'Relevé 42',expires:'2000-01-01'}
    const send=d=>req('POST','/api/caseFiles',{caseType:'operatorArchive',linkedId:p.id,stage:'review',details:d,evidence:'Relevé 42'})
    assert.equal((await send(details)).status,422)
    const wrongAgency=sign(null,archiveMessage(details,p.receipt,2),privateKey).toString('base64')
    assert.equal((await send({...details,signature:wrongAgency})).status,422)
    details.signature=sign(null,archiveMessage(details,p.receipt,1),privateKey).toString('base64')
    assert.equal((await send({...details,wallet:'Compte non déclaré'})).status,422)
    const altered=await send({...details,fees:151})
    assert.equal(altered.status,422)
    assert.match(altered.data.error,/Signature opérateur invalide/)
    const valid=await send(details)
    assert.equal(valid.status,201,valid.data.error)
    assert.match(valid.data.metrics.Provenance,/vérifiée/)
    assert.match(valid.data.metrics.Option,/non réactivée/)
    const duplicate=await send(details)
    assert.equal(duplicate.status,422)
    assert.ok(duplicate.data.error.includes(p.receipt))
    const refused=await req('POST','/api/payments',{leaseId:p.leaseId,date:p.date,month:p.month,amount:1,method:operator,agent:'Manager'},'refus-'+p.id)
    assert.equal(refused.status,422)
    assert.match(refused.data.error,/espèces, virement ou chèque/)
  }
  const after=await state()
  assert.equal(after.caseFiles.filter(c=>c.caseType==='operatorArchive').length,4)
  for(const k of ['payments','reconciliations','payouts','lots'])assert.deepEqual(after[k],before[k],k)
})

test('EX401, EX415, EX418, EX421–423, EX428, EX432, EX433, EX437 et EX438 • deux loyers, mandat modifié, charges et reversements',async t=>{
  const {app,req}=await agencyApp()
  t.after(()=>app.close())
  const day=new Date().toISOString().slice(0,10)
  const previous=new Date(Date.parse(day)-86400000).toISOString().slice(0,10)
  const period={start:previous,end:(Number(day.slice(0,4))+1)+'-12-31'}
  const create=async(kind,body,key)=>{
    const res=await req('POST','/api/'+kind,body,key)
    assert.equal(res.status,201,kind+' · '+res.data.error)
    return res.data
  }
  const report=async()=>{
    const result=await req('GET','/api/accounting?from='+previous+'&to='+day)
    assert.equal(result.status,200)
    return result.data
  }
  const {id:ownerId}=await create('contacts',{name:'Bailleur du Parc',phone:'0101010101',role:'Propriétaire'})
  const mandate=await create('mandates',{...period,ownerId,commission:10})
  const open={date:day,desk:'Guichet du Parc',openingBalance:5000,status:'Ouverte'}
  const desk=await create('cashboxes',open)
  const rent=async(name,date,method)=>{
    const {id:tenantId}=await create('contacts',{name:'Preneur '+name,phone:name==='Parc A'?'0202020202':'0303030303',role:'Locataire'})
    const {id:propertyId}=await create('properties',{name,type:'Villa',city:'Abidjan',address:'Cocody',rooms:2,ownerId,rent:100000})
    const {id:leaseId}=await create('leases',{...period,tenantId,propertyId,rent:100000,deposit:0,advance:0,dueDay:1})
    return create('payments',{leaseId,date,month:date.slice(0,7),amount:100000,method,reference:name,agent:'Direction'},'paiement-'+name)
  }
  const a=await rent('Parc A',previous,'Virement')
  const update=await req('PATCH','/api/mandates/'+mandate.id,{commission:7.5})
  assert.equal(update.status,200,update.data.error)
  const b=await rent('Parc B',day,'Espèces')
  assert.equal(b.snapshot.mandate.id,a.snapshot.mandate.id)
  assert.equal(a.snapshot.mandate.commission,10)
  assert.equal(b.snapshot.mandate.commission,7.5)
  const owner=r=>r.ownerBalances.find(o=>o.ownerId===ownerId)
  assert.equal(owner(await report()).confirmedBalance,0)
  const transfer=(p,amount,reference,date=day)=>({paymentId:p.id,method:'Espèces',date,amount,reference})
  const denied=async(body,status)=>{
    const r=await req('POST','/api/payouts',body)
    assert.equal(r.status,status,r.data.error)
  }
  await denied(transfer(a,50000,'Sans contrôle'),422)
  for(const p of [a,b])await create('reconciliations',{date:day,reference:'Contrôle '+p.receipt,paymentId:p.id,amount:p.amount})
  await denied(transfer(a,100,'Antidaté',previous),422)
  await create('expenses',{date:day,amount:10000,method:'Espèces',category:'Autre',imputer:'Propriétaire',propertyId:a.snapshot.property.id,reference:'Entretien 1',vendor:'Entretien',agent:'Direction'})
  assert.equal(owner(await report()).confirmedBalance,172500)
  const paid=await create('payouts',transfer(a,90000,'RV-1'),'payout-a')
  assert.equal(paid.cashDesk,open.desk)
  assert.equal(paid.commission,10000)
  const replay=await req('POST','/api/payouts',transfer(a,90000,'RV-1'),'payout-a')
  assert.equal(replay.data.id,paid.id)
  await denied(transfer(b,500,' rv - 1 '),409)
  await denied(transfer(b,82501,'RV-2'),409)
  await create('payouts',{...transfer(b,82500,'RV-2'),method:'Virement'})
  const final=await report()
  const balance=owner(final)
  assert.equal(balance.collected,200000)
  assert.equal(balance.commissions,17500)
  assert.equal(balance.ownerExpenses,10000)
  assert.equal(balance.payouts,172500)
  assert.equal(balance.netAvailable,0)
  assert.equal(balance.confirmedBalance,0)
  const income=final.entries.filter(e=>[a.receipt,b.receipt].includes(e.piece)&&e.account==='706100')
  assert.equal(income.reduce((s,e)=>s+e.credit,0),17500)
  assert.equal(final.trialBalance.totals.debit,final.trialBalance.totals.credit)
  const closed=await req('PUT','/api/cashboxes/'+desk.id,{...open,status:'Clôturée',countedBalance:5000})
  assert.equal(closed.status,200)
  assert.equal(closed.data.cashPayouts,90000)
  assert.equal(closed.data.variance,0)
})
