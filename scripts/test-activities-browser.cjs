const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
async function main(){
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(45000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
    page.setDefaultTimeout(30000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(url+'/#dashboard')
    await page.click('#demoButton')
    await page.waitForSelector("[data-activities] [data-all]")
    await page.click('[data-activities] [data-all]')
    // Une agence mixte ouvre d’abord les opérations de l’espace courant.
    const near=await page.locator('[data-ex]').count()
    assert.ok(near>100&&near<500,String(near))
    assert.equal(await page.locator('[data-geo-activity]').count(),0)
    await page.check('.act-wide input')
    const count=await page.locator('[data-ex]').count()
    assert.equal(count,500)
    assert.equal(await page.locator('[data-geo-activity]').count(),60)
    assert.equal(await page.evaluate(()=>document.querySelector('#dialog').scrollWidth<=document.querySelector('#dialog').clientWidth+2),true)
    const result=await page.evaluate(async()=>{
      const matrix=[]
      for(const service of ['rental','land','both']){
        for(const role of ['superadmin','manager','agent','foncier','viewer','comptable','caisse','juriste','inspecteur']){
          const original=[state,sessionUser]
          state={...state,service,transactionOnly:service==='land',caseFiles:['manager','superadmin'].includes(role)?state.caseFiles:undefined}
          sessionUser={...sessionUser,role}
          const rows=logisActivities.catalogue()
          const all=logisActivities.dashboardEntries()
          const codes=new Set(all.map(e=>e.id))
          if(codes.size!==all.length)throw Error('Doublon '+service+' '+role)
          if(service==='rental'&&all.some(x=>x.geo||x.draftOnly))throw Error('Accès foncier en locatif')
          if(service!=='rental'){
            for(const e of logisLandDashboard.catalogue()){
              if(!!logisLandDashboard.access(e)!==codes.has(e.id))throw Error('Écart '+role+' '+service+' '+e.id)
            }
          }
          matrix.push({service,role,accessible:[...codes],ids:rows.map(r=>r.id),cases:rows.filter(r=>r.caseType).length})
          ;[state,sessionUser]=original
        }
      }
      const checked=[]
      for(const e of logisExCatalog.filter(x=>x.caseType)){
        logisActivities.browse(e.id)
        const b=document.querySelector('[data-ex="'+e.id+'"]')
        if(!b)throw Error('Activité absente '+e.id)
        b.click()
        const form=document.querySelector('#dialog[open] .case-form')
        const def=caseTools.find(e.caseType)
        if(!form||!form.elements.linkedId||!form.onsubmit||document.querySelector('#modalTitle').textContent!==def.title)
          throw Error(e.id+' · '+e.caseType+' formulaire incorrect '+document.querySelector('#modalTitle').textContent)
        if(!form.previousElementSibling?.matches('.act-context')||!form.previousElementSibling.textContent.includes(e.id))throw Error(e.id+' · contexte de la fiche manquant')
        for(const [name] of def.fields)if(!form.elements.namedItem(name))throw Error(e.id+' · champ absent '+name)
        checked.push(e.id)
      }
      closeModal()
      return {checked,matrix}
    })
    assert.equal(result.checked.length,429)
    for(const {role,service,ids,cases} of result.matrix){
      assert.ok(ids.length>0)
      if(!['superadmin','manager'].includes(role))assert.equal(cases,0)
      if(service==='rental')assert.ok(!ids.includes('EX201')&&!ids.includes('EX305'))
      if(service==='land')assert.ok(!ids.includes('EX361')&&!ids.includes('EX415'))
    }
    await page.setViewportSize({width:1366,height:850})
    const tools=await page.evaluate(()=>logisExCatalog.filter(e=>e.key).map(e=>[e.id,e.key]))
    const opened=[]
    for(const [id,key] of tools){
      if(!await page.locator('[data-all]').count()){
        await page.evaluate(()=>go('dashboard'))
        await page.waitForSelector('[data-activities] [data-all]')
      }
      await page.evaluate(id=>logisActivities.browse(id),id)
      await page.locator('[data-ex="'+id+'"]').evaluate(b=>b.click())
      await page.waitForFunction(()=>!document.querySelector('#dialog[open] .act-browser'),null,{timeout:15000}).catch(()=>{throw Error(id+' · accès bloqué '+key)})
      await page.waitForFunction(()=>document.querySelector('#dialog[open]')||page!=='dashboard')
      if(await page.locator('#dialog[open]').count())await page.evaluate(()=>closeModal())
      else await page.evaluate(()=>go('dashboard'))
      await page.waitForSelector('[data-activities] [data-all]')
      opened.push(id)
    }
    assert.equal(new Set([...result.checked,...opened]).size,500)
    assert.deepEqual(errors,[])
    if(process.env.EX_EVIDENCE)require('node:fs').writeFileSync(process.env.EX_EVIDENCE,JSON.stringify({...result,opened},null,2))
    console.log('500 accès vérifiés, 429 ouvertures de formulaires et 71 outils ou sélecteurs. Filtrage de 9 profils sur 3 services.')
  }finally{await browser?.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
