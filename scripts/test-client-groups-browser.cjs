// Avec Playwright installé et Chromium disponible : node scripts/test-documents-browser.cjs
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
    await page.evaluate(()=>{
      go('contacts')
      state.contacts=['Locataire','Prospect','Propriétaire','Locataire'].map((role,i)=>({
        id:i+101,name:'Fictif '+i,role,phone:'0700000000',idType:'Passeport',idNumber:'TEST',idFrontImage:'data:image/png;base64,AA=='
      }))
      state.prospects=[{id:101,name:'Suivi commercial',stage:'Nouveau',phone:'0700000001'}]
      state.caseFiles=[{id:500,linkedId:103,caseType:'documentPacket',details:{reference:'DOC'},stage:'approved',approvedBy:'Visa'}]
      renderGestion('contacts')
    })
    const group=name=>page.locator('[data-profile="'+name+'"]')
    const rows=page.locator('.g-grid tr[data-id]')
    assert.deepEqual(await rows.evaluateAll(tr=>tr.map(r=>r.dataset.id)),['103','101','104','102','101'])
    await group('Prospect').click()
    assert.equal(await rows.count(),2)
    await page.locator('.g-tools input').fill('commercial')
    assert.equal(await rows.count(),1)
    await page.locator('.g-tools input').fill('')
    for(const [role,n] of [['Locataire',2],['Propriétaire',1]]){
      await group(role).click()
      assert.equal(await rows.count(),n)
      await rows.first().click()
      await page.locator('.client-docs [data-action=packet]').waitFor()
      if(n===2){
        await page.locator('[data-action=packet]').click()
        assert.equal(await page.inputValue('.case-form [name=linkedId]'),'101')
      }else{
        await page.locator('[data-action=verifyClient]').click()
        assert.equal(await page.inputValue('.case-form [name=linkedId]'),'103')
        await page.selectOption('.case-form [name=packet]','500')
        assert.equal(await page.inputValue('.case-form [name=revision]'),'1')
      }
      await page.evaluate(()=>closeModal())
    }
    await page.setViewportSize({width:320,height:760})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    console.log('Groupes clients, recherche, dossier lié, identité et justificatif à 320 et 390 px')
    assert.deepEqual(errors,[])
  }finally{await browser?.close();server.kill()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
