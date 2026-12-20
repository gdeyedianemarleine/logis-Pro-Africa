// Journaux internes. Une ligne de suivi ne constitue ni un titre ni un paiement.
const split=(s,sep=';')=>String(s||'').split(sep).map(x=>x.trim()).filter(Boolean)
const key=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
const same=(a,b)=>key(a)===key(b)
const days=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000
const round=n=>Math.round(n*100)/100
const total=(rows,fn)=>rows.reduce((s,r)=>s+fn(r),0)
const code=l=>[l.blockCode,l.number].filter(Boolean).join('/')
const entry=(label,value,more)=>({label,value,...more})
const book=(register,...entries)=>({register,entries})
const decimal=s=>Number(s.replace(',','.'))
const active=f=>f.stage==='approved'&&f.application?.automation&&!f.application.closed
const valid=(d,today)=>d.start<=today&&(!d.end||today<=d.end)
const latestInquiry=(rows,request)=>rows.filter(x=>same(x.request,request)&&x.signed==='Oui')
  .sort((a,b)=>b.version-a.version)[0]
const rate=d=>d.frontage==='Double'?(d.cornerRate??d.rate):d.rate
const unitPrice=(n,area)=>area?round(n/area):0
export function automate(file,ctx,result){
  const {state,today,get,check}=ctx,{linkedId:id,caseType:type,details:d}=file
  const n=Number(file.originEx.slice(2)),link=globalThis.caseTools.find(type).link
  const row=get(link,id),project=link==='lots'?get('developments',row.developmentId):row
  const plots=state.lots.filter(l=>l.developmentId===project.id&&l.status!=='Inactif')
  const records=(t=type,history=false)=>state.caseFiles.filter(f=>f.caseType===t&&f.linkedId===id&&
    (f.stage==='approved'||history&&f.stage==='archived'&&f.approvedBy))
  const rows=(t,history)=>records(t,history).map(f=>f.details)
  const percentage=area=>round(100*area/project.area)
  switch(type){
    case 'urbanCheck':{
      const checked=(field,actual,reference)=>entry(field,key(reference)&&same(actual,reference)?'Concordant':'À vérifier',
        {constat:actual,référence:key(reference)?reference:'Non renseigné'})
      const decisions={
        161:[entry('Lotissement',d.created,{joursAvantRecherche:days(d.created,d.queryDate),année:+d.created.slice(0,4)})],
        162:split(d.blocks).map(b=>entry('Îlot '+b,d.approval,{périmètre:d.perimeter,lots:plots.filter(l=>same(b,l.blockCode)).length})),
        163:split(d.blocks).map(b=>entry('Îlot '+b,plots.filter(l=>same(l.blockCode,b)).length,{présenté:same(b,d.block)?'Oui':'Non'})),
        164:[entry(d.query,d.result,{consulté:d.queryDate,ancienneté:days(d.queryDate,today),programme:project.id})],
        165:[entry('Recherche',d.result,{droitAutomatique:'Non',action:'Contrôler la copie '+d.adu})],
        167:[checked('ADU '+d.adu,d.beneficiary,d.applicant)],
        168:[checked('Numéro ADU',d.lot,row.number),checked('Îlot',d.block,row.blockCode)],
        180:[entry('Copies',d.adu,{approbation:d.approval}),checked('Îlot',d.block,row.blockCode),checked('Numéro',d.lot,row.number),entry('Réserve','Originaux à examiner')]
      }
      return book('Contrôle urbain · '+code(row),...decisions[n])
    }
    case 'urbanDeposit':{
      const entries=[entry(d.deposit,d.filed,{lot:row.id,intitulé:d.villageTitle||'Non communiqué'}),
        entry('Demande',d.requested,{délaiPrévu:days(d.requested,d.expected),délaiRéel:days(d.requested,d.received)}),
        entry(d.response,d.received,{écartJours:days(d.expected,d.received),complément:d.supplement})]
      return book(({166:'Pièces anciennes',170:'Index des dépôts',171:'Suivi des compléments',174:'Délais administratifs'})[n],...entries)
    }
    case 'urbanDeed':{
      const delta=round(d.area-row.area)
      const entries=[entry('Récépissé',d.deposit,{acte:d.reference}),entry(d.holder,d.issued,{âgeJours:days(d.issued,today),état:d.acd}),
        entry('Écart de surface',delta,{unité:'m²',avis:d.opinion||'Concordance',écartSurProgramme:percentage(delta)}),
        entry(d.charge,d.proof||'Sans objet',{radiation:'Aucune opération externe'}),
        entry('Publicité',d.publication,{reste:d.publication==='Accomplie'?'Classer la confirmation':'Obtenir la confirmation'})]
      return book('Suivi de l’acte '+d.reference,...({169:entries.slice(0,2),172:entries.slice(1,3),173:[entries[2]],175:[entries[3]],176:entries.slice(3),178:[entries[4]]})[n])
    }
    case 'urbanMutation':return book('Émargement des parties',...['sellers','buyers'].flatMap(k=>split(d[k]).map(s=>
      entry(k==='buyers'?'Acquéreur':'Cédant',get('contacts',Number(s)).name,{contact:Number(s),signature:'À recueillir',pouvoir:d.proof}))))
    case 'ruralRights':{
      const people=split(d.members).map((m,i)=>entry(m,split(d.holders).findIndex(h=>same(h,m))+1,{rangDemande:i+1,liste:d.membersDate,certificat:d.certificate}))
      const review={
        184:[entry(d.village,d.boundary,{hectares:row.area/10000,lotsRecensés:plots.length})],
        185:[entry('Exploitant',d.operator,{rangTitulaire:people.find(p=>same(p.label,d.operator))?.value||'Absent'})],
        194:[entry('Opposition',d.objection,{notificationAuxTitulaires:people.length})],
        195:people.map(p=>entry(p.label,d.objection,{pièce:'Conserver la preuve de règlement'})),
        196:[entry('Certificat '+d.kind,d.certificate,{membres:people.length,territoire:d.village})],
        198:[entry('Immatriculation',d.registration,{référence:d.registrationRef||'À obtenir',certificat:d.certificate})],
        199:[entry('Avis',d.opinion,{opposition:d.objection,titulairesÀConsulter:people.length,cession:'Non exécutée'})]
      }
      return book('Registre rural · '+(d.group||d.village),...(review[n]||people))
    }
    case 'ruralClaim':return book('Confrontation des droits · '+d.parcel,...records().filter(f=>same(f.details.parcel,d.parcel))
      .map(({id,details:x})=>entry(x.claimant,x.right,{dossier:id,preuve:x.proof,ancienneté:days(x.filed,today)})))
    case 'ruralUse':return book('Calendrier agricole',...rows().filter(x=>x.start<=d.end&&x.end>=d.start).map(x=>
      entry(x.crop,x.area,{unité:'m²',partTerrain:percentage(x.area),début:x.start,fin:x.end,jours:days(x.start,x.end)+1,
        contrat:x.agreement,récoltePourcent:x.share,loyerFCFA:x.rent})))
    case 'ruralPacket':case 'ruralInquiry':{
      const req=rows('ruralRequest').find(x=>same(x.request,d.request))
      const pv=n===200?latestInquiry(rows('ruralInquiry'),d.request):d
      const stages=[entry(req.request,req.filed),entry(pv.report,pv.visit,{joursInstruction:days(req.filed,pv.visit),version:pv.version,signature:pv.signed})]
      if(n===200)return book('Pièces pour '+d.recipient,...stages,...rows('ruralClaim').filter(x=>same(x.parcel,req.parcel)).map(x=>entry(x.claimant,x.proof,{droit:x.right})))
      if(n===190||n===191)return book('Présence au procès-verbal '+d.report,...split(n===190?d.actors:d.neighbors).map(item=>{
        const [name,quality]=item.split(':').map(s=>s.trim())
        return entry(name,quality,{relance:same(quality,'absent')?'Oui':'Non',date:d.visit})
      }))
      if(n===193)return book('Délais de publicité',...['start','end'].map((k,i)=>{
        const planned=i?req.plannedEnd:req.plannedStart
        return entry(i?'Fin':'Début',d[k]||'En attente',{prévision:planned,écartJours:d[k]?days(planned,d[k]):'À constater'})
      }))
      return book('Chronologie de la reconnaissance',...stages)
    }
    case 'landSurvey':{
      const pts=split(d.points).map(s=>s.split(/\s+/))
      let cumulative=0
      return book('Cheminement · '+d.crs,...pts.map(([label,x,y],i)=>{
        const [to,a,b]=pts[(i+1)%pts.length],dx=a-x,dy=b-y,len=Math.hypot(dx,dy)
        cumulative+=len
        return entry(label+' → '+to,round(len),{unité:'m',cumul:round(cumulative),azimutDegrés:round((Math.atan2(dx,dy)*180/Math.PI+360)%360)%360,précision:d.accuracy,origine:d.source})
      }))
    }
    case 'landAgreement':return book('Engagements · '+d.agreement,
      entry(d.contributor,d.inKind,{nature:'Apport en nature',obligation:d.obligations}),
      entry('Avance',d.advance,{nature:'Numéraire',aménageur:d.builder,obligation:d.tasks}),
      ...[d.surveyor,d.other].map((value,i)=>entry(i?'Autres études':'Géomètre',value,{partBudget:round(100*value/(d.surveyor+d.other||1)),unité:'FCFA'})))
    case 'landTitles':return book('Répartition par titre',...split(d.sources).map(item=>{
      const [name,v]=item.split(':'),area=decimal(v)
      return entry(name.trim(),area,{unité:'m²',part:percentage(area),hectares:area/10000})
    }))
    case 'landBalance':{
      const market=total(plots.filter(l=>l.usageType==='Commercialisable'),l=>l.area)
      return book('Compte de surfaces',...Object.entries({Voirie:d.roads,Équipements:d.equipment,Végétation:d.green,
        Commercialisable:market,'Autres lots':total(plots,l=>l.area)-market,Programme:d.planned}).map(([k,v])=>entry(k,round(v),{part:percentage(v),unité:'m²'})))
    }
    case 'landFiling':return book('Historique des versions · '+d.phase,...rows(type,true).filter(x=>same(x.phase,d.phase)).map(x=>entry(x.version,x.result,{date:x.filed,référence:x.reference,motif:x.reason||'Sans objet'})))
    case 'landPlan':{
      const phase=plots.filter(l=>same(l.phaseCode,d.phase))
      const affected=split(d.impacted)
      return book('Emprise du plan '+d.phase,entry(d.version,d.approval,{avis:d.opinion,début:d.start,fin:d.end||'Sans terme',
        lots:phase.length,surface:round(total(phase,l=>l.area)),litige:d.dispute}),
        ...affected.map(k=>entry(k,phase.find(l=>same(code(l),k))?.id||'À identifier',{précédent:d.previous||'Non précisé'})))
    }
    case 'landHandover':return book('Travaux à reprendre',entry('Constat',d.date,{tranche:d.phase}),...split(d.pending).map(s=>entry(s,d.assigneeName,{échéance:d.deadline,joursRestants:days(today,d.deadline)})))
    case 'lotSeries':{
      if(n===259){
        const block=plots.filter(l=>same(l.blockCode,d.prefix))
        return book('Stock actif par statut',...['Disponible','Réservé','Vendu'].map(s=>{
          const rows=block.filter(l=>l.status===s)
          return entry(s,rows.length,{surface:round(total(rows,l=>l.area)),valeurFCFA:total(rows,l=>l.price)})
        }))
      }
      return book('Série à matérialiser',...result.values.Codes.split(', ').map((k,i)=>entry(k,d.size,{rang:i+1,prix:d.price,unité:'m²',cumul:round((i+1)*d.size)})))
    }
    case 'lotEligibility':{
      const amount=Math.round(rate(d)*row.area)
      return book('Fiche de grille · '+code(row),entry('Usage',d.requested,{admis:d.use,marge:round(d.width-d.minimum)}),
        entry('Destination',d.allocation,{bénéficiaire:d.partner||'Public',début:d.start,fin:d.end||'Sans terme'}),
        entry('Prix de référence',amount,{tarif:rate(d),supplément:amount-Math.round(row.area*d.rate),échéance:d.rateTo||'Sans terme'}))
    }
    case 'lotRework':{
      const selected=[row,...split(d.others).map(v=>plots.find(l=>same(l.blockCode,row.blockCode)&&same(l.number,v)))]
      return book('Lots engagés dans le regroupement',...selected.map(l=>entry(code(l),l.area,{lot:l.id,part:round(100*l.area/decimal(d.output)),unité:'m²'})))
    }
    case 'lotReferences':return book('Limites proposées des lots enfants',...split(d.children).map(s=>{
      const [number,v]=s.split(':')
      return entry(number.trim(),decimal(v),{part:round(100*decimal(v)/row.area),parent:id})
    }))
    case 'siteMeasurement':{
      if(n===261)return book('Lots desservis',...split(d.lots,',').map(s=>{
        const lot=plots.find(l=>same(l.number,s)||same(code(l),s))
        return entry(code(lot),lot.id,{surface:lot.area,tronçon:d.section})
      }))
      let cumulative=0
      const measurements=records(type,true).filter(f=>same(f.details.section,d.section)&&f.details.work===d.work).sort((a,b)=>a.id-b.id)
      return book(d.work+' · '+d.section,...measurements.map(({details:x})=>{
        cumulative+=x.measured
        return entry(x.reference,x.validated,{unité:({'Débroussaillage':'m²',Terrassement:'m³',Voirie:'m'})[x.work],
          écart:round(x.measured-x.validated),cumulMesuré:round(cumulative),supplément:round(Math.max(0,cumulative-d.planned)),
          ordre:x.order||'Sans objet',visa:x.visa||'Sans objet'})
      }))
    }
    case 'siteReception':{
      const tasks=[entry('Eau',d.water,{suite:d.water==='Branchement individuel'?'Contrôlé':'Vérifier le branchement'}),
        entry('Électricité',d.power,{suite:d.power==='En service'?'Contrôlé':'Vérifier la mise en service'}),
        entry('Drainage',d.defect||d.drain,{suite:d.cleared?'Levée':d.defect?'Reprise requise':'Contrôlé',
          jours:days(d.received,d.cleared||today),preuve:d.proof||'Sans objet'})]
      return book('Réception de '+d.section,...(n===266?[tasks[0]]:n===267?[tasks[1]]:n===265?[tasks[2]]:tasks))
    }
    case 'siteAccess':{
      const history=rows(type,true).filter(x=>same(x.code,d.code)).sort((a,b)=>a.effective.localeCompare(b.effective)||Number(a.status==='Fermé')-Number(b.status==='Fermé'))
      return book('Historique des accès · '+d.code,...history.map((x,i)=>entry(x.effective,x.status,{durée:history[i+1]?days(x.effective,history[i+1].effective):'En cours'})))
    }
    case 'siteTask':{
      const chain=[d],tasks=rows()
      while(chain[0].depends){
        const prev=tasks.find(x=>same(x.task,chain[0].depends))
        check(prev&&!chain.includes(prev),'Chaîne de tâches incohérente.')
        chain.unshift(prev)
      }
      let delay=0
      return book('Ordonnancement',...chain.map((x,i)=>entry(x.task,i+1,{météo:x.weather,autres:x.other,cumulJours:delay+=x.weather+x.other})))
    }
    case 'siteComparison':return book('Coût du poste · '+d.item,...[d.priceA,d.priceB].map((v,i)=>
      entry(i?'B':'A',v==null?'Non chiffré':Math.round(d.quantity*v),{quantité:d.quantity,prixUnitaire:v??'À demander'})))
    case 'sitePayment':case 'siteRelease':{
      const statements=rows('sitePayment',true).filter(x=>same(x.contract,d.contract))
      return book('Décomptes cumulés · '+d.contract,...statements.map(x=>{
        const held=Math.round(x.gross*x.rate/100),payable=x.gross-held-x.paid
        return entry(x.reference,n===273?payable:held,{brut:x.gross,retenue:held,réglé:x.paid,netRestant:payable,
          libération:n===278&&same(x.reference,d.reference)?d.visa:'Non demandée'})
      }))
    }
    case 'siteAllocation':{
      const costs=new Map(split(d.directCosts).map(s=>s.split(':').map(Number)))
      const area=total(plots,l=>l.area)
      let covered=0,allocated=0
      return book('Coûts au m² · '+d.invoice,...plots.sort((a,b)=>a.id-b.id).map(l=>{
        covered+=l.area
        const next=Math.round(d.amount*covered/area),shared=next-allocated,direct=costs.get(l.id)||0
        allocated=next
        return entry(code(l),n===275?shared:shared+direct,{lot:l.id,commun:shared,direct,part:round(l.area*100/area),coûtAuM2:unitPrice(shared+direct,l.area)})
      }))
    }
    default:check(false,'Registre foncier inconnu.')
  }
}

const tracked=f=>active(f)&&/^EX(?:1[6-9]\d|2[0-7]\d)$/.test(f.originEx)
const grouped=(f,lot)=>f.originEx==='EX253'&&f.application.automation.entries.some(e=>e.lot===lot.id)
const urbanBlock=f=>['EX168','EX180'].includes(f.originEx)

// Réutiliser les mêmes contraintes pour l'inventaire et les engagements.
// Une offre signée porte son propre montant. Une réservation antérieure
// conserve le prix convenu, même lorsque la grille a changé depuis.
function blockReason(f,lot,today,project,{reserved=false,price=lot.price,buyer}={}){
  const d=f.details
  if(grouped(f,lot))return 'Regroupement en cours sur ce lot'
  if(f.linkedId===lot.id){
    if(['EX249','EX250'].includes(f.originEx)&&d.allocation!=='Offre publique'&&(!d.end||d.end>=today))
      return 'Lot affecté à un bénéficiaire hors offre publique'
    if(urbanBlock(f)&&(!key(lot.blockCode)||!same(d.block,lot.blockCode)))
      return 'Îlot manquant ou différent du dossier urbain. Vérifiez la fiche avant diffusion'
    if(f.originEx==='EX177'&&buyer!==undefined&&!split(d.buyers).map(Number).includes(buyer))
      return 'Acquéreur absent de la feuille de signatures'
    if(['EX256','EX257'].includes(f.originEx)){
      if(reserved){
        if(price!==lot.price)return 'Prix différent de la réservation ferme'
      }else if(valid(d,today)){
        if(d.rateTo&&today>d.rateTo)return 'Grille tarifaire échue'
        if(price!==Math.round(rate(d)*lot.area))return 'Prix incompatible avec la grille en suivi'
      }
    }
  }
  if(f.caseType==='landPlan'&&f.linkedId===lot.developmentId&&same(d.phase,lot.phaseCode)&&valid(d,today)&&
    !same(project?.planVersion,d.version))return 'Version courante différente du plan de tranche'
}

export function blockedByLand(lot,ctx){
  const project=ctx.state.developments?.find(p=>p.id===lot.developmentId)??ctx.get?.('developments',lot.developmentId)
  return ctx.state.caseFiles.some(f=>tracked(f)&&blockReason(f,lot,ctx.today,project))
}


// Les avis appliqués restent opposables pendant leur suivi. Une nouvelle pièce
// peut être préparée librement. Les incohérences doivent être résolues avant visa.
const unordered=s=>JSON.stringify(split(s).map(key).sort())
// L'activation ouvre le suivi. Un visa postérieur peut déjà avoir remplacé
// la pièce, même si ce nouveau dossier n'a pas encore été activé.
function checkLatest(row,activeFiles,ctx,requireFor){
  const {caseType,details:x}=row
  if(caseType!=='ruralPacket'&&caseType!=='landPlan')return
  const related=f=>f.linkedId===row.linkedId&&f.id!==row.id&&f.stage==='approved'
  if(caseType==='ruralPacket'){
    const matches=f=>related(f)&&f.caseType==='ruralInquiry'&&same(f.details.request,x.request)
    const source=activeFiles.find(matches)
    if(!source)return
    const pv=latestInquiry(ctx.state.caseFiles.filter(matches).map(f=>f.details),x.request)
    requireFor(source,pv?.end&&pv.result,'Attendre le procès-verbal signé et la fin de publicité')
  }else if(x.previous){
    const earlier=f=>related(f)&&f.caseType==='landPlan'&&same(f.details.phase,x.phase)&&
      f.details.end&&f.details.end<x.start
    const source=activeFiles.find(earlier)
    if(!source)return
    const previous=ctx.state.caseFiles.filter(earlier).sort((a,b)=>b.details.end.localeCompare(a.details.end))[0]
    requireFor(source,same(x.previous,previous.details.version),
      'Plan rectificatif sans continuité de version. Dernier plan visé de la tranche : '+previous.details.version)
  }
}

function followup(f,row,ctx,requireFor){
  const d=f.details,x=row.details,t=row.caseType
  const insist=(ok,msg)=>requireFor(f,ok,msg)
  const unchanged=(fields,msg)=>insist(fields.every(k=>same(d[k],x[k])),msg)
  const sameLot=f.linkedId===row.linkedId
  if(!sameLot||f.id===row.id)return
  if(t==='landPlan'&&f.caseType==='landFiling'&&same(d.phase,x.phase)&&same(d.version,x.version)){
    const decision=ctx.state.caseFiles.some(c=>c.caseType==='landFiling'&&c.linkedId===f.linkedId&&
      c.stage==='approved'&&same(c.details.phase,d.phase)&&same(c.details.version,d.version)&&
      c.details.result==='Accepté'&&same(c.details.decision,x.approval))
    insist(decision,'Version déposée en attente ou refusée. Une décision favorable concordante est requise')
  }
  if(t!==f.caseType)return
  switch(t){
    case 'urbanCheck':
      unchanged(['created'],'Date de création du lotissement contradictoire')
      if(same(d.approval,x.approval)){
        unchanged(['perimeter'],'Périmètre différent pour la même approbation')
        insist(unordered(x.blocks)===unordered(d.blocks),'Liste des îlots différente pour cette décision')
      }
      if(same(d.query,x.query)){
        row.metrics['Écart de consultation avec le dossier '+f.id]=days(d.queryDate,x.queryDate)+' j'
        if(x.queryDate<d.queryDate)row.metrics['Actualisation SIGFU']='Historique seulement · consultation plus récente déjà enregistrée'
      }
      if(same(d.adu,x.adu))unchanged(['beneficiary','lot'],'Bénéficiaire ou lot différent sur la même ADU')
      break
    case 'urbanDeposit':
      if(same(d.response,x.response)){
        unchanged(['villageTitle'],'Intitulé modifié pour la même pièce historique')
        unchanged(['received','requested'],'La chronologie de la réponse foncière est contradictoire')
        unchanged(['supplement'],'État du complément différent pour la même réponse')
        unchanged(['deposit'],'Une même réponse foncière est déjà rattachée à un autre dépôt')
      }
      break
    case 'urbanDeed':
      if(same(d.deposit,x.deposit))unchanged(['reference'],'Acte différent pour le même récépissé')
      if(same(d.reference,x.reference)){
        unchanged(['issued','holder','area'],'Date, titulaire ou surface contradictoire pour le même acte')
        if(d.charge==='Mainlevée vérifiée')unchanged(['charge','proof'],'Conserver la preuve de mainlevée examinée')
        const stages=['Non engagée','Dépôt','Accomplie']
        insist(stages.indexOf(x.publication)>=stages.indexOf(d.publication),'Régression de la formalité de publicité')
      }
      break
    case 'urbanMutation':
      if(same(d.proof,x.proof))insist(unordered(x.buyers)===unordered(d.buyers)&&unordered(x.sellers)===unordered(d.sellers),
        'Ces pouvoirs ont été contrôlés pour une autre liste de parties')
      break
    case 'ruralRights':
      if(same(d.certificate,x.certificate)){
        unchanged(['kind','village'],'Type ou territoire différent pour le même certificat')
        insist(unordered(d.holders)===unordered(x.holders),'Titulaires différents pour le même certificat')
        if(d.membersDate===x.membersDate)unchanged(['group'],'Groupement différent sur la même liste datée')
        const stages=['Non engagée','En cours','Achevée']
        insist(stages.indexOf(x.registration)>=stages.indexOf(d.registration),'Immatriculation déjà plus avancée')
        if(d.registrationRef)unchanged(['registrationRef'],'Immatriculation différente pour ce certificat')
        if(d.objection==='Résolue')insist(x.objection!=='Aucune','La conciliation antérieure doit rester signalée')
        if(same(d.opinion,x.opinion))unchanged(['operator'],'Exploitant modifié. Réexaminer la portée de l’avis')
      }
      break
    case 'ruralClaim':
      insist(!(same(d.parcel,x.parcel)&&same(d.claimant,x.claimant)&&same(d.right,x.right)&&d.filed===x.filed),
        'Prétention déjà inscrite ce jour pour cette partie. Rattacher les pièces au même dossier')
      break
    case 'ruralUse':
      if(same(d.agreement,x.agreement)&&d.start<=x.end&&x.start<=d.end)
        unchanged(['operator','start','end','share','rent'],'Conditions différentes pour le même contrat agricole sur la même période')
      break
    case 'ruralInquiry':
      if(same(d.request,x.request)){
        insist(x.visit>=d.visit,'Reconnaissance antérieure au procès-verbal en suivi')
        if(same(d.report,x.report)){
          if(d.signed==='Oui')insist(x.signed==='Oui','Le procès-verbal signé ne peut redevenir provisoire')
          if(x.visit===d.visit)insist(unordered(x.actors)===unordered(d.actors)&&unordered(x.neighbors)===unordered(d.neighbors),
            'Qualités ou présences contradictoires sur la même reconnaissance signée')
          if(d.end)unchanged(['start','end'],'Publicité achevée. Conserver ses dates constatées')
        }
      }
      break
    case 'ruralPacket':
      insist(!(same(d.request,x.request)&&same(d.recipient,x.recipient)),'Bordereau déjà en suivi pour ce destinataire et cette demande')
      break
    case 'landSurvey':
      if(same(d.visa,x.visa))unchanged(['crs','points','source','accuracy'],'Même référence de visa pour deux relevés différents')
      break
    case 'landAgreement':
      if(same(d.agreement,x.agreement))unchanged(['contributor','builder','obligations','tasks','inKind','advance','surveyor','other'],
        'Convention en suivi. Référencer un avenant pour modifier les obligations ou le financement')
      break
    case 'landPlan':
      if(same(d.phase,x.phase)){
        if(same(d.approval,x.approval))unchanged(['version'],'Décision déjà rattachée à une autre version de cette tranche')
      }
      break
    case 'landHandover':
      if(same(d.reference,x.reference)){
        unchanged(['phase','date'],'Référence du procès-verbal déjà utilisée pour une autre réception')
        insist(unordered(d.pending)===unordered(x.pending),'Réserves modifiées sur le même procès-verbal')
      }
      break
    case 'lotSeries':
      if(f.originEx==='EX259'&&same(x.prefix,d.prefix)){
        const block=ctx.state.lots.filter(l=>l.developmentId===row.linkedId&&l.status!=='Inactif'&&same(l.blockCode,d.prefix))
        for(const e of f.application.automation.entries){
          const count=block.filter(l=>l.status===e.label).length
          row.metrics['Écart depuis inventaire '+f.id+' · '+e.label]=String(count-e.value)
        }
      }
      break
    case 'siteMeasurement':
      if(same(d.section,x.section)&&d.work===x.work){
        const ids=s=>split(s,',').map(k=>ctx.state.lots.find(l=>l.developmentId===row.linkedId&&l.status!=='Inactif'&&
          (same(l.number,k)||same(code(l),k)))?.id).sort()
        insist(JSON.stringify(ids(d.lots))===JSON.stringify(ids(x.lots)),'Périmètre des lots différent sur le même poste du tronçon')
        if(d.order&&same(d.order,x.order))unchanged(['visa'],'Visa contradictoire pour le même ordre de service')
        const previous=ctx.state.caseFiles.filter(c=>c.id!==row.id&&c.caseType===t&&c.linkedId===row.linkedId&&
          (c.stage==='approved'||c.stage==='archived'&&c.approvedBy)&&same(c.details.section,x.section)&&c.details.work===x.work)
        const measured=x.measured+total(previous,c=>c.details.measured)
        row.metrics['Reste à mesurer']=String(Math.max(0,round(x.planned-measured)))+' '+({'Débroussaillage':'m²',Terrassement:'m³',Voirie:'m'})[x.work]
        row.metrics['Attachements cumulés']=String(previous.length+1)
      }
      break
    case 'siteReception':
      if(same(d.section,x.section)&&x.received===d.received){
        unchanged(['power','water','drain','defect'],'Constats différents pour la même réception. Dater le nouveau constat')
        if(d.cleared)unchanged(['cleared','proof'],'La levée documentée ne peut être effacée')
      }
      break
    case 'siteAccess':
      if(same(d.code,x.code)&&d.status==='Fermé'&&x.status==='Ouvert')
        row.metrics['Interruption depuis la fermeture '+f.id]=days(d.effective,x.effective)+' j'
      break
    case 'siteTask':
      if(same(d.task,x.depends)){
        const delay=f.application.automation.entries.at(-1).cumulJours+x.weather+x.other
        insist(Number.isSafeInteger(delay),'Retard cumulé hors limites')
        row.metrics['Chaîne du chantier']=[...f.application.automation.entries.map(e=>e.label),x.task].join(' → ')
        row.metrics['Retard de la chaîne']=delay+' j'
      }
      break
    case 'siteComparison':
      if(same(d.item,x.item)&&x.quantity===d.quantity){
        const a=x.priceA??d.priceA,b=x.priceB??d.priceB
        if(a!=null&&b!=null){
          row.metrics['Écart consolidé (FCFA)']=String(Math.abs(Math.round(a*d.quantity)-Math.round(b*d.quantity)))
          row.metrics['Comparatif antérieur']='Dossier '+f.id
        }
      }
      break
    case 'sitePayment':
      if(same(x.contract,d.contract)){
        if(same(x.clause,d.clause))unchanged(['rate'],'Taux de retenue différent pour une même clause')
        row.metrics['Variation du brut depuis le dossier '+f.id]=String(x.gross-d.gross)+' FCFA'
        row.metrics['Règlements supplémentaires depuis le dossier '+f.id]=String(x.paid-d.paid)+' FCFA'
      }
      break
    case 'siteRelease':
      insist(!same(x.visa,d.visa),'Le visa de libération est déjà affecté à une situation')
      break
  }
}

// Gardes additionnelles pendant le suivi. Les contrôles historiques du stock
// et les contraintes des visas restent indépendants après clôture.
export function guard(kind,row,old,ctx){
  if(!row||!['lots','developments','caseFiles'].includes(kind))return
  const {today,check}=ctx,files=ctx.state.caseFiles.filter(tracked)
  const requireFor=(f,condition,message)=>check(condition,message+' · '+f.originEx+' / dossier '+f.id,409)
  if(kind==='developments'){
    if(!old)return
    for(const f of files.filter(c=>c.linkedId===row.id)){
      const d=f.details
      if(['landBalance','landSurvey','landTitles'].includes(f.caseType))
        requireFor(f,old.area===row.area,'Surface liée à un bilan ou un relevé en suivi')
      if(f.caseType==='landBalance')requireFor(f,(row.roadArea||0)<=d.roads&&(row.facilityArea||0)<=d.equipment,'Emprise supérieure au bilan')
      if(f.caseType==='landFiling'&&same(row.planVersion,d.version)&&row.visa&&old.visa!==row.visa){
        const approved=ctx.state.caseFiles.some(c=>c.linkedId===row.id&&c.caseType==='landFiling'&&c.stage==='approved'&&
          same(c.details.version,d.version)&&same(c.details.phase,d.phase)&&c.details.result==='Accepté')
        requireFor(f,approved,'Version du plan déposée sans décision favorable pour la tranche '+d.phase)
      }
      if(f.caseType.startsWith('rural'))requireFor(f,old.regime===row.regime,'Instruction rurale en cours')
    }
    return
  }
  const selling=kind==='caseFiles'
  if(selling&&['review','approved'].includes(row.stage)){
    checkLatest(row,files,ctx,requireFor)
    for(const f of files)followup(f,row,ctx,requireFor)
  }
  if(selling&&(!['review','approved'].includes(row.stage)||!['salesOption','salesOffer','salesListing','deedClosing'].includes(row.caseType)))return
  const offer=selling&&row.caseType==='salesOffer'
  if(offer&&row.details.decision!=='Acceptée')return
  const targets=selling?[ctx.get('lots',row.linkedId),...(row.caseType==='salesOption'?split(row.details.others,/[,;\n]/).map(id=>ctx.get('lots',Number(id))):[])]:[row]
  for(const lot of targets){
    const engage=selling||(['Réservé','Vendu'].includes(lot.status)&&old?.status!==lot.status)
    const changed=!selling&&old&&['developmentId','number','blockCode','phaseCode','area'].some(k=>old[k]!==lot[k])
    const project=ctx.get('developments',lot.developmentId)
    for(const f of files){
      const d=f.details,n=Number(f.originEx.slice(2))
      if(engage){
        const issue=blockReason(f,lot,today,project,{
          reserved:(selling?lot.status:old?.status)==='Réservé',
          price:offer?row.details.price:lot.price,buyer:selling?row.details.buyer:lot.clientId
        })
        if(issue)requireFor(f,false,issue)
      }
      if(changed&&grouped(f,lot))requireFor(f,false,'Regroupement en cours sur ce lot')
      if(f.linkedId===lot.id&&(f.caseType.startsWith('urban')||['lotEligibility','lotReferences'].includes(f.caseType))){
        const live=f.caseType!=='lotEligibility'||!d.end||d.end>=today
        if(live&&changed){
          const correction=urbanBlock(f)&&!key(old.blockCode)&&same(lot.blockCode,d.block)&&
            ['developmentId','number','phaseCode','area'].every(k=>old[k]===lot[k])
          requireFor(f,correction,'Référence ou emprise sous contrôle')
        }
      }
      if(!selling&&n===254&&(!old||changed)){
        const parent=ctx.state.lots.find(l=>l.id===f.linkedId)
        // La division autorisée retire le parent dans la même transaction
        // avant de matérialiser les enfants. Ne pas bloquer sa propre écriture.
        const executing=parent?.status==='Inactif'&&parent.divisionFileId===f.id
        if(parent&&!executing&&parent.developmentId===lot.developmentId&&same(parent.blockCode,lot.blockCode))
          requireFor(f,!f.application.automation.entries.some(e=>same(e.label,lot.number)),'Numéro réservé à un enfant de la division')
      }
      if([275,279].includes(n)&&changed&&f.application.automation.entries.some(e=>e.lot===lot.id))
        requireFor(f,old.area===lot.area&&old.developmentId===lot.developmentId,'Surface utilisée pour ventiler la facture '+d.invoice)
      if(f.linkedId!==project.id)continue
      if(selling)continue
      if(n===241&&(!old||changed)){
        const k=key(lot.blockCode)+'-'+key(lot.number)
        requireFor(f,!split(d.skip).some(x=>same(x,k)||same(x,lot.number)),'Code réservé hors série')
        if(f.application.automation.entries.some(e=>same(e.label,k)||same(e.label,lot.number)))
          requireFor(f,d.size===lot.area&&d.price===lot.price,'Lot différent du bon de numérotation')
      }
      if(f.caseType==='landBalance'&&(!old||changed)){
        const others=ctx.state.lots.filter(l=>l.developmentId===project.id&&l.id!==lot.id&&l.status!=='Inactif')
        requireFor(f,round(total(others,l=>l.area)+lot.area+d.green+d.equipment+d.roads)<=project.area,'Réserves de voirie, équipements et espaces verts à préserver')
      }
    }
  }
}
