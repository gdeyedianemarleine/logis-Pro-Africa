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
  check(['apply','preview','close'].includes(action),'Action inconnue.')
  if(action!=='preview')check(confirmation===String(file.id),'Confirmez le numéro du dossier.')
  if(file.application&&(action==='apply'||action==='close'&&file.application.closed))return {application:file.application,replay:true}
  check(file.revision===expectedRevision,'Version périmée. Rechargez le dossier.',409)
  const at=new Date().toISOString(),actor=user.login
  if(action==='close'){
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
    const result=JSON.parse(JSON.stringify(run(file,{...ctx.context(),actor,userId:user.id,role:user.role,mutate})))
    check(result.title&&result.summary&&result.values,'Résultat incomplet.')
    const preview={result,changes,token:digest([file.id,file.revision,user.id,ctx.agencyId,source,result,changes])}
    if(action==='preview'){
      db.exec('ROLLBACK TO effect; RELEASE effect')
      return {preview}
    }
    check(preview.token===token,'Aperçu périmé. Vérifiez à nouveau les données.',409)
    db.exec('RELEASE effect')
    file.application={at,actor,result,changes}
  }
  file.revision++
  save.run('caseFiles',String(file.id),JSON.stringify(file))
  db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('update','caseFiles',?,?)").run(file.id,actor)
  return {application:file.application}
}
