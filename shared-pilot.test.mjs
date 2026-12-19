import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dispatch} from './api/index.mjs'
import {randomBytes} from 'node:crypto'

test('Pilote Vercel · révision privée, session distincte, écriture concurrente et reprise',async t=>{
 const config={NODE_ENV:'production',VAULT_KEY:randomBytes(32).toString('hex'),MFA_KEY:randomBytes(32).toString('hex'),BLOB_READ_WRITE_TOKEN:'test'}
 for(const [k,v] of Object.entries(config)){
  const old=process.env[k]
  process.env[k]=v
  t.after(()=>{if(old===undefined)delete process.env[k];else process.env[k]=old})
 }
 let blob,etag,reads=0,race=false
 const storage={
  head:async()=>etag?{etag:race?'"obsolete"':etag}:null,
  get:async()=>{reads++;return blob?{blob:{etag},stream:new Response(blob).body}:null},
  put:async(path,bytes,options)=>{
   if(etag)assert.equal(options.ifMatch,etag.slice(1,-1))
   blob=Buffer.from(bytes);etag='"'+randomBytes(12).toString('hex')+'"'
  }
 }
 async function call(path,body,cookie='',revision='',user='',method=body?'POST':'GET'){
  const headers={host:'127.0.0.1',cookie,'x-user-id':String(user),'x-logis-revision':revision,'content-type':'application/json'}
  const response={statusCode:200,headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v},end(v){this.data=v?JSON.parse(v):null}}
  await dispatch({method,url:'/api/'+path,body,headers,socket:{remoteAddress:'127.0.0.1'}},response,storage)
  return response
 }
 const login=async()=>{
  const res=await call('auth/login',{login:'agence',password:'EssaiAgence!2026',code:'AGENCE-DEMO-2026'})
  assert.equal(res.statusCode,200)
  return {cookie:res.headers['set-cookie'].split(';')[0],user:res.data.user.id}
 }
 const pc=await login(),phone=await login()
 const read=(who,rev)=>call('state?photos=0',null,who.cookie,rev,who.user)
 const first=await read(pc)
 const token=first.headers['x-logis-revision']
 assert.ok(token)
 const before=reads
 assert.equal((await read(pc,token)).statusCode,204)
 assert.equal(reads,before)
 assert.equal((await read(phone,token)).statusCode,200)
 assert.equal((await read({...pc,user:pc.user+1},token)).statusCode,401)
 assert.equal((await read({...pc,cookie:''},token)).statusCode,401)
 const body={name:'Dossier fictif Pilote',role:'Locataire',phone:'0700112233'}
 race=true
 assert.equal((await call('contacts',body,phone.cookie)).statusCode,409)
 race=false
 assert.equal((await read(pc,token)).statusCode,204)
 assert.equal((await call('contacts',body,phone.cookie)).statusCode,201)
 const updated=await read(pc,token)
 assert.equal(updated.statusCode,200)
 assert.equal(updated.data.contacts.filter(x=>x.name===body.name).length,1)
 const id=updated.data.contacts.find(x=>x.name===body.name).id
 const expectedVersion=updated.data.editVersions.contacts[id]
 assert.ok(expectedVersion)
 const edit=(client,name)=>call('contacts/'+id,{name,expectedVersion},client.cookie,'',client.user,'PATCH')
 assert.equal((await edit(phone,'Version mobile')).statusCode,200)
 assert.equal((await edit(pc,'Version périmée')).statusCode,409)
 assert.equal((await read(pc)).data.contacts.find(x=>x.id===id).name,'Version mobile')
 await call('auth/logout',{},pc.cookie)
 assert.equal((await read(pc,updated.headers['x-logis-revision'])).statusCode,401)
 assert.equal((await read(phone)).statusCode,200)
})
