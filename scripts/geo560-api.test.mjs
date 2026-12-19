// Exécuter séparément via node --test scripts/geo560-api.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {application} from '../server.mjs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

test('Registre · API locale, cloisonnement, Grand-Lahou, collision, vente et reprise sur disque',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'geo560-test-')),path=join(dir,'isolated.sqlite')
  let app=await application(path)
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  t.after(()=>{server.close();app.close();rmSync(dir,{recursive:true,force:true})})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  const session=async(login,code,password)=>{
    const res=await fetch(url+'auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({login,code,password})})
    assert.equal(res.status,200)
    const cookie=res.headers.get('set-cookie').split(';')[0]
    return async(route='geo560',method='GET',data,status=200)=>{
      const r=await fetch(url+route,{method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(data)})
      const result=await r.json()
      assert.equal(r.status,status,route+' '+(result.error||r.status))
      return result
    }
  }
  assert.equal((await fetch(url+'geo560')).status,401)
  const admin=await session('admin','IMMO-DEMO-2026','ImmoVia!2026')
  const manager=await session('agence','AGENCE-DEMO-2026','EssaiAgence!2026')
  const open=async(agencyId,role,restrictions=[])=>{
    const password=crypto.randomUUID()+'aA!9',login='geo.'+role
    const user=await admin('admin/users','POST',{agencyId,login,password,role,restrictions,name:'Essai '+role})
    return session(login,user.code,password)
  }
  const other=await open(2,'manager'),field=await open(1,'foncier'),client=await open(1,'agent')
  await client('geo560','GET',undefined,403)
  const project=await admin('developments','POST',{name:'Lagune Démo',city:'Grand-Lahou',ownerId:27,area:10000},201)
  await admin('mandates','POST',{ownerId:27,start:'2020-01-01',end:'2099-12-31',commission:5,landRight:'Réservation et vente'},201)
  await admin('developments/'+project.id,'PATCH',{planVersion:'V1',regime:'Urbain',sourceRef:'PLAN-7',visa:'VISA-1',roadArea:2000,facilityArea:1000})
  const lots=[]
  for(let i=1;i<=14;i++)lots.push(await admin('lots','POST',{developmentId:project.id,number:String(i).padStart(3,'0'),blockCode:'04',phaseCode:'B',area:500,
    usageType:i<=2?'Compensation':'Commercialisable',price:8500000,status:'Disponible',...(i===3?{freeze:'Technique'}:{})},201))
  const p=(await admin()).developments.find(p=>p.id===project.id)
  assert.equal(logisLand.balance(p,lots).residual,0)
  const mandates=(await admin('state')).mandates
  assert.equal(lots.filter(l=>!logisLand.reasons(p,l,mandates,'2026-01-01').length).length,11)
  const lotId=lots[6].id,route='lots/'+lotId
  await admin(route,'PATCH',{status:'Réservé',clientId:35})
  const revision=(await manager()).revision
  const input={lotId,revision,kind:'decision',data:{action:'hold',reason:'Opposition privée du dossier fictif'}}
  await field('geo560','POST',input,403)
  await manager('geo560','POST',input)
  await admin('geo560','POST',input,409)
  const refusal=await admin(route,'PATCH',{status:'Vendu',reference:'Acte-7'},409)
  assert.match(refusal.error,/cadastral/)
  const limited=await field()
  assert.equal(limited.user.role,'foncier')
  assert.ok(!JSON.stringify(limited).includes('Opposition privée'))
  const shape={kind:'map',lotId,revision:limited.revision,data:{contour:[[-5,5],[-4.9998,5],[-4.9998,5.0002],[-5,5.0002]]}}
  await field('geo560','POST',shape)
  assert.equal((await other()).records.length,0)
  await other('geo560','POST',shape,404)
  app.close()
  app=await application(path)
  const saved=await admin()
  assert.equal(saved.records.length,2)
  assert.equal(saved.status[lotId].state,'Gelé')
  assert.equal(saved.lots.find(l=>l.id===lotId).status,'Réservé')
})
