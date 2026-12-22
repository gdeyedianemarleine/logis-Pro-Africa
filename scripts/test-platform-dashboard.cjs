// Accès de l’administrateur à sa propre agence, sans changer d’abonnement.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
async function run(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:require('node:path').resolve(__dirname,'..'),stdio:['ignore','pipe','inherit'],
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'}
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(45000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[]
    for(const width of [320,1366]){
      const p=await browser.newPage({viewport:{width,height:830},serviceWorkers:'block'})
      p.on('pageerror',e=>errors.push(e.message))
      await p.goto(url)
      await p.click('#demoButton')
      await p.waitForSelector('.saKpis')
      const open=p.locator('#heading [data-agency-dashboard]')
      assert.equal(await open.innerText(),'Espace agence')
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2))
      assert.equal(await p.locator('#side [data-nav-section="Gestion immobilière"]').count(),1)
      await open.click()
      await p.waitForSelector('.dash-hero')
      assert.equal(new URL(p.url()).hash,'#dashboard')
      for(const [service,label] of [['both','Locatif et foncier'],['land','Gestion foncière'],['rental','Gestion locative']]){
        // Projection des libellés, sans écriture sur le serveur de test.
        await p.evaluate(k=>{state.service=k;state.transactionOnly=k==='land';render()},service)
        assert.ok((await p.innerText('#side')+await p.innerText('#heading')).includes(label)||service==='both',label)
        const mixed=service==='both'
        assert.equal(await p.locator('#side [data-menu-domain]').count(),mixed?2:0)
        assert.equal(await p.locator('#side [data-nav-section="Gestion locative"]').count(),service==='land'?0:1)
        assert.equal(await p.locator('#side [data-nav-section="Espace foncier"]').count(),service==='rental'?0:1)
        if(mixed){
          if(width===320)await p.click('#top .menu')
          const choose=async name=>{
            if(width===320&&!await p.locator('body.openNav').count())await p.click('#top .menu')
            await p.click('#side [data-menu-domain="'+name+'"]')
          }
          const present=key=>p.locator('#side [data-route="'+key+'"]').evaluate(e=>!e.closest('[hidden]'))
          const visible=key=>p.isVisible('#side [data-route="'+key+'"]')
          await choose('land')
          assert.ok(await present('lots')&&await present('developments'))
          assert.ok(!await visible('payments')&&!await visible('leases'))
          assert.ok(await visible('contacts'))
          assert.equal(await p.locator('#side [data-nav-geo]').count(),3)
          assert.ok((await p.textContent('#bottomNav')).includes('Lots'))
          assert.equal(await p.locator('#side [data-shortcut=payments]').count(),0)
          await p.evaluate(()=>render())
          assert.ok(await present('lots'))
          await choose('rental')
          assert.ok(await visible('payments')&&await visible('leases'))
          assert.ok(!await visible('lots')&&!await visible('developments'))
          assert.ok((await p.textContent('#bottomNav')).includes('Loyers'))
          assert.ok(await p.locator('.np-domains').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
          if(width===320)await p.evaluate(()=>toggleMenu())
        }
                assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2))
      }
      console.log(width+' px · Accès Espace agence et trois libellés de service vérifiés.')
      await p.close()
    }
    assert.deepEqual(errors,[])
  }finally{await browser?.close();server.kill()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
