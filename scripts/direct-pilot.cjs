// Exécuter avec Playwright et Chromium. La base temporaire reste en mémoire.
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),assert=require('node:assert/strict')
const demoLogin=require('./demo-login.cjs')
;(async()=>{
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(45000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(url)
    await demoLogin(p)
    const launch=async id=>{
      await p.fill('[data-activities] input',id)
      await p.press('[data-activities] input','Enter')
      await p.click('[data-ex='+id+']')
    }
    await launch('EX483')
    const {project,bytes}=await p.evaluate(()=>{
      const project=state.developments.find(d=>logisLand.balance(d,state.lots.filter(l=>l.developmentId===d.id)).residual>=50)
      const values=[['Îlot','Lot','Surface','Prix','Référence cadastrale'],['00045','00078','50','2000000','000198']]
      const rows=values.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t>'+v+'</t></is></c>').join('')+'</row>').join('')
      const bytes=fflate.zipSync({
        'xl/workbook.xml':fflate.strToU8('<workbook xmlns:r="urn:rel"><sheets><sheet r:id="sheet1"/></sheets></workbook>'),
        'xl/_rels/workbook.xml.rels':fflate.strToU8('<Relationships><Relationship Id="sheet1" Target="worksheets/sheet1.xml"/></Relationships>'),
        'xl/worksheets/sheet1.xml':fflate.strToU8('<worksheet><sheetData>'+rows+'</sheetData></worksheet>')
      })
      return {project:project.id,bytes:[...bytes]}
    })
    await p.selectOption('[data-lot-import] [data-project]',String(project))
    await p.setInputFiles('[data-lot-import] [data-source]',{name:'lots.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(bytes)})
    await p.waitForFunction(()=>!document.querySelector('[data-lot-import] [data-submit]').disabled||document.querySelector('[data-notice]').textContent)
    assert.equal(await p.innerText('[data-lot-import] [data-notice]'),'')
    const reply=p.waitForResponse(r=>r.url().endsWith('/api/lots/import'))
    await p.click('[data-lot-import] [data-submit]')
    const result=await (await reply).json()
    assert.equal(result.count,1,result.error)
    await p.reload()
    await p.waitForSelector('[data-activities]')
    const synced=await p.evaluate(()=>state.lots.filter(l=>l.number==='00078'&&l.blockCode==='00045'&&l.cadastralRef==='000198'))
    assert.equal(synced.length,1)
    assert.equal(synced[0].developmentId,project)
    console.log('EX483 OK')
    await p.evaluate(async()=>{
      for(const sector of ['Grand-Lahou','Abidjan']){
        await save('caseFiles',{linkedId:1,caseType:'clientProfile',stage:'review',reviewSector:sector,evidence:'PRIVE',details:{mobile:'0701020304',purpose:'Visite d’achat',identity:'Non demandée'}})
      }
    })
    await p.click('[data-activities] [data-review]')
    assert.equal(await p.locator('[data-pending]').count(),2)
    await p.locator('[data-pending]').first().click()
    assert.equal(await p.inputValue('.case-form [name=evidence]'),'PRIVE')
    assert.ok(await p.isDisabled('.case-form [value=approved]'))
    await p.click('#dismiss')
    await launch('EX499')
    await p.selectOption('[data-sector]','GRAND-LAHOU')
    const [download]=await Promise.all([p.waitForEvent('download'),p.click('[data-stats]')])
    const csv=require('node:fs').readFileSync(await download.path(),'utf8')
    assert.equal(csv.split('\n').length,26)
    assert.doesNotMatch(csv,/0701020304|PRIVE|GRAND-LAHOU/i)
    assert.match(csv,/Fiche client unique;0;1;0;0/)
    for(const c of await p.evaluate(()=>state.contacts))for(const k of ['name','phone'])if(c[k]?.length>=5)assert.ok(!csv.includes(c[k]))
    console.log('EX499 OK')
    assert.deepEqual(errors,[])
  }finally{await browser?.close();server.kill()}
})()
