import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {application} from './server.mjs'

const today='2028-02-27'
const project={id:9,ownerId:27,regime:'Urbain',planVersion:'V1',visa:'D-02',reviewedBy:'Agence'}
const lot={id:12,number:'12',area:250,price:4900000,developmentId:9,blockCode:'A',status:'Disponible',usageType:'Commercialisable'}
const second={...lot,id:13,number:'13'}
const mandate={ownerId:27,start:'2020-01-01',end:'2099-12-31',commission:4,landRight:'Réservation et vente'}
const file=(caseType,details,linkedId=12,stage='approved')=>({id:51,caseType,details,linkedId,stage})
const option={reference:'O-5',buyer:35,kind:'Option',expires:today,received:0}
const offer={reference:'OF-11',buyer:35,date:today,until:today,written:'OF-11',price:4700000,fees:90000,delay:7,decision:'Acceptée',signature:'PV-11'}
const split={former:'12',frontage:'Simple façade',change:'Projet de division',commitment:'Non',children:'12 A:125;12 B:125'}
const state={lots:[lot,second],contacts:[{id:35}],developments:[project],mandates:[mandate]}
function review(type,details,files,record=lot){
  const policy={...file('optionPolicy',{duration:5,threshold:10,limit:3},project.id),id:43}
  return caseTools.review(caseTools.find(type),details,{today,id:90,stage:'approved',record,state:{...state,caseFiles:[policy,...files]}}).errors
}
function checkRoutes(files,pattern){
  const paths=[logisOptionLock(lot,files,today),review('salesOffer',offer,files),review('salesOption',option,files),review('lotReferences',split,files)]
  for(const [i,errors] of paths.entries()){
    if(pattern)assert.match(errors.join(' '),i===3?/blocage/:pattern)
    else assert.deepEqual(errors,[])
  }
}

test('Régression EX163 et EX168 · comparer le plan et l’ADU à la fiche réelle avant toute nouvelle offre',()=>{
  const urban={block:'A',blocks:'A; B',lot:'12'}
  checkRoutes([file('urbanCheck',urban)])
  for(const [change,pattern] of [[{block:'B',blocks:'B'},/îlot/i],[{block:'B'},/îlot/i],[{lot:'12 bis'},/ADU/]]){
    const conflict=file('urbanCheck',{...urban,...change},12,'draft')
    checkRoutes([conflict],pattern)
    checkRoutes([{...conflict,linkedId:13}])
    checkRoutes([{...conflict,stage:'archived'}])
  }
})

test('Régression EX252 et EX254 · le parent divisé ne reçoit plus d’offre et une promesse sur le lot secondaire empêche le regroupement',()=>{
  const retired={...lot,status:'Inactif',childIds:[17,18],divisionFileId:80}
  assert.match(review('salesOffer',offer,[],retired).join(' '),/inactif|indisponible/i)
  const merge={action:'Regroupement',others:'13',output:'500',promise:'Non'}
  const promise=file('deedClosing',{promise:'PV-13'},13,'review')
  assert.match(review('lotRework',merge,[promise]).join(' '),/engagé|promesse/)
  assert.deepEqual(review('lotRework',merge,[{...promise,stage:'archived'}]),[])
  assert.deepEqual(review('lotRework',merge,[{...promise,linkedId:99}]),[])
  const projectSplit={action:'Division',output:'150;100',promise:'Non'}
  assert.match(review('lotRework',projectSplit,[{...promise,linkedId:12,stage:'approved'}]).join(' '),/engagé|promesse/)
})

test('Régression EX442 · chaque périmètre contesté maintient son propre verrou sur les lots désignés',()=>{
  const a=file('landDispute',{ids:'8; 012;17'},project.id,'review')
  const b={...file('landDispute',{ids:'12'},project.id),id:52}
  checkRoutes([a,b],/contesté/i)
  checkRoutes([{...a,stage:'archived'},b],/contesté/i)
  checkRoutes([a,{...b,stage:'archived'}],/contesté/i)
  checkRoutes([{...a,stage:'archived'},{...b,stage:'archived'}])
  checkRoutes([{...a,details:{ids:'112;120'}},{...b,linkedId:81}])
})

test('Régression EX442 et EX255 · lever le gel de la fiche ne suffit pas à contourner la contestation visée, contrôle HTTP',async t=>{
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
  await admin('POST','mandates',mandate,201)
  const p=await admin('POST','developments',{name:'Lagune',area:650,ownerId:27,city:'Dabou'},201)
  await admin('PATCH','developments/'+p.id,{planVersion:'V1',regime:'Urbain',sourceRef:'TF-10',visa:'VISA-1'})
  const create=(number,freeze)=>admin('POST','lots',{...lot,developmentId:p.id,number,freeze},201)
  const a=await create('12','Litige'),b=await create('13')
  const dispute=await admin('POST','caseFiles',{caseType:'landDispute',linkedId:p.id,stage:'review',evidence:'PV-104',
    details:{plan:'V1',ids:String(a.id),from:'A',to:'B',occupation:'Sans objet'}},201)
  const approved=await manager('PATCH','caseFiles/'+dispute.id,{stage:'approved',expectedRevision:dispute.revision})
  await admin('PATCH','lots/'+a.id,{freeze:''})
  const reserve=(id,status)=>admin('PATCH','lots/'+id,{status:'Réservé',clientId:35},status)
  assert.match((await reserve(a.id,409)).error,/contesté/i)
  const snapshot=await admin('GET','state')
  assert.equal(snapshot.lots.find(l=>l.id===a.id).held,true)
  assert.equal(snapshot.lots.find(l=>l.id===a.id).status,'Disponible')
  await reserve(b.id,200)
  await admin('PATCH','caseFiles/'+approved.id,{stage:'archived',closure:'Accord des parties PV-108',expectedRevision:approved.revision})
  await reserve(a.id,200)
})
