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
    const post=async(p,path,body)=>{
      const r=await p.request.post(url+'/api/'+path,{data:body})
      assert.ok(r.ok(),path+' · '+r.status())
      return r.json()
    }
    const board=await browser.newPage({serviceWorkers:'block'})
    await post(board,'auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})

    await page.close()
    for(const role of ['agent','foncier','viewer','comptable','caisse','juriste','inspecteur','manager']){
      const login='essai.'+role,password='DemoRole!2026'
      const account=await browser.newPage({viewport:{width:320,height:830},serviceWorkers:'block'})
      account.on('pageerror',e=>errors.push(e.stack||e.message))
      account.setDefaultTimeout(10000)
      if(role==='manager'){
        await account.goto(url+'/#dashboard')
        await demoLogin(account)
      }else{
        const {code}=await post(board,'admin/users',{name:'Compte de recette',role,agencyId:1,login,password})
        await post(account,'auth/login',{login,password,code})
        await post(account,'auth/change-password',{currentPassword:password,newPassword:'AutreGeomatique!2026'})
        await account.goto(url+'/#dashboard')
        await account.waitForSelector('#obCodeInput')

        if(await account.locator('#obDemoSkipBtn').count())await account.click('#obDemoSkipBtn')
        else {
          const ws=(await (await board.request.get(url+'/api/admin/workstations')).json()).workstations.find(w=>w.userLogin===login||w.login===login)
          assert.ok(ws)
          const generated=await post(board,'admin/workstations/'+ws.id+'/generate-code',{})
          await account.fill('#obCodeInput',generated.activationCode)
          await account.click('.ob-code-row button')
        }
      }
      await account.click('[data-activities] [data-all]')
      const wide=account.locator('.act-wide input')
      if(await wide.count())await wide.check()
      const result=await account.evaluate(()=>({
        role:sessionUser.role,ids:Array.from(document.querySelectorAll('[data-ex]'),b=>b.dataset.ex),
        hasCases:!!state.caseFiles,width:document.querySelector('#dialog').scrollWidth-document.querySelector('#dialog').clientWidth
      }))
      assert.equal(result.role,role)
      assert.equal(result.hasCases,role==='manager')
      assert.ok(result.ids.length>0 && result.width<=2,role+' '+result.width)
      assert.equal(result.ids.includes('EX001'),role==='manager')
      if(role==='foncier'){
        assert.ok(result.ids.includes('EX161'))
        assert.equal(await account.locator('[data-geo-activity=GEO060]').count(),0)
        await account.fill('.act-browser input','ex 161')
        await account.click('[data-ex=EX161]')
        await account.waitForSelector('.case-form button[value=draft]')
        assert.equal(await account.locator('.case-form button[value=review]').count(),0)
        await account.keyboard.press('Escape')
        await account.fill('[data-activities] form input','geo 21')
        await account.click('[data-activities] form button')
        await account.check('.act-wide input')
        await account.click('[data-geo-activity=GEO021]')
        await account.waitForSelector('.geo560 [data-lot]')
      }
      if(role==='manager'){
        const open=async()=>{
          await account.fill('.act-browser input','EX001')
          await account.click('[data-ex=EX001]')
        }
        await open()
        await account.selectOption('.case-form [name=linkedId]',{index:1})
        await account.fill('.case-form [name=evidence]','Essai fiche EX001')
        const saved=account.waitForResponse(r=>r.url().endsWith('/api/caseFiles')&&r.request().method()==='POST')
        await account.click('.case-form button[value=draft]')
        assert.equal((await (await saved).json()).originEx,'EX001')
        await account.waitForFunction(()=>state.caseFiles.some(r=>r.originEx==='EX001'))
        await account.click('[data-activities] [data-all]')
        await open()
        await account.getByText('Dossiers associés (1)').click()
        await account.click('[data-case]')
        assert.equal(await account.inputValue('.case-form [name=evidence]'),'Essai fiche EX001')
      }
      assert.deepEqual(errors,[])
      console.log(role,result.ids.length)
      await account.close()
    }
  }finally{await browser?.close();server.kill()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
