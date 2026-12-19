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
const financial=new Set(['payments','payouts','expenses','deposits','returns','reconciliations'])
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
  if(!r)return
  if(kind==='payments'){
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
      return book('Frais justifiés par bénéficiaire',approved(type).sort((a,b)=>a.id-b.id).map(c=>{
        const x=c.details
        return row(x.item,x.amount,{bénéficiaire:x.recipient,base:x.basis,pièce:x.receipt,cumul:running+=x.amount})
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
      return book('Contrôle des droits de sous-location',[row('Autorisation',d.status,{pièce:d.reference||'Absente',fin:lease.end,accèsCréé:'Non'}),
        row('Contrôle du terme',lease.end,{joursRestants:Math.max(0,(Date.parse(lease.end)-Date.parse(today))/86400000)})])
    }
    case 'leaseCondition':
      return book('Réserves et relève contradictoire',[row('Locataire',d.tenantNote),row('Bailleur',d.ownerNote),
        row(d.meter,d.final>=d.initial?d.final-d.initial:'Reconstitution requise',{entrée:d.initial,sortie:d.final,justification:d.reason||'Sans recul'})])
    case 'leaseNotice':
      return book('Calendrier de libération',[row('Réception du congé',d.received),row('Départ annoncé',d.departure),
        row('Remise des clés',d.actual||'À constater'),row('Première disponibilité hors travaux',v['Première disponibilité prévisionnelle'])])
    case 'leaseRefundPlan':{
      const available=d.first+v['Après fraction 1']
      return book('Fractions de dépôt à autoriser',[d.first,d.second].map((amount,i)=>row('Fraction '+(i+1),amount,
        {avant:available-(i?d.first:0),après:available-d.first-(i?d.second:0),retenue:v['Retenue documentée'],justification:d.proof||d.kind,réglé:'Non'})))
    }
    case 'chargeReading':{
      const threshold=d.main*d.threshold/100
      return book('Bilan du compteur '+d.meter,[row('Usages privés',d.privateTotal,{début:d.start,fin:d.end}),
        row('Volume commun',d.main-d.privateTotal,{seuil:threshold,partPourcent:d.main?Number(((d.main-d.privateTotal)*100/d.main).toFixed(4)):0,
          inspection:v['Bon de travail']||'Seuil non dépassé'})])
    }
    case 'chargeOccupancy':{
      const tenant=v['Part occupée']
      return book('Ventilation de la facture et des provisions',[row('Occupant',tenant,{jours:d.occupied,provision:d.provisions,àAppeler:Math.max(0,tenant-d.provisions),crédit:Math.max(0,d.provisions-tenant)}),
        row('Vacance',d.bill-tenant,{jours:v['Jours vacants'],refacturable:0})])
    }
    case 'chargeGuard':{
      const ids=d.served.split(',').map(Number).sort((a,b)=>a-b)
      return book('Gardiennage par bien desservi',ids.map((unit,i)=>row('Bien '+unit,Math.floor(d.amount/ids.length)+Number(i<d.amount%ids.length),{facture:d.invoice,bien:unit})))
    }
    case 'chargeContractor':{
      const admitted=d.bill-d.disputed
      return journal('Service fait hors part contestée',[
        debit('Part admise','Travaux à imputer',admitted),
        credit('Avance consommée','Avances fournisseur',Math.min(admitted,d.advance)),
        credit('Solde fournisseur proposé','Fournisseurs',Math.max(0,admitted-d.advance))
      ].map(e=>({...e,service:d.service,accord:d.approval||'Dans le budget',contestation:d.disputed,locatif:d.responsibility==='Validée'?admitted:0})))
    }
    case 'chargeClaim':{
      const refs=s=>s.normalize('NFC').trim().replace(/\s+/g,' ').toUpperCase()
      const parts=approved(type,null).filter(c=>refs(c.details.reference)===refs(d.reference)&&c.details.event===d.event)
      return book('Suivi des indemnisations par logement',parts.map(c=>row('Bien '+c.linkedId,c.details.loss-c.details.payment,
        {dommages:c.details.loss,reçu:c.details.payment,expertise:c.details.expert||'À programmer',rapport:c.details.report||'À obtenir'})))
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
      const lines=[...financial].map(k=>[k,state[k].filter(x=>x.date?.startsWith(month))])
      const labels={payments:'Loyers',payouts:'Reversements',reconciliations:'Rapprochements',deposits:'Dépôts',expenses:'Dépenses',returns:'Règlements de sortie'}
      return book('Inventaire du mois verrouillé '+month,lines.map(([kind,items])=>row(labels[kind],sum(items),{pièces:items.length,mois:month,registre:kind})))
    }
    case 'programMargin':{
      const sold=state.lots.filter(l=>l.developmentId===id&&l.status==='Vendu').sort((a,b)=>a.id-b.id)
      const total=sum(sold,l=>l.price)
      const entries=sold.map(l=>row('Lot '+l.number,l.price,{lot:l.id,nature:'Prix de cession déclaré'}))
      entries.push(row('Coût des lots cédés',-d.cost,{marge:total-d.cost}),row('Stock non cédé',d.remaining,{nature:'Hors marge'}))
      return book('Formation de la marge par programme',entries)
    }
    default:check(false,'Traitement locatif ou financier inconnu.')
  }
}
