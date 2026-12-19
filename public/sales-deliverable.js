// Lignes brutes destinées à l’export interne. Les droits et l’encodage CSV
// sont contrôlés par le bouton d’export. Aucune écriture depuis ces projections.
;(()=>{
  const key=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
  const sector=l=>[l.developmentId,l.phaseCode,l.blockCode,l.number].join('/')
  const address=['Fiche lot','Programme','Tranche','Îlot','Lot']
  const coordinates=lot=>[lot.id,lot.developmentId,lot.phaseCode||'',lot.blockCode||'',String(lot.number)]
  const suspended=(lot,state)=>!lot||lot.freeze||lot.status==='Inactif'||prospectSales.suspended(lot,state)
  const dayCount=(start,end)=>Math.round((Date.parse(end)-Date.parse(start))/86400000)

  function offers(file,state,lot,date){
    if(suspended(lot,state))return null
    const entries=state.caseFiles.filter(r=>r.caseType==='salesOffer'&&r.stage==='approved'&&r.linkedId===file.linkedId)
      .sort((a,b)=>a.details.date.localeCompare(b.details.date)||a.id-b.id)
    const header=[...address,'Dossier','Offre','Offre précédente','Acquéreur n°','Date de l’offre','Valable jusqu’au',
      'Montant proposé (FCFA)','Honoraires vendeur (FCFA)','Net vendeur (FCFA)','Délai de paiement (jours)',
      'Réponse','Consentement signé','Validité au '+date]
    return [header,...entries.map(({id,details:d})=>[
      ...coordinates(lot),id,d.reference,d.previous||'',d.buyer,d.date,d.until,d.price,d.fees,d.price-d.fees,d.delay,
      d.decision,d.decision==='Acceptée'&&d.signature?'Oui':'Non',d.until<date?'Délai dépassé':'Dans le délai'
    ])]
  }

  function tour(file,state,date){
    const d=file.details
    if(d.status==='Absence')return null
    const ids=[file.linkedId,...prospectSales.list(d.others).map(Number)]
    const members=ids.map(id=>state.lots.find(l=>l.id===id))
    // Suspendre le bon complet. Une ligne manquante changerait le circuit validé.
    if(new Set(ids).size!==ids.length||members.some(l=>suspended(l,state)||
      d.status==='Prévue'&&!prospectSales.available(l,state,date)))return null
    members.sort((a,b)=>sector(a).localeCompare(sector(b),'fr',{numeric:true})||a.id-b.id)
    const header=['Bon','Visite initiale','Date','Début','Fin','Durée (min)','Véhicule','Repère','Présence','Étape',...address,'Surface (m²)']
    const minutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3))
    return [header,...members.map((l,i)=>[d.reference,d.previous||'',d.date,d.start,d.end,minutes(d.end)-minutes(d.start),
      d.vehicle,d.meeting,d.status,i+1,...coordinates(l),l.area])]
  }

  function calendar(file,state,lot,date){
    if(!lot)return null
    const isPlan=r=>r.caseType==='salePlan'&&r.linkedId===lot.id&&r.stage==='approved'
    const plans=state.caseFiles.filter(isPlan)
    const plan=isPlan(file)?file:plans.find(r=>r.id===(file.caseType==='planAmendment'?file.details.target:file.details.plan))
    if(!plan)return null
    const projection=prospectSales.planStatus(plan,state,date)
    const scenarios=[]
    if(projection)scenarios.push([plan,projection,'En vigueur'])
    else{
      // Une comparaison sans avenant n’active pas les futures lignes proposées.
      // Les plans déjà remplacés ne peuvent pas redevenir une proposition.
      if(!isPlan(file)||!plan.details.compare||state.caseFiles.some(r=>r.caseType==='planAmendment'&&r.linkedId===lot.id&&
        (r.stage==='approved'||r.stage==='archived'&&(r.approvedBy||r.history?.some(h=>h.stage==='approved')))&&
        [r.details.initial,r.details.target].includes(plan.id)))return null
      const initial=plans.find(r=>r.id!==plan.id&&key(r.details.reference)===key(plan.details.compare))
      const active=initial&&prospectSales.planStatus(initial,state,date)
      if(!active)return null
      // Simuler les nouvelles échéances sur la chaîne des remises du plan actif.
      // Le numéro de dossier affiché reste celui de la proposition.
      const preview=prospectSales.planStatus({...initial,details:{...plan.details,compare:initial.details.compare}},state,date)
      scenarios.push([initial,active,'En vigueur'],[plan,preview,'Proposition non activée'])
    }
    const result=[[...address,'Dossier','Plan','Situation','Rythme','Terme','Échéance','Principal (FCFA)',
      'Versé sur principal (FCFA)','Remise (FCFA)','Reste du terme (FCFA)','État au '+date,'Retard (jours)',
      'Appel','Acompte initial (FCFA)','Frais hors capital (FCFA)','Crédit excédentaire (FCFA)']]
    for(const [record,current,scenario] of scenarios){
      const d=record.details,active=scenario==='En vigueur'
      if(!current?.payments.length)return null
      current.payments.forEach((term,i)=>{
        const delay=active&&term.open&&term.date<date?dayCount(term.date,date):0
        const status=!active?'Simulation':!term.open?'Soldée':delay?'En retard':term.date===date?'Exigible ce jour':'À venir'
        const call=!active||!term.open?'Aucun':d.freezeUntil>=date?'Suspendu jusqu’au '+d.freezeUntil:
          current.next===term.date?'Prochain appel':'À suivre'
        // Les valeurs globales n’apparaissent qu’une fois par scénario.
        result.push([...coordinates(lot),record.id,d.reference,scenario,d.period,i+1,term.date,term.amount,
          term.applied,term.discount,term.open,status,delay,call,i?'':d.deposit,i?'':d.fees,i?'':current.credit])
      })
    }
    return result
  }

  function allocation(file,state){
    const d=file.details
    const lines=prospectSales.buyerStatement(d.buyer,state).lines.filter(r=>r.payment===d.payment)
    if(!lines.length||lines.reduce((n,r)=>n+r.value,0)!==d.received)return null
    const result=[['Dossier','Référence','Reçu déclaré','Acquéreur n°',...address,'Imputé (FCFA)','Crédit non affecté (FCFA)']]
    for(const line of lines){
      const l=line.lotId&&state.lots.find(r=>r.id===line.lotId)
      if(line.lotId&&l?.clientId!==d.buyer)return null
      result.push([file.id,d.reference,d.payment,d.buyer,...(l?coordinates(l):address.map(()=>'')),l?line.value:0,l?0:line.value])
    }
    return result
  }

  function make(file,state){
    if(!file?.id||!Array.isArray(state?.caseFiles)||!Array.isArray(state.lots)||!globalThis.prospectSales)return null
    const current=state.caseFiles.find(r=>r.id===file.id&&r.caseType===file.caseType&&r.linkedId===file.linkedId)
    if(current?.stage!=='approved'||!current.details)return null
    const lot=state.lots.find(l=>l.id===current.linkedId)
    const date=new Date().toISOString().slice(0,10)
    switch(current.caseType){
      case 'salesOffer':return offers(current,state,lot,date)
      case 'salesTour':return tour(current,state,date)
      case 'salePlan':case 'saleDiscount':case 'planAmendment':return calendar(current,state,lot,date)
      case 'saleAllocation':return allocation(current,state)
      default:return null
    }
  }
  globalThis.logisSalesDeliverable=Object.freeze({make})
})()
