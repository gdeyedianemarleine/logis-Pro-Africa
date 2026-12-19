// Avec Playwright installé et Chromium disponible : node scripts/test-property-capture-browser.cjs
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
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(url)
    await page.click('#demoAgency')
    await page.waitForSelector('.dash-qa-primary')
    const click=selector=>page.locator(selector).click({noWaitAfter:true})
    await page.evaluate(()=>editRecord('properties',1))
    const original=await page.inputValue('[name=name]')
    await click('[data-action=photo]')
    await click('#scanCancelBtn')
    assert.equal(await page.inputValue('[name=name]'),original)
    const ocrRequests=[]
    page.on('request',req=>{if(/ocr\/worker|api\/scanner\/extract/.test(req.url()))ocrRequests.push(req.url())})
    for(const category of ['photo','document']){
      await click('[data-action='+category+']')
      await page.setInputFiles('#localScanFront',require('node:path').resolve(__dirname,'../public/icon192.png'))
      await click('#runLocalScanBtn')
      await click('#scanApplyBtn')
    }
    assert.deepEqual(ocrRequests,[])
    await click('.g-form [type=submit]')
    await page.waitForFunction(()=>state.properties.find(p=>p.id===1).attachmentCount===2)
    await page.evaluate(()=>showRecord('properties',1))
    await click('[data-action=gallery]')
    await page.waitForFunction(()=>document.querySelectorAll('[data-gallery] img').length===2 &&
      [...document.querySelectorAll('[data-gallery] img')].every(img=>img.naturalWidth>0))
    await page.evaluate(()=>startProprietaire())
    await click('[data-action=id_card]')
    await click('[data-m=mrz]')
    await click('#fillDemoMrzBtn')
    await click('#runMrzBtn')
    await page.fill('[data-verify=birthPlace]','Bouaké')
    await click('#scanApplyBtn')
    assert.equal(await page.inputValue('[name=birthPlace]'),'Bouaké')
    assert.equal(await page.inputValue('[name=lastName]'),'KOUASSI')
    assert.equal(await page.inputValue('[name=role]'),'Propriétaire')
    assert.deepEqual(errors,[])
    console.log('OK galerie de biens et préremplissage propriétaire')
  }finally{
    await browser?.close()
    server.kill()
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
