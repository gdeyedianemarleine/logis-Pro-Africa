// Pilotage foncier · cinq écrans, saisies réelles, menu et tableau de bord.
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
    {
      const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block'}),errors=[]
      page.setDefaultTimeout(12000)
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
      await page.goto('http://127.0.0.1:'+http.address().port)
      await page.click('#demoLand')
      await page.waitForSelector('[data-pilot]')
      const wide=async where=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),where+' déborde à '+width)
      const saved=()=>page.waitForFunction(()=>!landGrid.pending())
      const shot=n=>process.env.SHOTS?page.screenshot({animations:'disabled',path:process.env.SHOTS+'/'+width+'-'+n+'.png',fullPage:true}):null
      assert.equal(await page.locator('[data-pilot]').count(),4)
      await wide('accueil');await shot('accueil')

      // 1 · Depuis le tableau de bord, une mission chevauche la mission existante.
      await page.click('[data-pilot=foncier-calendrier] [data-go]')
      await page.waitForSelector('.lpi-cal',{state:'attached'})
      const trip=await page.evaluate(()=>landGrid.ctx().rows('missions')[0])
      await page.evaluate(()=>document.querySelector('[data-move="1"]').click())
      const calendar=page.locator(width<700?'.lpi-agenda':'.lpi-cal')
      await calendar.locator('[data-edit]').first().waitFor()
      if(width<700)await page.click('.lpi-bar [data-day]')
      else await page.click('.lpi-cal [data-date="'+trip.debut+'"] .lpi-day')
      await page.fill('dialog[open] [name=objet]','Contrôle essai')
      const shown=await page.locator('dialog[open] [name=debut]').inputValue()
      assert.ok(shown,'date proposée')
      await page.evaluate(()=>document.querySelector('dialog[open] form').requestSubmit())
      await saved()
      const id=await page.evaluate(()=>landGrid.ctx().rows('missions').find(m=>m.objet==='Contrôle essai').id)
      assert.ok(id>0)
      await page.evaluate(([id,t])=>landGrid.set('missions',id,{debut:t.debut,fin:t.fin,chef:t.chef}),[id,trip])
      await saved()
      await page.evaluate(()=>landPilot.render('foncier-calendrier'))
      await calendar.locator('.lpi-chip.danger').first().waitFor()
      await calendar.locator('[data-edit="missions:'+id+'"]').first().click()
      assert.equal(await page.inputValue('dialog[open] [name=objet]'),'Contrôle essai')
      await page.evaluate(()=>closeModal())
      await wide('calendrier');await shot('calendrier')
      await page.click('[data-view=usage]')
      assert.ok(await page.locator('.lpi-usage button').count()>=4)
      await wide('utilisation');await shot('utilisation')

      // 2 · Une lettre consignée ouvre un délai, puis le niveau suivant.
      await page.evaluate(()=>go('foncier-relances'))
      const card=page.locator('.lpi-list article',{hasText:'VTE-DEMO-01'})
      await card.getByText('À envoyer · Rappel').waitFor()
      await shot('relances')
      await card.locator('[data-letter]').click()
      const body=await page.inputValue('dialog[open] [name=text]')
      assert.match(body,/VTE-DEMO-01/);assert.match(body,/Total échu/)
      await page.selectOption('dialog[open] [name=level]','Mise en demeure')
      assert.match(await page.inputValue('dialog[open] [name=text]'),/mettons en demeure/)
      await page.selectOption('dialog[open] [name=level]','Rappel');await shot('lettre')
      await page.click('dialog[open] .primary')
      await card.getByText('Réponse avant le').waitFor();await saved()
      const letter=await page.evaluate(()=>landGrid.ctx().rows('courriers').at(-1))
      assert.equal(letter.reference,'VTE-DEMO-01');assert.match(letter.objet,/^Rappel · /)
      await wide('relances')

      // 3 · Une demande trouve un lot, qui reste disponible.
      await page.evaluate(()=>go('foncier-demandes'))
      // Sans visa ni mandat, le lot compatible est montré avec son motif, sans pouvoir être proposé.
      await page.locator('.lpi-list article',{hasText:'Bamba'}).locator('[data-match]').click()
      assert.match(await page.locator('.lpi-lots').innerText(),/Visa interne du plan requis/)
      assert.equal(await page.locator('.lpi-lots [data-lot]').count(),0);await shot('bloques')
      await page.evaluate(()=>{closeModal();window.landLotBlocks=l=>l.id===5?[]:['Visa'];landPilot.render('foncier-demandes')})
      await page.click('[data-new]')
      await page.fill('dialog[open] [name=demandeur]','Demande essai')
      await page.fill('dialog[open] [name=budget]','14000000')
      await page.evaluate(()=>document.querySelector('dialog[open] form').requestSubmit())
      await saved()
      const wish=page.locator('.lpi-list article',{hasText:'Demande essai'})
      await wish.locator('[data-match]').click()
      await shot('lots')
      assert.equal(await page.locator('.lpi-lots li').first().locator('[data-lot]').count(),1)
      const lot=Number(await page.locator('dialog[open] [data-lot]').first().getAttribute('data-lot'))
      await page.locator('dialog[open] [data-lot]').first().click()
      await wish.getByText('Lot proposé').waitFor();await saved()
      assert.equal(await page.evaluate(n=>state.lots.find(l=>l.id===n).status,lot),'Disponible')
      await wide('demandes');await shot('demandes')

      // 4 · Objectifs et graphique
      await page.evaluate(()=>go('foncier-objectifs'))
      assert.equal(await page.locator('.lpi-chart button').count(),12)
      assert.ok(await page.locator('.lpi-goal').count()>=3)
      await page.locator('.lpi-chart button').nth(11).focus()
      await wide('objectifs');await shot('objectifs')

      // 5 · Dossier d’un client, depuis la recherche puis depuis sa fiche
      await page.evaluate(()=>go('foncier-clients'))
      const name=await page.evaluate(()=>state.contacts.find(c=>c.id===35).name)
      await page.fill('.lpi [type=search]',name)
      await page.click('[data-client="35"]')
      await page.locator('[data-edit^="ventes:"]').waitFor()
      assert.ok(await page.locator('[data-edit^="reglements:"]').count()>=2)
      await wide('dossier');await shot('dossier')
      await page.click('[data-back]')
      await page.evaluate(()=>showRecord('contacts',35))
      await page.click('dialog[open] [data-action=landClient]')
      await page.locator('.lpi-who',{hasText:name}).waitFor()

      // Le menu contient chaque écran ; un compte sans accès aux règlements ne voit ni relances ni objectifs.
      const routes=['foncier-calendrier','foncier-relances','foncier-demandes','foncier-objectifs','foncier-clients']
      const menu=()=>page.evaluate(list=>list.filter(r=>[...document.querySelectorAll('#side .navItem')].some(b=>(b.dataset.onclick||b.getAttribute('onclick')||b.dataset.route||'').includes(r))),routes)
      assert.deepEqual(await menu(),routes)
      assert.deepEqual(await page.evaluate(list=>{const role=sessionUser.role;sessionUser.role='technicien';const out=list.filter(r=>hiddenRental(r));sessionUser.role=role;return out},routes),['foncier-relances','foncier-objectifs'])
      assert.deepEqual(errors,[])
      await page.close()
    }
    console.log('Pilotage foncier · '+width+' px : vérifié')
  }finally{await browser?.close();http.closeAllConnections?.();http.close();app.close?.()}
}
// Une base neuve par largeur.
Promise.all([390,1366].map(run)).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
