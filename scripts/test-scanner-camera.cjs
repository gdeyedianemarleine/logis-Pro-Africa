// Caméra synthétique Chromium, aucune photo ni connexion externe.
const {chromium}=require('playwright')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')

async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:[
    '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'
  ]})
  try{
    const page=await browser.newPage({viewport:{width:390,height:780}})
    page.setDefaultTimeout(6000)
    const origin='https://scanner.invalid'
    const token='a'.repeat(64)
    await page.route('**/*',route=>{
      const {origin:host,pathname}=new URL(route.request().url())
      if(host!==origin)return route.abort()
      if(pathname==='/api/scanner/pair/'+token)
        return route.fulfill({json:{category:'document',status:'waiting',expiresAt:Date.now()+300000}})
      if(!/^\/(ocr\/)?[\w.-]+\.(html|js|svg)$/.test(pathname))return route.abort()
      return route.fulfill({path:resolve(__dirname,'../public',pathname.slice(1))})
    })
    await page.goto(origin+'/scanner.html#token='+token)
    await page.locator('#scanCard').waitFor()
    assert.equal(page.url(),origin+'/scanner.html')
    async function open(){
      await page.click('#liveCamBtn')
      await page.waitForFunction(()=>document.querySelector('#video').videoWidth>0)
      await page.evaluate(()=>{window.track=document.querySelector('#video').srcObject.getVideoTracks()[0]})
    }
    await open()
    await page.click('#snapLiveBtn')
    await page.locator('#previewImg').waitFor()
    assert.equal(await page.evaluate(()=>track.readyState),'ended')
    assert.equal(await page.locator('#sendBtn').isEnabled(),true)
    const previous=await page.getAttribute('#previewImg','src')
    await open()
    await page.evaluate(()=>{
      track.stop()
      track.dispatchEvent(new Event('ended'))
    })
    assert.match(await page.textContent('#sendMsg'),/interrompue/)
    assert.ok(await page.getAttribute('#previewImg','src')===previous)
    assert.equal(await page.locator('#sendBtn').isEnabled(),true)
    await open()
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.click('#nativeCamBtn')])
    assert.equal(await page.evaluate(()=>track.readyState),'ended')
    await chooser.setFiles([])
    assert.ok(await page.getAttribute('#previewImg','src')===previous)
    // Une autorisation tardive ne doit jamais redémarrer la caméra après le changement de face.
    await page.evaluate(async()=>{
      const media=navigator.mediaDevices
      const stream=await media.getUserMedia({video:true})
      window.track=stream.getVideoTracks()[0]
      media.getUserMedia=()=>new Promise(resolve=>{window.resume=()=>resolve(stream)})
      const opening=document.getElementById('liveCamBtn').onclick()
      document.getElementById('backSide').click()
      resume()
      await opening
    })
    assert.equal(await page.evaluate(()=>track.readyState),'ended')
    assert.equal(await page.locator('#video').isHidden(),true)
    console.log('Caméra synthétique · capture, interruption, appareil externe et autorisation tardive OK')
  }finally{await browser.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1})
