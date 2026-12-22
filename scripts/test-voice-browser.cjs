// CHROMIUM_PATH=/usr/bin/chromium node scripts/test-voice-browser.cjs
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {resolve}=require('node:path')

async function run(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:resolve(__dirname,'..'),stdio:['ignore','pipe','inherit'],
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'}
  })
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(20000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
    const p=await browser.newPage({viewport:{width:360,height:810},serviceWorkers:'block'})
    p.setDefaultTimeout(6000)
    const errors=[],writes=[]
    p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
    await p.addInitScript(()=>{
      window.SpeechRecognition=class {
        processLocally=false
        start(){window.mic=this}
        abort(){window.aborted=true}
      }
    })
    await p.goto(url)
    await demoLogin(p)
    await p.waitForSelector('.dash-qa-primary')
    p.on('request',r=>{if(r.method()!=='GET'&&/\/api\/(visits|conformite|payments)/.test(r.url()))writes.push(r.method())})
    const open=()=>p.evaluate(()=>openVoice())
    const ask=async s=>{await p.fill('#voiceText',s);await p.press('#voiceText','Enter')}
    const submit=()=>p.locator('#voiceResult button').first().click()
    await open()
    assert.equal(await p.evaluate(()=>!!window.mic),false)
    assert.equal(await p.isChecked('#voiceNetwork'),false)
    assert.equal(await p.evaluate(()=>el('dialog').scrollWidth<=el('dialog').clientWidth+1),true)
    await p.click('#voiceMic')
    assert.deepEqual(await p.evaluate(()=>[mic.lang,mic.processLocally]),['fr-FR',true])
    await p.evaluate(()=>mic.onresult({results:[[{transcript:'Ouvre les clients'}]]}))
    assert.equal(await p.inputValue('#voiceText'),'Ouvre les clients')
    assert.ok(!p.url().endsWith('#contacts'))
    await submit()
    await p.waitForURL('**/#contacts')
    await open()
    await ask('Encaisse 50 000')
    assert.match(await p.innerText('#voiceResult'),/refusée/)
    assert.equal(await p.locator('#voiceResult button').count(),0)
    await ask('Cherche '+await p.evaluate(()=>state.contacts[0].name))
    assert.ok(await p.locator('#voiceResult button').count())
    await submit()
    assert.equal(await p.locator('#voiceText').count(),0)
    await open()
    const reminder='Rappelle-moi de vérifier les mandats demain'
    await ask(reminder)
    await p.evaluate(()=>{sessionUser.restrictions=['readOnly']})
    await submit()
    assert.match(await p.innerText('#voiceResult'),/indisponible/)
    await p.evaluate(()=>{sessionUser.restrictions=[]})
    await ask(reminder)
    await submit()
    assert.equal(await p.inputValue('.cf-form [name=title]'),'vérifier les mandats')
    assert.ok(await p.inputValue('.cf-form [name=due]'))
    await open()
    await ask('Planifie une visite demain à 10 h')
    await submit()
    assert.equal(await p.inputValue('.vi-form [name=time]'),'10:00')
    await open()
    await p.click('#voiceMic')
    await p.evaluate(()=>{window.aborted=false;closeModal()})
    await p.waitForFunction(()=>window.aborted)
    await open()
    await p.evaluate(()=>mic.onresult({results:[[{transcript:'Ouvre les lots'}]]}))
    assert.equal(await p.inputValue('#voiceText'),'')
    await p.evaluate(()=>{window.SpeechRecognition=class{start(){window.remote=true}}})
    await open()
    await p.click('#voiceMic')
    assert.match(await p.innerText('#voiceResult'),/locale indisponible/)
    assert.equal(await p.evaluate(()=>!!window.remote),false)
    await p.check('#voiceNetwork')
    await p.click('#voiceMic')
    assert.equal(await p.evaluate(()=>window.remote),true)
    await p.click('#voiceMic')
    await p.evaluate(()=>{window.Capacitor={Plugins:{LogisVoice:{
      listen:async opts=>{window.online=opts.allowNetwork;return {text:'Ouvre les lots'}}
    }}}})
    await open()
    await p.click('#voiceMic')
    assert.equal(await p.evaluate(()=>window.online),false)
    assert.equal(await p.inputValue('#voiceText'),'Ouvre les lots')
    await p.check('#voiceNetwork')
    await p.click('#voiceMic')
    assert.equal(await p.evaluate(()=>window.online),true)
    await open()
    assert.equal(await p.isChecked('#voiceNetwork'),false)
    await p.evaluate(()=>{window.Capacitor=undefined;window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined})
    await open()
    assert.equal(await p.isDisabled('#voiceMic'),true)
    await ask('Comment préparer un bail ?')
    await submit()
    assert.match(await p.innerText('#modalTitle'),/aide/i)
    assert.deepEqual(writes,[])
    assert.deepEqual(errors,[])
    console.log('Commandes FR · micro simulé, clavier, droits, annulation, Android simulé, aucun enregistrement')
  }finally{await browser?.close();server.kill()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
