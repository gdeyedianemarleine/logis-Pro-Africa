// Plans, dessin DXF, dossier technique et lotissement · parcours complets sur téléphone et ordinateur.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {readFileSync,writeFileSync}=require('node:fs')

async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:'),http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block'}),errors=[]
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.goto('http://127.0.0.1:'+http.address().port);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const out=page.locator('[data-out]'),shot=async n=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),n+' déborde à '+width);if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/p'+width+'-'+n+'.png',fullPage:true})}
    const open=async t=>{await page.evaluate(k=>landAtelier.open(k),t);await page.waitForSelector('[data-tab='+t+'][aria-selected=true]')}
    const saved=()=>page.waitForFunction(()=>!landGrid.pending()),take=async x=>{const [d]=await Promise.all([page.waitForEvent('download'),page.click('[data-x='+x+']')]);return readFileSync(await d.path())}
    const add=async(sheet,rows)=>{await page.evaluate(([s,r])=>landGrid.add(s,r),[sheet,rows]);await saved();return page.evaluate(([s,n])=>state.landRows.filter(r=>r.sheet===s).slice(-n).map(r=>r.id),[sheet,rows.length])}
    const box=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(p=>p.join(' ')).join('\n'),X=410000,Y=600000

    // --- Plan coté lié à une parcelle : riverains, solde, numéro, nord magnétique, logo, PDF exact ---
    const client=await page.evaluate(()=>state.contacts[0]?.id)
    const [plot]=await add('parcelles',[{designation:'Parcelle essai plan',commune:'Cocody',ilot:'3',lot:'7',proprietaire:client,contour:box(X,Y,20,25)},{designation:'Voisin est',ilot:'3',lot:'8',contour:box(X+20,Y,20,25)}])
    await add('zones',[{nom:'Rue des Manguiers',nature:'Emprise de voie',contour:box(X-60,Y-12,200,12)}])
    const [file]=await add('dossiers',[{objet:'Bornage essai',parcelle:plot}])
    const [record]=await add('plans',[{titre:'Plan essai',parcelle:plot,etat:'Brouillon'}])
    const logo=()=>page.evaluate(()=>{const c=document.createElement('canvas');c.width=120;c.height=60;const g=c.getContext('2d');g.fillStyle='#0f766e';g.fillRect(0,0,120,60);state.documentSettings={...state.documentSettings,branding:{...state.documentSettings?.branding,logoDataUrl:c.toDataURL('image/png')},documentTemplates:{receiptAccentColor:'#0f766e'}}})
    await logo();await open('dessin');await page.selectOption('[name=plot]',String(plot));await out.getByText('Rue des Manguiers').first().waitFor()
    assert.match(await page.inputValue('[name=near]'),/Îlot 3 Lot 8/);assert.equal(await page.inputValue('[name=nom]'),'Parcelle essai plan')
    let text=await out.locator('.sv-sheet').textContent();assert.match(text,/WMM2025/);assert.match(text,/° Ouest/);assert.match(text,/PROJET/);assert.equal(await out.locator('.sv-sheet image').count(),1)
    await page.fill('[name=details]','1 ; 410004 ; 600004 ; 12,0 ; PL1:Cacao\n2 ; 410010 ; 600004 ; 12,0 ; PL1\n3 ; 410010 ; 600012 ; 12,0 ; PL1\n4 ; 410004 ; 600012 ; 12,0 ; PL1\n5 ; 410013 ; 600002 ; 11,0 ; EU1:PVC 200\n6 ; 410013 ; 600022 ; 10,8 ; EU1\n7 ; 410013 ; 600012 ; 10,9 ; RG')
    await page.selectOption('[name=status]','final');await out.getByText('Eaux usées').first().waitFor()
    assert.ok(!(await out.locator('.sv-sheet').textContent()).includes('NON VALABLE'));assert.match(await out.innerText(),/48 *\s*00 a 48 ca/);assert.match(await out.innerText(),/20,00\s+1\s+11,000\s+10,800\s+1,00/)
    await page.selectOption('[name=record]',String(record));await out.getByText('Attribué à la validation').first().waitFor();assert.match(await out.locator('.sv-sheet').textContent(),/PROJET/)
    await page.evaluate(id=>landGrid.change?0:api('land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':'essai-validation-1'},body:JSON.stringify({ops:[{op:'set',id,cells:{etat:'Validé'}}]})}).then(r=>{state.landRows=state.landRows.map(x=>r.rows.find(y=>y.id===x.id)||x)}),record)
    await open('dessin');text=await out.locator('.sv-sheet').textContent();assert.match(text,/CAB-\d{4}-ABJ-00001-V1/);assert.ok(!text.includes('PROJET'))
    // Une facture impayée remet le filigrane, même sur la version à signer, l’image du DXF comprise.
    const [bill]=await add('factures',[{reference:'F-ESSAI',client,dossier:file,type:'Facture',date:'2026-01-10',ht:150000,tva:0,etat:'Émise'}])
    await logo();await open('dessin');assert.match(await out.locator('.sv-sheet').textContent(),/NON SOLDÉ/);assert.match(await out.innerText(),/Reste dû : 150\s000 FCFA/);await shot('dessin')
    assert.match((await take('dxf')).toString(),/NON SOLD\\U\+00C9/)
    const pdf=await take('pdf');if(process.env.SHOTS)writeFileSync(process.env.SHOTS+'/direct'+width+'.pdf',pdf)
    assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.match(pdf.toString('latin1'),/MediaBox\[0 0 841\.8898 595\.2756\]/);assert.ok(pdf.includes('DCTDecode'))
    await page.selectOption('[name=paper]','A0');await out.getByText('A0 paysage').waitFor();assert.match((await take('pdf')).toString('latin1'),/MediaBox\[0 0 3370\.3937 2383\.937\]/);await page.selectOption('[name=paper]','A4')
    await page.selectOption('[name=sign]','oui');await page.evaluate(()=>{window.printSheet=(t,h)=>{window.printed=h}});await page.click('[data-x=sheet]')
    const html=await page.evaluate(()=>window.printed);assert.match(html,/reconnaissance contradictoire/);assert.match(html,/nomenclature/)
    const paper=await browser.newPage();await paper.setContent('<!DOCTYPE html><style>body{margin:0;font:10pt Arial}table{width:100%;border-collapse:collapse}td,th{border:1px solid #999}</style>'+html);const print=await paper.pdf({preferCSSPageSize:true,printBackground:true});assert.equal(print.toString('latin1').match(/\/Type\s*\/Page\b/g).length,3);if(process.env.SHOTS)writeFileSync(process.env.SHOTS+'/imprime'+width+'.pdf',print);await paper.close()

    // --- Découpage avec voirie : variantes classées, puis plan de lotissement avec périmètre ---
    await open('lotir');await out.getByText('Variante A').first().waitFor();assert.ok(await out.locator('.pt-picks button').count()>=2)
    await page.click('.pt-picks [data-n="1"]');assert.equal(await page.locator('.pt-picks [data-n="1"]').getAttribute('aria-pressed'),'true');await shot('lotir')
    const lots=await take('csv');assert.match(lots.toString(),/"Îlot 1 · Lot 1";1;1;/)
    await page.fill('[name=road]','1');await out.getByText('voie de 3 m au moins').waitFor();await page.fill('[name=road]','12');await out.locator('.pt-lots').waitFor()
    await page.click('[data-x=dessin]');await page.waitForSelector('[data-tab=dessin][aria-selected=true]');await out.getByText('Voirie et reste').first().waitFor();assert.match(await out.locator('.sv-sheet').textContent(),/PLAN DE LOTISSEMENT/);await shot('lotissement')

    // --- Intérieur et façade ---
    await open('interieur');await out.getByText('73,16 m²').first().waitFor();assert.equal((await take('pdf')).subarray(0,5).toString(),'%PDF-')
    // Mur courbe : une flèche trop forte est refusée, puis un demi-cercle de 1,5 m de rayon sur un rectangle de 4 × 3 m, puis un pan coupé.
    await page.fill('[name=rooms]','Salon ; 0 ; 0 ; 4 ; 0 ; ~2 ; 4 ; 3 ; 0 ; 3');await out.getByText('moitié du mur').waitFor()
    await page.fill('[name=rooms]','Salon ; 0 ; 0 ; 4 ; 0 ; ~1,5 ; 4 ; 3 ; 0 ; 3\nBureau ; 6 ; 0 ; 9 ; 0 ; 9 ; 3 ; 7 ; 3');await out.getByText('Bureau').first().waitFor();const free=(await out.innerText()).replace(/\s/g,' ');assert.match(free,/Bureau 3,00 3,00 7,50/);assert.match(free,/Salon 5,50 3,00 15,52/);assert.equal((await take('pdf')).subarray(0,5).toString(),'%PDF-');assert.match((await take('dxf')).toString(),/CLOISONS/)
    await page.selectOption('[name=view]','facade');await out.getByText('Façade nette').waitFor();assert.match(await out.innerText(),/65,84 m²/);await shot('facade')
    await page.fill('[name=rooms]','Mur ; 0 ; 0 ; 5 ; 3\nPorte ; 4,5 ; 0 ; 1 ; 2');await out.getByText('Porte est en dehors de la façade').waitFor()

    // --- Dessin DXF : lecture, sélection à la souris, déplacement, calque, ajout, annulation, réexport relu ---
    await open('dao');const load=async f=>{const [c]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-file]')]);await c.setFiles(f)}
    const dxf=await page.evaluate(()=>planDxf.write({items:[{type:'line',layer:'MUR',closed:true,pts:[[0,0,0],[30,0,0],[30,20,0],[0,20,0]]},{type:'circle',layer:'PUITS',pts:[[15,10,0]],r:3},{type:'text',layer:'TEXTES',pts:[[2,2,0]],text:'Été',h:1}]}))
    await load({name:'essai.dxf',mimeType:'text/plain',buffer:Buffer.from(dxf)});await out.getByText('essai.dxf').first().waitFor()
    await load({name:'plan.dwg',mimeType:'application/octet-stream',buffer:Buffer.from('AC1032')});await page.getByText('Le format DWG n’est pas pris en charge. Enregistrez').first().waitFor()
    await page.locator('.pt-dao').scrollIntoViewIfNeeded()
    const spot=await page.locator('.pt-dao [data-e="2"] circle').last().boundingBox();await page.mouse.move(spot.x+spot.width,spot.y+spot.height/2);await page.mouse.down();await page.mouse.move(spot.x+spot.width+40,spot.y+spot.height/2,{steps:4});await page.mouse.up()
    await out.getByText('Cercle · rayon 3 m',{exact:true}).waitFor()
    await page.fill('[name=dx]','5');await page.fill('[name=dy]','-2,5');await page.fill('[name=layer]','FORAGE');await page.click('[data-do=layer]');await page.click('[data-do=move]')
    await page.selectOption('[data-pick]',{index:2});await page.click('[data-do=remove]')
    await page.fill('[name=coords]','0 ; 0\n30 ; 20');await page.click('[data-do=add][data-n=line]');await page.click('[data-do=add][data-n=point]');await page.click('[data-do=undo]');await page.waitForTimeout(60);await shot('dao')
    const back=await page.evaluate(t=>planDxf.parse(t).items,(await take('dxf')).toString())
    assert.deepEqual(back.map(e=>[e.type,e.layer]),[['line','MUR'],['circle','FORAGE'],['line','FORAGE'],['point','FORAGE']])
    assert.equal(back[1].pts[0][1],7.5);assert.ok(back[1].pts[0][0]>21&&back[1].pts[0][0]<26,String(back[1].pts[0][0]))
    // Tracé au pointeur : accroché aux sommets du mur.
    await page.click('[data-do=mode][data-n=ligne]');await page.locator('.pt-dao').scrollIntoViewIfNeeded()
    const wall=await page.locator('.pt-dao [data-e="1"] path').last().boundingBox();for(const [x,y] of [[2,2],[wall.width-2,2]])await page.mouse.click(wall.x+x,wall.y+y)
    await page.click('[data-do=done][data-n="0"]');assert.deepEqual(await page.evaluate(t=>planDxf.parse(t).items.at(-1).pts,(await take('dxf')).toString()),[[0,20,0],[30,20,0]])

    // --- Dossier technique, photo rapprochée du registre des preuves, plan de situation ---
    const image=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=320;c.height=240;const g=c.getContext('2d');g.fillStyle='#7aa';g.fillRect(0,0,320,240);g.fillStyle='#a33';g.fillRect(120,90,80,60);return c.toDataURL('image/jpeg').split(',')[1]}),photo=Buffer.from(image,'base64')
    await add('preuves',[{objet:'Borne B1',nature:'Photo',parcelle:plot,borne:'B1',date:'2026-02-03',fichier:'b1.jpg',empreinte:require('node:crypto').createHash('sha256').update(photo).digest('hex')}])
    await open('dossier');await page.selectOption('[name=plot]',String(plot));await out.locator('.pt-map').waitFor();await page.waitForFunction(()=>!document.querySelector('[data-out] [role=status]'))
    assert.match(await out.innerText(),/OpenStreetMap/)
    const pick=async(name,buffer)=>{const [c]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-do=photos]')]);await c.setFiles({name,mimeType:'image/jpeg',buffer})}
    await pick('b1.jpg',photo);await out.getByText('Conforme au registre des preuves').waitFor();await pick('autre.jpg',Buffer.concat([photo,Buffer.from([0])]));await out.getByText('autre.jpg n’est pas dans le registre').waitFor()
    // Réponse enregistrée : aucun appel au réseau pendant l’essai.
    await page.route('**/api/land-around?*',r=>r.fulfill({json:{version:'essai',voies:{total:1,proches:[{id:'1',nom:'Voie essai',sorte:'road',classe:'residential',surface:'Revêtue',d:5,pts:[[-3.822,5.42],[-3.802,5.436]]}]},batiments:{total:0,proches:[]}}}))
    await page.selectOption('[name=record]',String(record));await page.fill('[name=memo]','Objet saisi par le géomètre <b>')
    await page.click('[data-do=streets]');await out.getByText('Voie essai').waitFor();await shot('dossier')
    const printed=async()=>{await page.evaluate(()=>{window.printed=null});await page.click('[data-x=report]');return page.evaluate(()=>window.printed)}
    const pack=await printed();for(const t of [/Dossier technique/,/Mémoire technique/,/Tableau des coordonnées/,/EXTRAIT TOPOGRAPHIQUE/,/Plan de situation/,/Procès-verbal de bornage/,/registre des preuves n° \d+/,/CAB-\d{4}-ABJ-00001-V1/,/class="stamp">NON SOLDÉ/,/&lt;b>|&lt;b&gt;/])assert.match(pack,t)
    const book=await browser.newPage();await book.setContent('<!DOCTYPE html>'+pack);const all=await book.pdf({preferCSSPageSize:true,printBackground:true});assert.equal(all.toString('latin1').match(/\/Type\s*\/Page\b/g).length,7);if(process.env.SHOTS)writeFileSync(process.env.SHOTS+'/dossier'+width+'.pdf',all);await book.close()
    await page.selectOption('[name=kind]','fiche');await out.getByText('Fiche d’identification').first().waitFor();const card=await printed();assert.match(card,/class="lead"><img/);assert.match(card,/Rue des Manguiers/)
    // --- Prix des lots par règles, campagne contrôlée, puis filtre de façade sur la carte ---
    const program=await page.evaluate(()=>state.lots.find(l=>l.status==='Disponible'&&l.area>0).developmentId),corner=await page.evaluate(d=>{const l=state.lots.find(l=>l.status==='Disponible'&&l.area>0&&l.developmentId===d);return {id:l.id,key:(l.blockCode||'')+' / '+l.number,area:l.area}},program)
    const day=new Date().toISOString().slice(0,10)
    await add('grilles',[{nom:'Prix standard',lotissement:program,base:20000,angle:15,arrondi:1000,actif:true}]);const [promo]=await add('campagnes',[{nom:'Paiement comptant',lotissement:program,debut:'2026-01-01',fin:'2099-12-31',remise:10,condition:'Paiement comptant'}])
    await page.evaluate(()=>landDesk.tool('lots'));await page.selectOption('[name=programme]',String(program));await page.selectOption('[name=campagne]',String(promo));await page.fill('[name=angle]',corner.key);await out.getByText('Angle',{exact:true}).waitFor();await shot('prix')
    await page.click('[data-act="0"]');await page.click('[data-yes]');await page.getByText(/prix sur \d+ enregistrés/).waitFor()
    const priced=await page.evaluate(id=>state.lots.find(l=>l.id===id).price,corner.id);assert.equal(priced,Math.round(corner.area*20000*1.15/1000)*1000)
    const sale=cells=>page.evaluate(async([c,k])=>{const r=await fetch('/api/land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':k},body:JSON.stringify({ops:[{op:'add',sheet:'ventes',cells:c}]})});return [r.status,(await r.json()).error||'']},[cells,'essai-vente-'+cells.prix])
    const deal={reference:'V-PROMO',client,lot:corner.id,date:day,public:priced,campagne:promo};const bad=await sale({...deal,prix:Math.round(priced*.8)});assert.equal(bad[0],422);assert.match(bad[1],/inférieur à la remise/);errors.length=0
    assert.equal((await sale({...deal,prix:Math.ceil(priced*.9)}))[0],200)
    await page.evaluate(()=>go('foncier-carte'));await page.waitForSelector('.lma-filters');await page.click('.lma-filters summary');await page.selectOption('[data-f=side]','Sud')
    await page.locator('[data-results]').getByText('Parcelle essai plan').waitFor();await shot('facade-carte');await page.selectOption('[data-f=side]','Nord');await page.waitForFunction(()=>!document.querySelector('[data-results]').textContent.includes('Parcelle essai plan'))


    // --- Nuages réels LAS et LAZ, lus dans un worker, puis passage au modèle de terrain ---
    const data=x=>({name:x,mimeType:'application/octet-stream',buffer:readFileSync(__dirname+'/../fixtures/nuages/'+x)})
    await open('nuage');await load(data('simple.laz'));await out.getByText('LAZ 1.2').waitFor();assert.match(await out.innerText(),/Points lus\s+1.065/);await shot('nuage')
    await page.selectOption('[name=classes]','sol');await page.waitForFunction(()=>landAtelier.values('nuage').classes==='sol'&&document.querySelector('[data-out] .sv'))
    const kept=(await take('csv')).toString().trim().split('\r\n').length-1;assert.ok(kept>50&&kept<1065,String(kept))
    await page.selectOption('[name=classes]','batiment');await out.getByText('Aucun point ne correspond').waitFor();await page.selectOption('[name=classes]','auto');await out.getByText('LAZ 1.2').waitFor()
    await load(data('simple.las'));await out.getByText('LAS 1.2').waitFor()
    await load({name:'modele.obj',mimeType:'text/plain',buffer:Buffer.from('v 0 0 0\nv 1 0 1\nv 0 1 2\nf 1 2 3\n')});await out.getByText('coordonnées d’un modèle OBJ').waitFor()
    await load({name:'casse.laz',mimeType:'application/octet-stream',buffer:readFileSync(__dirname+'/../fixtures/nuages/simple.laz').subarray(0,400)});await out.locator('.ls-warn').waitFor()
    // Un nuage LAZ s’ouvre aussi directement dans les autres outils.
    await open('mnt');await load(data('simple.laz'));await out.locator('.ls-facts').waitFor()
    assert.deepEqual(errors,[])
    console.log('Plans et lotissement · '+width+' px · parcours vérifié')
  }finally{await browser?.close();http.closeAllConnections?.();http.close();app.close?.()}
}
Promise.all([390,1366].map(run)).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
