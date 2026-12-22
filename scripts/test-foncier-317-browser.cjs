// Formulaire mobile réel, promesse fictive injectée dans la copie en mémoire du profil.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')

async function run(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:require('node:path').resolve(__dirname,'..'),stdio:['ignore','pipe','inherit'],
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'}
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(20000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
    page.setDefaultTimeout(9000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(url)
    await demoLogin(page)
    await page.waitForSelector('.dash-qa-primary')
    const id=await page.evaluate(()=>{
      const row=state.lots.find(l=>l.status==='Disponible')
      state.caseFiles=[{caseType:'deedClosing',linkedId:row.id,id:700,stage:'approved',
        details:{buyer:35,promisedBuyer:35,date:today(),promise:'Promesse privée'}}]
      row.held=true
      showRecord('lots',row.id)
      return row.id
    })
    assert.match(await page.innerText('#modalBody'),/Promesse de vente en cours/)
    assert.equal(await page.locator('#modalBody [data-action=divide]').count(),0)
    await page.evaluate(id=>editRecord('lots',id),id)
    const hint=page.locator('[data-lot-hint]')
    await page.selectOption('.g-form [name=status]','Vendu')
    await page.selectOption('.g-form [name=clientId]','36')
    assert.match(await hint.innerText(),/Promesse de vente en cours/)
    assert.doesNotMatch(await hint.innerText(),/Promesse privée/)
    await page.selectOption('.g-form [name=clientId]','35')
    assert.doesNotMatch(await hint.innerText(),/Promesse de vente en cours/)
    assert.equal(await hint.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
    assert.deepEqual(errors,[])
    console.log('Lot sur mobile · avertissement selon le bénéficiaire et division masquée tant que la promesse est active.')
  }finally{
    await browser?.close()
    server.kill()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
