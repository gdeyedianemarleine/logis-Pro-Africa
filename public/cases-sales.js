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
  const expiry = (c,files=[]) => files.reduce((date,x)=>x.stage==='approved' && x.caseType==='optionExtension' &&
    same(x.details.source,c.id) && x.details.until>date ? x.details.until : date,c.details.expires)
  const live = (c,today,files) => expiry(c,files)>=today || c.details.received>0 || c.details.kind==='Réservation'
  const approved = (ctx,type) => (ctx.state.caseFiles||[]).filter(c => c.stage==='approved' && c.caseType===type && !same(c.id,ctx.id))
  // Un archivage conserve l'historique financier et les avenants signés.
  const historical = (ctx,type) => (ctx.state.caseFiles||[]).filter(c=>c.caseType===type && !same(c.id,ctx.id) &&
    (c.stage==='approved'||(c.stage==='archived'&&(c.approvedBy||c.history?.some(h=>h.stage==='approved')))))
  const historyFor = (ctx,type) => historical(ctx,type).filter(c=>same(c.linkedId,ctx.record.id))
  const approvedFor = (ctx,type) => approved(ctx,type).filter(c=>same(c.linkedId,ctx.record.id))

  // Appelé également dans la transaction d’écriture du lot. Une option simple
  // expire à minuit après le dernier jour de validité fourni par le serveur.
  globalThis.logisOptionLock = (lot,caseFiles,today) => {
    const errors=globalThis.logisLand?.holds?.(lot,caseFiles,today)||[]
    for (const c of caseFiles||[]) {
      if(c.caseType==='ownerDispute' && same(c.linkedId,lot.id) && ['review','approved'].includes(c.stage))
        errors.push('Désaccord entre titulaires à résoudre.')
      if(c.caseType==='saleConflict' && same(c.linkedId,lot.id) && ['review','approved'].includes(c.stage))
        errors.push('Incident de double vente à résoudre.')
      if(c.caseType==='optionReconciliation' && same(c.linkedId,lot.id) && ['review','approved'].includes(c.stage)
        && c.details.finding==='Incohérence') errors.push('Lot en quarantaine. Rapprochement du verrou requis.')
      // La promesse identifie déjà le bénéficiaire, même si la date de signature
      // reste prévisionnelle. Une attribution à un tiers exige sa clôture motivée.
      if(c.caseType==='deedClosing'&&same(c.linkedId,lot.id)&&['review','approved'].includes(c.stage)&&
        (!lot.clientId||!same(c.details.buyer,lot.clientId)||!same(c.details.promisedBuyer,lot.clientId)))
        errors.push('Promesse de vente en cours. Ce lot est retenu pour un autre acquéreur.')
      if(c.stage!=='approved') continue
      const d=c.details
      if(c.caseType==='salesOption' && includesLot(c,lot.id) && live(c,today,caseFiles)) {
        if(expiry(c,caseFiles)<today && d.received>0 && d.kind==='Option')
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
      const error = message => { errors.push(message) }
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

  // L’issue d’une affaire est rattachée à sa fiche immuable. Les demandes
  // complémentaires n’ajoutent aucune conversion au canal d’origine.
  function outcome(row,files){
    return files.find(c=>c.caseType==='salesOutcome'&&same(c.linkedId,row.linkedId)&&same(c.details.source,row.id)&&
      (c.stage==='approved'||(c.stage==='archived'&&c.approvedBy)))?.details.result||row.details.result
  }
  function campaignReport(files){
    const groups=new Map()
    for(const row of files){
      if(row.caseType!=='salesOpportunity'||!(row.stage==='approved'||row.stage==='archived'&&row.approvedBy))continue
      const d=row.details,id=JSON.stringify([d.channel,key(d.campaign)])
      if(!groups.has(id))groups.set(id,{channel:d.channel,campaign:d.campaign,all:new Set(),won:new Set()})
      const group=groups.get(id)
      group.all.add(key(d.reference))
      if(outcome(row,files)==='Convertie')group.won.add(key(d.reference))
    }
    return Array.from(groups.values(),g=>({channel:g.channel,campaign:g.campaign,count:g.all.size,won:g.won.size,
      percent:Math.round(g.won.size*1000/g.all.size)/10}))
  }
  define(15,'salesOutcome','Clôturer une affaire commerciale','contacts',[
    ['source','N° du contrôle d’origine','number'],['result','Issue',['Convertie','Perdue']],
    ['date','Date de décision','date'],['proof','Justification ou référence de la vente','text']
  ],(d,ctx,error)=>{
    const source=approvedFor(ctx,'salesOpportunity').find(c=>same(c.id,d.source))
    if(!source||outcome(source,ctx.state.caseFiles)!=='En cours')return error('Affaire ouverte introuvable pour ce client.')
    if(d.date<source.details.opened||d.date>ctx.today||
      historical(ctx,'salesMessage').some(c=>same(c.linkedId,ctx.record.id)&&key(c.details.opportunity)===key(source.details.reference)&&c.details.received>d.date))
      error('Décision future ou antérieure aux demandes reçues.')
    return {'Origine':source.details.channel+' · '+source.details.campaign,'Affaire':source.details.reference,'Issue':d.result}
  })

  define(15,'salesOpportunity','Origine et suivi d’une affaire','contacts',[
    reference,['channel','Origine',['WhatsApp','Appel','Site','Agence','Apporteur']],
    ['campaign','Campagne ou apporteur','text'],['opened','Premier contact','date'],
    ['target','Achat envisagé le','date'],['messages','Messages reçus','number'],
    ['result','État',['En cours','Convertie','Perdue']]
  ],(d,ctx,error)=>{
    if(!d.messages) error('Saisissez au moins un message.')
    if(d.opened>ctx.today || d.target<d.opened) error('Dates de prospection incohérentes.')
    if(historical(ctx,'salesOpportunity').some(c=>key(c.details.reference)===key(d.reference)))error('Référence d’affaire déjà utilisée dans l’historique.')
    const remaining=days(ctx.today,d.target)
    const group=campaignReport([...(ctx.state.caseFiles||[]).filter(c=>!same(c.id,ctx.id)),
      {caseType:'salesOpportunity',stage:'approved',details:d}]).find(g=>g.channel===d.channel&&key(g.campaign)===key(d.campaign))
    return {'Origine':d.channel+' · '+d.campaign,
      'Délai d’achat':remaining<0?'Date dépassée':remaining<30?'Moins de 30 jours':remaining+' jours',
      'Affaires converties, fiche incluse':group.won+' / '+group.count}
  })

  // Une demande complémentaire conserve son identifiant de source et la même affaire.
  define(15,'salesMessage','Rattacher une demande à une affaire','contacts',[
    reference,['opportunity','Référence de l’affaire visée','text'],['received','Réception','date'],
    ['channel','Canal',['WhatsApp','Appel','Site','Agence','Courriel']],['summary','Objet de la demande','text']
  ],(d,ctx,error)=>{
    const source=approvedFor(ctx,'salesOpportunity').find(x=>key(x.details.reference)===key(d.opportunity))
    if(!source || outcome(source,ctx.state.caseFiles)!=='En cours')error('Affaire ouverte introuvable pour ce client.')
    if(d.received>ctx.today||d.received<source?.details.opened)error('Date de réception incohérente.')
    if(historical(ctx,'salesMessage').some(c=>key(c.details.reference)===key(d.reference)))error('Demande déjà rattachée à une affaire.')
    const n=historyFor(ctx,'salesMessage').filter(x=>key(x.details.opportunity)===key(d.opportunity)).length
    return {'Affaire':source?.details.reference,'Total des demandes':(source?.details.messages||0)+n+1}
  })

  define(15,'salesResponse','Délai de première réponse en heures ouvrées','contacts',[
    ['opportunity','Référence de l’affaire visée','text'],['arrival','Heure de première demande (HH:MM)','text'],
    ['answered','Première réponse','date'],['time','Heure de réponse (HH:MM)','text'],
    ['start','Ouverture (HH:MM)','text'],['end','Fermeture (HH:MM)','text'],
    ['week','Jours ouverts (1 lundi à 7 dimanche, ex. 1,2,3,4,5)','text'],
    ['holidays','Fermetures exceptionnelles (AAAA-MM-JJ, séparées par des virgules)','text',true]
  ],(d,ctx,error)=>{
    const match=c=>key(c.details.opportunity)===key(d.opportunity)
    const opened=approvedFor(ctx,'salesOpportunity').find(x=>key(x.details.reference)===key(d.opportunity))?.details.opened
    if(!opened)return error('Affaire introuvable pour ce client.')
    if(historyFor(ctx,'salesResponse').some(match))return error('Première réponse déjà enregistrée.')
    if(![d.arrival,d.time,d.start,d.end].every(v=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v))||d.start>=d.end)return error('Horaires invalides.')
    if(d.answered+d.time<opened+d.arrival||d.answered>ctx.today||days(opened,d.answered)>3660)return error('Période de réponse invalide ou supérieure à dix ans.')
    const week=list(d.week), holidays=list(d.holidays)
    if(!week.length||week.some(x=>!(/^[1-7]$/).test(x))||holidays.some(x=>!/^\d{4}-\d\d-\d\d$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x))return error('Calendrier invalide.')
    const minute=v=>60*Number(v.slice(0,2))+Number(v.slice(3))
    let sum=0
    for(let t=Date.parse(opened);t<=Date.parse(d.answered);t+=day){
      const date=new Date(t),iso=date.toISOString().slice(0,10)
      if(!week.includes(String(date.getUTCDay()||7))||holidays.includes(iso))continue
      sum+=Math.max(0,Math.min(minute(d.end),iso===d.answered?minute(d.time):1440)-Math.max(minute(d.start),iso===opened?minute(d.arrival):0))
    }
    return {'Délai ouvré':Math.floor(sum/60)+' h '+String(sum%60).padStart(2,'0')+' min'}
  })

  const withdrawn=(state,lotId,listingId)=>state.withdrawals?.find(a=>same(a.lotId,lotId)&&same(a.listingId,listingId))
  const suspended=(lot,state)=>lot.geoHold||state.withdrawals?.some(a=>a.listingId&&same(a.lotId,lot.id)&&a.status!=='confirmed')
  const available=(lot,state,today)=>lot && lot.status==='Disponible'&&!lot.held&&!lot.freeze&&!suspended(lot,state)&&
    (!lot.usageType||lot.usageType==='Commercialisable')&&!logisOptionLock({...lot,clientId:null},state.caseFiles,today).length
  define(15,'salesSelection','Sélection privée à échéance','contacts',[
    reference,['lots','N° de fiches lots, séparés par des virgules','text'],['expires','Dernier jour de consultation interne','date']
  ],(d,ctx,error)=>{
    const ids=list(d.lots)
    if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!available(ctx.state.lots?.find(l=>same(l.id,id)),ctx.state,ctx.today)))error('Choisir des lots distincts disponibles.')
    if(d.expires<ctx.today)error('Sélection expirée.')
    return {'Lots':ids.length,'Consultation':'Atelier CRM local jusqu’au '+d.expires}
  })

  define(15,'salesObservation','Observation terrain après visite','lots',[
    ['tour','Référence du bon de visite','text'],['observation','Constat sur place','text'],
    ['photo','État de la photo',['Aucune','Interne','Contestée']],['proof','Référence interne du cliché','text',true]
  ],(d,ctx,error)=>{
    const tour=approved(ctx,'salesTour').find(c=>key(c.details.reference)===key(d.tour)&&includesLot(c,ctx.record.id))
    if(tour?.details.status!=='Effectuée')error('Visite effectuée introuvable pour ce lot.')
    if(d.photo!=='Aucune'&&!d.proof)error('Indiquer la référence interne de la photo.')
    return {'Diffusion de photo':d.photo==='Aucune'?'Sans objet':'Interdite','Visite':d.tour}
  })

  function candidates(lot,state,today,channel){
    if(!available(lot,state,today)||!(lot.price>0&&lot.area>0)||!['Téléphone','Courriel'].includes(channel))return []
    const city=key(state.developments?.find(p=>same(p.id,lot.developmentId))?.city)
    if(!city)return []
    const files=state.caseFiles||[]
    const searches=files.filter(c=>c.caseType==='buyerSearch'&&c.stage==='approved')
    const preferences=files.filter(c=>c.caseType==='clientCommunication'&&c.details.channel===channel&&c.stage!=='archived')
    return (state.contacts||[]).filter(p=>{
      const prefs=preferences.filter(c=>same(c.linkedId,p.id))
      if(!prefs.length||prefs.some(c=>c.stage!=='approved'||c.details.commercial!=='Oui'||!(c.details.effective<=today)))return false
      if(p.anonymizedAt||p.mergedInto||!String(p[channel==='Courriel'?'email':'phone']||'').trim())return false
      if(files.some(c=>c.caseType==='buyerSearch'&&c.stage!=='archived'&&same(c.linkedId,p.id)&&c.details.paused==='Oui'))return false
      const own=searches.filter(c=>same(c.linkedId,p.id))
      return !own.some(c=>c.details.paused==='Oui') && own.some(({details:r})=>r.paused==='Non'&&list(r.cities).includes(city)&&r.minimum<=lot.area&&lot.price<=r.budget)
    }).map(p=>p.id)
  }
  define(15,'salesPriceDrop','Relances après baisse de prix','lots',[
    ['listing','N° du dossier de prix par canal visé','number'],['channel','Canal de relance',['Téléphone','Courriel']]
  ],(d,ctx,error)=>{
    if(withdrawn(ctx.state,ctx.record.id,d.listing))return error('Annonce retirée ou en cours de retrait. Relance interdite.')
    const prior=approvedFor(ctx,'salesListing').find(c=>same(c.id,d.listing))?.details.published
    if(!(ctx.record.price>0&&ctx.record.price<prior))return error('Prix précédent supérieur requis sur le même lot.')
    if(!available(ctx.record,ctx.state,ctx.today))return error('Lot indisponible.')
    if(approvedFor(ctx,'salesPriceDrop').some(c=>c.details.listing===d.listing&&c.details.channel===d.channel))
      error('Une relance est déjà active pour cette annonce et ce canal.')
    const ids=candidates(ctx.record,ctx.state,ctx.today,d.channel)
    return {'Baisse':money(prior-ctx.record.price),'Candidats à vérifier dans l’atelier CRM':ids.length,'Envoi':'Aucun'}
  })
  // Une référence de visite peut être réutilisée sur un autre circuit.
  function previousTour(tours,lotId,d){
    return tours.filter(t=>t.caseType==='salesTour'&&t.stage==='approved'&&includesLot(t,lotId)
      &&key(t.details.reference)===key(d.previous)&&t.details.status==='Effectuée'
      &&t.details.date+t.details.end<=d.date+d.start)
      .sort((a,b)=>(b.details.date+b.details.end).localeCompare(a.details.date+a.details.end)||b.id-a.id)[0]
  }
  globalThis.prospectSales={available,withdrawn,suspended,candidates,list,campaignReport,outcome,previousTour}

  define(15,'salesListing','Prix par canal et retrait des annonces','lots',[
    ['channel','Canal','text'],['published','Prix annoncé (FCFA)','number'],['connector','Retrait intégré',yesNo]
  ],(d,ctx,error)=>{
    if(!d.published) error('Prix annoncé nul.')
    const r=ctx.record
    const obsolete=!available(r,ctx.state,ctx.today)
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
    if(d.status==='Prévue'&&selected.some(l=>!available(l,ctx.state,ctx.today)))error('Un lot de cette tournée est indisponible.')
    if(d.date>ctx.today && d.status!=='Prévue') error('Une présence ne peut pas être enregistrée à l’avance.')
    if(tours.some(({details:t})=>t.date===d.date && plate(t.vehicle)===plate(d.vehicle) && d.start<t.end && t.start<d.end))
      error('Ce véhicule est déjà réservé sur ce créneau.')
    if(d.previous && !previousTour(tours,ctx.record.id,d)) error('Visite initiale non effectuée ou introuvable.')
    const sector=l=>[l.developmentId,l.phaseCode,l.blockCode].filter(Boolean).join(' / ')
    return {'Rendez-vous':d.meeting,'Circuit':selected.sort((a,b)=>sector(a).localeCompare(sector(b),'fr',{numeric:true})).map(l=>sector(l)+' · lot '+l.number).join(' → '),
      'Visites réalisées':d.status==='Effectuée'?selected.length:0,
      'Même frein, tournée incluse':d.barrier==='Aucun'||d.status==='Prévue'?'—':1+tours.filter(t=>t.details.status!=='Prévue'&&t.details.barrier===d.barrier).length}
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
    ['visa','Visa de dépassement du plafond','text',true],
    ['payer','N° du payeur si différent de l’acquéreur','number',true]
  ],(d,ctx,error)=>{
    const selected=lots(d,ctx,error)
    const project=ctx.state.developments?.find(p=>same(p.id,ctx.record.developmentId))
    const policy=approved(ctx,'optionPolicy').find(c=>same(c.linkedId,ctx.record.developmentId))?.details
    if(!project) error('Programme introuvable.')
    if(!policy) error('Validez les conditions du programme avant de poser une option.')
    if(d.expires<ctx.today||days(ctx.today,d.expires)>policy?.duration) error('Échéance dépassée ou hors délai du programme.')
    const others=approved(ctx,'salesOption').filter(c=>live(c,ctx.today,ctx.state.caseFiles))
    const taken=new Set()
    for(const c of others) if(same(c.details.buyer,d.buyer)) {
      const linked=ctx.state.lots?.find(l=>same(l.id,c.linkedId))
      if(same(linked?.developmentId,ctx.record.developmentId))
        [String(c.linkedId),...list(c.details.others)].forEach(id=>taken.add(id))
    }
    if(taken.size+selected.length>policy?.limit && !d.visa?.trim()) error('Plafond de lots dépassé. Visa requis.')
    for(const lot of selected) {
      if(!same(lot.developmentId,ctx.record.developmentId)) error('Sélectionnez des lots du même programme.')
      if(lot.status!=='Disponible'||lot.freeze||suspended(lot,ctx.state)||lot.usageType!=='Commercialisable'||!lot.price)
        error('Lot '+lot.number+' gelé ou indisponible.')
      if(globalThis.logisLand) globalThis.logisLand.reasons(project,lot,ctx.state.mandates||[],ctx.today).forEach(error)
      if(others.some(c=>includesLot(c,lot.id))) error('Lot '+lot.number+' déjà retenu.')
      // La disponibilité exclusive entre options est déjà contrôlée ci-dessus.
      globalThis.logisOptionLock({...lot,clientId:d.buyer},(ctx.state.caseFiles||[]).filter(c=>c.caseType!=='salesOption'),ctx.today).forEach(error)
    }
    const total=selected.reduce((sum,l)=>sum+l.price,0)
    if(!Number.isSafeInteger(total*100)) error('Montant cumulé trop élevé.')
    const minimum=Math.ceil(total*(policy?.threshold??0)/100)
    if(d.payer!=null&&!ctx.state.contacts.some(c=>same(c.id,d.payer))) error('Payeur introuvable.')
    if(d.received && !d.payment?.trim()) error('Justificatif de règlement requis.')
    if(d.received&&d.payment&&historical(ctx,'salesOption').some(c=>c.details.received>0&&key(c.details.payment)===key(d.payment)))
      error('Règlement déjà affecté à un engagement. Vérifiez la référence ou regroupez les lots.')
    if(d.received>total) error('Fonds reçus supérieurs au prix des lots.')
    if(d.kind==='Réservation' && (d.received<minimum || !d.signature?.trim())) error('Seuil de règlement et signature requis pour réserver.')
    return {'Conditions figées au visa':selected.map(l=>l.number+' · '+money(l.price)).join(' | '),
      'Payeur d’origine':d.payer??d.buyer,'Lots concernés':selected.length,'Prix cumulé':money(total),'Minimum de réservation':money(minimum),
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
      if(!['Disponible','Réservé'].includes(lot.status)||lot.freeze||suspended(lot,ctx.state)||lot.usageType!=='Commercialisable'||(lot.clientId&&!same(lot.clientId,d.buyer)))
        error('Lot indisponible pour cet acquéreur.')
      const project=ctx.state.developments?.find(p=>same(p.id,lot.developmentId))
      globalThis.logisLand?.reasons(project,lot,ctx.state.mandates||[],ctx.today).forEach(error)
      if(offers.some(c=>c.details.decision==='Acceptée')) error('Une offre a déjà été acceptée sur ce lot.')
      globalThis.logisOptionLock({...lot,clientId:d.buyer},ctx.state.caseFiles,ctx.today).forEach(error)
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
    if(received.length!==new Set(received).size) error('Pièce reçue en double.')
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
    if(ctx.record.freeze||suspended(ctx.record,ctx.state))error('Lot gelé. Vérifiez la situation du lot avant la promesse.')
    globalThis.logisOptionLock({...ctx.record,clientId:d.buyer},(ctx.state.caseFiles||[]).filter(c=>!same(c.id,ctx.id)),ctx.today).forEach(error)
    const prior=approvedFor(ctx,'deedClosing').filter(c=>c.details.act)
    if(prior.length&&!d.act)error('Acte déjà signé. Impossible de revenir à une signature prévue.')
    if(d.act){
      if(prior.some(({details:x})=>key(x.act)!==key(d.act)||x.buyer!==d.buyer||x.signature!==d.signature||
        key(x.promise)!==key(d.promise)||x.date!==d.date||x.transfer&&key(x.transfer)!==key(d.transfer)))
        error('Acte, mutation ou promesse incompatibles avec la signature déjà visée.')
      if(prior.some(c=>c.details.close==='Oui'))error('La transaction est déjà clôturée.')
    }
    if(d.transfer&&!d.act) error('Acte signé requis avant la mutation.')
    const open=(ctx.state.caseFiles||[]).filter(c=>c.caseType==='saleCondition'&&same(c.linkedId,ctx.record.id)
      &&['review','approved'].includes(c.stage)&&key(c.details.promise)===key(d.promise)&&(c.stage!=='approved'||c.details.result!=='Levée'))
    const outstanding=approvedFor(ctx,'notaryDelivery').flatMap(c=>list(c.details.sent).filter(item=>!list(c.details.received).includes(item)))
    if(d.close==='Oui'&&outstanding.length)error('Bordereau incomplet. Pièces attendues par l’office : '+outstanding.join(', '))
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
    return date.toISOString().split('T')[0]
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
    if(dates.at(-1).length!==10){error('Échéancier hors plage.');return []}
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
    if(historical(ctx,'saleAllocation').some(c=>key(c.details.payment)===key(d.payment))) error('Ce reçu est déjà ventilé.')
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
    if(!Number.isSafeInteger(total))error('Somme des imputations hors plage.')
    if(total>d.received) error('Les imputations dépassent le montant du reçu.')
    return {'Ventilation':labels.join(' | '),'Total imputé':money(total),'Crédit non affecté':money(Math.max(0,d.received-total))}
  })

  // Les contrôles complémentaires citent l’identifiant immuable de la fiche,
  // jamais une référence commerciale réutilisable après archivage.
  const sourceField=['source','N° de l’option visée','number']
  const byId=(ctx,type,id)=>approved(ctx,type).find(c=>same(c.id,id))
  function sourceOption(d,ctx,error) {
    const option=byId(ctx,'salesOption',d.source)
    if(!option||!includesLot(option,ctx.record.id)) return error('Option visée introuvable sur ce lot.')
    return option
  }
  define(16,'optionQueue','Liste d’attente du lot','lots',[
    buyer,['rank','Rang de priorité (1 en premier)','number']
  ],(d,ctx,error)=>{
    if(!d.rank) error('Rang positif obligatoire.')
    const queue=approvedFor(ctx,'optionQueue')
    if(queue.some(c=>c.details.buyer===d.buyer)) error('Ce client figure déjà dans la file.')
    const entry=ctx.state.caseFiles?.find(c=>same(c.id,ctx.id))
    queue.push({id:ctx.id??Number.MAX_SAFE_INTEGER,details:d,history:entry?.history})
    const stamp=c=>c.history?.[0]?.stamp||'9999'
    queue.sort((a,b)=>a.details.rank-b.details.rank||stamp(a).localeCompare(stamp(b))||a.id-b.id)
    return {'Position au visa':queue.findIndex(c=>c.details===d)+1,'Priorité par n° client':queue.map(c=>c.details.buyer).join(' → ')}
  })

  define(16,'optionNotice','Relance avant échéance','lots',[
    sourceField,['date','Jour de relance','date'],['channel','Canal',['Appel','Courriel','WhatsApp']]
  ],(d,ctx,error)=>{
    const opt=sourceOption(d,ctx,error)
    if(!opt)return
    const end=expiry(opt,ctx.state.caseFiles)
    if(d.date<ctx.today||d.date>end) error('Relance à programmer entre aujourd’hui et l’échéance.')
    if(ctx.state.caseFiles.some(c=>c.caseType==='optionNotice' && !same(c.id,ctx.id) &&
      (c.stage==='approved'||c.history?.some(h=>h.stage==='approved')) && c.details.source===d.source && c.details.date===d.date))
      error('Une relance est déjà enregistrée pour cette option à cette date.')
    return {'À contacter':'Client n° '+opt.details.buyer,'Rappel à effectuer':d.channel+' · '+d.date,'Échéance':end}
  })

  function checkOptionGroup(opt,ctx,error,extension=false){
    // Les contrôles portent sur toute l’option, même si l’opérateur est parti
    // de la fiche d’un lot secondaire. Relire le groupe à la date du visa.
    const members=[String(opt.linkedId),...list(opt.details.others)]
    const project=ctx.state.developments?.find(p=>same(p.id,ctx.record.developmentId))
    for(const id of members){
      const lot=same(id,ctx.record.id)?ctx.record:ctx.state.lots?.find(l=>same(l.id,id))
      if(!lot){error('Lot de l’option introuvable · '+id);continue}
      const issue=reason=>error('Lot '+lot.number+' · '+reason)
      const reserved=lot.status==='Réservé'&&same(lot.clientId,opt.details.buyer)
      if(!same(lot.developmentId,ctx.record.developmentId)||lot.freeze||suspended(lot,ctx.state)||
        (lot.status!=='Disponible'&&(extension||!reserved)))
        issue('Lot gelé ou indisponible.')
      globalThis.logisLand?.reasons(project,lot,ctx.state.mandates||[],ctx.today).forEach(issue)
      globalThis.logisOptionLock({...lot,clientId:opt.details.buyer},ctx.state.caseFiles,ctx.today).forEach(issue)
    }
  }

  define(16,'optionExtension','Prorogation motivée d’une option','lots',[
    sourceField,['previous','Dernière échéance visée','date'],['until','Nouvelle échéance','date'],['reason','Justification','text']
  ],(d,ctx,error)=>{
    const opt=sourceOption(d,ctx,error)
    if(!opt)return
    const end=expiry(opt,ctx.state.caseFiles)
    const policy=approved(ctx,'optionPolicy').find(c=>same(c.linkedId,ctx.record.developmentId))
    if(opt.details.kind!=='Option'||end<ctx.today||d.previous!==end||d.until<=end) error('Option expirée, date antérieure incorrecte ou prorogation non positive.')
    if(!policy||days(end,d.until)>policy.details.duration) error('Durée de prorogation hors politique du programme.')
    checkOptionGroup(opt,ctx,error,true)
    return {'Échéance précédente':end,'Nouvelle échéance':d.until,'Justification':d.reason}
  })

  define(16,'optionChange','Accord de substitution ou passage en vente','lots',[
    sourceField,['operation','Décision',['Substitution','Bénéficiaire','Passage en vente']],
    ['agreement','Référence de l’accord écrit','text'],['target','N° du nouveau lot pour substitution','number',true],
    ['newBuyer','N° du nouveau bénéficiaire','number',true]
  ],(d,ctx,error)=>{
    const opt=sourceOption(d,ctx,error)
    if(!opt)return
    const original=opt.details
    checkOptionGroup(opt,ctx,error)
    if(!live(opt,ctx.today,ctx.state.caseFiles)||ctx.record.status==='Vendu') error('Engagement inactif ou vente déjà conclue.')
    if(d.operation==='Substitution') {
      const lock=approved(ctx,'salesOption').find(c=>includesLot(c,d.target)&&live(c,ctx.today,ctx.state.caseFiles)&&c.details.buyer===original.buyer)
      const target=ctx.state.lots?.find(l=>same(l.id,d.target))
      if(!target||target.freeze||suspended(target,ctx.state)||!['Disponible','Réservé'].includes(target.status)||target.usageType!=='Commercialisable'||target.clientId&&!same(target.clientId,original.buyer))
        error('Lot cible indisponible.')
      if(target){
        const project=ctx.state.developments?.find(p=>same(p.id,target.developmentId))
        globalThis.logisLand?.reasons(project,target,ctx.state.mandates||[],ctx.today).forEach(error)
        globalThis.logisOptionLock({...target,clientId:original.buyer},ctx.state.caseFiles,ctx.today).forEach(error)
      }
      if(!lock||includesLot(opt,d.target)) error('Un autre lot doit déjà être verrouillé au nom du client.')
    } else if(d.operation==='Bénéficiaire') {
      if(d.newBuyer===original.buyer||!ctx.state.contacts.some(c=>same(c.id,d.newBuyer))) error('Nouveau bénéficiaire invalide.')
    } else if(!approvedFor(ctx,'salesOffer').some(c=>c.details.buyer===original.buyer&&c.details.decision==='Acceptée'))
      error('Offre acceptée requise pour conserver la continuité du verrou.')
    return {'Payeur d’origine':original.payer??original.buyer,'Règlement initial':original.payment||'Aucun',
      'Décision':d.operation,'Effet':'Contrôle uniquement. Le verrou initial reste en place.'}
  })

  define(16,'optionReconciliation','Rapprochement du verrou et du registre','lots',[
    ['finding','Constat',['Concordance','Incohérence']],['reason','Résultat du rapprochement','text']
  ],(d,ctx,error)=>{
    const locks=approved(ctx,'salesOption').filter(c=>includesLot(c,ctx.record.id)&&live(c,ctx.today,ctx.state.caseFiles))
    const mismatch=locks.length>1||locks.some(c=>!ctx.state.contacts.some(x=>same(x.id,c.details.buyer))||
      (ctx.record.clientId&&!same(c.details.buyer,ctx.record.clientId)))||(!locks.length&&ctx.record.status==='Réservé')
    if(mismatch&&d.finding!=='Incohérence') error('Verrou absent, multiple ou incohérent. Signalez l’incohérence.')
    return {'Verrous actifs':locks.length,'Mesure':d.finding==='Incohérence'?'Quarantaine dès la soumission':'Aucune nouvelle mesure'}
  })

  function paidTerms(plan,error) {
    const dates=calendar(plan,error)
    const balance=plan.price-plan.deposit
    const regular=Math.floor((balance-(plan.extra||0))/plan.count)
    let paid=plan.paid
    return dates.map((date,i)=>{
      const amount=i===plan.count-1?balance-regular*i:regular
      const applied=Math.min(amount,paid)
      paid-=applied
      return {date,amount,applied}
    })
  }
  define(18,'planAmendment','Avenant au calendrier de règlement','lots',[
    reference,['initial','N° du plan visé en vigueur','number'],['target','N° du plan visé proposé','number'],
    ['signature','Référence de l’avenant signé','text']
  ],(d,ctx,error)=>{
    const plans=approvedFor(ctx,'salePlan')
    const initial=plans.find(c=>c.id===d.initial)?.details,target=plans.find(c=>c.id===d.target)?.details
    if(!initial||!target||initial===target) return error('Choisissez deux plans distincts et visés sur le même lot.')
    const others=historyFor(ctx,'planAmendment')
    if(others.some(c=>[d.target,d.initial].includes(c.details.initial)||c.details.target===d.target))
      error('Un plan a déjà été remplacé ou la cible est déjà utilisée.')
    if(initial.compare&&!others.some(c=>c.details.target===d.initial))error('Le plan initial est une proposition non activée.')
    if(target.compare&&key(target.compare)!==key(initial.reference))error('La proposition a été préparée pour un autre plan.')
    if(['price','deposit','paid'].some(k=>initial[k]!==target[k])) error('Le prix, l’acompte et les paiements doivent être conservés.')
    if(historyFor(ctx,'saleDiscount').some(c=>c.details.plan===d.target))
      error('Le plan proposé comporte déjà une remise. Utilisez un échéancier vierge de remises.')
    const original=paidTerms(initial,error),replacement=paidTerms(target,error)
    const fixed=original.filter(t=>t.applied>0||t.date<=ctx.today)
    if(fixed.some((t,i)=>t.date!==replacement[i]?.date||t.amount!==replacement[i]?.amount)||
      replacement.slice(fixed.length).some(t=>t.date<=ctx.today))
      error('Les termes déjà payés, même partiellement, ou échus sont intangibles.')
    return {'Termes conservés':fixed.length,'Anciens termes futurs écartés du scénario':original.length-fixed.length,
      'Calendrier proposé':replacement.map(t=>t.date+' · '+money(t.amount)).join(' | ')}
  })

  function discountTotal(ctx,planId){
    const ids=new Set([planId])
    const amendments=historyFor(ctx,'planAmendment')
    let id=planId
    while(id){
      const previous=amendments.find(c=>c.details.target===id)?.details.initial
      if(!previous||ids.has(previous))break
      ids.add(previous)
      id=previous
    }
    return historyFor(ctx,'saleDiscount').filter(c=>ids.has(c.details.plan)).reduce((n,c)=>n+c.details.amount,0)
  }

  // Projection à la date de consultation, sans additionner deux fois le principal
  // déclaré au plan et les reçus saisis indépendamment dans les ventilations.
  function planStatus(plan,state,today){
    if(plan?.caseType!=='salePlan'||plan.stage!=='approved')return null
    const ctx={state,record:{id:plan.linkedId}}
    const amendments=historyFor(ctx,'planAmendment')
    if(amendments.some(c=>c.details.initial===plan.id))return null
    if(plan.details.compare&&!amendments.some(c=>c.details.target===plan.id))return null
    const reduction=discountTotal(ctx,plan.id)
    const payments=paidTerms(plan.details,()=>{})
    let remaining=reduction
    for(const t of payments){
      t.discount=Math.min(remaining,t.amount-t.applied)
      remaining-=t.discount
      t.open=t.amount-t.applied-t.discount
    }
    const open=payments.filter(t=>t.open>0)
    const outstanding=open.reduce((n,t)=>n+t.open,0)
    const due=open.filter(t=>t.date<=today).reduce((n,t)=>n+t.open,0)
    return {payments,reduction,outstanding,due,delay:due?days(open[0].date,today):0,
      next:plan.details.freezeUntil>=today?null:open[0]?.date||null,
      credit:Math.max(0,plan.details.paid-(plan.details.price-plan.details.deposit))}
  }

  function buyerStatement(buyerId,state){
    const entries=historical({state},'saleAllocation').filter(c=>same(c.details.buyer,buyerId))
      .sort((a,b)=>a.id-b.id)
    const lines=[]
    let credit=0,received=0
    for(const c of entries){
      const d=c.details
      const splits=list(d.split).map(p=>p.split(':').map(Number))
      const rows=[[c.linkedId,d.amount],...splits]
      const unassigned=d.received-rows.reduce((s,[,value])=>s+value,0)
      for(const [lotId,value] of rows)lines.push({payment:d.payment,lotId,value})
      if(unassigned)lines.push({payment:d.payment,lotId:null,value:unassigned})
      received+=d.received
      credit+=unassigned
    }
    if(!Number.isSafeInteger(received))throw Error('Cumul des reçus hors plage.')
    return {lines,received,credit,allocated:received-credit}
  }
  Object.assign(globalThis.prospectSales,{planStatus,buyerStatement,expiry})

  define(18,'saleDiscount','Écriture de contrôle d’une remise sur solde','lots',[
    reference,['plan','N° du plan visé','number'],['amount','Remise (FCFA)','number'],['reason','Motif de la remise','text']
  ],(d,ctx,error)=>{
    const plan=approvedFor(ctx,'salePlan').find(c=>same(c.id,d.plan))?.details
    if(!plan)return error('Plan visé introuvable sur ce lot.')
    if(historyFor(ctx,'planAmendment').some(c=>c.details.initial===d.plan))error('Ce plan est remplacé par un avenant.')
    if(plan.compare&&!historyFor(ctx,'planAmendment').some(c=>c.details.target===d.plan))error('Proposition non activée par avenant.')
    const previous=discountTotal(ctx,d.plan)
    const balance=plan.price-plan.deposit-plan.paid-previous
    if(!d.amount||d.amount>balance) error('Remise nulle ou supérieure au solde restant.')
    return {'Remises déjà visées':money(previous),'Réduction distincte':money(d.amount),'Solde théorique':money(balance-d.amount)}
  })

  define(25,'salesVelocity','Vitesse d’écoulement du programme','developments',[
    ['start','Du','date'],['end','Au','date']
  ],(d,ctx,error)=>{
    if(d.end<d.start||d.end>ctx.today)return error('Période de vente invalide.')
    const stock=ctx.state.lots.filter(l=>same(l.developmentId,ctx.record.id))
    const within=date=>date>=d.start&&date<=d.end
    const sold=new Set(approved(ctx,'deedClosing').filter(c=>c.details.act&&within(c.details.signature)&&
      stock.some(l=>same(l.id,c.linkedId)&&l.status==='Vendu'&&same(l.clientId,c.details.buyer))).map(c=>c.linkedId))
    const cancelled=approved(ctx,'salesCancellation').filter(c=>within(c.details.date)&&stock.some(l=>same(l.id,c.linkedId)))
    return {'Ventes confirmées avec acte':sold.size,'Demandes d’annulation visées':cancelled.length,
      'Lots vendus pour 30 jours':(30*sold.size/(1+days(d.start,d.end))).toFixed(2).replace('.',',')}
  })
})()
