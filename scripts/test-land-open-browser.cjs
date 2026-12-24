// Accès externes et analyse d’images · du cabinet au portail, puis à l’appareil effacé, à deux largeurs.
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
    const base='http://127.0.0.1:'+http.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[],open=async(more={})=>{
      const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR',...more}),page=await context.newPage()
      page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
      return page
    }
    const look=async(page,name)=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/o'+width+'-'+name+'.png',fullPage:true})
    }
    const page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const box='dialog[open] ',saved=()=>page.waitForFunction(()=>!landGrid.pending()),rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s)

    // 1 · Accès partenaire : lien et code affichés une seule fois.
    await page.evaluate(()=>go('foncier-acces'));await page.click('[data-invite]')
    await page.selectOption(box+'[name=profile]','Diaspora');assert.match(await page.locator(box+'[data-hint]').innerText(),/anglais/)
    await page.fill(box+'[name=name]','Partenaire essai');await page.click(box+'button.primary');await page.waitForFunction(()=>document.querySelector('dialog[open] .g-error').textContent)
    await page.locator(box+'[name=dossiers]').first().check();await page.locator(box+'[name=parcelles]').first().check();await page.locator(box+'[name=ventes]').first().check();await look(page,'invitation');await page.click(box+'button.primary')
    await page.waitForSelector(box+'.lx-code');const link=await page.inputValue(box+'[data-secret]'),code=await page.locator(box+'.lx-code strong').innerText();assert.match(link,/\/portail\.html#\d+\./);assert.match(code,/^\d{8}$/)
    await look(page,'lien');await page.evaluate(()=>closeModal());await page.getByRole('heading',{name:'Partenaire essai',exact:true}).waitFor()

    // 2 · Portail : code refusé puis accepté, demande, pièce, anglais. Le jeton quitte l’adresse.
    const guest=await open();await guest.goto(link);assert.ok(!guest.url().includes('#'))
    await guest.fill('[name=code]','00000000');await guest.click('#open');await guest.waitForFunction(()=>document.querySelector('.error').textContent)
    await guest.fill('[name=code]',code);await guest.click('#open');await guest.waitForSelector('#ask');assert.ok(await guest.locator('dt').evaluateAll(l=>l.every(d=>d.getBoundingClientRect().height<75)),'libellés écrasés');await look(guest,'portail')
    await guest.selectOption('[name=nature]',{index:1});await guest.fill('#ask textarea','Merci de me rappeler.');await guest.click('#ask button');await guest.waitForSelector('.talk')
    await guest.setInputFiles('#file',{name:'piece.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 essai')});await guest.getByText('piece.pdf').waitFor()
    const [down]=await Promise.all([guest.waitForEvent('download'),guest.click('[data-file]')]);assert.equal(down.suggestedFilename(),'piece.pdf')
    await guest.click('#lang');await guest.getByRole('heading',{name:'Contact the firm'}).waitFor();await guest.click('#size');await look(guest,'portail-en')

    // 3 · La demande arrive au cabinet ; la réponse part au portail.
    await page.evaluate(async()=>{go('foncier-acces')});await page.click('[data-edit^="echanges:"]')
    await page.fill(box+'[name=reponse]','Nous vous appelons demain.');await page.locator(box+'form').evaluate(f=>f.requestSubmit());await saved()
    await guest.reload();await guest.fill('[name=code]',code);await guest.click('#open');await guest.getByText('Nous vous appelons demain.').waitFor()

    // 4 · Document vérifiable : page publique, bon fichier, fichier modifié, révocation.
    await page.evaluate(()=>landShare.tab('documents'));await page.click('[data-seal]')
    await page.selectOption(box+'[name=source]',await page.locator(box+'[name=source] option').evaluateAll(o=>o.find(x=>x.value.startsWith('factures')).value))
    await page.setInputFiles(box+'[name=file]',{name:'f.pdf',mimeType:'application/pdf',buffer:Buffer.from('original')});await page.click(box+'button.primary')
    await page.waitForSelector(box+'.lx-qr svg');await look(page,'qr');const target=await page.getAttribute(box+'a','href');await page.evaluate(()=>closeModal())
    const visitor=await open();await visitor.goto(target);await visitor.waitForSelector('.verdict.ok');await look(visitor,'verifier')
    await visitor.setInputFiles('#file',{name:'a',mimeType:'text/plain',buffer:Buffer.from('original')});await visitor.waitForSelector('#match.ok')
    await visitor.setInputFiles('#file',{name:'b',mimeType:'text/plain',buffer:Buffer.from('modifié')});await visitor.waitForSelector('#match.bad')
    await page.click('[data-unseal]');await page.fill(box+'[name=reason]','Remplacé');await page.click(box+'form button');await page.locator('.lp-tone',{hasText:'Révoqué'}).waitFor()
    await visitor.reload();await visitor.waitForSelector('.verdict.bad');assert.match(await visitor.locator('#result').innerText(),/Remplacé/)
    await visitor.fill('[name=code]','abc');await visitor.click('#manual button');assert.match(await visitor.locator('#result').innerText(),/incomplet/)

    // 5 · Clé pour un logiciel.
    await page.evaluate(()=>landShare.tab('logiciels'));await page.click('[data-key]');await page.fill(box+'[name=label]','Tableau de bord');await page.locator(box+'[name=scope][value=parcelles]').check();await page.click(box+'button.primary')
    await page.waitForSelector(box+'[data-secret]');const key=await page.inputValue(box+'[data-secret]');assert.equal((await fetch(base+'/api/v1/parcelles',{headers:{Authorization:'Bearer '+key}})).status,200)
    await page.evaluate(()=>closeModal());await look(page,'logiciels');await page.click('[data-unkey]');await page.click(box+'form button');await page.getByText('Aucune clé.').waitFor();assert.equal((await fetch(base+'/api/v1/parcelles',{headers:{Authorization:'Bearer '+key}})).status,401)

    // 6 · Appareil perdu : session fermée, copies locales retirées, connexion refusée.
    const tablet=await open();await tablet.goto(base);await tablet.click('#demoLand');await tablet.waitForSelector('[data-pilot]')
    await tablet.evaluate(()=>{localStorage.setItem('copie','secret');return new Promise(ok=>{const r=indexedDB.open('logis_releves_v1');r.onsuccess=()=>{r.result.close();ok()}})})
    await page.evaluate(()=>landShare.tab('appareils'));await page.waitForSelector('[data-wipe]');await look(page,'appareils');await page.click('[data-wipe]');await page.click(box+'form button');await page.locator('.lp-tone',{hasText:'Effacement demandé'}).waitFor()
    await tablet.reload();await tablet.getByText('Appareil effacé',{exact:true}).waitFor();await look(tablet,'efface')
    assert.deepEqual(await tablet.evaluate(async()=>[localStorage.getItem('copie'),(await indexedDB.databases()).filter(d=>d.name==='logis_releves_v1').length]),[null,0])
    await page.evaluate(()=>go('foncier-acces'));await page.locator('.lp-tone',{hasText:'Effacé et bloqué'}).waitFor()
    await tablet.reload();await tablet.click('#demoLand');await tablet.waitForFunction(()=>/bloqué|direction|autorisé/i.test(document.body.innerText));assert.equal(await tablet.locator('[data-pilot]').count(),0)

    // 7 · Images : facture lue, tampon recopié, plan tracé, parcelle délimitée puis calée.
    const image=(draw,type='image/png')=>page.evaluate(([code,type])=>{const c=document.createElement('canvas');c.width=900;c.height=700;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,900,700);new Function('x',code)(x);return c.toDataURL(type,.9).split(',')[1]},[draw,type])
    const load=async(tool,draw,name)=>{await page.evaluate(k=>{landLens.tool(k);const old=document.querySelector('.lx-image');if(old)old.dataset.old=''},tool);await page.setInputFiles('[data-image]',{name,mimeType:'image/png',buffer:Buffer.from(await image(draw),'base64')});await page.waitForSelector('.lx-image:not([data-old])')}
    await load('facture',"x.fillStyle='#000';x.font='34px sans-serif';['STATION DEMO','FACTURE N° 2026-118','Date 14/05/2026','Gasoil 40 litres','TOTAL TTC 27 000 FCFA'].forEach((t,i)=>x.fillText(t,60,90+i*80))",'facture.png')
    await page.click('[data-run]');await page.locator('[data-do=depense]').waitFor({timeout:60000});assert.match(await page.locator('.lx-cols h2').innerText(),/27\s000 FCFA/);await look(page,'facture')
    await page.click('[data-do=depense]');assert.match(await page.inputValue(box+'[name=montant]'),/27\s?000/);await page.evaluate(()=>closeModal())
    await load('controle',"let s=7;const r=()=>(s=(s*1103515245+12345)%2147483648)/2147483648;const t=x.createImageData(90,90);for(let i=0;i<t.data.length;i+=4){const v=r()*200;t.data[i]=t.data[i+1]=t.data[i+2]=v;t.data[i+3]=255}x.putImageData(t,90,90);x.putImageData(t,630,450)",'scan.png')
    await page.click('[data-run]');await page.locator('[data-do=signaler]').waitFor();assert.match(await page.locator('.lx-cols ul').innerText(),/recopiée/);await look(page,'controle')
    await load('plan',"x.lineWidth=4;x.beginPath();x.moveTo(100,100);x.lineTo(760,140);x.lineTo(700,600);x.lineTo(140,560);x.closePath();x.stroke()",'plan.png')
    await page.click('[data-run]');await page.locator('[data-do=dxf]').waitFor();const [dxf]=await Promise.all([page.waitForEvent('download'),page.click('[data-do=dxf]')]);assert.match(dxf.suggestedFilename(),/\.dxf$/);assert.match(await page.locator('.lx-cols h2').innerText(),/^[14] ligne/);await look(page,'plan')
    await load('ortho',"x.fillStyle='#4d7a3e';x.fillRect(0,0,900,700);x.fillStyle='#c79a63';x.fillRect(200,150,400,300)",'Terrain drone.png')
    const touch=async(px,py)=>{const c=page.locator('.lx-image');await c.scrollIntoViewIfNeeded();const b=await c.boundingBox();await c.click({position:{x:px/900*b.width,y:py/700*b.height}})}
    await touch(400,300);await page.locator('[data-do=parcelle]').waitFor()
    for(const [i,px,py,X,Y] of [[0,200,450,395000,593000],[1,600,450,395040,593000]]){await page.click('[data-place]');await touch(px,py);await page.fill(`[data-mark="${i}:x"]`,String(X));await page.fill(`[data-mark="${i}:y"]`,String(Y))}
    assert.match(await page.locator('[data-fit]').innerText(),/0,1 m.*Surface 1\s?\d{3}|0,1\d* m.*Surface/s);await look(page,'ortho')
    await page.click('[data-do=parcelle]');const area=Number((await page.inputValue(box+'[name=levee]')).replace(/\s/g,'').replace(',','.'));assert.ok(Math.abs(area-1200)<15,'surface '+area);await page.locator(box+'form').evaluate(f=>f.requestSubmit());await saved()
    assert.ok((await rows('parcelles')).some(p=>p.designation==='Terrain drone'&&p.contour))
    assert.deepEqual(errors,[])
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
Promise.all([1366,390].map(run)).then(()=>console.log('Accès externes et analyse d’images : ok')).catch(e=>{console.error(e);process.exit(1)})
