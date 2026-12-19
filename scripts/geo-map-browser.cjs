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
    const p=await browser.newPage({viewport:{width:390,height:844},permissions:['geolocation'],geolocation:{longitude:-4,latitude:5,accuracy:6}})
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
    await ui.locator('[data-prospect] summary').click()
    await ui.locator('[data-manual]').fill('10 12')
    await cmd('point')
    assert.match(await ui.locator('[data-found]').innerText(),/1 candidat/)
    await ui.locator('[data-mode]').selectOption('gate')
    await cmd('point')
    assert.match(await ui.locator('[data-gate]').innerText(),/Portail déclaré.*distance directe.*azimut/)
    await ui.locator('[data-mode]').selectOption('find')
    await cmd('fix')
    const download=p.waitForEvent('download')
    await cmd('tour')
    const tour=JSON.parse(require('node:fs').readFileSync(await (await download).path(),'utf8'))
    assert.deepEqual(tour.lots[0].accesMetres,[10,12])
    assert.deepEqual(tour.lots[0].contour,points)
    assert.ok(tour.source.startsWith('GPS'))
    await ui.locator('summary').filter({hasText:'Contrôle topographique'}).click()
    await ui.locator('[data-method]').selectOption('GNSS professionnel')
    await cmd('method')
    assert.match(await ui.locator('[role=alert]').innerText(),/GNSS/)
    await ui.locator('[data-evidence]').fill('PV-1')
    await cmd('method')
    assert.match(await ui.locator('[data-gate]').innerText(),/PV-1/)
    await ui.locator('[data-traverse]').fill('5 7; -2 -3')
    await ui.locator('[data-roads]').fill('250 0;260 0;260 5;250 5')
    await cmd('inspect')
    assert.match(await ui.locator('[data-inspection]').innerText(),/Desserte à vérifier/)
    assert.match(await ui.locator('[data-inspection]').innerText(),/fermeture · 5 m/)
    assert.ok(await ui.evaluate(node=>node.scrollWidth<=node.clientWidth+1))
    assert.deepEqual(errors,[])
    console.log('Prospection, portail, export local et contrôles topographiques vérifiés sur mobile.')
  }finally{if(browser)await browser.close();server.kill()}
})()
