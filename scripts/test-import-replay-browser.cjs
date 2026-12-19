// Test EX485, simulation d'une réponse disparue après transaction SQLite.
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')
;(async()=>{
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(9000)
    await page.goto(url)
    await page.click('#demoButton')
    await page.waitForSelector('#side .navItem')
    await page.evaluate(()=>{sessionStream?.close();go('backup')})
    const file={name:'Registre CI.csv',mimeType:'text/csv',buffer:Buffer.from('name;role;phone\nTest reprise CI;Prospect;0701020304\n')}
    const upload=async()=>{
      await page.setInputFiles('#bk-csv-file',file)
      await page.waitForSelector('#bk-register')
      assert.equal(await page.inputValue('#bk-register'),file.name)
      await page.click('#bk-csv-import')
    }
    let first
    await page.route('**/api/backup/import',async route=>{
      const response=await route.fetch()
      first=await response.json()
      await route.abort()
    },{times:1})
    await upload()
    await page.waitForSelector('#bk-csv-result [role=alert]')
    assert.equal(first.imported,1)
    await page.evaluate(()=>go('dashboard'))
    await page.waitForSelector('.dash-qa-primary')
    await page.evaluate(()=>go('backup'))
    await upload()
    await page.waitForSelector('#bk-csv-result .bk-ok')
    assert.match(await page.innerText('#bk-csv-result'),/1 déjà intégrée/)
    assert.equal(await page.evaluate(async()=>(await api('contacts')).filter(c=>c.name==='Test reprise CI').length),1)
    assert.deepEqual(errors,[])
    console.log('EX485 · réponse perdue, registre rechargé et aucun doublon API.')
  }finally{await browser?.close();server.kill()}
})()
