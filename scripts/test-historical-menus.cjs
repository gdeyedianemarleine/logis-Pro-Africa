// EX500 — Playwright + Chromium, données de démonstration uniquement, en mémoire.
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')
const platform='platform agencies admin subscriptions saas-plans posts security'.split(' ')
const agency=('dashboard logis-ai patrimoine-pro properties contacts crm leases mandates proprietaires portals maintenance recovery visits inspections quotes deposits payments dues cashbox statements reports finance accounting caseFiles developments lots scanner enterprise-setup updates sync-cloud audit conformite backup settings').split(' ')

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
    const view=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'})
    view.setDefaultTimeout(5000)
    const errors=[]
    view.on('pageerror',e=>errors.push(view.url()+' '+e.message))
    view.on('response',r=>{if(r.status()>=400&&r.url().startsWith(url+'/api/'))errors.push(r.status()+' '+r.url())})
    await view.goto(url)
    await view.click('#demoButton')
    await view.waitForSelector('#side .navItem')
    assert.deepEqual(await view.evaluate(()=>Object.keys(nav).sort()),[...platform,...agency].sort())
    async function visit(key){
      const action='go(\''+key+'\')'
      try{
        await view.locator('#side .navItem:is([onclick="'+action+'"],[data-onclick="'+action+'"])').click()
        await view.waitForFunction(k=>page===k&&location.hash==='#'+k&&
          document.querySelector('#heading h1')?.textContent===nav[k][0]&&
          document.querySelector('#side .navItem.selected')&&
          document.querySelector('#content').innerText.trim().length>10&&
          !/^Chargement|Réessayer/.test(document.querySelector('#content').innerText.trim()),key)
        console.log('✓',key)
      }catch(e){
        console.error(key,await view.locator('#content').innerText().then(t=>t.slice(0,100)),errors)
        throw e
      }
    }
    for(const key of [...platform,...agency])await visit(key)
    await view.click('#side .navItem[title="Centre d’aide"]')
    await view.waitForSelector('#dialog[open]')
    await view.click('#dismiss')
    await visit('platform')
    await view.click('#side .navItem[data-onclick="profile()"]')
    await view.waitForSelector('#dialog[open]')
    await view.click('#dismiss')
    await view.click('#side .navItem[data-onclick="signOut()"]')
    await view.waitForSelector('#demoButton')
    assert.deepEqual(errors,[])
    console.log('EX500 ·',platform.length+agency.length,'destinations, aide, compte et déconnexion.')
  }finally{
    server.kill()
    await browser?.close()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
