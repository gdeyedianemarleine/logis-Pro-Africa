// Messagerie, notifications, assistant, formulaire public et locations meublées · parcours réels à deux largeurs.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {createServer:tcp}=require('node:net')
const {once}=require('node:events')
process.env.LOGIS_PRIVATE_HOSTS='localhost,127.0.0.1'

// Serveur SMTP local sans chiffrement, accepté parce qu’il est sur ce poste et inscrit par l’exploitant.
async function mailbox(){
  const seen=[],server=tcp(s=>{let b='',data=null,to='';s.on('error',()=>{});s.write('220 essai\r\n');s.on('data',c=>{b+=c;let i;while((i=b.indexOf('\r\n'))>=0){const l=b.slice(0,i);b=b.slice(i+2)
    if(data!==null){if(l==='.'){seen.push({to,text:Buffer.from(data.split('\n\n').slice(1).join(''),'base64').toString()});data=null;s.write('250 accepté\r\n')}else data+=l+'\n';continue}
    if(/^RCPT/.test(l))to=l.slice(9,-1);if(l==='DATA'){data='';s.write('354 ok\r\n')}else if(l==='QUIT')s.end('221 fin\r\n');else s.write('250 ok\r\n')}})})
  server.listen(0,'127.0.0.1');await once(server,'listening');server.unref();return {port:server.address().port,seen}
}
async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:'),mail=await mailbox()
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[],open=async()=>{
      const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR'}),page=await context.newPage()
      page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())});return page
    }
    const look=async(page,name)=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/o'+width+'-'+name+'.png',fullPage:true})
    }
    const box='dialog[open] ',page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const tab=async(p,k)=>{await p.click(`.ls-tabs [data-tab="${k}"]`);await p.waitForSelector(`[data-tab="${k}"][aria-selected=true]`)}

    // 1 · Messagerie : réglage, essai, accord, campagne, désinscription.
    await page.evaluate(()=>go('messagerie'));await page.waitForSelector('form[data-keep=server]')
    await page.fill('[name=host]','localhost');await page.selectOption('[name=port]','587')
    // Un redessin ne perd pas la saisie.
    await page.evaluate(()=>{document.activeElement.blur();render()});await page.waitForSelector('form[data-keep=server]');assert.equal(await page.inputValue('[name=host]'),'localhost')
    await page.evaluate(n=>{const s=document.querySelector('[name=port]');s.add(new Option(n));s.value=n;s.dispatchEvent(new Event('change',{bubbles:true}))},String(mail.port))
    await page.fill('[name=from]','info@cabinet.ci');await page.click('form[data-keep=server] .primary');await page.waitForSelector('form[data-keep=test]')
    await page.fill('form[data-keep=test] [name=to]','direction@cabinet.ci');await page.click('form[data-keep=test] .primary');await page.getByText('Réponse du serveur : 250 accepté').waitFor();assert.equal(mail.seen.length,1)
    await page.fill('[name=site]',base);await page.click('form[data-keep=limits] button');await page.getByText('Limites enregistrées').waitFor();await look(page,'courriel-serveur')
    await tab(page,'modeles');await look(page,'courriel-modeles')
    const person=await page.evaluate(async()=>{const c=await save('contacts',{name:'Awa Essai',role:'Prospect',phone:'0700000099',email:'awa@exemple.ci'},null,crypto.randomUUID());return c.id});await page.waitForSelector('.ls-tabs');await page.waitForTimeout(300)
    await tab(page,'accords');await page.click('[data-allow]');await page.locator(box+`[name=contacts][value="${person}"]`).check();await page.locator(box+'[name=purposes][value=annonces]').check();await page.fill(box+'[name=source]','Fiche signée');await page.click(box+'.primary');await page.getByText('awa@exemple.ci').first().waitFor();await look(page,'courriel-accords')
    await tab(page,'campagnes');await page.fill('[name=title]','Nouveau lotissement');await page.selectOption('[name=audience]','prospects');await page.fill('[name=body]','Bonjour {nom}, un lotissement ouvre.');await look(page,'courriel-campagne')
    await page.click('form[data-keep=campaign] .primary');await page.getByText('1 destinataire').waitFor();await page.click(box+'.primary');await page.getByText('Campagne enregistrée').waitFor()
    await tab(page,'journal');await page.click('[data-send]');await page.getByText('1 message accepté').waitFor();const letter=mail.seen.at(-1);assert.equal(letter.to,'awa@exemple.ci');assert.match(letter.text,/^Bonjour Awa Essai, un lotissement/);await look(page,'courriel-journal')
    const leaver=await open();await leaver.goto(/http\S+desinscription\S+/.exec(letter.text)[0]);await leaver.getByRole('button',{name:'Me désinscrire'}).click();await leaver.getByText('C’est fait').waitFor();await look(leaver,'desinscription')
    await tab(page,'synthese');await page.click('[data-digest]');await page.getByText('SERVICE FONCIER').waitFor();await page.evaluate(()=>closeModal());await look(page,'courriel-automatique')
    await tab(page,'accords');await page.getByText('Lien de désinscription').waitFor()

    // 2 · Notifications : l’abonnement du navigateur est remplacé (aucun service Google ici) ; le chiffrement et l’envoi sont réels.
    const crypto2=require('node:crypto'),ec=crypto2.createECDH('prime256v1');ec.generateKeys();const pushes=[],relay=createServer((q,r)=>{q.resume();q.on('end',()=>{pushes.push(q.headers);r.writeHead(201).end()})});relay.listen(0,'127.0.0.1');await once(relay,'listening');relay.unref()
    await page.evaluate(({endpoint,p256dh})=>{
      let on=false;const sub={options:{applicationServerKey:null},toJSON:()=>({endpoint,keys:{p256dh,auth:'BTBZMqHH6r4Tts7J_aSIgg'}}),endpoint,unsubscribe:async()=>on=false},reg={pushManager:{getSubscription:async()=>on?sub:null,subscribe:async o=>{on=true;sub.options=o;return sub}}}
      Object.defineProperty(navigator,'serviceWorker',{value:{getRegistration:async()=>reg,ready:Promise.resolve(reg),addEventListener(){}},configurable:true});Notification.requestPermission=async()=>'granted'
    },{endpoint:'http://127.0.0.1:'+relay.address().port+'/x',p256dh:ec.getPublicKey('base64url')})
    await tab(page,'appareil');await page.click('[data-join]');await page.click('[data-try]');await page.getByText('Accepté par le service').waitFor();assert.equal(pushes[0]['content-encoding'],'aes128gcm');await look(page,'notifications')
    await page.click('[data-leave]');await page.getByText('Aucun appareil.').waitFor()

    // 3 · Assistant : recherche sans modèle, puis serveur compatible local et réponse citée. Texte fictif, écrit pour l’essai.
    await page.evaluate(()=>go('assistant-ia'));await tab(page,'brouillon');await page.getByText('Aucun modèle installé').waitFor();await look(page,'assistant-sans-modele')
    await tab(page,'bibliotheque');await page.setInputFiles('input[type=file]',{name:'reglement.pdf',mimeType:'application/pdf',buffer:await (async()=>{const p=await browser.newPage();await p.setContent('<p>Règlement fictif pour essai</p><p>Article 1. Les plans d’essai sont rangés dans l’armoire verte.</p><p>Article 2. Une réclamation d’essai est déposée dans un délai de 17 jours ouvrés.</p>');const b=await p.pdf();await p.close();return b})()})
    await page.waitForFunction(()=>document.querySelector('[name=body]')?.value.includes('Article 2'));await page.fill('[name=source]','Texte écrit pour l’essai');await page.click('form[data-keep=import] .primary');await page.getByText('3 passages').waitFor();await look(page,'assistant-textes')
    await tab(page,'textes');await page.fill('[name=question]','Quel délai pour une réclamation ?');await page.keyboard.press('Enter');await page.locator('mark').first().waitFor();assert.match(await page.textContent('.as-passage'),/17 jours ouvrés/);await look(page,'assistant-recherche')
    let said='Le délai est de 17 jours ouvrés [1].';const llm=createServer((q,r)=>{q.resume();q.on('end',()=>r.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({choices:[{message:{content:said}}]})))});llm.listen(0,'127.0.0.1');await once(llm,'listening');llm.unref()
    await tab(page,'modele');await page.fill('[name=url]','http://127.0.0.1:'+llm.address().port+'/v1');await page.fill('[name=model]','modele-essai');await page.click('form[data-keep=model] .primary');await page.click('[data-check]');await page.getByText('Répond',{exact:true}).waitFor();await look(page,'assistant-modele')
    await tab(page,'textes');await page.click('button[value=answer]');await page.getByText('Réponse à vérifier').waitFor();await page.click('[data-see="1"]');await look(page,'assistant-reponse')
    await tab(page,'brouillon');await page.fill('[name=q]','Awa Essai');await page.click('form[data-keep=find] button');await page.click(`[data-pick="contacts:${person}"]`);await page.fill('[name=wish]','Remercier le client');said='Bonjour Awa Essai, merci. Total 999 000 FCFA.'
    await page.click('form[data-keep=draft] .primary');await page.getByText('Données transmises à').waitFor();assert.ok(!(await page.textContent('#content')).includes('0700000099'));await look(page,'assistant-donnees');await page.click('[data-write]');await page.getByText('999000').waitFor();await look(page,'assistant-brouillon')

    // 4 · Formulaire public : ouvert par la direction, rempli par un visiteur, reçu dans le registre.
    await page.evaluate(()=>landShare.tab('rendezvous'));await page.click('[data-publish]');await page.click('[data-formset]');await page.click(box+'.primary');await page.click('[data-formlink]');await page.locator(box+'textarea').waitFor();const code=await page.inputValue(box+'textarea');assert.match(code,/origine=site/);await page.evaluate(()=>closeModal());await look(page,'formulaire-reglage')
    const guest=await open();await guest.goto(/href="([^"]+)/.exec(code)[1].replace('origine=site','origine=whatsapp'));await guest.fill('#ask [name=nom]','Visiteur Essai');await guest.fill('#ask [name=commune]','Cocody');await guest.fill('#ask [name=surface]','500');await guest.locator('#ask [name=accord]').check()
    await guest.click('#ask button');await guest.getByText('Indiquez un téléphone').waitFor();await look(guest,'formulaire');await guest.fill('#ask [name=telephone]','07 01 02 03 04');await guest.waitForTimeout(3100);await guest.click('#ask button');await guest.getByText('Demande reçue').waitFor();await look(guest,'formulaire-recu')
    await page.evaluate(()=>go('foncier-demandes'));await page.getByText('Visiteur Essai').first().waitFor();await look(page,'formulaire-registre')

    // 5 · Locatif : tarif, saison, séjour, conflit, paiement, puis état des revenus. Rien de tout cela en foncier.
    await page.evaluate(()=>go('meubles'));await page.waitForTimeout(300);assert.ok(!(await page.textContent('#side')).includes('Locations meublées'));assert.equal(await page.locator('.st-cal').count(),0)
    const rental=await open();await rental.goto(base);await rental.click('#demoRental');await rental.waitForFunction(()=>typeof state!=='undefined'&&state?.properties?.length)
    const home=await rental.evaluate(async()=>(await save('properties',{name:'Studio essai',type:'Studio',address:'Rue 1',city:'Abidjan',rooms:1,rent:150000,ownerId:state.contacts.find(c=>c.role==='Propriétaire').id},null,crypto.randomUUID())).id);await rental.waitForFunction(id=>state.properties.some(p=>p.id===id),home)
    await rental.evaluate(()=>go('meubles'));await rental.click('[data-rate]');await rental.selectOption(box+'[name=propertyId]',String(home));await rental.fill(box+'[name=nightly]','25000');await rental.click(box+'.primary');await rental.locator('.ph-link',{hasText:'Studio essai'}).waitFor()
    const day=n=>rental.evaluate(n=>stayCore.plus(today(),n),n),fill=async(a,b)=>{await rental.fill(box+'[name=arrival]',await day(a));await rental.fill(box+'[name=departure]',await day(b))}
    await rental.click('[data-new]');await rental.selectOption(box+'[name=propertyId]',String(home));await rental.fill(box+'[name=guest]','Voyageur Essai');await fill(0,3);await rental.getByText('Total 75').waitFor();if(process.env.SHOTS)await rental.screenshot({path:process.env.SHOTS+'/o'+width+'-meubles-saisie.png'});await rental.click(box+'.primary');await rental.locator('.st-cal [data-stay]').first().waitFor()
    await rental.click('[data-new]');await rental.selectOption(box+'[name=propertyId]',String(home));await rental.fill(box+'[name=guest]','Autre');await fill(2,4);await rental.locator(box+'.ls-warn').waitFor();await rental.click(box+'.primary');await rental.locator(box+'[role=alert]',{hasText:'déjà réservé'}).waitFor();await rental.evaluate(()=>closeModal())
    await rental.locator('.st-cal [data-stay]').first().click();await rental.click('[data-pay]');await rental.fill(box+'[name=upfrontPaid]','20000');await rental.fill(box+'[name=upfrontDate]',await day(0));await rental.selectOption(box+'[name=upfrontMethod]','Espèces');await rental.click(box+'.primary');await rental.locator('small',{hasText:/reste 55/}).waitFor();await look(rental,'meubles')
    await rental.evaluate(()=>go('fiscal-bailleurs'));await rental.getByText('Aucun impôt n’est calculé').first().waitFor();await rental.click('[data-rule]');await rental.fill(box+'[name=label]','Règle d’essai');await rental.fill(box+'[name=taxRate]','1.5');await rental.click(box+'.primary');await rental.getByText('À renseigner').first().waitFor()
    const [file]=await Promise.all([rental.waitForEvent('download'),rental.click('[data-csv]')]);assert.match(require('node:fs').readFileSync(await file.path(),'utf8'),/à vérifier avec un fiscaliste/);await look(rental,'revenus')
    for(const k of ['messagerie','assistant-ia']){await rental.evaluate(k=>go(k),k);await rental.waitForSelector('.ls-tabs')}
    //SUITE
    assert.deepEqual(errors,[])
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
;(async()=>{for(const w of (process.env.WIDTHS||'390,1366').split(',').map(Number))await run(w);console.log('Bureau · parcours réussis');process.exit(0)})().catch(e=>{console.error(e);process.exit(1)})
