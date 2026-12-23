// Terrain · marche GPS et limites du lot sur la caméra, avec positions et capteurs commandés par le navigateur d’essai.
const assert=require('node:assert/strict'),{createServer}=require('node:http'),{once}=require('node:events'),{chromium}=require('playwright')
async function run(width){
  const {application}=await import('../server.mjs'),app=await application(':memory:'),http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
    const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',locale:'fr-FR',permissions:['geolocation','camera','accelerometer','gyroscope','magnetometer'],geolocation:{latitude:5.3702,longitude:-3.9402,accuracy:4}}),page=await context.newPage(),errors=[]
    page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message))
    const look=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/ter'+width+'-'+name+'.png'})}
    await page.goto('http://127.0.0.1:'+http.address().port);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')

    // Marche autour d’un carré de 60 m : 3 600 m² au sol, un point trop imprécis écarté.
    await page.evaluate(()=>go('foncier-carte'));await page.click('.lpi-bar [data-mode]')
    const place=(x,y,accuracy=4)=>page.evaluate(([x,y])=>landCore.fromUtm(395000+x,593000+y,30),[x,y]).then(([longitude,latitude])=>context.setGeolocation({longitude,latitude,accuracy})),count=()=>page.evaluate(()=>+document.querySelector('[data-panel] dd').textContent)
    await place(0,0);await page.click('[data-walk]');await page.locator('.lma-walk',{hasText:'Position suivie'}).waitFor();assert.equal(await count(),1)
    let n=1;for(const [x,y] of [[30,0],[60,0],[60,30],[60,60],[30,60],[0,60],[0,30]]){await page.waitForTimeout(4400);await place(x,y);n++;await page.waitForFunction(n=>+document.querySelector('[data-panel] dd').textContent===n,n)
      if(n===4){await place(400,400,80);await page.locator('.lma-walk',{hasText:'trop imprécise'}).waitFor();assert.equal(await count(),4)}}
    const text=await page.locator('[data-panel]').innerText(),area=Number(/([\d\s\u202f,]+) m²/.exec(text.slice(text.indexOf('Surface')))[1].replace(/[\s\u202f]/g,'').replace(',','.'));assert.ok(Math.abs(area-3600)<8,'surface '+area);assert.match(text,/Erreur probable/);assert.match(text,/± 4 m/)
    await page.locator('[data-panel]').scrollIntoViewIfNeeded();await look('marche')
    await page.click('[data-walk]');await page.locator('.lma-walk',{hasText:'arrêtée'}).waitFor();await place(200,200);await page.waitForTimeout(300);assert.equal(await count(),8)
    await page.click('[data-save=parcelles]');assert.match(await page.locator('dialog textarea[name=note],dialog [name=note]').inputValue(),/marche GPS au téléphone.*±.*levé/s);await page.evaluate(()=>closeModal())
    // Caméra : à 20 m au sud du lot, cap au nord, la limite la plus proche coupe l’image à la hauteur calculée.
    const plot=await page.evaluate(()=>{const r=landGrid.ctx().rows('parcelles').find(r=>r.designation==='Parcelle Akouédo 12'),p=landGeo.shape(r).pts;return {id:r.id,x:(Math.min(...p.map(q=>q[0]))+Math.max(...p.map(q=>q[0])))/2,y:Math.min(...p.map(q=>q[1]))}})
    await place(plot.x-395000,plot.y-593000-20,5);await page.evaluate(()=>go('foncier-preuves'));await page.click('[data-proof=viser]');await page.selectOption('[data-target]',plot.id+':0');await page.click('[data-look]')
    const turn=(alpha,beta=90)=>page.evaluate(([alpha,beta])=>dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute',{alpha,beta,gamma:0,absolute:true})),[alpha,beta])
    await page.waitForFunction(()=>document.querySelector('.lpr-aim video')?.videoWidth>0);await page.waitForTimeout(500);await turn(0);await page.waitForFunction(()=>document.querySelector('[data-limits] line'))
    const seen=await page.evaluate(()=>{const b=document.querySelector('.lpr-aim'),v=b.querySelector('video'),k=Math.max(b.clientWidth/v.videoWidth,b.clientHeight/v.videoHeight),f=Math.max(v.videoWidth,v.videoHeight)*k/2/Math.tan(33*Math.PI/180);return {want:b.clientHeight/2+1.5/20*f,ys:[...b.querySelectorAll('line')].flatMap(l=>[+l.getAttribute('y1'),+l.getAttribute('y2')])}})
    assert.ok(seen.ys.some(y=>Math.abs(y-seen.want)<3),JSON.stringify(seen));const margin=await page.locator('[data-margin]').innerText();assert.match(margin,/Limites affichées · GPS ± 5 m · boussole précision non communiquée/);assert.match(margin,/décalé d’environ 9 m/)
    await page.locator('.lpr-aim').scrollIntoViewIfNeeded();await look('camera')
    await turn(180);await page.locator('[data-margin]',{hasText:'tournez-vous'}).waitFor();assert.equal(await page.locator('[data-limits] line').count(),0);await page.click('[data-look]')
    // Récepteur RTK : la carte prend sa position et guide au centimètre vers un sommet du terrain.
    await context.grantPermissions(['geolocation']);await page.evaluate(()=>{class Port extends EventTarget{async open(){this.readable=new ReadableStream({start:c=>{this.c=c}})}async close(){}getInfo(){return {}}}const port=globalThis.fakePort=new Port();Object.defineProperty(navigator,'serial',{configurable:true,value:{requestPort:async()=>port,getPorts:async()=>[port]}});landGnss.tab('recepteur')})
    await page.click('[data-serial]');await page.getByText('Connecté, en attente de trames').waitFor()
    const goal=await page.evaluate(id=>{const s=landGeo.shape(landGrid.ctx().rows('parcelles').find(r=>r.id===id));return s.pts[0]},plot.id)
    const send=(dx,q=4)=>page.evaluate(([p,dx,q])=>{const [lon,lat]=landCore.fromUtm(p[0]+dx,p[1],30),dm=(v,n)=>String(Math.trunc(Math.abs(v))).padStart(n,'0')+((Math.abs(v)%1)*60).toFixed(7).padStart(10,'0'),t=new Date().toISOString().slice(11,19).replace(/:/g,'')+'.00',s=b=>'$'+b+'*'+gnssCore.checksum(b)+'\r\n';fakePort.c.enqueue(new TextEncoder().encode(s(`GNGGA,${t},${dm(lat,2)},N,${dm(lon,3)},W,${q},14,0.70,12.340,M,25.100,M,1.0,0001`)+s(`GNGST,${t},,,,,0.008,0.008,0.015`)))},[goal,dx,q])
    await send(-3);await page.waitForTimeout(700);await page.evaluate(()=>go('foncier-carte'));await page.locator('[data-results] button',{hasText:'Akouédo 12'}).click();await page.click('[data-me]');await send(-3);await page.selectOption('[data-goal]','1')
    await page.locator('.lma-arrow',{hasText:'Fixe RTK'}).waitFor();const guide=await page.locator('.lma-arrow').innerText();assert.match(guide,/300[,\d]* cm|3,00 m/);assert.match(guide,/vers le est|vers l’est/);assert.match(guide,/\+300,0 cm est/);await page.locator('.lma-guide').scrollIntoViewIfNeeded();await look('piquet')
    await send(.004);await page.locator('.lma-arrow',{hasText:'Piquet à planter ici'}).waitFor();await page.click('[data-me]')
    assert.deepEqual(errors,[]);console.log('Terrain · '+width+' px : vérifié')
  }finally{if(browser)await browser.close();http.close();app.store?.close?.()}
}
(async()=>{for(const w of [390,1366])await run(w);process.exit()})().catch(e=>{console.error(e);process.exit(1)})
