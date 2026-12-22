// Avec Playwright installé et Chromium disponible : node scripts/test-update-browser.cjs
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')

async function main(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:require("node:path").resolve(__dirname, ".."),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},
    stdio:['ignore','pipe','inherit']
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}})
    page.setDefaultTimeout(10000)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.addInitScript(()=>{window.Capacitor={Plugins:{LogisUpdate:{version:async()=>({version:'3.0.0'}), install:async (d)=>{window.requested=d}}}}})
    await page.route('**/api/updates/check*',route=>route.fulfill({json:{ok:true,currentVersion:'3.1.0',latestVersion:'3.1.0',updateAvailable:false,assets:{androidApk:{name:'logis-pro-africa-release.apk',sha256:'f'.repeat(64)}}}}))
    await page.goto(url)
    await demoLogin(page)
    const banner = page.locator('#updateBanner')
    await banner.waitFor()
    assert.equal(await banner.locator('button').innerText(), 'Mettre à jour')
    assert.equal(await banner.locator('button,a').count(), 1)
    assert.doesNotMatch(await banner.innerText(), /serveur|GitHub|SHA-|install|version|v3|contrôle/i)
    assert.equal(await page.evaluate(()=>['updates','enterprise-setup','backup','sync-cloud'].some(allows)), false)
    await page.evaluate(()=>location.hash='updates')
    await page.waitForFunction(()=>page==='dashboard')
    assert.equal(await page.locator('#checkUpdatesNowBtn,#updaterConfigForm,#side [onclick*="updates"]').count(), 0)
    await page.setViewportSize({width:320,height:640})
    assert.ok(await banner.evaluate(node=>node.scrollWidth<=node.clientWidth && node.getBoundingClientRect().right<=innerWidth))
    await banner.locator('button').click()
    await page.waitForFunction(()=>window.requested)
    assert.deepEqual(await page.evaluate(()=>window.requested),{version:'3.1.0',sha256:'f'.repeat(64)})
    await page.evaluate(()=>openEnterpriseSetupWizard(6))
    await page.waitForSelector('#wizFinishBtn')
    const wizard = page.locator('#enterpriseWizardRoot')
    assert.match(await wizard.innerText(), /Vos informations/)
    assert.doesNotMatch(await wizard.innerText(), /sauvegarde|licence|serveur/i)
    assert.equal(await wizard.locator('[name="bkp_auto"]').count(),0)
    await wizard.locator('[aria-label="Modifier · Adresse"]').click()
    await page.waitForSelector('#wizNextBtn')
    await page.close()
    const ios=await browser.newPage({serviceWorkers:'block',viewport:{width:375,height:812}})
    ios.setDefaultTimeout(10000)
    ios.on('pageerror',err=>errors.push(err.message))
    await ios.addInitScript(()=>{
      window.LOGIS_MOBILE_VERSION='3.0.0'
      window.Capacitor={getPlatform:()=>'ios',Plugins:{CapacitorHttp:{
        get:async()=>({status:200,data:{results:[{bundleId:'com.logisproafrica.app',trackId:12345,version:'3.1.0'}]}})
      }}}
    })
    await ios.goto(url)
    await demoLogin(ios)
    await ios.waitForSelector('#updateBanner a[href="https://apps.apple.com/app/id12345"]')
    assert.equal(await ios.locator('#updateBanner a').innerText(), 'Mettre à jour')
    await ios.close()
    const windows=await browser.newPage({serviceWorkers:'block',userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
    windows.setDefaultTimeout(10000)
    windows.on('pageerror',err=>errors.push(err.message))
    let available = true
    await windows.route('**/api/updates/check*',route=>route.fulfill({json:{
      ok:true,updateAvailable:available,latestVersion:'3.1.0',
      assets:{windowsSetup:{name:'LogisProAfrica_Setup.exe',sha256:'a'.repeat(64)}}
    }}))
    await windows.goto(url)
    await demoLogin(windows)
    await windows.waitForSelector('#updateBanner a[download]')
    assert.equal(await windows.locator('#updateBanner a').getAttribute('href'), '/api/downloads/package?os=Windows&arch=64')
    available = false
    await windows.evaluate(()=>window.silentCheckUpdates())
    assert.equal(await windows.locator('#updateBanner').count(), 0)
    await windows.close()
    const admin=await browser.newPage({serviceWorkers:'block',viewport:{width:1280,height:800}})
    admin.setDefaultTimeout(10000)
    admin.on('pageerror',err=>errors.push(err.message))
    await admin.route('**/api/updates/check*',route=>route.fulfill({json:{ok:true,updateAvailable:false}}))
    await admin.goto(url+'/#updates')
    await admin.click('#demoButton')
    await admin.waitForSelector('#updaterConfigForm')
    await admin.evaluate(()=>openEnterpriseSetupWizard(6))
    await admin.waitForSelector('#enterpriseWizardRoot [name="bkp_auto"]')
    assert.deepEqual(errors,[])
    console.log('Bannière, droits, assistant et parcours simulés Android, iOS et Windows validés.')
  } finally {await browser?.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
