const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const path=require('node:path')
async function main(){
  const server=spawn(process.execPath,['server.mjs'],{cwd:path.resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const errors=[]
    // Chaque métier : seul son contenu est proposé, et chaque fiche ouvre un écran autorisé.
    for(const [button,kind,other] of [['#demoRental','locatif','foncier'],['#demoLand','foncier','locatif']]){
      const page=await (await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'})).newPage()
      page.setDefaultTimeout(15000)
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(m.type()==='error'&&/Content Security/.test(m.text()))errors.push(m.text())})
      await page.goto(url);await page.click(button);await page.waitForSelector('#side')
      await page.waitForFunction(()=>state?.service)
      const missing=await page.evaluate(kind=>LOGIS_GUIDE[kind].parties.flatMap(p=>p[1]).map(c=>c[1]).filter(r=>!(Object.hasOwn(nav,r)&&allows(r))),kind)
      assert.deepEqual(missing,[],kind+' : écran inaccessible')
      await page.evaluate(()=>help())
      await page.click('#dialog button:has-text("Démonstration vidéo")')
      await page.waitForSelector('#dialog video')
      assert.equal(await page.locator('#dialog video').getAttribute('src'),`/formation-${kind}.mp4`)
      assert.equal(await page.locator('[data-film]').count(),0)
      await page.evaluate(k=>openDemoVideo(k),other)
      assert.equal(await page.locator('#dialog video').getAttribute('src'),`/formation-${kind}.mp4`)
      await page.selectOption('#videoChapter',{index:4})
      await page.click('[data-guide]')
      await page.waitForURL(/guide\.html\?service=/)
      const id=await page.evaluate(k=>LOGIS_VIDEO[k].chapitres[4][0],kind)
      assert.ok(page.url().endsWith(`#${kind}/${id}`))
      assert.equal(await page.locator('#choix').isVisible(),false)
      await page.evaluate(k=>{location.hash=k+'/accueil'},other)
      await page.waitForFunction(k=>document.querySelector('#sommaire a[aria-current]')?.hash===`#${k}/accueil`,kind)
      await page.click('.outils .bouton')
      await page.waitForSelector('#side')
      await page.context().close()
    }
    // Page publique : recherche, progression, vidéo, test et impression.
    const page=await (await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'})).newPage()
    page.setDefaultTimeout(15000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(url+'/guide.html#locatif/encaisser')
    assert.equal(await page.locator('main h1').textContent(),'Encaisser un loyer')
    await page.fill('#recherche','DEPOT garantie')
    assert.ok(await page.locator('#sommaire a').count()<12)
    await page.fill('#recherche','zzz');assert.equal(await page.locator('#sommaire a').count(),0)
    await page.fill('#recherche','')
    for(const box of await page.locator('[data-step]').all())await box.check()
    assert.match(await page.locator('#compte').textContent(),/^1 fiche sur/)
    await page.reload();assert.equal(await page.locator('[data-step]:checked').count(),5)
    await page.click('[data-play]')
    if(await page.evaluate(()=>!!document.createElement('video').canPlayType('video/mp4; codecs="avc1.4D401F"'))){
      const at=await page.evaluate(()=>LOGIS_VIDEO.locatif.chapitres.find(c=>c[0]==='encaisser')[1])
      await page.waitForFunction(at=>{const v=document.querySelector('.ecran video');return v.currentTime>=at&&v.readyState>=2},at)
    }
    await page.goto(url+'/guide.html#foncier/quiz')
    const right=await page.evaluate(()=>LOGIS_GUIDE.foncier.quiz.map(q=>q[2]))
    for(const [n,k] of right.entries())await page.check(`input[name=q${n}][value="${k}"]`)
    assert.equal(await page.locator('#score').textContent(),'Résultat : 6 sur 6.')
    await page.emulateMedia({media:'print'})
    assert.equal(await page.locator('#papier article').count(),27)
    assert.ok(await page.locator('#papier').isVisible())
    await page.emulateMedia({media:'screen'})
    for(const width of [320,768,1280])for(const h of ['foncier/tableur','locatif/quiz']){
      await page.setViewportSize({width,height:800});await page.goto(url+'/guide.html#'+h)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),h+' déborde à '+width)
    }
    assert.deepEqual(errors,[])
    console.log('Mode d’emploi : séparation des métiers, écrans, recherche, étapes, vidéo, test et impression vérifiés')
  }finally{await browser?.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
