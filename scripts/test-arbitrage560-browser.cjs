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
    const office='A 400000 550000; B 400020 550000; C 400020 550025; D 400000 550025'
    await p.evaluate(async points=>{
      state.developments=[{id:907,name:'Lotissement de test',planVersion:'V2',area:1000}]
      state.lots=[{id:909,number:'004',developmentId:907,status:'Disponible',area:500}]
      state.caseFiles=[{caseType:'lotSurvey',id:902,linkedId:909,stage:'approved',
        details:{plan:'V2',crs:'UTM 30N',points}}]
      await openSurvey(state.developments[0])
    },office)
    const card=p.locator('.survey-panel')
    await card.locator('[data-metric] summary').click()
    await card.locator('[data-crs]').selectOption('EPSG:32630')
    const mobile=office.replaceAll('400000','400001').replaceAll('400020','400021')
    await card.locator('[data-coordinates]').fill(mobile)
    await card.locator('[data-cmd=metric]').click()
    const section=card.locator('[data-arbitration]')
    await section.locator('select').selectOption('902')
    await section.locator('button').click()
    const form=p.locator('.case-form')
    for(const [key,value] of Object.entries({mobile,office,linkedId:'909',officeId:'902'})){
      assert.equal(await form.locator('[name='+key+']').inputValue(),value)
    }
    assert.deepEqual(errors,[])
    console.log('GEO057 · le choix manuel du lot rattache les deux tracés à la même fiche sur mobile.')
  }finally{if(browser)await browser.close();server.kill()}
})()
