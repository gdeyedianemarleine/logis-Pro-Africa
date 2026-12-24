// Sommes payables en ligne d’une vente échelonnée ou d’une facture foncière. Calcul du serveur, à partir des registres.
import './public/land-core.js'
import './public/land-schema.js'
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const {context,schedule}=globalThis.landSheets
const WORDS={exigible:'Montant exigible à ce jour',prochaine:'Prochaine échéance',solde:'Solde complet'}

// choice : {type:'exigible'|'prochaine'|'solde'} ou {montant} pour une nouvelle imputation.
export function landPayable(rows,area,target,choice,today){
  const c=context(rows,today),sheet=area==='vente'?'ventes':'factures',r=c.rows(sheet).find(x=>x.id===target);check(r,'Dossier introuvable.',404)
  let rest,choices
  if(area==='facture'){
    check(r.type==='Facture'&&r.etat==='Émise','Seule une facture émise peut être payée.',409);rest=c.get('factures','reste',r)
    choices=[{type:'solde',montant:rest}]
  }else{
    check(!['Désistement','Option'].includes(r.etat),'Ce contrat ne permet pas de paiement en ligne.',409);rest=c.get('ventes','solde',r)
    const late=Math.min(rest,c.get('ventes','exigible',r)),paid=c.get('ventes','encaisse',r)
    let total=r.apport||0;const next=schedule(r).map(e=>({date:e.date,total:total+=e.amount})).find(e=>e.date>today&&e.total>paid)
    choices=[['exigible',late],['prochaine',next?Math.min(rest,next.total-paid):0],['solde',rest]].filter(([,v])=>v>0).map(([type,montant])=>({type,montant,...(type==='prochaine'?{date:next.date}:{})}))
  }
  check(rest>0,'Rien à régler pour ce dossier.',409)
  let amount
  if(choice?.montant)amount=Math.min(choice.montant,rest)
  else{const hit=choice?.type?choices.find(x=>x.type===choice.type):choices[0];check(hit,'Ce choix n’est plus disponible.',409);amount=hit.montant;choice={type:hit.type}}
  return {amount,plan:[{applied:amount}],contact:r.client??null,label:(area==='vente'?'Achat ':'Facture ')+r.reference+(choice?.type?' · '+WORDS[choice.type].toLowerCase():''),choices:choices.map(x=>({...x,nom:WORDS[x.type]}))}
}
