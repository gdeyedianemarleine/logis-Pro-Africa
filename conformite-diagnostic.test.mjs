import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const window={}
runInNewContext(readFileSync(new URL('./public/conformite.js',import.meta.url),'utf8'),{window})
const today='2026-04-15'
const scan=data=>window.agencyCheckpoints(data,today)
const file=(caseType,linkedId,details,stage='approved',id=50)=>({caseType,linkedId,details,stage,id})
const project={id:1,planVersion:'1',visa:'Visa',reviewedBy:'Direction'}
const lease={id:12,propertyId:2,start:'2025-06-01',end:'2026-05-31',deposit:50000}
const property={id:2,ownerId:8}
const mandate={ownerId:8,start:lease.start,end:lease.end}
const complete=file('leaseRegistration',12,{signed:'2025-05-30',registered:'2025-06-01',receipt:'PRIVÉ'})
const covers=(rows,re)=>rows.some(r=>re.test(r.draft.title))

test('Baux · périmètre, durée du mandat et enregistrement avec reçu visé',()=>{
  const data={leases:[lease],properties:[property],mandates:[mandate],caseFiles:[complete],deposits:[{leaseId:12}]}
  assert.equal(scan(data).length,0)
  const partial={...data,mandates:[{...mandate,end:'2026-04-14'}],caseFiles:[{...complete,stage:'review'}],deposits:[]}
  const before=structuredClone(partial)
  const result=scan(partial)
  assert.ok(covers(result,/mandataire/))
  assert.ok(covers(result,/signature/))
  assert.ok(covers(result,/dépôt/))
  assert.ok(result.every(r=>r.draft.scope==='Bail nº 12 · Bien nº 2'))
  assert.deepEqual(partial,before)
  assert.equal(scan({...partial,transactionOnly:true}).length,0)
  assert.ok(covers(scan({...data,mandates:[{...mandate,propertyId:2,ownerId:7}]}),/mandataire/))
  assert.ok(covers(scan({...data,caseFiles:[file('leaseRegistration',12,{signed:'2025-06-01'})]}),/signature/))
})

test('Sortie · rapprochement de la restitution au bon bail',()=>{
  const data={leases:[{...lease,end:'2026-01-01'}],returns:[{leaseId:13}]}
  assert.ok(covers(scan(data),/restitution/))
  assert.equal(scan({...data,returns:[{leaseId:12}]}).length,0)
})

test('Urbain et rural · circuits distincts, contrôle du bornage et absence de données privées',()=>{
  const data={developments:[{...project,regime:'Urbain'},{...project,id:2,regime:'Rural'}],
    lots:[{id:20,developmentId:1,usageType:'Commercialisable'},{id:21,developmentId:2,usageType:'Commercialisable'}],
    caseFiles:[file('landSurvey',1,{visa:'PRIVÉ',crs:'m',points:'PRIVÉ'}),file('ruralRights',2,{objection:'Accord partiel',members:'PRIVÉ'},'draft')]}
  const result=scan(data)
  assert.equal(result.filter(r=>r.domain==='Géomètre').length,1)
  assert.equal(result.find(r=>r.domain==='Géomètre').draft.scope,'Lotissement nº 2')
  assert.equal(result.filter(r=>r.domain==='Urbain').length,2)
  assert.equal(result.filter(r=>r.domain==='Rural').length,2)
  assert.ok(covers(result,/opposition rurale/))
  assert.doesNotMatch(JSON.stringify(result),/PRIVÉ/)
  data.caseFiles.push(file('urbanCheck',20,{result:'Correspondance',approval:'A',adu:'B'}))
  assert.ok(!covers(scan(data),/SIGFU/))
  assert.ok(covers(scan(data),/ACD/))
  assert.equal(scan({...data,caseFiles:undefined}).length,0)
})

test('Pièces, gel et opposition · aucune échéance calculée ni reproduction des justificatifs',()=>{
  const data={lots:[{id:4,developmentId:7,freeze:'Litige'}],caseFiles:[
    file('documentPacket',2,{inspection:'À contrôler',reference:'PRIVÉ'},'draft',10),
    file('documentPacket',4,{inspection:'Rejeté'},'archived',11),
    file('landDispute',7,{occupation:'Non résolue'},'review',12)]}
  const result=scan(data)
  assert.equal(result.length,3)
  assert.ok(covers(result,/gel/))
  assert.ok(covers(result,/visite contradictoire/))
  assert.ok(result.every(t=>t.draft.due===''&&t.draft.reminder===0&&!t.draft.evidence))
  assert.doesNotMatch(JSON.stringify(result),/PRIVÉ/)
})

test('Registre · la tâche existante est retrouvée sur son dossier uniquement',()=>{
  const data={developments:[{id:1},{id:2}]}
  const first=scan(data)[0].draft
  const rows=scan({...data,conformite:[{...first,id:3,status:'Réalisée'},{...first,id:7,status:'En cours'}]})
  assert.equal(rows[0].existingId,7)
  assert.ok(!rows.find(r=>r.draft.scope==='Lotissement nº 2').existingId)
})

test('Agrément · date fournie par la fiche, contrôle réservé aux entités actives',()=>{
  const expired=file('branchLicense',1,{expires:'2026-04-14'})
  assert.equal(scan({caseFiles:[expired]})[0].domain,'Agence')
  assert.equal(scan({caseFiles:[{...expired,details:{...expired.details,closed:today}}]}).length,0)
  assert.equal(scan({caseFiles:[{...expired,details:{expires:today}}]}).length,0)
})
