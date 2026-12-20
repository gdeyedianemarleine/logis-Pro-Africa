import {effectiveConsent} from './effects-agency.mjs'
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
    case 37:{
      const consent=effectiveConsent(approved('clientCommunication'),id,d.channel,today)
      return book('Liste de diffusion autorisée',...['commercial','notices'].map((k,i)=>line(i?'Avis contractuels':'Prospection',consent[k]==='Oui'?'Inclure':'Exclure',{canal:d.channel,depuis:d.effective})))
    }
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
  if(kind==='contacts'&&old&&row.phone!==old.phone&&[23,25].some(n=>has(n,(_,f)=>f.linkedId===row.id))){
    const raw=row.phone.replace(/[\s().-]/g,'').replace(/^00/,'+')
    if(/^\d{10}$/.test(raw))row.phone='+225'+raw
    else if(/^225\d{10}$/.test(raw))row.phone='+'+raw
    else if(/^\+[1-9]\d{6,14}$/.test(raw))row.phone=raw
  }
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
    if(row.stage!=='draft')followUp(row,applied,ctx)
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
  if(kind==='mandates'&&old){
    const linked=applied.filter(f=>f.linkedId===row.id)
    const on=(code,predicate)=>linked.some(f=>f.originEx===code&&predicate(f.details))
    if(row.end>old.end){
      check(!on('EX074',d=>d.renewal==='Non'),'Sans reconduction, établissez un nouveau mandat.',409)
      check(!on('EX076',d=>d.listing==='Retirée'&&old.end<today),'Mandat expiré avec diffusion retirée. Créez un nouveau mandat.',409)
    }
    if(row.end<old.end){
      check(!on('EX079',d=>d.keys>0),'Restituez les clés avant une cessation anticipée.',409)
      check(!on('EX080',d=>d.transit>0),'Rapprochez les fonds en transit avant une cessation anticipée.',409)
    }
  }
  if(kind==='mandates'&&old&&row.end>old.end)
    check(!revoked(row.id),'Ce mandat a été révoqué. Enregistrez un nouveau mandat.',409)
  if(kind==='lots'&&['Réservé','Vendu'].includes(row.status)&&row.status!==old?.status){
    const owner=get('developments',row.developmentId).ownerId
    const global=ctx.state.mandates.filter(m=>!m.propertyId&&m.ownerId===owner&&m.landRight==='Réservation et vente'&&m.start<=today&&m.end>=today)
    const valid=global.some(m=>!revoked(m.id,today)&&!has(62,(d,f)=>f.linkedId===m.id&&d.lots&&!split(d.lots).map(Number).includes(row.id)))
    check(!global.length||valid,'Mandat de vente révoqué ou lot hors périmètre.',409)
  }
}

// Dossiers suivants du même périmètre. Les simulations ne modifient ni les
// permissions ni le contrat. Les comparaisons sont recalculées au second visa.
function followUp(row,active,ctx){
  const {check,get,today}=ctx,{details:d,caseType:type,linkedId:id,metrics:m}=row
  const same=(a,b)=>fold(a)===fold(b)
  const stop=(condition,message)=>check(!condition,message,409)
  const linked=active.filter(f=>f.linkedId===id&&f.id!==row.id).sort((a,b)=>b.id-a.id)
  const prior=(key,where=()=>true)=>linked.find(f=>f.caseType===key&&where(f.details))
  const old=prior(type)?.details
  const shares=r=>r.owners.split(';').map(s=>s.split(':')).map(([i,p])=>[Number(i),Number(p.replace(',','.'))])
  switch(type){
    case 'branchLicense':{
      const b=prior(type,r=>same(d.entity,r.entity))?.details
      stop(b&&b.checked>d.checked,'Contrôle antérieur à celui déjà en vigueur.')
      if(b)m['Agrément précédent']=b.license
      break
    }
    case 'branchActivity':{
      const branch=prior('branchLicense',r=>same(r.entity,d.entity))?.details
      if(branch){
        m['Référence du relevé']=fold(branch.prefix)+'-'+d.date.replaceAll('-','')+'-'+row.id
        m['Contrôle professionnel']=branch.checked+' · '+branch.source+' · '+branch.controller
        m['Agrément de rattachement']=branch.license
      }
      const previous=linked.filter(f=>f.caseType===type&&same(f.details.entity,d.entity)&&same(f.details.sector,d.sector))
        .sort((a,b)=>b.details.date.localeCompare(a.details.date)).find(f=>f.details.date<d.date)
      if(previous)m['Écart au relevé précédent (FCFA)']=String(d.amount-previous.details.amount)
      if(prior(type,r=>same(r.entity,d.entity))){
        const month=current(ctx.state.caseFiles,type).filter(f=>f.id!==row.id&&same(f.details.entity,d.entity)&&f.details.date.slice(0,7)===d.date.slice(0,7))
        m['Cumul mensuel après ce relevé (FCFA)']=String(month.reduce((total,f)=>total+f.details.amount,d.amount))
      }
      break
    }
    case 'delegationCheck':{
      const ref=prior(type,r=>same(r.holder,d.holder)&&same(r.substitute,d.substitute))?.details
      if(!ref)break
      const expired=d.asOf<ref.start||d.asOf>ref.end
      m['Limite de la délégation simulée']=expired?'Hors période':ref.status==='Suspendu'?'Suspendu':ref.scope==='Autre agence'?'Lecture interagences':ref.right
      break
    }
    case 'discountReview':{
      const policy=prior(type,r=>same(r.role,d.role))?.details
      stop(policy&&d.limit>policy.limit&&d.discount>policy.limit&&(!d.reviewer||!d.visa),'Remise supérieure au plafond visé de la fonction. Justifiez la dérogation.')
      stop(d.visa&&prior(type,r=>same(r.visa,d.visa)),'Ce visa de remise a déjà été utilisé.')
      break
    }
    case 'dutyRotation':{
      const route=prior('sectorTeam',r=>same(r.team,d.team)&&same(r.sector,d.sector))
      if(route&&row.reviewSector)stop(!same(row.reviewSector,d.sector),'Le secteur de visa doit correspondre à la permanence.')
      const scope=r=>same(r.team,d.team)&&same(r.sector,d.sector)
      const date=m['Prochain créneau']
      const previous=prior(type,scope)?.details
      stop(previous?.closure===date,'Créneau fermé par la permanence en vigueur.')
      if(previous)m['Relève suggérée']=prior(type,scope).application.automation.entries.find(x=>x.label>=d.from)?.value||'Replanifier'
      const team=linked.filter(f=>f.caseType==='sectorTeam'&&scope(f.details)&&f.details.date<=date&&(!f.details.end||date<=f.details.end))
      if(team.length)m['Agents affectés au secteur']=team.map(f=>f.details.member).join(', ')
      break
    }
    case 'clientProfile':{
      if(old){
        const previous=prior(type).application.automation.entries
        if(prior(type).originEx==='EX024')m['Autres fiches du mobile initial']=String(previous.filter(x=>x.label.startsWith('#')&&x.label!=='#'+id).length)
        if(prior(type).originEx==='EX039')m['Rubriques à compléter avant contrat']=previous.filter(x=>x.value!=='Disponible').map(x=>x.label).join(', ')||'Aucune'
      }
      break
    }
    case 'clientCompany':{
      stop(prior(type,r=>same(r.authority,d.authority)&&d.representative!==r.representative),'Le pouvoir cité désigne déjà un autre représentant.')
      if(old)m['Autres établissements actifs']=current(ctx.state.caseFiles,type).filter(f=>f.linkedId===id&&f.id!==row.id).map(f=>f.details.branch).join(', ')
      break
    }
    case 'identityUnion':{
      const priorSplit=active.find(f=>f.caseType==='identitySplit'&&[id,d.secondary].includes(f.linkedId))
      if(priorSplit){
        const union=get('caseFiles',priorSplit.details.unionId)
        stop([id,d.secondary].includes(union.details.secondary)&&same(d.proof,union.details.proof),'Après dissociation, contrôlez une nouvelle preuve de concordance.')
      }
      break
    }
    case 'clientMainContact':{
      const consent=effectiveConsent(linked,id,d.channel,today)
      stop(consent&&((d.purpose==='Prospection'&&consent.commercial==='Non')||(d.purpose==='Avis contractuels'&&consent.notices==='Non')),'Usage refusé pour ce canal de communication.')
      const branch=prior('clientCompany',r=>r.localContact===d.recipient)
      if(branch)m['Établissement du destinataire']=branch.details.branch
      break
    }
    case 'clientCommunication':{
      const recipients=linked.filter(f=>f.caseType==='clientMainContact'&&f.details.channel===d.channel)
      if(recipients.length)m['Destinataires à prévenir']=recipients.map(f=>get('contacts',f.details.recipient).name+' · '+f.details.purpose).join(', ')
      break
    }
    case 'clientCorrection':stop(prior(type,r=>same(r.source,d.source)&&d.field===r.field),'Demande déjà instruite pour cette rubrique.');break
    case 'ownerShares':{
      const claim=prior('ownerClaim')
      if(claim)m['Déclarant sur la répartition']=shares(d).some(([i])=>i===claim.details.person)?'Présent':'Écart à examiner'
      break
    }
    case 'ownerTransfer':{
      const allocation=linked.filter(f=>f.caseType==='ownerShares'&&f.details.from<=d.effective&&
        (!f.details.until||f.details.until>=d.effective)).sort((a,b)=>b.details.from.localeCompare(a.details.from))[0]
      // En l'absence de répartition, la première cession du titulaire établit
      // son solde connu. Une acquisition seule ne révèle pas sa part initiale.
      const units=p=>Math.round(p*10000)
      let balance
      if(allocation){
        balance=units(shares(allocation.details).find(([i])=>i===d.seller)?.[1]??0)
        m['Instruction du titulaire']=allocation.details.instruction||allocation.details.right
        m['Signatures vérifiées']=String(allocation.details.signed)
      }
      const history=linked.filter(f=>f.caseType===type&&f.details.effective<=d.effective&&
        (!allocation||allocation.details.from<=f.details.effective))
        .sort((a,b)=>a.details.effective.localeCompare(b.details.effective)||a.id-b.id)
      for(const {details:r} of history){
        if(r.seller===d.seller)balance=(balance??units(r.before))-units(r.transferred)
        if(r.recipient===d.seller&&balance!==undefined)balance+=units(r.transferred)
      }
      stop(balance!==undefined&&balance!==units(d.before),allocation?
        'Part du cédant incompatible avec la répartition et les mutations en vigueur.':
        'Part incompatible avec le solde du cédant après mutation.')
      break
    }
    case 'ownerDelegation':{
      const authority=prior(type,r=>same(r.proof,d.proof))?.details
      stop(authority&&authority.authority!==d.requested,'Acte non couvert par le pouvoir déjà contrôlé.')
      stop(authority&&authority.chain.replace(/\s/g,'')!==d.chain.replace(/\s/g,''),'La chaîne ne correspond pas au pouvoir déjà contrôlé.')
      stop(old?.death==='Oui'&&d.death!=='Oui','La succession signalée impose une revue avant représentation.')
      if(old?.heirs)m['Héritiers de la revue précédente']=split(old.heirs).map(i=>get('contacts',Number(i)).name).join(', ')
      break
    }
    case 'ownerStatement':{
      stop(prior(type,r=>r.recipient===d.recipient&&r.exit&&r.exit<=d.delivery&&d.from<r.exit),'Le pouvoir cité a été retiré avant la remise.')
      const portfolio=prior('ownerPortfolio')
      if(portfolio)m['Biens à joindre au relevé']=String(portfolio.application.automation.entries[0].value)
      break
    }
    case 'ownerProration':{
      const prev=prior(type,r=>r.previous===d.previous&&r.next===d.next&&r.effective===d.effective)?.details
      stop(prev&&d.rent!==prev.rent,'Montant mensuel incompatible avec le prorata convenu.')
      if(prev)m['Écart de frais du cédant (FCFA)']=String(d.cost-prev.cost)
      break
    }
    case 'ownerBankReview':stop(prior(type,r=>same(r.proof,d.proof)&&r.ending!==d.ending),'Ce contrôle bancaire concerne une autre terminaison.');break
    case 'ownerOriginals':stop(prior(type,r=>same(r.receipt,d.receipt)),'Ce bordereau signé a déjà servi à restituer des originaux.');break
    case 'mandatePower':{
      const limit=prior(type,r=>!!r.lots)?.details
      stop(limit&&d.target&&!split(limit.lots).map(Number).includes(d.target),'Lot hors de la liste du mandat appliqué.')
      if(old)m['Pouvoir déjà contrôlé']=old.allowed===d.requested?'Même acte':'Nouvel acte à justifier'
      const right={Vendre:'Vente',Louer:'Location'}[d.requested]
      const exclusive=linked.filter(f=>f.caseType==='mandateExclusivity'&&f.details.right===right&&
        f.details.from<=d.operation&&d.operation<=f.details.until)
      if(exclusive.length)m['Biens sous exclusivité']=exclusive.map(f=>'#'+f.details.property).join(', ')
      break
    }
    case 'mandateExclusivity':{
      const previous=prior(type,r=>r.property===d.property&&r.right===d.right&&r.until<d.from)
      if(previous)m['Jours sans exclusivité']=String((Date.parse(d.from)-Date.parse(previous.details.until))/86400000-1)
      break
    }
    case 'mandateFees':{
      if(!old)break
      const offer=x=>{
        const base=x.offer+(x.include==='Oui'?x.charges:0),first=Math.min(base,x.threshold)
        const charge=BigInt(first)*BigInt(Math.round(x.rate*100))+BigInt(base-first)*BigInt(Math.round(x.upper*100))
        const fee=Math.max(x.minimum,Number((charge+5000n)/10000n))
        const seller=x.payer==='Vendeur'?fee:0,steps=['Aucun','Visite','Signature','Règlement']
        return {base,fee,net:x.offer-seller,total:x.offer+x.charges+fee-seller,due:steps.indexOf(x.reached)>=steps.indexOf(x.trigger)?fee:0}
      }
      const now=offer(d),before=offer(old)
      stop(now.net<old.floor&&!d.consent,'Prix inférieur au plancher vendeur déjà contrôlé. Nouvelle instruction requise.')
      for(const [key,label] of Object.entries({net:'net vendeur',total:'total acheteur',base:'assiette',fee:'honoraires',due:'exigible'}))
        m['Variation '+label+' (FCFA)']=String(now[key]-before[key])
      break
    }
    case 'mandateReferral':stop(prior(type,r=>r.prospect===d.prospect&&r.agent===d.agent&&same(r.contract,d.contract)),'Cet apporteur est déjà lié au prospect par cette convention.');break
    case 'mandateLimits':{
      const revocation=prior('mandateRevocation')?.details
      if(revocation){
        const pending=[d.keys&&('Clés à restituer : '+d.keys),d.transit&&('Fonds à rapprocher : '+d.transit+' FCFA')].filter(Boolean)
        m['Apurement sur révocation']=revocation.reference+' · '+revocation.effective+' · '+(pending.join(' / ')||'Aucun reliquat déclaré')
      }
      if(old)m['Variation de la part agence (points)']=String(Number((d.first-old.first).toFixed(4)))
      stop(old&&d.extra>0&&d.used+d.extra>old.cap&&!d.visa,'Budget initial dépassé sans nouveau visa de travaux.')
      break
    }
    case 'mandateRevocation':{
      const power=prior('mandatePower')
      if(power)m['Écart au préavis (jours)']=String((Date.parse(d.effective)-Date.parse(d.received))/86400000-power.details.notice)
      break
    }
    case 'mandateAmendment':{
      stop(old?.closed&&d.effective<=old.closed,'Cette période est déjà clôturée.')
      if(old){
        const first=current(ctx.state.caseFiles,type).filter(f=>f.linkedId===id&&f.id!==row.id)
          .sort((a,b)=>a.details.effective.localeCompare(b.details.effective))[0]
        m['Évolution cumulée (points)']=String(Number((d.updated-first.details.previous).toFixed(4)))
      }
      break
    }
  }
}
