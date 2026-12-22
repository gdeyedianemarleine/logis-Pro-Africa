// Contrôles de dossiers EX021–EX120. Aucune écriture comptable ni mutation de fiche.
;(() => {
  function money(n){
    if(!Number.isSafeInteger(n))throw new RangeError('Montant hors de la plage de calcul exacte.')
    return n.toLocaleString('fr-FR')+' FCFA'
  }
  const date=s=>s?.split('-').reverse().join('/')||'À préciser'
  const yesNo=['Non','Oui']
  const actions=['Visiter','Louer','Encaisser','Vendre','Engager des travaux']
  const key=s=>String(s??'').trim().toLocaleLowerCase('fr').replace(/\s+/g,' ')
  const phone=value=>{
    const raw=String(value||'').replace(/[\s().-]/g,'').replace(/^00/,'+')
    if(/^\d{10}$/.test(raw))return '+225'+raw
    if(/^225\d{10}$/.test(raw))return '+'+raw
    if(raw.startsWith('+225'))return /^\+225\d{10}$/.test(raw)?raw:''
    return /^\+[1-9]\d{6,14}$/.test(raw)?raw:''
  }
  function define(module,id,title,link,fields,check){
    globalThis.logisCases.push({id,module,title,link,fields,evaluate(d,ctx){
      const errors=[]
      const need=(ok,reason)=>{if(!ok)errors.push(reason)}
      for(const [k,label,type,optional] of fields){
        const v=d[k]
        if(v==null||v===''){need(optional,label+' à renseigner.');continue}
        if(type==='number'||type==='decimal')need(Number.isFinite(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER&&(type==='decimal'||Number.isSafeInteger(v)),label+' invalide.')
        if(Array.isArray(type))need(type.includes(v),label+' à vérifier.')
      }
      if(errors.length)return {errors,metrics:{}}
      const contact=id=>(ctx.state.contacts||[]).find(c=>c.id===id)
      try{return {errors,metrics:check(d,ctx,need,contact)}}
      catch(err){
        if(!(err instanceof RangeError))throw err
        return {errors:[err.message],metrics:{}}
      }
    }})
  }

  const administrativeCategories=['Justificatif de domicile','Titre de propriété','Justificatif de revenus','Mandat','Autre justificatif administratif']
  const approvedByReviewer=file=>file.stage==='approved'&&key(file.approvedBy)&&
    ![file.author,file.preparedBy].some(person=>key(person)===key(file.approvedBy))
  const sameRevision=(d,client)=>d?.revision===(client.identityRevision??1)
  const confirmed=d=>d?.original==='Oui'&&d.consistent==='Oui'
  const dayValid=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
  // Les étiquettes MIME et le remplissage base64 ne distinguent pas deux faces.
  const faceData=image=>String(image||'').trim().replace(/^data:[^,]*,/i,'').replace(/=+$/,'')
  function currentPackets(files,today){
    const versions=new Map()
    for(const f of files){
      if(f.caseType!=='documentPacket'||!['approved','archived'].includes(f.stage)||!f.approvedBy)continue
      const ref=String(f.details?.reference||'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
      if(!ref)continue
      const v=f.details.version??1
      if(!Number.isSafeInteger(v)||v<1)continue
      const previous=versions.get(ref)
      if(!previous||v>previous.v)versions.set(ref,{v,file:f})
      else if(v===previous.v)previous.file=null
    }
    // Une version archivée ne réactive jamais un ancien original.
    return [...versions.values()].map(entry=>entry.file).filter(f=>{
      if(!f||!approvedByReviewer(f))return false
      const d=f.details
      return (!(d.source==='Réception en ligne'||d.inspection)||d.inspection==='Contrôlé')&&
        (!d.order||d.order==='Validé')&&(!d.ocrProposal||d.ocrConfirmed==='Oui')&&
        (!d.signed||dayValid(d.signed)&&d.signed<=today)
    })
  }
  function clientDocumentStatus(record,state,today,verification){
    const eligible=['Locataire','Propriétaire'].includes(record.role)&&!record.anonymizedAt
    const missing=[], errors=[]
    if(!eligible)errors.push('Choisissez un propriétaire ou un locataire non anonymisé.')
    const front=faceData(record.idFrontImage),back=faceData(record.idBackImage)
    if(!key(record.idType))missing.push('type')
    if(!key(record.idNumber))missing.push('numéro')
    if(!front)missing.push('recto')
    if(!['passeport','attestation d’identité'].includes(key(record.idType))&&!back)missing.push('verso')
    if(front&&front===back)missing.push('verso distinct')
    if(missing.length)errors.push('Pièce à compléter · '+missing.join(', ')+'.')
    const expired=!!record.idExpiry&&record.idExpiry<today
    if(record.idExpiry&&!dayValid(record.idExpiry))errors.push('Date d’expiration invalide.')
    else if(expired)errors.push('Pièce expirée à renouveler.')
    const files=(state.caseFiles||[]).filter(f=>f.linkedId===record.id)
    const packets=currentPackets(files,today)
    const valid=!errors.length&&files.some(f=>f.caseType==='clientVerification'&&(!verification||f.id===verification.id)&&
      approvedByReviewer(f)&&sameRevision(f.details,record)&&confirmed(f.details)&&
      administrativeCategories.includes(f.details.category)&&packets.some(p=>p.id===f.details.packet))
    return {eligible,missing,errors,expired,packets,valid}
  }
  globalThis.clientDocumentStatus=clientDocumentStatus

  define(2,'clientVerification','Validation des pièces du client','contacts',[
    ['revision','Version de la fiche','number'],
    ['packet','N° du dossier administratif visé','number'],
    ['category','Nature du justificatif',administrativeCategories],
    ['original','Identité comparée à l’original',yesNo],
    ['consistent','Concordance du justificatif avec le client',yesNo]
  ],(d,{record,state,today,scanDigest},need)=>{
    const status=clientDocumentStatus(record,state,today)
    for(const message of status.errors)need(false,message)
    need(sameRevision(d,record),'Identité modifiée. Reprenez le contrôle depuis la fiche client.')
    const packet=status.packets.find(p=>p.id===d.packet)
    need(packet,'Choisissez la dernière version visée et active d’un justificatif de ce client.')
    if(packet&&scanDigest){
      const pages=String(packet.details.pages||'').split(' ')
      const hashes=String(packet.details.hashes||'').split(' ')
      need(pages.length===hashes.length&&pages.every((p,i)=>/^[1-9]\d{0,14}[RV]$/.test(p)&&
        scanDigest(Number(p.slice(0,-1)),p.endsWith('R')?'image':'backImage')===hashes[i]),
        'Justificatif absent ou différent du document visé. Vérifiez les originaux.')
    }
    need(confirmed(d),'Vérifiez les originaux et leur concordance.')
    return {'Profil':record.role,'Pièce':record.idType,'Expiration':record.idExpiry?date(record.idExpiry):'Non renseignée',
      'Justificatif':packet?.details.reference||'À vérifier'}
  })

  define(2,'clientProfile','Coordonnées et identité','contacts',[
    ['birthName','Nom de naissance','text',true],['usageName','Nom d’usage','text',true],
    ['home','Domicile','text',true],['postal','Boîte postale','text',true],['landmark','Repère d’accès','text',true],
    ['mobile','Téléphone à vérifier','text',true],['purpose','Démarche',['Visite d’achat','Location','Mandat']],
    ['identity','Pièce justificative',['Non demandée','À contrôler','Contrôlée']]
  ],(d,{record,state,today},need)=>{
    const number=phone(d.mobile||record.phone)
    need(number,'Saisir dix chiffres locaux ou un numéro international avec indicatif.')
    const shared=(state.contacts||[]).filter(c=>c.id!==record.id&&number&&number===phone(c.phone)).length
    const expired=record.idExpiry&&record.idExpiry<today
    if(d.purpose!=='Visite d’achat')need(!expired&&d.identity==='Contrôlée','Contrôler la pièce avant de valider cette démarche.')
    return {'Téléphone':number||'À corriger','Autres fiches avec ce numéro':String(shared),
      'Identité':expired?'Pièce expirée à revoir':d.identity,'Domicile':d.home||record.address||'Non renseigné',
      'Boîte postale':d.postal||record.postalAddress||'Non renseignée','Repère':d.landmark||record.landmark||'Non renseigné'}
  })

  define(2,'clientCompany','Société et établissements','contacts',[
    ['representative','N° client du représentant','number'],['authority','Référence du pouvoir','text'],
    ['branch','Établissement','text'],['localContact','N° client de l’interlocuteur local','number']
  ],(d,ctx,need,contact)=>{
    const {record}=ctx
    need(!approved(ctx,'clientCompany').some(r=>r.linkedId===record.id&&key(r.details.branch)===key(d.branch)),
      'Archiver la désignation active de cet établissement avant de remplacer son interlocuteur.')
    for(const id of [d.representative,d.localContact])need(id!==record.id&&contact(id),'Indiquer une fiche de personne distincte de la société.')
    return {'Établissement':d.branch,'Représentant':contact(d.representative)?.name||'À vérifier','Interlocuteur':contact(d.localContact)?.name||'À vérifier'}
  })

  define(2,'clientMainContact','Interlocuteur principal par usage','contacts',[
    ['channel','Canal',['Courriel','Téléphone','Courrier']],['purpose','Usage',['Avis contractuels','Prospection','Relevés']],
    ['recipient','N° client de l’interlocuteur','number']
  ],(d,ctx,need,contact)=>{
    need(contact(d.recipient),'Vérifier la fiche du destinataire.')
    const current=approved(ctx,'clientMainContact').find(c=>c.linkedId===ctx.record.id&&c.details.channel===d.channel&&c.details.purpose===d.purpose)
    need(!current,'Archiver la préférence active pour ce canal et cet usage avant de la remplacer.')
    return {'Interlocuteur':contact(d.recipient)?.name||'À vérifier'}
  })

  define(2,'clientCorrection','Demande de rectification','contacts',[
    ['field','Rubrique à rectifier',['Nom','Coordonnées','Adresse','État civil','Autre']],
    ['reason','Motif de rectification','text'],['source','Référence de la demande','text'],
    ['decision','Avis',['À instruire','Acceptée','Refusée']]
  ],(d,ctx,need)=>{
    if(ctx.stage==='approved')need(d.decision!=='À instruire','Renseigner la décision avant le visa.')
    return {'Rubrique':d.field,'Décision':d.decision,'Mise à jour de la fiche':'À effectuer séparément après visa'}
  })

  define(2,'clientCommunication','Préférences de communication','contacts',[
    ['channel','Canal',['Téléphone','Courriel','Courrier']],
    ['commercial','Prospection commerciale autorisée',yesNo],['notices','Avis contractuels autorisés',yesNo],
    ['source','Référence de la décision','text'],['effective','Date de recueil','date']
  ],(d,{today},need)=>{
    need(d.effective<=today,'La date de recueil est future.')
    return {'Prospection':d.commercial,'Avis contractuels':d.notices}
  })

  // Répartition en centièmes de point, sans arrondir un total incomplet à 100 %.
  define(3,'ownerShares','Droits et répartition entre titulaires','properties',[
    ['right','Nature du droit',['Pleine propriété','Indivision','Usufruit','Nue-propriété']],
    ['from','Début de jouissance','date'],['until','Fin de jouissance','date',true],
    ['owners','Titulaires, parts (%) et références de pièce (ex. 27:60:ACT1 ; 28:40:ACT2)','text'],
    ['instruction','Référence de l’instruction validée sur les loyers','text',true],
    ['expected','Nombre de signatures requises','number'],['signed','Signatures vérifiées','number']
  ],(d,ctx,need,contact)=>{
    need(!d.until||d.from<=d.until,'Corriger la période de jouissance inversée.')
    const ids=new Set()
    let points=0
    for(const item of d.owners.split(';')){
      const m=item.trim().match(/^(\d+)\s*:\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*:\s*(\S.*)$/)
      if(!m){need(false,'Pour chaque titulaire, saisir numéro client, part et justificatif séparés par deux-points.');continue}
      const id=Number(m[1]),part=Math.round(Number(m[2].replace(',','.'))*100)
      need(contact(id),'Client n° '+id+' introuvable.')
      need(!ids.has(id),'Un titulaire figure deux fois.')
      need(part>0&&part<=10000,'Chaque part doit être positive et au plus égale à 100 %.')
      ids.add(id)
      points+=part
    }
    need(points===10000,'La répartition doit totaliser 100 % avant validation.')
    need(d.right!=='Indivision'||ids.size>=2,'Indiquer au moins deux indivisaires.')
    if(['Usufruit','Nue-propriété'].includes(d.right))need(d.instruction,'Indiquer l’instruction validée sur le bénéficiaire des loyers.')
    need(d.expected>0&&d.signed>=d.expected,'Recueillir les signatures requises.')
    return {'Titulaires':String(ids.size),'Répartition':(points/100).toLocaleString('fr-FR')+' %','Signatures manquantes':String(Math.max(0,d.expected-d.signed))}
  })

  define(3,'ownerDelegation','Pouvoirs et chaîne de représentation','properties',[
    ['chain','N° clients du titulaire puis de ses mandataires (séparés par >)','text'],
    ['authority','Pouvoir justifié',['Porte-parole familial',...actions]],
    ['requested','Acte envisagé',actions],['proof','Référence de l’acte de représentation','text'],
    ['death','Décès signalé',yesNo],['review','Référence de la revue successorale','text',true],
    ['heirs','N° clients des héritiers déclarés, séparés par des virgules','text',true]
  ],(d,{record},need,contact)=>{
    const ids=d.chain.split('>').map(s=>Number(s.trim()))
    need(ids.length>=2&&ids.every(contact),'Identifier le titulaire et chaque mandataire par un numéro client existant.')
    need(ids[0]===record.ownerId,'La chaîne doit commencer par le propriétaire enregistré.')
    need(ids.length===new Set(ids).size,'Délégation circulaire à corriger.')
    need(d.authority===d.requested,'Le pouvoir justifié ne couvre pas cet acte.')
    need(d.death!=='Oui'||d.review,'Décès signalé. Soumettre la succession à revue avant validation.')
    const heirs=d.heirs?d.heirs.split(',').map(s=>Number(s.trim())):[]
    need(!heirs.includes(record.ownerId)&&heirs.every(contact)&&heirs.length===new Set(heirs).size,'Préciser des fiches distinctes pour les héritiers déclarés.')
    return {'Héritiers déclarés sans mutation des parts':String(heirs.length),'Délégations':String(ids.length-1),'Dernier mandataire':contact(ids.at(-1))?.name||'À vérifier'}
  })

  define(3,'ownerProration','Mutation et prorata convenu des loyers','properties',[
    ['previous','N° client du cédant','number'],['next','N° client du cessionnaire','number'],
    ['effective','Premier jour du nouveau bénéficiaire','date'],['proof','Référence de la convention au jour réel','text'],
    ['rent','Quote-part mensuelle cédée (FCFA)','number'],['cost','Frais personnels du cédant (FCFA)','number']
  ],(d,ctx,need,contact)=>{
    need(contact(d.previous)&&contact(d.next)&&d.previous!==d.next,'Choisir deux titulaires distincts.')
    const end=new Date(d.effective)
    end.setUTCMonth(end.getUTCMonth()+1,0)
    const days=end.getUTCDate(),elapsed=Number(d.effective.slice(-2))-1
    const previous=Number((BigInt(d.rent)*BigInt(elapsed)+BigInt(Math.floor(days/2)))/BigInt(days))
    return {'Jours du cédant':String(elapsed),'Jours du cessionnaire':String(days-elapsed),
      'Part brute du cédant':money(previous),'Net du cédant':money(previous-d.cost),'Part du cessionnaire':money(d.rent-previous)}
  })

  define(3,'ownerBankReview','Contrôle du changement de compte','contacts',[
    ['ending','Quatre derniers caractères du compte','text'],['requestedBy','Identifiant du demandeur','text'],
    ['checkedBy','Identifiant du contrôleur indépendant','text'],['proof','Référence du contrôle','text']
  ],(d,ctx,need)=>{
    need(/^[a-zA-Z0-9]{4}$/.test(d.ending),'Limiter la saisie aux quatre derniers caractères du compte.')
    need(key(d.requestedBy)!==key(d.checkedBy),'Un contrôleur distinct doit vérifier le changement.')
    return {'Compte':'•••• '+d.ending.slice(-4),'Contrôle':ctx.stage==='approved'?'Avis indépendant enregistré':'Inactif avant visa indépendant'}
  })

  const approved=(ctx,type)=>(ctx.state.caseFiles||[]).filter(c=>c.id!==ctx.id&&c.stage==='approved'&&c.caseType===type)
  // Archiver un contrôle visé ne rétablit ni le budget consommé ni un pouvoir révoqué.
  const mandateRows=(ctx,type)=>(ctx.state.caseFiles||[]).filter(c=>c.caseType===type&&c.id!==ctx.id&&
    c.linkedId===ctx.record.id&&(c.stage==='approved'||(c.stage==='archived'&&c.approvedBy))).map(c=>c.details)
  function revokedAt(ctx){
    return [...mandateRows(ctx,'mandateRevocation').map(d=>d.effective),...mandateRows(ctx,'mandatePower').map(d=>d.revoked)].filter(Boolean).sort()[0]
  }
  define(4,'mandateRevocation','Révocation et cessation des pouvoirs','mandates',[
    ['received','Notification reçue le','date'],['effective','Premier jour sans pouvoir','date'],['reference','Référence de la notification','text']
  ],(d,ctx,need)=>{
    need(d.received<=ctx.today&&d.received<=d.effective,'Vérifier la date de notification et la prise d’effet.')
    need(d.effective>=ctx.record.start&&d.effective<=ctx.record.end,'La révocation doit prendre effet pendant le mandat.')
    need(!revokedAt(ctx)||revokedAt(ctx)===d.effective,'Une autre date de révocation est déjà validée.')
    need(!mandateRows(ctx,'mandateRevocation').length,'Une révocation existe déjà pour ce mandat.')
    return {'Fin des pouvoirs':date(d.effective),'Diffusion':d.effective<=ctx.today?'Retrait requis':'Retrait à prévoir le '+date(d.effective)}
  })

  define(4,'mandatePower','Périmètre et validité du mandat','mandates',[
    ['allowed','Pouvoir consenti',actions],['requested','Opération demandée',actions],
    ['operation','Date de l’opération','date'],['revoked','Révocation effective le','date',true],
    ['renewal','Clause de reconduction',yesNo],['notice','Préavis en jours','number'],
    ['lots','N° de fiches lots autorisées, séparés par des virgules','text',true],['target','N° de fiche lot visée','number',true]
  ],(d,ctx,need)=>{
    const {record,state}=ctx
    need(d.allowed===d.requested,'Le mandat ne permet pas cet acte.')
    need(record.start<=d.operation&&d.operation<=record.end,'Opération hors de la période signée.')
    const revoked=revokedAt(ctx)
    need(!d.revoked||d.revoked>=record.start&&d.revoked<=record.end&&(!revoked||d.revoked===revoked),'Date de révocation incohérente avec le mandat.')
    need((!revoked||d.operation<revoked)&&(!d.revoked||d.operation<d.revoked),'La révocation a déjà pris effet.')
    need(d.notice<=36500,'Préavis hors limite.')
    if(d.lots||d.target!=null){
      const ids=(d.lots||'').split(',').map(n=>Number(n.trim()))
      need(new Set(ids).size===ids.length&&ids.every(id=>state.lots?.some(l=>l.id===id))&&ids.includes(d.target),'Vérifier le périmètre. Chaque lot doit exister et la cible doit figurer dans la liste.')
    }
    const limit=new Date(record.end)
    limit.setUTCDate(limit.getUTCDate()-d.notice)
    return {'Date limite du préavis':Number.isFinite(+limit)?date(limit.toISOString().slice(0,10)):'À vérifier',
      'Au terme':d.renewal==='Oui'?'Vérifier les conditions de reconduction':'Fin du mandat'}
  })

  define(4,'mandateFees','Honoraires progressifs et prix net vendeur','mandates',[
    ['offer','Prix proposé hors charges (FCFA)','number'],['charges','Charges (FCFA)','number'],
    ['include','Inclure les charges dans l’assiette',yesNo],['threshold','Seuil de la première tranche (FCFA)','number'],
    ['rate','Premier taux (%)','decimal'],['upper','Taux au-delà du seuil (%)','decimal'],
    ['minimum','Minimum contractuel (FCFA)','number'],['payer','Honoraires à la charge de',['Vendeur','Acheteur']],
    ['floor','Net vendeur minimal (FCFA)','number'],['consent','Nouvelle instruction du vendeur','text',true],
    ['trigger','Jalon contractuel',['Visite','Signature','Règlement']],['reached','Dernier jalon atteint',['Aucun','Visite','Signature','Règlement']]
  ],(d,ctx,need)=>{
    need(d.rate<=100&&d.upper<=100,'Les taux doivent être compris entre 0 et 100 %.')
    const base=d.offer+(d.include==='Oui'?d.charges:0)
    const rate=Math.round(d.rate*100),upper=Math.round(d.upper*100)
    need(d.rate===rate/100&&d.upper===upper/100,'Saisir les taux au centième de point.')
    if(d.rate>100||d.upper>100)return {}
    // Arrondi unique au franc après addition des deux tranches.
    const fees=BigInt(Math.min(base,d.threshold))*BigInt(rate)+BigInt(Math.max(0,base-d.threshold))*BigInt(upper)
    const gross=Number((fees+5000n)/10000n)
    const fee=Math.max(gross,d.minimum)
    const net=d.offer-(d.payer==='Vendeur'?fee:0)
    const due=d.offer+d.charges+(d.payer==='Acheteur'?fee:0)
    need(net>=0,'Les honoraires dépassent le prix de vente.')
    need(net>=d.floor||d.consent,'Une nouvelle instruction du vendeur est nécessaire sous le prix net convenu.')
    const steps=['Aucun','Visite','Signature','Règlement']
    return {'Assiette':money(base),'Ajustement au minimum':money(fee-gross),'Honoraires prévus':money(fee),
      'Exigibles au jalon':money(steps.indexOf(d.reached)>=steps.indexOf(d.trigger)?fee:0),
      'Net vendeur':money(net),'Total acheteur':money(due)}
  })

  define(4,'mandateLimits','Partage, travaux et clôture','mandates',[
    ['first','Part agence (%)','decimal'],['other','Cumul des autres agences (%)','decimal'],
    ['cap','Plafond de travaux (FCFA)','number'],['used','Travaux déjà engagés (FCFA)','number'],
    ['extra','Travaux proposés (FCFA)','number'],['visa','Référence du visa de dépassement','text',true],
    ['keys','Clés restant à restituer','number'],['reason','Justification des clés manquantes','text',true],
    ['transit','Fonds en transit (FCFA)','number']
  ],(d,ctx,need)=>{
    need(d.first+d.other<=100,'Les parts des agences dépassent 100 %.')
    const prior=mandateRows(ctx,'mandateLimits').reduce((max,x)=>Math.max(max,x.used+x.extra),0)
    need(d.used>=prior,'Le montant déjà engagé est inférieur au cumul visé pour ce mandat.')
    const total=d.used+d.extra
    need(total<=d.cap||d.visa,'Le cumul des travaux dépasse le plafond. Indiquer le visa.')
    need(!d.keys||d.reason,'Justifier les clés non restituées avant clôture.')
    return {'Suivi':d.transit?'Sommes en transit à rapprocher':'Aucun fonds en transit','Travaux cumulés':money(total),'Dépassement':money(Math.max(0,total-d.cap)),'Fonds en transit':money(d.transit)}
  })

  define(4,'mandateExclusivity','Exclusivité par droit et par bien','mandates',[
    ['property','N° du bien','number'],['right','Droit exclusif',['Vente','Location','Gestion']],
    ['from','Premier jour d’exclusivité','date'],['until','Dernier jour d’exclusivité inclus','date']
  ],(d,ctx,need)=>{
    const m=ctx.record
    const property=ctx.state.properties?.find(p=>p.id===d.property)
    need(property&&(m.propertyId?m.propertyId===d.property:m.ownerId===property.ownerId),'Le bien doit être couvert par le mandat.')
    need(m.start<=d.from&&d.from<=d.until&&d.until<=m.end,'La période doit être ordonnée et comprise dans le mandat.')
    need(!revokedAt(ctx)||d.until<revokedAt(ctx),'L’exclusivité ne peut pas se poursuivre après révocation.')
    const conflicts=approved(ctx,'mandateExclusivity').filter(({details:x})=>x.property===d.property&&x.right===d.right&&x.from<=d.until&&x.until>=d.from)
    need(!conflicts.length,'Une autre exclusivité validée couvre déjà ce droit sur la période.')
    return {'Exclusivités en conflit':String(conflicts.length)}
  })

  define(5,'buyerSearch','Recherche par projet et communes','contacts',[
    ['purpose','Projet',['Résidence','Investissement']],['cities','Communes séparées par des virgules','text'],
    ['minimum','Surface minimale du lot (m²)','decimal'],['budget','Prix maximum hors frais (FCFA)','number'],
    ['paused','Recherche en veille',yesNo],
    ['residentialNeed','Résidence · besoin de proximité','text',true],
    ['targetYield','Investissement · rendement cible (%)','decimal',true]
  ],(d,ctx,need)=>{
    if(d.purpose==='Résidence')need(d.targetYield==null,'Réserver le rendement cible au projet d’investissement.')
    else need(!d.residentialNeed,'Réserver les besoins de proximité au projet résidentiel.')
    const towns=new Set(d.cities.split(',').map(key).filter(Boolean))
    need(towns.size,'Saisir au moins une commune.')
    const projects=new Set((ctx.state.developments||[]).filter(p=>towns.has(key(p.city))).map(p=>p.id))
    const files=ctx.state.caseFiles||[]
    const frozen=new Set(files.filter(c=>c.caseType==='ownerDispute'&&['review','approved'].includes(c.stage)).map(c=>c.linkedId))
    const refused=new Set(approved(ctx,'buyerParcel').filter(c=>c.details.buyer===ctx.record.id&&c.details.decision==='Refusée').map(c=>c.linkedId))
    const saleable=l=>globalThis.prospectSales?.available(l,ctx.state,ctx.today)??
      (l.status==='Disponible'&&!l.freeze&&!l.held&&!l.geoHold&&(!l.usageType||l.usageType==='Commercialisable'))
    const matches=d.paused==='Oui'?[]:(ctx.state.lots||[]).filter(l=>projects.has(l.developmentId)&&
      !frozen.has(l.id)&&!refused.has(l.id)&&l.area>0&&l.area>=d.minimum&&l.price>0&&l.price<=d.budget&&saleable(l))
      .sort((a,b)=>a.price/a.area-b.price/b.area||a.id-b.id)
    return {'Projet':d.purpose,'Critère spécifique':d.purpose==='Résidence'?(d.residentialNeed||'Proximité à préciser'):(d.targetYield==null?'Rendement à préciser':d.targetYield+' %'),'Lots à examiner':String(matches.length),
      'Présélection interne':d.paused==='Oui'?'En veille':matches.slice(0,10).map(l=>'#'+l.id).join(', ')||'Aucun lot'}
  })

  define(5,'buyerBudget','Budget d’acquisition et financement','contacts',[
    ['project','Projet',['Résidence','Investissement']],['price','Prix du bien (FCFA)','number'],
    ['fees','Frais estimés (FCFA)','number'],['budget','Budget maximum (FCFA)','number'],
    ['declared','Apport annoncé (FCFA)','number'],['available','Apport mobilisable (FCFA)','number'],
    ['received','Apport effectivement reçu (FCFA)','number'],['limit','Plafond mensuel déclaré (FCFA)','number',true],
    ['peak','Plus forte mensualité prévue (FCFA)','number',true],
    ['prior','N° du scénario de financement précédent','number',true]
  ],(d,ctx,need)=>{
    const prior=approved(ctx,'buyerBudget').find(c=>c.id===d.prior&&c.linkedId===ctx.record.id&&c.details.project===d.project)
    if(d.prior!=null)need(prior,'Choisir un scénario visé du même client et du même projet.')
    const cost=d.price+d.fees
    need(Number.isSafeInteger(cost),'Coût complet hors limite.')
    need((d.limit==null)===(d.peak==null),'Renseigner ensemble le plafond et la plus forte mensualité.')
    return {'Scénario précédent':prior?'#'+prior.id+' · '+money(prior.details.price+prior.details.fees):'Scénario initial',
      'Coût complet':money(cost),'Dépassement du budget':money(Math.max(0,cost-d.budget)),
      'Apport annoncé':money(d.declared),'Apport reçu':money(d.received),
      'Financement nécessaire':money(Math.max(0,cost-d.available)),
      'Échéancier':d.limit==null?'Non étudié':d.peak>d.limit?'Dépassement à examiner de '+money(d.peak-d.limit):'Dans le plafond déclaré'}
  })

  define(5,'buyerLoan','Réserves et validité bancaires','contacts',[
    ['bank','Référence du dossier bancaire','text'],['status','Décision',['En instruction','Accord de principe','Déblocage confirmé']],
    ['expiry','Validité de l’attestation','date',true],['expertise','Expertise',['Non requise','Manquante','Reçue']],
    ['funding','Référence du déblocage','text',true]
  ],(d,{today},need)=>{
    if(d.status!=='En instruction')need(d.expiry&&d.expiry>=today,'Attestation absente ou échue. Demander une actualisation.')
    if(d.status==='Déblocage confirmé'){
      need(d.funding,'Renseigner la référence du déblocage effectif.')
      need(d.expertise!=='Manquante','Lever la réserve d’expertise avant confirmation du déblocage.')
    }else need(!d.funding,'Une référence de déblocage exige une confirmation effective.')
    return {'Attestation':!d.expiry?'Non renseignée':d.expiry<today?'Échue · actualisation requise':'Valide jusqu’au '+date(d.expiry),
      'Réserves':d.expertise==='Manquante'?'Expertise à fournir':'Aucune expertise manquante',
      'Fonds':d.status==='Déblocage confirmé'&&d.funding?'Déblocage documenté':'En attente du déblocage'}
  })

  define(5,'buyerParcel','Adéquation d’une parcelle au projet','lots',[
    ['buyer','N° client acheteur','number'],['minimum','Surface utile minimale (m²)','decimal'],
    ['easement','Servitude à déduire (m²)','decimal'],['networkRequired','Raccordement exigé',yesNo],
    ['network','État du réseau',['Absent','Prévu','Raccordé']],['proofRequired','Pièce contrôlée exigée',yesNo],
    ['proof','État de la pièce',['Absente','Déclarée','Contrôlée']],['decision','Décision',['À étudier','Retenue','Refusée']],
    ['reason','Motif du refus','text',true]
  ],(d,{record},need,contact)=>{
    need(contact(d.buyer),'Acheteur introuvable.')
    const usable=record.area-d.easement
    need(usable>0,'Vérifier la surface et la servitude.')
    const issues=[]
    if(usable<d.minimum)issues.push('Surface utile insuffisante')
    if(d.networkRequired==='Oui'&&d.network!=='Raccordé')issues.push('Raccordement non réalisé')
    if(d.proofRequired==='Oui'&&d.proof!=='Contrôlée')issues.push('Pièce non contrôlée')
    if(d.decision==='Retenue')for(const issue of issues)need(false,issue+'.')
    need(d.decision!=='Refusée'||d.reason,'Indiquer le motif du refus.')
    return {'Dossier de sélection':'Acheteur n° '+d.buyer+' · Lot n° '+record.id,'Surface utile':usable.toLocaleString('fr-FR')+' m²','Prix au m² utile':usable>0?money(Math.round(record.price/usable)):'Indéterminé',
      'Écarts':issues.join(' · ')||'Aucun écart déclaré'}
  })

  // EX095. Les deux lignes utilisent le même dénominateur et le prix courant hors frais.
  define(5,'buyerComparison','Comparaison de parcelles par m²','contacts',[
    ['first','N° du premier contrôle de parcelle visé','number'],['second','N° du second contrôle de parcelle visé','number'],
    ['basis','Surface commune aux deux calculs',['Brute','Utile après servitude']]
  ],(d,ctx,need)=>{
    const files=approved(ctx,'buyerParcel').filter(c=>c.details.buyer===ctx.record.id)
    const rows=[d.first,d.second].map(id=>{
      const control=files.find(x=>x.id===id)
      const lot=control&&(ctx.state.lots||[]).find(x=>x.id===control.linkedId)
      if(!lot)return null
      const area=lot.area-(d.basis==='Brute'?0:control.details.easement)
      if(!Number.isFinite(area)||area<=0||!Number.isSafeInteger(lot.price)||lot.price<=0)return null
      return {id:lot.id,area,unit:lot.price/area}
    })
    const [a,b]=rows
    need(a&&b,'Sélectionner deux contrôles approuvés pour cet acheteur avec des prix et surfaces valides.')
    if(!a||!b)return {}
    need(a.id!==b.id,'Choisissez deux lots distincts.')
    const line=x=>'Lot n° '+x.id+' · '+x.area.toLocaleString('fr-FR')+' m² · '+money(Math.round(x.unit))+'/m²'
    return {'Base hors frais':d.basis,'Premier lot':line(a),'Second lot':line(b),'Écart absolu par m²':money(Math.round(Math.abs(a.unit-b.unit)))}
  })

  define(5,'buyerSignatures','Acquéreurs, payeur et représentant','lots',[
    ['buyer','N° de l’acquéreur','number'],['signed','A signé',yesNo],
    ['joint','N° du coacquéreur','number',true],['jointSigned','Coacquéreur signataire',yesNo,true],
    ['payer','N° du payeur','number'],['agent','N° du représentant local','number',true],
    ['power','Référence du pouvoir','text',true]
  ],(d,ctx,need,contact)=>{
    for(const id of [d.buyer,d.joint,d.payer,d.agent])if(id!=null)need(contact(id),'Client n° '+id+' introuvable.')
    need(d.buyer!==d.joint,'Identifier deux acquéreurs distincts.')
    need((d.joint!=null)===!!d.jointSigned,'Préciser ensemble le coacquéreur et son statut de signature.')
    if(d.power)need(d.agent!=null,'Identifier le représentant mandaté.')
    if(d.agent!=null)need(d.power&&d.agent!==d.buyer,'Vérifier le représentant et la référence de son pouvoir.')
    return {'Signatures attendues':String(Number(d.signed==='Non')+Number(d.jointSigned==='Non')),
      'Payeur':[d.buyer,d.joint].includes(d.payer)?'Acquéreur':'Tiers payeur uniquement'}
  })

  // EX107. Projeter uniquement des valeurs contrôlées, jamais le dossier ou ses métriques.
  globalThis.logisTenantSummary=application=>{
    const d=application?.details
    if(application?.caseType!=='tenantApplication'||application.stage!=='approved'||!d||
      !Number.isSafeInteger(d.candidate)||d.candidate<=0||!yesNo.includes(d.company)||
      !['Admise','En étude'].includes(d.decision)||typeof d.wanted!=='string'||
      !/^\d{4}-\d{2}-\d{2}$/.test(d.wanted)||!Number.isFinite(Date.parse(d.wanted))||
      new Date(d.wanted).toISOString().slice(0,10)!==d.wanted)return null
    if((d.occupant!=null||d.company==='Oui')&&(!Number.isSafeInteger(d.occupant)||d.occupant<=0||d.occupant===d.candidate))return null
    return {'Entrée souhaitée':date(d.wanted),'Type de bail':d.company==='Oui'?'Entreprise':'Particulier',
      'Occupation':d.occupant!=null?'Occupant distinct du preneur':'Preneur seul déclaré'}
  }
  function tenantBusy(ctx,details){
    const {wanted,candidate}=details
    const lease={tenantId:candidate,start:wanted,end:wanted}
    return globalThis.leaseOccupancy?.conflict(ctx.state,lease)
  }
  function availability(ctx,wanted){
    if(ctx.record.mergedInto)return 'Local déjà fusionné'
    if(ctx.record.unitCount>1)return 'Séparez la série en biens individuels avant de réserver.'
    if(ctx.record.mergedFrom&&wanted<ctx.record.mergedAt)return 'Date antérieure à la fusion.'
    const lease=ctx.state.leases?.find(l=>l.propertyId===ctx.record.id&&l.start<=wanted&&wanted<=l.end)
    if(lease)return 'Bail en cours jusqu’au '+date(lease.end)
    const closure=approved(ctx,'chargeClosure').find(x=>x.linkedId===ctx.record.id&&x.details.start<=wanted&&wanted<=x.details.end)
    return closure?'Fermeture pour travaux jusqu’au '+date(closure.details.end):null
  }

  // Archiver le justificatif d’un désistement visé n’annule pas le désistement.
  const withdrawnApplications=ctx=>new Set((ctx.state.caseFiles||[]).filter(c=>
    c.id!==ctx.id&&c.caseType==='tenantWithdrawal'&&c.linkedId===ctx.record.id&&
    (c.stage==='approved'||(c.stage==='archived'&&c.approvedBy))).map(c=>c.details.file))

  define(6,'tenantApplication','Candidature et disponibilité du logement','properties',[
    ['candidate','N° client du candidat','number'],['occupant','N° du simple occupant','number',true],
    ['company','Bail d’entreprise',yesNo],['wanted','Entrée souhaitée','date'],
    ['holdUntil','Réservation jusqu’au (par défaut, entrée souhaitée)','date',true],
    ['decision','Décision',['En étude','Admise','Refusée','Désistement']],['reason','Motif interne','text',true]
  ],(d,ctx,need,contact)=>{
    need(contact(d.candidate),'Candidat introuvable.')
    if(d.company==='Oui'||d.occupant!=null)need(contact(d.occupant)&&d.occupant!==d.candidate,'Identifier l’occupant distinct du preneur.')
    if(d.decision==='Refusée')need(d.reason,'Un refus doit être motivé.')
    const conflict=availability(ctx,d.wanted)
    if(d.holdUntil)need(d.decision==='Admise'&&d.holdUntil<=d.wanted,'La réservation doit concerner une admission et se terminer au plus tard à l’entrée.')
    if(d.decision==='Admise'){
      need(!conflict,'Logement indisponible. '+conflict)
      need(!tenantBusy(ctx,d),'Le candidat a déjà un bail à la date d’entrée souhaitée.')
      need((d.holdUntil||d.wanted)>=ctx.today,'La réservation est déjà expirée.')
      const withdrawn=withdrawnApplications(ctx)
      const locked=approved(ctx,'tenantApplication').some(c=>!withdrawn.has(c.id)&&c.linkedId===ctx.record.id&&c.details.decision==='Admise'&&(c.details.holdUntil||c.details.wanted)>=ctx.today)
      need(!locked,'Une réservation est encore active sur ce logement.')
    }
    return {'Preneur':contact(d.candidate)?.name||'À vérifier','Occupant non signataire':contact(d.occupant)?.name||'Non déclaré',
      'Disponibilité':conflict||'Disponible à cette date','Fin de réservation':d.decision==='Admise'?date(d.holdUntil||d.wanted):'Sans réservation'}
  })

  define(6,'tenantEvidence','Pièces de candidature manquantes','contacts',[
    ['required','Types de pièces attendues, séparés par des virgules','text'],
    ['accepted','Types de pièces déjà acceptées, séparés par des virgules','text',true]
  ],(d,ctx,need)=>{
    const items=s=>new Set((s||'').split(',').map(key).filter(Boolean))
    const wanted=items(d.required),received=items(d.accepted)
    need(wanted.size,'Décrire les pièces attendues.')
    const missing=[...wanted].filter(k=>!received.has(k))
    return {'À demander':missing.join(', ')||'Aucune pièce manquante','Restantes':String(missing.length)}
  })

  define(6,'tenantIncome','Revenus irréguliers et reste mensuel','contacts',[
    ['recent','Dernier mois (FCFA)','number',true],['previous','Mois précédent (FCFA)','number',true],
    ['earlier','Il y a deux mois (FCFA)','number',true],['rent','Loyer mensuel (FCFA)','number'],
    ['charges','Autres engagements mensuels (FCFA)','number'],['proof','Justificatif',['Habituel','Alternatif','À fournir']],
    ['review','Référence de revue du justificatif alternatif','text',true]
  ],(d,ctx,need)=>{
    const observed=[d.recent,d.previous,d.earlier].filter(n=>n!=null)
    const mean=observed.length?Number((observed.reduce((s,n)=>s+BigInt(n),0n)+BigInt(Math.floor(observed.length/2)))/BigInt(observed.length)):null
    if(d.proof==='Alternatif'&&ctx.stage==='approved')need(d.review,'Soumettre le justificatif alternatif à revue.')
    return {'Mois renseignés':observed.length+' / 3','Revenu moyen déclaré':mean==null?'Inconnu':money(mean),
      'Reste mensuel':mean==null?'Indéterminé':money(mean-d.rent-d.charges)}
  })

  define(6,'tenantGuarantee','Garantie personnelle et plafond résiduel','leases',[
    ['guarantor','N° client du garant','number'],['from','Début de garantie','date'],['until','Fin de garantie','date'],
    ['limit','Plafond individuel (FCFA)','number'],['called','Montant déjà mobilisé sur la garantie (FCFA)','number'],
    ['debt','Référence de l’impayé','text'],['amount','Montant de l’impayé (FCFA)','number'],
    ['request','Montant demandé au garant (FCFA)','number']
  ],(d,ctx,need,contact)=>{
    need(contact(d.guarantor)&&d.guarantor!==ctx.record.tenantId,'Le garant doit être un client distinct du locataire.')
    need(d.from<=d.until,'Corriger la période de garantie inversée.')
    need(d.from<=ctx.record.end&&d.until>=ctx.record.start,'La garantie doit couvrir une période du bail.')
    need(d.limit>0&&d.amount>0,'Le plafond de garantie et la dette doivent être positifs.')
    const guarantees=approved(ctx,'tenantGuarantee').filter(c=>c.linkedId===ctx.record.id)
    const same=guarantees.filter(c=>key(c.details.debt)===key(d.debt))
    need(!guarantees.some(({details:x})=>x.guarantor===d.guarantor&&x.from<=d.until&&x.until>=d.from&&(x.from!==d.from||x.until!==d.until)),
      'Une période chevauchante ne peut pas réinitialiser le plafond du garant.')
    const commitments=guarantees.filter(c=>c.details.guarantor===d.guarantor&&c.details.from===d.from&&c.details.until===d.until)
    need(commitments.every(c=>c.details.limit===d.limit),'Vérifier le plafond individuel de la période déjà visée.')
    need(same.every(c=>c.details.amount===d.amount),'Le montant de cet impayé diffère des demandes validées.')
    const allocated=same.reduce((sum,c)=>sum+c.details.request,0)
    // Le montant saisi comprend les demandes déjà visées. Ne pas compter deux fois ces appels.
    const reserved=commitments.reduce((sum,c)=>sum+c.details.request,0)
    const remaining=Math.max(0,d.limit-Math.max(d.called,reserved,...commitments.map(c=>c.details.called)))
    const available=Math.max(0,Math.min(remaining,d.amount-allocated))
    need(d.called<=d.limit&&d.request<=available,'La demande dépasse le plafond disponible ou le solde de la dette.')
    return {'Plafond résiduel':money(remaining),'Déjà demandé sur cette dette':money(allocated),'Demande maximale':money(available)}
  })

  define(3,'ownerClaim','Droit revendiqué et examen','properties',[
    ['person','N° client déclarant','number'],['right','Droit revendiqué',['Propriété','Indivision','Usufruit','Nue-propriété','Succession']],
    ['proof','Référence de la déclaration','text'],['exam','Référence de l’examen interne','text',true]
  ],(d,ctx,need,contact)=>{
    need(contact(d.person),'Déclarant introuvable.')
    if(ctx.stage==='approved')need(d.exam,'Renseigner la référence de l’examen avant visa.')
    return {'Déclarant':contact(d.person)?.name||'À identifier','Contrôle':d.exam?'Examiné en interne':'À vérifier'}
  })

  define(3,'ownerTransfer','Cession partielle et relevé historique','properties',[
    ['seller','N° du cédant','number'],['recipient','N° du bénéficiaire','number'],
    ['before','Part initiale du cédant (%)','decimal'],['transferred','Part cédée du bien (%)','decimal'],
    ['effective','Prise d’effet','date'],['statement','Date de référence du relevé','date']
  ],(d,ctx,need,contact)=>{
    const a=contact(d.seller),b=contact(d.recipient)
    need(a&&b&&a!==b,'Choisir deux clients distincts.')
    need(d.before<=100&&d.transferred>0&&d.transferred<d.before,'La cession partielle doit rester inférieure à la part initiale.')
    const share=d.statement<d.effective?0:d.transferred
    return {'Cédant':(a?.name||'—')+' · '+(d.before-share).toLocaleString('fr-FR')+' %',
      'Part transmise sur le relevé':share?(b?.name||'—')+' · '+share+' %':'Aucune à cette date'}
  })

  define(3,'ownerStatement','Destinataire du relevé','contacts',[
    ['recipient','N° du destinataire','number'],['from','Début du pouvoir','date'],['end','Dernier jour autorisé','date'],
    ['exit','Date de retrait du pouvoir','date',true],['delivery','Date prévue de remise','date']
  ],(d,ctx,need,contact)=>{
    need(contact(d.recipient),'Destinataire introuvable.')
    need(d.delivery>=d.from&&d.delivery<=d.end&&(!d.exit||d.delivery<d.exit),'Le destinataire ne dispose plus du pouvoir à la date de remise.')
    return {'Destinataire':contact(d.recipient)?.name||'À vérifier','Remise prévue':date(d.delivery)}
  })

  define(3,'ownerDispute','Désaccord entre titulaires et gel du lot','lots',[
    ['first','N° du premier titulaire','number'],['second','N° du second titulaire','number'],
    ['reason','Objet du désaccord','text'],['reported','Date du signalement','date']
  ],(d,ctx,need,contact)=>{
    need(d.first!==d.second&&contact(d.first)&&contact(d.second),'Identifier les deux titulaires distincts.')
    need(d.reported<=ctx.today,'La date du signalement est future.')
    return {'Lot concerné':'#'+ctx.record.id,'Présélection':'Exclu pendant le contrôle'}
  })

  define(3,'ownerPortfolio','Patrimoine et parts au jour choisi','contacts',[
    ['asOf','Date de référence','date']
  ],(d,ctx)=>{
    const shares=new Map()
    const records=approved(ctx,'ownerShares').filter(c=>c.details.from<=d.asOf&&(!c.details.until||c.details.until>=d.asOf))
      .sort((a,b)=>a.details.from.localeCompare(b.details.from)||a.id-b.id)
    for(const c of records){
      const fields=c.details.owners.split(';').map(part=>part.split(':')).find(parts=>Number(parts[0])===ctx.record.id)
      shares.set(c.linkedId,fields?Number(fields[1].replace(',','.')):0)
    }
    const held=[...shares].filter(([,part])=>part>0)
    return {'Biens avec répartition visée':String(held.length),'Quotes-parts':held.map(([id,share])=>'#'+id+' · '+share+' %').join(' ; ')||'Aucune part visée'}
  })

  define(3,'ownerOriginals','Bordereau de restitution des originaux','contacts',[
    ['returned','Références rendues séparées par des virgules','text'],['listed','Références portées au bordereau séparées par des virgules','text'],
    ['receipt','Référence du bordereau signé','text']
  ],(d,ctx,need)=>{
    const refs=s=>{
      const items=s.split(',').map(key).filter(Boolean)
      const distinct=new Set(items)
      need(distinct.size===items.length,'Une même pièce figure plusieurs fois.')
      return distinct
    }
    const actual=refs(d.returned),listed=refs(d.listed)
    need(actual.size&&actual.size===listed.size&&[...actual].every(v=>listed.has(v)),'Faire correspondre les pièces rendues et le bordereau signé.')
    return {'Pièces restituées':String(actual.size),'Bordereau':d.receipt}
  })

  define(4,'mandateReferral','Convention et référence d’apport','mandates',[
    ['agent','N° client apporteur','number'],['prospect','N° du prospect CRM','number'],
    ['reference','Référence unique d’apport','text'],['contract','Convention','text']
  ],(d,ctx,need,contact)=>{
    need(contact(d.agent),'Apporteur introuvable.')
    const prospect=ctx.state.prospects?.find(p=>p.id===d.prospect)
    need(prospect,'Prospect CRM introuvable.')
    need(!(ctx.state.caseFiles||[]).some(c=>c.id!==ctx.id&&c.caseType==='mandateReferral'&&c.stage!=='draft'&&key(c.details.reference)===key(d.reference)),'Cette référence d’apport a déjà été utilisée.')
    return {'Prospect':prospect?.name||'À identifier','Convention':d.contract}
  })

  define(4,'mandateAmendment','Avenant, publicité et périodes closes','mandates',[
    ['prior','Référence de l’avenant précédent','text'],['next','Nouvel avenant','text'],
    ['previous','Ancien taux (%)','decimal'],['updated','Nouveau taux (%)','decimal'],
    ['effective','Date d’effet du nouveau taux','date'],['closed','Dernière date clôturée','date',true],
    ['listing','Diffusion de l’annonce',['Interne','Publique','Retirée']]
  ],(d,ctx,need)=>{
    const {record,today}=ctx
    const revoked=revokedAt(ctx)
    const history=mandateRows(ctx,'mandateAmendment').sort((a,b)=>b.effective.localeCompare(a.effective))
    const last=history[0]
    need(d.effective>=record.start&&d.effective<=record.end&&(!revoked||d.effective<revoked),'L’avenant doit prendre effet pendant la validité du mandat.')
    if(last)need(last.effective<d.effective&&key(d.prior)===key(last.next)&&last.updated===d.previous,'Reprendre la référence et le taux du dernier avenant visé avant de poursuivre.')
    need(!history.some(x=>[key(x.prior),key(x.next)].includes(key(d.next))),'Cette référence d’avenant est déjà utilisée.')
    need(key(d.prior)!==key(d.next),'Indiquer deux références différentes.')
    need(d.previous<=100&&d.updated<=100,'Vérifier les taux contractuels.')
    need(!d.closed||d.effective>d.closed,'Le nouveau taux ne peut pas modifier une période clôturée.')
    const expired=record.end<today||record.start>today||revoked&&revoked<=today
    need(!expired||d.listing!=='Publique','Mandat hors période ou révoqué. Retirer la diffusion publique et conserver la fiche interne.')
    return {'Écart en points':(d.updated-d.previous).toLocaleString('fr-FR'),'Diffusion':expired?'Retrait requis ou effectué':d.listing,
      'Fiche interne':'Mandat #'+record.id+' conservé','Taux antérieur':d.previous+' %',['Taux à compter du '+date(d.effective)]:d.updated+' %'}
  })

  const applicants=ctx=>approved(ctx,'tenantApplication').filter(c=>c.linkedId===ctx.record.id)
  define(6,'tenantComparison','Comparaison de deux candidatures','properties',[
    ['first','N° de la première candidature visée','number'],['second','N° de la seconde candidature visée','number']
  ],(d,ctx,need)=>{
    const files=applicants(ctx)
    const a=files.find(c=>c.id===d.first),b=files.find(c=>c.id===d.second)
    const withdrawn=withdrawnApplications(ctx)
    need(a&&b&&a.details.candidate!==b.details.candidate,'Comparer deux candidats différents pour ce logement.')
    need(!withdrawn.has(d.first)&&!withdrawn.has(d.second),'Une candidature retirée ne peut plus être comparée.')
    const summary=c=>c?'Entrée le '+date(c.details.wanted)+' · '+(c.details.company==='Oui'?'Entreprise':'Particulier')+' · '+c.details.decision:'À préciser'
    return {'Candidature A':summary(a),'Candidature B':summary(b)}
  })

  define(6,'tenantWithdrawal','Désistement et liste d’attente','properties',[
    ['file','N° de la candidature retirée','number'],['withdrawn','Désistement le','date'],['reason','Référence du désistement','text']
  ],(d,ctx,need)=>{
    const files=applicants(ctx)
    const former=files.find(c=>c.id===d.file)
    const removed=withdrawnApplications(ctx)
    need(former&&['En étude','Admise'].includes(former.details.decision)&&!removed.has(d.file),'Vérifier la candidature retirée.')
    need(d.withdrawn<=ctx.today,'La date de désistement est future.')
    const next=files.filter(c=>c.details.decision==='En étude'&&c.details.candidate!==former?.details.candidate&&!removed.has(c.id)).sort((a,b)=>a.id-b.id)[0]
    return {'Proposition sans signature':next?'Candidature n° '+next.id:'Liste d’attente vide'}
  })

  define(6,'tenantDraft','Préparation d’un projet de bail','properties',[
    ['application','N° de la candidature admise','number']
  ],(d,ctx,need)=>{
    const file=applicants(ctx).find(c=>c.id===d.application&&c.details.decision==='Admise')
    const withdrawn=withdrawnApplications(ctx).has(d.application)
    need(file&&!withdrawn,'Une admission visée et non retirée est requise.')
    if(file){
      need((file.details.holdUntil||file.details.wanted)>=ctx.today,'Réservation expirée. Réexaminer la disponibilité.')
      need(!tenantBusy(ctx,file.details),'Le candidat a déjà un bail à la date d’entrée souhaitée.')
      need(!availability(ctx,file.details.wanted),'Le bien n’est plus disponible à l’entrée souhaitée.')
    }
    // Référence stable de préparation, aucun bail enregistré ou signé ici.
    return {'Référence du projet':file&&!withdrawn?'PROJET-'+ctx.record.id+'-'+file.id:'À vérifier',
      'Entrée souhaitée':date(file?.details.wanted)}
  })

  define(6,'tenantReplacement','Historique de changement de colocataire','leases',[
    ['former','N° du sortant','number'],['incoming','N° du remplaçant','number'],
    ['effective','Date d’effet de l’avenant','date'],['asOf','Situation demandée au','date'],['reference','Référence de l’avenant','text']
  ],(d,{record},need,contact)=>{
    need(d.former!==d.incoming&&contact(d.former)&&contact(d.incoming),'Identifier deux colocataires distincts.')
    need([d.asOf,d.effective].every(s=>s>=record.start&&s<=record.end),'Les dates doivent être couvertes par le bail.')
    return {'Colocataire à la date choisie':contact(d.asOf<d.effective?d.former:d.incoming)?.name||'À vérifier'}
  })

  define(6,'tenantRetention','Clôture et durée de conservation','properties',[
    ['file','N° de la candidature non retenue','number'],['policy','Référence de la politique applicable','text'],
    ['closed','Clôturée le','date'],['days','Conservation en jours selon cette politique','number']
  ],(d,ctx,need)=>{
    const file=applicants(ctx).find(c=>c.id===d.file)
    const withdrawn=withdrawnApplications(ctx).has(d.file)
    need(file&&(withdrawn||['Refusée','Désistement'].includes(file.details.decision)),'La candidature doit être refusée ou retirée.')
    need(d.closed<=ctx.today,'La date de clôture est future.')
    const end=new Date(d.closed)
    end.setUTCDate(end.getUTCDate()+d.days)
    const valid=Number.isFinite(+end)&&end.getUTCFullYear()<=9999
    need(valid,'Durée de conservation hors limite.')
    return {'Politique':d.policy,'Réexamen sans suppression automatique':valid?date(end.toISOString().slice(0,10)):'À vérifier'}
  })
})()
