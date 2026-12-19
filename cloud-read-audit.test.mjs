import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {dispatch} from './api/index.mjs'

// Chaque appel rouvre une base depuis le seul blob en mémoire. Aucun service distant.
test('Vercel · la consultation autorisée est auditée après réouverture, sans réécrire le blob sur refus',async t=>{
  const config={NODE_ENV:'production',VAULT_KEY:randomBytes(32).toString('hex'),MFA_KEY:randomBytes(32).toString('hex'),BLOB_READ_WRITE_TOKEN:'test'}
  for(const [name,value] of Object.entries(config)){
    const previous=process.env[name]
    process.env[name]=value
    t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous})
  }
  let bytes,etag,writes=0,race=false
  const storage={
    head:async()=>etag?{etag:race?'"changed"':etag}:null,
    get:async()=>bytes?{blob:{etag},stream:new Response(bytes).body}:null,
    put:async(path,next,options)=>{
      if(etag)assert.equal(options.ifMatch,etag.slice(1,-1))
      bytes=Buffer.from(next)
      etag='"revision-'+(++writes)+'"'
    }
  }
  async function request(cookie,method,path,body,status=200){
    const res={statusCode:200,setHeader(k,v){if(k.toLowerCase()==='set-cookie')this.cookie=v.split(';')[0]},end(v){this.data=v?JSON.parse(v):null}}
    const headers={host:'127.0.0.1',cookie,'content-type':'application/json'}
    await dispatch({method,url:'/api/'+path,body,headers,socket:{remoteAddress:'127.0.0.1'}},res,storage)
    assert.equal(res.statusCode,status,method+' '+path+' '+(res.data?.error||''))
    return path==='auth/login'?res.cookie:res.data
  }
  const admin=await request('','POST','auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
  const manager=await request('','POST','auth/login',{login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})
  const me=(await request(manager,'GET','auth/me')).user
  const submit=(caseType,details)=>request(admin,'POST','caseFiles',{caseType,linkedId:1,stage:'review',evidence:'PJ',assignee:'admin',details},201)
  const open=await submit('clientProfile',{purpose:'Visite d’achat',identity:'Non demandée',mobile:'0700123456'})
  const date=new Date().toISOString().slice(0,10)
  const grant=await submit('taskDelegation',{task:open.id,holder:'admin',agency:me.agencyId,recipient:me.id,substitute:me.login,start:date,end:date})
  await request(manager,'PATCH','caseFiles/'+grant.id,{stage:'approved',expectedRevision:grant.revision})
  const path='index?route=delegated-task/1/'+grant.id
  const before=writes
  await request(admin,'GET',path,undefined,404)
  await request('','GET',path,undefined,401)
  race=true
  await request(manager,'GET',path,undefined,409)
  race=false
  assert.equal(writes,before)
  assert.equal((await request(manager,'GET',path)).task,open.id)
  const reads=async(kind,id,actor)=>(await request(admin,'GET','audit')).rows.filter(r=>r.action==='read'&&r.kind===kind&&Number(r.id)===Number(id)&&r.actor===actor)
  assert.equal((await reads('caseFiles',open.id,me.login)).length,1)
  assert.equal(writes,before+1)
  await request(admin,'PUT','scanner/config',{enabled:true,keepOriginalImage:true})
  const imageDataUrl='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const {scanId}=await request(admin,'POST','scanner/extract',{category:'document',imageDataUrl})
  const start=writes
  await request(admin,'GET','scanner/scans')
  await request(admin,'GET','scanner/scans/99999',undefined,404)
  assert.equal(writes,start)
  assert.equal((await request(admin,'GET','scanner/scans/'+scanId)).image,imageDataUrl)
  assert.equal((await reads('scanner_scans',scanId,'admin')).length,1)
  assert.equal(writes,start+1)
})
