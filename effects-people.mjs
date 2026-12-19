// Documents opérationnels internes produits sur confirmation, à partir du stock à la date d'application.
const norm=s=>String(s??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('fr')
const keys=s=>new Set((s||'').split(',').map(norm).filter(Boolean))
const day=s=>Date.parse(s)/86400000
const add=(s,n=1)=>new Date((day(s)+n)*86400000).toISOString().slice(0,10)
const round=n=>Math.round(n*10000)/10000
const max0=n=>Math.max(0,n)
const refs=ids=>[...new Set(ids)].map(id=>'#'+id).join(', ')||'Aucun'
const result=(title,summary,values,due)=>({title,summary,values,...(due?{due}:{})})
function nextFree(start,periods){
  let date=start
  for(const p of periods.sort((a,b)=>a.start.localeCompare(b.start))){
    if(p.start<=date&&date<=p.end)date=add(p.end)
  }
  return date
}
function occupied(periods,start,end){
  const ranges=periods.map(x=>[Math.max(day(start),day(x.start)),Math.min(day(end),day(x.end))]).sort(([a],[b])=>a-b)
  let total=0,last=day(start)-1
  for(const [a,b] of ranges){
    total+=max0(b-Math.max(last+1,a)+1)
    last=Math.max(last,b)
  }
  return total
}
function nextRent(lease,today){
  const start=today>lease.start?today:lease.start
  const [y,m]=start.split('-').map(Number)
  for(const offset of [0,1]){
    const last=new Date(Date.UTC(y,m+offset,0)).getUTCDate()
    const due=new Date(Date.UTC(y,m-1+offset,Math.min(last,lease.dueDay))).toISOString().slice(0,10)
    if(due>=start&&due<=lease.end)return due
  }
}

export function apply(file,ctx){
  const {details:d,linkedId:id}=file
  const {state:s,today,check}=ctx
  const n=Number(file.originEx.slice(2))
  check(!file.application&&file.stage==="approved"&&file.approvedBy&&file.approvedBy!==file.preparedBy,"Visa indépendant requis.",409)
  check(globalThis.logisExCatalog.some(e=>e.id===file.originEx&&e.caseType===file.caseType),"Activité incompatible.",422)
  const def=globalThis.caseTools.find(file.caseType)
  const record=ctx.get(def.link,id)
  check(record,'La fiche liée est indisponible.',409)
  // Réexaminer les dépendances modifiables. Les échéances bancaires et les alertes
  // foncières doivent rester exploitables lorsque le risque apparaît après visa.
  if(!['buyerLoan','landOrigin','tenantGuarantee'].includes(file.caseType)){
    const review=globalThis.caseTools.review(def,d,{record,state:{...s,caseFiles:s.caseFiles.filter(c=>c.id!==file.id)},
      today,id:file.id,stage:'approved',nextDate:file.nextDate})
    check(!review.errors.length,review.errors.join(' · '),409)
  }
  const rows=s.caseFiles.filter(c=>c.stage==='approved')
  const all=type=>rows.filter(c=>c.caseType===type)
  const linked=type=>all(type).filter(c=>c.linkedId===id)
  const prior=(type,num)=>{
    const row=all(type).find(c=>c.id===num)
    check(row,'Le dossier visé n’est plus disponible.',409)
    return row
  }
  const read=(kind,key=id)=>{
    const row=s[kind].find(r=>r.id===key)
    check(row,'La fiche liée est indisponible.',409)
    return row
  }
  const closures=unit=>all('chargeClosure').filter(c=>c.linkedId===unit).map(c=>c.details)
  const leases=unit=>s.leases.filter(l=>l.propertyId===unit)
  const withdrawn=new Set(s.caseFiles.filter(c=>c.caseType==='tenantWithdrawal'&&(c.stage==='approved'||c.stage==='archived'&&c.approvedBy)).map(c=>c.details.file))
  const active=c=>!withdrawn.has(c.id)&&['En étude','Admise'].includes(c.details.decision)
  const saleable=l=>globalThis.prospectSales.available(l,s,today)&&
    !s.caseFiles.some(c=>c.linkedId===l.id&&c.caseType==='ownerDispute'&&['review','approved'].includes(c.stage))
  switch(n){
    case 81:case 82:case 97:{
      const towns=keys(d.cities)
      const projects=new Map(s.developments.filter(p=>towns.has(norm(p.city))).map(p=>[p.id,p.city]))
      const refused=new Set(all('buyerParcel').filter(c=>c.details.buyer===id&&c.details.decision==='Refusée').map(c=>c.linkedId))
      const recent=linked('buyerSearch').filter(c=>c.details.purpose===d.purpose).sort((a,b)=>b.id-a.id)[0]
      const paused=d.paused==='Oui'||recent?.details.paused==='Oui'
      const choices=paused?[]:s.lots.filter(l=>projects.has(l.developmentId)&&!refused.has(l.id)&&l.area>=d.minimum&&l.price>0&&l.price<=d.budget&&saleable(l))
        .sort((a,b)=>a.price/a.area-b.price/b.area||a.id-b.id)
      const values={'Recherche':paused?'En veille':'En cours','Communes ciblées':[...towns].join(', '),'Lots admissibles':choices.length}
      if(d.purpose==='Investissement')values['Rendement cible (%)']=d.targetYield??'À préciser'
      else values['Proximité souhaitée']=d.residentialNeed||'À préciser'
      for(const [i,l] of choices.slice(0,10).entries()){
        values['Option '+(i+1)]='#'+l.id+' · '+projects.get(l.developmentId)+' · '+l.area+' m² · '+l.price+' FCFA'
        if(d.targetYield!=null)values['Loyer mensuel cible '+(i+1)+' (FCFA)']=Math.ceil(l.price*d.targetYield/1200)
      }
      return result(({81:'Cahier de recherche',82:'Sélection multicommunale',97:'Suivi de veille'})[n],paused?'Attendre la reprise explicite de la recherche.':'Contrôler les pièces et les accès des dix premières offres classées au prix par m².',values)
    }
    case 83:case 84:case 85:case 98:{
      const lot=read('lots'),area=round(lot.area-d.easement),gap=max0(round(d.minimum-area))
      const issues=[]
      if(gap)issues.push('Rechercher '+gap+' m² utiles supplémentaires')
      if(d.networkRequired==='Oui'&&d.network!=='Raccordé')issues.push('Obtenir la preuve du raccordement')
      if(d.proofRequired==='Oui'&&d.proof!=='Contrôlée')issues.push('Faire contrôler la pièce foncière')
      if(!saleable(lot))issues.push('Revoir la disponibilité')
      const denied=d.decision==='Refusée'
      return result(({83:'Contrôle de surface utile',84:'Justificatif de viabilisation',85:'Contrôle foncier avant proposition',98:'Historique de proposition'})[n],
        denied?'Écarter cette proposition pour cet acheteur.':issues.join('. ')||'Préparer la visite.',
        {'Sélection':d.buyer+'/'+id,'Déficit (m²)':gap,'Réseau':d.network,'Justificatif':d.proof,'Diffusion':denied||issues.length?'Suspendue':'À valider','Motif interne':d.reason||'Aucun'},!denied&&issues.length?today:null)
    }
    case 86:case 87:case 88:case 96:case 99:case 100:{
      const cost=d.price+d.fees,over=max0(cost-d.budget),loan=max0(cost-d.available)
      const values={'Coût complet (FCFA)':cost,'Budget restant (FCFA)':d.budget-cost}
      if(n===86)return result('Enveloppe après frais','Comparer le prix proposé au prix plafond avant négociation.',{...values,'Prix plafond (FCFA)':max0(d.budget-d.fees),'Frais non couverts (FCFA)':max0(d.fees-d.budget)})
      if(n===87)return result('Rapprochement des apports','Justifier les écarts avant de mobiliser les fonds.',{'Annoncé':d.declared,'Mobilisable':d.available,'Reçu':d.received,'Annoncé moins reçu':d.declared-d.received,'Mobilisable moins reçu':d.available-d.received},d.declared!==d.received?today:null)
      if(n===88)return result('Demande de financement à préparer','Présenter le besoin au prêteur après vérification de l’apport.',{...values,'Capital requis (FCFA)':loan,'Part à financer (%)':cost?round(100*loan/cost):0})
      if(n===96)return result('Mandat de négociation interne',over?'Négocier le prix ou réviser le budget.':'Le coût complet respecte le budget.',{...values,'Réduction nécessaire (FCFA)':over,'Réduction du prix (%)':d.price?round(100*over/d.price):'Sans objet'},over?today:null)
      if(n===99){
        const prev=d.prior?prior('buyerBudget',d.prior).details:null
        const former=prev?prev.price+prev.fees:cost
        return result('Journal du plan de financement','Conserver le lien vers la version antérieure pour arbitrage.',{...values,'Version':file.id,'Précédente':d.prior||'Initiale','Coût de référence':former,'Variation du coût':cost-former,'Variation de l’emprunt':prev?loan-max0(former-prev.available):0})
      }
      const gap=d.limit==null?null:d.peak-d.limit
      return result('Ajustement de mensualité',gap==null?'Recueillir le plafond et la mensualité maximale.':gap>0?'Étudier un lissage avec le client avant toute décision.':'Échéancier compatible avec le plafond.',{'Mensualité maximale':d.peak??'Inconnue','Marge mensuelle':gap==null?'Inconnue':-gap,'À reporter (FCFA)':gap==null?'À calculer':max0(gap)},gap==null||gap>0?today:null)
    }
    case 89:case 90:case 91:{
      const expired=!d.expiry||d.expiry<today,pending=d.status!=='Déblocage confirmé'
      const actions=[]
      if(expired)actions.push('Renouveler l’attestation')
      if(d.expertise==='Manquante')actions.push('Commander l’expertise')
      if(pending)actions.push('Obtenir la preuve du déblocage')
      return result(({89:'Suivi du déblocage',90:'Calendrier de validité bancaire',91:'Levée des réserves bancaires'})[n],actions.join('. ')||'Rapprocher la référence bancaire avec le relevé.',
        {'Banque':d.bank,'Financement':pending?'En attente':'Documenté','Validité restante (jours)':d.expiry?day(d.expiry)-day(today):'Inconnue','Réserves à traiter':actions.length,'Déblocage':d.funding||'À fournir'},expired||d.expertise==='Manquante'?today:pending?d.expiry:null)
    }
    case 92:case 93:case 94:{
      const parties=[[d.buyer,d.signed],...(d.joint?[[d.joint,d.jointSigned]]:[])]
      const missing=parties.filter(([,status])=>status==='Non').map(([key])=>key)
      return result(({92:'Feuille de signatures',93:'Affectation du règlement',94:'Contrôle du pouvoir à distance'})[n],
        missing.length?'Solliciter les signatures manquantes avant la vente.':'Vérifier les originaux.',
        {'Acquéreurs':refs(parties.map(([key])=>key)),'Signatures déclarées':refs(parties.filter(([,status])=>status==='Oui').map(([key])=>key)),'À signer':refs(missing),'Payeur':d.payer,'Qualité du payeur':parties.some(([key])=>key===d.payer)?'Acquéreur':'Tiers','Mandat':d.agent?'#'+d.agent+' · '+d.power:'Sans représentant'},missing.length?today:null)
    }
    case 95:{
      const items=[d.first,d.second].map(key=>{
        const c=prior('buyerParcel',key),lot=read('lots',c.linkedId)
        const area=lot.area-(d.basis==='Brute'?0:c.details.easement)
        check(area>0&&lot.price>0,'Revoir les surfaces ou les prix.',409)
        return {lot:lot.id,unit:lot.price/area}
      }).sort((a,b)=>a.unit-b.unit)
      const [a,b]=items
      return result('Classement des offres hors frais','Comparer les coûts sur la même base avant la contre-visite.',{'Base':d.basis,'Première option':a.lot,'Seconde option':b.lot,'Minimum (FCFA/m²)':round(a.unit),'Maximum (FCFA/m²)':round(b.unit),'Surcoût relatif (%)':round(100*(b.unit/a.unit-1))})
    }
    case 101:{
      const requests=all('tenantApplication').filter(c=>active(c)&&c.details.candidate===d.candidate)
      return result('Parcours du ménage','Coordonner les visites en tenant compte des autres candidatures ouvertes.',{'Logements':refs(requests.map(c=>c.linkedId)),'Candidatures ouvertes':requests.length,'Premier emménagement souhaité':requests.map(c=>c.details.wanted).sort()[0]||'Aucun'})
    }
    case 102:case 103:{
      const company=d.company==='Oui'
      return result(company?'Fiche de logement de fonction':'Liste des occupants','Soumettre le projet au preneur et préparer les accès des occupants.',
        {'Preneur signataire':d.candidate,'Qualité':company?'Employeur':'Particulier',[company?'Salarié logé':'Occupant sans signature']:d.occupant||'Aucun','Accès occupant':d.occupant?'À prévoir':'Non requis'},active(file)?d.wanted:null)
    }
    case 104:case 105:case 106:{
      const months=[d.recent,d.previous,d.earlier],data=months.filter(m=>m!=null)
      const mean=data.length?Number((data.reduce((a,v)=>a+BigInt(v),0n)+BigInt(Math.floor(data.length/2)))/BigInt(data.length)):null
      const fixed=d.rent+d.charges
      if(n===104)return result('Calendrier des revenus','Demander uniquement les périodes sans déclaration.',{'Mois absents':months.map((v,i)=>v==null?'M-'+(i+1):'').filter(Boolean).join(', ')||'Aucun','Mois à zéro':data.filter(m=>!m).length,'Moyenne renseignée':mean??'Inconnue'},data.length<3?today:null)
      if(n===105)return result('Instruction des justificatifs','Vérifier la couverture des périodes et la référence de revue.',{'Justification':d.proof,'Revue':d.review||'Non renseignée','Périodes à compléter':3-data.length},d.proof==='À fournir'||data.length<3?today:null)
      return result('Simulation de reste à vivre','Examiner les mois de déficit avec le candidat.',{'Engagements mensuels':fixed,'Reste moyen':mean==null?'Inconnu':mean-fixed,'Mois déficitaires':data.filter(m=>m<fixed).length,'Reste minimal connu':data.length?Math.min(...data)-fixed:'Inconnu'})
    }
    case 107:{
      const summary=globalThis.logisTenantSummary(file)
      check(summary&&active(file),'La candidature ne peut plus être communiquée.',409)
      return result('Synthèse destinée au bailleur','Relire l’extrait avant transmission au bailleur.',summary)
    }
    case 108:case 109:case 110:case 111:{
      const lease=read('leases'),guarantees=linked('tenantGuarantee')
      const same=guarantees.filter(c=>norm(c.details.debt)===norm(d.debt))
      const total=same.reduce((v,c)=>v+c.details.request,0)
      const group=guarantees.filter(({details:x})=>x.guarantor===d.guarantor&&x.from===d.from&&x.until===d.until)
      const priorCalls=group.filter(c=>c.id<file.id)
      const used=Math.max(d.called,priorCalls.reduce((v,c)=>v+c.details.request,0),...priorCalls.map(c=>c.details.called))
      check(total<=d.amount&&group.reduce((v,c)=>v+c.details.request,0)<=d.limit&&used+d.request<=d.limit,'Les engagements dépassent le solde ou la garantie.',409)
      const start=[d.from,lease.start].sort()[1],end=[d.until,lease.end].sort()[0]
      check(start<=end,'Le bail ne recoupe plus la garantie.',409)
      const values={'Garant':d.guarantor,'Période couverte':start+' au '+end,'Jours couverts':day(end)-day(start)+1,'Statut':today<start?'À venir':today>end?'Échue':'En cours'}
      if(n===108)return result('Engagement personnel','Classer la garantie personnelle séparément du dépôt en espèces.',{...values,'Plafond garanti':d.limit,'Espèces encaissées':0},end)
      if(n===109)return result('Calendrier de couverture','Examiner les jours du bail sans couverture de ce garant.',{...values,'Jours hors garantie':day(start)-day(lease.start)+day(lease.end)-day(end)},end)
      if(n===110)return result('Projet d’appel de garantie','Vérifier la période et le solde avant envoi.',{...values,'Dette':d.debt,'Projet de demande':d.request,'Plafond après demande':d.limit-used-d.request},today<start?start:today)
      return result('Répartition de la dette entre garants','Rapprocher les demandes de chaque garant avec cet impayé unique.',{'Dette unique':d.amount,'Demandes cumulées':total,'Solde non affecté':d.amount-total,'Garants':refs(same.map(c=>c.details.guarantor))})
    }
    case 112:{
      const accepted=keys(d.accepted),missing=[...keys(d.required)].filter(k=>!accepted.has(k))
      return result('Relance documentaire',missing.length?'Relire la demande puis contacter le candidat.':'Clore la collecte.',{'Pièces restantes':missing.length,'Projet de message':missing.length?'Merci de compléter votre dossier avec les pièces suivantes. '+missing.join(', '):'Dossier complet'},missing.length?today:null)
    }
    case 113:{
      const first=nextFree(d.wanted,[...leases(id),...closures(id)])
      return result('Proposition d’entrée',first>d.wanted?'Proposer un report au candidat.':'Confirmer la disponibilité avec le gestionnaire.',{'Date souhaitée':d.wanted,'Première date hors bail et travaux':first,'Report (jours)':day(first)-day(d.wanted)},first)
    }
    case 114:{
      const [a,b]=[d.first,d.second].map(key=>prior('tenantApplication',key))
      check([a,b].every(c=>c.linkedId===id&&!withdrawn.has(c.id)),'Une candidature a été retirée.',409)
      const line=({details:x})=>[x.wanted,x.company==='Oui'?'Entreprise':'Particulier',x.decision].join(' · ')
      return result('Comparatif anonyme','Comparer les souhaits d’entrée au calendrier du logement.',{'Option A':line(a),'Option B':line(b),'Décalage (jours)':Math.abs(day(a.details.wanted)-day(b.details.wanted))})
    }
    case 115:return result('Décision interne de candidature',d.decision==='Refusée'?'Préparer la clôture et vérifier la durée de conservation.':'Poursuivre le suivi selon la décision.',{'Référence de décision':'DEC-'+id+'-'+file.id,'Statut':d.decision,'Motivation interne':d.reason?'Consignée dans le dossier':'Non consignée'},d.decision==='Refusée'?today:null)
    case 116:{
      const old=prior('tenantApplication',d.file)
      const queue=linked('tenantApplication').filter(c=>active(c)&&c.details.decision==='En étude'&&c.details.candidate!==old.details.candidate).sort((a,b)=>a.id-b.id)
      return result('Proposition de reprise',queue.length?'Recontacter le ménage suivant et reconfirmer ses dates.':'Réexaminer les disponibilités du logement.',{'Désistement':d.file,'En attente':queue.length,'Dossier suivant':queue[0]?.id||'Aucun','Date souhaitée':queue[0]?.details.wanted||'Sans objet'},queue.length?today:null)
    }
    case 117:case 118:{
      const a=n===118?prior('tenantApplication',d.application):file
      const x=a.details,end=x.holdUntil||x.wanted
      if(x.decision!=='Admise')return result('Suivi sans réservation','Attendre une admission avant de réserver.',{'Décision':x.decision,'Jours réservés':0})
      check(active(a)&&a.linkedId===id&&end>=today&&nextFree(x.wanted,[...leases(id),...closures(id)])===x.wanted,'Réservation retirée, échue ou unité indisponible.',409)
      check(!linked('tenantApplication').some(c=>c.id!==a.id&&active(c)&&c.details.decision==='Admise'&&(c.details.holdUntil||c.details.wanted)>=today),'Une autre admission est active.',409)
      if(n===117)return result('Fin de réservation','Obtenir une décision avant expiration.',{'Candidature':a.id,'Échéance':end,'Jours restants inclus':day(end)-day(today)+1},end)
      return result('Projet de bail à relire','Ouvrir la préparation du bail depuis le dossier visé. Vérifier les conditions avant signature.',{'Projet':'PROJET-'+id+'-'+a.id,'Dossier source':file.id,'Preneur':x.candidate,'Début proposé':x.wanted,'Loyer indicatif':read('properties').rent},end)
    }
    case 119:{
      const l=read('leases')
      check(d.effective>=l.start&&d.effective<=l.end,'La période du bail a changé.',409)
      return result('Annexe chronologique de colocation','Rapprocher les périodes de présence de l’avenant signé.',{'Avenant':d.reference,'Sortant':d.former,'Dernier jour sortant':d.effective>l.start?add(d.effective,-1):'Aucun jour sur ce bail','Entrant':d.incoming,'Premier jour entrant':d.effective,'Occupant au jour demandé':d.asOf<d.effective?d.former:d.incoming},d.effective)
    }
    case 120:{
      const until=add(d.closed,d.days)
      return result('Réexamen de conservation','Contrôler le fondement de conservation et les éventuels litiges avant toute suppression.',{'Dossier clos':d.file,'Politique':d.policy,'Conserver jusqu’au':until,'Jours restants':max0(day(until)-day(today))},until)
    }
    case 121:case 122:case 123:case 124:case 127:case 128:{
      const unit=read('properties')
      const location=[d.site,d.building,d.floor||'RDC',d.door].join(' / ')
      if(n===121){
        const buildings=all('unitAddress').filter(({details:x})=>norm(x.site)===norm(d.site)&&norm(x.door)===norm(d.door))
        return result('Étiquette de porte','Identifier le bâtiment à chaque remise de clés.',{'Adresse':location,'Étiquette':d.building+' · '+(d.floor||'RDC')+' · '+d.door,'Portes de même numéro':buildings.length})
      }
      if(n===122){
        const units=d.entrance?all('unitAddress').filter(({details:x})=>norm(x.site)===norm(d.site)&&norm(x.entrance)===norm(d.entrance)).map(c=>c.linkedId):[id]
        return result('Liste de desserte de la cour','Prévoir les accès communs pour chaque logement.',{'Portail':d.entrance||'Individuel','Logements':refs(units),'Jeux de clés à vérifier':new Set(units).size})
      }
      if(n===123)return result('Parcours de visite','Indiquer l’accès direct sur la fiche de visite.',{'Point de rencontre':[d.site,d.entrance,d.building].filter(Boolean).join(' · '),'Porte':d.door,'Niveau':d.use==='Villa basse'?'Plain-pied':d.floor||'RDC'})
      if(n===124){
        const commercial=['Magasin','Bureau'].includes(d.use)
        return result('Descriptif par destination','Vérifier la destination autorisée avant publication.',{'Destination':d.use,'Annonce':d.use+' · '+d.living+' m²'+(commercial?'':' · '+d.bedrooms+' chambre(s)'),'Circuit':commercial?'Activité professionnelle':'Habitation'})
      }
      if(n===127){
        const patch={}
        if(!unit.mergedInto&&!(unit.unitCount>1)){
          if(unit.bedrooms==null&&unit.type!=='Commerce'&&d.bedrooms<=unit.rooms&&
            !globalThis.propertyLayout.validate({...unit,bedrooms:d.bedrooms}).length)patch.bedrooms=d.bedrooms
          if(unit.toilets==null)patch.toilets=d.toilets
        }
        if(Object.keys(patch).length)ctx.mutate('properties',id,patch,null,ctx.actor,false,ctx.role,ctx.userId)
        return result('Rapprochement des pièces','Conserver le nombre total de pièces et vérifier les écarts de configuration.',{'Pièces':unit.rooms,'Chambres constatées':d.bedrooms,'WC séparés':d.toilets,'Champs complétés':Object.keys(patch).length,'Autres pièces':d.bedrooms<=unit.rooms?unit.rooms-d.bedrooms:'À revoir'})
      }
      const area=d.basis==='Bâtie'?d.built:d.living
      return result('Rapport de rendement surfacique','Comparer les loyers sur une base de surface identique.',{'Base':d.basis,'Surface (m²)':area,'Écart bâti / utile (m²)':round(d.built-d.living),'Loyer mensuel au m²':round(unit.rent/area)})
    }
    case 125:case 126:{
      const lease=d.mode==='Inclus'?null:read('leases',d.separateLease)
      const due=lease?nextRent(lease,today):null
      return result(lease?'Échéancier de la dépendance':'Annexe au descriptif de location',lease?'Suivre le règlement sur le bail indépendant.':'Joindre la dépendance à l’état des lieux du logement.',
        {'Désignation':d.kind+' · '+d.reference,'À proposer séparément':'Non','Bail autonome':lease?.id||'Aucun','Mensualité séparée':lease?.rent||0,'Échéance suivante':due||'Aucune'},due)
    }
    case 129:return result('Étiquette d’inventaire','Rapprocher cette étiquette du prochain état des lieux.',{'Étiquette':'BIEN-'+id+' / '+d.inventory,'Appareil':d.item,'Série':d.serial||'À relever','Jours depuis contrôle':day(today)-day(d.checked)})
    case 130:case 131:case 132:{
      const latest=new Map()
      for(const c of all('unitSupply')){
        const x=c.details
        if(x.network!==d.network||x.effective>d.effective)continue
        if(!latest.has(c.linkedId)||latest.get(c.linkedId).effective<x.effective)latest.set(c.linkedId,x)
      }
      const served=d.meter?[...latest].filter(([,x])=>norm(x.meter)===norm(d.meter)).map(([key])=>key):[id]
      if(n===130)return result('Groupe de relève','Organiser une relève unique et faire confirmer la clé de répartition.',{'Point':d.network+' · '+(d.meter||'Autonome'),'Logements':refs(served),'Nombre de dessertes':served.length})
      if(n===131)return result('Bordereau de changement de compteur','Séparer le dernier relevé de l’ancien compteur du relevé initial du nouveau.',{'Arrêté au':add(d.effective,-1),'Ancien':d.oldMeter||'Aucun','Index de clôture':d.lastIndex??'Aucun','Nouvelle relève':d.meter||d.network,'Installation':d.effective},d.effective)
      return result('Consignes de mise en service',d.network==='Forage'?'Vérifier la pompe et la qualité de l’eau.':'Vérifier le contrat de fourniture.',{'Source':d.network,'Contrat réseau':d.network==='Forage'?'Sans objet':'À vérifier','Point de contrôle':d.network==='Forage'?'Pompage':d.meter},d.effective)
    }
    case 133:{
      const due=d.last?add(d.last,d.interval):today
      return result('Intervention d’assainissement',d.last?'Demander un devis de vidange.':'Retrouver le dernier bordereau de vidange.',{'Prochaine intervention':d.last?due:'À fixer','Retard (jours)':max0(day(today)-day(due)),'Périodicité (jours)':d.interval||'À renseigner'},due)
    }
    case 134:return result('Itinéraire de visite',d.access==='Praticable'?'Confirmer le trajet avant le rendez-vous.':'Vérifier un accès de remplacement avant le déplacement.',{'Accès':d.access,'Constaté le':d.observed,'Ancienneté (jours)':day(today)-day(d.observed)},d.access==='Praticable'?null:today)
    case 135:return result('Prévention du risque lié aux eaux',d.water==='Signalée'?'Demander une expertise avant toute conclusion.':'Conserver la date du constat.',{'Observation':d.water,'Nature':'Constat sans valeur d’expertise','Point de vigilance':d.observed+' · accès '+d.access},d.water==='Signalée'?today:null)
    case 136:{
      const blocked=closures(id)
      const release=nextFree(add(d.end),[...blocked,...leases(id)])
      return result('Calendrier de réouverture','Organiser la réception des travaux avant remise en location.',{'Jours neutralisés':day(d.end)-day(d.start)+1,'Motif':d.reason,'Premier jour hors bail et travaux':release,'Baux à coordonner':leases(id).filter(l=>l.start<=d.end&&l.end>=d.start).length},release)
    }
    case 137:{
      const property=read('leases').propertyId
      const first=nextFree(add(d.actual||d.departure),[...closures(property),...leases(property).filter(l=>l.id!==id)])
      return result('Planning de sortie',d.actual?'Vérifier l’état de restitution.':'Planifier l’état des lieux et la restitution des clés.',{'Bien':property,'Vacance prévisionnelle':add(d.departure),'Remise effective':d.actual||'À confirmer','Première visite envisageable':first},d.actual?first:d.departure)
    }
    case 139:{
      const total=read('properties').area,common=d.common||0
      check(total&&round(total-d.first-d.second-common)===0,'Les surfaces ont changé depuis le visa.',409)
      const a=round(common*d.first/(d.first+d.second))
      return result('Projet de ventilation des surfaces','Vérifier les quotes-parts avant toute division.',{'Unité A avec quote-part':round(d.first+a),'Unité B avec quote-part':round(d.second+common-a),'Communs affectés à A':a,'Communs affectés à B':round(common-a),'Surface totale':total})
    }
    case 140:{
      const closed=closures(id),count=day(d.end)-day(d.start)+1
      const unavailable=occupied(closed,d.start,d.end),empty=count-occupied([...closed,...leases(id)],d.start,d.end)
      return result('Bilan de vacance commerciale','Évaluer la vacance sur les seuls jours ouverts à la location.',{'Jours fermés':unavailable,'Jours ouverts':count-unavailable,'Jours vacants':empty,'Vacance hors travaux (%)':count===unavailable?'Sans objet':round(100*empty/(count-unavailable))})
    }
    case 142:case 143:case 145:case 146:case 147:case 150:case 157:case 160:{
      const project=read('developments'),lots=s.lots.filter(l=>l.developmentId===id&&l.status!=='Inactif')
      const others=s.caseFiles.filter(c=>c.caseType==='landOrigin'&&c.stage!=='archived'&&c.id!==file.id)
      if(n===142)return result('Fiche de localisation','Comparer la commune déclarée à celle du lotissement.',{'Commune':d.commune,'Village':d.village||'À confirmer','Localisation':[d.commune,d.village,project.name].filter(Boolean).join(' / '),'Concordance':norm(project.city)===norm(d.commune)?'Oui':'À vérifier'})
      if(n===143)return result('Index des lieux','Rechercher les actes sous les dénominations actuelles et anciennes.',{'Nom actuel':d.village||d.commune,'Ancien nom':d.formerName||'Inconnu','Index normalisé':[...new Set([d.commune,d.village,d.formerName].filter(Boolean).map(norm))].join(' | ')})
      if(n===145){
        const conflicts=d.idufci?others.filter(c=>c.linkedId!==id&&norm(c.details.idufci)===norm(d.idufci)):[]
        return result('Contrôle de l’identifiant foncier',conflicts.length?'Ouvrir une enquête sur les correspondances.':'Faire confirmer la référence par le service compétent.',{'Identifiant communiqué':d.idufci||'Manquant','Dossiers concurrents':refs(conflicts.map(c=>c.id)),'Enquête':conflicts.length?'Requise':'Aucun doublon interne'},conflicts.length||!d.idufci?today:null)
      }
      if(n===146)return result('Périmètre du titre','Vérifier les titres individuels lot par lot.',{'Titre déclaré':d.title,'Lots à examiner':lots.length,'Titres individuels déduits':0,'Échantillon de lots':refs(lots.slice(0,10).map(l=>l.id))})
      if(n===147)return result('Bordereau de provenance','Rapprocher la pièce du cédant avec les références cadastrales.',{'Index':d.commune+' / '+d.cadastre+' / '+d.source,'Cédant déclaré':d.seller,'Pièce':d.source})
      if(n===150)return result('Visite de reconnaissance',d.occupation==='Libre'?'Conserver le compte rendu.':'Organiser une visite contradictoire.',{'Constat':d.occupation,'Dernière visite':d.visit||'Non documentée','Jours depuis visite':d.visit?day(today)-day(d.visit):'Inconnu'},d.occupation==='Libre'?null:today)
      if(n===157){
        const flags=others.filter(c=>norm(c.details.cadastre)===norm(d.cadastre)&&norm(c.details.commune)===norm(d.commune)&&norm(c.details.seller)!==norm(d.seller))
        return result('Contrôle des cédants concurrents',flags.length?'Maintenir la suspension et instruire les déclarations.':'Conserver le relevé interne des vérifications.',{'Référence':d.cadastre,'Déclarations concurrentes':flags.length,'Dossiers à instruire':refs(flags.map(c=>c.id)),'Lots concernés':flags.length?lots.length:0},flags.length?today:null)
      }
      const pending=d.occupation==='À vérifier'||!d.visit
      return result('Reconnaissance interne du terrain','Faire confirmer les données déclarées par les autorités compétentes.',{'Terrain':project.name+' · '+d.commune,'Titre déclaré':d.title,'Cadastre déclaré':d.cadastre,'Occupation':pending?'Non vérifiée':d.occupation+' · '+d.visit,'Source à authentifier':d.source},pending?today:null)
    }
    case 148:return result('Chaîne de détention','Rapprocher les dates de transition avec les pièces de mutation.',{'Fin':d.former+' · '+d.ended,'Reprise':d.current+' · '+d.started,'Jours sans détenteur':max0(day(d.started)-day(d.ended)-1),'Transition':d.started===d.ended?'Même jour':'Jour suivant'})
    case 149:{
      const sides=['Nord','Est','Sud','Ouest'],unknown=sides.filter((s,i)=>norm(d['limit'+i])==='indéterminé')
      return result('Feuille de bornage contradictoire','Contacter les voisins identifiés et relever les limites restantes.',{...Object.fromEntries(sides.map((s,i)=>[s,d['limit'+i]])),'À reconnaître':unknown.join(', ')||'Aucune limite'},unknown.length?today:null)
    }
    case 152:return result('Annexe de passage',d.route?'Reporter le tracé sur le plan et vérifier le droit de passage.':'Vérifier les servitudes avant diffusion.',{'Projet de mention':d.route?d.route+' · bénéficiaire déclaré '+d.holder:'Aucun passage déclaré','Lotissement':read('developments').name})
    case 151:case 153:case 154:case 155:case 156:case 158:case 159:{
      const area=d.ha*10000+d.ares*100+d.ca,available=d.measured-d.publicArea
      const change=100*(d.measured-area)/area,value=Math.round(available*d.rate),lot=read('lots')
      if(n===151)return result('Réserve pour emprise publique','Déduire l’emprise de l’offre provisoire avant validation du plan.',{'Disponible provisoire (m²)':round(available),'Exclu (m²)':d.publicArea,'Valeur exclue (FCFA)':Math.round(d.publicArea*d.rate)})
      if(n===153)return result('Table de conversion foncière','Contrôler la concordance avec le plan annexé.',{'Hectares en m²':d.ha*10000,'Ares en m²':d.ares*100,'Centiares en m²':d.ca,'Total (m²)':area,'Total (ha)':round(area/10000)})
      if(n===154)return result('Rapprochement des trois surfaces','Conserver l’acte comme référence distincte du relevé terrain.',{'Acte (m²)':area,'Terrain (m²)':d.measured,'Stock (m²)':lot.area,'Écart stock / acte (m²)':round(lot.area-area)})
      if(n===155)return result('Écart de mesurage','Chiffrer l’incidence du relevé sur la valeur brute.',{'Variation (m²)':round(d.measured-area),'Variation (%)':round(change),'Incidence (FCFA)':Math.round((d.measured-area)*d.rate)})
      if(n===156)return result('Fourchette de contrôle','Faire revoir toute mesure hors de cet intervalle.',{'Minimum (m²)':round(max0(area*(1-d.threshold/100))),'Maximum (m²)':round(area*(1+d.threshold/100)),'Marge en points':round(d.threshold-Math.abs(change))})
      if(n===158)return result('Ventilation de l’estimation','Justifier la valeur des améliorations par des pièces séparées.',{'Sol (FCFA)':value,'Améliorations (FCFA)':d.works||0,'Estimation totale (FCFA)':String(BigInt(value)+BigInt(d.works||0))})
      return result('Comparaison au prix affiché','Contrôler le positionnement de l’offre avant publication.',{'Base nette (m²)':round(available),'Prix du m²':d.rate,'Estimation (FCFA)':value,'Écart du prix affiché':lot.price-value})
    }
    default:throw Error('Aucune opération pour '+file.originEx)
  }
}
