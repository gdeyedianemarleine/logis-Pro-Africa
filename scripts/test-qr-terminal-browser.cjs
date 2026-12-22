// CHROMIUM_PATH=/usr/bin/chromium node scripts/test-qr-terminal-browser.cjs
// Profils de navigation indépendants et un serveur éphémère. Le pont Capacitor est simulé,
// mais les deux QR sont lus dans les pixels rendus et les routes API sont réelles.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const jsQR=require('jsqr')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')

async function decode(page){
  const qr=page.locator('#pairQr svg')
  await qr.waitFor()
  const png=await qr.screenshot({animations:'disabled'})
  const {width,height,pixels}=await page.evaluate(async data=>{
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
    const canvas=document.createElement('canvas')
    const {width,height}=bitmap
    canvas.width=width
    canvas.height=height
    const ctx=canvas.getContext('2d')
    ctx.drawImage(bitmap,0,0)
    bitmap.close()
    return {width,height,pixels:ctx.getImageData(0,0,width,height).data}
  },png.toString('base64'))
  const code=jsQR(new Uint8ClampedArray(pixels),width,height)
  assert.ok(code?.data,'QR affiché illisible dans la capture du poste')
  return code.data
}

async function checkNoPin(page,root){
  assert.equal(await page.locator('#pinInput, input[name="pin" i]').count(),0)
  assert.doesNotMatch(await page.locator(root).innerText(),/\bPIN\b/i)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Débordement horizontal du terminal')
}

async function pair(pc,url){
  const created=pc.waitForResponse(r=>r.request().method()==='POST'&&r.url()===url+'/api/scanner/sessions')
  await pc.evaluate(()=>{
    window.testTerminal={cancelled:0,applied:0}
    openIdScannerModal({
      onCancel(){window.testTerminal.cancelled++},
      onExtracted(fields,front,back){Object.assign(window.testTerminal,{fields,front,back});window.testTerminal.applied++}
    })
  })
  await pc.locator('[data-m="mobile"]').click()
  const res=await created
  assert.equal(res.status(),201)
  const session=await res.json()
  assert.ok(!Object.hasOwn(session,'pin'))
  const text=await decode(pc)
  assert.ok(text===session.qrText,'Le QR rendu ne correspond pas à la session créée')
  const endpoint=new URL(text)
  assert.equal(endpoint.origin,url)
  assert.equal(endpoint.pathname,'/scanner.html')
  assert.equal(endpoint.search,'')
  const token=new URLSearchParams(endpoint.hash.slice(1)).get('token')
  assert.ok(/^[0-9a-f]{64}$/.test(token)&&token===session.token,'Fragment de session absent ou incohérent')
  await checkNoPin(pc,'#modalBody')
  assert.ok(!(await pc.locator('#modalBody').innerText()).includes(token),'Jeton affiché en clair sur le poste')
  const status=await pc.evaluate(token=>api('scanner/sessions/'+token),token)
  assert.equal(status.status,'waiting')
  assert.ok(!Object.hasOwn(status,'pin'))
  return {text,token}
}

// Les deux faces d’une pièce fictive sont dessinées en mémoire.
async function cards(page){
  return page.evaluate(()=>[
    ['Nom : KONAN','Prénoms : Marie Louise','Date de naissance : 15/08/1992'],
    ['Numéro de carte : AB23456789','Lieu de naissance : Abidjan','Nationalité : Ivoirienne']
  ].map(lines=>{
    const c=document.createElement('canvas')
    c.width=1160
    c.height=520
    const ctx=c.getContext('2d')
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,c.width,c.height)
    ctx.fillStyle='#111'
    ctx.font='44px Arial'
    lines.forEach((line,i)=>ctx.fillText(line,60,100+i*90))
    return c.toDataURL().split(',')[1]
  }))
}

async function capture(phone){
  const images=await cards(phone)
  await phone.locator('#docKind').selectOption('cni')
  const preview=[]
  for(const [i,side] of ['front','back'].entries()){
    await phone.click('#'+side+'Side')
    await phone.locator('#fileInput').setInputFiles({
      name:side+'.png',mimeType:'image/png',buffer:Buffer.from(images[i],'base64')
    })
    await phone.waitForFunction(id=>document.getElementById(id).textContent.includes('✓'),side+'Side')
    await phone.locator('#previewImg').waitFor()
    const src=await phone.locator('#previewImg').getAttribute('src')
    assert.ok(src?.startsWith('data:image/'))
    preview.push(src)
  }
  assert.ok(preview[0]!==preview[1],'Le verso a remplacé le recto')
  await phone.fill('#docLabel','Carte fictive QA')
  return preview
}

async function main(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:resolve(__dirname,'..'),stdio:['ignore','pipe','inherit'],
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'}
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(20000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const errors=[]
    async function profile(mobile){
      const page=await browser.newPage({viewport:mobile?{width:375,height:812}:{width:1366,height:820},
        isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
      page.on('pageerror',e=>errors.push(e.name+' · '+e.message))
      page.setDefaultTimeout(15000)
      return page
    }
    const pc=await profile(false)
    await pc.goto(url)
    await demoLogin(pc)
    await pc.locator('.dash-qa-primary').waitFor()

    // Le navigateur ouvre directement le QR réel. La fermeture côté poste
    // doit rendre ce code inutilisable même si le téléphone l'a déjà lu.
    const first=await pair(pc,url)
    const web=await profile(true)
    const opened=web.waitForResponse(r=>r.url().endsWith('/pair/'+first.token))
    await web.goto(first.text)
    const pairing=await (await opened).json()
    assert.ok(pairing.ok&&!Object.hasOwn(pairing,'pin')&&pairing.status==='waiting')
    await web.locator('#scanCard').waitFor()
    await checkNoPin(web,'body')
    assert.equal(await web.locator('#agencyTitle').innerText(),pairing.agencyName)
    assert.ok(!web.url().includes(first.token),'Fragment non retiré après appairage')
    assert.equal((await web.request.get(url+'/api/scanner/scans')).status(),401)
    assert.equal((await web.request.get(url+'/api/scanner/sessions/'+first.token)).status(),401)
    const cancelled=pc.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().endsWith('/sessions/'+first.token))
    await pc.click('#scanCancelBtn')
    assert.ok((await cancelled).ok())
    await pc.waitForFunction(()=>window.testTerminal.cancelled===1)
    assert.equal(await pc.evaluate(()=>window.testTerminal.applied),0)
    assert.equal((await web.request.get(url+'/api/scanner/pair/'+first.token)).status(),404)
    assert.equal((await web.request.post(url+'/api/scanner/pair/'+first.token+'/upload',{data:{}})).status(),404)
    await web.close()
    console.log('QR web décodé, appairage sans PIN et révocation après fermeture validés.')

    // Le poste HTTP annonce une URL. Pour simuler le format Android du réseau
    // local, on conserve le jeton lu dans le second QR et on injecte une cible
    // fictive. Aucune requête ne quitte le serveur de test sur 127.0.0.1.
    const second=await pair(pc,url)
    assert.ok(first.token!==second.token)
    const target={v:1,host:'192.168.1.25',port:8443,fingerprint:'ab'.repeat(32),token:second.token}
    const phone=await profile(true)
    const transport=[]
    let scanCount=0,receipt,uploaded
    await phone.exposeFunction('testScanQr',async()=>{
      scanCount++
      if(scanCount===1)throw Error('Capture annulée par le porteur du téléphone')
      return {text:JSON.stringify(target)}
    })
    await phone.exposeFunction('testScannerRequest',async opts=>{
      for(const key of ['host','port','fingerprint','token'])assert.ok(opts[key]===target[key],'Cible mobile incohérente · '+key)
      const send=opts.body!=null
      const response=await fetch(url+'/api/scanner/pair/'+target.token+(send?'/upload':''),send?{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:typeof opts.body==='string'?opts.body:JSON.stringify(opts.body)
      }:{})
      const data=await response.json()
      assert.ok(!Object.hasOwn(data,'pin'))
      transport.push([send?'POST':'GET',response.status])
      if(send){receipt=data;uploaded=opts.body}
      return {status:response.status,data}
    })
    await phone.addInitScript(()=>{
      window.Capacitor={getPlatform:()=>'android',isNativePlatform:()=>true,
        Plugins:{LogisScanner:{scan:()=>window.testScanQr(),request:opts=>window.testScannerRequest(opts)}}}
    })
    await phone.goto(url)
    await phone.click('#signIn [data-open-terminal]')
    await phone.locator('#pairErr').waitFor()
    assert.equal(scanCount,1)
    assert.deepEqual(transport,[])
    assert.ok(await phone.locator('#scanCard').isHidden())
    await phone.click('#pairBtn')
    await phone.locator('#scanCard').waitFor()
    await checkNoPin(phone,'body')
    assert.equal(scanCount,2)
    assert.deepEqual(transport,[['GET',200]])
    const preview=await capture(phone)
    assert.deepEqual(transport,[['GET',200]],'Aucune transmission avant confirmation sur le téléphone')
    await phone.click('#sendBtn')
    await phone.locator('#extractResult').waitFor({timeout:90000})
    assert.deepEqual(transport,[['GET',200],['POST',200]])
    assert.ok(receipt.ok&&receipt.scanId)
    const body=typeof uploaded==='string'?JSON.parse(uploaded):uploaded
    assert.equal(body.category,'id_card')
    assert.equal(body.label,'Carte fictive QA')
    assert.ok(!Object.hasOwn(body,'pin')&&body.imageDataUrl===preview[0]&&body.backImageDataUrl===preview[1])
    assert.ok(body.pages.length>=2,'Lecture OCR des deux faces attendue')
    assert.ok(await phone.locator('#sendBtn').isDisabled())
    assert.ok(await phone.locator('#capture').isHidden())
    assert.equal(await phone.locator('#previewImg').getAttribute('src'),null)
    for(const field of ['docLabel','mrzInput','fileInput','galleryInput'])
      assert.equal(await phone.locator('#'+field).inputValue(),'')
    // Une répétition de la même transmission ne doit pas créer un second document.
    const replay=await phone.request.post(url+'/api/scanner/pair/'+second.token+'/upload',{data:uploaded})
    assert.equal(replay.status(),409)
    await pc.locator('#scanApplyBtn').waitFor()
    assert.equal(await pc.locator('[data-verify="lastName"]').inputValue(),'KONAN')
    assert.equal(await pc.locator('[data-verify="birthPlace"]').inputValue(),'Abidjan')
    assert.equal(await pc.locator('#scanModalResult img[alt="Verso"]').count(),1)
    await pc.click('#scanApplyBtn')
    const result=await pc.evaluate(()=>window.testTerminal)
    assert.deepEqual([result.applied,result.cancelled],[1,0])
    assert.ok(result.front===preview[0]&&result.fields.idFrontImage===preview[0],'Recto altéré au retour')
    assert.ok(result.back===preview[1]&&result.fields.idBackImage===preview[1],'Verso altéré au retour')
    await phone.click('#changePairBtn')
    await phone.locator('#pairErr').waitFor()
    assert.equal(scanCount,3)
    assert.ok(await phone.locator('#scanCard').isHidden())
    assert.deepEqual(transport,[['GET',200],['POST',200],['GET',200]])
    const history=await pc.evaluate(async()=> (await api('scanner/scans')).scans.map(row=>row.id))
    assert.deepEqual(history,[receipt.scanId])
    assert.deepEqual(errors,[])
    console.log('Pont Android simulé, lecture des deux faces et retour unique au poste validés.')
  }finally{
    await browser?.close()
    server.kill()
  }
}
main().catch(e=>{
  console.error(String(e.stack||e).replace(/[a-f0-9]{64}/gi,'[jeton masqué]'))
  process.exitCode=1
})
