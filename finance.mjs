// The store calls this validator inside BEGIN IMMEDIATE. Payment snapshots
// retain the commission and owner even when the property changes hands.
// Réservé aux nouvelles écritures. Les justificatifs historiques restent lisibles.
export const PAYMENT_METHODS = Object.freeze(['Espèces','Virement','Chèque'])
export const financeSchema = Object.freeze({
  reconciliations:'paymentId date reference amount',
  payouts:'paymentId date reference amount method'
})

// Le rejet est une décision visée, conservée après clôture. Le reçu reste intact.
export function rejectedChecks(files=[],cutoff='9999-12-31'){
  return new Map(files.filter(c=>c.caseType==='checkDeposit'&&
    (c.stage==='approved'||(c.stage==='archived'&&c.approvedBy))&&
    c.details?.result==='Rejeté'&&c.details.date<=cutoff).map(c=>[c.linkedId,c.details.date]))
}

// Sur une copie de lecture seulement, invalider aussi les quittances dont le
// solde supposait le règlement d'un chèque antérieur sur la même échéance.
export function projectCheckReturns(state){
  const rejected=rejectedChecks(state.caseFiles)
  if(!rejected.size)return
  const key=p=>p.leaseId+'/'+p.month
  const paid=new Map()
  for(const p of state.payments)if(p.method==='Chèque'&&rejected.has(p.id)){
    p.rejectedAt=rejected.get(p.id)
    paid.set(key(p),0)
  }
  const receipts=state.payments.filter(p=>paid.has(key(p))).sort((a,b)=>a.id-b.id)
  for(const p of receipts){
    if(p.rejectedAt)continue
    const term=key(p),sum=paid.get(term)+p.amount
    paid.set(term,sum)
    const balance=(p.snapshot?.netRent??p.snapshot?.lease?.rent)-sum
    if(balance>p.snapshot?.balance)p.correctedBalance=balance
  }
}

// Les anciennes sauvegardes peuvent contenir un rapprochement incomplet.
// Ne jamais financer un reçu invalide avec le solde d’un autre bien.
function proofMatches(p,proof){
  return proof&&proof.amount===p.amount&&proof.date>=p.date&&
    (proof.ownerId==null||proof.ownerId===p.snapshot?.owner?.id)&&
    (proof.method==null||proof.method===p.method)
}

// Les écritures courantes sont définitives dès leur création. Une facture
// explicitement en préparation dans une reprise de données reste hors journal.
export const postedExpense=e=>e.stage!=='draft'&&e.stage!=='review'&&e.status!=='Brouillon'

// Disponible réellement rapproché, toutes périodes et tous biens confondus.
// Un reçu sans taux documenté ne finance jamais le versement d’un autre reçu.
export function ownerMovements(state, cutoff, change) {
  const rejected=rejectedChecks(state.caseFiles,cutoff)
  const proofs=new Map((state.reconciliations||[]).filter(r=>r.date<=cutoff).map(r=>[r.paymentId,r]))
  for(const p of state.payments||[]){
    const proof=proofs.get(p.id)
    const rate=p.snapshot?.mandate?.commission
    const ownerId=p.snapshot?.owner?.id
    if(!ownerId||!proofMatches(p,proof)||
      !Number.isFinite(rate)||rate<0||rate>100)continue
    const rejection=rejected.get(p.id)
    if(rejection<=proof.date)continue
    const net=p.amount-Math.round(p.amount*rate/100)
    change(ownerId,proof.date,net)
    if(rejection)change(ownerId,rejection,-net)
  }
  for(const ex of state.expenses||[])if(postedExpense(ex)&&ex.imputer==='Propriétaire'&&ex.date<=cutoff)change(ex.ownerId,ex.date,-ex.amount)
  for(const po of state.payouts||[])if(po.date<=cutoff)change(po.ownerId,po.date,-po.amount)
}

export function confirmedOwnerBalances(state, cutoff) {
  const balances=new Map()
  ownerMovements(state,cutoff,(id,date,delta)=>balances.set(id,(balances.get(id)||0)+delta))
  return balances
}

export function validateFinance(kind, row, { get, list, check, actor }) {
  check(Number.isSafeInteger(row.paymentId) && row.paymentId > 0, 'Sélectionnez un reçu.')
  const p = get('payments', row.paymentId)
  if(p.method==='Chèque'){
    const rejected=rejectedChecks(list('caseFiles')).has(p.id)
    check(!rejected,'Chèque rejeté. Rapprochement et reversement bloqués.',409)
  }
  check(row.date >= p.date && row.date <= new Date().toISOString().slice(0,10),
    'La date doit être comprise entre le paiement et aujourd’hui.')
  check(Number.isSafeInteger(row.amount) && row.amount > 0, 'Montant positif en francs CFA requis.')
  const key = s => s.normalize('NFKC').replace(/\s+/gu,'').toUpperCase()
  check(key(row.reference).length > 0 && row.reference.length <= 160, 'Référence du justificatif requise, 160 caractères maximum.')
  const existing = list(kind)
  check(!existing.some(r=>key(r.reference)===key(row.reference)), 'Référence déjà utilisée pour cette opération.', 409)
  const { owner, mandate } = p.snapshot||{}
  check(Number.isSafeInteger(owner?.id)&&owner.id>0,'Bailleur absent du reçu. Vérifiez la pièce originale.',409)
  row.actor = actor
  row.createdAt = new Date().toISOString()
  row.ownerId = owner.id
  row.receipt = p.receipt
  if (kind === 'reconciliations') {
    check(!existing.some(r=>r.paymentId===p.id), 'Ce paiement est déjà rapproché.', 409)
    check(row.amount === p.amount, 'Le montant du justificatif ne correspond pas au reçu.')
    row.method = p.method
    return
  }
  const reconciliation = list('reconciliations').find(r=>r.paymentId===p.id)
  check(reconciliation, 'Rapprochez d’abord le paiement.')
  check(proofMatches(p,reconciliation),'Le rapprochement ne correspond pas à ce reçu. Vérifiez le justificatif.',409)
  check(row.date>=reconciliation.date,'Le reversement ne peut pas précéder le rapprochement.')
  check(mandate && Number.isFinite(mandate.commission) && mandate.commission>=0 && mandate.commission<=100,
    'Aucun mandat exploitable sur ce reçu. Reversement bloqué.')
  check(PAYMENT_METHODS.includes(row.method),
    'Mode de reversement non reconnu.')
  row.reconciliationId = reconciliation.id
  row.rate = mandate.commission
  row.commission = Math.round(p.amount * mandate.commission / 100)
  row.net = p.amount - row.commission
  row.previous = existing.filter(r=>r.paymentId===p.id).reduce((sum,r)=>sum+r.amount,0)
  row.balance = row.net - row.previous - row.amount
  check(row.balance>=0,'Le montant dépasse le net disponible après commission et reversements précédents.',409)
  const state={payments:list('payments'),reconciliations:list('reconciliations'),expenses:list('expenses'),payouts:existing,caseFiles:list('caseFiles')}
  const now=new Date().toISOString().slice(0,10)
  // Une recette ultérieure ne peut pas financer un découvert intermédiaire.
  // Grouper par jour évite de supposer un ordre intrajournalier inexistant.
  const changes=new Map([[row.date,0]])
  ownerMovements(state,now,(id,date,delta)=>{
    if(id!==owner.id)return
    const day=date<row.date?row.date:date
    changes.set(day,(changes.get(day)||0)+delta)
  })
  let available=0
  for(const cutoff of [...changes.keys()].sort()){
    available+=changes.get(cutoff)
    check(row.amount<=available,'Disponible mandant insuffisant au '+cutoff+' après dépenses et reversements ('+available+' FCFA).',409)
  }
}

// LOGIS_ARCHIVE_PUBLIC_KEYS = {"1":{"Wave":{"Collecte-A":"clé publique PEM Ed25519"}}}
// Chaque agence et chaque compte ont une entrée explicite. Ne jamais charger
// une clé jointe au CSV. Signature Base64 sur les octets UTF-8 du JSON ci-dessous.
import {createPublicKey, verify} from 'node:crypto'
export function archiveMessage(d,receipt,agencyId) {
  return Buffer.from(JSON.stringify(['LOGIS-ARCHIVE-V1',String(agencyId),d.operator,d.wallet,
    d.event,receipt,d.date,d.gross,d.fees,d.proof,d.expires||'']))
}

export function verifyOperatorArchive(d,receipt,agencyId) {
  const config=process.env.LOGIS_ARCHIVE_PUBLIC_KEYS
  if(!config&&!d.signature)return 'unsigned'
  try{
    const agencies=JSON.parse(config)
    const account=agencies[String(agencyId)]?.[d.operator]
    if(!account||!Object.hasOwn(account,d.wallet)||!d.signature)return 'untrusted'
    const pem=account[d.wallet]
    if(typeof pem!=='string'||!pem.startsWith('-----BEGIN PUBLIC KEY-----'))return 'untrusted'
    const key=createPublicKey(pem)
    const signature=Buffer.from(d.signature,'base64')
    if(key.asymmetricKeyType!=='ed25519'||signature.length!==64||signature.toString('base64')!==d.signature)return 'invalid'
    return verify(null,archiveMessage(d,receipt,agencyId),key,signature)?'verified':'invalid'
  }catch{return 'untrusted'}
}
