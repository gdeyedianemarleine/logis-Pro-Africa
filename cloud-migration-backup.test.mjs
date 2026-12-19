import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {dispatch} from './api/index.mjs'

test('Migration Vercel · copie chiffrée privée vérifiée avant écriture, reprise sans écrasement',async t=>{
 const config={NODE_ENV:'production',VERCEL_ENV:'preview',VAULT_KEY:randomBytes(32).toString('hex'),MFA_KEY:randomBytes(32).toString('hex'),BLOB_READ_WRITE_TOKEN:'test'}
 for(const [name,value] of Object.entries(config)){
  const previous=process.env[name]
  process.env[name]=value
  t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous})
 }
 const main='immovia/v1.bin',backup='immovia/backups/pre-foncier-560-v1.bin',receipt=backup+'.verified'
 const files=new Map(),writes=[]
 let failure
 const storage={
  head:async name=>name===backup?{etag:files.get(name)?.etag.slice(1,-1)}:files.get(name),
  get:async(name,options)=>{
   assert.equal(options.access,'private')
   assert.equal(options.useCache,false)
   const file=files.get(name)
   if(!file)return null
   const data=name===backup&&failure==='corrupt'?Buffer.from('truncated'):file.data
   return {blob:{etag:file.etag},stream:new Response(data).body}
  },
  put:async(name,data,options)=>{
   assert.equal(options.access,'private')
   assert.equal(options.addRandomSuffix,false)
   const current=files.get(name)
   if(name!==main){
    assert.equal(options.allowOverwrite,false)
    assert.equal(current,undefined)
    if(failure===name)throw Error('Simulated storage failure')
   }else if(current)assert.equal(options.ifMatch,current.etag.slice(1,-1))
   writes.push(name)
   files.set(name,{data:Buffer.from(data),etag:'"revision-'+writes.length+'"'})
  }
 }
 const request=async(status,read=false)=>{
  const res={statusCode:200,setHeader(){},end(){}}
  const headers={host:'127.0.0.1','content-type':'application/json'}
  const body=read?undefined:{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'}
  await dispatch({method:read?'GET':'POST',url:read?'/api/auth/me':'/api/auth/login',body,headers,socket:{remoteAddress:'127.0.0.1'}},res,storage)
  assert.equal(res.statusCode,status)
 }
 await request(200)
 await request(200)
 const source=files.get(main)
 process.env.VERCEL_ENV='production'
 await request(200,true)
 assert.deepEqual(writes,[main,main])
 failure=backup
 await request(503)
 assert.deepEqual(writes,[main,main])
 failure='corrupt'
 await request(503)
 assert.deepEqual(writes,[main,main,backup])
 assert.deepEqual(files.get(backup).data,source.data)
 failure=receipt
 await request(503)
 assert.equal(files.get(main),source)
 failure=null
 await request(200)
 await request(200)
 assert.deepEqual(writes,[main,main,backup,receipt,main,main])
 assert.deepEqual(files.get(backup).data,source.data)
 files.get(backup).etag='"changed"'
 await request(503)
 files.delete(backup)
 await request(503)
 assert.deepEqual(writes,[main,main,backup,receipt,main,main])
})
