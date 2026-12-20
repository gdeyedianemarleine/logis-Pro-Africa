// Registres commerciaux internes. Un échéancier ne mouvemente jamais la caisse.
const key=x=>String(x??'').normalize('NFKC').toUpperCase().trim().replace(/\s+/g,' ')
const same=(a,b)=>key(a)===key(b)
const plus=(day,n)=>new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10)
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
const group=f=>[f.linkedId,...prospectSales.list(f.details.others).map(Number)]
const line=(label,value,fields={})=>({label,value,...fields})
const book=(register,entries)=>({register,entries})
const approved=c=>c.stage==='approved'
const active=c=>approved(c)&&c.application?.automation
const owner=(lot,ctx)=>ctx.state.developments.find(p=>p.id===lot.developmentId)?.ownerId
const live=(c,files,date)=>c.details.kind==='Réservation'||c.details.received>0||prospectSales.expiry(c,files)>=date
const series=(state,id)=>state.caseFiles.filter(c=>c.linkedId===id&&approved(c))
const left=(r,ctx)=>prospectSales.planStatus(r,ctx.state,ctx.today)
const codeNumber=file=>Number(file.originEx.slice(2))

function timeline(file,ctx){
  const {state,today,check}=ctx,{caseType:type,linkedId,details:d}=file
  const n=codeNumber(file)
  const plans=series(state,linkedId).filter(c=>c.caseType==='salePlan')
  const plan=type==='salePlan'?file:plans.find(c=>c.id===(d.plan||d.target))
  const projection=left(plan,ctx)
  if(n===355&&d.compare){
    const initial=plans.find(c=>c.id!==file.id&&same(c.details.reference,d.compare))
    // Comparer sur la même chaîne de remises, y compris les avoirs
    // hérités d’anciens plans. Seul le calendrier proposé est substitué.
    const before=left(initial,ctx)
    const candidate=initial&&left({...initial,details:{...d,compare:initial.details.compare}},ctx)
    check(before&&candidate,'Impossible de rapprocher les deux calendriers.',409)
    const count=Math.max(before.payments.length,candidate.payments.length)
    let delta=0
    return book('Écarts du calendrier proposé',Array.from({length:count},(_,i)=>{
      const a=before.payments[i],b=candidate.payments[i]
      const variation=(b?.open||0)-(a?.open||0)
      delta+=variation
      return line('Terme '+(i+1),variation,{actuelle:a?.date||'Aucun',proposee:b?.date||'Aucun',soldeActuel:a?.open||0,
        soldePropose:b?.open||0,remiseActuelle:a?.discount||0,remiseProposee:b?.discount||0,ecartCumule:delta,variationFrais:i===0?d.fees-initial.details.fees:0})
    }))
  }
  check(projection,'Un avenant ou une proposition a changé le calendrier.',409)
  const {payments}=projection,p=plan.details
  const titles={341:'Amortissement après acompte',342:'Répartition des mensualités',343:'Versements par trimestre',
    344:'Collecte par récolte',345:'Répartition avec terme majoré',346:'Calendrier de fin de mois',
    347:'Ventilation capital et frais',348:'Détail des règlements partiels',351:'Ordre des prochains appels',
    352:'Scénario de paiement anticipé',353:'Journal des appels suspendus',354:'Comparatif des termes rééchelonnés',
    356:'Échéances de remplacement',357:'Balance âgée acquéreur',358:'Ventilation des remises',360:'Rapprochement de fin de plan'}
  let balance=projection.outstanding,early=p.early||0,discounts=0
  const amended=type==='planAmendment'?plans.find(c=>c.id===d.initial):null
  // Reconstituer la veille de cet avenant, sans retirer ses prédécesseurs.
  const prior=amended&&prospectSales.planStatus(amended,{caseFiles:state.caseFiles.filter(c=>c.id!==file.id)},today)
  const entries=payments.map((t,i)=>{
    balance-=t.open
    const lateness=t.open&&t.date<today?days(t.date,today):0
    const partial=t.applied>0&&t.open>0
    const frozen=t.open&&p.freezeUntil>=today
    const call=!t.open?'Soldé':frozen?'Suspendu':t.date<=today?'À relancer':'À échoir'
    const fields={date:t.date,principal:t.amount,verse:t.applied,remise:t.discount,reste:t.open,soldeApresTerme:balance,appel:call}
    if(n===341)fields.acompte=i===0?p.deposit:0
    if(n===342||n===345)fields.ecartStandard=t.amount-payments[0].amount
    if(n===343)fields.trimestre=t.date.slice(0,4)+' T'+Math.ceil(Number(t.date.slice(5,7))/3)
    if(n===344)fields.intervalleJours=i?days(payments[i-1].date,t.date):0
    if(n===346)fields.finDeMois=plus(t.date,1).endsWith('-01')?'Oui':'Non'
    if(n===347)fields.fraisHorsCapital=i===0?p.fees:0
    if(n===348)fields.paiement=partial?'Partiel':!t.open?'Soldé':'Ouvert'
    if(n===351)fields.rappel=t.open&&!frozen?t.date:'Aucun'
    if(n===352){
      fields.anticipe=Math.min(early,t.open)
      early-=fields.anticipe
      fields.resteSimule=t.open-fields.anticipe
    }
    if(n===353)fields.reprise=frozen?plus(p.freezeUntil,1):'Sans suspension'
    if(prior){
      const old=prior.payments[i]
      fields.ancienneDate=old?.date||'Aucun terme'
      fields.ancienPrincipal=old?.amount||0
      fields.ancienneRemise=old?.discount||0
      fields.ancienReste=old?.open||0
      fields.intangible=old&&(old.applied||old.date<=today)?'Oui':'Non'
    }
    if(n===357){
      fields.retard=lateness
      fields.tranche=!lateness?'Courant':lateness<=30?'1 à 30 j':lateness<=60?'31 à 60 j':lateness<=90?'61 à 90 j':'Plus de 90 j'
    }
    if(n===358){discounts+=t.discount;fields.cumulRemises=discounts}
    if(n===360)fields.ecart=t.amount-t.applied-t.discount
    return line('Terme '+(i+1),t.open,fields)
  })
  check(balance===0&&payments.reduce((s,t)=>s+t.amount,0)===p.price-p.deposit,'Calendrier déséquilibré.',409)
  return book(titles[n],entries)
}

function prospects(file,ctx){
  const {details:d,linkedId}=file,{state,today,check}=ctx,n=codeNumber(file)
  const approvedRows=series(state,linkedId)
  if(n===285){
    const ids=prospectSales.list(d.lots).map(Number)
    // Le registre ne copie aucune fiche de lot susceptible de survivre à l’expiration.
    return book('Fenêtre de partage privé',[line(d.reference,ids.length,{contact:linkedId,finIncluse:d.expires,
      fermeture:plus(d.expires,1),joursRestants:days(today,d.expires)+1})])
  }
  const lead=file.caseType==='salesOpportunity'?file:approvedRows.find(c=>c.caseType==='salesOpportunity'&&
    (d.source?c.id===d.source:same(c.details.reference,d.opportunity)))
  check(lead,'Source commerciale absente.',409)
  const origin=lead.details
  if(n===300)return book('Attribution des conversions',prospectSales.campaignReport(state.caseFiles)
    .filter(c=>same(c.campaign,origin.campaign)).map(c=>line(c.channel,c.percent,{campagne:c.campaign,affaires:c.count,
      converties:c.won,aConvertir:c.count-c.won})))
  if(n===283){
    const delta=days(today,d.target)
    return book('File de qualification',[line(d.reference,delta,{contact:linkedId,classe:delta<0?'Date dépassée':delta<30?'Prioritaire':'À planifier',
      rappel:delta<30?today:plus(d.target,-29),objectif:d.target,issue:prospectSales.outcome(file,state.caseFiles)})])
  }
  if(n===284){
    const minute=x=>Number(x.slice(0,2))*60+Number(x.slice(3))
    const week=prospectSales.list(d.week),closed=prospectSales.list(d.holidays)
    const months=new Map()
    for(let day=origin.opened;day<=d.answered;day=plus(day,1)){
      const dow=new Date(day).getUTCDay()||7
      const month=day.slice(0,7)
      if(!months.has(month))months.set(month,line(month,0,{ferme:0,joursOuvres:0}))
      const r=months.get(month)
      const start=day===origin.opened?minute(d.arrival):0,end=day===d.answered?minute(d.time):1440
      const open=week.includes(String(dow))&&!closed.includes(day)
        ?Math.max(0,Math.min(end,minute(d.end))-Math.max(start,minute(d.start))):0
      r.value+=open
      r.ferme+=end-start-open
      if(open)r.joursOuvres++
      if(day===d.answered)break
    }
    return book('Minutes de réponse par mois',[...months.values()])
  }
  let total=origin.messages
  const entries=[line(origin.reference,total,{date:origin.opened,canal:origin.channel,campagne:origin.campaign,affaire:lead.id})]
  for(const row of approvedRows.filter(c=>c.caseType==='salesMessage'&&same(c.details.opportunity,origin.reference))
    .sort((a,b)=>a.details.received.localeCompare(b.details.received)||a.id-b.id))
    entries.push(line(row.details.reference,++total,{date:row.details.received,canal:row.details.channel,campagne:origin.campaign,affaire:lead.id}))
  return book(n===281?'Parcours depuis le premier contact':'Demandes de la même affaire',entries)
}

function marketing(file,ctx){
  const {details:d,linkedId}=file,{state,today}=ctx,n=codeNumber(file)
  const lot=id=>ctx.get('lots',id)
  if(n===289||n===290){
    const entries=series(state,linkedId).filter(c=>c.caseType==='salesListing').map(c=>{
      const l=lot(c.linkedId),ad=c.details
      const withdrawal=prospectSales.withdrawn(state,linkedId,c.id)
      const useless=!prospectSales.available(l,state,today)||!l.price
      const action=withdrawal?.status==='confirmed'?'Retirée':withdrawal?.status==='pending'?'Attendre confirmation':
        useless?(ad.connector==='Non'?'Retrait manuel':'Demander retrait'):ad.published!==l.price?'Corriger':'Conforme'
      return line(ad.channel,l.price-ad.published,{annonce:c.id,lot:l.id,publie:ad.published,tarif:l.price,action})
    })
    return book(n===289?'Rectifications par canal':'File de retrait des annonces',entries)
  }
  if(n===299){
    const l=lot(linkedId)
    const matches=prospectSales.candidates(l,state,today,d.channel)
    const entries=matches.map(id=>{
      const consent=series(state,id).filter(c=>c.caseType==='clientCommunication'&&c.details.channel===d.channel)
        .sort((a,b)=>b.details.effective.localeCompare(a.details.effective))[0]
      return line('Contact n° '+id,id,{canal:d.channel,accord:consent.id,recueil:consent.details.effective,lot:l.id,tarif:l.price})
    })
    return book('Relances autorisées à la date du contrôle',entries.length?entries:[line('Aucun destinataire',0)])
  }
  if(n===296)return book('Droits de diffusion du constat',[line(d.tour,d.photo,{lot:linkedId,autorisation:'Interdite',
    suite:d.photo==='Contestée'?'Isoler le cliché et instruire la contestation':'Conserver en interne'})])
  if(n===298){
    const groups=new Map()
    for(const row of state.caseFiles.filter(c=>c.caseType==='salesTour'&&approved(c)&&c.details.status!=='Prévue'&&c.details.barrier!=='Aucun')){
      const k=row.details.barrier
      if(!groups.has(k))groups.set(k,line(k,0,{absences:0,visites:0,lots:0}))
      const g=groups.get(k)
      g.value++
      g.lots+=group(row).length
      if(row.details.status==='Absence')g.absences++
      else g.visites++
    }
    return book('Freins par motif',groups.size?[...groups.values()]:[line('Aucun frein',0)])
  }
  const ordered=group(file).map(lot).sort((a,b)=>[a.developmentId,a.phaseCode,a.blockCode,a.number].join('/')
    .localeCompare([b.developmentId,b.phaseCode,b.blockCode,b.number].join('/'),'fr',{numeric:true}))
  const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
  const prior=d.previous&&prospectSales.previousTour(state.caseFiles,linkedId,d)
  const titles={291:'Circuit ordonné',292:'Rendez-vous sans carte',293:'Planning du véhicule',294:'Bon de tournée',295:'Reprogrammation des absences',297:'Historique des contre-visites'}
  return book(titles[n],ordered.map((l,i)=>line('Étape '+(i+1),l.id,{programme:l.developmentId,ilot:l.blockCode||'Sans îlot',lot:l.number,
    date:d.date,repere:d.meeting,vehicule:d.vehicle,minutesVehicule:i?0:mins(d.end)-mins(d.start),
    visites:d.status==='Effectuée'?1:0,issue:d.status,delaiDepuisVisite:prior?days(prior.details.date,d.date):0})))
}

export function automate(file,ctx,result){
  const n=codeNumber(file)
  if(n<286||n===300)return prospects(file,ctx)
  if(n<300)return marketing(file,ctx)
  if(n<=320)return reservations(file,ctx)
  if(n<=340)return contracts(file,ctx)
  if(file.caseType==='saleAllocation'){
    const {buyer,payment}=file.details
    const lines=prospectSales.buyerStatement(buyer,ctx.state).lines
    let total=0
    return book(n===349?'Ventilation par parcelle':n===350?'Journal des excédents':'Grand livre de l’acquéreur',
      lines.filter(r=>n===359||r.payment===payment).map(r=>{
        total+=r.value
        return line(r.lotId?'Lot n° '+r.lotId:'Crédit disponible',r.value,
          {acquereur:buyer,recu:r.payment,imputation:r.lotId?r.value:0,credit:r.lotId?0:r.value,cumul:total})
      }))
  }
  return timeline(file,ctx)
}

function reservations(file,ctx){
  const {state,today,check}=ctx,{details:d,linkedId}=file,n=codeNumber(file)
  const files=state.caseFiles
  const lot=id=>ctx.get('lots',id)
  if(n===306){
    const queue=series(state,linkedId).filter(c=>c.caseType==='optionQueue')
      .sort((a,b)=>a.details.rank-b.details.rank||a.history[0].stamp.localeCompare(b.history[0].stamp)||a.id-b.id)
    return book('Ordre d’appel des candidats',queue.map((r,i)=>line('Position '+(i+1),r.details.buyer,
      {rang:r.details.rank,inscription:r.history[0].stamp,dossier:r.id})))
  }
  const source=file.caseType==='salesOption'?file:files.find(c=>c.caseType==='salesOption'&&approved(c)&&
    (c.id===d.source||d.option&&same(c.details.reference,d.option)&&c.linkedId===linkedId))
  if(n===320){
    const stock=lot(linkedId)
    const matches=files.filter(c=>c.caseType==='salesOption'&&approved(c)&&group(c).includes(linkedId)&&live(c,files,today))
    return book('Anomalies de réservation',[line('Lot n° '+linkedId,matches.length,{stock:stock.status,
      attribue:stock.clientId||0,options:matches.map(c=>c.id).join(', '),quarantaine:d.finding==='Incohérence'})])
  }
  check(source,'Engagement d’origine absent.',409)
  const o=source.details,end=prospectSales.expiry(source,files),lots=group(source).map(lot)
  const total=lots.reduce((sum,l)=>sum+l.price,0)
  const deadline=live(source,files,today)
  if(n===310){
    const amendments=files.filter(c=>c.caseType==='optionExtension'&&c.details.source===source.id&&approved(c))
      .sort((a,b)=>a.details.previous.localeCompare(b.details.previous))
    return book('Chronologie des prorogations',amendments.map(c=>line('Avenant n° '+c.id,days(c.details.previous,c.details.until),
      {debut:c.details.previous,fin:c.details.until,joursAjoutes:days(o.expires,c.details.until),motif:c.details.reason})))
  }
  if(n===307)return book('Registre anti-doublon des rappels',[line(o.reference,source.id,{cle:source.id+'-'+d.date,canal:d.channel,
    destinataire:o.buyer,programmee:d.date,echeance:end,jours:days(d.date,end)})])
  if(n===317||n===318)return book('Décision financière à instruire',[line(o.reference,o.received,{client:o.buyer,
    payeur:o.payer||o.buyer,demandeur:d.initiator,motif:d.reason,lots:lots.map(l=>l.id).join(', '),joursDepuisVisa:days(source.history.at(-1).stamp.slice(0,10),d.date),
    rembourse:0,source:source.id})])
  const titles={301:'Admissibilité par lot',302:'Verrous exclusifs',303:'Horloge des engagements',304:'Délais par programme',
    305:'Attribution du plafond',308:'Libération à échéance',309:'Options avec fonds à examiner',311:'Grille tarifaire engagée',
    313:'Compléments par lot à demander',315:'Continuité des verrous de substitution',316:'Chaîne des bénéficiaires',319:'Passage au dossier de vente'}
  const policy=files.find(c=>c.caseType==='optionPolicy'&&approved(c)&&c.linkedId===lots[0].developmentId)?.details
  const threshold=Number(source.metrics['Minimum de réservation'].replace(/[^0-9]/g,''))
  const held=n===305?new Set(files.filter(c=>c.caseType==='salesOption'&&approved(c)&&c.id!==source.id&&
    c.details.buyer===o.buyer&&live(c,files,today)&&lot(c.linkedId).developmentId===lots[0].developmentId).flatMap(group)).size:0
  let base=0,allocated=0
  const required=Math.max(0,threshold-o.received)
  const entries=lots.map((l,i)=>{
    const fields={option:source.id,lot:l.id,client:o.buyer,prix:l.price,echeance:end,verrou:deadline}
    if(n===301)Object.assign(fields,{programme:l.developmentId,mandant:owner(l,ctx),usage:l.usageType})
    if(n===302)fields.cle=ctx.agencyId+'-'+l.id
    if(n===303)fields.horodatage=source.history.find(h=>h.stage==='approved').stamp
    if(n===304)Object.assign(fields,{duree:policy?.duration,joursRestants:days(today,end)})
    if(n===305)Object.assign(fields,{rang:held+i+1,limite:policy?.limit,depassement:held+i+1>policy?.limit,visa:o.visa||''})
    if(n===308)fields.libreAuPlusTot=o.received||o.kind==='Réservation'?'Décision nécessaire':plus(end,1)
    if(n===309)Object.assign(fields,{fondsDuGroupe:i===0?o.received:0,revue:plus(end,1),maintien:o.received>0})
    if(n===311)Object.assign(fields,{surface:l.area,prixM2:Math.round(l.price/l.area),numero:l.number})
    if(n===313){
      base+=l.price
      const cumulative=Number(BigInt(required)*BigInt(base)/BigInt(total))
      fields.complement=cumulative-allocated
      fields.document='Demande non encaissée'
      allocated=cumulative
    }
    if(n===315)Object.assign(fields,{cible:d.target,verrouCible:files.find(c=>approved(c)&&c.caseType==='salesOption'&&
      c.details.buyer===o.buyer&&group(c).includes(d.target)&&live(c,files,today))?.id})
    if(n===316)Object.assign(fields,{nouveau:d.newBuyer,payeur:o.payer||o.buyer})
    if(n===319)fields.offre=series(state,linkedId).find(c=>c.caseType==='salesOffer'&&c.details.buyer===o.buyer&&c.details.decision==='Acceptée')?.id
    return line('Lot '+l.number,n===313?fields.complement:l.price,fields)
  })
  return book(titles[n]||'Journal des engagements',entries)
}

// Fermer une tâche ou archiver la preuve n'annule pas le visa initial.
// Une nouvelle condition de même nom exige sa propre levée, postérieure
// à la demande et rattachée au même lot et à la même promesse.
function cleared(condition,files){
  const stamp=c=>c.history?.at(-1)?.stamp
  const valid=c=>c.details.result==='Levée'&&!!c.details.proof?.trim()
  if(approved(condition)&&valid(condition))return true
  return files.some(c=>{
    if(c.caseType!=='saleCondition'||c.linkedId!==condition.linkedId||!valid(c)||
      !same(c.details.promise,condition.details.promise)||!same(c.details.condition,condition.details.condition))return false
    const visa=c.history?.findLast(h=>h.stage==='approved')?.stamp
    if(!approved(c)&&!(c.stage==='archived'&&visa))return false
    const date=visa||(approved(c)&&stamp(c)),opened=stamp(condition)
    return date&&opened&&date!==opened?date>opened:c.id>condition.id
  })
}

function contracts(file,ctx){
  const {state,today}=ctx,{details:d,linkedId}=file,n=codeNumber(file)
  const docs=series(state,linkedId)
  if(n<=325){
    const titles={321:'Validité des offres',322:'Chaîne de négociation',323:'Offres nettes au mandant',324:'Consentements du vendeur',325:'Attributions exclusives'}
    const offers=docs.filter(c=>c.caseType==='salesOffer')
    return book(titles[n],offers.sort((a,b)=>(b.details.price-b.details.fees)-(a.details.price-a.details.fees)||a.details.delay-b.details.delay)
      .map(c=>{
        const x=c.details,prior=x.previous&&offers.find(r=>same(r.details.reference,x.previous))
        return line(x.reference,x.price-x.fees,{lot:linkedId,client:x.buyer,decision:x.decision,signature:x.decision==='Acceptée'&&!!x.signature,
          variation:prior?x.price-prior.details.price:0,precedente:prior?.id||0,joursRestants:days(today,x.until),paiementJours:x.delay,
          reglementSiAccordCeJour:x.until>=today&&x.decision!=='Refusée'?plus(today,x.delay):'Sans objet'})
      }))
  }
  if(n<=328){
    const received=prospectSales.list(d.received)
    return book(['Répartition par office','Transmission des pièces','Accusés en attente'][n-326],
      prospectSales.list(d.sent).map(piece=>line(piece,received.includes(piece)?'Reçue':'En attente',
        {office:d.office,contact:d.contact,bordereau:d.reference,envoyee:d.date,reception:received.includes(piece)?d.ack:'',
          jours:days(d.date,received.includes(piece)?d.ack:today)})))
  }
  if(n<=331){
    const terms=state.caseFiles.filter(c=>c.caseType==='saleCondition'&&c.linkedId===linkedId&&['review','approved'].includes(c.stage)&&same(c.details.promise,d.promise))
    return book('Suivi des conditions de la promesse',terms.sort((a,b)=>a.details.due.localeCompare(b.details.due)).map(c=>{
      const x=c.details,clear=cleared(c,state.caseFiles)
      return line(x.condition,x.result,{promesse:d.promise,responsable:x.owner,phase:c.stage,joursRestants:days(today,x.due),
        echeance:x.due,blocage:!clear,justificatif:x.proof||'',confiscation:0})
    }))
  }
  if(n<=334||n===339){
    const amounts=[['Prix convenu',d.price],['Débours facturés',-d.invoice],['Honoraires',-d.fees],['Avances',-d.advance]]
    let balance=0
    const lines=amounts.map(([label,value])=>line(label,value,{solde:balance+=value,estime:label==='Débours facturés'?d.estimate:0}))
    lines.push(line('Fonds tiers isolés',d.thirdParty,{solde:balance,caisse:0}),line('Écart de rapprochement',d.statement-balance,{solde:balance,caisse:0}))
    return book('Décompte progressif du vendeur',lines)
  }
  if(n===338)return book('Inventaire de remise',[['Clés',d.keys],['Bornes',d.markers]].map(([name,count])=>
    line(name,count,{lot:linkedId,acquereur:d.buyer,date:d.date,reserves:d.reserves||'Aucune',controle:count?'Remis':'À vérifier'})))
  const pending=docs.filter(c=>c.caseType==='notaryDelivery').flatMap(c=>prospectSales.list(c.details.sent).filter(item=>!prospectSales.list(c.details.received).includes(item)))
  return book('Parcours de signature et mutation',[
    line('Promesse',d.promise,{date:d.date,client:d.promisedBuyer}),
    line('Signature',d.act?'Signée':'Prévue',{date:d.signature,client:d.buyer,procuration:d.authority||'Sans objet',delai:days(d.date,d.signature)}),
    line('Mutation',d.transfer?'Confirmée':'À vérifier',{acteDeclare:!!d.act}),
    line('Clôture',d.close,{piecesManquantes:pending.length,enAttente:d.pending,interventionStock:false})])
}

// Les résultats sont des instantanés. Pour une écriture ultérieure, relire
// les dossiers vivants, leurs dates d'effet et les éventuels avenants.
export function guard(kind,row,old,ctx){
  if(!['lots','caseFiles'].includes(kind)||!row)return
  const {today,check}=ctx
  const files=ctx.state.caseFiles
  const reject=message=>check(false,message,409)
  const lotId=kind==='lots'?row.id:row.linkedId
  const sale=kind==='lots'&&row.status==='Vendu'&&old?.status!=='Vendu'
  const deed=kind==='caseFiles'&&['review','approved'].includes(row.stage)&&
    ((row.caseType==='deedClosing'&&(row.details.act||row.details.transfer||row.details.close==='Oui'))||row.caseType==='saleHandover')
  if(sale||deed){
    const unresolved=files.find(c=>c.caseType==='saleCondition'&&c.linkedId===lotId&&
      ['review','approved'].includes(c.stage)&&!cleared(c,files))
    if(unresolved)reject('Condition suspensive encore ouverte · '+unresolved.details.condition+'. Faites viser sa levée avec justificatif.')
  }
  if(kind==='caseFiles'&&row.caseType==='saleCondition'&&row.stage==='archived'&&old&&approved(old)&&!cleared(old,files))
    reject('Condition suspensive · une levée justifiée et visée est requise avant archivage.')
  const current=files.filter(c=>active(c)&&!c.application.closed)
  if(!current.length)return
  const linked=current.filter(c=>c.linkedId===lotId)
  const openOption=(opt,id)=>approved(opt)&&opt.caseType==='salesOption'&&group(opt).includes(id)&&live(opt,files,today)
  const cancellation=id=>current.some(c=>c.caseType==='salesCancellation'&&files.some(opt=>
    openOption(opt,id)&&c.linkedId===opt.linkedId&&same(c.details.option,opt.details.reference)))
  if(kind==='lots'&&old){
    const option=current.find(c=>openOption(c,lotId))
    if(option&&['price','number','area','usageType','blockCode','phaseCode','developmentId','idufci','cadastralRef']
      .some(k=>row[k]!==old[k]))reject('Option appliquée · conditions et identité du lot verrouillées.')
    if(row.status!==old.status&&['Réservé','Vendu'].includes(row.status)){
      if(cancellation(lotId))reject('Annulation en instruction. Revoir la décision avant attribution.')
      if(linked.some(c=>c.caseType==='salesOffer'&&c.details.decision==='Acceptée'&&c.details.buyer===row.clientId&&
        row.price!==c.details.price))reject('Le prix du lot diffère du prix accepté. Rapprochez le dossier de vente.')
      if(row.status==='Vendu'){
        const deeds=linked.filter(c=>c.caseType==='deedClosing')
        if(deeds.length&&!deeds.some(c=>c.details.act&&c.details.buyer===row.clientId&&c.details.signature<=today))
          reject('Signature prévue uniquement. Enregistrez le dossier signé avant la vente.')
      }
    }
    return
  }
  if(kind!=='caseFiles'||!['review','approved'].includes(row.stage))return
  const d=row.details
  followUp(row,ctx,current,linked,reject)
  if(row.caseType==='salePlan'){
    const plans=series(ctx.state,lotId).filter(c=>c.caseType==='salePlan'&&left(c,ctx))
    const tracked=linked.some(c=>['salePlan','planAmendment','saleDiscount'].includes(c.caseType))
    if(tracked&&plans.length&&!plans.some(c=>same(c.details.reference,d.compare)))
      reject('Un échéancier est en vigueur. Utilisez la comparaison puis un avenant pour le remplacer.')
  }
  if(row.caseType==='optionChange'||row.caseType==='optionNotice'||row.caseType==='optionExtension'){
    const opt=files.find(c=>c.id===d.source&&c.caseType==='salesOption')
    if(opt&&group(opt).some(cancellation))reject('Annulation en instruction. Relance ou modification suspendue.')
  }
  if(row.caseType==='salesTour'&&d.status==='Prévue'&&group(row).some(id=>current.some(c=>c.caseType==='salesObservation'&&
    c.linkedId===id&&c.details.photo==='Contestée'&&d.reference===c.details.tour)))
    reject('Référence de visite associée à une contestation. Créez une nouvelle référence.')
  if(row.caseType==='deedClosing'&&d.act){
    const promises=linked.filter(c=>c.caseType==='deedClosing'&&!c.details.act)
    if(promises.length&&!promises.some(c=>same(c.details.promise,d.promise)&&c.details.date===d.date&&c.details.promisedBuyer===d.buyer))
      reject('Acte et promesse appliquée incompatibles. Vérifiez les références et les parties.')
    if(cancellation(lotId))reject('Annulation en instruction. Signature suspendue.')
  }
}

// Reconstituer les consignes du prochain dossier en soumission et à nouveau au visa.
// Les montants sont des projections, jamais des mouvements de caisse.
function followUp(row,ctx,current,linked,reject){
  const {caseType:type,linkedId:id,details:d}=row,{state,today}=ctx
  const files=state.caseFiles.filter(c=>c.id!==row.id)
  const latest=(t,test=()=>true)=>linked.filter(c=>c.caseType===t&&test(c.details)).sort((a,b)=>b.id-a.id)[0]
  const add=fields=>Object.assign(row.metrics??={},fields)
  const byId=x=>files.find(c=>c.id===x&&approved(c))
  const lot=state.lots?.find(l=>l.id===id)
  if(type==='salesMessage'){
    const source=files.find(c=>approved(c)&&c.caseType==='salesOpportunity'&&c.linkedId===id&&same(c.details.reference,d.opportunity))
    const attached=x=>same(x.opportunity,d.opportunity)
    const response=latest('salesResponse',attached)
    if(source&&(active(source)||response||latest('salesMessage',attached))){
      const lead=source.details
      const channels=files.filter(c=>approved(c)&&c.linkedId===id&&c.caseType==='salesMessage'&&attached(c.details)).map(c=>c.details.channel)
      add({'Acquisition':lead.channel+' · '+lead.campaign,'Canaux cumulés':[...new Set([lead.channel,...channels,d.channel])].join(', '),
        'Jours avant achat envisagé':days(d.received,lead.target),'Première réponse constatée':response?.metrics['Délai ouvré']||'À documenter'})
    }
  }
  if(type==='salesOpportunity'&&current.some(c=>c.caseType==='salesOutcome'&&same(byId(c.details.source)?.details.campaign,d.campaign))){
    const history=prospectSales.campaignReport(files).find(g=>g.channel===d.channel&&same(g.campaign,d.campaign))
    if(history)add({'Conversion précédente (%)':history.percent,'Affaires cumulées':history.count+1,'Conversions antérieures':history.won})
  }
  if(type==='salesSelection'){
    const set=x=>prospectSales.list(x).map(Number).sort((a,b)=>a-b).join(',')
    if(latest(type,x=>x.expires>=today&&set(x.lots)===set(d.lots)))reject('Sélection identique encore active pour ce client.')
  }
  if(type==='salesListing'){
    const ad=latest(type,x=>same(x.channel,d.channel))
    if(ad&&!prospectSales.available(lot,state,today))reject('Annonce à retirer avant toute republication sur ce canal.')
    if(ad)add({'Correction du prix publié':d.published-ad.details.published,'Ancien écart au tarif':ad.details.published-lot.price})
    const drop=latest('salesPriceDrop',x=>same(byId(x.listing)?.details.channel,d.channel))
    if(drop)add({'Destinataires encore admissibles':d.published===lot.price&&d.published<byId(drop.details.listing).details.published?
      prospectSales.candidates(lot,state,today,drop.details.channel).length:0})
  }
  if(type==='salesObservation'){
    if(d.photo==='Interne'&&current.some(c=>c.caseType===type&&c.details.photo==='Contestée'&&same(c.details.proof,d.proof)&&same(c.details.tour,d.tour)))
      reject('Cliché contesté sur cette tournée. Traitez la contestation avant réutilisation.')
    const tour=current.find(c=>c.caseType==='salesTour'&&same(c.details.reference,d.tour)&&group(c).includes(id))
    if(tour){
      const t=tour.details
      add({'Lot du circuit':group(tour).indexOf(id)+1,'Lots visités ensemble':group(tour).length,'Départ':t.meeting,
        'Visite initiale':t.previous||t.reference,'Occurrences du frein':t.barrier==='Aucun'?0:files.filter(c=>approved(c)&&c.caseType==='salesTour'&&group(c).includes(id)&&c.details.barrier===t.barrier).length})
    }
  }
  if(type==='salesTour'){
    const plate=s=>key(s).replace(/[ -]/g,'')
    const last=current.filter(c=>c.caseType===type&&c.details.date===d.date&&plate(c.details.vehicle)===plate(d.vehicle)&&c.details.end<=d.start)
      .sort((a,b)=>b.details.end.localeCompare(a.details.end))[0]
    const minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3))
    if(last)add({'Retour précédent':last.details.meeting,'Battement véhicule (min)':minutes(d.start)-minutes(last.details.end),
      'Reprise après absence':last.details.status==='Absence'&&group(row).some(i=>group(last).includes(i))?last.details.reference:'Non'})
  }
  if(type==='optionQueue'&&latest(type)){
    const stamp=c=>c.history?.[0]?.stamp||'9999'
    const queue=series(state,id).filter(c=>c.caseType===type&&c.id!==row.id).concat(row)
      .sort((a,b)=>a.details.rank-b.details.rank||stamp(a).localeCompare(stamp(b))||(a.id??Infinity)-(b.id??Infinity))
    const ahead=queue.slice(0,queue.indexOf(row))
    add({'Prédécesseur à appeler':ahead.at(-1)?.details.buyer||'Aucun','Candidats devant':ahead.length})
  }
  if(type==='optionNotice'){
    const opt=byId(d.source)
    const change=latest('optionChange',x=>x.source===d.source)
    if(opt&&(active(opt)||change||latest('optionExtension',x=>x.source===d.source))){
      const o=opt.details,end=prospectSales.expiry(opt,files),policy=files.find(c=>approved(c)&&c.caseType==='optionPolicy'&&c.linkedId===lot.developmentId)
      const min=Number(opt.metrics['Minimum de réservation'].replace(/[^0-9]/g,''))
      const changeLine=change?.application.automation.entries[0]
      add({'Mandant du rappel':owner(lot,ctx),'Titulaire du verrou':o.buyer,'Lots à rappeler':group(opt).length,
        'Visa initial':opt.history.find(h=>h.stage==='approved').stamp,'Marge après rappel (jours)':days(d.date,end),
        'Plafond programme':policy?.details.limit||'À revoir','Dérogation':o.visa||'Aucune',
        'Libération théorique':o.received||o.kind==='Réservation'?'Suspendue':plus(end,1),
        'Fonds à rapprocher':o.received,'Complément à demander':Math.max(0,min-o.received),
        'Lot de substitution':changeLine?.cible||'Aucun','Bénéficiaire proposé':changeLine?.nouveau||o.buyer,
        'Payeur à conserver':o.payer||o.buyer,'Offre de conversion':changeLine?.offre||'Aucune'})
    }
  }
  if(type==='optionExtension'){
    const notice=latest('optionNotice',x=>x.source===d.source)
    if(notice)add({'Relance à replanifier':notice.details.date,'Nouveau préavis (jours)':days(notice.details.date,d.until)})
  }
  if(type==='deedClosing'){
    const conditions=linked.filter(c=>c.caseType==='saleCondition'&&same(c.details.promise,d.promise))
    if(conditions.length){
      const open=conditions.filter(c=>!cleared(c,files)).sort((a,b)=>a.details.due.localeCompare(b.details.due))
      add({'Priorité de levée':open[0]?.details.condition||'Aucune','Justificatifs de levée':conditions.filter(c=>c.details.result==='Levée'&&c.details.proof).length,
        'Garanties ouvertes au suivi':open.length,'Responsable de relance':open[0]?.details.owner||'Sans objet'})
    }
    const offer=latest('salesOffer',x=>x.buyer===d.buyer)
    if(offer){
      const o=offer.details
      const prev=files.find(c=>approved(c)&&c.caseType==='salesOffer'&&c.linkedId===id&&c.details.buyer===d.buyer&&o.previous&&same(c.details.reference,o.previous))
      add({'Validité de l’offre':o.until,'Net proposé':o.price-o.fees,'Variation négociée':prev?o.price-prev.details.price:0,
        'Règlement envisagé':o.delay<=days(d.signature,'9999-12-31')?plus(d.signature,o.delay):'Délai hors calendrier','Consentement à vérifier':o.decision==='Acceptée'?o.signature:'Signature à obtenir'})
    }
    const delivery=latest('notaryDelivery')
    if(delivery){
      const t=delivery.details,missing=prospectSales.list(t.sent).filter(v=>!prospectSales.list(t.received).includes(v))
      if(missing.length&&d.close==='Oui')reject('Bordereau incomplet. Rapprochez les pièces avant clôture.')
      add({'Étude chargée':t.office,'Délai d’accusé (jours)':t.ack?days(t.date,t.ack):'En attente','À réclamer':missing.join(', ')||'Aucune pièce'})
    }
    const balance=latest('notaryBalance')?.details
    if(balance)add({'Solde à rapprocher':balance.price-balance.fees-balance.invoice-balance.advance,
      'Surcoût de l’étude':balance.invoice-balance.estimate,'Hors caisse agence':balance.thirdParty,'Avance à déduire':balance.advance})
  }
  if(type==='optionReconciliation'){
    const finding=latest(type,x=>x.finding==='Incohérence')
    if(finding)add({'Quarantaine depuis (jours)':days(finding.history.find(h=>h.stage==='approved').stamp.slice(0,10),today),
      'Évolution du rapprochement':d.finding==='Concordance'?'Levée à faire confirmer':'Anomalie persistante','Réservation à vérifier':lot.clientId||'Non affectée'})
  }
  if(type==='saleCondition'){
    const deed=latest('deedClosing',x=>same(x.promise,d.promise)&&x.act)
    if(deed)add({'Acte à réexaminer':deed.details.act,'Formalité liée':deed.details.transfer?'Mutation déjà confirmée':'Mutation en attente'})
  }
  if(type==='salePlan'&&d.compare){
    const plan=files.find(c=>approved(c)&&c.caseType==='salePlan'&&c.linkedId===id&&same(c.details.reference,d.compare))
    if(plan&&latest('saleDiscount',x=>x.plan===plan.id)){
      const balance=left({...plan,details:{...d,compare:plan.details.compare}},ctx)
      if(balance)add({'Remise à reporter':balance.reduction,'Capital net proposé':balance.outstanding})
    }
  }
  if(type==='saleHandover'){
    if(latest(type,x=>same(x.act,d.act)&&x.buyer===d.buyer&&x.keys===d.keys&&x.markers===d.markers&&x.date===d.date&&same(x.reserves,d.reserves)))
      reject('Inventaire de remise déjà enregistré pour cet acte et cette date.')
    const deed=latest('deedClosing',x=>same(x.act,d.act)&&x.buyer===d.buyer)?.details
    if(deed)add({'Mutation à la remise':deed.transfer||'À confirmer','Jours depuis signature':days(deed.signature,d.date),'Suspens à la remise':deed.pending})
  }
  const projected=()=>({...state,caseFiles:[...files,{...row,stage:'approved'}]})
  if(type==='saleAllocation'){
    const plan=latest('salePlan',x=>!x.compare)
    const terms=plan&&left(plan,ctx)
    if(terms)add({'Imputation à justifier hors capital':Math.max(0,d.amount-terms.outstanding)})
  }
  if(type==='saleAllocation'&&current.some(c=>c.caseType===type&&c.details.buyer===d.buyer)){
    const s=prospectSales.buyerStatement(d.buyer,projected())
    add({'Reçus cumulés':s.received,'Crédit non affecté':s.credit,'Lots imputés':new Set(s.lines.map(t=>t.lotId).filter(Boolean)).size,
      'Imputations de ce lot':s.lines.reduce((sum,t)=>sum+(t.lotId===id?t.value:0),0)})
  }
  if(type==='saleDiscount'){
    const plan=byId(d.plan)
    const proposal=plan&&latest('salePlan',x=>x.compare&&same(x.compare,plan.details.reference))
    if(!plan||!(active(plan)||proposal||latest('planAmendment',x=>x.target===plan.id)))return
    const projection=prospectSales.planStatus(plan,projected(),today)
    if(!projection)return
    const p=plan.details,open=projection.payments.filter(t=>t.open)
    add({'Premier reliquat':open[0]?.open||0,'Dernier reliquat':open.at(-1)?.open||0,
      'Termes encore ouverts':open.length,'Calendrier révisé':open.map(t=>t.date).join(', '),
      'Relance après remise':projection.next||(!open.length?'Soldé':'Gelée'),'Retard après remise':projection.delay,
      'Exigible après remise':projection.due,'Coût révisé':projection.outstanding+p.deposit+p.paid+p.fees,
      'Simulation avec anticipation':Math.max(0,projection.outstanding-(p.early||0)),
      'Proposition à recalculer':proposal?.details.reference||'Aucune'})
  }
}
