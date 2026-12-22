// Contrôles de partage sur localhost uniquement, sans envoi de message.
const assert=require('node:assert/strict')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {chromium,request}=require('playwright')

async function run(){
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  const contexts=[]
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(20000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    const endpoint=path=>url+'/api/'+path
    // Ces sessions servent uniquement à préparer les dossiers et leur évolution.
    const api=async credentials=>{
      const client=await request.newContext()
      contexts.push(client)
      async function call(path,data,method=data?'POST':'GET',status){
        const res=await client.fetch(endpoint(path),{method,data})
        const result=await res.json()
        assert.ok(status?res.status()===status:res.ok(),path+' '+res.status()+' '+(result.error||''))
        return result
      }
      if(credentials)await call('auth/login',credentials)
      return call
    }
    const admin=await api({login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})
    const manager=await api({login:'agence',password:'EssaiAgence!2026',code:'AGENCE-DEMO-2026'})
    const today=new Date().toISOString().slice(0,10)
    const state=await admin('state?photos=0')
    const owner=state.contacts.find(c=>c.role==='Propriétaire')
    const property=await admin('properties',{ownerId:owner.id,name:'Bien de recette',type:'Studio',rent:95000,rooms:1,city:'Abidjan',address:'Adresse privée'})
    const term=async year=>{
      const tenant=await admin('contacts',{role:'Locataire',name:'Nom confidentiel '+year,phone:'070000'+year,idNumber:'CNI-'+year})
      const lease=await admin('leases',{propertyId:property.id,tenantId:tenant.id,start:year+'-01-01',end:year+'-12-31',dueDay:4,deposit:0,advance:0,rent:95000})
      const receipt=await admin('payments',{leaseId:lease.id,month:year+'-01',amount:95000,date:today,reference:'SECRET-'+year,agent:'Recette',method:'Espèces'})
      return {tenant,lease,receipt}
    }
    const a=await term('2003')
    const project=await admin('developments',{name:'Programme recette',city:'Dabou',ownerId:27,area:4000})
    await admin('developments/'+project.id,{planVersion:'V1',regime:'Urbain',sourceRef:'PLAN-01',visa:'V10'},'PATCH')
    await admin('mandates',{ownerId:27,start:'2020-01-01',end:'2099-12-31',commission:7,landRight:'Réservation et vente'})
    const lot=await admin('lots',{developmentId:project.id,number:'007',price:950000,area:400,status:'Disponible',usageType:'Commercialisable'})
    await admin('lots/'+lot.id,{status:'Réservé',clientId:35},'PATCH')
    const buyer=state.contacts.find(c=>c.id===35)
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[]
    async function open(width){
      const p=await browser.newPage({serviceWorkers:'block',viewport:{width,height:890}})
      p.on('pageerror',error=>errors.push(error.message))
      p.setDefaultTimeout(22000)
      await p.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort())
      return p
    }
    const agency=await open(1280),guest=await open(320)
    await agency.goto(url)
    await demoLogin(agency)
    await agency.waitForSelector('.dash-qa-primary')
    await agency.goto(url+'/#contacts')
    const form=agency.locator('#dialog form')
    const select=form.locator('select[name=source]')
    const dismiss=()=>agency.click('#dismiss')
    async function contact(person,excluded){
      await agency.fill('.g-tools input[type=search]',person.name)
      await agency.click('tr[data-id="'+person.id+'"] td:first-child')
      await agency.click('#dialog [data-action=share]')
      await select.waitFor()
      if(excluded)assert.equal(await select.locator('option[value="'+excluded+'"]').count(),0)
    }
    async function share(person,access,id,excluded){
      await contact(person,excluded)
      const source=access+':'+id
      assert.equal(await select.locator('option[value="'+source+'"]').count(),1,'Relevé attendu sur la fiche')
      await select.selectOption(source)
      await form.locator('[name=hours]').selectOption('24')
      const saved=agency.waitForResponse(r=>r.url()===endpoint('client-links')&&r.request().method()==='POST')
      await form.getByRole('button',{name:'Créer un lien privé'}).click()
      assert.equal((await saved).status(),201)
      const preview=form.locator('[role=status]')
      const link=await preview.locator('input').inputValue()
      const code=await preview.locator('strong').innerText()
      assert.ok(link.startsWith(url+'/releve.html#')&&!link.includes(code))
      assert.ok(code.length>=4)
      return {link,code,preview:await preview.innerText()}
    }
    const reading=()=>guest.waitForResponse(r=>r.url()===endpoint('shared-report')&&r.request().method()==='POST')
    async function read({link,code},title){
      await guest.goto(link)
      await guest.waitForURL(url+'/releve.html')
      assert.equal(await guest.locator('section p').count(),0)
      await guest.fill('form input',code)
      const response=reading()
      await guest.click('form button')
      const received=await response
      assert.equal(received.status(),title?200:404)
      assert.match(received.headers()['cache-control'],/no-store/)
      assert.equal(await received.request().headerValue('cookie'),null)
      if(!title){
        await guest.getByText(/lien révoqué/).waitFor()
        assert.equal(await guest.locator('section p').count(),0)
        return
      }
      await guest.waitForSelector('section p')
      assert.equal(await guest.innerText('h1'),title)
      assert.ok(await guest.evaluate(()=>document.body.scrollWidth<=window.innerWidth+1))
      return {text:await guest.innerText('section'),payload:await received.text()}
    }
    const tenant='Espace locataire'
    const link=await share(a.tenant,'Locataire',a.lease.id)
    const report=await read(link,tenant)
    for(const content of [link.preview,report.text,report.payload]){
      assert.ok(content.includes(a.receipt.receipt))
      assert.doesNotMatch(content,/Nom confidentiel|SECRET-|CNI-|0700002003|Adresse privée|phone|address|snapshot|verificationToken|idNumber/)
      assert.ok(!content.includes(a.receipt.verificationToken))
    }
    assert.match(report.text,/95\s?000 FCFA/)
    console.log('EX468 OK Aperçu agence, relevé mobile et réponse publique expurgés des coordonnées, de la CNI et du jeton de vérification du reçu.')
    await guest.evaluate(()=>{window.print=()=>{window.printAttempted=true}})
    const revoked=agency.waitForResponse(r=>r.url().startsWith(endpoint('client-links/'))&&r.request().method()==='DELETE')
    await form.getByRole('button',{name:'Révoquer'}).click()
    assert.ok((await revoked).ok())
    await form.getByText('Accès révoqué.').waitFor()
    const checked=reading()
    await guest.getByRole('button',{name:'Imprimer / PDF'}).click()
    assert.equal((await checked).status(),404)
    await guest.getByText(/Accès interrompu/).waitFor()
    assert.equal(await guest.evaluate(()=>window.printAttempted),undefined)
    assert.ok(!(await guest.innerText('body')).includes(a.receipt.receipt))
    await read(link,null)
    console.log('EX469 OK Révocation depuis la fiche client, impression PDF interrompue et nouvel accès refusé avec le code initial.')
    await dismiss()
    const previous=await share(a.tenant,'Locataire',a.lease.id)
    await dismiss()
    const b=await term('2004')
    await agency.reload()
    const other=state.contacts.find(c=>c.role==='Propriétaire'&&c.id!==owner.id)
    await contact(other,'Bailleur:'+a.lease.id)
    await dismiss()
    const statement=await share(owner,'Bailleur',a.lease.id)
    assert.equal(await select.locator('option[value="Bailleur:'+b.lease.id+'"]').count(),1)
    const owned=await read(statement,'Espace propriétaire')
    assert.ok(owned.text.includes(a.receipt.receipt)&&!owned.text.includes(b.receipt.receipt))
    assert.ok(!owned.payload.includes(b.receipt.receipt))
    console.log('EX470 OK Bail absent du sélecteur d’un autre propriétaire et relevé du mandant limité au seul bail sélectionné parmi deux.')
    await dismiss()
    const initial=await share(buyer,'Acquéreur',lot.id)
    const buyerTitle='Espace acquéreur'
    async function purchase(link,paid){
      const {text}=await read(link,buyerTitle)
      const rows=new Map(await guest.locator('section p').evaluateAll(rows=>rows.map(row=>[row.querySelector('span').innerText,row.querySelector('strong').innerText])))
      assert.equal(rows.get('État commercial'),'Réservé')
      assert.match(rows.get('Formalités'),/notaire/)
      assert.equal(Number(rows.get('Imputations visées').replace(/\D/g,'')),paid)
      assert.equal(await guest.locator('progress').evaluate(p=>p.max),lot.price)
      assert.equal(await guest.locator('progress').evaluate(p=>p.value),paid)
      assert.ok(text.includes('Le relevé ne vaut pas titre de propriété.'))
      return rows.get('Formalités')
    }
    const formalities=await purchase(initial,0)
    await dismiss()
    const row=await admin('caseFiles',{linkedId:lot.id,caseType:'saleAllocation',stage:'review',evidence:'Reçu fictif',details:{reference:'AL-471',buyer:35,payment:'N-1',received:lot.price,amount:lot.price}})
    await manager('caseFiles/'+row.id,{stage:'approved',expectedRevision:row.revision},'PATCH')
    await agency.reload()
    const paid=await share(buyer,'Acquéreur',lot.id)
    assert.equal(await purchase(paid,lot.price),formalities)
    assert.equal(await purchase(initial,0),formalities)
    console.log('EX471 OK Jauge de l’acquéreur passée de 0 à 100 % sur un nouveau relevé, formalités notariales inchangées et ancien relevé figé.')
    await dismiss()
    await contact(a.tenant,'Locataire:'+b.lease.id)
    await dismiss()
    const current=await share(b.tenant,'Locataire',b.lease.id,'Locataire:'+a.lease.id)
    const oldCopy=await read(previous,tenant)
    const newCopy=await read(current,tenant)
    for(const [copy,visible,hidden] of [[oldCopy,a,b],[newCopy,b,a]]){
      assert.ok(copy.text.includes(visible.receipt.receipt))
      assert.ok(!copy.text.includes(hidden.receipt.receipt)&&!copy.payload.includes(hidden.receipt.receipt))
    }
    assert.deepEqual(errors,[])
    console.log('EX472 OK Deux locataires successifs du même studio, sélection exclusive de leur bail et aucune fuite croisée de reçus dans les deux espaces.')
  }finally{
    await browser?.close()
    await Promise.all(contexts.map(c=>c.dispose()))
    server.kill()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
