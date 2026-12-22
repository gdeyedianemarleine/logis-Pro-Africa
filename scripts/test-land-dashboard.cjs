// Trois comptes distincts, données synthétiques et véritable changement de service.
const assert=require('node:assert/strict')
const demoLogin=require('./demo-login.cjs')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {writeFileSync}=require('node:fs')
const {join}=require('node:path')
async function main(){
 const {application}=await import('../server.mjs')
 const app=await application(':memory:')
 const server=createServer((req,res)=>app.respond(req,res).catch(err=>res.writeHead(err.status||500).end(JSON.stringify({error:err.message}))))
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
 const errors=[],report=[]
 async function page(width,selector){
   const p=await browser.newPage({viewport:{width,height:860},serviceWorkers:'block'})
   p.on('pageerror',err=>errors.push(err.message))
   p.setDefaultTimeout(30000)
   if(selector){
     await p.goto(url+'/#dashboard')
     await (selector==='#demoAgency'?demoLogin(p):p.click(selector))
     await p.evaluate(()=>go('foncier'));await p.click('[data-home-tab=activites]');await p.waitForSelector('[data-land-hub] h2')
   }
   return p
 }
 async function call(p,path,data,status=200,key){
   const r=await p.request.fetch(url+'/api/'+path,{data,method:data?'POST':'GET',headers:key?{'Idempotency-Key':key}:{}})
   const body=await r.json()
   assert.equal(r.status(),status,path+' '+r.status()+' '+(body.error||''))
   return body
 }
 const dir=process.env.EX_RESULTS
 async function audit(p,service,role){
   await p.reload()
   await p.waitForFunction(k=>state?.service===k,service)
   const host=p.locator('[data-land-hub]')
   await p.evaluate(()=>go('foncier'))
   await p.click('[data-home-tab=activites]')
   await host.waitFor({state:'visible'})
   if(dir){
     await host.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
     await host.screenshot({path:join(dir,role+'-'+service+'.png')})
   }
   const data=await p.evaluate(()=>{
     const root=document.querySelector('[data-land-hub]')
     const groups=Array.from(root.querySelectorAll('[data-land-group]'))
     const codes=[]
     for(const b of groups){
       b.click()
       codes.push(...Array.from(root.querySelectorAll('[data-land-code],[data-land-reserved]'),x=>x.dataset.landCode||x.dataset.landReserved))
     }
     root.querySelector('[data-land-all]').click()
     const available=Array.from(root.querySelectorAll('[data-land-code]'),x=>x.dataset.landCode)
     const reserved=Array.from(root.querySelectorAll('[data-land-reserved]'),x=>x.dataset.landReserved)
     const broken=[...root.querySelectorAll('button,article,.land-tools,.land-list')].filter(b=>b.scrollWidth>b.clientWidth+2)
     return {codes,available,reserved,groups:groups.length,user:sessionUser.role,overflow:document.documentElement.scrollWidth-innerWidth,broken:broken.map(b=>b.textContent.slice(0,30)),width:innerWidth}
   })
   assert.equal(data.user,role)
   assert.equal(data.groups,8)
   assert.equal(data.codes.length,new Set(data.codes).size)
   assert.deepEqual(data.codes.sort(),[...data.available,...data.reserved].sort())
   assert.equal(data.codes.filter(k=>k.startsWith('GEO')).length,60)
   assert.deepEqual(data.broken,[])
   assert.ok(data.overflow<=1)
   for(const n of [81,141,161,181,201,221,241,261,281,301,321,341,440,471,491]){
     const id='EX'+String(n).padStart(3,'0')
     assert.ok(data.codes.includes(id),id)
   }
   if(role==='superadmin')assert.deepEqual(data.reserved,[])
   console.log(service,role,data.width,data.codes.length,data.available.length,data.reserved.length)
   if(service==='land'&&role!=='superadmin'){
     data.opened=await p.evaluate(()=>{
       const opened=[]
       for(const e of logisLandDashboard.catalogue().filter(x=>x.caseType)){
         const b=document.querySelector('[data-land-code="'+e.id+'"]')
         if(!b)continue
         b.click()
         const form=document.querySelector('#modalBody .case-form')
         if(!form?.onsubmit||!form.querySelector('button[value=draft]'))throw Error(e.id+' formulaire absent')
         if(sessionUser.role==='foncier'&&form.querySelector('button[value=review]'))throw Error(e.id+' droits')
         opened.push(e.id)
         closeModal()
       }
       return opened
     })
     console.log('Formulaires ouverts',role,data.opened.length)
     assert.equal(data.opened.length,209)
   }
   report.push({service,...data})
   // Une actualisation venue d’un collègue ne referme ni la liste ni la recherche.
   await host.locator('input[type=search]').fill('bornage')
   const kept=await p.evaluate(()=>{const now=()=>document.querySelector('[data-land-hub] [role=status]').textContent,a=now();render();return [a,now(),document.querySelector('[data-land-hub] input').value]})
   assert.equal(kept[1],kept[0]);assert.equal(kept[2],'bornage')
   await host.locator('[data-land-close]').click()
   assert.equal(await p.evaluate(()=>{render();return document.querySelector('[data-land-results]').hidden}),true)
 }
 try{
   const admin=await page(1366,'#demoButton'),manager=await page(360,'#demoAgency')
   const field=await page(320),login='foncier.hub',password='EquipeDemo!2026'
   const {code}=await call(admin,'admin/users',{name:'Équipe foncière',role:'foncier',agencyId:1,login,password},200)
   await call(field,'auth/login',{login,code,password})
   await call(field,'auth/change-password',{currentPassword:password,newPassword:'EquipeTest!2026'})
   await field.goto(url+'/#dashboard')
   await field.waitForSelector('#obCodeInput')
   if(await field.locator('#obDemoSkipBtn').count())await field.click('#obDemoSkipBtn')
   else{
     const ws=(await call(admin,'admin/workstations')).workstations.find(w=>(w.userLogin||w.login)===login)
     const a=await call(admin,'admin/workstations/'+ws.id+'/generate-code',{})
     await field.fill('#obCodeInput',a.activationCode)
     await field.click('.ob-code-row button')
   }
   await field.evaluate(()=>go('foncier'));await field.click('[data-home-tab=activites]');await field.waitForSelector('[data-land-hub] h2')
   await call(manager,'agency-service',{service:'land'})
   if(process.env.EX_DRAFTS==='1'){
     await field.reload()
     await field.waitForFunction(()=>state?.service==='land')
     const sent=await field.evaluate(async()=>{
       const sent=[]
       for(const e of logisLandDashboard.catalogue().filter(e=>e.caseType)){
         const search=document.querySelector('[data-land-hub] input')
         search.value=e.id
         search.dispatchEvent(new Event('input'))
         document.querySelector('[data-land-code="'+e.id+'"]').click()
         const form=document.querySelector('#modalBody .case-form')
         const [key,,type]=caseTools.find(e.caseType).fields[0]
         const el=form.querySelector('fieldset [name="'+key+'"]')
         el.value=Array.isArray(type)?type[0]:type==='date'?today():['number','decimal'].includes(type)?'1':'Témoin'
         form.querySelector('[name=linkedId]').selectedIndex=1
         form.querySelector('fieldset:nth-of-type(2) [name=evidence]').value='Terrain '+e.id
         form.querySelector('button[value=draft]').click()
         while(form.dataset.busy)await new Promise(resolve=>setTimeout(resolve,10))
         if(document.querySelector('#dialog[open]'))throw Error(e.id+' '+form.querySelector('[role=alert]').textContent)
         sent.push({code:e.id,key})
       }
       return sent
     })
     const files=(await call(manager,'state')).caseFiles
     assert.equal(sent.length,209)
     for(const {code,key} of sent){
       const matches=files.filter(x=>x.originEx===code&&x.author===login)
       assert.equal(matches.length,1,code)
       const row=matches[0]
       assert.equal(row.evidence,'Terrain '+code)
       assert.equal(row.stage,'draft')
       assert.ok(Object.hasOwn(row.details,key),code)
     }
     assert.equal((await call(field,'state')).caseFiles,undefined)
     assert.deepEqual(errors,[])
     if(dir)writeFileSync(join(dir,'drafts.json'),JSON.stringify(sent,null,2))
     console.log(sent.length,'brouillons transmis et relus par la direction.')
     return
   }
   for(const [p,role] of [[admin,'superadmin'],[field,'foncier'],[manager,'manager']])await audit(p,'land',role)
   await field.fill('[data-land-hub] input','geo 21')
   await field.click('[data-land-code=GEO021]')
   await field.locator('[data-lot]').first().click()
   await field.waitForSelector('.geo560 [data-tab=map][aria-pressed=true]')
   await field.evaluate(()=>closeModal())
   await field.fill('[data-land-hub] input','EX161')
   await field.click('[data-land-code=EX161]')
   await field.selectOption('.case-form [name=linkedId]',{index:1})
   await field.fill('.case-form [name=approval]','AGR-TEST-161')
   await field.fill('.case-form [name=evidence]','Fiche de terrain')
   const sent=field.waitForResponse(r=>r.url().endsWith('/api/land-drafts'))
   await field.click('.case-form button[value=draft]')
   const response=await sent,receipt=await response.json()
   assert.equal(response.status(),201,receipt.error)
   const payload=response.request().postDataJSON(),key=response.request().headers()['idempotency-key']
   assert.equal((await call(field,'land-drafts',payload,200,key)).id,receipt.id)
   await call(field,'land-drafts',{...payload,stage:'approved'},403,key)
   await call(field,'land-drafts',{...payload,originEx:'EX001',caseType:'branchLicense'},403,key)
   await call(field,'caseFiles/'+receipt.id,null,403)
   assert.equal((await call(field,'state')).caseFiles,undefined)
   await manager.reload()
   await manager.waitForFunction(()=>state?.service==='land')
   await manager.evaluate(()=>go('foncier'))
   await manager.click('[data-home-tab=activites]')
   await manager.click('[data-land-inbox]')
   await manager.click('[data-receive="'+receipt.id+'"]')
   assert.equal(await manager.inputValue('.case-form [name=approval]'),'AGR-TEST-161')
   const received=await call(manager,'caseFiles/'+receipt.id)
   assert.equal(received.author,login)
   assert.equal(received.stage,'draft')
   await manager.evaluate(()=>closeModal())
   await admin.goto(url+'/#subscriptions')
   for(const [service,amount] of [['rental',180000]]){
     await admin.click('#saResults button[data-id="1"]')
     await admin.selectOption('#saForm [name=service]',service)
     await admin.selectOption('#saForm [name=offer]','annual')
     await admin.fill('#saForm [name=amount]',String(amount))
     await admin.fill('#saForm [name=signatory]','Direction démo')
     const done=admin.waitForResponse(r=>r.url().endsWith('subscriptions/1')&&r.request().method()==='PUT')
     await admin.click('#saForm button')
     assert.equal((await done).status(),200)
     await admin.reload()
     if(service==='both'){
       await audit(manager,'both','manager')
       await audit(field,'both','foncier')
     }
   }
   await manager.reload()
   await manager.waitForFunction(()=>state?.service==='rental')
   assert.equal(await manager.locator('[data-land-hub]:visible').count(),0)
   await call(field,'land-drafts',payload,403,key)
   assert.deepEqual(errors,[])
   if(dir)writeFileSync(join(dir,'dashboard.json'),JSON.stringify(report,null,2))
   console.log('Carte, transmission unique, reprise, confidentialité et changement de service vérifiés.')
 }finally{await browser.close();server.close();app.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
