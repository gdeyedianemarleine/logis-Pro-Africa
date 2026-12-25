// Vie du bail : immeubles, révisions de loyer, compteurs, assurances, sinistres et procédures.
// Aucun indice, tarif ou délai légal n’est fourni : l’agence saisit la valeur et sa référence.
export const lifeSchema=Object.freeze({
  buildings:'label ownerId? address? blocks? floorCount? notes?',
  unitPlaces:'propertyId buildingId? block? level? door? assetValue? valuedOn?',
  rentRevisions:'leaseId newRent revisedFrom revisionState noticeDays noticeOn? indexName? indexOld? indexNew? legalRef notes?',
  meters:'propertyId meterType meterNo? meterState? unitPrice? notes?',
  meterReadings:'meterId readOn readValue readBy? notes?',
  insurances:'propertyId coverType insurer policyNo? coverFrom coverTo premium? notes?',
  claims:'propertyId insuranceId? claimType claimState happenedOn declaredOn? claimRef? claimed? indemnity? settledOn? notes?',
  procedures:'leaseId subject procedureState court? lawyer? bailiff? claimed? closedOn? notes?',
  procedureSteps:'procedureId stepType stepOn nextOn? actRef? stepCost? notes?',
  procedurePapers:'procedureId stepId? paperName paperFile'
})
export const lifeRefs={buildingId:'buildings',meterId:'meters',insuranceId:'insurances',procedureId:'procedures',stepId:'procedureSteps'}
// Pièce d’un dossier : 900 Ko, contenu contrôlé d’après ses premiers octets.
export const PAPER_MAX=900*1024
const PAPERS=[['application/pdf',b=>b.toString('latin1',0,5)==='%PDF-'],['image/jpeg',b=>b[0]===0xff&&b[1]===0xd8&&b[2]===0xff],['image/png',b=>b.toString('hex',0,8)==='89504e470d0a1a0a'],['image/webp',b=>b.toString('latin1',0,4)==='RIFF'&&b.toString('latin1',8,12)==='WEBP']]
export function paperBytes(value){
  const m=typeof value==='string'&&value.length<=PAPER_MAX*4/3+100&&/^data:([a-z]+\/[a-z]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value),bytes=m&&Buffer.from(m[2],'base64')
  return bytes&&bytes.length<=PAPER_MAX&&PAPERS.some(([type,test])=>type===m[1]&&test(bytes))?{type:m[1],bytes}:null
}
export const lifeNumbers=['floorCount','assetValue','newRent','noticeDays','indexOld','indexNew','unitPrice','readValue','premium','claimed','indemnity','stepCost']
export const lifeDecimals=['indexOld','indexNew','unitPrice','readValue']
export const lifeDates=['valuedOn','revisedFrom','noticeOn','readOn','coverFrom','coverTo','happenedOn','declaredOn','settledOn','closedOn','stepOn','nextOn']
export const LEVELS=['2e sous-sol','1er sous-sol','Rez-de-chaussée','Mezzanine','1er étage',...Array.from({length:39},(_,i)=>i+2+'e étage')]
export const STEPS=['Relance amiable','Mise en demeure','Commandement de payer','Conciliation','Assignation','Audience','Décision','Signification','Recours','Exécution','Remise des clés','Autre acte']
export const lifeChoices={
  'unitPlaces.level':LEVELS,'rentRevisions.revisionState':['Préparée','Notifiée','Appliquée','Annulée'],
  'meters.meterType':['Eau','Électricité','Gaz'],'meters.meterState':['En service','Déposé'],
  'insurances.coverType':['Propriétaire','Locataire','Immeuble','Loyers impayés','Autre'],
  'claims.claimType':['Dégât des eaux','Incendie','Vol','Bris','Événement naturel','Responsabilité','Autre'],'claims.claimState':['À déclarer','Déclaré','En expertise','Indemnisé','Refusé','Clos'],
  'procedures.subject':['Loyers impayés','Expulsion','Troubles ou dégradations','Fin de bail','Autre'],'procedures.procedureState':['En cours','Suspendue','Terminée'],'procedureSteps.stepType':STEPS
}
const show=d=>d.split('-').reverse().join('/'),plus=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10)

// Loyer du bail pour un mois, après les révisions appliquées.
export function rentAt(revisions,lease,month){
  let last=null
  for(const r of revisions||[])if(r.leaseId===lease.id&&r.revisionState==='Appliquée'&&r.revisedFrom.slice(0,7)<=month&&(!last||r.revisedFrom>last.revisedFrom))last=r
  return last?last.newRent:lease.rent
}
export function validateLife(kind,row,old,{get,list,check,actor,role,today}){
  const past=(field,label)=>check(!row[field]||row[field]<=today,label+' ne peut pas être future.')
  const same=(...names)=>check(!old||names.every(n=>old[n]===row[n]),'Le rattachement de cette fiche ne change plus. Créez une nouvelle fiche.',409)
  if(kind==='buildings')check(!list(kind).some(b=>b.id!==row.id&&b.label.toLowerCase()===row.label.toLowerCase()),'Un immeuble porte déjà ce nom.',409)
  if(kind==='unitPlaces'){
    same('propertyId');check(!list(kind).some(p=>p.id!==row.id&&p.propertyId===row.propertyId),'Ce bien a déjà un emplacement.',409)
    if(row.buildingId){
      const b=get('buildings',row.buildingId),blocks=(b.blocks||'').split(',').map(x=>x.trim()).filter(Boolean)
      check(!row.block||blocks.includes(row.block),'Ce bâtiment n’est pas déclaré dans l’immeuble.')
      const floor=/^(\d+)(?:er|e) étage$/.exec(row.level||'');check(!floor||b.floorCount===undefined||+floor[1]<=b.floorCount,'L’immeuble n’a que '+b.floorCount+' étages.')
      check(!row.door||!list(kind).some(p=>p.id!==row.id&&p.buildingId===row.buildingId&&(p.block||'')===(row.block||'')&&(p.level||'')===(row.level||'')&&(p.door||'').toLowerCase()===row.door.toLowerCase()),'Cette porte est déjà attribuée.',409)
    }else check(!row.block&&!row.level&&!row.door,'Choisissez d’abord un immeuble.')
    past('valuedOn','La date de valeur')
  }
  if(kind==='rentRevisions'){
    same('leaseId');const lease=get('leases',row.leaseId),month=row.revisedFrom.slice(0,7),others=list(kind).filter(r=>r.id!==row.id&&r.leaseId===row.leaseId)
    check(!old||!['Appliquée','Annulée'].includes(old.revisionState),'Cette révision est close. Préparez-en une nouvelle.',409)
    check(row.newRent>0,'Indiquez le nouveau loyer.');check(row.revisedFrom.endsWith('-01'),'La révision commence le premier jour d’un mois.')
    check(row.revisedFrom>lease.start&&row.revisedFrom<=lease.end,'La date doit être comprise dans la durée du bail.')
    check((row.indexOld>0)===(row.indexNew>0)&&(row.indexOld>0)===!!row.indexName,'Indiquez le nom de l’indice, sa valeur de départ et sa nouvelle valeur, ou laissez les trois vides.')
    row.priorRent=rentAt(others,lease,month);check(row.newRent!==row.priorRent,'Le loyer ne change pas.')
    if(row.indexOld)row.indexedRent=Math.round(row.priorRent*row.indexNew/row.indexOld)
    if(row.indexedRent&&row.indexedRent!==row.newRent)check(row.notes,'Le montant diffère du calcul par l’indice. Expliquez-le dans les observations.')
    if(['Notifiée','Appliquée'].includes(row.revisionState)){
      check(row.noticeOn,'Indiquez la date de notification au locataire.');past('noticeOn','La date de notification')
      check(plus(row.noticeOn,row.noticeDays)<=row.revisedFrom,'Le préavis de '+row.noticeDays+' jours finit le '+show(plus(row.noticeOn,row.noticeDays))+'. Reportez la révision.')
    }
    if(row.revisionState==='Appliquée'){
      check(['manager','superadmin'].includes(role),'La direction applique la révision.',403);check(old?.revisionState==='Notifiée','Notifiez d’abord la révision.',409)
      check(!others.some(r=>r.revisionState==='Appliquée'&&r.revisedFrom>=row.revisedFrom),'Une révision plus récente est déjà appliquée.',409)
      check(!list('payments').some(p=>p.leaseId===lease.id&&p.month>=month),'Un loyer est déjà encaissé à partir de ce mois. Choisissez un mois suivant.',409)
      row.appliedBy=actor;row.appliedAt=new Date().toISOString()
    }
  }
  if(kind==='meters'){same('propertyId','meterType');row.meterState=row.meterState||'En service';check(!row.meterNo||!list(kind).some(m=>m.id!==row.id&&m.meterType===row.meterType&&m.meterNo===row.meterNo),'Ce numéro de compteur existe déjà.',409)}
  if(kind==='meterReadings'){
    same('meterId');past('readOn','La date de relevé');const all=list(kind).filter(r=>r.id!==row.id&&r.meterId===row.meterId)
    check(old||get('meters',row.meterId).meterState!=='Déposé','Ce compteur est déposé.',409)
    check(!all.some(r=>r.readOn===row.readOn),'Un relevé existe déjà à cette date.',409)
    check(!all.some(r=>r.readOn<row.readOn&&r.readValue>row.readValue),'Cet index est inférieur au relevé précédent. Pour un compteur remplacé, créez un nouveau compteur.')
    check(!all.some(r=>r.readOn>row.readOn&&r.readValue<row.readValue),'Cet index dépasse un relevé plus récent.')
  }
  if(kind==='insurances')check(row.coverFrom<=row.coverTo,'La fin de couverture précède le début.')
  if(kind==='claims'){
    same('propertyId');past('happenedOn','La date du sinistre');past('declaredOn','La date de déclaration');past('settledOn','La date de règlement')
    if(row.insuranceId){const i=get('insurances',row.insuranceId);check(i.propertyId===row.propertyId,'Cette assurance couvre un autre bien.');check(i.coverFrom<=row.happenedOn&&row.happenedOn<=i.coverTo,'Cette assurance ne couvrait pas la date du sinistre.')}
    check(!row.declaredOn||row.declaredOn>=row.happenedOn,'La déclaration précède le sinistre.')
    if(!['À déclarer','Clos'].includes(row.claimState))check(row.declaredOn,'Indiquez la date de déclaration.')
    if(row.claimState==='Indemnisé')check(row.indemnity>0&&row.settledOn,'Indiquez l’indemnité reçue et sa date.')
    check(!row.settledOn||row.settledOn>=(row.declaredOn||row.happenedOn),'Le règlement précède la déclaration.')
  }
  if(kind==='procedures'){
    same('leaseId');past('closedOn','La date de fin');check(old?.procedureState!=='Terminée','Cette procédure est terminée.',409)
    if(row.procedureState==='Terminée')check(row.closedOn,'Indiquez la date de fin.');else delete row.closedOn
  }
  if(kind==='procedureSteps'){
    same('procedureId');past('stepOn','La date de l’acte');check(get('procedures',row.procedureId).procedureState!=='Terminée','Cette procédure est terminée.',409)
    check(!row.nextOn||row.nextOn>=row.stepOn,'La prochaine échéance précède l’acte.')
  }
  if(kind==='procedurePapers'){
    check(!old,'Une pièce ne se modifie pas. Ajoutez la nouvelle version.',409)
    if(row.stepId)check(get('procedureSteps',row.stepId).procedureId===row.procedureId,'Cet acte appartient à un autre dossier.')
    check(paperBytes(row.paperFile),'Choisissez un PDF, JPEG, PNG ou WebP de 900 Ko au maximum.');check(!/[\\/<>\p{Cc}\p{Cf}]/u.test(row.paperName),'Nom de fichier invalide.')
    check(list(kind).filter(x=>x.procedureId===row.procedureId).length<20,'Vingt pièces au maximum par dossier.',409);row.addedAt=today
  }
  row.createdBy=old?.createdBy||actor
}
export function guardLife(kind,old,data,{get,check}){
  if(data)return
  if(kind==='rentRevisions')check(!['Notifiée','Appliquée'].includes(old.revisionState),'Cette révision a été notifiée. Gardez sa trace.',409)
  if(['procedureSteps','procedurePapers'].includes(kind))check(get('procedures',old.procedureId).procedureState!=='Terminée','Cette procédure est terminée.',409)
}
