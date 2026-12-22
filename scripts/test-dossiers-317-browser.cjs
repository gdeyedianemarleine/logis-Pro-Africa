// Parcours agence et second signataire sur données fictives exclusivement en mémoire.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')

async function main(){
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(20000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[]
    async function login(admin){
      const p=await browser.newPage({reducedMotion:'reduce',viewport:{width:admin?1240:320,height:880},serviceWorkers:'block'})
      p.setDefaultTimeout(11000)
      p.on('pageerror',e=>errors.push(e.message))
      await p.goto(url+'/#'+(admin?'caseFiles':'contacts'))
      await (admin?p.click('#demoButton'):demoLogin(p))
      await p.waitForSelector(admin?'[data-list]':'.g-grid')
      return p
    }
    const board=await login(true)
    const send=async(method,path,data)=>{
      const res=await board.request.fetch(url+'/api/'+path,{method,data})
      assert.ok(res.ok(),path+' '+res.status())
      return res.json()
    }
    const imageDataUrl='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    await send('PUT','scanner/config',{enabled:true,keepOriginalImage:true})
    const {scanId}=await send('POST','scanner/extract',{category:'document',imageDataUrl})
    const {id}=await send('POST','contacts',{role:'Locataire',name:'Essai dossiers 317',phone:'0701010111',
      idType:'Passeport',idNumber:'TEST-317',idFrontImage:imageDataUrl})
    const agency=await login(false)
    const open=async filter=>{
      await agency.reload({waitUntil:'domcontentloaded'})
      await agency.click('[data-doc-filter='+filter+']')
      await agency.fill('.g-tools input','Essai dossiers 317')
      await agency.click('tr[data-id="'+id+'"] [data-doc-status]')
    }
    const submit=async()=>{
      await agency.fill('.case-form [name=evidence]','Essai 317')
      const response=agency.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/caseFiles'))
      await agency.click('.case-form button[value=review]')
      const res=await response
      assert.equal(res.status(),201,await res.text())
      await agency.waitForSelector('#dialog',{state:'hidden'})
      const file=await res.json()
      await agency.goto(url+'/#caseFiles')
      const card='.case-card[data-id="'+file.id+'"]'
      await agency.click(card)
      assert.ok(await agency.isDisabled('.case-form button[value=approved]'))
      assert.match(await agency.innerText('.case-form'),/Un autre responsable/)
      await agency.click('#dismiss')
      await agency.goto(url+'/#contacts')
      await board.reload({waitUntil:'domcontentloaded'})
      await board.click(card)
      const answer=board.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith('/api/caseFiles/'+file.id))
      await board.click('.case-form button[value=approved]')
      const result=await answer
      assert.ok(result.ok(),await result.text())
      await board.waitForSelector('#dialog',{state:'hidden'})
    }
    await open('packet')
    await agency.click('[data-action=packet]')
    await agency.fill('.case-form [name=reference]','Dossier 317')
    await agency.fill('.case-form [name=signed]','2025-01-01')
    await agency.fill('.case-form input[data-id]',String(scanId))
    await agency.click('.case-form [data-add]')
    await agency.waitForSelector('.case-form [data-pages] button')
    await agency.selectOption('.case-form [name=order]','Validé')
    await submit()
    await open('review')
    await agency.click('[data-action=verifyClient]')
    await agency.selectOption('.case-form [name=packet]',{index:1})
    await agency.selectOption('.case-form [name=category]','Justificatif de domicile')
    for(const k of ['original','consistent'])await agency.selectOption('.case-form [name='+k+']','Oui')
    await submit()
    await open('valid')
    assert.match(await agency.innerText('.client-docs'),/Dossier validé/)
    await send('PATCH','contacts/'+id,{idNumber:'TEST-317-B'})
    await open('review')
    assert.match(await agency.innerText('.client-docs'),/À contrôler/)
    assert.deepEqual(errors,[])
    console.log('Validation réelle à deux comptes · deux visas, filtres et changement d’identité à 320 px.')
  }finally{await browser?.close();server.kill()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
