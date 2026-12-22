// Avec Playwright installé et Chromium disponible : node scripts/test-scanner-browser.cjs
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
    const page=await browser.newPage({viewport:{width:390,height:844}})
    page.setDefaultTimeout(10000)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(url)
    await demoLogin(page)
    await page.waitForSelector('.dash-qa-primary')
    await page.waitForFunction(()=>navigator.serviceWorker.controller)
    // La toute première reconnaissance doit fonctionner sans téléchargement réseau.
    await page.context().setOffline(true)
    const expected = {
      idNumber:'AB23456789',lastName:'KONAN',firstName:'Marie Louise',
      birthDate:'1992-08-15',birthPlace:'Abidjan',nationality:'Ivoirienne'
    }
    function checkFields(fields) {
      for (const [key,value] of Object.entries(expected)) assert.equal(fields[key],value,key)
    }
    // Documents fictifs, sans fichier ni image personnelle.
    const {fields, images} = await page.evaluate(async () => {
      function face(lines) {
        const canvas = document.createElement('canvas')
        canvas.width = 1160
        canvas.height = 520
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#fff'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.font = '44px Arial'
        ctx.fillStyle = '#111'
        lines.forEach((line,i)=>ctx.fillText(line,60,100+i*90))
        return canvas
      }
      const recto = face(['Nom : KONAN','Prénoms : Marie Louise','Date de naissance : 15/08/1992'])
      const verso = face(['Numéro de carte : AB23456789','Lieu de naissance : Abidjan','Nationalité : Ivoirienne'])
      const pages = await LogisScan.recognize([recto,verso])
      const result = LogisScan.extract(pages)
      return {fields:result.fields,images:[recto,verso].map(canvas=>canvas.toDataURL().split(',')[1])}
    })
    checkFields(fields)
    await page.context().setOffline(false)
    console.log('Lecture OCR locale des six champs réussie sur les deux faces.')
    const uploads=[]
    page.on('request',r=>{if(r.method()==='POST' && r.url().includes('/api/scanner/')) uploads.push(r.url())})
    await page.evaluate(()=>openIdScannerModal({onExtracted:fields=>{window.testScanResult=fields}}))
    for(const [i,side] of ['Front','Back'].entries()) {
      await page.locator('#localScan'+side).setInputFiles({
        name:side+'.png',mimeType:'image/png',buffer:Buffer.from(images[i],'base64')
      })
    }
    await page.locator('#runLocalScanBtn').click()
    await page.locator('#scanApplyBtn').waitFor({timeout:65000})
    for (const [key,value] of Object.entries(expected)) {
      assert.equal(await page.locator('[data-verify="'+key+'"]').inputValue(),value,key)
    }
    await page.locator('#scanApplyBtn').click()
    const applied=await page.evaluate(()=>{
      const {idFrontImage,idBackImage,...result}=window.testScanResult
      if (!idFrontImage || !idBackImage) throw Error('Face manquante après lecture')
      return result
    })
    checkFields(applied)
    assert.deepEqual(uploads,[])
    assert.deepEqual(errors,[])
    console.log('Import recto-verso, analyse et préremplissage sans transfert au serveur réussis.')
    // Le terminal mobile utilise son propre profil navigateur, sans la session du poste de travail.
    await page.evaluate(()=>openIdScannerModal({onExtracted:fields=>{window.mobileScanResult=fields}}))
    const created = page.waitForResponse(r=>r.url().endsWith('/api/scanner/sessions') && r.request().method()==='POST')
    await page.locator('[data-m="mobile"]').click()
    const {token} = await (await created).json()
    assert.match(token,/^[a-f0-9]{64}$/)
    const phone = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true})
    phone.on('pageerror',err=>errors.push(err.message))
    phone.setDefaultTimeout(10000)
    await phone.goto(url+'/scanner.html#token='+token)
    assert.equal(await phone.locator('#pinInput').count(),0)
    assert.equal(new URL(phone.url()).hash,'')
    await phone.waitForSelector('#scanCard')
    const captured=[]
    for (const [i,side] of ['front','back'].entries()) {
      if (i) await phone.click('#backSide')
      await phone.locator('#fileInput').setInputFiles({
        name:side+'.png',mimeType:'image/png',buffer:Buffer.from(images[i],'base64')
      })
      await phone.waitForFunction(id=>document.getElementById(id).textContent.includes('✓'),side+'Side')
      captured.push(await phone.locator('#previewImg').getAttribute('src'))
    }
    assert.ok(captured[0]!==captured[1])
    await phone.fill('#docLabel','Pièce fictive recto-verso')
    const sent=phone.waitForResponse(r=>r.url().endsWith('/upload'),{timeout:65000})
    await phone.click('#sendBtn')
    const res = await sent
    assert.equal(res.status(),200)
    const {extracted,scanId} = await res.json()
    checkFields(extracted.fields)
    await phone.waitForSelector('#extractResult')
    assert.equal(await phone.locator('#sendBtn').isDisabled(),true)
    await page.click('#scanApplyBtn')
    const mobile = await page.evaluate(()=>{
      const {idFrontImage,idBackImage,...fields} = window.mobileScanResult
      return {fields, images:[idFrontImage,idBackImage]}
    })
    checkFields(mobile.fields)
    assert.ok(captured.every((src,i)=>src===mobile.images[i]))
    const history=await page.evaluate(()=>api('scanner/scans'))
    assert.equal(history.scans.length,1)
    assert.equal(history.scans[0].id,scanId)
    checkFields(history.scans[0].extracted)
    await page.evaluate(()=>go('scanner'))
    await page.getByRole('button',{name:/Scans & Pièces reçues/}).click()
    const row = page.locator('#scannerCenterSlot tr').filter({hasText:'Pièce fictive recto-verso'})
    await row.getByRole('button',{name:'Voir'}).click()
    await page.waitForSelector('#modalBody img[alt=Verso]')
    const archived=await page.locator('#modalBody img').evaluateAll(nodes=>nodes.map(node=>node.src))
    assert.ok(captured.every((src,i)=>src===archived[i]))
    const audit=await page.evaluate(()=>api('audit'))
    const log=audit.rows.find(r=>r.kind==='scanner_scans'&&r.action==='read'&&Number(r.id)===scanId)
    assert.ok(log?.actor,'EX019 · une pièce consultée doit être journalisée')
    assert.deepEqual(Object.keys(log).sort(),['action','actor','at','id','kind','seq'])
    console.log('EX019 · lecture consignée sans image ni texte extrait.')
    assert.deepEqual(errors,[])
    console.log('Appairage par QR, capture mobile, transfert des deux faces et consultation de l’historique validés.')
  } finally {
    await browser?.close()
    server.kill()
  }
}
main().catch(err=>{console.error(err); process.exitCode=1})
