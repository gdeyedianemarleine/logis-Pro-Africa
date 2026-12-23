import {rentAt} from './lease-life.mjs'
// Loyer exigible avant encaissements. Les charges restent justifiées séparément.
export function termAmount(lease,month,file){
  if(!file)return lease.rent
  const d=file.details
  if(d.waived==='Oui')return 0
  const length=d.basis==='30 jours'?30:new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate()
  const frozen=String(file.metrics?.['Loyer proratisé']??'').replace(/\s/g,'')
  const rent=/^\d+FCFA$/.test(frozen)?Number(frozen.slice(0,-4)):Math.round(lease.rent*d.occupied/length)
  if(!Number.isSafeInteger(rent)||rent<0||!Number.isSafeInteger(d.prepaid)||d.prepaid<0)
    throw Object.assign(Error('Vérifiez le montant visé du terme.'),{status:409})
  return Math.max(0,rent-d.prepaid)
}
export function rentDue(state,lease,month){
  lease={...lease,rent:rentAt(state.rentRevisions,lease,month)}
  const file=state.caseFiles?.findLast(c=>c.caseType==='leaseTermCheck'&&c.linkedId===lease.id&&
    (c.stage==='approved'||c.stage==='archived'&&c.approvedBy)&&c.details?.period===month+'-01')
  return termAmount(lease,month,file)
}
export function termBalances(state){
  const amounts={},leases=new Map(state.leases.map(l=>[l.id,l]))
  // Les mois révisés portent leur propre montant ; les écrans lisent tous cette table.
  for(const r of state.rentRevisions||[]){
    const lease=leases.get(r.leaseId);if(!lease||r.revisionState!=='Appliquée')continue
    let [y,m]=r.revisedFrom.split('-').map(Number)
    for(let month=r.revisedFrom.slice(0,7);month<=lease.end.slice(0,7);){amounts[lease.id+'/'+month]=rentAt(state.rentRevisions,lease,month);if(++m>12){m=1;y++}month=y+'-'+String(m).padStart(2,'0')}
  }
  for(const file of state.caseFiles){
    if(file.caseType!=='leaseTermCheck'||!(file.stage==='approved'||file.stage==='archived'&&file.approvedBy))continue
    const lease=leases.get(file.linkedId)
    if(!lease)continue
    const month=file.details.period.slice(0,7)
    amounts[lease.id+'/'+month]=termAmount({...lease,rent:rentAt(state.rentRevisions,lease,month)},month,file)
  }
  return amounts
}
