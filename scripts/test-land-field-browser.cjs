// Terrain · marche GPS et limites du lot sur la caméra, avec positions et capteurs commandés par le navigateur d’essai.
const assert=require('node:assert/strict'),{createServer}=require('node:http'),{once}=require('node:events'),{chromium}=require('playwright')
async function run(width){
  const {application}=await import('../server.mjs'),app=await application(':memory:'),http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
    const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',locale:'fr-FR',permissions:['geolocation','camera'],geolocation:{latitude:5.3702,longitude:-3.9402,accuracy:4}}),page=await context.newPage(),errors=[]
    page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message))
    const look=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/ter'+width+'-'+name+'.png'})}
    await page.goto('http://127.0.0.1:'+http.address().port);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')

    // Marche autour d’un carré de 60 m : 3 600 m² au sol, un point trop imprécis écarté.
    await page.evaluate(()=>go('foncier-carte'));await page.click('.lpi-bar [data-mode]')
    const place=(x,y,accuracy=4)=>page.evaluate(([x,y])=>landCore.fromUtm(395000+x,593000+y,30),[x,y]).then(([longitude,latitude])=>context.setGeolocation({longitude,latitude,accuracy})),count=()=>page.evaluate(()=>+document.querySelector('[data-panel] dd').textContent)
    await place(0,0);await page.click('[data-walk]');await page.locator('.lma-walk',{hasText:'Position suivie'}).waitFor();assert.equal(await count(),1)
    let n=1;for(const [x,y] of [[30,0],[60,0],[60,30],[60,60],[30,60],[0,60],[0,30]]){await page.waitForTimeout(4400);await place(x,y);n++;await page.waitForFunction(n=>+document.querySelector('[data-panel] dd').textContent===n,n)
      if(n===4){await place(400,400,80);await page.locator('.lma-walk',{hasText:'trop imprécise'}).waitFor();assert.equal(await count(),4)}}
    const text=await page.locator('[data-panel]').innerText(),area=Number(/([\d\s\u202f,]+) m²/.exec(text.slice(text.indexOf('Surface')))[1].replace(/[\s\u202f]/g,'').replace(',','.'));assert.ok(Math.abs(area-3600)<8,'surface '+area);assert.match(text,/Erreur probable/);assert.match(text,/± 4 m/)
    await page.locator('[data-panel]').scrollIntoViewIfNeeded();await look('marche')
    await page.click('[data-walk]');await page.locator('.lma-walk',{hasText:'arrêtée'}).waitFor();await place(200,200);await page.waitForTimeout(300);assert.equal(await count(),8)
    await page.click('[data-save=parcelles]');assert.match(await page.locator('dialog textarea[name=note],dialog [name=note]').inputValue(),/marche GPS au téléphone.*±.*levé/s);await page.evaluate(()=>closeModal())
    /* caméra */
    assert.deepEqual(errors,[]);console.log('Terrain · '+width+' px : vérifié')
  }finally{if(browser)await browser.close();http.close();app.store?.close?.()}
}
(async()=>{for(const w of [390,1366])await run(w);process.exit()})().catch(e=>{console.error(e);process.exit(1)})
