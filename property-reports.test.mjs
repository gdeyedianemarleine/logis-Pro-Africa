import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-property.js'
import './public/property-reports.js'

test('EX400 · carnet anonymisé même si les champs contiennent des données privées',()=>{
  const data={properties:[{id:2,name:'Secret'}],tickets:[
    {propertyId:2,title:'Secret',notes:'Secret',category:'Plomberie',priority:'Secret',date:'2026-02-01',technician:'Secret',resolvedDate:'Secret'},
    {propertyId:2,status:'Secret',category:'Secret'},
    {propertyId:4,category:'Sécurité'}
  ]}
  const html=propertyReports.maintenance(data,2)
  assert.match(html,/Plomberie/)
  assert.match(html,/2026-02-01/)
  assert.doesNotMatch(html,/Secret|Sécurité/)
  assert.throws(()=>propertyReports.maintenance(data,4))
  assert.throws(()=>propertyReports.maintenance({properties:data.properties},2))
})

test('EX280 · quantités cumulées, dernière situation financière, accès ouverts seulement',()=>{
  const caseFiles=[]
  function add(caseType,details,linkedId=1,stage='approved'){
    caseFiles.unshift({id:caseFiles.length+1,caseType,details,linkedId,stage})
  }
  const measure={section:'<script>',work:'Voirie',planned:80,measured:10,validated:7}
  add('siteMeasurement',measure)
  add('siteMeasurement',measure)
  add('siteMeasurement',measure,2)
  add('siteMeasurement',measure,1,'review')
  add('sitePayment',{reference:'Ancienne',contract:'A',gross:200,paid:50,rate:5})
  add('sitePayment',{reference:'Récente',contract:'A',gross:500,paid:350,rate:5})
  add('siteAccess',{code:'A',route:'Nord',effective:'2026-01-01',status:'Ouvert'})
  add('siteAccess',{code:'A',effective:'2026-01-02',status:'Fermé'})
  add('siteAccess',{code:'B',route:'Sud',effective:'2026-01-01',status:'Ouvert'})
  const data={developments:[{id:1,name:'Projet'}],caseFiles}
  const html=propertyReports.works(data,1,'2026-01-02')
  assert.match(html,/20 m.*14 m/)
  assert.match(html,/Récente.*500.*350.*25/)
  assert.match(html,/Sud/)
  assert.doesNotMatch(html,/Nord|Ancienne|<script>/)
  assert.throws(()=>propertyReports.works({developments:data.developments},1,'2026-01-02'))
})
test('EX399, EX400 · travaux sans double compte et données privées hors carnet',()=>{
  const closure=(start,end)=>({caseType:'chargeClosure',stage:'approved',linkedId:2,details:{start,end,reason:'SECRET'}})
  const html=propertyReports.maintenance({properties:[{id:2}],tickets:[
    {propertyId:2,date:'2026-02-02',status:'Ouvert',priority:'Urgente',resolvedDate:'2026-04-01',title:'SECRET',notes:'SECRET'},
    {propertyId:2,date:'2026-01-03',status:'Terminé',resolvedDate:'2026-01-02',technician:'SECRET'}],
    caseFiles:[closure('2026-01-04','2026-01-10'),closure('2026-01-01','2026-01-07'),
      {...closure('2026-02-01','2026-03-01'),stage:'review'},closure('2026-02-01','SECRET')]
  },2)
  assert.match(html,/10 jours cumulés/)
  assert.match(html,/urgents · 1/)
  assert.doesNotMatch(html,/SECRET|2026-04-01|2026-01-02|2026-03-01/)
})

function worksite(){
  const data={developments:[{id:1,name:'Lagune'}],caseFiles:[],lots:[
    {id:1,developmentId:1,blockCode:'A',number:'12',area:300},
    {id:2,developmentId:1,blockCode:'B',number:'12',area:600}
  ]}
  const today='2026-06-01'
  const check=(type,details)=>caseTools.review(caseTools.find(type),details,{record:data.developments[0],state:data,stage:'approved',today})
  const add=(caseType,details)=>{
    const {errors,metrics}=check(caseType,details)
    assert.deepEqual(errors,[])
    const row={caseType,linkedId:1,stage:'approved',approvedBy:'Direction',details,metrics,id:data.caseFiles.length+1}
    data.caseFiles.push(row)
    return row
  }
  return {data,add,check,report:(date=today)=>propertyReports.works(data,1,date)}
}

test('EX261, EX262, EX263, EX264 et EX272 · îlots homonymes, dépassement, unités et cumul après clôture',()=>{
  const {data,add,check,report}=worksite()
  const d={section:'Sud',work:'Débroussaillage',lots:'A/12, B/12',reference:'ATT-1',planned:50,measured:40,validated:35}
  assert.match(check('siteMeasurement',{...d,lots:'12'}).errors[0],/ambigu/)
  assert.match(check('siteMeasurement',{...d,lots:'A/12, a/12'}).errors[0],/répété/)
  const first=add('siteMeasurement',d)
  first.stage='archived'
  assert.match(check('siteMeasurement',{...d,reference:'att-1'}).errors[0],/déjà/)
  const extra={...d,reference:'ATT-2',visa:'V1'}
  assert.match(check('siteMeasurement',extra).errors[0],/ordre de service/)
  const second=add('siteMeasurement',{...extra,order:'OS1'})
  assert.equal(second.metrics['Cumul mesuré'],'80 m²')
  const earthwork=add('siteMeasurement',{...d,reference:'ATT-3',work:'Terrassement'})
  assert.equal(earthwork.metrics['Cumul validé'],'35 m³')
  const road=add('siteMeasurement',{...d,reference:'ATT-4',work:'Voirie'})
  data.caseFiles.push({...road,id:11})
  const html=report()
  assert.match(html,/A\/12, B\/12/)
  assert.match(html,/Voirie<\/td><td>50 m<\/td><td>40 m<\/td><td>35 m/)
})

test('EX265, EX266, EX267, EX276 et EX277 · la réception provisoire conserve le défaut, la levée exige sa preuve',()=>{
  const {add,check,report}=worksite()
  const d={section:'K3',received:'2026-04-01',water:'Réseau de rue',power:'Poteaux posés',drain:'Défaut constaté'}
  assert.match(check('siteReception',d).errors[0],/réserve localisée/)
  const defect={...d,defect:'Rupture du caniveau'}
  const {metrics}=add('siteReception',defect)
  assert.equal(metrics['Branchement individuel'],'Non')
  assert.equal(metrics['Électricité en service'],'Non')
  add('siteReception',{...d,drain:'Conforme',received:'2026-04-02'})
  assert.match(report(),/K3.*Rupture du caniveau.*Ouverte/)
  const lifted={...defect,cleared:'2026-05-01'}
  assert.match(check('siteReception',lifted).errors[0],/preuve/)
  assert.match(check('siteReception',{...lifted,proof:'P',cleared:'2026-03-01'}).errors[0],/dates/)
  add('siteReception',{...lifted,proof:'PV5'})
  assert.match(report(),/Levée le 2026-05-01 · PV5/)
  assert.doesNotMatch(report(),/Ouverte/)
})

test('EX268 · fermeture immédiate, clôture administrative et réouverture future',()=>{
  const {data,add,report}=worksite()
  const d={code:'C1',status:'Ouvert',effective:'2026-05-20',route:'Piste du nord'}
  add('siteAccess',d)
  assert.match(report(),/Piste du nord/)
  const closure=add('siteAccess',{code:'c1',status:'Fermé',effective:d.effective})
  closure.stage='archived'
  data.caseFiles.reverse()
  assert.deepEqual(logisSiteRoutes(data.caseFiles,1,d.effective),[])
  add('siteAccess',{...d,effective:'2026-06-02',route:'Piste du sud'})
  assert.doesNotMatch(report(),/Piste du nord|Piste du sud/)
  assert.match(report('2026-06-02'),/Piste du sud/)
})

test('EX269, EX270 et EX271 · dépendance circulaire, retards distincts et devis comparables',()=>{
  const {check,add,report}=worksite()
  const task={task:'Voirie',weather:4,other:2}
  assert.match(check('siteTask',{...task,depends:'VOIRIE'}).errors[0],/circulaire/)
  add('siteTask',task)
  assert.match(report(),/Voirie<\/td><td>—<\/td><td>4<\/td><td>2/)
  const quote={item:'Bordures',priceA:40,quantity:10}
  assert.equal(check('siteComparison',quote).metrics['Offre B'],'Non chiffré')
  assert.equal(check('siteComparison',{...quote,priceB:30}).metrics.Écart,'100 F CFA')
})

test('EX273, EX274, EX278 et EX280 · cumul visé, montant payable et libération unique sur la dernière situation',()=>{
  const {check,add,report}=worksite()
  const bill={contract:'M',reference:'S1',gross:1000000,rate:5,paid:250000,clause:'Art. 2'}
  const first=add('sitePayment',bill)
  assert.equal(first.metrics['Retenue cumulée'].replace(/\s/g,''),'50000FCFA')
  assert.equal(first.metrics['Reste payable'].replace(/\s/g,''),'700000FCFA')
  assert.match(check('sitePayment',{...bill,reference:'S2',paid:1}).errors[0],/diminuer/)
  add('sitePayment',{...bill,reference:'S2',paid:650000})
  const release={contract:'M',reference:'S1',visa:'V1'}
  assert.match(check('siteRelease',release).errors[0],/dernière/)
  const row=add('siteRelease',{...release,reference:'S2'})
  row.stage='archived'
  assert.match(check('siteRelease',row.details).errors[0],/déjà/)
  assert.match(report().replace(/\s/g,''),/S2.*1000000.*650000.*50000.*300000.*Visée/)
})

test('EX275, EX279 et EX280 · les quotes-parts au visa survivent au changement de stock sans nouvelle imputation',()=>{
  const {check,add,data,report}=worksite()
  const invoice={invoice:'FA1',amount:300}
  const a=add('siteAllocation',invoice)
  assert.match(check('siteAllocation',{...invoice,invoice:'fa1'}).errors[0],/ventilée/)
  add('siteAllocation',{...invoice,invoice:'FA2'})
  data.caseFiles.push({...a,id:4})
  data.lots=[]
  assert.match(report(),/Lot 12 · nº 1<\/td><td>200.*Lot 12 · nº 2<\/td><td>400/)
})

test('EX279 · coûts directs par identifiant interne et arrondi des parts communes sans perte de franc',()=>{
  const {add,check,report}=worksite()
  const invoice={invoice:'F',amount:301,directCosts:'1 : 305 ; 2 : 650'}
  assert.match(check('siteAllocation',{...invoice,directCosts:'1 : 100; 1 : 300'}).errors[0],/directs invalides/)
  assert.match(check('siteAllocation',{...invoice,directCosts:'3 : 100'}).errors[0],/directs invalides/)
  add('siteAllocation',invoice)
  assert.match(report(),/Lot 12 · nº 1<\/td><td>100<\/td><td>305<\/td><td>405/)
  assert.match(report(),/Lot 12 · nº 2<\/td><td>201<\/td><td>650<\/td><td>851/)
})

test('EX279 · facture spécifique à un lot sans coût commun',()=>{
  const {add,check,report}=worksite()
  const invoice={invoice:'F2',amount:0,directCosts:'2 : 105'}
  assert.match(check('siteAllocation',{...invoice,directCosts:'1:0'}).errors[0],/au moins/)
  add('siteAllocation',invoice)
  assert.match(report(),/Lot 12 · nº 2<\/td><td>0<\/td><td>105<\/td><td>105/)
})
