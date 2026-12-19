// Prospection locale sur mobile · essais en mémoire
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')
;(async()=>{
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const p=await browser.newPage({viewport:{width:390,height:844},permissions:[],geolocation:{longitude:-4,latitude:5,accuracy:6}})
    p.setDefaultTimeout(6000)
    const errors=[],dialogs=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('dialog',d=>{
      dialogs.push(d.message())
      return d.message().includes('hors de la zone')?d.dismiss():d.accept()
    })
    await p.goto(url)
    await p.click('#demoAgency')
    await p.waitForSelector('.dash-qa-primary')
    const open=()=>p.evaluate(()=>openSurvey(state.developments[0]||{id:9,name:'Terrain test',area:500}))
    await open()
    const ui=p.locator('.survey-panel')
    const cmd=async name=>{
      await ui.locator('[data-cmd='+name+']').click()
      await ui.locator('fieldset:enabled').waitFor()
    }
    const upload=async(name,text)=>{
      await ui.locator('[data-file]').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(text)})
      await ui.locator('fieldset:enabled').waitFor()
    }
    await cmd('gps')
    const points=[[-4,5],[-3.999,5],[-3.999,5.001],[-4,5.001],[-4,5]]
    await upload('plan.geojson',JSON.stringify({type:'Polygon',coordinates:[points]}))
    // GEO030 · le navigateur refuse le GPS, option manuelle conservée
    await ui.locator('[data-manual]').fill('15 12')
    await cmd('point')
    assert.match(await ui.locator('[data-found]').textContent(),/Position déclarée/)
    await ui.locator('[data-selected]').selectOption('0-1')
    await cmd('zoom')
    await ui.locator('[data-target]').selectOption('base')
    for(const [provider,d] of [['A',0],['B',0.001]]){
      await ui.locator('[data-provider]').fill(provider)
      await ui.locator('[data-licence]').fill('test privé '+provider)
      await upload('fond.geojson',JSON.stringify({type:'LineString',coordinates:[[-4,5],[-3.999,5+d]]}))
    }
    await ui.locator('[data-layer]').getByText(/test privé B/).waitFor()
    const vertex=()=>ui.locator('[data-map] [data-marker="0-1"]').first().getAttribute('cx')
    const before=await vertex()
    await cmd('swap')
    assert.equal(await vertex(),before)
    assert.equal(await ui.locator('[data-selected]').inputValue(),'0-1')
    assert.match(await ui.locator('[data-layer]').textContent(),/Fournisseur · A.*test privé A.*Import · [0-9]{4}/)
    await ui.locator('summary').filter({hasText:'Contrôle topographique'}).click()
    await ui.locator('[data-tie]').fill('1 2 4 6')
    await ui.locator('[data-check]').fill('5 6 5 8')
    await cmd('inspect')
    const report=await ui.locator('[data-inspection]').textContent()
    assert.match(report,/Appui 1 · 1 2 4 6 · résidu 5 m/)
    assert.match(report,/Contrôle indépendant 1 · 5 6 5 8 · résidu 2 m/)
    await p.click('#dismiss')
    const sample=await p.evaluate(()=>{
      state.service='both'
      state.developments=[{id:11,name:'Lagune 1',planVersion:'A'},{id:12,name:'Lagune 2',planVersion:'A'}]
      state.lots=[1,2].map(id=>({id,number:'00'+id,developmentId:10+id,status:'Réservé',area:500}))
      state.caseFiles=state.lots.map(lot=>({id:lot.id,linkedId:lot.id,caseType:'lotSurvey',stage:'draft',details:{
        plan:'A',crs:'UTM 30N',points:'A 410000 550000; B 410020 550000; C 410020 550025; D 410000 550025',
        source:'Capture mobile',accuracy:2
      }}))
      render()
      return {agency:[],contacts:[],developments:state.developments,lots:state.lots,caseFiles:state.caseFiles}
    })
    await p.selectOption('[data-program]','11')
    await p.click('[data-parcel-view] summary')
    await p.click('[data-parcel-action=compare]')
    await p.getByText(/1 chevauchement/).waitFor()
    await p.getByText(/Lagune 2 · lot 002/).waitFor()
    await p.route('**/api/state?photos=0',route=>route.fulfill({json:sample}))
    const download=p.waitForEvent('download')
    await p.click('[data-parcel-action=trip]')
    const trip=JSON.parse(require('node:fs').readFileSync(await (await download).path(),'utf8'))
    assert.equal(trip.lots.length,1)
    assert.equal(trip.lots[0].numero,'001')
    assert.equal(trip.emprise.west,410000)
    assert.ok(Number.isFinite(Date.parse(trip.synchronisation)))
    sample.caseFiles=[]
    await p.click('[data-parcel-action=trip]')
    await p.getByText(/droits ont changé/).waitFor()
    assert.deepEqual(errors,[])
    console.log('GEO027 GEO028 GEO029 GEO030 GEO033 GEO040 · refus GPS, légende, comparaison et contrôles indépendants validés.')
  }finally{if(browser)await browser.close();server.kill()}
})()
