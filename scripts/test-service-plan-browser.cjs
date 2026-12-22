const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
async function main(){
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
    page.setDefaultTimeout(6500)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    for(const name of ["inscription","tarifs_saas"])assert.equal((await page.request.get(url+"/"+name+".html?plan=annuel&service=land")).status(),404)
    await page.goto(url+'/#dashboard')
    await demoLogin(page)
    await page.waitForSelector('.dash-hero')
    await page.evaluate(()=>{window.chooseAgencyService()})
    await page.check('[name=service][value=rental]')
    await page.click('dialog[open] .primary')
    await page.waitForFunction(()=>state.service==='rental')
    assert.equal(await page.locator('#side [title="Lotissements"]').count(),0)
    await page.evaluate(()=>go('lots'))
    assert.equal(await page.evaluate(()=>page),'dashboard')
    assert.equal(await page.locator('#side [title="Conformité"]').count(),1)
    const admin=await browser.newPage({viewport:{width:1366,height:820},serviceWorkers:'block'})
    admin.setDefaultTimeout(6000)
    admin.on('pageerror',e=>errors.push(e.message))
    await admin.goto(url+'/#subscriptions')
    await admin.click('#demoButton')
    for(const [service,price] of [['land','310000'],['rental','200000']]){
      await admin.click('#saResults button[data-id="1"]')
      await admin.selectOption('#saForm [name=service]',service)
      await admin.selectOption('#saForm [name=offer]','annual')
      await admin.fill('#saForm [name=amount]',price)
      await admin.fill('#saForm [name=signatory]','Direction démo')
      const [r]=await Promise.all([admin.waitForResponse(r=>r.url().endsWith('subscriptions/1')&&r.request().method()==='PUT'),admin.click('#saForm button')])
      assert.equal(r.status(),200,await r.text())
      await admin.reload()
      await page.reload()
      await page.waitForFunction(k=>state?.service===k,service)
      await page.waitForSelector(service==='land'?'.ls-tabs':'.dash-hero')
      // Le tableau de bord locatif ne mélange plus les indicateurs fonciers.
      assert.equal(await page.locator('#content [data-land-hub]').count(),service==='land'?1:0)
      assert.equal(await page.locator('#content .dash-hero').count(),service==='land'?0:1)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    }
    assert.deepEqual(errors,[])
    console.log('Choix de service, espaces locatif, foncier et mixte à 360 px, validation annuelle depuis le bureau.')
  }finally{await browser?.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
