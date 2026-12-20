// Contre-épreuve sur base de démonstration privée uniquement. Ne jamais écrire sur la source.
import {DatabaseSync,backup} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {isDeepStrictEqual} from 'node:util'
import assert from 'node:assert/strict'
import {application} from '../server.mjs'

function inspect(path,read){
  const connection=new DatabaseSync(path,{readOnly:true})
  try{return read(connection)}finally{connection.close()}
}
async function clone(source,target){
  const connection=new DatabaseSync(source,{readOnly:true})
  try{await backup(connection,target)}finally{connection.close()}
}
function records(path){
  return inspect(path,c=>c.prepare('SELECT kind,id,data FROM records ORDER BY kind,id').all())
}
function saved(path,kind,id){
  return inspect(path,c=>{
    const row=c.prepare('SELECT data FROM records WHERE kind=? AND id=?').get(kind,String(id))
    return row&&JSON.parse(row.data)
  })
}
export async function counterfactual(dir,source,file,path,options){
  const folder=mkdtempSync(join(dir,'control-'))
  const db=join(folder,'control.sqlite')
  const resource=path.split('/')[0]
  const original=records(source)
  let app,server
  try{
    await clone(source,db)
    await clone(source+'.auth.sqlite',db+'.auth.sqlite')
    const copy=new DatabaseSync(db)
    try{
      const change=copy.prepare(`UPDATE records SET data=json_remove(data,'$.application')
        WHERE kind='caseFiles' AND id=? AND json_extract(data,'$.originEx')=?
        AND json_extract(data,'$.application.automation') IS NOT NULL`).run(String(file.id),file.originEx)
      assert.equal(change.changes,1)
    }finally{copy.close()}
    app=await application(db)
    server=createServer((req,res)=>app.respond(req,res).catch(err=>res.writeHead(err.status||500).end(JSON.stringify({error:err.message}))))
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,options)
    const control=await response.json()
    assert.ok(response.status<500 && ![401,403].includes(response.status),'Session ou service témoin indisponible '+response.status)
    const baseline=response.ok&&control.id?saved(db,resource,control.id):null
    return (status,actual)=>{
      const proof={withoutActivation:response.status}
      if(status>=400){
        assert.ok(isDeepStrictEqual(original,records(source)),'Une opération refusée a modifié des fiches')
        proof.rollback=true
        proof.reason=actual.error
        if(response.ok&&baseline)proof.effect='refus'
      }else if(actual.id&&options.method!=='DELETE'){
        const persisted=saved(source,resource,actual.id)
        assert.ok(persisted,'Fiche résultante absente')
        proof.persisted=true
        if(baseline){
          const keys=new Set([...Object.keys(baseline),...Object.keys(persisted)])
          const fields=[...keys].filter(k=>!['id','history','at','updatedAt','createdAt','sourceAtVisa','stamp','metrics','application','derivedMetrics','verificationToken','closedAt','openedAt'].includes(k)&&!isDeepStrictEqual(persisted[k],baseline[k]))
          const metricNames=new Set([...Object.keys(persisted.metrics||{}),...Object.keys(baseline.metrics||{})])
          for(const k of metricNames)if(!isDeepStrictEqual(persisted.metrics?.[k],baseline.metrics?.[k]))fields.push('metrics.'+k)
          if(fields.length){
            proof.effect='enrichissement'
            proof.fields=fields
          }
        }else if(response.status===409)proof.effect='autorisation'
      }
      return proof
    }
  }finally{
    server?.close()
    app?.close()
    rmSync(folder,{recursive:true,force:true})
  }
}
