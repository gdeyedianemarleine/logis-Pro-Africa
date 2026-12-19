// Vérifie les événements de premier plan avec une horloge simulée, sans réseau externe.
const {chromium}=require('playwright')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')

async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  try {
    for(const os of ['Windows','Android']){
      const page=await browser.newPage({serviceWorkers:'block',userAgent:os==='Windows'?'Windows NT 10.0':'Android'})
      await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main id="workspace"><form><input id="draft"></form></main>'}))
      await page.goto('http://127.0.0.1/')
      await page.clock.install()
      await page.evaluate(os=>{
        window.sessionUser={id:9}
        window.el=id=>document.getElementById(id)
        window.isAdmin=()=>true
        window.toast=()=>{}
        window.installCount=window.checkCount=window.configCount=0
        window.enabled=true
        window.release=false
        window.hidden=false
        Object.defineProperty(document,'hidden',{get:()=>hidden})
        if(os==='Android')window.Capacitor={Plugins:{LogisUpdate:{
          version:async()=>({version:'3.0.0'}),install:async()=>installCount++
        }}}
        window.api=async path=>{
          if(path==='updates/config'){
            configCount++
            return {desktopInstall:true,enabled,autoCheck:true,notifyUsers:true,checkIntervalHours:6}
          }
          if(path==='updates/install'){installCount++;return {}}
          if(path!=='updates/check?os='+os)throw Error('Plateforme incorrecte')
          checkCount++
          return {ok:true,updateAvailable:release,latestVersion:release?'3.2.0':'3.0.0',assets:{
            windowsSetup:{sha256:'a'.repeat(64)},androidApk:{sha256:'b'.repeat(64),name:'logis-pro-africa-release.apk'}
          }}
        }
      },os)
      await page.addScriptTag({path:resolve(__dirname,'../public/logis-updater.js')})
      await page.evaluate(()=>silentCheckUpdates())
      await page.fill('#draft','Loyer en cours de saisie')
      const count=()=>page.evaluate(()=>checkCount)
      assert.equal(await count(),1)
      await page.evaluate(()=>{hidden=true;release=true})
      await page.clock.fastForward(151000)
      assert.equal(await count(),1)
      await page.evaluate(()=>{
        hidden=false
        document.dispatchEvent(new Event('visibilitychange'))
        document.dispatchEvent(new Event('resume'))
        for(let i=0;i<10;i++)window.dispatchEvent(new Event('focus'))
      })
      assert.equal(await count(),2)
      assert.equal(await page.locator('#updateBanner').count(),1)
      assert.equal(await page.inputValue('#draft'),'Loyer en cours de saisie')
      assert.equal(await page.evaluate(()=>document.activeElement.id),'draft')
      assert.equal(await page.evaluate(()=>installCount),0)
      await page.evaluate(()=>{
        dispatchEvent(new Event('offline'))
        dispatchEvent(new Event('online'))
        dispatchEvent(new Event('online'))
        dispatchEvent(new Event('pageshow'))
      })
      assert.equal(await count(),3)
      await page.clock.fastForward(151000)
      assert.equal(await count(),4)
      assert.equal(await page.evaluate(()=>installCount),0)
      await page.evaluate(()=>{enabled=false})
      await page.clock.fastForward(151000)
      assert.equal(await count(),4)
      assert.equal(await page.locator('#updateBanner').count(),0)
      assert.equal(await page.inputValue('#draft'),'Loyer en cours de saisie')
      await page.close()
      console.log(os+' · reprise, reconnexion, cadence, consentement et saisie préservée')
    }
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
