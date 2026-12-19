import {registerActivity} from './business-automation.mjs'
import {createHash} from 'node:crypto'
import {apply as agency} from './effects-agency.mjs'
import {apply as people} from './effects-people.mjs'
import {apply as land} from './effects-land.mjs'
import {apply as sales,salesSource} from './effects-sales.mjs'
import {apply as finance} from './effects-finance.mjs'
import {apply as offline} from './effects-offline.mjs'

export const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
export function applicationHandler(code){
  if(!/^EX\d{3}$/.test(code))return
  const n=Number(code.slice(2))
  if(!n||n>500||[13,14,138,179,252,373].includes(n))return
  return n<=80?agency:n<=160?people:n<=280?land:n<=360?sales:n<=440?finance:offline
}
export function applyCase(id,data,user,ctx){
  const {db,get,check,save}=ctx
  const file=get('caseFiles',id)
  const {action,expectedRevision,confirmation,token,note}=data||{}
  const run=applicationHandler(file.originEx)
  check(run&&ctx.valid(file)&&!file.execution&&file.stage==='approved'&&file.approvedBy&&file.approvedBy!==file.preparedBy,'Visa distinct et activité éligible requis.',409)
  check(['apply','preview','close','dispute','resolve','activate'].includes(action),'Action inconnue.')
  if(action!=='preview')check(confirmation===String(file.id),'Confirmez le numéro du dossier.')
  if(file.application&&(action==='apply'||action==='activate'&&file.application.automation||action==='close'&&file.application.closed))return {application:file.application,replay:true}
  check(file.revision===expectedRevision,'Version périmée. Rechargez le dossier.',409)
  const at=new Date().toISOString(),actor=user.login
  if(action==='activate'){
    // Reprise explicite d’un résultat 3.0.18 sans rejouer ses écritures.
    const app=file.application
    check(app&&!app.closed&&app.changes?.length===0&&file.sourceAtVisa,'Ancien dossier non éligible à la reprise.',409)
    const source=file.caseType==='salesOption'?salesSource(file,get,ctx.list):get(caseTools.find(file.caseType).link,file.linkedId)
    check(digest(source)===file.sourceAtVisa,'La fiche liée a changé. Un nouveau visa est requis.',409)
    const context={...ctx.context(),actor,userId:user.id,role:user.role,
      mutate:()=>check(false,'La reprise ne peut pas modifier une fiche liée.',409)}
    const original={...file,application:undefined}
    const result=run(original,context)
    check(digest(result)===digest(app.result),'Le calcul a changé. Faites viser le dossier actualisé.',409)
    const automation=registerActivity(original,context,result)
    check(automation,'Une procédure spécifique est requise.',409)
    Object.assign(app,{automation,activation:{actor,at}})
  }else if(action==='dispute'||action==='resolve'){
    const app=file.application
    const index=data.index
    check(app?.automation&&!app.closed,'Registre indisponible ou clôturé.',409)
    check(Number.isSafeInteger(index)&&index>=0&&index<app.automation.entries.length,'Ligne introuvable.')
    check(typeof note==='string'&&note.trim().length>=3&&note.length<=500,'Précisez le motif ou la résolution (3 à 500 caractères).')
    app.reviews??={}
    const history=app.reviews[index]??=[]
    const disputed=history.at(-1)?.status==='En écart'
    check(action==='resolve'?disputed:!disputed,'État de ligne incompatible avec la décision.',409)
    history.push({at,actor,note:note.trim(),status:disputed?'Résolu':'En écart'})
  }else if(action==='close'){
    check(!Object.values(file.application?.reviews||{}).some(history=>history.at(-1)?.status==='En écart'),
      'Résolvez les écarts du registre avant la clôture.',409)
    check(file.application,'Aucun résultat à clôturer.',409)
    check(typeof note==='string'&&note.trim().length>=3&&note.length<=500,'Décision de suivi requise (3 à 500 caractères).')
    file.application.closed={at,actor,note:note.trim()}
  }else{
    check(!file.application,'Déjà appliqué.',409)
    const source=file.caseType==='salesOption'?salesSource(file,get,ctx.list):get(caseTools.find(file.caseType).link,file.linkedId)
    check(!file.sourceAtVisa||file.sourceAtVisa===digest(source),'La fiche a changé depuis le visa. Faites viser un nouveau dossier.',409)
    const changes=[]
    const mutate=(kind,target,values)=>{
      check(file.sourceAtVisa,'Un nouveau visa est requis avant écriture sur une fiche ancienne.',409)
      const permitted={contacts:[23,25,26,27],properties:[127],tickets:[381,382,383,388,389,390,395],lots:[57,441]}
      check((permitted[kind]?.includes(Number(file.originEx.slice(2)))||kind==='lots'&&file.caseType==='salesOption'&&file.details.kind==='Réservation')&&ctx.writable(kind),'Écriture non autorisée.',403)
      const result=ctx.mutate(kind,target,values,null,actor,false,user.role,user.id)
      changes.push({kind,id:result.row.id,action:target?'update':'create',values:Object.fromEntries(Object.entries(values).filter(([k])=>k!=='expectedRevision'))})
      return result
    }
    db.exec('SAVEPOINT effect')
    const context={...ctx.context(),actor,userId:user.id,role:user.role,mutate}
    const result=JSON.parse(JSON.stringify(run(file,context)))
    check(result.title&&result.summary&&result.values,'Résultat incomplet.')
    const automation=registerActivity(file,context,result)
    const preview={result,changes,automation,token:digest([file.id,file.revision,user.id,ctx.agencyId,source,result,changes,automation])}
    if(action==='preview'){
      db.exec('ROLLBACK TO effect; RELEASE effect')
      return {preview}
    }
    check(preview.token===token,'Aperçu périmé. Vérifiez à nouveau les données.',409)
    db.exec('RELEASE effect')
    file.application={at,actor,result,changes,...(automation?{automation}:{})}
  }
  file.revision++
  save.run('caseFiles',String(file.id),JSON.stringify(file))
  db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('update','caseFiles',?,?)").run(file.id,actor)
  return {application:file.application}
}
