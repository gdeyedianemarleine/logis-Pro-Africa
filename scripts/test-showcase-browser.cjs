// Deux parcours : PART=pages (avancement, 360°, procuration, fichier lourd, nom court, anglais) ou PART=lecture (texte agrandi et contraste dans l’application).
// Ordinateur en clair et téléphone de 390 px en sombre. Le stockage externe est un serveur local d’essai.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10)
// Mots français qui ne doivent plus rester sur une page passée en anglais.
const FRENCH=/\b(le|la|les|des|une|vous|votre|vos|avec|pour|dans|sur|est|sont|aucun|aucune|cette|jours|saisissez|envoyer|choisir|afficher|ouvrir|télécharger)\b/i
async function storage(){
  const box=new Map(),s3=createServer(async(q,r)=>{const c=[];for await(const x of q)c.push(x);if(q.method==='PUT'){box.set(q.url,Buffer.concat(c));r.end()}else if(q.method==='DELETE'){box.delete(q.url);r.writeHead(204).end()}else box.has(q.url)?r.end(box.get(q.url)):r.writeHead(404).end()});s3.listen(0,'127.0.0.1');await once(s3,'listening')
  Object.assign(process.env,{S3_ENDPOINT:'http://127.0.0.1:'+s3.address().port,S3_BUCKET:'essai',S3_ACCESS_KEY_ID:'a',S3_SECRET_ACCESS_KEY:'b',VAULT_KEY:'c'.repeat(64)})
  return ()=>{s3.closeAllConnections();s3.close()}
}
async function run(width,part){
  const {application}=await import('../server.mjs'),app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>{if(!e.status&&e.code!=='ENOENT')console.error(e);res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))}))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port,errors=[];browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
    const open=async(locale='fr-FR')=>{
      const c=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale,colorScheme:width<500?'dark':'light'}),p=await c.newPage()
      p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load|mises à jour/.test(m.text()))errors.push(m.text())});return p
    }
    const look=async(p,name)=>{assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);if(process.env.SHOTS)await p.screenshot({animations:'disabled',path:process.env.SHOTS+'/v'+width+'-'+name+'.png',fullPage:true})}
    const dark=p=>width<500?p.evaluate(()=>{localStorage.setItem('logis_theme','dark');document.documentElement.setAttribute('data-theme','dark')}):null
    const page=await open();await page.goto(base);await page.click(part==='locatif'?'#demoRental':'#demoLand');await page.waitForFunction(()=>typeof sessionUser!=='undefined'&&sessionUser&&state?.contacts);await dark(page)
    if(part!=='pages'){await reading(page,look,part);assert.deepEqual(errors,[]);return}
    await page.waitForSelector('[data-pilot]')
    const post=body=>page.evaluate(b=>api('open',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}),body),dialog='dialog[open] '
    const plot=await page.evaluate(()=>landGrid.ctx().rows('parcelles')[0].id),contact=await page.evaluate(()=>state.contacts[0].id)
    const access=await post({action:'invite',profile:'Diaspora',name:'Awa Essai',days:30,contact,scope:{parcelles:[plot]}}),token=(await post({action:'publish'})).token
    const image=(w,h)=>page.evaluate(([w,h])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');for(let i=0;i<16;i++){x.fillStyle=`hsl(${i*22} 45% ${35+i%3*12}%)`;x.fillRect(i*w/16,0,w/16+1,h)}x.fillStyle='#8a6d3b';x.fillRect(0,h*.6,w,h*.4);return c.toDataURL('image/jpeg',.8).split(',')[1]},[w,h]).then(s=>Buffer.from(s,'base64'))

    // 1 · Photo d’avancement : ajoutée sans publier, puis publiée.
    await page.evaluate(()=>landShare.tab('avancement'));await page.waitForSelector('[data-media]');await page.selectOption('[name=link]','parcelles:'+plot);await page.fill('[name=title]','Clôture posée');await page.fill('[data-media] [name=day]',day(-2));await page.setInputFiles('[data-media] [name=file]',{name:'photo.jpg',mimeType:'image/jpeg',buffer:await image(3000,2000)});await page.click('[data-media] button.primary')
    await page.getByText('Non publié').first().waitFor();await page.selectOption('[name=kind]','video');await page.fill('[name=title]','Survol du chantier');await page.setInputFiles('[data-media] [name=file]',{name:'v.mp4',mimeType:'video/mp4',buffer:readFileSync(__dirname+'/../fixtures/video-position.mp4')});await page.click('[data-media] button.primary')
    await page.waitForFunction(()=>document.querySelectorAll('[data-mediashow]').length===2)
    for(let i=0;i<2;i++){await page.locator('[data-mediashow]',{hasText:'Publier'}).first().click();await page.locator(dialog+'[name=portal]').check();if(!i)await look(page,'publier');await page.click(dialog+'button.primary');await page.waitForFunction(n=>!document.querySelector('dialog[open]')&&[...document.querySelectorAll('[data-mediashow]')].filter(b=>b.textContent==='Modifier').length===n,i+1)}
    await look(page,'avancement')
    // 2 · Vue 360° et ses points, publiée depuis la visionneuse.
    await page.evaluate(id=>landPano.show('parcelle:'+id),plot);await page.waitForSelector('[data-add]',{state:'attached'});await page.fill('[name=titre]','Entrée du terrain');await page.fill('[name=cap]','90');await page.setInputFiles('[data-add]',{name:'pano.jpg',mimeType:'image/jpeg',buffer:await image(2400,1200)});await page.waitForSelector('[data-point] button:not([disabled])')
    await page.fill('[data-point] [name=label]','Borne B12');await page.click('[data-point] button');await page.waitForFunction(()=>!landGrid.pending()&&landGrid.ctx().rows('panoramas').some(r=>r.id>0&&r.points));await page.waitForSelector('[data-publish]:not([disabled])');await page.click('[data-publish]');await page.locator(dialog+'[name=portal]').check();await page.locator(dialog+'[name=public]').check();await look(page,'publier-360');await page.click(dialog+'button.primary');await page.waitForFunction(()=>!document.querySelector('dialog[open]'))
    // 3 · Nom court et identité : une couleur illisible est refusée avec une teinte proche.
    await page.evaluate(()=>landShare.tab('rendezvous'));await page.click('[data-nameset]');await page.fill(dialog+'[name=nom]','cabinet-essai');await page.click(dialog+'button.primary');await page.waitForSelector('[data-namecopy]')
    await page.click('[data-look]');await page.locator(dialog+'[name=color]').fill('#e0a030');assert.ok(await page.locator(dialog+'button.primary').isDisabled());await look(page,'identite');await page.getByText('Prendre la teinte lisible').click();await page.setInputFiles(dialog+'[name=logo]',{name:'logo.png',mimeType:'image/png',buffer:Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=300;c.height=90;const x=c.getContext('2d');x.fillStyle='#7a4a00';x.font='bold 60px sans-serif';x.fillText('ESSAI',20,66);return c.toDataURL().split(',')[1]}),'base64')});await page.locator(dialog+'[data-sample] img').waitFor();await page.click(dialog+'button.primary');await page.waitForSelector('[data-lookdrop]');await look(page,'page-publique-reglages')

    // 4 · Portail : médias, visionneuse au clavier, fichier lourd, procuration.
    const client=await open();await client.goto(base+'/portail.html#'+access.token);await client.fill('[name=code]',access.code);await client.click('#open');await client.waitForSelector('.medias').catch(async e=>{throw Error(await client.locator('body').innerText()+errors)});assert.equal(await client.locator('.top .logo').count(),1)
    await client.locator('.media',{hasText:'Clôture posée'}).locator('[data-voir]').click();await client.waitForFunction(()=>document.querySelector('.media img')?.naturalWidth>1000);await look(client,'portail')
    await client.locator('.media',{hasText:'Survol'}).locator('[data-voir]').click();await client.waitForFunction(()=>document.querySelector('.media video')?.videoWidth===64);assert.equal(await client.locator('.media img').count(),0)
    await client.locator('.media',{hasText:'Entrée du terrain'}).locator('[data-voir]').click();await client.waitForFunction(()=>/Cap \d+°/.test(document.querySelector('.pv-info')?.textContent));const before=await client.locator('.pv-info').innerText();await client.locator('.pv-stage canvas').focus();await client.keyboard.press('ArrowRight');await client.waitForFunction(t=>document.querySelector('.pv-info').textContent!==t,before);await client.locator('.row [data-pin]').click();await look(client,'portail-360')
    await client.setInputFiles('#file',{name:'Plan signé.pdf',mimeType:'application/pdf',buffer:Buffer.concat([Buffer.from('%PDF-1.7 '),Buffer.alloc(1500*1024,65)])});await client.getByText('Document déposé.').waitFor();const [down]=await Promise.all([client.waitForEvent('download'),client.locator('.row',{hasText:'Plan signé.pdf'}).locator('[data-file]').click()]);assert.equal(readFileSync(await down.path()).length,1500*1024+9)
    await client.locator('#powers details summary').last().click();for(const [k,v] of [['mandant','Awa Essai'],['mandataire','Yao Essai'],['objet','Signer le procès-verbal de bornage'],['fin',day(90)]])await client.fill('#power [name='+k+']',v);await client.setInputFiles('#power [name=piece]',{name:'procuration.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 essai')});await client.locator('#power [name=compris]').check();await look(client,'procuration');await client.click('#power button');await client.getByText('Procuration déposée. Le cabinet va l’examiner.').waitFor()
    // 5 · Visa du cabinet, puis lecture en anglais par le client.
    await page.evaluate(()=>landShare.tab('portails'));await page.click('[data-power]');await page.locator(dialog+'[name=lu]').check();await look(page,'visa');await page.click(dialog+'button.primary');await page.locator('.ld-row',{hasText:'Yao Essai'}).getByText('Visée').waitFor();await look(page,'portails')
    await client.reload();await client.fill('[name=code]',access.code);await client.click('#open');await client.click('#lang');await client.getByText('Approved by the firm',{exact:true}).waitFor();await look(client,'portail-anglais')
    const left=await client.evaluate(src=>{const own=/Awa|Yao|Clôture|Survol|Entrée|Signer|Plan signé|Rosiers/,re=new RegExp(src,'i'),out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let n;n=w.nextNode();)if(!n.parentElement.closest('script,[data-propre],[lang=fr]')&&re.test(n.data)&&!own.test(n.data))out.push(n.data.trim());return out},FRENCH.source)
    assert.deepEqual(left,[],'portail en anglais')

    // 6 · Page publique par son nom court, en anglais dès l’ouverture pour un navigateur anglais, et choix gardé.
    const visitor=await open('en-GB');await visitor.goto(base+'/c/cabinet-essai');await visitor.getByText('Frequently asked questions').waitFor();await visitor.locator('[data-voir]').click();await visitor.waitForFunction(()=>/Heading \d+°/.test(document.querySelector('.pv-info')?.textContent));assert.equal(await visitor.evaluate(()=>document.documentElement.lang),'en');await visitor.click('#size');await look(visitor,'publique-anglais-grand')
    await visitor.click('#lang');await visitor.getByText('Questions fréquentes').waitFor();assert.match(await visitor.locator('main').innerText(),/Qu’est-ce qu’un ACD/);await visitor.goto(base+'/c/nom-inconnu');await visitor.getByText('Cette page n’est pas publiée.').waitFor();assert.ok(await visitor.evaluate(()=>document.documentElement.classList.contains('big')),'taille gardée')
    await visitor.click('#lang')
    for(const [path,word] of [['verifier.html','Check a document'],['verifier.html#1.'+'0'.repeat(32),'Unknown document'],['desinscription.html','Link unavailable'],['paiement.html','Payment'],['avis.html','Survey unavailable'],['vote.html','Vote remotely'],['espace-locatif.html','Your area'],['releve.html','Private statement']]){
      await visitor.goto('about:blank');await visitor.goto(base+'/'+path);await visitor.getByText(word,{exact:true}).first().waitFor();await visitor.waitForTimeout(120)
      const rest=await visitor.evaluate(src=>[document.title,...document.body.innerText.split('\n')].filter(l=>new RegExp(src,'i').test(l)),FRENCH.source);assert.deepEqual(rest,[],path);await look(visitor,'en-'+path.replace(/\.html.*/,''));assert.ok(await visitor.locator('#lang').isVisible()&&await visitor.locator('#size').isVisible())
    }
    assert.deepEqual(errors,[])
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
// Texte agrandi et contraste : les écrans restent dans la largeur, le réglage tient au rechargement et se retire sans trace.
async function reading(page,look,part){
  const tight=()=>page.evaluate(()=>[...document.querySelectorAll('#content .btn')].filter(b=>b.getClientRects().length&&b.scrollWidth>b.clientWidth+3).map(b=>b.textContent.trim())),crowded=[]
  const size=()=>page.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('#content .btn,#content button')).fontSize)),screens=part==='locatif'?['dashboard','properties','leases','payments','contacts','reports']:['foncier','foncier-direction','tableur','foncier-procedures','foncier-carte','foncier-ventes','foncier-acces','foncier-rapports','foncier-visites']
  await page.evaluate(()=>document.querySelector('#logisOnboardingGate')?.remove());const known=await page.evaluate(l=>l.filter(k=>Object.hasOwn(nav,k)&&allows(k)),screens);assert.ok(known.length>=4,'écrans trouvés : '+known)
  await page.evaluate(k=>go(k),known[0]);await page.waitForTimeout(400);const small=await size(),wide=[];for(const k of known){await page.evaluate(k=>go(k),k);await page.waitForTimeout(250);wide.push(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth));crowded.push(await tight())}
  await page.evaluate(()=>profile());await page.getByText('Texte agrandi').click();await page.getByText('Contraste renforcé').click();assert.deepEqual(await page.evaluate(()=>[document.documentElement.hasAttribute('data-texte'),document.documentElement.hasAttribute('data-contraste')]),[true,true]);await look(page,part+'-reglages');await page.evaluate(()=>closeModal())
  await page.reload();await page.waitForFunction(()=>typeof sessionUser!=='undefined'&&sessionUser&&state?.contacts);await page.evaluate(()=>document.querySelector('#logisOnboardingGate')?.remove());await page.evaluate(k=>go(k),known[0]);await page.waitForTimeout(400);assert.ok(await size()>small*1.05,'texte plus grand après rechargement')
  for(const [i,k] of known.entries()){await page.evaluate(k=>go(k),k);await page.waitForTimeout(300);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=Math.max(1,wide[i]),k+' déborde en texte agrandi');assert.deepEqual((await tight()).filter(t=>!crowded[i].includes(t)),[],k+' : libellé hors du bouton');await look(page,part+'-'+k)}
  await page.evaluate(()=>{affichage.set('texte',false);affichage.set('contraste',false)});await page.evaluate(k=>go(k),known[0]);await page.waitForTimeout(300);assert.equal(await size(),small);assert.equal(await page.locator('[data-taille]').count(),0)
}
;(async()=>{
  const stop=await storage(),parts=process.env.PART?[process.env.PART]:['pages','lecture','locatif']
  // Les trois parcours d’une largeur sont indépendants : chacun a son serveur et son navigateur.
  try{for(const width of process.env.WIDTH?[+process.env.WIDTH]:[1366,390])await Promise.all(parts.map(async part=>{const start=Date.now();await run(width,part);console.log('✓ '+part+' · '+width+' px · '+((Date.now()-start)/1000).toFixed(1)+' s')}))}finally{stop()}
})().catch(e=>{console.error(e);process.exit(1)})
