// Division dans la transaction du dossier visé. Le parent conserve ses références
// et sa surface historique. Les enfants nécessitent tarification et levée du gel.
import './public/cases-core.js'
import './public/land-rules.js'
import './public/cases-land.js'
import './public/cases-sales.js'

export function applyLotDivision(file,ctx){
  const {get,list,check,update,mutate,role,actor,userId,today}=ctx
  check(['manager','superadmin'].includes(role)&&Number.isSafeInteger(userId)&&userId>0&&actor,'Division réservée à la direction.',403)
  const current=get('caseFiles',file.id)
  check(current.revision===file.revision&&current.linkedId===file.linkedId,'Le dossier a changé. Rechargez-le avant la division.',409)
  file=current
  check(file.caseType==='lotReferences'&&file.details?.change==='Projet de division'&&
    file.stage==='approved'&&file.approvedBy&&file.approvedBy!==file.preparedBy&&file.approvedBy!==file.author&&
    file.evidence?.trim()&&!file.execution,
    'Projet de division visé avec justificatif obligatoire.',409)
  const parent=get('lots',file.linkedId)
  const state={lots:list('lots'),caseFiles:list('caseFiles')}
  const result=globalThis.caseTools.review(globalThis.caseTools.find(file.caseType),file.details,
    {stage:'approved',id:file.id,record:parent,state,today})
  check(!result.errors.length,result.errors.join(' · '),409)
  const segments=file.details.children.split(';').map(segment=>{
    const [number,size]=segment.split(':')
    return {number:number.trim(),area:Number(size.trim().replace(',','.'))}
  })
  const retired={...parent,status:'Inactif',divisionFileId:file.id,divisionDate:today}
  update('lots',retired)
  const childIds=[]
  for(const segment of segments){
    const data={...segment,developmentId:parent.developmentId,blockCode:parent.blockCode,phaseCode:parent.phaseCode,
      status:'Disponible',usageType:parent.usageType,price:0,freeze:'Technique'}
    const {row}=mutate('lots',null,data,null,actor,false,role,userId)
    update('lots',{...row,parentLotId:parent.id})
    childIds.push(row.id)
  }
  update('lots',{...retired,childIds})
  return {lotId:parent.id,childIds,divisionDate:today}
}
