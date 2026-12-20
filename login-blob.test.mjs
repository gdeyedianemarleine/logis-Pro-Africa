import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {BlobPreconditionFailedError} from '@vercel/blob'
import {dispatch} from './api/index.mjs'

async function fixture(t){
 for(const [key,value] of Object.entries({NODE_ENV:'production',VAULT_KEY:randomBytes(32).toString('hex'),MFA_KEY:randomBytes(32).toString('hex'),BLOB_READ_WRITE_TOKEN:'test'})){
  const old=process.env[key]
  process.env[key]=value
  t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old})
 }
 let bytes,version=0
 const stats={puts:0,reads:0}
 const storage={
  async head(){return bytes?{etag:'rev-'+version}:null},
  async get(){stats.reads++;return bytes?{blob:{etag:'"rev-'+version+'"'},stream:new Response(bytes).body}:null},
  async put(path,data,opts){
   stats.puts++
   if(bytes)assert.equal(opts.ifMatch,'rev-'+version)
   else assert.equal(opts.allowOverwrite,false)
   bytes=Buffer.from(data)
   version++
  }
 }
 async function call(url='/api/index?route=auth/login',body={login:'agence',password:'EssaiAgence!2026',code:'AGENCE-DEMO-2026'},cookie=''){
  const res={headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v},end(data){this.data=JSON.parse(data)}}
  await dispatch({url,body,method:body?'POST':'GET',headers:{host:'127.0.0.1',cookie,'content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}},res,storage)
  return res
 }
 const first=await call()
 assert.equal(first.statusCode,200)
 return {call,storage,stats,cookie:first.headers['set-cookie'].split(';')[0]}
}
test('Connexion Vercel · HEAD et GET avec guillemets différents désignent la même révision',async t=>{
 const {call,stats}=await fixture(t)
 assert.equal((await call()).statusCode,200)
 assert.equal(stats.puts,2)
})
test('Connexion Vercel · une création concurrente survit à la reprise de connexion',async t=>{
 const {call,storage,cookie}=await fixture(t)
 const put=storage.put
 storage.put=async()=>{
  storage.put=put
  const contact=await call('/api/contacts',{name:'Pilote fictif',phone:'0700112233',role:'Locataire'},cookie)
  assert.equal(contact.statusCode,201)
  throw new BlobPreconditionFailedError()
 }
 const login=await call()
 assert.equal(login.statusCode,200)
 const state=await call('/api/state?photos=0',null,login.headers['set-cookie'].split(';')[0])
 assert.equal(state.data.contacts.filter(c=>c.name==='Pilote fictif').length,1)
})
test('Connexion Vercel · conflit persistant borné sans cookie ni session transmise',async t=>{
 const {call,storage}=await fixture(t)
 let puts=0
 storage.put=async()=>{puts++;throw new BlobPreconditionFailedError()}
 const res=await call()
 assert.equal(res.statusCode,409)
 assert.equal(puts,3)
 assert.equal(res.headers['set-cookie'],undefined)
 assert.equal(res.data.user,undefined)
})
test('Connexion Vercel · une révision invalide interdit tout enregistrement',async t=>{
 const {call,storage,stats}=await fixture(t)
 const get=storage.get
 for(const etag of ['""','*','"x", "y"']){
  storage.get=async()=>({...await get(),blob:{etag}})
  const res=await call()
  assert.equal(res.statusCode,503)
  assert.equal(res.headers['set-cookie'],undefined)
 }
 assert.equal(stats.puts,1)
})
test('Vercel · une écriture métier refusée ne se rejoue pas',async t=>{
 const {call,storage,cookie}=await fixture(t)
 let puts=0
 storage.put=async()=>{puts++;throw new BlobPreconditionFailedError()}
 const res=await call('/api/contacts',{name:'Essai unique',phone:'0700112233',role:'Locataire'},cookie)
 assert.equal(res.statusCode,409)
 assert.equal(puts,1)
})
test('Vercel · la consultation reste disponible sans validateur fort et ne modifie rien',async t=>{
 const {call,storage,stats}=await fixture(t)
 const get=storage.get
 for(const etag of ['W/"rev-1"','"rev-1", "rev-1"','inutilisable pour écrire']){
  storage.get=async()=>({...await get(),blob:{etag}})
  const res=await call('/api/auth/me',null)
  assert.equal(res.statusCode,200)
  assert.equal(res.data.user,null)
 }
 assert.equal(stats.puts,1)
})
test('Vercel · contrôle indépendant des métadonnées pour un GET faible',async t=>{
 const {call,storage,stats}=await fixture(t)
 const get=storage.get
 storage.get=async()=>{
  const saved=await get()
  return {...saved,blob:{etag:'W/'+saved.blob.etag}}
 }
 assert.equal((await call()).statusCode,200)
 let heads=0
 storage.head=async()=>({etag:++heads%2?'rev-2':'rev-3'})
 assert.equal((await call()).statusCode,409)
 assert.equal(stats.puts,2)
})
