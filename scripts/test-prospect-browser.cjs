// Tests Chromium sur serveur démo en mémoire. Les contrôles de l'atelier sont
// injectés dans la vue uniquement, aucun partage ou message n'est envoyé.
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {readFileSync}=require('node:fs')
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
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
    page.setDefaultTimeout(5000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(url)
    await page.click('#demoAgency')
    await page.waitForSelector('#side .navItem')
    await page.evaluate(()=>go('crm'))
    await page.getByText('Atelier de prospection',{exact:true}).first().waitFor()
    await page.evaluate(()=>{
      const contact=state.contacts[0].id
      const lot={id:123,number:'NE PAS DIFFUSER',status:'Disponible',area:320,price:200000,usageType:'Commercialisable'}
      state.lots=[lot,{...lot,id:124}]
      const entry=(caseType,id,details,linkedId=contact)=>({caseType,id,details,linkedId,stage:'approved'})
      state.caseFiles=[
        entry('salesOpportunity',1,{reference:'CRM',channel:'WhatsApp',campaign:'Campagne Nord',messages:1,opened:today(),target:today(),result:'En cours'}),
        entry('salesMessage',2,{opportunity:'CRM',received:today(),channel:'Site',summary:'Complément'}),
        entry('salesSelection',3,{lots:'123,124',expires:today()}),
        entry('salesTour',4,{reference:'T1',date:today(),start:'09:00',end:'10:00',meeting:'Place centrale',status:'Effectuée',barrier:'Accès difficile',others:'124'},123),
        entry('salesListing',5,{channel:'Site',published:220000,connector:'Non'},123)
      ]
    })
    const open=()=>page.locator('[onclick="openProspectTools()"]').click()
    const mode=index=>page.selectOption('#prospectMode',{index})
    const text=()=>page.innerText('#prospectPanel [role=status]')
    await open()
    assert.doesNotMatch(await text(),/NE PAS DIFFUSER/)
    await mode(6)
    assert.match(await text(),/WhatsApp.*Campagne Nord.*2 demande/)
    await mode(11)
    assert.match(await page.innerText('#prospectPanel'),/Accès difficile[\s\S]*Corriger/)
    await mode(3)
    assert.match(await text(),/Place centrale/)
    assert.equal((await text()).match(/Programme/g).length,2)
    await mode(2)
    await page.getByText('Préparer le partage privé').click()
    assert.equal(await page.inputValue('#modalBody [name=source]'),'Sélection:3')
    await page.click('#dismiss')
    await open()
    await mode(1)
    const jpeg=Buffer.from(await page.evaluate(()=>{
      const canvas=document.createElement('canvas')
      canvas.width=300;canvas.height=120
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='#fff';ctx.fillRect(0,0,300,120)
      return canvas.toDataURL('image/jpeg').split(',')[1]
    }),'base64')
    // EX287–288 · TIFF little endian, IFD GPS pointant sur 5° N, 4° O (valeurs fictives).
    const tiff=Buffer.alloc(128)
    tiff.write('II')
    tiff.writeUInt16LE(42,2)
    tiff.writeUInt32LE(8,4)
    const entry=(offset,tag,type,count,value)=>{
      tiff.writeUInt16LE(tag,offset)
      tiff.writeUInt16LE(type,offset+2)
      tiff.writeUInt32LE(count,offset+4)
      tiff.writeUInt32LE(value,offset+8)
    }
    tiff.writeUInt16LE(1,8)
    entry(10,0x8825,4,1,26)
    tiff.writeUInt16LE(4,26)
    entry(28,1,2,2,78)
    entry(40,2,5,3,80)
    entry(52,3,2,2,87)
    entry(64,4,5,3,104)
    for(const [index,degrees] of [5,0,0,4,0,0].entries()){
      tiff.writeUInt32LE(degrees,80+8*index)
      tiff.writeUInt32LE(1,84+8*index)
    }
    const exif=Buffer.concat([Buffer.from([255,225,0,tiff.length+8]),Buffer.from('Exif\0\0'),tiff])
    const source=Buffer.concat([jpeg.subarray(0,2),exif,jpeg.subarray(2)])
    assert.equal(await page.evaluate(bytes=>prospectTools.checkPhotoCopy(bytes),Array.from(source)),false)
    // Segment de commentaire JPEG portant un marqueur privé.
    const marker=Buffer.from('GPS-TEST-PRIVE')
    const buffer=Buffer.concat([jpeg.subarray(0,2),Buffer.from([255,254,0,marker.length+2]),marker,source.subarray(2)])
    await page.setInputFiles('#prospectPanel input[type=file]',{name:'terrain.jpg',mimeType:'image/jpeg',buffer})
    await page.getByText('Prévisualiser',{exact:true}).click()
    await page.getByText('Aperçu interne uniquement.').waitFor()
    assert.equal(await page.locator('#prospectPanel a').count(),0)
    await page.selectOption('#prospectPanel select','ok')
    await page.getByText('Prévisualiser',{exact:true}).click()
    const pending=page.waitForEvent('download')
    await page.getByText('Télécharger la copie JPEG').click()
    const copy=readFileSync(await (await pending).path())
    assert.equal(await page.evaluate(bytes=>prospectTools.checkPhotoCopy(bytes),Array.from(copy)),true)
    assert.ok(!copy.includes(Buffer.from('Exif\0\0')))
    const original=await page.evaluate(async()=>Array.from(new Uint8Array(await document.querySelector('#prospectPanel input[type=file]').files[0].arrayBuffer())))
    assert.deepEqual(Buffer.from(original),buffer)
    assert.ok(copy.length>100&&!copy.includes(marker)&&buffer.includes(marker))
    assert.equal(await page.evaluate(()=>document.querySelector('#prospectPanel canvas').getContext('2d').getImageData(1,118,1,1).data[0]<200),true)
    assert.deepEqual(errors,[])
    console.log('CRM · sélection, partage préparé, visites, campagne, annonces, filigrane et copie JPEG validés.')
  }finally{server.kill();await browser?.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
