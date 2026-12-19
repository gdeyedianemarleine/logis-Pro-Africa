import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import './public/land-rules.js'
import {register,changes} from './geo-register.mjs'
import {createBackupService} from './backup.mjs'

const user={id:1,role:'manager',name:'Démo',login:'demo'},second={...user,id:2,login:'visa'}
const reason='Revue du plan de recette'
const map={contour:[[-5,5],[-4.9998,5],[-4.9998,5.0002],[-5,5.0002]]}
const approval={action:'approve',reason,documents:true,boundaries:true,rights:true,proof:'PV-01'}
function fixture(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(`CREATE TABLE records(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(kind,id));
    CREATE TABLE counters(kind TEXT PRIMARY KEY,n INTEGER);
    CREATE TABLE audit(seq INTEGER PRIMARY KEY,at TEXT DEFAULT CURRENT_TIMESTAMP,action TEXT,kind TEXT,id TEXT,actor TEXT);
    CREATE TABLE receipts(seq INTEGER PRIMARY KEY,token TEXT,payload TEXT,paymentId TEXT);`)
  const put=(k,l)=>db.prepare('INSERT OR REPLACE INTO records VALUES(?,?,?)').run(k,String(l.id),JSON.stringify(l))
  const base={id:1,number:'007',area:500,developmentId:5,blockCode:'04',phaseCode:'B',status:'Disponible',price:1000000,usageType:'Commercialisable'}
  put('lots',base)
  put('lots',{...base,id:2,number:'010',parentLotId:1})
  put('lots',{...base,id:3,number:'011'})
  put('developments',{id:5,name:'Lagune Démo',city:'Grand-Lahou',planVersion:'V1',regime:'Urbain',ownerId:7,visa:'PV',reviewedBy:'Direction'})
  put('mandates',{id:3,ownerId:7,start:'2020-01-01',end:'2099-12-31',landRight:'Réservation et vente'})
  const g=register(db,k=>db.prepare('SELECT data FROM records WHERE kind=? ORDER BY rowid').all(k).map(r=>JSON.parse(r.data)))
  const read=()=>g.read(user)
  const add=(kind,data,lotId=1,actor=user,revision=read().revision,keepConflict=false)=>g.append({lotId,kind,data,revision,keepConflict},actor)
  return {g,read,add,put,base,backup:createBackupService(db,{agencyId:5})}
}
function prepare({add,read}){
  const date=read().today,later=new Date(Date.parse(date)+86400000*7).toISOString().slice(0,10)
  add('refs',{type:'designation',plan:'Plan A',version:'V1',phase:'B',blockMode:'numbered',block:'04',number:'007',from:'2025-01-01',source:'Plan signé',approval:'AP-1'})
  add('map',map)
  const outline='A 0 0;B 20 0;C 20 25;D 0 25'
  add('topo',{method:'GNSS professionnel',source:'PV 1',technician:'Démo',date,crs:'LOCAL M',frame:'Trame T',unit:'m',accuracy:0.03,tolerance:2,distanceTolerance:0.2,near:0.05,outline,baseline:outline,end:'0 0',roads:'0 0;20 0'})
  const title={title:'007',jurisdiction:'Grand-Lahou',date}
  const requestId=add('checks',{action:'request',...title,service:'Conservation',applicant:'Mandataire A',authority:'Mandat 11',reference:'Dépôt 17',followUp:later}).id
  add('checks',{action:'response',...title,requestId,scope:'individual',reference:'État 587',outcome:'clear',assessment:'Droits et titulaires examinés',reviewOn:later})
}
test('GEO051 · refus du groupe entier avant engagement si une fiche est gelée',t=>{
  const {add,g}=fixture(t)
  add('decision',{action:'hold',reason},3)
  assert.throws(()=>g.guard([1,2,3]),{status:409})
  g.guard([1,2])
})
test('GEO052 · opposition héritée uniquement par les descendants et levée par un tiers',t=>{
  const {add,g}=fixture(t)
  add('decision',{action:'hold',reason})
  assert.deepEqual([...g.blocked()],[1,2])
  const data={action:'release',reason,proof:'PV 01'}
  assert.throws(()=>add('decision',data),{status:403})
  add('decision',data,1,second)
  assert.deepEqual([...g.blocked()],[1])
})
test('GEO053 · comparaison d’états par identifiant stable',t=>{
  const {add,put,base,read}=fixture(t)
  add('decision',{action:'snapshot',reason})
  add('map',map)
  put('lots',{...base,number:'008'})
  assert.deepEqual(read().plans[5].changes.map(c=>c[2]),['Renuméroté','Tracé modifié'])
  assert.deepEqual(changes([{id:1,label:'A'}],[{id:3,label:'C'}]).map(c=>c[2]),['Retiré','Créé'])
})
test('GEO055 · vérification complète, visa distinct sur version courante, invalidation après modification',t=>{
  const setup=fixture(t),{add,read,g,put,base}=setup
  const stale=read().revision
  prepare(setup)
  assert.deepEqual(read().status[1].issues,[])
  assert.throws(()=>add('decision',approval,1,second,stale),{status:409})
  assert.throws(()=>add('decision',approval),{status:403})
  add('decision',approval,1,second)
  assert.equal(read().status[1].state,'Visé')
  g.guard([1])
  put('lots',{...base,price:999999})
  assert.throws(()=>g.guard([1]),{status:409})
})
test('GEO056 · gel et traçabilité de la demande puis de la confirmation par canal',t=>{
  const {add,g,read}=fixture(t)
  add('decision',{action:'hold',reason})
  const d={action:'withdraw',channel:'Agence',reason}
  assert.throws(()=>add('decision',{...d,confirmed:true}))
  add('decision',d)
  add('decision',{...d,confirmed:true})
  assert.deepEqual(read().records.slice(1).map(r=>r.data.confirmed),[false,true])
  assert.throws(()=>g.guard([1]))
})
test('GEO057 · les versions concurrentes subsistent après arbitrage',t=>{
  const {add,read}=fixture(t),rev=read().revision
  add('map',map)
  const other={contour:map.contour.map(([x,y])=>[x+0.1,y])}
  const result=add('map',other,1,second,rev,true)
  assert.ok(result.conflict)
  assert.equal(read().status[1].pending.length,1)
  add('decision',{action:'resolve',reason,choice:'proposed',source:result.id})
  assert.equal(read().status[1].pending.length,0)
  assert.deepEqual(read().records.filter(r=>r.kind==='map').map(r=>r.data.contour),[map.contour,other.contour])
})
test('GEO060 · vérifier contours, liens et surfaces, refuser les pertes à la restauration',t=>{
  const {backup,add}=fixture(t),target=fixture(t)
  const before=backup.createSnapshot()
  add('map',map)
  add('files',{action:'register',label:'Plan',lotIds:[1,2],files:[{name:'Plan.pdf',size:832,sha256:'a'.repeat(64)}]})
  const snapshot=backup.createSnapshot()
  assert.throws(()=>backup.restoreSnapshot(before,{mode:'replace'}),{status:409})
  const report=target.backup.restoreSnapshot(snapshot)
  assert.equal(report.geo560.links,2)
  assert.equal(report.geo560.contours,1)
  target.backup.restoreSnapshot(snapshot,{mode:'replace'})
  assert.deepEqual(target.backup.createSnapshot().data.geo560,snapshot.data.geo560)
  snapshot.data.records.lots[0].area++
  snapshot.checksum=createHash('sha256').update(JSON.stringify(snapshot.data)).digest('hex')
  assert.throws(()=>target.backup.restoreSnapshot(snapshot),/géographique/)
})

import './public/geo560.js'
import './public/cases-core.js'
import './public/cases-land.js'
test('GEO054 · réexaminer une imputation principale ou secondaire avant division',t=>{
  const {base}=fixture(t)
  const review=details=>caseTools.review(caseTools.find('lotReferences'),{
    former:'007',change:'Projet de division',frontage:'Simple façade',children:'R1:200;R2:300',commitment:'Non'
  },{stage:'approved',id:15,record:base,state:{lots:[base],caseFiles:[
    {id:8,caseType:'saleAllocation',stage:'approved',linkedId:details.id,details}
  ]},today:'2026-01-01'}).errors
  assert.deepEqual(review({id:4,amount:30,split:'2:60'}),[])
  for(const d of [{id:1,amount:40},{id:4,split:'3:20, 1:60'}])assert.match(review(d).join(),/règlements/)
})
test('GEO058 · couverture du stock actif uniquement',()=>{
  const rows=geoMetrics({lots:[{id:1,status:'Inactif'},{id:2},{id:3},{id:4}],records:[],
    status:{2:{contour:true,state:'Visé'},3:{contour:true},4:{contour:false}}})
  assert.deepEqual(rows.slice(0,4).map(x=>x[1]),[3,1,1,1])
})
test('GEO059 · séparer ancienneté des demandes et délai des réponses reçues',()=>{
  const rows=geoMetrics({lots:[],today:'2026-05-30',records:[
    {kind:'checks',id:1,lotId:1,data:{action:'request',date:'2026-05-01'}},
    {kind:'checks',id:2,lotId:1,data:{action:'request',date:'2026-05-10'}},
    {kind:'checks',id:3,lotId:1,data:{action:'response',date:'2026-05-14',requestId:2}}
  ]})
  assert.deepEqual(rows.slice(-2).map(x=>x[1]),['1 · 29 j max.','1 · 4 j'])
})

test('GEO057 · reprise idempotente d’un brouillon et limitation du profil foncier',t=>{
  const {g,read,add}=fixture(t)
  add('decision',{action:'hold',reason:'Opposition privée'})
  const input={kind:'map',lotId:1,data:map,operation:crypto.randomUUID(),revision:read().revision,keepConflict:true}
  const field={...user,role:'foncier',id:9}
  const first=g.append(input,field)
  const retry=g.append(input,field)
  assert.equal(retry.id,first.id)
  assert.equal(retry.replay,true)
  assert.throws(()=>g.append({...input,lotId:2},field),{status:409})
  const filtered=g.read(field)
  assert.equal(filtered.records.length,1)
  assert.ok(!JSON.stringify(filtered).includes('Opposition privée'))
  assert.equal(read().records.length,2)
})
