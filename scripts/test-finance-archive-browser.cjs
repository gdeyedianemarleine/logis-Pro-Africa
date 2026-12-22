// Avec Playwright installé et Chromium disponible : node scripts/test-finance-archive-browser.cjs
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')

async function main(){
  const {generateKeyPairSync,sign}=require('node:crypto')
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  const {archiveMessage}=await import('../finance.mjs')
  const pem=publicKey.export({type:'spki',format:'pem'})
  const LOGIS_ARCHIVE_PUBLIC_KEYS=JSON.stringify({1:{Wave:{ALIAS:pem}}})
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,LOGIS_ARCHIVE_PUBLIC_KEYS,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},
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
    const {header,p,count}=await page.evaluate(()=>{
      page='cashbox'
      render()
      const p=state.payments.find(p=>p.method==='Wave')
      return {header:logisOperatorArchive.header,p,count:state.payments.length}
    })
    for(const operator of ['Wave','Orange Money','MTN Money','Moov Money']){
      await page.selectOption('[data-operator]',operator)
      const labels=await page.locator('[data-operator-journal] span').allTextContents()
      assert.ok(labels.length&&labels.every(label=>label.startsWith(operator+' · ')))
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const d={operator:'Wave',wallet:'ALIAS',event:'Event',date:p.date,gross:p.amount,fees:10,proof:'Proof'}
    const signature=sign(null,archiveMessage(d,p.receipt,1),privateKey).toString('base64')
    const csv=header+';signature\n'+['Wave','ALIAS','Event',p.receipt,p.date,p.amount,10,'Proof','',signature].join(';')
    await page.click('[data-import-operator]')
    const input=page.locator('form input[type=file]').last()
    const submit=page.getByText('Soumettre au visa interne')
    const status=page.locator('form [role=status]').last()
    async function load(text){
      await input.setInputFiles({name:'releve.csv',mimeType:'text/csv',buffer:Buffer.from(text)})
      await submit.click()
      await page.waitForFunction(()=>!Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes('Soumettre au visa interne')&&b.disabled))
      return status.innerText()
    }
    assert.match(await load(csv.replace(';10;Proof;', ';11;Proof;')), /Signature opérateur invalide/)
    assert.match(await load(csv), /1 contrôle\(s\) soumis/)
    assert.match(await load(csv), /1 doublon\(s\) ignoré/)
    const after=await page.evaluate(()=>({count:state.payments.length,cases:state.caseFiles.filter(c=>c.caseType==='operatorArchive')}))
    assert.equal(after.count,count)
    assert.equal(after.cases.length,1)
    assert.equal(after.cases[0].linkedId,p.id)
    assert.match(after.cases[0].metrics.Provenance,/vérifiée/)
    await page.click('#dismiss')
    await page.evaluate(()=>openCashboxForm())
    await page.fill('input[name=desk]','Guichet test 401')
    await page.fill('input[name=openingBalance]','35001')
    await page.click('#openCashForm button[type=submit]')
    await page.waitForFunction(()=>state.cashboxes.some(b=>b.desk==='Guichet test 401'))
    await page.evaluate(()=>closeCashboxModal(state.cashboxes.find(b=>b.desk==='Guichet test 401').id))
    await page.click('#closeCashForm summary')
    await page.fill('[data-unit="10000"]','3')
    await page.fill('[data-unit="1"]','1')
    assert.equal(await page.inputValue('#countedInput'),'30001')
    await page.click('#closeCashForm button[type=submit]')
    await page.waitForFunction(()=>state.cashboxes.some(b=>b.desk==='Guichet test 401'&&b.variance===-5000))
    await page.evaluate(()=>{page='accounting';render()})
    await page.waitForSelector('#acc-body .acc-loading',{state:'detached'})
    await page.click('[data-tab="mandants"]')
    await page.waitForSelector('#acc-body .acc-table tbody tr')
    const summary=await page.innerText('#acc-body')
    assert.match(summary,/Solde rapproché au/i)
    assert.doesNotMatch(summary,/NaN|undefined/)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(errors,[])
    console.log('Filtres opérateurs, signature, rejet, import et dédoublonnage validés.')
  } finally {
    await browser?.close()
    server.kill()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
