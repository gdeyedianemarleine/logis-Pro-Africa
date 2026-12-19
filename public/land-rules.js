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
    const cents = v => Math.round((v || 0) * 100)
    const allocated = lots.reduce((sum,l) => sum + cents(l.area),0)
    const roads = cents(project.roadArea)
    const other = cents(project.facilityArea)
    const market = lots.filter(l => l.usageType === 'Commercialisable').reduce((sum,l)=>sum+cents(l.area),0)
    return {residual:(cents(project.area)-roads-other-allocated)/100,
      yieldPercent:cents(project.area) ? 100*market/cents(project.area) : 0}
  }
  globalThis.logisLand = Object.freeze({reasons,balance})
})()
