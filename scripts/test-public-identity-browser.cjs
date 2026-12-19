const {chromium}=require('playwright')
const {once}=require('node:events')
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict')
async function main(){
 const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),
   env:{...process.env,PORT:'0',HOST:'127.0.0.1',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
 let browser
 try{
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
  const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  const p=await browser.newPage({serviceWorkers:'block'})
  const brand=await (await p.request.get(url+'/saas-branding.json')).json()
  assert.equal(brand.name,'LOGIS PRO AFRICA')
  for(const name of ['cgu','contact','politique_confidentialite','mentions_legales']){
   const r=await p.goto(url+'/'+name+'.html')
   assert.equal(r.status(),200)
   await p.evaluate(()=>document.fonts.ready)
   const text=await p.locator('body').innerText()
   assert.doesNotMatch(text,/ImmoVia|immovia\.ci|Abbas Keita|CNIL\/CI|10537\/CI|CI\.1004567890|2024-0015/i)
   assert.ok((await p.title()).includes(brand.name))
   assert.equal(await p.locator('a[href*="inscription.html"],a[href*="tarifs_saas.html"]').count(),0)
   if(name==="contact")for(const href of ["tel:"+brand.phone,"mailto:"+brand.email,"https://wa.me/"+brand.phone.slice(1)])assert.equal(await p.locator('address a[href="'+href+'"]').count(),1)
   for(const width of [320,390,1440]){
    await p.setViewportSize({width,height:850})
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,name+' à '+width+' px')
   }
  }
  const article=p.locator('main')
  assert.equal(await article.locator('article').count(),9)
  assert.match(await article.innerText(),/Achi Francis Yapi, développeur indépendant établi à Grand-Lahou/)
  assert.doesNotMatch(await article.innerText(),/SARL|Gérant/i)
  for(const href of ['mailto:'+brand.email,'tel:'+brand.phone])assert.equal(await article.locator('a[href="'+href+'"]').count(),2)
  if(process.env.NOTICE_PDF)await p.pdf({path:process.env.NOTICE_PDF,format:'A4',margin:{top:'15mm',right:'14mm',bottom:'15mm',left:'14mm'}})
  console.log('Identité de l’éditeur indépendant, quatre pages, neuf rubriques et contacts vérifiés à 320, 390 et 1440 px')
 }finally{await browser?.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
