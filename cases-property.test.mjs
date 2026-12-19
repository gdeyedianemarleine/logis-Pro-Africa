import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-property.js'

const record={id:1,name:'Villa',area:100,propertyId:5,rent:120000,advance:120000,start:'2026-01-01',end:'2026-12-31'}
const state={caseFiles:[],properties:[{id:5,type:'Villa'}],lots:[{id:1,number:'A',area:300,developmentId:1},{id:2,number:'B',area:600,developmentId:1}]}
const row=(caseType,details,linkedId=1,id=12)=>({id,caseType,linkedId,stage:'approved',details})
const evaluate=(type,data,extra={},stage='approved')=>caseTools.review(caseTools.find(type),data,{id:99,stage,today:'2026-12-19',record,state:{...state,...extra}})
const ok=(...args)=>{
  const result=evaluate(...args)
  assert.deepEqual(result.errors,[])
  return result.metrics
}
const bad=(pattern,...args)=>assert.match(evaluate(...args).errors.join(' '),pattern)
const amount=value=>Number(value.replace(/[^0-9-]/g,''))

test('Registre des contrôles de patrimoine, travaux, baux et charges',()=>{
  assert.equal(logisCases.length,33)
  assert.equal(new Set(logisCases.map(x=>x.id)).size,33)
  for(const d of logisCases){
    assert.equal(new Set(d.fields.map(([k])=>k)).size,d.fields.length)
    assert.ok([7,14,19,20].includes(d.module))
    assert.ok(evaluate(d.id,{}).errors.length)
  }
})

test('EX121–128, EX139 · unicité de porte par bâtiment, annexe incluse, surfaces',()=>{
  const d={site:'Cour',building:'A',door:'01',entrance:'Sud',use:'Villa basse',bedrooms:2,toilets:1,built:90,living:70,basis:'Bâtie'}
  const ctx={caseFiles:[row('unitAddress',d,9)]}
  bad(/porte/, 'unitAddress',{...d,building:' a ',floor:'RDC'},ctx)
  assert.equal(ok('unitAddress',{...d,building:'B'},ctx).Chambres,'2')
  bad(/plain-pied/,'unitAddress',{...d,floor:'1'})
  const annex={reference:'G1',kind:'Garage',mode:'Inclus'}
  assert.match(ok('unitAnnex',annex).Disponibilité,/Incluse/)
  bad(/annexe/,'unitAnnex',{...annex,separateLease:3})
  bad(/répartir/,'unitSplit',{first:45,second:50})
  ok('unitSplit',{first:45,second:50,common:5})
})
test('EX129–135 · inventaire, compteur partagé et remplacement, forage et vidange',()=>{
  const equipment={item:'Ventilateur',inventory:'V01',checked:'2026-03-10'}
  bad(/inventaire/,'unitEquipment',equipment,{caseFiles:[row('unitEquipment',equipment,4)]})
  const supply={network:'CIE',meter:'C10',effective:'2026-01-01'}
  assert.equal(ok('unitSupply',supply,{caseFiles:[row('unitSupply',supply,4)]})['Biens référencés sur ce compteur'],'2')
  bad(/index/,'unitSupply',{...supply,network:'SODECI',oldMeter:'A'})
  ok('unitSupply',{...supply,network:'SODECI',oldMeter:'A',lastIndex:0})
  ok('unitSupply',{network:'Forage',effective:'2026-01-01'})
  const result=ok('unitSiteVisit',{observed:'2026-06-01',access:'Difficile',water:'Signalée',last:'2026-05-01',interval:31})
  assert.equal(result['Prochaine vidange'],'2026-06-01')
  assert.match(result['Exposition aux eaux'],/sans valeur/)
})
test('EX136, EX140, EX399 · fermetures superposées déduites une seule fois',()=>{
  const one={start:'2026-01-02',end:'2026-01-07',reason:'Réfection'}
  const two={...one,start:'2026-01-05',end:'2026-01-10'}
  const ctx={caseFiles:[row('chargeClosure',one)]}
  assert.equal(ok('chargeClosure',two,ctx)['Jours fermés cumulés'],'9')
  ctx.caseFiles.push(row('chargeClosure',two,1,13))
  ctx.leases=[{propertyId:1,start:'2026-01-01',end:'2026-01-05'}]
  assert.deepEqual(Object.values(ok('unitVacancy',{start:'2026-01-01',end:'2026-01-31'},ctx)),['9 j','1 j','21 j'])
})
test('EX261–267, EX272, EX276–277 · lots, visa, attachement unique et réserve datée',()=>{
  const d={section:'Est',lots:'A, B',reference:'A1',work:'Voirie',planned:50,measured:30,validated:20}
  ok('siteMeasurement',d)
  bad(/lot/,'siteMeasurement',{...d,lots:'A, C'})
  const ctx={caseFiles:[row('siteMeasurement',d)]}
  bad(/attachement/,'siteMeasurement',d,ctx)
  bad(/visa/,'siteMeasurement',{...d,reference:'A2'},ctx)
  const m=ok('siteMeasurement',{...d,reference:'A2',visa:'V',order:'OS'},ctx)
  assert.equal(m['Cumul mesuré'],'60 m')
  const r={section:'Est',received:'2026-03-01',water:'Réseau de rue',power:'Poteaux posés',drain:'Défaut constaté',defect:'Affaissement'}
  assert.deepEqual(Object.values(ok('siteReception',r)).slice(0,2),['Non','Non'])
  bad(/levée/,'siteReception',{...r,cleared:'2026-04-01'})
})
test('EX269–271 · cycle à trois tâches et devis incomplet',()=>{
  const d={task:'A',depends:'B',weather:1,other:0}
  bad(/circulaire/,'siteTask',d,{caseFiles:[row('siteTask',{task:'B',depends:'C'}),row('siteTask',{task:'C',depends:'A'})]})
  assert.equal(ok('siteComparison',{item:'Béton',quantity:10,priceA:20})['Offre B'],'Non chiffré')
})
test('EX273–275, EX278–279 · retenue, paiement net, répartition sans double compte',()=>{
  const d={contract:'M',reference:'Sit1',gross:1000000,paid:300000,rate:5,clause:'Art 2'}
  assert.deepEqual(Object.values(ok('sitePayment',d)).map(amount),[50000,300000,650000])
  bad(/clause/,'sitePayment',{...d,clause:''})
  const release={contract:'M',reference:'Sit1',visa:'V1'}
  const ctx={caseFiles:[row('sitePayment',d)]}
  ok('siteRelease',release,ctx)
  ctx.caseFiles.push(row('siteRelease',release))
  bad(/déjà/,'siteRelease',release,ctx)
  const invoice={invoice:'Ref',amount:900}
  assert.deepEqual(Object.values(ok('siteAllocation',invoice)).slice(1).map(amount),[300,600])
  bad(/ventilée/,'siteAllocation',invoice,{caseFiles:[row('siteAllocation',invoice)]})
})
test('EX361–369 · plafonds distincts, prorata, franchise et avance déjà affectée',()=>{
  const d={profile:'Habitation plafonnée',version:'V1',advance:240000,deposit:240000}
  ok('leaseEntryPolicy',d)
  bad(/avance/,'leaseEntryPolicy',{...d,advance:360000})
  bad(/dépôt/,'leaseEntryPolicy',{...d,deposit:360000})
  ok('leaseEntryPolicy',{...d,profile:'Professionnel',deposit:360000},{properties:[{id:5,type:'Commerce'}]})
  bad(/Justificatif/,'leaseEntryCost',{item:'Dossier',recipient:'Agence',basis:'Forfait',amount:5000})
  const term={period:'2026-01-01',occupied:15,basis:'30 jours',waived:'Non',charges:5000,prepaid:60000}
  const m=ok('leaseTermCheck',term)
  assert.equal(amount(m['Loyer proratisé']),60000)
  assert.equal(amount(m['Solde à appeler']),5000)
  assert.equal(amount(ok('leaseTermCheck',{...term,waived:'Oui',prepaid:0})['Solde à appeler']),5000)
  bad(/terme/,'leaseTermCheck',term,{caseFiles:[row('leaseTermCheck',term)]})
  bad(/Avance/,'leaseTermCheck',{...term,period:'2026-02-01',occupied:30,prepaid:120000},{caseFiles:[row('leaseTermCheck',term)]})
})
test('EX370–372, EX374–377 · contrat, révision, sous-location, index et départ',()=>{
  bad(/reçu/,'leaseRegistration',{signed:'2026-01-03',registered:'2026-01-04'})
  bad(/prématurée/,'leaseRevision',{eligible:'2026-09-01',effective:'2026-08-31',rent:140000,agreement:'X'})
  bad(/autorisation/,'leaseSublet',{subtenant:'X',status:'En attente'})
  bad(/recul/,'leaseCondition',{tenantNote:'RAS',ownerNote:'RAS',meter:'M',initial:30,final:29})
  assert.equal(ok('leaseNotice',{received:'2026-10-01',departure:'2026-12-31'})['Vacance prévisionnelle'],'2027-01-01')
})
test('EX378–380 · usure, justification et plafond des deux restitutions',()=>{
  const ctx={deposits:[{leaseId:1,amount:100000}]}
  const d={kind:'Usure admise',cost:10000,first:40000,second:60000}
  ok('leaseRefundPlan',d,ctx)
  bad(/dépassent/,'leaseRefundPlan',{...d,second:60001},ctx)
  bad(/justificatif/,'leaseRefundPlan',{...d,kind:'Dommage imputé'},ctx)
})
test('EX381–387 · détection des chevauchements, part vacante et crédit',()=>{
  const d={start:'2026-01-01',end:'2026-01-30',main:1000,privateTotal:850,threshold:10,meter:'M'}
  const m=ok('chargeReading',d)
  assert.equal(m['Consommation commune'],'150')
  assert.match(m.Inspection,/fuite/)
  bad(/recoupe/,'chargeReading',d,{caseFiles:[row('chargeReading',d)]})
  assert.deepEqual(Object.values(ok('chargeOccupancy',{...d,bill:30000,occupied:15,provisions:20000})).map(amount),[15000,15000,0,5000])
  bad(/absent/,'chargeGuard',{invoice:'G',amount:10000,served:'5'})
})
test('EX389–398 · garantie, service refusé, contestation et sinistre partagé',()=>{
  bad(/origine/,'chargeTicket',{reference:'T',reported:'2026-01-01',priority:'Critique',prior:'P'})
  const d={budget:10000,bill:12000,service:'Accepté',advance:3000,disputed:1000,responsibility:'Validée'}
  bad(/accord/,'chargeContractor',d)
  bad(/bloqué/,'chargeContractor',{...d,service:'Refusé',approval:'A'})
  assert.deepEqual(Object.values(ok('chargeContractor',{...d,approval:'A'})).map(amount),[8000,1000,11000])
  const incident={reference:'S',event:'2026-01-01',loss:10000,payment:6000,expert:'2026-01-05'}
  const m=ok('chargeClaim',incident,{caseFiles:[row('chargeClaim',incident,2)]})
  assert.equal(m['Biens concernés'],'2')
  assert.equal(m.Expertise,'Rapport attendu')
  assert.equal(amount(m['Reste non couvert']),4000)
})

test('EX138 et EX373 · fusion et bailleur préservent les affectations historiques',()=>{
  const merge={second:5,target:'AB',effective:'2026-03-01',visa:'V'}
  const leases=[{id:3,propertyId:5,end:'2026-02-28'}]
  assert.match(ok('unitMerge',merge,{leases})['Baux conservés'],/Bail 3 sur local 5/)
  bad(/bail/,'unitMerge',{...merge,effective:'2026-02-28'},{leases})
  bad(/distinct/,'unitMerge',{...merge,second:1})
  const data={properties:[{id:5,ownerId:8}],contacts:[{id:9,role:'Propriétaire'}],payments:[
    {leaseId:1,month:'2026-01',amount:500,date:'2026-06-20',snapshot:{owner:{id:7}}},
    {leaseId:1,month:'2026-05',amount:300,snapshot:{owner:{id:8}}}
  ]}
  const copy=structuredClone(data)
  const change={owner:9,effective:'2026-03-01',deed:'A'}
  const history=ok('leaseLandlordChange',change,data)['Loyers des mois antérieurs par bailleur']
  assert.match(history,/7 · 500/)
  assert.doesNotMatch(history,/300/)
  bad(/distinct/,'leaseLandlordChange',{...change,owner:8},data)
  assert.deepEqual(data,copy)
})
test('EX268 · ouverture puis fermeture datée d’un accès',()=>{
  const path={code:'A',effective:'2026-01-01',status:'Ouvert',route:'Nord'}
  const closed={code:'a',effective:'2026-01-02',status:'Fermé'}
  const caseFiles=[row('siteAccess',path)]
  ok('siteAccess',path)
  bad(/ouverture/,'siteAccess',closed)
  ok('siteAccess',closed,{caseFiles})
  caseFiles.push(row('siteAccess',closed,1,13))
  assert.deepEqual(logisSiteRoutes(caseFiles,1,path.effective),[path])
  assert.deepEqual(logisSiteRoutes(caseFiles,1,closed.effective),[])
})

test('EX130–132 · remplacement lié au dernier compteur et décompte des compteurs partagés',()=>{
 const old={network:'CIE',meter:'M',effective:'2026-01-01'}
 const replacement={network:'CIE',meter:'N',effective:'2026-03-01',oldMeter:'M',lastIndex:32}
 const ctx={caseFiles:[row('unitSupply',old)]}
 ok('unitSupply',replacement,ctx)
 bad(/actuellement/,'unitSupply',{...replacement,oldMeter:'X'},ctx)
 const shared={caseFiles:[row('unitSupply',old,3),row('unitSupply',replacement,3,13)]}
 assert.equal(ok('unitSupply',{...old,effective:'2026-02-01'},shared)['Biens référencés sur ce compteur'],'2')
  assert.equal(ok('unitSupply',{...old,effective:'2026-04-01'},shared)['Biens référencés sur ce compteur'],'1')
})
test('EX365–369, EX371–372 · période partielle, avances, frais et avenants successifs',()=>{
 const d={period:'2026-02-01',occupied:15,basis:'Jours calendaires',waived:'Non',charges:0,prepaid:0}
 const ctx={record:{...record,start:'2026-02-15',advance:undefined},state,today:'2026-07-01',stage:'approved'}
 const check=patch=>caseTools.review(caseTools.find('leaseTermCheck'),{...d,...patch},ctx).errors
 assert.ok(check({}).length)
 assert.deepEqual(check({occupied:14}),[])
 assert.ok(check({occupied:14,prepaid:1}).length)
 const cost={item:'Dossier',recipient:'Agence',basis:'Forfait',amount:5000,receipt:'R'}
 bad(/déjà/,'leaseEntryCost',cost,{caseFiles:[row('leaseEntryCost',cost)]})
 const amendment={eligible:'2026-01-01',effective:'2026-04-01',rent:150000,agreement:'V1'}
 const revisions={caseFiles:[row('leaseRevision',amendment)]}
 bad(/inédit/,'leaseRevision',amendment,revisions)
 const metrics=ok('leaseRevision',{...amendment,rent:180000,effective:'2026-12-25',agreement:'V2'},revisions)
 assert.equal(amount(metrics['Écart mensuel']),30000)
 assert.equal(amount(metrics['Loyer simulé aujourd’hui']),150000)
})
test('EX378, EX391–395 · dommages, historique de garantie et excédent d’avance',()=>{
 bad(/absence/,'leaseRefundPlan',{kind:'Sans dommage',cost:10,first:0,second:0},{deposits:[{leaseId:1,amount:1000}]})
 const ticket={reference:'T1',reported:'2026-04-01',priority:'Critique'}
 bad(/origine/,'chargeTicket',{...ticket,reference:'T2',prior:'T1',reported:'2026-03-01'},{caseFiles:[row('chargeTicket',ticket)]})
 const m=ok('chargeContractor',{budget:10000,bill:10000,service:'Accepté',advance:8000,disputed:4000,responsibility:'Validée'})
 assert.equal(amount(m['Avance à régulariser']),2000)
 assert.equal(amount(m['Reste fournisseur']),0)
})

test('EX136, EX138 · blocage d’un bail sur fermeture ou fusion approuvée, bornes incluses',()=>{
  const closure=row('chargeClosure',{start:'2026-04-01',end:'2026-04-07'})
  const merge=row('unitMerge',{effective:'2026-05-01',second:2},1,13)
  const check=(propertyId,start,end,files=[closure,merge])=>logisLeaseConflicts({propertyId,start,end},files)
  assert.match(check(1,'2026-03-01','2026-04-01')[0],/fermé/)
  assert.match(check(1,'2026-04-07','2026-04-15')[0],/fermé/)
  assert.deepEqual(check(1,'2026-04-08','2026-04-30'),[])
  for(const id of [1,2])assert.match(check(id,'2026-04-08','2026-05-01')[0],/fusion/)
  assert.deepEqual(check(3,'2026-01-01','2026-12-31'),[])
  for(const stage of ['review','draft','archived'])assert.deepEqual(check(1,'2026-01-01','2026-12-31',[{...closure,stage},{...merge,stage}]),[])
  const address={site:'A',building:'B'}
  bad(/bâtiment/,'unitMerge',{second:5,target:'AB',effective:'2026-03-01',visa:'OK'},{caseFiles:[row('unitAddress',address),row('unitAddress',{...address,site:'X'},5,13)]})
})
test('EX121–126, EX129, EX133 · entrée commune, échéances du parking et matériels',()=>{
  const d={site:'Cour',building:'A',door:'01',entrance:'Sud',use:'Logement',bedrooms:2,toilets:1,built:90,living:70,basis:'Bâtie'}
  const ctx={caseFiles:[row('unitAddress',d,9)]}
  assert.equal(ok('unitAddress',{...d,building:'B'},ctx)['Unités sur cette entrée'],'2')
  assert.equal(ok('unitAddress',{...d,site:'Autre'},ctx)['Unités sur cette entrée'],'1')
  const parking={reference:'P',kind:'Parking',mode:'Location séparée',separateLease:7}
  const leases=[{id:7,propertyId:2,start:'2026-01-01',end:'2026-12-31',dueDay:12,rent:10000}]
  assert.match(ok('unitAnnex',parking,{leases})['Échéancier indépendant'],/le 12/)
  bad(/déjà/,'unitAnnex',parking,{leases,caseFiles:[row('unitAnnex',parking,5)]})
  const item={inventory:'A',serial:'S',item:'Ventilateur',checked:'2026-02-01'}
  bad(/série/,'unitEquipment',{...item,inventory:'B'},{caseFiles:[row('unitEquipment',item,9)]})
  bad(/vidange/,'unitSiteVisit',{observed:'2026-01-01',access:'Difficile',water:'Signalée',last:'2026-02-01',interval:30})
})
test('EX137, EX377 · vacance prévisionnelle et date libre après travaux contigus',()=>{
  const ctx={caseFiles:[row('chargeClosure',{start:'2026-09-08',end:'2026-09-09'},5),row('chargeClosure',{start:'2026-08-25',end:'2026-09-07'},5,13)]}
  const result=ok('leaseNotice',{received:'2026-07-01',departure:'2026-08-31'},ctx)
  assert.equal(result['Vacance prévisionnelle'],'2026-09-01')
  assert.equal(result['Première date hors travaux'],'2026-09-10')
})
test('EX362, EX366–369, EX372 · échéance unique, avance, version archivée et révision en cours de mois',()=>{
  const policy={version:'V1',advance:0,deposit:0,profile:'Habitation plafonnée'}
  bad(/version/,'leaseEntryPolicy',{...policy,version:'V2'},{caseFiles:[{...row('leaseEntryPolicy',policy),stage:'archived',approvedBy:'Manager'}]})
  const term={period:'2026-04-01',occupied:30,basis:'Jours calendaires',waived:'Non',charges:0,prepaid:120000}
  const context={record:{...record,dueDay:7},state,today:'2026-06-01',stage:'approved'}
  const check=()=>caseTools.review(caseTools.find('leaseTermCheck'),term,context)
  assert.equal(check().metrics.Échéance,'2026-04-07')
  assert.equal(check().metrics.Terme,'BAIL-1-2026-04')
  assert.equal(amount(check().metrics['Solde à appeler']),0)
  const revision=row('leaseRevision',{effective:'2026-04-16',rent:180000})
  assert.equal(amount(ok('leaseTermCheck',term,{caseFiles:[revision]})['Loyer proratisé']),150000)
  bad(/calendaire/,'leaseTermCheck',{...term,basis:'30 jours'},{caseFiles:[revision]})
})
test('EX373 · mutation en milieu de mois et anciens reçus payés tardivement',()=>{
  const d={owner:9,effective:'2026-03-16',deed:'M'}
  const data={properties:[{id:5,ownerId:8}],contacts:[{id:9,role:'Propriétaire'}],payments:[
    {leaseId:1,month:'2026-03',date:'2026-04-15',amount:500,snapshot:{owner:{id:8}}},
    {leaseId:1,month:'2026-03',date:'2026-04-16',amount:300,snapshot:{owner:{id:9}}}
  ]}
  const m=ok('leaseLandlordChange',d,data)
  assert.match(m['Mois de mutation selon les reçus'],/8 · 500.*9 · 300/)
  assert.match(m['Prorata de mutation'],/convention/)
  bad(/acte/,'leaseLandlordChange',d,{...data,caseFiles:[row('leaseLandlordChange',{...d,owner:7,effective:'2026-02-01'})]})
})
test('EX384–385, EX388–390 · jours de bail, bonne porte, délai d’urgence et créneau',()=>{
  const ctx={leases:[{id:2,propertyId:1,start:'2026-01-01',end:'2026-01-05'}],caseFiles:[row('unitAddress',{site:'S',building:'B',door:'08'})]}
  const ticket={reference:'T1',reported:'2026-01-01',priority:'Critique',leaseId:2,slot:'14h'}
  bad(/bail/,'chargeTicket',{...ticket,leaseId:3},ctx)
  bad(/bail/,'chargeTicket',{...ticket,reported:'2026-01-06'},ctx)
  const m=ok('chargeTicket',ticket,ctx)
  assert.equal(m.Porte,'S / B / RDC / 08')
  assert.equal(m.Accès,'14h')
  assert.equal(m['Date cible indicative'],ticket.reported)
  bad(/jours/,'chargeOccupancy',{start:'2026-01-01',end:'2026-01-30',occupied:6,bill:30000,provisions:0},ctx)
})
