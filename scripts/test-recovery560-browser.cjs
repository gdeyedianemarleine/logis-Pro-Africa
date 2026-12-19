// GEO060 · GPS simulé et campagnes isolées dans un profil Chromium éphémère.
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
    assert.match(await ui.locator('[data-gps]').innerText(),/précision · 6 m/)
    const points=[[-4,5],[-3.999,5],[-3.999,5.001],[-4,5.001],[-4,5]]
    const geo=ring=>JSON.stringify({type:'Feature',properties:{name:'Détenteur privé'},geometry:{type:'Polygon',coordinates:[ring]}})
    await upload('contour.geojson',geo(points.slice(1)))
    assert.match(await ui.locator('[role=alert]').innerText(),/non fermé/)
    await upload('inverse.geojson',geo(points.map(([x,y])=>[y,x])))
    assert.ok(dialogs.some(d=>d.includes('hors de la zone')))
    await upload('contour.geojson',geo(points))
    await ui.locator('[data-selected]').selectOption('0-1')
    await ui.locator('[data-photo]').setInputFiles(require('node:path').resolve(__dirname,'../public/icon192.png'))
    await ui.locator('[data-position] img').waitFor()
    await ui.locator('[data-recovery] summary').click()
    await cmd('checkpoint')
    await ui.locator('[data-recovery-status]').getByText('Copie enregistrée et contrôlée.').waitFor()
    await cmd('removePhoto')
    assert.equal(await ui.locator('[data-position] img').count(),0)
    await p.click('#dismiss')
    await p.context().setOffline(true)
    await open()
    await ui.locator('[data-recovery] summary').click()
    await cmd('recover')
    await ui.locator('[data-recovery-status]').getByText(/1 clichés liés/).waitFor()
    await ui.locator('[data-selected]').selectOption('0-1')
    await ui.locator('[data-position] img').waitFor()
    assert.ok(await ui.evaluate(node=>node.scrollWidth<=node.clientWidth+1))
    await cmd('recover')
    await ui.locator('[data-recovery-status]').getByText(/0 clichés liés/).waitFor()
    assert.deepEqual(errors,[])
    console.log('GEO060 · carte, photographie, réouverture, reprise hors ligne et retour arrière réussis.')
  } finally {
    await browser?.close()
    server.kill()
  }
})()
