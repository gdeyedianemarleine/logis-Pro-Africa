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
