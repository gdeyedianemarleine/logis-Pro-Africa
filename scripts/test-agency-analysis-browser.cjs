// Avec Playwright installé et Chromium disponible : node scripts/test-documents-browser.cjs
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
    const goTo=async k=>{
      await page.evaluate(k=>go(k),k)
      await page.waitForFunction(k=>page===k,k)
    }
    await goTo('scanner')
    await page.waitForSelector('#showTerminalQr')
    if(process.env.QR_SCREEN)await page.locator('[data-qr-start]').screenshot({path:process.env.QR_SCREEN})
    await page.click('#showTerminalQr')
    await page.waitForSelector('#pairQr svg')
    await page.click('#scanCancelBtn')
    await goTo('contacts')
    await page.evaluate(()=>editRecord('contacts',state.contacts.find(c=>c.role==='Locataire').id))
    await page.click('[data-action=qr_identity]')
    await page.waitForSelector('#pairQr svg')
    await page.click('#scanCancelBtn')
    await page.waitForSelector('[data-action=qr_identity]')
    await page.evaluate(()=>closeModal())
    await goTo('logis-ai')
    await page.click('button.ai-chip:has-text("Prévisions")')
    assert.match(await page.innerText('.ai-answer'),/Solde contractuel/)
    await page.evaluate(()=>renderLogisAI())
    assert.equal(await page.locator('.ai-answer').count(),0)
    await page.locator('[data-open-lease]').first().click()
    await page.waitForSelector('dialog[open]')
    await page.evaluate(()=>closeModal())
    await goTo('crm')
    await page.evaluate(()=>{
      state.prospects=Array.from({length:26},(_,i)=>({id:i+1,name:'Fictif '+i,phone:'0700000000',source:i%2?'Agence':'Site web',desiredType:'Studio',stage:i>=24?'Nouveau':i%2?'Converti':'Perdu'}))
      renderCrm()
    })
    await page.click('#crmAnalysis summary')
    assert.match(await page.innerText('[data-segment="0"]'),/93 %/)
    await page.click('[data-segment="0"]')
    assert.equal(await page.locator('#content .lp-table tbody tr').count(),1)
    assert.match(await page.innerText('#content .lp-table tbody'),/Fictif 25/)
    for(const width of [320,1440]){
      await page.setViewportSize({width,height:800})
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    }
    await page.click('[data-clear-segment]')
    assert.equal(await page.locator('#content .lp-table tbody tr').count(),26)
    assert.deepEqual(errors,[])
    console.log('Accès QR direct et retour fiche, assistant, prévision et groupes CRM validés')
  }finally{await browser?.close();server.kill()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
