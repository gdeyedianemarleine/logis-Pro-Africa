// DXF binaire, contours multiples importés, modèle OBJ en 3D, raccordement du lotissement et reculs sur les voies ouvertes.
// Fichiers construits par programme (fixtures/topo-essai.mjs) ; les voies viennent d’une vraie réponse Overture enregistrée.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {chromium}=require('playwright')
async function run(width){
  const {application}=await import('../server.mjs'),{binaryDxf,houseObj}=await import('../fixtures/topo-essai.mjs'),app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const errors=[];browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--enable-unsafe-swiftshader']})
    const page=await(await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',locale:'fr-FR'})).newPage()
    page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
    await page.route('**/api/land-around*',r=>r.fulfill({contentType:'application/json',body:readFileSync(join(__dirname,'../fixtures/overture/reponse-cocody.json'))}))
    const look=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/t'+width+'-'+name+'.png',fullPage:true})}
    const saved=()=>page.waitForFunction(()=>!landGrid.pending()),rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s),out=page.locator('[data-out]')
    const open=async t=>{await page.evaluate(t=>landAtelier.open(t),t);await page.waitForSelector(`[data-tab="${t}"][aria-selected=true]`)}
    const load=async file=>{const [c]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-file]')]);await c.setFiles(file)}
    await page.goto('http://127.0.0.1:'+http.address().port);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    // Le thème sombre passe par le bouton de l’application.
    if(width<500)await page.evaluate(()=>{if(document.documentElement.dataset.theme!=='dark')document.querySelector('#themeToggleBtn')?.click()})

    // 1 · DXF binaire : dessin, carnet et carte.
    const text=await page.evaluate(()=>planDxf.write({items:[{type:'line',layer:'PARCELLES',pts:[[395800,593700,0],[395820,593700,0],[395820,593680,0]],closed:true},{type:'point',layer:'BORNES',pts:[[395801,593690,12]]}]})),cad={name:'essai-binaire.dxf',mimeType:'image/vnd.dxf',buffer:binaryDxf(text)}
    await open('dao');await load(cad);await page.getByText('2 élément(s) lu(s)').or(page.getByText('2 éléments lus')).first().waitFor();assert.ok(await out.locator('.pt-dao').count());await look('dxf')
    await open('carnet');await load(cad);await page.waitForFunction(()=>/BORNES/.test(document.querySelector('[name=points]')?.value||''))
    await page.evaluate(()=>landCadastre.import());await page.setInputFiles('.lca-import [type=file]',cad);await page.locator('[data-epsg]').selectOption('32630');await page.getByText('Importer dans',{exact:false}).or(page.getByText('Enregistrer dans')).first().waitFor()

    // 2 · Contour multiple avec un vide : une fiche par partie, la partie creuse refusée pour les parcelles.
    const geo=await page.evaluate(()=>{const box=(x,y,w,h)=>{const r=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(p=>landGeo.lonlat(p));return [...r,r[0]]};return JSON.stringify({type:'FeatureCollection',features:[{type:'Feature',properties:{nom:'Domaine multiple'},geometry:{type:'MultiPolygon',coordinates:[[box(398000,593000,30,20)],[box(398100,593000,30,20)]]}},{type:'Feature',properties:{nom:'Domaine creux'},geometry:{type:'MultiPolygon',coordinates:[[box(398300,593000,30,20)],[box(398200,593000,30,20),box(398205,593005,5,5)]]}}]})})
    await page.setInputFiles('.lca-import [type=file]',{name:'multiple.geojson',mimeType:'application/geo+json',buffer:Buffer.from(geo)});await page.selectOption('.lca-import [name=target]','parcelles')
    await page.getByText('2 parcelles à vide intérieur refusées').waitFor();await page.getByText('1 contour multiple : une fiche par partie').waitFor();await page.fill('.lca-import [name=source]','Fichier d’essai');await look('import')
    await page.click('.lca-import button.primary');await saved();const parts=(await rows('parcelles')).filter(r=>/^Domaine multiple/.test(r.designation));assert.equal(parts.length,2);assert.ok(!(await rows('parcelles')).some(r=>/^Domaine creux/.test(r.designation)));assert.equal(new Set(parts.map(r=>r.ensemble)).size,1);assert.ok(parts.every(r=>r.levee===600))
    await page.evaluate(id=>landCadastre.show('parcelles',id),parts[0].id);await page.getByText('Contour en plusieurs parties').first().waitFor();await page.getByText('2 parties',{exact:false}).first().waitFor()

    // 3 · Modèle OBJ : faces visibles, souris, clavier et boutons.
    await open('nuage');await load({name:'maison-essai.obj',mimeType:'text/plain',buffer:Buffer.from(houseObj())});await page.waitForSelector('.pm canvas',{timeout:20000})
    const shot=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const c=document.querySelector('.pm canvas'),t=document.createElement('canvas');t.width=60;t.height=40;const x=t.getContext('2d');x.drawImage(c,0,0,60,40);const d=x.getImageData(0,0,60,40).data;let n=0,sum=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>200){n++;sum+=d[i]*(i%997)}ok([n,sum])}))))
    const first=await shot();assert.ok(first[0]>300,'faces visibles '+first);const canvas=page.locator('.pm canvas');await canvas.scrollIntoViewIfNeeded();const b=await canvas.boundingBox()
    await page.mouse.move(b.x+b.width/2,b.y+100);await page.mouse.down();await page.mouse.move(b.x+b.width/2+90,b.y+130,{steps:4});await page.mouse.up();const turned=await shot();assert.notDeepEqual(turned,first)
    await canvas.focus();for(const k of ['ArrowLeft','ArrowDown','+'])await page.keyboard.press(k);const keyed=await shot();assert.notDeepEqual(keyed,turned);await page.keyboard.press('Home');assert.deepEqual(await shot(),first)
    // Un doigt tourne, deux doigts agrandissent.
    await canvas.scrollIntoViewIfNeeded();const z=await canvas.boundingBox(),touch=await page.context().newCDPSession(page),cx=z.x+z.width/2,cy=z.y+z.height/2,send=(type,...p)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:p.map(([x,y],id)=>({x,y,id}))})
    await send('touchStart',[cx,cy]);await send('touchMove',[cx+50,cy]);await send('touchEnd');const swiped=await shot();assert.notDeepEqual(swiped,first)
    await send('touchStart',[cx-30,cy],[cx+30,cy]);await send('touchMove',[cx-70,cy],[cx+70,cy]);await send('touchEnd');assert.ok((await shot())[0]>swiped[0]*1.3,'agrandi à deux doigts');await page.click('[data-view=biais]')
    await page.click('[data-view=tint]');assert.equal(await page.getAttribute('[data-view=tint]','aria-pressed'),'true');for(const v of ['dessus','face','biais'])await page.click('[data-view='+v+']');await look('obj')
    for(const x of await page.locator('.pm button').all())assert.ok((await x.boundingBox()).height>=43.5)
    await load({name:'points.obj',mimeType:'text/plain',buffer:Buffer.from('v 0 0 0\nv 1 0 1\nv 0 1 2\n')});await out.getByText('aucune face lisible').waitFor();assert.equal(await page.locator('.pm').count(),0)

    // 4 · Lotissement : aucune voie, voie du registre, puis voies ouvertes.
    await open('lotir');await out.getByText('le raccordement n’est pas contrôlé').first().waitFor()
    const ground=await page.evaluate(()=>landCore.readPoints(landAtelier.values('lotir').points).map(p=>[p.x,p.y]))
    await page.evaluate(g=>{const x=Math.max(...g.map(p=>p[0]))+12;landGrid.add('zones',[landSheets.clean('zones',{nom:'Rue de l’essai',nature:'Emprise de voie',forme:'Ligne',source:'Saisie d’essai',contour:[[x,g[0][1]-200],[x,g[0][1]+500]].map(p=>p.join(' ')).join('\n')})])},ground);await saved()
    await open('contour');await open('lotir');await out.locator('td',{hasText:'Rue de l’essai'}).first().waitFor();assert.ok(await out.locator('.pt-link').count()>=1);assert.match(await out.locator('.pt-picks').innerText(),/Raccordée/);await look('lotir')
    await page.fill('[name=reach]','0');await out.getByText('le raccordement n’est pas contrôlé').first().waitFor();await page.fill('[name=reach]','30')
    const spot=await page.evaluate(()=>{const [x,y]=landCore.toUtm(-3.9801,5.36,30);return [[0,0],[150,0],[150,120],[0,120]].map((p,i)=>`B${i+1} ; ${x-75+p[0]} ; ${y-60+p[1]}`.replaceAll('.',',')).join('\n')})
    await page.fill('[name=points]',spot);await out.getByText('Aucune voie existante connue').waitFor();await page.click('[data-do=roads]');await out.locator('td',{hasText:'OpenStreetMap par Overture Maps'}).first().waitFor();await look('lotir-ouvert')

    // 5 · Reculs : règle saisie, voie ouverte lue, source citée, puis fiche de contrôle.
    await page.evaluate(()=>landGrid.add('parcelles',[landSheets.clean('parcelles',{designation:'Terrain essai recul',commune:'Cocody',contour:landGeo.contour([[-3.9803,5.3598],[-3.9799,5.3598],[-3.9799,5.3602],[-3.9803,5.3602]]),lat:5.36,lon:-3.9801})]));await saved()
    await page.evaluate(()=>landGrid.add('reculs',[landSheets.clean('reculs',{element:'Rue',distance:400,depuis:'Axe',reference:'Valeur d’essai, sans portée légale'})]));await saved()
    const id=(await rows('parcelles')).find(r=>r.designation==='Terrain essai recul').id
    await page.evaluate(n=>landCadastre.show('parcelles',n),id);await page.getByText('Voies non lues pour ce terrain').waitFor();await page.click('[data-around]');await page.click('[data-search]');const panel=page.locator('[data-group=reculs]');await panel.waitFor({timeout:20000})
    const said=await panel.innerText();assert.match(said,/Recul insuffisant selon le tracé ouvert/);assert.match(said,/Valeur d’essai/);assert.match(said,/OpenStreetMap par Overture Maps/);assert.match(said,/Mesurez sur place/);await look('reculs')
    await page.evaluate(n=>landCadastre.show('parcelles',n),id);await page.getByText('Recul insuffisant selon le tracé ouvert').waitFor();await look('fiche')
    assert.deepEqual(errors,[]);console.log('Topographie · '+width+' px · parcours vérifié')
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
;(async()=>{for(const w of (process.env.W||'1366,390').split(','))await run(+w)})().catch(e=>{console.error(e);process.exit(1)})
