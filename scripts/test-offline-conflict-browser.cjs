// EX490, EX492 · deux postes, même agence, stockage réel et arbitrage après reconnexion.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')
async function run(){
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[]
    async function connect(requireCache=false){
      const p=await browser.newPage({viewport:{width:390,height:844}})
      p.setDefaultTimeout(15000)
      p.on('pageerror',e=>errors.push(e.message))
      await p.goto(url+'/#visits')
      await demoLogin(p)
      await p.waitForSelector('#viResults')
      if(requireCache)await p.waitForFunction(()=>navigator.serviceWorker.controller&&sessionStorage.getItem('logis_offline_session_v1'))
      return p
    }
    const first=await connect(true)
    const second=await connect()
    const visit=await first.evaluate(()=>state.visits.find(x=>Number.isSafeInteger(x.revision)))
    assert.ok(visit,'Visite initiale avec révision')
    // Isoler la résolution de conflit du flux événementiel optionnel.
    await first.evaluate(()=>sessionStream.close())
    await first.context().setOffline(true)
    await first.evaluate(row=>logisOffline.submitField('visits',{...row,notes:'Version du terrain'},row.id,'Visite'),visit)
    await second.evaluate(row=>save('visits',{...row,notes:'Version du bureau'},row.id),visit)
    // Laisser la fenêtre ouverte pendant la reprise. Le conflit doit apparaître
    // sans fermer et rouvrir la liste manuellement.
    await first.evaluate(()=>mySyncStatus())
    assert.match(await first.innerText('[data-mine]'),/En attente/)
    await first.context().setOffline(false)
    await first.waitForSelector('[data-mine] [data-compare]').catch(async error=>{console.error(await first.innerText('#modalBody'),errors);throw error})
    assert.match(await first.innerText('[data-mine]'),/Anomalie la plus ancienne/)
    await first.click('[data-mine] [data-compare]')
    await first.waitForSelector('[data-choice=remote]')
    const texts=await first.locator('#modalBody textarea').evaluateAll(rows=>rows.map(r=>r.value))
    assert.match(texts[0],/Version du terrain/)
    assert.match(texts[1],/Version du bureau/)
    await first.click('[data-choice=remote]')
    await first.waitForSelector('dialog[open]',{state:'hidden'})
    const result=await first.evaluate(async id=>{
      const copy=await logisOffline.loadCachedState()
      const notes=s=>s.visits.find(x=>x.id===id).notes
      return [notes(state),notes(copy.state),(await logisOffline.listOutbox())[0].status]
    },visit.id)
    assert.deepEqual(result,['Version du bureau','Version du bureau','synced'])
    await first.context().setOffline(true)
    await first.reload({waitUntil:'domcontentloaded'})
    await first.waitForSelector('#viResults')
    assert.equal(await first.evaluate(id=>state.visits.find(x=>x.id===id).notes,visit.id),'Version du bureau')
    assert.deepEqual(errors,[])
    console.log('EX490 EX492 · conflit de visite, ancienneté, choix distant et relecture hors ligne validés.')
  }finally{await browser?.close();server.kill()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
