// Imagerie et relief · parcours complet à deux largeurs, avec de vraies réponses enregistrées (fixtures/terre).
const assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{gunzipSync}=require('node:zlib'),{join}=require('node:path'),{createServer}=require('node:http'),{once}=require('node:events'),{chromium}=require('playwright')
const real=JSON.parse(gunzipSync(readFileSync(join(__dirname,'../fixtures/terre/akouedo.json.gz'))))
async function run(width){
  const {application}=await import('../server.mjs'),app=await application(':memory:'),http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR'}),page=await context.newPage(),errors=[],asked=[];let broken=false
    page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/api/land-earth?*',route=>{
      const key=route.request().url().split('?')[1];asked.push(key);if(broken)return route.fulfill({status:502,json:{error:'La source d’images ne répond pas. Réessayez plus tard.'}})
      return route.fulfill({json:real[key]||(assert.match(key,/what=clear/),{scene:null,total:0})})
    })
    const idle=()=>page.waitForFunction(()=>{const s=document.querySelector('.le [data-status]');return s&&!s.textContent}),press=async s=>{await page.click(s);await page.waitForTimeout(80);await idle()}
    const look=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/ciel'+width+'-'+name+'.png',fullPage:true})}
    const file=async s=>{const [d]=await Promise.all([page.waitForEvent('download'),page.click(s)]);return readFileSync(await d.path())}
    await page.goto('http://127.0.0.1:'+http.address().port);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    await page.evaluate(()=>go('foncier-imagerie'));await page.waitForSelector('.le');assert.equal(asked.length,0,'aucune requête avant un geste')

    await press('[data-annual]');assert.ok(await page.locator('.le-years canvas').count()>=9)
    if(await page.locator('[name=year]').inputValue()!=='2026')await page.selectOption('[name=year]','2026')
    await press('[data-list]');assert.ok(await page.locator('.le-dates li').count()>5);await page.locator('[name=clearOnly]').uncheck();assert.ok(await page.locator('.le-dates li').count()>50);await page.locator('[name=clearOnly]').check()
    await press('.le-years button');await page.waitForSelector('.le-one canvas');await look('images')
    assert.equal((await file('[data-export-one]')).subarray(1,4).toString(),'PNG')
    await press('[data-extremes]');await page.waitForSelector('.le-table');assert.match(await page.locator('.le-table').innerText(),/NDVI/);await look('compare')
    await page.locator('[name=split]').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.evaluate(()=>document.querySelector('.le-split').style.getPropertyValue('--at')),'51%')
    assert.equal((await file('[data-export-pair]')).subarray(1,4).toString(),'PNG')
    await page.click('[data-record]');await page.waitForFunction(()=>[...document.querySelectorAll('textarea')].some(t=>/à vérifier sur le terrain/.test(t.value)));await look('constat')
    await page.evaluate(()=>go('foncier-imagerie'));await page.waitForSelector('.le')

    await page.click('[data-sky=relief]');await page.fill('[name=rain]','80');await page.fill('[name=runoff]','2');await press('[data-relief] .btn');await page.getByText('entre 0 et 1.').waitFor()
    await page.fill('[name=runoff]','0,6');await press('[data-relief] .btn');await page.waitForSelector('[data-layer]');assert.match(await page.locator('.ls-facts').innerText(),/73,2/);await look('altitudes')
    for(const k of ['eaux','pentes']){await page.click(`[data-layer=${k}]`);await look(k)}
    assert.match((await file('[data-dxf]')).toString(),/COURBES/);assert.match((await file('[data-points]')).toString(),/Longitude/);assert.match((await file('[data-curves]')).toString(),/Altitude/)
    // Surveillance : réglage, vérification demandée sur deux vraies images, constat au registre.
    await page.clock.setFixedTime(new Date('2026-01-30T10:00:00Z'));await page.route('**/api/land-earth?*',route=>{const q=new URL(route.request().url()).searchParams,key=q.get('what')==='clear'?Object.keys(real).find(k=>k.startsWith('what=clear')&&k.includes('year='+q.get('year')+'&')):route.request().url().split('?')[1];return route.fulfill({json:real[key]||{scene:null}})})
    await page.click('[data-sky=veille]');await page.locator('[data-watch] [name=seuil]').fill('50');await page.click('[data-watch-save]');await page.getByText('Seuil de 100 m² au moins').waitFor()
    await page.locator('[data-watch] [name=seuil]').fill('100');await page.selectOption('[data-watch] [name=depuis]','2017');await page.click('[data-watch-save]');await page.waitForFunction(()=>!landGrid.pending()&&landGrid.ctx().rows('surveillances').some(w=>w.id>0))
    await page.click('[data-watch-now]');await page.waitForFunction(()=>landGrid.ctx().rows('surveillances')[0]?.passage==='2026-01-30'&&!landGrid.pending());await page.locator('.ls-facts',{hasText:'30'}).waitFor();await look('surveillance')
    const seen=await page.evaluate(()=>({w:landGrid.ctx().rows('surveillances')[0],c:landGrid.ctx().rows('constats')}));assert.match(seen.w.image,/20260128/);assert.equal(seen.c.length,1);assert.match(seen.c[0].images,/20171201.*20260128/)
    console.log('Surveillance · '+seen.w.bilan);await page.click('[data-watch-stop]');await page.waitForFunction(()=>!landGrid.pending()&&!landGrid.ctx().rows('surveillances')[0].active);await page.click('[data-sky=relief]')
    await page.unroute('**/api/land-earth?*');await page.route('**/api/land-earth?*',r=>r.fulfill({status:502,json:{error:'La source d’images ne répond pas. Réessayez plus tard.'}}));broken=true;await page.selectOption('[name=size]','4000');await press('[data-relief] .btn');await page.getByText('ne répond pas').waitFor();assert.equal(await page.locator('.ls-facts').count(),0)
    assert.deepEqual(errors,[])
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
const only=Number(process.env.WIDTH)||0
Promise.all([1366,390].filter(w=>!only||w===only).map(run)).then(()=>console.log('Imagerie et relief : ok')).catch(e=>{console.error(e);process.exit(1)})
