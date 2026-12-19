const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}})
  page.setDefaultTimeout(4000)
  await page.setContent('<main id="content"></main>')
  for(const name of ['fflate.min','lot-import','backup'])await page.addScriptTag({path:'public/'+name+'.js'})
  await page.evaluate(()=>{
   Object.assign(window,{el:id=>document.getElementById(id),esc:String,icon:()=>'',toast:()=>{},canDelete:()=>true,
     calls:[],api:async(path,options)=>{
      if(path==='backup/import')calls.push(JSON.parse(options.body))
      return {configured:false,imported:0}
     }})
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
  assert.equal(await page.evaluate(()=>calls.length),0)
  await page.click('#bk-csv-import')
  assert.deepEqual(await page.evaluate(()=>calls[0].rows),[{_line:8,name:'Aya',role:'Locataire',phone:'0701000000',identity:'00102'}])
  await page.evaluate(()=>upload(true))
  assert.match(await page.locator('#bk-csv-preview').innerText(),/formules/)
  assert.equal(await page.locator('#bk-csv-import').count(),0)
  console.log('EX483 · XLSX compressé, aperçu, confirmation, identifiants texte et formules refusées, 390 px.')
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
