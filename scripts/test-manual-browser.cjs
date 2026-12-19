// Avec Playwright installé et Chromium disponible : node scripts/test-manual-browser.cjs
const {chromium}=require('playwright')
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
    page.on('pageerror',err=>errors.push(err.stack))
    await page.goto(url)
    await page.click('#demoButton')
    await page.waitForSelector('.saMode')
    await page.evaluate(()=>openManual())
    const manual=page.locator('#lpManual')
    assert.equal(await manual.locator('section').count(),9)
    if(process.env.MANUAL_PDF)await page.evaluate(()=>document.title="Manuel de prise en main · LOGIS PRO AFRICA 3.0.14")
    if(process.env.MANUAL_PDF)await page.pdf({path:process.env.MANUAL_PDF,preferCSSPageSize:true,printBackground:true})
    await manual.locator('input').fill('recu')
    assert.ok(await manual.locator('article').count()>1)
    await manual.locator('input').fill('xxxxx')
    assert.ok(await manual.locator('[data-print]').isDisabled())
    await manual.locator('[data-reset]').click()
    await manual.locator('select').selectOption({label:'Loyers et reçus'})
    assert.equal(await manual.locator('section').count(),1)
    await page.setViewportSize({width:320,height:620})
    assert.ok(await manual.locator('.lm-results').evaluate(el=>el.scrollWidth<=el.clientWidth))
    await page.keyboard.press('Escape')
    await page.waitForSelector('#lmPaper',{state:'detached'})
    await page.evaluate(()=>{sessionUser={role:'viewer',restrictions:['scanner']};state={transactionOnly:true};openManual()})
    for(const key of ['payments','platform','scanner','accounting','caseFiles'])assert.equal(await manual.locator('[data-route="'+key+'"]').count(),0)
    assert.ok(await manual.locator('[data-route="lots"]').count()>0)
    assert.deepEqual(errors,[])
    console.log('Manuel validé · 9 thèmes, PDF, recherche, restrictions, écran 320 px')
  }finally{
    await browser?.close()
    server.kill()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
