// Rapports, trésorerie, force de vente et relation client · parcours complets à deux largeurs.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')

async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[],open=async()=>{
      const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR'}),page=await context.newPage()
      page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
      return page
    }
    const look=async(page,name)=>{
      assert.ok(await page.evaluate(w=>document.documentElement.scrollWidth<=w+1,width),name+' déborde à '+width)
      const small=await page.evaluate(()=>[...document.querySelectorAll('.rp :is(button.btn,select,input:not([type=checkbox],[type=radio],[type=file]))')].filter(b=>b.offsetParent&&!b.closest('.dmy')&&b.getBoundingClientRect().height<43.5).map(b=>b.outerHTML.slice(0,90)));assert.deepEqual(small,[],name)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/t'+width+'-'+name+'.png',fullPage:true})
    }
    const page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const box='dialog[open] ',saved=()=>page.waitForFunction(()=>!landGrid.pending()),rows=s=>page.evaluate(k=>landGrid.ctx().rows(k),s),down=async job=>{const [d]=await Promise.all([page.waitForEvent('download'),job()]);return readFileSync(await d.path())}
    const add=(sheet,cells)=>page.evaluate(([s,c])=>landReports.kit.commit('essai-'+Math.random(),[{op:'add',sheet:s,cells:c}]).then(r=>r[0].id),[sheet,cells]),tab=(k,n)=>page.evaluate(([a,b])=>globalThis[a].tab(b),[k,n]),closed=()=>page.waitForFunction(()=>!document.querySelector('dialog[open]'))
    const day=await page.evaluate(()=>today()),shift=(n)=>page.evaluate(([d,k])=>landSheets.addDays(d,k),[day,n])

    // 1 · Constructeur : glisser-déposer, clavier, filtre, enregistrement et quatre exports.
    await tab('landReports','construire');await page.selectOption('[data-source]','factures')
    if(width>800)await page.locator('[data-field=type]').dragTo(page.locator('[data-zone=groups]'));else{await page.check('[name=zone][value=groups]');await page.click('[data-field=type]')}await page.waitForSelector('[data-zone=groups] li')
    await page.check('[name=zone][value=measures]');await page.locator('[data-field=ht]').focus();await page.keyboard.press('Enter');await page.waitForSelector('[data-spec="measures:0:fn"]')
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.field),'ht')
    await page.check('[name=zone][value=filters]');await page.click('[data-field=ht]');await page.fill('[data-spec="filters:0:value"]','1');await page.locator('[data-spec="filters:0:value"]').blur()
    const want=(await rows('factures')).filter(f=>f.ht>=1).reduce((n,f)=>n+f.ht,0);assert.equal(+(await page.locator('.rp-table tfoot td').nth(1).innerText()).replace(/\D/g,''),want)
    await look(page,'constructeur')
    await page.click('[data-save]');await page.fill(box+'[name=title]','Honoraires par type');await page.click(box+'button.primary');await closed();assert.equal((await rows('rapports')).length,1)
    const xlsx=await down(()=>page.click('[data-out=xlsx]')),pptx=await down(()=>page.click('[data-out=pptx]'));for(const f of [xlsx,pptx])assert.equal(f.subarray(0,2).toString(),'PK')
    if(process.env.SHOTS){require('node:fs').writeFileSync(process.env.SHOTS+'/r.xlsx',xlsx);require('node:fs').writeFileSync(process.env.SHOTS+'/r.pptx',pptx)}
    assert.match((await down(()=>page.click('[data-out=csv]'))).toString(),/Honoraires HT/);await page.evaluate(()=>{window.printed='';window.printSheet=(t,h)=>{printed=h}});await page.click('[data-out=pdf]');assert.match(await page.evaluate(()=>printed),/Honoraires par type/)
    // Une frappe survit à une actualisation reçue du serveur.
    await page.fill('[data-spec="filters:0:value"]','2');await page.evaluate(()=>landPilot.render('foncier-rapports'));assert.equal(await page.inputValue('[data-spec="filters:0:value"]'),'2')
    await page.selectOption('[data-mode]','liste');await page.waitForSelector('[data-zone=columns]');await look(page,'liste')

    // 2 · Résultat, rentabilité, équipes, satisfaction, agences, bailleurs, alertes.
    await add('comptes',{nom:'Banque principale',type:'Banque',depuis:await shift(-60),initial:2500000})
    await tab('landReports','resultat');await page.getByText('Compte de résultat simplifié').waitFor();await look(page,'resultat');assert.match(await page.locator('.rp').innerText(),/Solde relevé/)
    await page.selectOption('[data-span]','libre');await page.waitForSelector('[data-from]');await page.selectOption('[data-span]','annee')
    for(const k of ['rentabilite','equipes','satisfaction','agences']){await tab('landReports',k);await page.waitForSelector('.rp-table, .rp .ls-none');await look(page,k)}
    await tab('landReports','rentabilite');for(const k of ['commune','dossier']){await page.click(`[data-by=${k}]`);await page.waitForSelector(`[data-by=${k}][aria-pressed=true]`)}
    await tab('landReports','bailleurs');await page.click('[data-indicator]');await page.fill(box+'[name=projet]','Programme foncier rural');await page.fill(box+'[name=nom]','Certificats délivrés');await page.selectOption(box+'[name=mesure]','certificats');await page.fill(box+'[name=cible]','10');await page.click(box+'button.primary');await closed();await page.getByText('Cadre de suivi').waitFor();await look(page,'bailleurs')
    await tab('landReports','alertes');await page.click('[data-watch]');await page.selectOption(box+'[name=mesure]','tresorerie');await page.fill(box+'[name=limite]','900000000');await page.click(box+'button.primary');await closed();await page.getByText('Limite franchie').waitFor();await look(page,'alertes')
    // 3 · Trésorerie : relevé importé, proposition confirmée, réimport sans doublon, pièces et journal.
    const client=await page.evaluate(()=>state.contacts[0]),bill=await add('factures',{reference:'F-REL-9',type:'Facture',client:client.id,date:await shift(-40),echeance:await shift(-20),ht:200000,tva:18,etat:'Émise'})
    await tab('landBooks','rapprocher');const [d1,d2]=[await shift(-3),await shift(-2)].map(x=>x.split('-').reverse().join('/')),csv='Date;Libellé;Débit;Crédit;Référence\n'+d1+';VIR '+client.name+' F-REL-9;;100 000;BK1\n'+d2+';FRAIS TENUE;1 500;;\n'
    const load=async()=>{await page.setInputFiles('[data-file]',{name:'releve.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});await page.click(box+'button.primary')}
    await load();await page.click(box+'button.primary');await closed();await page.waitForSelector('[data-ok]');await look(page,'rapprochement')
    const before=(await rows('reglements')).length;await page.locator('[data-ok]').first().click();await page.waitForFunction(n=>landGrid.ctx().rows('reglements').length===n+1,before)
    assert.equal(await page.evaluate(id=>{const c=landGrid.ctx();return c.get('factures','reste',c.rows('factures').find(f=>f.id===id))},bill),136000)
    await page.click('[data-cost]');await page.selectOption(box+'[name=nature]','Banque');await page.click(box+'button.primary');await closed();await page.getByText('Toutes les lignes sont traitées.').waitFor()
    await load();await page.getByText('2 déjà importée(s)').waitFor();assert.ok(await page.locator(box+'.stack .btn').isDisabled());await page.keyboard.press('Escape');await closed()
    await add('penalites',{nom:'Clause essai',taux:10,rythme:'Par an au nombre de jours',source:'Contrat essai, article 4',actif:true});await tab('landBooks','penalites');await look(page,'penalites');await page.click('[data-bill="'+bill+'"]');await page.click(box+'button.primary');await closed();assert.ok((await rows('factures')).some(f=>f.origine===bill&&f.etat==='Brouillon'))
    await page.click('[data-credit]');await page.selectOption(box+'[name=origine]',String(bill));await page.fill(box+'[name=ht]','999999');await page.fill(box+'[name=note]','Geste commercial');await page.click(box+'button.primary');await page.getByText('L’avoir ne peut pas dépasser').waitFor();await page.fill(box+'[name=ht]','50000');await page.click(box+'button.primary');await closed()
    assert.equal(await page.evaluate(id=>{const c=landGrid.ctx();return c.get('factures','reste',c.rows('factures').find(f=>f.id===id))},bill),77000)
    await tab('landBooks','journal');await page.getByText('Postes sans numéro de compte').waitFor();await look(page,'journal');assert.ok(await page.evaluate(()=>{const j=landFigures.journal(landReports.kit.data(),...landReports.kit.period());return j.entries.length>0&&j.debit===j.credit&&!j.wrong.length}))
    await tab('landBooks','fiscal');await look(page,'fiscal');await tab('landBooks','reperes');await page.fill('[name=montant]','655957');await page.getByText('1 000 EUR').waitFor();await look(page,'reperes')
    await tab('landBooks','recus');await page.waitForSelector('[data-receipt]');await page.locator('[data-receipt]').first().click();await page.waitForFunction(()=>/verifier\.html/.test(window.printed));const paper=await page.evaluate(()=>printed);assert.match(paper,/REC-\d{4}-000001/);await look(page,'recus')
    const token=/\b\d+\.[a-f0-9]{32}\b/.exec(paper)[0],guest=await open();await guest.goto(base+'/verifier.html#'+token);await guest.getByText('Reçu de règlement').waitFor();assert.match(await guest.locator('body').innerText(),/FCFA/);await guest.context().close()
    await page.click('[data-expense]');await page.setInputFiles(box+'[data-shot]',{name:'recu.png',mimeType:'image/png',buffer:readFileSync(__dirname+'/../public/icon192.png')});await page.getByText('Reçu joint :').waitFor();await page.fill(box+'[name=objet]','Péage');await page.fill(box+'[name=montant]','2500');await look(page,'frais');await page.click(box+'button.primary');await closed();assert.match((await rows('depenses')).find(x=>x.objet==='Péage').photo,/^[a-f0-9]{64}$/)
    //SUITE
    assert.deepEqual(errors,[])
    console.log('Gestion commerciale et financière · '+width+' px · OK')
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
;(async()=>{for(const w of process.env.WIDTH?[+process.env.WIDTH]:[1366,390])await run(w)})().catch(e=>{console.error(e);process.exitCode=1})
