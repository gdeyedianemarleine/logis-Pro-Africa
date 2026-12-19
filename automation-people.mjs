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
  if(!row||!['caseFiles','lots','visits','leases'].includes(kind))return
  if(kind==='caseFiles'&&(!['review','approved'].includes(row.stage)||!['salesSelection','deedClosing'].includes(row.caseType)))return
  if(kind==='lots'&&(row.status!=='Vendu'||old?.status==='Vendu'&&old.clientId===row.clientId))return
  if(kind==='visits'&&(row.type!=='Entrée'||row.status!=='Planifiée'))return
  if(kind==='leases'&&old&&['propertyId','tenantId','start','end'].every(k=>old[k]===row[k]))return
  const files=ctx.list('caseFiles')
  const active=files.filter(open)
  const block=(c,msg)=>ctx.check(false,msg+' Consultez le suivi du dossier n° '+c.id+'.',409)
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
