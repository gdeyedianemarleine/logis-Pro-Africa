// Registres préparatoires internes. Aucune inscription dans le grand livre,
// aucune confirmation de paiement et aucun contact avec un opérateur.
import {ownerMovements,rejectedChecks} from './finance.mjs'
import {rentDue} from './rent-due.mjs'

const key=v=>String(v??'').normalize('NFKC').replace(/\s/g,'').toUpperCase()
const date=(iso,days)=>new Date(Date.parse(iso)+days*86400000).toISOString().slice(0,10)
const sum=(rows,fn=x=>x.amount)=>rows.reduce((s,r)=>s+fn(r),0)
const row=(label,value,extra={})=>({label,value,...extra})
const book=(register,entries)=>({register,entries})
const active=f=>f.stage==='approved'&&f.application?.automation
const byTime=(a,b)=>a.application.at.localeCompare(b.application.at)||a.id-b.id
const control=(files,type,id)=>files.filter(f=>active(f)&&f.caseType===type&&f.linkedId===id).sort(byTime)
const financial=new Set(['payments','payouts','expenses','deposits','returns','reconciliations','settlements'])
const account=method=>method==='Espèces'?'571000':['Virement','Chèque'].includes(method)?'521100':'Trésorerie historique'
const debit=(label,compte,amount)=>row(label,amount,{compte,debit:amount,credit:0})
const credit=(label,compte,amount)=>row(label,amount,{compte,debit:0,credit:amount})

// Classer par date d’arrêté, puis par application. Archiver le relevé
// ne restitue pas les fonds : seule une reprise explicite les libère.
function statements(files,owner){
  return files.filter(f=>f.caseType==='principalFunds'&&f.linkedId===owner&&
    (active(f)||f.stage==='archived'&&f.approvedBy&&f.application?.automation))
    .sort((a,b)=>a.details.date.localeCompare(b.details.date)||byTime(a,b))
}

function checkCarry(file,{state,check}){
  const previous=statements(state.caseFiles,file.linkedId).filter(f=>f.id!==file.id).at(-1)
  if(!previous)return // première reprise depuis le dossier papier
  const held=previous.application.automation.réserve
  check(file.details.date>=previous.details.date,'Un relevé plus récent est déjà appliqué à ce mandant.',409)
  check((file.details.held??0)===held,'Report de réserve incorrect. Reprendre '+held+' FCFA de réserve initiale et préciser toute reprise.',409)
}

function checkReserve(owner,r,{state,today,check}){
  const history=statements(state.caseFiles,owner)
  if(!history.length)return
  // Une rentrée ultérieure ne doit pas masquer une entame intermédiaire.
  // Les dates antérieures alimentent seulement le solde d’ouverture.
  const days=new Map([[r.date,0]]),reserves=new Map()
  const effective=date=>date<r.date?r.date:date
  for(const statement of history){
    const day=effective(statement.details.date)
    reserves.set(day,statement.application.automation.réserve)
    days.set(day,0)
  }
  ownerMovements(state,today,(id,date,delta)=>{
    if(id!==owner)return
    const day=effective(date)
    days.set(day,(days.get(day)||0)+delta)
  })
  let balance=0,held=0
  for(const day of [...days.keys()].sort()){
    balance+=days.get(day)
    if(reserves.has(day))held=reserves.get(day)
    if(held)check(balance-r.amount>=held,'Réserve du mandant à conserver au '+day+' ('+held+' FCFA).',409)
  }
}

// Les numéros imprimés au registre identifient explicitement la pièce.
// Une opération sans rattachement ne consomme jamais le budget d’un autre dossier.
function downstream(kind,r,old,{state,check}){
  const docs=state.caseFiles.filter(active)
  const latest=(type,id)=>control(docs,type,id).at(-1)
  const require=(ok,msg)=>check(ok,msg,409)
  const match=(a,b)=>key(a)===key(b)
  if(kind==='leases'&&old){
    const policy=latest('leaseEntryPolicy',r.id)
    if(policy){
      require(old.propertyId===r.propertyId&&old.tenantId===r.tenantId,'Destination et parties du profil d’entrée déjà visées.')
      require((old.advance===r.advance||r.advance===policy.details.advance)&&(old.deposit===r.deposit||r.deposit===policy.details.deposit),'Montants différents de la version visée à l’entrée.')
    }
    for(const c of control(docs,'leaseRevision',r.id))
      require(r.start<=c.details.effective&&r.end>=c.details.effective,'Un avenant appliqué sortirait du bail.')
    if(latest('leaseRegistration',r.id))
      require(old.start===r.start&&old.tenantId===r.tenantId&&old.propertyId===r.propertyId,'Début et parties du contrat enregistré verrouillés.')
    const actual=latest('leaseNotice',r.id)?.details.actual
    if(actual)require(r.start<=actual&&actual<=r.end,'La remise effective des clés doit rester couverte par le bail.')
    if(latest('leaseTermCheck',r.id))require(old.dueDay===r.dueDay,'Jour d’appel déjà fixé sur un terme appliqué.')
  }
  if(kind==='leases'&&(!old||old.propertyId!==r.propertyId||old.start!==r.start))
    for(const c of control(docs,'chargeClosure',r.propertyId)){
      const x=c.application.automation.entries[0]
      require(r.start<x.début||r.start>x.fin,'Entrée en période de fermeture. Première reprise le '+x.reprise+'.')
    }
  if(kind==='deposits'||kind==='settlements'||kind==='returns'){
    const plan=latest('leaseRefundPlan',r.leaseId)
    if(plan){
      const {first,second,kind:reason,cost}=plan.details
      const hold=reason==='Dommage imputé'?cost:0
      const deposit=state.deposits.find(x=>x.leaseId===r.leaseId)
      if(kind==='deposits')require(r.amount===deposit.amount,'Dépôt déjà ventilé. Réviser le plan de restitution.')
      if(kind==='settlements'){
        require(r.amount===hold&&r.refund>=first+second,'Retenue ou fractions différentes du plan de restitution.')
        r.refundPlan={caseId:plan.id,qualification:reason,proof:plan.details.proof||'',fractions:[first,second],unplanned:r.refund-first-second}
      }
      if(kind==='returns'&&r.type==='Restitution'){
        // Le règlement est unique. Le reliquat du décompte reste distinct
        // des deux fractions proposées et ne crée aucun second paiement.
        const settlement=state.settlements.find(x=>x.leaseId===r.leaseId)
        const remainder=settlement?.refundPlan?.unplanned??plan.application.result.values['Reste à planifier']
        require(settlement?.refund===r.amount&&Number.isSafeInteger(remainder)&&remainder>=0&&
          r.amount===first+second+remainder,'Le décompte ne correspond pas aux fractions et au reliquat du dépôt.')
        r.refundPlanId=plan.id
        r.refundBreakdown={fractions:[first,second],remainder}
      }
    }
  }
  if(kind==='caseFiles'&&['review','approved'].includes(r.stage)){
    const d=r.details,id=r.linkedId
    if(r.caseType==='leaseTermCheck'){
      const revision=control(docs,'leaseRevision',id).filter(c=>c.details.effective<=d.period)
        .sort((a,b)=>a.details.effective.localeCompare(b.details.effective)).at(-1)
      if(revision){
        r.metrics['Avenant de début de terme']=revision.details.agreement+' · '+revision.details.effective
        r.metrics['Variation mensuelle à l’ouverture']=revision.details.rent-revision.application.result.values['Tarif antérieur']
      }
    }
    if(r.caseType==='chargeOccupancy'){
      const closed=new Set()
      for(const c of control(docs,'chargeClosure',id)){
        const x=c.application.automation.entries[0]
        const start=Math.max(Date.parse(d.start),Date.parse(x.début))
        const end=Math.min(Date.parse(d.end),Date.parse(x.fin))
        for(let i=start;i<=end;i+=86400000)closed.add(i)
      }
      if(closed.size){
        const open=1+(Date.parse(d.end)-Date.parse(d.start))/86400000-closed.size
        require(d.occupied<=open,'Les jours imputés incluent des jours de fermeture.')
        r.metrics['Jours indisponibles déduits']=closed.size
      }
    }
    if(r.caseType==='leaseSublet'&&d.reference)
      require(!docs.some(c=>c.caseType==='leaseSublet'&&match(c.details.reference,d.reference)&&
        (id!==c.linkedId||!match(d.subtenant,c.details.subtenant))),'Autorisation nominative déjà affectée à un autre sous-locataire.')
    if(r.caseType==='leaseCondition'){
      const c=control(docs,r.caseType,id).find(c=>match(c.details.meter,d.meter))
      if(c){
        require(c.details.initial===d.initial,'Index d’entrée déjà constaté pour ce compteur.')
        require(d.ownerNote===c.details.ownerNote&&d.tenantNote===c.details.tenantNote,'Conserver les réserves contradictoires initiales sur ce compteur.')
      }
    }
    if(r.caseType==='leaseRegistration'&&d.receipt)
      require(!docs.some(c=>c.caseType==='leaseRegistration'&&match(c.details.receipt,d.receipt)),'Reçu administratif déjà affecté à un contrat.')
    if(r.caseType==='chargeClaim'){
      for(const c of docs.filter(c=>c.caseType==='chargeClaim'&&match(c.details.reference,d.reference))){
        if(d.report&&match(d.report,c.details.report))require(c.details.expert===d.expert,'Même rapport avec deux dates d’expertise différentes.')
      }
    }
    if(r.caseType==='journalPair'){
      for(const c of docs.filter(c=>match(c.details.reference,d.reference))){
        if(c.caseType==='journalPair')
          require(!match(c.details.debitAccount,d.debitAccount)||!match(c.details.creditAccount,d.creditAccount)||d.debit!==c.details.debit,'Écriture déjà comptabilisée au registre préparatoire.')
        if(c.caseType==='bankDeposit')require(d.debit===c.details.amount&&d.date===c.details.date&&key(d.debitAccount)==='521100'&&key(d.creditAccount)==='571000','Remise à passer de la caisse à la banque sans produit.')
        if(c.caseType==='feeReview'&&key(d.creditAccount)==='706100')
          require(d.credit===c.application.automation.credit,'Honoraires différents de la base hors dépôt.')
      }
    }
    if(r.caseType==='feeReview'){
      for(const c of control(docs,r.caseType,id)){
        const x=c.details
        if(match(x.reference,d.reference)){
          require(x.base===d.base&&x.rate===d.rate&&x.deposit===d.deposit,'Assiette hors dépôt ou taux des honoraires déjà fixé.')
          require(d.received>x.received,'Seul un encaissement supplémentaire peut actualiser cette pièce d’honoraires.')
        }
        if(x.source&&match(x.source,d.source)&&x.start<=d.date&&d.date<=x.end)
          require(x.tax===d.tax,'Taux différent du barème fiscal visé pour cette date.')
      }
    }
    if(r.caseType==='programMargin'){
      const previous=latest(r.caseType,id)
      if(previous){
        const sold=state.lots.filter(l=>l.developmentId===id&&l.status==='Vendu')
        const prior=previous.application.automation.entries.filter(e=>e.lot)
        if(prior.every(e=>sold.some(l=>l.id===e.lot)))
          require(d.cost>=previous.details.cost,'Le coût cumulé des lots cédés a diminué sans sortie du périmètre.')
      }
    }
    if(r.caseType==='principalFunds'){
      const previous=statements(state.caseFiles,id).at(-1)
      if(previous&&date(previous.details.date,1)===d.start)
        require(d.opening===previous.application.automation.disponible,'Solde libre initial différent du relevé précédent.')
    }
  }
  if(kind==='expenses'){
    if(r.category==='Charges locatives'&&r.propertyId){
      const meters=control(docs,'chargeReading',r.propertyId).filter(c=>c.details.start<=r.date&&r.date<=c.details.end)
      if(meters.length)r.meterReadings=meters.map(c=>({meter:c.details.meter,caseId:c.id,
        privateTotal:c.details.privateTotal,common:c.details.main-c.details.privateTotal}))
    }
    // Une facture peut couvrir plusieurs baux. Ne rapprocher que les lignes
    // du bail concerné, par numéro fournisseur ou référence d’imputation.
    require(!docs.some(c=>c.caseType==='leaseEntryCost'&&c.linkedId!==r.leaseId&&
      c.application.automation.entries.some(e=>e.référenceDépense&&match(e.référenceDépense,r.reference))),
      'Référence d’imputation liée à un autre bail.')
    const costs=latest('leaseEntryCost',r.leaseId)?.application.automation.entries||[]
    const candidates=costs.filter(e=>match(e.pièce,r.reference)||match(e.référenceDépense,r.reference))
    if(candidates.length){
      const items=candidates.filter(e=>match(e.bénéficiaire,r.vendor))
      require(items.length&&sum(items,e=>e.value)===r.amount,'Frais ou bénéficiaire différents du justificatif d’entrée.')
      const receipt=items[0].pièce
      require(!state.expenses.some(e=>e.id!==r.id&&e.leaseId===r.leaseId&&match(e.vendor,r.vendor)&&
        (match(e.entryCostReceipt,receipt)||match(e.reference,receipt)||match(e.reference,items[0].référenceDépense))),
        'Facture d’entrée déjà imputée à ce bail.')
      r.entryCostReceipt=receipt
    }
    for(const c of docs){
      const d=c.details,reg=c.application.automation,ref=r.reference
      if(c.caseType==='chargeGuard'){
        const part=reg.entries.find(e=>match(e.référenceDépense,ref))
        if(part)require(r.propertyId===part.bien&&r.amount===part.value,'Quote-part de gardiennage différente de la facture répartie.')
      }
      if(c.caseType==='chargeContractor'&&match(reg.entries[0].référenceDépense,ref)){
        require(r.propertyId===c.linkedId&&r.amount===reg.entries[2].credit,'Solde fournisseur incorrect après avance et part contestée.')
        require(r.imputer!=='Locataire'||d.responsibility==='Validée','Responsabilité locative non validée.')
      }
      if(c.caseType==='chargeOccupancy'&&match(reg.entries[0].référenceDépense,ref)){
        require(r.propertyId===c.linkedId&&r.imputer==='Locataire'&&r.amount===reg.entries[0].àAppeler,'Montant locatif incorrect après vacance et provisions.')
      }
      if(c.caseType==='chargeClaim'&&match(reg.entries.find(x=>x.bien===c.linkedId)?.référenceDépense,ref)){
        require(d.report&&d.expert,'Rapport d’expertise attendu avant imputation du solde.')
        require(c.linkedId===r.propertyId&&r.amount===d.loss-d.payment,'Solde du sinistre différent du dommage net indemnisé pour ce bien.')
      }
    }
  }
  if(kind==='reconciliations'){
    const archive=latest('operatorArchive',r.paymentId)
    if(archive){
      const d=archive.details
      require(match(d.proof,r.reference)&&r.date>=d.date,'Reprendre le justificatif opérateur et sa date de valeur : '+d.proof+'.')
      r.operatorTrace={caseId:archive.id,operator:d.operator,wallet:d.wallet,event:d.event,net:d.gross-d.fees,fees:d.fees,
        provenance:archive.metrics.Provenance,late:!!(d.expires&&d.expires<d.date)}
    }
    const proof=latest('paymentEvidence',r.paymentId)
    if(proof){
      const sources=state.caseFiles.filter(c=>c.caseType==='paymentEvidence'&&c.linkedId===r.paymentId&&['approved','review'].includes(c.stage))
      require(!sources.some(c=>c.details.amount!==r.amount),'Montants contradictoires. Résoudre les justificatifs en revue.')
      require(!sources.some(c=>c.details.proof==='Capture client'&&match(r.reference,c.details.reference)),'Une capture client ne remplace pas le relevé bancaire.')
      r.evidenceCaseId=proof.id
    }
    for(const c of docs.filter(c=>c.caseType==='transferMatch'&&match(c.details.statement,r.reference))){
      require(c.application.result.values.Paiement===r.paymentId,'Ligne de relevé proposée pour un autre virement.')
      r.matchCaseId=c.id
    }
  }
  if(kind==='payouts'){
    const refund=latest('refundCheck',r.paymentId)
    if(refund)require(r.balance>=refund.details.credit,'Le crédit client réservé ne peut pas être reversé au mandant.')
    const batch=docs.filter(c=>c.caseType==='bankBatchLine'&&match(c.details.reference,r.reference)).sort(byTime).at(-1)
    if(batch){
      require(batch.details.result==='Exécuté','Virement bancaire non exécuté ou rejeté.')
      require(batch.linkedId===r.ownerId&&batch.details.amount===r.amount&&r.method==='Virement','Montant, bénéficiaire ou canal différent de la ligne exécutée.')
      r.batchCaseId=batch.id
    }
    const receipt=state.payments.find(p=>p.id===r.paymentId)
    const split=docs.find(c=>c.caseType==='jointShares'&&match(c.details.reference,r.reference))
    if(split){
      require(receipt?.snapshot?.property?.id===split.linkedId,'Bien différent de la ventilation indivise.')
      require(r.amount===split.details.amount,'Montant différent de la ventilation indivise.')
      r.shares=split.application.automation.entries.map(e=>e.value)
    }
    const statement=statements(state.caseFiles,r.ownerId).at(-1)
    if(statement&&statement.details.date<=r.date){
      r.statementCaseId=statement.id
      r.balanceAfterStatement=statement.application.automation.disponible-
        sum(state.payouts.filter(p=>p.ownerId===r.ownerId&&p.statementCaseId===statement.id))-r.amount
    }
  }
}

export function guard(kind,r,old,ctx){
  if(!financial.has(kind)&&!['leases','caseFiles','cashboxes'].includes(kind))return
  const {check,state}=ctx
  const files=state.caseFiles
  if(!files?.length)return
  if(financial.has(kind)){
    const closed=files.find(c=>active(c)&&c.caseType==='monthLock'&&
      [r?.date,old?.date].some(d=>d&&d.slice(0,7)===c.details.date.slice(0,7)))
    check(!closed,'Mois clôturé. Archiver la clôture avec une décision de réouverture avant modification.',409)
  }
  if(!r){
    if(kind==='deposits'&&old)check(!control(files,'leaseRefundPlan',old.leaseId).length,
      'Dépôt déjà ventilé. Réviser le plan avant suppression.',409)
    return
  }
  downstream(kind,r,old,ctx)
  if(kind==='payments'){
    const checks=files.filter(c=>active(c)&&c.caseType==='checkDeposit'&&c.details.result==='Rejeté')
      .filter(c=>c.application.automation.entries[0].bail===r.leaseId&&c.application.automation.entries[0].mois===r.month&&r.date>=c.details.date)
    if(checks.length)r.reopenedReceipts=checks.map(c=>c.application.automation.entries[0].label)
    const term=control(files,'leaseTermCheck',r.leaseId).find(c=>c.details.period.slice(0,7)===r.month)
    if(term){
      const rejected=rejectedChecks(files)
      const existing=sum(state.payments.filter(p=>p.id!==r.id&&p.leaseId===r.leaseId&&p.month===r.month&&!rejected.has(p.id)))
      const ceiling=rentDue(state,ctx.get('leases',r.leaseId),r.month)
      check(existing+r.amount<=ceiling,'Ce paiement dépasse le loyer du terme appliqué, après franchise, prorata et avance.',409)
    }
  }
  if(kind==='leases'&&old){
    const policy=control(files,'leaseEntryPolicy',r.id).at(-1)
    if(policy?.details.profile==='Habitation plafonnée')check(r.advance<=2*r.rent&&r.deposit<=2*r.rent,
      'Le profil visé plafonne séparément avance et dépôt.',409)
    for(const term of control(files,'leaseTermCheck',r.id)){
      const month=term.details.period.slice(0,7)
      check(r.start.slice(0,7)<=month&&r.end.slice(0,7)>=month&&old.rent===r.rent&&old.tenantId===r.tenantId&&old.propertyId===r.propertyId,
        'Un terme appliqué dépend de ce bail. Réviser le dossier avant modification.',409)
    }
  }
  if(kind==='reconciliations'||kind==='payouts'){
    const cheque=control(files,'checkDeposit',r.paymentId).at(-1)
    if(cheque)check(cheque.details.result==='Crédité','Retour de crédit bancaire requis pour ce chèque.',409)
    check(!control(files,'reverseReceipt',r.paymentId).some(c=>!c.application.closed),'Reçu en cours de contrepassation. Revoir la pièce avant utilisation.',409)
  }
  if(kind==='payouts'){
    const owner=r.ownerId??ctx.get('payments',r.paymentId).snapshot.owner.id
    checkReserve(owner,r,ctx)
  }
  if(kind==='cashboxes'&&r.status==='Clôturée'){
    const session=s=>String(s||'Principal').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
    const last=files.filter(c=>active(c)&&c.caseType==='cashCount'&&c.details.date===r.date&&session(c.details.desk)===session(r.desk)).sort(byTime).at(-1)
    if(last)check(r.countedBalance===last.application.result.values['Total physique']&&r.theoreticalBalance===last.details.expected,
      'Clôture différente du billetage appliqué. Vérifiez le guichet et refaites le comptage.',409)
  }
  if(kind==='caseFiles'&&['review','approved'].includes(r.stage)){
    if(r.caseType==='principalFunds')checkCarry(r,ctx)
    if(r.caseType==='leaseEntryPolicy'){
      const saved=control(files,r.caseType,r.linkedId).at(-1)
      if(saved)check(key(saved.details.version)===key(r.details.version)&&saved.details.profile===r.details.profile,
        'Version et profil du bail déjà fixés.',409)
    }
    if(r.caseType==='journalPair'){
      const plan=control(files,'ledgerMapping',r.linkedId).at(-1)
      if(plan){
        const codes=new Set(plan.application.automation.entries.flatMap(e=>[key(e.label),key(e.value)]))
        check(codes.has(key(r.details.debitAccount))&&codes.has(key(r.details.creditAccount)),
          'Compte absent du plan de correspondance appliqué.',409)
      }
    }
  }
}

// Les ventilations de reçus et le capital déclaré au calendrier peuvent
// désigner les mêmes versements. Les rapprocher sans jamais les additionner.
function soldLots(sold,{state,today,check}){
  const byLot=new Map(sold.map(l=>[l.id,{files:[],assigned:0,otherBuyer:0,client:l.clientId}]))
  for(const c of state.caseFiles){
    if(!['salePlan','planAmendment','saleDiscount','saleAllocation'].includes(c.caseType))continue
    if(c.stage!=='approved'&&!(c.stage==='archived'&&(c.approvedBy||c.history?.some(h=>h.stage==='approved'))))continue
    if(c.caseType!=='saleAllocation'){
      byLot.get(c.linkedId)?.files.push(c)
      continue
    }
    const d=c.details
    const split=globalThis.prospectSales.list(d.split).map(x=>x.split(':').map(Number))
    for(const [id,amount] of [[c.linkedId,d.amount],...split]){
      const bucket=byLot.get(id)
      if(!bucket)continue
      const k=d.buyer===bucket.client?'assigned':'otherBuyer'
      bucket[k]+=amount
      check(Number.isSafeInteger(bucket[k])&&amount>0,'Imputation de vente à contrôler pour le lot nº '+id+'.',409)
    }
  }
  return sold.map(l=>{
    const {files,assigned,otherBuyer}=byLot.get(l.id)
    const plans=files.filter(c=>c.caseType==='salePlan').map(c=>({file:c,
      status:globalThis.prospectSales.planStatus(c,{caseFiles:files},today)})).filter(x=>x.status)
    const info={lot:l.id,nature:'Prix de cession déclaré',reçusImputés:assigned,autreAcquéreurÀVérifier:otherBuyer}
    if(plans.length!==1)info.plan=plans.length?'Plusieurs plans à rapprocher':'Sans échéancier en vigueur'
    else{
      const {file,status}=plans[0],d=file.details
      const principal=d.price-status.reduction-status.outstanding
      Object.assign(info,{plan:d.reference,prixConvenu:d.price,écartPrix:l.price-d.price,acompte:d.deposit,
        capitalVerséAvecAcompte:principal,fraisHorsCapital:d.fees,remises:status.reduction,
        capitalRestant:status.outstanding,exigible:status.due,créditHorsCapital:status.credit,
        écartCapitalEtReçus:principal-assigned})
    }
    return row('Lot '+l.number,l.price,info)
  })
}

export function automate(file,ctx,result){
  const {get,state,check,today}=ctx
  const {details:d,caseType:type,linkedId:id}=file
  const v=result.values
  const approved=(type,link=id)=>state.caseFiles.filter(f=>f.caseType===type&&(link==null||f.linkedId===link)&&(f.stage==='approved'||f.approvedBy))
  const journal=(label,entries)=>{
    const total=sum(entries,r=>r.debit)
    check(Number.isSafeInteger(total)&&entries.every(e=>Number.isSafeInteger(e.value)&&e.value>=0)&&total===sum(entries,r=>r.credit),
      'Écriture préparatoire déséquilibrée ou montant hors limites.',409)
    return {...book(label,entries.filter(e=>e.value>0||!total)),debit:total,credit:total}
  }
  switch(type){
    case 'leaseEntryPolicy':{
      const l=get('leases',id),limit=d.profile==='Habitation plafonnée'?2*l.rent:null
      return book('Conditions d’entrée du bail',[
        ['Avance',d.advance,l.advance],['Dépôt',d.deposit,l.deposit]
      ].map(([label,value,contract])=>row(label,value,{contrat:contract,écart:value-contract,plafond:limit??'Libre selon contrat',
        mois:Number((value/l.rent).toFixed(3)),profil:d.profile,version:d.version})))
    }
    case 'leaseEntryCost':{
      let running=0
      const refs=new Map()
      return book('Frais justifiés par bénéficiaire',approved(type).sort((a,b)=>a.id-b.id).map(c=>{
        const x=c.details,group=JSON.stringify([key(x.receipt),key(x.recipient)])
        if(!refs.has(group))refs.set(group,'ENTREE-'+id+'-'+c.id)
        return row(x.item,x.amount,{bénéficiaire:x.recipient,base:x.basis,pièce:x.receipt,référenceDépense:refs.get(group),cumul:running+=x.amount})
      }))
    }
    case 'leaseTermCheck':{
      const month=d.period.slice(0,7),due=file.metrics['Échéance']
      return book('Échéancier du bail hors double imputation',[
        row('Loyer',v['Loyer restant'],{mois:month,échéance:due,jours:d.occupied,franchise:d.waived,avantReçus:v['Loyer net avant reçus'],avanceHorsReçus:d.prepaid}),
        row('Charges',v['Charges restant à justifier'],{mois:month,échéance:due,base:d.charges}),
        row('Excédent non affecté',v['Crédit à examiner'],{mois:month,relance:v['Solde à réclamer']?'À instruire':'Aucune'})
      ])
    }
    case 'leaseRegistration':
      return book('Chronologie administrative',[row('Signature',d.signed,{bail:id}),row('Enregistrement',d.registered||'Justificatif attendu',{pièce:d.receipt||'À obtenir',écartJours:v['Jours écoulés depuis la signature']})])
    case 'leaseRevision':{
      const lease=get('leases',id),entries=[],old=v['Tarif antérieur']
      const future=approved(type).map(c=>c.details.effective).filter(x=>x>d.effective).sort()[0]
      for(let month=d.effective.slice(0,7);month<=lease.end.slice(0,7)&&entries.length<12;month=date(month+'-28',4).slice(0,7)){
        if(future&&future<=month+'-01')break
        const day=month+'-'+String(lease.dueDay).padStart(2,'0')
        const partial=d.effective>month+'-01'||future?.slice(0,7)===month||lease.end<date(month+'-28',4).slice(0,7)+'-01'&&date(lease.end,1).slice(0,7)===month
        entries.push(row(month,d.rent,{ancien:old,variation:d.rent-old,effet:d.effective,échéance:day>lease.end?lease.end:day,calcul:partial?'Prorata à viser':'Mois plein'}))
      }
      return book('Projection de tarif sur douze mois au plus',entries)
    }
    case 'leaseSublet':{
      const lease=get('leases',id)
      return book('Contrôle des droits de sous-location',[row('Autorisation',d.status,{pièce:d.reference||'Absente',expirationSousLocation:'À vérifier sur l’accord écrit',accèsCréé:'Non'}),
        row('Fin du bail principal au visa',lease.end,{joursRestants:Math.max(0,(Date.parse(lease.end)-Date.parse(today))/86400000)})])
    }
    case 'leaseCondition':
      return book('Réserves et relève contradictoire',[row('Locataire',d.tenantNote),row('Bailleur',d.ownerNote),
        row(d.meter,d.final>=d.initial?d.final-d.initial:'Reconstitution requise',{entrée:d.initial,sortie:d.final,justification:d.reason||'Sans recul'})])
    case 'leaseNotice':
      return book('Calendrier de libération',[row('Réception du congé',d.received),row('Départ annoncé',d.departure),
        row('Remise des clés',d.actual||'À constater'),row('Première disponibilité hors travaux',v['Première disponibilité prévisionnelle'])])
    case 'leaseRefundPlan':{
      const available=d.first+v['Après fraction 1']
      const settled=state.settlements.find(x=>x.leaseId===id)
      check(!settled||settled.refund===available,'Le solde du décompte existant diffère du plan de restitution.',409)
      const entries=[d.first,d.second].map((amount,i)=>row('Fraction '+(i+1),amount,
        {avant:available-(i?d.first:0),après:available-d.first-(i?d.second:0),retenue:v['Retenue documentée'],justification:d.proof||d.kind,réglé:'Non'}))
      const remainder=available-d.first-d.second
      if(remainder)entries.push(row('Reliquat inclus dans le règlement global',remainder,{avant:remainder,après:0,réglé:'Non'}))
      return book('Fractions de dépôt à autoriser',entries)
    }
    case 'chargeReading':{
      const threshold=d.main*d.threshold/100
      return book('Bilan du compteur '+d.meter,[row('Usages privés',d.privateTotal,{début:d.start,fin:d.end}),
        row('Volume commun',d.main-d.privateTotal,{seuil:threshold,partPourcent:d.main?Number(((d.main-d.privateTotal)*100/d.main).toFixed(4)):0,
          inspection:v['Bon de travail']||'Seuil non dépassé'})])
    }
    case 'chargeOccupancy':{
      const tenant=v['Part occupée']
      return book('Ventilation de la facture et des provisions',[row('Occupant',tenant,{référenceDépense:'CHARGES-'+file.id,jours:d.occupied,provision:d.provisions,àAppeler:Math.max(0,tenant-d.provisions),crédit:Math.max(0,d.provisions-tenant)}),
        row('Vacance',d.bill-tenant,{jours:v['Jours vacants'],refacturable:0})])
    }
    case 'chargeGuard':{
      const ids=d.served.split(',').map(Number).sort((a,b)=>a-b)
      return book('Gardiennage par bien desservi',ids.map((unit,i)=>row('Bien '+unit,Math.floor(d.amount/ids.length)+Number(i<d.amount%ids.length),{facture:d.invoice,bien:unit,référenceDépense:d.invoice+'-'+unit})))
    }
    case 'chargeContractor':{
      const admitted=d.bill-d.disputed
      return journal('Service fait hors part contestée',[
        debit('Part admise','Travaux à imputer',admitted),
        credit('Avance consommée','Avances fournisseur',Math.min(admitted,d.advance)),
        credit('Solde fournisseur proposé','Fournisseurs',Math.max(0,admitted-d.advance))
      ].map(e=>({...e,référenceDépense:'TRAVAUX-'+file.id,service:d.service,accord:d.approval||'Dans le budget',contestation:d.disputed,locatif:d.responsibility==='Validée'?admitted:0})))
    }
    case 'chargeClaim':{
      const refs=s=>s.normalize('NFC').trim().replace(/\s+/g,' ').toUpperCase()
      const parts=approved(type,null).filter(c=>refs(c.details.reference)===refs(d.reference)&&c.details.event===d.event)
      return book('Suivi des indemnisations par logement',parts.map(c=>row('Bien '+c.linkedId,c.details.loss-c.details.payment,
        {bien:c.linkedId,référenceDépense:'SINISTRE-'+c.id,dommages:c.details.loss,reçu:c.details.payment,expertise:c.details.expert||'À programmer',rapport:c.details.report||'À obtenir'})))
    }
    case 'chargeClosure':{
      const start=v['Début continu'],end=v['Fin continue']
      const impacted=state.leases.filter(l=>l.propertyId===id&&l.start<=end&&l.end>=start)
      return book('Occupation pendant indisponibilité',[row('Fermeture continue',v['Durée continue'],{début:start,fin:end,reprise:date(end,1)}),
        ...impacted.map(l=>row('Bail '+l.id,1+(Math.min(Date.parse(l.end),Date.parse(end))-Math.max(Date.parse(l.start),Date.parse(start)))/86400000,{unité:'jours concernés'}))])
    }
    case 'cashCount':{
      let subtotal=0
      const lines=Object.keys(d).filter(k=>/^units\d+$/.test(k)).sort((a,b)=>Number(b.slice(5))-Number(a.slice(5))).map(k=>{
        const value=Number(k.slice(5))*d[k]
        return row(k.slice(5)+' FCFA',value,{quantité:d[k],cumul:subtotal+=value,guichet:d.desk,jour:d.date})
      })
      return book('Billetage à rapprocher à la fermeture',lines)
    }
    case 'operatorArchive':{
      const receipt=get('payments',id)
      const lines=approved(type,null).filter(c=>c.details.operator===d.operator&&key(c.details.wallet)===key(d.wallet)&&c.details.date===d.date)
      check(new Set(lines.map(c=>key(c.details.event))).size===lines.length,'Événement historique dupliqué.',409)
      return book('Rapprochement documentaire sans flux',lines.map(c=>{
        const p=c.id===file.id?receipt:get('payments',c.linkedId)
        return row(c.details.operator+' / '+c.details.wallet+' / '+c.details.event,c.details.gross-c.details.fees,
          {reçu:p.receipt,brut:c.details.gross,frais:c.details.fees,écart:c.details.gross-p.amount,
            provenance:c.metrics.Provenance,retourTardif:!!(c.details.expires&&c.details.date>c.details.expires),encaissementCréé:0})
      }))
    }
    case 'paymentEvidence':{
      const receipt=get('payments',id)
      return book('Contradictions à pointer par pièce',state.caseFiles.filter(c=>c.linkedId===id&&c.caseType===type&&['review','approved'].includes(c.stage))
        .map(c=>row(c.details.reference,c.details.amount-receipt.amount,{source:c.id,attendu:receipt.amount,présenté:c.details.amount,
          suite:c.details.amount===receipt.amount?'Vérifier le relevé':'Rapprochement manuel',preuve:c.details.proof})))
    }
    case 'checkDeposit':{
      const receipt=get('payments',id)
      return book('Suspens bancaires par échéance',[row(receipt.receipt,receipt.amount,
        {retour:d.result,bail:receipt.leaseId,mois:receipt.month,rapprochement:d.result==='Crédité'?'À contrôler':'Bloqué',
          reliquatAprèsRejet:d.result==='Rejeté'?v['Relance après rejet']:0})])
    }
    case 'transferMatch':{
      const p=get('payments',v.Paiement)
      return book('Virements à identifier',[row(d.statement,d.amount,{reçu:p.receipt,bail:p.leaseId,terme:p.month,écart:d.amount-p.amount,validationAutomatique:'Non'})])
    }
    case 'bankDeposit':
      return journal('Remise à contrôler hors chiffre d’affaires',[debit('Banque '+d.bank,'521100',d.amount),credit('Guichet '+d.cashDesk,'571000',d.amount)])
    case 'reverseReceipt':{
      const p=get('payments',id)
      return journal('Contrepassation proposée en période ouverte',[debit('Part mandant','467100',v['Débit proposé 467100']),
        debit('Honoraires','706100',v['Débit proposé 706100']),credit('Contrepartie de trésorerie',account(p.method),p.amount)]
        .map(e=>({...e,reçu:p.receipt,périodeOrigine:p.date.slice(0,7),date:d.date})))
    }
    case 'refundCheck':
      return journal('Remboursement à justifier hors décaissement',[debit('Crédit client à apurer','Crédit client',d.amount),
        credit('Canal vérifié',account(d.channel),d.amount)].map(e=>({...e,pièce:d.reference,soldeAutorisé:v['Disponible après demandes']})))
    case 'journalPair':{
      const debitCode=v['Ligne débit'].replace(/ · \d+$/,'')
      const creditCode=v['Ligne crédit'].replace(/ · \d+$/,'')
      return journal('Écritures préparatoires du '+d.date,[debit('Débit '+d.reference,debitCode,d.debit),credit('Crédit '+d.reference,creditCode,d.credit)])
    }
    case 'ledgerMapping':{
      const targets=d.targets.split(',').map(key)
      const pairs=approved('journalPair')
      return book('Correspondances à appliquer aux contrôles suivants',d.accounts.split(',').map((label,i)=>{
        const total=(side)=>sum(pairs.filter(p=>key(p.details[side+'Account'])===key(label)),c=>c.details[side])
        return row(label.trim(),targets[i],{cumulDébiteur:total('debit'),cumulCréditeur:total('credit')})
      }))
    }
    case 'feeReview':{
      const earned=Math.round(d.base*d.rate/100)
      return journal('Ventilation préparatoire des honoraires hors caution',[
        debit('Honoraires encaissés','Trésorerie à pointer',d.received),debit('Honoraires restant à percevoir','Créances honoraires',earned-d.received),
        credit('Honoraires acquis','706100',earned)
      ].map(e=>({...e,assiette:d.base,horsDépôt:d.deposit||0,barème:d.source,taux:d.tax,fiscalitéIndicative:Math.round(earned*d.tax/100)})))
    }
    case 'principalFunds':{
      checkCarry(file,ctx)
      const entries=[]
      let balance=0
      const push=(label,value,info={})=>entries.push(row(label,value,{...info,solde:balance+=value}))
      push('Ouverture',d.opening)
      const rejected=rejectedChecks(state.caseFiles,d.date)
      const payments=new Map(state.payments.map(p=>[p.id,p]))
      for(const proof of state.reconciliations.filter(r=>r.date>=d.start&&r.date<=d.date).sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id)){
        const p=payments.get(proof.paymentId)
        if(!p||p.snapshot?.owner?.id!==id||rejected.has(p.id)||p.amount!==proof.amount||proof.date<p.date||
          proof.ownerId!=null&&proof.ownerId!==id||proof.method!=null&&proof.method!==p.method)continue
        const fees=Math.round(p.amount*p.snapshot.mandate.commission/100)
        push(p.receipt,p.amount-fees,{bien:p.snapshot.property.id,brut:p.amount,honoraires:fees,pointage:proof.reference})
      }
      const reversed=Number(file.metrics['Net antérieur annulé sur rejet'].replace(/[^0-9]/g,''))
      if(reversed)push('Net antérieur annulé',-reversed)
      if(d.excluded)push('Exclusions',-d.excluded)
      if(v['Dépenses imputées'])push('Dépenses imputées',-v['Dépenses imputées'])
      if(d.reserve)push('Constitution de réserve',-d.reserve)
      if(d.release)push('Reprise de réserve',d.release)
      for(const po of state.payouts.filter(p=>p.ownerId===id&&p.date>=d.start&&p.date<=d.date))push('Versement '+po.reference,-po.amount)
      check(balance===v['Libre après réserves'],'Le détail du mandant ne justifie pas le montant du relevé.',409)
      return {...book('Mouvements du mandant après frais',entries),disponible:balance,réserve:v['Réserve finale']}
    }
    case 'jointShares':{
      const parts=d.shares.split(',').map(Number),total=sum(parts,x=>x)
      const entries=parts.map((x,i)=>{
        const value=Number(file.metrics['Titulaire '+(i+1)].replace(/\D/g,''))
        return row('Titulaire '+(i+1),value,{parts:x,totalParts:total,arrondi:value-Number(BigInt(x)*BigInt(d.amount)/BigInt(total))})
      })
      check(sum(entries,x=>x.value)===d.amount,'Total des parts incorrect.',409)
      return book('Ventilation au franc près',entries)
    }
    case 'bankBatchLine':{
      const lines=new Map()
      for(const c of approved(type,null).filter(x=>key(x.details.batch)===key(d.batch))){
        const k=key(c.details.reference)
        if(!lines.has(k)||c.details.result!=='Préparé')lines.set(k,c)
      }
      return book('Lettrage du lot '+d.batch,[...lines.values()].map(c=>row(c.details.reference,c.details.amount,
        {mandant:c.linkedId,relevé:c.details.statement,état:c.details.result,préparateur:c.preparedBy,visa:c.approvedBy,
          lettré:c.details.result==='Exécuté'?c.details.amount:0,àReprendre:c.details.result==='Rejeté'?c.details.amount:0})))
    }
    case 'monthLock':{
      const month=d.date.slice(0,7)
      const lines=[...financial].map(k=>[k,(state[k]||[]).filter(x=>x.date?.startsWith(month))])
      const labels={payments:'Loyers',payouts:'Reversements',reconciliations:'Rapprochements',deposits:'Dépôts',expenses:'Dépenses',returns:'Règlements de sortie',settlements:'Retenues sur dépôt hors trésorerie'}
      return book('Inventaire du mois verrouillé '+month,lines.map(([kind,items])=>row(labels[kind],kind==='settlements'?sum(items,x=>x.retained||0):sum(items),{pièces:items.length,mois:month,registre:kind})))
    }
    case 'programMargin':{
      const sold=state.lots.filter(l=>l.developmentId===id&&l.status==='Vendu').sort((a,b)=>a.id-b.id)
      const total=sum(sold,l=>l.price)
      check(Number.isSafeInteger(total)&&Number.isSafeInteger(d.cost+d.remaining),'Montants du programme hors plage de calcul.',409)
      const entries=soldLots(sold,ctx)
      entries.push(row('Coût des lots cédés',-d.cost,{marge:total-d.cost}),row('Stock non cédé',d.remaining,{nature:'Hors marge'}))
      return book('Formation de la marge par programme',entries)
    }
    default:check(false,'Traitement locatif ou financier inconnu.')
  }
}
