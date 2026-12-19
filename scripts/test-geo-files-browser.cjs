// Test des composants seuls, sur images synthétiques. Lancer depuis la racine avec Playwright.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}})
  page.setDefaultTimeout(3500)
  await page.route('https://local.test/',r=>r.fulfill({contentType:'text/html',body:'<form><fieldset></fieldset></form>'}))
  await page.goto('https://local.test/')
  for(const name of ['cases-core','geo-files','document-packet'])await page.addScriptTag({path:'public/'+name+'.js'})
  const issues=[]
  page.on('request',r=>issues.push(r.url()))
  const result=await page.evaluate(async()=>{
   const form=document.querySelector('form')
   for(const name of ['linkedId',...caseTools.find('documentPacket').fields.map(f=>f[0])]){
    const label=document.createElement('label'),input=document.createElement('input')
    input.name=name;label.append(input);form.querySelector('fieldset').append(label)
   }
   form.elements.linkedId.value=1;form.elements.reference.value='exemple'
   const image=document.createElement('canvas');image.width=100;image.height=100
   const c=image.getContext('2d')
   c.fillStyle='red';c.fillRect(0,0,50,100);c.fillStyle='blue';c.fillRect(50,0,50,100)
   const data=image.toDataURL()
   Object.assign(window,{allows:()=>true,canExport:()=>true,api:async()=>({image:data}),state:{caseFiles:[]}})
   mountDocumentPacket(form,{stage:'approved',details:{pages:'1R',hashes:await logisPacket.digest(data)}},true)
   return geoFiles.kml('<kml><NetworkLink><Link><href>https://exemple.invalid</href></Link></NetworkLink><Placemark><Point/></Placemark></kml>')
  })
  assert.deepEqual(result,{liensIsolés:1,contours:0,repères:1})
  await page.getByText('Lire 1 · 1R').click()
  await page.locator('[data-image] img').evaluate(img=>img.decode())
  await page.getByLabel('Largeur (%)').fill('50')
  await page.getByText('Prévisualiser uniquement').click()
  const cropped=await page.locator('canvas').evaluate(c=>[c.width,c.height,...c.getContext('2d').getImageData(49,0,1,1).data])
  assert.deepEqual(cropped,[50,100,255,0,0,255])
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByText('Télécharger cet extrait').click()])
  assert.equal(download.suggestedFilename(),'extrait.png')
  assert.deepEqual(issues.filter(x=>x.startsWith('https://')),[])
  console.log('GEO044 et GEO049 · KML hors réseau et extrait PNG sans pixels masqués, mobile 390 px.')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
