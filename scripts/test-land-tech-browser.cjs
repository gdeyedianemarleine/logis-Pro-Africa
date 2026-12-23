// QGIS, preuves de date et fichiers volumineux · parcours complet à deux largeurs. Aucun appel réseau extérieur.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')

// Les calendriers et explorateurs publics sont remplacés ici seulement ; tout autre hôte extérieur fait échouer l’essai.
const direct=globalThis.fetch,outside=[]
globalThis.fetch=async(url,options)=>{
  const u=new URL(url);if(u.hostname==='127.0.0.1')return direct(url,options)
  outside.push([u.host,options?.body?.length||0])
  if(u.pathname==='/digest'&&u.host==='a.pool.opentimestamps.org'){const uri=Buffer.from('https://alice.btc.calendar.opentimestamps.org');return new Response(Buffer.concat([Buffer.from([0]),Buffer.from('83dfe30d2ef90c8e','hex'),Buffer.from([uri.length+1,uri.length]),uri]))}
  if(u.pathname.startsWith('/timestamp/'))return new Response('',{status:404})
  throw Error('hôte bloqué pendant l’essai')
}
async function main(){
  const box=new Map(),s3=createServer(async(q,r)=>{const c=[];for await(const x of q)c.push(x);if(q.method==='PUT'){box.set(q.url,Buffer.concat(c));r.end()}else if(q.method==='DELETE'){box.delete(q.url);r.writeHead(204).end()}else box.has(q.url)?r.end(box.get(q.url)):r.writeHead(404).end()})
  s3.listen(0,'127.0.0.1');await once(s3,'listening')
  const {application}=await import('../server.mjs')
  async function run(width){
    if(width===1366)Object.assign(process.env,{S3_ENDPOINT:'http://127.0.0.1:'+s3.address().port,S3_BUCKET:'pieces',S3_ACCESS_KEY_ID:'a',S3_SECRET_ACCESS_KEY:'b',VAULT_KEY:'d'.repeat(64)});else delete process.env.S3_ENDPOINT,delete process.env.S3_BUCKET,delete process.env.S3_ACCESS_KEY_ID,delete process.env.S3_SECRET_ACCESS_KEY
    const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))));let browser
    try{
      http.listen(0,'127.0.0.1');await once(http,'listening');const base='http://127.0.0.1:'+http.address().port
      browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
      const page=await (await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR'})).newPage(),errors=[];page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message))
      const look=async name=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width);const small=await page.evaluate(()=>[...document.querySelectorAll('.lpi button,.lpi .lx-file,.lpi summary')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<40).map(b=>b.textContent.trim()));assert.deepEqual(small,[],name);if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/t'+width+'-'+name+'.png',fullPage:true})}
      const saved=async()=>{const [d]=await Promise.all([page.waitForEvent('download'),page.click(saved.on)]);return [d.suggestedFilename(),readFileSync(await d.path())]},dialog='dialog[open] '
      await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')

      // 1 · QGIS : clé préremplie, projet sans secret, clé acceptée par le service.
      await page.evaluate(()=>landShare.tab('logiciels'));await page.click('[data-qgiskey]');assert.deepEqual(await page.locator(dialog+'[name=scope]:checked').evaluateAll(l=>l.map(i=>i.value).sort()),['leves','parcelles','points','zones'])
      await page.check(dialog+'[name=writable]');await page.click(dialog+'button.primary');await page.waitForSelector(dialog+'[data-secret]');const key=await page.inputValue(dialog+'[data-secret]');await page.evaluate(()=>closeModal())
      saved.on='[data-qgisfile]';const [file,project]=await saved();assert.equal(file,'logis-pro.qgs');assert.ok(!project.includes(key)&&project.includes(base+'/api/v1/ogc'));await page.locator('summary',{hasText:'Mode d’emploi'}).click();await look('qgis')
      const list=await (await direct(base+'/api/v1/ogc/collections/parcelles/items',{headers:{Authorization:'Basic '+Buffer.from('qgis:'+key).toString('base64')}})).json(),f=list.features[0]
      // Ce que QGIS écrit apparaît dans le registre ouvert, sans recharger la page.
      assert.equal((await direct(base+'/api/v1/ogc/collections/parcelles/items/'+f.id,{method:'PUT',headers:{Authorization:'Bearer '+key,'Content-Type':'application/geo+json'},body:JSON.stringify({...f,properties:{...f.properties,quartier:'Vu dans QGIS'}})})).status,200)
      await page.waitForFunction(id=>landGrid.ctx().rows('parcelles').find(r=>r.id===id).quartier==='Vu dans QGIS',f.id)

      // 2 · Preuve de date : accord obligatoire, fichier jamais envoyé, état « En attente ».
      await page.evaluate(()=>landShare.tab('dates'));outside.length=0;await page.setInputFiles('[data-file=doc]',{name:'plan.pdf',mimeType:'application/pdf',buffer:Buffer.from('plan original')});await page.getByText('Empreinte :').waitFor()
      await page.click('[data-anchor] button.primary');assert.match(await page.locator('[data-anchor] .g-error').innerText(),/accord/);assert.equal(outside.length,0)
      await page.fill('[data-anchor] [name=label]','Plan Eloka');await page.evaluate(()=>render());assert.equal(await page.inputValue('[data-anchor] [name=label]'),'Plan Eloka','saisie gardée');await page.check('[data-anchor] [name=accord]');await look('date-saisie');await page.click('[data-anchor] button.primary')
      await page.locator('.lp-tone',{hasText:'En attente'}).waitFor();assert.equal(outside.length,4);assert.ok(outside.every(o=>o[1]===32));assert.ok(!(await page.locator('.lpi').innerText()).includes('Existait au plus tard'))
      await page.click('[data-otscheck]');await page.waitForFunction(()=>/Dernier contrôle/.test(document.querySelector('.lpi').innerText));assert.equal(await page.locator('.lp-tone',{hasText:'Ancré'}).count(),0);saved.on='[data-otsget]';const [ots,proof]=await saved();assert.equal(ots,'Plan Eloka.ots');assert.equal(proof.subarray(1,15).toString(),'OpenTimestamps');await look('dates')
      // 3 · Preuve officielle d’exemple : sans explorateur joignable, « À vérifier » ; mauvais document, « Autre fichier ».
      const real=n=>join(__dirname,'../fixtures/ots',n);await page.setInputFiles('[data-file=ots]',real('hello-world.txt.ots'));await page.setInputFiles('[data-file=original]',real('hello-world.txt'));await page.click('[data-inspect] button.primary');await page.locator('[data-verdict] .lp-tone',{hasText:'À vérifier'}).waitFor();assert.match(await page.locator('[data-verdict]').innerText(),/Vérification impossible/);await look('verifier')
      await page.setInputFiles('[data-file=original]',real('merkle1.txt'));await page.click('[data-inspect] button.primary');await page.locator('[data-verdict] .lp-tone',{hasText:'Autre fichier'}).waitFor()

      // 4 · Fichiers volumineux : clair sans stockage, complet avec stockage.
      await page.evaluate(()=>landShare.tab('fichiers'));await page.getByRole('heading',{name:'Stockage des fichiers volumineux'}).waitFor()
      if(width===390){await page.getByText('Stockage objet non configuré.').waitFor();assert.equal(await page.locator('[data-bigfile]').count(),0);await look('stockage-absent')}
      else{
        await page.click('[data-filestest]');await page.getByText('Stockage vérifié').first().waitFor();await page.selectOption('[name=link]',{index:1});const body=Buffer.concat([Buffer.from('%PDF-1.7'),Buffer.alloc(3e6,7)]);await page.setInputFiles('[data-file=big]',{name:'Ortho.pdf',mimeType:'application/pdf',buffer:body})
        await page.waitForSelector('[data-fileget]');await look('fichiers');saved.on='[data-fileget]';assert.ok((await saved())[1].equals(body));assert.equal(box.size,1);await page.click('[data-filedrop]');await page.click(dialog+'form button');await page.getByText('Aucun fichier volumineux.').waitFor();assert.equal(box.size,0)
      }
      assert.deepEqual(errors,[])
    }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
  }
  try{await run(1366);await run(390)}finally{s3.closeAllConnections();s3.close()}
}
main().then(()=>{console.log('QGIS, preuves de date et fichiers : ok');process.exit()}).catch(e=>{console.error(e);process.exit(1)})
