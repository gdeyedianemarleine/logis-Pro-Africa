// Portails locatifs, liens de paiement, vote et équipes · parcours réels à deux largeurs. Le prestataire de paiement est imité, aucun appel réseau.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const only=process.env.PART||''

async function run(width){
  const real=globalThis.fetch,bank=new Map()
  globalThis.fetch=async(url,o={})=>{
    const u=String(url);if(!u.startsWith('https://api.paystack.co/'))return real(url,o)
    if(u.endsWith('/initialize')){const b=JSON.parse(o.body);bank.set(b.reference,b);return new Response(JSON.stringify({status:true,data:{authorization_url:'https://checkout.paystack.com/essai',reference:b.reference}}))}
    const t=bank.get(u.split('/').at(-1));return new Response(JSON.stringify({status:true,data:{id:101+[...bank.keys()].indexOf(t.reference),domain:'test',status:t.done?'success':'abandoned',reference:t.reference,amount:t.amount,currency:'XOF',paid_at:new Date().toISOString()}}))
  }
  const {application}=await import('../server.mjs')
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening');const base='http://127.0.0.1:'+http.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1']})
    const errors=[],open=async()=>{const c=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR'}),p=await c.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load|mises à jour/.test(m.text()))errors.push(m.text())});return p}
    const look=async(p,name)=>{
      await p.waitForTimeout(150);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      const small=await p.evaluate(()=>[...document.querySelectorAll('main button,main a.link,main select,#content button.btn')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<43).map(b=>b.textContent.trim().slice(0,30)));if(p.url().includes('.html'))assert.deepEqual(small,[],name)
      if(process.env.SHOTS)await p.screenshot({animations:'disabled',path:process.env.SHOTS+'/p'+width+'-'+name+'.png',fullPage:true})
    }
    const box='dialog[open] ',ctx={browser,base,open,look,box,bank,width,errors}
    for(const [name,part] of Object.entries(require('./portails-parts.cjs')))if(!only||only===name)await part(ctx)
    assert.deepEqual(errors,[])
  }finally{globalThis.fetch=real;await browser?.close();http.closeAllConnections();http.close();app.close()}
}
;(async()=>{for(const w of process.env.WIDTH?[+process.env.WIDTH]:[1366,390])await run(w);console.log('Portails : parcours vérifiés à 1366 et 390 px')})().catch(e=>{console.error(e);process.exit(1)})
