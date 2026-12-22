// Avec Playwright installé et Chromium disponible : node scripts/test-client-alerts-browser.cjs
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
    const setData=()=>page.evaluate(()=>{
      const client=(id,changes={})=>({id,name:'Client '+id,role:'Locataire',idType:'Passeport',idNumber:'TEST',idFrontImage:'data:image/png;base64,AA==',phone:'0700000000',...changes})
      const packet=(id,version=1,stage='approved')=>({id:id*10+version,linkedId:id,caseType:'documentPacket',details:{reference:'TEST',version},stage,approvedBy:'Visa'})
      const approved=id=>({id:id*10+3,linkedId:id,caseType:'clientVerification',stage:'approved',approvedBy:'Visa',
        details:{revision:1,packet:id*10+1,original:'Oui',consistent:'Oui',category:'Mandat'}})
      state.contacts=[
        client(100,{idExpiry:'2020-01-01'}), client(101,{idExpiry:today(),role:'Propriétaire'}),
        client(102,{idType:'CNI'}), client(103,{idType:'CNI',idBackImage:'data:image/png;base64,AA=='}),
        client(104,{role:'Prospect',idExpiry:'2010-01-01'}),client(105,{anonymizedAt:'2025-01-01',idExpiry:'2010-01-01'}),
        client(106),client(107)
      ]
      state.prospects=[{id:100,name:'Prospect CRM',stage:'Nouveau'}]
      state.caseFiles=[packet(101),approved(101),packet(106),packet(107),approved(107),packet(107,2,'archived')]
      render()
    })
    const filter=k=>page.locator('[data-doc-filter="'+k+'"]')
    const ids=()=>page.locator('.g-grid tr[data-id]').evaluateAll(tr=>tr.map(row=>row.dataset.id))
    const noOverflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    for(const width of [1440,320]){
      await page.setViewportSize({width,height:900})
      await page.evaluate(()=>go('dashboard'))
      await page.waitForSelector('.dash-hero')
      await setData()
      await noOverflow()
      for(const [key,n] of [['expired',1],['soon',1],['missing',2],['review',1],['packet',4]])assert.equal(await filter(key).locator('b').innerText(),String(n))
      await filter('expired').click()
      await page.waitForSelector('.g-grid [data-doc-status=expired]')
      assert.deepEqual(await ids(),['100'])
      await noOverflow()
      await page.locator('[data-doc-status=expired]').click()
      assert.match(await page.innerText('.client-docs'),/Pièce expirée/)
      await page.locator('[data-action=completeID]').click()
      assert.equal(await page.inputValue('#modalBody [name=idExpiry]'),'2020-01-01')
      await page.evaluate(()=>closeModal())
      await filter('missing').click()
      assert.deepEqual(await ids(),['102','103'])
      await page.locator('.g-tools input').fill('103')
      assert.deepEqual(await ids(),['103'])
      await page.locator('.g-tools input').fill('')
      await page.locator('[data-profile="Propriétaire"]').click()
      assert.deepEqual(await ids(),[])
      await filter('valid').click()
      assert.deepEqual(await ids(),['101'])
      await page.locator('[data-profile=""]').click()
      await filter('packet').click()
      assert.deepEqual(await ids(),['100','102','103','107'])
      await page.locator('tr[data-id="107"] [data-doc-status]').click()
      assert.ok(!(await page.locator('[data-action=verifyClient]').count()))
      await page.evaluate(()=>closeModal())
      await filter('review').click()
      assert.deepEqual(await ids(),['106'])
    }
    await page.evaluate(()=>{sessionUser={...sessionUser,role:'viewer'};delete state.caseFiles;render()})
    assert.equal(await filter('packet').count(),0)
    await filter('expired').click()
    await page.locator('[data-doc-status=expired]').click()
    assert.equal(await page.locator('.client-docs button').count(),0)
    await page.evaluate(()=>{closeModal();sessionUser.restrictions=['scanner'];render()})
    assert.equal(await page.locator('.client-alerts,[data-doc-status]').count(),0)
    assert.equal((await ids()).length,9)
    await page.evaluate(()=>go('dashboard'))
    await page.waitForSelector('.dash-hero')
    assert.equal(await page.locator('.client-alerts').count(),0)
    assert.deepEqual(errors,[])
    console.log('Alertes clients validées à 320 et 1440 px · filtre, correction, versions, profils, restrictions')
  }finally{await browser?.close();server.kill()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
