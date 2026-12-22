// Recette CRM locale. Aucun cliché personnel et aucune connexion à un service tiers.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {readFile}=require('node:fs/promises')
const assert=require('node:assert/strict')

// Segment JPEG APP1, TIFF little-endian avec GPSLatitude/GPSLongitude fictives.
function addGeoTag(jpeg){
  assert.equal(jpeg.readUInt16BE(),0xffd8)
  const tiff=Buffer.alloc(128)
  tiff.write('II')
  tiff.writeUInt16LE(42,2)
  tiff.writeUInt32LE(8,4)
  tiff.writeUInt16LE(1,8)
  function entry(offset,tag,type,count,value){
    tiff.writeUInt16LE(tag,offset)
    tiff.writeUInt16LE(type,offset+2)
    tiff.writeUInt32LE(count,offset+4)
    tiff.writeUInt32LE(value,offset+8)
  }
  entry(10,0x8825,4,1,26)
  tiff.writeUInt16LE(4,26)
  entry(28,1,2,2,'N'.charCodeAt(0))
  entry(40,2,5,3,80)
  entry(52,3,2,2,'W'.charCodeAt(0))
  entry(64,4,5,3,104)
  for(const [i,n] of [5,11,0,3,42,0].entries()){
    tiff.writeUInt32LE(n,80+i*8)
    tiff.writeUInt32LE(1,84+i*8)
  }
  const app=Buffer.concat([Buffer.from([255,225,0,0]),Buffer.from('Exif\0\0'),tiff])
  app.writeUInt16BE(app.length-2,2)
  return Buffer.concat([jpeg.subarray(0,2),app,jpeg.subarray(2)])
}

async function run(){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
    page.setDefaultTimeout(30000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('http://127.0.0.1:'+server.address().port+'/#dashboard')
    await demoLogin(page)
    await page.waitForSelector('[data-activities] [data-all]')
    const panel=page.locator('#prospectPanel')
    async function open(code){
      if(await page.locator('#dialog[open]').count())await page.keyboard.press('Escape')
      const search=page.locator('[data-activities] input')
      await search.fill(code)
      await search.press('Enter')
      await page.click('[data-ex="'+code+'"]')
      await panel.waitFor()
      assert.equal(await page.locator('#prospectMode').evaluate(s=>s.selectedIndex),code==='EX286'?0:1)
      assert.deepEqual(errors,[])
    }
    await open('EX286')
    const ads=panel.locator('select')
    const count=await ads.locator('option').count()
    assert.ok(count>1)
    for(let i=0;i<count;i++){
      await ads.selectOption({index:i})
      const text=(await panel.locator('[role=status]').innerText()).trim()
      assert.match(text,/^Terrain à vendre · [\d\s,]+ m² · [\d\s]+ FCFA · Réf\. L\d+$/)
      const id=Number(text.match(/L(\d+)$/)[1])
      const owner=await page.evaluate(id=>{
        const lot=state.lots.find(l=>l.id===id)
        const project=state.developments.find(p=>p.id===lot.developmentId)
        const contact=state.contacts.find(c=>c.id===project.ownerId)
        return [contact.name,contact.phone,contact.email,contact.address]
      },id)
      assert.ok(owner[1])
      for(const value of owner.filter(Boolean))assert.ok(!text.includes(value))
    }
    console.log('EX286 OK')
    const jpeg=await page.evaluate(()=>{
      const c=document.createElement('canvas')
      c.width=480
      c.height=240
      const ctx=c.getContext('2d')
      ctx.fillStyle='#f0bd52'
      ctx.fillRect(0,0,c.width,c.height)
      return c.toDataURL('image/jpeg').split(',')[1]
    })
    const original=addGeoTag(Buffer.from(jpeg,'base64'))
    const exif=Buffer.from('Exif\0\0')
    assert.ok(original.includes(exif))
    for(const code of ['EX287','EX288']){
      await open(code)
      const input=panel.locator('[type=file]')
      await input.setInputFiles({name:'terrain.jpg',mimeType:'image/jpeg',buffer:original})
      await panel.locator('[type=text]').fill('EXEMPLE 007')
      await panel.getByText('Prévisualiser').click()
      await panel.getByText('Aperçu interne uniquement.').waitFor()
      assert.equal(await panel.getByText('Télécharger la copie JPEG').count(),0)
      await panel.locator('select').selectOption('ok')
      await panel.getByText('Prévisualiser').click()
      const downloadPromise=page.waitForEvent('download')
      await panel.getByText('Télécharger la copie JPEG').click()
      const download=await downloadPromise
      assert.equal(download.suggestedFilename(),'annonce.jpg')
      const exported=await readFile(await download.path())
      assert.equal(exported.readUInt16BE(),0xffd8)
      assert.equal(exported.readUInt16BE(exported.length-2),0xffd9)
      assert.ok(!exported.equals(original))
      const source=await input.evaluate(async el=>Array.from(new Uint8Array(await el.files[0].arrayBuffer())))
      assert.deepEqual(Buffer.from(source),original)
      if(code==='EX287'){
        // Vérifier la bande sombre et les caractères blancs sur le JPEG réellement téléchargé.
        const stats=await page.evaluate(async data=>{
          const img=new Image()
          img.src='data:image/jpeg;base64,'+data
          await img.decode()
          const canvas=document.createElement('canvas')
          canvas.width=img.width
          canvas.height=img.height
          const c=canvas.getContext('2d')
          c.drawImage(img,0,0)
          const pixels=c.getImageData(0,img.height-24,img.width,24).data
          let dark=0,white=0
          for(let i=0;i<pixels.length;i+=4){
            if(pixels[i]<150)dark++
            if(pixels[i+2]>175&&pixels[i+1]>190&&pixels[i]>200)white++
          }
          return {dark,white,top:c.getImageData(5,5,1,1).data[0]}
        },exported.toString('base64'))
        assert.ok(stats.top>200&&stats.dark>1000&&stats.white>50,JSON.stringify(stats))
      }else{
        assert.ok(!exported.includes(exif))
        assert.ok(!exported.includes(Buffer.from([0xff,0xe1])))
      }
      assert.deepEqual(errors,[])
      console.log(code+' OK')
    }
  }finally{
    await browser?.close()
    server.close()
    app.close()
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
