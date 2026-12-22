// Contrôle de l'interface avec données de démonstration en mémoire et API
// d'exécution simulée. Aucune opération sur une fiche ou un scanner réel.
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
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
    page.setDefaultTimeout(4500)
    const errors=[],calls=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(url+'/#caseFiles')
    await demoLogin(page)
    await page.waitForSelector('[data-list]')
    const snapshot=await page.evaluate(()=>{
      const cases=[
        ['unitMerge',{second:2,effective:today(),target:'A-B'}],
        ['leaseLandlordChange',{owner:2,effective:today()}],
        ['landTransfer',{signatories:11,deed:12,sale:13}],
        ['retentionReview',{action:'Purger un scan',targetScan:77,targetDigest:'a'.repeat(64),visa:'V',hold:'Non'}],
        ['retentionReview',{action:'Conserver'}]
      ]
      state.caseFiles=cases.map(([caseType,details],i)=>({
        id:i+1,caseType,details,revision:3,stage:'approved',approvedBy:'Visa',
        linkedId:state[caseTools.find(caseType).link][0].id
      }))
      state.caseFiles.push({...state.caseFiles[0],stage:'review',id:6})
      renderCaseFiles()
      return state
    })
    let conflict=false
    await page.route('**/api/case-executions/*',async route=>{
      const req=route.request(),id=Number(req.url().split('/').pop())
      calls.push({id,method:req.method(),body:req.postDataJSON()})
      if(conflict)return route.fulfill({status:409,json:{error:'Révision périmée'}})
      const execution={at:new Date().toISOString(),actor:'Direction',result:{id,digest:'z'.repeat(64),proof:'<b>visé</b>'}}
      snapshot.caseFiles[id-1].execution=execution
      snapshot.caseFiles[id-1].revision++
      await route.fulfill({json:{execution}})
    })
    await page.route('**/api/state?photos=0',route=>route.fulfill({json:snapshot}))
    const open=id=>page.click('.case-card[data-id="'+id+'"]')
    const action=page.locator('[data-execute]')
    for(const id of [5,6]){
      await open(id)
      assert.equal(await action.count(),0)
      await page.click('#dismiss')
    }
    await page.evaluate(()=>{sessionUser.restrictions=['exports']})
    await open(1)
    assert.equal(await action.count(),0)
    await page.click('#dismiss')
    await page.evaluate(()=>{sessionUser.restrictions=[]})
    for(const id of [1,2,4]){
      await open(id)
      if(id===4){
        assert.ok(await action.isDisabled())
        await page.fill('[data-confirmation]','77')
        assert.ok(await action.isDisabled())
        await page.fill('[data-confirmation]','4')
      }
      const before=calls.length
      page.once('dialog',d=>d.dismiss())
      await action.click()
      assert.equal(calls.length,before)
      page.once('dialog',d=>d.accept())
      await action.click()
      await page.waitForSelector('[data-executed]')
      assert.deepEqual(calls[before],{id,method:'POST',body:{expectedRevision:3,confirmation:String(id)}})
      assert.equal(await action.count(),0)
      assert.equal(await page.locator('[name=closure],.case-actions button[type=submit]').count(),0)
      assert.match(await page.textContent('#modalBody details'),/Exécution enregistrée/)
      assert.match(await page.innerText('[data-executed]'),/Direction[\s\S]*<b>visé<\/b>/)
      assert.ok(await page.evaluate(()=>el('dialog').scrollWidth<=el('dialog').clientWidth+1))
      await page.click('#dismiss')
    }
    conflict=true
    await open(3)
    page.once('dialog',d=>d.accept())
    await action.click()
    await page.getByText('Recharger l’application').waitFor()
    assert.ok(await action.isDisabled())
    await page.click('#dismiss')
    await page.selectOption('[data-status]','executed')
    assert.equal(await page.locator('.case-card').count(),3)
    assert.deepEqual(errors,[])
    console.log('Exécutions · droits, visa, annulation, confirmation de purge, actualisation, historique et conflit contrôlés.')
  }finally{server.kill();await browser?.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
