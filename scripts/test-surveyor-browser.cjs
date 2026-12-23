// Atelier du géomètre · tous les outils, fichiers d’instruments, carnet, plan à l’échelle et exports.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {readFileSync}=require('node:fs')

async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block'}),errors=[]
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.goto('http://127.0.0.1:'+http.address().port)
    await page.click('#demoLand');await page.waitForSelector('[data-pilot]')
    const out=page.locator('[data-out]'),shot=n=>process.env.SHOTS?page.screenshot({animations:'disabled',path:process.env.SHOTS+'/s'+width+'-'+n+'.png',fullPage:true}):null
    const open=async t=>{await page.evaluate(k=>landAtelier.open(k),t);await page.waitForSelector('[data-tab='+t+'][aria-selected=true]')}
    const saved=()=>page.waitForFunction(()=>!landGrid.pending())
    const file=(name,body)=>({name,mimeType:'text/plain',buffer:Buffer.from(body)})
    const load=async f=>{const [c]=await Promise.all([page.waitForEvent('filechooser'),page.click('[data-file]')]);await c.setFiles(f)}
    const take=async x=>{const [d]=await Promise.all([page.waitForEvent('download'),page.click('[data-x='+x+']')]);return readFileSync(await d.path(),'utf8')}
    await page.evaluate(()=>go('atelier-topo'));await page.waitForSelector('.ls-family')
    assert.equal(await page.locator('.ls-family button').count(),4)

    // Chaque famille et chaque outil : exemple calculé sans alerte ni débordement.
    let tools=0
    for(const family of ['terrain','calcul','relief','plans']){
      if(await page.locator('[data-family='+family+']').getAttribute('aria-pressed')!=='true')await page.click('[data-family='+family+']')
      for(const tab of await page.locator('.ls-topo [data-tab]').evaluateAll(l=>l.map(b=>b.dataset.tab))){
        await page.click('[data-tab='+tab+']');tools++
        await out.locator(['dossier','nuage'].includes(tab)?'.ls-none':'.ls-facts,table').first().waitFor()
        assert.equal(await out.locator('.ls-warn').count(),tab==='eaux'?1:0,tab+' '+await out.innerText())
        assert.ok(!/NaN|undefined|Infinity/.test(await out.innerHTML()),tab)
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tab+' déborde à '+width)
        await shot(tab)
      }
    }
    assert.equal(tools,25)

    // Leica GSI : les mesures vont à la station, les points se calculent puis passent au carnet.
    await open('carnet')
    await load(file('leve.gsi','110001+000000S9 84..10+00100000 85..10+00200000 86..10+00010000 88..10+00001500\n110002+00000012 21.322+05000000 22.322+10000000 31..00+00010000 87..10+00001500 71....+000000BD\n'))
    await page.getByText('Leica GSI').first().waitFor()
    await open('station');assert.equal(await page.inputValue('[name=x]'),'100')
    await out.locator('.ls-warn').waitFor()
    await page.fill('[name=refs]','R ; 100 ; 300 ; 0');await out.getByText('L’orientation n’est pas contrôlée',{exact:false}).or(out.getByText('orientation n’est pas contrôlée',{exact:false})).first().waitFor()
    assert.match(await out.innerText(),/107,071\s+207,071\s+10,000\s+BD/)
    await page.click('[data-x=carnet]');await page.selectOption('dialog[open] [name=leve]',{index:1});await page.click('dialog[open] .primary');await saved()
    if(process.env.DEBUG)console.log(await page.evaluate(()=>JSON.stringify(state.landRows.filter(r=>r.sheet==='points').slice(-2))),await page.evaluate(()=>JSON.stringify(landGrid.ctx().rows('points').slice(-1))))
    assert.ok(await page.evaluate(()=>state.landRows.some(r=>r.sheet==='points'&&r.cells.nom==='12'&&Math.abs(r.cells.x-107.0711)<.001&&r.cells.leve)))
    await open('carnet');await page.click('[data-survey]');await page.locator('dialog[open] [data-leve]').first().click()
    assert.match(await page.inputValue('[name=points]'),/12 ; 107,07/)
    await load(file('vide.gsi','rien'));await page.getByText('Aucun point ni aucune mesure reconnus').waitFor()

    // CSV : chaque outil remplit son propre champ de mesures.
    for(const [tool,field,body,seen] of [['station','shots','P1;0;100;10;1,5;BD\n','P1 ; 0 ; 100 ; 10'],['reseau','obs','S;A;50,5670;144,224\n','S ; A ; 50,5670'],['dessin','details','9;395864;593665;12,8;AR\n','9 ; 395864']]){
      await open(tool);await load({name:'mesures.csv',mimeType:'text/csv',buffer:Buffer.from(body)})
      await page.waitForFunction(([f,t])=>document.querySelector('.ls-topo [name='+f+']').value.startsWith(t),[field,seen])
      await page.click('[data-reset]')
    }

    // Volumes : second levé affiché seulement quand il sert ; exports relus.
    await open('volumes');assert.equal(await page.locator('[name=second]').count(),0)
    await page.selectOption('[name=mode]','leve');await page.waitForSelector('[name=second]');await out.getByText('partie commune').waitFor()
    await open('mnt');await out.locator('.sv-major').first().waitFor();const xml=await take('xml');assert.match(xml,/<Faces><F>/);assert.match(await take('dxf'),/COURBES_MAITRESSES/)
    assert.equal(await page.evaluate(x=>new DOMParser().parseFromString(x,'application/xml').querySelector('parsererror'),xml),null)

    // Plan coté : échelle automatique, échelle trop grande refusée, impression au format exact.
    await open('dessin');await out.locator('.sv-sheet').waitFor()
    assert.match(await out.locator('.sv-sheet').textContent(),/05 a 00 ca[\s\S]*NON VALABLE POUR VENTE/);assert.match(await out.locator('.sv-sheet').textContent(),/Rue de 12 m/)
    const real=await page.evaluate(()=>{const n=document.querySelector('.sv-sheet path.limit').getAttribute('d').match(/-?[\d.]+/g).map(Number),k=+document.querySelector('.sv-sheet').getAttribute('aria-label').match(/1\/(\d+)/)[1];return Math.hypot(n[2]-n[0],n[3]-n[1])*k/1000});assert.ok(Math.abs(real-25)<.01,String(real))
    await page.selectOption('[name=scale]','100');await out.getByText('Le terrain dépasse la feuille').waitFor();assert.equal(await page.locator('[data-x=sheet]').count(),0)
    await page.selectOption('[name=scale]','');await page.selectOption('[name=status]','final');await page.fill('[name=points]','# Lot 1 ; Cessible\nB1 ; 395800 ; 593700\nB2 ; 395830 ; 593700\nB3 ; 395830 ; 593680\nB4 ; 395800 ; 593680\n# Voie ; Voirie\nB4 ; 395800 ; 593680\nB3 ; 395830 ; 593680\nB5 ; 395830 ; 593670\nB6 ; 395800 ; 593670');await page.fill('[name=details]','')
    await out.getByText('66,7').first().waitFor();assert.ok(!(await out.locator('.sv-sheet').textContent()).includes('NON VALABLE'));await shot('lotissement')
    await page.evaluate(()=>{window.printed=null;window.printSheet=(t,h)=>{window.printed=h}});await page.click('[data-x=sheet]')
    const html=await page.evaluate(()=>window.printed);assert.match(html,/@page\{size:297mm 210mm;margin:0\}/)
    const paper=await browser.newPage();await paper.setContent('<!DOCTYPE html><style>body{margin:0}</style>'+html);const pdf=await paper.pdf({preferCSSPageSize:true,printBackground:true}),pages=pdf.toString('latin1').match(/\/Type\s*\/Page\b/g).length;assert.equal(pages,1);if(process.env.SHOTS)require('node:fs').writeFileSync(process.env.SHOTS+'/plan'+width+'.pdf',pdf);await paper.close()
    assert.match(await take('dxf'),/PARCELLES[\s\S]*Voie/)
    assert.deepEqual(errors,[])
    console.log('Atelier du géomètre · '+width+' px · '+tools+' outils vérifiés')
  }finally{await browser?.close();http.closeAllConnections?.();http.close();app.close?.()}
}
Promise.all([390,1366].map(run)).then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
