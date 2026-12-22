const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')

async function main(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
    page.setDefaultTimeout(8500)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(url)
    await demoLogin(page)
    await page.waitForSelector('.dash-qa-primary')
    await page.evaluate(()=>{
      state.contacts=['Locataire','Propriétaire'].map((role,index)=>({id:100+index,role,name:'Client '+index,
        idFrontImage:'recto',idBackImage:'verso',idNumber:'FICTIF',identityRevision:2,idType:'CNI'}))
      const packet={id:10,caseType:'documentPacket',linkedId:100,stage:'approved',approvedBy:'Visa',details:{reference:'DOC',version:1}}
      const check={id:20,caseType:'clientVerification',linkedId:100,stage:'draft',evidence:'PJ',details:{
        packet:10,revision:1,original:'Oui',consistent:'Oui',category:'Mandat'}}
      state.caseFiles=[packet,{...packet,id:11,linkedId:101},check,{...check,id:21,stage:'review'},
        {...check,id:22,stage:'approved',approvedBy:'Visa'}]
      openClientControl(100,20)
    })
    const value=k=>page.inputValue('.case-form [name="'+k+'"]')
    assert.equal(await value('revision'),'2')
    assert.equal(await value('packet'),'10')
    for(const k of ['original','consistent','category','evidence'])assert.equal(await value(k),'')
    await page.evaluate(()=>openClientControl(100,21))
    assert.ok(await page.isDisabled('.case-form [value=approved]'))
    assert.equal(await page.isDisabled('.case-form [value=draft]'),false)
    await page.evaluate(()=>openClientControl(100,22))
    assert.match(await page.textContent('[data-preview]'),/À revoir · visa historique/)
    await page.evaluate(()=>newCaseFile('clientVerification',{linkedId:100}))
    for(const k of ['original','consistent'])await page.selectOption('.case-form [name="'+k+'"]','Oui')
    await page.selectOption('.case-form [name=linkedId]','101')
    assert.equal(await value('original'),'')
    assert.equal(await value('consistent'),'')
    assert.deepEqual(await page.locator('.case-form [name=packet] option').evaluateAll(a=>a.map(o=>o.value)),['','11'])
    assert.deepEqual(errors,[])
    console.log('Pièces clients · modification du titulaire, brouillon périmé, visa bloqué et historique.')
  }finally{await browser?.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
