// Procès-verbaux signés, photos de mission, procédures et expertise · parcours complets à deux largeurs.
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
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/a'+width+'-'+name+'.png',fullPage:true})
    }
    const box='dialog[open] ',saved=()=>page.waitForFunction(()=>!landGrid.pending()),rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s)
    const printed=async job=>{await job();const frame=page.locator('iframe.printFrame').last();await frame.waitFor({state:'attached'});const html=await frame.getAttribute('srcdoc');await page.evaluate(()=>document.querySelectorAll('iframe.printFrame').forEach(f=>f.remove()));return html}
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
    // Tous les modèles s’ouvrent.
    for(const k of await page.locator('[data-start]').evaluateAll(l=>l.map(b=>b.dataset.start))){await page.click(`[data-start="${k}"]`);await page.waitForSelector('[data-seal]');await page.click('[data-back]')}

    // 2 · Photo jointe à un message : réduite, partagée, conservée après rechargement.
    await page.evaluate(()=>go('foncier-terrain'));await page.waitForSelector('[data-say]')
    const png=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=2400;c.height=1600;const x=c.getContext('2d');x.fillStyle='#7aa06a';x.fillRect(0,0,2400,1600);x.fillStyle='#a33';x.fillRect(200,200,700,500);return c.toDataURL('image/png').split(',')[1]}),'base64')
    await page.setInputFiles('[data-shot]',{name:'a.txt',mimeType:'text/plain',buffer:Buffer.from('x')});await page.click('[data-say] button.primary');await page.waitForFunction(()=>/Choisissez une image/.test(document.querySelector('[data-shot-name]').textContent))
    await page.setInputFiles('[data-shot]',{name:'borne.png',mimeType:'image/png',buffer:png});await page.fill('[data-say] textarea','Borne retrouvée');await page.click('[data-say] button.primary');await page.waitForSelector('.pv-photo img');await saved()
    await page.waitForFunction(()=>{const i=document.querySelector('.pv-photo img');i.scrollIntoView();return i.complete&&i.naturalWidth===1280});await look('message-photo')
    //SUITE
    assert.deepEqual(errors,[])
  }finally{await browser?.close();await new Promise(r=>http.close(r));app.close()}
}
(async()=>{for(const w of (process.env.WIDTHS||'390,1366').split(','))await run(+w);console.log('Actes et procédures : parcours réussis à 390 et 1366 px.')})().catch(e=>{console.error(e);process.exit(1)})
