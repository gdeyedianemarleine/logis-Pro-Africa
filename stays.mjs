// Locations meublées et règles de calcul saisies par l’agence · contrôles du serveur.
import './public/stays-core.js'
import {PAYMENT_METHODS} from './finance.mjs'

export const staySchema=Object.freeze({
  stays:'propertyId guest phone? email? clientId? arrival departure persons? status cleaning? discount? upfront? upfrontPaid? upfrontDate? upfrontMethod? balancePaid? balanceDate? balanceMethod? refund? refundDate? notes?',
  stayRates:'propertyId label rateStart? rateEnd? nightly minNights?',
  taxRules:'taxYear label base taxRate taxCut? taxFrom? taxTo? legalRef? checkedOn? notes?'
})
export const stayNumbers=['persons','cleaning','discount','upfront','upfrontPaid','balancePaid','refund','nightly','minNights','taxYear','taxRate','taxCut','taxFrom','taxTo']
export const stayDecimals=['taxRate','taxCut']
export const stayDates=['arrival','departure','upfrontDate','balanceDate','refundDate','rateStart','rateEnd','checkedOn']
export const STATUSES=['Option','Confirmée','Arrivée','Terminée','Annulée']
export const stayChoices={'stays.status':STATUSES,'stays.upfrontMethod':PAYMENT_METHODS,'stays.balanceMethod':PAYMENT_METHODS,'taxRules.base':stayCore.BASES}
const show=d=>d.split('-').reverse().join('/')

export function validateStay(kind,row,old,{get,list,check,actor,today}){
  if(kind==='taxRules'){
    check(row.taxYear>=2000&&row.taxYear<=2100,'Année invalide.');check(row.taxRate<=100&&(row.taxCut??0)<=100,'Un taux est compris entre 0 et 100.')
    check(row.taxTo===undefined||row.taxTo>(row.taxFrom??0),'La fin de tranche dépasse le début.');check(!row.checkedOn||row.checkedOn<=today,'La date de vérification est future.')
    return
  }
  const property=get('properties',row.propertyId)
  check(!property.mergedInto&&!(property.unitCount>1),'Choisissez un logement précis, pas une série ou un bien fusionné.')
  if(kind==='stayRates'){
    check(row.nightly>0,'Indiquez un prix par nuit.');check(!!row.rateStart===!!row.rateEnd&&(!row.rateStart||row.rateStart<=row.rateEnd),'Indiquez le début et la fin de la saison, dans l’ordre.')
    check(!list('stayRates').some(r=>r.id!==row.id&&r.propertyId===row.propertyId&&(row.rateStart?r.rateStart&&r.rateStart<=row.rateEnd&&row.rateStart<=r.rateEnd:!r.rateStart)),row.rateStart?'Une autre saison couvre déjà ces dates pour ce bien.':'Ce bien a déjà un tarif de base.',409)
    row.minNights=row.minNights||1;return
  }
  for(const k of ['cleaning','discount','upfront','upfrontPaid','balancePaid','refund'])row[k]=row[k]??0
  check(row.arrival<row.departure,'Le départ doit suivre l’arrivée.');check(stayCore.nights(row.arrival,row.departure)<=365,'Un séjour dure un an au plus.')
  check(!old||!['Annulée','Terminée'].includes(old.status)||old.status===row.status,'Ce séjour est clos. Son statut ne change plus.',409)
  const moved=!old||['propertyId','arrival','departure'].some(k=>old[k]!==row[k])
  if(moved&&old)check(['Option','Confirmée','Arrivée'].includes(old.status),'Ce séjour est clos. Ses dates ne changent plus.',409)
  if(stayCore.live(row)){
    const hit=stayCore.clash(list('stays'),list('leases'),row)
    check(!hit,hit?.kind==='lease'?'Ce bien est sous bail du '+show(hit.row.start)+' au '+show(hit.row.end)+'.':'Ce bien est déjà réservé du '+show(hit?.row.arrival||'')+' au '+show(hit?.row.departure||'')+'.',409)
  }
  // Le prix est figé à la réservation ; un tarif modifié ensuite ne change pas un séjour convenu.
  if(moved){
    const q=stayCore.quote(list('stayRates'),row)
    check(!q.missing.length,'Aucun tarif pour la nuit du '+show(q.missing[0]||'')+'. Ajoutez d’abord un tarif.');check(q.nights>=q.min,'Séjour de '+q.min+' nuits au moins pour ce tarif.')
    row.nights=q.nights;row.lines=q.lines
  }else{row.nights=old.nights;row.lines=old.lines}
  row.total=row.lines.reduce((s,l)=>s+l.nights*l.nightly,0)+row.cleaning-row.discount
  check(row.total>=0,'La remise dépasse le prix.');check(row.upfront<=row.total,'L’acompte demandé dépasse le total.')
  for(const [amount,date,method,name] of [['upfrontPaid','upfrontDate','upfrontMethod','l’acompte'],['balancePaid','balanceDate','balanceMethod','le solde']]){
    if(row[amount]>0){check(row[date]&&row[date]<=today,'Indiquez la date de paiement pour '+name+', sans date future.');check(row[method],'Indiquez le mode de paiement pour '+name+'.')}
    else{delete row[date];delete row[method]}
  }
  check(row.refund<=row.upfrontPaid+row.balancePaid,'Le remboursement dépasse les sommes reçues.')
  if(row.refund>0)check(row.refundDate&&row.refundDate<=today,'Indiquez la date du remboursement, sans date future.');else delete row.refundDate
  check(row.status==='Annulée'||stayCore.paid(row)<=row.total,'Les sommes reçues dépassent le total.')
  check(!['Arrivée','Terminée'].includes(row.status)||row.arrival<=today,'La date d’arrivée n’est pas atteinte.')
  row.reference=old?.reference||'SEJ-'+row.arrival.slice(0,4)+'-'+String(row.id).padStart(4,'0')
  row.createdBy=old?.createdBy||actor;row.updatedBy=actor;row.updatedAt=new Date().toISOString()
}
export function guardStay(kind,old,data,check){
  if(kind==='stays'&&!data)check(!old.upfrontPaid&&!old.balancePaid,'Ce séjour a reçu un paiement. Annulez-le pour garder sa trace.',409)
}
