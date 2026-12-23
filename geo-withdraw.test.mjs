import demoLogin from './scripts/demo-login.cjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {application} from './server.mjs'
import './public/prospect-tools.js'
import './public/geo-withdraw.js'

const reason='Accusé du diffuseur n° 741', request={action:'withdraw',channel:'Journal local',reason}
const lot={id:7,number:'007',price:15000,area:80,status:'Disponible',usageType:'Commercialisable',developmentId:3}
const today='2026-12-19'
const listing=(id,linkedId=7)=>({id,linkedId,channel:request.channel,stage:'approved'})
const record=(id,data,lotId=7)=>({id,data,lotId,kind:'decision'})
test('Retraits GEO056 · une opposition suit les annonces des descendants, une suspension reste locale',()=>{
  const child={...lot,id:8,parentLotId:7},other={...lot,id:9}
  const ctx={lot,lots:[lot,child,other],records:[],listings:[listing(1),listing(2,8),listing(3,9)]}
  const withdrawals=geoWithdraw.capture(ctx,'hold')
  assert.deepEqual(withdrawals.map(r=>r.listingId),[1,2])
  assert.deepEqual(geoWithdraw.capture(ctx,'suspend').map(r=>r.listingId),[1])
  ctx.records.push(record(1,{action:'hold',withdrawals}),record(2,{action:'release'}))
  ctx.listings=[]
  assert.equal(geoWithdraw.blockers({...ctx,lot:child}).length,1)
  assert.equal(geoWithdraw.blockers({...ctx,lot:other}).length,0)
  assert.throws(()=>geoWithdraw.validate({...request,listingId:2},ctx),/introuvable/)
  const next=geoWithdraw.validate(request,ctx)
  assert.equal(next.listingId,1)
  assert.equal(next.confirmed,false)
})
test('Retraits GEO056 · deux annonces du même canal exigent des confirmations distinctes',()=>{
  const ctx={lot,lots:[lot],records:[],listings:[listing(1),listing(2)]}
  const add=d=>ctx.records.push(record(ctx.records.length+1,geoWithdraw.validate(d,ctx)))
  assert.throws(()=>add(request),/Plusieurs annonces/)
  assert.throws(()=>add({...request,confirmed:'false'}),/invalide/)
  add({...request,listingId:1})
  assert.throws(()=>add({...request,listingId:1,channel:' journal  local '}),/déjà/)
  add({...request,listingId:2})
  assert.throws(()=>add({...request,confirmed:true}),/Plusieurs demandes/)
  assert.throws(()=>add({...request,listingId:1,requestId:2,confirmed:true}),/avant/)
  add({...request,listingId:1,requestId:1,confirmed:true})
  assert.deepEqual(geoWithdraw.queue(ctx).map(r=>r.status),['confirmed','pending'])
  assert.throws(()=>add({...request,listingId:1,confirmed:true}),/avant/)
  add({...request,requestId:2,confirmed:true})
  assert.deepEqual(geoWithdraw.capture(ctx),[])
  ctx.listings.push(listing(3))
  assert.deepEqual(geoWithdraw.capture(ctx).map(r=>r.listingId),[3])
})
test('Retraits GEO056 · un canal manuel indépendant reste visible sans geler le stock',()=>{
  const ctx={lot,records:[],listings:[]}
  ctx.records.push(record(1,geoWithdraw.validate(request,ctx)))
  assert.deepEqual(geoWithdraw.blockers(ctx),[])
  const ads=()=>prospectTools.crmReview({withdrawals:geoWithdraw.queue(ctx)},today).ads
  assert.match(ads()[0].action,/attendue/)
  assert.throws(()=>geoWithdraw.validate({...request,confirmed:true,channel:'Autre'},ctx))
  ctx.records.push(record(2,geoWithdraw.validate({...request,confirmed:true,channel:' journal  LOCAL '},ctx)))
  assert.deepEqual(ads(),[])
})
test('Ventes EX285, EX294, EX313 · un lot contesté suspend la diffusion du groupe et les appels de fonds',()=>{
  const details={others:'7',lots:'8,7',status:'Prévue',expires:today,reference:'R'}
  const row={id:30,linkedId:8,details,stage:'approved'}
  const state={lots:[lot,{...lot,id:8}],caseFiles:[{...row,caseType:'salesSelection'}]}
  const tour={...row,caseType:'salesTour'}
  const option={...row,caseType:'salesOption',metrics:{'À demander, sans valeur de reçu':'1 000 FCFA'}}
  assert.equal(prospectTools.selection(30,state,today).length,2)
  assert.equal(prospectTools.visitLines(tour,state).length,2)
  assert.ok(prospectTools.paymentRequest(option,state,today))
  state.withdrawals=[{listingId:5,lotId:7,status:'pending'}]
  assert.deepEqual(prospectTools.selection(30,state,today),[])
  assert.deepEqual(prospectTools.visitLines(tour,state),[])
  assert.equal(prospectTools.paymentRequest(option,state,today),'')
  assert.ok(prospectTools.listing(state.lots[1],state,today))
})
test('Ventes EX315 et EX337 · réexaminer le mandat cible et empêcher une régression après signature',()=>{
  const buyer=9
  const project={id:3,regime:'Urbain',planVersion:'2',visa:'PV',reviewedBy:'Agence',ownerId:8}
  const state={contacts:[{id:buyer}],lots:[lot,{...lot,id:8,developmentId:4}],developments:[project,{...project,id:4,ownerId:11}],
    mandates:[{ownerId:8,start:'2026-01-01',end:today,landRight:'Réservation et vente'}],
    caseFiles:[7,8].map(linkedId=>({id:linkedId,linkedId,stage:'approved',caseType:'salesOption',details:{buyer,expires:today,kind:'Option'}}))}
  const review=(type,d)=>caseTools.review(caseTools.find(type),d,{state,record:lot,id:1,today,stage:'approved'}).errors
  const sub={source:7,target:8,operation:'Substitution',agreement:'Mandant'}
  assert.match(review('optionChange',sub).join(),/Mandat/)
  state.mandates.push({...state.mandates[0],ownerId:11})
  assert.deepEqual(review('optionChange',sub),[])
  state.lots[1].geoHold=true
  assert.match(review('optionChange',sub).join(),/indisponible/)
  const deed={promise:'PR',promisedBuyer:buyer,buyer,date:today,signature:today,pending:0,close:'Non'}
  state.caseFiles.push({id:5,linkedId:7,stage:'approved',caseType:'deedClosing',details:{...deed,act:'ACT'}})
  assert.match(review('deedClosing',deed).join(),/déjà signé/)
})
async function setup(t){
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  t.after(()=>{server.close();app.close()})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const url='http://127.0.0.1:'+server.address().port
  async function session(login,code,password){
    const auth=await fetch(url+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({login,code,password})})
    assert.equal(auth.status,200)
    const cookie=auth.headers.get('set-cookie').split(';')[0]
    return async(route='geo560',data,expected=200,method=data?'POST':'GET')=>{
      const response=await fetch(url+'/api/'+route,{method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(data)})
      const result=await response.json()
      assert.equal(response.status,expected,route+' '+(result.error||response.status))
      return result
    }
  }
  const admin=await session('admin','IMMO-DEMO-2026','ImmoVia!2026')
  const manager=await session('agence','AGENCE-DEMO-2026','EssaiAgence!2026')
  const selected=(await admin('state')).lots.find(l=>prospectTools.listing(l,{caseFiles:[]},today))
  assert.ok(selected)
  const lotId=selected.id
  const post=(caseType,details,status=201)=>admin('caseFiles',{linkedId:lotId,stage:'review',caseType,details,evidence:'PV'},status)
  const row=await post('salesListing',{channel:request.channel,published:selected.price+100,connector:'Non'})
  const ad=await manager('caseFiles/'+row.id,{stage:'approved',expectedRevision:row.revision},200,'PATCH')
  const decision=async(data,status=200,client=admin)=>client('geo560',{revision:(await client()).revision,lotId,kind:'decision',data},status)
  return {url,admin,manager,ad,lotId,decision,post}
}
test('Retraits GEO056 · HTTP, fin de diffusion interne et suivi du retrait après archivage et levée',async t=>{
  const {admin,manager,ad,lotId,decision}=await setup(t)
  const action=s=>prospectTools.crmReview(s,today).ads.find(a=>a.id===ad.id)?.action
  const text=s=>prospectTools.listing(s.lots.find(l=>l.id===lotId),s,today)
  const before=await admin('state')
  assert.ok(text(before))
  assert.match(action(before),/Corriger/)
  await decision({action:'hold',reason})
  const held=await admin('state')
  assert.equal(text(held),'')
  assert.match(action(held),/à demander/)
  await decision({...request,confirmed:true},422)
  await decision(request)
  await decision(request,409)
  await decision({action:'release',proof:'PV-07',reason},200,manager)
  await admin('caseFiles/'+ad.id,{stage:'archived',expectedRevision:ad.revision,closure:'Annonce à retirer'},200,'PATCH')
  const pending=await admin('state')
  assert.match(action(pending),/attendue/)
  assert.equal(text(pending),'')
  assert.equal(JSON.stringify(pending.withdrawals).includes(reason),false)
  await decision({...request,confirmed:true})
  const final=await admin('state')
  assert.equal(action(final),undefined)
  assert.equal(final.withdrawals.find(r=>r.listingId===ad.id).status,'confirmed')
  assert.equal(text(final),'')
})
test('Ventes EX299 · HTTP, une baisse de prix ne réactive pas une annonce retirée',async t=>{
  const {decision,post,ad,admin}=await setup(t)
  await decision(request)
  await decision({...request,confirmed:true})
  const result=await post('salesPriceDrop',{listing:ad.id,channel:'Courriel'},422)
  assert.match(result.error,/retirée/)
  assert.match(prospectTools.crmReview(await admin('state'),today).ads.find(a=>a.id===ad.id).action,/confirmé/)
})

const executablePath=process.env.CHROMIUM_PATH||'/usr/bin/chromium'
test('Retraits GEO056 · mobile, suivi depuis la décision et relecture serveur',{skip:!existsSync(executablePath)},async t=>{
  const {url,lotId,ad,decision,admin}=await setup(t)
  await decision({action:'hold',reason})
  const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:780},serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(20000)
  await page.goto(url)
  await demoLogin(page)
  await page.waitForSelector('.dash-qa-primary')
  await page.evaluate(()=>go('lots'))
  await page.click('[data-action=geo560]')
  await page.click('[data-lot="'+lotId+'"]')
  const tasks=page.locator('[data-withdrawals]')
  await tasks.getByText('Retrait à demander').waitFor()
  assert.match(await tasks.innerText(),/Diffusion interne suspendue/)
  assert.ok(await page.locator('.geo560').evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  await tasks.locator('textarea').fill('Retrait demandé par téléphone')
  // Une actualisation générale lente ne bloque pas la saisie suivante.
  await page.route('**/api/state?photos=0',async route=>{await new Promise(done=>setTimeout(done,1500));await route.continue().catch(()=>{})})
  await tasks.getByRole('button',{name:'Consigner la demande'}).click()
  await tasks.getByText(/Confirmation attendue/).waitFor()
  await tasks.locator('textarea').fill('Courrier du diffuseur n° 120')
  assert.equal(await tasks.locator('textarea').inputValue(),'Courrier du diffuseur n° 120')
  await tasks.getByRole('button',{name:'Consigner la confirmation'}).click()
  await tasks.getByText(/Retrait confirmé/).waitFor()
  assert.equal(await tasks.locator('form').count(),0)
  const state=await admin('state')
  assert.equal(state.withdrawals.find(a=>a.listingId===ad.id).status,'confirmed')
  assert.ok(state.lots.find(l=>l.id===lotId).geoHold)
  assert.deepEqual(errors,[])
})
