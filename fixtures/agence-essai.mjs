// Agence de démonstration ouverte en mémoire, avec une direction, le Super Admin et un agent foncier.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
const {application}=await import('../server.mjs')

export async function open(t,path=':memory:'){
  const app=await application(path)
  const http=createServer((q,r)=>app.respond(q,r).catch(e=>{if(!e.status)console.error(e);r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))}))
  http.listen(0,'127.0.0.1');await once(http,'listening')
  const stop=()=>{http.closeAllConnections();http.close();app.close()};t.after(()=>{try{stop()}catch{}})
  const base='http://127.0.0.1:'+http.address().port+'/api/'
  const agent=()=>{let cookie='';return async(p,body,method=body?'POST':'GET',more={})=>{
    const r=await fetch(base+p,{method,headers:{cookie,'User-Agent':'Mozilla/5.0 (Windows NT 10.0) Chrome/130',...(body?{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()}:{}),...more},body:body?JSON.stringify(body):undefined})
    const c=r.headers.get('set-cookie');if(c)cookie=c.split(';')[0];return {status:r.status,data:await r.json().catch(()=>({})),headers:r.headers}}}
  const boss=agent(),root=agent(),staff=agent()
  await boss('auth/login',{login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026',space:'land'})
  await root('auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026',space:'land'})
  await root('admin/users',{login:'terrain',name:'Agent Essai',role:'foncier',agencyId:1,password:'MotDePasse!2026'})
  await staff('auth/login',{login:'terrain',password:'MotDePasse!2026',space:'land'})
  const add=async(call,sheet,cells)=>{const r=await call('land-rows',{ops:[{op:'add',sheet,cells}]});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.rows[0].id}
  return {boss,root,staff,agent,add,stop,base}
}
