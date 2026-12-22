const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {resolve}=require('node:path')

async function main(){
  const server=spawn(process.execPath,['server.mjs'],{cwd:resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}})
    page.setDefaultTimeout(8000)
    const errors=[],writes=[]
    page.on('pageerror',e=>errors.push(e.name))
    page.on('request',r=>{
      const path=new URL(r.url()).pathname
      if(path.startsWith('/api/admin/')&&r.method()!=='GET')writes.push(path)
    })
    const open=()=>page.click('[data-adm=pilot]')
    const next=()=>page.click('#modalBody [type=submit]')
    const cancel=()=>page.click('#modalBody [data-adm=cancel]')
    const start=async()=>{
      await open()
      await page.fill('[name=confirmPilot]','PILOTE')
      await next()
    }
    const overview=()=>page.evaluate(()=>api('admin/overview'))
    await page.goto(url+'/#agencies')
    await page.click('#demoButton')
    await open()
    await cancel()
    assert.deepEqual(writes,[])
    await start()
    const logins=['pilote312','pilote312.agent','pilote312.caisse','pilote312.foncier','pilote312.lecture']
    async function verifyStep(index){
      await page.waitForSelector('[data-pilot-code]')
      assert.ok((await page.textContent('[data-pilot-stage]')).includes('· '+logins[index]+' ·'))
      assert.ok(await page.evaluate(()=>{
        const pw=document.querySelector('[data-pilot-password]').value
        const code=document.querySelector('[data-pilot-code]').value
        const store=JSON.stringify([localStorage,sessionStorage])
        return pw.length>=24&&code.length>0&&!store.includes(code)&&!store.includes(pw)
      }))
      assert.equal(await page.locator('[data-pilot-password]').count(),1)
    }
    await verifyStep(0)
    await next()
    assert.equal(writes.length,2,'confirmation requise avant de masquer les accès')
    await cancel()
    await page.waitForSelector('[data-pilot-code]',{state:'detached'})
    const first=(await overview()).users.find(u=>u.login==='pilote312')
    await page.reload()
    await start()
    for(let i=1;i<5;i++){
      await verifyStep(i)
      await page.check('[data-pilot-saved]')
      await next()
    }
    await page.waitForSelector('[data-pilot-stage]:has-text("5 comptes actifs vérifiés")')
    assert.equal(await page.locator('[data-pilot-code]').count(),0)
    const {users,agencies}=await overview()
    const selected=agencies.filter(a=>a.name==='PILOTE 312 · ESSAI FICTIF')
    assert.equal(selected.length,1)
    const group=users.filter(u=>u.agencyId===selected[0].id)
    assert.deepEqual(group[0],first)
    assert.deepEqual(group.map(u=>u.login),logins)
    assert.deepEqual(group.map(u=>u.role),['manager','agent','caisse','foncier','viewer'])
    assert.ok(group.every(u=>u.active&&u.mustChangePassword))
    const base=['backup','delete','exports']
    assert.deepEqual(group.map(u=>u.restrictions.sort()),[[],[...base,'payments','cashboxes','deposits','expenses','lots'].sort(),
      [...base,'scanner','expenses'].sort(),[...base,'scanner'],[...base,'readOnly','scanner']])
    await cancel()
    await page.reload()
    await open()
    await next()
    await page.waitForSelector('[data-pilot-stage]:has-text("5 comptes actifs vérifiés")')
    assert.equal(await page.locator('[data-pilot-code]').count(),0)
    await cancel()
    assert.deepEqual(writes,['/api/admin/agencies',...Array(5).fill('/api/admin/users')])
    assert.equal(await page.evaluate(async()=>{
      try{await api('admin/agencies',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'pilote 312 · essai fictif'})})}
      catch(e){return e.status}
    }),409)
    await page.evaluate(id=>api('admin/users/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({active:false})}),first.id)
    await page.reload()
    const before=writes.length
    await open()
    await page.waitForSelector('#toasts :text("Conflit pour pilote312")')
    assert.equal(writes.length,before)
    const manager=await browser.newPage({serviceWorkers:'block'})
    manager.setDefaultTimeout(8000)
    await manager.goto(url+'/#dashboard')
    await demoLogin(manager)
    await manager.waitForSelector('.dash-hero')
    await manager.evaluate(()=>window.renderAdmin('agencies'))
    assert.equal(await manager.locator('[data-adm=pilot]').count(),0)
    assert.equal(await manager.evaluate(async()=>{
      try{await api('admin/agencies',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Agence interdite'})})}
      catch(e){return e.status}
    }),403)
    assert.deepEqual(errors,[])
    console.log('Pilote · interruption, reprise, 5 profils, accès uniques, refus des doublons et des conflits.')
  }finally{await browser?.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
