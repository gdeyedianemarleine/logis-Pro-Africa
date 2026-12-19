// Exécuter avec Playwright et Chromium. La base temporaire reste en mémoire.
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),assert=require('node:assert/strict')
;(async()=>{
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const p=await browser.newPage({viewport:{width:390,height:844}})
    p.setDefaultTimeout(5500)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(url)
    await p.click('#demoAgency')
    await p.waitForSelector('.dash-qa-primary')
    const lease=await p.evaluate(()=>state.leases.find(l=>!state.inspections.some(r=>r.leaseId===l.id))?.id)
    assert.ok(lease)
    await p.context().setOffline(true)
    await p.evaluate(id=>editInspection(id),lease)
    await p.fill('.ins-fields textarea','Fuite lavabo')
    await p.locator('[data-ins-chk]').first().check()
    await p.waitForFunction(()=>document.querySelector('[data-draft]')?.textContent.includes('conservé'))
    await p.context().setOffline(false)
    await p.reload()
    await p.waitForSelector('.dash-qa-primary')
    await p.context().setOffline(true)
    await p.evaluate(()=>go('inspections'))
    await p.click('[data-local-drafts] button')
    assert.equal(await p.inputValue('.ins-fields textarea'),'Fuite lavabo')
    assert.equal(await p.locator('.ins-item').count(),1)
    await p.click('[data-cmd=draft]')
    await p.waitForSelector('.ins-fields',{state:'hidden'})
    await p.evaluate(async()=>{await saveOrQueue('lots',{status:'Vendu',number:'009'},32,'lot');editVisit()})
    await p.selectOption('.vi-form select[name=leaseId]',String(lease))
    await p.click('.vi-form [type=submit]')
    await p.waitForSelector('.vi-form',{state:'hidden'})
    const journal=()=>p.evaluate(async()=>(await logisOffline.listOutbox()).map(x=>[x.kind,x.status]))
    assert.deepEqual(await journal(),[['visits','pending'],['lots','intent'],['inspections','pending']])
    await p.context().setOffline(false)
    const deadline=Date.now()+10000
    while(Date.now()<deadline && (await journal()).some(([,status])=>status==='pending'))await p.waitForTimeout(200)
    assert.deepEqual(await journal(),[['visits','synced'],['lots','intent'],['inspections','synced']])
    const counts=await p.evaluate(async()=>{
      const item=(await logisOffline.listOutbox()).find(x=>x.kind==='visits')
      const before=(await api('visits')).length
      await save('visits',item.data,null,item.idempotencyKey)
      return [before,(await api('visits')).length]
    })
    assert.equal(counts[0],counts[1])
    assert.deepEqual(errors,[])
    console.log('Constat restauré, visite unique après rejeu, intention non transmise.')
  }finally{if(browser)await browser.close();server.kill()}
})()
