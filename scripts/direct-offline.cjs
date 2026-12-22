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
    const api=async credentials=>{
      const client=await request.newContext()
      contexts.push(client)
      async function call(path,data,method=data?'POST':'GET',status){
        const res=await client.fetch(endpoint(path),{method,data})
        const result=await res.json()
        assert.ok(status?res.status()===status:res.ok(),path+' '+res.status()+' '+(result.error||''))
        if(path==='shared-report')assert.match(res.headers()['cache-control'],/no-store/)
        return result
      }
      if(credentials)await call('auth/login',credentials)
      return call
    }
    const admin=await api({login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})
    const manager=await api({login:'agence',password:'EssaiAgence!2026',code:'AGENCE-DEMO-2026'})
    const guest=await api()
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
    const issue=(access,source,contact,status=201)=>admin('client-links',{access,source,contact,hours:1},'POST',status)
    const read=({token,code},status=200)=>guest('shared-report',{token,code},'POST',status)
    const a=await term('2003')
    const link=await issue('Locataire',a.lease.id,a.tenant.id)
    const copy=await read(link)
    assert.equal(copy.lines[0][1],a.receipt.receipt)
    assert.doesNotMatch(JSON.stringify(copy),/Nom confidentiel|SECRET-|CNI-|0700002003|Adresse privée|phone|address|snapshot|verificationToken|idNumber/)
    assert.equal(JSON.stringify(copy).includes(a.receipt.verificationToken),false)
    console.log('EX468 OK')
    const keep=await issue('Locataire',a.lease.id,a.tenant.id)
    await admin('client-links/'+link.id,undefined,'DELETE')
    assert.ok(!JSON.stringify(await read(link,404)).includes(a.receipt.receipt))
    assert.deepEqual((await read(keep)).lines,copy.lines)
    console.log('EX469 OK')
    const b=await term('2004')
    const other=state.contacts.find(c=>c.role==='Propriétaire'&&c.id!==owner.id)
    await issue('Bailleur',a.lease.id,other.id,403)
    const owned=await read(await issue('Bailleur',a.lease.id,owner.id))
    assert.equal(owned.label,'Espace propriétaire')
    assert.equal(owned.lines[0][1],a.receipt.receipt)
    assert.ok(!JSON.stringify(owned).includes(b.receipt.receipt))
    console.log('EX470 OK')
    const project=await admin('developments',{name:'Programme recette',city:'Dabou',ownerId:27,area:4000})
    await admin('developments/'+project.id,{planVersion:'V1',regime:'Urbain',sourceRef:'PLAN-01',visa:'V10'},'PATCH')
    await admin('mandates',{ownerId:27,start:'2020-01-01',end:'2099-12-31',commission:7,landRight:'Réservation et vente'})
    const lot=await admin('lots',{developmentId:project.id,number:'007',price:950000,area:400,status:'Disponible',usageType:'Commercialisable'})
    await admin('lots/'+lot.id,{status:'Réservé',clientId:35},'PATCH')
    const purchase=async()=>new Map((await read(await issue('Acquéreur',lot.id,35))).lines)
    const before=await purchase()
    const row=await admin('caseFiles',{linkedId:lot.id,caseType:'saleAllocation',stage:'review',evidence:'Reçu fictif',details:{reference:'AL-471',buyer:35,payment:'N-1',received:lot.price,amount:lot.price}})
    await manager('caseFiles/'+row.id,{stage:'approved',expectedRevision:row.revision},'PATCH')
    const after=await purchase()
    assert.equal(Number(after.get('Imputations visées').replace(/\D/g,'')),lot.price)
    assert.notEqual(after.get('Imputations visées'),before.get('Imputations visées'))
    assert.equal(after.get('État commercial'),'Réservé')
    assert.equal(after.get('Formalités'),before.get('Formalités'))
    assert.match(after.get('Formalités'),/notaire/)
    console.log('EX471 OK')
    await issue('Locataire',b.lease.id,a.tenant.id,403)
    await issue('Locataire',a.lease.id,b.tenant.id,403)
    assert.deepEqual((await read(keep)).lines,copy.lines)
    const newer=await read(await issue('Locataire',b.lease.id,b.tenant.id))
    assert.equal(newer.lines[0][1],b.receipt.receipt)
    assert.ok(!JSON.stringify(newer).includes(a.receipt.receipt))
    console.log('EX472 OK')
    const {prepare}=await import('./fixtures-offline.mjs')
    const packet=await prepare({state,post:admin,manager,today},{id:'EX473',caseType:'documentPacket'})
    const approvedPacket=await admin('caseFiles',{...packet,caseType:'documentPacket',originEx:'EX473',stage:'review'})
    const visa=await manager('caseFiles/'+approvedPacket.id,{stage:'approved',expectedRevision:approvedPacket.revision},'PATCH')
    assert.equal(visa.metrics.Classement,'Visé')
    await packet.verify(visa)
    console.log('EX473 OK')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}})
    page.setDefaultTimeout(10000)
    const external=[],errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.route('**/*',route=>{
      const address=route.request().url()
      if(address.startsWith(url+'/'))return route.continue()
      external.push(address)
      return route.abort()
    })
    await page.goto(url)
    await demoLogin(page)
    await page.waitForSelector('.dash-qa-primary')
    // Lire le QR réellement généré au lieu de reconstruire la cible hors navigateur.
    await page.addScriptTag({path:require.resolve('jsqr')})
    const decoded=await page.evaluate(async payment=>{
      const svg=new DOMParser().parseFromString(receiptQr(payment),'text/html').querySelector('svg')
      const img=new Image()
      img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=768
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='white'
      ctx.fillRect(0,0,768,768)
      ctx.drawImage(img,0,0,768,768)
      return jsQR(ctx.getImageData(0,0,768,768).data,768,768)?.data
    },a.receipt)
    assert.ok(decoded===endpoint('verify-receipt/'+a.receipt.verificationToken),'Cible incorrecte du QR de reçu')
    const response=await fetch(decoded)
    assert.equal(response.status,200)
    assert.equal(await response.text(),'Référence '+a.receipt.receipt+' confirmée')
    console.log('EX474 OK')
    await page.evaluate(id=>openClientSharing(state.contacts.find(c=>c.id===id)),a.tenant.id)
    await page.click('#dialog summary')
    const locale='#dialog [name=locale]',topic='#dialog [name=topic]'
    await page.selectOption(locale,'fr')
    const standard=await page.inputValue('#dialog textarea')
    await page.selectOption(locale,'dyu')
    assert.match(await page.textContent('#dialog [data-fallback]'),/français/)
    assert.equal(await page.inputValue('#dialog textarea'),standard)
    assert.match(standard,/Bonjour/)
    console.log('EX475 OK')
    await page.context().grantPermissions(['clipboard-write','clipboard-read'],{origin:url})
    for(const language of ['fr','en','dyu']){
      await page.selectOption(locale,language)
      for(const subject of ['visit','file','report']){
        await page.selectOption(topic,subject)
        const preview=await page.inputValue('#dialog textarea')
        assert.match(preview,language==='en'?/Hello/:/Bonjour/)
        assert.doesNotMatch(preview,/Nom confidentiel|CNI-|\d|https?:/)
        await page.click('#dialog [data-copy]')
        await page.waitForFunction(async value=>await navigator.clipboard.readText()===value,preview)
      }
    }
    assert.deepEqual(errors,[])
    assert.deepEqual(external,[])
    console.log('EX476 OK')
  }finally{
    await browser?.close()
    for(const c of contexts)await c.dispose()
    server.kill()
  }
}
run().catch(err=>{console.error(err);process.exitCode=1})
