import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {applyPurge,guardScanDelete,purgeTarget} from './document-purge.mjs'
import {application} from './server.mjs'

const check=(ok,message,status=422)=>{if(!ok)throw Object.assign(Error(message),{status})}
const seed=db=>db.prepare("INSERT INTO scanner_scans(id,createdAt,category,image,backImage) VALUES(7,'2023-01-01T00:00:00.000Z','document','data:image/png;base64,YWJj','')")
  .run()
const details=t=>({targetScan:t.id,targetDigest:t.digest,category:t.category,since:t.since,purpose:'Contrôle de dossier',duration:365,
  action:'Purger un scan',visa:'V-7',hold:'Non'})
test('EX479 · gel, conservation, altération, quarantaine et liens empêchent la purge',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec('CREATE TABLE scanner_scans(id INTEGER PRIMARY KEY,createdAt,category,actor,label,source,confidence,extracted,image,backImage)')
  seed(db)
  const target=purgeTarget(db,7,check)
  const file={id:1,caseType:'retentionReview',evidence:'P',stage:'approved',author:'a',preparedBy:'a',approvedBy:'b',details:details(target)}
  const rows={contacts:[],properties:[],caseFiles:[file]}
  const ctx={actor:'b',role:'manager',userId:2,db,check,list:k=>rows[k],today:'2024-01-01',
    deleteScan:id=>db.prepare('DELETE FROM scanner_scans WHERE id=?').run(id)}
  assert.throws(()=>guardScanDelete(7,rows.caseFiles,check,'document'),/conservation/)
  assert.throws(()=>applyPurge(file,{...ctx,role:'agent'}),/Droits/)
  assert.throws(()=>applyPurge(file,{...ctx,today:'2023-12-31'}),/Échéance/)
  assert.throws(()=>applyPurge({...file,stage:'review'},ctx),/visée/)
  assert.throws(()=>applyPurge({...file,details:{...file.details,action:'Proposer la purge'}},ctx),/visée/)
  for(const details of [{category:'Documents',hold:'Oui'},{category:'document',action:'Conserver',duration:400,since:'2023-01-01'}]){
    rows.caseFiles.push({id:2,caseType:'retentionReview',stage:'review',details})
    assert.throws(()=>applyPurge(file,ctx),/conservation/)
    rows.caseFiles.pop()
  }
  rows.caseFiles.push({caseType:'documentPacket',stage:'archived',details:{source:'Réception en ligne',pages:'7R'}})
  assert.throws(()=>applyPurge(file,ctx),/quarantaine/)
  rows.caseFiles.pop()
  rows.contacts.push({idFrontImage:'data:image/jpeg;base64,YWJj'})
  assert.throws(()=>applyPurge(file,ctx),/liée/)
  rows.contacts.pop()
  rows.properties.push({attachments:[{image:'data:image/jpeg;base64,YWJj'}]})
  assert.throws(()=>applyPurge(file,ctx),/liée/)
  rows.properties.pop()
  db.exec("UPDATE scanner_scans SET backImage='data:image/png;base64,YWJj'")
  assert.throws(()=>applyPurge(file,ctx),/changé/)
  assert.equal(db.prepare('SELECT count(*) AS n FROM scanner_scans').get().n,1)
})

async function setupApi(t){
  const dir=mkdtempSync(join(tmpdir(),'logis-test-purge-'))
  const path=join(dir,'agency.sqlite')
  const app=await application(path)
  const db=new DatabaseSync(path)
  t.after(()=>{db.close();app.close();rmSync(dir,{recursive:true,force:true})})
  seed(db)
  async function req(cookie,method,path,data,status=200){
    let header,raw
    const input=Readable.from(data?[Buffer.from(JSON.stringify(data))]:[])
    const request={method,url:'/api/'+path,headers:{host:'127.0.0.1:5173','content-type':'application/json',cookie},socket:{remoteAddress:'127.0.0.1'},[Symbol.asyncIterator]:()=>input[Symbol.asyncIterator]()}
    const response={statusCode:200,setHeader(k,v){if(k.toLowerCase()==='set-cookie')header=String(v).split(';')[0]},end(v){raw=JSON.parse(v)}}
    try{await app.respond(request,response)}catch(e){response.statusCode=e.status||500;raw={error:e.message}}
    assert.equal(response.statusCode,status,path+' '+(raw?.error||''))
    return path==='auth/login'?header:raw
  }
  const admin=await req('','POST','auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
  return {db,req,admin}
}

test('EX479 · API, visa indépendant puis exécution confirmée, unique et auditée',async t=>{
  const {admin,req}=await setupApi(t)
  const add=async role=>{
    const account={role,agencyId:1,login:'purge.'+role,name:'Test '+role,password:'CheckManager!2026'}
    const {code}=await req(admin,'POST','admin/users',account)
    return req('','POST','auth/login',{login:account.login,password:account.password,code})
  }
  const manager=await add('manager'),agent=await add('agent')
  await req(agent,'GET','scanner/purge-target/7',null,403)
  const target=await req(admin,'GET','scanner/purge-target/7')
  assert.deepEqual(Object.keys(target).sort(),['category','digest','id','since'])
  const file=await req(admin,'POST','caseFiles',{caseType:'retentionReview',linkedId:1,evidence:'Archive',stage:'review',details:details(target)},201)
  const url='case-executions/'+file.id
  const action={confirmation:String(file.id),expectedRevision:2}
  await req(admin,'POST',url,action,409)
  await req(admin,'DELETE','scanner/scans/7',null,409)
  await req(manager,'PATCH','caseFiles/'+file.id,{stage:'approved',expectedRevision:1})
  await req(agent,'POST',url,action,403)
  await req(manager,'POST',url,{...action,confirmation:'0'},422)
  await req(manager,'POST',url,{...action,expectedRevision:1},409)
  assert.equal((await req(manager,'GET','scanner/purge-target/7')).digest,target.digest)
  const result=await req(manager,'POST',url,action)
  assert.equal(result.execution.result.digest,target.digest)
  assert.equal(result.execution.result.id,7)
  await req(admin,'GET','scanner/scans/7',null,404)
  assert.equal((await req(manager,'POST',url,action)).replay,true)
  assert.deepEqual((await req(admin,'GET','caseFiles/'+file.id)).execution,result.execution)
})

test('Suppression directe · les empreintes historiques et les deux faces liées restent protégées',async t=>{
  const {db,admin,req}=await setupApi(t)
  const image='data:image/png;base64,YWJj'
  const backImage='data:image/png;base64,ZGVm'
  db.prepare('UPDATE scanner_scans SET backImage=? WHERE id=7').run(backImage)
  const digest=createHash('sha256').update('def').digest('hex')
  const packet={caseType:'documentPacket',stage:'archived'}
  const save=db.prepare('INSERT INTO records(kind,id,data) VALUES(?,?,?)')
  const del=db.prepare('DELETE FROM records WHERE kind=? AND id=?')
  const fixtures=[
    ['contacts',{idFrontImage:'data:image/jpeg;base64,YWJj'}],
    ['contacts',{idBackImage:backImage}],
    ['properties',{attachments:[{image:'data:image/jpeg;base64,ZGVm',category:'photo'}]}],
    ['caseFiles',{...packet,approvedBy:'Visa',details:{pages:'80R 81V',hashes:digest}}],
    ['caseFiles',{...packet,details:{source:'Réception en ligne',hashes:digest.toUpperCase()}}]
  ]
  const route='scanner/scans/7'
  for(const [kind,record] of fixtures){
    save.run(kind,'99991',JSON.stringify({id:99991,...record}))
    const denial=await req(admin,'DELETE',route,null,409)
    assert.match(denial.error,/liée à un autre dossier/)
    assert.deepEqual(await req(admin,'GET',route),{image,backImage})
    del.run(kind,'99991')
  }
  save.run('contacts','99991',JSON.stringify({id:99991,idFrontImage:'data:image/png;base64,eHl6'}))
  assert.deepEqual(await req(admin,'DELETE',route),{ok:true,id:7})
  await req(admin,'GET',route,null,404)
  await req(admin,'DELETE',route,null,404)
})
