// Les mois révolus conservent leur titulaire même en cas de paiement tardif.
// Pour le mois de la mutation, la date d’encaissement tranche sans prorata.
export function ownerForTerm(property,month,date){
  const history=property.ownerHistory
  if(!history?.length)return property.ownerId
  const next=history.find(h=>month<h.effective.slice(0,7)||date<h.effective)
  return next?.from??property.ownerId
}

const normalized=ref=>String(ref??'').normalize('NFKC').replace(/\s+/g,'').toUpperCase()
const validDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&
  Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v

// À exécuter dans la transaction du dossier de contrôle, après double visa.
// Aucun montant, rapprochement, versement ou reçu antérieur n’est réécrit.
export function applyOwnerTransfer(file,ctx){
  const {get,list,check,today,update}=ctx
  check(file?.caseType==='leaseLandlordChange'&&file.stage==='approved'&&file.approvedBy&&
    file.approvedBy!==file.preparedBy&&file.approvedBy!==file.author,'Visa indépendant du changement de bailleur requis.',409)
  const {owner,effective,deed,previous}=file.details
  const lease=get('leases',file.linkedId)
  const property=get('properties',lease.propertyId)
  const from=property.ownerId
  const history=property.ownerHistory||[]
  check(validDate(effective)&&lease.start<=effective&&effective<=lease.end&&effective<=today,
    'La date d’effet doit appartenir au bail et être atteinte.')
  check(normalized(deed)&&Number.isSafeInteger(owner)&&owner>0,'Acte et nouveau propriétaire requis.')
  check(Array.isArray(history)&&!history.some(h=>h.caseId===file.id),'Changement déjà appliqué ou historique invalide.',409)
  for(const [index,h] of history.entries()){
    const last=history[index-1]
    check(validDate(h.effective)&&h.to!==h.from&&(!last||(last.to===h.from&&last.effective<h.effective)),
      'Historique de propriété incohérent.',409)
  }
  const latest=history.at(-1)
  check(!latest||(latest.to===from&&latest.effective<effective),'La mutation doit suivre la dernière date d’effet.',409)
  const expected=previous??file.metrics?.['Bailleur précédent']
  const expectedProperty=file.metrics?.['Bien concerné']
  check((expected==null||Number(expected)===from)&&(expectedProperty==null||Number(expectedProperty)===property.id),
    'Le bien ou son bailleur a changé depuis le visa.',409)
  check(from!==owner&&get('contacts',from).role==='Propriétaire'&&get('contacts',owner).role==='Propriétaire',
    'Les deux bailleurs doivent être distincts et avoir la qualité de propriétaire.',409)
  const leases=new Set(list('leases').filter(l=>l.propertyId===property.id).map(l=>l.id))
  check(!list('payments').some(p=>leases.has(p.leaseId)&&p.month>=effective.slice(0,7)&&p.date>=effective&&
    (p.snapshot?.owner?.id??p.snapshot?.property?.ownerId)!==owner),
    'Un reçu existant contredit la date de mutation. Vérifiez les encaissements avant de poursuivre.',409)
  const duplicate=list('caseFiles').some(c=>c.id!==file.id&&c.caseType===file.caseType&&leases.has(c.linkedId)&&
    (c.stage==='approved'||c.approvedBy)&&normalized(c.details.deed)===normalized(deed))
  check(!duplicate,'Cet acte a déjà été visé pour ce bien.',409)
  const mandates=list('mandates').filter(m=>m.propertyId===property.id&&m.scope!=='owner_all'&&!m.ownerId)
  // Les mandats historiques de bien sans titulaire ne doivent pas être
  // attribués implicitement à l’acquéreur par le changement de propriétaire.
  for(const m of mandates)update('mandates',{...m,ownerId:from})
  const entry={from,to:owner,effective,caseId:file.id,leaseId:lease.id}
  update('properties',{...property,ownerId:owner,ownerHistory:[...history,entry]})
  return {propertyId:property.id,leaseId:lease.id,previousOwnerId:from,ownerId:owner,effective,retainedMandates:mandates.length}
}
