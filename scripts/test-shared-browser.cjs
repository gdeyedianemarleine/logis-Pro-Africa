// Trois clients séparés de la même agence, serveur de test en mémoire.
// Forcer le transport de l'hébergement distant, sans le flux SSE local.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {once}=require('node:events')
const {spawn}=require('node:child_process')
const assert=require('node:assert/strict')
async function test(){
 const server=spawn(process.execPath,['server.mjs'],{cwd:require('node:path').resolve(__dirname,'..'),
  env:{...process.env,PORT:'0',HOST:'127.0.0.1',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
 let browser
 try{
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
  const origin=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  const errors=[]
  async function connect(width){
   const p=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block'})
   p.setDefaultTimeout(18000)
   p.on('pageerror',e=>errors.push(e.message))
   await p.addInitScript(base=>window.LOGIS_API_BASE=base,origin)
   await p.goto(origin)
   await demoLogin(p)
   await p.waitForSelector('.dash-qa-primary')
   await p.waitForFunction(()=>sessionStorage.getItem('logis_offline_session_v1'))
   assert.equal(await p.evaluate(()=>sessionStream instanceof EventSource),false)
   return p
  }
  const pc=await connect(1400),mobile=await connect(390),pwa=await connect(880)
  const add=(p,name)=>p.evaluate(name=>saveOrQueue('contacts',{name,role:'Prospect',phone:'0102030405'},null,name),name)
  const received=(p,name)=>p.waitForFunction(n=>state.contacts.filter(c=>c.name===n).length===1,name)
  await pwa.evaluate(()=>editRecord('contacts'))
  await pwa.fill('#modalBody input[name=name]','À conserver')
  await add(pc,'Pilote bureau')
  await received(mobile,'Pilote bureau')
  assert.equal(await pwa.inputValue('#modalBody input[name=name]'),'À conserver')
  await pwa.evaluate(()=>closeModal())
  await received(pwa,'Pilote bureau')
  await add(mobile,'Pilote téléphone')
  await Promise.all([pc,pwa].map(p=>received(p,'Pilote téléphone')))
  await pwa.context().setOffline(true)
  assert.equal(await add(pwa,'Pilote coupure'),null)
  await pwa.context().setOffline(false)
  await Promise.all([pc,mobile,pwa].map(p=>received(p,'Pilote coupure')))
  await pwa.evaluate(()=>logisOffline.syncOutbox({silentIfEmpty:true}))
  assert.equal(await pc.evaluate(async()=>(await api('state?photos=0')).contacts.filter(c=>c.name==='Pilote coupure').length),1)
  assert.deepEqual(errors,[])
  console.log('Espace commun · bureau vers mobile et PWA, retour vers bureau, brouillon intact et reprise unique après coupure')
 }finally{await browser?.close();server.kill()}
}
test().catch(error=>{console.error(error);process.exitCode=1})
