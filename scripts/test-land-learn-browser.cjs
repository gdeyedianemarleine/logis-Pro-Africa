// Sécurité, preuves et analyses du cabinet foncier · parcours complets à deux largeurs.
const assert=require('node:assert/strict')
const {createHmac}=require('node:crypto')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
function otp(secret,at=Date.now()){
  let bits='';for(const c of secret)bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0')
  const key=Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2))),n=Buffer.alloc(8);n.writeBigUInt64BE(BigInt(Math.floor(at/30000)))
  const h=createHmac('sha1',key).update(n).digest();return String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
}
async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>{if(!e.status)console.error(e);res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))}))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[],open=async()=>{
      const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR'}),page=await context.newPage()
      page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load|mises à jour/.test(m.text()))errors.push(m.text())})
      return page
    }
    const look=async(page,name)=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/'+name+'-'+width+'.png',fullPage:true})
    }
    const page=await open();await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    // Ventes d’essai tirées d’une formule, dans une base en mémoire.
    const ops=Array.from({length:40},(_,i)=>({op:'add',sheet:'comparables',cells:{reference:'Essai '+i,commune:i%2?'Cocody':'Songon',type:'Terrain nu',surface:300+i*10,date:'2026-0'+(1+i%9)+'-10',prix:(300+i*10)*(i%2?120000:20000)*(1+(i%5)/50)}}))
    ops.push({op:'add',sheet:'dossiers',cells:{objet:'Dossier d’essai',procedure:'ACD',commune:'Songon',etape:'En instruction',depot:'2025-01-10',objectif:30}},{op:'add',sheet:'parcelles',cells:{designation:'Parcelle d’essai',commune:'Songon',lot:'12',surface:500}})
    await page.evaluate(async ops=>{await api('land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({ops})})},ops);await page.reload();await page.waitForSelector('[data-pilot]')
    const tool=async k=>{await page.evaluate(k=>landDesk.tool(k),k);await page.waitForSelector('[data-out]')}
    await tool('previsions');await page.getByText('Choisissez la commune.').waitFor();await page.selectOption('[name=commune]','Songon');await page.getByText('Prix prévu au m²').waitFor();await page.getByText('Ce qui pèse').waitFor();const seen=await page.locator('[data-out] dd').first().innerText(),shown=Number(seen.replace(/\D/g,''));assert.ok(shown>15000&&shown<30000,'prix de Songon : '+seen);await look(page,'prevision-prix')
    // Changer de prévision change les champs demandés.
    await page.selectOption('[name=what]','delai');await page.waitForSelector('[name=procedure]');await look(page,'prevision-delai')
    for(const k of ['impayes','derive']){await page.selectOption('[name=what]',k);await page.waitForTimeout(400);await look(page,'prevision-'+k)}
    await tool('chercher');await page.fill('[name=text]','dossiers en retard à Songon');await page.locator('[data-out]').getByText('Dossier d’essai',{exact:true}).waitFor();await look(page,'phrase');await page.fill('[name=text]','Terrains à Songon');await page.locator('[data-out]').getByText('Parcelle d’essai').waitFor()
    await tool('contrat');await page.selectOption('[name=plot]',{label:'Parcelle d’essai'});await page.fill('[name=text]','Vente du lot n° 21 à Songon, contenance 500 m².');await page.getByText('1 écart').waitFor();await look(page,'contrat')
    await page.evaluate(()=>go('foncier-equipe'));await page.click('[data-team=signaux]');await page.getByText('Écarts à examiner').waitFor();await look(page,'signaux')
    await page.evaluate(()=>go('settings'));await page.getByText('Stockage objet non configuré',{exact:false}).or(page.getByText('BACKUP_S3_ENDPOINT')).first().waitFor();await look(page,'copies')
    await page.evaluate(()=>landGrid.create('dossiers'));await page.selectOption('.tb-form [name=procedure]','ACD');await page.click('[data-fill]');await page.waitForSelector('.tb-guess');await look(page,'propositions')
    assert.deepEqual(errors,[])
  }finally{await browser?.close();http.closeAllConnections();http.close();app.close()}
}
const only=Number(process.env.WIDTH)||0
Promise.all([1366,390].filter(w=>!only||w===only).map(run)).then(()=>console.log('Prévisions, recherche, contrat, signaux et copies : ok')).catch(e=>{console.error(e);process.exit(1)})
