const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function main(){
 const server=require('node:child_process').spawn(process.execPath,['server.mjs'],{env:{...process.env,DB_PATH:':memory:',HOST:'127.0.0.1',PORT:'0',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
 const [line]=await require('node:events').once(server.stdout,'data',{signal:AbortSignal.timeout(12000)})
 const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}})
  page.setDefaultTimeout(8000)
  await page.goto(url)
  await page.click('#demoAgency')
  await page.waitForSelector('.dash-qa-primary')
  await page.evaluate(()=>{
   renderBackup()
   window.upload=async(formula=false)=>{
    const parts={
      'xl/workbook.xml':'<workbook xmlns:r="urn:rel"><sheets><sheet r:id="r1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/sharedStrings.xml':'<sst><si><t>00102</t></si></sst>',
      'xl/worksheets/sheet1.xml':'<worksheet><sheetData><row r="1">'+['nom','profil','téléphone','identité'].map(n=>'<c t="inlineStr"><is><t>'+n+'</t></is></c>').join('')+'</row><row r="8"><c t="inlineStr"><is><t>Aya</t></is></c><c t="inlineStr"><is><t>Locataire</t></is></c><c t="inlineStr"><is><t>0701000000</t></is></c><c t="s">'+(formula?'<f>1+2</f>':'')+'<v>0</v></c></row></sheetData></worksheet>'
    }
    const bytes=fflate.zipSync(Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,fflate.strToU8(v)])))
    const d=new DataTransfer()
    d.items.add(new File([bytes],'agence.xlsx'))
    const input=el('bk-csv-file');input.files=d.files;await input.onchange()
   }
   return upload()
  })
  assert.match(await page.locator('#bk-csv-preview').innerText(),/00102/)
  const done=page.waitForResponse(r=>r.url().endsWith('/api/backup/import'))
  await page.click('#bk-csv-import')
  const result=await (await done).json()
  assert.equal(result.imported,1,JSON.stringify(result))
  const person=await page.evaluate(async id=>(await api('state')).contacts.find(c=>c.id===id),result.ids[0])
  assert.equal(person.identity,'00102')
  assert.equal(person.phone,'0701000000')
  await page.evaluate(async()=>{
    const post=(path,body,method='POST')=>api(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    await post('scanner/config',{enabled:true,keepOriginalImage:true},'PUT')
    const doc=document.createElement('canvas');doc.width=100;doc.height=100
    const c=doc.getContext('2d'),faces=[],hashes=[]
    for(const color of ['red','blue']){
      c.fillStyle=color;c.fillRect(0,0,100,100)
      const imageDataUrl=doc.toDataURL()
      const {scanId}=await post('scanner/extract',{category:'document',imageDataUrl})
      faces.unshift(scanId+'R')
      hashes.unshift(await logisPacket.digest(imageDataUrl))
    }
    const orphans=await api('scanner/scans?orphans=1')
    if(!faces.every(f=>orphans.ids.includes(Number(f.slice(0,-1)))))throw Error('Scans non identifiés')
    const details={reference:'A-154',version:1,pages:faces.join(' '),hashes:hashes.join(' '),signed:'2024-01-01',order:'Validé',ocrZone:faces[0]+':0:0:50:60',ocrConfirmed:'Oui',ocrProposal:'A-154'}
    const row=await post('caseFiles',{linkedId:state.contacts[0].id,caseType:'documentPacket',stage:'review',evidence:'PJ',details})
    if((await api('scanner/scans?orphans=1')).ids.some(id=>faces.includes(id+'R')))throw Error('Rattachement non pris en compte')
    const packet=(await api('state')).caseFiles.find(c=>c.id===row.id)
    if(packet.details.pages!==details.pages)throw Error('Ordre non conservé')
    const form=document.createElement('form')
    form.innerHTML='<fieldset></fieldset>'
    for(const name of ['linkedId',...caseTools.find('documentPacket').fields.map(f=>f[0])]){
      const label=document.createElement('label'),input=document.createElement('input')
      input.value=name==='linkedId'?packet.linkedId:packet.details[name]||''
      input.name=name;label.append(input);form.querySelector('fieldset').append(label)
    }
    document.body.append(form)
    mountDocumentPacket(form,packet,true)
  })
  await page.getByText('Revoir la zone OCR').click()
  assert.deepEqual(await page.locator('[data-image] canvas').evaluate(c=>[c.width,c.height,...c.getContext('2d').getImageData(3,3,1,1).data]),[50,60,0,0,255,255])
  console.log('EX483 EX462 GEO046 GEO048 · base en mémoire réelle, chaîne XLSX, deux pages, rattachement et relecture de la zone.')
 }finally{await browser.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
