// CHROMIUM_PATH=/usr/bin/chromium node scripts/test-scanner-duplex-browser.cjs
// Deux profils Chromium indépendants, un serveur local en mémoire, deux images synthétiques.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')

async function run(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:resolve(__dirname,'..'),stdio:['ignore','pipe','inherit'],
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',NODE_ENV:'test',DB_PATH:':memory:'}
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const pc=await browser.newPage({viewport:{width:1280,height:800}})
    const phone=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true})
    const errors=[]
    for(const page of [pc,phone]){
      page.setDefaultTimeout(15000)
      page.on('pageerror',err=>errors.push(err.message))
    }
    await pc.goto(url)
    await demoLogin(pc)
    await pc.waitForSelector('.dash-qa-primary')
    const faces=await pc.evaluate(()=>['#b6222f','#2265bc'].map((color,index)=>{
      const canvas=document.createElement('canvas')
      canvas.width=740
      canvas.height=405
      const ctx=canvas.getContext('2d')
      ctx.fillStyle=color
      ctx.fillRect(0,0,740,405)
      ctx.fillStyle='white'
      ctx.font='bold 50px Arial'
      ctx.fillText(index?'VERSO FICTIF':'RECTO FICTIF',82,197)
      return canvas.toDataURL().split(',')[1]
    }))
    const [front,back]=faces.map((data,i)=>({name:i?'verso.png':'recto.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')}))
    const start=()=>pc.evaluate(()=>{
      window.applied=[]
      openIdScannerModal({category:'document',onExtracted:(_,a,b)=>window.applied.push([a,b])})
    })
    const verify=async()=>{
      await pc.click('#scanApplyBtn')
      assert.deepEqual(await pc.evaluate(async()=>{
        const order=[]
        for(const pair of window.applied){
          for(const src of pair){
            const img=new Image()
            img.src=src
            await img.decode()
            const ctx=document.createElement('canvas').getContext('2d')
            ctx.drawImage(img,0,0)
            const [r,,b]=ctx.getImageData(1,1,1,1).data
            order.push(r>b?'recto':'verso')
          }
        }
        return order
      }),['recto','verso'])
    }

    // La lecture du recto ne doit pas faire perdre la première image lorsque le verso arrive ensuite.
    await start()
    await pc.setInputFiles('#localScanFront',front)
    await pc.fill('#localScanLabel','Dossier fictif')
    await pc.click('#runLocalScanBtn')
    await pc.waitForSelector('#scanApplyBtn')
    await pc.setInputFiles('#localScanBack',back)
    assert.equal(await pc.locator('#scanApplyBtn').count(),0)
    assert.equal(await pc.inputValue('#localScanLabel'),'Dossier fictif')
    await pc.click('#runLocalScanBtn')
    await verify()

    await start()
    await pc.setInputFiles('#localScanFront',[back,front])
    await pc.click('#localSwapFaces')
    await pc.click('#runLocalScanBtn')
    await verify()

    await start()
    const created=pc.waitForResponse(r=>r.url().endsWith('/api/scanner/sessions')&&r.request().method()==='POST')
    await pc.click('[data-m="mobile"]')
    const {qrText}=await (await created).json()
    await phone.goto(qrText)
    await phone.waitForSelector('#scanCard')
    await phone.setInputFiles('#galleryInput',[back,front])
    await phone.waitForSelector('#swapFaces:enabled:visible')
    await phone.click('#swapFaces')
    const previous=await phone.getAttribute('#previewImg','src')
    await phone.setInputFiles('#galleryInput',[back,{...front,buffer:Buffer.from('invalide')}])
    await phone.waitForSelector('#sendMsg.error')
    assert.ok(previous===(await phone.getAttribute('#previewImg','src')))
    await phone.click('#sendBtn')
    await phone.waitForSelector('#extractResult:visible')
    await verify()
    assert.equal(await phone.getAttribute('#previewImg','src'),null)
    assert.equal(await pc.evaluate(async()=>(await api('scanner/scans')).scans.length),1)
    assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    // Si la pièce est fermée pendant le chargement, un moteur tardif doit être libéré.
    assert.deepEqual(await pc.evaluate(async()=>{
      const saved=window.Tesseract
      let ready,terminated=0,reads=0
      window.Tesseract={createWorker:()=>new Promise(resolve=>{ready=resolve})}
      try{
        const controller=new AbortController()
        const pending=LogisScan.recognize(['recto','verso'],undefined,controller.signal).catch(err=>err.name)
        controller.abort()
        const status=await pending
        ready({terminate(){terminated++},recognize(){reads++}})
        await Promise.resolve()
        return {status,terminated,reads}
      }finally{window.Tesseract=saved}
    }),{status:'AbortError',terminated:1,reads:0})
    assert.deepEqual(errors,[])
    console.log('Recto-verso validé · ajout différé, sélection double, inversion, erreur de décodage et transmission unique.')
  }finally{await browser?.close();server.kill()}
}
run().catch(err=>{console.error(err);process.exitCode=1})
