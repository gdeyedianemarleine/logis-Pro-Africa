// Étapes du parcours test-portails-browser.cjs.
const assert=require('node:assert/strict')
const close=p=>p.evaluate(()=>closeModal())
exports.locatif=async({base,open,look,box,bank})=>{
  const page=await open();await page.goto(base);await page.click('#demoButton');await page.waitForFunction(()=>window.state!==undefined||document.querySelector('#content')?.children.length)
  // Adresse publique, clé d’essai et lien de paiement.
  await page.evaluate(b=>officeKit.post('courier',{action:'options',site:b}),base)
  await page.evaluate(()=>go('liens-paiement'));await page.getByText('la clé Paystack n’est pas configurée').waitFor();await look(page,'liens-sans-cle')
  await page.click('[data-key]');await page.fill(box+'[name=secret]','sk_live_fausse123');await page.click(box+'button.primary');await page.getByText('commençant par sk_test_').waitFor()
  await page.fill(box+'[name=secret]','sk_test_essaiessai');await page.click(box+'button.primary');await page.getByText('Mode essai').waitFor()
  // Portail du locataire.
  await page.evaluate(()=>go('portals'));await page.click('[data-portal-tab=tenant]');await page.click('.lp-access [data-open]');await page.click(box+'button.primary');await page.waitForSelector(box+'.lx-code')
  const link=await page.inputValue(box+'[data-secret]'),code=await page.locator(box+'.lx-code strong').innerText();await close(page);await page.getByText('Accès ouvert jusqu’au').waitFor();await look(page,'acces')
  const guest=await open();await guest.goto(link);await look(guest,'entree');await guest.fill('[name=code]','00000000');await guest.click('#enter button');await guest.getByText('code incorrect').waitFor();await guest.fill('[name=code]',code);await guest.click('#enter button');await guest.getByRole('heading',{name:'Quittances et reçus'}).first().waitFor();await look(guest,'locataire')
  const [file]=await Promise.all([guest.waitForEvent('download'),guest.locator('[data-file=quittance]').first().click()]);assert.match(file.suggestedFilename(),/^quittance-.*\.pdf$/)
  if(process.env.SHOTS)await file.saveAs(process.env.SHOTS+'/quittance.pdf')
  if(await guest.locator('[data-pay]').count()){
    await guest.route('https://checkout.paystack.com/**',r=>r.fulfill({contentType:'text/html',body:'<p>Page du prestataire</p>'}))
    await guest.locator('[data-pay] button').first().click();await guest.waitForSelector('[name=courriel]');await look(guest,'paiement');await guest.fill('[name=courriel]','client@example.com');await guest.click('form button');await guest.getByText('Page du prestataire').waitFor()
    const reference=[...bank.keys()].at(-1);await guest.goto(base+'/paiement.html?reference='+reference);await guest.getByText('Paiement non confirmé').waitFor();bank.get(reference).done=true;await guest.click('#again');await guest.getByText('Paiement reçu').first().waitFor();await look(guest,'paiement-recu')
    await page.evaluate(()=>go('liens-paiement'));await page.reload();await page.getByText('Payé',{exact:true}).first().waitFor();await look(page,'liens')
  }
  await page.click('[data-new]');await page.waitForFunction(()=>document.querySelector('dialog[open] [name=choix]')?.options.length);await page.click(box+'button.primary');await page.getByText('Lien de paiement prêt').waitFor();await look(page,'lien-pret');await close(page)
  // Portail du propriétaire.
  await page.evaluate(()=>go('portals'));await page.click('[data-portal-tab=owner]');await page.click('.lp-access [data-open]');await page.click(box+'button.primary');await page.waitForSelector(box+'.lx-code')
  const l2=await page.inputValue(box+'[data-secret]'),c2=await page.locator(box+'.lx-code strong').innerText(),owner=await open();await owner.goto(l2);await owner.fill('[name=code]',c2);await owner.click('#enter button');await owner.getByRole('heading',{name:'Résultat de l’année'}).waitFor();await look(owner,'proprietaire')
  const [releve]=await Promise.all([owner.waitForEvent('download'),owner.click('[data-file=releve]')]);if(process.env.SHOTS)await releve.saveAs(process.env.SHOTS+'/releve.pdf')
}
exports.bail=async({base,open,look,box})=>{
  const page=await open();await page.goto(base);await page.click('#demoButton');await page.waitForFunction(()=>document.querySelector('#content')?.children.length);await page.evaluate(()=>go('vie-bail'))
  const add=async(sel,values,text='Fiche enregistrée')=>{await page.locator('#content '+sel).first().click();await page.waitForSelector(box+'form');for(const [k,v] of Object.entries(values)){const f=page.locator(box+`[name=${k}]`);await f.evaluate(e=>e.tagName)==='SELECT'?await f.selectOption(v):await f.fill(v)}await page.click(box+'form button.primary');await page.waitForFunction(()=>!document.querySelector('dialog[open]')||document.querySelector('dialog[open] [role=alert]')?.textContent);assert.equal(await page.locator(box+'[role=alert]').allTextContents().then(a=>a.join('')),'')}
  const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10)
  await add('[data-revision]',{noticeDays:'20',indexName:'Indice saisi pour l’essai',indexOld:'100',indexNew:'104',legalRef:'Article 5 du bail'});await page.getByText('Préparée').waitFor();await page.click('[data-notify]');await page.click(box+'button.primary');await page.click('[data-apply]');await page.click(box+'button.primary');await page.getByText('Appliquée',{exact:true}).waitFor();await look(page,'revisions')
  await page.click('[data-tab=compteurs]');await add('[data-meter]',{meterNo:'EAU-01',unitPrice:'250'});await add('[data-read]',{readOn:day(-30),readValue:'12.5'});await add('[data-read]',{readValue:'20'});await page.getByText('consommé 7,5').waitFor();await look(page,'compteurs')
  await page.click('[data-tab=sinistres]');await add('[data-cover]',{insurer:'Assureur essai'});await add('[data-claim]',{});await look(page,'sinistres')
  await page.click('[data-tab=procedures]');await add('[data-file]',{court:'Tribunal saisi',claimed:'300000'});await add('[data-act]',{nextOn:day(6),actRef:'MD-1'});await look(page,'procedures')
  await page.click('[data-tab=immeubles]');await add('[data-tower]',{label:'Résidence essai',blocks:'Bâtiment A, Bâtiment B',floorCount:'4'});await add('[data-place]',{block:'Bâtiment A',level:'2e étage',door:'12',assetValue:'20000000'});await page.getByText('Porte 12').waitFor();await look(page,'immeubles')
}
exports.courriel=async({base,open,look})=>{
  const page=await open();await page.goto(base);await page.click('#demoButton');await page.waitForFunction(()=>document.querySelector('#content')?.children.length);await page.evaluate(()=>go('messagerie'))
  await page.getByRole('tab',{name:'Envois automatiques'}).click();await page.getByText('Appel de loyer').first().waitFor();await look(page,'messages-loyer')
}
exports.vote=async({base,open,look,box})=>{
  const page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
  await page.evaluate(async b=>{
    await officeKit.post('courier',{action:'options',site:b});const add=async(sheet,cells)=>(await api('land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({ops:[{op:'add',sheet,cells}]})})).rows[0].id,people=state.contacts.slice(0,2).map(c=>c.id)
    const copro=await add('copros',{nom:'Résidence essai',base:1000});await add('coprolots',{numero:'A1',copro,proprietaire:people[0],tantiemes:600});await add('coprolots',{numero:'A2',copro,proprietaire:people[1],tantiemes:400})
    const assemblee=await add('assemblees',{objet:'Assemblée générale 2026',copro});await add('votes',{resolution:'Approuver les comptes',assemblee,majorite:'Simple des voix exprimées',note:'Les comptes de l’exercice sont approuvés.'});await add('votes',{resolution:'Refaire l’étanchéité du toit',assemblee,majorite:'Absolue de tous les tantièmes'})
  },base)
  await page.reload();await page.waitForSelector('[data-pilot]');await page.evaluate(()=>go('foncier-coproprietes'));const pick=page.locator('[data-pick]');await pick.waitFor();await pick.selectOption({label:'Résidence essai'})
  await page.click('[data-online]');await page.click(box+'[data-new]');await page.check(box+'[name=accord]');await look(page,'vote-ouvrir');await page.click(box+'form button.primary');await page.waitForSelector(box+'[data-code]');await look(page,'vote-liens')
  const [file]=await Promise.all([page.waitForEvent('download'),page.click(box+'[data-links]')]),text=require('node:fs').readFileSync(await file.path(),'utf8'),links=text.match(/http[^"]+/g),codes=await page.locator(box+'[data-code]').allInnerTexts();assert.equal(links.length,2)
  const guests=[];for(let i=0;i<2;i++){const g=await open();guests.push(g);await g.goto(links[i]);await g.fill('[name=code]',codes[i]);await g.click('#enter button');await g.locator('[name=q0][value=Pour]').check();await g.locator(`[name=q1][value=${i?'Contre':'Pour'}]`).check();await g.check('[name=sure]');if(!i)await look(g,'vote-bulletin');await g.click('#ballot button');await g.getByText('Vote enregistré').waitFor()}
  await page.click(box+'[data-back]');await page.click(box+'[data-close]');await page.getByText('Décompte recalculé et exact').waitFor();await look(page,'vote-suivi')
  const g=guests[0];await g.reload();await g.fill('[name=code]',codes[0]);await g.click('#enter button');await g.getByText('Décompte vérifié').waitFor();await look(g,'vote-resultat')
}
exports.foncier=async({base,open,look,box,bank})=>{
  const page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
  const ready=await page.evaluate(async b=>{
    await officeKit.post('courier',{action:'options',site:b});await officeKit.post('pay-links',{action:'key',secret:'sk_test_essaiessai'})
    const add=async(sheet,cells)=>(await api('land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({ops:[{op:'add',sheet,cells}]})})).rows[0].id,client=state.contacts[0].id
    const facture=await add('factures',{reference:'FAC-ESSAI',type:'Facture',prestation:'Levé',client,date:today(),ht:150000,etat:'Émise'})
    return {client,facture}
  },base)
  const made=await page.evaluate(async c=>officeKit.post('open',{action:'invite',profile:'Client',name:'Client essai',contact:c,days:30,scope:{clients:[c],parcelles:[],dossiers:[],ventes:[],developments:[]}}),ready.client)
  const guest=await open();await guest.goto(base+'/portail.html#'+made.token);await guest.fill('[name=code]',made.code);await guest.click('#open');await guest.waitForSelector('[data-payer]');await look(guest,'portail-foncier-payer')
  await guest.locator(`[data-payer="facture:${ready.facture}"] button`).click();await guest.waitForSelector('[name=courriel]');assert.match((await guest.locator('.total').innerText()).replace(/\s/g,' '),/150 000 FCFA/)
  await guest.route('https://checkout.paystack.com/**',r=>r.fulfill({contentType:'text/html',body:'<p>Page du prestataire</p>'}));await guest.fill('[name=courriel]','client@example.com');await guest.click('form button');await guest.getByText('Page du prestataire').waitFor()
  const reference=[...bank.keys()].at(-1);bank.get(reference).done=true;await guest.goto(base+'/paiement.html?reference='+reference);await guest.getByText('Paiement reçu').first().waitFor()
  await page.evaluate(()=>go('liens-paiement'));await page.reload();await page.getByText('Payé',{exact:true}).first().waitFor();await look(page,'liens-foncier')
}
exports.equipe=async({base,open,look,box,width})=>{
  const page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
  await page.evaluate(async()=>{
    const add=async(sheet,cells)=>(await api('land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({ops:[{op:'add',sheet,cells}]})})).rows[0].id,d=landSheets.addDays(today(),3)
    const a=await add('personnel',{nom:'Responsable essai',fonction:'Chef de brigade',actif:true}),b=await add('personnel',{nom:'Opérateur essai',fonction:'Opérateur',actif:true,responsable:a,lat:5.35,lon:-4.01})
    await add('personnel',{nom:'Relève essai',fonction:'Opérateur',actif:true,responsable:a,lat:5.33,lon:-4});await add('missions',{objet:'Levé essai',debut:d,fin:d,chef:a,operateur:b,etat:'Planifiée'});await add('absences',{objet:'Congé',personne:b,nature:'Congé',debut:d,fin:d,etat:'Validée'})
    await add('variables',{objet:'Prêt essai',personne:b,nature:'Prêt au salarié',mois:today(),unitaire:90000,etat:'Validé'})
  })
  await page.reload();await page.waitForSelector('[data-pilot]');await page.evaluate(()=>go('foncier-equipe'));await page.click('[data-team=affecter]');await page.getByText('Remplacements à prévoir').waitFor();const site=page.locator('[name=site]');await site.selectOption({index:1});await page.getByRole('button',{name:'Chercher',exact:true}).click();await page.getByText('à vol d’oiseau').first().waitFor();await look(page,'equipe-remplacer')
  await page.locator('[data-swap]').first().click();await page.waitForFunction(()=>!landGrid.pending());await page.waitForFunction(()=>!document.querySelector('[data-swap]'))
  await page.click('[data-team=organigramme]');await page.getByText('Relève essai').waitFor();await look(page,'equipe-organigramme')
  await page.click('[data-team=paie]');await page.click('[data-loan]');await page.click(box+'button.primary');await page.getByText('6 mensualités, prochaine').waitFor();await page.waitForTimeout(700);assert.ok(await page.locator('[data-loan],[data-prime]').first().isVisible());await look(page,'equipe-prets')
  await page.evaluate(()=>go('foncier-terrain'));await page.click('[data-sun]');await page.waitForFunction(()=>document.documentElement.hasAttribute('data-sun'));await look(page,'plein-soleil')
}
