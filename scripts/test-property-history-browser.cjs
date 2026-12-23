// Fiche d’un bien · propriétaire, tous les locataires, loyers et reçus. Bail · tous les loyers.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {mkdirSync}=require('node:fs')
async function run(){
  const out=process.argv[2]
  if(out)mkdirSync(out,{recursive:true})
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  let browser
  try{
    http.listen(0,'127.0.0.1')
    await once(http,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[]
    for(const width of [1440,390]){
      const page=await (await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'})).newPage()
      page.setDefaultTimeout(12000)
      page.on('pageerror',e=>errors.push(e.message))
      await page.goto('http://127.0.0.1:'+http.address().port)
      await page.click('#demoRental')
      await page.waitForSelector('#side .navItem',{state:'attached'})
      const shot=name=>out&&page.screenshot({path:out+'/'+width+'-'+name+'.png',animations:'disabled'})
      // Un second bail, après le premier, sur un bien déjà encaissé.
      const want=await page.evaluate(async first=>{
        const lease=state.leases.find(l=>state.payments.some(p=>p.leaseId===l.id)&&!state.leases.some(x=>x.propertyId===l.propertyId&&x.id!==l.id))
        if(first){
          const last=state.leases.map(l=>l.end).sort().at(-1),start=String(+last.slice(0,4)+1)+'-01-01'
          const tenant=state.contacts.find(c=>c.role==='Locataire'&&c.id!==lease.tenantId)
          await api('leases',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({propertyId:lease.propertyId,tenantId:tenant.id,start,rent:150000,deposit:0,advance:0,dueDay:5})})
          Object.assign(state,await api('state'))
        }
        const l=first?lease:state.leases.find(l=>state.payments.some(p=>p.leaseId===l.id)&&state.leases.filter(x=>x.propertyId===l.propertyId).length>1)
        const all=state.leases.filter(x=>x.propertyId===l.propertyId),p=state.properties.find(p=>p.id===l.propertyId)
        return {id:p.id,lease:l.id,owner:state.contacts.find(c=>c.id===p.ownerId).name,
          tenants:all.map(x=>state.contacts.find(c=>c.id===x.tenantId).name).sort(),
          receipts:state.payments.filter(r=>all.some(x=>x.id===r.leaseId)).map(r=>r.receipt).sort(),
          months:rentMonths.months(l).length}
      },width===1440)
      assert.ok(want.tenants.length>1&&want.receipts.length)
      const check=async()=>{
        const root=page.locator('dialog[open] [data-property-history]')
        assert.ok((await root.locator('[data-owner]').innerText()).includes(want.owner))
        assert.deepEqual((await root.locator('[data-tenants] tbody tr td:first-child .ph-link').allInnerTexts()).sort(),want.tenants)
        assert.deepEqual((await root.locator('[data-receipts] tbody tr td:first-child .ph-link').allInnerTexts()).sort(),want.receipts)
        assert.ok(await page.evaluate(()=>{const d=document.querySelector('dialog[open]');return d.scrollWidth<=d.clientWidth+1}),'débordement '+width)
      }
      await page.evaluate(id=>openPropertyDossier(id),want.id)
      await check();await shot('dossier')
      await page.evaluate(id=>{closeModal();showRecord('properties',id)},want.id)
      await check()
      await page.locator('dialog[open] [data-receipts] .ph-link').first().click()
      await page.waitForFunction(r=>document.querySelector('dialog[open]').innerText.includes(r[0])||r.some(x=>document.querySelector('dialog[open]').innerText.includes(x)),want.receipts)
      // À partir du contrat : chaque mois du bail.
      await page.evaluate(id=>{closeModal();showRecord('properties',id)},want.id)
      await page.locator('dialog[open] [data-tenants] .ph-link',{hasText:'Bail n° '+want.lease}).click()
      await page.waitForSelector('dialog[open] [data-lease-rents] tr[data-month]')
      assert.equal(await page.locator('dialog[open] tr[data-month]').count(),want.months)
      await page.locator('dialog[open] [data-lease-rents]').scrollIntoViewIfNeeded()
      await shot('bail')
      const pay=page.locator('dialog[open] [data-lease-rents] .ph-link',{hasText:'Encaisser'})
      if(await pay.count()){await pay.first().click();await page.waitForSelector('dialog[open] [name=amount]')}
      // Une révision appliquée change le loyer actuel, le loyer d’origine reste indiqué.
      const revised=await page.evaluate(async first=>{
        const send=(path,method,data)=>api(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),from=today().slice(0,8)+'01',done=()=>state.rentRevisions.find(r=>r.revisionState==='Appliquée')
        closeModal()
        if(first){
          const l=state.leases.find(l=>l.start<from&&l.end>today()&&!state.payments.some(p=>p.leaseId===l.id&&p.month>=from.slice(0,7)))
          const r=await send('rentRevisions','POST',{leaseId:l.id,newRent:l.rent+7000,revisedFrom:from,revisionState:'Préparée',noticeDays:0,legalRef:'Clause de révision du bail'})
          await send('rentRevisions/'+r.id,'PUT',{revisionState:'Notifiée',noticeOn:from});await send('rentRevisions/'+r.id,'PUT',{revisionState:'Appliquée'})
          Object.assign(state,await api('state'))
        }
        const l=state.leases.find(l=>l.id===done().leaseId);showRecord('leases',l.id)
        return [money(l.rent+7000),money(l.rent)]
      },width===1440)
      const plain=t=>t.replace(/\s/g,' '),rent=plain(await page.locator('dialog[open] [data-rent-now]').innerText())
      for(const v of revised)assert.ok(rent.includes(plain(v)),rent)
      await page.locator('dialog[open] [data-rent-now]').scrollIntoViewIfNeeded();await shot('revision')
    }
    assert.deepEqual(errors,[])
    console.log('Historique du bien et loyers du bail vérifiés à 1440 et 390 px.')
  }finally{
    await browser?.close()
    http.close()
    app.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
