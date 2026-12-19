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
