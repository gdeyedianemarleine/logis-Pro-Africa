// Modules par formule : fermés à l’écran et sur le serveur, sans perte de données.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {open} from './fixtures/agence-essai.mjs'

test('un module fermé l’est sur toutes ses routes, et rien ne change sans réglage',async t=>{
  const {boss,root,staff,base}=await open(t)
  assert.equal((await boss('state')).data.modulesOff,undefined)
  const key=(await boss('open',{action:'key',label:'Essai',scope:['parcelles'],days:7})).data,hello=()=>fetch(base+'v1/parcelles',{headers:{Authorization:'Bearer '+key.secret}}).then(r=>r.status)
  const page=(await boss('open',{action:'publish'})).data.token;assert.ok(page);assert.equal((await staff('public-page',{token:page})).status,200)
  assert.equal(await hello(),200)
  assert.equal((await boss('admin/modules')).status,403);assert.equal((await boss('admin/modules',{plan:'Pro',off:['api']},'PUT')).status,403,'la direction ne change pas sa formule')
  const list=(await root('admin/modules')).data;assert.ok(list.plans.find(p=>p.plan==='Pro').agencies>0)
  assert.equal((await root('admin/modules',{plan:'Pro',off:['inconnu']},'PUT')).status,422)
  assert.equal((await root('admin/modules',{plan:'Pro',off:['api','portails','assistant','cartes','fichiers','messagerie','preuves']},'PUT')).status,200)
  assert.equal(await hello(),404)
  assert.equal((await fetch(base+'v1/ogc/collections',{headers:{Authorization:'Bearer '+key.secret}})).status,404)
  assert.equal((await fetch(base+'v1/oauth/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({grant_type:'client_credentials',client_id:key.client,client_secret:key.secret})})).status,401)
  assert.equal((await staff('public-page',{token:page})).status,404)
  for(const [path,body] of [['assistant'],['assistant-query',{action:'records',text:'x'}],['courier',{action:'test'}],['land-earth?what=relief'],['land-around?lon=-4&lat=5&radius=100'],['open',{action:'key',label:'x',scope:['parcelles'],days:7}],['open',{action:'invite'}],['open',{action:'anchor'}]]){const r=await boss(path,body);assert.equal(r.status,403,path);assert.match(r.data.error,/Module fermé/,path)}
  // Révoquer et lire restent possibles.
  assert.equal((await boss('open')).status,200);assert.equal((await boss('land-files')).status,200);assert.equal((await boss('open',{action:'unkey',id:key.id})).status,200)
  assert.equal((await boss('state')).data.modulesOff.length,7)
  assert.equal((await root('admin/modules',{plan:'Pro',off:[]},'PUT')).status,200);assert.equal((await staff('public-page',{token:page})).status,200)
})
