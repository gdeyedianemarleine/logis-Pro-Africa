// Données synthétiques et serveur en mémoire. Vérifie les deux parcours de saisie et la relecture HTTP.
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
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:360,height:812}})
    const errors=[]
    page.setDefaultTimeout(11000)
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(url+'/#contacts')
    await demoLogin(page)
    await page.waitForSelector('[data-action=match]')
    const click=selector=>page.click(selector)
    const face=key=>'[data-scan-face="'+key+'"]'
    const front='idFrontImage', back='idBackImage'
    const displayed=key=>page.getAttribute('#modalBody img[alt="'+(key===front?'Recto':'Verso')+'"]','src')
    const sample=async text=>page.evaluate(text=>{
      const c=document.createElement('canvas')
      c.width=760;c.height=480
      const ctx=c.getContext('2d')
      ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
      ctx.fillStyle='#004b35';ctx.font='bold 48px Arial';ctx.fillText(text,50,100)
      return c.toDataURL()
    },text)
    const attach=async(key,text)=>{
      const src=await sample(text)
      await click(face(key))
      await page.setInputFiles('#localScanFront',{name:'face.png',mimeType:'image/png',buffer:Buffer.from(src.split(',')[1],'base64')})
      await click('#runLocalScanBtn')
      await click('#scanApplyBtn')
      return displayed(key)
    }
    await page.evaluate(()=>openClientWizard({lastName:'TEST',firstName:'Awa',phone:'0100000001',idNumber:'TEST-101',idType:'CNI'}))
    const next=()=>click('#tenantWizardForm [type=submit]')
    await next();await next();await next()
    await page.fill('#tenantWizardForm [name=idExpiry]','2030-05-10')
    const a=await attach(front,'RECTO 101')
    const b=await attach(back,'VERSO 101')
    assert.notEqual(a,b)
    assert.equal(await displayed(front),a)
    await click(face(front))
    await click('#scanCancelBtn')
    assert.equal(await displayed(front),a)
    assert.equal(await displayed(back),b)
    assert.equal(await page.inputValue('[name=idExpiry]'),'2030-05-10')
    const c=await attach(back,'VERSO 101 CORRIGÉ')
    assert.notEqual(c,b)
    assert.equal(await displayed(front),a)
    await next();await next()
    const posted=page.waitForResponse(r=>r.url().endsWith('/api/contacts')&&r.request().method()==='POST')
    await next()
    const create=await posted
    assert.equal(create.status(),201)
    const {id}=await create.json()
    const read=()=>page.evaluate(id=>api('contacts/'+id),id)
    const verify=async(recto,verso)=>{
      const saved=await read()
      assert.equal(saved.idFrontImage,recto)
      assert.equal(saved.idBackImage,verso)
      assert.equal(saved.idNumber,'TEST-101')
      assert.equal(saved.idExpiry,'2030-05-10')
      assert.equal(saved.phone,'0100000001')
    }
    const edit=()=>page.evaluate(id=>editRecord('contacts',id),id)
    const save=async()=>{
      const pending=page.waitForResponse(r=>r.url().endsWith('/api/contacts/'+id)&&r.request().method()==='PUT')
      await click('.g-form [type=submit]')
      const res=await pending
      assert.equal(res.status(),200)
      await page.waitForSelector('dialog[open]',{state:'hidden'})
      return res.request().postDataJSON()
    }
    await page.waitForSelector('#wizBtnClose')
    await click('#wizBtnClose')
    await verify(a,c)
    await edit()
    await page.fill('[name=landmark]','Repère à conserver')
    const d=await attach(front,'NOUVEAU RECTO')
    assert.notEqual(a,d)
    assert.equal(await displayed(back),c)
    assert.equal(await page.inputValue('[name=landmark]'),'Repère à conserver')
    const body=await save()
    assert.equal(body.idFrontImage,d)
    assert.equal('idBackImage' in body,false)
    await verify(d,c)
    await page.reload()
    await page.waitForSelector('[data-action=match]')
    await edit()
    await click('[data-remove-image=idBackImage]')
    const patch=await save()
    assert.equal(patch.idBackImage,null)
    assert.equal('idFrontImage' in patch,false)
    await verify(d,undefined)
    await edit()
    const e=await attach(back,'SECOND VERSO')
    await save()
    await verify(d,e)
    // Un autre numéro lu avec une seule face ne doit jamais mélanger deux pièces.
    await edit()
    const foreign=await sample('RECTO AUTRE CARTE')
    const scan=async accept=>{
      page.once('dialog',dialog=>accept?dialog.accept():dialog.dismiss())
      await page.evaluate(src=>{
        const open=window.openIdScannerModal
        try{
          window.openIdScannerModal=({onExtracted})=>onExtracted({idNumber:'TEST-222',idType:'CNI'},src,'')
          document.querySelector('[data-action=id_card]').click()
        }finally{window.openIdScannerModal=open}
      },foreign)
    }
    await scan(false)
    assert.equal(await displayed(front),d)
    assert.equal(await displayed(back),e)
    assert.equal(await page.inputValue('[name=idNumber]'),'TEST-101')
    await scan(true)
    assert.equal(await displayed(front),foreign)
    assert.equal(await page.locator('img[alt=Verso]').count(),0)
    assert.equal(await page.inputValue('[name=idExpiry]'),'')
    await save()
    const changed=await read()
    assert.equal(changed.idNumber,'TEST-222')
    assert.equal(changed.idFrontImage,foreign)
    assert.equal(changed.idBackImage,undefined)
    assert.equal(changed.landmark,'Repère à conserver')
    // Un ancien scan trop volumineux est copié pour la fiche sans perte du verso.
    const size=await page.evaluate(async back=>{
      const c=document.createElement('canvas')
      c.width=1200;c.height=800
      const ctx=c.getContext('2d')
      const paper=ctx.createImageData(c.width,c.height)
      let n=75
      for(let i=0;i<paper.data.length;i+=4){
        n=(1664525*n+1013904223)>>>0
        const grey=245+(n%10)
        paper.data.set([grey,grey,grey,255],i)
      }
      ctx.putImageData(paper,0,0)
      ctx.font='bold 42px Arial'
      ctx.fillText('COPIE TEST 456',60,180)
      const source=c.toDataURL()
      await openClientWizard({lastName:'TEST',firstName:'Copie',phone:'0100000005',idFrontImage:source,idBackImage:back})
      return source.length
    },b)
    assert.ok(size>500000)
    await next();await next();await next()
    assert.ok((await displayed(front)).length<=500000)
    assert.equal(await displayed(back),b)
    assert.deepEqual(errors,[])
    console.log('Assistant et modification client · recto, verso, annulation, retrait, changement de pièce et relecture HTTP validés.')
  }finally{await browser?.close();server.kill()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
