// Contrôle public en lecture seule. La session de démonstration reste sur 127.0.0.1.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {createHash}=require('node:crypto')
const {setTimeout:delay}=require('node:timers/promises')
const files=['app.js','platform.js','activities.js','activities.css','land-dashboard.js','dashboard.js',
  'backup.js','ex-domain.js','ex-catalog.js','cases-ui.js','geo560.js','gestion.js','loyers.js','advanced.js','navigation.js','navigation.css','logis-modules.js','manual.js']
const hash=data=>createHash('sha256').update(data).digest('hex')
async function verify(browser,localURL,origin='https://gestlocatif.vercel.app'){
  assert.equal(new URL(localURL).hostname,'127.0.0.1')
  const expected=new Map(files.map(name=>['/'+name,hash(readFileSync(join(__dirname,'../public',name)))]))
  const publicPage=await browser.newPage({serviceWorkers:'block'})
  const served=new Map(),checks=[]
  const errors=[]
  let stage='navigation'
  try{
    await publicPage.route('**/*',route=>{
      const req=route.request()
      return req.method()==='GET'&&new URL(req.url()).origin===origin?route.continue():route.abort()
    })
    publicPage.on('pageerror',e=>errors.push(e.name))
    publicPage.on('response',r=>{
      const path=new URL(r.url()).pathname
      if(expected.has(path)&&r.status()===200)
        checks.push(r.body().then(bytes=>served.set(path,bytes)).catch(()=>errors.push(path)))
    })
    const response=await publicPage.goto(origin+'/#dashboard',{waitUntil:'load',timeout:45000})
    stage='accueil HTTP '+response.status()
    assert.equal(response.status(),200)
    stage='connexion, HTTP '+response.status()
    const login=await publicPage.waitForSelector('#signIn',{state:'attached',timeout:12000}).catch(()=>null)
    console.log('::notice::'+origin+' formulaire de connexion visible='+Boolean(login&&await login.isVisible()))
    if(origin==='https://gestlocatif.vercel.app')assert.ok(login)
    await Promise.all(checks)
    for(const [path,checksum] of expected){
      stage='fichier '+path+' reçu='+served.has(path)
      assert.ok(served.has(path),'Ressource absente '+path)
      assert.equal(hash(served.get(path)),checksum,path)
    }
    stage='erreurs du navigateur '+errors.length
    assert.deepEqual(errors,[])
    assert.equal(await publicPage.locator('[data-land-hub]:visible').count(),0)
    console.log('::notice::'+origin+' accueil HTTP 200, '+files.length+' ressources du tableau identiques au commit.')
  }catch(err){
    console.log('::warning::Vérification du tableau, étape '+stage+', ressources reçues '+served.size+'/'+files.length+', '+err.name)
    throw err
  }finally{await publicPage.close()}
  const demo=await browser.newPage({serviceWorkers:'block',viewport:{width:360,height:850}})
  try{
    await demo.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!==new URL(localURL).origin)return route.abort()
      const bytes=served.get(url.pathname)
      if(!bytes)return route.continue()
      return route.fulfill({body:bytes,contentType:url.pathname.endsWith('.css')?'text/css':'text/javascript'})
    })
    await demo.goto(localURL+'/#dashboard')
    await demo.click('#demoButton')
    for(const domain of ['land','rental']){
      const land=domain==='land'
      // Changer d’espace ouvre son accueil et referme le menu du téléphone.
      await demo.click('#top .menu')
      await demo.click('#side [data-menu-domain="'+domain+'"]')
      await demo.waitForFunction(home=>page===home,land?'foncier':'dashboard')
      if(!await demo.locator('body.openNav').count())await demo.click('#top .menu')
      // Les lots sont dans une rubrique repliée du menu foncier.
      if(land)await demo.click('#side [data-nav-section="Aménagement & ventes"] summary')
      assert.equal(await demo.isVisible('#side [data-route=lots]'),land)
      assert.equal(await demo.isVisible('#side [data-route=payments]'),!land)
      assert.equal(await demo.isVisible('#side [data-route=contacts]'),true)
      assert.ok((await demo.textContent('#bottomNav')).includes(land?'Lots':'Loyers'))
      await demo.evaluate(()=>toggleMenu())
    }
    console.log('::notice::Menus Locatif et Foncier vérifiés avec les ressources publiées et les données locales de démonstration.')
    await demo.evaluate(()=>go('foncier'))
    await demo.click('[data-home-tab=activites]')
    await demo.click('[data-land-all]')
    assert.equal(await demo.locator('[data-land-code]').count(),312)
    await demo.click('[data-land-close]')
    await demo.evaluate(()=>go('dashboard'))
    await demo.click('[data-activities] [data-all]')
    // Une agence mixte cherche d’abord dans l’espace ouvert.
    await demo.check('.act-wide input')
    assert.equal(await demo.locator('[data-ex]').count(),500)
    assert.equal(await demo.locator('[data-geo-activity]').count(),60)
    await demo.fill('.act-browser input','EX161')
    await demo.click('[data-ex=EX161]')
    await demo.waitForSelector('.case-form [name=approval]')
    // Les scripts proviennent du site public, les paiements de la démo locale.
    const receipt=await demo.evaluate(()=>{
      closeModal()
      const p=state.payments.find(row=>row.snapshot?.balance===0&&!row.rejectedAt)
      showReceipt(p.id)
      const paper=document.querySelector('[data-receipt-paper]')
      return {text:paper.innerText,paid:paper.querySelector('.lp-paper-amount-num').innerText,expected:p.amount}
    })
    assert.equal(Number(receipt.paid.replace(/\D/g,'')),receipt.expected)
    assert.doesNotMatch(receipt.text,/caution|avance|loyer mensuel|versements antérieurs|solde restant|total versé/i)
    console.log('::notice::Reçu de loyer vérifié avec les fichiers publiés et un paiement local fictif.')
    console.log('::notice::Ressources publiées avec données locales de démonstration, 500 EX, 60 GEO, 312 entrées foncières et ouverture EX161.')
  }finally{await demo.close()}
}
module.exports=async(browser,localURL)=>{
  const env=process.env
  if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_EVENT_NAME!=='push'||!['refs/heads/main','refs/heads/develop'].includes(env.GITHUB_REF)||
    env.GITHUB_REPOSITORY?.toLowerCase()!=='gdeyedianemarleine/logis-pro-africa')return
  if(env.GITHUB_REF==='refs/heads/develop'){
    // Lecture des seuls fichiers publics. Aucun envoi de données de connexion.
    for(const host of ['gestlocatif.vercel.app','logis-pro-africa.vercel.app']){
      const options={redirect:'manual',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(45000)}
      try{
        for(const path of ['/api/health','/api/auth/me']){
          const reply=await fetch('https://'+host+path,options)
          const body=await reply.json().catch(()=>({}))
          const ready=path==='/api/health'?body?.ok===true&&body.mode==='production':body?.user===null&&body.demo===false
          console.log('::notice::'+host+path+' HTTP '+reply.status+' conforme='+ready)
        }
        const root=await fetch('https://'+host+'/',options)
        const html=await root.text()
        const count=files.filter(file=>html.includes('/'+file)).length
        console.log('::notice::'+host+' accueil '+root.status+' empreinte '+hash(html).slice(0,12)+' ressources '+count+'/'+files.length)
        if(!root.ok||!html.includes('/app.js'))continue
        for(const file of ['app.js','index.html','land-dashboard.js','ex-catalog.js','sw.js']){
          const response=await fetch('https://'+host+'/'+file,options)
          const bytes=Buffer.from(await response.arrayBuffer())
          const same=hash(readFileSync(join(__dirname,'../public',file)))===hash(bytes)
          console.log('::notice::'+host+' '+file+' HTTP '+response.status+' empreinte '+hash(bytes).slice(0,12)+' identique='+same)
        }
        if(count===files.length&&host!=='gestlocatif.vercel.app'){
          await verify(browser,localURL,'https://'+host)
        }
      }catch(error){console.log('::warning::Diagnostic '+host+' incomplet '+error.name)}
    }
  }
  console.log('::notice::Début du contrôle de livraison du tableau sur gestlocatif.vercel.app')
  for(let i=0;i<3;i++){
    try{return await verify(browser,localURL)}
    catch(err){if(i===2)throw err;await delay(10000)}
  }
}
module.exports.verify=verify
