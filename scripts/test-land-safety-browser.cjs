// Sécurité, preuves et analyses du cabinet foncier · parcours complets à deux largeurs.
const assert=require('node:assert/strict')
const {createHmac}=require('node:crypto')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
function otp(secret,at=Date.now()){
  let bits='';for(const c of secret)bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')
  const key=Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2))),n=Buffer.alloc(8);n.writeBigUInt64BE(BigInt(Math.floor(at/30000)))
  const h=createHmac('sha1',key).update(n).digest();return String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
}
async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>{if(!e.status)console.error(e);res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))}))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[],open=async()=>{
      const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR'}),page=await context.newPage()
      page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load|mises à jour/.test(m.text()))errors.push(m.text())})
      return page
    }
    const look=async(page,name)=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/'+name+'-'+width+'.png',fullPage:true})
    }
    const page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const box='dialog[open] ',saved=()=>page.waitForFunction(()=>!landGrid.pending()),rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s)

    // 1 · Double authentification imposée à un rôle, puis inscription guidée.
    const root=await open();await root.goto(base);await root.click('#demoButton');await root.waitForFunction(()=>sessionUser)
    const created=await root.evaluate(async()=>{try{return await api('admin/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:'terrain',name:'Agent Essai',role:'agent',agencyId:1,password:'MotDePasse!2026'})})}catch(e){return e.message}});assert.ok(created.user,JSON.stringify(created))
    await root.evaluate(()=>api('admin/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:'adjoint',name:'Adjoint Essai',role:'manager',agencyId:1,password:'MotDePasse!2026'})}))
    await page.evaluate(()=>landShare.tab('securite'));await page.waitForSelector('[data-access]')
    // L’écran est redessiné pendant l’envoi : le refus et les cases cochées restent visibles.
    await page.route('**/api/open',async r=>{if(r.request().method()==='POST')await new Promise(k=>setTimeout(k,600));await r.continue()})
    await page.locator('[name=roles][value=manager]').check();await page.click('[data-access] button.primary');await page.evaluate(()=>landPilot.render('foncier-acces'));await page.locator('[data-access] .g-error',{hasText:'Activez d’abord'}).waitFor();assert.equal(await page.locator('[name=roles][value=manager]').isChecked(),true);await page.unroute('**/api/open')
    await page.locator('[name=roles][value=manager]').uncheck();await page.locator('[name=roles][value=agent]').check();await page.selectOption('[name=idle]','30');await page.click('[data-access] button.primary')
    await page.getByText('Double authentification exigée').waitFor();await look(page,'securite')
    const field=await open();await field.goto(base);await field.fill('[name=login]','terrain');await field.fill('[name=password]','MotDePasse!2026');await field.locator('#signIn').evaluate(f=>f.requestSubmit())
    await field.getByRole('heading',{name:'Protégez votre compte'}).waitFor();await look(field,'inscription')
    await field.fill('[name=password]','MotDePasse!2026');await field.click('button.primary');await field.waitForSelector('[name=otp]');await look(field,'inscription-code')
    await field.fill('[name=otp]',otp(await field.locator('input[readonly]').inputValue()));await field.click('button.primary');await field.getByText('Code de secours',{exact:true}).waitFor()
    await field.click('button.primary');await field.waitForFunction(()=>window.landGrid&&typeof sessionUser!=='undefined'&&sessionUser?.login==='terrain')
    await field.waitForFunction(()=>JSON.parse(localStorage.getItem('logis_idle')||'{}').minutes===30)
    // Sans geste, la session se ferme seule.
    await field.evaluate(()=>localStorage.setItem('logis_idle',JSON.stringify({minutes:30,last:Date.now()-31*60000})));await field.waitForSelector('[name=login]',{timeout:20000})

    // 2 · Double visa : règle, demande depuis le tableur, accord par une autre personne.
    await page.evaluate(()=>landShare.tab('visas'));await page.waitForSelector('[data-rule=delete]');await page.locator('[data-rule=delete]').check();await page.getByText('Règle appliquée').waitFor();await page.locator('[data-rule=issue]').check();await page.waitForFunction(()=>!document.querySelector('[data-rule=issue]:not(:checked)'))
    const plan=await page.evaluate(async()=>(await api('land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({ops:[{op:'add',sheet:'plans',cells:{titre:'Plan à émettre',etat:'Brouillon'}}]})})).rows[0].id)
    await page.waitForFunction(id=>state.landRows.some(r=>r.id===id),plan)
    await page.evaluate(id=>landGrid.commit?.([])||api('land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({ops:[{op:'set',id,cells:{etat:'Validé'}}]})}).catch(()=>{}),plan)
    await page.waitForSelector(box+'[name=motif]');await look(page,'visa-demande');await page.fill(box+'[name=motif]','Plan relu par la brigade');await page.click(box+'button.primary');await page.getByText('Demande envoyée à la direction').waitFor()
    await page.evaluate(()=>landShare.tab('visas'));await page.getByText('Retirer ma demande').waitFor();assert.equal(await page.locator('[data-visaok]').count(),0)
    const chief=await open();await chief.context().request.post(base+'/api/auth/login',{data:{login:'adjoint',password:'MotDePasse!2026',space:'land'}});await chief.goto(base);await chief.waitForFunction(()=>typeof sessionUser!=='undefined'&&sessionUser&&state?.landRows?.length)
    await chief.waitForSelector('#logisOnboardingGate');await chief.evaluate(()=>{document.querySelector('#logisOnboardingGate').remove();landShare.tab('visas')});await chief.waitForSelector('[data-visaok]');await chief.locator('.lt-help summary').first().click();await look(chief,'visas');await chief.click('[data-visaok]');await chief.getByText('Demande accordée et exécutée').waitFor()
    await page.waitForFunction(id=>state.landRows.find(r=>r.id===id)?.cells.etat==='Validé',plan)
    // 3 · Journal contrôlé et exporté.
    await page.evaluate(()=>landShare.tab('securite'));await page.click('[data-journalcheck]');await page.getByText('Aucune altération trouvée').waitFor();await page.locator('[data-trace]').check();await page.getByText('Ouvertures de fiches notées').waitFor();await look(page,'journal')
    const [file]=await Promise.all([page.waitForEvent('download'),page.click('[data-journalexport]')]);assert.match(file.suggestedFilename(),/^journal-.*\.json$/)
    // 4 · Clé à jetons courts, journal des appels, modules par formule.
    await page.evaluate(()=>landShare.tab('logiciels'));await page.click('[data-key]');await page.fill(box+'[name=label]','ERP essai');await page.locator(box+'[name=court]').check();await page.locator(box+'[name=scope][value=parcelles]').check();await page.click(box+'button.primary');await page.waitForSelector(box+'[data-secret]')
    const secret=await page.inputValue(box+'[data-secret]'),client=/lpa-1-\d+/.exec(await page.locator(box).innerText())[0];await page.evaluate(()=>closeModal())
    const token=(await (await fetch(base+'/api/v1/oauth/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({grant_type:'client_credentials',client_id:client,client_secret:secret})})).json()).access_token
    assert.equal((await fetch(base+'/api/v1/parcelles?limit=2',{headers:{Authorization:'Bearer '+token}})).status,200)
    await page.click('[data-calls]');await page.locator(box).getByText('jeton court').waitFor();await look(page,'appels');await page.evaluate(()=>closeModal());await look(page,'logiciels')
    await root.goto(base);await root.waitForFunction(()=>typeof sessionUser!=='undefined'&&sessionUser);await root.evaluate(()=>go('saas-plans'));await root.waitForSelector('[data-plan]');await look(root,'modules')
    // 5 · QR posé à l’impression, page publique signée, aperçu, contrôle d’un fichier.
    await page.evaluate(()=>{window.__papers=[];const w=HTMLIFrameElement.prototype;Object.defineProperty(w,'srcdoc',{set(v){window.__papers.push(v)},get(){return ''}});closeModal?.()})
    const plot=await page.evaluate(()=>landGrid.ctx().rows('parcelles')[0].id)
    await page.evaluate(()=>go('foncier'));await page.evaluate(id=>landGrid.edit('parcelles',id),plot);await page.waitForSelector(box+'[data-print]');await page.click(box+'[data-print]');await page.waitForFunction(()=>window.__papers.length)
    const paper=await page.evaluate(()=>window.__papers[0]);assert.match(paper,/data-seal="1\.[a-f0-9]{32}"/);assert.match(paper,/compte \d+/);assert.match(paper,/@bottom-left/)
    const sheet=await page.context().newPage();await sheet.setContent(paper);if(process.env.SHOTS)await sheet.pdf({path:process.env.SHOTS+'/fiche-'+width+'.pdf',preferCSSPageSize:true,printBackground:true});await sheet.close()
    // Plan coté à signer : le QR tient dans la marge de la feuille, sans toucher le dessin. Un projet n’en a pas.
    await page.evaluate(()=>{closeModal();go('atelier-topo')});await page.evaluate(()=>landAtelier.plan('B1 ; 395844,12 ; 593671,40\nB2 ; 395869,12 ; 593671,40\nB3 ; 395869,12 ; 593651,40\nB4 ; 395844,12 ; 593651,40','Parcelle d’essai'));await page.waitForSelector('.sv-sheet')
    const draft=async()=>{const n=await page.evaluate(()=>window.__papers.length);await page.locator('[data-x=sheet]').first().click();await page.waitForFunction(n=>window.__papers.length>n,n);return page.evaluate(()=>window.__papers.at(-1))}
    assert.doesNotMatch(await draft(),/data-seal/);await page.selectOption('[name=status]','final');await page.waitForFunction(()=>!document.querySelector('.sv-sheet .mark'));const signed=await draft();assert.match(signed,/data-seal/)
    if(process.env.SHOTS){const s=await page.context().newPage();await s.setContent(signed);await s.pdf({path:process.env.SHOTS+'/plan-'+width+'.pdf',preferCSSPageSize:true,printBackground:true});await s.close()}
    await page.evaluate(()=>landShare.tab('documents'));await page.waitForSelector('[data-glimpse]');await page.click('[data-glimpse]')
    const png=await page.screenshot();await page.setInputFiles(box+'[name=image]',{name:'plan.png',mimeType:'image/png',buffer:png});await page.waitForSelector(box+'[data-seen] img');await look(page,'apercu');await page.click(box+'button.primary');await page.waitForSelector('[data-unglimpse]')
    await page.setInputFiles('[data-compare]',{name:'recu.pdf',mimeType:'application/pdf',buffer:Buffer.from('inconnu')});await page.waitForSelector('[data-found]');assert.match(await page.textContent('[data-found]'),/Inconnu/);await look(page,'documents')
    await page.click('[data-show]');const url=await page.getAttribute(box+'a.btn','href');assert.match(url,/~[A-Za-z0-9_-]{86}$/)
    const pub=await page.context().newPage();await pub.goto(url);await pub.getByText('Signature numérique du cabinet vérifiée').waitFor();await pub.waitForSelector('figure img');await look(pub,'verifier')
    await pub.goto('about:blank');await pub.goto(url.slice(0,-4)+(url.endsWith('AAAA')?'BBBB':'AAAA'));await pub.getByText('Données modifiées').waitFor();await pub.close();await page.evaluate(()=>closeModal())
    await page.evaluate(()=>landShare.tab('dates'));await page.waitForSelector('[data-tsaset]');await look(page,'horodatage')
    // 6 · Coffre : ajout, affichage d’une clé, contrôle des documents.
    await page.evaluate(()=>landShare.tab('coffre'));await page.waitForSelector('[data-vaultadd]');await page.selectOption('[data-vaultadd] [name=kind]','cle');await page.fill('[data-vaultadd] [name=label]','Service d’essai');await page.fill('[data-vaultadd] [name=secret]','valeur-secrete');await page.click('[data-vaultadd] button.primary')
    await page.click('[data-vaultopen]');assert.equal(await page.inputValue(box+'[data-secret]'),'valeur-secrete');await page.evaluate(()=>closeModal());await page.click('[data-watchnow]');await page.getByText('Aucune altération trouvée').waitFor();await look(page,'coffre')
    // 7 · Sauvegarde d’une autre installation restaurée ici : son journal reste lisible, à part.
    const {open:agence}=await import('../fixtures/agence-essai.mjs'),ends=[],old=await agence({after:f=>ends.push(f)});for(let i=1;i<4;i++)await old.add(old.staff,'parcelles',{designation:'Terrain ancien '+i});const snapshot=(await old.root('backup/export')).data;for(const f of ends)await f()
    const admin=(await open()).context().request;assert.equal((await admin.post(base+'/api/auth/login',{data:{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026',space:'land'}})).status(),200);const put=await admin.post(base+'/api/backup/restore',{data:{mode:'replace',snapshot}});assert.equal(put.status(),200,await put.text())
    const after=await open();await after.goto(base);await after.click('#demoLand');await after.waitForSelector('[data-pilot]');await after.evaluate(()=>landShare.tab('securite'));await after.click('[data-journalcheck]');await after.getByText('Journaux repris de sauvegardes').waitFor();await after.getByText('chaîne d’origine intacte').waitFor();await after.getByText('Intact',{exact:true}).waitFor();await look(after,'journal-repris')
    assert.deepEqual(errors,[])
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
const only=Number(process.env.WIDTH)||0
Promise.all([1366,390].filter(w=>!only||w===only).map(run)).then(()=>console.log('Sécurité, preuves et analyses : ok')).catch(e=>{console.error(e);process.exit(1)})
