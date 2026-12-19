// Les visas existants portent déjà les verrous commerciaux. La réservation
// signée est la seule opération de ce module qui écrive dans le stock.
const normalized=v=>String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
const eq=(a,b)=>normalized(a)===normalized(b)
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
const plus=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10)
const money=n=>n.toLocaleString('fr-FR')+' FCFA'
const rows=(items,key,format)=>Object.fromEntries(items.map((a,i)=>[key+' '+(i+1),format(a)]))
const ids=r=>[r.linkedId,...prospectSales.list(r.details.others).map(Number)]
const task=(title,summary,values,due,kind='Ventes')=>({title,summary,values,kind,...(due?{due}:{})})
const label=l=>'#'+l.id+' · '+[l.phaseCode,l.blockCode,l.number].filter(Boolean).join(' / ')
const covered=(c,id)=>ids(c).includes(id)
const line=(date,amount)=>date+' · '+money(amount)
const approved=c=>c.stage==='approved'
const sameOption=(row,opt)=>row.caseType==='salesCancellation'&&row.linkedId===opt.linkedId&&
  eq(row.details.option,opt.details.reference)&&(row.stage==='review'||approved(row)||row.approvedBy)

// Calculé sous la même transaction au visa et lors de la mise en stock.
export function salesSource(file,get,list){
  const lots=ids(file).map(id=>get('lots',id))
  const project=get('developments',lots[0].developmentId)
  const mandates=list('mandates').filter(m=>!m.propertyId&&m.ownerId===project.ownerId&&m.landRight==='Réservation et vente')
  const policies=list('caseFiles').filter(c=>approved(c)&&c.caseType==='optionPolicy'&&c.linkedId===project.id)
  return [lots,project,mandates,policies]
}

function commitment(file,ctx){
  const {state,today,check}=ctx,{details:d,metrics:m}=file
  const files=state.caseFiles
  const end=prospectSales.expiry(file,files)
  const reserved=d.kind==='Réservation'
  const expired=end<today
  const lots=ids(file).map(id=>ctx.get('lots',id))
  const keys=lots.map(l=>l.id)
  check(!files.some(c=>sameOption(c,file)),'Demande d’annulation déjà instruite pour cette référence.',409)
  const values={Engagement:d.reference,Acquéreur:d.buyer,Parcelles:lots.map(label).join(' • '),Validité:end,
    'Montant déclaré (FCFA)':d.received,'Jour de contrôle':today}
  if(expired&&!reserved){
    const protectedFunds=d.received>0
    return task(protectedFunds?'Revue des fonds à l’échéance':'Constat de fin d’option',
      protectedFunds?'Examiner les fonds déclarés avant toute libération.':'Le verrou de cette option a expiré. Contrôler les autres engagements avant remise en marché.',
      {...values,'Échue depuis (jours)':days(end,today)},protectedFunds?today:undefined,'Options')
  }
  check(!expired,'Échéance dépassée. Revoir la réservation signée.',409)
  ctx.geoGuard(keys)
  const project=ctx.get('developments',lots[0].developmentId)
  const policy=files.find(c=>approved(c)&&c.caseType==='optionPolicy'&&c.linkedId===project.id)?.details
  check(policy&&new Set(keys).size===keys.length,'Conditions du programme ou sélection des lots à revoir.',409)
  const others=files.filter(c=>approved(c)&&c.caseType==='salesOption'&&c.id!==file.id&&
    (c.details.kind==='Réservation'||c.details.received>0||prospectSales.expiry(c,files)>=today))
  const alreadyHeld=new Set(others.filter(c=>c.details.buyer===d.buyer&&state.lots.some(l=>l.id===c.linkedId&&l.developmentId===project.id)).flatMap(ids))
  check(alreadyHeld.size+lots.length<=policy.limit||d.visa?.trim(),'Dépassement du plafond sans visa.',409)
  for(const lot of lots){
    check(lot.status==='Disponible'&&!lot.clientId&&lot.developmentId===project.id&&!others.some(c=>covered(c,lot.id)),
      'Lot indisponible ou déjà engagé · '+label(lot),409)
    const issues=[...logisLand.reasons(project,lot,state.mandates,today),...logisOptionLock({...lot,clientId:d.buyer},files,today)]
    check(!issues.length,issues.join(' · '),409)
  }
  const total=lots.reduce((n,l)=>n+l.price,0)
  const floor=Math.ceil(total*policy.threshold/100)
  const terms=lots.map(l=>l.number+' · '+money(l.price)).join(' | ')
  check(Number.isSafeInteger(total*100)&&terms===m['Conditions figées au visa']&&money(floor)===m['Minimum de réservation'],
    'Les prix ou les conditions ne correspondent plus au visa.',409)
  check(d.received<=total&&(!d.received||d.payment?.trim()),'Montant ou justificatif à vérifier.',409)
  const due=Math.max(0,floor-d.received)
  Object.assign(values,{'Prix total (FCFA)':total,'Seuil (FCFA)':floor,'Complément au seuil (FCFA)':due,
    'Encours du client (lots)':alreadyHeld.size+lots.length,'Limite par client':policy.limit,
    'Échéance initiale':d.expires,'Jours disponibles':days(today,end),'Dérogation':d.visa||'Aucune'})
  if(reserved){
    check(d.signature?.trim()&&!due,'Signature et acompte minimum requis.',409)
    // Toutes les vérifications de groupe précèdent la première écriture. Le
    // moteur transactionnel annule l’ensemble si une mutation échoue.
    for(const l of lots)ctx.mutate('lots',l.id,{status:'Réservé',clientId:d.buyer,expectedRevision:l.revision||0})
    return task('Réservation inscrite au stock',lots.length+' lot(s) réservés ensemble. Contrôler la promesse avant toute vente.',
      {...values,'Lots réservés':lots.length,'Accord signé':d.signature},end,'Réservations')
  }
  const order=due?'Demande de règlement · '+money(due)+' avant la fin du '+end+'. Ne vaut pas reçu.':'Seuil atteint. Vérifier la signature de réservation.'
  const instructions={
    EX301:'Admissibilité contrôlée au jour de l’application',
    EX302:'Contrôle des engagements concurrents',
    EX303:'Horodatage du verrou',EX304:'Échéance du programme',
    EX305:'Contrôle du plafond client',EX308:'Fin de validité de l’option',
    EX309:'Revue financière de l’option',EX311:'Conditions de vente conservées',EX313:'Demande de règlement à préparer'
  }
  return task(instructions[file.originEx]||'Suivi de l’option',d.received?'Revue financière requise avant libération. '+order:order,
    {...values,'Visa enregistré':file.history.findLast(h=>h.stage==='approved').stamp,'Prix par lot':terms,
      'Issue à échéance':d.received?'Maintenir le verrou et vérifier les fonds':'Expiration automatique le '+plus(end,1)},
    end,'Options')
}

function schedule(file,ctx){
  const {state,today,check}=ctx,{details:d,originEx:code}=file
  const current=r=>prospectSales.planStatus(r,state,today)
  const plan=id=>state.caseFiles.find(c=>c.id===id&&c.linkedId===file.linkedId&&c.caseType==='salePlan'&&approved(c))
  if(code==='EX355'&&d.compare){
    const old=state.caseFiles.find(c=>c.caseType==='salePlan'&&c.linkedId===file.linkedId&&eq(c.details.reference,d.compare)&&approved(c))
    check(old&&current(old),'Le plan comparé n’est plus en vigueur.',409)
    const previous=old.details
    return task('Comparatif avant avenant','Présenter les deux calendriers au client avant signature.',
      {'Plan en vigueur':previous.reference,Proposition:d.reference,'Ancien coût (FCFA)':previous.price+previous.fees,
        'Coût proposé (FCFA)':d.price+d.fees,'Termes avant':previous.count,'Termes proposés':d.count,
        'Variation par terme hors frais (FCFA)':Math.floor((d.price-d.deposit)/d.count)-Math.floor((previous.price-previous.deposit)/previous.count)},
      today,'Échéanciers')
  }
  const source=file.caseType==='planAmendment'?plan(d.target):file.caseType==='saleDiscount'?plan(d.plan):file
  const projection=current(source)
  check(projection,'Plan remplacé ou proposition en attente d’un avenant visé.',409)
  const {payments,outstanding,due,next,delay,credit,reduction}=projection
  const p=source.details
  const frozen=p.freezeUntil>=today
  const open=payments.filter(t=>t.open>0)
  const values={Plan:p.reference,'Principal initial (FCFA)':p.price-p.deposit,'Frais distincts (FCFA)':p.fees,
    'Principal ouvert (FCFA)':outstanding,'Exigible (FCFA)':due,'Crédit (FCFA)':credit,'Remises (FCFA)':reduction,
    'Termes soldés':payments.length-open.length,'Nombre de termes':payments.length,
    'Prochain appel':next||'Aucun','Ancienneté (jours)':delay,
    ...rows(payments,'Terme',t=>t.date+' · '+t.amount+' FCFA · reste '+t.open)}
  const titles={EX341:'Capital après acompte',EX342:'Tableau de mensualités',EX343:'Calendrier trimestriel',EX344:'Appels par récolte',
    EX345:'Échéance finale majorée',EX346:'Appels en fin de mois',EX347:'Ventilation du coût acquéreur',EX348:'Imputation partielle',
    EX351:'Prochain terme après anticipation',EX352:'Simulation de solde anticipé',EX353:'Suspension des appels',
    EX354:'Rééchelonnement des termes à venir',EX355:'Tableau de comparaison',EX356:'Calendrier de remplacement',
    EX357:'Retards à relancer',EX358:'Registre des remises',EX360:'État du solde acquéreur'}
  if(file.caseType==='planAmendment'){
    values['Plan remplacé']=d.initial
    values['Avenant signé']=d.signature
    values['Termes conservés']=payments.filter(t=>t.applied||t.date<=today).length
  }
  if(file.caseType==='saleDiscount'){
    values['Remise du dossier (FCFA)']=d.amount
    values['Motif de la remise']=d.reason
  }
  if(code==='EX352')values['Après simulation (FCFA)']=Math.max(0,outstanding-(p.early||0))
  if(code==='EX345')values['Dernier terme (FCFA)']=payments.at(-1).amount
  if(code==='EX348')values['Versements imputés (FCFA)']=payments.reduce((sum,t)=>sum+t.applied,0)
  if(code==='EX357'&&due)values['Plus ancienne échéance impayée']=open[0].date
  const summary=!outstanding?'Principal soldé. Vérifier les formalités indépendamment du règlement.':
    frozen?'Vérifier la reprise des appels après le '+p.freezeUntil+'.':
    code==='EX352'?'Simulation uniquement. Le solde contractuel reste de '+money(outstanding)+'.':
    'Prochain terme ouvert · '+line(next,open[0].open)+(delay?' · retard de '+delay+' jours':'')
  return task(titles[code]||'Suivi du plan',summary,values,
    outstanding?(frozen?plus(p.freezeUntil,1):next):undefined,'Échéanciers')
}

export function apply(file,ctx){
  const {state,today,check}=ctx,{caseType:type,originEx:code,linkedId,details:d}=file
  const all=state.caseFiles
  const files=t=>all.filter(c=>c.caseType===t&&c.linkedId===linkedId&&approved(c))
  const current=id=>all.find(c=>c.id===id&&approved(c))
  const exact=(t,reference)=>files(t).find(c=>eq(c.details.reference,reference))
  const lot=id=>ctx.get('lots',id)
  check(approved(file)&&!file.application,'Ce dossier doit être visé et non encore appliqué.',409)
  if(type==='salesOption')return commitment(file,ctx)
  if(['salePlan','planAmendment','saleDiscount'].includes(type))return schedule(file,ctx)
  if(type==='salesMessage'||type==='salesResponse'||type==='salesOpportunity'||type==='salesOutcome'){
    const source=type==='salesOpportunity'?file:type==='salesOutcome'?current(d.source):exact('salesOpportunity',d.opportunity)
    check(source&&source.linkedId===linkedId&&source.caseType==='salesOpportunity','Affaire archivée ou introuvable.',409)
    const lead=source.details,open=prospectSales.outcome(source,all)==='En cours'
    const values={'Affaire n°':source.id,Origine:lead.channel,Campagne:lead.campaign,'Projet pour le':lead.target}
    if(type==='salesOutcome'){
      const group=prospectSales.campaignReport(all).find(g=>g.channel===lead.channel&&eq(g.campaign,lead.campaign))
      return task('Bilan de campagne',group.won+' conversion(s) pour '+group.count+' affaire(s) distinctes.',
        {...values,'Taux de conversion (%)':group.percent,Issue:d.result},null,'Prospection')
    }
    if(type==='salesResponse'){
      const minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3))
      const wall=days(lead.opened,d.answered)*1440+minutes(d.time)-minutes(d.arrival)
      const parts=file.metrics['Délai ouvré'].match(/\d+/g).map(Number),active=parts[0]*60+parts[1]
      return task('Contrôle de la première réponse','Comparer le délai ouvré au temps écoulé.',
        {...values,'Minutes écoulées':wall,'Minutes ouvrées':active,'Minutes de fermeture':wall-active},null,'Prospection')
    }
    const messages=files('salesMessage').filter(c=>eq(c.details.opportunity,lead.reference))
    const distance=days(today,lead.target)
    return task(({EX281:'Source de la demande',EX282:'Journal des échanges',EX283:'Priorité de rappel'})[code],
      open?'Reprendre le contact sur l’affaire '+lead.reference+'.':'Affaire clôturée, aucun rappel.',
      {...values,'Nombre de demandes':lead.messages+messages.length,'Canaux utilisés':[...new Set([lead.channel,...messages.map(c=>c.details.channel)])].join(', '),
        'Jours avant projet':distance,'Dernier échange':messages.map(c=>c.details.received).sort().at(-1)||lead.opened},
      open?(distance<30?today:plus(lead.target,-29)):null,'Prospection')
  }
  if(type==='salesSelection'){
    const chosen=prospectSales.list(d.lots).map(Number)
    check(d.expires>=today,'Sélection expirée.',409)
    ctx.geoGuard(chosen)
    check(chosen.every(n=>prospectSales.available(lot(n),state,today)),'Sélection devenue indisponible.',409)
    return task('Fin d’accès à la sélection','Vérifier les disponibilités dans l’atelier CRM avant tout partage privé.',
      {Destinataire:linkedId,'Nombre de lots':chosen.length,'Accès fermé le':plus(d.expires,1)},d.expires,'Prospection')
  }
  if(type==='salesListing'||type==='salesPriceDrop'){
    const l=lot(linkedId)
    const ad=type==='salesListing'?file:current(d.listing)
    check(ad?.caseType==='salesListing'&&ad.linkedId===linkedId,'Annonce archivée ou introuvable.',409)
    const withdrawn=prospectSales.withdrawn(state,l.id,ad.id)
    const available=prospectSales.available(l,state,today)&&l.price>0
    const delta=ad.details.published-l.price
    const values={Annonce:ad.id,Canal:ad.details.channel,'Tarif actuel (FCFA)':l.price,'Écart (FCFA)':delta}
    if(type==='salesPriceDrop'){
      ctx.geoGuard([linkedId])
      check(!withdrawn&&available&&delta>0,'Relance suspendue ou baisse non confirmée.',409)
      const contacts=prospectSales.candidates(l,state,today,d.channel)
      return task('Relances à contrôler','Vérifier le consentement de chaque contact avant envoi. Aucun message envoyé.',
        {...values,'Canal de relance':d.channel,'Prospects admissibles':contacts.length,'Dossiers à revoir':contacts.join(', ')||'Aucun'},
        contacts.length?today:null,'Prospection')
    }
    if(!available||withdrawn){
      const done=withdrawn?.status==='confirmed'
      return task('Retrait de diffusion',done?'Retrait confirmé.':withdrawn?.status==='pending'?'Réclamer la confirmation du diffuseur.':
        'Retirer l’annonce auprès de '+d.channel+' puis consigner la réponse au registre cadastral.',
        {...values,Mode:d.connector==='Non'?'Manuel':'Diffuseur à contacter'},done?null:today,'Prospection')
    }
    ctx.geoGuard([linkedId])
    return task('Contrôle du prix publié',delta?'Remplacer le prix publié par '+money(l.price)+' sur '+d.channel+'.':'Aucune correction nécessaire.',
      {...values,'Prix publié (FCFA)':d.published},delta?today:null,'Prospection')
  }
  if(type==='salesTour'){
    const members=ids(file)
    const planned=d.status==='Prévue',absent=d.status==='Absence'
    if(planned){
      ctx.geoGuard(members)
      check(members.every(n=>prospectSales.available(lot(n),state,today)),'Une étape est devenue indisponible.',409)
      const plate=v=>normalized(v).replace(/[ -]/g,'')
      check(!all.some(c=>c.id!==file.id&&c.caseType===type&&approved(c)&&c.details.date===d.date&&plate(c.details.vehicle)===plate(d.vehicle)
        &&d.start<c.details.end&&c.details.start<d.end),'Véhicule déjà affecté à une autre visite.',409)
    }
    const sector=l=>[l.developmentId,l.phaseCode,l.blockCode,l.number].join('/')
    const ordered=members.map(lot).sort((a,b)=>sector(a).localeCompare(sector(b),'fr',{numeric:true}))
    const previous=d.previous&&all.find(c=>c.caseType===type&&approved(c)&&eq(c.details.reference,d.previous)&&covered(c,linkedId)&&c.details.status==='Effectuée')
    check(!d.previous||previous,'Visite initiale indisponible.',409)
    const obstacles=all.filter(c=>approved(c)&&c.caseType===type&&c.details.status!=='Prévue'&&c.details.barrier===d.barrier&&d.barrier!=='Aucun')
    const title={EX291:'Circuit par secteur',EX292:'Repère du rendez-vous',EX293:'Feuille de route du véhicule',EX294:'Bon de visite groupé',
      EX295:'Rendez-vous à reprogrammer',EX297:'Fiche de contre-visite',EX298:'Traitement des freins'}[code]
    return task(title,absent?'Recontacter le prospect avant de fixer une nouvelle visite.':
      planned?'Confirmer le véhicule et le lieu de départ.':d.barrier==='Aucun'?'Visite consignée.':'Traiter le frein signalé avant la prochaine tournée.',
      {Véhicule:d.vehicle,Créneau:d.date+' · '+d.start+' – '+d.end,Repère:d.meeting,'Visite initiale':previous?.id||'Aucune',
        'Passages réalisés':d.status==='Effectuée'?members.length:0,Frein:d.barrier,Occurrences:obstacles.length,
        ...rows(ordered,'Étape',l=>sector(l)+' · '+l.area+' m² · '+d.status)},planned?d.date:absent||d.barrier!=='Aucun'?today:null,'Visites')
  }
  if(type==='salesObservation'){
    const tour=all.find(c=>c.caseType==='salesTour'&&approved(c)&&covered(c,linkedId)&&eq(c.details.reference,d.tour))
    check(tour?.details.status==='Effectuée','Bon de visite à recontrôler.',409)
    return task('Constat interne de terrain','Examiner le constat avant diffusion. Aucun cliché joint au document.',
      {'Bon n°':tour.id,Date:tour.details.date,Constat:d.observation,'Photo autorisée':'Non',Situation:d.photo},today,'Visites')
  }
  if(type==='optionQueue'){
    const queue=files(type).sort((a,b)=>a.details.rank-b.details.rank||a.history[0].stamp.localeCompare(b.history[0].stamp)||a.id-b.id)
    return task('Ordre des rappels','Vérifier la libération du lot avant de joindre le premier inscrit.',
      {'Premier contact':queue[0].details.buyer,'Position actuelle':queue.findIndex(c=>c.id===file.id)+1,'Personnes en attente':queue.length},
      prospectSales.available(lot(linkedId),state,today)?today:null,'Options')
  }
  if(type==='optionReconciliation'){
    return task('Rapprochement du stock',d.finding==='Incohérence'?'Réunir les pièces manquantes avant de lever la quarantaine.':'Contrôle concordant.',
      {'État commercial':lot(linkedId).status,Anomalie:d.reason,'Contrôle':d.finding},d.finding==='Incohérence'?today:null,'Options')
  }
  if(type==='salesCancellation'||type==='optionChange'||type==='optionNotice'||type==='optionExtension'){
    const opt=type==='salesCancellation'?exact('salesOption',d.option):current(d.source)
    check(opt?.caseType==='salesOption'&&covered(opt,linkedId),'Option absente du lot ou archivée.',409)
    const group=ids(opt),end=prospectSales.expiry(opt,all),original=opt.details
    const values={'Option n°':opt.id,Parcelles:group.join(', '),'Acquéreur initial':original.buyer,'Payeur initial':original.payer||original.buyer,
      'Fonds déclarés (FCFA)':original.received,'Validité actuelle':end}
    if(type==='salesCancellation')return task('Instruction de l’annulation','Statuer séparément sur la libération du stock et le remboursement.',
      {...values,Initiateur:d.initiator,Motif:d.reason,'Somme remboursée ici (FCFA)':0},today,'Options')
    check(!all.some(r=>sameOption(r,opt))&&end>=today,'Option échue ou en cours d’annulation.',409)
    ctx.geoGuard(group)
    if(type==='optionNotice'){
      check(d.date<=end,'Date postérieure à l’échéance.',409)
      return task('Rappel unique de l’option','Contacter le client n° '+original.buyer+' par '+d.channel+' pour l’option '+original.reference+'.',
        {...values,'Clé du rappel':opt.id+' / '+d.date,'Jours avant échéance':days(d.date,end)},d.date,'Options')
    }
    if(type==='optionExtension'){
      check(d.until===end,'Une nouvelle prorogation remplace celle-ci.',409)
      return task('Avis de prorogation','Notifier la nouvelle échéance au bénéficiaire.',
        {...values,'Ancienne date':d.previous,'Jours ajoutés':days(d.previous,d.until),Motif:d.reason},end,'Options')
    }
    if(d.operation==='Substitution'){
      ctx.geoGuard([d.target])
      const target=lot(d.target)
      const lock=all.find(c=>approved(c)&&c.caseType==='salesOption'&&covered(c,target.id)&&c.details.buyer===original.buyer&&
        prospectSales.expiry(c,all)>=today&&!all.some(a=>sameOption(a,c)))
      check(lock&&!group.includes(target.id)&&target.status==='Disponible'&&!target.freeze,'Verrou cible à reconstituer.',409)
      values['Verrou cible']=lock.id
      values['Nouvelle parcelle']=label(target)
    }else if(d.operation==='Bénéficiaire'){
      const next=ctx.get('contacts',d.newBuyer)
      check(!next.anonymizedAt&&!next.mergedInto,'Bénéficiaire à vérifier.',409)
      values['Bénéficiaire proposé']=next.id
    }else{
      const accepted=files('salesOffer').find(c=>c.details.buyer===original.buyer&&c.details.decision==='Acceptée')
      check(accepted,'Aucune offre acceptée en vigueur.',409)
      values['Offre liée']=accepted.id
    }
    return task('Continuité de l’engagement · '+d.operation,'Préparer l’avenant ou la promesse. Le verrou initial reste en place.',
      {...values,Accord:d.agreement},today,'Options')
  }
  if(type==='salesOffer'){
    ctx.geoGuard([linkedId])
    check(d.until>=today,'Offre expirée. Demander une nouvelle offre écrite.',409)
    const offers=files(type)
    const previous=d.previous&&exact(type,d.previous)
    check(!d.previous||previous?.details.buyer===d.buyer,'Offre d’origine absente.',409)
    const signed=d.decision==='Acceptée'&&!!d.signature
    check(!signed||!offers.some(c=>c.id!==file.id&&c.details.decision==='Acceptée'),'Autre offre déjà acceptée.',409)
    const values={'Offre écrite':d.written,'Jours avant expiration':days(today,d.until),'Net vendeur (FCFA)':d.price-d.fees,
      'Règlement sous (jours)':d.delay,'Accord signé':signed?'Oui':'Non','Autres offres non expirées':offers.filter(c=>c.id!==file.id&&c.details.until>=today).length}
    if(previous)Object.assign(values,{'Offre antérieure':previous.id,'Variation (FCFA)':d.price-previous.details.price})
    return task(({EX321:'Échéance de l’offre',EX322:'Comparatif de contre-offre',EX323:'Présentation au mandant',
      EX324:'Suivi du consentement',EX325:'Exclusivité de l’acceptation'})[code],
      signed?'Rassembler la promesse et les originaux du consentement signé.':'Obtenir une décision écrite avant tout engagement.',
      values,d.decision==='Refusée'?null:d.until,'Offres')
  }
  if(type==='notaryDelivery'){
    const received=prospectSales.list(d.received),sent=prospectSales.list(d.sent)
    const missing=sent.filter(k=>!received.includes(k))
    return task('Bordereau de transmission · '+d.reference,missing.length?'Réclamer un accusé pour les pièces restantes.':'Accusé complet à classer.',
      {Office:d.office,Interlocuteur:d.contact,'Délai de réception (jours)':days(d.date,d.ack||today),'Pièces manquantes':missing.length,
        ...rows(sent,'Pièce',k=>k+' · '+(received.includes(k)?'Reçue':'À confirmer'))},missing.length?today:null,'Notariat')
  }
  if(type==='saleCondition'){
    const open=all.filter(c=>c.caseType===type&&c.linkedId===linkedId&&c.stage!=='archived'&&eq(c.details.promise,d.promise)&&
      (!approved(c)||c.details.result!=='Levée'))
    const failures=open.filter(c=>c.details.result==='Défaillante')
    const first=open.map(c=>c.details.due).sort()[0]
    return task('Revue de la promesse · '+d.promise,failures.length?'Soumettre la défaillance à la direction sans confiscation de fonds.':
      open.length?'Obtenir les justificatifs des conditions restantes.':'Classer les justificatifs de levée.',
      {Responsable:d.owner,Condition:d.condition,'Conditions ouvertes':open.length,'Défaillances en revue':failures.length,
        Justificatif:d.proof||'À obtenir'},failures.length?today:first,'Notariat')
  }
  if(type==='notaryBalance'){
    const expenses=d.invoice+d.fees,net=d.price-expenses
    const gap=d.statement-(net-d.advance)
    return task('Rapprochement du décompte',gap?'Faire corriger l’écart avant tout règlement.':'Présenter le décompte vérifié pour décision de reversement.',
      {'Coûts facturés (FCFA)':expenses,'Variation sur estimation (FCFA)':d.invoice-d.estimate,'Net avant avances (FCFA)':net,
        'Avances déduites (FCFA)':d.advance,'Solde à examiner (FCFA)':net-d.advance,'Écart (FCFA)':gap,'Fonds tiers (FCFA)':d.thirdParty,
        'Mouvement de caisse (FCFA)':0},today,'Notariat')
  }
  if(type==='deedClosing'){
    ctx.geoGuard([linkedId])
    const record=lot(linkedId)
    check(!record.freeze&&(!record.clientId||record.clientId===d.buyer)&&d.promisedBuyer===d.buyer&&(!d.authority||d.authority>=d.signature),
      'Vérifier la procuration, le titulaire et la promesse.',409)
    const unresolved=all.filter(c=>c.caseType==='saleCondition'&&c.linkedId===linkedId&&c.stage!=='archived'&&eq(c.details.promise,d.promise)&&
      (!approved(c)||c.details.result!=='Levée')).length
    const missing=files('notaryDelivery').flatMap(c=>prospectSales.list(c.details.sent).filter(k=>!prospectSales.list(c.details.received).includes(k)))
    const closed=d.close==='Oui'
    check(!closed||d.act&&d.transfer&&!d.pending&&!unresolved&&!missing.length,'Clôture suspendue. Formalités encore ouvertes.',409)
    return task('Contrôle de signature et mutation',closed?'Classer les références de clôture. Le titre et le stock restent inchangés.':
      d.act?'Vérifier la mutation et les formalités restantes.':'Confirmer le rendez-vous de signature avec les parties.',
      {Promesse:d.promise,'Délai de signature (jours)':days(d.date,d.signature),Acquéreur:d.buyer,'Acte déclaré':d.act||'À signer',
        'Mutation déclarée':d.transfer||'À vérifier','Formalités restantes':d.pending+unresolved+missing.length,'Clôture interne':closed?'Oui':'Non'},
      closed?null:d.act?today:d.signature,'Notariat')
  }
  if(type==='saleHandover'){
    const deed=files('deedClosing').find(c=>eq(c.details.act,d.act)&&c.details.buyer===d.buyer)
    check(deed,'Acte de remise introuvable.',409)
    return task('Procès-verbal de remise · '+d.reference,d.reserves?'Traiter les réserves de remise.':'Faire contresigner la remise matérielle.',
      {'Acte n°':deed.id,Acquéreur:d.buyer,Clés:d.keys,Bornes:d.markers,'Jours depuis signature':days(deed.details.signature,d.date),
        Réserves:d.reserves||'Aucune'},d.reserves?today:null,'Notariat')
  }
  if(type==='saleAllocation'){
    const statement=prospectSales.buyerStatement(d.buyer,state)
    const entries=statement.lines.filter(r=>r.payment===d.payment)
    check(entries.length&&entries.every(r=>!r.lotId||lot(r.lotId).clientId===d.buyer),'Vérifier le reçu et les attributions des lots.',409)
    const credit=entries.find(r=>!r.lotId)?.value||0
    return task('Relevé d’imputation · '+d.payment,credit?'Faire valider l’affectation du crédit disponible.':'Classer le détail du reçu avec le dossier acquéreur.',
      {'Reçu déclaré (FCFA)':d.received,'Crédit du reçu (FCFA)':credit,'Total ventilé du client (FCFA)':statement.allocated,
        'Crédit cumulé (FCFA)':statement.credit,...rows(entries,'Imputation',r=>(r.lotId?label(lot(r.lotId)):'Crédit')+' · '+money(r.value))},
      credit?today:null,'Échéanciers')
  }
  check(false,'Opération commerciale inconnue.',422)
}
