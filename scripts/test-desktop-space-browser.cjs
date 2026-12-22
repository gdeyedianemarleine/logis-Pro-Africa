// CHROMIUM_PATH=/usr/bin/chromium node scripts/test-desktop-space-browser.cjs
// Lanceur et base éphémère réels. Toutes les ouvertures du site partagé sont interceptées.
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {mkdtemp,readFile,rm}=require('node:fs/promises')
const {tmpdir}=require('node:os')
const {join,resolve}=require('node:path')
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')

async function run(){
 const data=await mkdtemp(join(tmpdir(),'logis-spaces-'))
 const cwd=resolve(__dirname,'..')
 const {execFileSync}=require('node:child_process')
 const direct=execFileSync(process.execPath,['desktop/launcher.mjs','--agency-online','--headless','--data-dir',data],{cwd,encoding:'utf8'})
 assert.match(direct,/https:\/\/gestlocatif\.vercel\.app\//)
 assert.deepEqual(await require('node:fs/promises').readdir(data),[])
 const installer=await readFile(join(cwd,'packaging/windows/setup.iss'),'utf8')
 assert.equal(installer.split('Parameters: "--agency-online"').length,3)
 const proc=spawn(process.execPath,['desktop/launcher.mjs','--headless','--port','0','--data-dir',data],{
   cwd,env:{...process.env,NODE_ENV:'test'},stdio:['ignore','pipe','inherit']
 })
 const stopped=once(proc,'close')
 let browser
 try{
   let local
   for await(const chunk of proc.stdout.iterator({destroyOnReturn:false})){
     local=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
     if(local)break
   }
   proc.stdout.resume()
   assert.ok(local)
   const web='https://gestlocatif.vercel.app/'
   browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
   const context=await browser.newContext({serviceWorkers:'block'})
   const requests=[],errors=[]
   await context.route('**/*',route=>{
     const req=route.request()
     if(req.url().startsWith(local+'/'))return route.continue()
     if(req.url()!==web)return route.abort()
     requests.push({method:req.method(),origin:req.headers().origin,referer:req.headers().referer,post:req.postData()})
     return route.fulfill({contentType:'text/html',body:'<h1>Service fictif</h1>'})
   })
   const page=await context.newPage()
   page.setDefaultTimeout(7000)
   page.on('pageerror',error=>errors.push(error.message))
   const site='[data-shared-site]'
   async function checkOpen(scope){
     const [popup]=await Promise.all([context.waitForEvent('page'),scope.locator(site).click()])
     await popup.waitForLoadState()
     assert.equal(popup.url(),web)
     assert.equal(await popup.evaluate(()=>window.opener===null),true)
     assert.deepEqual(requests.at(-1),{method:'GET',origin:undefined,referer:undefined,post:null})
     assert.equal(await page.evaluate(()=>localStorage.getItem('logis_api_base')),null)
     await popup.close()
   }
   await page.goto(local+'/#private')
   await page.locator('#signIn').waitFor()
   await page.fill('#login-login','fictif')
   await page.click('[data-space=shared]')
   assert.equal(await page.isVisible('#signIn'),false)
   assert.equal(await page.inputValue('#login-login'),'')
   for(const width of [360,880,1200]){
     await page.setViewportSize({width,height:780})
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Débordement à '+width+' px')
   }
   await page.reload()
   await page.locator(site).waitFor()
   assert.equal(requests.length,0)
   const [download]=await Promise.all([page.waitForEvent('download'),page.click('[data-shared-shortcut]')])
   assert.match(download.suggestedFilename(),/\.url$/i)
   assert.equal(await readFile(await download.path(),'utf8'),'[InternetShortcut]\r\nURL='+web+'\r\n')
   await checkOpen(page)
   await page.click('[data-space=local]')
   await page.reload()
   await demoLogin(page)
   await page.waitForSelector('.dash-qa-primary')
   await page.click('[data-desktop-space]')
   await checkOpen(page.locator('#dialog'))
   await page.click('#dismiss')
   await page.evaluate(()=>go('contacts'))
   await page.waitForSelector('[data-desktop-space]')
   assert.equal(await page.locator('[data-desktop-space]').count(),1)
   await page.click('button.profile')
   await page.locator('#dialog '+site).waitFor()
   assert.equal(await page.evaluate(async()=>Boolean((await api('auth/me')).user)),true)
   assert.equal(requests.length,2)
   assert.deepEqual(errors,[])
   // Une page web ordinaire, même sur la boucle locale, ne doit proposer aucun changement.
   const clean=await browser.newPage({serviceWorkers:'block'})
   await clean.route(local+'/api/health',route=>route.fulfill({json:{status:'healthy'}}))
   await clean.goto(local)
   await clean.waitForSelector('#signIn')
   assert.equal(await clean.locator('[data-space]').count(),0)
   console.log('Bureau · choix mémorisé, raccourci Windows, isolation des sessions et retour local vérifiés.')
 }finally{
   await browser?.close()
   if(proc.exitCode===null)proc.kill()
   await stopped
   await rm(data,{recursive:true,force:true})
 }
}
run().catch(err=>{console.error(err);process.exitCode=1})
