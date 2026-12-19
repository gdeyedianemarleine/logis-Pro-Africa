import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createRentCalls} from './rent-calls.mjs'
import './public/cases-core.js'
import './public/cases-property.js'

const lease={id:11,propertyId:5,tenantId:8,rent:120000,start:'2025-12-10',end:'2026-03-03',dueDay:8,advance:60000}
const mandate={id:2,ownerId:3,start:'2025-12-01',end:'2026-12-31',scope:'owner_all'}
const file=(id,caseType,details,linkedId=11)=>({id,caseType,linkedId,details,stage:'approved',approvedBy:'Direction'})
function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec('CREATE TABLE records(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(kind,id))')
  const put=(kind,row)=>db.prepare('INSERT INTO records VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data').run(kind,String(row.id),JSON.stringify(row))
  put('properties',{id:5,ownerId:3})
  put('leases',lease)
  return {db,put,sync:createRentCalls(db)}
}

test('EX369 · appels persistants à date fixe sans doublon après redémarrage ni écriture de caisse',t=>{
  const {db,put,sync}=setup(t)
  put('mandates',mandate)
  const original=db.prepare('SELECT * FROM records').all()
  assert.deepEqual(sync('2025-12-09'),[])
  assert.equal(sync('2025-12-10')[0].dueDate,lease.start)
  assert.equal(sync('2026-01-07').length,1)
  const data=sync('2026-01-08')
  assert.equal(data.length,2)
  assert.equal(data[0].reference,'BAIL-11-2026-01')
  assert.equal(data[0].amount,120000)
  assert.deepEqual(createRentCalls(db)('2026-01-09'),data)
  assert.equal(db.prepare('SELECT count(*) n FROM rent_calls').get().n,2)
  assert.deepEqual(sync('2026-03-31').map(r=>r.dueDate),['2026-03-03','2026-02-08','2026-01-08','2025-12-10'])
  assert.deepEqual(db.prepare('SELECT * FROM records').all(),original)
})
test('Appels · mandat de propriété, limites de validité et révocation',t=>{
  const {put,sync}=setup(t)
  assert.deepEqual(sync('2026-03-31'),[])
  put('mandates',{...mandate,ownerId:99})
  put('mandates',{...mandate,id:3,scope:'property',propertyId:7})
  assert.deepEqual(sync('2026-03-31'),[])
  put('mandates',{...mandate,id:4,scope:'property',propertyId:5,start:'2026-01-08'})
  put('caseFiles',file(7,'mandateRevocation',{effective:'2026-02-08'},4))
  const records=sync('2026-03-31')
  assert.deepEqual(records.map(r=>r.month),['2026-01'])
  assert.equal(records[0].mandateId,4)
})
test('Appels · montant du terme visé avec révision au 16 janvier, avance et charges exclues',t=>{
  const {put,sync}=setup(t)
  const revision=file(5,'leaseRevision',{effective:'2026-01-16',rent:180000})
  const details={period:'2026-01-01',basis:'Jours calendaires',occupied:31,prepaid:60000,charges:9000,waived:'Non'}
  const control=file(6,'leaseTermCheck',details)
  const result=caseTools.review(caseTools.find('leaseTermCheck'),details,{record:lease,stage:'approved',state:{caseFiles:[revision],payments:[{leaseId:11,month:'2026-01',amount:10000}]}})
  assert.deepEqual(result.errors,[])
  put('caseFiles',{...control,metrics:result.metrics})
  const [call]=sync('2026-01-08')
  assert.equal(call.amount,Math.round((15*120000+16*180000)/31)-60000)
  assert.equal(call.caseId,6)
  assert.equal(call.mandateId,null)
  put('caseFiles',file(7,'leaseTermCheck',{...details,period:'2026-02-01',occupied:28,waived:'Oui',prepaid:0}))
  assert.equal(sync('2026-02-08')[0].amount,0)
})
test('Appels · conservation après correction, puis restauration sans collision de numéros',t=>{
  const {db,put,sync}=setup(t)
  put('mandates',mandate)
  sync('2025-12-12')
  put('leases',{...lease,rent:160000})
  const [old]=sync('2025-12-15')
  assert.equal(old.stale,true)
  assert.equal(old.amount,120000)
  db.exec('DELETE FROM records')
  assert.deepEqual(sync('2025-12-20'),[])
  put('leases',{...lease,tenantId:40,rent:99000})
  put('properties',{id:5,ownerId:3})
  put('mandates',mandate)
  const [fresh]=sync('2025-12-21')
  assert.equal(fresh.tenantId,40)
  assert.equal(fresh.amount,99000)
  assert.equal(fresh.stale,false)
})
