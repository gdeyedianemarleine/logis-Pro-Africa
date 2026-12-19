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
