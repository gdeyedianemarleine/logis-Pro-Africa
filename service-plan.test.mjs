import test from 'node:test'
import assert from 'node:assert/strict'
test('Choix du service par agence, fourchettes opposables et proforma annuelle',async t=>{
  const {application}=await import('./server.mjs')
  const {createServer}=await import('node:http')
  const {once}=await import('node:events')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>{
    res.statusCode=err.status||500
    res.end(JSON.stringify({error:err.message}))
  }))
  t.after(()=>{server.close();app.close()})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  async function login(login,password,code){
    let cookie=''
    async function request(method,path,body,expected=200){
      const result=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
        method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)
      })
      const data=await result.json()
      assert.equal(result.status,expected,method+' '+path+' '+(data?.error||''))
      if(result.headers.has('set-cookie'))cookie=result.headers.get('set-cookie').split(';')[0]
      return data
    }
    await request('POST','auth/login',{login,password,code})
    return request
  }
  const admin=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const manager=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  await manager('POST','agency-service',{service:'other'},422)
  await manager('POST','agency-service',{service:'rental',agencyId:2})
  await manager('POST','agency-service',{service:'both'},409)
  assert.equal((await manager('GET','state')).service,'rental')
  const agencies=(await admin('GET','admin/dashboard')).agencies
  assert.equal(agencies.find(a=>a.id===2).service,null)
  let revision=agencies.find(a=>a.id===1).subscription.revision
  for(const [service,min,max] of [['rental',150000,250000],['land',150000,350000],['both',250000,500000]]){
    const submit=(amount,status)=>admin('PUT','admin/subscriptions/1',{service,amount,revision,status:'Actif',plan:'Annuel',signatory:'Direction de test'},status)
    const before=(await manager('GET','state')).service
    await submit(min-1,422)
    await submit(max+1,422)
    assert.equal((await manager('GET','state')).service,before)
    for(const amount of [min,max]){
      const r=await submit(amount,200)
      assert.equal(r.proforma.amount,amount)
      assert.ok(r.proforma.services.includes(servicePlans.find(service).title))
      assert.equal(r.revision,++revision)
      const s=await manager('GET','state')
      assert.equal(s.service,service)
      assert.equal(s.transactionOnly,service==='land')
    }
  }
})
