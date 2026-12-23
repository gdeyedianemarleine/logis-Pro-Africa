// Expertise foncière · rapport, comparaison, scénarios, prix, partage, barème et portefeuille à deux largeurs.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')

async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port,errors=[]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR',permissions:['geolocation'],geolocation:{latitude:5.36,longitude:-3.95,accuracy:4}}),page=await context.newPage()
    page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
    const look=async name=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/x'+width+'-'+name+'.png',fullPage:true})
    }
    const saved=()=>page.waitForFunction(()=>!landGrid.pending()),rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s)
    const printed=async job=>{await job();const frame=page.locator('iframe.printFrame[srcdoc]').last();await frame.waitFor({state:'attached'});const html=await frame.getAttribute('srcdoc');await page.evaluate(()=>document.querySelectorAll('iframe.printFrame').forEach(f=>f.remove()));return html}
    await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const png=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=2400;c.height=1600;const x=c.getContext('2d');x.fillStyle='#7aa06a';x.fillRect(0,0,2400,1600);x.fillStyle='#a33';x.fillRect(200,200,700,500);return c.toDataURL('image/png').split(',')[1]}),'base64')

    // Rapport avec photo, comparaison, scénario contrôlé, prix, partage, barème et portefeuille.
    await page.evaluate(async()=>{const put=(s,c)=>landGrid.add(s,[landSheets.clean(s,c)]);for(const [d,p] of [['2023-03-01',9e6],['2025-04-01',12e6]])put('comparables',{reference:'Essai '+d,commune:'Anyama',type:'Villa',surface:100,prix:p,date:d});put('expertises',{objet:'Rapport essai',commune:'Anyama',type:'Villa',surface:100,cvue:10,decote:30,bati:80,construction:150000,vetuste:10,date:'2026-01-10',etat:'Brouillon'});put('regles',{reference:'CU essai',source:'Certificat lu',niveaux:1,emprise:60});put('tarifs',{prestation:'Barème essai',tranches:'10000000 ; 2\nau-delà ; 1',source:'Texte essai',actif:true});put('portefeuilles',{nom:'Banque essai'})});await saved()
    await page.evaluate(()=>{const c=landGrid.ctx(),put=(s,x)=>landGrid.add(s,[landSheets.clean(s,x)]);put('expertises',{objet:'Contre-rapport essai',commune:'Anyama',type:'Villa',surface:100,cvue:-5,decote:30,conteste:c.rows('expertises').at(-1).id});put('scenarios',{nom:'Haut',regle:c.rows('regles').at(-1).id,surface:500,niveaux:4,emprise:200,rendement:80,construction:200000,prix:600000,foncier:3e7})});await saved()
    const value=async(k,name)=>{await page.evaluate(x=>landValuation.tab(x),k);await page.waitForSelector('[data-tab]');await page.waitForTimeout(350);if(name)await look('exp-'+name)}
    await value('rapport');await page.selectOption('[data-pick]',{label:'Rapport essai'});await page.locator('[data-shot]').setInputFiles({name:'f.png',mimeType:'image/png',buffer:png});await page.getByText('Écrivez d’abord la légende.').waitFor();await page.fill('[data-legend]','Façade');await page.locator('[data-here]').check();await page.locator('[data-shot]').setInputFiles({name:'f.png',mimeType:'image/png',buffer:png});await page.waitForSelector('.xp-shots img');await saved();await look('exp-rapport')
    const full=await printed(async()=>{await page.click('.ls-exports [data-print]');await page.waitForSelector('iframe.printFrame',{state:'attached'})});assert.match(full,/11[\s\u202f\u00a0]?550[\s\u202f\u00a0]?000 FCFA/);assert.match(full,/data:image\/jpeg/);assert.match(full,/5\.36000/);assert.match(full,/PROJET, non validé/)
    await value('comparer','comparer');assert.match(await page.locator('.lpi').innerText(),/-13,6 %/)
    await value('scenarios','scenarios');assert.match(await page.locator('.lpi').innerText(),/Non conforme/)
    await value('prix');await page.selectOption('[data-c]','Anyama');await page.waitForSelector('.xp-chart circle');assert.match(await page.locator('.lpi').innerText(),/Aucune donnée/);await look('exp-prix')
    await value('partage');await page.fill('[data-k=text]','A ; 1/2\nB ; 1/3');await page.getByText('Total 5/6, insuffisant').waitFor();await page.fill('[data-k=text]','A ; 1/2\nB ; 50 %');await page.fill('[data-k=total]','1000001');assert.equal(await page.locator('[data-print]').count(),0);await page.fill('[data-k=law]','Jugement essai');await page.waitForSelector('[data-print]');await look('exp-partage')
    await value('honoraires');await page.fill('[data-k=value]','30000000');await page.getByText(/400.000 FCFA/).first().waitFor();await look('exp-honoraires')
    await value('portefeuilles');await page.selectOption('[data-free]',{label:'Rapport essai'});await page.click('[data-add] button');await saved();await page.waitForSelector('[data-edit^=expertises]');await look('exp-portefeuilles')

    // Validation : valeurs figées, sources modifiées signalées, nouvelle version, ancien rapport non figé.
    const id=(await rows('expertises')).find(e=>e.objet==='Rapport essai').id,seal=()=>page.locator('[data-seal]').innerText()
    await page.evaluate(i=>landGrid.set('expertises',i,{etat:'Validée'}),id);await saved();await value('rapport');await page.selectOption('[data-pick]',{label:'Rapport essai'});await page.waitForFunction(()=>document.querySelector('[data-seal]')?.innerText==='Valeurs figées')
    await page.evaluate(()=>landGrid.set('comparables',landGrid.ctx().rows('comparables').find(c=>c.commune==='Anyama').id,{prix:40e6}));await saved();await value('rapport');assert.equal(await seal(),'Sources modifiées');await page.getByText('Modifié depuis : comparables').waitFor();await look('exp-fige')
    const kept=await printed(async()=>{await page.click('.ls-exports [data-print]');await page.waitForSelector('iframe.printFrame',{state:'attached'})});assert.match(kept,/11[\s\u202f\u00a0]?550[\s\u202f\u00a0]?000 FCFA/);assert.match(kept,/Empreinte SHA-256 : [0-9a-f]{64}/);assert.doesNotMatch(kept,/ALTÉRÉES|40[\s\u202f\u00a0]000[\s\u202f\u00a0]000/)
    await value('comparer','fige-comparer');await value('portefeuilles','fige-portefeuilles');await value('rapport')
    await page.click('[data-renew]');await saved();await page.waitForFunction(()=>!document.querySelector('[data-seal]'));const next=(await rows('expertises')).at(-1);assert.equal(next.etat,'Brouillon');assert.equal(next.remplace,id);assert.ok(!next.instantane);assert.match(await page.locator('[data-pick] option:checked').innerText(),/^Rapport essai · version du /)
    await page.evaluate(i=>{delete state.landRows.find(r=>r.id===i).cells.instantane;landGrid.set('comparables',landGrid.ctx().rows('comparables').at(-1).id,{quartier:'Essai'})},id);await saved();await value('rapport');await page.selectOption('[data-pick]',{label:'Rapport essai'});await page.waitForFunction(()=>document.querySelector('[data-seal]')?.innerText==='Valeurs non figées');await look('exp-non-fige')
    assert.deepEqual(errors,[])
  }finally{await browser?.close();await new Promise(r=>http.close(r));app.close()}
}
(async()=>{for(const w of (process.env.WIDTHS||'390,1366').split(','))await run(+w);console.log('Expertise : parcours réussis à 390 et 1366 px.')})().catch(e=>{console.error(e);process.exit(1)})
