// Contrôle cadastral et carte foncière · constats, consultation consignée, import, mesure, guidage et exports.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {readFileSync}=require('node:fs')

async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',permissions:['geolocation'],geolocation:{latitude:5.3700,longitude:-3.9402,accuracy:6}})
    const page=await context.newPage(),errors=[],asked=[]
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
    await page.route('https://tile.openstreetmap.org/**',r=>{asked.push(r.request().url());return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#dfe8d8"/></svg>'})})
    await page.goto('http://127.0.0.1:'+http.address().port)
    await page.click('#demoLand')
    await page.waitForSelector('[data-pilot=foncier-cadastre]')
    const saved=()=>page.waitForFunction(()=>!landGrid.pending())
    const wide=async where=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),where+' déborde à '+width)
    const shot=n=>process.env.SHOTS?page.screenshot({animations:'disabled',path:process.env.SHOTS+'/'+width+'-'+n+'.png',fullPage:true}):null
    await wide('accueil');await shot('accueil')

    // Un import doit fonctionner sans avoir ouvert le tableur auparavant.
    await page.evaluate(()=>landCadastre.import());await page.setInputFiles('[type=file]',{name:'ecole.geojson',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({type:'Feature',properties:{nom:'Essai direct'},geometry:{type:'Point',coordinates:[-3.9,5.4]}}))})
    await page.selectOption('[name=nature]','École');await page.click('.lca-import form .primary');await saved()
    assert.ok(await page.evaluate(()=>state.landRows.some(r=>r.sheet==='reperes'&&r.cells.nom==='Essai direct')))
    await page.evaluate(()=>{landMap.reset();landCadastre.show('parcelles',null);go('foncier')});await page.waitForSelector('[data-pilot=foncier-cadastre]')

    // Contrôle d’un terrain : chevauchement calculé et portail indiqué.
    await page.click('[data-pilot=foncier-cadastre] [data-go]')
    await page.waitForSelector('[data-list] article');await wide('liste');await shot('liste')
    await page.fill('.lpi [type=search]','songon 7 bis')
    assert.equal(await page.locator('[data-list] article:visible').count(),1)
    await page.locator('[data-list] article:visible [data-open]').last().click()
    await page.locator('.lca-checks',{hasText:'Chevauche une autre parcelle'}).waitFor()
    assert.match(await page.locator('.lca-checks').innerText(),/Parcelle Songon 7 · 72/)
    assert.equal(await page.locator('.lca-services a[href="https://sigfu.gouv.ci"]').getAttribute('rel'),'noopener noreferrer')
    // Eau et aires protégées lues dans les données ouvertes embarquées.
    await page.locator('.lca-checks',{hasText:'Mer et lagune'}).waitFor();assert.match(await page.locator('.lca-checks').innerText(),/forêts classées/)
    await wide('fiche');await shot('fiche')
    // Une consultation consignée devient un constat et ne se modifie plus.
    await page.locator('.lca-services li',{hasText:'Conservation foncière'}).locator('[data-log]').click()
    assert.equal(await page.inputValue('dialog[open] [name=plateforme]'),'Conservation foncière')
    await page.selectOption('dialog[open] [name=resultat]','Discordance')
    await page.evaluate(()=>document.querySelector('dialog[open] form').requestSubmit());await saved()
    await page.locator('.lca-checks li',{hasText:'Conservation foncière'}).getByText('Discordance').waitFor()
    assert.ok(await page.evaluate(()=>landSheets.sheets.verifications.locked(landGrid.ctx().rows('verifications').at(-1))))
    for(const tab of ['lots','developments']){
      await page.click('[data-tab='+tab+']');await page.locator('[data-list] [data-open]').first().click()
      await page.waitForSelector('.lca-checks li');await wide(tab);await shot(tab)
    }

    // Import d’une zone GeoJSON qui recouvre une parcelle : l’alerte apparaît aussitôt.
    await page.click('[data-tab=import]')
    const ring=await page.evaluate(()=>[[395815,593650],[395830,593650],[395830,593690],[395815,593690],[395815,593650]].map(p=>landCore.fromUtm(p[0],p[1],30)))
    const file=(name,data)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
    await page.setInputFiles('[type=file]',file('faux.geojson',{type:'Point',coordinates:[5.3,-3.9]}))
    await page.getByText('Vérifiez l’ordre longitude, latitude').waitFor()
    await page.setInputFiles('[type=file]',file('servitude.geojson',{type:'Feature',properties:{nom:'Canal essai'},geometry:{type:'Polygon',coordinates:[ring]}}))
    await page.selectOption('[name=nature]','Canalisation');await shot('import')
    await page.click('.lca-import form .primary');await saved()
    await page.waitForSelector('[data-map] .zone')
    assert.ok(await page.evaluate(()=>landGeo.spatial(landGrid.ctx()).get(landGrid.ctx().rows('parcelles').find(r=>r.designation==='Parcelle Akouédo 12').id).some(x=>/Canal essai/.test(x.detail))))

    // Carte : sélection, guidage GPS, proximité.
    await page.fill('[data-f=q]','akouédo 12');await page.getByText('1 terrain localisé').waitFor()
    await page.click('[data-results] button')
    await page.locator('[data-panel]',{hasText:'École démo'}).waitFor()
    await page.click('[data-me]');await page.locator('[data-panel] [role=status]').waitFor()
    assert.match(await page.locator('[data-panel] [role=status]').innerText(),/vers le (nord|nord-est|nord-ouest)/)
    await page.selectOption('[data-goal]','1');await wide('carte');await shot('carte')
    assert.equal(asked.length,0,'fond externe chargé sans accord')
    await page.click('[data-me]')

    // Mesure accrochée aux sommets : la surface relue est celle du contour.
    await page.click('[data-mode]')
    await page.locator('[data-map]').scrollIntoViewIfNeeded()
    const box=await page.evaluate(()=>{const d=document.querySelector('.plot path').getAttribute('d').match(/-?[\d.]+/g).map(Number);return [0,1,2,3].map(i=>[d[i*2],d[i*2+1]])})
    for(const [x,y] of box)await page.click('[data-map]',{position:{x:x+3,y:y-3}})
    await page.locator('[data-panel]',{hasText:'Contenance'}).waitFor()
    const area=await page.evaluate(()=>[...document.querySelectorAll('[data-panel] dl div')].find(d=>d.firstChild.textContent==='Surface').lastChild.textContent)
    assert.ok(Math.abs(parseFloat(area.replace(/\s/g,'').replace(',','.'))-498.5)<1.5,area)
    await shot('mesure')
    await page.click('[data-save=parcelles]');await page.fill('dialog[open] [name=designation]','Terrain mesuré')
    await page.evaluate(()=>document.querySelector('dialog[open] form').requestSubmit());await saved()
    assert.ok(await page.evaluate(()=>landGeo.shape(landGrid.ctx().rows('parcelles').find(r=>r.designation==='Terrain mesuré')).closed))

    // Prix, rayon, fond de rue demandé, export.
    await page.evaluate(()=>{landMap.reset();landPilot.render('foncier-carte')})
    await page.click('.lma-filters summary')
    await page.selectOption('[data-color]','prix');await page.locator('[data-legend]',{hasText:'Prix au m²'}).waitFor()
    await page.selectOption('[data-f=nature]','École')
    assert.ok(!(await page.locator('[data-results]').innerText()).includes('Songon'))
    await page.click('.lma-stack summary');await page.check('[data-base]');await page.waitForFunction(()=>document.querySelectorAll('[data-tiles] img').length>1)
    await page.locator('.lma-credit').waitFor();assert.ok(asked.length>1);await wide('filtres');await shot('prix')
    const [file2]=await Promise.all([page.waitForEvent('download'),page.selectOption('[data-export]','geojson')])
    const out=JSON.parse(readFileSync(await file2.path(),'utf8'));assert.ok(out.features.length>=2&&out.features.every(f=>f.geometry.coordinates.flat(3).every(Number.isFinite)))
    assert.deepEqual(errors,[])
    console.log('Cadastre et carte · '+width+' px : vérifié')
  }finally{await browser?.close();http.closeAllConnections?.();http.close();app.close?.()}
}
Promise.all([390,1366].map(run)).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
