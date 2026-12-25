// Le navigateur peut fermer la base locale (veille, manque de place). La file doit la rouvrir sans rien perdre.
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
    const page=await browser.newPage({viewport:{width:390,height:844}})
    page.setDefaultTimeout(15000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    // Garder chaque connexion ouverte pour pouvoir la fermer comme le ferait le navigateur.
    await page.addInitScript(()=>{
      const open=IDBFactory.prototype.open
      window.opened=[]
      IDBFactory.prototype.open=function(...args){
        const request=open.apply(this,args)
        request.addEventListener('success',()=>window.opened.push(request.result))
        return request
      }
      window.cut=()=>{for(const db of window.opened)db.close();window.opened=[]}
    })
    await page.goto(url+'/#visits')
    await demoLogin(page)
    await page.waitForSelector('#viResults')
    await page.waitForFunction(()=>navigator.serviceWorker.controller&&sessionStorage.getItem('logis_offline_session_v1'))
    const visit=await page.evaluate(()=>{sessionStream?.close();return state.visits.find(x=>Number.isSafeInteger(x.revision))})
    assert.ok(visit,'Visite initiale avec révision')
    await page.context().setOffline(true)

    // Saisir, relire et copier juste après une fermeture : chaque accès rouvre la base.
    await page.evaluate(()=>cut())
    await page.evaluate(row=>logisOffline.submitField('visits',{...row,notes:'Saisie après veille'},row.id,'Visite'),visit)
    await page.evaluate(()=>cut())
    const kept=await page.evaluate(()=>logisOffline.listOutbox())
    assert.equal(kept.length,1)
    assert.equal(kept[0].data.notes,'Saisie après veille')
    await page.evaluate(()=>cut())
    assert.equal((await page.evaluate(()=>logisOffline.cacheState())).storage,'indexeddb')
    await page.evaluate(()=>cut())
    assert.ok((await page.evaluate(()=>logisOffline.loadCachedState())).state)

    // Fermeture pendant l’attente du réseau : l’envoi part une seule fois, sans message d’échec.
    await page.evaluate(()=>{window.messages=[];const show=toast;toast=(...a)=>{messages.push(a[0]);return show(...a)};cut()})
    await page.context().setOffline(false)
    await page.waitForFunction(async()=>(await logisOffline.listOutbox())[0]?.status==='synced')
    const seen=await page.evaluate(async id=>({messages,rows:(await logisOffline.listOutbox()).length,notes:(await api('state')).visits.find(x=>x.id===id).notes}),visit.id)
    assert.deepEqual(seen.messages.filter(m=>/impossible|closing|database/i.test(m)),[])
    assert.equal(seen.rows,1)
    assert.equal(seen.notes,'Saisie après veille')

    // Carte des relevés : même reprise, avec sa propre clé.
    const map=await page.evaluate(async()=>{
      const account={...sessionUser},user={id:account.id,role:account.role,restrictions:account.restrictions}
      const data={user,lots:[],records:[],status:{},developments:[{id:1,name:'Essai',city:'Abidjan'}],revision:'r1',syncedAt:'2026-12-25',today:'2026-12-25'}
      const saved=await geoconflict.cache(account,data)
      cut()
      const read=await geoconflict.offline(account)
      cut()
      return [saved,read?.revision,await geoconflict.cache(account,{...data,revision:'r2'}),(await geoconflict.offline(account))?.revision]
    })
    assert.deepEqual(map,[true,'r1',true,'r2'])

    // Base réellement supprimée par le navigateur : une nouvelle saisie reste lisible après rechargement.
    const cdp=await page.context().newCDPSession(page)
    await cdp.send('Storage.clearDataForOrigin',{origin:url,storageTypes:'indexeddb'})
    await page.context().setOffline(true)
    const row=await page.evaluate(id=>state.visits.find(x=>x.id===id),visit.id)
    await page.evaluate(row=>logisOffline.submitField('visits',{...row,notes:'Après nettoyage'},row.id,'Visite'),row)
    await page.evaluate(()=>logisOffline.cacheState())
    await page.reload({waitUntil:'domcontentloaded'})
    await page.waitForSelector('#viResults')
    const after=await page.evaluate(()=>logisOffline.listOutbox())
    assert.deepEqual(after.map(x=>x.data.notes),['Après nettoyage'])
    assert.deepEqual(errors,[])
    console.log('Base locale fermée par le navigateur : saisie, lecture, copie et envoi repris sans perte.')
  }finally{
    await browser?.close()
    server.kill()
  }
}
run().catch(error=>{console.error(error);process.exitCode=1})
