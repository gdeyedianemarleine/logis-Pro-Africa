import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {application} from './server.mjs'
const day='2026-04-01'
const project={id:7,ownerId:9,regime:'Urbain',planVersion:'A',reviewedBy:'Direction',visa:'OK'}
const lots=[1,2,3].map(id=>({id,number:'L'+id,area:200,blockCode:'B',developmentId:7,usageType:'Commercialisable',status:'Disponible',price:100000}))
const state={lots,contacts:[{id:11}],developments:[project],mandates:[{ownerId:9,landRight:'Réservation et vente',start:'2026-01-01',end:'2026-12-31'}]}
const file=(caseType,details,linkedId=1,stage='approved')=>({caseType,details,linkedId,stage,id:733})
const review=(type,data,files=[],record=lots[0],stock=lots)=>caseTools.review(caseTools.find(type),data,
  {today:day,stage:'approved',id:999,state:{...state,lots:stock,caseFiles:files},record}).errors
const conflict={mobile:'A 0 0; B 20 0; C 20 10; D 0 10',office:'A 1 0; B 21 0; C 21 10; D 1 10',reason:'Bornes mesurées sur place',technician:'A',choice:'Terrain',visa:'PV',crs:'UTM',accuracy:1}
test('GEO051 · conflit secondaire bloque le dossier groupé',()=>{
 const policy=file('optionPolicy',{threshold:20,limit:2,duration:5},7)
 const group={reference:'G1',buyer:11,others:'2',kind:'Option',expires:'2026-04-06',received:0}
 assert.deepEqual(review('salesOption',group,[policy]),[])
 assert.match(review('salesOption',group,[policy,file('landDispute',{ids:'2'},7)]).join(),/contesté/)
})
test('GEO052 · opposition sur deux générations sans effet sur le voisin',()=>{
 const lineage=[file('lotReferences',{},9),file('lotReferences',{},8)]
 lineage[0].execution={result:{childIds:[8]}}
 lineage[1].execution={result:{childIds:[1]}}
 const files=[...lineage,file('landDispute',{ids:'9'},7)]
 assert.match(logisOptionLock(lots[0],files,day).join(),/contesté/)
 assert.deepEqual(logisOptionLock(lots[1],files,day),[])
 const stock=[{...lots[0],parentLotId:8,freeze:'Litige'},lots[1],...[8,9].map(id=>({id,developmentId:7,status:'Inactif',parentLotId:id===8?9:null}))]
 assert.deepEqual(review('landDispute',{ids:'9',plan:'V1',from:'A',to:'B',occupation:'Sans objet'},[],project,stock),[])
})
test('GEO053 · déplacements à surface identique, renumérotation et ajouts/suppressions',()=>{
 const p={linkedId:7,details:{phase:''}}
 const get=(stock,choice)=>logisDecisions.snapshot({lots:stock,caseFiles:[file('geoSurveyChoice',{...conflict,choice})]},p)
 const rows=logisDecisions.changes(get(lots.slice(0,2),'Terrain'),get([{...lots[0],number:'7bis'},lots[2]],'Bureau'))
 assert.deepEqual(rows.map(r=>r[1]),['Renuméroté','Déplacé ou redessiné','Supprimé de la tranche','Créé dans la tranche'])
})
test('GEO054 · ventilation active sur parent secondaire à réexaminer',()=>{
 const division={former:'12',frontage:'Simple façade',change:'Projet de division',commitment:'Non',children:'12 A:100;12 B:100'}
 assert.deepEqual(review('lotReferences',division),[])
 assert.match(review('lotReferences',division,[file('saleAllocation',{split:'1:20000'},2)]).join(),/ventilation/)
})
test('GEO057 · deux tracés conservés, justification obligatoire, seul un visa active le choix',()=>{
 assert.deepEqual(review('geoSurveyChoice',conflict),[])
 assert.match(review('geoSurveyChoice',{...conflict,reason:'x'}).join(),/Motivez/)
 const f=file('geoSurveyChoice',conflict,1,'review')
 assert.equal(logisDecisions.currentSurvey(1,[f]),null)
 f.stage='approved'
 assert.equal(logisDecisions.currentSurvey(1,[f]).points,conflict.mobile)
 assert.equal(f.details.office,conflict.office)
})
test('GEO055 et GEO056 · visa obsolète refusé, retrait persistant après levée du gel jusqu’à confirmation',async t=>{
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>{
    res.statusCode=e.status||500
    res.end(JSON.stringify({error:e.message}))
  }))
  t.after(()=>{server.close();app.close()})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  async function login(login,password,code){
    let cookie=''
    async function request(method,path,body,expected=200){
      const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
        method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)
      })
      const data=await res.json()
      assert.equal(res.status,expected,method+' '+path+' '+(data.error||''))
      if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
      return data
    }
    await request('POST','auth/login',{login,password,code})
    return request
  }
  const admin=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const manager=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
 const p=await admin('POST','developments',{name:'Lagune',area:650,ownerId:27,city:'Dabou'},201)
 const lot=await admin('POST','lots',{...lots[0],developmentId:p.id},201)
 const submit=()=>admin('POST','caseFiles',{caseType:'salesListing',linkedId:lot.id,stage:'review',evidence:'PV-104',
    details:{channel:'Agence',published:100000,connector:'Non'}},201)
 const approve=(c,status=200)=>manager('PATCH','caseFiles/'+c.id,{stage:'approved',expectedRevision:c.revision},status)
 const ad=await submit()
 await admin('PATCH','lots/'+lot.id,{price:120000})
 assert.match((await approve(ad,409)).error,/modifié/)
 const active=await approve(await submit())
 await admin('PATCH','lots/'+lot.id,{freeze:'Litige'})
 await admin('PATCH','lots/'+lot.id,{freeze:''})
 const rows=logisDecisions.withdrawals(await admin('GET','state'),day)
 assert.equal(rows.length,1)
 assert.equal(rows[0].id,active.id)
 await admin('PATCH','caseFiles/'+active.id,{stage:'archived',closure:'Canal confirmé 123',expectedRevision:rows[0].revision})
 assert.deepEqual(logisDecisions.withdrawals(await admin('GET','state'),day),[])
})
