import { termBalances } from './rent-due.mjs'
import { ownerForTerm } from './owner-transfer.mjs'
import { PAYMENT_METHODS, confirmedOwnerBalances, rejectedChecks, postedExpense } from './finance.mjs'
// SYSCOHADA accounting engine & expense validation for ImmoVia (Côte d'Ivoire, integer FCFA).

export const expenseSchema = Object.freeze({
  expenses: 'date category imputer amount method reference vendor propertyId? leaseId? notes? agent'
})

export const EXPENSE_CATEGORIES = Object.freeze([
  'Entretien & Réparations',
  'Charges locatives',
  'Taxes & Impôts fonciers',
  'Assurance',
  'Frais bancaires & Mobile Money',
  'Honoraires & Frais de gestion',
  'Autre'
])

export const EXPENSE_IMPUTERS = Object.freeze([
  'Propriétaire',
  'Agence',
  'Locataire'
])

export const EXPENSE_METHODS = PAYMENT_METHODS

const CHANNELS = Object.freeze([
  'Espèces',
  'Wave',
  'Orange Money',
  'MTN Money',
  'Moov Money',
  'Paystack',
  'Virement',
  'Chèque'
])

const AGENCY_EXPENSE_ACCOUNTS = Object.freeze({
  'Entretien & Réparations': ['624100', 'Entretien et réparations'],
  'Charges locatives': ['605000', 'Charges locatives et fournitures'],
  'Taxes & Impôts fonciers': ['635000', 'Taxes et impôts fonciers'],
  'Assurance': ['625000', 'Primes d’assurance'],
  'Frais bancaires & Mobile Money': ['627000', 'Frais bancaires et Mobile Money'],
  'Honoraires & Frais de gestion': ['632400', 'Honoraires et frais de gestion'],
  'Autre': ['658000', 'Autres charges d’exploitation']
})

const JOURNALS = Object.freeze({
  EN: 'Encaissements',
  CA: 'Cautions',
  RE: 'Restitutions',
  RV: 'Reversements',
  DE: 'Dépenses'
})

const normRef = s => String(s ?? '').normalize('NFKC').replace(/\s+/gu, '').toUpperCase()
const isIsoDate = v =>
  typeof v === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v

export function validateExpense(row, { get, list, check, actor, old }) {
  const today = new Date().toISOString().slice(0, 10)
  check(EXPENSE_CATEGORIES.includes(row.category), 'Catégorie de dépense invalide.')
  check(EXPENSE_IMPUTERS.includes(row.imputer), 'Imputation comptable invalide.')
  check(EXPENSE_METHODS.includes(row.method), 'Mode de règlement non reconnu.')
  check(isIsoDate(row.date), 'Date de dépense invalide.')
  check(row.date <= today, 'La date de dépense ne peut pas être future.')
  check(Number.isSafeInteger(row.amount) && row.amount > 0, 'Montant positif en francs CFA requis.')

  check(typeof row.vendor === 'string', 'Fournisseur ou bénéficiaire requis.')
  row.vendor = row.vendor.trim()
  check(row.vendor.length > 0 && row.vendor.length <= 150, 'Fournisseur requis, 150 caractères maximum.')

  check(typeof row.reference === 'string', 'Référence du justificatif requise.')
  row.reference = row.reference.trim()
  check(normRef(row.reference).length > 0 && row.reference.length <= 160, 'Référence du justificatif requise, 160 caractères maximum.')

  const existing = list('expenses') || []
  const refKey = normRef(row.reference)
  check(!existing.some(r => r.id !== row.id && normRef(r.reference) === refKey), 'Référence déjà utilisée pour une dépense.', 409)

  if (row.propertyId != null) {
    const property = get('properties', row.propertyId)
    row.ownerId = ownerForTerm(property,row.date.slice(0,7),row.date)
  }

  if (row.leaseId != null) {
    const lease = get('leases', row.leaseId)
    if (row.propertyId != null) {
      check(lease.propertyId === row.propertyId, 'Le bien ne correspond pas au bail sélectionné.')
    } else {
      row.propertyId = lease.propertyId
      row.ownerId = ownerForTerm(get('properties', lease.propertyId),row.date.slice(0,7),row.date)
    }
  }

  if (row.imputer === 'Locataire') check(row.leaseId!=null,'Sélectionnez le bail du locataire à débiter.')
  if (row.imputer === 'Propriétaire') {
    check(row.propertyId != null || row.leaseId != null, 'Sélectionnez un bien ou un bail pour imputer la dépense au propriétaire.')
  }

  row.actor = actor
  row.createdAt = old?.createdAt || row.createdAt || new Date().toISOString()
}

function treasuryAccount(method) {
  if (method === 'Espèces') return ['571000', 'Caisse Espèces']
  if (method === 'Virement' || method === 'Chèque') return ['521100', 'Banque (Virements & Chèques)']
  return ['521200', 'Mobile Money & Paystack']
}

function nextMonth(ym) {
  const [y, m] = ym.split('-').map(Number)
  return m === 12
    ? `${String(y + 1).padStart(4, '0')}-01`
    : `${String(y).padStart(4, '0')}-${String(m + 1).padStart(2, '0')}`
}

function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86400000)
}

// Les numéros d'origine restent au journal. Un plan d'export personnalisé
// entre en vigueur au visa et doit couvrir tous les comptes de la période.
function fecAccounts(files,entries) {
  const plans=files.filter(c=>c.caseType==='ledgerMapping'&&c.stage==='approved')
  if(!plans.length)return {custom:false,errors:[]}
  const mapping=new Map(),errors=new Set()
  for(const plan of plans){
    const sources=plan.details.accounts.split(',').map(s=>s.normalize('NFKC').replace(/\s+/g,'').toUpperCase())
    const targets=plan.details.targets.split(',').map(s=>s.normalize('NFKC').replace(/\s+/g,''))
    sources.forEach((account,i)=>{
      if(!/^[1-9]\d{1,11}$/.test(targets[i]||''))errors.add('Compte cible invalide pour '+account)
      else if(mapping.has(account)&&mapping.get(account)!==targets[i])errors.add('Correspondances contradictoires pour '+account)
      else mapping.set(account,targets[i])
    })
  }
  for(const e of entries){
    if(!mapping.has(e.account))errors.add('Compte sans correspondance SYSCOHADA · '+e.account)
    else e.exportAccount=mapping.get(e.account)
  }
  return {custom:true,errors:[...errors]}
}

export function buildAccountingReport(state, options = {}) {
  const today = isIsoDate(options.today) ? options.today : new Date().toISOString().slice(0, 10)
  const from = isIsoDate(options.from) ? options.from : today.slice(0, 7) + '-01'
  const to = isIsoDate(options.to) ? options.to : today

  const contacts = new Map((state.contacts || []).map(c => [c.id, c]))
  const properties = new Map((state.properties || []).map(p => [p.id, p]))
  const leases = new Map((state.leases || []).map(l => [l.id, l]))

  const inRange = d => typeof d === 'string' && d >= from && d <= to

  const leaseContext = leaseId => {
    const lease = leases.get(leaseId)
    const property = lease ? properties.get(lease.propertyId) : null
    const tenant = lease ? contacts.get(lease.tenantId) : null
    const owner = property ? contacts.get(property.ownerId) : null
    return { lease, property, tenant, owner }
  }

  const entries = []
  let seq = 0
  const pushEntry = ({ date, journal, piece, account, accountLabel, label, debit = 0, credit = 0, thirdParty = '', channel = '' }) => {
    if (!debit && !credit) return
    seq += 1
    entries.push({
      id: `${journal}-${seq}`,
      date,
      journal,
      journalLabel: JOURNALS[journal] || journal,
      piece: piece || '',
      account,
      accountLabel,
      label,
      debit,
      credit,
      thirdParty,
      channel
    })
  }

  const treasuryMap = new Map(CHANNELS.map(c => [c, { channel: c, inflows: 0, outflows: 0, net: 0 }]))
  const addTreasury = (channel, inflow, outflow) => {
    const key = channel || 'Autre'
    if (!treasuryMap.has(key)) treasuryMap.set(key, { channel: key, inflows: 0, outflows: 0, net: 0 })
    const row = treasuryMap.get(key)
    row.inflows += inflow
    row.outflows += outflow
    row.net = row.inflows - row.outflows
  }

  const ownerMap = new Map()
  for (const c of contacts.values()) {
    if (c.role === 'Propriétaire') {
      ownerMap.set(c.id, {
        ownerId: c.id,
        ownerName: c.name,
        collected: 0,
        commissions: 0,
        payouts: 0,
        ownerExpenses: 0,
        netAvailable: 0
      })
    }
  }
  const ensureOwner = (ownerId, fallbackName) => {
    if (!ownerId) return null
    if (!ownerMap.has(ownerId)) {
      ownerMap.set(ownerId, {
        ownerId,
        ownerName: fallbackName || contacts.get(ownerId)?.name || `Propriétaire #${ownerId}`,
        collected: 0,
        commissions: 0,
        payouts: 0,
        ownerExpenses: 0,
        netAvailable: 0
      })
    }
    return ownerMap.get(ownerId)
  }

  let totalCollected = 0
  let totalRejected = 0
  let totalCommissions = 0
  let totalPayouts = 0

  const rejected=rejectedChecks(state.caseFiles)
  // 1. Payments (EN)
  for (const p of state.payments || []) {
    const rejection=p.method==='Chèque'?rejected.get(p.id):undefined
    if (!inRange(p.date) && !inRange(rejection)) continue
    const ctx = p.snapshot || leaseContext(p.leaseId)
    const tenantName = ctx.tenant?.name || ''
    const ownerName = ctx.owner?.name || ''
    const ownerId = ctx.owner?.id ?? ctx.property?.ownerId
    const propertyName = ctx.property?.name || ''
    const piece = p.receipt || `PAY-${p.id}`
    const [tAcc, tLabel] = treasuryAccount(p.method)
    const mandate = p.snapshot?.mandate
    const fee = mandate && Number.isFinite(mandate.commission)
      ? Math.round(p.amount * mandate.commission / 100)
      : 0
    const net = p.amount - fee
    // Conserver les deux dates au journal, même si la période choisie
    // ne comprend que le retour de banque. Aucune écriture en base.
    function record(date, correction) {
      if(!inRange(date))return
      const sign=correction?-1:1
      const line=(account,accountLabel,label,value,thirdParty)=>pushEntry({
        date,journal:'EN',piece,account,accountLabel,thirdParty,channel:p.method,
        label:correction?'Rejet de chèque · '+label:label,
        debit:Math.max(0,sign*value),credit:Math.max(0,-sign*value)
      })
      line(tAcc,tLabel,`Encaissement loyer ${p.month || ''}${propertyName ? ' · ' + propertyName : ''}`.trim(),p.amount,tenantName)
      line('467100','Propriétaires mandants',`Quote-part mandant · Loyer ${p.month || ''}`.trim(),-net,ownerName)
      if(fee>0)line('706100','Honoraires de gestion locative',`Honoraires de gestion (${mandate.commission} %)`,-fee,ownerName)
      if(correction)totalRejected+=p.amount
      totalCollected+=sign*p.amount
      totalCommissions+=sign*fee
      addTreasury(p.method,correction?0:p.amount,correction?p.amount:0)
      const ow=ensureOwner(ownerId,ownerName)
      if(ow){
        ow.collected+=sign*p.amount
        ow.commissions+=sign*fee
      }
    }
    record(p.date,false)
    if(rejection)record(rejection,true)
  }

  // 2. Deposits (CA)
  for (const d of state.deposits || []) {
    if (!inRange(d.date)) continue
    const { property, tenant } = leaseContext(d.leaseId)
    const tenantName = tenant?.name || ''
    const piece = d.reference || `CA-${d.id}`
    const [tAcc, tLabel] = treasuryAccount(d.method)

    pushEntry({
      date: d.date,
      journal: 'CA',
      piece,
      account: tAcc,
      accountLabel: tLabel,
      label: `Dépôt de garantie reçu${property ? ' · ' + property.name : ''}`,
      debit: d.amount,
      thirdParty: tenantName,
      channel: d.method
    })
    pushEntry({
      date: d.date,
      journal: 'CA',
      piece,
      account: '165100',
      accountLabel: 'Dépôts et cautionnements reçus',
      label: `Caution locataire · Bail n° ${d.leaseId}`,
      credit: d.amount,
      thirdParty: tenantName,
      channel: d.method
    })

    addTreasury(d.method, d.amount, 0)
  }

  // Le décompte est une réaffectation de dette, sans flux de trésorerie.
  // Les fonds de réparation attendent une affectation documentée : ils ne
  // constituent pas des honoraires pour l’agence.
  for(const s of state.settlements || []){
    if(!inRange(s.date)||!Number.isSafeInteger(s.retained)||s.retained<=0)continue
    const tenant=s.snapshot?.tenant||leaseContext(s.leaseId).tenant
    const common={date:s.date,journal:'RE',piece:s.reference||'DC-'+s.id,
      thirdParty:tenant?.name||'',label:'Retenue de sortie · Bail n° '+s.leaseId}
    pushEntry({...common,account:'165100',accountLabel:'Dépôts et cautionnements reçus',debit:s.retained})
    pushEntry({...common,account:'467200',accountLabel:'Fonds de tiers · réparations à affecter',credit:s.retained})
  }

  // 3. Returns (RE)
  for (const r of state.returns || []) {
    if (!inRange(r.date)) continue
    const { property, tenant } = leaseContext(r.leaseId)
    const tenantName = tenant?.name || ''
    const piece = r.reference || `RE-${r.id}`
    const [tAcc, tLabel] = treasuryAccount(r.method)

    if (r.type === 'Restitution') {
      pushEntry({
        date: r.date,
        journal: 'RE',
        piece,
        account: '165100',
        accountLabel: 'Dépôts et cautionnements reçus',
        label: `Restitution dépôt de garantie · Bail n° ${r.leaseId}`,
        debit: r.amount,
        thirdParty: tenantName,
        channel: r.method
      })
      pushEntry({
        date: r.date,
        journal: 'RE',
        piece,
        account: tAcc,
        accountLabel: tLabel,
        label: `Remboursement caution${property ? ' · ' + property.name : ''}`,
        credit: r.amount,
        thirdParty: tenantName,
        channel: r.method
      })
      addTreasury(r.method, 0, r.amount)
    } else {
      pushEntry({
        date: r.date,
        journal: 'RE',
        piece,
        account: tAcc,
        accountLabel: tLabel,
        label: `Complément dégradations encaissé${property ? ' · ' + property.name : ''}`,
        debit: r.amount,
        thirdParty: tenantName,
        channel: r.method
      })
      pushEntry({
        date: r.date,
        journal: 'RE',
        piece,
        account: '467200',
        accountLabel: 'Fonds de tiers · réparations à affecter',
        label: `Complément sortie locataire · Bail n° ${r.leaseId}`,
        credit: r.amount,
        thirdParty: tenantName,
        channel: r.method
      })
      addTreasury(r.method, r.amount, 0)
    }
  }

  // 4. Payouts (RV)
  for (const po of state.payouts || []) {
    if (!inRange(po.date)) continue
    const owner = contacts.get(po.ownerId)
    const ownerName = owner?.name || ''
    const piece = po.reference || `RV-${po.id}`
    const [tAcc, tLabel] = treasuryAccount(po.method)

    pushEntry({
      date: po.date,
      journal: 'RV',
      piece,
      account: '467100',
      accountLabel: 'Propriétaires mandants',
      label: `Reversement mandant${po.receipt ? ' · ' + po.receipt : ''}`,
      debit: po.amount,
      thirdParty: ownerName,
      channel: po.method
    })
    pushEntry({
      date: po.date,
      journal: 'RV',
      piece,
      account: tAcc,
      accountLabel: tLabel,
      label: `Décaissement reversement${po.receipt ? ' · ' + po.receipt : ''}`,
      credit: po.amount,
      thirdParty: ownerName,
      channel: po.method
    })

    addTreasury(po.method, 0, po.amount)
    totalPayouts += po.amount
    const ow = ensureOwner(po.ownerId, ownerName)
    if (ow) ow.payouts += po.amount
  }

  // 5. Expenses (DE)
  let totalExpenses = 0
  for (const ex of state.expenses || []) {
    if (!postedExpense(ex) || !inRange(ex.date)) continue
    totalExpenses += ex.amount
    const property = ex.propertyId ? properties.get(ex.propertyId) : null
    const lease = ex.leaseId ? leases.get(ex.leaseId) : null
    const ownerId = ex.ownerId ?? property?.ownerId
    const owner = ownerId ? contacts.get(ownerId) : null
    const tenant = lease ? contacts.get(lease.tenantId) : null
    const piece = ex.reference || `DE-${ex.id}`
    const [tAcc, tLabel] = treasuryAccount(ex.method)

    let dAcc, dLabel, thirdParty
    if (ex.imputer === 'Propriétaire') {
      dAcc = '467100'
      dLabel = 'Propriétaires mandants'
      thirdParty = owner ? `${owner.name} (${ex.vendor})` : ex.vendor
      const ow = ensureOwner(ownerId, owner?.name)
      if (ow) ow.ownerExpenses += ex.amount
    } else if (ex.imputer === 'Locataire') {
      dAcc = '411200'
      dLabel = 'Locataires — Charges récupérables'
      thirdParty = tenant ? `${tenant.name} (${ex.vendor})` : ex.vendor
    } else {
      ;[dAcc, dLabel] = AGENCY_EXPENSE_ACCOUNTS[ex.category] || ['658000', 'Autres charges d’exploitation']
      thirdParty = ex.vendor
    }

    const scopeLabel = property ? ` · ${property.name}` : ''
    pushEntry({
      date: ex.date,
      journal: 'DE',
      piece,
      account: dAcc,
      accountLabel: dLabel,
      label: `${ex.category}${scopeLabel}`,
      debit: ex.amount,
      thirdParty,
      channel: ex.method
    })
    pushEntry({
      date: ex.date,
      journal: 'DE',
      piece,
      account: tAcc,
      accountLabel: tLabel,
      label: `Règlement dépense · ${ex.vendor}`,
      credit: ex.amount,
      thirdParty: ex.vendor,
      channel: ex.method
    })

    addTreasury(ex.method, 0, ex.amount)
  }

  entries.sort((a, b) => a.date.localeCompare(b.date) || a.journal.localeCompare(b.journal) || a.piece.localeCompare(b.piece))

  // Trial Balance (Balance générale)
  const accountMap = new Map()
  for (const e of entries) {
    if (!accountMap.has(e.account)) {
      accountMap.set(e.account, { account: e.account, label: e.accountLabel, debit: 0, credit: 0, debitBalance: 0, creditBalance: 0 })
    }
    const acc = accountMap.get(e.account)
    acc.debit += e.debit
    acc.credit += e.credit
  }
  const trialRows = [...accountMap.values()]
    .sort((a, b) => a.account.localeCompare(b.account))
    .map(row => ({
      ...row,
      debitBalance: row.debit > row.credit ? row.debit - row.credit : 0,
      creditBalance: row.credit > row.debit ? row.credit - row.debit : 0
    }))
  const trialTotals = trialRows.reduce(
    (t, r) => ({
      debit: t.debit + r.debit,
      credit: t.credit + r.credit,
      debitBalance: t.debitBalance + r.debitBalance,
      creditBalance: t.creditBalance + r.creditBalance
    }),
    { debit: 0, credit: 0, debitBalance: 0, creditBalance: 0 }
  )

  // Income Statement (Compte de résultat agence)
  const revenues = trialRows
    .filter(r => r.account.startsWith('7'))
    .map(r => ({ account: r.account, label: r.label, amount: r.credit - r.debit }))
  const charges = trialRows
    .filter(r => r.account.startsWith('6'))
    .map(r => ({ account: r.account, label: r.label, amount: r.debit - r.credit }))
  const totalRevenues = revenues.reduce((s, r) => s + r.amount, 0)
  const totalCharges = charges.reduce((s, r) => s + r.amount, 0)
  const netResult = totalRevenues - totalCharges
  const commissionRevenue = revenues.find(r => r.account === '706100')?.amount || 0
  const tvaEstimate = Math.round(commissionRevenue * 18 / 100)

  // Treasury summary
  const treasuryRows = [...treasuryMap.values()]
  const treasuryTotals = treasuryRows.reduce(
    (t, r) => ({ inflows: t.inflows + r.inflows, outflows: t.outflows + r.outflows, net: t.net + r.net }),
    { inflows: 0, outflows: 0, net: 0 }
  )

  // Owner balances
  const confirmed = confirmedOwnerBalances(state,to)
  const ownerBalances = [...ownerMap.values()]
    .map(o => ({ ...o, confirmedBalance:confirmed.get(o.ownerId)||0, netAvailable: o.collected - o.commissions - o.payouts - o.ownerExpenses }))
    .sort((a, b) => b.collected - a.collected || b.netAvailable - a.netAvailable || a.ownerName.localeCompare(b.ownerName))

  // Arrêté à la fin de la période, sans anticiper les échéances futures.
  const asOf=to<today?to:today
  const paidByLeaseMonth = new Map()
  for (const p of state.payments || []) {
    if (p.method==='Chèque' && rejected.get(p.id)<=asOf) continue
    if (typeof p.date === 'string' && p.date <= asOf && p.month) {
      const k = `${p.leaseId}:${p.month}`
      paidByLeaseMonth.set(k, (paidByLeaseMonth.get(k) || 0) + p.amount)
    }
  }

  const netTerms=termBalances({leases:[...leases.values()],caseFiles:state.caseFiles||[]})
  const todayYm = asOf.slice(0, 7)
  const receivableRows = []
  const receivableTotals = { b0_30: 0, b31_60: 0, b60plus: 0, total: 0 }

  for (const lease of leases.values()) {
    if (!isIsoDate(lease.start) || !isIsoDate(lease.end)) continue
    const startYm = lease.start.slice(0, 7)
    const endYm = lease.end.slice(0, 7) < todayYm ? lease.end.slice(0, 7) : todayYm
    if (startYm > endYm) continue

    const property=properties.get(lease.propertyId)
    const tenant=contacts.get(lease.tenantId)
    const byOwner=new Map()
    for (let ym = startYm; ym <= endYm; ym = nextMonth(ym)) {
      const rawDue = `${ym}-${String(lease.dueDay || 5).padStart(2, '0')}`
      const dueDate = rawDue < lease.start ? lease.start : rawDue > lease.end ? lease.end : rawDue
      if (dueDate >= asOf) continue
      const paid = paidByLeaseMonth.get(`${lease.id}:${ym}`) || 0
      const unpaid = Math.max(0, (netTerms[lease.id+'/'+ym]??lease.rent) - paid)
      if (!unpaid) continue
      const daysLate = daysBetween(dueDate, asOf)
      const bucket=daysLate<=30?'b0_30':daysLate<=60?'b31_60':'b60plus'
      // Ne pas réattribuer un arriéré de l’ancien bailleur au nouveau titulaire.
      const ownerId=property&&ownerForTerm(property,ym,asOf)
      if(!byOwner.has(ownerId))byOwner.set(ownerId,{
        leaseId:lease.id,tenantId:lease.tenantId,tenantName:tenant?.name||`Locataire #${lease.tenantId}`,
        propertyId:lease.propertyId,propertyName:property?.name||`Bien #${lease.propertyId}`,
        ownerId,ownerName:contacts.get(ownerId)?.name||'',
        b0_30:0,b31_60:0,b60plus:0,total:0,maxDaysLate:daysLate,unpaidMonths:0,oldestDue:dueDate
      })
      const row=byOwner.get(ownerId)
      row[bucket]+=unpaid
      row.total+=unpaid
      row.unpaidMonths++
      receivableTotals[bucket]+=unpaid
      receivableTotals.total+=unpaid
    }
    receivableRows.push(...byOwner.values())
  }
  receivableRows.sort((a, b) => b.maxDaysLate - a.maxDaysLate || b.total - a.total)

  return {
    period: { from, to, today },
    fec:fecAccounts(state.caseFiles||[],entries),
    kpis: {
      totalCollected,
      totalCommissions,
      totalExpenses,
      totalPayouts,
      treasuryNet: treasuryTotals.net,
      netResult,
      totalReceivables: receivableTotals.total
    },
    entries,
    trialBalance: { rows: trialRows, totals: trialTotals },
    incomeStatement: { revenues, charges, totalRevenues, totalCharges, netResult, commissionRevenue, tvaEstimate },
    treasury: { channels: treasuryRows, totals: treasuryTotals, totalRejected },
    ownerBalances,
    agedReceivables: { asOf, rows: receivableRows, totals: receivableTotals }
  }
}
