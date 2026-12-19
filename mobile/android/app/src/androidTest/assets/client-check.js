// Données fictives isolées dans la WebView de test, sans requête réseau.
function photo(color) {
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  ctx.fillStyle=color
  ctx.fillRect(0,0,80,80)
  return canvas.toDataURL('image/png')
}
const front=photo('red'), back=photo('blue'), today='2027-01-10'
for(const role of ['Propriétaire','Locataire']){
  const client={id:1,idType:'CNI',idNumber:'FICTIF',role,idExpiry:today}
  const add=(img,face)=>Object.assign(client,logisIdentityFaces.changes(client,{},img,null,face))
  add(front,'idFrontImage')
  if(!clientDocumentStatus(client,{},today).missing.includes('verso'))throw Error('Verso manquant ignoré')
  add(front,'idBackImage')
  if(!clientDocumentStatus(client,{},today).errors.length)throw Error('Copie du recto acceptée')
  add(back,'idBackImage')
  if(client.idFrontImage!==front||client.idBackImage!==back)throw Error('Faces inversées ou perdues')
  const details={revision:1,packet:2,original:'Oui',consistent:'Oui',category:'Mandat'}
  const packet={id:2,caseType:'documentPacket',stage:'approved',approvedBy:'A',linkedId:1,details:{reference:'TEST'}}
  const state={caseFiles:[packet]}
  const review=caseTools.review(caseTools.find('clientVerification'),details,{record:client,state,today,stage:'approved'})
  if(review.errors.length)throw Error(review.errors.join())
  state.caseFiles.push({...packet,id:3,caseType:'clientVerification',details})
  if(!clientDocumentStatus(client,state,today).valid)throw Error('Visa absent')
  if(clientDocumentStatus(client,state,'2027-01-11').valid)throw Error('Expiration ignorée')
}
return 'OK'
