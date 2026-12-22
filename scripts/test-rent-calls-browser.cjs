// Avec Playwright installé et Chromium disponible : node scripts/test-rent-calls-browser.cjs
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
    const original=await page.evaluate(async()=>{
      const current=state.rentCalls[0]
      if(!current)throw Error('Registre vide')
      month=current.month
      renderLoyers('dues')
      return {reference:current.reference,total:state.rentCalls.length,payments:state.payments.length}
    })
    await page.click('[data-rent-register] summary')
    const display=await page.innerText('[data-rent-register]')
    assert.ok(display.includes(original.reference))
    assert.match(display,/hors charges/)
    assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1))
    const fresh=await page.evaluate(async()=>{
      const data=await api('state?photos=0')
      return {total:data.rentCalls.length,payments:data.payments.length,unique:new Set(data.rentCalls.map(r=>r.reference)).size}
    })
    assert.equal(fresh.total,original.total)
    assert.equal(fresh.unique,original.total)
    assert.equal(fresh.payments,original.payments)
    // Simuler le signal de réexamen sans modifier de mandat réel.
    await page.evaluate(()=>{
      const row=state.rentCalls.find(r=>r.month===month)
      row.stale=true
      row.reviewReason='Mandat non valide à l’échéance'
      renderLoyers('dues')
    })
    assert.match(await page.innerText('[data-rent-register] summary'),/à réexaminer/)
    await page.click('[data-rent-register] summary')
    const flagged=await page.locator('[data-rent-register] li').filter({hasText:original.reference}).first().innerText()
    assert.match(flagged,/À réexaminer · Mandat non valide à l’échéance/)
    assert.doesNotMatch(flagged,/Solde indicatif|Aucun solde/)
    assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1))
    assert.deepEqual(errors,[])
    console.log('OK registre de loyers, unicité, affichage mobile et paiements inchangés')
  }finally{await browser?.close();server.kill()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
