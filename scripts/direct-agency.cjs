// Démonstration isolée. Seule l’application locale et sa base SQLite en mémoire sont utilisées.
const assert=require('node:assert/strict')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {chromium}=require('playwright')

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
    async function session(credentials){
      const context=await browser.newContext({baseURL,serviceWorkers:'block',viewport:{width:390,height:844}})
      const api=async(path,data,method=data?'POST':'GET',expected=200)=>{
        const response=await context.request.fetch('/api/'+path,{method,data})
        const body=await response.json()
        assert.equal(response.status(),expected,method+' '+path+' '+(body.error||response.status()))
        return body
      }
      await api('auth/login',credentials)
      return {api,context}
    }
    const {api:admin}=await session({login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})
    const {api:manager,context}=await session({login:'agence',password:'EssaiAgence!2026',code:'AGENCE-DEMO-2026'})
    const user=async(role,restrictions=[])=>{
      const name='Recette '+role,login='recette.'+role,password='DossierFictif!2026'
      const {code}=await admin('admin/users',{login,name,role,agencyId:1,restrictions,password})
      return (await session({login,password,code})).api
    }
    const agent=await user('agent',['exports'])
    assert.equal((await agent('auth/me')).user.role,'agent')
    await agent('export-check',{},'POST',403)
    const attempts=(await admin('audit')).rows.filter(r=>r.actor==='recette.agent'&&r.kind==='contacts')
    assert.deepEqual(attempts.map(r=>r.action),['denied'])
    console.log('EX010 OK')

    const viewer=await user('viewer')
    const financial={bankAccountNumber:'083100003921',bankIban:'CI000000110087'}
    await admin('enterprise/config',{financial},'PUT')
    assert.equal((await admin('enterprise/config')).financial.bankIban,financial.bankIban)
    for(const api of [agent,viewer]){
      const config=await api('enterprise/config')
      for(const [key,val] of Object.entries(financial)){
        assert.equal(config.financial[key],'••••'+val.slice(-4))
        assert.ok(!JSON.stringify(config).includes(val))
      }
    }
    console.log('EX011 OK')

    await admin('scanner/config',{enabled:true,keepOriginalImage:true},'PUT')
    const imageDataUrl='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    const {scanId}=await manager('scanner/extract',{category:'document',imageDataUrl,label:'Pièce synthétique EX019'})
    const reads=async()=>(await admin('audit')).rows.filter(r=>r.action==='read'&&r.kind==='scanner_scans'&&Number(r.id)===scanId)
    assert.equal((await reads()).length,0)
    assert.equal((await manager('scanner/scans/'+scanId)).image,imageDataUrl)
    const trace=await reads()
    assert.equal(trace.length,1)
    assert.equal(trace[0].actor,'agence')
    assert.deepEqual(Object.keys(trace[0]).sort(),['action','actor','at','id','kind','seq'])
    assert.ok(trace[0].at)
    console.log('EX019 OK')

    const post=(path,data)=>manager(path,data,'POST',201)
    const state=()=>manager('state?photos=0')
    const initial=await state()
    const rental=initial.leases[0]
    const buyer=initial.properties.find(p=>p.id===rental.propertyId).ownerId
    const ownerId=initial.properties.find(p=>p.ownerId&&p.ownerId!==buyer).ownerId
    const project=await post('developments',{name:'Recette cumul des rôles',ownerId,city:'Dabou',area:800})
    await post('mandates',{ownerId,start:'2020-01-01',end:'2099-12-31',commission:5,landRight:'Réservation et vente'})
    await manager('developments/'+project.id,{planVersion:'V1',regime:'Urbain',sourceRef:'TF-021',visa:'VISA-021'},'PATCH')
    await post('lots',{developmentId:project.id,area:450,number:'021',status:'Vendu',price:15000000,
      usageType:'Commercialisable',clientId:buyer,reference:'VENTE-021'})
    const name='Homonyme Fictif',role='Prospect'
    const first=await post('contacts',{name,role,birthName:'Née Testalias',birthDate:'1980-11-01',phone:'0100000022',idNumber:'IDENTITE3201'})
    const second=await post('contacts',{name,role,birthDate:'1981-02-01',phone:'0100000033'})
    const payment=initial.payments.find(p=>p.receipt&&p.snapshot?.tenant?.id)
    const lease=initial.leases.find(l=>l.id===payment.leaseId)
    const day=offset=>new Date(Date.parse(payment.date)+offset*86400000).toISOString().slice(0,10)
    for(const offset of [1,-1])await post('visits',{propertyId:lease.propertyId,clientId:lease.tenantId,
      date:day(offset),time:'10:38',duration:30,type:'Visite commerciale',status:'Effectuée',agent:'Recette 038'})
    const page=await context.newPage()
    page.setDefaultTimeout(15000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('/#contacts')
    await page.click('[data-action=match]')
    const rows=page.locator('.cm-row')
    const search=async(value,count=1)=>{
      await page.fill('.cm-tools input',value)
      assert.equal(await rows.count(),count)
    }
    await search('#'+buyer)
    const roles=await rows.locator('.cm-info > span').first().textContent()
    assert.match(roles,/Bailleur/)
    assert.match(roles,/Acheteur/)
    assert.equal((await state()).contacts.filter(c=>c.id===buyer).length,1)
    console.log('EX021 OK')

    await search('testalias')
    assert.equal(await rows.locator('[data-pick]').getAttribute('data-pick'),String(first.id))
    console.log('EX022 OK')

    assert.match(await rows.innerText(),/••••01/)
    assert.ok(!(await rows.textContent()).includes(first.idNumber))
    console.log('EX031 OK')

    await search(name,2)
    assert.equal(await page.locator('.cm-flag').filter({hasText:'Homonyme'}).count(),2)
    const denial=await manager('caseFiles',{caseType:'identityUnion',linkedId:first.id,stage:'review',evidence:'ESSAI-032',
      details:{secondary:second.id,proof:'Contrôle fictif',consent:'Oui'}},'POST',422)
    assert.match(denial.error,/Identités contradictoires/)
    assert.ok(!(await state()).caseFiles.some(c=>c.caseType==='identityUnion'&&c.linkedId===first.id))
    console.log('EX032 OK')

    for(const c of [first,second])await page.click('[data-pick="'+c.id+'"]')
    const birth=page.locator('.cm-pair.diff').filter({hasText:'Naissance'})
    assert.deepEqual((await birth.locator('span').allTextContents()).sort(),[first.birthDate,second.birthDate])
    const [left,right]=await birth.locator('span').evaluateAll(items=>items.map(x=>x.getBoundingClientRect().toJSON()))
    assert.equal(left.y,right.y)
    assert.ok(left.right<=right.x)
    assert.ok(!(await page.locator('.cm-compare').textContent()).includes('IDENTITE32'))
    console.log('EX033 OK')

    await search(payment.receipt)
    await rows.locator('summary').filter({hasText:'Chronologie'}).click()
    const events=await rows.locator('ol li').allInnerTexts()
    const index=events.findIndex(text=>text.includes(payment.receipt))
    const visit=offset=>events.findIndex(text=>text.includes(day(offset)+' 10:38')&&text.includes('Visite commerciale'))
    assert.ok(visit(-1)>=0&&visit(-1)<index&&index<visit(1))
    assert.deepEqual(errors,[])
    console.log('EX038 OK')
  }finally{
    await browser?.close()
    server.close()
    server.closeAllConnections()
    app.close()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
