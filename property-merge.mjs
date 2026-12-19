// EX138. L’appelant détient la transaction de l’agence et enregistre le résultat sur le dossier visé.
import './public/property-layout.js'
import './public/cases-core.js'
import './public/cases-property.js'

export function applyMerge(file,ctx){
  const {check,get,list}=ctx
  check(file?.caseType==='unitMerge'&&file.stage==='approved'&&file.approvedBy&&Number.isSafeInteger(file.id),
    'Une fusion de locaux visée est requise.',409)
  const definition=globalThis.caseTools.find('unitMerge')
  const {data:d}=globalThis.caseTools.parse(definition,file.details,true)
  check(d.effective<=ctx.today,'La date d’effet de la fusion n’est pas encore atteinte.',409)
  const first=get('properties',file.linkedId)
  const second=get('properties',d.second)
  const parents=[first,second]
  check(first&&second&&first.id!==second.id,'Choisissez deux locaux existants et distincts.',409)
  check(parents.every(p=>p.ownerId&&p.city&&p.address&&p.type&&p.rooms>0&&p.rent>0),
    'Complétez les caractéristiques des deux locaux avant la fusion.',409)
  const state=Object.fromEntries(['properties','leases','mandates','visits','caseFiles'].map(kind=>[kind,list(kind)]))
  const review=globalThis.caseTools.review(definition,d,{state,record:first,today:ctx.today,id:file.id,stage:'approved'})
  check(!review.errors.length,review.errors.join(' · '),409)
  // Le tarif et la surface présentés au visa ne doivent pas changer silencieusement.
  for(const label of ['Type retenu','Loyer retenu','Surface cumulée']){
    if(file.metrics?.[label]!=null)check(file.metrics[label]===review.metrics[label],
      'Les caractéristiques des locaux ont changé depuis le visa. Faites réexaminer la fusion.',409)
  }
  const target={
    name:d.target,ownerId:first.ownerId,type:globalThis.propertyLayout.mergeType(first,second,d.type),city:first.city,address:first.address,
    rent:d.rent??(first.rent+second.rent),unitCount:1
  }
  // Un décompte inconnu sur une porte ne vaut pas zéro. Les anciennes pièces restent à leur source.
  for(const key of Object.keys(globalThis.propertyLayout.labels)){
    if(parents.every(p=>p[key]!=null)){
      const value=first[key]+second[key]
      check(Number.isSafeInteger(value)&&value>=0,'Décompte invalide pour le nouveau bien.',409)
      target[key]=value
    }
  }
  if(parents.some(p=>['Studio','Chambre'].includes(p.type))&&target.type!=='Commerce'){
    target.salons=Math.max(1,Math.min(target.rooms-1,target.salons||1))
    target.bedrooms=target.rooms-target.salons
  }
  if(parents.every(p=>p.area>0)){
    const area=first.area+second.area
    check(Number.isFinite(area)&&area<=Number.MAX_SAFE_INTEGER,'Surface cumulée invalide.',409)
    target.area=Number(area.toFixed(8))||area
  }
  const created=ctx.mutate('properties',null,target,null,ctx.actor,false,ctx.role,ctx.userId).row
  const mergedFrom=parents.map(p=>p.id)
  const meta={mergeCaseId:file.id,mergedAt:d.effective}
  ctx.update('properties',{...created,...meta,mergedFrom})
  for(const parent of parents){
    // Une porte déjà issue d’une fusion garde la date et la référence de sa création.
    const closure=parent.mergedFrom?{mergedIntoAt:d.effective,mergedIntoCaseId:file.id}:meta
    ctx.update('properties',{...parent,...closure,mergedInto:created.id})
  }
  return {propertyId:created.id,mergedFrom,effective:d.effective}
}
