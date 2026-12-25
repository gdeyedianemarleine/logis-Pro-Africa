// Coffre de bout en bout, consultations hors ligne, empreinte d’un fichier Sage et état de révocation · ordinateur et téléphone.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {createHash}=require('node:crypto')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
async function run(width){
  const {application}=await import('../server.mjs'),app=await application(':memory:'),bodies=[]
  const http=createServer((req,res)=>{if(req.method==='POST'){const parts=[];req.on('data',c=>parts.push(c));req.on('end',()=>bodies.push([req.url,Buffer.concat(parts).toString()]))}app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message})))})
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port,errors=[],box='dialog[open] '
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const c=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR',colorScheme:width<500?'dark':'light'}),page=await c.newPage()
    page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load|mises à jour/.test(m.text()))errors.push(m.text())})
    const look=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/s'+width+'-'+name+'.png',fullPage:true})}
    const post=(path,body)=>page.evaluate(([path,body])=>api(path,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify(body)}),[path,body])
    const journal=async()=>(await post('open',{action:'audit-export'})).lignes
    const waiting=async ok=>{for(let i=0;i<90;i++){if(ok(await page.evaluate(()=>landTrace.waiting())))return;await page.waitForTimeout(100)}throw Error('File de traces : '+await page.evaluate(()=>landTrace.waiting()))}
    await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    if(width<500)await page.evaluate(()=>{document.documentElement.dataset.theme='dark'})

    // --- Coffre : la phrase, le contenu et le nom restent sur l’appareil.
    await page.evaluate(()=>landShare.tab('coffre'));await page.waitForSelector('[data-vaultadd]');assert.equal(await page.isVisible('[name=phrase]'),false)
    await page.fill('[data-vaultadd] [name=label]','Acte scellé');await page.locator('[data-vaultadd] [name=e2e]').focus();await page.keyboard.press('Space');assert.equal(await page.isVisible('[name=phrase]'),true)
    await page.setInputFiles('[data-vaultadd] [name=file]',{name:'nom-tres-secret.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 contenu-tres-secret')})
    const save='[data-vaultadd] button.primary',say=()=>page.locator('[data-vaultadd] .g-error').innerText();await look('coffre')
    await page.click(save);assert.match(await say(),/12 caractères/);await page.fill('[name=phrase]','cheval pile bateau 27');await page.click(save);assert.match(await say(),/différentes/);await page.fill('[name=again]','cheval pile bateau 27');await page.click(save);assert.match(await say(),/Confirmez/);await page.check('[name=sure]')
    await page.click(save);const row=page.locator('.ld-row',{hasText:'Acte scellé'});await row.waitFor();assert.match(await row.innerText(),/De bout en bout/)
    await row.locator('[data-vaultopen]').click();await page.fill(box+'[name=phrase]','mauvaise phrase 99');await page.click(box+'button.primary');await page.waitForFunction(()=>/incorrecte/.test(document.querySelector('dialog[open] .g-error')?.textContent));await look('phrase')
    await page.fill(box+'[name=phrase]','cheval pile bateau 27');const [got]=await Promise.all([page.waitForEvent('download'),page.keyboard.press('Enter')]);assert.equal(got.suggestedFilename(),'nom-tres-secret.pdf');assert.equal(readFileSync(await got.path(),'utf8'),'%PDF-1.4 contenu-tres-secret')
    // Une clé de service suit le même chemin.
    await page.selectOption('[data-vaultadd] [name=kind]','cle');await page.fill('[data-vaultadd] [name=label]','Clé scellée');await page.fill('[name=secret]','jeton-tres-secret');await page.check('[data-vaultadd] [name=e2e]');await page.fill('[name=phrase]','cheval pile bateau 27');await page.fill('[name=again]','cheval pile bateau 27');await page.check('[name=sure]');await page.click(save)
    const second=page.locator('.ld-row',{hasText:'Clé scellée'});await second.waitFor();await second.locator('[data-vaultopen]').click();await page.fill(box+'[name=phrase]','cheval pile bateau 27');await page.click(box+'button.primary');await page.waitForFunction(()=>document.querySelector('dialog[open] [data-secret]')?.value==='jeton-tres-secret');await page.evaluate(()=>closeModal())
    await page.waitForTimeout(200);for(const [url,text] of bodies)for(const word of ['tres-secret','cheval pile',Buffer.from('contenu-tres-secret').toString('base64').slice(4,20)])assert.ok(!text.includes(word),word+' envoyé à '+url)

    // --- Consultations hors ligne, transmises une fois.
    await post('land-visa',{action:'rule',rule:'trace',active:true});await page.evaluate(()=>{state.landGuard={...state.landGuard,trace:true}})
    const plot=await page.evaluate(()=>landGrid.ctx().rows('parcelles')[0].id);await c.setOffline(true)
    await page.evaluate(()=>landGrid.open('parcelles'));await page.evaluate(id=>landGrid.open('parcelles',{id}),plot);await waiting(n=>n>=2)
    const kept=await page.evaluate(()=>Object.entries(localStorage).find(([k])=>k.startsWith('logis.traces.v1.'))[1]);assert.match(kept,/^scelle:1:/,'file chiffrée');await page.evaluate(()=>closeModal())
    await c.setOffline(false);await waiting(n=>n===0);await page.evaluate(()=>landTrace.flush())
    const late=(await journal()).filter(l=>/hors ligne, heure de l’appareil/.test(l.id));assert.ok(late.some(l=>l.kind==='landRows'&&l.id.startsWith(plot+' ·')));assert.equal(late.filter(l=>l.kind==='landSheet'&&l.id.startsWith('parcelles ·')).length,1);assert.equal(new Set(late.map(l=>l.id.slice(-24))).size,late.length)

    // --- Fichier Sage : aucune marque dedans, exportateur retrouvé.
    await page.evaluate(()=>landBooks.tab('journal'));await page.click('[data-closemonth]');await page.selectOption(box+'[name=month]',{index:20});await page.locator(box+'[name=sure]').check();await page.click(box+'button.primary');await page.locator('[data-frozen^=sage]').first().waitFor()
    const [sage]=await Promise.all([page.waitForEvent('download'),page.locator('[data-frozen^=sage]').first().click()]),bytes=readFileSync(await sage.path()),digest=createHash('sha256').update(bytes).digest('hex');assert.ok(!bytes.toString().includes('LOGIS'))
    await page.evaluate(()=>landShare.tab('documents'));await page.fill('[data-byprint] [name=print]','abc');await page.click('[data-byprint] button');assert.match(await page.locator('[data-byprint] .g-error').innerText(),/64 caractères/)
    await page.setInputFiles('[data-compare]',{name:'recu.csv',mimeType:'text/csv',buffer:bytes});await page.waitForSelector('[data-found]');assert.match(await page.locator('[data-found]').innerText(),/Sorti par agence · journal-sage-clos/)
    await page.fill('[data-byprint] [name=print]',digest);await page.keyboard.press('Enter');await page.locator('[data-found]',{hasText:'Empreinte'}).waitFor();assert.match(await page.locator('[data-found]').innerText(),/Sorti par agence/);await look('empreinte')

    // --- Révocation : les quatre états s’affichent sans être confondus. Jetons d’affichage seulement, aucun appel.
    await page.route('**/api/open',async r=>{const res=await r.fetch();if(r.request().method()!=='GET')return r.fulfill({response:res});const d=await res.json(),s=(id,label,revocation)=>({id,label,time:'2026-12-01T10:00:00.000Z',authority:'Autorité d’essai',root:'Racine d’essai',serial:'01',author:'Direction',json:false,revocation}),one=(etat,more)=>({etat,controle:'2026-12-02T10:00:00.000Z',certificats:[{nom:'Autorité d’essai',etat,source:etat==='inconnu'?null:'OCSP · exemple.org',detail:etat==='inconnu'?'OCSP : service injoignable.':'',...(etat==='revoque'?{depuis:'2026-12-02T00:00:00.000Z',motif:'remplacé'}:{})}],...more});await r.fulfill({response:res,json:{...d,stamps:[s(1,'A',one('valide')),s(2,'B',one('inconnu')),s(3,'C',one('revoque',{jetonConserve:false})),s(4,'D',one('revoque',{jetonConserve:true})),s(5,'E',null)]}})})
    await page.evaluate(()=>landShare.tab('dates'));await page.getByText('Certificat non révoqué').waitFor();for(const t of ['Révocation inconnue','Certificat révoqué après ce jeton','Révocation non contrôlée'])await page.getByText(t).first().waitFor();await look('revocation')
    assert.deepEqual(errors,[])
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
Promise.all([1366,390].filter(w=>!process.env.WIDTH||w===+process.env.WIDTH).map(w=>run(w).catch(e=>{throw Error(w+' · '+e.stack)}))).then(()=>console.log('Coffre de bout en bout, trace hors ligne, empreinte et révocation : ok')).catch(e=>{console.error(e);process.exit(1)})
