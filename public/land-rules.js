// Même décision avant saisie et dans la transaction de réservation.
;(() => {
  function reasons(project, lot, mandates, date) {
    if (!project) return ['Lotissement inaccessible']
    const issues = []
    if (!['Urbain','Rural'].includes(project.regime)) issues.push('Régime foncier à qualifier')
    if (!project.planVersion) issues.push('Version du plan manquante')
    if (!project.visa || !project.reviewedBy) issues.push('Visa interne du plan requis')
    if (!mandates.some(m => m.ownerId === project.ownerId && !m.propertyId &&
      m.start <= date && date <= m.end && m.landRight === 'Réservation et vente'))
      issues.push('Mandat global actif autorisant la transaction requis')
    if (!lot.usageType || lot.usageType !== 'Commercialisable') issues.push('Affectation non commercialisable ou à préciser')
    if (lot.freeze) issues.push('Gel technique ou juridique en cours')
    if (!Number.isSafeInteger(lot.price) || lot.price <= 0) issues.push('Prix positif requis')
    return issues
  }
  function balance(project, lots) {
    lots=lots.filter(l=>l.status!=='Inactif')
    const cents = v => Math.round((v || 0) * 100)
    const allocated = lots.reduce((sum,l) => sum + cents(l.area),0)
    const roads = cents(project.roadArea)
    const other = cents(project.facilityArea)
    const market = lots.filter(l => l.usageType === 'Commercialisable').reduce((sum,l)=>sum+cents(l.area),0)
    return {residual:(cents(project.area)-roads-other-allocated)/100,
      yieldPercent:cents(project.area) ? 100*market/cents(project.area) : 0}
  }
  const fold=v=>String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
  // Les divisions exécutées sont immuables. Aucun rapprochement par numéro commercial.
  function ancestors(lot, files){
    const parents=new Map()
    function connect(child,parent){
      if(!parents.has(child))parents.set(child,new Set())
      parents.get(child).add(parent)
    }
    for(const c of files||[]){
      if(c.caseType==='cadParent'&&c.stage==='approved')connect(c.linkedId,c.details.parent)
      if(c.caseType!=='lotReferences'||!c.execution?.result?.childIds)continue
      for(const id of c.execution.result.childIds)connect(id,c.linkedId)
    }
    if(lot.parentLotId)connect(lot.id,lot.parentLotId)
    const seen=new Set(),queue=[lot.id]
    while(queue.length){
      const id=queue.pop()
      if(!id||seen.has(id))continue
      seen.add(id)
      for(const parent of parents.get(id)||[])queue.push(parent)
    }
    return seen
  }
  function affectedLots(stock,ids){
    const targets=new Set(ids.map(Number))
    const parents=new Map(stock.map(l=>[l.id,l.parentLotId]))
    return stock.filter(l=>{
      if(l.status==='Inactif')return false
      const seen=new Set()
      for(let id=l.id;id&&!seen.has(id);id=parents.get(id)){
        if(targets.has(id))return true
        seen.add(id)
      }
      return false
    })
  }
  function holds(lot,files=[],date){
    const issues=[],origins=[]
    issues.push(...(globalThis.logisCadastre?.holds?.(lot,files,date)||[]))
    const lineage=ancestors(lot,files)
    if(lot.status==='Inactif')issues.push('Lot inactif après division. Sélectionnez un lot enfant.')
    for(const c of files||[]){
      if(c.stage==='archived'||!c.details)continue
      const d=c.details
      if(c.caseType==='landOrigin'&&d.cadastre&&d.commune&&d.seller)origins.push(c)
      if(c.linkedId===lot.developmentId&&c.caseType==='landPlan'&&d.dispute==='Oui'&&
        d.phase&&fold(d.phase)===fold(lot.phaseCode))issues.push('Litige sur la tranche '+lot.phaseCode+'.')
      // Un gel manuel peut être levé indépendamment du dossier de contestation.
      // Chaque périmètre reste opposable à la commercialisation jusqu’à sa clôture.
      if(c.caseType==='landDispute'&&c.linkedId===lot.developmentId&&['review','approved'].includes(c.stage)
        &&String(d.ids||'').split(';').map(fold).some(id=>/^\d+$/.test(id)&&lineage.has(Number(id))))
        issues.push('Lot situé dans un périmètre contesté. Vérifiez les dossiers de litige ouverts.')
      if(c.linkedId!==lot.id){
        if(lineage.has(c.linkedId)&&['review','approved'].includes(c.stage)&&['ownerDispute','saleConflict'].includes(c.caseType))
          issues.push('Opposition sur une parcelle mère. Vérifiez les divisions antérieures.')
        continue
      }
      if(c.caseType==='urbanCheck'){
        const presented=fold(d.block),actual=fold(lot.blockCode)
        const allowed=String(d.blocks||'').split(';').map(fold)
        if(d.blocks&&[presented,actual].some(code=>code&&!allowed.includes(code)))
          issues.push('Îlot absent du périmètre approuvé.')
        else if(presented&&actual&&presented!==actual)issues.push('Îlot présenté différent de la fiche du lot.')
        if(d.lot&&fold(d.lot)!==fold(lot.number))issues.push('Numéro du lot différent de celui de l’ADU.')
      }
      // La division ou la vente ferait disparaître le lot promis, même avant la date d’effet.
      if(c.caseType==='lotEligibility'&&c.stage==='approved'&&['Partenaire','Compensation'].includes(d.allocation)&&(!d.end||d.end>=date))
        issues.push('Affectation réservée · '+d.allocation+(d.start>date?' à compter du '+d.start:'')+'.')
      if(c.caseType==='lotReferences'&&c.stage==='approved'&&d.change==='Projet de division'&&!c.execution)
        issues.push('Division visée en attente d’exécution.')
    }
    for(const a of origins){
      if(a.linkedId!==lot.developmentId)continue
      const ref=a.details
      if(origins.some(b=>a!==b&&fold(b.details.cadastre)===fold(ref.cadastre)&&
        fold(b.details.commune)===fold(ref.commune)&&fold(b.details.seller)!==fold(ref.seller))){
        issues.push('Cédants concurrents sur la référence cadastrale. Vente suspendue.')
        break
      }
    }
    return [...new Set(issues)]
  }
  // Les références anciennes et les affectations proviennent uniquement de dossiers visés.
  function attributes(lot,files,date){
    const former=new Set(),frontages=new Set(),uses=new Set()
    for(const c of files||[]){
      if(c.linkedId!==lot.id||c.stage!=='approved'||!['lotEligibility','lotReferences'].includes(c.caseType))continue
      const d=c.details
      if(d.former)former.add(d.former)
      if(d.start>date||d.end&&d.end<date)continue
      if(d.frontage)frontages.add(d.frontage.startsWith('Double')?'Double':'Simple')
      if(d.use)uses.add(d.use)
    }
    return {former:[...former].join(' '),matches:(frontage,use)=>
      (!frontage||frontages.has(frontage))&&(!use||uses.has(use)||uses.has('Mixte'))}
  }
  globalThis.logisLand = Object.freeze({reasons,balance,holds,attributes,affectedLots,ancestors})
})()
