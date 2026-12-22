// Exécuter avec Playwright et Chromium. La base temporaire reste en mémoire.
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),assert=require('node:assert/strict')
const demoLogin=require('./demo-login.cjs')
;(async()=>{
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const p=await browser.newPage({viewport:{width:390,height:844}})
    p.setDefaultTimeout(5500)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(url)
    await demoLogin(p)
    await p.waitForSelector('.dash-qa-primary')
    const ids=await p.evaluate(async()=>{
      const content=fflate.zipSync({
        'xl/workbook.xml':fflate.strToU8('<workbook xmlns:r="urn:rel"><sheets><sheet r:id="sheet1"/></sheets></workbook>'),
        'xl/_rels/workbook.xml.rels':fflate.strToU8('<Relationships><Relationship Id="sheet1" Target="worksheets/sheet1.xml"/></Relationships>'),
        'xl/sharedStrings.xml':fflate.strToU8('<sst><si><t>00032</t></si></sst>'),
        'xl/worksheets/sheet1.xml':fflate.strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>001</t></is></c><c r="B1" t="s"><v>0</v></c></row></sheetData></worksheet>')
      })
      return (await logisLotImport.read(new File([content],'agence.xlsx')))[0].cells
    })
    assert.deepEqual(ids,['001','00032'],'EX483 · zéros initiaux sur références Excel')
    await p.evaluate(async()=>{
      for(const sector of ['Grand-Lahou','Abidjan']){
        const payload={linkedId:1,caseType:'clientProfile',stage:'review',reviewSector:sector,evidence:'PRIVE',details:{mobile:'0701020304',purpose:'Visite d’achat',identity:'Non demandée'}}
        await api('caseFiles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      }
    })
    await p.goto(url+'/#caseFiles')
    await p.reload()
    await p.waitForSelector('[data-sector]')
    for(const width of [360,1366]){
      await p.setViewportSize({width,height:800})
      const report=await p.evaluate(()=>{
        const issues=[]
        for(const def of logisCases){
          document.querySelector('[data-kind]').value=def.id
          document.querySelector('[data-new]').click()
          const dialog=document.querySelector('dialog')
          if(!document.querySelector('.case-form')||dialog.scrollWidth>dialog.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1)issues.push(def.id)
          closeModal()
        }
        return {forms:logisCases.length,modules:new Set(logisCases.map(d=>d.module)).size,issues}
      })
      console.log(width,report)
      assert.equal(report.modules,25)
      assert.deepEqual(report.issues,[])
    }
    await p.selectOption('[data-status]','review')
    assert.equal(await p.locator('.case-card').count(),2)
    await p.selectOption('[data-sector]','GRAND-LAHOU')
    assert.equal(await p.locator('.case-card').count(),1)
    const [download]=await Promise.all([p.waitForEvent('download'),p.click('[data-stats]')])
    const csv=require('node:fs').readFileSync(await download.path(),'utf8')
    assert.equal(csv.split('\n').length,26)
    assert.doesNotMatch(csv,/0701020304|PRIVE|GRAND-LAHOU/i)
    assert.match(csv,/Fiche client unique;0;1;0;0/)
    assert.deepEqual(errors,[])
    console.log('EX018 et EX499 · visas par secteur et export anonyme contrôlés.')
  }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
