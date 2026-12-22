// EX034 · EX035 · Deux profils distincts et une base SQLite locale jetable.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')
const {mkdtempSync,rmSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join}=require('node:path')

async function main(){
  const dir=mkdtempSync(join(tmpdir(),'logis-clients-'))
  let server,browser,url
  const start=async()=>{
    server=spawn(process.execPath,['server.mjs'],{
      cwd:join(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:'0',
        DB_PATH:join(dir,'agency.sqlite'),NODE_ENV:'test'},stdio:['ignore','pipe','inherit']
    })
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
  }
  const stop=async()=>{
    if(server&&server.exitCode===null&&server.signalCode===null){
      const exit=once(server,'exit')
      server.kill()
      await exit
    }
  }
  try{
    await start()
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[]
    async function login(manager){
      const page=await browser.newPage({viewport:{width:manager?360:1280,height:840},serviceWorkers:'block'})
      page.setDefaultTimeout(6500)
      page.on('pageerror',e=>errors.push(e.message))
      await page.goto(url+'/#'+(manager?'contacts':'caseFiles'))
      await (manager?demoLogin(page):page.click('#demoButton'))
      await page.waitForSelector(manager?'[data-action=match]':'[data-list]')
      return page
    }
    let agency=await login(true),board=await login(false)
    const state=async()=>await (await agency.request.get(url+'/api/state?photos=0')).json()
    const before=await state()
    const payment=before.payments.find(p=>p.snapshot?.tenant?.id&&p.receipt)
    const tenant=payment.snapshot.tenant
    const result=await agency.request.post(url+'/api/contacts',{data:{name:'Dossier temporaire 308',phone:'0101234567',role:'Prospect'}})
    assert.equal(result.status(),201)
    const primary=await result.json()
    const open=async query=>{
      await agency.reload()
      await agency.click('[data-action=match]')
      await agency.fill('.cm-tools input',query)
      assert.ok(await agency.evaluate(()=>el('dialog').scrollWidth<=el('dialog').clientWidth+1))
    }
    const receipt=async id=>{
      await open(payment.receipt)
      assert.equal(await agency.locator('.cm-row').count(),1)
      assert.equal(await agency.locator('[data-pick]').getAttribute('data-pick'),String(id))
      await agency.locator('.cm-info summary').filter({hasText:'Chronologie'}).click()
      await agency.click('[data-history-payment="'+payment.id+'"]')
      const rendered=await agency.innerText('[data-receipt-paper]')
      assert.ok(rendered.includes(tenant.name))
      assert.ok(rendered.includes(payment.receipt))
      assert.ok(!rendered.includes(primary.name))
      await agency.click('#dismiss')
      const after=await state()
      assert.deepEqual(after.payments,before.payments)
      assert.deepEqual(after.leases,before.leases)
      return rendered
    }
    const submit=async()=>{
      await agency.fill('[name=evidence]','TEST-308')
      const response=agency.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/caseFiles'))
      await agency.click('button[value=review]')
      const res=await response
      assert.equal(res.status(),201,await res.text())
      await agency.waitForSelector('#dialog',{state:'hidden'})
      return res.json()
    }
    const approve=async id=>{
      await board.reload()
      await board.click('.case-card[data-id="'+id+'"]')
      await board.click('button[value=approved]')
      await board.waitForSelector('#dialog',{state:'hidden'})
      const row=(await state()).caseFiles.find(c=>c.id===id)
      assert.equal(row.stage,'approved')
      assert.notEqual(row.approvedBy,row.author)
    }
    const original=await receipt(tenant.id)
    await open('#'+tenant.id)
    await agency.click('[data-pick="'+tenant.id+'"]')
    await agency.fill('.cm-tools input','#'+primary.id)
    await agency.click('[data-pick="'+primary.id+'"]')
    await agency.click('[data-union="'+primary.id+'"]')
    assert.equal(await agency.inputValue('[name=secondary]'),String(tenant.id))
    await agency.fill('[name=proof]','Contrôle fictif en environnement de test')
    await agency.selectOption('[name=consent]','Oui')
    const union=await submit()
    assert.equal(await receipt(tenant.id),original)
    await approve(union.id)
    assert.equal(await receipt(primary.id),original)
    console.log('EX034 · justificatif inchangé après regroupement et double contrôle.')
    await open('#'+tenant.id)
    await agency.click('[data-split="'+primary.id+'"]')
    assert.equal(await agency.inputValue('[name=unionId]'),String(union.id))
    await agency.fill('[name=reason]','Homonymie dans les données de test')
    const split=await submit()
    const self=await agency.request.patch(url+'/api/caseFiles/'+split.id,{data:{stage:'approved',expectedRevision:1}})
    assert.equal(self.status(),403)
    const premature=await agency.request.patch(url+'/api/caseFiles/'+union.id,{data:{stage:'archived',closure:'Clôture anticipée',expectedRevision:2}})
    assert.equal(premature.status(),409)
    assert.equal(await receipt(primary.id),original)
    await approve(split.id)
    assert.equal(await receipt(tenant.id),original)
    for(const f of [split,union]){
      const archive=await agency.request.patch(url+'/api/caseFiles/'+f.id,{data:{stage:'archived',closure:'Fin du contrôle',expectedRevision:2}})
      assert.equal(archive.status(),200)
    }
    await board.close()
    await agency.close()
    await stop()
    await start()
    agency=await login(true)
    assert.equal(await receipt(tenant.id),original)
    for(const id of [primary.id,tenant.id]){
      await open('#'+id)
      assert.equal(await agency.locator('[data-pick]').getAttribute('data-pick'),String(id))
      const journal=await agency.locator('.cm-info ul').textContent()
      assert.ok(journal.includes('Regroupement #'+union.id))
      assert.ok(journal.includes('Dissociation visée #'+split.id))
      assert.ok(journal.includes('admin'))
      if(id===primary.id)assert.equal(await agency.locator('[data-history-payment]').count(),0)
    }
    assert.deepEqual(errors,[])
    console.log('EX035 · auto-visa et archivage prématuré refusés, restauration après dissociation, archivage et redémarrage.')
  }finally{
    await browser?.close()
    await stop()
    rmSync(dir,{recursive:true,force:true})
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
