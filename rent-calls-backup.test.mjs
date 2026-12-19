import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {createBackupService,exportAgencyBackup,verifySnapshot} from './backup.mjs'
import {createRentCalls} from './rent-calls.mjs'

function fixture(t,initialize=true){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(`CREATE TABLE records(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(kind,id));
    CREATE TABLE counters(kind TEXT PRIMARY KEY,n INTEGER);
    CREATE TABLE audit(seq INTEGER PRIMARY KEY,at TEXT DEFAULT CURRENT_TIMESTAMP,action TEXT,kind TEXT,id TEXT,actor TEXT);
    CREATE TABLE receipts(seq INTEGER PRIMARY KEY,token TEXT,payload TEXT,paymentId TEXT);`)
  const insert=db.prepare('INSERT INTO records VALUES(?,?,?)')
  for(const [kind,row] of Object.entries({
    properties:{id:5,ownerId:8},
    leases:{id:1,tenantId:2,propertyId:5,dueDay:8,rent:80000,start:'2025-12-01',end:'2026-02-28'},
    mandates:{id:2,ownerId:8,start:'2025-01-01',end:'2026-12-31'}
  }))insert.run(kind,String(row.id),JSON.stringify(row))
  const service=createBackupService(db,{agencyId:5})
  const sync=initialize?createRentCalls(db):undefined
  return {db,service,sync}
}
function edit(snapshot,change){
  const next=structuredClone(snapshot)
  change(next.data)
  next.checksum=createHash('sha256').update(JSON.stringify(next.data)).digest('hex')
  return next
}
test('Appels de loyer · sauvegarde chiffrée et rétablissement fidèle sur base neuve et existante',t=>{
  const {service,sync}=fixture(t)
  const expected=sync('2026-01-19')
  assert.equal(expected.length,2)
  const passphrase='Mot de passe de test 123!'
  const encrypted=service.createSnapshot({encryptPassphrase:passphrase})
  const backup=verifySnapshot(encrypted,passphrase)
  assert.equal(backup.counts.rentCalls,2)
  assert.equal(backup.data.rentCalls[0].generatedOn,'2026-01-19')
  const target=fixture(t,false)
  const options={mode:'replace',passphrase}
  assert.equal(target.service.restoreSnapshot(encrypted,{passphrase}).backupCounts.rentCalls,2)
  assert.equal(target.service.restoreSnapshot(encrypted,options).backupCounts.rentCalls,2)
  const restored=createRentCalls(target.db)
  assert.deepEqual(restored('2026-01-30'),expected)
  assert.equal(restored('2026-02-28').length,3)
  assert.equal(target.service.restoreSnapshot(backup,{mode:'replace'}).backupCounts.rentCalls,2)
  assert.deepEqual(restored('2026-01-30'),expected)
  assert.equal(target.db.prepare('SELECT count(*) n FROM receipts').get().n,0)
})
test('Appels de loyer · export autonome et reconstruction d’une version antérieure sans registre',t=>{
  const {db,service,sync}=fixture(t)
  sync('2026-01-19')
  const snapshot=service.createSnapshot()
  const exported=exportAgencyBackup({state:()=>snapshot.data.records},{agencyId:5},{db})
  assert.deepEqual(exported.data.rentCalls,snapshot.data.rentCalls)
  const legacy=edit(snapshot,data=>delete data.rentCalls)
  assert.equal(service.restoreSnapshot(legacy,{mode:'replace'}).backupCounts.rentCalls,0)
  const regenerated=sync('2026-01-25')
  assert.equal(regenerated.length,2)
  assert.equal(regenerated[0].generatedOn,'2026-01-25')
})
test('Appels de loyer · doublon, date, montant, visa et bail invalides rejetés avant remplacement',t=>{
  const {service,sync}=fixture(t)
  const expected=sync('2026-01-19')
  const source=service.createSnapshot()
  for(const change of [
    data=>data.rentCalls.push({...data.rentCalls[0]}),
    data=>data.rentCalls=null,
    ...[{dueDate:'2025-12-32'},{month:'2026-03'},{generatedOn:'2025-11-01'},{amount:-1},{amount:0.5},
      {rent:0},{mandateId:null,caseId:null},{leaseId:55},{tenantId:'indisponible'},{extra:'inconnu'}]
      .map(patch=>data=>Object.assign(data.rentCalls[0],patch))
  ]){
    const malformed=edit(source,change)
    for(const mode of ['dry-run','replace'])assert.throws(()=>service.restoreSnapshot(malformed,{mode}),{status:422})
    assert.deepEqual(sync('2026-01-19'),expected)
  }
})
test('Appels de loyer · une erreur d’écriture pendant la restauration annule intégralement le remplacement',t=>{
  const {service,sync,db}=fixture(t)
  sync('2026-01-19')
  const snapshot=service.createSnapshot()
  const current=sync('2026-02-15')
  db.exec("CREATE TRIGGER refuse_call BEFORE INSERT ON rent_calls BEGIN SELECT RAISE(ABORT,'échec simulé'); END")
  assert.throws(()=>service.restoreSnapshot(snapshot,{mode:'replace'}),/échec simulé/)
  assert.deepEqual(sync('2026-02-15'),current)
  assert.equal(db.prepare("SELECT count(*) n FROM audit WHERE action='restore'").get().n,0)
})

test('Restauration · un seul bien par locataire, y compris après rapprochement visé',t=>{
  const {service}=fixture(t)
  const original=service.createSnapshot()
  const add=(lease,caseFiles=[])=>edit(original,data=>{
    data.records.leases.push({...data.records.leases[0],id:2,propertyId:6,start:'2026-02-28',end:'2026-03-31',...lease})
    data.records.caseFiles=caseFiles
  })
  const union={id:1,caseType:'identityUnion',stage:'approved',linkedId:2,details:{secondary:3}}
  for(const mode of ['dry-run','replace']){
    for(const snapshot of [add({}),add({tenantId:3},[union]),add({tenantId:3,propertyId:5}),add({tenantId:'2'})]){
      assert.throws(()=>service.restoreSnapshot(snapshot,{mode}),/simultanés|invalide/)
      assert.deepEqual(service.createSnapshot().data.records.leases,original.data.records.leases)
    }
  }
  assert.equal(service.restoreSnapshot(add({start:'2026-03-01'})).ok,true)
})
