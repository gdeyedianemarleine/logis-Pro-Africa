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
    await page.evaluate(()=>newCaseFile('cadRights'))
    await input('linkedId').selectOption(id)
    for(const [k,v] of Object.entries({service:'CPFH',requester:'Agence',power:'Mandat 505',individual:'TF-1234',mother:'NE PAS REPRENDRE'}))
      await input(k).fill(v)
    const text=await form.locator('textarea').inputValue()
    assert.match(text,/CPFH[\s\S]*Agence[\s\S]*Mandat 505[\s\S]*TF-1234/)
    assert.doesNotMatch(text,/NE PAS REPRENDRE/)
    await page.evaluate(id=>{
      closeModal()
      const c={stage:'approved',linkedId:Number(id),details:{}}
      state.caseFiles.push({...c,caseType:'cadQuery',id:9001,nextDate:today()},
        {...c,caseType:'salesListing',id:9002},
        {...c,caseType:'urbanDeposit',id:9003,stage:'draft',details:{expected:'2030-12-31'}},
        {...c,caseType:'cadRights',id:9004,details:{restriction:'Charge A',lawyer:'Juriste B'}})
      renderCaseFiles()
    },id)
    await page.getByText('Registre cadastral',{exact:false}).first().click()
    assert.match(await page.locator('[data-list] [data-id="9002"]').innerText(),/À réexaminer/)
    assert.ok(await page.getByText(/Retour de l’état foncier attendu.*2030-12-31/).isVisible())
    assert.ok(await page.getByText(/Charge A.*Juriste B/).isVisible())
    await page.getByRole('button',{name:'Préparer la mainlevée du dossier #9004'}).click()
    assert.equal(await input('releaseFor').inputValue(),'9004')
    assert.equal(await input('linkedId').inputValue(),id)
    assert.deepEqual(errors,[])
    console.log('GEO003–004 · homonymes, confirmation de tranche, aperçu SIGFU et six contrôles à 360 px')
  }finally{await browser?.close();server.kill()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
