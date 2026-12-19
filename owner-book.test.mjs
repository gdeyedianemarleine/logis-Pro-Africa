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
