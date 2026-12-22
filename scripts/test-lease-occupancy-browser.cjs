// Avec Playwright installé et Chromium disponible : node scripts/test-documents-browser.cjs
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const demoLogin=require('./demo-login.cjs')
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
    const dates=await page.evaluate(()=>{
      const l=state.leases[0]
      const other=state.properties.find(p=>p.id!==l.propertyId)
      editRecord('leases',null,{tenantId:l.tenantId,propertyId:other.id,start:l.end})
      return {id:l.id,start:l.start,end:l.end,after:new Date(Date.parse(l.end)+86400000).toISOString().slice(0,10)}
    })
    const warning=page.locator('dialog[open] [data-occupancy]')
    assert.match(await warning.innerText(),/Un seul bien/)
    const end=page.locator('dialog[open] [name=end]')
    assert.ok(await end.evaluate(input=>input.validity.customError))
    await page.fill('dialog[open] [name=start]',dates.after)
    assert.equal(await warning.isVisible(),false)
    assert.ok(await end.evaluate(input=>!input.validity.customError))
    await page.setViewportSize({width:1400,height:850})
    await page.evaluate(id=>{closeModal();editRecord('leases',id)},dates.id)
    assert.equal(await warning.isVisible(),false)
    await page.evaluate(id=>{closeModal();renewLeaseModal(id)},dates.id)
    assert.equal(await warning.isVisible(),false)
    await page.fill('#adv-renew-form [name=start]',dates.end)
    assert.match(await warning.innerText(),/Un seul bien/)
    assert.deepEqual(errors,[])
    console.log('Location unique · création, modification et renouvellement à 390 et 1400 px')
  }finally{await browser?.close();server.kill()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
