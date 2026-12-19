import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/lease-occupancy.js'
import './public/case-identity.js'
import match from './public/client-match.js'
const {phone,dossiers,search,compare}=match
const data={
  contacts:[
    {id:1,name:'Adèle Kouamé',role:'Propriétaire',phone:'07 01 02 03 04',idNumber:'CI987654',idExpiry:'2024-01-01',birthDate:'1980-12-10'},
    {id:2,name:'Kouame Adele',role:'Locataire',phone:'+2250701020304',birthName:'N’Guessan',birthDate:'1991-10-10'},
    {id:3,name:'Florence Kouassi',role:'Prospect',phone:'+33 7 01 02 03 04'}
  ],
  properties:[{id:100,ownerId:1}],
  lots:[{id:23,clientId:1,number:'A-12',reference:'FONC-00042',status:'Vendu'}],
  leases:[{id:24,propertyId:100,tenantId:2,start:'2025-06-01'}],
  visits:[{id:10,clientId:2,date:'2025-05-01',time:'11:00',type:'Visite'}],
  payments:[{id:31,leaseId:24,date:'2025-06-10',receipt:'REC-000031'}]
}
const rows=dossiers(data,'2025-06-15')
const ids=q=>search(rows,q).map(r=>r.id)

test('EX023–025 · mobiles locaux, numéro familial et diaspora',()=>{
  for(const p of ['0701020304','2250701020304','+225 07 01 02 03 04','002250701020304']){
    assert.equal(phone(p),'+2250701020304')
    assert.deepEqual(ids(p),[1,2])
  }
  assert.equal(phone('+33 7 01 02 03 04'),'+33701020304')
  assert.deepEqual(ids('+33 7 01 02 03 04'),[3])
  assert.ok(rows[0].flags.includes('Téléphone partagé'))
  assert.deepEqual(rows[2].flags,[])
})
test('EX021–022 · plusieurs rôles rattachés au même dossier, recherche métier',()=>{
  assert.equal(rows.length,3)
  assert.deepEqual(rows[0].roles,['Propriétaire','Acheteur','Bailleur'])
  assert.deepEqual(ids('n guessan'),[2])
  assert.deepEqual(ids('KOUAME adèle'),[1,2])
  assert.deepEqual(ids('#002'),[2])
  assert.deepEqual(ids('lot A12'),[1])
  assert.deepEqual(ids('FONC-00042'),[1])
  assert.deepEqual(ids('REC 000031'),[2])
  assert.deepEqual(ids('Bail 24'),[1,2])
})
test('EX030–033 · contrôle de validité, numéro masqué et écarts entre homonymes',()=>{
  assert.ok(rows[0].expired)
  assert.equal(rows[0].document,'••••54')
  assert.equal(JSON.stringify(rows).includes('CI987654'),false)
  assert.deepEqual(ids('CI987654'),[])
  assert.ok(rows[0].flags.includes('Homonyme'))
  const diff=compare(rows[0],rows[1])
  assert.ok(diff.find(f=>f.key==='birthDate').different)
  assert.equal(diff.find(f=>f.key==='phone').different,false)
  assert.equal(diff.find(f=>f.key==='name').different,false)
})
test('EX038 · chronologie et conservation des deux contacts sans réécriture',()=>{
  const original=structuredClone(data)
  assert.deepEqual(rows[1].timeline.map(e=>e.date),['2025-05-01','2025-06-01','2025-06-10'])
  const candidates=search(dossiers(data,'2025-06-15'),'Kouame')
  compare(...candidates)
  assert.deepEqual(data,original)
})

test('Compte sans accès aux pièces et priorité aux références exactes',()=>{
  const limited=dossiers({...data,lots:[...data.lots,{clientId:2,status:'Vendu',reference:'FONC-000420'}]},'2025-06-15',false)
  assert.deepEqual(search(limited,'FONC-00042').map(r=>r.id),[1])
  assert.equal(limited[0].document,'')
  assert.equal(limited[0].birthDate,'')
  assert.equal(limited[0].expiry,'')
})

test('Visa et dissociation sans réécriture des pièces',()=>{
  const before=JSON.stringify(data)
  const link={caseType:'identityUnion',linkedId:1,details:{secondary:2},stage:'approved'}
  const rows=()=>dossiers({...data,caseFiles:[link]},'2026-01-01')
  assert.equal(search(rows(),'#2')[0].id,1)
  assert.equal(rows().length,2)
  assert.ok(rows()[0].roles.includes('Locataire'))
  link.stage='archived'
  assert.equal(search(rows(),'#2')[0].id,2)
  assert.equal(JSON.stringify(data),before)
})

test('EX034, EX035 · double visa, regroupement et restauration par le journal',()=>{
  const contacts=data.contacts.map(c=>({...c,birthDate:'1991-10-10'}))
  const files=[]
  const state={...structuredClone(data),contacts,caseFiles:files}
  const snapshot=structuredClone(state.payments)
  const rows=()=>dossiers(state,'2026-03-01')
  const check=(type,details,record=contacts[0])=>caseTools.review(caseTools.find(type),details,{record,state,stage:'approved'}).errors
  const details={secondary:2,proof:'Contrôle',consent:'Oui'}
  assert.deepEqual(check('identityUnion',details),[])
  assert.match(check('identityUnion',details,data.contacts[0]).join(),/contradictoires/)
  const union={caseType:'identityUnion',id:30,details,linkedId:1,stage:'review'}
  files.push(union)
  assert.equal(rows().length,3)
  union.stage='approved'
  assert.equal(search(rows(),'REC-000031')[0].id,1)
  assert.match(check('identityUnion',details).join(),/déjà/)
  const split={caseType:'identitySplit',id:31,linkedId:1,stage:'review',details:{unionId:30,reason:'Homonymie'}}
  files.push(split)
  assert.equal(rows().length,2)
  assert.deepEqual(check('identitySplit',split.details),[])
  assert.match(check('identitySplit',split.details,contacts[1]).join(),/introuvable/)
  split.stage='approved'
  split.approvedBy='Direction'
  assert.equal(rows().length,3)
  assert.equal(search(rows(),'REC-000031')[0].id,2)
  assert.equal(search(rows(),'FONC-00042')[0].id,1)
  assert.match(rows()[1].journal[0],/Dissociation visée #31/)
  assert.match(check('identitySplit',split.details).join(),/introuvable/)
  split.stage='archived'
  assert.equal(rows().length,3)
  assert.deepEqual(check('identityUnion',details),[])
  files.push({...union,id:32})
  assert.equal(rows().length,2)
  assert.deepEqual(state.payments,snapshot)
})

test('EX022, EX023, EX024, EX025, EX031 · un mobile complet commun prime sur une référence contenant les mêmes chiffres',()=>{
  const mixed=dossiers({...data,contacts:[...data.contacts,{id:4,name:'Autre client',phone:'0101010101',
    reference:'FONC-0701020304-EXT',birthPlace:'NOM PRIVE',idNumber:'CI123456'}]},'2026-03-01',false)
  for(const value of ['0701020304','+225 07 01 02 03 04','002250701020304']){
    assert.deepEqual(search(mixed,value).map(r=>r.id),[1,2])
  }
  assert.deepEqual(search(mixed,'FONC-0701020304-EXT').map(r=>r.id),[4])
  assert.deepEqual(search(mixed,'n guessan').map(r=>r.id),[2])
  assert.deepEqual(search(mixed,'+33 7 01 02 03 04').map(r=>r.id),[3])
  assert.doesNotMatch(JSON.stringify(mixed),/NOM PRIVE|CI123456/)
})
