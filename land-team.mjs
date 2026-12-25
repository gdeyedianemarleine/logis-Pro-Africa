// Équipe foncière · paie des journaliers, badges de pointage et comptabilité de syndic, réunis pour le serveur et la sauvegarde.
import {landPayroll,attachPayroll,restorePayroll} from './land-payroll.mjs'
import {landBadges,attachBadges,restoreBadges} from './land-badges.mjs'
import {landSyndic,attachSyndic,restoreSyndic} from './land-syndic.mjs'

function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
export const TEAM=['/api/land-pay-sheets','/api/land-badges','/api/land-syndic']
export function landTeam(db,host){
  const payroll=landPayroll(db,host),badges=landBadges(db,host),syndic=landSyndic(db,host)
  const ways={'/api/land-pay-sheets':[payroll,['close','pay','cancel','erase'],['preview']],'/api/land-badges':[badges,['scan','renew'],['cards']],'/api/land-syndic':[syndic,['account','start','sync','receive','charge','income','settle','misc','reverse','close'],['preview']]}
  // Réponse d’une route : {out, changed}. Les droits sont contrôlés dans chaque module.
  function answer(path,data,params,user){
    const [part,writes,reads]=ways[path]
    // La paie couvre toutes les succursales, comme le journal comptable.
    if(part===payroll)check(!host.strict(user),'La paie couvre toutes les succursales : accès réservé au siège.',403)
    if(!data)return {out:part===payroll&&params.has('id')?payroll.read(params.get('id'),user):part===syndic?syndic.read({copro:Number(params.get('copro'))||0},user):part.overview(user)}
    check(writes.includes(data.action)||reads.includes(data.action),'Action inconnue.',404)
    check(!(user.restrictions||[]).includes('readOnly')||reads.includes(data.action),'Compte en lecture seule.',403)
    return {out:part[data.action](data,user),changed:writes.includes(data.action)&&data.action!=='renew'}
  }
  // Une personne effacée du registre Équipe l’est aussi ici.
  const removed=rows=>{for(const r of rows)if(r.deleted){payroll.forget(r.id);badges.forget(r.id)}}
  const keep=ops=>{if(Array.isArray(ops))for(const op of ops)if(op?.op==='del')payroll.keep(op.id)}
  return {answer,keep,removed,payroll,badges,syndic}
}
export function attachTeam(db,data){attachPayroll(db,data);attachBadges(db,data);attachSyndic(db,data)}
export function restoreTeam(db,data){restorePayroll(db,data.payroll);restoreBadges(db,data.badges);restoreSyndic(db,data.syndic)}
