// Contrôles internes au visa. Les fiches ne mutent ni le stock ni les titres.
;(() => {
  const project='developments', plot='lots'
  const text=(key,label,optional=false)=>[key,label,'text',optional]
  const num=(key,label,optional=false)=>[key,label,'number',optional]
  const decimal=(key,label,optional=false)=>[key,label,'decimal',optional]
  const date=(key,label,optional=false)=>[key,label,'date',optional]
  const choice=(key,label,...values)=>[key,label,values]
  const fold=s=>String(s??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
  const names=s=>String(s||'').split(';').map(fold).filter(Boolean)
  const fmt=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:3})
  const area=n=>fmt(n)+' m²', money=n=>fmt(Math.round(n))+' FCFA'
  const validArea=v=>Number.isSafeInteger(Math.round(v*100))&&Math.round(v*100)/100===v
  const related=(ctx,type)=> (ctx.state.caseFiles||[]).filter(c=>c.caseType===type && c.stage!=='archived' && c.id!==ctx.id && c.details)
  const lots=ctx=>(ctx.state.lots||[]).filter(l=>l.developmentId===ctx.record.id&&l.status!=='Inactif')
  // Une promesse en cours de visa bloque aussi les lots secondaires d’un regroupement.
  const reworkBlocked=(lot,files,today)=>globalThis.logisOptionLock?.(lot,files,today).length||
    files.some(c=>c.caseType==='deedClosing'&&c.linkedId===lot.id&&['review','approved'].includes(c.stage))
  const definition=(module,id,title,link,fields,check)=>({module,id,title,link,fields,evaluate(d,ctx){
    for(const [key,label,type] of fields)if(['number','decimal'].includes(type)&&d[key]!=null&&
      (!(d[key]>=0)||d[key]>Number.MAX_SAFE_INTEGER||type==='number'&&!Number.isInteger(d[key])))
      return {errors:[label+' invalide.'],metrics:{}}
    return check(d,ctx)
  }})

  function boundary(raw) {
    const points=String(raw||'').split(';').map(row=>{
      const parts=row.trim().split(/\s+/)
      if(parts.length!==3||!parts.slice(1).every(n=>/^-?\d+(?:\.\d+)?$/.test(n) && Math.abs(Number(n))<1e9))
        throw Error('Indiquez chaque borne au format « code X Y », séparée par un point-virgule.')
      return {code:fold(parts[0]),x:Number(parts[1]),y:Number(parts[2])}
    })
    const n=points.length
    if(n<3||n>100)throw Error('Indiquez 3 à 100 bornes dans l’ordre du contour, sans répéter la première.')
    if(new Set(points.map(p=>p.code)).size!==n)throw Error('Deux bornes portent le même code.')
    if(new Set(points.map(p=>p.x+','+p.y)).size!==n)throw Error('Deux bornes ont les mêmes coordonnées.')
    const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
    const overlap=(a,b,c,d)=>Math.max(Math.min(a,b),Math.min(c,d))<=Math.min(Math.max(a,b),Math.max(c,d))
    const lengths=[]
    let twice=0
    for(let i=0;i<n;i++){
      const a=points[i], b=points[(i+1)%n], next=points[(i+2)%n]
      if(!cross(a,b,next)&&(a.x-b.x)*(next.x-b.x)+(a.y-b.y)*(next.y-b.y)>0)
        throw Error('Deux côtés se superposent près de '+b.code+'.')
      twice+=cross(points[0],a,b)
      lengths.push(a.code+'–'+b.code+' · '+fmt(Math.hypot(b.x-a.x,b.y-a.y))+' m')
      for(let j=i+2;j<n;j++){
        if(i===0&&j===n-1)continue
        const c=points[j], d=points[(j+1)%n]
        if(overlap(a.x,b.x,c.x,d.x)&&overlap(a.y,b.y,c.y,d.y)&&
          cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)
          throw Error('Contour croisé entre les côtés '+a.code+'–'+b.code+' et '+c.code+'–'+d.code+'.')
      }
    }
    if(!twice)throw Error('Surface nulle. Vérifiez les coordonnées.')
    return {lengths, surface:Math.abs(twice)/2}
  }

  const ruralRows=(ctx,type)=>related(ctx,type).filter(c=>c.linkedId===ctx.record.id&&c.stage==='approved').map(c=>c.details)
  const ruralErrors=ctx=>ctx.record.regime==='Urbain'?['Ce lotissement relève du régime urbain.']:[]
  function attendance(raw,allowed){
    const rows=names(raw).map(value=>value.split(':').map(fold))
    return rows.length&&new Set(rows.map(([name])=>name)).size===rows.length&&
      rows.every(([name,value,...extra])=>name&&value&&!extra.length&&(!allowed||allowed.includes(value)))
  }

  globalThis.logisCases.push(
    definition(8,'landOrigin','Identification et provenance du terrain',project,[
      choice('regime','Régime présumé','Urbain','Rural','Inconnu'),
      text('commune','Commune'),text('village','Village',true),text('formerName','Ancien toponyme',true),
      text('cadastre','Référence cadastrale'),text('idufci','IDUFCI communiqué',true),
      choice('title','Nature du titre','Titre mère','Titre individuel','Non vérifié'),
      text('source','Pièce source de l’acquisition'),text('seller','Cédant déclaré'),
      choice('occupation','Occupation constatée','Libre','Occupé','À vérifier'),date('visit','Date de visite réalisée',true)
    ],(d,ctx)=>{
      const errors=[]
      if(['Urbain','Rural'].includes(ctx.record.regime)&&ctx.record.regime!==d.regime)errors.push('Régime différent de la fiche du lotissement.')
      if(d.regime==='Inconnu'||d.title==='Non vérifié')errors.push('Régime ou titre à vérifier avant visa.')
      if(d.occupation!=='Libre'&&(!d.visit||d.visit>ctx.today))errors.push('Visite sur place requise.')
      const others=related(ctx,'landOrigin')
      if(d.idufci&&others.some(c=>c.linkedId!==ctx.record.id&&fold(c.details.idufci)===fold(d.idufci)))
        errors.push('IDUFCI déjà déclaré sur un autre terrain de cette agence. Enquête requise.')
      if(others.some(({details:x})=>fold(x.cadastre)===fold(d.cadastre)&&fold(x.commune)===fold(d.commune)&&fold(x.seller)!==fold(d.seller)))
        errors.push('Cédants concurrents. L’enregistrement du brouillon suspend la vente des lots concernés.')
      const unverified=[]
      if(d.regime==='Inconnu')unverified.push('Régime foncier')
      if(d.title==='Non vérifié')unverified.push('Titre')
      if(d.occupation==='À vérifier'||!d.visit||d.visit>ctx.today)unverified.push('Occupation')
      return {errors,metrics:{
        'Pièce source':d.source,'Cédant déclaré':d.seller,'Commune':d.commune,'Village':d.village||'Non renseigné','Ancien toponyme':d.formerName||'Non renseigné',
        'Reconnaissance':ctx.stage==='approved'&&!errors.length?'Visa interne':'Sans visa interne',
        'Données non vérifiées':unverified.join(' · ')||'Aucune signalée par le déclarant',
        'Cadastre':d.cadastre,'Portée du titre':d.title==='Titre mère'?'Ne justifie aucun titre individuel':d.title}}
    }),
    definition(8,'landLimits','Limites, servitude et succession des détenteurs',project,[
      ...['Nord','Est','Sud','Ouest'].map((side,i)=>text('limit'+i,side+' · voisin ou « indéterminé »')),
      text('route','Tracé de la servitude',true),text('holder','Bénéficiaire du passage',true),
      text('former','Détenteur précédent'),date('ended','Fin de détention'),text('current','Détenteur suivant'),date('started','Début de détention')
    ],d=>{
      const errors=[]
      if(!!d.route!==!!d.holder)errors.push('Associez un tracé et un bénéficiaire à la servitude.')
      const gap=(Date.parse(d.started)-Date.parse(d.ended))/86400000
      if(gap>1||gap<0)errors.push('Rupture ou chevauchement de la chaîne de détention.')
      const sides=['Nord','Est','Sud','Ouest'].filter((side,i)=>fold(d['limit'+i])==='INDÉTERMINÉ')
      return {errors,metrics:{'Voisins indéterminés':sides.join(', ')||'Aucun déclaré','Écart entre les dates':gap+' j','Passage':d.route||'Non déclaré','Bénéficiaire déclaré':d.holder||'Non déclaré'}}
    }),
    definition(8,'landMeasure','Superficie, emprises et estimation',plot,[
      num('ha','Hectares à l’acte'),num('ares','Ares'),num('ca','Centiares'),
      decimal('measured','Mesure terrain (m²)'),decimal('threshold','Seuil de revue (%)'),
      decimal('publicArea','Emprise publique (m²)'),num('rate','Valeur au m² (FCFA)'),num('works','Améliorations du sol (FCFA)',true)
    ],(d,ctx)=>{
      const errors=[], act=d.ha*10000+d.ares*100+d.ca
      if([d.ha,d.ares,d.ca,d.measured,d.threshold,d.publicArea,d.rate,d.works??0].some(x=>x<0)||!act||!d.measured||d.ares>99||d.ca>99||d.publicArea>d.measured)
        return {errors:['Surface invalide. Vérifiez les unités, les valeurs positives et les emprises.'],metrics:{}}
      const diff=(d.measured-act)*100/act, available=d.measured-d.publicArea
      if(!Number.isSafeInteger(act)||!Number.isSafeInteger(Math.round(available*d.rate)))errors.push('Estimation trop élevée pour un calcul fiable.')
      if(Math.abs(diff)>d.threshold+1e-9)errors.push('Écart au-delà du seuil. Revue de la mesure requise.')
      return {errors,metrics:{'Mesure terrain':area(d.measured),'Acte':area(act),'Fiche du lot':area(ctx.record.area),'Écart terrain / acte':fmt(diff)+' %',
        'Surface estimée hors emprise':area(available),'Valeur du terrain hors emprise':money(available*d.rate),'Améliorations':money(d.works||0)}}
    }),
    definition(9,'urbanCheck','Approbation, SIGFU et ADU',plot,[
      date('created','Date du lotissement',true),text('approval','Référence de l’approbation'),text('perimeter','Périmètre approuvé'),
      text('block','Îlot présenté'),text('blocks','Îlots approuvés séparés par ;'),
      date('queryDate','Date de consultation SIGFU'),text('query','Requête SIGFU'),
      choice('result','Résultat SIGFU','Correspondance','Aucun résultat','Divergence'),
      text('adu','Référence ADU'),text('beneficiary','Bénéficiaire de l’ADU'),text('applicant','Déclarant'),text('lot','Numéro de lot sur l’ADU')
    ],(d,ctx)=>{
      const errors=[]
      if(!d.created||d.created>d.queryDate||d.queryDate>ctx.today)errors.push('Dates du lotissement et de consultation à revoir manuellement.')
      if(ctx.record.blockCode&&fold(d.block)!==fold(ctx.record.blockCode))errors.push('Îlot différent de la fiche du lot.')
      if(!names(d.blocks).includes(fold(d.block)))errors.push('Îlot absent du périmètre approuvé. L’enregistrement du brouillon bloque la diffusion du lot.')
      if(d.result!=='Correspondance')errors.push('La recherche SIGFU ne confirme pas la concordance.')
      if(fold(d.beneficiary)!==fold(d.applicant))errors.push('Le bénéficiaire ADU diffère du déclarant.')
      if(fold(d.lot)!==fold(ctx.record.number))errors.push('Numéro de lot divergent sur l’ADU.')
      return {errors,metrics:{
        'Périmètre approuvé':d.perimeter,'Requête SIGFU':d.query,'Consultation du':d.queryDate,
        'Copies référencées':'Approbation '+d.approval+' · ADU '+d.adu,
        'Constats':'Îlot '+d.block+' · lot ADU '+d.lot+' · SIGFU du '+d.queryDate+' · '+d.result,
        'Réserves':errors.join(' ')||'Aucune anomalie détectée sur les champs contrôlés',
        'Lot de référence':ctx.record.number,'SIGFU':d.result,'Contrôle documentaire':errors.length?'À revoir':'Concordances déclarées, sans certification du droit'}}
    }),
    definition(9,'urbanDeed','ACD, charges et mutation',plot,[
      text('deposit','Référence de dépôt'),choice('acd','État de l’ACD','Demande déposée','Complément rejeté','Acte présenté'),
      text('reference','Référence ACD',true),date('issued','Date de délivrance',true),text('holder','Titulaire',true),
      decimal('area','Surface de l’acte (m²)'),text('opinion','Avis sur la divergence',true),
      choice('charge','Charge inscrite','Aucune','Sûreté signalée','Mainlevée à vérifier','Mainlevée vérifiée'),
      text('proof','Référence de la preuve de mainlevée',true),num('releaseFor','N° du dossier de restriction à lever',true),choice('publication','Publicité','Non engagée','Dépôt','Accomplie'),
      text('newHolder','Nouveau titulaire',true),date('confirmed','Date de confirmation',true),text('evidence','Pièce de mutation',true)
    ],(d,ctx)=>{
      const errors=[]
      if(d.acd!=='Acte présenté'||!d.reference||!d.issued||!d.holder||d.issued>ctx.today)errors.push('ACD à vérifier. Le dépôt seul ne vaut pas délivrance.')
      if(!(d.area>0)||d.area!==ctx.record.area&&!d.opinion)errors.push('Surface divergente ou invalide. Avis requis.')
      if(d.charge!=='Aucune'&&(d.charge!=='Mainlevée vérifiée'||!d.proof))errors.push('Charge à lever avec preuve examinée.')
      if(d.releaseFor!=null){
        const source=ctx.state.caseFiles?.find(f=>f.id===d.releaseFor&&f.linkedId===ctx.record.id&&f.stage!=='archived'&&restriction(f))
        if(!source||source.id===ctx.id||d.charge!=='Mainlevée vérifiée'||!d.proof)errors.push('Rattachez une preuve de mainlevée à une restriction active de ce lot.')
      }
      if(d.publication==='Accomplie'&&(!d.newHolder||!d.confirmed||d.confirmed<d.issued||d.confirmed>ctx.today||!d.evidence))
        errors.push('Confirmation de mutation incomplète ou date incohérente.')
      return {errors,metrics:{'Mutation':d.publication==='Accomplie'&&d.newHolder&&d.confirmed&&d.evidence&&!errors.length?
        [d.newHolder,d.confirmed,d.evidence].join(' · '):'Aucun changement de titulaire confirmé','ACD':d.acd,'Titulaire déclaré':d.holder||'À vérifier','Date de délivrance':d.issued||'À vérifier','Charge':d.charge,'Publicité':d.publication,'Écart à la fiche':area(d.area-ctx.record.area)}}
    }),
    // EX183, EX189–193, EX200. Les déclarations ne valent pas décision foncière.
    definition(10,'ruralClaim','Droits revendiqués sur une parcelle',project,[
      text('parcel','Parcelle'),text('claimant','Revendiquant'),text('right','Droit revendiqué'),text('proof','Référence de la déclaration'),date('filed','Date de déclaration')
    ],(d,c)=>{
      const errors=ruralErrors(c)
      const claims=ruralRows(c,'ruralClaim')
      if(claims.some(x=>fold(x.proof)===fold(d.proof)))errors.push('Déclaration déjà enregistrée.')
      if(d.filed>c.today)errors.push('La déclaration doit déjà avoir été déposée.')
      const rows=claims.filter(x=>fold(x.parcel)===fold(d.parcel)).concat(d)
      return {errors,metrics:{'Déclarations sans arbitrage':rows.map(x=>x.claimant+' — '+x.right+' ('+x.proof+')').join(' ; ')}}
    }),
    definition(10,'ruralRequest','Ouverture d’une enquête foncière',project,[
      text('parcel','Parcelle'),text('request','Référence de demande'),date('filed','Dépôt de la demande'),
      text('neighbors','Riverains à convoquer, séparés par ;',true),date('plannedStart','Début prévu de publicité'),date('plannedEnd','Fin prévue de publicité')
    ],(d,c)=>{
      const errors=ruralErrors(c)
      if(d.neighbors&&(!names(d.neighbors).length||new Set(names(d.neighbors)).size!==names(d.neighbors).length))errors.push('Chaque riverain doit être nommé une seule fois.')
      if(d.filed>c.today||d.plannedStart<d.filed||d.plannedEnd<d.plannedStart)errors.push('Vérifiez la date de dépôt et le calendrier prévu.')
      if(ruralRows(c,'ruralRequest').some(x=>fold(x.request)===fold(d.request)))errors.push('Demande déjà ouverte.')
      return {errors,metrics:{'Demande':d.request,'Publicité prévue':d.plannedStart+' au '+d.plannedEnd}}
    }),
    definition(10,'ruralInquiry','Reconnaissance contradictoire et procès-verbal',project,[
      text('request','Référence de demande approuvée'),date('visit','Reconnaissance sur place'),
      text('actors','Intervenants (nom : qualité, séparés par ;)'),text('neighbors','Riverains (nom : présent, absent ou représenté, séparés par ;)'),
      text('report','Référence du procès-verbal'),num('version','Version'),choice('signed','Procès-verbal signé','Oui','Non'),
      date('start','Début réel de publicité',true),date('end','Fin réelle de publicité',true),
      text('result','Résultat après publicité',true)
    ],(d,c)=>{
      const errors=ruralErrors(c)
      const req=ruralRows(c,'ruralRequest').find(x=>fold(x.request)===fold(d.request))
      if(!req)errors.push('Ouvrez et faites approuver la demande avant toute enquête.')
      if(d.visit<req?.filed||d.visit>c.today)errors.push('La reconnaissance doit suivre la demande et avoir déjà eu lieu.')
      if(!attendance(d.actors))errors.push('Précisez la qualité de chaque intervenant sans doublon.')
      if(!attendance(d.neighbors,['PRÉSENT','ABSENT','REPRÉSENTÉ']))errors.push('Précisez la présence de chaque riverain sans doublon.')
      const present=new Set(names(d.neighbors).map(x=>fold(x.split(':')[0])))
      const missing=names(req?.neighbors).filter(name=>!present.has(name))
      if(missing.length)errors.push('Présence non renseignée pour '+missing.join(', ')+'.')
      if(!d.version||ruralRows(c,'ruralInquiry').some(x=>fold(x.request)===fold(d.request)&&x.version>=d.version))errors.push('Indiquez une nouvelle version du procès-verbal.')
      if(d.signed!=='Oui'&&(c.stage==='approved'||d.result))errors.push('Un procès-verbal non signé reste provisoire.')
      if(d.start&&(d.start<d.visit||d.start>c.today)||d.end&&(!d.start||d.end<d.start||d.end>c.today)||d.result&&!d.end)errors.push('Vérifiez la publicité réelle avant de consigner le résultat.')
      return {errors,metrics:{'Intervenants et qualités':d.actors,'Présence des riverains':d.neighbors,
        'Procès-verbal':d.report+' v'+d.version+(d.signed==='Oui'?' signé':' provisoire'),
        'Publicité':d.start?d.start+' au '+(d.end||'jour en cours'):req?'Prévue du '+req.plannedStart+' au '+req.plannedEnd:'Demande à identifier',
        'Résultat':d.result||'En attente'}}
    }),
    definition(10,'ruralPacket','Bordereau des pièces rurales',project,[
      text('request','Demande approuvée'),text('recipient','Interlocuteur rural')
    ],(d,c)=>{
      const errors=ruralErrors(c)
      const req=ruralRows(c,'ruralRequest').find(x=>fold(x.request)===fold(d.request))
      const pv=ruralRows(c,'ruralInquiry').filter(x=>fold(x.request)===fold(d.request)&&x.signed==='Oui').sort((a,b)=>b.version-a.version)[0]
      const claims=ruralRows(c,'ruralClaim').filter(x=>req&&fold(x.parcel)===fold(req.parcel))
      if(!req||!pv)errors.push('Demande et procès-verbal signé approuvés requis.')
      return {errors,metrics:{'Destinataire':d.recipient,'Parcelle':req?.parcel||'À préciser','Demande':d.request,
        'Dépôt de la demande':req?.filed||'Non identifié',
        'Procès-verbal signé':pv?pv.report+' v'+pv.version:'Manquant','Déclarations':claims.map(x=>x.proof).join(', ')||'Aucune',
        'Droits revendiqués sans arbitrage':claims.map(x=>x.claimant+' · '+x.right+' · '+x.filed).join(' ; ')||'Aucun signalé',
        'Reconnaissance':pv?.visit||'Non renseignée','Qualités':pv?.actors||'Non renseignées','Riverains':pv?.neighbors||'Non renseignés',
        'Publicité réelle':pv?.start?pv.start+' au '+(pv.end||'jour en cours'):'Non commencée',
        'Résultat':pv?.result||'En attente'}}
    }),
    definition(10,'ruralRights','Certificat rural et oppositions',project,[
      text('village','Territoire villageois'),choice('boundary','Limite','Reconnue','Incertaine'),
      choice('kind','Certificat foncier','Individuel','Collectif'),text('certificate','Référence du certificat'),
      text('group','Groupement demandeur',true),text('registrationRef','Référence de l’immatriculation achevée',true),
      text('members','Demandeurs séparés par ;'),date('membersDate','Liste arrêtée le'),text('holders','Titulaires séparés par ;'),
      text('operator','Exploitant effectif'),choice('objection','Opposition','Aucune','Ouverte','Accord partiel','Résolue'),
      choice('registration','Immatriculation','Non engagée','En cours','Achevée'),text('opinion','Référence de l’avis favorable à la cession',true)
    ],(d,ctx)=>{
      const errors=ruralErrors(ctx), members=new Set(names(d.members)),holders=new Set(names(d.holders))
      if(d.boundary==='Incertaine')errors.push('Limite du village à vérifier.')
      if(d.membersDate>ctx.today||!members.size||!holders.size||d.kind==='Individuel'&&(holders.size!==1||members.size!==1))errors.push('Vérifiez la liste datée et le type de certificat.')
      if(members.size!==names(d.members).length||holders.size!==names(d.holders).length)errors.push('Un même nom figure plusieurs fois dans une liste.')
      if(d.kind==='Collectif'&&members.size<2)errors.push('Précisez les membres du groupement collectif.')
      if(d.registration==='Achevée'&&(!d.registrationRef||fold(d.registrationRef)===fold(d.certificate)))errors.push('Une référence d’immatriculation distincte du certificat est requise.')
      const missing=[...members].filter(m=>!holders.has(m))
      if(missing.length||[...holders].some(h=>!members.has(h)))errors.push('Identités divergentes. Vérifiez les demandeurs et titulaires.')
      if(['Ouverte','Accord partiel'].includes(d.objection))errors.push('Opposition non entièrement réglée.')
      if(!d.opinion)errors.push('Cession suspendue en attente d’un avis compétent.')
      return {errors,metrics:{'Territoire':d.village+' · '+d.boundary,
        ['Demandeurs au '+d.membersDate]:(d.group?d.group+' · ':'')+d.members,
        'Titulaires déclarés':d.holders,'Certificat rural':d.kind,'Référence du certificat':d.certificate,'Membres absents du certificat':missing.join(', ')||'Aucun','Exploitant':d.operator,'Immatriculation distincte':d.registration+(d.registration==='Achevée'&&d.registrationRef?' · '+d.registrationRef:''),
        'Opposition':d.objection==='Accord partiel'?'Accord partiel · solde en litige':d.objection,
        'Cession':errors.length?'Suspendue':'Avis référencé · sans autorisation automatique'}}
    }),
    definition(10,'ruralUse','Exploitation agricole et accord d’usage',project,[
      text('operator','Exploitant effectif'),text('crop','Espèce cultivée'),decimal('area','Surface cultivée (m²)'),
      text('agreement','Référence du contrat agraire'),date('start','Début de l’usage'),date('end','Fin de l’usage'),
      decimal('share','Part de la récolte (%)'),num('rent','Loyer financier (FCFA)')
    ],(d,ctx)=>{
      const errors=ruralErrors(ctx)
      if(d.start>d.end)errors.push('Dates d’usage inversées.')
      if(d.share>100)errors.push('Part de récolte supérieure à 100 %.')
      if(!d.area||d.area>ctx.record.area)errors.push('Surface cultivée incompatible avec le terrain.')
      const rows=ruralRows(ctx,'ruralUse').filter(x=>x.start<=d.end&&x.end>=d.start)
      if(rows.some(x=>fold(x.agreement)===fold(d.agreement)&&fold(x.crop)===fold(d.crop)&&fold(x.operator)===fold(d.operator)))
        errors.push('Cette culture figure déjà au contrat sur cette période.')
      // Balayage des débuts et fins inclusives pour ne pas additionner deux saisons disjointes.
      const changes=new Map(),crops=new Map()
      for(const x of [...rows,d]){
        const begin=Date.parse(x.start),after=Date.parse(x.end)+86400000
        changes.set(begin,(changes.get(begin)||0)+x.area)
        changes.set(after,(changes.get(after)||0)-x.area)
        if(x.start<=d.start&&x.end>=d.start)crops.set(fold(x.crop),(crops.get(fold(x.crop))||0)+x.area)
      }
      let total=0,peak=0
      for(const day of [...changes.keys()].sort((a,b)=>a-b)){
        total+=changes.get(day)
        if(day>=Date.parse(d.start)&&day<=Date.parse(d.end))peak=Math.max(peak,total)
      }
      if(d.area<=ctx.record.area&&peak-ctx.record.area>1e-8)errors.push('Les cultures simultanées dépassent la surface du terrain.')
      return {errors,metrics:{'Période d’usage':d.start+' au '+d.end,'Surface maximale simultanée':area(peak),
        'Cultures au début de l’usage':[...crops].map(([crop,size])=>crop+' · '+area(size)).join(' ; '),
        'Culture':d.crop+' · '+area(d.area),'Part de récolte':fmt(d.share)+' %','Loyer financier':money(d.rent)}}
    }),
    definition(11,'lotSurvey','Contour individuel du lot',plot,[
      text('plan','Version du plan'),text('crs','Système projeté en mètres'),
      text('points','Bornes · A 0 0; B 20 0; C 20 25; D 0 25'),
      choice('source','Origine','Capture mobile','Relevé professionnel'),decimal('accuracy','Rayon de précision (m)'),
      text('visa','Référence du visa professionnel',true)
    ],(d,ctx)=>{
      const result=caseTools.find('landSurvey').evaluate(d,ctx)
      const program=ctx.state.developments.find(r=>r.id===ctx.record.developmentId)
      if(!program?.planVersion||program.planVersion!==d.plan)result.errors.push('Vérifiez la version du plan du lotissement avant visa.')
      if(d.source!=='Relevé professionnel')result.errors.push('La capture mobile reste indicative.')
      if(ctx.record.status==='Inactif')result.errors.push('Lot inactif.')
      if(result.metrics['Aire projetée']){
        result.metrics['Écart au lot']=result.metrics['Écart au lotissement']
        delete result.metrics['Écart au lotissement']
      }
      return result
    }),
    definition(11,'landSurvey','Bornage et contrôle du contour',project,[
      text('crs','Système projeté en mètres'),text('points','Bornes · A 0 0; B 20 0; C 20 25; D 0 25'),
      choice('source','Origine','Capture mobile','Relevé professionnel'),decimal('accuracy','Rayon de précision (m)'),
      text('visa','Référence du visa professionnel',true)
    ],(d,ctx)=>{
      const errors=[]
      if(!d.crs?.trim()||/4326|degrés/i.test(d.crs))errors.push('Un système projeté en mètres est requis.')
      if(!(d.accuracy>0))errors.push('Précision invalide.')
      if(!d.visa)errors.push('Relevé indicatif en attente du visa professionnel.')
      try{
        const {surface,lengths}=boundary(d.points)
        return {errors,metrics:{'Aire projetée':area(surface),'Écart au lotissement':area(surface-ctx.record.area),'Rayon de précision':fmt(d.accuracy)+' m','Côtés':lengths.join(' / ')}}
      }catch(err){return {errors:[...errors,err.message],metrics:{}}}
    }),
    definition(12,'landAgreement','Convention et budget d’aménagement',project,[
      text('agreement','Convention'),text('contributor','Apporteur foncier'),text('obligations','Obligations de l’apporteur'),
      text('builder','Aménageur'),text('tasks','Obligations de l’aménageur'),
      num('inKind','Apport foncier valorisé (FCFA)'),num('advance','Avance financière (FCFA)'),
      num('surveyor','Géomètre (FCFA)'),num('other','Autres études (FCFA)')
    ],d=>{
      const errors=[]
      if(fold(d.contributor)===fold(d.builder))errors.push('Distinguez les deux parties à la convention.')
      if([d.inKind,d.advance,d.surveyor,d.other].some(n=>n<0))errors.push('Montants négatifs interdits.')
      return {errors,metrics:{'Apporteur':d.contributor+' · '+d.obligations,'Aménageur':d.builder+' · '+d.tasks,'Apport en nature':money(d.inKind),'Avance':money(d.advance),'Géomètre':money(d.surveyor),
        'Budget des études':money(d.surveyor+d.other),'Études non couvertes par l’avance':money(Math.max(0,d.surveyor+d.other-d.advance))}}
    }),
    definition(12,'landBalance','Bilan des superficies du lotissement',project,[
      decimal('roads','Voirie (m²)'),decimal('equipment','Équipements collectifs (m²)'),decimal('green','Espaces verts (m²)'),
      decimal('planned','Nouveaux lots projetés (m²)'),num('rate','Estimation par m² vendable (FCFA)')
    ],(d,ctx)=>{
      const stock=lots(ctx),errors=[],allocated=stock.reduce((sum,l)=>sum+l.area,0)
      const market=stock.filter(l=>l.usageType==='Commercialisable').reduce((sum,l)=>sum+l.area,0)
      if(stock.some(l=>!l.usageType))errors.push('Précisez l’usage de chaque lot existant.')
      if(d.roads<(ctx.record.roadArea||0)||d.equipment<(ctx.record.facilityArea||0))errors.push('Réserves inférieures aux emprises déjà affectées.')
      const sale=market+d.planned, total=ctx.record.area
      const remainder=Math.round((total-allocated-d.planned-d.roads-d.equipment-d.green)*100)/100
      if([d.roads,d.equipment,d.green,d.planned,d.rate].some(n=>n<0)||!(total>0))return {errors:['Contrôlez les surfaces et le tarif.'],metrics:{}}
      if(![d.roads,d.equipment,d.green,d.planned].every(validArea))
        errors.push('Surfaces du bilan limitées au centième de m², comme les lots.')
      if(!Number.isSafeInteger(Math.round(d.planned*d.rate)))errors.push('Valeur des nouveaux lots supérieure au plafond de calcul.')
      if(remainder<0)errors.push('Dépassement de '+area(-remainder)+'. Les lots existants sont déjà comptés.')
      if(remainder>0)errors.push('Surface non affectée de '+area(remainder)+'.')
      return {errors,metrics:{'Découpage existant':area(allocated),'Hors commercialisation':area(d.roads+d.equipment+d.green+allocated-market),
        'Surface parcellaire projetée':area(sale),'Rendement':fmt(100*sale/total)+' %','Valeur des seuls nouveaux lots':money(d.planned*d.rate),'Solde':area(remainder)}}
    }),
    definition(12,'landPlan','Version du plan et réserves par tranche',project,[
      text('phase','Tranche'),text('version','Version du plan'),text('previous','Version remplacée',true),text('impacted','Lots impactés',true),
      text('opinion','Référence de l’avis technique'),choice('result','Avis','Favorable','Rejeté','Avec réserves'),
      text('reserves','Réserves non levées',true),choice('dispute','Tranche litigieuse','Non','Oui'),
      text('approval','Décision d’approbation'),text('approvedVersion','Version visée par la décision'),
      date('start','Début de validité interne'),date('end','Fin de validité interne',true)
    ],(d,ctx)=>{
      const errors=[]
      if(d.dispute==='Oui')errors.push('Tranche litigieuse. L’enregistrement du brouillon suspend la vente sur cette tranche.')
      if(d.result!=='Favorable'||d.reserves)errors.push('Avis défavorable ou réserves non levées.')
      if(d.previous&&(!d.impacted||fold(d.previous)===fold(d.version)))errors.push('Indiquez une nouvelle version et les lots impactés.')
      const filings=(ctx.state.caseFiles||[]).filter(c=>c.caseType==='landFiling'&&c.linkedId===ctx.record.id&&
        (c.stage==='approved'||c.approvedBy)&&fold(c.details.phase)===fold(d.phase))
      if(filings.some(c=>fold(c.details.version)===fold(d.version))&&
        !filings.some(({details:x})=>x.result==='Accepté'&&fold(x.version)===fold(d.version)&&fold(x.decision)===fold(d.approval)&&x.decisionDate<=d.start))
        errors.push('Aucune décision favorable concordante pour cette version déposée.')
      if(fold(d.version)!==fold(d.approvedVersion))errors.push('L’approbation ne vise pas cette version.')
      if(d.end&&d.end<d.start)errors.push('Fin antérieure au début de validité.')
      if(related(ctx,'landPlan').some(c=>c.stage==='approved'&&c.linkedId===ctx.record.id&&fold(c.details.phase)===fold(d.phase)
        &&(!c.details.end||c.details.end>=d.start)&&(!d.end||d.end>=c.details.start)))
        errors.push('Un plan visé couvre déjà cette tranche sur la période.')
      return {errors,metrics:{'Tranche':d.phase,'Version présentée':d.version,'Réserves restantes':d.reserves||'Aucune déclarée','Lots impactés':d.impacted||'Non renseignés'}}
    }),
    definition(13,'lotSeries','Aperçu d’une série de lots et état du stock',project,[
      text('prefix','Préfixe de l’îlot'),num('first','Premier numéro'),num('count','Nombre de lots à simuler (1 à 100)'),
      text('skip','Codes complets réservés séparés par ;',true),decimal('size','Surface par lot (m²)'),num('price','Prix par lot (FCFA)')
    ],(d,ctx)=>{
      const errors=[], stock=lots(ctx),used=stock.reduce((sum,l)=>sum+l.area,0)
      // Le stock actif détermine les surfaces. Les numéros retirés ou déjà
      // attribués aux enfants d’une division visée restent indisponibles.
      const all=(ctx.state.lots||[]).filter(l=>l.developmentId===ctx.record.id)
      const blocked=new Set(names(d.skip))
      const reserve=(lot,number)=>{
        blocked.add(fold(number))
        if(lot.blockCode)blocked.add(fold(lot.blockCode)+'-'+fold(number))
      }
      const byId=new Map(all.map(l=>[l.id,l]))
      for(const lot of all)reserve(lot,lot.number)
      for(const row of related(ctx,'lotReferences')){
        const parent=byId.get(row.linkedId)
        if(!parent||row.stage!=='approved'||row.execution||row.details.change!=='Projet de division')continue
        for(const pair of names(row.details.children))reserve(parent,pair.split(':')[0])
      }
      if(!Number.isSafeInteger(d.first)||d.first<0||d.first>999999||!Number.isInteger(d.count)||d.count<1||d.count>100||!(d.size>0)||!validArea(d.size)||d.price<0)
        return {errors:['Vérifiez le numéro initial, la quantité, la surface et le prix.'],metrics:{}}
      const codes=[]
      for(let n=d.first;codes.length<d.count;n++){
        const code=fold(d.prefix)+'-'+n
        if(!blocked.has(code))codes.push(code)
      }
      const balance=ctx.record.area-used-(ctx.record.roadArea||0)-(ctx.record.facilityArea||0)-d.size*d.count
      if(balance< -1e-6)errors.push('Surface insuffisante pour cette série.')
      if(!Number.isSafeInteger(d.count*d.price))errors.push('Montant de série trop élevé.')
      const block=stock.filter(l=>fold(l.blockCode)===fold(d.prefix))
      const metrics={'Codes simulés sans création':codes.join(', '),'Surface projetée':area(d.count*d.size),
        'Valeur projetée':money(d.count*d.price),'Surface restante':area(balance),'Stock de l’îlot':String(block.length)}
      for(const status of ['Disponible','Réservé','Vendu'])metrics[status]=String(block.filter(l=>l.status===status).length)
      return {errors,metrics}
    }),
    definition(13,'lotEligibility','Affectation, façade et prix du lot',plot,[
      text('block','Îlot'),text('former','Ancien numéro',true),choice('frontage','Façade','Simple','Double'),
      decimal('width','Largeur utile (m)'),decimal('minimum','Minimum requis (m)'),
      choice('use','Usage admis','Résidentiel','Commercial','Mixte'),choice('requested','Usage demandé','Résidentiel','Commercial'),
      choice('technical','État technique','Prêt','Bloqué'),choice('allocation','Destination','Offre publique','Compensation','Partenaire'),
      text('partner','Attributaire',true),date('start','Début d’affectation'),date('end','Fin d’affectation',true),
      num('rate','Tarif de base au m² (FCFA)'),num('cornerRate','Tarif double façade au m² (FCFA)',true),
      date('rateFrom','Grille applicable à partir du',true),date('rateTo','Fin de validité du tarif',true)
    ],(d,ctx)=>{
      const errors=[], lot=ctx.record
      if(lot.blockCode&&fold(lot.blockCode)!==fold(d.block))errors.push('Îlot différent du lot enregistré.')
      if(lot.freeze||['Équipement collectif','Espace vert','Hors marché'].includes(lot.usageType))errors.push('Lot gelé ou hors marché.')
      if(d.allocation==='Offre publique'&&lot.usageType!=='Commercialisable')errors.push('Affectation incompatible avec une offre publique.')
      if(!(d.width>0)||d.minimum<0||d.width<d.minimum)errors.push('Largeur de façade insuffisante ou invalide.')
      if(d.use!=='Mixte'&&d.use!==d.requested)errors.push('Usage non admis.')
      if(d.technical==='Bloqué')errors.push('Blocage technique indépendant du statut commercial.')
      if(d.allocation!=='Offre publique'&&!d.partner)errors.push('Attributaire requis pour ce lot réservé.')
      // Les périodes de deux affectations se comparent séparément ci-dessous.
      // Les autres engagements empêchent aussi l’affectation d’un lot encore libre en stock.
      const engagements=(ctx.state.caseFiles||[]).filter(c=>c.caseType!=='lotEligibility')
      if(globalThis.logisOptionLock)errors.push(...globalThis.logisOptionLock({...lot,clientId:null},engagements,ctx.today))
      else if(related(ctx,'lotReferences').some(c=>c.linkedId===lot.id&&c.stage==='approved'&&
        c.details.change==='Projet de division'&&!c.execution))
        errors.push('Division déjà visée. Réexaminez le projet avant toute nouvelle affectation du parent.')
      if(lot.status!=='Disponible')errors.push('Lot déjà engagé. Le prix convenu est conservé.')
      if(d.end&&d.start>d.end)errors.push('Dates d’affectation inversées.')
      if(related(ctx,'lotEligibility').some(c=>c.linkedId===lot.id&&c.stage==='approved'&&
        (!c.details.end||c.details.end>=d.start)&&(!d.end||d.end>=c.details.start)))
        errors.push('Une affectation existe déjà sur cette période.')
      const rateFrom=d.rateFrom||d.start
      if(rateFrom>d.start||d.rateTo&&d.rateTo<d.start)errors.push('La grille ne couvre pas le début de l’affectation.')
      const rate=d.frontage==='Double'&&d.cornerRate!==undefined?d.cornerRate:d.rate
      if(!(rate>0))errors.push('Tarif positif requis.')
      if(!Number.isSafeInteger(Math.round(rate*lot.area)))errors.push('Prix supérieur au plafond de calcul.')
      return {errors,metrics:{'État commercial':lot.status,'Offre publique envisageable':!errors.length&&d.allocation==='Offre publique'?'Oui':'Non',
        'Validité de la grille':rateFrom+' → '+(d.rateTo||'sans échéance'),'Tarif retenu au m²':money(rate),'Prix estimé':money(rate*lot.area),'Prix de la fiche inchangé':money(lot.price)}}
    }),
    definition(13,'lotRework','Contrôle de division ou de regroupement',plot,[
      choice('action','Opération','Division','Regroupement'),text('others','Autres numéros du même îlot séparés par ;',true),
      text('output','Surfaces finales en m² séparées par ;'),choice('promise','Promesse active','Non','Oui')
    ],(d,ctx)=>{
      const errors=[], lot=ctx.record
      const stock=(ctx.state.lots||[]).filter(l=>l.developmentId===lot.developmentId)
      const numbers=names(d.others), source=[lot]
      for(const number of numbers){
        const row=stock.find(l=>fold(l.number)===number&&fold(l.blockCode)===fold(lot.blockCode))
        if(!row||source.some(l=>l.id===row.id))errors.push('Lot absent du lotissement ou répété · '+number)
        else source.push(row)
      }
      if(d.promise==='Oui'||source.some(l=>l.status!=='Disponible'||l.freeze||reworkBlocked(l,ctx.state.caseFiles||[],ctx.today)))errors.push('Opération interdite sur un lot engagé.')
      const values=names(d.output).map(s=>/^\d+(?:[.,]\d{1,2})?$/.test(s)?Number(s.replace(',','.')):NaN)
      if(values.some(n=>!(n>0)))return {errors:[...errors,'Surface de sortie invalide.'],metrics:{}}
      if(d.action==='Division'?(numbers.length||values.length<2):(!numbers.length||values.length!==1))errors.push('Nombre de lots incompatible avec cette opération.')
      const before=source.reduce((sum,l)=>sum+l.area,0),after=values.reduce((s,v)=>s+v,0)
      if(Math.abs(before-after)>1e-6)errors.push('Les superficies ne concordent pas.')
      return {errors,metrics:{'Lots sources':source.map(l=>l.number).join(', '),'Avant':area(before),'Après':area(after),'Écart':area(after-before)}}
    }),
    definition(9,'urbanDeposit','Dépôt urbain et retour de l’état foncier',plot,[
      text('deposit','Numéro de dépôt'),date('filed','Déposé le'),
      text('villageTitle','Intitulé original de l’attestation villageoise',true),
      choice('supplement','Complément administratif','Non demandé','Rejeté','Déposé','Accepté'),
      text('reason','Motif du rejet',true),date('requested','Demande d’état foncier'),
      date('expected','Date attendue de retour'),date('received','Réponse reçue le',true),text('response','Référence du retour',true)
    ],(d,ctx)=>{
      const errors=[]
      if(related(ctx,'urbanDeposit').some(c=>['approved','review'].includes(c.stage)&&fold(c.details.deposit)===fold(d.deposit)))
        errors.push('Numéro de dépôt déjà inscrit au registre.')
      if(d.filed>ctx.today||d.requested>ctx.today||d.expected<d.requested)errors.push('Vérifiez les dates de dépôt, demande et retour attendu.')
      if(d.supplement==='Rejeté')errors.push('Demande rouverte. Corrigez la pièce rejetée avant de soumettre à nouveau.')
      if(d.received){
        if(d.received<d.requested||d.received>ctx.today||!d.response)errors.push('Le retour doit être daté et référencé.')
      }else{
        if(d.response)errors.push('Date de réponse manquante.')
        if(ctx.nextDate!==d.expected)errors.push('Reportez la date attendue dans « Prochaine échéance » pour suivre cette tâche.')
        errors.push('État foncier en attente. Conservez ce dossier en préparation.')
      }
      return {errors,metrics:{'Dépôt':d.deposit,'Attestation originale':d.villageTitle||'Non fournie',
        'Demande':d.supplement==='Rejeté'?'Rouverte · '+(d.reason||'Motif à préciser'):d.supplement,
        'Suivi':d.received?'Retour du '+d.received:(ctx.today>=d.expected?'Relancer dès le ':'Retour attendu le ')+d.expected}}
    }),
    // Le visa prépare une mise à jour interne. La vente et les titres restent inchangés.
    definition(9,'landTransfer','Inscription interne du nouveau titulaire après vente',plot,[
      num('signatories','N° du contrôle visé des signataires de la mutation'),
      num('deed','N° du contrôle visé ACD, charges et mutation'),
      num('sale','N° du contrôle visé de clôture de vente')
    ],(d,ctx)=>{
      const lot=ctx.record,errors=[]
      const project=ctx.state.developments?.find(p=>p.id===lot.developmentId)
      if(!project||project.regime!=='Urbain')errors.push('Ce contrôle exige un lotissement urbain identifié.')
      if(lot.status!=='Vendu'||!lot.clientId||!lot.reference)errors.push('La vente doit être enregistrée avec un acquéreur et une référence.')
      if(lot.freeze)errors.push('Lot gelé. Le changement de titulaire est suspendu.')
      if(lot.holderId||lot.holderSince||lot.transferFileId)errors.push('Titulaire déjà inscrit sur cette vente.')
      if(related(ctx,'landTransfer').some(c=>c.linkedId===lot.id&&c.stage==='approved'))errors.push('Une mutation a déjà été visée sur cette vente.')
      const source=(id,type,label)=>{
        const file=(ctx.state.caseFiles||[]).find(c=>c.id===id&&c.caseType===type&&c.linkedId===lot.id)
        if(file?.stage!=='approved'||!file.approvedBy||file.preparedBy===file.approvedBy||
           file.author===file.approvedBy||!file.evidence?.trim()||!file.details){
          errors.push(label+' · dossier visé avec justificatif requis pour ce lot.')
          return
        }
        // Relire le contrôle avec les données courantes, y compris les incidents ouverts après son visa.
        const def=globalThis.caseTools.find(type)
        try{
          const review=globalThis.caseTools.review(def,file.details,{...ctx,id:file.id,stage:'approved'})
          for(const message of review.errors)errors.push(label+' · '+message)
          if(review.errors.length)return
          return file.details
        }catch(err){
          errors.push(label+' · '+err.message)
        }
      }
      const parties=source(d.signatories,'urbanMutation','Signataires')
      const title=source(d.deed,'urbanDeed','ACD')
      const sale=source(d.sale,'deedClosing','Vente')
      if(!parties||!title||!sale||!project)return {errors,metrics:{}}
      const contact=id=>ctx.state.contacts?.find(x=>x.id===id&&!x.anonymizedAt)
      const seller=contact(project.ownerId),buyer=contact(lot.clientId)
      if(!seller||!names(parties.sellers).some(x=>Number(x)===seller.id)||fold(title.holder)!==fold(seller.name))
        errors.push('Le titulaire de l’ACD doit correspondre au propriétaire cédant du lotissement.')
      const buyers=names(parties.buyers)
      if(!buyer||buyers.length!==1||Number(buyers[0])!==buyer.id||sale.buyer!==buyer.id||
         fold(title.newHolder)!==fold(buyer.name))
        errors.push('Le nouveau titulaire doit correspondre à l’acquéreur unique de la vente et des signataires.')
      if(sale.close!=='Oui'||!sale.act||sale.pending||!sale.transfer)
        errors.push('Clôture de vente, acte signé et formalités terminées requis.')
      if(title.publication!=='Accomplie'||!title.confirmed||!title.evidence||fold(title.evidence)!==fold(sale.transfer))
        errors.push('La publicité accomplie et la même preuve de mutation sont requises sur les deux contrôles.')
      if(title.issued>sale.signature||sale.signature>title.confirmed||title.confirmed>ctx.today)
        errors.push('Ordre attendu des dates · délivrance de l’ACD, signature puis confirmation de la mutation.')
      return {errors,metrics:{
        'Cédant':seller?.name,'Nouveau titulaire proposé':buyer?.name,'Acte signé':sale.act,
        'Signature':sale.signature,'Date d’effet confirmée':title.confirmed,'Justificatif de mutation':title.evidence,
        'Portée':'Registre interne uniquement. Aucun acte juridique émis.'
      }}
    }),
    definition(9,'urbanMutation','Signataires de la mutation',plot,[
      text('sellers','N° des contacts cédants validés séparés par ;'),
      text('buyers','N° des contacts acquéreurs validés séparés par ;'),
      text('proof','Référence du contrôle des pouvoirs')
    ],(d,ctx)=>{
      const errors=[], seen=new Set()
      const parties=s=>names(s).map(key=>{
        const person=/^\d+$/.test(key)&&ctx.state.contacts?.find(c=>c.id===Number(key)&&!c.anonymizedAt)
        if(!person){errors.push('Signataire introuvable · '+key);return 'À contrôler'}
        if(seen.has(person.id))errors.push('Signataire en double · '+person.name)
        seen.add(person.id)
        return person.name+' (#'+person.id+')'
      }).join(', ')
      const sellers=parties(d.sellers), buyers=parties(d.buyers)
      if(!buyers||!sellers)errors.push('Renseignez cédants et acquéreurs.')
      if(ctx.record.clientId&&!names(d.buyers).some(n=>Number(n)===ctx.record.clientId))
        errors.push('Le client du lot ne figure pas parmi les acquéreurs.')
      return {errors,metrics:{'Cédants':sellers,'Acquéreurs':buyers,'Pouvoirs vérifiés selon':d.proof}}
    }),
    definition(12,'landTitles','Origine des emprises du lotissement',project,[
      text('sources','Titre et emprise (m²) · TF001:3500; TF002:6500')
    ],(d,ctx)=>{
      const errors=[], titles=new Set(), origins=[]
      let total=0
      for(const entry of d.sources.split(';')){
        const match=entry.trim().match(/^([^:]+):\s*(\d+(?:[.,]\d{1,2})?)$/)
        if(!match||!fold(match[1])){errors.push('Titre ou surface illisible · '+entry);continue}
        const key=fold(match[1]), cents=Math.round(Number(match[2].replace(',','.'))*100)
        if(titles.has(key)||!(cents>0)||!Number.isSafeInteger(total+cents)){errors.push('Titre répété ou surface incorrecte · '+key);continue}
        titles.add(key)
        origins.push(match[1].trim()+' · '+area(cents/100))
        total+=cents
      }
      if(total!==Math.round(ctx.record.area*100))errors.push('La somme des emprises ne correspond pas au lotissement.')
      return {errors,metrics:{'Origines':origins.join(' / '),'Emprise totale':area(total/100),'Écart à la fiche':area(total/100-ctx.record.area)}}
    }),
    definition(12,'landFiling','Dépôt et conservation des décisions sur plan',project,[
      text('phase','Tranche'),text('version','Version déposée'),text('reference','Référence du dépôt'),
      date('filed','Date de dépôt'),choice('result','Décision constatée','Déposé','Rejeté','Accepté'),
      date('decisionDate','Date de décision',true),text('decision','Pièce de décision',true),text('reason','Motif du rejet',true)
    ],(d,ctx)=>{
      const errors=[]
      if(d.filed>ctx.today)errors.push('Date de dépôt future.')
      const versions=(ctx.state.caseFiles||[]).filter(c=>c.id!==ctx.id&&c.caseType==='landFiling'&&c.linkedId===ctx.record.id&&
        (c.stage==='approved'||c.approvedBy)&&fold(c.details.phase)===fold(d.phase)&&fold(c.details.version)===fold(d.version))
      if(versions.some(c=>fold(c.details.reference)!==fold(d.reference)||c.details.filed!==d.filed||c.details.result!=='Déposé'||d.result==='Déposé'))
        errors.push('Version déjà enregistrée. Conservez le dépôt initial pour la décision ou indiquez une nouvelle version.')
      if(d.result!=='Rejeté'&&d.reason)errors.push('Un motif de rejet nécessite une décision de rejet.')
      if(d.result==='Déposé'&&(d.decisionDate||d.decision))errors.push('Sélectionnez la décision reçue.')
      if(d.result!=='Déposé'&&(!d.decision||!d.decisionDate||d.decisionDate<d.filed||d.decisionDate>ctx.today))
        errors.push('Décision datée et référencée requise après dépôt.')
      if(d.result==='Rejeté'&&!d.reason)errors.push('Précisez le motif du rejet.')
      return {errors,metrics:{'Version déposée':d.phase+' · '+d.version,'Dépôt':d.reference+' · '+d.filed,'Décision':d.result,'Motif de rejet':d.result==='Rejeté'?d.reason||'À préciser':'Sans objet'}}
    }),
    definition(12,'landHandover','Procès-verbal de fin de tranche',project,[
      text('phase','Tranche'),text('reference','Numéro du procès-verbal'),date('date','Constat du'),
      text('participants','Participants au constat'),text('pending','Réserves non levées séparées par ;',true),
      text('assigneeName','Responsable de la levée',true),date('deadline','Échéance de levée',true)
    ],(d,ctx)=>{
      const errors=[], pending=(d.pending||'').split(';').map(s=>s.trim()).filter(Boolean)
      if(d.date>ctx.today)errors.push('Le constat doit être réalisé.')
      if(pending.length&&(!d.assigneeName||!d.deadline||d.deadline<d.date))errors.push('Précisez un responsable et une échéance pour les réserves.')
      return {errors,metrics:{'PV':d.reference+' · '+d.phase+' · '+d.date,'Présents':d.participants,
        'Annexe des réserves':pending.map((s,i)=>(i+1)+'. '+s).join(' / ')||'Aucune déclarée',
        'Suivi':pending.length?[d.assigneeName,d.deadline].filter(Boolean).join(' · '):'Sans réserve déclarée'}}
    }),
    definition(13,'lotReferences','Renumérotation et projet de division',plot,[
      text('former','Ancienne référence'),choice('frontage','Type de façade','Simple façade','Double façade'),
      choice('change','Opération','Renumérotation','Projet de division'),
      text('children','Numéros et surfaces des enfants · 12 bis:200; 12 ter:300',true),
      choice('commitment','Engagement en cours','Non','Oui')
    ],(d,ctx)=>{
      const errors=[], lot=ctx.record, children=new Set()
      const stock=(ctx.state.lots||[]).filter(l=>l.developmentId===lot.developmentId&&fold(l.blockCode)===fold(lot.blockCode))
      if(related(ctx,'lotReferences').some(c=>c.stage==='approved'&&fold(c.details.former)===fold(d.former)&&
        stock.some(l=>l.id===c.linkedId&&l.id!==lot.id)))errors.push('Ancienne référence déjà associée dans cet îlot.')
      if(lot.freeze||lot.status!=='Disponible'||d.commitment==='Oui')errors.push('Lot engagé ou gelé. Remaniement suspendu.')
      if(d.change==='Projet de division'){
        if(!lot.usageType||lot.usageType==='Compensation')errors.push('Vérifiez l’affectation du parent. Une compensation ne peut être divisée ici.')
        const files=(ctx.state.caseFiles||[]).filter(c=>c.id!==ctx.id)
        if(files.some(c=>c.caseType==='saleAllocation'&&['review','approved'].includes(c.stage)&&
          (Number(c.linkedId)===lot.id||String(c.details?.split||'').split(/[,;\n]/).some(x=>Number(x.split(':')[0])===lot.id))))
          errors.push('Des règlements sont affectés au parent. Réexaminez et clôturez la ventilation avant toute division. Aucun transfert automatique.')
        if(reworkBlocked(lot,files,ctx.today))
          errors.push('Une option, une promesse ou un blocage actif interdit la division.')
        const reserved=new Set()
        for(const c of related(ctx,'lotReferences')){
          if(c.stage!=='approved'||c.execution||c.details.change!=='Projet de division'||
            !stock.some(l=>l.id===c.linkedId&&l.id!==lot.id))continue
          for(const child of (c.details.children||'').split(';'))reserved.add(fold(child.split(':')[0]))
        }
        let sum=0
        for(const entry of (d.children||'').split(';')){
          const match=entry.trim().match(/^([^:]+):\s*(\d+(?:[.,]\d{1,2})?)$/)
          const code=fold(match?.[1]),size=match&&Number(match[2].replace(',','.'))
          if(!code||!(size>0)||!Number.isSafeInteger(Math.round(size*100))||children.has(code)||stock.some(l=>fold(l.number)===code)){
            errors.push('Numéro indisponible ou surface incorrecte · '+entry)
            continue
          }
          if(reserved.has(code))errors.push('Numéro enfant déjà réservé par une autre division visée dans cet îlot · '+code)
          children.add(code)
          sum+=Math.round(size*100)
        }
        if(children.size<2||sum!==Math.round(lot.area*100))errors.push('Au moins deux enfants couvrant exactement le parent sont requis.')
      }else if(d.children||fold(d.former)===fold(lot.number))errors.push('Renseignez une ancienne référence distincte sans enfants.')
      return {errors,metrics:{'Ancienne référence':d.former,'Lot actuel':[lot.blockCode,lot.number].filter(Boolean).join(' / '),
        'Façade':d.frontage,'Enfants simulés':[...children].join(', ')||'Aucun','Parent simulé':!errors.length&&children.size?'Inactif après division · stock réel inchangé':'Inchangé'}}
    }),
    definition(23,'landDispute','Périmètre contesté et occupation',project,[
      text('plan','Référence du plan'),num('survey','N° du contrôle de bornage visé',true),text('ids','Identifiants des lots recoupés séparés par ;'),
      text('from','Borne de départ'),text('to','Borne d’arrivée'),choice('occupation','Occupation','Sans objet','Résolue','Non résolue'),
      date('visit','Visite contradictoire proposée le',true)
    ],(d,ctx)=>{
      const errors=[], stock=(ctx.state.lots||[]).filter(l=>l.developmentId===ctx.record.id), ids=names(d.ids), affected=[]
      const seen=new Set()
      for(const id of ids){
        const lot=/^\d+$/.test(id)&&stock.find(l=>l.id===Number(id))
        if(!lot||seen.has(lot.id)){errors.push('Lot hors périmètre, inconnu ou répété · '+id);continue}
        seen.add(lot.id)
      }
      const targets=globalThis.logisLand?.affectedLots?.(stock,ids)||stock.filter(l=>seen.has(l.id))
      if(ids.length&&!targets.length)errors.push('Aucun descendant actif dans ce périmètre.')
      for(const lot of targets){
        const label=[lot.blockCode,lot.number].filter(Boolean).join(' / ')
        affected.push(label)
        if(!lot.freeze)errors.push('Gel à poser sur la fiche du lot '+label+' avant le visa.')
        if(lot.status!=='Disponible')errors.push('Engagement antérieur à examiner sur '+label+'.')
      }
      if(!ids.length)errors.push('Précisez les lots recoupés.')
      if(fold(d.from)===fold(d.to))errors.push('Deux bornes distinctes sont requises.')
      if(d.survey!=null){
        const survey=related(ctx,'landSurvey').find(c=>c.id===d.survey&&c.linkedId===ctx.record.id&&c.stage==='approved')
        if(!survey)errors.push('Bornage visé introuvable pour ce lotissement.')
        else{
          const markers=names(survey.details.points).map(row=>row.split(' ')[0])
          const a=markers.indexOf(fold(d.from)),b=markers.indexOf(fold(d.to))
          if(a<0||b<0||![1,markers.length-1].includes(Math.abs(a-b)))
            errors.push('Ces bornes ne forment pas un côté du relevé visé.')
        }
      }
      if(d.occupation==='Non résolue'&&(!d.visit||d.visit<ctx.today))errors.push('Planifiez une visite contradictoire à compter du '+ctx.today+'.')
      return {errors,metrics:{'Limite contestée':d.plan+' · '+d.from+' → '+d.to,'Lots déclarés':affected.join(', '),
        'Suivi occupation':d.occupation==='Non résolue'?'Visite contradictoire · '+(d.visit||'à proposer dès le '+ctx.today):d.occupation}}
    })
  )
  // Un dossier par rattachement ou réponse. La décision interne ne produit aucun titre.
  const parcelKey=d=>JSON.stringify([d.district,d.section,d.parcel].map(fold))
  function lineage(record,state){
    const graph=new Map()
    const connect=(child,parent)=>{
      if(!graph.has(child))graph.set(child,new Set())
      graph.get(child).add(parent)
    }
    for(const l of state.lots||[])if(l.parentLotId)connect(l.id,l.parentLotId)
    for(const f of state.caseFiles||[])if(f.caseType==='cadParent'&&f.stage==='approved')
      connect(f.linkedId,f.details.parent)
    const waiting=[record.id],seen=new Set()
    while(waiting.length){
      for(const parent of graph.get(waiting.pop())||[])if(!seen.has(parent)){
        seen.add(parent)
        waiting.push(parent)
      }
    }
    return [...seen]
  }
  function claims(lot,files){
    const links=files.filter(f=>f.caseType==='cadLink'&&f.stage!=='archived'&&f.details?.district&&f.details.section&&f.details.parcel)
    const keys=new Set(links.filter(f=>f.linkedId===lot.id).map(f=>parcelKey(f.details)))
    const ids=new Map()
    for(const f of links){
      const key=parcelKey(f.details)
      if(!keys.has(key))continue
      if(!ids.has(key))ids.set(key,new Set())
      if(f.details.idufci)ids.get(key).add(fold(f.details.idufci))
    }
    if(keys.size===1&&lot.idufci)ids.get([...keys][0])?.add(fold(lot.idufci))
    return [...ids.values()].some(s=>s.size>1)
  }
  function due(c,date){
    return ['cadQuery','cadRights'].includes(c.caseType)&&c.stage!=='archived'&&c.nextDate&&c.nextDate<=date
  }
  function restriction(file){
    return file.caseType==='cadRights'&&file.details?.restriction||
      file.caseType==='urbanDeed'&&['Sûreté signalée','Mainlevée à vérifier'].includes(file.details?.charge)&&file.details.charge
  }
  function release(file,files){
    return files.find(c=>c.caseType==='urbanDeed'&&c.stage==='approved'&&c.linkedId===file.linkedId&&
      c.details?.releaseFor===file.id&&c.details.charge==='Mainlevée vérifiée'&&c.details.proof&&c.approvedBy)
  }
  function ruralHold(project,files){
    if(project?.regime!=='Rural')return false
    const rows=files.filter(c=>c.caseType==='ruralRights'&&c.linkedId===project.id&&['review','approved'].includes(c.stage))
    return !rows.length||rows.some(c=>c.stage!=='approved'||!c.details?.opinion||!['Aucune','Résolue'].includes(c.details.objection))
  }
  function dependencies(rows,date){
    const expired=new Set(rows.filter(c=>due(c,date)).map(c=>c.linkedId))
    return new Set(rows.filter(c=>['approved','review'].includes(c.stage)&&
      ['cadCandidate','salesListing','salesOffer','salesOption','deedClosing','urbanCheck','landTransfer'].includes(c.caseType)&&
      [c.linkedId,...String(c.details?.others||'').split(/[,;\n]/).map(Number)].some(id=>expired.has(id))).map(c=>c.id))
  }
  function holds(lot,files=[],date){
    const issues=[]
    if(claims(lot,files||[]))issues.push('IDUFCI concurrents sur une même parcelle. Vérification juridique requise.')
    for(const c of files||[]){
      if(c.stage==='archived')continue
      if(c.linkedId!==lot.id)continue
      if(c.caseType==='urbanCheck'&&c.details?.result&&c.details.result!=='Correspondance')
        issues.push('Recherche SIGFU non concordante · #'+c.id)
      if(c.caseType==='urbanDeed'&&(restriction(c)||c.details?.charge==='Mainlevée vérifiée'&&c.stage!=='approved'))
        issues.push('Charge foncière à examiner · #'+c.id)
      if(due(c,date))issues.push('Contrôle cadastral à renouveler · #'+c.id)
      if(c.caseType==='cadRights'&&c.details?.restriction)
        issues.push('Restriction à examiner par le juriste · #'+c.id)
      if(c.caseType==='cadRights'&&(c.details?.response!=='État individuel'||
        !c.details?.individual||fold(c.details.answer)!==fold(c.details.individual)||c.stage!=='approved'))
        issues.push('Vérification des droits individuels ouverte · #'+c.id)
    }
    return issues
  }
  function query(d){
    return [['Localité',d.city],['Lotissement',d.project],['Tranche',d.phase],['Îlot',d.block],['Lot',d.lot],
      ['Ressort',d.district],['Section',d.section],['Parcelle',d.parcel]]
      .filter(([,v])=>v).map(([k,v])=>k+' · '+v).join('\n')
  }
  function checkScope(d,errors){
    if((d.section||d.parcel)&&!(d.district&&d.section&&d.parcel))errors.push('Ressort, section et parcelle sont indissociables.')
  }
  const fieldsBlock=[choice('blockMode','Îlot sur le plan','Numéroté','Sans îlot selon le plan','Inconnu'),text('block','Code îlot',true)]
  function blockCheck(d,errors){
    if(d.blockMode==='Inconnu'||(d.blockMode==='Numéroté')!==!!d.block)
      errors.push('Indiquez le code de l’îlot ou confirmez son absence sur le plan sans saisir de code.')
  }
  function aliasMatches(search,d){
    const n=fold(search)
    if(!/^\d+$/.test(n))return false
    const former=fold(d?.former).match(/^(\d+)(?:\s*BIS|\s*TER)?$/)
    return !!former&&former[1].replace(/^0+(?=\d)/,'')===n.replace(/^0+(?=\d)/,'')
  }
  globalThis.logisCadastre=Object.freeze({lineage,holds,due,query,claims,aliasMatches,release,restriction,ruralHold,dependencies})
  globalThis.logisCases.push(
    definition(8,'cadLink','Cadastre · rattacher une parcelle au lot',plot,[
      text('district','Ressort'),text('section','Section'),text('parcel','Parcelle'),
      text('idufci','IDUFCI revendiqué',true),text('plan','Version du plan'),...fieldsBlock,
      text('mother','Titre mère',true),text('individual','Titre individuel',true),
      text('reason','Justification du lien')
    ],(d,ctx)=>{
      const errors=[],lot=ctx.record
      blockCheck(d,errors)
      if(lot.blockCode&&fold(lot.blockCode)!==fold(d.block))errors.push('Îlot différent de la fiche du lot.')
      if(d.mother&&fold(d.mother)===fold(d.individual))errors.push('Vérifiez le titre individuel. Il reprend le titre mère.')
      const links=related(ctx,'cadLink')
      const conflict=claims(lot,[...links,{linkedId:lot.id,caseType:'cadLink',details:d}])
      if(conflict&&ctx.stage==='approved')errors.push('IDUFCI contesté. Résolvez les revendications avant visa.')
      const onLot=links.filter(c=>c.linkedId===lot.id)
      return {errors,metrics:{'Rattachement':[d.district,d.section,d.parcel].join(' / '),
        'Autres liens':onLot.map(({details:x})=>[x.district,x.section,x.parcel,x.reason].join(' · ')).join(' | ')||'Aucun',
        'Anomalie':conflict?'IDUFCI concurrents · gel commercial':'Aucun conflit détecté','Titre individuel':d.individual||'Non communiqué'}}
    }),
    definition(8,'cadAlias','Cadastre · ancienne désignation',plot,[
      text('plan','Plan historique'),text('former','Ancien numéro de lot'),text('phase','Tranche',true),
      ...fieldsBlock,date('start','Employé depuis le'),date('end','Jusqu’au')
    ],(d,ctx)=>{
      const errors=[]
      blockCheck(d,errors)
      if(d.start>d.end||d.end>ctx.today)errors.push('Vérifiez la période historique.')
      return {errors,metrics:{'Désignation':d.former+' · '+d.plan+' · '+d.start+' → '+d.end,'Lot actuel':ctx.record.number}}
    }),
    definition(8,'cadParent','Cadastre · filiation de division ou fusion',plot,[
      num('parent','ID du parent · un dossier par parent'),choice('kind','Origine','Division','Fusion'),text('plan','Plan justificatif')
    ],(d,ctx)=>{
      const parent=ctx.state.lots.find(l=>l.id===d.parent),errors=[]
      if(!parent)errors.push('Lot parent introuvable.')
      else if(parent.id===ctx.record.id||lineage(parent,ctx.state).includes(ctx.record.id))errors.push('Boucle de filiation interdite.')
      return {errors,metrics:{'Ascendants proposés':errors.length?'À corriger':lineage(ctx.record,{...ctx.state,caseFiles:[
        ...(ctx.state.caseFiles||[]),{caseType:'cadParent',stage:'approved',linkedId:ctx.record.id,details:d}
      ]}).map(n=>'#'+n).join(', ')}}
    }),
    definition(9,'cadQuery','Cadastre · consultation manuelle SIGFU',plot,[
      text('city','Localité'),text('project','Lotissement'),text('phase','Tranche',true),...fieldsBlock,text('lot','Lot recherché'),
      text('district','Ressort',true),text('section','Section',true),text('parcel','Parcelle',true),
      date('asked','Consulté le'),choice('result','Issue','Portail indisponible','Non trouvé à cette date','Candidats à examiner')
    ],(d,ctx)=>{
      const errors=[]
      blockCheck(d,errors)
      checkScope(d,errors)
      if(d.asked>ctx.today)errors.push('Date de consultation future.')
      if(!ctx.nextDate||ctx.nextDate<=ctx.today)errors.push('Fixez une prochaine échéance de relance ou de revue dans le futur.')
      return {errors,metrics:{'Requête transcrite':query(d),'Réponse':d.result==='Portail indisponible'?'Indisponible · aucune conclusion':d.result,
        'Relance':ctx.nextDate,'Portée':'Repérage uniquement. Droits à contrôler séparément.'}}
    }),
    definition(9,'cadCandidate','Cadastre · candidat SIGFU et écarts',plot,[
      num('request','N° de consultation interne'),text('source','Source et référence du candidat'),
      text('city','Localité retournée'),text('project','Lotissement retourné'),text('phase','Tranche retournée',true),
      text('block','Îlot retourné',true),text('lot','Lot retourné'),choice('decision','Décision','Retenu pour étude','Écarté'),text('reason','Motif')
    ],(d,ctx)=>{
      const q=related(ctx,'cadQuery').find(c=>c.linkedId===ctx.record.id&&c.id===d.request&&c.stage==='approved')
      if(!q||q.details.result!=='Candidats à examiner')return {errors:['Consultation visée avec candidats requise sur ce lot.'],metrics:{}}
      if(due(q,ctx.today))return {errors:['Consultation échue. Renouvelez le contrôle avant de statuer.'],metrics:{}}
      const metrics={'Consultation':'#'+q.id+' · '+q.details.asked,'Source du candidat':d.source,'Décision motivée':[d.decision,d.reason].join(' · ')}
      for(const [field,label] of Object.entries({city:'Localité',project:'Lotissement',phase:'Tranche',block:'Îlot',lot:'Lot'}))
        metrics[label]=fold(q.details[field])===fold(d[field])?d[field]||'Non indiqué':'Écart · '+(q.details[field]||'—')+' → '+(d[field]||'—')
      return {errors:[],metrics}
    }),
    definition(9,'cadRights','Cadastre · état des droits réels et restrictions',plot,[
      text('service','Service destinataire'),text('requester','Demandeur habilité'),text('power','Justification du pouvoir'),
      text('individual','Titre individuel demandé'),text('mother','Titre mère',true),
      choice('response','Portée du retour','En attente','Capture du portail','État sur titre mère','État individuel'),
      text('answer','Titre concerné par la réponse',true),text('restriction','Restriction à examiner',true),text('lawyer','Juriste chargé du suivi',true)
    ],(d,ctx)=>{
      const errors=[]
      if(fold(d.individual)===fold(d.mother))errors.push('Le titre individuel doit être distinct du titre mère.')
      if(d.restriction&&!d.lawyer)errors.push('Affectez la restriction à un juriste.')
      if(!ctx.nextDate||ctx.nextDate<=ctx.today)errors.push('Prochaine échéance de revue future obligatoire.')
      const open=d.response!=='État individuel'||fold(d.answer)!==fold(d.individual)||!!d.restriction
      return {errors,metrics:{'Droits individuels':open?'Contrôle ouvert · visa commercial suspendu':'Réponse à examiner · aucun transfert automatique',
        'Tâche juridique':d.restriction?[d.lawyer,d.restriction,ctx.nextDate].join(' · '):'Revue le '+(ctx.nextDate||'…')}}
    })
  )
})()
