// Documents locatifs vérifiables · données publiques écrites derrière le QR, tirées de la base et jamais de l’écran.
// Aucun nom de client et aucun montant.
const pad=(n,k)=>String(n).padStart(k,'0'),show=d=>d.split('-').reverse().join('/')
const span=r=>'Du '+show(r.start)+' au '+show(r.end)
export const RENTAL={
  leases:(r,{home})=>({document:'Contrat de bail',reference:'BAIL-'+r.start.slice(0,4)+'-'+pad(r.id,4),nature:home?.type||'',date:r.start,periode:span(r)}),
  mandates:(r,{home})=>({document:'Mandat de gestion',reference:'MANDAT-'+r.start.slice(0,4)+'-'+pad(r.id,4),nature:home?.type||'',date:r.start,periode:span(r)}),
  inspections:r=>r.status==='Validé'&&({document:'État des lieux',reference:'N° '+r.id,nature:r.type,date:r.date}),
  quotes:r=>r.status==='Validé'&&({document:'Devis de réparation',reference:'DEV-'+pad(r.id,5),nature:'',date:r.date}),
  settlements:r=>({document:'Décompte de sortie',reference:'N° '+r.id,nature:'',date:r.date}),
  rentRevisions:r=>['Notifiée','Appliquée'].includes(r.revisionState)&&({document:'Avis de révision de loyer',reference:'N° '+r.id,nature:'',date:r.noticeOn,periode:'À partir du '+show(r.revisedFrom)})
}
export function rentalFace(kind,row,list){
  const lease=row.leaseId?list('leases').find(l=>l.id===row.leaseId):null,home=list('properties').find(p=>p.id===(row.propertyId||lease?.propertyId)),shown=RENTAL[kind](row,{home})
  return shown?{...shown,commune:home?.city||'',superficie:null,date:shown.date||null,auteur:''}:null
}
