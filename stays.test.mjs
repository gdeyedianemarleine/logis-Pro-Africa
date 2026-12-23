import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {once} from 'node:events'
import './public/rent-months.js'
import './public/bilan-core.js'
import './public/stays-core.js'
import {application} from './server.mjs'

test('Séjours : nuits, saisons et chevauchements',()=>{
  const rates=[{propertyId:1,label:'Base',nightly:20000},{propertyId:1,label:'Fêtes',nightly:35000,rateStart:'2026-12-20',rateEnd:'2027-01-05',minNights:2}]
  const q=stayCore.quote(rates,{propertyId:1,arrival:'2026-12-18',departure:'2026-12-22',cleaning:5000,discount:1000});assert.deepEqual(q.lines,[{label:'Base',nightly:20000,nights:2},{label:'Fêtes',nightly:35000,nights:2}]);assert.equal(q.total,114000)
  assert.equal(stayCore.quote(rates.slice(1),{propertyId:1,arrival:'2027-01-04',departure:'2027-01-07'}).missing[0],'2027-01-06')
  const s=[{id:1,propertyId:1,arrival:'2026-12-10',departure:'2026-12-12',status:'Option'}],c={propertyId:1,arrival:'2026-12-12',departure:'2026-12-13'}
  assert.equal(stayCore.clash(s,[],c),null);assert.equal(stayCore.clash(s,[],{...c,arrival:'2026-12-11'}).kind,'stay');assert.equal(stayCore.clash([{...s[0],status:'Annulée'}],[],{...c,arrival:'2026-12-11'}),null);assert.equal(stayCore.clash([],[{propertyId:1,start:'2026-01-01',end:'2026-12-12'}],c).kind,'lease')
})
test('Revenus : encaissé dans l’année, chèque rejeté exclu, aucune règle fournie',()=>{
  const lease={id:1,propertyId:1,tenantId:9,start:'2025-01-01',end:'2027-12-31',rent:100000,dueDay:5},snap={owner:{id:5},lease,mandate:{commission:10}}
  const state={properties:[{id:1,name:'Villa',ownerId:5},{id:2,name:'Autre',ownerId:6}],contacts:[{id:5,name:'Bailleur'}],leases:[lease],caseFiles:[],payouts:[],taxRules:[],
    payments:[{id:1,leaseId:1,month:'2025-12',date:'2026-01-03',amount:100000,snapshot:snap},{id:2,leaseId:1,month:'2026-01',date:'2026-01-04',amount:100000,snapshot:snap},{id:3,leaseId:1,month:'2026-02',date:'2026-02-04',amount:100000,rejectedAt:'2026-02-10',snapshot:snap},{id:4,leaseId:1,month:'2026-12',date:'2027-01-02',amount:100000,snapshot:snap}],
    expenses:[{id:1,date:'2026-03-01',imputer:'Propriétaire',ownerId:5,amount:30000,category:'Travaux'},{id:2,date:'2026-03-01',imputer:'Agence',amount:9000}],stays:[{id:1,propertyId:1,upfrontPaid:20000,upfrontDate:'2025-12-30',balancePaid:50000,balanceDate:'2026-01-02',refund:5000,refundDate:'2026-01-03'}]}
  const r=stayCore.ownerYear(state,{ownerId:5,year:'2026',today:'2027-02-01'});assert.deepEqual([r.cash,r.expenses,r.commission,r.net,r.furnished],[200000,30000,20000,150000,45000]);assert.deepEqual(r.rules,[]);assert.equal(r.total,0);assert.equal(r.expenseRows.length,1)
  // Taux d’essai arbitraires, sans rapport avec un impôt réel.
  state.taxRules=[{id:1,taxYear:2026,label:'Essai',base:'Loyers encaissés',taxRate:50,taxCut:10,taxFrom:100000},{id:2,taxYear:2026,label:'Essai 2',base:'Loyers encaissés moins dépenses',taxRate:1.5,taxTo:100000,legalRef:'Essai',checkedOn:'2026-01-01'},{id:3,taxYear:2025,label:'Ancien',base:'Loyers encaissés',taxRate:1}]
  const x=stayCore.ownerYear(state,{ownerId:5,year:'2026',today:'2027-02-01'});assert.deepEqual(x.rules.map(l=>[l.part,l.amount,l.sourced]),[[80000,40000,false],[100000,1500,true]]);assert.equal(x.unsourced,1)
})
test('Séjours : contrôles du serveur, bail incompatible et absence en foncier',async()=>{
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))));http.listen(0,'127.0.0.1');await once(http,'listening')
  try{
    const base='http://127.0.0.1:'+http.address().port+'/api/',login=async space=>{const r=await fetch(base+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({space,login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})}),cookie=r.headers.get('set-cookie').split(';')[0]
      return async(method,path,data,want,re)=>{const x=await fetch(base+path,{method,headers:{cookie,...(data?{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()}:{})},body:data&&JSON.stringify(data)}),b=await x.json().catch(()=>null);assert.equal(x.status,want,JSON.stringify(b));if(re)assert.match(b.error,re);return b}}
    const call=await login('rental'),st=await call('GET','state?photos=0',null,200),ownerId=st.contacts.find(c=>c.role==='Propriétaire').id,tenantId=st.contacts.find(c=>c.role==='Locataire').id
    const home=await call('POST','properties',{name:'Studio essai',type:'Studio',address:'Rue 1',city:'Abidjan',rooms:1,rent:150000,ownerId},201),day=n=>stayCore.plus(new Date().toISOString().slice(0,10),n),good={propertyId:home.id,guest:'Awa',arrival:day(10),departure:day(13),status:'Option',upfront:20000}
    await call('POST','stays',good,422,/Aucun tarif/)
    const rate=await call('POST','stayRates',{propertyId:home.id,label:'Base',nightly:25000},201);await call('POST','stayRates',{propertyId:home.id,label:'Bis',nightly:1},409,/déjà un tarif/);await call('POST','stayRates',{propertyId:home.id,label:'Saison',nightly:30000,rateStart:day(12)},422,/début et la fin/)
    const s=await call('POST','stays',{...good,total:1},201);assert.equal(s.total,75000);assert.equal(s.nights,3);assert.match(s.reference,/^SEJ-/)
    await call('POST','stays',{...good,arrival:day(12),departure:day(14)},409,/déjà réservé/);await call('POST','stays',{...good,arrival:day(13),departure:day(14)},201);await call('POST','stays',{...good,arrival:day(20),departure:day(20)},422)
    // Prix convenu : figé même si le tarif change.
    await call('PUT','stayRates/'+rate.id,{nightly:99000},200);assert.equal((await call('PUT','stays/'+s.id,{status:'Confirmée'},200)).total,75000)
    await call('PUT','stays/'+s.id,{upfrontPaid:20000},422,/date de paiement/);await call('PUT','stays/'+s.id,{upfrontPaid:20000,upfrontDate:day(1),upfrontMethod:'Espèces'},422,/future/);await call('PUT','stays/'+s.id,{upfrontPaid:20000,upfrontDate:day(0),upfrontMethod:'Espèces'},200);await call('PUT','stays/'+s.id,{balancePaid:60000,balanceDate:day(0),balanceMethod:'Espèces'},422,/dépassent/)
    await call('PUT','stays/'+s.id,{status:'Arrivée'},422,/pas atteinte/);await call('DELETE','stays/'+s.id,null,409,/reçu un paiement/)
    const lease={propertyId:home.id,tenantId,start:day(5),end:day(300),rent:150000,deposit:0,advance:0,dueDay:5};await call('POST','leases',lease,409,/réservation meublée/)
    await call('PUT','stays/'+s.id,{status:'Annulée'},200);await call('PUT','stays/'+s.id,{status:'Confirmée'},409,/clos/);assert.equal((await call('PUT','stays/'+s.id,{refund:20000,refundDate:day(0)},200)).refund,20000)
    await call('POST','taxRules',{taxYear:2026,label:'Essai',base:'Loyers encaissés',taxRate:120},422);await call('POST','taxRules',{taxYear:2026,label:'Essai',base:'Autre',taxRate:1},422);assert.equal((await call('POST','taxRules',{taxYear:2026,label:'Essai',base:'Loyers encaissés',taxRate:1.5},201)).taxRate,1.5)
    // En foncier, rien n’est transmis ni accepté.
    const land=await login('land'),ls=await land('GET','state?photos=0',null,200);for(const k of ['stays','stayRates','taxRules']){assert.equal((ls[k]||[]).length,0);await land('POST',k,good,403)}
  }finally{http.closeAllConnections();http.close();app.close()}
})
