// Extrait topographique lu par la reconnaissance locale, import avec projection et paramètres Helmert.
const assert=require('node:assert/strict'),{createServer}=require('node:http'),{once}=require('node:events'),{chromium}=require('playwright')
async function run(width){
  const {application}=await import('../server.mjs'),app=await application(':memory:'),http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening');browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',locale:'fr-FR'}),page=await context.newPage(),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message))
    const look=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/fic'+width+'-'+name+'.png',fullPage:true})}
    const saved=()=>page.waitForFunction(()=>!landGrid.pending())
    await page.goto('http://127.0.0.1:'+http.address().port);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const tab=async()=>{await page.evaluate(()=>landCadastre.import());await page.waitForSelector('.lca-extract')}
    await tab()
    // Image d’essai dessinée ici : un tableau de bornes imprimé, lu par le vrai lecteur local.
    const png=Buffer.from((await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1500;c.height=760;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,1500,760);x.fillStyle='#111';x.font='40px Arial';['TABLEAU DES COORDONNEES','Bornes      X (m)              Y (m)','B1      395900,12      593771,40','B2      395925,12      593771,40','B3      395925,12      593751,40','B4      395900,12      593751,40','Superficie : 500,00 m2'].forEach((t,i)=>x.fillText(t,80,90+i*95));return c.toDataURL('image/png')})).split(',')[1],'base64')
    await page.setInputFiles('[data-extract]',{name:'extrait.png',mimeType:'image/png',buffer:png});await page.waitForSelector('[data-xr]',{timeout:60000})
    const values=await page.locator('[data-xr]').evaluateAll(l=>l.map(i=>i.value));if(width===390)console.log('Lecture réelle :',values.join(' '))
    assert.equal(values.length,12);assert.ok(await page.locator('[data-xplace]').isDisabled(),'placement interdit avant relecture')
    // La relecture corrige ce que la lecture a manqué, puis doit être confirmée.
    const good=['B1','395900,12','593771,40','B2','395925,12','593771,40','B3','395925,12','593751,40','B4','395900,12','593751,40'];for(const [i,v] of good.entries())if(values[i]!==v)await page.locator('[data-xr]').nth(i).fill(v)
    assert.match(await page.locator('[data-xv]').innerText(),/500 m²/);await look('extrait')
    await page.check('[data-xread]');await page.locator('[data-xr]').nth(1).fill('395900,13');assert.ok(await page.locator('[data-xplace]').isDisabled(),'une correction demande une nouvelle confirmation');await page.locator('[data-xr]').nth(1).fill('395900,12')
    await page.check('[data-xread]');await page.click('[data-xplace]');await page.fill('dialog[open] [name=designation]','Terrain extrait');await page.evaluate(()=>document.querySelector('dialog[open] form').requestSubmit());await saved()
    const row=await page.evaluate(()=>{const r=landGrid.ctx().rows('parcelles').find(r=>r.designation==='Terrain extrait');return {n:r.note,p:landGeo.shape(r).pts[0]}});assert.match(row.n,/relues par/);assert.ok(Math.abs(row.p[0]-395900.12)<.02)

    // DXF sans projection : la question est posée, puis la couche est placée.
    await tab();const ring=[[395815,593650],[395830,593650],[395830,593690],[395815,593690]],dxf=['0','SECTION','2','ENTITIES','0','LWPOLYLINE','8','CANAL','90','4','70','1',...ring.flatMap(p=>['10',String(p[0]),'20',String(p[1])]),'0','ENDSEC','0','EOF'].join('\n')
    await page.setInputFiles('.lca-import [type=file]',{name:'canal.dxf',mimeType:'application/dxf',buffer:Buffer.from(dxf)});await page.getByText('n’indique pas sa projection').waitFor();await look('projection')
    await page.selectOption('[data-epsg]','32630');await page.selectOption('.lca-import [name=nature]','Canalisation');assert.match(await page.locator('.lca-import').innerText(),/projection choisie par vous/);await page.click('.lca-import form .primary');await saved()
    assert.ok(await page.evaluate(()=>landGrid.ctx().rows('zones').some(z=>z.nom==='CANAL 1')))

    // Helmert : paramètres saisis, origine demandée, écart mesuré sur un point connu.
    await page.evaluate(()=>landAtelier.open('conversion'));await page.waitForSelector('[name=helmert]');await page.fill('[name=points]','P1 ; 5,374466944 ; -3,939663971');await page.selectOption('[name=from]','geo');await page.fill('[name=helmert]','-124,76 ; 53 ; 466,79 ; 0 ; 0 ; 0 ; 0');await page.fill('[name=known]','P1 ; 395844,12 ; 593671,40')
    const go=()=>page.evaluate(()=>document.querySelector('[name=helmert]').form.requestSubmit());await go();await page.getByText('origine des paramètres').first().waitFor()
    await page.fill('[name=origin]','Registre EPSG');await go();await page.getByText('Écarts sur vos points connus').waitFor();const cells=await page.locator('h3:has-text("Écarts") + .ls-scroll td').allInnerTexts();assert.ok(Math.abs(parseFloat(cells[3].replace(',','.')))<.01,cells.join());await look('helmert')
    assert.deepEqual(errors,[]);console.log('Extrait, imports et Helmert · '+width+' px : vérifié')
  }finally{await browser?.close();http.closeAllConnections?.();http.close();app.close?.()}
}
;(async()=>{for(const w of [390,1366])await run(w)})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
