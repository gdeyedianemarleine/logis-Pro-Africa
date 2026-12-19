import test from 'node:test'
import assert from 'node:assert/strict'
import {applyLandTransfer} from './land-transfer.mjs'

function fixture(){
  const project={id:4,regime:'Urbain',ownerId:15}
  const lot={id:12,developmentId:4,number:'12 bis',blockCode:'A',status:'Vendu',clientId:27,area:250,price:9000000,reference:'TF-12'}
  const contacts=[{id:15,name:'Aya Koné'},{id:27,name:'Adama Yao'}]
  const caseFiles=[]
  function add(id,caseType,details){
    const row={id,caseType,details,linkedId:12,evidence:'Pièce '+id,stage:'approved',revision:2,approvedBy:'Responsable'}
    caseFiles.push(row)
    return row
  }
  const parties=add(1,'urbanMutation',{sellers:'15',buyers:'27',proof:'Contrôle des pouvoirs 15'})
  const deed=add(2,'urbanDeed',{deposit:'D1',acd:'Acte présenté',reference:'ACD-1',issued:'2024-01-01',holder:'AYA  KONÉ',
    area:250,charge:'Aucune',publication:'Accomplie',newHolder:'Adama Yao',confirmed:'2026-01-25',evidence:'M-12'})
  const sale=add(3,'deedClosing',{promise:'P-12',date:'2025-12-01',promisedBuyer:27,buyer:27,signature:'2026-01-10',
    act:'ACT-12',transfer:'m-12',pending:0,close:'Oui'})
  const file=add(4,'landTransfer',{signatories:1,deed:2,sale:3})
  const state={lots:[lot],developments:[project],contacts,caseFiles}
  const writes=[]
  const ctx={
    actor:'Direction',role:'manager',userId:9,today:'2026-01-31',
    get:(kind,id)=>state[kind].find(x=>x.id===id),
    list:kind=>state[kind],
    check(ok,msg,status=422){if(!ok)throw Object.assign(Error(msg),{status})},
    update(kind,row){
      const index=state[kind].findIndex(r=>r.id===row.id)
      assert.notEqual(index,-1)
      state[kind][index]=row
      writes.push(kind)
    }
  }
  const review=()=>caseTools.review(caseTools.find('landTransfer'),file.details,{id:file.id,stage:'approved',today:ctx.today,state,record:state.lots[0]})
  const apply=()=>applyLandTransfer(file,ctx)
  return {state,project,lot,parties,deed,sale,file,ctx,add,writes,review,apply}
}

test('EX177, EX179 et EX337 · inscription interne datée et sourcée sans changer la vente ni le propriétaire du lotissement',()=>{
  const {state,lot,writes,review,apply}=fixture()
  const original=structuredClone(state)
  const {metrics,errors}=review()
  assert.deepEqual(errors,[])
  assert.equal(metrics['Nouveau titulaire proposé'],'Adama Yao')
  assert.equal(metrics['Date d’effet confirmée'],'2026-01-25')
  assert.match(metrics.Portée,/interne/)
  assert.deepEqual(state,original)
  const result=apply()
  assert.deepEqual(writes,['lots'])
  const expected={...lot,holderId:27,holderSince:'2026-01-25',transferFileId:4}
  assert.deepEqual(state,{...original,lots:[expected]})
  assert.deepEqual(result,{lotId:12,previousHolderId:15,holderId:27,holderSince:'2026-01-25',transferFileId:4,
    signatories:1,deed:2,sale:3,act:'ACT-12',signedOn:'2026-01-10',proof:'M-12',approvedBy:'Responsable',
    recordedOn:'2026-01-31',actor:'Direction',userId:9})
  assert.throws(apply,/déjà inscrit/)
  assert.deepEqual(writes,['lots'])
})

test('EX179 · rôles, visa, dossier d’origine et pièces rattachées au même lot',()=>{
  for(const role of ['agent','viewer','foncier','juriste']){
    const {apply,writes,ctx}=fixture()
    ctx.role=role
    assert.throws(apply,{status:403})
    assert.deepEqual(writes,[])
  }
  for(const key of ['file','sale','deed','parties']){
    for(const change of [{stage:'review'},{stage:'archived'},{approvedBy:''},{evidence:' '}]){
      const f=fixture()
      Object.assign(f[key],change)
      assert.throws(f.apply,/visé/)
      assert.deepEqual(f.writes,[])
    }
  }
  for(const key of ['sale','deed','parties']){
    const f=fixture()
    f[key].linkedId=22
    assert.throws(f.apply,/ce lot/)
    assert.deepEqual(f.writes,[])
  }
  const {file,ctx,writes}=fixture()
  assert.throws(()=>applyLandTransfer({...file,revision:1},ctx),/changé/)
  assert.deepEqual(writes,[])
})

test('EX177 et EX179 · parties contradictoires ou anonymisées, périmètre rural, unicité de la mutation',()=>{
  const scenarios=[
    [f=>f.parties.details.sellers='27',/double/],
    [f=>f.state.contacts[1].anonymizedAt='2026-01-30',/introuvable/],
    [f=>f.deed.details.newHolder='Autre personne',/acquéreur unique/],
    [f=>f.deed.details.holder='Autre personne',/propriétaire cédant/],
    [f=>f.project.regime='Rural',/urbain/],
    [f=>f.lot.status='Réservé',/vente/],
    [f=>f.lot.freeze='Litige',/gelé/],
    [f=>f.add(8,'landTransfer',f.file.details),/déjà été visée/],
    [f=>f.add(9,'saleConflict',{}),/double vente/],
    [f=>f.add(10,'ownerDispute',{}),/Désaccord/]
  ]
  for(const [change,pattern] of scenarios){
    const f=fixture()
    change(f)
    assert.match(f.review().errors.join(' '),pattern)
    assert.throws(f.apply,pattern)
    assert.deepEqual(f.writes,[])
  }
})

test('EX179, EX337 et EX360 · signature ou solde seuls, charge non levée, preuve discordante, chronologie impossible',()=>{
  for(const [target,patch,pattern] of [
    ['sale',{transfer:'',close:'Non'},/Clôture/],
    ['sale',{pending:1},/formalités/],
    ['sale',{act:''},/Acte signé/],
    ['deed',{publication:'Dépôt'},/publicité/],
    ['deed',{issued:'2026-01-15'},/Ordre attendu/],
    ['deed',{confirmed:'2026-01-01'},/Ordre attendu/],
    ['deed',{confirmed:'2026-02-01'},/date incohérente/],
    ['deed',{confirmed:'2026-02-30'},/invalide/],
    ['deed',{charge:'Sûreté signalée'},/Charge à lever/],
    ['deed',{evidence:'Autre preuve'},/même preuve/]
  ]){
    const f=fixture()
    Object.assign(f[target].details,patch)
    assert.throws(f.apply,pattern)
    assert.deepEqual(f.writes,[])
  }
})

test('EX179 · exécution HTTP avec deux responsables, confirmation, consultation et rejeu sans deuxième inscription',async t=>{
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
  const seller=await admin('GET','contacts/27')
  const buyer=await admin('GET','contacts/35')
  await admin('POST','mandates',{ownerId:27,start:'2020-01-01',end:'2099-12-31',commission:5,landRight:'Réservation et vente'},201)
  const project=await admin('POST','developments',{name:'Lagune',city:'Dabou',area:2000,ownerId:27},201)
  await admin('PATCH','developments/'+project.id,{planVersion:'V1',regime:'Urbain',sourceRef:'TF-007',visa:'VISA-1'})
  const lot=await admin('POST','lots',{developmentId:project.id,blockCode:'B',number:'12',area:250,status:'Disponible',
    price:9000000,usageType:'Commercialisable'},201)
  const path='lots/'+lot.id
  const sold=await admin('PATCH',path,{status:'Vendu',clientId:35,reference:'TF-12'})
  async function approve(caseType,details){
    const review=await admin('POST','caseFiles',{linkedId:lot.id,caseType,details,stage:'review',evidence:'PJ'},201)
    const payload={expectedRevision:review.revision,stage:'approved'}
    await admin('PATCH','caseFiles/'+review.id,payload,403)
    return manager('PATCH','caseFiles/'+review.id,payload)
  }
  const sample=fixture()
  const signatories=await approve('urbanMutation',{sellers:'27',buyers:'35',proof:'Pouvoirs'})
  const deed=await approve('urbanDeed',{...sample.deed.details,holder:seller.name,newHolder:buyer.name})
  const sale=await approve('deedClosing',{...sample.sale.details,buyer:35,promisedBuyer:35})
  const file=await approve('landTransfer',{signatories:signatories.id,deed:deed.id,sale:sale.id})
  assert.deepEqual(await admin('GET',path),sold)
  const exec='case-executions/'+file.id
  const payload={expectedRevision:file.revision,confirmation:String(file.id)}
  await manager('POST',exec,{...payload,confirmation:'non'},422)
  await manager('POST',exec,{...payload,expectedRevision:1},409)
  const {execution}=await manager('POST',exec,payload)
  assert.equal(execution.result.holderId,35)
  assert.equal(execution.result.previousHolderId,27)
  assert.deepEqual((await manager('POST',exec,payload)).execution,execution)
  assert.deepEqual((await admin('GET','caseFiles/'+file.id)).execution,execution)
  assert.deepEqual(await admin('GET',path),{...sold,revision:sold.revision+1,holderId:35,holderSince:'2026-01-25',transferFileId:file.id})
})

test('EX179 · refus du visa par le préparateur et contrôle des justificatifs révoqués avant inscription',()=>{
  for(const key of ['file','parties','deed','sale']){
    const f=fixture()
    f[key].preparedBy=f[key].approvedBy
    assert.throws(f.apply,/visa|visé/)
    assert.deepEqual(f.writes,[])
  }
  const f=fixture()
  f.parties.details.buyers=' 27 ; '
  assert.deepEqual(f.review().errors,[])
  f.sale.stage='archived'
  assert.throws(f.apply,/dossier visé/)
  assert.deepEqual(f.writes,[])
})
