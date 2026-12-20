// Le registre conserve les préparations financières. Les seuls enregistrements
// créés par ce module hors registre sont des tickets techniques.
import {confirmedOwnerBalances,rejectedChecks,verifyOperatorArchive} from './finance.mjs'
import {guard as checkLinkedFinance} from './automation-finance.mjs'
import {isDeepStrictEqual} from 'node:util'

const day=iso=>Date.parse(iso)/86400000
const date=n=>new Date(n*86400000).toISOString().slice(0,10)
const add=(iso,n)=>date(day(iso)+n)
const sum=(rows,f=x=>x.amount)=>rows.reduce((s,r)=>s+f(r),0)
const key=s=>s.normalize('NFKC').toUpperCase().replace(/\s/g,'')
const claimRef=s=>s.normalize('NFC').trim().replace(/\s+/g,' ').toUpperCase()
const compact=rows=>rows.slice(0,12).join(' · ')+(rows.length>12?' …':'')
const result=(title,summary,values,due)=>({title,summary,values,...(due?{due}:{})})

export function apply(file,ctx){
  const {check,state,today,get}=ctx
  const {caseType:type,linkedId:id,details:d}=file
  check(file.stage==='approved'&&file.approvedBy&&file.approvedBy!==file.preparedBy&&!file.application,'Visa indépendant et opération inédite requis.',409)
  const def=globalThis.caseTools.find(type)
  check(def&&def.module>=19&&def.module<=22,'Contrôle financier ou locatif requis.')
  const target=get(def.link,id)
  const checked=globalThis.caseTools.review(def,d,{state,record:target,id:file.id,today,stage:'approved',
    verifyOperatorArchive:(details,receipt)=>verifyOperatorArchive(details,receipt,ctx.agencyId)})
  check(!checked.errors.length,checked.errors.join(' · '),409)
  const m=checked.metrics
  // Le calcul standard exclut les données de l’avenant et des fermetures visées.
  // Les reconstruire avant comparaison protège aussi contre les changements entre visa et confirmation.
  if(type==='leaseTermCheck'||type==='chargeOccupancy')
    checkLinkedFinance('caseFiles',{...file,metrics:m},null,ctx)
  // Refaire le calcul avant toute inscription. Les cumuls explicitement
  // collectifs (sinistres, fermetures, remboursements) suivent le registre actuel.
  if(!['chargeClaim','chargeClosure','refundCheck','leaseRevision'].includes(type))
    check(isDeepStrictEqual(m,file.metrics),'Les données ont changé depuis le visa. Nouvelle vérification requise.',409)
  const approved=(name,link=id)=>state.caseFiles.filter(c=>c.caseType===name&&
    (c.stage==='approved'||c.approvedBy)&&(link===null||c.linkedId===link))
  const rejected=rejectedChecks(state.caseFiles,today)
  const paid=(leaseId,month)=>sum(state.payments.filter(p=>p.leaseId===leaseId&&p.month===month&&!rejected.has(p.id)))
  const money=label=>{
    const raw=String(m[label]).replace(/\s/g,'')
    check(/^-?\d+FCFA$/.test(raw),'Montant visé illisible.')
    return Number(raw.slice(0,-4))
  }
  const ticket=(data)=>{
    const notes='Contrôle nº '+file.id+' · '+data.notes
    const row=ctx.mutate('tickets',null,{propertyId:id,status:'Ouvert',...data,notes}).row
    return {'Nº intervention':row.id,'Bon de travail':row.reference}
  }
  switch(type){
    case 'leaseEntryPolicy':{
      const fees=sum(approved('leaseEntryCost'),c=>c.details.amount)
      const cap=d.profile==='Habitation plafonnée'?2*target.rent:null
      const gap=d.advance-target.advance,depositGap=d.deposit-target.deposit
      return result('Fiche d’entrée · bail '+id,
        gap||depositGap?'Faire concorder le contrat et les conditions visées avant tout appel.':'Joindre les conditions datées et le détail des frais au contrat.',
        {'Profil figé':d.profile+' · '+d.version,'Frais justifiés':fees,'Budget d’entrée':d.advance+d.deposit+fees,
          'Écart avance au contrat':gap,'Écart dépôt au contrat':depositGap,
          'Marge avance':cap===null?'Contractuelle':cap-d.advance,'Marge dépôt':cap===null?'Contractuelle':cap-d.deposit},target.start)
    }
    case 'leaseEntryCost':{
      const lines=approved(type)
      const fees=sum(lines,c=>c.details.amount)
      return result('Bordereau de frais · bail '+id,'Rapprocher chaque ligne de son justificatif avant règlement.',
        {'Poste':d.item+' · '+d.recipient,'Assiette':d.basis,'Justificatif':d.receipt,'Coût du poste':d.amount,
          'Lignes justifiées':lines.length,'Total des frais':fees,'Budget avec avance et dépôt':target.advance+target.deposit+fees})
    }
    case 'leaseTermCheck':{
      const period=d.period.slice(0,7)
      const rent=money('Loyer proratisé')-d.prepaid,received=paid(id,period)
      const rest=Math.max(0,rent-received),credit=Math.max(0,received-rent)
      const charges=Math.max(0,d.charges-credit)
      const call=(state.rentCalls||[]).find(c=>c.leaseId===id&&c.month===period)
      check(!call||(!call.stale&&call.amount===rent),'Appel existant différent. Réviser le terme avant application.',409)
      return result('Décompte du terme '+period,rest+charges?'Joindre le détail des charges à l’appel du solde.':'Terme couvert. Écarter toute seconde relance.',
        {'Appel unique':m.Terme,'Loyer net avant reçus':rent,'Imputé en avance':d.prepaid+money('Dont reçus d’avance'),
          'Loyer restant':rest,'Charges restant à justifier':charges,'Solde à réclamer':rest+charges,
          'Crédit à examiner':Math.max(0,credit-d.charges)},rest+charges?m.Échéance:undefined)
    }
    case 'leaseRegistration':
      return result('Dossier administratif du bail '+id,d.registered?'Classer le reçu avec le contrat signé.':'Demander le justificatif administratif.',
        {'Signature':d.signed,'Pièce d’enregistrement':d.receipt||'À obtenir','Jours écoulés depuis la signature':day(d.registered||today)-day(d.signed)},d.registered?undefined:today)
    case 'leaseRevision':{
      const previous=approved(type).map(c=>c.details).filter(x=>x.effective<d.effective).sort((a,b)=>b.effective.localeCompare(a.effective))[0]
      const base=previous?.rent??target.rent
      const count=state.payments.filter(p=>p.leaseId===id&&p.month>=d.effective.slice(0,7)).length
      return result('Avenant '+d.agreement,'Joindre le nouveau tarif aux termes concernés. Les anciens reçus restent inchangés.',
        {'Tarif antérieur':base,'Nouveau tarif':d.rent,'Variation pour douze mois pleins':12*(d.rent-base),
          'Première période':d.effective.slice(0,7),'Reçus à vérifier':count,'Jours après admissibilité':day(d.effective)-day(d.eligible)},d.effective)
    }
    case 'leaseSublet':
      return result('Dossier de sous-location · bail '+id,d.status==='Accordée'?'Conserver l’accord écrit et contrôler la fin du bail principal.':'Aucun droit d’accès à créer.',
        {'Occupant proposé':d.subtenant,'Décision':d.status,'Référence':d.reference||'Sans accord','Fin du bail principal':target.end,
          'Jours restant au bail':Math.max(0,day(target.end)-day(today))},target.end)
    case 'leaseCondition':{
      const replaced=d.final<d.initial
      return result('Procès-verbal contradictoire · bail '+id,replaced?'Obtenir le relevé de dépose avant régularisation.':'Pointer les deux réserves avec les photographies d’entrée.',
        {'Réserve locataire':d.tenantNote,'Réserve bailleur':d.ownerNote,'Trajet du compteur':d.meter+' · '+d.initial+' → '+d.final,
          'Écart à reconstituer':Math.max(0,d.initial-d.final),'Volume exploitable':replaced?'Suspendu':d.final-d.initial,
          'Justification':d.reason||'Index croissant'},replaced?today:undefined)
    }
    case 'leaseNotice':
      return result('Planning de sortie · bail '+id,d.actual?'Contrôler la vacance et les travaux avant remise en location.':'Programmer la restitution des clés.',
        {'Préavis constaté en jours':day(d.departure)-day(d.received),'Décalage en jours':d.actual?day(d.actual)-day(d.departure):'Clés attendues',
          'Première disponibilité prévisionnelle':m['Première date hors travaux'],'Bien':target.propertyId},d.actual?m['Première date hors travaux']:d.departure)
    case 'leaseRefundPlan':{
      const available=money('Restituable'),withheld=money('Retenue envisagée')
      return result('Échéancier de restitution · bail '+id,'Contrôler les coordonnées du bénéficiaire et justifier séparément chaque fraction. Aucun décaissement.',
        {'Qualification':d.kind,'Preuve':d.proof||'Sans retenue','Retenue documentée':withheld,'Usure sans retenue':d.kind==='Usure admise'?d.cost:0,
          'Fraction 1':d.first,'Après fraction 1':available-d.first,'Fraction 2':d.second,'Reste à planifier':available-d.first-d.second})
    }
    case 'chargeReading':{
      const common=d.main-d.privateTotal
      const alert=d.main>0&&common*100/d.main>d.threshold
      const values={'Compteur':d.meter,'Période':d.start+' au '+d.end,'Volume partagé':common,'Volume par jour':Number((common/(1+day(d.end)-day(d.start))).toFixed(3)),
        'Excès sur seuil':Number(Math.max(0,common-d.main*d.threshold/100).toFixed(4))}
      if(alert)Object.assign(values,ticket({date:today,title:'Inspection de fuite · '+d.meter,category:'Plomberie',priority:'Haute',
        notes:'Relevé du '+d.end+' · '+common+' unités communes sur '+d.main+'. Vérifier les canalisations.'}))
      return result('Suivi du compteur '+d.meter,alert?'Inspection ouverte. Relever de nouveau après intervention.':'Programmer le relevé suivant hors de la période déjà couverte.',values,alert?today:add(d.end,1))
    }
    case 'chargeOccupancy':{
      const days=day(d.end)-day(d.start)+1
      const tenant=money('Quote-part occupée')
      const net=tenant-d.provisions
      return result('Régularisation · bien '+id,net<0?'Reporter le crédit sur le prochain relevé.':'Justifier la part occupée et laisser la vacance à part.',
        {'Jours vacants':days-d.occupied,'Jours occupés':d.occupied,'Part occupée':tenant,'Part non réaffectable':d.bill-tenant,
          'Solde après provisions':net,'Crédit pour prochain relevé':Math.max(0,-net)},add(d.end,1))
    }
    case 'chargeGuard':{
      const ids=d.served.split(',').map(Number).sort((a,b)=>a-b)
      const share=(i)=>Math.floor(d.amount/ids.length)+Number(i<d.amount%ids.length)
      const rows=ids.map((k,i)=>'Bien '+k+' = '+share(i))
      return result('Répartition de la facture '+d.invoice,'Pointer chaque bien desservi et conserver le reliquat des arrondis sur les premières parts.',
        {'Biens desservis':ids.length,'Ventilation':compact(rows),'Part de ce bien':share(ids.indexOf(id)),
          'À ventiler sur les autres biens':d.amount-share(ids.indexOf(id)),'Total ventilé':d.amount})
    }
    case 'chargeTicket':{
      const priority={Critique:'Urgente',Urgente:'Haute',Ordinaire:'Normale'}[d.priority]
      const info=ticket({date:d.reported,category:'Autre',priority,leaseId:d.leaseId,title:'Intervention '+d.reference+' · '+m.Porte,
        notes:'Accès · '+m.Accès+(d.prior?' · Reprise sous garantie '+d.prior:'')})
      return result('Intervention '+d.reference,'Transmettre le bon de travail à l’équipe technique et confirmer l’accès.',
        {...info,'Porte':m.Porte,'Accès':m.Accès,'Priorité technique':priority,'Ticket antérieur':d.prior||'Sans objet'},m['Date cible indicative'])
    }
    case 'chargeContractor':{
      check(d.service==='Accepté'&&(d.bill<=d.budget||d.approval),'Accord budgétaire ou service fait manquant.',409)
      const accepted=d.bill-d.disputed
      return result('Décompte fournisseur · bien '+id,'Rapprocher la part admise de l’avance et conserver la contestation séparément.',
        {'Dépassement autorisé':Math.max(0,d.bill-d.budget),'Accord':d.approval||'Budget respecté','Service fait':d.service,'Part admise':accepted,
          'Avance consommée':Math.min(d.advance,accepted),'Excédent à régulariser':Math.max(0,d.advance-accepted),
          'Solde fournisseur proposé':Math.max(0,accepted-d.advance),'Part locative justifiée':d.responsibility==='Validée'?accepted:0,'Part suspendue':d.disputed})
    }
    case 'chargeClaim':{
      const files=approved(type,null).filter(c=>claimRef(c.details.reference)===claimRef(d.reference))
      const loss=sum(files,c=>c.details.loss),covered=sum(files,c=>c.details.payment)
      return result('Regroupement du sinistre '+d.reference,d.report?'Pointer les indemnités par logement.':d.expert?'Relancer le rapport après expertise.':'Organiser le passage de l’expert.',
        {'Logements':compact(files.map(c=>c.linkedId)),'Dommages cumulés':loss,'Indemnités cumulées':covered,'Reste commun':loss-covered,
          'Reste sur ce logement':d.loss-d.payment,'Rapport':d.report||'À obtenir'},d.report?undefined:today)
    }
    case 'chargeClosure':{
      const ranges=approved(type).map(c=>[day(c.details.start),day(c.details.end)]).sort((a,b)=>a[0]-b[0])
      let first=day(d.start),last=day(d.end)
      for(const [a,b] of ranges.toReversed())if(b>=first-1&&a<=last+1)first=Math.min(first,a)
      for(const [a,b] of ranges)if(b>=first-1&&a<=last+1)last=Math.max(last,b)
      const impacted=state.leases.filter(l=>l.propertyId===id&&day(l.start)<=last&&day(l.end)>=first)
      return result('Indisponibilité du bien '+id,'Contrôler la fin des travaux avant toute remise en location.',
        {'Début continu':date(first),'Fin continue':date(last),'Durée continue':last-first+1,'Baux concernés':impacted.length,'Motif':d.reason},date(last+1))
    }
    case 'cashCount':{
      const units=Object.entries(d).filter(([k,n])=>k.startsWith('units')&&n>0)
      const amount=sum(units,([k,n])=>Number(k.slice(5))*n)
      return result('Feuille de caisse · '+d.desk,amount===d.expected?'Joindre le billetage à la feuille de clôture.':'Faire recompter les espèces avant régularisation.',
        {'Nombre de pièces et billets':sum(units,([,n])=>n),'Détail':units.map(([k,n])=>n+' × '+k.slice(5)).join(' + ')||'Caisse vide',
          'Total physique':amount,'Écart à expliquer':amount-d.expected,'Motif':d.reason||'Aucun écart'},d.date)
    }
    case 'operatorArchive':{
      const rows=state.payments.filter(p=>p.method===d.operator&&p.date===target.date)
      const history=approved(type,null).filter(c=>c.details.operator===d.operator&&key(c.details.wallet)===key(d.wallet)&&c.details.date===d.date)
      const late=d.expires&&d.date>d.expires
      return result('Journal historique · '+d.operator,late?'Archiver le retour tardif sans rouvrir l’option.':'Classer le retour avec la pièce initiale. Aucun encaissement.',
        {'Clé de collecte':m['Référence de collecte'],'Pièce initiale':target.receipt,'Provenance':m.Provenance,'Reçus opérateur du jour':rows.length,
          'Brut du journal du jour':sum(rows),'Frais du compte à la date du retour':sum(history,c=>c.details.fees),
          'Net du retour':d.gross-d.fees,'Retard en jours':late?day(d.date)-day(d.expires):0,'Nouveau flux':0})
    }
    case 'paymentEvidence':{
      const proofs=state.caseFiles.filter(c=>c.linkedId===id&&c.caseType===type&&['review','approved'].includes(c.stage))
      const gaps=proofs.filter(c=>c.details.amount!==target.amount)
      const reconciled=m.Contrôle==='Déjà rapproché en caisse'
      return result('Bordereau de contrôle · '+target.receipt,gaps.length?'Confronter les justificatifs divergents au relevé.':reconciled?'Classer la pièce avec le rapprochement.':'Demander le relevé bancaire avant confirmation.',
        {'Pièce examinée':d.reference,'Nature':d.proof,'Justificatifs examinés':proofs.length,'Pièces divergentes':gaps.length,
          'Montant à pointer':reconciled?0:target.amount},gaps.length||!reconciled?today:undefined)
    }
    case 'checkDeposit':{
      const due=target.snapshot?.lease?.rent??get('leases',target.leaseId).rent
      const balance=Math.max(0,due-paid(target.leaseId,target.month))
      const refused=rejected.has(id)
      check(refused===(d.result==='Rejeté'),'L’état du chèque a changé depuis le visa.',409)
      return result('Suivi bancaire · '+target.receipt,refused?'Relancer uniquement le reliquat du terme.':d.result==='En attente'?'Obtenir le retour de la banque.':'Rapprocher le crédit du relevé.',
        {'Bail':target.leaseId,'Période':target.month,'Preuve de banque':d.bankProof||'À demander',
          'Solde du terme hors chèques rejetés':balance,'Montant en attente':d.result==='En attente'?target.amount:0,'Relance après rejet':refused?balance:0},today)
    }
    case 'transferMatch':{
      const p=state.payments.find(x=>x.receipt===m['Reçu à vérifier'])
      check(p&&p.method==='Virement'&&!state.reconciliations.some(r=>r.paymentId===p.id),'Reçu à rapprocher manuellement.',409)
      return result('Fiche de rapprochement bancaire','Vérifier l’identité du donneur d’ordre avant tout pointage.',
        {'Relevé':d.statement,'Reçu proposé':p.receipt,'Paiement':p.id,'Bail':p.leaseId,'Mois concerné':p.month,'Écart à contrôler':d.amount-p.amount},today)
    }
    case 'bankDeposit':{
      const sameDay=approved(type).filter(c=>c.details.date===d.date&&key(c.details.cashDesk)===key(d.cashDesk))
      return result('Bordereau de remise '+d.reference,'Comparer la sortie de caisse à l’avis de crédit bancaire.',
        {'Trajet':d.cashDesk+' → '+d.bank,'Espèces remises':d.amount,'Produit comptabilisé':0,'Remises du guichet':sameDay.length,
          'Total à pointer pour la journée':sum(sameDay,c=>c.details.amount)},d.date)
    }
    case 'reverseReceipt':{
      const rate=target.snapshot?.mandate?.commission
      check(Number.isFinite(rate)&&rate>=0&&rate<=100,'Mandat du reçu à vérifier avant contrepassation.',409)
      const fee=Math.round(target.amount*rate/100)
      return result('Projet de contrepassation '+d.reference,'Conserver le reçu de la période close et vérifier les comptes avant inscription.',
        {'Reçu original':target.receipt,'Période close':target.date.slice(0,7),'Période corrective':d.date.slice(0,7),
          'Débit proposé 467100':target.amount-fee,'Débit proposé 706100':fee,'Crédit trésorerie proposé':target.amount,'Motif':d.reason},d.date)
    }
    case 'refundCheck':{
      check(!rejected.has(id),'Un chèque rejeté ne finance pas un remboursement.',409)
      const requests=approved(type)
      const remaining=d.credit-sum(requests,c=>c.details.amount)
      check(remaining>=0,'Plafond de remboursement dépassé.',409)
      return result('Autorisation documentaire de remboursement','Contrôler le bénéficiaire et le canal avant tout règlement.',
        {'Reçu':target.receipt,'Canal contrôlé':d.channel,'Références engagées':compact(requests.map(c=>c.details.reference)),
          'Demande courante':d.amount,'Autres fractions':d.credit-remaining-d.amount,'Disponible après demandes':remaining})
    }
    case 'journalPair':{
      const mappings=approved('ledgerMapping').filter(c=>c.application).sort((a,b)=>b.id-a.id)
      const map=new Map()
      for(const c of mappings){
        const targets=c.details.targets.split(',')
        c.details.accounts.split(',').forEach((v,i)=>{if(!map.has(key(v)))map.set(key(v),key(targets[i]))})
      }
      const debit=map.get(key(d.debitAccount))||d.debitAccount,credit=map.get(key(d.creditAccount))||d.creditAccount
      check(key(debit)!==key(credit),'Correspondances identiques au débit et au crédit.',409)
      return result('Pièce préparatoire '+d.reference,'Joindre les deux lignes au lot de contrôle. Aucune écriture définitive.',
        {'Période':d.date.slice(0,7),'Ligne débit':debit+' · '+d.debit,'Ligne crédit':credit+' · '+d.credit,'Total des mouvements':d.debit+d.credit,'Solde':d.debit-d.credit},d.date)
    }
    case 'ledgerMapping':{
      const src=d.accounts.split(',').map(key),dst=d.targets.split(',').map(key)
      const unmapped=new Set()
      for(const c of approved('journalPair'))for(const acc of [c.details.debitAccount,c.details.creditAccount])if(!src.includes(key(acc)))unmapped.add(acc)
      return result('Plan de correspondance '+d.reference,unmapped.size?'Compléter les correspondances avant export.':'Conserver la table avec les pièces à exporter.',
        {'Plan':compact(src.map((v,i)=>v+' → '+dst[i])),'Comptes cibles distincts':new Set(dst).size,'Sources manquantes':compact([...unmapped])||'Aucune','Lignes mappées':src.length})
    }
    case 'feeReview':{
      const commission=Math.round(d.base*d.rate/100),tax=Math.round(commission*d.tax/100)
      return result('Décompte des honoraires '+d.reference,commission>d.received?'Pointer la créance d’honoraires.':'Joindre le barème et le justificatif du règlement.',
        {'Base avec dépôt exclu':d.base,'Montant à rapprocher avec dépôt':d.base+(d.deposit||0),'Part mandant avant charges':d.base-commission,
          'Créance d’honoraires':commission-d.received,'Montant fiscal indicatif':tax,'Barème documenté':d.source+' · '+d.start+' au '+d.end},commission>d.received?today:undefined)
    }
    case 'principalFunds':{
      const confirmed=confirmedOwnerBalances(state,d.date).get(id)||0
      const available=money('Disponible')
      const ceiling=Math.max(0,Math.min(available,confirmed-money('Réserve au crédit du mandant')))
      const lines=Object.keys(m).filter(k=>k.startsWith('Bien nº '))
      return result('Relevé consolidé · mandant '+id,d.requested>ceiling?'Écart avec le journal. Suspendre le projet de reversement.':'Rapprocher le projet des reçus, des frais et des réserves.',
        {'Période':d.start+' au '+d.date,'Détail par immeuble':compact(lines.map(k=>k+' = '+m[k]))||'Aucun reçu',
          'Nombre de biens':lines.length,'Dépenses imputées':money('Dépenses retenues'),'Réserve finale':money('Réserve au crédit du mandant'),
          'Mouvement hors ouverture':available-d.opening,'Libre après réserves':available,'Journal rapproché cumulé':confirmed,
          'Plafond indicatif':ceiling,'Écart du projet à justifier':Math.max(0,d.requested-ceiling),'Solde simulé':available-d.requested},d.date)
    }
    case 'jointShares':{
      const parts=d.shares.split(',').map(Number)
      const amounts=parts.map((_,i)=>money('Titulaire '+(i+1)))
      check(sum(amounts,x=>x)===d.amount,'Le total des parts ne correspond pas au montant.',409)
      return result('Bordereau indivis '+d.reference,'Rattacher les bénéficiaires dans l’ordre du mandat et contrôler les arrondis.',
        {'Nombre de fractions':parts.length,'Parts et montants':amounts.map((a,i)=>(i+1)+' · '+parts[i]+' parts = '+a).join(' / '),
          'Montant cumulé':d.amount,'Écart entre parts extrêmes':Math.max(...amounts)-Math.min(...amounts)})
    }
    case 'bankBatchLine':{
      const items=new Map()
      for(const c of approved(type,null).filter(c=>key(c.details.batch)===key(d.batch))){
        const ref=key(c.details.reference)
        if(!items.has(ref)||c.details.result!=='Préparé')items.set(ref,c)
      }
      const batch=[...items.values()]
      const total=status=>sum(batch.filter(c=>c.details.result===status),c=>c.details.amount)
      check(items.get(key(d.reference))?.id===file.id,'État bancaire déjà remplacé.',409)
      return result('Feuille de lot '+d.batch,d.result==='Rejeté'?'Reprendre seulement la ligne rejetée.':d.result==='Exécuté'?'Archiver la preuve avec le relevé lettré.':'Faire contrôler les coordonnées du destinataire.',
        {'Ligne':d.reference,'Relevé':d.statement,'Destinataire':id,'Contrôleurs':file.preparedBy+' / '+file.approvedBy,
          'Lignes distinctes':batch.length,'En préparation':total('Préparé'),'Lettré':total('Exécuté'),'À reprendre':total('Rejeté')})
    }
    case 'monthLock':{
      const period=d.date.slice(0,7)
      const lines=approved('journalPair').filter(c=>c.details.date.startsWith(period))
      return result('Inventaire de clôture '+period,'Conserver les pièces visées. Toute réouverture des écritures de contrôle exige une décision tracée.',
        {'Référence':d.reference,'Pièces du mois':lines.length,'Débits':sum(lines,c=>c.details.debit),'Crédits':sum(lines,c=>c.details.credit),
          'Reçus conservés':state.payments.filter(p=>p.date.startsWith(period)).length,'Montant historique':sum(state.payments.filter(p=>p.date.startsWith(period)))})
    }
    case 'programMargin':{
      const sold=state.lots.filter(l=>l.developmentId===id&&l.status==='Vendu')
      const sales=sum(sold,l=>l.price),margin=sales-d.cost
      return result('Analyse du programme '+target.name,'Comparer le coût des lots cédés au stock restant. Les prix de cession ne prouvent pas les encaissements.',
        {'Lots cédés':compact(sold.map(l=>l.number))||'Aucun','Prix de cession':sales,'Marge sur cessions':margin,
          'Taux de marge sur ventes (%)':sales?Number((100*margin/sales).toFixed(2)):'Sans cession','Coût du stock':d.remaining,'Coût total suivi':d.cost+d.remaining})
    }
    default:check(false,'Traitement financier absent.',409)
  }
}
