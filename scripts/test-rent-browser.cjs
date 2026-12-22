// Avec Playwright installé et Chromium disponible : node scripts/test-rent-browser.cjs
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')

async function main(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},
    stdio:['ignore','pipe','inherit']
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const page=await browser.newPage({viewport:{width:390,height:844}})
    page.setDefaultTimeout(10000)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(url)
    await demoLogin(page)
    await page.waitForSelector('.dash-qa-primary')
    const lease=await page.evaluate(()=>state.leases.find(l=>l.start.slice(0,7)<=month && l.end.slice(0,7)>=month &&
      !state.payments.some(p=>p.leaseId===l.id && p.month===month)))
    const open=async()=>{
      await page.click('.dash-qa-primary')
      await page.selectOption('.lr-form [name=leaseId]',String(lease.id))
    }
    const submit=()=>page.click('.lr-form .primary')
    const paper=page.locator('dialog [data-receipt-paper]')
    const excluded=/caution|avance|loyer mensuel|versements antérieurs|solde restant|total versé/i
    const received=async()=>Number((await paper.locator('.lp-paper-amount-num').innerText()).replace(/\D/g,''))
    await open()
    await page.fill('.lr-form [name=amount]','10000')
    await page.route('**/api/state?*',route=>route.abort(),{times:1})
    await submit()
    await paper.waitFor()
    assert.equal(await received(),10000)
    assert.doesNotMatch(await paper.textContent(),excluded)
    assert.match(await paper.innerText(),/REÇU DE PAIEMENT PARTIEL/)
    assert.doesNotMatch(await paper.innerText(),/Cette quittance annule/)
    const first=await paper.locator('.lp-paper-num').innerText()
    await page.click('[data-close]')
    await open()
    assert.equal(await page.inputValue('.lr-form [name=amount]'),String(lease.rent-10000))
    // Le serveur valide le paiement mais la réponse n'arrive pas au client.
    await page.route('**/api/payments',async route=>{
      const result=await route.fetch()
      assert.equal(result.status(),201)
      await route.abort()
    },{times:1})
    await submit()
    await page.click('[data-provisional] button')
    await paper.waitFor({timeout:20000})
    assert.equal(await received(),lease.rent-10000)
    assert.doesNotMatch(await paper.textContent(),excluded)
    assert.match(await paper.innerText(),/QUITTANCE DE LOYER/)
    assert.notEqual(await paper.locator('.lp-paper-num').innerText(),first)
    const payments=await page.evaluate(async id=>(await api('state?photos=0')).payments.filter(p=>p.leaseId===id&&p.month===month),lease.id)
    assert.equal(payments.length,2)
    assert.equal(payments.reduce((a,p)=>a+p.amount,0),lease.rent)
    for(const format of ['a5','a4','thermal80']){
      await page.click('[data-format="'+format+'"]')
      await page.emulateMedia({media:'print'})
      const printed=await page.evaluate(()=>{
        let result
        window.print=()=>{
          const sheet=document.querySelector('body > [data-receipt-paper]')
          result=sheet.offsetWidth>0 && sheet.innerText.includes('QUITTANCE DE LOYER') && sheet.textContent
        }
        document.querySelector('[data-print]').click()
        return result
      })
      assert.ok(printed,format)
      assert.doesNotMatch(printed,excluded,format)
      await page.emulateMedia({media:'screen'})
    }
    await page.click('[data-close]')
    await page.evaluate(()=>go('payments'))
    await page.click('.lr-v3-receipt-link[data-receipt="'+payments.find(p=>p.snapshot.balance>0).id+'"]')
    assert.equal(await paper.locator('.lp-paper-num').innerText(),first)
    await page.click('[data-close]')
    await page.waitForFunction(()=>sessionStorage.getItem('logis_offline_session_v1') && navigator.serviceWorker.controller)
    await page.context().setOffline(true)
    await page.reload({waitUntil:'domcontentloaded'})
    await page.waitForSelector('.lr-v3-receipt-link')
    await page.evaluate(()=>editRecord('contacts'))
    const form=page.locator('#modalBody form')
    await form.locator('[name=name]').fill('Client déconnecté')
    await form.locator("[name=role]").selectOption("Locataire")
    await form.locator('[name=phone]').fill('0700004321')
    await form.locator('[type=submit]').click()
    await page.locator('dialog').waitFor({state:'hidden'})
    const queued=()=>page.evaluate(async()=> (await logisOffline.listOutbox()).find(i=>i.kind==='contacts')?.status)
    assert.equal(await queued(),'pending')
    await page.context().setOffline(false)
    await page.waitForFunction(()=>state.contacts.some(c=>c.name==='Client déconnecté'))
    for(let i=0;i<50 && await queued()==='pending';i++)await page.waitForTimeout(100)
    assert.equal(await queued(),'synced')
    assert.equal(await page.evaluate(()=>state.contacts.filter(c=>c.name==='Client déconnecté').length),1)
    await page.evaluate(()=>openFifoModal(16))
    await page.click('#fifoForm [type=submit]')
    await page.waitForSelector('[data-group-receipts]')
    const numbers=page.locator('[data-group-receipts] option')
    assert.ok(await numbers.count()>=2)
    const initialNumber=await paper.locator('.lp-paper-num').innerText()
    await page.selectOption('[data-group-receipts]',{index:1})
    assert.notEqual(await paper.locator('.lp-paper-num').innerText(),initialNumber)
    assert.deepEqual(errors,[])
    console.log('Reçu partiel, reprise sans doublon, quittance, impression, historique, création hors ligne et ventilation FIFO validés.')
  }finally{
    server.kill()
    await browser?.close()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
