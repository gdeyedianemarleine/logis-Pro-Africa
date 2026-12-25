// Trois parcours indépendants : PART=images, registres ou locatif pour n’en lancer qu’un.
// Lot de documents, articles de facture, appareils, indemnités, blocs, pièces de litige et QR du bail · ordinateur et téléphone.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
async function run(width,part){
  const {application}=await import('../server.mjs'),app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port,errors=[]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const open=async()=>{
      const c=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR',colorScheme:width<500?'dark':'light'}),p=await c.newPage()
      p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
      await c.addInitScript(()=>{window.print=()=>{};if(window.top!==window)return});return p
    }
    const look=async(p,name)=>{assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);if(process.env.SHOTS)await p.screenshot({animations:'disabled',path:process.env.SHOTS+'/m'+width+'-'+name+'.png',fullPage:true})}
    const box='dialog[open] '
    if(part!=='locatif'){
    const page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s),saved=()=>page.waitForFunction(()=>!landGrid.pending())
    if(part==='images'){
    // Pages dessinées puis lues par le vrai lecteur de texte.
    const sheet=async lines=>Buffer.from(await page.evaluate(lines=>{const c=document.createElement('canvas');c.width=1300;c.height=120+lines.length*72;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#111';x.font='38px Arial';lines.forEach((l,i)=>x.fillText(l,60,90+i*72));return c.toDataURL('image/png').split(',')[1]},lines),'base64')
    const files=[['a.png',['MINISTERE DE LA CONSTRUCTION','ARRETE DE CONCESSION DEFINITIVE','Numero : 2024-118']],['b.png',['REPUBLIQUE DE COTE D IVOIRE','CARTE NATIONALE D IDENTITE']]]
    await page.evaluate(()=>landLens.tool('lot'));await page.setInputFiles('[data-files]',await Promise.all(files.map(async([name,l])=>({name,mimeType:'image/png',buffer:await sheet(l)}))));await page.waitForSelector('[data-keepall]',{timeout:60000})
    assert.deepEqual(await page.locator('[data-pile$=":nature"]').evaluateAll(l=>l.map(x=>x.value)),['ACD','CNI']);await look(page,'lot')
    const [zip]=await Promise.all([page.waitForEvent('download'),page.click('[data-zip]')]);assert.ok(readFileSync(await zip.path()).includes('ACD'))
    const had=(await rows('pieces')).length;await page.click('[data-keepall]');await saved();const now=await rows('pieces');assert.equal(now.length,had+2);assert.ok(now.some(p=>p.nature==='ACD'&&/a\.png/.test(p.note)))
    await page.evaluate(()=>landLens.tool('facture'));await page.setInputFiles('[data-image]',{name:'f.png',mimeType:'image/png',buffer:await sheet(['QUINCAILLERIE ESSAI','FACTURE N FA-77','Ciment sac 10 5 500 55 000','Transport 15 000','TOTAL 70 000'])});await page.click('[data-run]');await page.waitForSelector('.lx-items',{timeout:60000})
    const bill=(await page.locator('.lx-items').innerText()).replace(/\s/g,' ');assert.match(bill,/Ciment sac 10 5 500 55 000/);assert.match(bill,/70 000/);await look(page,'facture');await page.click('[data-do=depense]');await page.waitForSelector(box);assert.match(await page.locator(box+'[name=note]').inputValue(),/Transport/);await page.evaluate(()=>closeModal());await page.waitForSelector('.lx-items')
    // Image sans QR : la lecture du texte s’enchaîne seule.
    await page.evaluate(()=>landProcedures.tab('lecture'));await page.locator('[data-doc]').last().setInputFiles({name:'scan.png',mimeType:'image/png',buffer:await sheet(files[0][1])});await page.getByText('Texte lu sur l’image').waitFor({timeout:60000});assert.match(await page.locator('.ls-panel').last().innerText(),/Nature proposée : ACD/);await look(page,'lecture')
    }else{
    // Rapports nouveaux et bloc de culture sur la carte.
    for(const tab of ['appareils','indemnites']){await page.evaluate(k=>landReports.tab(k),tab);await page.waitForFunction(k=>document.querySelector('[data-tabs="'+k+'"]')?.getAttribute('aria-selected')==='true',tab);await look(page,tab)}
    for(const s of ['stages','travaux','materiel','blocs']){await page.evaluate(k=>landGrid.open?landGrid.open(k):go('foncier-'+k),s);await page.waitForTimeout(150);await look(page,s)}
    }}else{
    // Espace locatif : pièces d’un litige, échéance et QR du bail.
    const rent=await open();await rent.goto(base);await rent.click('#demoRental');await rent.waitForFunction(()=>window.state?.leases?.length||typeof state!=='undefined'&&state?.leases?.length)
    await rent.evaluate(async()=>{const l=state.leases[0],send=(k,d)=>save(k,d),p=await send('procedures',{leaseId:l.id,subject:'Loyers impayés',procedureState:'En cours'});await send('procedureSteps',{procedureId:p.id,stepType:'Assignation',stepOn:today(),nextOn:new Date(Date.parse(today())+3*864e5).toISOString().slice(0,10)});go('vie-bail')});await rent.click('[data-tab=procedures]')
    await rent.getByText('Dans 3 jours').waitFor();await rent.click('[data-paper]');await rent.setInputFiles(box+'[name=paper]',{name:'assignation.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 essai')});assert.equal(await rent.inputValue(box+'[name=paperName]'),'assignation');await rent.click(box+'button.primary');await rent.waitForSelector('[data-openpaper]');await look(rent,'litige')
    const [paper]=await Promise.all([rent.waitForEvent('download'),rent.click('[data-openpaper]')]);assert.equal(readFileSync(await paper.path(),'utf8'),'%PDF-1.4 essai')
    const [ics]=await Promise.all([rent.waitForEvent('download'),rent.click('[data-agenda]')]);assert.match(readFileSync(await ics.path(),'utf8'),/BEGIN:VEVENT/)
    await rent.evaluate(()=>printContract('leases',state.leases[0].id));await rent.waitForSelector('[data-ct-print]:not([disabled])');assert.ok(!/Code de vérification|VÉRIF/.test(await rent.locator('.contract-page').innerText()));await rent.click('[data-ct-print]')
    const seal=await rent.waitForFunction(()=>document.querySelector('dialog[open] iframe')?.contentDocument.querySelector('[data-seal]')?.dataset.seal).then(h=>h.jsonValue());const guest=await open();await guest.goto(base+'/verifier.html#'+seal);await guest.waitForSelector('.verdict.ok');assert.match(await guest.locator('#result').innerText(),/Contrat de bail[\s\S]*Période/);await look(guest,'verifier')
    }
    assert.deepEqual(errors,[])
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
const {WIDTH,PART}=process.env
Promise.all([1366,390].filter(w=>!WIDTH||w===+WIDTH).flatMap(w=>['images','registres','locatif'].filter(p=>!PART||p===PART).map(p=>run(w,p).catch(e=>{throw Error(p+' '+w+' · '+e.stack)})))).then(()=>console.log('Lot, articles, rapports, litige et QR locatif : ok')).catch(e=>{console.error(e);process.exit(1)})
