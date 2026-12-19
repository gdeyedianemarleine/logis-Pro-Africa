import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'

test('EX223, EX244, EX245, EX255, EX257 et EX260 · état de clôture avant et après une vente, une suppression et une création', async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2028-07-31T23:59:59.999Z')})
  // Les dates des données de démonstration sont calculées au chargement du serveur.
  const {application}=await import('./server.mjs')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>{
    res.statusCode=err.status||500
    res.end(JSON.stringify({error:err.message}))
  }))
  t.after(()=>{server.close();app.close()})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  function client(){
    let cookie=''
    return async(method,path,body,expected=200)=>{
      const result=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
        method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)
      })
      const data=await result.json()
      assert.equal(result.status,expected,method+' '+path+' '+(data?.error||''))
      if(result.headers.has('set-cookie'))cookie=result.headers.get('set-cookie').split(';')[0]
      return data
    }
  }
  const request=client()
  const day1='stock-at?date=2028-07-31',day2='stock-at?date=2028-08-01'
  await request('GET',day1,undefined,401)
  await request('POST','auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
  for(const date of ['2028-07-30','2026-02-29','2028-08-01',''])await request('GET','stock-at?date='+date,undefined,422)
  await request('POST','mandates',{ownerId:27,start:'2020-01-01',end:'2099-12-31',commission:5,landRight:'Réservation et vente'},201)
  const project=await request('POST','developments',{name:'Lagune',city:'Dabou',area:2000,ownerId:27},201)
  await request('PATCH','developments/'+project.id,{planVersion:'V1',regime:'Urbain',sourceRef:'TF-007',visa:'VISA-1'})
  const parcel={developmentId:project.id,blockCode:'A',number:'12',usageType:'Commercialisable',area:250.25,status:'Disponible',price:9000000}
  const a=await request('POST','lots',{...parcel,phaseCode:'T1'},201)
  await request('POST','lots',{...parcel,phaseCode:'T2'},422)
  const b=await request('POST','lots',{...parcel,blockCode:'B',freeze:'Litige'},201)
  const path='lots/'+a.id
  await request('PATCH',path,{price:9500000})
  const at=async (day,read=request)=>(await read('GET',day)).rows.filter(x=>x.developmentId===project.id)
    .sort((x,y)=>x.blockCode.localeCompare(y.blockCode)||x.number.localeCompare(y.number))
  const before=await at(day1)
  assert.deepEqual(before,[{...parcel,price:9500000},{...parcel,blockCode:'B',freeze:'Litige'}])
  t.mock.timers.tick(1)
  await request('PATCH','lots/'+b.id,{status:'Réservé',clientId:35},409)
  await request('DELETE','lots/'+b.id,undefined,409)
  await request('PATCH','lots/'+b.id,{freeze:null})
  await request('DELETE','lots/'+b.id)
  const bis={...parcel,number:'12 bis'}
  await request('POST','lots',bis,201)
  await request('PATCH',path,{status:'Réservé',clientId:35})
  await request('PATCH',path,{phaseCode:'T2'},409)
  assert.equal((await request('GET',path)).phaseCode,'T1')
  await request('PATCH',path,{price:1},409)
  await request('PATCH',path,{status:'Vendu',reference:'ACTE-1'})
  assert.deepEqual(await at(day1),before)
  const after=await at(day2)
  assert.deepEqual(after,[{...parcel,price:9500000,status:'Vendu'},bis])
  const login='lecteur.test',password='Lecture!2026Test'
  const {code}=await request('POST','admin/users',{agencyId:1,login,name:'Lecteur',role:'viewer',password})
  const reader=client()
  await reader('POST','auth/login',{login,password,code})
  assert.deepEqual(await at(day1,reader),before)
  assert.equal((await reader('GET',path)).status,'Vendu')
  await reader('PATCH','lots/'+a.id,{price:1},403)
})
