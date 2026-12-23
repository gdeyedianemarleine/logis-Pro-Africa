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
    await page.locator('[name=roles][value=manager]').check();await page.click('[data-access] button.primary');await page.locator('[data-access] .g-error',{hasText:'Activez d’abord'}).waitFor()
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
    assert.deepEqual(errors,[])
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
const only=Number(process.env.WIDTH)||0
Promise.all([1366,390].filter(w=>!only||w===only).map(run)).then(()=>console.log('Sécurité, preuves et analyses : ok')).catch(e=>{console.error(e);process.exit(1)})
