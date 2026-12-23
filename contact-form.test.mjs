import assert from 'node:assert/strict'
import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createContactForm} from './contact-form.mjs'
import {application} from './server.mjs'

test('Formulaire public : fermé par défaut, ticket, consentement, robots, doublons et plafond',()=>{
  const db=new DatabaseSync(':memory:');db.exec("CREATE TABLE audit(action,kind,id,actor);CREATE TABLE open_page(id,token);INSERT INTO open_page VALUES(1,'1."+'a'.repeat(24)+"')")
  let now=Date.parse('2026-12-23T10:00:00Z');const rows=[],token='1.'+'a'.repeat(24)
  const f=createContactForm(db,{clock:()=>now,list:()=>rows,batch:([o],k,u)=>{assert.equal(u.name,'Formulaire public');rows.push({sheet:o.sheet,cells:o.cells})}})
  const ticket=()=>f.receive({token,action:'ticket'}).ticket,ask=(more={},wait=5000)=>{const t=ticket();now+=wait;return f.receive({token,ticket:t,nom:'Awa',telephone:'07 00 00 00 01',commune:'Cocody',accord:true,...more})}
  assert.throws(ticket,/fermé/);f.manage({action:'form-set',active:true,cap:3},{login:'d'})
  assert.throws(()=>f.receive({token:'1.'+'b'.repeat(24),action:'ticket'}),/fermé/)
  assert.throws(()=>ask({},500),/trop rapide/);assert.throws(()=>ask({},3*3600000),/trop longtemps/);assert.throws(()=>ask({ticket:'x'}),/Rechargez/);assert.throws(()=>ask({accord:false}),/accord/);assert.throws(()=>ask({site:'http://spam'}),/refusé/);assert.throws(()=>ask({telephone:''}),/téléphone ou un courriel/);assert.throws(()=>ask({telephone:'abc'}),/invalide/);assert.throws(()=>ask({courriel:'a@b'}),/invalide/);assert.throws(()=>ask({surface:-1}),/Surface/);assert.equal(rows.length,0)
  const t=ticket();now+=5000;const one={token,ticket:t,nom:'Awa',telephone:'0700000001',accord:true,origine:'facebook',message:'=1+1'};f.receive(one);assert.equal(rows[0].cells.origine,'Facebook');assert.equal(rows[0].cells.accord,'2026-12-23');assert.throws(()=>f.receive({...one,telephone:'0700000009'}),/déjà envoyée/)
  assert.throws(()=>ask({commune:''}),/déjà reçue/);ask({telephone:'0700000002'});ask({telephone:'',courriel:'a@exemple.ci',origine:'inconnue'});assert.equal(rows[2].cells.origine,'Site internet');assert.throws(()=>ask({telephone:'0700000004'}),/maximum/)
  now+=25*3600000;ask({telephone:'0700000004'});f.manage({action:'form-set',active:false,cap:3},{login:'d'});assert.throws(ticket,/fermé/)
})
test('Formulaire public : la demande arrive dans le registre par la vraie route',async()=>{
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))));http.listen(0,'127.0.0.1');await once(http,'listening')
  try{
    const base='http://127.0.0.1:'+http.address().port+'/api/',h={'Content-Type':'application/json'},r=await fetch(base+'auth/login',{method:'POST',headers:h,body:JSON.stringify({space:'land',login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})}),cookie=r.headers.get('set-cookie').split(';')[0]
    const call=async(path,data,want=200,own=true)=>{const x=await fetch(base+path,{method:data?'POST':'GET',headers:{...h,...(own?{cookie}:{})},body:data&&JSON.stringify(data)}),b=await x.json();assert.equal(x.status,want,JSON.stringify(b));return b}
    const {token}=await call('open',{action:'publish'});assert.equal((await call('public-page',{token},200,false)).formulaire,false);await call('public-contact',{token,action:'ticket'},404,false)
    await call('open',{action:'form-set',active:true,cap:5});assert.equal((await call('public-page',{token},200,false)).formulaire,true);assert.equal((await call('open')).form.active,true)
    const {ticket}=await call('public-contact',{token,action:'ticket'},200,false);await new Promise(r=>setTimeout(r,3100))
    await call('public-contact',{token,ticket,nom:'Awa Visiteuse',courriel:'awa@exemple.ci',commune:'Cocody',budget:9000000,accord:true},200,false)
    const row=(await call('land-rows')).find(r=>r.sheet==='attentes'&&r.cells.demandeur==='Awa Visiteuse');assert.equal(row.author,'Formulaire public');assert.equal(row.cells.budget,9000000)
    await call('open',{action:'unpublish',id:1});await call('public-contact',{token,action:'ticket'},404,false)
  }finally{http.closeAllConnections();http.close();app.close()}
})
