import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {application} from './server.mjs'

const today='2026-08-01', lot={id:11,developmentId:42}
const query={city:'Grand-Lahou',project:'Projet',blockMode:'Numéroté',block:'B',lot:'001',asked:today,result:'Candidats à examiner'}
const rights={service:'CPFH',requester:'Bureau',power:'M1',individual:'T1',mother:'T0',response:'État individuel',answer:'T1'}
const review=(type,details,files)=>caseTools.review(caseTools.find(type),details,{record:lot,today,state:{caseFiles:files},nextDate:'2027-01-01'})
const file=(caseType,details,id=1)=>({id,caseType,linkedId:lot.id,stage:'approved',details,nextDate:'2026-09-01'})
test('GEO011/014/020 • conserver les sources de chaque candidat, suspendre les dossiers liés à échéance',()=>{
 const request=file('cadQuery',query)
 const items=['Écarté','Retenu pour étude'].map((decision,i)=>({...query,request:1,decision,source:'Réf '+i,reason:'Motif '+i}))
 assert.doesNotMatch(logisCadastre.query({...query,seller:'Nom du vendeur',phone:'12345'}),/vendeur|12345/)
 for(const [i,c] of items.entries()){
   const report=review('cadCandidate',c,[request])
   assert.deepEqual(report.errors,[])
   assert.equal(report.metrics['Source du candidat'],'Réf '+i)
   assert.equal(report.metrics['Décision motivée'],c.decision+' · Motif '+i)
 }
 const files=[request,file('cadCandidate',items[1],2),{...file('salesOption',{others:'11,15'},3),linkedId:9},
   {...file('salesOffer',{},4),linkedId:92}]
 assert.equal(logisCadastre.dependencies(files,today).size,0)
 request.nextDate=today
 assert.deepEqual([...logisCadastre.dependencies(files,today)],[2,3])
 assert.match(review('cadCandidate',items[1],files).errors.join(),/échue/)
 assert.ok(logisOptionLock(lot,files,today).some(x=>x.includes('renouveler')))
})
test('EX164–165 et GEO016–019 • ne pas transformer une consultation SIGFU ou un titre mère en droit individuel',()=>{
 const holds=(type,d)=>logisCadastre.holds(lot,[file(type,d)],today)
 assert.ok(holds('urbanCheck',{result:'Aucun résultat'}).length)
 assert.ok(holds('urbanCheck',{result:'Divergence'}).length)
 for(const response of ['Capture du portail','État sur titre mère','En attente'])
   assert.ok(holds('cadRights',{...rights,response}).length)
 assert.ok(holds('cadRights',{...rights,answer:'T0'}).length)
 for(const key of ['service','requester','power','individual'])
   assert.ok(review('cadRights',{...rights,[key]:''},[]).errors.length)
 assert.equal(holds('cadRights',rights).length,0)
 assert.match(holds('cadRights',{...rights,restriction:'Opposition',lawyer:'Service A'}).join(),/juriste/)
})
test('EX199 • avis rural actif et visé, pas de substitution d’un autre programme',()=>{
 const rural={id:42,regime:'Rural'}
 const blocked=rows=>logisCadastre.ruralHold(rural,rows)
 const permit={...file('ruralRights',{opinion:'Avis 17',objection:'Aucune'}),linkedId:42}
 assert.equal(blocked([]),true)
 assert.equal(blocked([{...permit,linkedId:41}]),true)
 assert.equal(blocked([{...permit,stage:'review'}]),true)
 assert.equal(blocked([{...permit,details:{objection:'Aucune'}}]),true)
 assert.equal(blocked([permit]),false)
 assert.equal(blocked([permit,{...permit,stage:'draft'}]),false)
 assert.equal(logisCadastre.ruralHold({id:42,regime:'Urbain'},[{...permit,stage:'draft'}]),false)
})
test('EX175–176 et GEO019 • mainlevée nominative contrôlée via HTTP par un second responsable',async t=>{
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
 const target=await admin('POST','lots',{developmentId:p.id,number:'007',area:500,status:'Disponible',price:50000,usageType:'Commercialisable'},201)
 const submit=(caseType,details)=>admin('POST','caseFiles',{caseType,linkedId:target.id,stage:'review',
    nextDate:'2099-01-01',evidence:'E-15',details},201)
 const approve=c=>manager('PATCH','caseFiles/'+c.id,{stage:'approved',expectedRevision:c.revision})
 const restriction=await approve(await submit('cadRights',{...rights,restriction:'Sûreté',lawyer:'J1'}))
 const held=async()=>Boolean((await admin('GET','state')).lots.find(l=>l.id===target.id).held)
 assert.equal(await held(),true)
 const close=status=>admin('PATCH','caseFiles/'+restriction.id,{stage:'archived',closure:'Preuve #12',expectedRevision:restriction.revision},status)
 assert.match((await close(409)).error,/mainlevée/)
 const release=await submit('urbanDeed',{deposit:'R1',acd:'Acte présenté',reference:'ACD',issued:'2020-01-01',holder:'A',
    area:500,charge:'Mainlevée vérifiée',proof:'P1',releaseFor:restriction.id,publication:'Dépôt'})
 assert.match((await close(409)).error,/mainlevée/)
 await approve(release)
 assert.equal(await held(),true)
 await close(200)
 assert.equal(await held(),false)
})
