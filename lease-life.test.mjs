import assert from 'node:assert/strict'
import test from 'node:test'
import {lab} from './fixtures/portails-lab.mjs'
import {rentAt} from './lease-life.mjs'

const now=new Date().toISOString().slice(0,10),month=n=>{const d=new Date(now.slice(0,8)+'01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,10)},day=n=>new Date(Date.parse(now)+n*864e5).toISOString().slice(0,10)
async function base(call){
  const st=await call('GET','state?photos=0'),owner=st.contacts.find(c=>c.role==='Propriétaire').id
  const home=await call('POST','properties',{name:'Studio essai',type:'Studio',address:'Rue 1',city:'Abidjan',rooms:1,rent:50000,ownerId:owner},201),tenant=await call('POST','contacts',{name:'Locataire essai',role:'Locataire',phone:'0700000000'},201)
  const lease=await call('POST','leases',{propertyId:home.id,tenantId:tenant.id,start:month(-3),end:month(20),rent:50000,deposit:0,advance:0,dueDay:1},201)
  return {st,owner,home,tenant,lease}
}
test('Révision : préavis, indice, application et effet sur les loyers dus',()=>lab(async({login,open})=>{
  const call=await login('rental'),{lease,tenant}=await base(call),r={leaseId:lease.id,newRent:55000,revisedFrom:month(3),noticeDays:30,legalRef:'Clause 5 du bail',revisionState:'Préparée'}
  await call('POST','rentRevisions',{...r,revisedFrom:day(40).slice(0,8)+'02'},422);await call('POST','rentRevisions',{...r,indexName:'Indice'},422);await call('POST','rentRevisions',{...r,indexName:'Indice',indexOld:100,indexNew:120},422,/Expliquez/)
  const v=await call('POST','rentRevisions',{...r,indexName:'Indice saisi',indexOld:100,indexNew:110},201);assert.equal(v.indexedRent,55000);assert.equal(v.priorRent,50000)
  await call('PUT','rentRevisions/'+v.id,{revisionState:'Appliquée',noticeOn:now},409);await call('PUT','rentRevisions/'+v.id,{revisionState:'Notifiée',noticeOn:now,noticeDays:300},422,/préavis/)
  await call('PUT','rentRevisions/'+v.id,{revisionState:'Notifiée',noticeOn:now});await call('DELETE','rentRevisions/'+v.id,null,409);const done=await call('PUT','rentRevisions/'+v.id,{revisionState:'Appliquée'});assert.ok(done.appliedAt)
  await call('PUT','rentRevisions/'+v.id,{newRent:1},409)
  const s=await call('GET','state?photos=0'),t=s.rentTerms;assert.equal(t[lease.id+'/'+month(3).slice(0,7)],55000);assert.equal(t[lease.id+'/'+month(20).slice(0,7)],55000);assert.equal(t[lease.id+'/'+month(2).slice(0,7)],undefined);assert.equal(rentAt(s.rentRevisions,lease,month(2).slice(0,7)),50000)
  // Le serveur encaisse au nouveau montant, jamais plus.
  await call('POST','payments',{leaseId:lease.id,month:month(3).slice(0,7),amount:55001,date:now,method:'Espèces'},409);assert.equal((await call('POST','payments',{leaseId:lease.id,month:month(3).slice(0,7),amount:55000,date:now,method:'Espèces'},201)).amount,55000)
  await call('POST','payments',{leaseId:lease.id,month:month(-3).slice(0,7),amount:50001,date:now,method:'Espèces'},409)
  // Un mois déjà encaissé ne peut plus être révisé.
  const w=await call('POST','rentRevisions',{...r,newRent:60000,noticeDays:0},201);await call('PUT','rentRevisions/'+w.id,{revisionState:'Notifiée',noticeOn:now});await call('PUT','rentRevisions/'+w.id,{revisionState:'Appliquée'},409)
  const a=await call('POST','rental-access',{action:'invite',contact:tenant.id,days:30});assert.equal((await open('rent-portal',{token:a.token,code:a.code})).baux[0].loyer,50000)
}))
test('Compteurs, assurances, sinistres, procédure et immeuble',()=>lab(async({login,open})=>{
  const call=await login('rental'),{home,lease,owner,st}=await base(call)
  const m=await call('POST','meters',{propertyId:home.id,meterType:'Eau',meterNo:'E-1',unitPrice:235.5},201),read=(readOn,readValue,want=201)=>call('POST','meterReadings',{meterId:m.id,readOn,readValue},want)
  await read(day(-60),10.5);await read(day(-30),22);await read(day(-30),23,409);await read(day(-10),21,422);await read(day(-45),30,422);await read(day(2),40,422);await read(day(-45),15);await call('DELETE','meters/'+m.id,null,409)
  await call('POST','meters',{propertyId:home.id,meterType:'Eau',meterNo:'E-1'},409)
  const i=await call('POST','insurances',{propertyId:home.id,coverType:'Propriétaire',insurer:'Assureur essai',coverFrom:day(-100),coverTo:day(200)},201),c={propertyId:home.id,insuranceId:i.id,claimType:'Incendie',claimState:'À déclarer',happenedOn:day(-5)}
  await call('POST','claims',{...c,happenedOn:day(-150)},422,/ne couvrait pas/);await call('POST','claims',{...c,propertyId:st.properties[0].id},422);await call('POST','claims',{...c,claimState:'Déclaré'},422)
  const k=await call('POST','claims',c,201);await call('PUT','claims/'+k.id,{claimState:'Indemnisé',declaredOn:day(-4)},422);await call('PUT','claims/'+k.id,{claimState:'Indemnisé',declaredOn:day(-4),indemnity:100,settledOn:now})
  const p=await call('POST','procedures',{leaseId:lease.id,subject:'Expulsion',procedureState:'En cours'},201),act={procedureId:p.id,stepType:'Mise en demeure',stepOn:day(-3),nextOn:day(5)}
  await call('POST','procedureSteps',{...act,stepOn:day(1)},422);await call('POST','procedureSteps',{...act,nextOn:day(-4)},422);const s=await call('POST','procedureSteps',act,201);await call('PUT','procedures/'+p.id,{procedureState:'Terminée'},422)
  await call('PUT','procedures/'+p.id,{procedureState:'Terminée',closedOn:now});await call('POST','procedureSteps',act,409);await call('DELETE','procedureSteps/'+s.id,null,409)
  const b=await call('POST','buildings',{label:'Résidence essai',blocks:'Bâtiment A, Bâtiment B',floorCount:3},201),u={propertyId:home.id,buildingId:b.id,block:'Bâtiment A',level:'2e étage',door:'12'}
  await call('POST','unitPlaces',{...u,block:'Bâtiment C'},422);await call('POST','unitPlaces',{...u,level:'4e étage'},422);await call('POST','unitPlaces',u,201);await call('POST','unitPlaces',{...u,propertyId:st.properties[0].id},409);await call('POST','unitPlaces',u,409);await call('DELETE','buildings/'+b.id,null,409)
  // La rentabilité du portail n’apparaît que si tous les biens ont une valeur.
  const a=await call('POST','rental-access',{action:'invite',contact:owner,days:30}),see=()=>open('rent-portal',{token:a.token,code:a.code});assert.equal((await see()).rendement,null)
  const now2=await call('GET','state?photos=0');for(const x of now2.properties.filter(x=>x.ownerId===owner&&!(x.unitCount>1))){const o=now2.unitPlaces.find(q=>q.propertyId===x.id);await call(o?'PUT':'POST','unitPlaces'+(o?'/'+o.id:''),{propertyId:x.id,assetValue:10000000},o?200:201)}
  const w=await see();assert.equal(w.rendement.valeur,w.biens.length*10000000)
  // L’espace foncier n’atteint pas ces fiches.
  const land=await login('land');await land('POST','meters',{propertyId:home.id,meterType:'Gaz'},403)
}))
test('Appels de loyer et reçus par courriel : accord, date, doublon, paiement et chèque rejeté',async()=>{
  const {DatabaseSync}=await import('node:sqlite'),{createCourier}=await import('./courier.mjs'),{secretBox}=await import('./outbound.mjs'),{mime}=await import('./smtp.mjs')
  const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE audit(action TEXT,kind TEXT,id TEXT,actor TEXT)')
  let now=Date.parse('2026-03-01T09:00:00Z');const sent=[],me={login:'dir',name:'Direction'},pay=(id,month,amount)=>({id,leaseId:1,month,amount,date:'2026-03-01',receipt:'R-'+id,method:'Chèque',snapshot:{}})
  const lists={agency:[{id:1,name:'Agence',phone:'07'}],contacts:[{id:7,name:'Awa',role:'Locataire',email:'awa@exemple.ci'},{id:8,name:'Sans accord',role:'Locataire',email:'non@exemple.ci'}],properties:[{id:3,name:'Studio A'},{id:4,name:'Studio B'}],
    leases:[{id:1,tenantId:7,propertyId:3,start:'2026-01-01',end:'2026-12-31',rent:50000,dueDay:5},{id:2,tenantId:8,propertyId:4,start:'2026-01-01',end:'2026-12-31',rent:60000,dueDay:5}],payments:[pay(1,'2026-01',50000)],caseFiles:[],rentRevisions:[]}
  const c=createCourier(db,{list:k=>lists[k]||[],secrets:secretBox(),service:()=>'rental',clock:()=>now,transport:async()=>({alive:true,send:async m=>{sent.push(m);return {reply:'250 ok'}},close:async()=>{}})})
  await c.manage({action:'server',host:'smtp.exemple.ci',port:587,from:'a@cabinet.ci'},me);await c.manage({action:'allow',contacts:[7],purposes:['annonces'],source:'Bail'},me);await c.manage({action:'options',ahead:3,rules:{appel:true,quittance:true}},me)
  await c.tick();assert.equal(sent.length,0);now+=86400000;await c.tick();assert.equal(sent.length,0,'accord propre aux loyers')
  await c.manage({action:'allow',contacts:[7],purposes:['loyer'],source:'Bail'},me);await c.tick();await c.tick();assert.equal(sent.length,1);assert.equal(sent[0].to,'awa@exemple.ci');assert.match(sent[0].text,/mars 2026/);assert.match(sent[0].text,/50 000 FCFA/);assert.match(sent[0].text,/05\/03\/2026/)
  // Le reçu d’un nouveau paiement part cinq minutes après, avec un PDF ; l’ancien paiement jamais.
  lists.payments.push(pay(2,'2026-03',50000));await c.tick();assert.equal(sent.length,1);now+=6*60000;await c.tick();assert.equal(sent.length,2);assert.match(sent[1].file.data.toString('latin1'),/^%PDF/);await c.tick();assert.equal(sent.length,2)
  const m=mime({from:'a@cabinet.ci',...sent[1]});assert.match(m.data,/multipart\/mixed/);assert.match(m.data,/filename="recu-R-2\.pdf"/)
  // Mois réglé entre la préparation et le départ, ou accord retiré : rien ne part.
  now=Date.parse('2026-04-02T09:00:00Z');lists.payments.push(pay(3,'2026-04',50000));await c.tick();now+=6*60000;await c.manage({action:'disallow',contact:7,purpose:'loyer'},me);await c.tick();assert.equal(sent.length,2)
})
test('Pièces d’un litige : contenu contrôlé, absent de l’état, conservé à la clôture',()=>lab(async({login})=>{
  const call=await login('rental'),{lease}=await base(call),p=await call('POST','procedures',{leaseId:lease.id,subject:'Loyers impayés',procedureState:'En cours'},201),other=await call('POST','procedures',{leaseId:lease.id,subject:'Autre',procedureState:'En cours'},201),s=await call('POST','procedureSteps',{procedureId:other.id,stepType:'Audience',stepOn:now},201)
  const url=(type,b)=>'data:'+type+';base64,'+Buffer.from(b).toString('base64'),pdf=url('application/pdf','%PDF-1.4 jugement'),add=(more,want=201)=>call('POST','procedurePapers',{procedureId:p.id,paperName:'Jugement',paperFile:pdf,...more},want)
  await add({paperFile:url('application/pdf','<html>')},422);await add({paperFile:url('text/html','%PDF-')},422);await add({paperFile:url('image/png',Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),Buffer.alloc(900*1024)]))},422);await add({stepId:s.id},422);await add({paperName:'../x'},422)
  const x=await add({});assert.equal((await call('GET','procedurePapers/'+x.id)).paperFile,pdf);const st=await call('GET','state');assert.deepEqual(st.procedurePapers.map(v=>[v.paperName,v.paperFile,v.addedAt]),[['Jugement',undefined,now]])
  await call('PUT','procedurePapers/'+x.id,{paperName:'Autre'},409);const y=await add({paperName:'Brouillon'});await call('DELETE','procedurePapers/'+y.id)
  await call('PUT','procedures/'+p.id,{procedureState:'Terminée',closedOn:now});await call('DELETE','procedurePapers/'+x.id,null,409)
  await (await login('land'))('POST','procedurePapers',{procedureId:p.id,paperName:'X',paperFile:pdf},403)
}))
test('QR d’un document locatif : émission, vérification publique, évolution et refus',()=>lab(async({login,open})=>{
  const call=await login('rental'),{lease,tenant}=await base(call),seal=(kind,ref,want)=>call('POST','rental-seal',{kind,ref},want),a=await seal('leases',lease.id)
  assert.match(a.token,/^\d+\.[a-f0-9]{32}$/);assert.equal((await seal('leases',lease.id)).token,a.token)
  const see=async t=>(await call('GET','verify-document/'+t)),v=await see(a.token)
  assert.deepEqual([v.document,v.reference,v.commune,v.signature,v.evolution],['Contrat de bail','BAIL-'+lease.start.slice(0,4)+'-'+String(lease.id).padStart(4,'0'),'Abidjan','valide',false]);assert.ok(!JSON.stringify(v).includes(tenant.name)&&!/50000/.test(JSON.stringify(v)))
  await call('PUT','leases/'+lease.id,{notes:'Avenant'});assert.equal((await see(a.token)).evolution,true);assert.notEqual((await seal('leases',lease.id)).token,a.token)
  await seal('payments',1,422);await seal('leases',99999,404);await seal('lots',1,403)
  const r=await call('POST','rentRevisions',{leaseId:lease.id,newRent:60000,revisedFrom:month(3),noticeDays:0,legalRef:'Clause',revisionState:'Préparée'},201);assert.ok((await seal('rentRevisions',r.id)).none);await call('PUT','rentRevisions/'+r.id,{revisionState:'Notifiée',noticeOn:now});assert.ok((await seal('rentRevisions',r.id)).token)
  await (await login('land'))('POST','rental-seal',{kind:'leases',ref:1},403)
}))
