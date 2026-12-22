// Exécuter avec Playwright et Chromium. La base temporaire reste en mémoire.
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),assert=require('node:assert/strict')
const demoLogin=require('./demo-login.cjs')
;(async()=>{
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  const fs=require('node:fs')
  const profile=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'logis-field-'))
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(45000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    const errors=[]
    async function start(){
      browser=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',viewport:{width:390,height:844}})
      const page=browser.pages()[0] || await browser.newPage()
      page.setDefaultTimeout(30000)
      page.on('pageerror',e=>errors.push(e.message))
      await page.goto(url)
      await page.waitForSelector('#demoRental,.dash-qa-primary')
      if(await page.locator('#demoRental').isVisible())await demoLogin(page)
      await page.waitForSelector('.dash-qa-primary')
      await page.waitForFunction(()=>navigator.serviceWorker?.controller?.state==='activated',null,{timeout:45000})
      return page
    }
    let p=await start()
    const lease=await p.evaluate(()=>state.leases.find(l=>!state.inspections.some(r=>r.leaseId===l.id))?.id)
    assert.ok(lease)
    const baseline=await p.evaluate(()=>({
      lots:state.lots,visits:state.visits.length,inspections:state.inspections.length
    }))
    await p.context().setOffline(true)
    await p.evaluate(id=>editInspection(id),lease)
    await p.fill('.ins-fields textarea','Fuite lavabo')
    await p.locator('[data-ins-chk]').first().check()
    await p.waitForFunction(()=>document.querySelector('[data-draft]')?.textContent.includes('conservé'))
    await p.locator('.ins-item input[type=file]').first().setInputFiles(require('node:path').resolve(__dirname,'../public/icon192.png'))
    await p.waitForSelector('.ins-item img')
    await p.waitForFunction(()=>document.querySelector('[data-draft]')?.textContent.includes('conservé'))
    await browser.close()
    p=await start()
    await browser.setOffline(true)
    await p.evaluate(()=>go('inspections'))
    await p.click('[data-local-drafts] button')
    assert.equal(await p.inputValue('.ins-fields textarea'),'Fuite lavabo')
    assert.equal(await p.locator('.ins-item').count(),1)
    assert.equal(await p.locator('.ins-item img').count(),1)
    console.log('EX488 OK')
    await p.click('[data-cmd=draft]')
    await p.waitForSelector('.ins-fields',{state:'hidden'})
    await p.evaluate(async()=>{await saveOrQueue('lots',{status:'Vendu',number:'009'},32,'lot');editVisit()})
    await p.selectOption('.vi-form select[name=leaseId]',String(lease))
    await p.click('.vi-form [type=submit]')
    await p.waitForSelector('.vi-form',{state:'hidden'})
    const journal=()=>p.evaluate(async()=>(await logisOffline.listOutbox()).map(x=>[x.kind,x.status]))
    assert.deepEqual(await journal(),[['visits','pending'],['lots','intent'],['inspections','pending']])
    await p.evaluate(()=>mySyncStatus())
    assert.match(await p.locator('[data-mine]').innerText(),/Aucune vente ne sera transmise/)
    assert.match(await p.locator('[data-mine]').innerText(),/2 opération/)
    await p.click('#dismiss')
    // Un deuxième onglet ayant changé d’agence ne doit recevoir aucune opération du premier.
    const other=await browser.newPage()
    await other.goto(url)
    await other.evaluate(()=>localStorage.setItem('logis_active_account_v1','autre agence'))
    assert.deepEqual(await journal(),[])
    await other.close()
    await p.evaluate(()=>logisOffline.rememberSession(sessionUser,Date.now()+60000))
    await browser.setOffline(false)
    const deadline=Date.now()+30000
    while(Date.now()<deadline && (await journal()).some(([,status])=>status==='pending'))await p.waitForTimeout(200)
    assert.deepEqual(await journal(),[['visits','synced'],['lots','intent'],['inspections','synced']])
    const counts=await p.evaluate(async()=>{
      const item=(await logisOffline.listOutbox()).find(x=>x.kind==='visits')
      const before=(await api('visits')).length
      await save('visits',item.data,null,item.idempotencyKey)
      return [before,(await api('visits')).length]
    })
    assert.equal(counts[0],counts[1])
    assert.equal(counts[0],baseline.visits+1)
    console.log('EX489 OK')
    const saved=await p.evaluate(async()=>{
      const intent=(await logisOffline.listOutbox()).find(i=>i.kind==='lots')
      const retry=await logisOffline.retryItem(intent.id)
      const remote=await api('state?photos=0')
      return {retry,lots:remote.lots,inspections:remote.inspections.length}
    })
    assert.equal(saved.inspections,baseline.inspections+1)
    assert.equal(saved.retry,false)
    assert.deepEqual(saved.lots,baseline.lots)
    console.log('EX491 OK')
    assert.deepEqual(errors,[])
    console.log('Constat restauré, visite unique après rejeu, intention non transmise.')
  }finally{if(browser)await browser.close();server.kill();fs.rmSync(profile,{recursive:true,force:true})}
})()
