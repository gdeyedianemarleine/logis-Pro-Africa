// Démonstration en mémoire. Les comptes et pièces de test sont préparés par API.
// Les contrôles de visibilité, de consultation et de journal sont faits dans Chromium.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const assert=require('node:assert/strict')
const {createServer}=require('node:http')
const {once}=require('node:events')

async function main(){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>{
    if(!res.headersSent)res.writeHead(err.status||500,{'Content-Type':'application/json'})
    res.end(JSON.stringify({error:err.message}))
  }))
  let browser
  try{
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const baseURL='http://127.0.0.1:'+server.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[]
    const open=async(width=1366)=>{
      const p=await browser.newPage({baseURL,serviceWorkers:'block',viewport:{width,height:850},reducedMotion:'reduce'})
      p.setDefaultTimeout(45000)
      p.on('pageerror',e=>errors.push(e.message))
      return p
    }
    async function api(p,path,data,method=data?'POST':'GET',expected=200){
      const r=await p.request.fetch('/api/'+path,{method,data})
      const json=await r.json()
      assert.equal(r.status(),expected,path+' '+(json.error||r.status()))
      return json
    }
    const admin=await open()
    await admin.goto('/#contacts')
    await admin.click('#demoButton')
    await admin.locator('[data-action=csv]').waitFor()
    const actor=async(role,width,restrictions=[])=>{
      const login='ui.'+role,password='DossierFictif!2026'
      const {code}=await api(admin,'admin/users',{agencyId:1,name:'Recette '+role,role,login,password,restrictions})
      const p=await open(width)
      await api(p,'auth/login',{login,password,code})
      await api(p,'auth/change-password',{currentPassword:password,newPassword:'AutreFictif!2026'})
      assert.equal((await api(p,'auth/me')).user.role,role)
      await p.goto('/#contacts')
      await p.locator('.g-results tr[data-id]').first().waitFor()
      await p.waitForSelector('#obCodeInput')
      if(await p.locator('#obDemoSkipBtn').count())await p.click('#obDemoSkipBtn')
      else{
        const ws=(await api(admin,'admin/workstations')).workstations.find(w=>w.userLogin===login||w.login===login)
        assert.ok(ws)
        const activation=await api(admin,'admin/workstations/'+ws.id+'/generate-code',{})
        await p.fill('#obCodeInput',activation.activationCode)
        await p.click('.ob-code-row button')
      }
      await p.locator('#obCodeInput').waitFor({state:'hidden'})
      return p
    }
    const audit=async(action,kind)=>{
      const p=await open()
      // Session dédiée pour ne pas modifier les critères précédents du journal.
      await p.goto('/#audit')
      await p.click('#demoButton')
      await p.selectOption('.au-panel [name=action]',action)
      await p.selectOption('.au-panel [name=kind]',kind)
      return p.locator('.au-row')
    }
    const agent=await actor('agent',360,['exports'])
    assert.equal(await agent.locator('[data-action=csv]').count(),0)
    await agent.locator('.g-results tr[data-id]').first().click()
    await agent.locator('#modalBody').waitFor()
    assert.equal(await agent.locator('#modalBody [data-action=rgpd-export],#modalBody [data-action=share]').count(),0)
    const denied=await api(agent,'export-check',{},'POST',403)
    assert.match(denied.error,/Export interdit/)
    const refusal=(await audit('denied','contacts')).filter({hasText:'ui.agent'})
    await refusal.waitFor()
    assert.equal(await refusal.count(),1)
    assert.match(await refusal.innerText(),/Accès refusé/)
    assert.deepEqual(errors,[])
    console.log('EX010 OK — Clients sur mobile, export absent pour le commercial restreint et disponible pour la direction. Refus API 403 puis lecture de la trace nominative dans le journal filtré.')
    const financial={bankAccountNumber:'083100003921',bankIban:'CI000000110087'}
    await api(admin,'enterprise/config',{financial},'PUT')
    await admin.goto('/#enterprise-setup')
    await admin.locator('[data-jump-step="5"]').first().click()
    assert.equal(await admin.inputValue('[name=fin_bankAccount]'),financial.bankAccountNumber)
    assert.equal(await admin.inputValue('[name=fin_bankIban]'),financial.bankIban)
    const viewer=await actor('viewer',1366)
    for(const p of [agent,viewer]){
      await p.goto('/#enterprise-setup')
      await p.locator('#heading h1').filter({hasText:/Tableau de bord|Accueil/i}).waitFor()
      assert.equal(await p.locator('#ecLaunchWizardBtn,[name=fin_bankAccount],[name=fin_bankIban]').count(),0)
      const config=await api(p,'enterprise/config')
      const dom=await p.content()
      for(const [k,v] of Object.entries(financial)){
        assert.equal(config.financial[k],'••••'+v.slice(-4))
        assert.ok(!JSON.stringify(config).includes(v))
        assert.ok(!dom.includes(v))
      }
    }
    assert.deepEqual(errors,[])
    console.log('EX011 OK — Compte et IBAN vérifiés dans l’assistant de direction. Accès direct écarté pour lecteur et agent, aucun champ ni valeur intégrale dans la page. API limitée aux quatre derniers caractères.')
    await api(admin,'scanner/config',{enabled:true,keepOriginalImage:true},'PUT')
    const manager=await open(390)
    await manager.goto('/#scanner')
    await demoLogin(manager)
    const scans=manager.getByRole('button',{name:/Scans & Pièces reçues/})
    await scans.waitFor()
    const imageDataUrl='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    const label='Pièce synthétique EX019'
    const {scanId}=await api(manager,'scanner/extract',{category:'document',imageDataUrl,label})
    await scans.click()
    const row=manager.locator('#scannerCenterSlot tr').filter({hasText:label})
    const reads=async()=>(await api(admin,'audit')).rows.filter(r=>r.action==='read'&&r.kind==='scanner_scans'&&Number(r.id)===scanId)
    await row.waitFor()
    assert.equal((await reads()).length,0)
    await row.getByRole('button',{name:'Voir'}).click()
    const img=manager.locator('#modalBody img[alt=Recto]')
    await img.waitFor()
    assert.equal(await img.getAttribute('src'),imageDataUrl)
    await img.evaluate(el=>el.decode())
    const traces=await reads()
    assert.equal(traces.length,1)
    const [trace]=traces
    assert.equal(trace.actor,'agence')
    assert.deepEqual(Object.keys(trace).sort(),['action','actor','at','id','kind','seq'])
    const event=(await audit('read','scanner_scans')).filter({hasText:'Pièce numérisée n° '+scanId})
    await event.waitFor()
    assert.equal(await event.locator('.au-actor').innerText(),'agence')
    assert.match(await event.locator('.au-action').innerText(),/Consultation/i)
    assert.equal(await event.locator('.au-time small').textContent(),'#'+trace.seq)
    assert.ok(!((await event.innerHTML()).includes('base64')||(await event.innerText()).includes(label)))
    assert.deepEqual(errors,[])
    console.log('EX019 OK — Ouverture du recto depuis les scans reçus sur mobile. Une seule consultation du responsable dans le journal filtré, identifiant concordant, sans contenu extrait ni image.')
  }finally{
    await browser?.close()
    server.close()
    server.closeAllConnections()
    app.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
