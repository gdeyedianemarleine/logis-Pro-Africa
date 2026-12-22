// Deux postes indépendants et deux onglets locaux. SQLite en mémoire, aucune API distante.
const {chromium}=require('playwright')
const demoLogin=require('./demo-login.cjs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')
async function run(){
  const server=spawn(process.execPath,['server.mjs'],{
    cwd:require('node:path').resolve(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'},stdio:['ignore','pipe','inherit']})
  let browser
  try{
    const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(15000)})
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
    const errors=[]
    async function connect(context,login=true){
      const p=await context.newPage()
      p.setDefaultTimeout(15000)
      p.on('pageerror',e=>errors.push(e.message))
      await p.goto(url)
      if(login)await demoLogin(p)
      await p.waitForSelector('.dash-qa-primary')
      await p.waitForFunction(()=>sessionStorage.getItem('logis_offline_session_v1'))
      await p.evaluate(()=>sessionStream.close())
      return p
    }
    const office=await browser.newContext({serviceWorkers:'block'})
    const field=await browser.newContext({serviceWorkers:'block'})
    const a=await connect(office),b=await connect(field),c=await connect(field,false)
    const prospect=name=>({name,phone:'0102030405',role:'Prospect'})
    await field.setOffline(true)
    await a.evaluate(data=>save('contacts',data),prospect('Bureau 1'))
    await b.evaluate(()=>editRecord('contacts'))
    await b.fill('#modalBody input[name=name]','Saisie en cours')
    await field.setOffline(false)
    await b.waitForFunction(()=>state.contacts.some(c=>c.name==='Bureau 1'))
    assert.equal(await b.inputValue('#modalBody input[name=name]'),'Saisie en cours')
    await b.evaluate(()=>closeModal())
    await field.setOffline(true)
    const enqueue=p=>p.evaluate(data=>logisOffline.enqueue('contacts',data,'Test','same-creation'),prospect('Terrain 1'))
    const [first,second]=await Promise.all([enqueue(b),enqueue(c)])
    assert.equal(first.id,second.id)
    assert.equal(await b.evaluate(async()=>(await logisOffline.listOutbox()).length),1)
    const visit=await b.evaluate(()=>state.visits.find(r=>r.revision>0))
    const update={...visit,notes:'Saisie validée avant la coupure'}
    await b.evaluate(row=>logisOffline.submitField('visits',row,row.id,'Visite'),update)
    // Le précédent PUT avait réussi mais la réponse n'était pas arrivée.
    const key=await b.evaluate(async()=>(await logisOffline.listOutbox()).find(i=>i.kind==='visits').idempotencyKey)
    await a.evaluate(({row,key})=>save('visits',row,row.id,key),{row:update,key})
    await field.setOffline(false)
    await b.waitForFunction(async()=>(await logisOffline.listOutbox()).every(i=>i.status==='synced'))
    const reread=await a.evaluate(async()=>{await logisOffline.syncOutbox({pull:true});return await logisOffline.loadCachedState()})
    assert.equal(reread.state.contacts.filter(c=>c.name==='Terrain 1').length,1)
    assert.equal(reread.state.visits.find(r=>r.id===visit.id).revision,visit.revision+1)
    assert.deepEqual(errors,[])
    console.log('Reprise dans les deux sens, saisie préservée, clé unique entre onglets et réponse PUT perdue validées.')
  }finally{await browser?.close();server.kill()}
}
run().catch(err=>{console.error(err);process.exitCode=1})
