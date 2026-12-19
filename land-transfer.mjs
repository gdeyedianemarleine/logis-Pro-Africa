// Exécution dans la transaction de l’agence. Seul le registre interne du lot est mis à jour.
import './public/cases-core.js'
import './public/cases-land.js'
import './public/cases-sales.js'

export function applyLandTransfer(file,ctx){
  const {get,list,check,actor,userId,role,today,update}=ctx
  check(['manager','superadmin'].includes(role)&&actor&&Number.isSafeInteger(userId)&&userId>0,
    'Inscription du titulaire réservée à la direction.',403)
  check(file?.caseType==='landTransfer'&&Number.isSafeInteger(file.id)&&file.id>0,'Dossier de mutation attendu.')
  const approved=get('caseFiles',file.id)
  check(approved.caseType==='landTransfer'&&approved.stage==='approved'&&approved.approvedBy&&approved.evidence?.trim(),
    'Un dossier de mutation visé avec justificatif est obligatoire.',409)
  check(!approved.execution,'Cette mutation a déjà été exécutée.',409)
  check(approved.approvedBy!==approved.preparedBy&&approved.approvedBy!==approved.author,
    'Le visa de la mutation exige un autre responsable.',409)
  check(file.stage===approved.stage&&file.linkedId===approved.linkedId&&file.revision===approved.revision,
    'Le dossier a changé. Actualisez la fiche.',409)
  const lot=get('lots',approved.linkedId)
  const state={caseFiles:list('caseFiles'),contacts:list('contacts'),developments:[get('developments',lot.developmentId)]}
  const def=globalThis.caseTools.find('landTransfer')
  const result=globalThis.caseTools.review(def,approved.details,{
    id:approved.id,record:lot,state,today,stage:'approved'
  })
  check(!result.errors.length,result.errors.join(' · '),409)
  const {deed,sale,signatories}=approved.details
  const title=get('caseFiles',deed).details
  const closing=get('caseFiles',sale).details
  const change={holderId:lot.clientId,holderSince:title.confirmed,transferFileId:approved.id}
  update('lots',{...lot,...change})
  return {lotId:lot.id,previousHolderId:state.developments[0].ownerId,...change,
    signatories,deed,sale,act:closing.act,signedOn:closing.signature,proof:title.evidence,
    approvedBy:approved.approvedBy,recordedOn:today,actor,userId}
}
