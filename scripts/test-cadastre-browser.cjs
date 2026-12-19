// GEO001–020 · formulaires en agence de démonstration, sans envoi externe.
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')

async function run(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:require('node:path').resolve(__dirname,'..'),stdio:['ignore','pipe','inherit'],
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'}
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(20000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
    page.setDefaultTimeout(9000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(url)
    await page.click('#demoAgency')
    await page.waitForSelector('.dash-qa-primary')
    const id=await page.evaluate(()=>{
      const lot=state.lots.find(l=>l.status==='Disponible')
      const p=state.developments.find(p=>p.id===lot.developmentId)
      state.developments.push({...p,id:9101,city:'Autre ville',reference:'PLAN-002'})
      state.lots.push({...lot,id:9102,developmentId:9101})
      lot.phaseCode='A'
      lot.number='007'
      lot.blockCode='04'
      renderCaseFiles()
      return String(lot.id)
    })
    await page.getByText('Registre cadastral',{exact:false}).first().click()
    await page.getByRole('button',{name:'consultation manuelle SIGFU'}).click()
    const form=page.locator('.case-form')
    const input=k=>form.locator('[name="'+k+'"]')
    await input('linkedId').selectOption(id)
    assert.match(await input('linkedId').innerText(),/Autre ville · PLAN-002/)
    assert.equal(await input('lot').inputValue(),'007')
    assert.match(await form.locator('textarea').inputValue(),/Îlot · 04/)
    page.once('dialog',d=>d.dismiss())
    await input('phase').fill('B')
    await input('phase').blur()
    assert.equal(await input('phase').inputValue(),'A')
    assert.equal(await input('lot').inputValue(),'007')
    page.once('dialog',d=>d.accept())
    await input('phase').fill('B')
    await input('phase').blur()
    assert.equal(await input('lot').inputValue(),'')
    assert.equal(await input('block').inputValue(),'')
    await page.evaluate(()=>closeModal())
    for(const kind of ['cadAlias','cadLink','cadParent','cadCandidate','cadRights']){
      await page.evaluate(kind=>newCaseFile(kind),kind)
      await input('linkedId').selectOption(id)
      assert.equal(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,kind)
      await page.evaluate(()=>closeModal())
    }
    await page.evaluate(()=>newCaseFile('cadAlias'))
    await input('linkedId').selectOption(id)
    for(const [k,v] of Object.entries({former:'7 bis',start:'2001-01-01',end:'2002-01-01',plan:'V1',block:'04',evidence:'Plan test'}))
      await input(k).fill(v)
    await input('blockMode').selectOption('Numéroté')
    await form.locator('button[value="review"]').click()
    await page.waitForFunction(()=>state.caseFiles.some(c=>c.caseType==='cadAlias'&&c.stage==='review'))
    const saved=await page.evaluate(async()=> (await api('state?photos=0')).caseFiles.find(c=>c.caseType==='cadAlias'))
    assert.equal(saved.details.former,'7 bis')
    assert.match(saved.metrics.Désignation,/V1/)
    assert.deepEqual(errors,[])
    console.log('GEO003–004 · homonymes, confirmation de tranche, aperçu SIGFU et six contrôles à 360 px')
  }finally{await browser?.close();server.kill()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
