// Avec Playwright installé et Chromium disponible : node scripts/test-documents-browser.cjs
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')

async function main(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},
    stdio:['ignore','pipe','inherit']
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const page=await browser.newPage({viewport:{width:390,height:844}})
    page.setDefaultTimeout(10000)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(url)
    await demoLogin(page)
    await page.waitForSelector('.dash-qa-primary')
    await page.evaluate(()=>window.openDocumentCustomizerModal('lease'))
    const form=page.locator('#docCustomForm')
    const fill=(key,value)=>form.locator('[name="'+key+'"]').fill(value)
    await fill('leaseTitle','Contrat de bail <AGENCE>')
    await fill('leaseClauses','Une clause spéciale')
    await form.locator('[name=kind]').selectOption('deposit')
    await fill('depositTitle','Dépôt test')
    await form.locator('[name=kind]').selectOption('receipt')
    await fill('receiptTitle','Paiement reçu en agence')
    await fill('receiptHeader','Bonjour !')
    await form.locator('[name=showQrCode]').uncheck()
    await form.locator('[data-image=logoDataUrl]').setInputFiles(require('node:path').resolve(__dirname,'../public/icon192.png'))
    await form.locator('#docPreview img').waitFor()
    await form.locator('[type=submit]').click()
    await form.waitFor({state:'hidden'})
    await page.reload()
    await page.waitForSelector('.dash-qa-primary')
    await page.evaluate(()=>window.printContract('leases',state.leases[0].id))
    const text=await page.locator('.contract-page').innerText()
    assert.match(text,/Contrat de bail <AGENCE>/i)
    assert.match(text,/Une clause spéciale/)
    assert.match(text,/Avance sur loyers/)
    assert.doesNotMatch(text,/VÉRIF :/)
    await page.evaluate(()=>{closeModal();const p=state.payments.find(p=>p.snapshot.balance===0);window.showReceipt(p.id)})
    assert.equal(await page.locator('[data-receipt-paper] img[alt=Logo]').count(),1)
    const ledger=()=>page.evaluate(async()=>{const {payments,cashboxes}=await api('state?photos=0');return {payments,cashboxes}})
    const before=await ledger()
    const receipt=await page.locator('[data-receipt-paper]').innerText()
    assert.match(receipt,/Paiement reçu en agence/i)
    assert.match(receipt,/Bonjour !/)
    assert.match(receipt,/Duplicata/i)
    await page.evaluate(()=>{const p=state.payments.find(p=>p.snapshot.balance===0);window.showReceipt(p.id,p)})
    assert.doesNotMatch(await page.locator('[data-receipt-paper]').innerText(),/Duplicata/i)
    assert.doesNotMatch(receipt,/Code de vérification documentaire/)
    await page.evaluate(async()=>{closeModal();const l=state.leases[0];await save('leases',{...l,advance:l.rent},l.id);openDeposit(l.id)})
    await page.locator('[data-go=deposit]').click()
    const batch=await page.evaluate(()=>{let result;window.print=()=>{result=document.querySelector('.adv-batch-print').innerText};window.printBatchReceipts(month);return result})
    assert.doesNotMatch(batch,/caution|avance|loyer mensuel|versements antérieurs|solde restant|total versé/i)
    assert.match(batch,/Montant reçu/i)
    assert.match(batch,/Duplicata/i)
    assert.match(batch,/Paiement reçu en agence/i)
    assert.deepEqual(await ledger(),before,'EX416 · Réimprimer ne modifie pas le journal de caisse')
    const deposit=await page.locator('[data-deposit-paper]').innerText()
    assert.match(deposit,/Dépôt test/)
    assert.match(deposit,/Avance sur loyers prévue au bail/)
    assert.match(deposit,/DEMO-/)
    for(const [rent,deposit,advance,expected] of [
      [0,0,0,/incomplet/],[90000,null,0,/incomplet/],[90000,0,-1,/incomplet/],
      [90000,180000,180000,/vérifiés séparément/],[90000,180001,0,/dépassé/],[90000,0,180001,/dépassé/]
    ]){
      await page.evaluate(values=>{
        closeModal()
        const row=state.leases.find(l=>state.properties.some(p=>p.id===l.propertyId&&p.type!=='Commerce'))
        const original={...row}
        try{Object.assign(row,values);window.printContract('leases',row.id)}
        finally{Object.assign(row,original)}
      },{rent,deposit,advance})
      const body=await page.locator('.contract-page').innerText()
      assert.match(body,expected)
      assert.doesNotMatch(body,/Conforme Loi|Contrôle légal automatique/i)
    }
    console.log('Édition, persistance, impression du bail, reçu de loyer et caution avec avance validés.')
    assert.deepEqual(errors,[])
  } finally {
    await browser?.close()
    server.kill()
  }
}
main().catch(err=>{console.error(err); process.exitCode=1})
