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
//SUITE
    assert.deepEqual(errors,[])
    console.log('Plans et lotissement · '+width+' px · parcours vérifié')
  }finally{await browser?.close();http.closeAllConnections?.();http.close();app.close?.()}
}
Promise.all([390,1366].map(run)).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
