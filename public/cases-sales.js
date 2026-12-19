// Contrôles de direction. Aucune simulation ne modifie le stock, la caisse ou un titre.
;(() => {
  const cases = globalThis.logisCases
  const key = v => String(v ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toUpperCase()
  const list = v => String(v ?? '').split(/[,;\n]/).map(key).filter(Boolean)
  const day = 86400000
  const days = (a,b) => (Date.parse(b)-Date.parse(a))/day
  const money = n => n.toLocaleString('fr-FR') + ' FCFA'
  const yesNo = ['Non','Oui']
  const buyer = ['buyer','N° du contact acquéreur','number']
  const lotIds = ['others','Autres identifiants de lots, séparés par des virgules','text',true]
  const funds = ['received','Fonds confirmés (FCFA)','number']
  const reference = ['reference','Référence du dossier','text']
  const same = (a,b) => String(a)===String(b)
  const includesLot = (c,id) => same(c.linkedId,id) || list(c.details.others).includes(String(id))
  const live = (c,today) => c.details.expires >= today || c.details.received>0 || c.details.kind==='Réservation'
  const approved = (ctx,type) => (ctx.state.caseFiles||[]).filter(c => c.stage==='approved' && c.caseType===type && !same(c.id,ctx.id))
  const approvedFor = (ctx,type) => approved(ctx,type).filter(c=>same(c.linkedId,ctx.record.id))

  // Appelé également dans la transaction d’écriture du lot. Une option simple
  // expire à minuit après le dernier jour de validité fourni par le serveur.
  globalThis.logisOptionLock = (lot,caseFiles,today) => {
    const errors=[]
    for (const c of caseFiles||[]) {
      if(c.caseType==='saleConflict' && same(c.linkedId,lot.id) && ['review','approved'].includes(c.stage))
        errors.push('Incident de double vente à résoudre.')
      if(c.stage!=='approved') continue
      const d=c.details
      if(c.caseType==='salesOption' && includesLot(c,lot.id) && live(c,today)) {
        if(d.expires<today && d.received>0 && d.kind==='Option')
          errors.push('Option échue avec fonds reçus. Examen financier obligatoire.')
        else if(!same(d.buyer,lot.clientId)) errors.push('Ce lot est retenu pour un autre acquéreur.')
      }
      if(c.caseType==='salesOffer' && same(c.linkedId,lot.id) && d.decision==='Acceptée' && !same(d.buyer,lot.clientId))
        errors.push('Offre déjà acceptée pour un autre acquéreur.')
    }
    return [...new Set(errors)]
  }

  function define(module,id,title,link,fields,check) {
    cases.push({module,id,title,link,fields,evaluate(d,ctx){
      const errors=[]
      const error = message => errors.push(message)
      for(const [name,label,type] of fields) {
        if(type==='number' && d[name]!=null && (!Number.isSafeInteger(d[name]) || d[name]<0))
          error(label+' demande un entier positif ou nul.')
      }
      if(d.buyer!=null && !ctx.state.contacts?.some(c=>same(c.id,d.buyer))) error('Acquéreur introuvable dans cette agence.')
      if(d.reference && approved(ctx,id).some(c=>key(c.details.reference)===key(d.reference))) error('Référence déjà utilisée.')
      if(errors.length) return {errors,metrics:{}}
      const metrics=check(d,ctx,error)||{}
      return {errors:[...new Set(errors)],metrics}
    }})
  }

  function lots(d,ctx,error) {
    const ids=[String(ctx.record.id),...list(d.others)]
    if(new Set(ids).size!==ids.length) error('Un même lot figure deux fois dans la sélection.')
    const selected=ids.map(id=>same(id,ctx.record.id)?ctx.record:ctx.state.lots?.find(l=>same(l.id,id)))
    if(selected.includes(undefined)) error('Un lot sélectionné est introuvable.')
    return selected.filter(Boolean)
  }

  define(15,'salesOpportunity','Origine et suivi d’une affaire','contacts',[
    reference,['channel','Origine',['WhatsApp','Appel','Site','Agence','Apporteur']],
    ['campaign','Campagne ou apporteur','text'],['opened','Premier contact','date'],
    ['target','Achat envisagé le','date'],['messages','Messages reçus','number'],
    ['result','État',['En cours','Convertie','Perdue']]
  ],(d,ctx,error)=>{
    if(!d.messages) error('Saisissez au moins un message.')
    if(d.opened>ctx.today || d.target<d.opened) error('Dates de prospection incohérentes.')
    const remaining=days(ctx.today,d.target)
    const group=approved(ctx,'salesOpportunity').map(c=>c.details)
      .filter(x=>x.channel===d.channel && key(x.campaign)===key(d.campaign)).concat(d)
    const converted=new Set(group.filter(x=>x.result==='Convertie').map(x=>key(x.reference)))
    return {'Délai d’achat':remaining<0?'Date dépassée':remaining<30?'Moins de 30 jours':remaining+' jours',
      'Affaires converties, fiche incluse':converted.size+' / '+new Set(group.map(x=>key(x.reference))).size}
  })

  define(15,'salesListing','Prix par canal et retrait des annonces','lots',[
    ['channel','Canal','text'],['published','Prix annoncé (FCFA)','number'],['connector','Retrait intégré',yesNo]
  ],(d,ctx,error)=>{
    if(!d.published) error('Prix annoncé nul.')
    const r=ctx.record
    const obsolete=r.status!=='Disponible'||r.freeze||(r.usageType && r.usageType!=='Commercialisable')
    return {'Écart au tarif':money(d.published-r.price),'Action':obsolete
      ?(d.connector==='Oui'?'Demander le retrait':'Retirer manuellement sur '+d.channel)
      :d.published!==r.price?'Corriger à '+money(r.price):'Prix conforme'}
  })

  define(15,'salesTour','Tournée et disponibilité du véhicule','lots',[
    reference,lotIds,['meeting','Repère de rendez-vous','text'],['vehicle','Immatriculation','text'],
    ['date','Jour de visite','date'],['start','Début (HH:MM)','text'],['end','Fin (HH:MM)','text'],
    ['status','Présence',['Prévue','Effectuée','Absence']],['previous','Référence de la première visite','text',true],
    ['barrier','Frein principal',['Aucun','Accès difficile','Budget','Localisation','Autre']]
  ],(d,ctx,error)=>{
    const selected=lots(d,ctx,error)
    const tours=approved(ctx,'salesTour')
    const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/
    const plate=v=>key(v).replace(/[ -]/g,'')
    if(!clock.test(d.start)||!clock.test(d.end)||d.start>=d.end) error('Créneau invalide. Utilisez HH:MM.')
    if(d.date>ctx.today && d.status!=='Prévue') error('Une présence ne peut pas être enregistrée à l’avance.')
    if(tours.some(({details:t})=>t.date===d.date && plate(t.vehicle)===plate(d.vehicle) && d.start<t.end && t.start<d.end))
      error('Ce véhicule est déjà réservé sur ce créneau.')
    if(d.previous && !tours.some(t=>includesLot(t,ctx.record.id) && key(t.details.reference)===key(d.previous)
      && t.details.status==='Effectuée' && t.details.date+t.details.end<=d.date+d.start)) error('Visite initiale non effectuée ou introuvable.')
    const sector=l=>[l.developmentId,l.phaseCode,l.blockCode].filter(Boolean).join(' / ')
    return {'Circuit':selected.sort((a,b)=>sector(a).localeCompare(sector(b),'fr',{numeric:true})).map(l=>sector(l)+' · lot '+l.number).join(' → '),
      'Visites réalisées':d.status==='Effectuée'?selected.length:0,
      'Même frein, tournée incluse':d.barrier==='Aucun'?'—':1+tours.filter(t=>t.details.barrier===d.barrier).length}
  })

  define(16,'optionPolicy','Conditions des options par programme','developments',[
    ['duration','Durée maximale en jours','number'],['limit','Lots simultanés par acquéreur','number'],
    ['threshold','Seuil de réservation en %','number']
  ],(d,ctx,error)=>{
    if(!d.duration||d.duration>365||!d.limit||d.threshold>100) error('Durée de 1 à 365 jours, plafond positif et seuil de 0 à 100 % requis.')
    if(approvedFor(ctx,'optionPolicy').length) error('Archivez les anciennes conditions de ce programme.')
    return {'Durée maximale':d.duration+' jours','Seuil':d.threshold+' %'}
  })

  define(16,'salesOption','Option ou réservation sur un ou plusieurs lots','lots',[
    reference,buyer,lotIds,['kind','Engagement',['Option','Réservation']],['expires','Dernier jour de validité','date'],
    funds,['payment','Référence du règlement confirmé','text',true],['signature','Référence de la réservation signée','text',true],
    ['visa','Visa de dépassement du plafond','text',true]
  ],(d,ctx,error)=>{
    const selected=lots(d,ctx,error)
    const project=ctx.state.developments?.find(p=>same(p.id,ctx.record.developmentId))
    const policy=approved(ctx,'optionPolicy').find(c=>same(c.linkedId,ctx.record.developmentId))?.details
    if(!project) error('Programme introuvable.')
    if(!policy) error('Validez les conditions du programme avant de poser une option.')
    if(d.expires<ctx.today||days(ctx.today,d.expires)>policy?.duration) error('Échéance dépassée ou hors délai du programme.')
    const others=approved(ctx,'salesOption').filter(c=>live(c,ctx.today))
    const taken=new Set()
    for(const c of others) if(same(c.details.buyer,d.buyer)) {
      const linked=ctx.state.lots?.find(l=>same(l.id,c.linkedId))
      if(same(linked?.developmentId,ctx.record.developmentId))
        [String(c.linkedId),...list(c.details.others)].forEach(id=>taken.add(id))
    }
    if(taken.size+selected.length>policy?.limit && !d.visa?.trim()) error('Plafond de lots dépassé. Visa requis.')
    for(const lot of selected) {
      if(!same(lot.developmentId,ctx.record.developmentId)) error('Sélectionnez des lots du même programme.')
      if(lot.status!=='Disponible'||lot.freeze||lot.usageType!=='Commercialisable'||!lot.price)
        error('Lot '+lot.number+' gelé ou indisponible.')
      if(globalThis.logisLand) globalThis.logisLand.reasons(project,lot,ctx.state.mandates||[],ctx.today).forEach(error)
      if(others.some(c=>includesLot(c,lot.id))) error('Lot '+lot.number+' déjà retenu.')
      globalThis.logisOptionLock({...lot,clientId:d.buyer},(ctx.state.caseFiles||[]).filter(c=>['salesOffer','saleConflict'].includes(c.caseType)),ctx.today).forEach(error)
    }
    const total=selected.reduce((sum,l)=>sum+l.price,0)
    if(!Number.isSafeInteger(total*100)) error('Montant cumulé trop élevé.')
    const minimum=Math.ceil(total*(policy?.threshold??0)/100)
    if(d.received && !d.payment?.trim()) error('Justificatif de règlement requis.')
    if(d.received>total) error('Fonds reçus supérieurs au prix des lots.')
    if(d.kind==='Réservation' && (d.received<minimum || !d.signature?.trim())) error('Seuil de règlement et signature requis pour réserver.')
    return {'Lots concernés':selected.length,'Prix cumulé':money(total),'Minimum de réservation':money(minimum),
      'À demander, sans valeur de reçu':money(Math.max(0,minimum-d.received)),'Jours restants':days(ctx.today,d.expires)}
  })

  define(16,'salesCancellation','Instruction d’une demande d’annulation','lots',[
    ['option','Référence de l’option ou réservation','text'],['initiator','À la demande de',['Client','Agence']],
    ['reason','Motif documenté','text'],['date','Date de la demande','date']
  ],(d,ctx,error)=>{
    const source=approvedFor(ctx,'salesOption').find(c=>key(c.details.reference)===key(d.option))
    if(!source) return error('Option ou réservation visée introuvable pour ce lot.')
    if(d.date>ctx.today || d.date<source.history?.at(-1)?.stamp?.slice(0,10)) error('Date de demande incohérente.')
    if(approvedFor(ctx,'salesCancellation').some(c=>key(c.details.option)===key(d.option))) error('Annulation déjà instruite.')
    return {'Demande':d.initiator+' · '+d.reason,'Montant reçu':money(source.details.received),
      'Lots concernés':[source.linkedId,...list(source.details.others)].join(', '),
      'Remboursement':'Décision distincte requise. Aucun mouvement de caisse.',
      'Stock':'La demande ne libère pas les lots. Archiver l’engagement après décision.'}
  })

  define(17,'salesOffer','Offre écrite et consentement vendeur','lots',[
    reference,buyer,['written','Référence de l’offre écrite','text'],['date','Date de l’offre','date'],
    ['until','Valable jusqu’au','date'],['previous','Offre à laquelle répond la contre-offre','text',true],
    ['price','Montant proposé (FCFA)','number'],['fees','Honoraires vendeur (FCFA)','number'],
    ['delay','Délai de règlement en jours','number'],['decision','Réponse',['En attente','Verbale','Acceptée','Refusée']],
    ['signature','Référence du consentement signé','text',true]
  ],(d,ctx,error)=>{
    const lot=ctx.record, offers=approvedFor(ctx,'salesOffer')
    if(!d.price||d.fees>d.price) error('Prix nul ou honoraires supérieurs au prix.')
    if(d.date>ctx.today || d.until<d.date || d.until<ctx.today) error('Date ou validité de l’offre incorrecte.')
    if(d.previous && !offers.some(({details:x})=>key(x.reference)===key(d.previous) && x.buyer===d.buyer && x.date<=d.date))
      error('Offre précédente introuvable pour cet acquéreur et ce lot.')
    if(d.decision==='Acceptée') {
      if(!d.signature?.trim()) error('Le consentement signé du vendeur est obligatoire.')
      if(lot.status==='Vendu'||lot.freeze||lot.usageType!=='Commercialisable'||(lot.clientId&&!same(lot.clientId,d.buyer)))
        error('Lot indisponible pour cet acquéreur.')
      if(offers.some(c=>c.details.decision==='Acceptée')) error('Une offre a déjà été acceptée sur ce lot.')
      globalThis.logisOptionLock({...lot,clientId:d.buyer},(ctx.state.caseFiles||[]).filter(c=>['salesOption','saleConflict'].includes(c.caseType)),ctx.today).forEach(error)
    }
    return {'Net vendeur':money(d.price-d.fees),'Délai de règlement':d.delay+' jours',
      'Consentement':d.decision==='Acceptée'&&d.signature?'Signé':'Non signé'}
  })

  define(17,'notaryDelivery','Bordereau et accusé de réception du notaire','lots',[
    reference,['office','Office notarial','text'],['contact','Contact vérifié de l’office','text'],
    ['date','Date d’envoi','date'],['sent','Pièces envoyées, séparées par des virgules','text'],
    ['ack','Date de l’accusé','date',true],['received','Pièces reçues, séparées par des virgules','text',true]
  ],(d,ctx,error)=>{
    const sent=list(d.sent),received=list(d.received)
    if(!sent.length||sent.length!==new Set(sent).size) error('Bordereau vide ou pièces en double.')
    if(d.date>ctx.today||d.ack<d.date||d.ack>ctx.today||received.length&&!d.ack) error('Dates de transmission ou de réception incohérentes.')
    if(received.some(item=>!sent.includes(item))) error('Pièce reçue hors bordereau.')
    return {'Office':d.office+' · '+d.contact,'Bordereau':sent.join(', '),
      'À obtenir':sent.filter(item=>!received.includes(item)).join(', ')||'Aucune pièce'}
  })

  define(17,'saleCondition','Condition suspensive de la promesse','lots',[
    ['promise','Référence de la promesse','text'],['condition','Condition','text'],['owner','Responsable','text'],
    ['due','Échéance','date'],['result','État',['En attente','Levée','Défaillante']],['proof','Justification de la levée','text',true]
  ],(d,ctx,error)=>{
    if(d.result==='Levée'&&!d.proof?.trim()) error('Justification obligatoire pour lever la condition.')
    if(d.result==='Défaillante'&&ctx.stage==='approved') error('Condition défaillante. Maintenez le dossier en revue.')
    return {'Suite':d.result==='Défaillante'?'Revue sans confiscation automatique':
      d.result==='Levée'?'Justifiée':d.due<ctx.today?'Échéance dépassée':'À suivre par '+d.owner}
  })

  define(17,'notaryBalance','Décompte du notaire et solde vendeur','lots',[
    ['price','Prix signé (FCFA)','number'],['estimate','Débours estimés (FCFA)','number'],
    ['invoice','Débours facturés au vendeur (FCFA)','number'],['fees','Honoraires (FCFA)','number'],
    ['advance','Avances déjà reversées (FCFA)','number'],['thirdParty','Fonds chez le tiers (FCFA)','number'],
    ['statement','Net à reverser selon le notaire (FCFA)','number']
  ],(d,ctx,error)=>{
    const balance=d.price-d.invoice-d.fees-d.advance
    const delta=d.statement-balance
    if(!d.price||balance<0||d.thirdParty>d.price) error('Décompte supérieur au prix ou prix nul.')
    if(delta && ctx.stage==='approved') error('Écart de '+money(delta)+' à rapprocher avant validation.')
    return {'Solde vendeur':money(balance),'Écart au décompte':money(delta),'Facturé moins estimé':money(d.invoice-d.estimate),
      'Chez le tiers, hors caisse':money(d.thirdParty)}
  })

  define(17,'deedClosing','Signature, mutation et clôture de vente','lots',[
    ['promise','Référence de la promesse','text'],['date','Date de la promesse','date'],
    ['promisedBuyer','Acquéreur de la promesse (n°)','number'],buyer,
    ['signature','Date prévue ou réelle de signature','date'],['authority','Fin de validité de la procuration','date',true],
    ['act','Référence de l’acte signé','text',true],['transfer','Justificatif de mutation confirmée','text',true],
    ['pending','Formalités obligatoires en attente','number'],['close','Clôturer le dossier',yesNo]
  ],(d,ctx,error)=>{
    if(d.signature<d.date||d.date>ctx.today||d.act&&d.signature>ctx.today) error('Chronologie de signature invalide.')
    if(d.authority && d.authority<d.signature) error('Procuration expirée à la signature.')
    if(d.buyer!==d.promisedBuyer||ctx.record.clientId&&!same(ctx.record.clientId,d.buyer)) error('Acquéreur différent de la promesse ou du lot.')
    if(d.transfer&&!d.act) error('Acte signé requis avant la mutation.')
    const open=(ctx.state.caseFiles||[]).filter(c=>c.caseType==='saleCondition'&&same(c.linkedId,ctx.record.id)
      &&c.stage!=='archived'&&key(c.details.promise)===key(d.promise)&&(c.stage!=='approved'||c.details.result!=='Levée'))
    if(d.close==='Oui'&&(!d.transfer||d.pending||open.length)) error('Mutation ou formalités obligatoires encore en attente.')
    return {'Situation':d.transfer?'Mutation confirmée':d.act?'Acte signé, mutation à confirmer':'Signature prévue','Conditions ouvertes':open.length}
  })

  define(17,'saleHandover','Procès-verbal de remise matérielle','lots',[
    reference,buyer,['act','Référence de l’acte signé','text'],['date','Date de remise','date'],
    ['keys','Clés remises','number'],['markers','Bornes remises','number'],
    ['reserves','Réserves ou éléments manquants','text',true]
  ],(d,ctx,error)=>{
    const deed=approvedFor(ctx,'deedClosing').find(c=>key(c.details.act)===key(d.act)&&c.details.buyer===d.buyer)
    if(!deed||d.date<deed.details.signature||d.date>ctx.today) error('Acte signé à vérifier ou date de remise incohérente.')
    if(!d.keys&&!d.markers&&!d.reserves) error('Précisez les réserves si aucun élément n’a été remis.')
    return {'Procès-verbal':d.reference+' · lot '+ctx.record.number,'Clés remises':d.keys,'Bornes remises':d.markers,'Réserves':d.reserves||'Aucune'}
  })

  // Repartir de la date d’origine à chaque terme évite la dérive après février.
  function nextDate(first,offset,endMonth) {
    const date=new Date(first)
    const anchor=date.getUTCDate()
    date.setUTCDate(1)
    date.setUTCMonth(date.getUTCMonth()+offset+1)
    date.setUTCDate(0)
    if(!endMonth) date.setUTCDate(Math.min(date.getUTCDate(),anchor))
    return date.toISOString().slice(0,10)
  }
  function calendar(d,error) {
    if(!d.count||d.count>360) {error('Choisissez de 1 à 360 termes.');return []}
    if(d.period==='Saisonnier') {
      const dates=list(d.harvests)
      if(dates.length!==d.count||dates[0]!==d.first||dates.some((v,i)=>!/^\d{4}-\d\d-\d\d$/.test(v)||
        !Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v||(i&&dates[i-1]>=v))) {
        error('Indiquez toutes les dates de récolte dans l’ordre, première échéance incluse.')
        return []
      }
      return dates
    }
    const dates=Array.from({length:d.count},(_,i)=>nextDate(d.first,i*(d.period==='Trimestriel'?3:1),d.monthEnd==='Oui'))
    if(dates.at(-1).length!==10) error('Échéancier hors plage.')
    return dates
  }

  define(18,'salePlan','Échéancier acquéreur et simulation de solde','lots',[
    reference,['price','Prix convenu (FCFA)','number'],['deposit','Acompte confirmé (FCFA)','number'],
    ['fees','Frais convenus hors capital (FCFA)','number'],['count','Nombre de termes','number'],
    ['period','Rythme',['Mensuel','Trimestriel','Saisonnier']],['first','Première date de référence','date'],
    ['monthEnd','Dernier jour du mois',yesNo],['harvests','Dates saisonnières AAAA-MM-JJ, séparées par des virgules','text',true],
    ['extra','Majoration du dernier terme incluse dans le solde (FCFA)','number',true],
    ['paid','Principal versé après acompte (FCFA)','number'],['freezeUntil','Suspendre les appels jusqu’au','date',true],
    ['early','Remboursement anticipé à simuler (FCFA)','number',true],
    ['compare','Référence du plan visé à comparer','text',true]
  ],(d,ctx,error)=>{
    const principal=d.price-d.deposit
    const extra=d.extra||0
    const dates=calendar(d,error)
    if(!dates.length) return
    if(!Number.isSafeInteger(d.price+d.fees)||principal<=0||principal-extra<d.count || (d.count===1&&extra)) {
      error('Vérifiez le prix, l’acompte, la majoration et le nombre de termes.')
      return
    }
    const regular=Math.floor((principal-extra)/d.count)
    let paid=d.paid,delayDate,applied=0,due=0
    const rows=dates.map((date,i)=>{
      const amount=i===d.count-1?principal-applied:regular
      applied+=amount
      const collected=Math.min(paid,amount),open=amount-collected
      paid-=collected
      if(open && date<ctx.today && !delayDate) delayDate=date
      if(date<=ctx.today) due+=open
      return date+' · '+money(amount)+' · '+(open?'reste '+money(open):'soldée')
    })
    const comparison={}
    if(d.compare) {
      const old=approvedFor(ctx,'salePlan').find(c=>key(c.details.reference)===key(d.compare))?.details
      if(!old) error('Plan de référence introuvable sur ce lot.')
      else {
        comparison['Variation du nombre de termes']=d.count-old.count
        comparison['Variation du coût total']=money((d.price+d.fees)-(old.price+old.fees))
      }
    }
    const outstanding=Math.max(0,principal-d.paid)
    return {...comparison,'Capital après acompte':money(principal),'Coût avec frais':money(d.price+d.fees),
      'Échéancier':rows.join(' | '),'Principal restant':money(outstanding),'Crédit acquéreur':money(paid),
      'Exigible à ce jour':money(due),'Retard en jours':delayDate?days(delayDate,ctx.today):0,
      'Appels':!outstanding?'Soldé financièrement, sans mutation':d.freezeUntil>=ctx.today?'Suspendus':'Actifs',
      'Solde simulé':money(Math.max(0,outstanding-(d.early||0)))}
  })

  define(18,'saleAllocation','Imputation d’un reçu sur plusieurs lots','lots',[
    reference,buyer,['payment','N° du reçu','text'],['received','Montant du reçu (FCFA)','number'],
    ['amount','Imputation sur le lot principal (FCFA)','number'],
    ['split','Autres lots sous la forme n°:montant, n°:montant','text',true]
  ],(d,ctx,error)=>{
    if(approved(ctx,'saleAllocation').some(c=>key(c.details.payment)===key(d.payment))) error('Ce reçu est déjà ventilé.')
    const rows=new Map([[ctx.record.id,{lot:ctx.record,amount:d.amount}]])
    for(const text of list(d.split)) {
      const pair=/^([1-9]\d*)\s*:\s*([1-9]\d*)$/.exec(text)
      const lot=pair&&ctx.state.lots?.find(l=>same(l.id,pair[1]))
      if(!lot||rows.has(lot.id)||!Number.isSafeInteger(+pair[2])) {error('Lot en double ou imputation invalide.');continue}
      rows.set(lot.id,{lot,amount:+pair[2]})
    }
    if(!d.amount||!d.received) error('Le reçu et son imputation doivent être positifs.')
    let total=0
    const labels=[]
    for(const {lot,amount} of rows.values()) {
      if(!same(lot.clientId,d.buyer)) error('Lot '+lot.number+' non attribué à cet acquéreur.')
      total+=amount
      labels.push(lot.number+' · '+money(amount))
    }
    if(total>d.received) error('Les imputations dépassent le montant du reçu.')
    return {'Ventilation':labels.join(' | '),'Total imputé':money(total),'Crédit non affecté':money(Math.max(0,d.received-total))}
  })
})()
