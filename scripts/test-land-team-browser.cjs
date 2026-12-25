// Badges QR, paie des journaliers, carnet de bord, comptabilité de syndic et cadres de bailleurs · ordinateur et téléphone.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
async function run(width){
  const {application}=await import('../server.mjs'),app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port,errors=[]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const c=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR',geolocation:{latitude:5.36,longitude:-3.98,accuracy:12},permissions:['geolocation']}),page=await c.newPage()
    page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load|mises à jour/.test(m.text()))errors.push(m.text())})
    // Sans lecteur du navigateur : c’est le lecteur local qui travaille.
    await c.addInitScript(()=>{window.print=()=>{};delete window.BarcodeDetector})
    const look=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);if(process.env.SHOTS)await page.screenshot({animations:'disabled',style:'.toast,#toast,#toasts{visibility:hidden}',path:process.env.SHOTS+'/t'+width+'-'+name+'.png',fullPage:true})}
    const box='dialog[open] ',submit=()=>page.click(box+'form .btn.primary.wide'),closed=()=>page.waitForFunction(()=>!document.querySelector('dialog[open]')),flat=async s=>(await page.locator(s).innerText()).replace(/\s/g,' ')
    // Texte des feuilles du classeur téléchargé.
    const cells=async f=>page.evaluate(b=>Object.entries(fflate.unzipSync(Uint8Array.from(atob(b),c=>c.charCodeAt(0)))).filter(([k])=>k.includes('worksheets')).map(([,v])=>new TextDecoder().decode(v)).join(''),readFileSync(await f.path()).toString('base64'))
    await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]');if(width<500)await page.evaluate(()=>{if(document.documentElement.getAttribute('data-theme')!=='dark')toggleTheme()})
    const add=(sheet,cells)=>page.evaluate(([sheet,cells])=>api('land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({ops:[{op:'add',sheet,cells}]})}).then(r=>r.rows[0].id),[sheet,cells])
    const rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s),day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10),year=new Date().getUTCFullYear()-1
    const ali=await add('personnel',{nom:'Ali Parcours',fonction:'Journalier',actif:true,lat:5.3,lon:-4});await add('journaliers',{libelle:'Essai',fonction:'Journalier',jour:6000,duree:8,partielle:'Au prorata des heures',depuis:day(-60),source:'Accord d’essai'})
    for(const n of [-3,-2])await add('pointages',{objet:'Présence',personne:ali,date:day(n),lieu:'Terrain',arrivee:'08:00',depart:'17:00',pause:60})
    const land=await add('parcelles',{designation:'Terrain parcours',lat:5.35,lon:-4}),car=await add('vehicules',{immatriculation:'PARCOURS 1',km:1000}),job=await add('missions',{objet:'Mission parcours',parcelle:land,debut:day(0),chef:ali,vehicule:car})
    const co=await add('copros',{nom:'Résidence parcours',base:100}),lots=[await add('coprolots',{numero:'P1',copro:co,tantiemes:33}),await add('coprolots',{numero:'P2',copro:co,tantiemes:67})];for(const lot of lots)await add('appels',{objet:'Charges essai',lot,nature:'Charges courantes',date:year+'-02-01',echeance:year+'-03-01',montant:50000})
    await page.waitForFunction(id=>landGrid.ctx().rows('coprolots').some(r=>r.copro===id),co)

    // Badge : le QR vient du serveur, il est lu sur une photo par le lecteur local, avec la position.
    await page.evaluate(()=>landDesk.team('badges'));await page.waitForSelector('[data-cards]');await look('badges')
    const token=await page.evaluate(async([who,from])=>(await officeKit.post('land-badges',{action:'cards',people:[who],from,days:1})).cards[0].days[0].token,[ali,day(0)])
    const photo=text=>page.evaluate(async text=>{const q=qrcode(0,'M');q.addData(text,'Byte');q.make();const n=q.getModuleCount(),k=5,c=document.createElement('canvas');c.width=1000;c.height=1300;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#000';for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(q.isDark(i,j))x.fillRect(560+j*k,850+i*k,k,k);return c.toDataURL('image/png').split(',')[1]},text).then(s=>({name:'badge.png',mimeType:'image/png',buffer:Buffer.from(s,'base64')}))
    const read=async(way,text,want)=>{await page.selectOption('[data-read] [name=way]',way);await page.check('[data-read] [name=accord]');await page.click('[data-read] .primary');await page.waitForSelector(box+'.qrr');await page.setInputFiles(box+'input[type=file]',await photo(text));await page.locator(box+'[data-state]',{hasText:want}).waitFor()}
    await read('arrivee',token,'Ali Parcours · arrivée à');await look('lecteur');await page.click(box+'[data-quit]');await closed();await read('depart',token,'Ali Parcours · départ à');await page.click(box+'[data-quit]');await closed()
    await read('arrivee',token.slice(0,-1)+(token.endsWith('A')?'B':'A'),'Badge non reconnu');await page.click(box+'[data-quit]');await closed()
    const badge=(await rows('pointages')).find(r=>r.personne===ali&&r.date===day(0));assert.ok(Math.abs(badge.lat-5.36)<.001&&Math.abs(badge.latfin-5.36)<.001);await page.getByText('Badge vérifié').first().waitFor()
    // Départ sans badge : aucune position sans la case cochée.
    const hand=await add('pointages',{objet:'Présence',personne:ali,date:day(0),lieu:'Terrain',mission:job,arrivee:'00:00'});await page.waitForFunction(id=>landGrid.ctx().rows('pointages').some(r=>r.id===id),hand)
    for(const gps of [false,true]){await page.evaluate(id=>landTeam.leave(id),hand);await page.waitForSelector(box+'[name=gps]');assert.equal(await page.isChecked(box+'[name=gps]'),false);if(gps)await page.check(box+'[name=gps]');await submit();await closed();await page.waitForFunction(()=>!landGrid.pending());const r=(await rows('pointages')).find(x=>x.id===hand);assert.equal(r.latfin===undefined||r.latfin===null,!gps)}
    await page.evaluate(id=>landDesk.mission(id),job);await page.waitForSelector('[data-badge]');await look('terrain');await page.click('[data-badge]');await page.waitForSelector(box+'[data-read]');await page.evaluate(()=>closeModal())

    // Paie : calcul, arrêt, paiement, bulletin sans cotisation inventée, export.
    await page.evaluate(()=>landDesk.team('journaliers'));await page.waitForSelector('[data-calc]');await page.fill('[data-calc] [name=from]',day(-3));await page.fill('[data-calc] [name=to]',day(-1));await page.click('[data-calc] .primary');await page.waitForSelector('[data-plan]')
    assert.match(await flat('[data-plan]'),/Ali Parcours.*12 000/);await look('paie-calcul');for(const i of await page.locator('[data-keep]').all())if(+await i.getAttribute('data-keep')!==ali)await i.uncheck()
    await page.click('[data-freeze]');await page.check(box+'[name=sure]');await submit();await page.waitForSelector('[data-sign]');await look('paie-feuille')
    await page.click('[data-paid]');await submit();await closed();await page.getByText('Payée le').waitFor();const [xls]=await Promise.all([page.waitForEvent('download'),page.click('[data-file=xlsx]')]);assert.ok((await cells(xls)).includes('Ali Parcours'))
    const paper=async click=>{await page.evaluate(()=>{window.__paper='';window.__keep||=printSheet;printSheet=(t,h)=>{window.__paper=h}});await page.click(click);return (await page.evaluate(()=>window.__paper)).replace(/\s/g,' ')}
    const slip=await paper('[data-slip]');assert.match(slip,/Aucun taux de cotisation n’est saisi/);assert.match(slip,/<b>12 000<\/b>/);assert.match(await paper('[data-sign]'),/Signature/)
    await page.click('[data-back]');await page.waitForSelector('[data-calc]');await page.click('[data-calc] .primary');await page.locator('[data-plan]',{hasText:'déjà payée'}).waitFor()

    // Carnet de bord : estimation, écart, recul refusé.
    await page.evaluate(()=>landDesk.team('bord'));await page.click('[data-out2="'+car+'"]');await page.waitForSelector(box+'[name=depart]');const km=+(await page.inputValue(box+'[name=estime]')).replace(',','.');assert.ok(km>10&&km<12,'estimation '+km)
    await page.fill(box+'[name=depart]','990');await submit();await page.locator(box+'.g-error',{hasText:'recule'}).waitFor();await page.fill(box+'[name=depart]','1000');await submit();await closed()
    await page.click('[data-back2]');await page.fill(box+'[name=retour]','1030');await submit();await closed();await page.getByText('Cohérent').first().waitFor();const trip=(await rows('trajets')).find(t=>t.vehicule===car);assert.equal(trip.retour,1030);await look('bord')

    // Syndic : comptes, ouverture, appels, encaissement, dépense, clôture.
    await page.evaluate(id=>landDesk.books(id),co);await page.waitForSelector('[data-account]')
    for(const [role,number] of [['banque','521'],['copros','450'],['provisions','701'],['fournisseurs','401'],['charges','605']]){await page.click('.ls-exports [data-account]');await page.selectOption(box+'[name=role]',role);await page.fill(box+'[name=number]',number);await page.fill(box+'[name=title]','Compte '+role);await submit();await closed()}
    await look('syndic-comptes');await page.click('[data-start]');await page.fill(box+'[name=start]',year+'-01-01');await submit();await closed();await page.click('[data-sync]');await page.waitForFunction(()=>!document.querySelector('[data-sync]'))
    await page.locator('[data-receive]').first().click();await page.fill(box+'[name=amount]','50 000');await page.fill(box+'[name=date]',year+'-03-02');await submit();await closed();await page.waitForFunction(id=>landGrid.ctx().rows('appels').some(a=>a.lot===id&&a.regle===50000),lots[0])
    await page.click('[data-charge]');await page.fill(box+'[name=label]','Gardiennage');await page.fill(box+'[name=amount]','100001');await page.fill(box+'[name=date]',year+'-06-01');await page.check(box+'[name=paid]');await submit();await closed();await look('syndic-journal')
    await page.click('[data-tabs=lots]');await page.waitForSelector('[data-statement]');await look('syndic-lots');assert.match(await paper('[data-statement]'),/Encaissement lot P1/)
    await page.click('[data-tabs=balance]');await page.getByRole('heading',{name:'Balance'}).waitFor();await look('syndic-balance');await page.click('[data-tabs=cloture]');await page.click('[data-plan] .primary');await page.waitForSelector('[data-shut]')
    assert.match(await flat('.lt'),/33 000.*67 001/);await look('syndic-cloture');await page.click('[data-shut]');await page.check(box+'input[type=checkbox]');await submit();await closed();await page.getByText('Figé').waitFor();const [book]=await Promise.all([page.waitForEvent('download'),page.click('[data-year$=xlsx]')]);assert.ok((await cells(book)).includes('67001'))

    // Cadre de bailleur : rubriques dans l’ordre choisi, rubrique libre, Excel.
    const mark=await add('indicateurs',{nom:'Titres remis',projet:'Programme parcours',cible:100,depart:0,constate:25});await page.waitForFunction(id=>landGrid.ctx().rows('indicateurs').some(r=>r.id===id),mark)
    await page.evaluate(()=>landReports.tab('bailleurs'));await page.click('[data-frameadd]');await page.fill(box+'[name=nom]','Cadre parcours');await page.fill(box+'[name=bailleur]','Bailleur essai');await page.fill(box+'[name=source]','Document fictif du parcours');await page.fill(box+'[name=niveaux]','Objectif ; Produit')
    await page.click(box+'[data-more]');await page.locator(box+'.lf-row input').last().fill('Hypothèses');await page.click(box+'[data-move="3:-1"]');await look('cadre-reglage');await submit();await closed()
    await page.click('[data-attach]');await page.check(box+'[value="'+mark+'"]');await submit();await closed();await page.click('[data-fill="'+mark+'"]');await page.selectOption(box+'[name=niveau]','Produit');await page.fill(box+'textarea','Terrains accessibles');await submit();await closed()
    const heads=await page.locator('.rp-table',{hasText:'Cadre parcours'}).locator('th').allInnerTexts();assert.deepEqual(heads.slice(0,4).map(x=>x.toLowerCase()),['indicateur','cible','hypothèses','réalisé']);await look('cadre');const [file]=await Promise.all([page.waitForEvent('download'),page.click('[data-framefile]')]);assert.ok((await cells(file)).includes('Terrains accessibles'))
    assert.deepEqual(errors,[]);console.log('Équipe et syndic · '+width+' px : réussi')
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close?.()}
}
;(async()=>{await Promise.all((process.env.WIDTH?[+process.env.WIDTH]:[1366,390]).map(run))})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})
