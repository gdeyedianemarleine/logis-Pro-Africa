// Avec Playwright installé et Chromium disponible : node scripts/test-dashboard-browser.cjs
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
    await page.click('#demoAgency')
    await page.waitForSelector('.dash-qa-primary')
    await page.evaluate(()=>{
      state.service='both'
      state.developments=[{id:100,name:'Côté lagune',city:'Grand-Lahou',planVersion:'A'}]
      state.caseFiles=[{id:4,caseType:'urbanDeposit',linkedId:1,stage:'draft',details:{requested:'2025-01-01'}}]
      state.lots=Array.from({length:9},(_,i)=>({id:i+1,number:String(i+1),developmentId:100,status:'Réservé',area:500}))
      render()
    })
    await page.selectOption('[data-program]','100')
    await page.click('[data-group=none]')
    assert.equal(await page.locator('.ld-row').count(),6)
    await page.click('[data-page-land="1"]')
    assert.equal(await page.locator('.ld-row').count(),3)
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:850})
      assert.ok(await page.evaluate(()=>document.querySelector('.land-desk').scrollWidth<=document.querySelector('.land-desk').clientWidth+1),'Largeur '+width)
    }
    await page.locator('[data-trace]').first().click()
    assert.equal(await page.inputValue('.case-form [name=plan]'),'A')
    assert.equal(await page.inputValue('.case-form [name=linkedId]'),'7')
    await page.click('#dismiss')
    await page.click('[data-group=pending]')
    assert.equal(await page.locator('.ld-row').count(),1)
    await page.evaluate(()=>{
      state.caseFiles.push(...Array.from({length:6},(_,i)=>{
        const x=410000+i%3*20,y=550000+Math.floor(i/3)*25
        return {id:30+i,caseType:'lotSurvey',linkedId:i+1,stage:i>2?'approved':'draft',details:{
          plan:'A',crs:'UTM 30N',points:'A '+x+' '+y+'; B '+(x+20)+' '+y+'; C '+(x+20)+' '+(y+25)+'; D '+x+' '+(y+25),
          source:'Relevé professionnel',accuracy:.2,visa:'V'}}
      }))
      render()
    })
    await page.selectOption('[data-program]','100')
    await page.click('[data-parcel-view] summary')
    const plan=page.locator('[data-parcel-view] svg')
    await plan.waitFor()
    assert.equal(await plan.locator('polygon').count(),6)
    await plan.click()
    assert.equal(await page.locator('.parcel-body [data-lot]').count(),2)
    if(process.env.LOGIS_PREVIEW)await page.locator('.land-desk').screenshot({path:process.env.LOGIS_PREVIEW})
    await page.locator('.parcel-body input').fill('3')
    assert.equal(await plan.locator('polygon').count(),1)
    await page.click('[data-plan]')
    await page.waitForSelector('.survey-panel [data-map]')
    assert.deepEqual(errors,[])
    console.log('Suivi cadastral, filtres, pagination, formulaires et carte validés.')
  }finally{
    server.kill()
    await browser?.close()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
