// Les registres se fondent sur les données disponibles au moment de la confirmation.
// Les blocages temporaires suivent le dossier ouvert, jamais une copie exportée.
const norm=v=>String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()
const terms=v=>[...new Set(String(v||'').split(',').map(norm).filter(Boolean))]
const span=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000
const shift=(a,n)=>new Date(Date.parse(a)+n*86400000).toISOString().slice(0,10)
const month=(s,i)=>new Date(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1+i,1)).toISOString().slice(0,7)
const round=v=>Math.round(v*10000)/10000
const line=(label,value,extra)=>({label:String(label),value,...extra})
const book=(register,entries)=>({register,entries})
const open=c=>c.stage==='approved'&&c.application?.automation&&!c.application.closed
const issue=(d,area)=>d.decision==='Refusée'||round(area-d.easement)<d.minimum||
  d.networkRequired==='Oui'&&d.network!=='Raccordé'||d.proofRequired==='Oui'&&d.proof!=='Contrôlée'
const withdrawn=(files,id)=>files.some(c=>c.caseType==='tenantWithdrawal'&&c.details.file===id&&
  (c.stage==='approved'||c.stage==='archived'&&c.approvedBy))

export function guard(kind,row,old,ctx){
  if(!row||!['caseFiles','lots','visits','leases','properties'].includes(kind))return
  if(kind==='caseFiles'&&!['review','approved'].includes(row.stage))return
  if(kind==='lots'&&(row.status!=='Vendu'||old?.status==='Vendu'&&old.clientId===row.clientId))return
  if(kind==='visits'&&old){
    const changed=['date','propertyId','clientId','leaseId','type','status'].some(k=>old[k]!==row[k])
    if(!changed)return
    // Les consignes sont des lignes réservées. Une réaffectation ne doit jamais
    // conserver celles du précédent client, même si le suivi est clos.
    const previous=String(old.notes||'').split(/\r?\n/).filter(line=>/^\[Visite · dossier \d+\] /.test(line))
    if(previous.length&&row.notes){
      const manual=row.notes.split(/\r?\n/).map(line=>{
        const instruction=previous.find(p=>line.startsWith(p))
        return instruction?line.slice(instruction.length):line
      }).join('\n').trim()
      if(manual)row.notes=manual
      else delete row.notes
    }
  }
  if(kind==='visits'&&row.status==='Annulée')return
  if(kind==='leases'&&old&&['propertyId','tenantId','start','end'].every(k=>old[k]===row[k]))return
  const files=ctx.list('caseFiles')
  const active=files.filter(open)
  const block=(c,msg)=>ctx.check(false,msg+' Consultez le suivi du dossier n° '+c.id+'.',409)
  if(kind==='visits'){
    if(row.type==='Entrée')for(const c of active){
      if(c.originEx==='EX113'&&c.linkedId===row.propertyId&&row.clientId===c.details.candidate&&
        ctx.list('leases').some(l=>l.propertyId===row.propertyId&&l.tenantId!==row.clientId&&l.start<=row.date&&row.date<=l.end))
        block(c,'Logement encore occupé à la date de la visite d’entrée.')
    }
    if(row.status!=='Planifiée')return
    visitInstructions(row,ctx,active)
    if(row.type!=='Entrée')return
  }else followUp(kind,row,old,ctx,files,active,block)
  if(kind==='caseFiles'&&row.caseType==='salesSelection'){
    const ids=new Set(String(row.details.lots).split(/[,;\n]/).map(Number))
    for(const c of active){
      if(c.originEx==='EX097'&&c.linkedId===row.linkedId&&c.details.paused==='Oui')block(c,'Recherche en veille.')
      if(['EX083','EX084','EX085','EX098'].includes(c.originEx)&&ids.has(c.linkedId)&&c.details.buyer===row.linkedId&&
        issue(c.details,ctx.get('lots',c.linkedId).area))block(c,'La parcelle ne répond pas à la sélection de cet acheteur.')
    }
  }
  if(kind==='lots'||kind==='caseFiles'&&row.caseType==='deedClosing'&&row.details.act){
    const id=kind==='lots'?row.id:row.linkedId,buyer=kind==='lots'?row.clientId:row.details.buyer
    for(const c of active)if(c.originEx==='EX092'&&c.linkedId===id&&c.details.buyer===buyer&&
      [c.details.signed,c.details.jointSigned].includes('Non'))block(c,'Signatures des acquéreurs incomplètes.')
  }
  if(kind==='visits'||kind==='leases')for(const c of active){
    if(c.linkedId!==row.propertyId)continue
    if(c.originEx==='EX136'){
      const start=kind==='leases'?row.start:row.date
      const end=kind==='leases'?row.end:row.date
      if(start<=c.details.end&&end>=c.details.start)
        block(c,kind==='leases'?'Bail incompatible avec la fermeture pour travaux.':'Entrée impossible pendant les travaux.')
      continue
    }
    if(kind!=='leases'||!['EX117','EX118'].includes(c.originEx))continue
    const app=c.originEx==='EX117'?c:files.find(a=>a.id===c.details.application&&a.stage==='approved'&&a.caseType==='tenantApplication')
    if(!app||withdrawn(files,app.id))continue
    const d=app.details
    if(d.decision==='Admise'&&(d.holdUntil||d.wanted)>=ctx.today&&row.start<=d.wanted&&d.wanted<=row.end&&row.tenantId!==d.candidate)
      block(c,'Entrée déjà réservée pour une autre candidature.')
  }
}

export function automate(file,ctx,result){
  const {state:s,today}=ctx,{linkedId:id,details:d}=file,n=+file.originEx.slice(2)
  const approved=type=>s.caseFiles.filter(c=>c.caseType===type&&c.stage==='approved')
  const linked=type=>approved(type).filter(c=>c.linkedId===id)
  const source=key=>ctx.get('caseFiles',key)
  const lot=key=>ctx.get('lots',key)
  const property=key=>ctx.get('properties',key)
  const leases=key=>s.leases.filter(l=>l.propertyId===key)
  const visits=key=>s.visits.filter(v=>v.propertyId===key&&v.status==='Planifiée')
  const projectLots=()=>s.lots.filter(l=>l.developmentId===id&&l.status!=='Inactif')
  const applications=()=>approved('tenantApplication').filter(c=>!withdrawn(s.caseFiles,c.id)&&['Admise','En étude'].includes(c.details.decision))
  const occupied=(key,when)=>leases(key).some(l=>l.start<=when&&when<=l.end)||
    approved('chargeClosure').some(c=>c.linkedId===key&&c.details.start<=when&&when<=c.details.end)
  const moneyPlan=(x,label)=>line(label,x.price+x.fees,{apport:x.available,emprunt:Math.max(0,x.price+x.fees-x.available),solde:x.budget-x.price-x.fees})
  switch(n){
    case 81:case 82:case 97:{
      const paused=result.values.Recherche==='En veille'
      const projects=new Map(s.developments.map(p=>[p.id,norm(p.city)]))
      const exclusions=new Set(approved('buyerParcel').filter(c=>c.details.buyer===id&&c.details.decision==='Refusée').map(c=>c.linkedId))
      const pool=paused?[]:s.lots.filter(l=>l.price>0&&l.price<=d.budget&&l.area>=d.minimum&&!exclusions.has(l.id)&&globalThis.prospectSales.available(l,s,today))
      return book(({81:'Rendement et proximité par commune',82:'Couverture du budget par commune',97:'Périmètre des recherches suspendues'})[n],terms(d.cities).map(city=>{
        const offers=pool.filter(l=>projects.get(l.developmentId)===city).sort((a,b)=>a.price-b.price)
        const first=offers[0]
        return line(city,offers.length,{état:paused?'Suspendu':'Actif',minimum:first?.price??'Aucune offre',
          ...(d.purpose==='Résidence'?{proximité:d.residentialNeed||'À qualifier'}:{revenuAnnuelCible:first&&d.targetYield!=null?Math.ceil(first.price*d.targetYield/100):'À calculer'})})
      }))
    }
    case 83:case 84:case 85:case 98:{
      const l=lot(id),area=round(l.area-d.easement)
      const prior=approved('buyerParcel').filter(c=>c.details.buyer===d.buyer&&c.linkedId===id).sort((a,b)=>a.id-b.id)
      if(n===98)return book('Journal des choix de l’acquéreur',prior.map(c=>line('Lot '+id+' · acheteur '+d.buyer,c.details.decision,{dossier:c.id,motif:c.details.reason||'Sans refus'})))
      const lines=[line('Surface nette (m²)',area,{marge:round(area-d.minimum),coûtUtile:Math.round(l.price/area)}),
        line('Réseau',d.network,{conforme:d.networkRequired!=='Oui'||d.network==='Raccordé'?'Oui':'Non'}),
        line('Pièce',d.proof,{conforme:d.proofRequired!=='Oui'||d.proof==='Contrôlée'?'Oui':'Non'})]
      return book('Conditions de mise en sélection · lot '+id,[lines[n-83],line('Proposition à l’acheteur '+d.buyer,issue(d,l.area)?'Bloquée':'À examiner')])
    }
    case 86:case 87:case 88:case 96:case 99:case 100:{
      const cost=d.price+d.fees
      if(n===86)return book('Consommation de l’enveloppe',[line('Prix',d.price,{reste:d.budget-d.price}),line('Frais',d.fees,{reste:d.budget-cost})])
      if(n===87)return book('Apports à justifier',[line('Annoncé',d.declared,{nonMobilisé:d.declared-d.available}),line('Mobilisable',d.available,{nonReçu:d.available-d.received}),line('Reçu déclaré',d.received,{resteSurCoût:cost-d.received})])
      if(n===88)return book('Scénarios de crédit',[moneyPlan(d,'Apport mobilisable'),moneyPlan({...d,available:d.received},'Apport déjà reçu')])
      if(n===96)return book('Prix de contre-proposition',[moneyPlan(d,'Offre actuelle'),moneyPlan({...d,price:Math.min(d.price,Math.max(0,d.budget-d.fees))},'Prix compatible hors frais')])
      if(n===99){
        const chain=[],seen=new Set()
        for(let c=file;c;c=c.details.prior?source(c.details.prior):null){
          ctx.check(!seen.has(c.id)&&c.linkedId===id&&c.caseType==='buyerBudget','Historique de financement incohérent.',409)
          seen.add(c.id)
          chain.unshift(moneyPlan(c.details,'Scénario '+c.id))
        }
        return book('Évolution de l’enveloppe',chain)
      }
      const capital=Math.max(0,cost-d.available)
      return book('Durée minimale hors intérêts',[['Plafond',d.limit],['Pic prévu',d.peak]].map(([label,p])=>line(label,p||'À définir',{mois:p?Math.ceil(capital/p):'Indéterminé',capital})))
    }
    case 89:case 90:case 91:{
      const pending=d.status!=='Déblocage confirmé'
      const lines=[line('Déblocage',pending?'Attendre':'Rapprocher',{référence:d.funding||d.bank}),
        line('Attestation',d.expiry&&d.expiry>=today?'Surveiller':'Renouveler',{relance:d.expiry?shift(d.expiry,-7):today}),
        line('Expertise',d.expertise==='Manquante'?'Commander':'Classer',{blocage:d.expertise==='Manquante'?'Oui':'Non'})]
      return book('Diligences du prêt '+d.bank,[lines[n-89],...lines.filter((_,i)=>i!==n-89)])
    }
    case 92:case 93:case 94:{
      const parties=[[d.buyer,d.signed],...(d.joint?[[d.joint,d.jointSigned]]:[])]
      const entries=parties.map(([key,ok])=>line('Acquéreur '+key,ok==='Oui'?'Signé':'Relancer',{paiement:key===d.payer?'Oui':'Non'}))
      if(!parties.some(([key])=>key===d.payer))entries.push(line('Payeur '+d.payer,'Sans droit acquis'))
      if(d.agent)entries.push(line('Représentant '+d.agent,d.power,{contrôle:'Vérifier le périmètre du pouvoir'}))
      return book(({92:'Circuit de signature',93:'Séparation des rôles et des fonds',94:'Mandataires à contrôler'})[n],entries)
    }
    case 95:return book('Prix ramenés à 100 m²',[d.first,d.second].map(key=>{
      const c=source(key),l=lot(c.linkedId),area=l.area-(d.basis==='Brute'?0:c.details.easement)
      return line('Lot '+l.id,Math.round(100*l.price/area),{base:d.basis,surface:area,prix:l.price})
    }))
    case 101:case 116:{
      const queue=applications().filter(c=>n===101?c.details.candidate===d.candidate:c.linkedId===id&&c.details.decision==='En étude'&&c.details.candidate!==source(d.file).details.candidate).sort((a,b)=>a.id-b.id)
      return book(n===101?'Rapprochement des candidatures du ménage':'Liste de rappel après désistement',queue.length?queue.map((c,i)=>line('Candidature '+c.id,c.details.wanted,{rang:i+1,logement:c.linkedId,disponibilité:occupied(c.linkedId,c.details.wanted)?'Report':'À confirmer'})):[line('Liste','Vide')])
    }
    case 102:case 103:return book('Répartition des obligations locatives',[line(d.company==='Oui'?'Employeur':'Preneur',d.candidate,{signature:'Requise',clés:d.occupant?'Non':'Oui'}),...(d.occupant?[line(d.company==='Oui'?'Salarié':'Occupant',d.occupant,{signature:'Non',clés:'Oui'})]:[])])
    case 104:case 105:case 106:{
      // La déclaration ne renseigne aucun mois civil. Garder les positions de saisie,
      // y compris si le dossier est visé ou activé plusieurs mois plus tard.
      const labels=['Dernier mois à la saisie','Mois précédent','Deux mois avant le dernier']
      const register={104:'Périodes à documenter',105:'Justificatifs par période',106:'Solde après charges par période'}
      return book(register[n],[d.recent,d.previous,d.earlier].map((v,i)=>line(labels[i],v??'Non déclaré',{
        solde:v==null?'Indéterminé':v-d.rent-d.charges,contrôle:v==null?'Compléter':d.review||d.proof
      })))
    }
    case 107:return book('Disponibilité à communiquer au bailleur',[line('Entrée demandée',d.wanted,{disponibilité:occupied(id,d.wanted)?'À décaler':'À confirmer',occupation:d.occupant?'Distincte du preneur':'Preneur seul'})])
    case 108:case 109:case 110:case 111:{
      const lease=ctx.get('leases',id),start=[d.from,lease.start].sort()[1],end=[d.until,lease.end].sort()[0]
      if(n===108)return book('Sûretés du bail',[line('Garantie personnelle',d.limit,{nature:'Engagement'}),line('Dépôts enregistrés',s.deposits.filter(x=>x.leaseId===id).reduce((v,x)=>v+x.amount,0),{nature:'Fonds'})])
      if(n===109)return book('Couverture de la période louée',[line('Avant garantie',span(lease.start,start)),line('Sous garantie',span(start,end)+1),line('Après garantie',span(end,lease.end))])
      const calls=linked('tenantGuarantee').filter(c=>norm(c.details.debt)===norm(d.debt)).sort((a,b)=>a.id-b.id)
      let debt=d.amount
      return book(n===110?'Imputation des appels sur la dette':'Ventilation entre garants',calls.map(c=>{
        debt-=c.details.request
        return line('Garant '+c.details.guarantor,c.details.request,{soldeDette:debt,référence:c.details.debt,plafond:c.details.limit})
      }))
    }
    case 112:return book('Suivi des pièces par catégorie',terms(d.required).map(k=>line(k,terms(d.accepted).includes(k)?'Classée':'Relancer')))
    case 113:case 117:case 118:{
      const a=n===118?source(d.application):file,x=a.details,p=property(id)
      const until=x.holdUntil||x.wanted
      const agenda=[line('Entrée',x.wanted,{logement:id,disponibilité:occupied(id,x.wanted)?'Indisponible':'Libre hors options'})]
      if(n===113)agenda.push(line('Report nécessaire',span(x.wanted,result.due),{proposition:result.due}))
      if(n===117)agenda.push(line('Réservation',x.decision==='Admise'?until:'Non admise',{concurrents:applications().filter(c=>c.linkedId===id&&c.id!==a.id).length}))
      if(n===118)agenda.push(line('Brouillon','PROJET-'+id+'-'+a.id,{preneur:x.candidate,logement:id,source:file.id,loyerAnnuel:p.rent*12}))
      return book(({113:'Arbitrage des dates',117:'Protection temporaire de l’entrée',118:'Données de préparation du contrat'})[n],agenda)
    }
    case 114:return book('Comparaison anonyme des dates',[d.first,d.second].map((key,i)=>{
      const x=source(key).details
      return line(i?'B':'A',x.wanted,{disponibilité:occupied(id,x.wanted)?'Report':'À confirmer',type:x.company==='Oui'?'Entreprise':'Particulier'})
    }))
    case 115:return book('Suites de la décision',[line('Candidature '+file.id,d.decision,{motivation:d.reason?'Au dossier':'Non consignée',action:d.decision==='Refusée'?'Examiner la conservation':'Suivre la décision'})])
    case 119:{
      const l=ctx.get('leases',id)
      return book('Jours par colocataire',[line('Sortant '+d.former,span(l.start,d.effective),{début:l.start}),line('Entrant '+d.incoming,span(d.effective,l.end)+1,{début:d.effective})])
    }
    case 120:return book('Agenda de conservation',[line('Clôture',d.closed,{référence:d.file}),line('Examen de conservation',shift(d.closed,d.days),{politique:d.policy,action:'Revue manuelle'})])

    case 121:case 122:case 123:case 124:case 128:{
      const p=property(id)
      if(n===121||n===122){
        const same=approved('unitAddress').filter(c=>norm(c.details.site)===norm(d.site)&&(n===121?norm(c.details.door)===norm(d.door):d.entrance?norm(c.details.entrance)===norm(d.entrance):c.id===file.id))
        return book(n===121?'Index des portes homonymes':'Registre des accès communs',same.map(({linkedId:key,details:x})=>line([x.building,x.floor||'RDC',x.door].join(' / '),key,{entrée:x.entrance||'Privée',occupation:occupied(key,today)?'Indisponible':'Hors bail et travaux'})))
      }
      if(n===123)return book('Feuille de route',[line('Accès',d.entrance||d.site,{niveau:d.use==='Villa basse'?'Plain-pied':d.floor||'RDC',porte:d.door,visites:visits(id).length})])
      if(n===124)return book('Récolement de destination',[line(d.use,p.type,{affectation:['Bureau','Magasin'].includes(d.use)?'Commerce':'Habitation',surface:d.living})])
      return book('Coût annuel par surface',['Bâtie','Utile ou habitable'].map(k=>line(k,round(12*p.rent/(k==='Bâtie'?d.built:d.living)),{baseRetenue:d.basis===k?'Oui':'Non'})))
    }
    case 125:case 126:{
      if(d.mode==='Inclus')return book('Dépendances à remettre avec le logement',[line(d.reference,property(id).name,{logement:id,locationAutonome:'Exclue',baux:leases(id).length})])
      const l=ctx.get('leases',d.separateLease)
      const dates=Array.from({length:12},(_,i)=>month(l.start,i)).filter(m=>m<=l.end.slice(0,7))
      return book('Douze premiers mois du bail autonome',dates.map(m=>{
        const due=m+'-'+String(Math.min(l.dueDay,+shift(month(m+'-01',1)+'-01',-1).slice(-2))).padStart(2,'0')
        return line(m,l.rent,{bail:l.id,annexe:d.reference,échéance:due<l.start||due>l.end?'Prorata à vérifier':due})
      }))
    }
    case 129:return book('Inventaire à rapprocher des visites',[line(d.inventory,d.item,{série:d.serial||'À relever',visitesAprèsContrôle:visits(id).filter(v=>v.date>=d.checked).length,local:property(id).name})])
    case 130:case 131:case 132:{
      const history=approved('unitSupply').filter(c=>c.details.network===d.network&&c.details.effective<=d.effective).sort((a,b)=>a.details.effective.localeCompare(b.details.effective))
      if(n===130){
        const latest=new Map(history.map(c=>[c.linkedId,c.details]))
        return book('Points de desserte actifs à la date de relève',[...latest].filter(([key,x])=>d.meter?norm(x.meter)===norm(d.meter):key===id).map(([key,x])=>line(property(key).name,key,{depuis:x.effective,compteur:x.meter||'Autonome'})))
      }
      if(n===131)return book('Historique de relève',history.filter(c=>c.linkedId===id).map(({details:x},i,a)=>line(x.meter||x.network,x.effective,{fin:a[i+1]?shift(a[i+1].details.effective,-1):'En service',dernierIndex:a[i+1]?.details.lastIndex??'À relever'})))
      return book('Contrôles d’alimentation',(d.network==='Forage'?['Pompe','Qualité de l’eau']:['Contrat','Compteur']).map(label=>line(label,property(id).name,{joursDepuisInstallation:span(d.effective,today)})))
    }
    case 133:return book('Interventions successives',d.last?[1,2,3].map(i=>line('Vidange '+i,shift(d.last,d.interval*i),{joursRestants:span(today,d.last)+d.interval*i})):[line('Historique','À obtenir')])
    case 134:case 135:case 136:case 137:{
      const key=n===137?ctx.get('leases',id).propertyId:id
      const action=n===134?d.access:n===135?d.water:n===136?d.reason:d.actual?'Clés remises':'Confirmer le départ'
      const affected=visits(key).filter(v=>n===136?v.date>=d.start&&v.date<=d.end:v.date>=(d.observed||d.actual||d.departure))
      return book(({134:'Trajets à confirmer',135:'Visites exposées à contrôler',136:'Visites à replanifier',137:'Rendez-vous de sortie et de relocation'})[n],
        [line('Visites concernées',affected.length,{motif:action,logement:key,depuis:d.start||d.observed||d.actual||d.departure}),...affected.map(v=>line('Visite '+v.id,v.date,{heure:v.time,type:v.type}))])
    }
    case 139:return book('Clés de répartition des parties communes',[d.first,d.second].map((area,i)=>line(i?'B':'A',round(area*100/(d.first+d.second)),{surfacePrivative:area,quotePart:round(area*(d.common||0)/(d.first+d.second))})))
    case 140:{
      const periods=[...leases(id).map(l=>({...l,kind:'Bail'})),...linked('chargeClosure').map(c=>({...c.details,kind:'Travaux'}))]
      const cuts=new Set([d.start,shift(d.end,1)])
      for(const p of periods){
        if(p.start>d.start&&p.start<=d.end)cuts.add(p.start)
        if(p.end>=d.start&&p.end<d.end)cuts.add(shift(p.end,1))
      }
      const dates=[...cuts].sort()
      return book('Périodes de vacance et occupation',dates.slice(0,-1).map((a,i)=>{
        const present=periods.filter(p=>p.start<=a&&a<=p.end)
        return line(a,present.some(p=>p.kind==='Travaux')?'Travaux':present.length?'Bail':'Vacant',{fin:shift(dates[i+1],-1),jours:span(a,dates[i+1])})
      }))
    }
    case 142:case 143:case 145:case 146:case 147:case 150:case 157:case 160:{
      const p=ctx.get('developments',id),lots=projectLots()
      const origins=s.caseFiles.filter(c=>c.caseType==='landOrigin'&&c.stage!=='archived')
      if(n===142||n===143)return book('Concordance géographique',[d.commune,d.village,d.formerName].flatMap((name,i)=>name?[line(['Commune','Village','Ancien nom'][i],name,{index:norm(name),correspondances:s.developments.filter(x=>[x.city,x.village,x.name].some(v=>norm(v)===norm(name))).length})]:[]))
      if(n===145||n===157){
        const matches=origins.filter(c=>c.id===file.id||(n===145?d.idufci&&norm(c.details.idufci)===norm(d.idufci):norm(c.details.cadastre)===norm(d.cadastre)&&norm(c.details.commune)===norm(d.commune)))
        return book(n===145?'Index des références communiquées':'Rapprochement des déclarations',matches.map(c=>line('Déclaration '+c.id,c.linkedId,{référence:n===145?d.idufci||'Absente':d.cadastre,signalement:n===145?c.linkedId!==id?'Autre terrain':'Même terrain':norm(c.details.seller)!==norm(d.seller)?'Cédant différent':'Même cédant'})))
      }
      if(n===146)return book('Contrôle individuel des parcelles',lots.length?lots.map(l=>line('Lot '+l.id,l.cadastralRef||'Référence à demander',{titreDuProjet:d.title,preuveIndividuelle:'À vérifier séparément'})):[line('Lots',0)])
      if(n===147)return book('Inventaire de provenance',[line(d.source,p.sourceRef||'Source à compléter',{concordance:norm(d.source)===norm(p.sourceRef)?'Oui':'À rapprocher',lots:lots.length})])
      if(n===150)return book('Historique des constats',linked('landOrigin').map(c=>line(c.details.visit||'Sans visite',c.details.occupation,{action:c.details.occupation==='Libre'?'Classer':'Contre-visite'})))
      return book('Reconnaissance des données non établies',[line('Occupation',d.visit&&d.occupation!=='À vérifier'?d.visit:'À vérifier'),line('Commune',norm(d.commune)===norm(p.city)?'Concordante':'À rapprocher'),line('Lots sans cadastre',lots.filter(l=>!l.cadastralRef).length)])
    }
    case 148:return book('Passation des droits',[line('Cessation',d.ended,{partie:d.former}),line('Reprise',d.started,{partie:d.current,intervalle:span(d.ended,d.started)})])
    case 149:return book('Reconnaissance des limites',['Nord','Est','Sud','Ouest'].map((k,i)=>line(k,d['limit'+i],{action:norm(d['limit'+i])==='indéterminé'?'Identifier':'Convoquer'})))
    case 152:return book('Passages à reporter sur plan',linked('landLimits').map(c=>line(c.details.route||'Sans passage',c.details.holder||'Non déclaré',{origine:c.id,projet:id})))
    case 151:case 153:case 154:case 155:case 156:case 158:case 159:{
      const act=d.ha*10000+d.ares*100+d.ca,l=lot(id),net=d.measured-d.publicArea
      const value=(label,area)=>line(label,round(area),{montant:Math.round(area*d.rate)})
      if(n===151)return book('Ventilation de l’emprise',[value('Privatif provisoire',net),value('Réserve publique',d.publicArea)])
      if(n===153)return book('Équivalences de l’acte',[line('Centiares',act),line('Ares',act/100),line('Hectares',act/10000)])
      if(n===154)return book('Valeurs selon la source',[value('Acte',act),value('Mesure',d.measured),value('Stock',l.area)])
      if(n===155||n===156)return book('Contrôles par rapport à l’acte',[['Mesure',d.measured],['Stock',l.area]].map(([k,a])=>line(k,round(100*(a-act)/act),{variation:round(a-act),contrôle:Math.abs(100*(a-act)/act)>d.threshold+1e-9?'Revue':'Dans le seuil'})))
      if(n===158){
        const ground=Math.round(net*d.rate),sum=ground+(d.works||0)
        return book('Parts de la valeur totale',[['Terrain',ground],['Aménagements',d.works||0]].map(([k,v])=>line(k,v,{pourcentage:sum?round(100*v/sum):0})))
      }
      return book('Prix comparés au m²',[line('Barème',d.rate,{montant:Math.round(net*d.rate)}),line('Offre sur surface nette',net?round(l.price/net):'Sans surface nette',{montant:l.price})])
    }
    default:throw Error('Automatisation non prévue pour '+file.originEx)
  }
}

// Les fiches de direction reçoivent le rapprochement à chaque mise en revue
// et au visa, jamais dans le justificatif de l'auteur ni dans la synthèse publique.
function followUp(kind,row,old,ctx,files,active,block){
  const {caseType:type,details:x,linkedId:key}=row
  const {get,today}=ctx
  const property=id=>get('properties',id)
  const dossier=id=>get('caseFiles',id)
  const lot=id=>get('lots',id)
  const available=c=>c.stage==='approved'&&c.caseType==='tenantApplication'&&
    ['Admise','En étude'].includes(c.details.decision)&&!withdrawn(files,c.id)
  if(kind==='properties'&&old&&old.area!==row.area){
    for(const c of active)if(c.originEx==='EX139'&&c.linkedId===row.id){
      const d=c.details
      if(round(row.area-d.first-d.second-(d.common||0))!==0)block(c,'La division ne répartit plus la surface du bien.')
    }
  }
  if(kind!=='caseFiles')return
  const listing=type==='salesListing'?lot(key):null
  const selected=type==='salesSelection'?globalThis.prospectSales.list(x.lots).map(id=>lot(+id)):[]
  for(const c of active){
    const {linkedId:id,details:d}=c,n=+c.originEx.slice(2)
    const add=(title,value)=>{row.metrics[title+' · n° '+c.id]=String(value)}
    if(selected.length&&id===key){
      if((n===81||n===82)&&d.paused==='Non'){
        const towns=terms(d.cities)
        const matching=selected.filter(l=>towns.includes(norm(get('developments',l.developmentId).city))&&l.area>=d.minimum&&l.price<=d.budget)
        if(n===81){
          if(d.purpose==='Investissement'&&d.targetYield!=null)add('Loyer mensuel cible par lot',matching.map(l=>'#'+l.id+' · '+Math.ceil(l.price*d.targetYield/1200)+' FCFA').join(', ')||'Aucune offre compatible')
          else add('Projet à vérifier',d.purpose+' · '+(d.residentialNeed||'Préciser les critères'))
        }else{
          const places=new Set(matching.map(l=>norm(get('developments',l.developmentId).city)))
          add('Communes couvertes',places.size+' / '+towns.length+' · '+(towns.filter(t=>!places.has(t)).join(', ')||'Toutes couvertes'))
          add('Lots hors critères',selected.length-matching.length)
        }
      }
      if(n===95){
        const references=[d.first,d.second].map(source=>files.find(r=>r.id===source&&r.stage==='approved'))
        for(const r of references){
          const l=selected.find(v=>v.id===r?.linkedId)
          if(!l)continue
          const area=l.area-(d.basis==='Brute'?0:r.details.easement)
          add('Comparatif lot '+l.id,area>0?Math.round(l.price/area)+' FCFA/m² · '+d.basis:'Surface à réexaminer')
        }
      }
    }
    if(type==='salesOffer'&&id===x.buyer){
      const total=x.price+(d.fees||0)
      switch(n){
        case 86:add('Offre avec frais acquéreur estimés',total+' FCFA · marge '+(d.budget-total)+' FCFA');break
        case 87:add('Reste à couvrir sur fonds reçus',Math.max(0,total-d.received)+' FCFA · apport mobilisable restant '+Math.max(0,d.available-d.received)+' FCFA');break
        case 88:add('Financement à demander sur cette offre',Math.max(0,total-d.available)+' FCFA');break
        case 89:add('Couverture bancaire',d.funding?'Déblocage à rapprocher':'Déblocage attendu avant règlement');break
        case 90:add('Validité bancaire à la fin de l’offre',!d.expiry||d.expiry<x.until?'Attestation à renouveler':'Couverte jusqu’au '+d.expiry);break
        case 91:add('Réserve du prêteur',d.expertise==='Manquante'?'Expertise à obtenir avant financement':'Aucune expertise en attente');break
        case 96:add('Baisse à négocier sur cette offre',Math.max(0,total-d.budget)+' FCFA');break
        case 99:add('Écart du prix avec le scénario',x.price-d.price+' FCFA'+(d.prior?' · version antérieure n° '+d.prior:''));break
        case 100:add('Durée minimale hors intérêts',d.limit?Math.ceil(Math.max(0,total-d.available)/d.limit)+' mois · pic à lisser '+Math.max(0,d.peak-d.limit)+' FCFA':'Plafond à préciser');break
      }
    }
    if(type==='deedClosing'&&key===id){
      if(n===93&&x.buyer===d.payer&&![d.buyer,d.joint].includes(d.payer))block(c,'Le tiers payeur ne peut pas être substitué à l’acquéreur sans réviser la répartition.')
      if(n===94&&d.agent&&d.buyer===x.buyer){
        if(x.act&&!x.authority)block(c,'Vérifier la validité du pouvoir du représentant à la signature.')
        add('Pouvoir à vérifier',d.power+' · '+(x.authority?'validité déclarée jusqu’au '+x.authority:'validité à préciser'))
      }
    }
    if(type==='tenantApplication'){
      if(n===101&&x.candidate===d.candidate){
        const other=files.filter(a=>available(a)&&a.details.candidate===x.candidate&&a.linkedId!==key)
        add('Autres logements demandés',new Set(other.map(a=>a.linkedId)).size)
      }
      if(n>=104&&n<=106&&id===x.candidate){
        const reported=[d.recent,d.previous,d.earlier].filter(v=>v!=null)
        if(n===104)add('Revenus à compléter',3-reported.length+' mois absents · '+reported.filter(v=>!v).length+' mois à zéro')
        if(n===105)add('Contrôle de ressources',d.proof==='Alternatif'&&d.review?'Justificatif alternatif examiné':'Justificatif '+norm(d.proof))
        if(n===106){
          const rent=property(key).rent
          const deficits=reported.filter(v=>v<rent+d.charges).length
          add('Effort sur le loyer du bien',reported.length?deficits+' mois déficitaires sur '+reported.length+' · écart au loyer simulé '+(rent-d.rent)+' FCFA':'Revenus à compléter')
        }
      }
      if(n===112&&id===x.candidate){
        const missing=terms(d.required).filter(v=>!terms(d.accepted).includes(v))
        add('Pièces à demander au candidat',missing.join(', ')||'Aucune')
      }
      if(key!==id)continue
      if(n===114){
        const candidates=[d.first,d.second].map(k=>dossier(k))
        const index=candidates.findIndex(r=>available(r)&&r.details.candidate===x.candidate)
        if(index>=0)add('Option comparée',String.fromCharCode(65+index)+' · décalage '+span(candidates[index].details.wanted,x.wanted)+' j')
      }
      if(n===115&&d.decision==='Refusée'&&x.candidate===d.candidate)add('Nouvelle instruction','Refus antérieur motivé · revoir les éléments nouveaux avant décision')
      if(n===116){
        const previous=dossier(d.file)
        const next=files.filter(a=>available(a)&&a.linkedId===key&&a.details.decision==='En étude'&&a.details.candidate!==previous.details.candidate).sort((a,b)=>a.id-b.id)[0]
        if(next?.details.candidate===x.candidate)add('Suite du désistement','Premier dossier en attente n° '+next.id)
      }
      if(n===140&&d.start<=x.wanted&&x.wanted<=d.end){
        const period=c.application.automation.entries.find(p=>p.label<=x.wanted&&p.fin>=x.wanted)
        if(period)add('Situation au bilan à la date souhaitée',period.value+' jusqu’au '+period.fin)
      }
    }
    if(type==='tenantComparison'&&key===id&&[x.first,x.second].includes(c.id)&&available(c)){
      const side=x.first===c.id?'A':'B'
      if(n===102)add('Signataires '+side,d.occupant?'Preneur seul · occupant non signataire':'Preneur seul')
      if(n===103)add('Logement de fonction '+side,d.company==='Oui'?'Employeur signataire · salarié logé':'Bail particulier')
      if(n===107){
        const safe=globalThis.logisTenantSummary(c)
        if(safe)add('Extrait bailleur '+side,Object.values(safe).join(' · '))
      }
    }
    if(type==='tenantGuarantee'&&key===id){
      const calls=files.filter(r=>r.stage==='approved'&&r.caseType==='tenantGuarantee'&&r.linkedId===id)
      if(n===108&&x.guarantor===d.guarantor)add('Engagement personnel distinct du dépôt',x.request+' FCFA · aucun versement de caution')
      if(n===109&&x.guarantor===d.guarantor)add('Jours communs de garantie',Math.max(0,span([x.from,d.from].sort()[1],[x.until,d.until].sort()[0])+1))
      if(n===110&&x.guarantor===d.guarantor&&x.from===d.from&&x.until===d.until){
        const prior=calls.map(r=>r.details).filter(r=>r.guarantor===x.guarantor&&r.from===x.from&&r.until===x.until)
        const used=Math.max(x.called,...prior.map(r=>r.called),prior.reduce((sum,r)=>sum+r.request,0))
        add('Disponible après nouvel appel',x.limit-used-x.request+' FCFA')
      }
      if(n===111&&norm(x.debt)===norm(d.debt)){
        const assigned=calls.filter(r=>norm(r.details.debt)===norm(x.debt)).reduce((v,r)=>v+r.details.request,0)
        add('Impayé après répartition',x.amount-assigned-x.request+' FCFA')
      }
    }
    if(type==='tenantReplacement'&&key===id&&n===119&&x.effective>=d.effective&&x.former===d.former)
      block(c,'Ce colocataire est déjà sorti à la date indiquée.')
    if(type==='tenantRetention'&&n===120&&key===id&&d.file===x.file&&shift(x.closed,x.days)<shift(d.closed,d.days))
      block(c,'Une réduction de conservation exige une révision de la politique active.')
    if(listing)listingReview(c,listing,x,add,get)
  }
}

function visitInstructions(v,ctx,active){
  const notes=[v.notes||'']
  for(const c of active){
    const {details:d,linkedId:id}=c,n=+c.originEx.slice(2)
    const add=message=>{
      const note='[Visite · dossier '+c.id+'] '+message.replace(/[\r\n]+/g,' ')
      const used=notes.reduce((sum,s)=>sum+s.length+1,0)
      if(used+note.length<=8000)notes.push(note)
    }
    if(n===137){
      if(v.type!=='Sortie'||v.leaseId!==id)continue
      const lease=ctx.get('leases',id)
      if(lease.propertyId===v.propertyId&&lease.tenantId===v.clientId)add('Départ prévu le '+d.departure+' · '+(d.actual?'clés remises':'relever les clés et index'))
      continue
    }
    if(id!==v.propertyId)continue
    switch(n){
      case 121:add([d.site,d.building,d.floor||'RDC','porte '+d.door].join(' / '));break
      case 122:if(d.entrance)add('Accès par '+d.entrance+' · vérifier les clés communes');break
      case 123:add(d.use==='Villa basse'?'Plain-pied · accès direct à la porte '+d.door:'Niveau '+(d.floor||'RDC'));break
      case 124:add('Destination déclarée · '+d.use+' · '+d.living+' m²');break
      case 125:case 126:add(d.kind+' '+d.reference+(d.mode==='Inclus'?' inclus · contrôler les clés':' sous bail séparé · exclure de la remise'));break
      case 128:add('Surface à vérifier · '+(d.basis==='Bâtie'?d.built:d.living)+' m² · '+d.basis);break
      case 129:add('Contrôler '+d.item+' · inventaire '+d.inventory);break
      case 130:case 131:case 132:{
        if(d.effective>v.date||active.some(a=>a.caseType==='unitSupply'&&a.linkedId===id&&a.details.network===d.network&&a.details.effective>d.effective&&a.details.effective<=v.date))break
        if(d.network==='Forage')add('Forage · vérifier le pompage et l’eau')
        else add(d.network+' · relever '+d.meter+(d.oldMeter?' · dernier index de '+d.oldMeter+' = '+d.lastIndex:' · vérifier les dessertes communes'))
        break
      }
      case 133:add(d.last?'Vidange prévue le '+shift(d.last,d.interval)+' · '+(v.date>=shift(d.last,d.interval)?'contrôler le bordereau':'prévoir un devis'):'Confirmer la dernière vidange');break
      case 134:add('Accès '+norm(d.access)+' au '+d.observed+' · confirmer le trajet');break
      case 135:add('Exposition aux eaux '+norm(d.water)+' · constat sans valeur d’expertise');break
    }
  }
  if(notes.length>1)v.notes=notes.filter(Boolean).join('\n')
}

function listingReview(c,l,x,add,get){
  const {details:d,linkedId:id}=c,n=+c.originEx.slice(2)
  if(n<142||n>160)return
  if(c.caseType==='landMeasure'){
    if(l.id!==id)return
    const net=d.measured-d.publicArea,act=d.ha*10000+d.ares*100+d.ca
    switch(n){
      case 151:add('Surface hors emprise',round(net)+' m² · '+(net?Math.round(x.published/net)+' FCFA/m²':'Aucune surface disponible'));break
      case 153:add('Prix au m² de l’acte',Math.round(x.published/act)+' FCFA pour '+act+' m²');break
      case 154:add('Concordance du descriptif',round(l.area-act)+' m² par rapport à l’acte');break
      case 155:add('Incidence sur le prix unitaire',round(x.published/d.measured-x.published/act)+' FCFA/m² entre mesure et acte');break
      case 156:add('Revue de la surface annoncée',Math.abs(l.area-act)*100/act>d.threshold+1e-9?'Seuil dépassé · vérifier avant annonce':'Dans le seuil de '+d.threshold+' %');break
      case 158:add('Prix hors aménagements',x.published-(d.works||0)+' FCFA');break
      case 159:add('Écart annonce et estimation nette',x.published-Math.round(net*d.rate)+' FCFA');break
    }
    return
  }
  if(l.developmentId!==id)return
  const p=get('developments',id)
  switch(n){
    case 142:add('Localisation du lot',[d.commune,d.village,p.name,l.number].filter(Boolean).join(' / '));break
    case 143:add('Toponymes à rapprocher',[d.village||d.commune,d.formerName].filter(Boolean).join(' · '));break
    case 145:add('IDUFCI du lot',!l.idufci?'Non renseigné · ne pas reprendre celui du terrain':norm(l.idufci)===norm(d.idufci)?'Identique à celui du terrain · vérifier':'Distinct de celui du terrain');break
    case 146:add('Justification du titre',d.title==='Titre mère'?'Titre mère · ne pas annoncer de titre individuel sans preuve':'Contrôler le périmètre du titre sur le lot');break
    case 147:add('Pièce de provenance',norm(p.sourceRef)===norm(d.source)?'Concordante avec le projet':'Rapprocher '+d.source+' de la pièce du programme');break
    case 148:add('Chaîne des détenteurs','Vérifier le mandat en vigueur depuis le '+d.started);break
    case 149:{
      const missing=['Nord','Est','Sud','Ouest'].filter((_,i)=>norm(d['limit'+i])==='indéterminé')
      add('Limites à identifier',missing.join(', ')||'Aucune signalée')
      break
    }
    case 150:add('Occupation avant diffusion',d.occupation==='Libre'?'Reconfirmer la disponibilité':'Contrôler sur place avant de présenter le terrain comme libre');break
    case 152:add('Passage à contrôler',d.route?d.route+' · contrôler l’accès des bénéficiaires':'Aucun tracé déclaré');break
    case 157:add('Cédant et mandat',norm(get('contacts',p.ownerId).name)===norm(d.seller)?'Nom concordant · vérifier les droits':'Cédant distinct du propriétaire référencé · contrôler la chaîne');break
    case 160:add('Réserves de publication',d.occupation==='À vérifier'||!d.visit?'Occupation non vérifiée · exclure la mention libre':'Actualiser le constat du '+d.visit);break
  }
}
