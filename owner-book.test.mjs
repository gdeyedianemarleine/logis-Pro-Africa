import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const context=vm.createContext({TextEncoder,TextDecoder,Uint8Array,window:{}})
for(const file of ['fflate.min.js','owner-book.js']){
  vm.runInContext(readFileSync(new URL('./public/'+file,import.meta.url),'utf8'),context)
}
const {calculate,period,workbook}=context.window.ownerBook
const before={id:1,name:'=ANCIEN & Cie',role:'Propriétaire'}
const after={id:2,name:'Nouveau',role:'Propriétaire'}
const data={
  contacts:[before,after,{id:3,name:'Locataire'}],
  properties:[{id:5,ownerId:2,name:'Studio'}],
  leases:[{id:10,propertyId:5,tenantId:3,start:'2025-12-01',end:'2026-05-31',rent:80000,dueDay:5}],
  payments:[
    {id:1,leaseId:10,date:'2026-01-03',month:'2025-12',amount:80000,receipt:'R1',snapshot:{owner:before}},
    {id:2,leaseId:10,date:'2026-02-01',month:'2026-01',amount:30000,receipt:'R2',snapshot:{owner:before}},
    {id:3,leaseId:10,date:'2026-01-30',month:'2026-02',amount:60000,receipt:'R3',snapshot:{owner:after}}
  ]
}
test('Périodes calendaires, arriérés, règlements anticipés et propriétaire historique',()=>{
  assert.equal(period('2026-06',3).join(','),'2026-04,2026-05,2026-06')
  assert.equal(period('2026-08',6).join(','),'2026-07,2026-08,2026-09,2026-10,2026-11,2026-12')
  assert.equal(period('2026-08',12).length,12)
  const [a,b]=calculate(data,period('2026-01',1),'2026-02-04')
  assert.equal(a.due,80000)
  assert.equal(a.collected,30000)
  assert.equal(a.cash,80000)
  assert.equal(a.late,50000)
  assert.equal(b.cash,60000)
  assert.equal(b.due,0)
  const rows=calculate(data,period('2026-01',3),'2026-02-04')
  assert.equal(rows[1].balance,100000)
  assert.equal(rows[1].late,0)
  assert.equal(rows.reduce((sum,r)=>sum+r.due,0),240000)
})
test('Classeur Excel filtrable et noms de propriétaires conservés en texte',()=>{
  const months=period('2026-01',3)
  const bytes=workbook(calculate(data,months,'2026-02-04'),months,'Agence')
  const files=context.fflate.unzipSync(bytes)
  for(let i=1;i<=3;i++){
    const sheet=new TextDecoder().decode(files['xl/worksheets/sheet'+i+'.xml'])
    assert.match(sheet,/<autoFilter ref="A1:/)
    assert.match(sheet,/<f>SUBTOTAL\(109,/)
    assert.match(sheet,/<t xml:space="preserve">=ANCIEN &amp; Cie<\/t>/)
  }
})

test('Recouvrement à date d’arrêté par terme, indépendant des dates de caisse',()=>{
  const {recovery}=context.window.ownerBook
  const reconciliations=[
    {paymentId:1,date:'2026-01-03',amount:80000},
    {paymentId:2,date:'2026-02-03',amount:30000},
    {paymentId:3,date:'2026-01-30',amount:60000}
  ]
  const rows=(date,n=1,checks=reconciliations)=>calculate({...data,reconciliations:checks},period('2026-01',n),'2026-03-01',date)
  assert.equal(recovery(rows('2026-01-04')).label,'Non applicable')
  assert.equal(recovery(rows('2026-01-05')).rate,0)
  assert.equal(recovery(rows('2026-02-02')).confirmed,0)
  assert.equal(recovery(rows('2026-02-03')).rate,0.375)
  assert.equal(recovery(rows('2026-02-04',3)).payable,80000)
  const quarter=rows('2026-02-05',3)
  const total=recovery(quarter)
  assert.equal(total.confirmed,90000)
  assert.equal(total.payable,160000)
  assert.equal(total.rate,0.5625)
  assert.equal(recovery([quarter[1]]).rate,0.75)
  assert.equal(recovery(rows('2026-02-05',3,[])).confirmed,0)
  assert.equal(recovery(rows('2026-02-05',3,[...reconciliations,...reconciliations])).confirmed,90000)
  assert.equal(recovery(rows('2026-02-05',3,[{paymentId:2,date:'2026-02-03',amount:1}])).confirmed,0)
  assert.equal(recovery(calculate(data,['2026-01'],'2026-03-01')).label,'Accès restreint')
  const bytes=workbook(quarter,period('2026-01',3),'Agence')
  const xml=new TextDecoder().decode(context.fflate.unzipSync(bytes)['xl/worksheets/sheet1.xml'])
  for(const text of ['Taux de recouvrement','2026-02-05','Net exigible','Confirmé imputé','37,5'])assert.ok(xml.includes(text),text)
})
