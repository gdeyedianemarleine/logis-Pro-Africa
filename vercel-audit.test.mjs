// Application locale avec données fictives et remplacement intégral du stockage Blob.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {BlobPreconditionFailedError} from '@vercel/blob'
import {dispatch} from './api/index.mjs'

async function setup(t){
  const env={NODE_ENV:'production',VAULT_KEY:randomBytes(32).toString('hex'),MFA_KEY:randomBytes(32).toString('hex'),BLOB_READ_WRITE_TOKEN:'simulation'}
  for(const [key,value] of Object.entries(env)){
    const prior=process.env[key]
    process.env[key]=value
    t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior})
  }
  let bytes,etag
  const stats={heads:0,writes:0,conflict:false}
  const storage={
    head:async()=>{stats.heads++;return etag?{etag}:null},
    get:async(_,opts)=>{
      assert.equal(opts.access,'private')
      assert.equal(opts.useCache,false)
      return bytes?{blob:{etag},stream:new Response(bytes).body}:null
    },
    put:async(_,raw,opts)=>{
      assert.equal(opts.access,'private')
      if(etag)assert.equal(opts.ifMatch,etag.slice(1,-1))
      if(stats.conflict)throw new BlobPreconditionFailedError()
      bytes=Buffer.from(raw)
      etag='"version-'+(++stats.writes)+'"'
    }
  }
  const client=async creds=>{
    let cookie=''
    async function api(path,data,method=data?'POST':'GET',status=200){
      const headers={host:'127.0.0.1',cookie,'content-type':'application/json'}
      const res={statusCode:200,headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v},end(v){this.data=JSON.parse(v)}}
      await dispatch({url:'/api/'+path,method,body:data,headers,socket:{remoteAddress:'127.0.0.1'}},res,storage)
      assert.equal(res.statusCode,status,path+' '+(res.data?.error||''))
      assert.match(res.headers['cache-control'],/no-store/)
      if(res.headers['set-cookie'])cookie=res.headers['set-cookie'].split(';')[0]
      return res.data
    }
    if(creds)await api('auth/login',creds)
    return api
  }
  const admin=await client({login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})
  return {stats,admin,client}
}

test('Vercel · aperçu sans écriture ni modification de la révision, application persistée',async t=>{
  const {stats,admin,client}=await setup(t)
  const manager=await client({login:'agence',password:'EssaiAgence!2026',code:'AGENCE-DEMO-2026'})
  const row=await admin('caseFiles',{originEx:'EX026',caseType:'clientProfile',linkedId:1,stage:'review',evidence:'Recette locale',
    details:{purpose:'Visite d’achat',identity:'Non demandée',postal:'BP 026'}},'POST',201)
  const approved=await manager('caseFiles/'+row.id,{stage:'approved',expectedRevision:row.revision},'PATCH')
  const path='index?route=/case-applications/'+row.id+'/'
  const {writes,heads}=stats
  const request={action:'preview',expectedRevision:approved.revision}
  const {preview}=await admin(path,request)
  assert.equal(stats.heads,heads)
  assert.equal(preview.changes[0].values.postalAddress,'BP 026')
  const repeat=await admin(path,Buffer.from(JSON.stringify(request)))
  assert.equal(repeat.preview.token,preview.token)
  assert.equal(stats.writes,writes)
  assert.equal((await admin('contacts/1')).postalAddress,undefined)
  await admin(path,{action:'apply',expectedRevision:approved.revision,token:preview.token,confirmation:String(row.id)})
  assert.equal(stats.writes,writes+1)
  assert.equal((await admin('contacts/1')).postalAddress,'BP 026')
  assert.deepEqual((await admin('caseFiles/'+row.id)).application.result,preview.result)
})

test('Vercel · audit durable des lectures de pièces, confidentialité en cas de conflit',async t=>{
  const {stats,admin}=await setup(t)
  await admin('scanner/config',{enabled:true,keepOriginalImage:true},'PUT')
  const imageDataUrl='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const {scanId}=await admin('scanner/extract',{category:'document',imageDataUrl})
  const {writes,heads}=stats
  const path='index?route=scanner/scans/'+scanId+'/'
  await admin('scanner/scans')
  await admin('scanner/scans/999999',null,'GET',404)
  assert.equal(stats.writes,writes)
  stats.conflict=true
  const denied=await admin(path,null,'GET',409)
  assert.deepEqual(Object.keys(denied),['error'])
  assert.equal(stats.writes,writes)
  stats.conflict=false
  assert.equal((await admin(path)).image,imageDataUrl)
  const traces=(await admin('audit')).rows.filter(r=>r.kind==='scanner_scans'&&r.action==='read')
  assert.equal(traces.length,1)
  assert.equal(Number(traces[0].id),scanId)
  assert.equal(traces[0].actor,'admin')
  assert.deepEqual(Object.keys(traces[0]).sort(),['action','actor','at','id','kind','seq'])
  assert.equal(stats.heads,heads)
  assert.equal(stats.writes,writes+1)
})

test('Vercel · refus d’export et de partage journalisés, autres refus sans écriture',async t=>{
  const {admin,client,stats}=await setup(t)
  const login='agent.recette',password='DonneesTest!2026'
  const {code}=await admin('admin/users',{login,password,name:'Agent fictif',role:'agent',agencyId:1,restrictions:['exports']})
  const agent=await client({login,password,code})
  const guest=await client()
  const {writes}=stats
  await guest('export-check',{},'POST',401)
  await agent('case-applications/1',{action:'preview'},'POST',403)
  await agent('audit',null,'GET',403)
  assert.equal(stats.writes,writes)
  await agent('export-check',{},'POST',403)
  await agent('index?route=rgpd/contacts/1/export',null,'GET',403)
  await agent('client-links',null,'GET',403)
  await agent('client-links',{contact:1},'POST',403)
  const rows=(await admin('audit')).rows.filter(r=>r.actor===login&&r.action==='denied')
  assert.deepEqual(rows.map(r=>r.kind).sort(),['client_links','client_links','contacts','contacts'])
  assert.equal(stats.writes,writes+4)
})
