import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {application} from './server.mjs'
import {applyLotDivision} from './lot-division.mjs'

const today='2028-03-01'
const project={id:8,regime:'Urbain',ownerId:27,planVersion:'V1',reviewedBy:'Agence',visa:'V1'}
const mandate={ownerId:27,commission:4,start:'2020-01-01',end:'2099-12-31',landRight:'Réservation et vente'}
const plots=[1,2,3].map(id=>({id,number:'L'+id,blockCode:'A',area:150,price:1000000,developmentId:8,usageType:'Commercialisable',status:'Disponible'}))
const state={contacts:[{id:35},{id:36}],developments:[project],mandates:[mandate],lots:plots}
const dossier=(caseType,details,linkedId=1,stage='approved')=>({caseType,details,linkedId,stage,id:34})
const policy={...dossier('optionPolicy',{limit:4,duration:7,threshold:10},8),id:7}
const reservation={reference:'O-1',buyer:35,kind:'Option',received:0,expires:'2028-03-05'}
const offer={reference:'OFF',buyer:35,written:'OF',date:today,until:today,price:950000,fees:0,delay:30,decision:'Acceptée',signature:'Bon pour accord'}
const promise={buyer:35,promisedBuyer:35,promise:'P-1',date:today,signature:'2028-03-02',pending:1,close:'Non'}
const divide={former:'L1',frontage:'Simple façade',change:'Projet de division',commitment:'Non',children:'F1:65;F2:85'}
const allocation={block:'A',width:8,minimum:5,use:'Mixte',requested:'Résidentiel',technical:'Prêt',allocation:'Partenaire',partner:'Partenaire Nord',start:today,rate:5500,frontage:'Simple'}
function errors(type,data,files=[],record=plots[0],extra={}){
  return caseTools.review(caseTools.find(type),data,{today,stage:'approved',id:999,record,state:{...state,...extra,caseFiles:[policy,...files]}}).errors.join(' · ')
}

test('Vente · une promesse suspend les autres acquéreurs et la diffusion sans empêcher la signature du bénéficiaire',()=>{
  for(const stage of ['review','approved']){
    const prior=dossier('deedClosing',promise,1,stage)
    assert.match(logisOptionLock(plots[0],[prior],today).join(),/promesse/i)
    assert.match(errors('salesOption',{...reservation,buyer:36},[prior]),/promesse/i)
    assert.match(errors('salesOffer',{...offer,buyer:36},[prior]),/promesse/i)
    assert.match(errors('deedClosing',{...promise,buyer:36,promisedBuyer:36},[prior]),/promesse/i)
    assert.equal(errors('deedClosing',{...promise,signature:today,act:'A-1'},[prior]),'')
    assert.equal(errors('salesOption',{...reservation,buyer:36},[prior],plots[1]),'')
    assert.equal(errors('salesOffer',{...offer,buyer:36},[{...prior,stage:'archived'}]),'')
  }
})

test('Vente · même sans signature une promesse ne peut ignorer un gel, une option concurrente ou une division visée',()=>{
  assert.match(errors('deedClosing',promise,[],{...plots[0],freeze:'Litige'}),/gelé/i)
  assert.match(errors('deedClosing',promise,[dossier('salesOption',{...reservation,buyer:36})]),/autre acquéreur/i)
  assert.match(errors('deedClosing',promise,[dossier('lotReferences',divide)]),/division/i)
  assert.equal(errors('deedClosing',promise,[dossier('salesOption',reservation)]),'')
})

test('Affectation · aucun attributaire sur un lot sous option groupée, promesse ou offre acceptée',()=>{
  const held=dossier('salesOption',{...reservation,others:'2'})
  assert.match(errors('lotEligibility',allocation,[held],plots[1]),/acquéreur/i)
  assert.match(errors('lotEligibility',allocation,[dossier('salesOffer',offer)]),/acceptée/i)
  assert.match(errors('lotEligibility',allocation,[dossier('deedClosing',promise)]),/promesse/i)
  assert.equal(errors('lotEligibility',allocation,[held],plots[2]),'')
  assert.equal(errors('lotEligibility',allocation,[{...held,details:{...held.details,expires:'2028-02-29'}}],plots[1]),'')
  const old=dossier('lotEligibility',{...allocation,start:'2028-02-01',end:today})
  assert.equal(errors('lotEligibility',{...allocation,start:'2028-03-02'},[old]),'')
})

test('Prorogation · vérifier le groupe complet, y compris depuis le lot secondaire',()=>{
  const held=dossier('salesOption',{...reservation,others:'2'})
  const extension={source:held.id,previous:reservation.expires,until:'2028-03-08',reason:'Accord signé'}
  const check=(lots,idx=0,other=[])=>errors('optionExtension',extension,[held,...other],lots[idx],{lots})
  assert.match(check([plots[0],{...plots[1],freeze:'Opposition'}]),/gel/i)
  assert.match(check([{...plots[0],status:'Vendu'},plots[1]],1),/indisponible/i)
  assert.match(check([plots[0]]),/introuvable/i)
  assert.match(check(plots,1,[dossier('saleConflict',{},1,'review')]),/double vente/i)
  assert.equal(check(plots,1),'')
})

test('Division · deux visas concurrents ne réservent pas le même numéro enfant dans le même îlot',()=>{
  const prior=dossier('lotReferences',{...divide,former:'L2',children:'f１:100;F3:50'},2)
  assert.match(errors('lotReferences',divide,[prior]),/numéro.*réservé/i)
  assert.equal(errors('lotReferences',divide,[{...prior,stage:'archived'}]),'')
  assert.equal(errors('lotReferences',divide,[prior],plots[0],{lots:[plots[0],{...plots[1],blockCode:'B'}]}),'')
})

test('Division · exécution sur le dossier enregistré uniquement, sans mutation en cas de visa périmé ou incomplet',()=>{
  const row={...dossier('lotReferences',divide),revision:3,approvedBy:'B',preparedBy:'A',author:'A',evidence:'Plan 1'}
  for(const [patch,pattern] of [[{revision:2},/changé/i],[{stage:'archived'},/visé/i],[{author:'B'},/visé/i],[{evidence:' '},/visé/i]]){
    const current={...row,...patch}
    const written=[]
    const ctx={actor:'Direction',userId:9,role:'manager',today,
      get:kind=>kind==='caseFiles'?current:plots[0],list:kind=>kind==='lots'?plots:[current],
      check:(ok,msg)=>{if(!ok)throw Error(msg)},update:()=>written.push('modifié'),mutate:()=>{written.push('créé');return {row:{id:12}}}}
    assert.throws(()=>applyLotDivision(row,ctx),pattern)
    assert.deepEqual(written,[])
  }
})

test('Vente HTTP · après une promesse visée, la vente au tiers échoue sans modifier le stock puis le bénéficiaire peut acheter',async t=>{
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(e=>{
    res.statusCode=e.status||500
    res.end(JSON.stringify({error:e.message}))
  }))
  t.after(()=>{server.close();app.close()})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  async function session(login,password,code){
    let cookie=''
    async function call(method,path,body,status=200){
      const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
        method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)
      })
      const data=await res.json()
      assert.equal(res.status,status,method+' '+path+' '+(data.error||''))
      if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
      return data
    }
    await call('POST','auth/login',{login,password,code})
    return call
  }
  const first=await session('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const second=await session('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  await first('POST','mandates',mandate,201)
  const p=await first('POST','developments',{name:'Rives',area:300,ownerId:27,city:'Dabou'},201)
  await first('PATCH','developments/'+p.id,{planVersion:'V1',regime:'Urbain',sourceRef:'TF-170',visa:'Visa 1'})
  const lot=await first('POST','lots',{...plots[0],developmentId:p.id},201)
  const day=new Date().toISOString().slice(0,10)
  const pending=await first('POST','caseFiles',{caseType:'deedClosing',linkedId:lot.id,stage:'review',evidence:'Promesse P1',
    details:{...promise,date:day,signature:day}},201)
  await second('PATCH','caseFiles/'+pending.id,{stage:'approved',expectedRevision:pending.revision})
  const sell=(clientId,status)=>first('PATCH','lots/'+lot.id,{status:'Vendu',clientId,reference:'Acte 1'},status)
  assert.match((await sell(36,409)).error,/promesse/i)
  const held=(await first('GET','state')).lots.find(row=>row.id===lot.id)
  assert.equal(held.held,true)
  assert.equal(held.status,'Disponible')
  assert.equal(held.revision,lot.revision)
  assert.equal((await sell(35,200)).clientId,35)
})

test('Option · un paiement sur une option expirée exige une revue financière avant tout changement de bénéficiaire',()=>{
  const expired=dossier('salesOption',{...reservation,received:50,payment:'Reçu A',expires:'2028-02-29'})
  const change={source:expired.id,operation:'Bénéficiaire',newBuyer:36,agreement:'Accord signé'}
  assert.match(errors('optionChange',change,[expired]),/financier/i)
  const active={...expired,details:{...expired.details,expires:today}}
  assert.equal(errors('optionChange',change,[active]),'')
  assert.match(errors('optionChange',change,[active],{...plots[0],freeze:'Opposition'}),/gel/i)
  assert.match(errors('optionChange',change,[active,dossier('ownerDispute',{},1,'review')]),/désaccord/i)
  assert.equal(active.details.buyer,35)
})
