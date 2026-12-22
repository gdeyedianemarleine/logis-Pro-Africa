// Démonstration SQLite en mémoire. Seuls les contrats, propriétaires, biens
// et mandats sont préparés. Toutes les opérations du scénario passent par l’interface.
const assert=require('node:assert/strict')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {chromium}=require('playwright')

const date='2001-01-05',month=date.slice(0,7),name='Awa Koné Démonstration',desk='Guichet Riviera'
const units=[{id:101,name:'Jardin du Nord',rent:100000},{id:102,name:'Jardin du Sud',rent:200000}]
const number=s=>Number(s.replace(/[^0-9-]/g,''))
async function run(){
  const {seed}=await import('../seed.mjs')
  const {application}=await import('../server.mjs')
  const period={start:'2001-01-01',end:'2001-01-31'}
  // Données de référence dans ce processus uniquement, sur un mois sans mouvements.
  for(const u of units){
    seed.contacts.push({id:u.id,name,role:'Propriétaire',phone:'0700100'+u.id})
    seed.properties.push({...u,type:'Villa',ownerId:u.id,rooms:2,city:'Abidjan',address:'Cocody'})
    seed.leases.push({id:u.id,propertyId:u.id,tenantId:u.id-100,rent:u.rent,advance:0,deposit:0,dueDay:5,...period})
    seed.mandates.push({id:u.id,ownerId:u.id,scope:'owner_all',commission:10,...period})
  }
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>{
    res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))
  }))
  let browser,page
  const errors=[],writes=[]
  try{
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    page=await browser.newPage({viewport:{width:1440,height:980},serviceWorkers:'block',timezoneId:'Africa/Abidjan',locale:'fr-FR'})
    page.setDefaultTimeout(60000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('response',r=>{
      const path=new URL(r.url()).pathname
      if(path.startsWith('/api/')&&r.request().method()==='POST')writes.push([path,r.status()])
    })
    const statuses=kind=>writes.filter(([path])=>path==='/api/'+kind).map(([,status])=>status)
    const $=s=>page.locator(s)
    const go=async route=>{
      await $('#side [data-route="'+route+'"]').click()
      await $('#side [data-route="'+route+'"].selected').waitFor()
    }
    const dismiss=async()=>{await $('#dismiss').click();await $('#dialog').waitFor({state:'hidden'})}
    const submit=async (form,kind,expected=201,double=false)=>{
      const sent=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/'+kind)
      const btn=$(form+' button.primary')
      if(double)await btn.dblclick()
      else await btn.click()
      const response=await sent
      assert.equal(response.status(),expected,kind+' · HTTP '+response.status())
    }
    const readAmount=async selector=>number(await $(selector).innerText())
    await page.goto('http://127.0.0.1:'+server.address().port+'/#dashboard')
    await $('#demoButton').click()
    await go('cashbox')
    const open=async (label,status)=>{
      await page.getByRole('button',{name:'Ouvrir une caisse',exact:true}).click()
      await $('#openCashForm [name=desk]').fill(label)
      await $('#openCashForm [name=date]').fill(date)
      await $('#openCashForm [name=openingBalance]').fill('5000')
      await submit('#openCashForm','cashboxes',status)
    }
    const session=$('#content .lp-table tbody tr').filter({hasText:desk})
    await open(desk,201)
    await session.waitFor()
    assert.equal(number(await session.locator('td').nth(2).innerText()),5000)
    await open('  guichet   RIVIERA ',409)
    await $('#toasts .error').filter({hasText:/session existe/}).waitFor({state:'attached'})
    await dismiss()
    assert.equal(await session.count(),1)
    assert.deepEqual(statuses('cashboxes'),[201,409])
    console.log('EX401 OK ouverture à 5 000 FCFA et doublon de guichet refusé malgré la casse et les espaces')

    await go('dues')
    await $('#heading [onclick="chooseMonth()"]').click()
    await $('#monthForm input').fill(month)
    await $('#monthForm button').click()
    for(const u of units){
      const due=$('.lr-list tr').filter({hasText:u.name})
      await due.getByRole('button',{name:'Encaisser'}).click()
      assert.equal(await $('.lr-form [name=amount]').inputValue(),String(u.rent))
      assert.equal(await $('.lr-form [name=month]').inputValue(),month)
      await $('.lr-form [name=date]').fill(date)
      const methods=await $('.lr-form [name=method] option').allTextContents()
      assert.deepEqual(methods.sort(),['Chèque','Espèces','Virement'])
      await $('.lr-form [name=method]').selectOption(u===units[0]?'Espèces':'Virement')
      await $('.lr-form [name=reference]').fill('DEMO-'+u.id)
      await submit('.lr-form','payments',201,true)
      const paper=$('#dialog [data-receipt-paper]')
      await paper.waitFor()
      const text=await paper.innerText()
      assert.ok(text.includes(u.name)&&text.includes('DEMO-'+u.id))
      assert.match(text,/PAYÉ INTÉGRALEMENT/i)
      assert.doesNotMatch(text,/Duplicata/i)
      assert.equal(await readAmount('#dialog .lp-paper-amount-num'),u.rent)
      assert.doesNotMatch(text,/caution|avance|solde restant|loyer mensuel|versements antérieurs/i)
      u.receipt=(await paper.locator('.lp-paper-num').innerText()).match(/RL-2001-\d{6}/)?.[0]
      assert.ok(u.receipt)
      await $('#dialog [data-close]').click()
      await due.getByRole('button',{name:'Quittance'}).waitFor()
      assert.equal(await due.locator('[data-pay]').count(),0)
    }
    assert.notEqual(units[0].receipt,units[1].receipt)
    assert.deepEqual(statuses('payments'),[201,201])
    await go('payments')
    await $('.lr-toolbar [name=period]').fill(month)
    await $('.lr-toolbar [name=q]').fill(units[0].receipt)
    await $('.lr-v3-receipt-link').click()
    assert.match(await $('#dialog [data-receipt-paper] h2').innerText(),/Duplicata/i)
    assert.ok((await $('#dialog .lp-paper-num').innerText()).includes(units[0].receipt))
    await dismiss()
    assert.deepEqual(statuses('payments'),[201,201])
    console.log('EX415 OK double clic sur chacun des deux loyers, deux quittances automatiques distinctes, même numéro en duplicata')

    await go('cashbox')
    assert.equal(number(await session.locator('td').nth(3).innerText()),100000)
    assert.equal(number(await session.locator('td').nth(5).innerText()),105000)
    const fin='.fin-detail form'
    const openReceipt=async u=>{
      await $('.fin-controls input[type=search]').fill(u.receipt)
      await $('.fin-line').filter({hasText:u.name}).click()
      await $('.fin-detail').filter({hasText:u.receipt}).waitFor()
    }
    await go('finance')
    for(const u of units){
      await openReceipt(u)
      await $(fin+' [name=date]').fill(date)
      await $(fin+' [name=amount]').fill(String(u.rent))
      await $(fin+' [name=reference]').fill('POINTAGE-'+u.id)
      await $(fin+' [type=checkbox]').check()
      await submit(fin,'reconciliations')
      await $(fin+' [name=method]').waitFor()
      assert.equal(Number(await $(fin+' [name=amount]').inputValue()),u.rent*0.9)
      await dismiss()
    }
    const accounting=async()=>{
      await go('accounting')
      await $('#acc-body .acc-table').first().waitFor()
      assert.equal(await $('#acc-from').inputValue(),period.start)
      assert.equal(await $('#acc-to').inputValue(),period.end)
    }
    const tab=async name=>$('#content [data-tab="'+name+'"]').click()
    await accounting()
    await tab('balance')
    await $('#acc-body .acc-eq.ok').waitFor()
    const credit=async code=>number(await $('#acc-body .acc-table').first().locator('tbody tr').filter({hasText:code}).locator('td').nth(3).innerText())
    assert.equal(await credit('467100'),270000)
    assert.equal(await credit('706100'),30000)
    const products=$('#acc-body tfoot tr').filter({hasText:'Total Produits'})
    assert.equal(number(await products.locator('th').last().innerText()),30000)
    console.log('EX421 OK balance équilibrée, 270 000 FCFA dus aux mandants et 30 000 FCFA de produits sur 300 000 encaissés')
    const owners=async()=>{
      await tab('mandants')
      const rows=$('#acc-body table').first().locator('tbody tr').filter({hasText:name})
      await rows.first().waitFor()
      assert.equal(await rows.count(),2)
      return Promise.all((await rows.all()).map(async tr=>(await tr.locator('td.num').allInnerTexts()).map(number)))
    }
    assert.deepEqual(await owners(),[[200000,20000,0,0,180000,180000],[100000,10000,0,0,90000,90000]])
    await $('#heading .btn.primary').click()
    const expense='#acc-expense-form'
    await $(expense+' [name=date]').fill(date)
    await $(expense+' [name=amount]').fill('10000')
    await $(expense+' [name=imputer]').selectOption('Propriétaire')
    await $(expense+' [name=method]').selectOption('Virement')
    await $(expense+' [name=vendor]').fill('Artisan démo')
    await $(expense+' [name=reference]').fill('HE-422')
    await $(expense+' [name=propertyId]').selectOption(String(units[0].id))
    await submit(expense,'expenses')
    await $('#dialog').waitFor({state:'hidden'})
    assert.deepEqual(await owners(),[[200000,20000,0,0,180000,180000],[100000,10000,10000,0,80000,80000]])
    console.log('EX422 OK deux propriétaires homonymes, la dépense de 10 000 FCFA réduit un seul solde de 90 000 à 80 000')
    await go('finance')
    await openReceipt(units[0])
    await $(fin+' [name=date]').fill(date)
    await $(fin+' [name=reference]').fill('RV-432')
    await $(fin+' [type=checkbox]').check()
    const amount=$(fin+' [name=amount]')
    await amount.fill('90001')
    await $(fin+' button.primary').click()
    assert.ok(await $(fin+' [name=amount]:invalid').isVisible())
    assert.deepEqual(statuses('payouts'),[])
    await amount.fill('80001')
    await submit(fin,'payouts',409)
    await $(fin+' [role=alert]').filter({hasText:/Disponible mandant insuffisant/}).waitFor()
    await amount.fill('80000')
    await submit(fin,'payouts')
    await $('.fin-detail').filter({hasText:'RV-432'}).waitFor()
    await dismiss()
    assert.deepEqual(statuses('payouts'),[409,201])
    await accounting()
    assert.deepEqual(await owners(),[[200000,20000,0,0,180000,180000],[100000,10000,10000,80000,0,0]])
    assert.deepEqual(errors,[])
    console.log('EX432 OK 90 001 FCFA bloqués à la saisie, 80 001 refusés après dépense, 80 000 enregistrés et second compte intact')
  }catch(error){
    if(page)console.error('Écran',page.url(),(await page.locator('#dialog[open],#heading,#toasts').allInnerTexts()).join(' ').slice(0,750))
    throw error
  }finally{
    await browser?.close()
    server.close()
    app.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
