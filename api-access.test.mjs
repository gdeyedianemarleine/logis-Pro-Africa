// Jetons courts, journal des lectures et quota : essais de contournement compris.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {apiAccess} from './api-access.mjs'
import {open} from './fixtures/agence-essai.mjs'

const form=(base,data,headers={})=>fetch(base+'v1/oauth/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',...headers},body:new URLSearchParams(data)}).then(async r=>({status:r.status,data:await r.json(),headers:r.headers}))
const read=(base,path,token)=>fetch(base+path,{headers:{Authorization:'Bearer '+token}}).then(async r=>({status:r.status,data:await r.json().catch(()=>({})),headers:r.headers}))
const key=async(boss,more={})=>(await boss('open',{action:'key',label:'ERP essai',scope:['parcelles','plans'],days:7,...more})).data

test('OAuth 2.0 : périmètre réduit, durée courte, révocation avec la clé',async t=>{
  const {boss,base}=await open(t),k=await key(boss,{writable:true})
  assert.match(k.client,/^lpa-1-\d+$/)
  const ask={grant_type:'client_credentials',client_id:k.client,client_secret:k.secret},ok=await form(base,{...ask,scope:'parcelles'})
  assert.equal(ok.status,200);assert.equal(ok.data.token_type,'Bearer');assert.equal(ok.data.expires_in,900);assert.equal(ok.data.scope,'parcelles');assert.match(ok.headers.get('cache-control'),/no-store/)
  const token=ok.data.access_token
  assert.equal((await read(base,'v1/parcelles',token)).status,200);assert.equal((await read(base,'v1/plans',token)).status,403,'hors périmètre du jeton')
  // Un jeton de lecture n’écrit pas, même si la clé le peut.
  const post=(tok,h={})=>fetch(base+'v1/parcelles',{method:'POST',headers:{Authorization:'Bearer '+tok,'Content-Type':'application/json','Idempotency-Key':'essai-jeton-1',...h},body:JSON.stringify({lignes:[{designation:'Par jeton'}]})}).then(r=>r.status)
  assert.equal(await post(token),403);assert.equal(await post((await form(base,{...ask,scope:'parcelles write'})).data.access_token),200)
  // En-tête Basic, comme le recommande la RFC.
  const basic='Basic '+Buffer.from(encodeURIComponent(k.client)+':'+k.secret).toString('base64')
  assert.equal((await form(base,{grant_type:'client_credentials'},{Authorization:basic})).status,200);assert.equal((await form(base,ask,{Authorization:basic})).data.error,'invalid_request')
  // Refus normalisés.
  for(const [more,status,error] of [[{client_secret:'lpa_1_'+'0'.repeat(48)},401,'invalid_client'],[{client_id:'lpa-1-999'},401,'invalid_client'],[{client_secret:token},401,'invalid_client'],[{client_secret:'lpa_77_'+'0'.repeat(48)},401,'invalid_client'],[{grant_type:'password'},400,'unsupported_grant_type'],[{scope:'factures'},400,'invalid_scope']]){
    const r=await form(base,{...ask,...more});assert.equal(r.status,status);assert.equal(r.data.error,error)
  }
  // Un jeton volé ne sert pas à en créer d’autres ; la révocation de la clé coupe tout.
  const two=(await form(base,ask)).data.access_token;assert.equal((await fetch(base+'v1/oauth/revoke',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:k.client,client_secret:k.secret,token:two})})).status,200);assert.equal((await read(base,'v1/parcelles',two)).status,401)
  assert.equal((await boss('open',{action:'unkey',id:k.id})).status,200);assert.equal((await read(base,'v1/parcelles',token)).status,401)
})

test('clé réservée aux jetons courts, refusée en direct, y compris pour la cartographie',async t=>{
  const {boss,base}=await open(t),k=await key(boss,{short:true})
  assert.equal((await read(base,'v1/parcelles',k.secret)).status,401);assert.equal((await read(base,'v1/ogc/collections/parcelles/items',k.secret)).status,401)
  const token=(await form(base,{grant_type:'client_credentials',client_id:k.client,client_secret:k.secret})).data.access_token
  assert.equal((await read(base,'v1/parcelles',token)).status,200);assert.equal((await read(base,'v1/ogc/collections/parcelles/items?limit=5',token)).status,200)
})

test('chaque lecture est inscrite avec la clé, et le quota suit ce journal',async t=>{
  const {boss,staff,base}=await open(t),a=await key(boss),b=await key(boss)
  const page=await read(base,'v1/parcelles?limit=3',a.secret);assert.equal(page.headers.get('x-ratelimit-remaining'),'119')
  await read(base,'v1/ogc/collections/parcelles/items?limit=2',a.secret)
  const log=(await boss('open',{action:'key-log',id:a.id})).data
  assert.deepEqual(log.calls.map(c=>[c.route,c.sheet,c.lines]),[['cartographie GET','parcelles',2],['lecture','parcelles',3]]);assert.equal(log.calls[0].network,'127.0.0.x')
  assert.equal((await boss('open',{action:'key-log',id:b.id})).data.calls.length,0);assert.equal((await staff('open',{action:'key-log',id:a.id})).status,403)
  // Changer de jeton ne remet pas le quota à zéro.
  let last;for(let i=0;i<118;i++)last=await read(base,'v1/plans?limit=1',a.secret);assert.equal(last.status,200)
  const token=(await form(base,{grant_type:'client_credentials',client_id:a.client,client_secret:a.secret})).data.access_token
  const stop=await read(base,'v1/plans?limit=1',token);assert.equal(stop.status,429);assert.equal(stop.headers.get('retry-after'),'60')
  assert.equal((await read(base,'v1/plans?limit=1',b.secret)).status,200)
})

test('en ligne sans serveur permanent : le journal des lectures est gardé, donc le quota aussi',async t=>{
  const {dispatch}=await import('./api/index.mjs'),{randomBytes}=await import('node:crypto')
  for(const [k,v] of Object.entries({NODE_ENV:'production',VAULT_KEY:randomBytes(32).toString('hex'),MFA_KEY:randomBytes(32).toString('hex'),BLOB_READ_WRITE_TOKEN:'simulation'})){const old=process.env[k];process.env[k]=v;t.after(()=>{if(old===undefined)delete process.env[k];else process.env[k]=old})}
  let bytes,n=0,cookie=''
  const storage={head:async()=>n?{etag:'"v'+n+'"'}:null,get:async()=>bytes?{blob:{etag:'"v'+n+'"'},stream:new Response(bytes).body}:null,put:async(_,raw)=>{bytes=Buffer.from(raw);n++}}
  const call=async(path,body,more={},method=body?'POST':'GET')=>{const res={statusCode:200,headers:{},setHeader(k,v){this.headers[k.toLowerCase()]=v},end(v){this.data=v&&JSON.parse(v)}};await dispatch({url:'/api/'+path,method,body,headers:{host:'127.0.0.1',cookie,'content-type':'application/json',...more},socket:{remoteAddress:'127.0.0.1'}},res,storage);if(res.headers['set-cookie'])cookie=res.headers['set-cookie'].split(';')[0];return res}
  assert.equal((await call('auth/login',{login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026',space:'land'})).statusCode,200)
  const k=(await call('open',{action:'key',label:'Essai',scope:['parcelles'],days:7})).data;assert.ok(k.secret,JSON.stringify(k))
  // Formulaire OAuth déjà lu par l’hébergeur.
  const token=(await call('v1/oauth/token',{grant_type:'client_credentials',client_id:k.client,client_secret:k.secret},{'content-type':'application/x-www-form-urlencoded'})).data.access_token;assert.ok(token)
  for(const left of ['119','118'])assert.equal((await call('v1/parcelles?limit=1',undefined,{authorization:'Bearer '+token})).headers['x-ratelimit-remaining'],left)
  assert.equal((await call('open',{action:'key-log',id:k.id})).data.calls.filter(c=>c.route==='lecture').length,2)
})

test('la durée annoncée d’un jeton ne dépend pas de la lenteur du serveur',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close())
  db.exec('CREATE TABLE open_keys(id INTEGER PRIMARY KEY,label TEXT,digest TEXT,scope TEXT,writable INTEGER,expires INTEGER)')
  let at=Date.now();db.prepare('INSERT INTO open_keys VALUES(1,?,?,?,0,?)').run('ERP',createHash('sha256').update('secret').digest('hex'),'["parcelles"]',at+86400000)
  const api=apiAccess(db,{agencyId:1});t.mock.method(Date,'now',()=>at+=7)
  assert.equal(api.issue({grant:'client_credentials',id:'lpa-1-1',secret:'secret'}).expires_in,900)
})
