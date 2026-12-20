// Contrôle public en lecture seule. La session de démonstration reste sur 127.0.0.1.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {createHash}=require('node:crypto')
const {setTimeout:delay}=require('node:timers/promises')
const files=['app.js','platform.js','activities.js','activities.css','land-dashboard.js','dashboard.js',
  'backup.js','ex-domain.js','ex-catalog.js','cases-ui.js','geo560.js','gestion.js']
const hash=data=>createHash('sha256').update(data).digest('hex')
async function verify(browser,localURL,origin='https://gestlocatif.vercel.app'){
  assert.equal(new URL(localURL).hostname,'127.0.0.1')
  const expected=new Map(files.map(name=>['/'+name,hash(readFileSync(join(__dirname,'../public',name)))]))
  const publicPage=await browser.newPage({serviceWorkers:'block'})
  const served=new Map(),checks=[]
  const errors=[]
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
    assert.equal(response.status(),200)
    await publicPage.waitForSelector('#signIn',{state:'attached',timeout:20000})
    await Promise.all(checks)
    for(const [path,checksum] of expected){
      assert.ok(served.has(path),'Ressource absente '+path)
      assert.equal(hash(served.get(path)),checksum,path)
    }
    assert.deepEqual(errors,[])
    assert.equal(await publicPage.locator('[data-land-hub]:visible').count(),0)
    console.log('::notice::Accueil public HTTP 200, connexion requise, 12 ressources du tableau identiques au commit.')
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
    await demo.click('[data-land-all]')
    assert.equal(await demo.locator('[data-land-code]').count(),312)
    await demo.click('[data-land-close]')
    await demo.click('[data-activities] [data-all]')
    assert.equal(await demo.locator('[data-ex]').count(),500)
    assert.equal(await demo.locator('[data-geo-activity]').count(),60)
    await demo.fill('.act-browser input','EX161')
    await demo.click('[data-ex=EX161]')
    await demo.waitForSelector('.case-form [name=approval]')
    console.log('::notice::Ressources publiées avec données locales de démonstration, 500 EX, 60 GEO, 312 entrées foncières et ouverture EX161.')
  }finally{await demo.close()}
}
module.exports=async(browser,localURL)=>{
  const env=process.env
  if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_REF!=='refs/heads/main'||
    env.GITHUB_REPOSITORY?.toLowerCase()!=='gdeyedianemarleine/logis-pro-africa')return
  for(let i=0;i<3;i++){
    try{return await verify(browser,localURL)}
    catch(err){if(i===2)throw err;await delay(10000)}
  }
}
module.exports.verify=verify
