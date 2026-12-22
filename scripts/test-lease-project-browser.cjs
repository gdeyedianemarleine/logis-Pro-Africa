// EX118 · Deux sessions locales sur base de démonstration éphémère.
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
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
    page.setDefaultTimeout(6000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(url+'/#caseFiles')
    await demoLogin(page)
    await page.waitForSelector('[data-list]')
    const admin=await browser.newContext()
    const call=async(context,path,data,method='POST')=>{
      const res=await context.request.fetch(url+'/api/'+path,{method,data})
      assert.ok(res.ok(),path+' · '+await res.text())
      return res.json()
    }
    await call(admin,'auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
    const state=await call(admin,'state',undefined,'GET')
    const property=state.properties.find(p=>!p.mergedInto&&p.rent)
    const tenant=state.contacts.find(c=>c.role==='Locataire')
    const wanted='2040-03-10'
    async function approve(caseType,details){
      const draft=await call(admin,'caseFiles',{caseType,details,linkedId:property.id,stage:'review',evidence:'TEST'})
      return call(page.context(),'caseFiles/'+draft.id,{expectedRevision:1,stage:'approved'},'PATCH')
    }
    const application=await approve('tenantApplication',{candidate:tenant.id,company:'Non',wanted,decision:'Admise'})
    const draft=await approve('tenantDraft',{application:application.id})
    const reference='PROJET-'+property.id+'-'+application.id
    await page.reload()
    const open=async()=>{
      await page.click('.case-card[data-id="'+draft.id+'"]')
      await page.getByText('Préparer le bail',{exact:true}).click()
      const field=k=>page.locator('.g-form [name="'+k+'"]')
      assert.ok((await page.innerText('[data-draft-reference]')).includes(reference))
      assert.equal(await field('propertyId').inputValue(),String(property.id))
      assert.equal(await field('tenantId').inputValue(),String(tenant.id))
      assert.equal(await field('start').inputValue(),wanted)
      assert.equal(await field('rent').inputValue(),String(property.rent))
      assert.equal(await field('end').inputValue(),'')
      assert.ok(await field('tenantId').isDisabled())
      assert.ok(await field('propertyId').isDisabled())
      assert.ok(await field('start').evaluate(el=>el.readOnly))
      assert.ok(await page.evaluate(()=>el('dialog').scrollWidth<=el('dialog').clientWidth+1))
    }
    await open()
    await page.click('[data-action=cancel]')
    assert.equal((await call(admin,'state',undefined,'GET')).leases.length,state.leases.length)
    await page.setViewportSize({width:1280,height:800})
    await open()
    await page.fill('.g-form [name=end]','2041-03-09')
    const response=page.waitForResponse(r=>r.url().endsWith('/api/leases')&&r.request().method()==='POST')
    await page.click('.g-form [type=submit]')
    const res=await response
    assert.ok(res.ok(),await res.text())
    const lease=await res.json()
    assert.equal(lease.sourceDraftId,draft.id)
    assert.ok(!lease.signature)
    await page.click('[data-action=project]')
    assert.equal(await page.locator('[data-lease-project]').getAttribute('data-lease-project'),reference)
    assert.equal(await page.getByText('Préparer le bail',{exact:true}).count(),0)
    await page.getByText('Ouvrir le bail n° '+lease.id,{exact:true}).click()
    await page.waitForSelector('[data-action=project]')
    const repeat=await page.request.post(url+'/api/leases',{data:res.request().postDataJSON()})
    assert.equal(repeat.status(),409)
    assert.equal((await call(admin,'state',undefined,'GET')).leases.filter(l=>l.sourceDraftId===draft.id).length,1)
    assert.deepEqual(errors,[])
    console.log('EX118 · préparation, annulation, bail lié et double conversion contrôlés.')
  }finally{server.kill();await browser?.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
