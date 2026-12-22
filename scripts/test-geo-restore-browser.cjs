// GEO060 : vérification préalable sur base isolée, sans remplacement des données.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')

async function main(){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
  try{
    const p=await browser.newPage({viewport:{width:320,height:900},serviceWorkers:'block'})
    const errors=[]
    p.on('pageerror',error=>errors.push(error.message))
    p.setDefaultTimeout(30000)
    await p.goto(url+'/#dashboard')
    await p.click('#demoButton')
    await p.waitForSelector('#side .navItem',{state:'attached'})
    await p.evaluate(()=>go('foncier'));await p.click('[data-home-tab=activites]')
    await p.fill('[data-land-hub] input','geo 60')
    await p.click('[data-land-code=GEO060]')
    await p.waitForSelector('#bk-verify-form')
    const exportJSON=async()=>{
      const download=p.waitForEvent('download')
      await p.click('#bk-dl-json')
      return readFileSync(await (await download).path())
    }
    const dryRun=async(buffer,status)=>{
      await p.setInputFiles('#bk-verify-form [name=file]',{name:'test.json',mimeType:'application/json',buffer})
      const response=p.waitForResponse(r=>r.url()===url+'/api/backup/restore')
      await p.click('#bk-verify-form button[type=submit]')
      const r=await response
      assert.equal(r.request().postDataJSON().mode,'dry-run')
      assert.equal(r.status(),status)
      return r.json()
    }
    const before=await exportJSON()
    await dryRun(before,200)
    await p.waitForSelector('#bk-restore-preview [data-geo-empty]')
    const geo=async()=> (await p.request.get(url+'/api/geo560')).json()
    const initial=await geo()
    const lotId=initial.lots[0].id
    const data={contour:[[-5,5],[-4.9998,5],[-4.9998,5.0002],[-5,5.0002]]}
    const add=async(kind,data)=>{
      const result=await p.request.post(url+'/api/geo560',{data:{kind,lotId,revision:(await geo()).revision,data}})
      assert.ok(result.ok(),kind+' '+result.status()+' '+(await result.json()).error)
    }
    await add('map',data)
    await add('files',{action:'register',label:'Plan de test',lotIds:[lotId],files:[{name:'Plan.pdf',size:832,sha256:'a'.repeat(64)}]})
    const after=await geo()
    const snapshot=await exportJSON()
    const report=await dryRun(snapshot,200)
    const panel=p.locator('#bk-restore-preview [data-geo-control]')
    await panel.waitFor()
    assert.match(await panel.innerText(),/GEO060/)
    for(const [key,n] of Object.entries({events:2,contours:1,links:1})){
      assert.equal(report.geo560[key],n)
      assert.equal(await panel.locator('[data-geo-'+key+']').innerText(),String(n))
    }
    assert.equal(await panel.locator('code').innerText(),report.geo560.witness)
    for(const width of [320,1366]){
      await p.setViewportSize({width,height:900})
      assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1))
      if(process.env.EX_RESULTS){
        await p.waitForFunction(()=>!document.querySelector('#toasts>*'))
        await panel.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
        await panel.screenshot({path:join(process.env.EX_RESULTS,'geo060-'+width+'.png')})
      }
    }
    assert.ok(await p.locator('#bk-do-replace').isDisabled())
    await dryRun(before,409)
    await p.waitForSelector('#bk-restore-preview [role=alert]')
    assert.equal(await panel.count(),0)
    assert.equal(await p.locator('#bk-do-replace').count(),0)
    assert.equal((await geo()).revision,after.revision)
    assert.deepEqual(errors,[])
    console.log('GEO060 OK · accès tableau de bord, archive vide, 2 événements, 1 contour et 1 lien vérifiés à 320 et 1366 px. Archive obsolète refusée sans écriture.')
  }finally{await browser.close();server.close();app.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
