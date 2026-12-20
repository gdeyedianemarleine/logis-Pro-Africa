// Les écritures déjà exécutées par leur propre procédure restent inchangées.
import * as agency from './automation-agency.mjs'
import * as people from './automation-people.mjs'
import * as land from './automation-land.mjs'
import * as sales from './automation-sales.mjs'
import * as finance from './automation-finance.mjs'
import * as offline from './automation-offline.mjs'

const existing=new Set([26,27,57,127,312,314,383,388,389,390,395,441])
function moduleFor(code){
  const n=Number(code.slice(2))
  if(existing.has(n))return
  return n<=80?agency:n<=160?people:n<=280?land:n<=360?sales:n<=440?finance:offline
}
export function registerActivity(file,ctx,result){
  const handler=moduleFor(file.originEx)
  if(!handler)return
  // Interdire toute écriture indirecte non annoncée dans l’aperçu.
  const {mutate,...readOnly}=ctx
  const data=handler.automate(structuredClone(file),readOnly,structuredClone(result))
  const {check}=ctx
  check(typeof data?.register==='string'&&data.register.trim()&&Array.isArray(data.entries)&&data.entries.length,
    'Aucune ligne de registre calculée.')
  check(data.entries.every(r=>r&&typeof r.label==='string'&&r.label.trim()&&r.value!=null&&
    Object.values(r).every(v=>v==null||typeof v==='string'||typeof v==='boolean'||Number.isFinite(v))),
    'Ligne de registre incomplète.')
  const json=JSON.stringify(data)
  check(Buffer.byteLength(json)<=512*1024,'Registre trop volumineux. Réduisez le périmètre.',413)
  return JSON.parse(json)
}

export function enforceActivities(kind,row,old,ctx){
  // La liste et l’état restent ceux de la même transaction.
  const docs=ctx.list('caseFiles')
  if(kind==='caseFiles'&&row.stage==='archived'&&old?.derivedMetrics)
    row.derivedMetrics=old.derivedMetrics
  const handlers=new Set()
  if(kind==='visits'&&old?.notes?.includes('[Visite · dossier '))handlers.add(people)
  for(const file of docs){
    if(file.caseType==='mandateRevocation'&&file.approvedBy)handlers.add(agency)
    if(file.caseType==='principalFunds'&&file.stage==='archived'&&file.application?.automation)handlers.add(finance)
    if(file.caseType==='saleCondition'&&['review','approved'].includes(file.stage))handlers.add(sales)
    if(file.stage==='approved'&&file.application?.automation&&file.originEx)
      handlers.add(moduleFor(file.originEx))
  }
  if(!handlers.size)return
  let snapshot
  const derive=kind==='caseFiles'&&['review','approved'].includes(row.stage)
  const original=derive?{...row.metrics}:null
  const context={...ctx,list:key=>key==='caseFiles'?docs:ctx.list(key),
    get state(){return snapshot??=ctx.snapshot()}}
  for(const handler of handlers)handler?.guard?.(kind,row,old,context)
  if(derive){
    const keys=Object.keys(row.metrics).filter(k=>row.metrics[k]!==original[k])
    for(const k of keys){
      const v=row.metrics[k]
      ctx.check(typeof v==='string'||typeof v==='boolean'||Number.isFinite(v),
        'Calcul incomplet sur la fiche liée. Vérifiez les données sources.',409)
    }
    if(keys.length)row.derivedMetrics=keys
  }
}
