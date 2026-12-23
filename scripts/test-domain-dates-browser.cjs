// Séparation stricte des domaines, saisie jour/mois/année, bail d’un an et menus fonciers.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {mkdirSync}=require('node:fs')
async function run(){
  const out=process.argv[2]
  if(out)mkdirSync(out,{recursive:true})
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1')
    await once(http,'listening')
    const url='http://127.0.0.1:'+http.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[]
    const open=async(demo,width=1440)=>{
      const page=await (await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'})).newPage()
      page.setDefaultTimeout(12000)
      page.on('pageerror',e=>errors.push(e.message))
      await page.goto(url)
      await page.click(demo)
      await page.waitForSelector('#side .navItem',{state:'attached'})
      return page
    }
    const shot=(p,name)=>out&&p.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
    const status=(p,path,method='GET',body)=>p.evaluate(async([path,method,body])=>(await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)})).status,[path,method,body])
    const fits=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'débordement horizontal')

    // Agence locative : rien du foncier, ni au menu, ni par adresse, ni par l’API.
    const r=await open('#demoRental')
    assert.equal(await r.locator('[data-menu-domain]').count(),0)
    assert.equal(await r.locator('#side [data-land-sheet],#side [data-route=foncier],#side [data-route=lots]').count(),0)
    assert.deepEqual(await r.evaluate(()=>[state.service,state.lots.length,state.developments.length,state.landRows.length,state.leases.length>0]),['rental',0,0,0,true])
    await r.evaluate(()=>{location.hash='tableur'})
    await r.waitForFunction(()=>page==='dashboard')
    for(const path of ['lots','developments','land-rows','geo560'])assert.equal(await status(r,path),403,path)
    assert.equal(await status(r,'lots','POST',{}),403)

    // Bail · l’échéance suit la date d’entrée tapée case par case.
    await r.evaluate(()=>go('leases'))
    await r.click('#heading .btn.primary')
    const start=r.locator('.dmy:has([name=start])')
    await start.locator('.dmy-d').click()
    await r.keyboard.type('5022027')
    await r.waitForFunction(()=>document.querySelector('[name=end]').value==='2028-02-04')
    assert.equal(await r.inputValue('[name=start]'),'2027-02-05')
    assert.equal(await r.evaluate(()=>document.querySelector('[name=end]').readOnly),true)
    await shot(r,'01-bail')
    // Date impossible, incomplète, collée, année courte.
    const type=async text=>{await start.locator('.dmy-d').click();await r.evaluate(()=>{document.querySelector('[name=start]').value=''});await r.keyboard.type(text);await r.keyboard.press('Tab')}
    await type('31/02/2027')
    assert.equal(await r.evaluate(()=>document.querySelector('[name=start]').validationMessage),'Cette date n’existe pas.')
    await type('12/03')
    assert.match(await r.evaluate(()=>document.querySelector('[name=start]').validationMessage),/Complétez/)
    await type('7/8/27')
    assert.equal(await r.inputValue('[name=start]'),'2027-08-07')
    await start.locator('.dmy-d').fill('15/09/2027')
    assert.equal(await r.inputValue('[name=start]'),'2027-09-15')
    assert.equal(await r.inputValue('[name=end]'),'2028-09-14')
    assert.equal(await r.evaluate(()=>[...new FormData(document.querySelector('[name=start]').form).keys()].filter(k=>!k).length),0)
    await r.keyboard.press('Escape')
    // Sans échéance transmise, le serveur retient un an.
    const lease=await r.evaluate(async()=>{
      const [p]=rentMonths.freeProperties(state,{start:'2031-01-01',end:'2031-12-31'})
      const t=state.contacts.find(c=>c.role==='Locataire'&&!leaseOccupancy.conflict(state,{tenantId:c.id,start:'2031-01-01',end:'2031-12-31'}))
      return api('leases',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({propertyId:p.id,tenantId:t.id,start:'2031-01-01',rent:100000,deposit:0,advance:0,dueDay:5})})
    })
    assert.equal(lease.end,'2031-12-31')
    await r.evaluate(()=>openRentalWizard())
    await r.waitForSelector('.dmy:has([data-w=start])')
    await r.locator('.dmy:has([data-w=start]) .dmy-d').fill('01/03/2028')
    await r.waitForFunction(()=>document.querySelector('[data-w=end]').value==='2029-02-28')
    await shot(r,'02-assistant')

    // Agence foncière : rien du locatif, rubriques en sous-menus et registres en onglets.
    const l=await open('#demoLand')
    await l.waitForSelector('.ls-tabs')
    assert.equal(await l.locator('#side [data-route=dues],#side [data-route=leases],#side [data-route=dashboard],[data-menu-domain]').count(),0)
    assert.deepEqual(await l.evaluate(()=>[state.service,state.leases.length,state.payments.length,state.tickets.length,state.lots.length>0]),['land',0,0,0,true])
    for(const path of ['leases','payments','tickets','quotes','cashboxes'])assert.equal(await status(l,path),403,path)
    assert.equal(await status(l,'rentals','POST',{}),403)
    assert.equal(await status(l,'payments/months','POST',{}),403)
    await l.evaluate(()=>{location.hash='payments'})
    await l.waitForFunction(()=>location.hash==='#foncier'&&page==='foncier')
    await shot(l,'03-foncier')
    for(const tab of ['alertes','ventes','activites']){
      await l.click('[data-home-tab='+tab+']')
      assert.equal(await l.locator('[data-pane]:visible').count(),1)
      assert.ok((await l.locator('[data-pane='+tab+']').innerText()).length>30,tab)
      await shot(l,'04-'+tab)
    }
    const group=name=>l.locator('#side [data-sub][data-nav-section="'+name+'"]')
    await group('Dossiers fonciers').locator('summary').click()
    await group('Dossiers fonciers').locator('[data-land-sheet=dossiers]').click()
    await l.waitForSelector('.tb-tabs [data-sheet=dossiers][aria-selected=true]')
    assert.equal(await l.innerText('#heading h1'),'Dossiers fonciers')
    // Les onglets sont exactement les registres de la rubrique, dans l’ordre du schéma.
    const shown=await l.locator('.tb-tabs [data-sheet]').evaluateAll(a=>a.map(b=>b.dataset.sheet)),inGroup=await l.evaluate(()=>Object.values(landSheets.sheets).filter(s=>s.group==='dossiers').map(s=>s.key))
    assert.deepEqual(shown,inGroup)
    for(const k of ['dossiers','oppositions','courriers'])assert.ok(shown.includes(k),k)
    assert.ok(!shown.includes('vehicules')&&!shown.includes('parcelles'))
    assert.equal(await l.locator('#side [data-sub][open]').count(),1)
    await shot(l,'05-dossiers')
    await group('Équipes & matériel').locator('summary').click()
    assert.equal(await l.locator('#side [data-sub][open]').count(),1)
    await group('Équipes & matériel').locator('[data-land-sheet=vehicules]').click()
    await l.waitForSelector('.tb-tabs [data-sheet=vehicules][aria-selected=true]')
    assert.equal(await l.locator('#side [data-land-sheet][aria-current]').getAttribute('data-land-sheet'),'vehicules')

    const m=await open('#demoLand',390)
    await m.evaluate(()=>landGrid.open('missions'))
    await m.waitForSelector('.tb-theme select')
    await fits(m);await shot(m,'06-mobile')
    await m.selectOption('.tb-theme select','finances')
    await m.waitForSelector('.tb-tabs [data-sheet=factures][aria-selected=true]')
    await m.click('[data-act=new]')
    await m.waitForSelector('.tb-form .dmy')
    await fits(m);await shot(m,'07-mobile-date')
    assert.deepEqual(errors,[])
    console.log('Domaines séparés, dates, bail d’un an et menus fonciers vérifiés.')
  }finally{
    await browser?.close()
    http.close()
    app.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
