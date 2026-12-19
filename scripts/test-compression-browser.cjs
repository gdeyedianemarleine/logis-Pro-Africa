// Exécution locale sans serveur externe, avec Chromium et Playwright.
const {chromium}=require('playwright')
const {resolve}=require('node:path')
const {readFile}=require('node:fs/promises')
const assert=require('node:assert/strict')

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  try {
    const page=await browser.newPage({viewport:{width:380,height:760}})
    const requests=[]
    page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())})
    await page.setContent('<main></main>')
    for(const file of ['fflate.min.js','compression.js'])await page.addScriptTag({path:resolve(__dirname,'../public',file)})
    const city=await readFile(resolve(__dirname,'../public/abidjan.webp'))
    const results=await page.evaluate(async city=>{

      const canvas=document.createElement('canvas')
      canvas.width=2480
      canvas.height=3508
      const ctx=canvas.getContext('2d',{willReadFrequently:true})
      const encode=(type,q)=>new Promise(resolve=>canvas.toBlob(resolve,type,q))
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.fillStyle='#0c2240'
      ctx.font='bold 68px serif'
      ctx.fillText('CONTRAT DE BAIL · EXEMPLAIRE DE TEST',140,160)
      ctx.font='38px serif'
      for(let i=0;i<52;i++)ctx.fillText('Article '+(i+1)+'   ·   Loyer de 125 000 FCFA payable à Abidjan avant le 5 de chaque mois.',140,260+i*60)
      let seed=46
      function noise(amplitude){
        const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
        for(let i=0;i<pixels.data.length;i+=4){
          seed=(1664525*seed+1013904223)>>>0
          const delta=Math.floor((seed/4294967296-.5)*amplitude)
          for(let j=0;j<3;j++)pixels.data[i+j]+=delta
        }
        ctx.putImageData(pixels,0,0)
      }
      async function measure(file,options){
        const {dataUrl,width,height,originalBytes,compressedBytes,savedPercent}=await LogisCompression.compress(file,options)
        const bytes=atob(dataUrl.split(',')[1]).length
        if(bytes!==compressedBytes||dataUrl.length>500000)throw Error('Taille binaire ou plafond incorrect')
        const img=new Image()
        img.src=dataUrl
        await img.decode()
        if(width!==img.naturalWidth||height!==img.naturalHeight)throw Error('Dimensions incohérentes')
        const preview=document.createElement('canvas')
        preview.width=width
        preview.height=height
        const view=preview.getContext('2d')
        view.drawImage(img,0,0)
        const sample=view.getImageData(0,Math.floor(height*222/3508),width,Math.floor(height*40/3508))
        let dark=0
        for(let i=0;i<sample.data.length;i+=4)if(sample.data[i]<95)dark++
        return {originalBytes,compressedBytes,savedPercent,width,height,dark,mime:dataUrl.split(';')[0]}
      }
      noise(8)
      const png=await encode('image/png')
      const documentResult=await measure(png,{category:'document'})
      canvas.width=3072
      canvas.height=2048
      const sky=ctx.createLinearGradient(0,0,0,2048)
      sky.addColorStop(0,'#478cc9')
      sky.addColorStop(1,'#ebe4dc')
      ctx.fillStyle=sky
      ctx.fillRect(0,0,3072,2048)
      ctx.fillStyle='#efce8a'
      ctx.fillRect(90,400,2770,1900)
      for(let i=0;i<12;i++)for(let j=0;j<6;j++){
        ctx.fillStyle='#2e4c5d'
        ctx.fillRect(140+i*226,460+j*290,175,210)
        ctx.fillStyle='#bbd6f1'
        ctx.fillRect(150+i*226,470+j*290,73,180)
      }
      noise(32)
      const jpeg=await encode('image/jpeg',.97)
      const photo=await measure(jpeg,{category:'photo'})
      const inspection=await measure(jpeg,{jpegOnly:true,maxBytes:89000,maxDim:960})
      const image=new Image()
      image.src='data:image/webp;base64,'+city
      await image.decode()
      canvas.width=image.naturalWidth
      canvas.height=image.naturalHeight
      ctx.drawImage(image,0,0)
      const abidjan=await measure(await encode('image/jpeg',.97),{category:'photo'})
      const invalid=await Promise.all([new Blob(['x'],{type:'image/jpeg'}),new Blob(['x'],{type:'application/pdf'})].map(b=>LogisCompression.compress(b).then(()=>false,()=>true)))
      LogisCompression.mountArchive(document.querySelector('main'))
      return {documentResult,photo,inspection,abidjan,invalid}
    },city.toString('base64'))
    assert.ok(results.abidjan.savedPercent>0&&results.abidjan.height>=1024)
    const {documentResult,photo,inspection,invalid}=results
    assert.ok(documentResult.height>=1600&&documentResult.dark>300)
    assert.ok(documentResult.savedPercent>=80&&photo.savedPercent>=80)
    assert.ok(inspection.compressedBytes<=89000&&inspection.mime==='data:image/jpeg')
    assert.deepEqual(invalid,[true,true])
    const documentPage=await browser.newPage()
    await documentPage.setContent('<h1>Reçu n° 001</h1><p>Montant versé · 75 000 FCFA</p>')
    const pdf=await documentPage.pdf({format:'A4'})
    await page.locator('summary').click()
    await page.setInputFiles('[data-zip-file]',{name:'Reçu.pdf',mimeType:'application/pdf',buffer:pdf})
    const download=page.waitForEvent('download')
    await page.click('[data-zip-save]')
    const zip=await readFile(await (await download).path())
    const decoded=await page.evaluate(b64=>Array.from(fflate.unzipSync(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)))['Reçu.pdf']),zip.toString('base64'))
    assert.deepEqual(Buffer.from(decoded),pdf)
    assert.match(await page.innerText('output'),/→/)
    assert.deepEqual(requests,[])
    console.log(JSON.stringify({...results,pdf:pdf.length,zip:zip.length}))
  } finally {await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
