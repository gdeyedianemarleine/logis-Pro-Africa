// Vérifications hors formulaire, application locale et base SQLite en mémoire.
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
const assert=require('node:assert/strict')

async function run(){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>{
    res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))
  }))
  let browser
  try{
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const root='http://127.0.0.1:'+server.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({viewport:{width:390,height:850},serviceWorkers:'block'})
    page.setDefaultTimeout(60000)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(root+'/#dashboard')
    await page.click('#demoButton')
    await page.waitForFunction(()=>typeof state!=='undefined'&&state?.agency?.length&&state?.leases?.length)
    await page.evaluate(()=>sessionStream?.close())
    const api=async(path,data,status=data?201:200,key,method=data?'POST':'GET')=>{
      const response=await page.request.fetch(root+'/api/'+path,{method,data,headers:key?{'Idempotency-Key':key}:{}})
      const body=await response.json()
      assert.equal(response.status(),status,path+' · '+body.error)
      return body
    }
    const state=()=>api('state?photos=0')
    const date='2001-01-01',end='2001-03-31',desk='Guichet démonstration'
    const period={start:date,end}
    const report=()=>api('accounting?from='+date+'&to='+end)
    const landlord=phone=>api('contacts',{name:'Awa Démo',phone,role:'Propriétaire'})
    const a=await landlord('0192314101'),b=await landlord('0192314102')
    assert.notEqual(a.id,b.id)
    async function rent(owner,rent,number){
      await api('mandates',{...period,ownerId:owner.id,commission:10})
      const unit=await api('properties',{name:'Jardin '+number,ownerId:owner.id,type:'Villa',rooms:2,city:'Abidjan',address:'Cocody',rent})
      const contract=await api('leases',{...period,tenantId:number,propertyId:unit.id,rent,advance:0,deposit:0,dueDay:5})
      return {leaseId:contract.id,propertyId:unit.id}
    }
    const first=await rent(a,100000,1),second=await rent(b,200000,2)
    const marker='PRIVE-TEST-400'
    await api('tickets',{propertyId:first.propertyId,title:'Fuite '+marker,technician:marker,notes:marker,
      category:'Plomberie',priority:'Urgente',status:'Ouvert',payer:'Propriétaire',date,estimatedCost:45000})
    await page.evaluate(async id=>{
      state=await api('state?photos=0')
      openMaintenanceBook(id)
    },first.propertyId)
    const article=await page.locator('#dialog article').innerText()
    assert.match(article,/Plomberie/)
    assert.match(article,/Urgente/)
    assert.ok(!article.includes(marker))
    assert.ok(!article.includes((await state()).contacts.find(c=>c.id===1).name))
    await page.evaluate(()=>closeModal())
    console.log('EX400 OK')

    const opening={date,desk,openingBalance:5000,status:'Ouverte'}
    // Deux caisses tentent simultanément l’ouverture du même guichet.
    const openings=await Promise.all([desk,desk.toUpperCase()].map(name=>
      page.request.post(root+'/api/cashboxes',{data:{...opening,desk:name}})))
    assert.deepEqual(openings.map(r=>r.status()).sort(),[201,409])
    const cash=await openings.find(r=>r.status()===201).json()
    const duplicate=await openings.find(r=>r.status()===409).json()
    assert.match(duplicate.error,/session/)
    assert.equal((await state()).cashboxes.filter(c=>c.desk.toUpperCase()===desk.toUpperCase()).length,1)
    opening.desk=cash.desk
    console.log('EX401 OK')

    const data={leaseId:first.leaseId,month:'2001-01',date,amount:100000,method:'Espèces',agent:'Direction'}
    const key='encaissement-415'
    const p=await api('payments',data,201,key)
    const copy=await api('payments',data,200,key)
    assert.equal(copy.id,p.id)
    assert.match(p.receipt,/^RL-2001-\d+$/)
    assert.equal(copy.receipt,p.receipt)
    assert.equal((await state()).payments.filter(r=>r.receipt===p.receipt).length,1)
    console.log('EX415 OK')

    const ledger=async()=>{
      const {payments,cashboxes,payouts,reconciliations}=await state()
      return {payments,cashboxes,payouts,reconciliations,books:(await report()).entries}
    }
    const before=await ledger()
    const printed=await page.evaluate(async id=>{
      state=await api('state?photos=0')
      showReceipt(id)
      let paper
      window.print=()=>{paper=document.querySelector('body > [data-receipt-paper]').innerText}
      document.querySelector('#dialog [data-print]').click()
      return paper
    },p.id)
    assert.match(printed,/Duplicata/i)
    assert.ok(printed.includes(p.receipt))
    assert.deepEqual(await ledger(),before)
    console.log('EX416 OK')

    const closed=await api('cashboxes/'+cash.id,{...opening,status:'Clôturée',countedBalance:100000},200,null,'PUT')
    assert.equal(closed.theoreticalBalance,105000)
    assert.equal(closed.variance,-5000)
    assert.equal((await state()).cashboxes.find(r=>r.id===cash.id).variance,-5000)
    await page.evaluate(async()=>{
      closeModal()
      state=await api('state?photos=0')
      go('cashbox')
    })
    const session=page.locator('#content .lp-table tbody tr').filter({hasText:cash.desk})
    const gap=session.locator('td').nth(7)
    await gap.waitFor()
    assert.match((await gap.innerText()).replace(/\s/g,''),/^[-−]5000FCFA$/)
    console.log('EX418 OK')

    const q=await api('payments',{...data,leaseId:second.leaseId,amount:200000,method:'Virement',reference:'BANQUE-2'},201,'encaissement-422')
    for(const payment of [p,q])await api('reconciliations',{paymentId:payment.id,date,amount:payment.amount,reference:'R-'+payment.receipt})
    const books=await report()
    assert.equal(books.kpis.totalCollected,300000)
    assert.equal(books.incomeStatement.totalRevenues,30000)
    assert.equal(books.entries.filter(e=>e.account==='467100').reduce((s,e)=>s+e.credit-e.debit,0),270000)
    assert.equal(books.trialBalance.totals.debit,books.trialBalance.totals.credit)
    console.log('EX421 OK')
    const balance=(r,owner)=>r.ownerBalances.find(x=>x.ownerId===owner.id)
    assert.equal(balance(books,a).ownerName,balance(books,b).ownerName)
    assert.equal(balance(books,a).confirmedBalance,90000)
    assert.equal(balance(books,b).confirmedBalance,180000)
    console.log('EX422 OK')

    const payout={paymentId:p.id,date,amount:90001,method:'Virement',reference:'RV-432'}
    const refusal=await api('payouts',payout,409)
    assert.match(refusal.error,/dépasse/)
    assert.equal(balance(await report(),a).confirmedBalance,90000)
    await api('payouts',{...payout,amount:90000})
    const after=await report()
    assert.equal(balance(after,a).confirmedBalance,0)
    assert.equal(balance(after,b).confirmedBalance,180000)
    assert.deepEqual(errors,[])
    console.log('EX432 OK')
  }finally{
    await browser?.close()
    server.close()
    app.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
