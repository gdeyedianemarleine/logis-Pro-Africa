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
    await page.setViewportSize({width:320,height:800})
    const ui=page.locator('.geo560')
    await page.evaluate(()=>showRecord('lots',3))
    await page.click('[data-action=registryMap]')
    await ui.locator('[data-tab=map][aria-pressed=true]').waitFor()
    assert.equal(await ui.locator('[data-geo-link=survey]').count(),1)
    const paths=require('../docs/geo560-preuves.json')
    for(const [code,item] of Object.entries(paths)){
      const tab=item.module==='register'?(code==='GEO060'?'backup':code==='GEO057'?'map':'decision'):item.module
      assert.equal(await page.evaluate(c=>geo560Tab(c),code),tab,code)
      if(tab==='backup')continue
      await page.evaluate(c=>openGeo560(null,{code:c,lotId:['GEO058','GEO059'].includes(c)?null:3}),code)
      assert.ok((await ui.locator('.geo-destination').innerText()).includes(code),code)
      if(['GEO058','GEO059'].includes(code))assert.equal(await ui.locator('.geo-metrics>div').count(),6)
      else assert.equal(await ui.locator('[data-tab][aria-pressed=true]').getAttribute('data-tab'),tab,code)
      assert.ok(await ui.evaluate(n=>n.scrollWidth<=n.clientWidth+2),code+' à 320 px')
      if(code==='GEO017')assert.ok(await ui.locator('[data-check=request]').isVisible())
      if(code==='GEO006')assert.ok(await ui.locator('[data-ref=parcel]').isVisible())
      if(code==='GEO053')assert.equal(await ui.locator('select[name=action]').inputValue(),'snapshot')
      assert.deepEqual(errors,[])
    }
    for(const code of ['EX164','EX189','EX200']){
      await page.evaluate(()=>openGeo560(null,{code:'GEO011',lotId:3}))
      await ui.locator('[data-geo-link='+code+']').click()
      const expected=code==='EX164'?3:await page.evaluate(()=>state.lots.find(l=>l.id===3).developmentId)
      assert.equal(await page.inputValue('.case-form [name=linkedId]'),String(expected))
      assert.ok((await page.innerText('.case-form')).includes(code))
    }
    assert.deepEqual(await page.evaluate(()=>{
      const original=sessionUser
      try{
        return [['manager',['readOnly']],['manager',['backup']],['foncier',[]],['foncier',['scanner']],['agent',[]]].map(([role,restrictions])=>{
          sessionUser={...original,role,restrictions}
          return [canOpenGeo560(),canOpenGeo560('GEO021'),canOpenGeo560('GEO041'),canOpenGeo560('GEO060')]
        })
      }finally{sessionUser=original}
    }),[[true,true,true,false],[false,false,false,false],[true,true,false,false],[false,false,false,false],[false,false,false,false]])
    assert.deepEqual(errors,[])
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
    const login='test.geo217',password='DemoGeomatique!2026'
    const {code}=await post(board,'admin/users',{name:'Technicien de test',role:'foncier',agencyId:1,login,password})
    await post(technician,'auth/login',{login,password,code})
    await post(technician,'auth/change-password',{currentPassword:password,newPassword:'AutreGeomatique!2026'})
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
    assert.deepEqual(await technician.locator('.geo-tabs [data-tab]').evaluateAll(bs=>bs.map(b=>b.dataset.tab)),['map','topo'])
    await technician.click('[data-geo-link=survey]')
    const survey=technician.locator('.survey-panel')
    await survey.locator('[data-metric] summary').click()
    await survey.locator('[data-coordinates]').fill('A 0 0;B 20 0;C 20 25;D 0 25')
    await survey.locator('[data-crs]').selectOption('LOCAL M')
    await survey.locator('[data-cmd=metric]').click()
    await survey.locator('[data-cmd=visa]').click()
    const form=technician.locator('.case-form')
    assert.match(await form.innerText(),/EX217/)
    assert.equal(await form.locator('[name=points]').inputValue(),'A 0 0; B 20 0; C 20 25; D 0 25')
    assert.equal(await form.locator('[name=visa]').inputValue(),'')
    assert.equal(await form.locator('button[type=submit]').count(),1)
    assert.equal(await form.locator('button[type=submit]').innerText(),'Transmettre au responsable')
    assert.deepEqual(errors,[])
    console.log('EX217 · ouverture du brouillon foncier depuis Carte et GPS, sans visa.')
    console.log('GEO001–059 à 320 px, orientation GEO060, accès, liens des lots et EX164/189/200 vérifiés.')
  }finally{await browser?.close();server.kill()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
