// Bureau foncier · copropriétés, journée terrain, équipe et matériel, calculs et aides, à deux largeurs.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')

async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,permissions:['geolocation'],geolocation:{latitude:5.3205,longitude:-4.2502,accuracy:8}})
    const page=await context.newPage(),errors=[]
    page.setDefaultTimeout(9000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
    await page.goto('http://127.0.0.1:'+http.address().port)
    await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const saved=()=>page.waitForFunction(()=>!landGrid.pending())
    const rows=sheet=>page.evaluate(s=>landGrid.ctx().rows(s),sheet)
    const look=async name=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/d'+width+'-'+name+'.png',fullPage:true})
    }
    // Impressions capturées sans ouvrir la fenêtre du navigateur.
    await page.evaluate(()=>{window.printed=[];window.printSheet=(t,h)=>printed.push([t,h])})
    const printed=()=>page.evaluate(()=>printed.at(-1))

    // 1 · Copropriété : appel réparti au franc près, doublon refusé.
    await page.evaluate(()=>go('foncier-coproprietes'));await page.waitForSelector('[data-call]')
    assert.match(await page.locator('.ls-kpis').innerText(),/Complète/);await look('copro')
    await page.click('[data-call]');await page.fill('dialog[open] [name=objet]','Charges essai');await page.fill('dialog[open] [name=montant]','1000001')
    await page.click('dialog[open] .primary');await saved()
    const calls=(await rows('appels')).filter(a=>a.objet==='Charges essai')
    assert.equal(calls.length,4);assert.equal(calls.reduce((n,a)=>n+a.montant,0),1000001)
    await page.click('[data-call]');await page.fill('dialog[open] [name=objet]','CHARGES essai');await page.click('dialog[open] .primary')
    assert.match(await page.locator('dialog[open] .g-error').innerText(),/existe déjà/);await page.evaluate(()=>closeModal())
    await page.click('[data-minutes]');assert.match((await printed())[1],/Feuille de présence/)
    await page.click('[data-edd]');assert.match((await printed())[1],/10.000 sur 10.000/)

    // 2 · Terrain : contrôle, pointage avec distance, message, alerte et prise en charge.
    await page.evaluate(()=>go('foncier-terrain'));await page.waitForSelector('[data-sos]')
    const trip=(await rows('missions')).find(m=>m.objet==='Implantation Songon 7')
    await page.selectOption('[data-pick]',String(trip.id));await page.check('[data-tick=bornes]');await page.check('[data-tick=site]');await saved()
    const checks=await rows('controles');assert.equal(checks.length,1);assert.ok(checks[0].bornes&&checks[0].site)
    await page.check('[data-clock] [name=gps]');await page.click('[data-clock] .primary');await page.waitForSelector('[data-leave]');await saved()
    assert.match(await page.locator('.ld-row',{hasText:'en cours'}).innerText(),/m du terrain/)
    await page.waitForFunction(()=>+document.querySelector('[data-leave]').dataset.leave>0)
    await page.click('[data-leave]');await page.click('dialog[open] .btn.primary.wide');await page.waitForFunction(()=>!document.querySelector('dialog[open]'));await saved();assert.ok((await rows('pointages'))[0].depart)
    await page.fill('[data-say] textarea','Borne B2 à remplacer');await page.click('[data-say] .primary');await page.locator('.ld-talk .me',{hasText:'Borne B2'}).waitFor();await saved();await look('terrain')
    await page.click('[data-sos]');await page.click('dialog[open] .ld-red');await page.waitForFunction(()=>!document.querySelector('dialog[open]'));await saved()
    await page.evaluate(()=>go('foncier'));await page.waitForSelector('#landAlarm a');await look('alerte')
    await page.click('#landAlarm button');await saved();assert.equal(await page.locator('#landAlarm').count(),0)
    assert.equal((await rows('alertes'))[0].etat,'Prise en charge')

    // 3 · Équipe : chaque onglet, inventaire par code, paie validée seulement.
    await page.evaluate(()=>go('foncier-equipe'))
    for(const tab of ['activite','semaine','affecter','materiel','paie','notes']){await page.click('[data-team='+tab+']');await page.waitForSelector('[data-team='+tab+'][aria-selected=true]');await look('equipe-'+tab)}
    await page.click('[data-team=materiel]');await page.fill('[name=code]','demo-0002');await page.click('[data-scan] .primary');await saved()
    assert.equal((await rows('mouvements')).at(-1).nature,'Inventaire');await page.locator('.ld-row',{hasText:'Station démo 02'}).getByText(/Vu le/).waitFor()
    await page.click('[data-labels]');assert.equal(((await printed())[1].match(/<svg/g)||[]).length,(await rows('materiel')).length)
    await page.evaluate(()=>{const p=landGrid.ctx().rows('personnel')[0].id,m=today();landGrid.add('variables',[{objet:'Prime',personne:p,nature:'Prime de mission',mois:m,quantite:2,unitaire:15000,etat:'Validé'},{objet:'Avance',personne:p,nature:'Avance sur salaire',mois:m,unitaire:10000,etat:'Validé'},{objet:'Prime 2',personne:p,nature:'Prime de mission',mois:m,unitaire:99000,etat:'À valider'}])});await saved()
    await page.click('[data-team=paie]');assert.match((await page.locator('.ld-table tbody tr').first().innerText()).replace(/\s/g,' '),/30 000 0 0 -10 000 20 000/)

    // 4 · Calculs : chaque outil répond, aucun message d’erreur.
    await page.evaluate(()=>go('foncier-calculs'))
    const list=await page.$$eval('[data-tool]',a=>a.map(b=>b.dataset.tool));assert.deepEqual([...list].sort(),['annonce','chercher','contrat','delais','exporter','honoraires','lots','partage','previsions','resumer','revenus'])
    for(const t of list){await page.click('[data-tool='+t+']');assert.equal(await page.locator('[data-out] .ls-warn').count(),t==='delais'?1:0,t);assert.ok((await page.locator('[data-out]').innerText()).length>10,t);await look(t)}
    await page.click('[data-tool=honoraires]');await page.fill('[name=bornes]','4');await page.fill('[name=km]','20')
    await page.waitForFunction(()=>/259.600/.test(document.querySelector('[data-out]').innerText));assert.match(await page.locator('[data-out]').innerText(),/395,76/)
    await page.click('[data-act="0"]');assert.equal(await page.inputValue('dialog[open] [name=ht]'),'220000');await page.evaluate(()=>closeModal())
    await page.click('[data-tool=partage]');await page.fill('[name=phrase]','Famille réunie le 5 mai');await page.waitForSelector('[data-out] table')
    const first=await page.locator('[data-out]').innerText();await page.fill('[name=phrase]','autre phrase');await page.waitForTimeout(350);await page.fill('[name=phrase]','Famille réunie le 5 mai');await page.waitForFunction(t=>document.querySelector('[data-out]').innerText===t,first)
    await page.click('[data-tool=chercher]');await page.fill('[name=text]','terrains à Bingerville de moins de 20 millions');await page.waitForFunction(()=>/1 terrain/.test(document.querySelector('[data-out]').innerText))
    await page.click('[data-tool=resumer]');const plot=(await rows('parcelles'))[3].id;await page.selectOption('[name=item]','parcelles:'+plot);await page.locator('[data-out]').getByText(/litige ouvert/).waitFor();await look('resume')
    await page.click('[data-tool=annonce]');await page.selectOption('[name=lot]','p'+plot);await page.locator('[data-out] .ls-warn').waitFor();await page.selectOption('[name=lang]','en');await page.locator('[data-out]').getByText(/Asking price/).waitFor()
    await page.click('[data-tool=exporter]')
    for(const [i,re] of [[0,/\.zip$/],[1,/\.kmz$/],[2,/\.csv$/]]){const [file]=await Promise.all([page.waitForEvent('download'),page.click('[data-act="'+i+'"]')]);assert.match(file.suggestedFilename(),re);if(process.env.SHOTS)await file.saveAs(process.env.SHOTS+'/'+file.suggestedFilename())}
    assert.deepEqual(errors,[])
    console.log('Bureau foncier · '+width+' px : vérifié')
  }finally{await browser?.close();http.close();app.close?.()}
}
Promise.all([run(1366),run(390)]).then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})
