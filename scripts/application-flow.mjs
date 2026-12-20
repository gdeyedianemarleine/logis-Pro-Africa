// Essai du registre et des téléchargements avec deux responsables et un lecteur.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {application} from '../server.mjs'
import {prepare} from './fixtures-agency.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const app=await application(':memory:')
const server=createServer((req,res)=>app.respond(req,res).catch(err=>res.writeHead(err.status||500).end(JSON.stringify({error:err.message}))))
server.listen(0,'127.0.0.1')
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port
let browser
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
  const p=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const manager=await browser.newPage(),viewer=await browser.newPage()
  const send=async(client,path,data,method='POST',status)=>{
    const r=await client.request.fetch(url+'/api/'+path,{method,data})
    const result=await r.json()
    assert.ok(status?r.status()===status:r.ok(),path+' '+r.status()+' '+result.error)
    return result
  }
  await p.goto(url+'/#dashboard')
  await p.click('#demoButton')
  await p.waitForSelector('[data-all]')
  await p.evaluate(()=>sessionStream?.close())
  await send(manager,'auth/login',{login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})
  const login='test.lecteur',password='Recette!2026'
  const {code}=await send(p,'admin/users',{login,password,name:'Lecteur essai',role:'viewer',agencyId:1})
  await send(viewer,'auth/login',{login,password,code})
  await send(viewer,'auth/change-password',{currentPassword:password,newPassword:'SuiviTest!2026'})
  const state=await send(p,'state?photos=0',undefined,'GET')
  const e=logisExCatalog.find(e=>e.id==='EX002')
  const input=await prepare({state,today:new Date().toISOString().slice(0,10)},e)
  const row=await send(p,'caseFiles',{...input,caseType:e.caseType,originEx:e.id,stage:'review'})
  const path='case-applications/'+row.id
  const preview={action:'preview',expectedRevision:2}
  await send(p,path,preview,'POST',409)
  await send(manager,'caseFiles/'+row.id,{stage:'approved',expectedRevision:1},'PATCH')
  await send(viewer,path,preview,'POST',403)
  await p.reload()
  await p.click('[data-effects]')
  await p.click('[data-open="'+row.id+'"]')
  await p.click('[data-app-preview]')
  p.once('dialog',d=>d.accept())
  await p.click('[data-app-confirm]')
  await p.waitForSelector('[data-app-result]')
  await send(p,'caseFiles/'+row.id,{stage:'archived',closure:'test',expectedRevision:3},'PATCH',409)
  await p.click('[data-book] summary')
  await p.fill('[data-book-note]','Écart documenté')
  await p.click('[data-dispute]')
  await p.waitForFunction(()=>document.querySelector('[data-book]')?.textContent.includes('Écart documenté'))
  await send(manager,path,{action:'close',confirmation:String(row.id),expectedRevision:4,note:'Test'},'POST',409)
  await p.click('[data-book] summary')
  await p.fill('[data-book-note]','Concordance vérifiée')
  await p.click('[data-resolve]')
  await p.waitForFunction(()=>document.querySelector('[data-book]')?.textContent.includes('Concordance vérifiée'))
  assert.ok(await p.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth+2))
  await p.evaluate(()=>closeModal())
  await p.click('[data-effects]')
  await p.fill('.app-effect input','EX002')
  for(const [button,expected] of [['csv','EX002'],['books','Concordance vérifiée'],['ics','BEGIN:VEVENT']]){
    console.log('Export',button)
    const event=p.waitForEvent('download',{timeout:18000})
    event.catch(()=>{})
    await p.click('.app-effect [data-'+button+']')
    console.log(await p.textContent('.app-effect [role=status]'))
    const download=await event.catch(async e=>{console.log(await p.textContent('.app-effect [role=status]'),errors);throw e})
    const stream=await download.createReadStream()
    let data=''
    for await(const chunk of stream)data+=chunk
    assert.ok(data.includes(expected),data.slice(0,120))
  }
  await p.click('[data-open="'+row.id+'"]')
  const follow=await send(p,'caseFiles',{caseType:'branchActivity',linkedId:row.linkedId,stage:'review',
    details:{sector:'Sud',entity:input.details.entity,date:new Date().toISOString().slice(0,10),amount:45000,proof:'Relevé du Sud'},
    evidence:'Essai de rattachement'})
  assert.equal(follow.metrics['Agrément de rattachement'],input.details.license)
  await p.fill('[data-app-note]','Registre examiné')
  p.once('dialog',d=>d.accept())
  await p.click('[data-app-close]')
  await p.waitForFunction(()=>document.querySelector('[data-app-result]')?.textContent.includes('Registre examiné'))
  const archived=await send(p,'caseFiles/'+row.id,{stage:'archived',closure:'Fin de suivi',expectedRevision:6},'PATCH')
  assert.equal(archived.application.closed.note,'Registre examiné')
  await p.evaluate(async()=>{
    closeModal()
    state=await api('state?photos=0')
    renderCaseFiles()
  })
  await p.selectOption('.case-center [data-status]','derived')
  await p.fill('.case-center input[type=search]','Agrément de rattachement')
  assert.equal(await p.locator('.case-card').count(),1)
  await p.click('.case-card[data-id="'+follow.id+'"]')
  assert.ok((await p.textContent('[data-derived]')).includes(input.details.license))
  assert.ok(await p.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth+2))
  assert.deepEqual(errors,[])
  console.log('EX002 · lecteur refusé, écart résolu, registre, CSV, agenda, clôture, archivage et recherche des calculs liés contrôlés')
}finally{await browser?.close();server.close();app.close()}
