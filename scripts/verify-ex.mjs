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
const applying=process.env.EX_APPLY==='1'
const results=[]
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
      const res=await fetch(url+path,{method,headers:{cookie,...(key?{'Idempotency-Key':key}:{}),'content-type':'application/json'},body:JSON.stringify(data)})
      const body=await res.json()
      if(status?res.status!==status:!res.ok)throw Error(path+' '+res.status+' '+body.error)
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
      // Pour l’annonce du lot déjà vendu, le visa déclenche le retrait obligatoire.
      const revision=e.id==='EX290'?3:2
      assert.equal(persisted.revision,revision)
      if(e.id==='EX290'){
        assert.equal(persisted.withdrawalRequired.kind,'caseFiles')
        assert.equal(persisted.withdrawalRequired.id,row.id)
        assert.ok(Number.isFinite(Date.parse(persisted.withdrawalRequired.stamp)))
      }
      assert.deepEqual(persisted.details,row.details)
      assert.deepEqual(persisted.metrics,approved.metrics)
      if(ui)assert.deepEqual(await ui.read(row),persisted)
      if(input.verify)await input.verify(persisted,after)
      if(applying){
        const path='case-applications/'+row.id
        const before=await post('state?photos=0')
        const {preview}=await post(path,{action:'preview',expectedRevision:revision})
        const unchanged=await post('state?photos=0')
        for(const key of ['lots','caseFiles','contacts','properties','tickets','payments'])assert.deepEqual(unchanged[key],before[key])
        const request={action:'apply',expectedRevision:revision,confirmation:String(row.id),token:preview.token}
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
        assert.equal(file.revision,revision+1)
        assert.deepEqual(file.application,applied.application)
        if(ui)assert.deepEqual(await ui.read(file),file)
        await (await import('./assert-'+group+'.mjs')).verify(file,latest,before)
        Object.assign(result,{applied:true,outcome:preview.result,changes:preview.changes})
        const close={action:'close',confirmation:String(row.id),expectedRevision:revision+1,note:'Référence du suivi'}
        await post(path,{...close,note:''},'POST',422)
        assert.equal((await post(path,close)).application.closed.note,close.note)
        assert.ok((await post(path,close)).replay)
      }
      if(effects){
        await effects.execute(ctx,persisted,after,async()=>{app.close();app=null;app=await application(db)},ui)
        await input.after?.()
        result.executed=true
      }
      Object.assign(result,{ok:true,browser:!!ui,metrics:persisted.metrics,revision:applying?revision+1:revision})
    }catch(error){result.error=error.message;process.exitCode=1}
    finally{await input?.cleanup?.();app?.close();app=null}
    results.push(result)
    console.log(e.id,e.caseType,result.ok?'OK':result.error)
  }
  assert.ok(results.length)
  if(process.env.EX_RESULTS)writeFileSync(join(process.env.EX_RESULTS,group+'.json'),JSON.stringify(results,null,2)+'\n')
}finally{await ui?.close();app?.close();server.close();rmSync(dir,{recursive:true,force:true})}
