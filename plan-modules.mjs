// Modules ouverts selon la formule de l’agence, réglés par la plateforme et contrôlés par le serveur.
// Sans réglage, tout est ouvert : l’arrivée de cette fonction ne retire rien aux agences existantes.
import {DEFAULT_SAAS_PLANS} from './platform-store.mjs'
export const MODULES={portails:'Portails partenaires et page publique',api:'Accès des logiciels tiers (API, QGIS, notifications)',messagerie:'Messagerie et campagnes',assistant:'Assistant et textes',fichiers:'Ajout de fichiers volumineux',cartes:'Relief, images et bâtiments',preuves:'Preuves de date'}
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}

export function planModules(db,{log}){
  db.exec('CREATE TABLE IF NOT EXISTS plan_modules(plan TEXT PRIMARY KEY,off TEXT NOT NULL)')
  const planOf=id=>db.prepare('SELECT plan FROM subscriptions WHERE agencyId=?').get(id)?.plan??null
  const offOf=plan=>JSON.parse(db.prepare('SELECT off FROM plan_modules WHERE plan=?').get(plan)?.off||'[]')
  const off=agencyId=>{const plan=planOf(agencyId);return plan?offOf(plan):[]}
  function list(){
    const used=db.prepare('SELECT plan,count(*) AS n FROM subscriptions GROUP BY plan').all(),names=[...new Set([...Object.keys(DEFAULT_SAAS_PLANS),...used.map(u=>u.plan)])]
    return {modules:MODULES,plans:names.map(plan=>({plan,off:offOf(plan),agencies:used.find(u=>u.plan===plan)?.n||0}))}
  }
  function set(actor,data){
    check(typeof data?.plan==='string'&&list().plans.some(p=>p.plan===data.plan),'Formule inconnue.')
    check(Array.isArray(data.off)&&data.off.every(m=>Object.hasOwn(MODULES,m)),'Module inconnu.')
    const value=Object.keys(MODULES).filter(m=>data.off.includes(m))
    db.prepare('INSERT INTO plan_modules VALUES(?,?) ON CONFLICT(plan) DO UPDATE SET off=excluded.off').run(data.plan,JSON.stringify(value))
    log(actor,'Modules de la formule · '+(value.length?'fermés : '+value.join(', '):'tous ouverts'),data.plan)
    return list()
  }
  return {off,list,set}
}
// Module concerné par une action de l’écran « Accès externes ». Révoquer, lire ou supprimer reste toujours possible.
export const actionModule=action=>['invite','publish','form-set','send'].includes(action)?'portails':['key','hook'].includes(action)?'api':['anchor','tsa-set','tsa-file'].includes(action)?'preuves':null
