const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
async function main(){
  const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(10000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const page=await browser.newPage({viewport:{width:320,height:760}})
    page.setDefaultTimeout(7000)
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    // Notes de version réalistes · un nom long ne doit pas élargir la page.
    await page.route('**/api/updates/check*',r=>r.fulfill({json:{ok:true,currentVersion:'3.0.0',latestVersion:'3.1.0',updateAvailable:true,
      releaseNotes:'Notes de version\nhttps://github.com/exemple/exemple/compare/'+'v3.0.0-'.repeat(20)+'\n'+'a'.repeat(64)+'  logis-pro-africa.apk',
      assets:{androidApk:{name:'logis-pro-africa-release.apk',size:9e6,sha256:'f'.repeat(64)}}}}))
    await page.goto(url)
    await page.click('#demoButton',{timeout:20000})
    await page.waitForSelector('.saKpis')
    await page.evaluate(()=>go('dashboard'))
    await page.waitForSelector('.dash-hero')
    const keys=await page.evaluate(()=>[...new Set([...document.querySelectorAll('#side [data-route]')].map(button=>button.dataset.route))])
    assert.ok(keys.length>=34)
    const failures=[]
    for(const width of [360,1440]){
      await page.setViewportSize({width,height:850})
      for(const route of keys){
        await page.evaluate(key=>go(key),route)
        await page.waitForFunction(key=>page===key,route)
        await page.waitForFunction(()=>document.getElementById('content').innerText.trim().length>15,null,{timeout:2500}).catch(()=>{})
        if(route==='updates'&&await page.locator('#checkUpdatesNowBtn').count()){
          await page.click('#checkUpdatesNowBtn')
          await page.waitForSelector('#content .lp-sim-result')
        }
        await page.waitForTimeout(130)
        const result=await page.evaluate(()=>{
          const root=document.querySelector('#content')
          const visible=n=>n.clientWidth&&n.clientHeight
          const nodes=[...document.querySelectorAll('#content *,#heading *,#top *')].filter(visible)
          const clips=nodes.filter(n=>n.scrollWidth>n.clientWidth+3&&(!['scroll','auto'].includes(getComputedStyle(n).overflowX)))
          const clippedText=clips.filter(n=>n.matches('button,span,h1,h2,h3,p,small,label,strong,a,b,div')&&!n.querySelector('table')&&getComputedStyle(n).textOverflow!=='ellipsis')
          const name=n=>n.tagName+'.'+n.className+'+'+(n.scrollWidth-n.clientWidth)
          const hiddenTabs=nodes.filter(n=>n.matches('.acc-tabs,.lp-tabs,.statement>.tableWrap')&&n.scrollWidth>n.clientWidth+2)
          return {hiddenTabs:hiddenTabs.map(name),len:root.innerText.trim().length,first:root.innerText.trim().slice(0,30),global:document.documentElement.scrollWidth-innerWidth,
            main:root.scrollWidth-root.clientWidth,clip:[...new Set(clippedText.map(name))].slice(0,8),height:root.clientHeight}
        })
        console.log(width,route,JSON.stringify(result))
        if(result.global>1||result.main>1||result.len<16||!result.height||result.hiddenTabs.length)failures.push([width,route,result])
        if(process.env.AUDIT_CAPTURES)await page.screenshot({path:process.env.AUDIT_CAPTURES+'/'+route+'-'+width+'.png'})
      }
    }
    await page.keyboard.press('/')
    const search=page.getByRole('searchbox',{name:'Rechercher un module'})
    await search.fill('quittance')
    await page.keyboard.press('Enter')
    await page.waitForFunction(()=>page==='payments')
    await page.setViewportSize({width:360,height:850})
    await page.click('#top .menu')
    await page.click('.np-find')
    await search.fill('depenses')
    await page.keyboard.press('ArrowDown')
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.module),'accounting')
    await page.keyboard.press('Enter')
    await page.waitForFunction(()=>page==='accounting')
    await page.evaluate(()=>{state.transactionOnly=true;sessionUser.restrictions=['scanner'];go('contacts')})
    await page.waitForSelector('.g-tools input')
    await page.locator('.g-tools input').press('/')
    assert.equal(await page.locator('dialog[open] .np-launch').count(),0)
    await page.click('#top .menu')
    await page.click('.np-find')
    assert.equal(await page.locator('[data-module=leases],[data-module=scanner],[data-module=payments]').count(),0)
    await search.fill('inexistant')
    assert.equal(await page.locator('.np-matches button').count(),0)
    await search.fill('terrain')
    assert.equal(await page.locator('.np-matches [data-module=lots]').count(),1)
    assert.ok(await page.evaluate(()=>['.np-launch','.np-matches'].every(s=>document.querySelector(s).scrollWidth<=document.querySelector(s).clientWidth+1)))
    await page.keyboard.press('Escape')
    assert.deepEqual(errors,[])
    assert.deepEqual(failures,[])
  }finally{await browser?.close();server.kill()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
