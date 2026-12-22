const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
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
    page.on('pageerror',e=>errors.push(e.stack||e.message))
    await page.goto(url)
    await demoLogin(page)
    await page.waitForSelector('.dash-qa-primary')
    await page.evaluate(()=>go('lots'))
    await page.click('[data-action=geo560]')
    const ui=page.locator('.geo560')
    await ui.locator('[data-lot="3"]').click()
    for(const width of [360,1366]){
      await page.setViewportSize({width,height:840})
      for(const tab of ['refs','checks','map','topo','files','decision']){
        await ui.locator('[data-tab='+tab+']').click()
        assert.ok((await ui.locator('[data-body]').innerText()).trim().length>30,tab)
        assert.ok(await ui.evaluate(n=>n.scrollWidth<=n.clientWidth+2),tab+' déborde à '+width)
        assert.deepEqual(errors,[])
      }
    }
    await ui.locator('[data-tab=map]').click()
    await ui.locator('[data-map=draft]').fill('-5 5;-4.9998 5;-4.9998 5.0002;-5 5.0002')
    // Le serveur a écrit, mais l'accusé réseau est perdu.
    await page.route('**/api/geo560',async route=>{
      const response=await route.fetch()
      assert.equal(response.status(),200)
      await route.abort()
    },{times:1})
    await ui.locator('[data-map=save]').click()
    await ui.getByText('1 relevé local non confirmé').waitFor()
    const replay=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/geo560'))
    await ui.getByText('Transmettre le brouillon').click()
    assert.ok((await (await replay).json()).replay)
    await ui.getByText('1 relevé local non confirmé').waitFor({state:'detached'})
    assert.equal(await page.evaluate(async()=>(await api('geo560')).records.filter(r=>r.kind==='map').length),1)
    // Réouverture sans réseau, reprise d’une saisie non validée, puis confrontation
    // à une seconde version enregistrée depuis un autre poste.
    const post=async(p,path,body)=>{
      const r=await p.request.post(url+'/api/'+path,{data:body})
      assert.ok(r.ok(),path+' · '+r.status())
      return r.json()
    }
    const board=await browser.newPage({serviceWorkers:'block'})
    await post(board,'auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
    const technician=await browser.newPage({viewport:{width:320,height:830},serviceWorkers:'block'})
    technician.on('pageerror',e=>errors.push(e.stack||e.message))
    technician.setDefaultTimeout(10000)
    const login='test.geo57',password='DemoGeomatique!2026'
    const {code}=await post(board,'admin/users',{name:'Technicien de test',role:'foncier',agencyId:1,login,password})
    await post(technician,'auth/login',{login,password,code})
    await post(technician,'auth/change-password',{currentPassword:password,newPassword:'AutreGeomatique!2026'})
    const draft='-5 5;-4.9996 5;-4.9996 5.0002;-5 5.0002'
    await page.context().setOffline(true)
    await ui.locator('[data-map=draft]').fill(draft)
    await ui.getByText(/Saisie conservée sur cet appareil/).waitFor()
    await page.click('#dismiss')
    await page.click('[data-action=geo560]')
    await ui.getByText(/Hors ligne · dernière lecture/).waitFor()
    await ui.locator('[data-lot="3"]').click()
    await ui.getByText(/Saisie locale reprise/).waitFor()
    assert.equal(await ui.locator('[data-map=draft]').inputValue(),draft)
    await ui.locator('[data-map=save]').click()
    await ui.getByText('1 relevé local non confirmé').waitFor()
    const storage=await page.evaluate(()=>new Promise((resolve,reject)=>{
      const db=indexedDB.open('logis_releves_v1')
      db.onerror=()=>reject(db.error)
      db.onsuccess=()=>{
        const get=db.result.transaction('items').objectStore('items').getAll()
        get.onsuccess=()=>resolve(get.result.map(r=>r instanceof CryptoKey?!r.extractable:
          !!r.encrypted&&!!r.iv&&Object.keys(r).length===2))
      }
    }))
    assert.ok(storage.length>=3&&storage.every(Boolean))
    const remote=async()=>await (await board.request.get(url+'/api/geo560')).json()
    const old=await remote()
    const current=await post(board,'geo560',{kind:'map',lotId:3,revision:old.revision,
      data:{contour:[[-5,5],[-4.9997,5],[-4.9997,5.0003],[-5,5.0003]]}})
    assert.equal(await page.evaluate(async()=>await geoconflict.offline({...sessionUser,id:9999})),null)
    const uploaded=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/geo560'))
    await page.context().setOffline(false)
    const proposal=await (await uploaded).json()
    assert.ok(proposal.conflict)
    await ui.getByText('1 relevé local non confirmé').waitFor({state:'detached'})
    await technician.goto(url+'/#lots')
    await technician.waitForSelector('#obCodeInput')
    if(await technician.locator('#obDemoSkipBtn').count())await technician.click('#obDemoSkipBtn')
    else {
      const ws=(await (await board.request.get(url+'/api/admin/workstations')).json()).workstations.find(w=>w.userLogin===login||w.login===login)
      assert.ok(ws)
      const generated=await post(board,'admin/workstations/'+ws.id+'/generate-code',{})
      await technician.fill('#obCodeInput',generated.activationCode)
      await technician.click('.ob-code-row button')
    }
    await technician.click('[data-action=geo560]')
    await technician.click('[data-lot="3"]')
    const comparison=technician.locator('[data-geo-conflict="'+proposal.id+'"]')
    await comparison.waitFor()
    assert.equal(await comparison.locator('polygon').count(),2)
    assert.equal(await comparison.locator('select').inputValue(),'')
    assert.ok(await comparison.evaluate(n=>n.scrollWidth<=n.clientWidth+2))
    await comparison.locator('select').selectOption('proposed')
    await comparison.locator('[data-arbitrate]').click()
    assert.ok(await comparison.locator('textarea').evaluate(n=>!n.validity.valid))
    await comparison.locator('textarea').fill('Plan terrain version 2 contrôlé')
    await comparison.locator('[data-arbitrate]').click()
    await comparison.getByText(/Arbitrage enregistré/).waitFor()
    await comparison.locator('summary').first().click()
    assert.equal(await comparison.locator('polygon').count(),2)
    const records=(await remote()).records
    const decision=records.find(r=>r.data.action==='resolve'&&r.data.source===proposal.id)
    assert.equal(decision.data.currentId,current.id)
    assert.deepEqual(records.findLast(r=>r.kind==='map').data.contour,records.find(r=>r.id===proposal.id).data.proposal.contour)
    assert.equal(records.filter(r=>r.data.action==='proposal').length,1)
    await technician.close()
    await board.close()
    await ui.locator('[data-refresh]').click()
    await ui.locator('[data-tab=decision]').click()
    await ui.locator('select[name=action]').selectOption('hold')
    await ui.locator('textarea[name=reason]').fill('Opposition du dossier de recette')
    await ui.locator('form button.primary').click()
    await ui.getByText('Commercialisation · Gelé').waitFor()
    await page.click('#dismiss')
    await page.reload()
    await page.click('[data-action=geo560]')
    await ui.locator('[data-lot="3"]').click()
    await ui.getByText('Commercialisation · Gelé').waitFor()
    const result=await page.evaluate(async()=>{
      const prev=await api('geo560')
      const post=async (revision,lotId=3)=>api('geo560',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({kind:'decision',lotId,revision,data:{action:'suspend',reason:'Contrôle du dossier'}})}).then(()=>200,e=>e.status)
      return [state.lots.find(l=>l.id===3).geoHold,await post(prev.revision),await post(prev.revision),await post(prev.revision,99999)]
    })
    assert.deepEqual(result,[true,200,409,404])
    assert.deepEqual(errors,[])
    console.log('Registre 560 · six onglets, reprise chiffrée, rejeu, conflit arbitré par le technicien à 320 px et gel persistant')
  }finally{
    await browser?.close()
    server.kill()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
