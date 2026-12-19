import {ownerForTerm} from './owner-transfer.mjs'
// Plans d’action et rapprochements internes. Une simulation de droits ne donne aucun accès.
const fold=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
const split=x=>String(x||'').split(/[,;\n]/).map(fold).filter(Boolean)
const day=(s,n)=>new Date(Date.parse(s)+86400000*n).toISOString().slice(0,10)
const line=(label,value,other={})=>({label,value,...other})
const book=(register,...entries)=>({register,entries})
const money=(base,rate)=>Number((BigInt(base)*BigInt(Math.round(rate*100))+5000n)/10000n)
const current=(files,type)=>files.filter(f=>f.caseType===type&&f.stage==='approved')
const suspended=(files,name,date)=>files.filter(f=>f.caseType==='brokerStatus'&&f.approvedBy&&fold(f.details.member)===fold(name)&&f.details.date<=date)
  .sort((a,b)=>b.details.date.localeCompare(a.details.date))[0]?.details.status==='Suspendu'

export function automate(file,ctx,result){
  const {list,get,today}=ctx,{details:d,linkedId:id}=file
  const n=Number(file.originEx.slice(2)),files=list('caseFiles')
  const approved=type=>current(files,type)
  const contact=i=>get('contacts',Number(i)).name
  const row=get(globalThis.caseTools.find(file.caseType).link,id)
  switch(n){
    case 1:case 2:case 3:case 16:{
      const branches=approved('branchLicense')
      const register={1:'Activités par établissement',2:'Rapprochement siège et filiales',3:'Calendrier de renouvellement',16:'Index des séries par exercice'}[n]
      return book(register,...branches.map(({details:b,id:k})=>line(b.entity,
        n===1?b.activity:n===2?b.license:n===3?day(b.expires||day(b.checked,365),-30):fold(b.prefix)+'-'+today.slice(0,4)+'-'+String(k).padStart(6,'0'),
        {établissement:b.unit,état:b.closed&&b.closed<=today?'Fermé':b.expires&&b.expires<today?'Expiré':'Ouvert',
          contrôle:b.controller,source:b.source})))
    }
    case 4:{
      const tasks=files.filter(f=>['draft','review'].includes(f.stage)&&fold(f.assignee)===fold(d.member))
      return book('Reprise des dossiers en attente',line(d.member,tasks.length,{effet:d.date,décision:d.status}),...tasks.map(f=>line('#'+f.id,f.reviewSector||'Sans secteur')))
    }
    case 5:{
      const totals=new Map()
      for(const {details:r} of files.filter(f=>f.caseType==='branchActivity'&&f.approvedBy)){
        if(fold(r.entity)===fold(d.entity)&&r.date.slice(0,7)===d.date.slice(0,7))totals.set(r.sector,(totals.get(r.sector)||0)+r.amount)
      }
      return book('Journaux mensuels par secteur',...[...totals].map(([sector,amount])=>line(sector,amount,{mois:d.date.slice(0,7),entité:d.entity})))
    }
    case 6:case 18:{
      const pending=files.filter(f=>f.stage==='review'&&fold(f.reviewSector||f.details.sector)===fold(d.sector))
      const teams=approved('sectorTeam').map(f=>f.details).filter(r=>fold(d.sector)===fold(r.sector)&&r.date<=d.date&&(!r.end||r.end>=d.date)&&!suspended(files,r.member,d.date))
      return n===6?book('Charge par équipe',...teams.map(r=>line(r.team,r.member,{dossiers:pending.filter(f=>fold(f.assignee)===fold(r.member)).length}))):
        book('Ordre de traitement des visas',line(d.sector,pending.length),...pending.sort((a,b)=>(a.nextDate||'~').localeCompare(b.nextDate||'~')).map(f=>line('#'+f.id,f.nextDate||'Sans délai',{responsable:f.assignee||'À désigner'})))
    }
    case 7:case 15:case 20:return book(n===7?'Calendrier des suppléances':n===15?'Revue interagences':'Matrice de simulation',
      ...[d.start,d.asOf,day(d.end,1)].map((date,i)=>{
        const read=date>=d.start&&date<=d.end&&d.status==='Actif'&&!suspended(files,d.substitute,date)
        return line(['Début','Simulation','Après expiration'][i],date,{lecture:read?'Compatible':'Refus',modification:read&&d.scope==='Même agence'&&d.right!=='Lecture'?'Compatible':'Refus'})
      }))
    case 8:case 9:{
      const ceiling=money(d.base,d.limit),saving=money(d.base,d.discount)
      return book(n===8?'Répartition de la remise':'Chaîne de visa de la dérogation',
        line('Part ordinaire',Math.min(ceiling,saving),{acteur:file.author}),line('Part dérogatoire',Math.max(0,saving-ceiling),{acteur:file.approvedBy,preuve:d.visa||'Non requise'}))
    }
    case 12:case 17:{
      const agents=split(d.roster),days=split(d.weekdays),excluded=split(d.absent),turns=[]
      let last=agents.indexOf(fold(d.last))
      for(let i=0;i<56&&turns.length<5;i++){
        const date=day(d.from,i)
        if(date===d.closure||!days.includes(String(new Date(date).getUTCDay()||7)))continue
        const j=agents.map((_,k)=>(last+k+1)%agents.length).find(k=>!excluded.includes(agents[k])&&!suspended(files,agents[k],date))
        if(j!==undefined){last=j;turns.push(line(date,agents[j],{secteur:d.sector,équipe:d.team}))}
      }
      return book(n===12?'Planning de rotation':'Permanences hors fermeture',...turns)
    }
    case 23:case 24:case 25:{
      const canonical=s=>String(s).replace(/[^\d]/g,'').replace(/^00/,'').replace(/^(\d{10})$/,'225$1')
      const target=canonical(d.mobile||row.phone)
      const matches=list('contacts').filter(c=>canonical(c.phone)===target)
      return book(n===24?'Correspondants à distinguer':n===25?'Vérification du numéro international':'Contrôle du numéro local',
        line('Terminaison','••••'+target.slice(-4),{zone:target.startsWith('225')?'CI':'International',concordance:matches.some(c=>c.id===id)?'Oui':'Confirmer'}),
        ...matches.map(c=>line('#'+c.id,c.name,{action:'Confirmer le destinataire'})))
    }
    case 28:case 29:return book(n===28?'Mandataires par établissement':'Points de contact locaux',...approved('clientCompany').filter(f=>f.linkedId===id).map(({details:r})=>
      line(r.branch,contact(n===28?r.representative:r.localContact),{pouvoir:r.authority,interlocuteur:contact(r.localContact)})))
    case 30:case 39:return book(n===30?'Renouvellement du justificatif':'Préparation du rendez-vous',
      ...[['Nature',row.idType],['Numéro',row.idNumber],['Validité',row.idExpiry]].map(([label,v])=>
        line(label,!v?'À demander':label==='Validité'&&v<today?'À renouveler':'Disponible',{visite:d.purpose==='Visite d’achat'?'Possible':'Vérifier les pièces'})))
    case 34:case 35:{
      const secondary=n===34?d.secondary:get('caseFiles',d.unionId).details.secondary
      return book(n===34?'Index de recherche commun':'Index des dossiers séparés',...[id,secondary].map(i=>{
        const leases=list('leases').filter(l=>l.tenantId===i).map(l=>l.id)
        const receipts=list('payments').filter(p=>leases.includes(p.leaseId))
        return line('#'+i,n===34?id:i,{baux:leases.length,reçus:receipts.length,total:receipts.reduce((s,p)=>s+p.amount,0)})
      }))
    }
    case 36:return book('Canaux et destinataires',...approved('clientMainContact').filter(f=>f.linkedId===id).map(({details:r})=>line(r.purpose,contact(r.recipient),{canal:r.channel})))
    case 37:return book('Liste de diffusion autorisée',...['commercial','notices'].map((k,i)=>line(i?'Avis contractuels':'Prospection',d[k]==='Oui'?'Inclure':'Exclure',{canal:d.channel,depuis:d.effective})))
    case 40:return book('Journal des suites de rectification',...file.history.map(h=>line(h.stage,h.actor,{date:h.stamp.slice(0,10),rubrique:d.field})))
    case 41:return book('Déclarations à rapprocher du titre',...approved('ownerClaim').filter(f=>f.linkedId===id).map(({details:r})=>line(contact(r.person),r.right,{titulaire:r.person===row.ownerId?'Identique':'Distinct',examen:r.exam})))
    case 42:case 43:case 44:case 45:case 46:case 47:{
      const amounts=d.owners.split(';').map(x=>{
        const [person,share,...proof]=x.split(':')
        return {person,part:Number(share.replace(',','.')),preuve:proof.join(':').trim()}
      })
      // Même convention que les reçus. Les arriérés restent rattachés au
      // mois dû. Pour le mois d’une mutation, le jour du paiement tranche.
      const leases=new Set(list('leases').filter(l=>l.propertyId===id).map(l=>l.id))
      let total=0,unresolved=0
      for(const p of ctx.state.payments){
        if(!leases.has(p.leaseId)||p.rejectedAt)continue
        const end=new Date(p.month+'-01')
        end.setUTCMonth(end.getUTCMonth()+1,0)
        const monthEnd=end.toISOString().slice(0,10)
        const term=p.date<monthEnd?p.date:monthEnd
        if(term<d.from||d.until&&term>d.until)continue
        const beneficiary=ownerForTerm(row,p.month,p.date)
        const recorded=p.snapshot?.owner?.id??p.snapshot?.property?.ownerId
        if(recorded!=null&&recorded!==beneficiary){unresolved+=p.amount;continue}
        total+=p.amount
      }
      ctx.check(Number.isSafeInteger(total)&&Number.isSafeInteger(unresolved),'Montant trop élevé pour la répartition.',409)
      let previous=0,acc=0
      return book(['Jouissance par titulaire','Ventilation des encaissements','Rapprochement des parts','Instructions de démembrement','Pièces des indivisaires','Feuille des signatures'][n-42],
        ...amounts.map(r=>{
          acc+=Math.round(r.part*100)
          const cumulative=money(total,acc/100),value=cumulative-previous
          previous=cumulative
          return line(contact(r.person),value,{part:r.part,preuve:r.preuve,depuis:d.from,fin:d.until||'Sans terme',instruction:d.instruction||'Vérifier le titre',signatures:d.signed+'/'+d.expected})
        }),line('Écart à rapprocher',total-previous+unresolved,{base:total,'Reçus au titulaire incohérent (FCFA)':unresolved}))
    }
    case 48:case 49:case 50:case 51:case 52:return book(['Représentation familiale','Contrôles successoraux','Héritiers à vérifier','Actes justifiés','Traçabilité des pouvoirs'][n-48],
      ...d.chain.split('>').map((i,k)=>line(contact(i),k?'Mandataire':'Titulaire',{rang:k+1,acte:d.requested,source:d.proof})),
      ...split(d.heirs).map(i=>line(contact(i),'Héritier déclaré',{revue:d.review||'À contrôler'})))
    case 53:return book('Historique des quotes-parts',...[day(d.effective,-1),d.effective].map((date,i)=>line(date,Number((d.before-i*d.transferred).toFixed(2)),{cessionnaire:i*d.transferred})))
    case 54:case 58:{
      const elapsed=Number(d.effective.slice(-2))-1,month=day(d.effective,-elapsed)
      const end=day(day(month,32).slice(0,8)+'01',-1)
      return book(n===54?'Périodes à liquider':'Imputation des charges privées',
        line(contact(d.previous),elapsed,{frais:d.cost,net:result.values['Net cédant (FCFA)']}),
        line(contact(d.next),Number(end.slice(-2))-elapsed,{frais:0,net:result.values['Net cessionnaire (FCFA)']}))
    }
    case 55:return book('Remises autorisées',...[d.delivery,result.due].map(date=>line(date,date>=d.from&&date<result.due?'Remettre':'Retenir',{destinataire:contact(d.recipient)})))
    case 56:return book('Double contrôle bancaire',line('Demande',d.requestedBy),line('Contre-appel',d.checkedBy,{preuve:d.proof}),line('Visa indépendant',file.approvedBy))
    case 59:{
      const holdings=new Map()
      for(const f of approved('ownerShares').filter(f=>f.details.from<=d.asOf&&(!f.details.until||d.asOf<=f.details.until)).sort((a,b)=>a.details.from.localeCompare(b.details.from)||a.id-b.id)){
        const share=f.details.owners.split(';').map(x=>x.split(':')).find(x=>Number(x[0])===id)
        holdings.set(f.linkedId,share?Number(share[1].replace(',','.')):0)
      }
      const held=[...holdings].filter(([,p])=>p>0)
      return book('Parts par immeuble',line('Biens visés',held.length),...held.map(([i,p])=>line(get('properties',i).name,money(get('properties',i).rent,p),{part:p,bien:i})))
    }
    case 60:return book('Pointage des originaux',...d.listed.split(',').filter(x=>x.trim()).map(x=>line(x.trim(),d.returned.split(',').map(fold).includes(fold(x))?'Restitué':'Manquant',{bordereau:d.receipt})))
  }
  const linked=type=>approved(type).filter(f=>f.linkedId===id)
  switch(n){
    case 61:return book('Grille des actes du mandat',...['Visiter','Louer','Encaisser','Vendre','Engager des travaux'].map(x=>line(x,x===d.allowed?'Prévu':'Non couvert',{opération:d.operation})))
    case 62:{
      const allowed=split(d.lots).map(Number)
      return book('Inventaire du périmètre',line('Lots désignés',allowed.length),...allowed.map(i=>line(get('lots',i).number,i===d.target?'Cible':'Autorisé',{lot:i})))
    }
    case 63:return book('Bornes de l’exclusivité',line('Premier jour',d.from),line('Fin incluse',d.until),line('Libre à compter du',day(d.until,1)))
    case 64:case 65:case 66:case 67:case 68:case 69:case 70:{
      const base=d.offer+(d.include==='Oui'?d.charges:0),first=Math.min(d.threshold,base)
      const gross=Number((BigInt(first)*BigInt(Math.round(d.rate*100))+BigInt(base-first)*BigInt(Math.round(d.upper*100))+5000n)/10000n)
      const fee=Math.max(d.minimum,gross)
      const step=['Aucun','Visite','Signature','Règlement']
      const due=step.indexOf(d.reached)>=step.indexOf(d.trigger)
      return book(['Instruction du vendeur','Devis détaillé','Imputation des honoraires','Assiette ventilée','Tranches de commission','Complément au minimum','Facturation par jalon'][n-64],
        line('Première tranche',money(first,d.rate),{base:first,taux:d.rate}),
        line('Seconde tranche',gross-money(first,d.rate),{base:base-first,taux:d.upper}),
        line('Complément',fee-gross,{payeur:d.payer}),line('Charges',d.charges,{assiette:d.include}),
        line('Exigible',due?fee:0,{jalon:d.trigger,payeur:d.payer}),line('Marge sur plancher',d.offer-(d.payer==='Vendeur'?fee:0)-d.floor,{instruction:d.consent||'Non requise'}))
    }
    case 71:return book('Registre des apports',...linked('mandateReferral').map(({details:r})=>line(r.reference,get('prospects',r.prospect).stage,{apporteur:contact(r.agent),convention:r.contract})))
    case 72:{
      // Aucun montant d’honoraires n’est rattaché à ce contrôle.
      const remaining=Number((100-(d.first+d.other)).toFixed(10))
      return book('Répartition des honoraires en pourcentage',line('Agence',d.first,{unité:'%'}),
        line('Partenaires',d.other,{unité:'%'}),line('Non attribué',remaining,{unité:'%'}))
    }
    case 73:return book('Engagements de travaux',...linked('mandateLimits').map(f=>line('#'+f.id,f.details.extra,{disponible:f.details.cap-f.details.used-f.details.extra,visa:f.details.visa||'Dans le plafond'})))
    case 74:case 75:return book(n===74?'Fin du contrat':'Alertes de préavis',line('Préparer la décision',day(row.end,-d.notice-7)),line('Date limite',day(row.end,-d.notice)),line('Terme',row.end,{suite:d.renewal==='Oui'?'Vérifier la clause':'Sans renouvellement'}))
    case 76:case 77:{
      const end=n===76?day(row.end,1):d.effective
      const actions=linked('mandatePower').filter(f=>f.details.operation>=end)
      return book(n===76?'Retrait des annonces':'Opérations à suspendre',line('Début du retrait',end,{état:end<=today?'Immédiat':'Planifié'}),...actions.map(f=>line('#'+f.id,f.details.requested,{date:f.details.operation})))
    }
    case 78:return book('Historique des barèmes',...linked('mandateAmendment').sort((a,b)=>a.details.effective.localeCompare(b.details.effective)).map(({details:r})=>line(r.next,r.updated,{depuis:r.effective,écart:Number((r.updated-r.previous).toFixed(2))})))
    case 79:case 80:return book(n===79?'Restitutions à suivre':'Rapprochements à solder',line('Clés',d.keys,{action:d.keys?'Réclamer':'Soldé',motif:d.reason||'Aucun'}),line('Fonds',d.transit,{action:d.transit?'Rapprocher':'Soldé'}))
    default:ctx.check(false,'Activité agence non couverte.',422)
  }
}

export function guard(kind,row,old,ctx){
  if(!row||!['leases','caseFiles','contacts','lots','mandates'].includes(kind))return
  const {check,today,get}=ctx,files=ctx.state.caseFiles||[]
  const applied=files.filter(f=>f.stage==='approved'&&f.application?.automation&&!f.application.closed)
  const has=(n,test)=>applied.some(f=>f.originEx==='EX'+String(n).padStart(3,'0')&&test(f.details,f))
  if(kind==='leases'&&!old){
    check(!has(1,d=>d.unit==='Siège'&&d.activity==='Transaction'&&(!d.closed||d.closed>today)),'Activité exclusivement transactionnelle. Vérifiez la déclaration du siège.',409)
    const tenant=get('contacts',row.tenantId)
    check(!has(30,(_,f)=>f.linkedId===tenant.id&&tenant.idExpiry&&tenant.idExpiry<today),'Renouvelez le justificatif du locataire avant de signer.',409)
  }
  if(kind==='contacts'&&old&&(row.birthDate!==old.birthDate||row.idNumber!==old.idNumber)){
    for(const {union,active} of globalThis.identityDecisions(files)){
      if(!active||!union.application?.automation||union.application.closed||![union.linkedId,union.details.secondary].includes(row.id))continue
      const other=get('contacts',row.id===union.linkedId?union.details.secondary:union.linkedId)
      const clean=s=>fold(s).replace(/[ -]/g,'')
      for(const k of ['birthDate','idNumber'])check(!row[k]||!other[k]||clean(row[k])===clean(other[k]),'Identités contradictoires. Dissociez les fiches avant correction.',409)
    }
  }
  if(kind==='caseFiles'&&['draft','review','approved'].includes(row.stage)){
    if(row.assignee&&old?.assignee!==row.assignee&&has(4,d=>fold(d.member)===fold(row.assignee)))
      check(!suspended(files,row.assignee,today),'Titulaire suspendu. Choisissez un autre responsable.',409)
    if(row.caseType==='ownerShares'&&row.stage==='approved'){
      const d=row.details
      check(!applied.some(f=>f.caseType==='ownerShares'&&f.linkedId===row.linkedId&&f.id!==row.id&&
        (!d.until||f.details.from<=d.until)&&(!f.details.until||f.details.until>=d.from)),
        'Une répartition appliquée couvre déjà cette période. Vérifiez les dates et archivez la version remplacée.',409)
    }
  }
  // Une clôture du suivi ou un archivage ne restitue aucun pouvoir révoqué.
  const revoked=(id,asOf)=>files.some(f=>f.caseType==='mandateRevocation'&&f.linkedId===id&&
    f.approvedBy&&['approved','archived'].includes(f.stage)&&(!asOf||f.details.effective<=asOf))
  if(kind==='mandates'&&old&&row.end>old.end)
    check(!revoked(row.id),'Ce mandat a été révoqué. Enregistrez un nouveau mandat.',409)
  if(kind==='lots'&&['Réservé','Vendu'].includes(row.status)&&row.status!==old?.status){
    const owner=get('developments',row.developmentId).ownerId
    const global=ctx.state.mandates.filter(m=>!m.propertyId&&m.ownerId===owner&&m.landRight==='Réservation et vente'&&m.start<=today&&m.end>=today)
    const valid=global.some(m=>!revoked(m.id,today)&&!has(62,(d,f)=>f.linkedId===m.id&&d.lots&&!split(d.lots).map(Number).includes(row.id)))
    check(!global.length||valid,'Mandat de vente révoqué ou lot hors périmètre.',409)
  }
}
