// Carte · calques, image satellite, plan calé, chaleur, GeoTIFF et fiche GPS, avec de vraies réponses enregistrées.
const assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{gunzipSync}=require('node:zlib'),{join}=require('node:path'),{createServer}=require('node:http'),{once}=require('node:events'),{chromium}=require('playwright')
const real=JSON.parse(gunzipSync(readFileSync(join(__dirname,'../fixtures/terre/akouedo.json.gz')))),roads=JSON.parse(readFileSync(join(__dirname,'../fixtures/overture/reponse-cocody.json')))
const CLEAR=real['what=clear&lat=5.370201&lon=-3.940185&size=320&year=2026&near=01-15'],SCENE=real['what=scene&lat=5.370201&lon=-3.940185&size=640&id='+CLEAR.scene.id]
const tags=b=>{const o={};for(let i=0,n=b.readUInt16LE(8);i<n;i++){const p=10+i*12,id=b.readUInt16LE(p),at=b.readUInt32LE(p+8);if(id===33922){o.x0=b.readDoubleLE(at+24);o.y0=b.readDoubleLE(at+32)}if(id===34735)for(let j=1;j<=b.readUInt16LE(at+6);j++)if(b.readUInt16LE(at+j*8)===3072)o.epsg=b.readUInt16LE(at+j*8+6)}return o}
async function run(width){
  const {application}=await import('../server.mjs'),app=await application(':memory:'),http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR'}),page=await context.newPage(),errors=[],asked=[],out=[]
    page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1')&&/^http/.test(r.url()))out.push(r.url())})
    await page.route('**/api/land-earth?*',r=>{const q=new URL(r.request().url()).searchParams;asked.push(q.get('what'));return r.fulfill({json:q.get('what')==='clear'?CLEAR:SCENE})})
    await page.route('**/api/land-around?*',r=>{asked.push('around');return r.fulfill({json:roads})})
    const look=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/gis'+width+'-'+name+'.png',fullPage:true})}
    const order=()=>page.evaluate(()=>[...document.querySelectorAll('[data-map]>g')].map(g=>g.dataset.lay))
    const map=async()=>{await page.evaluate(()=>go('foncier-carte'));await page.waitForSelector('[data-map] .plot')}
    await page.goto('http://127.0.0.1:'+http.address().port);await page.click('#demoLand');await page.waitForSelector('[data-pilot]');await map()

    // Calques : ordre, opacité et visibilité, retrouvés après rechargement de la page.
    await page.click('.lma-stack summary');let o=await order();assert.ok(o.indexOf('parcelles')>o.indexOf('zones'));assert.equal(o.at(-1),'outils')
    await page.click('[data-move=group][data-key=contraintes][data-step="-1"]');await page.click('[data-move=group][data-key=contraintes][data-step="-1"]');o=await order();assert.ok(o.indexOf('zones')>o.indexOf('parcelles'))
    await page.uncheck('[data-layer=reperes]');assert.equal(await page.locator('.spot[class]').count()-await page.locator('.lma-legend .spot').count(),0)
    await page.locator('[data-fade=zones]').fill('40');assert.equal(await page.evaluate(()=>document.querySelector('[data-lay=zones]').style.opacity),'0.4');await look('calques')
    await page.reload();await page.waitForFunction(()=>typeof state==='object'&&state?.landRows);await map();o=await order();assert.ok(o.indexOf('zones')>o.indexOf('parcelles'));assert.equal(await page.evaluate(()=>document.querySelector('[data-lay=zones]').style.opacity),'0.4');assert.equal(await page.evaluate(()=>document.querySelector('[data-layer=reperes]').checked),false)
    assert.deepEqual(asked,[]);assert.deepEqual(out,[],'aucun appel externe sans geste')

    // Image Sentinel-2 réelle enregistrée : placée au bon endroit, gardée, datée.
    await page.locator('[data-results] button',{hasText:'Akouédo 12'}).click();if(!await page.evaluate(()=>document.querySelector('.lma-stack').open))await page.click('.lma-stack summary');await page.click('[data-sky]')
    await page.waitForSelector('[data-lay^="image:"] image');assert.match(await page.locator('.lma-legend').innerText(),/Copernicus Sentinel modifiées \[2026\]/)
    const off=await page.evaluate(()=>{const x=landOverlay.list[0],a=landCore.toUtm(...x.corners[0],30);return [a[0]-x.matrix[2],a[1]-x.matrix[5],x.cell]});assert.ok(Math.abs(off[0])<.01&&Math.abs(off[1])<.01&&off[2]===10)
    await page.click('[data-open]');await page.waitForFunction(()=>document.querySelector('.lma-legend').innerText.includes('Overture'));assert.ok(await page.evaluate(()=>document.querySelector('[data-lay=eaux]')))

    // Plan calé sur trois sommets connus, une erreur volontaire de deux mètres visible dans les écarts.
    await page.click('[data-plan]')
    const png=Buffer.from((await page.evaluate(()=>{const c=document.createElement('canvas');c.width=600;c.height=500;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,500);x.lineWidth=3;x.strokeRect(100,100,250,200);return c.toDataURL('image/png')})).split(',')[1],'base64')
    await page.setInputFiles('[data-file]',{name:'extrait.png',mimeType:'image/png',buffer:png});await page.waitForSelector('.lov-sheet canvas');assert.ok(await page.locator('[data-add]').isDisabled())
    const ring=await page.evaluate(()=>landGeo.shape(landGrid.ctx().rows('parcelles').find(r=>r.designation==='Parcelle Akouédo 12')).pts),xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),W=Math.max(...xs)-Math.min(...xs),H=Math.max(...ys)-Math.min(...ys)
    const spot=async(i,p)=>{const b=await page.locator('.lov-sheet canvas').boundingBox(),k=b.width/600;await page.click('[data-on="'+i+'"]');await page.locator('.lov-sheet').click({position:{x:p[0]*k,y:p[1]*k}})}
    const pixel=p=>[100+(p[0]-Math.min(...xs))/W*250,100+(Math.max(...ys)-p[1])/H*200]
    for(let i=0;i<3;i++){await spot(i,pixel(ring[i]));await page.fill('[data-known="'+i+'"]','Parcelle Akouédo 12 · sommet '+(i+1))}
    await page.locator('[data-verdict]',{hasText:'Écart maximal'}).waitFor();const max=async()=>parseFloat((await page.locator('[data-verdict] dd').first().innerText()).replace(',','.'));assert.ok(await max()<.8,'écart '+await max())
    const right=await page.inputValue('[data-x="1"]');await page.fill('[data-x="1"]',String(parseFloat(right.replace(',','.'))+6).replace('.',','));assert.ok(await max()>1.5);await page.fill('[data-x="1"]',right)
    await page.fill('[data-k=name]','Extrait essai');await page.fill('[data-k=source]','Cabinet essai');await page.fill('[data-k=date]','2026-11-03')
    await page.evaluate(()=>document.querySelector('.lov').scrollIntoView());if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/gis'+width+'-calage.png'})
    assert.ok(await page.evaluate(()=>{const d=document.querySelector('dialog');return d.scrollWidth<=d.clientWidth+1}),'calage déborde à '+width)
    await page.click('[data-add]');await page.waitForFunction(()=>document.querySelectorAll('[data-lay^="image:"] image').length===2);await look('fonds')
    // Le trait du plan suit le contour de la parcelle, au demi-mètre près.
    const miss=await page.evaluate(()=>{const x=landOverlay.list.find(i=>i.kind==='plan'),s=landGeo.shape(landGrid.ctx().rows('parcelles').find(r=>r.designation==='Parcelle Akouédo 12')),q=landGis.at(x.matrix,[100,100]);return Math.min(...s.pts.map(p=>Math.hypot(p[0]-q[0],p[1]-q[1])))});assert.ok(miss<1,'décalage '+miss)

    // Vue exportée en GeoTIFF, relue balise par balise.
    const [d]=await Promise.all([page.waitForEvent('download'),page.selectOption('[data-export]','tif')]),tif=readFileSync(await d.path()),g=tags(tif);if(process.env.SHOTS)require('node:fs').writeFileSync(process.env.SHOTS+'/vue'+width+'.tif',tif);assert.equal(g.epsg,32630);assert.ok(Math.abs(g.x0-ring[0][0])<3000&&Math.abs(g.y0-ring[0][1])<3000)

    // Chaleur : source et éléments non placés annoncés.
    await page.check('[data-layer=chaleur]');await page.selectOption('[data-heat=kind]','prix');await page.locator('.lma-legend',{hasText:'Prix au m²'}).waitFor();await page.waitForSelector('[data-lay=chaleur] image');await page.click('[data-fit]');await look('chaleur')

    // Fiche GPS : image déjà gardée, coordonnées et code.
    await page.locator('[data-results] button',{hasText:'Akouédo 12'}).click();await page.click('[data-fiche]:not(div)');await page.waitForSelector('[data-fiche] img');const text=await page.locator('[data-fiche]').last().innerText();assert.match(text,/UTM 30 Nord/);assert.match(text,/Copernicus/);assert.equal(await page.locator('.lov-code svg').count(),1);if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/gis'+width+'-fiche.png'})
    await page.click('#dismiss')
    // Les fonds restent après rechargement et se suppriment.
    await page.reload();await page.waitForFunction(()=>typeof state==='object'&&state?.landRows);await map();await page.waitForFunction(()=>landOverlay.list.length===2);await page.click('.lma-stack summary');await page.locator('[data-forget]').first().click();await page.click('[data-yes]');await page.waitForFunction(()=>landOverlay.list.length===1)
    assert.deepEqual(out,[]);assert.deepEqual(errors,[]);console.log('Calques et fonds · '+width+' px : vérifié')
  }finally{await browser?.close();http.closeAllConnections?.();http.close();app.close?.()}
}
;(async()=>{for(const w of [390,1366])await run(w)})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
