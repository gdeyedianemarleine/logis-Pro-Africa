const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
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
    const compressed=await fetch(url+'/app.js',{headers:{'accept-encoding':'gzip'}})
    assert.equal(compressed.headers.get('content-encoding'),'gzip')
    assert.ok((await compressed.text()).includes('function modal'))
    assert.equal((await fetch(url+'/app.js',{headers:{'if-none-match':compressed.headers.get('etag')}})).status,304)
    const clip=range=>fetch(url+'/formation-locatif.mp4',{headers:{range}})
    const head=await clip('bytes=0-15')
    assert.equal(head.status,206)
    assert.equal(Buffer.from(await head.arrayBuffer()).toString('ascii',4,8),'ftyp')
    assert.equal((await (await clip('bytes=-5')).arrayBuffer()).byteLength,5)
    assert.equal((await clip('bytes=99-1')).status,416)
    let requested=false
    page.on('request',req=>{if(req.url().includes('/formation-'))requested=true})
    await page.goto(url)
    await demoLogin(page)
    const button=page.locator('.np-board [data-nav-tool=video]')
    await button.waitFor()
    assert.equal(requested,false)
    await button.click()
    const player=page.locator('#dialog video')
    await player.waitFor()
    assert.equal(await page.locator('#videoChapter option').count(),31)
    // Agence à l’ancienne formule mixte : les deux vidéos restent proposées.
    assert.equal(await page.locator('[data-film]').count(),2)
    if(await player.evaluate(v=>!!v.canPlayType('video/mp4; codecs="avc1.42E01E"'))){
      await page.waitForFunction(()=>Math.abs(document.querySelector('#dialog video').duration-LOGIS_VIDEO.locatif.duree)<1)
      await page.selectOption('#videoChapter',{index:30})
      await page.waitForFunction(()=>{const v=document.querySelector('#dialog video');return v.currentTime>=LOGIS_VIDEO.locatif.chapitres[30][1]&&v.readyState>=2&&v.textTracks[0].cues?.length>100})
    }
    await page.click('[data-film=foncier]')
    assert.equal(await page.locator('#videoChapter option').count(),27)
    assert.equal(await page.locator('#dialog video').getAttribute('src'),'/formation-foncier.mp4')
    await page.click('#dismiss')
    assert.ok(await player.evaluate(v=>v.paused))
    assert.deepEqual(errors,[])
    console.log('Vidéo à la demande, chapitres, HTTP partiel et compression vérifiés')
  }finally{await browser?.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
