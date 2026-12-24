// Règles d’accès : chaque contrôle est essayé avec son contournement probable.
import {test,mock} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {networkOf} from './access-policy.mjs'

const {application}=await import('./server.mjs')
const PASS='EssaiAgence!2026',ADMIN={login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026',space:'land'}
export function otp(secret,at=Date.now()){
  let bits='';for(const c of secret)bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')
  const key=Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2))),n=Buffer.alloc(8);n.writeBigUInt64BE(BigInt(Math.floor(at/30000)))
  const h=createHmac('sha1',key).update(n).digest();return String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
}
async function open(t){
  const app=await application(':memory:')
  const http=createServer((q,r)=>app.respond(q,r).catch(e=>{if(!e.status)console.error(e);r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))}))
  http.listen(0,'127.0.0.1');await once(http,'listening')
  t.after(()=>{mock.timers.reset();http.closeAllConnections();http.close();app.close()})
  const base='http://127.0.0.1:'+http.address().port+'/api/'
  const agent=(device,ua='Mozilla/5.0 (Windows NT 10.0) Chrome/130')=>{
    let cookie=''
    const call=async(path,body,method=body?'POST':'GET')=>{
      const r=await fetch(base+path,{method,headers:{cookie,'User-Agent':ua,...(device?{'X-Logis-Device':device}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})
      const c=r.headers.get('set-cookie');if(c)cookie=c.split(';')[0]
      return {status:r.status,data:await r.json().catch(()=>({}))}
    }
    call.cookie=()=>cookie;return call
  }
  const start=Date.UTC(2026,5,3,10)
  mock.timers.enable({apis:['Date'],now:start})
  const boss=agent('a'.repeat(32)),lead={login:'agence',code:'AGENCE-DEMO-2026',password:PASS,space:'land'}
  assert.equal((await boss('auth/login',lead)).status,200)
  const root=agent();assert.equal((await root('auth/login',ADMIN)).status,200)
  assert.equal((await root('admin/users',{login:'terrain',name:'Agent Essai',role:'agent',agencyId:1,password:'MotDePasse!2026'})).status,200)
  return {agent,boss,root,lead,staff:{login:'terrain',password:'MotDePasse!2026',space:'land'},go:ms=>mock.timers.setTime(Date.now()+ms)}
}
const enrol=async(call,password)=>{const s=(await call('auth/mfa/start',{password})).data.secret;assert.ok(s);const r=await call('auth/mfa/enable',{otp:otp(s)});assert.equal(r.status,200);return {secret:s,recovery:r.data.recovery}}
const set=(call,more)=>call('open',{action:'access-set',roles:[],grace:0,idle:0,...more})

test('double authentification imposée : aucun accès avant inscription, aucun compte enfermé dehors',async t=>{
  const {agent,boss,root,staff,go}=await open(t),field=agent()
  assert.equal((await field('auth/login',staff)).status,200);assert.equal((await field('state')).status,200)
  assert.equal((await set(boss,{roles:['manager']})).status,409,'la direction s’inscrit d’abord elle-même')
  assert.equal((await set(boss,{roles:['superadmin']})).status,403)
  assert.equal((await set(field,{roles:[]})).status,403)
  // Délai laissé aux comptes existants.
  assert.equal((await set(boss,{roles:['agent'],grace:3})).status,200)
  assert.equal((await field('state')).status,200);assert.ok((await field('auth/me')).data.enrolBefore>Date.now())
  go(4*86400000);assert.equal((await field('auth/login',staff)).data.enrol,true)
  // Après le délai : ni lecture, ni écriture, ni flux, mais l’inscription reste ouverte.
  for(const p of ['state','land-rows','contacts','events','audit'])assert.equal((await field(p)).status,403,p)
  assert.equal((await field('land-rows',{ops:[]})).status,403)
  assert.equal((await field('auth/me')).data.enrol,true)
  const f=await enrol(field,staff.password)
  assert.equal((await field('state')).status,200)
  // Contournements : retirer la protection, ou employer le code de secours.
  go(60000);assert.equal((await field('auth/mfa/disable',{password:staff.password,otp:otp(f.secret)})).status,403)
  const other=agent();go(60000)
  assert.equal((await other('auth/login',staff)).status,401)
  const back=await other('auth/login',{...staff,otp:f.recovery});assert.equal(back.status,200);assert.equal(back.data.enrol,true)
  assert.equal((await other('state')).status,403)
  // Une autre agence n’est pas concernée.
  assert.equal((await root('auth/me')).data.user,null);assert.equal((await root('auth/login',ADMIN)).status,200)
})

test('le Super Admin en attente d’inscription perd aussi l’administration',async t=>{
  const {root,go}=await open(t),f=await enrol(root,ADMIN.password)
  assert.equal((await set(root,{roles:['superadmin']})).status,200);assert.equal((await root('admin/overview')).status,200)
  go(60000);assert.equal((await root('auth/login',{...ADMIN,otp:f.recovery})).data.enrol,true)
  assert.equal((await root('admin/overview')).status,401)
})

test('inactivité : les lectures automatiques ne prolongent rien et une session fermée ne revient pas',async t=>{
  const {agent,boss,staff,go}=await open(t),field=agent()
  await field('auth/login',staff)
  assert.equal((await set(boss,{idle:7})).status,422);assert.equal((await set(boss,{idle:10})).status,200)
  assert.equal((await field('auth/me')).data.idle,10)
  go(6*60000);assert.equal((await field('state')).status,200)
  go(5*60000);assert.equal((await field('state')).status,401,'la lecture précédente ne compte pas')
  assert.equal((await field('auth/active',{})).status,401);assert.equal((await field('auth/me')).data.user,null)
  await field('auth/login',staff);go(6*60000);assert.equal((await field('auth/active',{})).status,200);go(6*60000);assert.equal((await field('state')).status,200)
  // La durée absolue de huit heures reste la limite.
  for(let i=0;i<60;i++){go(9*60000);await field('auth/active',{})}
  assert.equal((await field('state')).status,401)
})

test('connexions inhabituelles : essais répétés, appareil et réseau inconnus, sans adresse complète',async t=>{
  const {agent,boss,staff,go}=await open(t),field=agent('b'.repeat(32))
  for(let i=0;i<6;i++){go(3600000*24);assert.equal((await field('auth/login',staff)).status,200)}
  await boss('auth/login',{login:'agence',code:'AGENCE-DEMO-2026',password:PASS,space:'land'})
  assert.equal((await boss('open')).data.access.alerts.length,0,'usage normal')
  const thief=agent('c'.repeat(32))
  for(let i=0;i<5;i++){go(15000);assert.equal((await thief('auth/login',{...staff,password:'Mauvais-mot-2026'})).status,401)}
  go(61000);assert.equal((await thief('auth/login',staff)).status,200)
  const a=(await boss('open')).data.access.alerts
  assert.match(a[0].reasons.join(),/après 5 essais refusés/);assert.equal(a[0].network,'127.0.0.x')
  assert.ok((await boss('land-rows')).data.some(r=>r.sheet==='alertes'&&/Connexion inhabituelle · Agent Essai/.test(r.cells.objet)))
  assert.equal((await boss('auth/me')).data.alerts,1)
  assert.equal((await field('open',{action:'access-ack',id:a[0].id})).status,403)
  assert.equal((await boss('open',{action:'access-ack',id:a[0].id})).status,200);assert.equal((await boss('auth/me')).data.alerts,0)
})

test('réseau tronqué',()=>{
  assert.equal(networkOf('102.67.10.4'),'102.67.10.x');assert.equal(networkOf('2001:0db8:0001::5'),'2001:db8:1::x');assert.equal(networkOf('::1'),'0:0:0::x');assert.equal(networkOf('local'),'inconnu')
})
