// Chromium · mise à jour sans rechargement forcé et sans écriture sur disque.
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {readFile}=require('node:fs/promises')
const {join}=require('node:path')
const assert=require('node:assert/strict')
async function main(){
  const {versionedWorker}=await import('../shell-version.mjs')
  const script=await versionedWorker()
  const files=new Map()
  for(const path of Object.keys(JSON.parse(script.match(/const build=\/\* build \*\/(.*)\/\* end/)[1]).hashes))
    files.set(path,await readFile(join(__dirname,'../public',path)))
  let version='A',corrupt=false
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname
    const file=path==='/'?'/index.html':path
    const type=({js:'text/javascript',html:'text/html',css:'text/css',json:'application/json',webmanifest:'application/manifest+json'})[file.split('.').pop()]
    res.setHeader('Content-Type',type||'application/octet-stream')
    res.setHeader('Cache-Control','no-store')
    if(file==='/sw.js'){
      const hash=require('node:crypto').createHash('sha256').update(files.get('/index.html')).digest('hex')
      return res.end(script.replace(/"version":"[^"]+"/,'"version":"'+version+'"')
        .replace(/"\/index[.]html":"[a-f0-9]+"/,'"/index.html":"'+hash+'"'))
    }
    if(file.startsWith('/api/'))return res.end('{"demo":true}')
    if(corrupt&&file==='/app.js')return res.end('/* déploiement incomplet */')
    if(files.has(file))res.end(files.get(file));else res.writeHead(404).end()
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const url='http://127.0.0.1:'+server.address().port
  let browser
  try{
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const context=await browser.newContext({viewport:{width:375,height:812}})
    const page=await context.newPage()
    page.setDefaultTimeout(12000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('dialog',d=>d.dismiss())
    page.on('console',m=>{if(process.env.DEBUG_PWA)console.log(m.text().slice(0,100))})
    // Déclencher le vrai rappel périodique sans attendre une minute en CI.
    await page.addInitScript(()=>{
      const schedule=window.setInterval.bind(window)
      const callbacks=[]
      window.setInterval=(fn,ms,...args)=>{
        if(ms===60000)callbacks.push(()=>fn(...args))
        return schedule(fn,ms,...args)
      }
      window.tickMinute=async()=>{await Promise.all(callbacks.map(run=>run()))}
      window.addEventListener('DOMContentLoaded',()=>{
        navigator.serviceWorker.addEventListener('controllerchange',()=>window.claims=(window.claims||0)+1)
      })
    })
    await page.goto(url)
    await page.waitForFunction(()=>navigator.serviceWorker.controller)
    await page.waitForSelector('#signIn')
    await page.fill('#login-login','saisie conservée')
    await page.evaluate(()=>{
      const e=new Event('beforeinstallprompt',{cancelable:true})
      e.prompt=async()=>{window.prompted=true}
      e.userChoice=Promise.resolve({outcome:'dismissed'})
      dispatchEvent(e)
    })
    await page.click('[data-pwa-install]')
    assert.ok(await page.evaluate(()=>window.prompted))
    await page.click('[data-pwa-install]')
    await page.click('[data-return]')
    await page.evaluate(()=>{
      const e=new Event('beforeinstallprompt',{cancelable:true})
      e.prompt=async()=>{window.asked=true}
      e.userChoice=Promise.resolve({outcome:'dismissed'})
      dispatchEvent(e)
      window.requireWebInstall()
    })
    await page.click('dialog[open] [data-start]')
    await page.waitForSelector('dialog[open] [data-help]')
    assert.ok(await page.evaluate(()=>window.asked))
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('dialog[open] [data-help]').count(),1)
    await page.evaluate(()=>dispatchEvent(new Event('appinstalled')))
    await page.waitForSelector('dialog[open] [data-help]',{state:'detached'})
    version='B'
    corrupt=true
    const update=()=>page.evaluate(async()=>{
      const r=await navigator.serviceWorker.ready
      await r.update()
      const w=r.installing
      if(!w)return r.active.state
      return await new Promise(resolve=>{
        const done=()=>{if(['activated','redundant'].includes(w.state))resolve(w.state)}
        w.addEventListener('statechange',done)
        done()
      })
    })
    assert.equal(await update(),'redundant')
    assert.ok(await page.evaluate(()=>caches.has('logis-pro-shell-A')))
    assert.equal(await page.evaluate(()=>caches.has('logis-pro-shell-B')),false)
    version='C'
    corrupt=false
    // Premier onglet encore ouvert, sans controller à l’arrivée et sans actualisation.
    await page.evaluate(async()=>{
      window.claims=0
      const now=Date.now
      Date.now=()=>now()+60000
      try{await window.tickMinute()}finally{Date.now=now}
    })
    await page.waitForFunction(()=>window.claims===1)
    await page.waitForFunction(async()=>!(await caches.has('logis-pro-shell-A')))
    assert.ok(await page.evaluate(()=>caches.has('logis-pro-shell-C')))
    assert.equal(await page.inputValue('#login-login'),'saisie conservée')
    const keys=await page.evaluate(async()=>{
      await fetch('/api/auth/me')
      const cache=await caches.open('logis-pro-shell-C')
      return (await cache.keys()).map(x=>new URL(x.url).pathname)
    })
    assert.ok(keys.includes('/ocr/fra.traineddata')&&keys.includes('/install.js')&&!keys.some(k=>k.startsWith('/api/')))
    // Une seule actualisation explicite doit afficher le nouveau document.
    version='D'
    const index=files.get('/index.html').toString().replace('<html lang="fr">','<html lang="fr" data-deployment="D">')
    files.set('/index.html',Buffer.from(index))
    await page.reload({waitUntil:'domcontentloaded'})
    await page.waitForSelector('html[data-deployment="D"]',{state:'attached',timeout:50000})
    await page.context().setOffline(true)
    await page.reload({waitUntil:'domcontentloaded'})
    await page.waitForSelector('#login .loginRetry, #login [data-pwa-install]')
    // Une interruption n'efface ni le dernier déploiement complet ni la saisie.
    version='E'
    await page.evaluate(async()=>{window.claims=0;await window.tickMinute()})
    assert.ok(await page.evaluate(()=>caches.has('logis-pro-shell-D')))
    await page.evaluate(()=>{
      const field=document.createElement('textarea')
      field.id='unsaved'
      document.body.append(field)
      field.value='brouillon conservé'
    })
    await page.context().setOffline(false)
    await page.waitForFunction(()=>window.claims===1)
    assert.equal(await page.inputValue('#unsaved'),'brouillon conservé')
    assert.ok(await page.evaluate(()=>caches.has('logis-pro-shell-E')))
    // Deux onglets sur le même cache. Seul celui qui est vierge doit redémarrer.
    const idle=await page.context().newPage()
    idle.on('pageerror',e=>errors.push(e.message))
    await idle.goto(url)
    await idle.waitForSelector('#signIn')
    await idle.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
    version='F'
    files.set('/index.html',Buffer.from(index.replace('data-deployment="D"','data-deployment="F"')))
    await idle.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))
    await idle.waitForSelector('html[data-deployment="F"]',{state:'attached'})
    assert.equal(await page.inputValue('#unsaved'),'brouillon conservé')
    await idle.close()
    assert.deepEqual(errors,[])
    const other=await browser.newPage({serviceWorkers:'block',userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15'})
    await other.goto(url)
    await other.click('[data-pwa-install]')
    assert.match(await other.innerText('#installGuide strong'),/iPhone/)
    console.log('Installation, refus, guide iOS, déploiement partiel rejeté, détection automatique au premier plan et à la reconnexion, saisies et interface hors ligne vérifiés.')
  }finally{await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
