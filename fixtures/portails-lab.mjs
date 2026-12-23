// Banc d’essai commun aux portails : serveur en mémoire et prestataire de paiement imité, sans réseau.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createHmac} from 'node:crypto'
import {once} from 'node:events'
import {application} from '../server.mjs'

export const SECRET='sk_test_essaiessai'
export async function lab(run){
  const real=globalThis.fetch,calls=[],bank=new Map()
  // Prestataire imité dans le test seulement : réponses au format documenté, aucun appel réseau.
  globalThis.fetch=async(url,o={})=>{
    const u=String(url);if(!u.startsWith('https://api.paystack.co/'))return real(url,o)
    calls.push({url:u,...o})
    if(u.endsWith('/initialize')){const b=JSON.parse(o.body);bank.set(b.reference,{...b,status:'abandoned'});return new Response(JSON.stringify({status:true,data:{authorization_url:'https://checkout.paystack.com/abc',access_code:'abc',reference:b.reference}}))}
    const t=bank.get(decodeURIComponent(u.split('/').at(-1)));if(!t)return new Response('{}',{status:404})
    return new Response('{"status":true,"data":{"id":'+(9007199254740993n+BigInt([...bank.keys()].indexOf(t.reference)))+',"domain":"test","status":"'+t.status+'","reference":"'+t.reference+'","amount":'+(t.paid??t.amount)+',"currency":"XOF","paid_at":"'+new Date().toISOString()+'"}}')
  }
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))));http.listen(0,'127.0.0.1');await once(http,'listening')
  const origin='http://127.0.0.1:'+http.address().port
  const login=async space=>{const r=await real(origin+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({space,login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})}),cookie=r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')
    return async(method,path,data,want=200,re)=>{const x=await real(origin+'/api/'+path,{method,headers:{cookie,...(data?{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()}:{})},body:data&&JSON.stringify(data)}),b=await x.json().catch(()=>null);assert.equal(x.status,want,method+' '+path+' '+JSON.stringify(b));if(re)assert.match(b.error,re);return b}}
  const open=async(path,data,want=200,re)=>{const x=await real(origin+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),b=await x.json();assert.equal(x.status,want,path+' '+JSON.stringify(b));if(re)assert.match(b.error||b.refus,re);return b}
  const hook=async(reference,key=SECRET)=>{const raw=JSON.stringify({event:'charge.success',data:{reference}});return (await real(origin+'/api/webhook/paystack',{method:'POST',headers:{'Content-Type':'application/json','x-paystack-signature':createHmac('sha512',key).update(raw).digest('hex')},body:raw})).status}
  try{await run({login,open,hook,bank,calls,origin})}finally{globalThis.fetch=real;http.closeAllConnections();http.close();app.close()}
}
