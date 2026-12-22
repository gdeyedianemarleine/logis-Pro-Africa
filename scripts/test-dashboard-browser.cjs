// Avec Playwright installé et Chromium disponible : node scripts/test-dashboard-browser.cjs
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
    page.on('pageerror',err=>errors.push(err.stack))
    await page.goto(url)
    await demoLogin(page)
    await page.waitForSelector('.dash-qa-primary')
    await page.click('.dash-more')
    assert.equal(await page.getAttribute('.dash-more','aria-expanded'),'true')
    await page.click('.dash-more')
    await page.selectOption('select[aria-label="Durée du graphique"]','3')
    assert.match(await page.innerText('#dash-range'),/Sur 3 mois/)
    await page.click('[aria-label="Mois précédent"]')
    await page.click('[aria-label="Mois suivant"]')
    const amounts=await page.evaluate(()=>{
      const number=selector=>Number(document.querySelector(selector).textContent.replace(/[^0-9]/g,''))
      const flow=k=>number('[data-flow='+k+'] strong')
      return {
        cash:flow('cash'),expectedCash:state.payments.filter(p=>p.date.startsWith(month)).reduce((s,p)=>s+p.amount,0),
        unpaid:flow('late')+flow('upcoming'),balance:totals(month).balance
      }
    })
    assert.equal(amounts.cash,amounts.expectedCash)
    assert.equal(amounts.unpaid,amounts.balance)
    await page.click('[data-flow=cash]')
    await page.click('.dash-flow-item')
    await page.waitForSelector('[data-receipt-paper]')
    await page.click('#dismiss')
    await page.click('[data-flow=late]')
    if(!await page.locator('.dash-flow-item').count()){
      await page.click('#dismiss')
      await page.click('[data-flow=upcoming]')
    }
    await page.click('.dash-flow-item')
    assert.ok(Number(await page.inputValue('.lr-form [name=amount]'))>0)
    await page.click('#dismiss')
    await page.click('.start-steps summary')
    await page.waitForSelector('.start-steps li')
    for (const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:860})
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Largeur '+width)
      const overflow=await page.evaluate(()=>Array.from(document.querySelectorAll('#owner-panel *,#start-guide *, .dash-hero *, .dash-quick-bar *, .dash-kpis *'))
        .filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+3 && getComputedStyle(e).overflowX!=='auto' && !e.closest('.dmy')).map(e=>e.className||e.tagName))
      assert.deepEqual(overflow,[],String(width)+'px · '+overflow.join(','))
    }
    for (const length of [3,6,12,1]){
      await page.selectOption('[data-period]',String(length))
      const isBalanced=await page.evaluate(()=>{
        const values=Array.from(document.querySelectorAll('#owner-panel tfoot td'),x=>Number(x.innerText.replace(/\s/g,'')))
        return values.length===5 && values[0]>0 && values[0]===values[1]+values[2] && values[3]<=values[2]
      })
      assert.ok(isBalanced,'Période de '+length+' mois')
    }
    await page.click('[data-sort=name]')
    await page.click('[data-open]')
    await page.click('#owner-panel [data-owner]')
    await page.waitForSelector('.owner-detail')
    await page.click('#dismiss')
    await page.fill('[data-search]','inexistant0000')
    assert.ok(await page.isDisabled('[data-export]'))
    await page.fill('[data-search]','')
    await page.selectOption('[data-period]','12')
    const pending=page.waitForEvent('download')
    await page.click('[data-export]')
    const file=await pending
    assert.match(file.suggestedFilename(),/\.xlsx$/)
    assert.equal(await file.failure(),null)
    if(process.env.TEST_WORKBOOK)await file.saveAs(process.env.TEST_WORKBOOK)
    await page.evaluate(()=>{
      sessionUser.restrictions=['payments','exports','scanner']
      render()
    })
    assert.equal(await page.locator('.dash-qa-primary').count(),0)
    assert.equal(await page.locator('.dash-quick-bar [onclick*="Scanner"]').count(),0)
    assert.ok(await page.locator('[data-export]').isHidden())
    await page.evaluate(()=>{sessionUser.restrictions=[];go('settings')})
    await page.fill('#agencyForm [name=phone]','')
    assert.match(await page.innerText('#agencyReadiness'),/indispensable/)
    // EX496 · vérifier sur les deux écrans la différence entre 0 % encaissé et aucun loyer dû.
    await page.evaluate(()=>{month='2099-12';state.leases=[];go('dashboard')})
    assert.equal(await page.innerText('.dash-kpi-pill.hero'),'Non applicable')
    assert.match(await page.innerText('.dash-donut-center'),/Non applicable/)
    await page.evaluate(()=>go('dues'))
    assert.match(await page.innerText('#content .lp-kpis'),/Total encaissé .*Non applicable/)
    // EX493 · mêmes exclusions que la fiche d’un lot, y compris les options et le mandat.
    await page.evaluate(()=>{
      state.transactionOnly=true
      state.developments=[{id:100,ownerId:30,regime:'Urbain',planVersion:'A',visa:'V',reviewedBy:'Test'}]
      state.mandates=[{ownerId:30,start:'2020-01-01',end:'2099-12-31',landRight:'Réservation et vente'}]
      state.caseFiles=[]
      state.lots=[{}, {price:0}, {held:true}, {freeze:'Technique'}, {status:'Vendu'}, {usageType:'Compensation'},
        {developmentId:99}, {status:'Réservé',freeze:'Litige'}].map((change,id)=>({id:id+1,developmentId:100,
          status:'Disponible',usageType:'Commercialisable',price:200000,...change}))
      go('dashboard')
    })
    const available=page.locator('#content .lp-kpi').filter({hasText:'Lots disponibles'}).locator('strong')
    assert.equal(await available.innerText(),'1')
    await page.evaluate(()=>{state.mandates=[];render()})
    assert.equal(await available.innerText(),'0')
    assert.deepEqual(errors,[])
    console.log('Guide, périodes, recherche, détail, export, largeur et configuration validés.')
    await require('./check-dashboard-delivery.cjs')(browser,url)
  }finally{
    server.kill()
    await browser?.close()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
