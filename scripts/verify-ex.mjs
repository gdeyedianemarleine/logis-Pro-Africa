// Essais locaux indépendants. Les seules bases copiées sont créées par ce processus.
import {application} from '../server.mjs'
import {createServer} from 'node:http'
import {mkdtempSync,copyFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {once} from 'node:events'

const groups={agency:[1,80],people:[81,160],land:[161,280],sales:[281,360],finance:[361,440],offline:[441,500]}
const group=process.argv[2]
assert.ok(Object.hasOwn(groups,group))
const [from,to]=groups[group]
const {prepare}=await import('./fixtures-'+group+'.mjs')
const dir=mkdtempSync(join(tmpdir(),'logis-ex-'))
const base=join(dir,'base.sqlite'),db=join(dir,'test.sqlite')
let app,ui
const server=createServer((req,res)=>app.respond(req,res).catch(err=>res.writeHead(err.status||500).end(JSON.stringify({error:err.message}))))
const effects=process.env.EX_EFFECTS==='1'?await import('./ex-effects.mjs'):null
const instant=process.env.EX_INSTANT==='1'
const automate=instant||process.env.EX_AUTO==='1'
const applying=automate||process.env.EX_APPLY==='1'
const existing=new Set([26,27,57,127,312,314,383,388,389,390,395,441])
const results=[]
let observed,sourceFile
const differential=process.env.EX_CONTROL==='1'
async function checkAutomation(group,file,after,before,ctx,result){
  observed=[]
  sourceFile=file
  try{
    await (await import('./check-'+group+'.mjs')).verify(file,after,before,ctx)
    result.operations=observed
    if(process.env.EX_CHAIN==='1'){
      observed=null
      result.successors=[]
      const ids=new Set(after.caseFiles.map(f=>f.id))
      const fresh=await ctx.post('state?photos=0')
      for(const candidate of fresh.caseFiles.filter(r=>!ids.has(r.id)&&r.derivedMetrics?.length)){
        const actor=candidate.preparedBy==='admin'?ctx.manager:ctx.post
        const route='caseFiles/'+candidate.id
        const refusals={
          EX330:/Acte déjà signé/,
          EX461:/Complétez les pièces manquantes/,
          EX464:/Confirmez la référence OCR/,
          EX477:/Vérifiez l’identité et retirez les données des tiers/
        }
        if(refusals[file.originEx]&&candidate.stage==='review'){
          assert.equal(candidate.stage,'review')
          const blocked=await actor(route,{stage:'approved',expectedRevision:candidate.revision},'PATCH',422)
          assert.match(blocked.error,refusals[file.originEx])
          assert.deepEqual(await ctx.post(route),candidate)
          result.successors.push({type:candidate.caseType,stage:'review',refusal:blocked.error})
          continue
        }
        const row=candidate.stage==='review'?await actor(route,{stage:'approved',expectedRevision:candidate.revision},'PATCH'):candidate
        assert.ok(row.approvedBy&&row.approvedBy!==row.preparedBy,'Visa de la suite absent')
        const saved=await ctx.post(route)
        assert.deepEqual(saved.metrics,row.metrics)
        assert.ok(saved.derivedMetrics?.length,'Méthode de calcul perdue au second visa')
        result.successors.push({type:row.caseType,stage:row.stage,fields:saved.derivedMetrics})
      }
    }
  }finally{observed=null;sourceFile=null}
}
try{
  app=await application(base)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  async function login(login,password,code){
    const r=await fetch(url+'auth/login',{method:'POST',body:JSON.stringify({login,password,code}),headers:{'content-type':'application/json'}})
    assert.equal(r.status,200)
    const cookie=r.headers.get('set-cookie').split(';')[0]
    await r.text()
    return async(path,data,method=data?'POST':'GET',status,key)=>{
      const options={method,headers:{cookie,...(key?{'Idempotency-Key':key}:{}),'content-type':'application/json'},body:JSON.stringify(data)}
      const compare=differential&&observed&&method!=='GET'&&!path.startsWith('case-applications/')?
        await (await import('./effect-control.mjs')).counterfactual(dir,db,sourceFile,path,options):null
      const viaBrowser=!!(ui&&differential&&observed)
      const res=viaBrowser?await ui.operation(login,path,method,options.body,key):await fetch(url+path,options)
      const body=viaBrowser?res.data:await res.json()
      if(status?res.status!==status:!res.ok)throw Error(path+' '+res.status+' '+body.error)
      if(observed&&method!=='GET'){
        const op={resource:path.split('/')[0],method,status:res.status,...compare?.(res.status,body)}
        if(viaBrowser){
          op.browser=true
          if(op.resource==='caseFiles'&&body.derivedMetrics?.length){
            await ui.verifyCalculations(body)
            op.displayed=true
          }
        }
        observed.push(op)
      }
      return body
    }
  }
  const post=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const manager=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  if(process.env.EX_BROWSER==='1')ui=await (await import('./ex-browser.mjs')).openBrowsers(url.slice(0,-5))
  app.close();app=null
  const visa=(row,user=manager,status=200)=>user('caseFiles/'+row.id,{stage:'approved',expectedRevision:row.revision},'PATCH',status)
  const approve=async(caseType,linkedId,details,extra={})=>visa(await post('caseFiles',{caseType,linkedId,details,evidence:'Justificatif de recette',...extra,stage:'review'}))
  for(const e of logisExCatalog){
    const num=Number(e.id.slice(2))
    if(!e.caseType||num<from||num>to||process.argv[3]&&!e.id.match(process.argv[3]))continue
    if(effects&&!['EX013','EX014','EX138','EX179','EX252','EX373'].includes(e.id))continue
    if(applying&&['EX013','EX014','EX138','EX179','EX252','EX373'].includes(e.id))continue
    if(automate&&existing.has(num))continue
    let input
    const result={id:e.id,caseType:e.caseType,ok:false}
    try{
      for(const suffix of ['','.auth.sqlite'])copyFileSync(base+suffix,db+suffix)
      app=await application(db)
      const state=await post('state?photos=0')
      const ctx={state,post,approve,today:new Date().toISOString().slice(0,10),manager}
      input=await effects?.situation(ctx,e)??await prepare(ctx,e)
      assert.ok(input?.details,'Jeu absent')
      const row=ui?await ui.review(e,{evidence:'PV '+e.id,...input}):await post('caseFiles',{evidence:'PV '+e.id,...input,caseType:e.caseType,originEx:e.id,stage:'review'})
      assert.equal(row.stage,'review')
      await visa(row,post,403)
      if(instant){
        const before=await post('state?photos=0')
        const request={stage:'approved',applyOnApproval:true,expectedRevision:1}
        const route='caseFiles/'+row.id
        await post(route,request,'PATCH',403)
        const key='visa-'+e.id
        const approved=ui?await ui.approveInstant(row):await manager(route,request,'PATCH',200,key)
        assert.ok(approved.application?.automation,'Aucune activation')
        assert.equal(approved.revision,3)
        if(!ui)assert.deepEqual(await manager(route,request,'PATCH',200,key),approved)
        await manager(route,request,'PATCH',409)
        app.close();app=null;app=await application(db)
        const latest=await post('state?photos=0')
        const file=latest.caseFiles.find(r=>r.id===row.id)
        assert.deepEqual(file.application,approved.application)
        if(ui)assert.deepEqual(await ui.read(file),file)
        await checkAutomation(group,file,latest,before,{post,manager,approve,today:ctx.today},result)
        Object.assign(result,{ok:true,browser:!!ui,instant:true,automation:file.application.automation})
      }else{
        const approved=ui?await ui.approve(row):await visa(row)
        assert.equal(approved.stage,'approved')
        assert.notEqual(approved.approvedBy,approved.preparedBy)
        await visa(row,manager,409)
        app.close();app=null
        app=await application(db)
        const after=await post('state?photos=0')
        const persisted=after.caseFiles.find(r=>r.id===row.id)
        assert.equal(persisted.originEx,e.id)
        assert.equal(persisted.stage,'approved')
        assert.equal(persisted.revision,2)
        assert.deepEqual(persisted.details,row.details)
        assert.deepEqual(persisted.metrics,approved.metrics)
        if(ui)assert.deepEqual(await ui.read(row),persisted)
        if(input.verify)await input.verify(persisted,after)
        if(applying){
          const path='case-applications/'+row.id
          const before=await post('state?photos=0')
          const {preview}=await post(path,{action:'preview',expectedRevision:2})
          const unchanged=await post('state?photos=0')
          for(const key of ['lots','caseFiles','contacts','properties','tickets','payments'])assert.deepEqual(unchanged[key],before[key])
          const request={action:'apply',expectedRevision:2,confirmation:String(row.id),token:preview.token}
          await post(path,{...request,confirmation:''},'POST',422)
          await post(path,{...request,expectedRevision:1},'POST',409)
          await post(path,{...request,token:'expired'},'POST',409)
          const applied=ui?await ui.apply(row):await post(path,request)
          assert.deepEqual(applied.application.result,preview.result)
          assert.deepEqual(applied.application.changes,preview.changes)
          assert.equal((await post(path,request)).replay,true)
          app.close();app=null;app=await application(db)
          const latest=await post('state?photos=0')
          const file=latest.caseFiles.find(r=>r.id===row.id)
          assert.equal(file.revision,3)
          assert.deepEqual(file.application,applied.application)
          if(ui)assert.deepEqual(await ui.read(file),file)
          await (await import('./assert-'+group+'.mjs')).verify(file,latest,before)
          if(automate){
            const a=file.application.automation
            assert.ok(a?.register&&a.entries.length,'Registre absent')
            assert.deepEqual(a,preview.automation)
            await checkAutomation(group,file,latest,before,{post,manager,approve,today:ctx.today},result)
            result.automation=a
          }
          Object.assign(result,{applied:true,outcome:preview.result,changes:preview.changes})
          const close={action:'close',confirmation:String(row.id),expectedRevision:3,note:'Référence du suivi'}
          if(automate){
            const issue={...close,action:'dispute',index:0,note:'Écart de contrôle'}
            await post(path,{...issue,index:-1},'POST',422)
            await post(path,{...issue,action:'resolve'},'POST',409)
            const disputed=await post(path,issue)
            assert.equal(disputed.application.reviews[0][0].status,'En écart')
            await post(path,issue,'POST',409)
            await post(path,{...close,expectedRevision:4},'POST',409)
            const resolved=await manager(path,{...issue,action:'resolve',expectedRevision:4,note:'Source rapprochée'})
            assert.equal(resolved.application.reviews[0][1].status,'Résolu')
            assert.deepEqual(resolved.application.automation,result.automation)
            close.expectedRevision=5
            result.resolved=true
          }
          await post(path,{...close,note:''},'POST',422)
          assert.equal((await post(path,close)).application.closed.note,close.note)
          assert.ok((await post(path,close)).replay)
        }
        if(effects){
          await effects.execute(ctx,persisted,after,async()=>{app.close();app=null;app=await application(db)},ui)
          await input.after?.()
          result.executed=true
        }
        Object.assign(result,{ok:true,browser:!!ui,metrics:persisted.metrics,revision:applying?3:persisted.revision})
      }
    }catch(error){result.error=error.message;if(process.env.EX_DEBUG)console.error(error.stack);process.exitCode=1}
    finally{await input?.cleanup?.();app?.close();app=null}
    results.push(result)
    console.log(e.id,e.caseType,result.ok?'OK':result.error)
  }
  assert.ok(results.length)
  if(process.env.EX_RESULTS)writeFileSync(join(process.env.EX_RESULTS,group+'.json'),JSON.stringify(results,null,2)+'\n')
}finally{await ui?.close();app?.close();server.close();rmSync(dir,{recursive:true,force:true})}
