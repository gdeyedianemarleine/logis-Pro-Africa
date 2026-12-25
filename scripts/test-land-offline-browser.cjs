// Foncier sans réseau : vraie coupure du navigateur, rechargement, reprise, conflit visible et zone de carte préparée.
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),net=require('node:net'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const real=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(__dirname,'../fixtures/terre/akouedo.json.gz')))),roads=JSON.parse(fs.readFileSync(path.join(__dirname,'../fixtures/overture/reponse-cocody.json')))
const CLEAR=real['what=clear&lat=5.370201&lon=-3.940185&size=320&year=2026&near=01-15'],SCENE=real['what=scene&lat=5.370201&lon=-3.940185&size=640&id='+CLEAR.scene.id]
;(async()=>{
  const root=path.resolve(__dirname,'..'),server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']}),profile=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'logis-foncier-'))
  let browser,link,cut=false;const wires=new Set
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(45000)}),direct=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0],errors=[]
    // Le navigateur passe par cette liaison : la couper arrête vraiment tout, même une requête partie pendant un rechargement.
    link=net.createServer(a=>{if(cut)return a.destroy();const b=net.connect(new URL(direct).port,'127.0.0.1');for(const [x,y] of [[a,b],[b,a]]){wires.add(x);x.on('error',()=>{});x.on('close',()=>{wires.delete(x);y.destroy()});x.pipe(y)}}).listen(0,'127.0.0.1');await once(link,'listening')
    const url='http://127.0.0.1:'+link.address().port
    browser=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',viewport:{width:390,height:844},locale:'fr-FR'})
    const p=browser.pages()[0]||await browser.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))
    const shot=n=>process.env.SHOTS&&p.screenshot({path:process.env.SHOTS+'/hors-'+n+'.png',animations:'disabled'}),fits=async n=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),n+' déborde')
    const ready=()=>p.waitForFunction(()=>typeof state==='object'&&state?.landRows)
    await p.goto(url);await p.click('#demoLand');await p.waitForSelector('[data-pilot]');await p.waitForFunction(()=>navigator.serviceWorker?.controller?.state==='activated',null,{timeout:45000})
    const ids=await p.evaluate(()=>landGrid.ctx().rows('comparables').slice(0,2).map(r=>r.id)),total=await p.evaluate(()=>state.landRows.length)
    assert.equal(ids.length,2)
    await p.evaluate(()=>cacheLogisState());await p.waitForTimeout(400)
    // Zone préparée en ligne avec de vraies réponses enregistrées : Overture, Sentinel-2, référentiel du dépôt.
    await browser.route('**/api/land-earth?*',r=>r.fulfill({json:new URL(r.request().url()).searchParams.get('what')==='clear'?CLEAR:SCENE}));await browser.route('**/api/land-around?*',r=>r.fulfill({json:roads}))
    const map=async()=>{await p.evaluate(()=>go('foncier-carte'));await p.waitForSelector('[data-map] .plot')},stack=async()=>{if(!await p.evaluate(()=>document.querySelector('.lma-stack').open))await p.click('.lma-stack summary')}
    await map();await p.locator('[data-results] button',{hasText:'Akouédo 12'}).click();await stack();await p.selectOption('[data-zone-span]','1280');await p.click('[data-zone-keep]')
    await p.locator('.lma-zones li',{hasText:'voies et bâtiments à 1 km'}).waitFor();const zone=await p.locator('.lma-zones li').innerText();assert.match(zone,/image satellite/);assert.match(zone,/Mo/);assert.doesNotMatch(zone,/Manque/)
    const kept=await p.evaluate(async()=>(await (await caches.open(landZone.BOX)).keys()).map(r=>new URL(r.url).pathname));assert.ok(kept.includes('/ref-ci/limites.json')&&kept.some(k=>/milieu\/-4_5/.test(k)));assert.equal(kept.some(k=>/api|tile/.test(k)),false);await fits('zone');await p.locator('.lma-zones').scrollIntoViewIfNeeded();await shot('zone')

    // Coupure réelle : ajout et corrections, puis rechargement toujours sans réseau.
    // Au rechargement, le navigateur d’essai laisse parfois partir une requête locale : la liaison est donc coupée aussi.
    cut=true;for(const w of wires)w.destroy()
    await browser.route('**/api/**',r=>r.abort('internetdisconnected'));await browser.setOffline(true)
    await p.evaluate(ids=>{landGrid.open('comparables');landGrid.add('comparables',[{reference:'Terrain hors ligne',commune:'Cocody'}]);landGrid.set('comparables',ids[0],{quartier:'Saisi hors ligne'});landGrid.set('comparables',ids[1],{quartier:'Correction simple'})},ids)
    await p.waitForSelector('[data-sync][data-state=off]')
    // Rien de lisible dans les fichiers de l’appareil : ni registre, ni saisie en attente, ni clé extractible.
    await p.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('logis.tableur.v1.')&&localStorage[k].startsWith('scelle:1:')))
    const raw=await p.evaluate(()=>new Promise((ok,no)=>{const r=indexedDB.open('logis_pro_offline_v1');r.onerror=()=>no(r.error);r.onsuccess=()=>{const q=r.result.transaction('snapshots').objectStore('snapshots').getAll();q.onsuccess=()=>{const keys=q.result.filter(x=>x.secret);r.result.close();ok({locked:q.result.filter(x=>x.sealed?.box).length,keys:keys.map(x=>x.secret.extractable),text:JSON.stringify([q.result.map(x=>({...x,sealed:x.sealed&&new TextDecoder().decode(x.sealed.box)})),localStorage])})}}}))
    assert.ok(raw.locked>=1);assert.deepEqual(raw.keys,[false]);for(const word of ['Saisi hors ligne','Terrain hors ligne','Akouédo','landRows'])assert.ok(!raw.text.includes(word),word+' lisible sur l’appareil')
    await p.reload();await ready();await p.waitForFunction(()=>landGrid.pending()===3)
    assert.equal(await p.evaluate(()=>state.landRows.length),total+1);assert.equal(await p.evaluate(id=>state.landRows.find(r=>r.id===id).cells.quartier,ids[1]),'Correction simple')
    await p.reload();await ready();await p.waitForFunction(()=>landGrid.pending()===3);assert.equal(await p.evaluate(()=>state.landRows.length),total+1)
    await p.evaluate(()=>mySyncStatus());await p.locator('[data-grid-queue]',{hasText:'3 modifications à envoyer'}).waitFor();await fits('file');await shot('file');await p.evaluate(()=>closeModal())
    // La carte retrouve limites, eau, voies et image sans aucune requête.
    await map();await stack();await p.locator('[data-zone-see]').click();await p.waitForSelector('[data-lay^="image:"] image');await p.click('[data-open]');await p.locator('.lma-legend',{hasText:'copie gardée le'}).waitFor();assert.ok(await p.evaluate(async()=>(await landZone.around(landZone.list[0].at)).data.voies.proches.length>5));assert.ok(await p.locator('[data-lay=eaux] path').count()>0);assert.equal(await p.evaluate(async()=>{await landRef.load();return landRef.locate(-3.94,5.37)?.region}),'Abidjan');await shot('carte')
    await p.evaluate(()=>landCadastre.show('parcelles',landGrid.ctx().rows('parcelles').find(r=>r.designation==='Parcelle Akouédo 12').id));await p.locator('.lca-checks',{hasText:'Mer et lagune'}).waitFor()

    // Un collègue modifie la même cellule pendant la coupure.
    const cookie=(await browser.cookies()).map(c=>c.name+'='+c.value).join('; '),post=ops=>fetch(direct+'/api/land-rows',{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie,Origin:direct,'Idempotency-Key':'collegue-hors-ligne'},body:JSON.stringify({ops})})
    const other=await post([{op:'set',id:ids[0],cells:{quartier:'Valeur du collègue'}}]);assert.equal(other.status<300,true,'collègue '+other.status+' '+await other.clone().text())
    cut=false;await browser.unroute('**/api/**');await browser.setOffline(false)
    await p.waitForFunction(()=>!landGrid.pending()&&landGrid.aside()===1,null,{timeout:30000})
    const remote=await p.evaluate(()=>api('land-rows'));assert.equal(remote.filter(r=>r.cells.reference==='Terrain hors ligne').length,1);assert.equal(remote.find(r=>r.id===ids[1]).cells.quartier,'Correction simple');assert.equal(remote.find(r=>r.id===ids[0]).cells.quartier,'Valeur du collègue')

    // Le conflit survit au rechargement, montre les deux valeurs et attend une décision.
    await p.reload();await ready();await p.evaluate(()=>landGrid.open('comparables'));await p.click('[data-act=conflicts]');const text=await p.locator('.tb-conflicts').innerText();assert.match(text,/Saisi hors ligne/);assert.match(text,/Valeur du collègue/);assert.match(text,/modifié entre-temps/);await fits('conflits');await shot('conflit')
    await p.click('[data-take]');await p.waitForFunction(()=>!landGrid.pending()&&!landGrid.aside());assert.equal(await p.evaluate(async id=>(await api('land-rows')).find(r=>r.id===id).cells.quartier,ids[0]),'Saisi hors ligne')
    await map();await stack();await p.click('[data-zone-drop]');await p.click('[data-yes]');await p.waitForFunction(()=>!document.querySelector('.lma-zones li')&&!landOverlay.list.length);assert.equal(await p.evaluate(()=>caches.has(landZone.BOX)),false)
    assert.deepEqual(errors,[]);console.log('Tableur foncier hors ligne : saisie, rechargement, reprise unique et conflit, zone de carte vérifiés')
  }finally{link?.close();for(const w of wires)w.destroy();if(browser)await browser.close();server.kill();fs.rmSync(profile,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
