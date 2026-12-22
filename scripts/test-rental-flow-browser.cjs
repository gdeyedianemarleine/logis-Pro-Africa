// Parcours complet · nouvelle location, avance, mois multiples, biens libres, pièces, bilans.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {createServer}=require('node:http')
const shots=process.env.SHOTS
;(async()=>{
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>{
    res.statusCode=err.status||500
    res.end(JSON.stringify({error:err.message}))
  }))
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  const url='http://127.0.0.1:'+server.address().port+'/'
  const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})
  const errors=[]
  try{
    for(const [name,options] of [['bureau',{viewport:{width:1366,height:900}}],['mobile',{viewport:{width:390,height:844},hasTouch:true,isMobile:true}]]){
      const context=await browser.newContext({...options,serviceWorkers:'block'})
      const page=await context.newPage()
      page.on('pageerror',e=>errors.push(name+' '+e.message))
      const shot=async key=>{if(shots)await page.screenshot({path:shots+'/'+name+'-'+key+'.png'})}
      const fits=async key=>assert.equal(await page.evaluate(()=>{
        const box=document.querySelector('dialog[open]')||document.documentElement
        return box.scrollWidth<=box.clientWidth+1
      }),true,name+' déborde · '+key)
      await page.goto(url)
      await demoLogin(page)
      await page.waitForSelector('.dash-quick-bar')
      const suffix=name==='mobile'?'9':'8'
      const image=Buffer.from((await page.evaluate(()=>{
        const c=document.createElement('canvas');c.width=900;c.height=560
        const x=c.getContext('2d');x.fillStyle='#dfe9e4';x.fillRect(0,0,900,560);x.fillStyle='#123';x.font='60px sans-serif';x.fillText('SPECIMEN '+Math.random(),40,280)
        return c.toDataURL('image/png').split(',')[1]
      })),'base64')

      // 1. Nouveau propriétaire, nouveau bien, nouveau locataire, avance encaissée.
      await page.evaluate(()=>openRentalWizard())
      const form=page.locator('.loc-form')
      const w=key=>form.locator('[data-w="'+key+'"]')
      await form.locator('[type=submit]').click()
      assert.equal(await form.locator('.loc-error').isVisible(),true)
      await shot('location-1-vide')
      await w('ownerId').selectOption('new')
      await w('owner.name').fill('Bailleur Essai '+name)
      await w('owner.phone').fill('07010203'+suffix+'1')
      await w('property.name').fill('Villa Essai '+name)
      await w('property.type').selectOption('Villa')
      assert.equal(await w('property.name').inputValue(),'Villa Essai '+name)
      await w('property.city').fill('Cocody')
      await w('property.address').fill('Riviera 3')
      await w('property.rooms').fill('4')
      await w('property.rent').fill('150000')
      await shot('location-1'); await fits('bien')
      await form.locator('[type=submit]').click()
      await form.locator('[name=loc-tenant][value=new]').check()
      await w('tenant.lastName').fill('ESSAI')
      await w('tenant.firstName').fill('Locataire '+name)
      await w('tenant.phone').fill('07010203'+suffix+'2')
      const types=await w('tenant.idType').locator('option').allTextContents()
      for(const t of ['Passeport','Permis de conduire','Attestation d’identité','Carte d’identité CEDEAO','Carte consulaire'])assert.ok(types.includes(t),t)
      await w('tenant.idType').selectOption('Permis')
      await w('tenant.idNumber').fill('PC-0001')
      for(const face of ['idFrontImage','idBackImage']){
        const chooser=page.waitForEvent('filechooser')
        await form.locator('[data-face='+face+']').click()
        await (await chooser).setFiles({name:face+'.png',mimeType:'image/png',buffer:Buffer.concat([image,Buffer.from(face)])})
        if(face==='idFrontImage')await form.locator('[data-clear=idFrontImage]').waitFor()
      }
      // Deux faces identiques sont refusées. Le verso est ensuite retiré.
      await form.locator('[data-clear=idBackImage]').waitFor()
      await form.locator('[type=submit]').click()
      assert.match(await form.locator('.loc-error').innerText(),/identiques/)
      await shot('location-2'); await fits('locataire')
      await form.locator('[data-clear=idBackImage]').click()
      await form.locator('[type=submit]').click()
      assert.equal(await w('rent').inputValue(),'150000')
      assert.match(await form.locator('[data-terms]').innerText(),/300\s?000/)
      await shot('location-3'); await fits('bail')
      await form.locator('[type=submit]').click()
      await shot('location-4'); await fits('validation')
      await form.locator('[type=submit]').click()
      await page.waitForSelector('.loc-done')
      const created=await page.evaluate(label=>{
        const property=state.properties.find(p=>p.name==='Villa Essai '+label)
        const lease=state.leases.find(l=>l.propertyId===property.id)
        const tenant=state.contacts.find(c=>c.id===lease.tenantId)
        return {property,lease,tenant,payments:state.payments.filter(p=>p.leaseId===lease.id),first:rentMonths.months(lease).slice(0,3)}
      },name)
      assert.deepEqual(created.payments.map(p=>[p.month,p.amount]),created.first.slice(0,2).map(m=>[m,150000]))
      assert.equal(created.tenant.idType,'Permis')
      assert.match(created.tenant.idFrontImage,/^data:image/)
      await shot('location-5')
      await page.click('.loc-done [data-do=receipts]')
      assert.equal(await page.locator('[data-group-receipts] option').count(),2)
      assert.equal(await page.locator('[data-print-group]').isVisible(),true)

      // 2. Le bien loué n’est plus proposé, ni dans l’assistant ni dans le bail.
      await page.evaluate(()=>editRecord('leases'))
      const lease=page.locator('.g-form')
      const listed=()=>lease.locator('[name=propertyId] option').evaluateAll(o=>o.map(x=>Number(x.value)).filter(Boolean))
      const free=await page.evaluate(()=>rentMonths.freeProperties(state,{start:today(),end:rentMonths.yearEnd(today())}).map(p=>p.id).sort((a,b)=>a-b))
      assert.deepEqual((await listed()).sort((a,b)=>a-b),free)
      assert.equal(free.includes(created.property.id),false)
      await lease.locator('[name=ownerFilter]').selectOption(String(created.property.ownerId))
      assert.deepEqual(await listed(),[])
      await shot('bail'); await fits('bail classique')

      // 3. Tous les mois dus sont affichés, plusieurs sont encaissés d’un coup.
      const target=await page.evaluate(()=>{
        const found=state.leases.map(l=>[l.id,rentMonths.schedule(state,l,today()).filter(r=>r.balance)]).find(([,r])=>r.filter(x=>x.kind==='late').length>=1&&r.length>=3)
        return found&&{id:found[0],rows:found[1].map(r=>[r.month,r.balance])}
      })
      assert.ok(target,'Un bail en retard est nécessaire')
      await page.evaluate(id=>collect(id),target.id)
      const pay=page.locator('.lr-form')
      const shown=await pay.locator('[data-month]').evaluateAll(l=>l.map(i=>i.dataset.month))
      assert.deepEqual(shown,target.rows.slice(0,shown.length).map(r=>r[0]))
      for(const [i,m] of shown.entries())await pay.locator('[data-month="'+m+'"]').setChecked(i<3)
      const sum=target.rows.slice(0,3).reduce((n,r)=>n+r[1],0)
      assert.equal(await pay.locator('[name=amount]').inputValue(),String(sum))
      await shot('mois'); await fits('mois')
      await pay.locator('.primary').click()
      await page.waitForSelector('[data-group-receipts]')
      assert.deepEqual(await page.evaluate(({id,months})=>months.map(m=>rentMonths.schedule(state,state.leases.find(l=>l.id===id),today()).find(r=>r.month===m).balance),
        {id:target.id,months:shown.slice(0,3)}),[0,0,0])

      // 4. Suppression expliquée, puis modification directe depuis la liste.
      await page.evaluate(()=>go('properties'))
      const row=page.locator('tr[data-id="'+created.property.id+'"]')
      await row.waitFor()
      await page.waitForTimeout(500)
      await shot('biens'); await fits('biens')
      await row.locator('[data-action=delete]').click()
      assert.match(await page.locator('#modalBody').innerText(),/utilisé par 1 fiche/)
      await page.click('#modalBody [data-action=edit]')
      assert.equal(await page.inputValue('.g-form [name=name]'),'Villa Essai '+name)
      await page.evaluate(()=>closeModal())

      // 5. Bilans du mois et de l’année, agence et propriétaire.
      await page.evaluate(()=>go('bilans'))
      await page.waitForSelector('.bi-kpis')
      await page.waitForTimeout(500)
      await shot('bilan-mois'); await fits('bilan')
      const cash=()=>page.evaluate(()=>logisBilan.compute(state,{period:today().slice(0,7),today:today()}).total.cash)
      const before=await cash()
      assert.ok(before>=300000+sum)
      await page.evaluate(()=>{document.documentElement.dataset.theme='dark'})
      await page.click('.bi [data-kind=year]')
      assert.ok(await page.locator('.bi-pair .planned').last().evaluate(n=>n.offsetWidth>3&&n.offsetHeight>3),'Barres visibles')
      if(shots)await page.screenshot({path:shots+'/'+name+'-bilan-annee-sombre.png',fullPage:true})
      await page.evaluate(()=>{document.documentElement.dataset.theme='light'})
      await page.selectOption('.bi [data-scope]',String(created.property.ownerId))
      await fits('bilan annuel')
      assert.match(await page.locator('.bi-title').innerText(),/Bailleur Essai/)
      assert.equal(await page.locator('.bi-matrix tbody tr').count(),1)
      if(shots)await page.screenshot({path:shots+'/'+name+'-bilan-proprietaire.png',fullPage:true})
      if(name==='bureau'){
        const file=page.waitForEvent('download')
        await page.click('.bi [data-csv]')
        assert.match((await file).suggestedFilename(),/^bilan-\d{4}-proprietaire-\d+\.csv$/)
      }
      await page.evaluate(()=>go('dashboard'))
      await page.waitForSelector('.dash-quick-bar')
      await shot('accueil'); await fits('accueil')
      await context.close()
      console.log(name,'· parcours validé')
    }
    assert.deepEqual(errors,[])
  }finally{
    await browser.close()
    server.close()
    app.close()
  }
})().catch(err=>{console.error(err);process.exitCode=1})
