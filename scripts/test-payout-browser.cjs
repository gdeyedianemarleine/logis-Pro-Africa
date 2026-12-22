// Avec Playwright installé et Chromium disponible : node scripts/test-payout-browser.cjs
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
    await page.waitForFunction(()=>typeof state!=='undefined' && state?.payments?.length)

    await page.evaluate(()=>collect())
    assert.deepEqual(await page.locator('.lr-form [name=method] option').allTextContents(),['Espèces','Virement','Chèque'])
    await page.evaluate(()=>closeModal())
    const paymentId=await page.evaluate(async()=>{
      const first=state.payments.find(p=>p.date.startsWith(month))
      const second=state.payments.find(p=>p.date.startsWith(month)&&p.snapshot.owner.id===first.snapshot.owner.id&&p.snapshot.property.id!==first.snapshot.property.id)
      for(const p of [first,second]){
        const common={date:today(),paymentId:p.id}
        await save('reconciliations',{...common,reference:'match-'+p.id,amount:p.amount})
        await save('payouts',{...common,reference:'reversement-'+p.id,method:'Virement',amount:10000})
      }
      go('finance')
      return first.id
    })
    await page.click('.fin-line[data-payment="'+paymentId+'"]')
    const pending=page.waitForEvent('popup')
    await page.click('#fin-owner-print')
    const popup=await pending
    await popup.waitForLoadState('domcontentloaded')
    const body=await popup.locator('.sheet').innerText()
    assert.equal(body.match(/reversement-/g).length,2)
    assert.match(await popup.locator('.amount-highlight').innerText(),/20\s*000/)
    assert.match(body,/Reste à reverser/)
    assert.deepEqual(errors,[])
  }finally{server.kill();await browser?.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
