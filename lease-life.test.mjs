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
