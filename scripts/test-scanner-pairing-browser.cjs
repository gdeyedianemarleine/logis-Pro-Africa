// Contrôle de l’interface QR, y compris les réponses arrivées après fermeture.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')
async function main(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},
    stdio:['ignore','pipe','inherit']
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const page=await browser.newPage({viewport:{width:320,height:760},serviceWorkers:'block'})
    page.setDefaultTimeout(7500)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    const starts=[]
    page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/scanner/sessions'))starts.push(r.url())})
    await page.goto(url)
    await page.waitForSelector('#demoRental')
    assert.equal(await page.locator('[data-open-terminal]').count(),0)
    assert.equal(starts.length,0)
    await demoLogin(page)
    await page.waitForSelector('.dash-qa-primary')
    assert.equal(starts.length,0)
    // Serveur réel : aucune session avant action, révocation par changement d’onglet et fermeture.
    for(const control of ['[data-m=local]','#scanCancelBtn']){
      const prior=starts.length
      await page.evaluate(()=>openIdScannerModal())
      assert.equal(starts.length,prior)
      const post=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/scanner/sessions'))
      await page.click('[data-m=mobile]')
      const response=await post
      assert.equal(response.status(),201)
      const {token}=await response.json()
      await page.waitForSelector('#pairQr svg')
      assert.match(await page.innerText('#scanModalBody'),/Espace partagé · Scanner web/)
      const cancellation=page.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().endsWith('/'+token))
      await page.click(control)
      assert.equal((await cancellation).status(),200)
      const status=await page.evaluate(async token=>{
        try{await api('scanner/sessions/'+token);return 200}catch(err){return err.status}
      },token)
      assert.equal(status,404)
      if(control!=='#scanCancelBtn')await page.click('#scanCancelBtn')
    }
    let count=0,complete=false,processing=false
    const removed=[]
    const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a5sAAAAASUVORK5CYII='
    const networks=[{label:'Wi-Fi privé',qrText:'TEST-reseau-A'},{label:'Réseau filaire',qrText:'TEST-reseau-B'}]
    await page.route('**/api/scanner/sessions**',async route=>{
      const req=route.request()
      if(req.method()==='POST'){
        const number=++count
        if(number===4)await new Promise(r=>setTimeout(r,400))
        return route.fulfill({json:{token:'test-'+number,expiresAt:Date.now()+(number===2?1500:60000),
          qrText:networks[0].qrText,localNetwork:true,localNetworks:networks}})
      }
      if(req.method()==='DELETE'){
        removed.push(req.url().split('/').pop())
        return route.fulfill({json:{ok:true}})
      }
      return route.fulfill({json:complete?{status:'received',result:{imageDataUrl:image,backImageDataUrl:image,
        extracted:{fields:{lastName:'TEST',firstName:'Awa'},source:'mobile',warnings:[]}}}:{status:processing?'processing':'waiting'}})
    })
    const open=async()=>{
      await page.evaluate(()=>openIdScannerModal({onExtracted:fields=>{window.fromPhone=fields}}))
      await page.click('[data-m=mobile]')
    }
    await open()
    await page.waitForSelector('#pairQr svg')
    assert.match(await page.innerText('#scanModalBody'),/Ce poste · Android en réseau local/)
    assert.match(await page.innerText('#scanModalBody'),/Scanner le QR du PC/)
    assert.doesNotMatch(await page.innerText('#scanModalBody'),/TEST-reseau|PIN|https?:|copier/i)
    assert.equal(await page.locator('#scanModalBody input,#scanModalBody a').count(),0)
    assert.ok(await page.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth+1))
    const qr=page.locator('#pairQr svg')
    const first=await qr.innerHTML()
    await page.selectOption('#pairNetworks','1')
    assert.notEqual(await qr.innerHTML(),first)
    await page.click('#pairRenewBtn')
    await page.waitForSelector('#pairCountdown')
    await page.waitForFunction(()=>document.querySelector('#pairPollState')?.textContent.includes('expiré'))
    assert.equal(await qr.count(),0)
    processing=true
    await page.click('#pairRenewBtn')
    await page.waitForFunction(()=>document.querySelector('#pairPollState')?.textContent.includes('Lecture en cours'))
    assert.equal(await page.inputValue('#pairNetworks'),'1')
    assert.equal(await qr.count(),0)
    // Le poste efface aussi le résultat temporaire après réception des deux faces.
    const consumed=page.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().endsWith('/test-3'))
    complete=true
    await page.waitForSelector('#scanApplyBtn')
    assert.equal(await qr.count(),0)
    assert.equal(await page.locator('#scanModalResult img').count(),2)
    await page.fill('[data-verify=firstName]','Aya')
    await page.click('#scanApplyBtn')
    const fields=await page.evaluate(()=>window.fromPhone)
    assert.equal(fields.firstName,'Aya')
    assert.equal(fields.idFrontImage,image)
    assert.equal(fields.idBackImage,image)
    assert.ok((await consumed).ok())
    assert.deepEqual(removed,['test-1','test-2','test-3'])
    complete=false
    await open()
    const deleted=page.waitForRequest(req=>req.method()==='DELETE'&&req.url().endsWith('/test-4'))
    await page.click('#scanCancelBtn')
    await deleted
    assert.equal(await page.locator('dialog[open]').count(),0)
    await page.unroute('**/api/scanner/sessions**')
    // Quand l’agence a désactivé la conservation des originaux, ne pas joindre un document vide.
    await page.evaluate(()=>openIdScannerModal({category:'document',startMobile:true,onExtracted:()=>{throw Error('Pièce vide')}}))
    await page.waitForSelector('#pairQr svg')
    await page.route('**/api/scanner/sessions/*',route=>route.request().method()==='GET'
      ?route.fulfill({json:{status:'received',result:{imageDataUrl:'',backImageDataUrl:'',extracted:{fields:{},warnings:[]}}}})
      :route.continue())
    await page.waitForFunction(()=>document.querySelector('#pairPollState')?.textContent.includes('Aucune pièce à joindre'))
    assert.equal(await page.locator('#scanApplyBtn').count(),0)
    await page.click('#scanCancelBtn')
    const android=await browser.newPage({viewport:{width:360,height:780},serviceWorkers:'block'})
    android.setDefaultTimeout(7500)
    await android.addInitScript(()=>{window.Capacitor={getPlatform:()=> 'android',isNativePlatform:()=>true}})
    await android.route('**/api/auth/me',route=>route.abort())
    await android.goto(url)
    await android.waitForSelector('.loginRetry [data-open-terminal]')
    await android.waitForFunction(()=>document.querySelector('.loginRetry')?.textContent.includes('Réessayer'))
    await android.click('.loginRetry [data-open-terminal]')
    await android.waitForURL('**/scanner.html')
    await android.waitForFunction(()=>document.getElementById('pairErr')?.textContent.includes('Lecteur Android indisponible'))
    await android.unroute('**/api/auth/me')
    await android.goto(url)
    await android.waitForSelector('#signIn [data-open-terminal]')
    await demoLogin(android)
    await android.waitForSelector('#side [data-open-terminal]',{state:'attached'})
    await android.close()
    assert.deepEqual(errors,[])
    console.log('OK QR local à 320 px, réseaux, expiration, renouvellement, annulation tardive, recto-verso et attribution.')
  }finally{await browser?.close();server.kill()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
