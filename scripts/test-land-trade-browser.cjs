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
    const page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]');assert.deepEqual(errors,[])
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
    // 4 · Force de vente : option en heures, désistement remboursé, transfert, commission, opération, documents et catalogue public.
    const spot=await page.evaluate(()=>{const c=landGrid.ctx(),t=new Set(c.rows('ventes').map(v=>v.lot));const l=state.lots.filter(x=>x.status==='Disponible'&&!t.has(x.id));return {free:l.map(x=>x.id),dev:l[0]?.developmentId,people:state.contacts.slice(0,3).map(x=>x.id)}});assert.ok(spot.free.length,'aucun lot libre')
    await tab('landSales','tableau');await page.getByText('Résultats par vendeur').waitFor();await look(page,'ventes')
    await tab('landSales','options');await page.click('[data-option]');await page.selectOption(box+'[name=client]',String(spot.people[0]));await page.fill(box+'[name=acompte]','500000');await look(page,'option');await page.click(box+'button.primary');await closed()
    const sale=(await rows('ventes')).find(v=>v.etat==='Option'&&v.acompte===500000);assert.match(sale.heure,/^\d\d:\d\d$/);assert.ok(sale.expiration>=await shift(1))
    await page.evaluate(()=>landReports.kit.commit('t-acompte',[{op:'add',sheet:'reglements',cells:{reference:'ACO-1',vente:landGrid.ctx().rows('ventes').find(v=>v.acompte===500000).id,date:today(),montant:500000,mode:'Virement'}}]));await tab('landSales','options');await page.click('[data-book="'+sale.id+'"]');await page.waitForFunction(id=>landGrid.ctx().rows('ventes').find(v=>v.id===id).etat==='Réservation',sale.id)
    await page.evaluate(id=>landReports.kit.commit('t-taux',[{op:'set',id,cells:{apporteur:'Réseau Lagune',taux:5}}]),sale.id)
    await tab('landSales','options');await page.click('[data-transfer="'+sale.id+'"]');await page.selectOption(box+'[name=nouveau]',String(spot.people[1]));await page.fill(box+'[name=acte]','ACTE-1');await page.click(box+'button.primary');await closed();assert.equal((await rows('ventes')).find(v=>v.id===sale.id).client,spot.people[1]);assert.equal((await rows('transferts'))[0].encaisse,500000);await look(page,'options')
    await tab('landSales','commissions');await page.click('[data-pay="'+sale.id+'"]');await page.fill(box+'[name=montant]','999999999');await page.click(box+'button.primary');await page.getByText('Montant entre 1 et').waitFor();await page.fill(box+'[name=montant]','1000');await page.click(box+'button.primary');await closed();await look(page,'commissions')
    await page.evaluate(dev=>landReports.kit.commit('t-op',[{op:'add',sheet:'operations',cells:{nom:'Manguiers',programme:dev,terrain:20000000,vrd:8000000,cessible:3000,prix:30000}},{op:'add',sheet:'decomptes',as:-1,cells:{objet:'Situation 1',programme:dev,entreprise:'VRD Sud',date:today(),retenue:10,etat:'Validé'}},{op:'add',sheet:'attachements',cells:{designation:'Voie A',decompte:-1,quantite:100,prix:25000,unite:'m'}}]),spot.dev);await tab('landSales','operations');assert.match(await page.locator('.rp').innerText(),/2\s250\s000/);await page.getByText('Prix conseillé').waitFor();await look(page,'operations')
    await tab('landSales','documents');await page.selectOption('[data-pick=sale]',String(sale.id));await page.click('[data-draft]');await page.waitForSelector(box+'textarea');assert.match(await page.inputValue(box+'textarea'),/500\s000 FCFA/);await page.click(box+'button.primary');await page.getByText('Complétez les passages entre crochets').waitFor();await look(page,'document');await page.keyboard.press('Escape');await closed();await look(page,'listes')
    await tab('landSales','options');await page.click('[data-cancel="'+sale.id+'"]');await page.fill(box+'[name=motif]','Renoncement');await page.fill(box+'[name=rendu]','400000');await page.click(box+'button.primary');await closed();assert.equal(await page.evaluate(id=>{const c=landGrid.ctx();return c.get('ventes','encaisse',c.rows('ventes').find(v=>v.id===id))},sale.id),100000)
    await page.evaluate(()=>officeKit.post('open',{action:'publish'}).then(()=>officeKit.post('open',{action:'form-set',active:true,cap:5})).catch(e=>{window.failed=e.message}));await tab('landSales','publies');await page.waitForSelector('[data-publish]');await page.click('[data-all]');await page.check('[data-price]');await page.click('[data-publish]');await page.getByText('Publication enregistrée').waitFor();await look(page,'publies')
    const site=await page.evaluate(()=>api('trade').then(r=>r.page));assert.ok(site,await page.evaluate(()=>window.failed));const visitor=await open();await visitor.goto(base+'/demarches.html#'+site);await visitor.getByText('Terrains disponibles').waitFor();assert.ok(await visitor.evaluate(w=>document.documentElement.scrollWidth<=w+1,width));await visitor.locator('[data-plot]').first().click();assert.match(await visitor.inputValue('#ask [name=message]'),/Je souhaite le terrain/);if(process.env.SHOTS)await visitor.screenshot({path:process.env.SHOTS+'/t'+width+'-catalogue.png',fullPage:true});await visitor.context().close()
    //SUITE
    assert.deepEqual(errors,[])
    console.log('Gestion commerciale et financière · '+width+' px · OK')
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
;(async()=>{for(const w of process.env.WIDTH?[+process.env.WIDTH]:[1366,390])await run(w)})().catch(e=>{console.error(e);process.exitCode=1})
