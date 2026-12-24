// Procès-verbaux signés, photos de mission et procédures · parcours complets à deux largeurs.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')

// PDF minimal avec une ligne de texte.
function pdf(){
  const flow='BT /F1 18 Tf 60 700 Td (TITRE FONCIER 12345 LOT 7) Tj ET',parts=['<</Type/Catalog/Pages 2 0 R>>','<</Type/Pages/Kids[3 0 R]/Count 1>>','<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',`<</Length ${flow.length}>>\nstream\n${flow}\nendstream`,'<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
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
    const base='http://127.0.0.1:'+http.address().port,errors=[]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR',permissions:['geolocation'],geolocation:{latitude:5.36,longitude:-3.95,accuracy:4}}),page=await context.newPage()
    page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
    const look=async name=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/a'+width+'-'+name+'.png',fullPage:true})
    }
    const box='dialog[open] ',saved=()=>page.waitForFunction(()=>!landGrid.pending()),rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s)
    const printed=async job=>{await job();const frame=page.locator('iframe.printFrame[srcdoc]').last();await frame.waitFor({state:'attached'});const html=await frame.getAttribute('srcdoc');await page.evaluate(()=>document.querySelectorAll('iframe.printFrame').forEach(f=>f.remove()));return html}
    await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    await page.evaluate(()=>{window.print=()=>{};go('foncier-pv')});await page.waitForSelector('[data-start]');await look('pv-liste')

    // 1 · Bornage contradictoire : champs exigés, texte verrouillé, deux signatures dont un refus, clôture, impression.
    await page.click('[data-start="Bornage contradictoire"]')
    await page.fill('[data-f=titre]','Bornage essai');await page.fill('[data-f=lieu]','Sur place')
    const plot=(await rows('parcelles'))[0];await page.selectOption('[data-l=parcelle]',String(plot.id));await page.click('[data-fill]');assert.ok(await page.inputValue('[data-f=terrain]'))
    await page.fill('[data-p="0.nom"]','Propriétaire Essai');await page.selectOption('[data-p="0.presence"]','Présent');await page.fill('[data-p="1.nom"]','Riverain Essai');await page.selectOption('[data-p="1.presence"]','Présent')
    await page.click('[data-seal]');await page.waitForFunction(()=>/À remplir/.test(document.querySelector('.lpi .g-error').textContent))
    for(const side of ['nord','est','sud','ouest'])await page.fill(`[data-v="Limite ${side} et riverain"]`,'Lot voisin '+side)
    for(const k of ['Demandeur du bornage','Titre et pièces examinés','Bornes posées ou retrouvées'])if(!await page.inputValue(`[data-v="${k}"]`))await page.fill(`[data-v="${k}"]`,'Valeur\nLigne 2')
    await page.selectOption('[data-v="Résultat"]','Limites reconnues avec réserves');await look('pv-saisie')
    const call=await printed(()=>page.click('[data-call]'));assert.equal(call.split('<h1>Convocation').length,3)
    await page.click('[data-seal]');await page.waitForSelector('[data-sign]');await saved();await page.getByText('Texte et signatures intacts').waitFor()
    const pv=(await rows('proces')).at(-1);assert.equal(pv.etat,'À signer');assert.match(pv.empreinte,/^[a-f0-9]{64}$/)
    await page.click('[data-sign="0"]');await page.click(box+'button.primary');await page.waitForFunction(()=>/Tracez/.test(document.querySelector('dialog .g-error').textContent))
    const pad=await page.locator(box+'canvas').boundingBox();await page.mouse.move(pad.x+40,pad.y+60);await page.mouse.down();for(let i=0;i<30;i++)await page.mouse.move(pad.x+40+i*7,pad.y+60+Math.sin(i/2)*30);await page.mouse.up()
    await page.click(box+'button.primary');await page.waitForFunction(()=>/lu ou expliqué/.test(document.querySelector('dialog .g-error').textContent));await page.locator(box+'[data-read]').check();await look('pv-signature')
    await page.click(box+'button.primary');await page.waitForFunction(()=>!document.querySelector('dialog[open]'));await saved();await page.waitForSelector('.pv-ink');assert.equal(await page.locator('[data-close]').count(),0)
    await page.click('[data-sign="1"]');await page.locator(box+'[data-read]').check();await page.click(box+'[data-no] summary');await page.fill(box+'[data-why]','Conteste la limite est');await page.click(box+'[data-refuse]');await page.waitForFunction(()=>!document.querySelector('dialog[open]'));await saved()
    await page.click('[data-close]');await saved();await page.waitForFunction(()=>landGrid.ctx().rows('proces').at(-1).etat==='Clos');await page.getByText('Texte et signatures intacts').waitFor();await look('pv-clos')
    const sheet=await printed(()=>page.click('[data-print]'));assert.match(sheet,/Conteste la limite est/);assert.match(sheet,/<path d="M/);assert.match(sheet,/Contenu conforme/);assert.match(sheet,/qualifiées/)
    assert.equal((await rows('signatures')).length,2);assert.equal(await page.evaluate(()=>landGrid.pending()),0)
    // Nouvelle version liée à la première, puis abandon.
    await page.click('[data-again]');assert.equal(await page.inputValue('[data-f=titre]'),'Bornage essai');await page.click('[data-keep]');await saved();assert.equal((await rows('proces')).at(-1).remplace,pv.id)
    await page.locator('[data-view]').first().click();await page.click('[data-remove]');await page.click(box+'[data-yes]');await saved();await page.waitForFunction(()=>landGrid.ctx().rows('proces').length===1)
    // Signature ouverte pendant que le serveur donne au procès-verbal son numéro définitif : elle doit aboutir.
    {
      let free;const held=new Promise(r=>{free=r});await page.route('**/api/land-rows',async r=>{await held;await r.continue()})
      await page.click('[data-start="Bornage contradictoire"]');await page.fill('[data-f=titre]','Bornage immédiat');await page.fill('[data-f=lieu]','Sur place')
      await page.fill('[data-p="0.nom"]','Signataire Rapide');await page.selectOption('[data-p="0.presence"]','Présent')
      for(const l of await page.locator('[data-v]').all()){if(await l.evaluate(n=>n.tagName==='SELECT'))await l.selectOption({index:1});else if(!await l.inputValue())await l.fill(await l.evaluate(n=>n.type==='date')?'2026-01-10':'Valeur')}
      await page.click('[data-seal]');await page.waitForSelector('[data-sign="0"]');await page.click('[data-sign="0"]');assert.ok((await rows('proces')).at(-1).id<0)
      free();await saved();await page.unroute('**/api/land-rows');assert.ok((await rows('proces')).at(-1).id>0)
      await page.locator(box+'[data-read]').check();await page.click(box+'[data-no] summary');await page.fill(box+'[data-why]','Refus immédiat');await page.click(box+'[data-refuse]');await page.waitForFunction(()=>!document.querySelector('dialog[open]')||document.querySelector('dialog .g-error').textContent)
      assert.equal(await page.locator('dialog[open]').count(),0,'La signature ouverte trop tôt est refusée');await saved();assert.equal((await rows('signatures')).at(-1).motif,'Refus immédiat')
      await page.evaluate(()=>{landPv.reset();go('foncier-pv')});await page.waitForSelector('[data-start]')
    }
    // Tous les modèles s’ouvrent.
    for(const k of await page.locator('[data-start]').evaluateAll(l=>l.map(b=>b.dataset.start))){await page.click(`[data-start="${k}"]`);await page.waitForSelector('[data-seal]');await page.click('[data-back]')}

    // 2 · Photo jointe à un message : réduite, partagée, conservée après rechargement.
    await page.evaluate(()=>go('foncier-terrain'));await page.waitForSelector('[data-say]')
    const png=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=2400;c.height=1600;const x=c.getContext('2d');x.fillStyle='#7aa06a';x.fillRect(0,0,2400,1600);x.fillStyle='#a33';x.fillRect(200,200,700,500);return c.toDataURL('image/png').split(',')[1]}),'base64')
    await page.setInputFiles('[data-shot]',{name:'a.txt',mimeType:'text/plain',buffer:Buffer.from('x')});await page.click('[data-say] button.primary');await page.waitForFunction(()=>/Choisissez une image/.test(document.querySelector('[data-shot-name]').textContent))
    await page.setInputFiles('[data-shot]',{name:'borne.png',mimeType:'image/png',buffer:png});await page.fill('[data-say] textarea','Borne retrouvée');await page.click('[data-say] button.primary');await page.waitForSelector('.pv-photo img');await saved()
    await page.waitForFunction(()=>{const i=document.querySelector('.pv-photo img');i.scrollIntoView();return i.complete&&i.naturalWidth===1280});await look('message-photo')
    // 3 · Procédures : chaque onglet, dossiers liés, enquête, courriers, course, sources et QR.
    const tab=async(k,name)=>{await page.evaluate(x=>landProcedures.tab(x),k);await page.waitForSelector('[data-tab]');if(name)await look('proc-'+name)}
    await page.evaluate(()=>{const files=landGrid.ctx().rows('dossiers'),put=(s,c)=>landGrid.add(s,[landSheets.clean(s,c)]);window.pair=files.slice(0,2).map(f=>f.id);put('passages',{bureau:'Mairie',dossier:files[0].id,entree:'2026-01-05',sortie:'2026-01-20'});put('fraisdossier',{objet:'Bornage',dossier:files[0].id,nature:'Frais de bornage',montant:150000,paye:'2026-02-01',quittance:'Q1'});put('fraisdossier',{objet:'Cession',dossier:files[0].id,nature:'Prix de cession du terrain',montant:900000});put('actes',{reference:'Arrêté essai',date:'2026-02-01'});put('obligations',{objet:'Clôturer',echeance:'2026-03-01',avancement:40});put('enquetes',{objet:'Enquête essai',decision:'Décision essai 1',ouverture:'2026-01-05',cloture:'2026-02-05',lieu:'Mairie'});put('archives',{piece:'ACD original',debut:'2026-01-01',annees:10});put('formats',{nom:'Programme essai',registre:'ruraux',colonnes:'reference ; Code\nsurface ; Area'})});await saved()
    await tab('delais','delais');assert.match(await page.locator('.lpi').innerText(),/Mairie[\s\S]*15 j/)
    await tab('lies')
    // Une liste déjà choisie survit à l’actualisation de l’écran, même quand l’utilisateur a quitté le champ.
    {const first=await page.locator('[data-from] option').nth(1).getAttribute('value');await page.evaluate(()=>landPilot.kit.follow());await page.selectOption('[data-from]',first);await page.evaluate(()=>document.activeElement.blur());await page.waitForTimeout(900);await page.evaluate(()=>refreshView());assert.equal(await page.inputValue('[data-from]'),first,'Le choix en cours est effacé par l’actualisation')}
    const ids=await page.evaluate(()=>pair);await page.selectOption('[data-from]',String(ids[0]));await page.selectOption('[data-to]',String(ids[1]));await page.click('[data-link] button');await saved();await page.waitForSelector('.pc-tree li:nth-child(2)');await look('proc-lies')
    await tab('enquetes');await page.click('[data-note]');await page.waitForSelector(box);assert.equal(await page.inputValue(box+'[name=mode]'),'Registre');await page.fill(box+'[name=objet]','Accès au champ');await page.click(box+'.g-actions button.primary');await saved();await page.waitForSelector('[data-edit^=observations]');await look('proc-enquetes')
    await page.click('[data-write="Clôture d’enquête"]');await page.waitForSelector('[data-seal]');assert.equal(await page.inputValue('[data-v="Nombre d’observations reçues"]'),'1');await page.click('[data-back]')
    await tab('actes','actes');assert.match(await page.locator('.lpi').innerText(),/En retard/);await page.setInputFiles('[data-scan]',{name:'scan.png',mimeType:'image/png',buffer:png});await page.waitForSelector('.pv-photo img');await saved()
    await tab('courriers');await page.selectOption('[data-model]',{label:'Demande d’état foncier'});assert.match(await page.inputValue('[data-k=texte]'),/Conservateur/);await look('proc-courriers')
    await page.fill('[data-k=texte]','Texte complet relu');await page.fill('[data-k=objet]','État foncier');assert.match(await printed(()=>page.click('[data-print]')),/Texte complet relu/);const mails=(await rows('courriers')).length;await page.click('[data-letter] button.primary');await saved();assert.equal((await rows('courriers')).length,mails+1)
    await tab('courses');await page.evaluate(()=>landGrid.add('courses',[landSheets.clean('courses',{objet:'Dépôt essai',agent:landGrid.ctx().rows('personnel')[0].id,date:today(),etat:'Prévu',bureau:'Mairie'})]));await saved();await tab('courses')
    await page.click('[data-go]');await page.waitForSelector('[data-there]');await saved();await page.locator('[data-gps]').check();await page.evaluate(()=>landPilot.render('foncier-procedures'));assert.equal(await page.locator('[data-gps]').isChecked(),true,'la case cochée survit à une actualisation');await page.click('[data-there]');await page.waitForSelector('[data-done]');await saved();assert.equal((await rows('courses')).at(-1).lat,5.36);await look('proc-courses');await page.click('[data-done]');await page.fill(box+'[data-r]','Récépissé reçu');await page.click(box+'button.primary');await saved();assert.equal((await rows('courses')).at(-1).etat,'Terminé')
    // Réponse enregistrée pour l’essai : aucun appel réseau.
    await page.route('**/api/land-health',r=>r.fulfill({json:{at:new Date().toISOString(),sources:[{key:'sentinel',nom:'Images satellite Sentinel-2',usage:'Imagerie et relief',hote:'exemple.test',etat:'Répond',code:200,ms:210},{key:'relief',nom:'Relief Copernicus 30 m',usage:'Imagerie et relief',hote:'exemple.test',etat:'Ne répond pas',code:null,ms:8000,cause:'Délai dépassé'}]}}));await page.route('https://tile.openstreetmap.org/**',r=>r.abort())
    await tab('sources');await page.click('[data-measure]');await page.getByText('Délai dépassé').waitFor();assert.match(await page.locator('.pc-help').first().innerText(),/points levés/);await look('proc-sources');await page.locator('[data-fallback]').first().click();await page.click(box+'[data-fail]');await saved();assert.match((await rows('courriers')).at(-1).objet,/indisponible/)
    await tab('lecture');const code=Buffer.from(await page.evaluate(()=>{const q=qrcode(0,'M');q.addData('https://exemple.test/verif?ref=ACD-12');q.make();const n=q.getModuleCount(),c=document.createElement('canvas');c.width=1400;c.height=1900;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,1400,1900);x.fillStyle='#000';for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))x.fillRect(1050+j*8,1500+i*8,8,8);return c.toDataURL('image/png').split(',')[1]}),'base64')
    await page.locator('[data-doc]').last().setInputFiles({name:'acte.png',mimeType:'image/png',buffer:code});await page.getByText('QR 1 · Adresse web').waitFor();const seen=await page.locator('.lpi').innerText();assert.match(seen,/ACD-12/);assert.match(seen,/ne prouve pas/);await look('proc-lecture')
    await page.locator('[data-doc]').last().setInputFiles({name:'acte.pdf',mimeType:'application/pdf',buffer:pdf()});await page.getByText('Fichier PDF').waitFor();assert.match(await page.locator('.lpi').innerText(),/12345/)
    await tab('exports','exports');const [file]=await Promise.all([page.waitForEvent('download'),page.click('[data-csv]')]);assert.match(require('node:fs').readFileSync(await file.path(),'utf8'),/"Code";"Area"/)
    assert.deepEqual(errors,[])
  }finally{await browser?.close();await new Promise(r=>http.close(r));app.close()}
}
(async()=>{for(const w of (process.env.WIDTHS||'390,1366').split(','))await run(+w);console.log('Actes et procédures : parcours réussis à 390 et 1366 px.')})().catch(e=>{console.error(e);process.exit(1)})
