// Foncier sans réseau : vraie coupure du navigateur, rechargement, reprise, conflit visible et zone de carte préparée.
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
;(async()=>{
  const root=path.resolve(__dirname,'..'),server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']}),profile=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'logis-foncier-'))
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(45000)}),url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0],errors=[]
    browser=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',viewport:{width:390,height:844},locale:'fr-FR'})
    const p=browser.pages()[0]||await browser.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))
    const shot=n=>process.env.SHOTS&&p.screenshot({path:process.env.SHOTS+'/hors-'+n+'.png',animations:'disabled'}),fits=async n=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),n+' déborde')
    const ready=()=>p.waitForFunction(()=>typeof state==='object'&&state?.landRows)
    await p.goto(url);await p.click('#demoLand');await p.waitForSelector('[data-pilot]');await p.waitForFunction(()=>navigator.serviceWorker?.controller?.state==='activated',null,{timeout:45000})
    const ids=await p.evaluate(()=>landGrid.ctx().rows('comparables').slice(0,2).map(r=>r.id)),total=await p.evaluate(()=>state.landRows.length)
    assert.equal(ids.length,2)
    await p.evaluate(()=>cacheLogisState());await p.waitForTimeout(400)
    /* zone */

    // Coupure réelle : ajout et corrections, puis rechargement toujours sans réseau.
    // Au rechargement, le navigateur d’essai laisse parfois partir une requête locale : les appels au serveur sont aussi refusés.
    await browser.route('**/api/**',r=>r.abort('internetdisconnected'));await browser.setOffline(true)
    await p.evaluate(ids=>{landGrid.open('comparables');landGrid.add('comparables',[{reference:'Terrain hors ligne',commune:'Cocody'}]);landGrid.set('comparables',ids[0],{quartier:'Saisi hors ligne'});landGrid.set('comparables',ids[1],{quartier:'Correction simple'})},ids)
    await p.waitForSelector('[data-sync][data-state=off]')
    await p.reload();await ready();await p.waitForFunction(()=>landGrid.pending()===3)
    assert.equal(await p.evaluate(()=>state.landRows.length),total+1);assert.equal(await p.evaluate(id=>state.landRows.find(r=>r.id===id).cells.quartier,ids[1]),'Correction simple')
    await p.reload();await ready();await p.waitForFunction(()=>landGrid.pending()===3);assert.equal(await p.evaluate(()=>state.landRows.length),total+1)
    await p.evaluate(()=>mySyncStatus());await p.locator('[data-grid-queue]',{hasText:'3 modifications à envoyer'}).waitFor();await fits('file');await shot('file');await p.evaluate(()=>closeModal())
    /* carte */

    // Un collègue modifie la même cellule pendant la coupure.
    const cookie=(await browser.cookies()).map(c=>c.name+'='+c.value).join('; '),post=ops=>fetch(url+'/api/land-rows',{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie,Origin:url,'Idempotency-Key':'collegue-hors-ligne'},body:JSON.stringify({ops})})
    const other=await post([{op:'set',id:ids[0],cells:{quartier:'Valeur du collègue'}}]);assert.equal(other.status<300,true,'collègue '+other.status+' '+await other.clone().text())
    await browser.unroute('**/api/**');await browser.setOffline(false)
    await p.waitForFunction(()=>!landGrid.pending()&&landGrid.aside()===1,null,{timeout:30000})
    const remote=await p.evaluate(()=>api('land-rows'));assert.equal(remote.filter(r=>r.cells.reference==='Terrain hors ligne').length,1);assert.equal(remote.find(r=>r.id===ids[1]).cells.quartier,'Correction simple');assert.equal(remote.find(r=>r.id===ids[0]).cells.quartier,'Valeur du collègue')

    // Le conflit survit au rechargement, montre les deux valeurs et attend une décision.
    await p.reload();await ready();await p.evaluate(()=>landGrid.open('comparables'));await p.click('[data-act=conflicts]');const text=await p.locator('.tb-conflicts').innerText();assert.match(text,/Saisi hors ligne/);assert.match(text,/Valeur du collègue/);assert.match(text,/modifié entre-temps/);await fits('conflits');await shot('conflit')
    await p.click('[data-take]');await p.waitForFunction(()=>!landGrid.pending()&&!landGrid.aside());assert.equal(await p.evaluate(async id=>(await api('land-rows')).find(r=>r.id===id).cells.quartier,ids[0]),'Saisi hors ligne')
    assert.deepEqual(errors,[]);console.log('Tableur foncier hors ligne : saisie, rechargement, reprise unique et conflit vérifiés')
  }finally{if(browser)await browser.close();server.kill();fs.rmSync(profile,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
