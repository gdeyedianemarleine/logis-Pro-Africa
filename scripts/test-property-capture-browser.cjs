// Avec Playwright installé et Chromium disponible : node scripts/test-property-capture-browser.cjs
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
    const click=selector=>page.locator(selector).click({noWaitAfter:true})
    await page.evaluate(()=>editRecord('properties',1))
    const original=await page.inputValue('[name=name]')
    await click('[data-action=photo]')
    await click('#scanCancelBtn')
    assert.equal(await page.inputValue('[name=name]'),original)
    const ocrRequests=[]
    page.on('request',req=>{if(/ocr\/worker|api\/scanner\/extract/.test(req.url()))ocrRequests.push(req.url())})
    for(const category of ['photo','document']){
      await click('[data-action='+category+']')
      await page.setInputFiles('#localScanFront',require('node:path').resolve(__dirname,'../public/icon192.png'))
      await click('#runLocalScanBtn')
      await page.waitForSelector('[data-compression-result]')
      await click('#scanApplyBtn')
      assert.match(await page.innerText('[data-captures]'),/Dernier ajout/)
    }
    // Une vraie photo lourde, transmise depuis un second navigateur, doit pouvoir
    // être enregistrée telle quelle sur une fiche client et une fiche de bien.
    await click('[data-action=photo]')
    const created=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/scanner/sessions'))
    await click('[data-m=mobile]')
    const {token}=await (await created).json()
    const phone=await browser.newPage({viewport:{width:375,height:812},isMobile:true})
    await phone.goto(url+'/scanner.html#token='+token)
    await phone.waitForSelector('#scanCard')
    const large=await page.evaluate(async()=>{
      const img=new Image()
      img.src='/abidjan.webp'
      await img.decode()
      const c=document.createElement('canvas')
      c.width=img.width;c.height=img.height
      c.getContext('2d').drawImage(img,0,0)
      return c.toDataURL('image/jpeg',.97).split(',')[1]
    })
    const buffer=Buffer.from(large,'base64')
    assert.ok(buffer.length>1000000)
    await phone.setInputFiles('#fileInput',{name:'ville.jpg',mimeType:'image/jpeg',buffer})
    await phone.waitForSelector('#previewImg:visible')
    const photo=await phone.getAttribute('#previewImg','src')
    assert.ok(photo.length<=500000)
    assert.match(await phone.innerText('#sendMsg'),/Gain de/)
    await phone.click('#sendBtn')
    await click('#scanApplyBtn')
    const stored=await page.evaluate(async image=>{
      const record=await save('contacts',{role:'Prospect',name:'Test volume',phone:'0102030405',idFrontImage:image,idBackImage:image})
      const full=await api('contacts/'+record.id)
      return full.idFrontImage===image&&full.idBackImage===image
    },photo)
    assert.equal(stored,true)
    assert.deepEqual(ocrRequests,[])
    await click('.g-form [type=submit]')
    await page.waitForFunction(()=>state.properties.find(p=>p.id===1).attachmentCount===3)
    assert.ok(await page.evaluate(async image=>(await api('properties/1')).attachments[2].image===image,photo))
    await page.evaluate(()=>showRecord('properties',1))
    await click('[data-action=gallery]')
    await page.waitForFunction(()=>document.querySelectorAll('[data-gallery] img').length===3 &&
      [...document.querySelectorAll('[data-gallery] img')].every(img=>img.naturalWidth>0))
    await page.evaluate(()=>startProprietaire())
    await click('[data-action=id_card]')
    await click('[data-m=mrz]')
    await click('#fillDemoMrzBtn')
    await click('#runMrzBtn')
    await page.fill('[data-verify=birthPlace]','Bouaké')
    await click('#scanApplyBtn')
    assert.equal(await page.inputValue('[name=birthPlace]'),'Bouaké')
    assert.equal(await page.inputValue('[name=lastName]'),'KOUASSI')
    assert.equal(await page.inputValue('[name=role]'),'Propriétaire')
    assert.deepEqual(errors,[])
    console.log('OK galerie de biens et préremplissage propriétaire')
  }finally{
    await browser?.close()
    server.kill()
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
