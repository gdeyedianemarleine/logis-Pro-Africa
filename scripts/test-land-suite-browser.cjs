// Portail étendu, page publique, preuves de terrain et direction · parcours complets à deux largeurs.
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {readFileSync}=require('node:fs')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')

// PDF minimal : un rectangle vectoriel et un texte.
function pdf(){
  const flow='1 w 100 100 300 200 re S BT /F1 18 Tf 120 180 Td (Lot 12) Tj ET',parts=['<</Type/Catalog/Pages 2 0 R>>','<</Type/Pages/Kids[3 0 R]/Count 1>>','<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',`<</Length ${flow.length}>>\nstream\n${flow}\nendstream`,'<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
  let s='%PDF-1.4\n';const at=[];parts.forEach((p,i)=>{at.push(s.length);s+=`${i+1} 0 obj\n${p}\nendobj\n`});const x=s.length
  return Buffer.from(s+`xref\n0 6\n0000000000 65535 f \n${at.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`)
}

async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
    const errors=[],open=async(more={})=>{
      const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR',permissions:['geolocation','camera','microphone','accelerometer','gyroscope','magnetometer'],geolocation:{latitude:5.36,longitude:-3.95,accuracy:4},...more}),page=await context.newPage()
      page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
      return page
    }
    const look=async(page,name)=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/s'+width+'-'+name+'.png',fullPage:true})
    }
    const page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const box='dialog[open] ',saved=()=>page.waitForFunction(()=>!landGrid.pending()),rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s)

    // 1 · Créneaux, page publique et adresses IP.
    await page.evaluate(()=>landShare.tab('rendezvous'));await page.click('[data-slots]');await page.click(box+'button.primary');await page.waitForFunction(()=>!document.querySelector('dialog[open]'));await saved()
    const slots=await rows('creneaux');assert.ok(slots.length>=12);assert.ok(slots.every(s=>![0,6].includes(new Date(s.date+'T12:00:00Z').getUTCDay())))
    await page.click('[data-publish]');await page.waitForSelector('[data-unpublish]');const pub=await page.getAttribute('a[href*="demarches"]','href');await look(page,'rendezvous')
    const visitor=await open();await visitor.goto(pub);await visitor.waitForSelector('#fee')
    await visitor.selectOption('#tarif',{label:'Dossier technique'});for(const i of await visitor.locator('#fields input').all())await i.fill('2')
    await visitor.click('#fee button');await visitor.waitForSelector('.total');assert.match((await visitor.locator('.total').innerText()).replace(/\s/g,' '),/330 400 FCFA/);await visitor.locator('summary').first().click();await look(visitor,'demarches')
    // Une saisie commencée pendant l’actualisation de l’écran n’est pas effacée.
    await page.route('**/api/open',async r=>{await new Promise(k=>setTimeout(k,700));await r.continue()});const fresh=page.waitForResponse('**/api/open')
    await page.evaluate(()=>landShare.tab('appareils'));await page.waitForSelector('[data-network]');await page.fill('[name=ranges]','saisie en cours');await fresh;await page.waitForTimeout(150);assert.equal(await page.inputValue('[name=ranges]'),'saisie en cours');await page.unroute('**/api/open')
    await page.fill('[name=ranges]','pas une adresse');await page.click('[data-network] button');await page.waitForFunction(()=>document.querySelector('[data-network] .g-error').textContent);await look(page,'adresses')
    await page.fill('[name=ranges]','102.67.10.4');await page.click('[data-network] button');await page.getByText('Accès limité').waitFor();await page.fill('[name=ranges]','');await page.click('[data-network] button');await page.getByText('Accès libre').waitFor()

    // 2 · Portail client : compte regroupé, devis accepté, rendez-vous pris puis rendu.
    await page.evaluate(()=>landShare.tab('portails'));await page.click('[data-invite]');await page.selectOption(box+'[name=profile]','Client');await page.fill(box+'[name=name]','Client essai')
    for(const id of [27,29])await page.locator(box+`[name=clients][value="${id}"]`).check()
    await page.click(box+'button.primary');await page.waitForSelector(box+'.lx-code');const link=await page.inputValue(box+'[data-secret]'),code=await page.locator(box+'.lx-code strong').innerText();await page.evaluate(()=>closeModal());await page.getByText('2 clients regroupés').waitFor()
    const guest=await open();await guest.goto(link);await guest.fill('[name=code]',code);await guest.click('#open');await guest.waitForSelector('#ask')
    await guest.locator('#account option').nth(2).waitFor({state:'attached'})
    const quote=guest.locator('article',{hasText:'DEV-DEMO-02'});await quote.locator('summary').click();await quote.locator('[name=nom]').fill('Awa Essai');await quote.locator('button[value=oui]').click();assert.match(await quote.locator('.error').innerText(),/Confirmez/)
    await look(guest,'devis');await quote.locator('[name=lu]').check();await quote.locator('button[value=oui]').click();await quote.locator('.tag',{hasText:'Accepté'}).waitFor();assert.equal(await quote.locator('form').count(),0)
    await guest.fill('#book [name=motif]','Signature');await guest.click('#book button');await guest.waitForSelector('[data-cancel]');await look(guest,'portail')
    await guest.click('#lang');await guest.getByRole('heading',{name:'Quotes and invoices'}).waitFor();await guest.click('[data-cancel]');await guest.waitForFunction(()=>!document.querySelector('[data-cancel]'))
    await page.reload();await page.waitForSelector('.lpi');await page.waitForFunction(()=>landGrid.ctx().rows('factures').some(f=>f.reference==='DEV-DEMO-02'&&f.etat==='Accepté'))

    // 3 · Preuves : photo gravée, vidéo, témoignage avec accord, visée, enquête, rapport.
    const down=job=>Promise.all([page.waitForEvent('download'),job()]).then(([d])=>d)
    await page.evaluate(()=>landProof.tab('photo'));await page.waitForSelector('.lpr')
    const png=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1200;c.height=800;const x=c.getContext('2d');x.fillStyle='#7aa06a';x.fillRect(0,0,1200,800);return c.toDataURL('image/png').split(',')[1]}),'base64')
    await page.setInputFiles('[data-shoot][multiple]',{name:'a.png',mimeType:'image/png',buffer:png});await page.getByText('Indiquez d’abord la légende.').first().waitFor()
    await page.fill('.lpr [name=objet]','Borne nord-est');await page.fill('.lpr [name=borne]','B12')
    const photo=await down(()=>page.setInputFiles('[data-shoot][multiple]',{name:'a.png',mimeType:'image/png',buffer:png}));await page.waitForSelector('.lpr-shots img');await saved()
    let proof=(await rows('preuves')).at(-1);assert.equal(proof.empreinte,createHash('sha256').update(readFileSync(await photo.path())).digest('hex'));assert.equal(proof.lat,5.36);assert.equal(proof.fichier,photo.suggestedFilename());await look(page,'photo')
    await page.evaluate(()=>landProof.tab('video'));await page.click('[data-record]');await page.getByText('Enregistrement · 0:01').waitFor();const film=await down(()=>page.click('[data-record]'));assert.match(film.suggestedFilename(),/\.(webm|mp4)$/);await saved();assert.equal((await rows('preuves')).at(-1).nature,'Vidéo')
    await page.evaluate(()=>landProof.tab('audio'));await page.click('[data-record]');await page.getByText('Indiquez la personne entendue.').first().waitFor();await page.fill('[name=personne]','Chef de terre');await page.locator('[name=accord]').check()
    await page.click('[data-record]');await page.getByText('Enregistrement · 0:01').waitFor();await down(()=>page.click('[data-record]'));await saved();assert.equal((await rows('preuves')).at(-1).personne,'Chef de terre');await look(page,'temoignage')
    await page.evaluate(()=>landProof.tab('viser'));await page.click('[data-look]');await page.waitForFunction(()=>/Bougez/.test(document.querySelector('[data-status]').textContent))
    await page.evaluate(()=>{const p=document.querySelector('[data-target]').value,g=landGrid.ctx().rows('parcelles').find(r=>r.id===parseInt(p)),s=landGeo.shape(g),[lon,lat]=landGeo.lonlat(s.closed?s.pts[+p.split(':')[1]]:s.at),cap=landStudio.toward({lat:5.36,lon:-3.95},{lat,lon}).bearing;dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute',{alpha:360-cap,beta:90,gamma:0,absolute:true}))})
    await page.waitForSelector('.lpr-pin.on');assert.match(await page.locator('[data-status]').innerText(),/droit devant/);await look(page,'viser')
    await page.evaluate(()=>landProof.tab('enquete'));assert.equal(await page.locator('video').count(),0)
    await page.fill('[name=v]','Village essai');await page.click('[data-text] button');await page.fill('[name=v]','Kouadio Essai');await page.click('[data-text] button');await page.click('[data-answer="Une famille"]')
    await page.click('.lpr-ask summary');await page.fill('[data-lang]','Baoulé');await page.click('[data-dub]');await page.waitForTimeout(700);await page.click('[data-dub]');await page.getByText('Question enregistrée').first().waitFor();await look(page,'enquete')
    for(let i=0;i<6;i++)await page.click('[data-skip]')
    await page.click('[data-survey]');assert.equal(await page.inputValue(box+'[name=village]'),'Village essai');await page.locator(box+'form').evaluate(f=>f.requestSubmit());await saved();assert.equal((await rows('ruraux')).at(-1).type,'Collectif')
    await page.evaluate(()=>{window.print=()=>{window.printed=(window.printed||0)+1};landProof.tab('rapport')});await page.fill('[name=titre]','Rapport essai');await page.selectOption('[name=type]','partage');assert.equal(await page.inputValue('[name=titre]'),'Rapport essai');await page.click('[data-session]');await page.waitForSelector('.lpr-photo');await look(page,'rapport')

    // 4 · Direction : présentation, zones, prospects, tournée, offre.
    await page.evaluate(()=>landBoard.tab('presentation'));await look(page,'presentation');await page.click('[data-show]');await page.waitForSelector('.lb-show')
    for(let i=0;i<5;i++){assert.ok(await page.evaluate(()=>{const b=document.querySelector('.lb-show');return b.scrollWidth<=b.clientWidth+1}),'diapositive '+i);if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/s'+width+'-diapo'+i+'.png'});if(i<4)await page.keyboard.press('ArrowRight')}
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.lb-show')&&!document.fullscreenElement)
    await page.evaluate(()=>landBoard.tab('zones'));await look(page,'zones')
    await page.evaluate(()=>landBoard.tab('prospects'));await page.locator('[data-person]').first().check();await page.locator('[data-assign]').waitFor();await look(page,'prospects');await page.click('[data-assign]');await saved();assert.ok((await rows('attentes')).filter(a=>!['Satisfaite','Abandonnée'].includes(a.etat)).every(a=>a.agent))
    await page.evaluate(()=>landBoard.tab('tournee'));for(const v of await page.locator('[data-visit]').evaluateAll(l=>l.slice(0,3).map(x=>x.dataset.visit)))await page.locator(`[data-visit="${v}"]`).check()
    await page.click('[data-start]');await page.getByText('Retirer mon point de départ').waitFor();assert.match(await page.locator('a[href*="google.com/maps/dir"]').getAttribute('href'),/origin=5\.36,-3\.95/);await look(page,'tournee')
    await page.evaluate(()=>landBoard.tab('offre'));await page.fill('[name=objet]','Bornage de 40 lots');await page.selectOption('[data-line="0:tarif"]',{index:1});await page.fill('[data-line="0:bornes"]','160');await page.waitForFunction(()=>/FCFA/.test(document.querySelector('[data-sum]').textContent));await look(page,'offre')

    // 5 · PDF vectoriel vers DXF.
    await page.evaluate(()=>landLens.tool('pdf'));await page.setInputFiles('[data-image]',{name:'plan.pdf',mimeType:'application/pdf',buffer:pdf()});await page.waitForSelector('.lx-image');await page.click('[data-run]');await page.locator('[data-ratio]').waitFor();await page.fill('[data-ratio]','500')
    const dxf=readFileSync(await (await down(()=>page.click('[data-do=dxf]'))).path(),'utf8');assert.match(dxf,/Lot 12/);assert.match(dxf,/LINE/);const xs=[...dxf.replace(/\r/g,'').matchAll(/^ *1[01]\n(-?[\d.]+)$/gm)].map(m=>+m[1]);for(const pt of [100,400])assert.ok(xs.some(x=>Math.abs(x-pt*.0254/72*500)<.05),'abscisse '+pt+' : '+xs);await look(page,'pdf')
    await page.evaluate(()=>landAtelier.open?.('eaux'))
    assert.deepEqual(errors,[])
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
const only=Number(process.env.WIDTH)||0
Promise.all([1366,390].filter(w=>!only||w===only).map(run)).then(()=>console.log('Portail étendu, preuves et direction : ok')).catch(e=>{console.error(e);process.exit(1)})
