// Environnement du terrain, limites ouvertes et suggestions · parcours complet à deux largeurs.
// La réponse des bâtiments et voies est une vraie réponse enregistrée ; DIRECT=1 interroge Overture Maps.
const assert=require('node:assert/strict')
const {readFileSync,writeFileSync}=require('node:fs')
const {join}=require('node:path')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {chromium}=require('playwright')
const FIX=join(__dirname,'../fixtures/overture/reponse-cocody.json')

async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port,errors=[]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await(await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',locale:'fr-FR'})).newPage()
    page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
    let down=false
    await page.route('**/api/land-around*',async r=>down?r.fulfill({status:504,contentType:'application/json',body:JSON.stringify({error:'Overture Maps est injoignable depuis ce serveur.'})}):process.env.DIRECT?r.continue():r.fulfill({contentType:'application/json',body:readFileSync(FIX)}))
    if(process.env.RECORD)page.on('response',async r=>{if(r.url().includes('land-around?')&&r.ok())writeFileSync(FIX,await r.body())})
    const look=async name=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/a'+width+'-'+name+'.png',fullPage:true})
    }
    const box='dialog[open] ',saved=()=>page.waitForFunction(()=>!landGrid.pending()),rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s)
    await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')

    // 1 · Un terrain réel dans Cocody, dont la fiche indique une autre commune.
    await page.evaluate(()=>landGrid.add('parcelles',[landSheets.clean('parcelles',{designation:'Terrain essai environnement',commune:'Bouaké',contour:landGeo.contour([[-3.9803,5.3598],[-3.9799,5.3598],[-3.9799,5.3602],[-3.9803,5.3602]]),lat:5.36,lon:-3.9801})]));await saved()
    const id=(await rows('parcelles')).find(r=>r.designation==='Terrain essai environnement').id
    await page.evaluate(n=>landAround.show(n),id)
    await page.getByText('mais la fiche indique Bouaké').first().waitFor();const facts=await page.locator('[data-group=admin]').innerText()
    assert.match(facts,/Cocody/);assert.match(facts,/Département\s+Abidjan/);assert.match(facts,/Open Admin Data/);assert.match(facts,/CNTIG/);assert.match(facts,/Lieux : © contributeurs OpenStreetMap.*version 2026/);assert.equal(await page.locator('[data-plot]').inputValue(),String(id));await look('avant')

    // 2 · Recherche, distances, sources et réserve.
    await page.click('[data-search]');await page.waitForSelector('.lar-plan',{timeout:30000})
    for(const g of ['batiments','voies','eau','reseau','sensible','equipement'])assert.equal(await page.locator(`[data-group=${g}]`).count(),1,g)
    const text=await page.locator('.lar-source').innerText();assert.match(text,/OpenStreetMap/);assert.match(text,/ODbL/);assert.match(text,/ne prouve rien/)
    assert.match(await page.locator('[data-group=voies]').innerText(),/Voie revêtue la plus proche dans la source : (\d|Sur place)/)
    assert.ok(await page.locator('.lar-plan .bat').getAttribute('d'));await look('resultats')
    const before=await page.locator('[data-group=equipement] li').count();await page.click('[data-more=equipement]');assert.ok(await page.locator('[data-group=equipement] li').count()>before);await page.click('[data-more=equipement]')
    await page.click('[data-plan="1"]');await page.waitForSelector('.lar-plan')
    for(const b of await page.locator('.lpi button.btn:visible,.lpi select:visible').all()){const r=await b.boundingBox();assert.ok(r.height>=43.5,'zone tactile '+await b.innerText())}

    // 3 · Enregistrer un cours d’eau, puis une voie, avec leur source.
    const water=page.locator('[data-group=eau] li',{has:page.locator('[data-keep]')}).first();await water.locator('[data-keep]').click();await page.waitForSelector(box+'form')
    assert.match(await page.inputValue(box+'[name=source]'),/Overture Maps 2026.*ODbL/);await look('zone');await page.click(box+'button.primary');await saved()
    await page.locator('[data-group=eau]').getByText('Enregistré',{exact:true}).first().waitFor()
    const zone=(await rows('zones')).find(z=>/Overture/.test(z.source||''));assert.ok(['Cours d’eau','Domaine maritime ou lagunaire','Autre servitude'].includes(zone.nature));assert.match(zone.note,/OpenStreetMap [nwr]\d+/);assert.ok(zone.contour.split('\n').length>=2)
    await page.locator('[data-group=voies] [data-keep]').first().click();await page.waitForSelector(box+'form');await page.click(box+'button.primary');await saved()
    const road=(await rows('zones')).filter(z=>/Overture/.test(z.source||'')).find(z=>['Piste rurale','Emprise de voie'].includes(z.nature));assert.equal(road.forme,'Ligne')
    await page.locator('[data-group=equipement] [data-keep]').first().click();await page.waitForSelector(box+'form');await page.click(box+'button.primary');await saved()
    assert.ok((await rows('reperes')).some(r=>/Overture/.test(r.source||'')&&r.commune==='Cocody'))

    // 4 · Une panne d’Overture laisse les autres données à l’écran et se dit.
    down=true;await page.selectOption('[data-radius]','500');await page.click('[data-search]');await page.getByText('Overture Maps est injoignable depuis ce serveur.').waitFor()
    assert.equal(await page.locator('[data-group=batiments]').count(),0);assert.equal(await page.locator('[data-group=eau]').count(),1);await look('panne')

    // 5 · Carte : limites et villages à la demande, avec attribution.
    await page.click('[data-map]');await page.waitForSelector('svg[data-map]');assert.equal(await page.locator('.ref path').count(),await page.evaluate(()=>landRef.data?3:0))
    await page.click('.lma-stack summary');await page.check('[data-layer=limites]');await page.check('[data-layer=lieux]')
    for(let i=0;i<6;i++)await page.click('[data-zoom="-1"]')
    await page.locator('.lma-src').waitFor();assert.match(await page.locator('.lma-src').innerText(),/CNTIG.*Sans valeur officielle/s);assert.ok((await page.locator('.ref path').first().getAttribute('d')).length>200);await look('carte')
    await page.locator('[data-around]').click();await page.waitForSelector('[data-search]')

    // 6 · Contrôle cadastral et suggestions du registre.
    await page.evaluate(n=>landCadastre.show('parcelles',n),id);await page.getByText('Commune et position').waitFor()
    await page.evaluate(()=>landPilot.create('ruraux',{reference:'CF-ESSAI'}));await page.waitForSelector(box+'[name=sousprefecture]')
    await page.fill(box+'[name=sousprefecture]','Tiébis');await page.locator('#tb-list [role=option]',{hasText:'Tiébissou'}).first().click();assert.equal(await page.inputValue(box+'[name=sousprefecture]'),'Tiébissou')
    // Une saisie libre reste telle quelle, même si un village commence pareil.
    await page.fill(box+'[name=village]','Yaak');await page.locator('#tb-list [role=option]',{hasText:'Yaakro'}).first().waitFor();await look('suggestions');await page.press(box+'[name=village]','Enter');assert.equal(await page.inputValue(box+'[name=village]'),'Yaak')
    await page.click(box+'button.primary');await saved();const rural=(await rows('ruraux')).find(r=>r.reference==='CF-ESSAI');assert.deepEqual([rural.village,rural.sousprefecture],['Yaak','Tiébissou'])
    assert.deepEqual(errors,[])
    console.log('Environnement du terrain conforme à '+width+' px')
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
(async()=>{for(const w of (process.env.WIDTHS||'1366,390').split(',').map(Number))await run(w)})().catch(e=>{console.error(e);process.exitCode=1})
