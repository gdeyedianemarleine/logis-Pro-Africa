const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {createServer}=require('node:http')
async function run(){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  const errors=[]
  let browser
  try{
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const base='http://127.0.0.1:'+server.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    async function newPage(){
      const p=await browser.newPage({viewport:{width:360,height:790},serviceWorkers:'block'})
      p.on('pageerror',err=>errors.push(err.message))
      p.setDefaultTimeout(45000)
      return p
    }
    const p=await newPage()
    await p.goto(base+'/#dashboard')
    await p.click('#demoButton')
    await p.waitForFunction(()=>state?.contacts?.length>0)
    const [owner,other,property,parcel]=await p.evaluate(()=>{
      sessionStream?.close()
      const r=state.properties[0]
      return [state.contacts.find(c=>c.id===r.ownerId),state.contacts.find(c=>c.id!==r.ownerId),r,state.lots[0]]
    })
    const checkWidth=async page=>assert.ok(await page.evaluate(()=>{
      const f=document.querySelector('.case-form')
      return f.scrollWidth<=f.clientWidth+2&&document.body.scrollWidth<=innerWidth+2
    }))
    async function pick(page,k,id,q=''){
      const panel=page.locator('.case-form [data-choose="'+k+'"]')
      if(!await panel.evaluate(el=>el.open))await panel.locator('summary').click()
      await panel.locator('input[type=search]').fill(q||'#'+id+' ·')
      await checkWidth(page)
      await panel.locator('[data-pick="'+id+'"]').click()
    }
    const open=async key=>p.evaluate(k=>{closeModal();newCaseFile(k)},key)
    await open('ownerShares')
    await pick(p,'linkedId',property.id)
    assert.ok((await p.innerText('[data-people-context]')).includes(owner.name))
    await p.click('[data-choose=owners] summary')
    for(const [who,amount,ref] of [[owner,60,'ACT-A'],[other,40,'ACT-B']]){
      await p.fill('[placeholder="Quote-part (%)"]',String(amount))
      await p.fill('[placeholder="Référence de la pièce"]',ref)
      await pick(p,'owners',who.id,who.name)
    }
    assert.equal(await p.inputValue('.case-form [name=owners]'),owner.id+':60:ACT-A ; '+other.id+':40:ACT-B')
    await p.selectOption('.case-form [name=right]','Indivision')
    await p.fill('.case-form [name=from]','2026-01-01')
    await p.fill('.case-form [name=expected]','2')
    await p.fill('.case-form [name=signed]','2')
    await p.fill('.case-form [name=evidence]','PV de recette')
    await p.locator('.case-form [data-preview]').getByText('100 %').waitFor()
    const response=p.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/caseFiles'))
    await p.click('.case-form [value=review]')
    const saved=await response
    assert.ok(saved.ok())
    assert.equal((await saved.json()).metrics['Répartition'],'100 %')
    await p.waitForSelector('.case-form',{state:'hidden'})
    await open('buyerSignatures')
    await pick(p,'linkedId',parcel.id)
    await pick(p,'buyer',other.id,other.name.toUpperCase())
    assert.equal(await p.inputValue('.case-form [name=buyer]'),String(other.id))
    assert.ok((await p.innerText('[data-resolved=buyer]')).includes(other.name))
    await checkWidth(p)
    const prospect=await post(p,'prospects',{name:'Prospect témoin',phone:'0100000071',stage:'Nouveau',source:'Recommandation'})
    await p.evaluate(async()=>{state=await api('state?photos=0')})
    await open('mandateReferral')
    await pick(p,'prospect',prospect.id,'prospect temoin')
    await pick(p,'agent',owner.id,owner.name)
    assert.equal(await p.inputValue('.case-form [name=prospect]'),String(prospect.id))
    assert.ok((await p.innerText('[data-resolved=prospect]')).includes(prospect.name))
    assert.ok((await p.innerText('[data-resolved=agent]')).includes(owner.name))
    for(const width of [360,1366]){
      await p.setViewportSize({width,height:850})
      const report=await p.evaluate(()=>{
        const issues=[]
        const defs=logisCases.filter(d=>d.module<=8&&state[d.link]&&d.id!=='clientVerification')
        for(const def of defs){
          closeModal()
          newCaseFile(def.id)
          const f=document.querySelector('.case-form')
          const id=f.elements.linkedId
          if(id.options.length>1){id.selectedIndex=1;id.dispatchEvent(new Event('input',{bubbles:true}))}
          if(!f.querySelector('[data-people-context]')||!def.fields.every(([k])=>f.querySelector('fieldset [name="'+k+'"]'))||f.scrollWidth>f.clientWidth+2)issues.push(def.id)
        }
        return {count:defs.length,issues}
      })
      assert.deepEqual(report.issues,[])
      console.log('Largeur',width,report.count,'formulaires vérifiés')
    }
    async function post(page,path,data){
      const r=await page.request.post(base+'/api/'+path,{data})
      assert.ok(r.ok(),path+' '+r.status())
      return r.json()
    }
    const login='test.foncier.people',password='TestPeople!2026'
    const {code}=await post(p,'admin/users',{login,password,role:'foncier',name:'Foncier de test',agencyId:1})
    const tech=await newPage()
    await post(tech,'auth/login',{login,password,code})
    await post(tech,'auth/change-password',{currentPassword:password,newPassword:'AgentPeople!2026'})
    await tech.goto(base)
    await tech.waitForFunction(()=>state?.lots?.length>0)
    assert.equal(await tech.evaluate(()=>!!state.caseFiles),false)
    await tech.evaluate(()=>prepareLandDraft(logisExCatalog.find(e=>e.id==='EX095')))
    assert.equal(await tech.locator('[data-choose=first]').count(),0)
    await tech.evaluate(()=>{closeModal();prepareLandDraft(logisExCatalog.find(e=>e.id==='EX083'))})
    await pick(tech,'linkedId',parcel.id)
    await pick(tech,'buyer',other.id)
    await tech.fill('.case-form [name=evidence]','Constat de terrain test')
    const ack=tech.waitForResponse(r=>r.url().endsWith('/api/land-drafts'))
    await tech.click('.case-form [value=draft]')
    const draft=await ack
    assert.equal(draft.status(),201)
    const ref=await draft.json()
    const stored=await (await p.request.get(base+'/api/caseFiles/'+ref.id)).json()
    assert.equal(stored.details.buyer,other.id)
    assert.equal(stored.linkedId,parcel.id)
    assert.equal(stored.stage,'draft')
    assert.deepEqual(errors,[])
    console.log('Indivision, acheteur et préparation foncière validés.')
  }finally{await browser?.close();server.close();app.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
