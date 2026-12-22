import demoLogin from './scripts/demo-login.cjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {existsSync,readFileSync} from 'node:fs'
import './public/land-rules.js'
import './public/geo-vault.js'
import {register} from './geo-register.mjs'
import {createGeoVault,hasGeoVault} from './geo-vault.mjs'
import {createBackupService} from './backup.mjs'

const actor={agencyId:7,role:'manager',id:4,restrictions:[],name:'Responsable',login:'gestion'}
const pdf=Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF')
const deposit={action:'deposit',name:'Plan 007.pdf',base64:pdf.toString('base64')}
const digest=b=>createHash('sha256').update(b).digest('hex')
function agency(t,{id=7,empty=false,cloud=false}={}){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec('CREATE TABLE agency_binding(agencyId INTEGER PRIMARY KEY,uuid TEXT UNIQUE);'+
    'CREATE TABLE records(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(kind,id));'+
    'CREATE TABLE counters(kind TEXT PRIMARY KEY,n INTEGER);'+
    'CREATE TABLE audit(seq INTEGER PRIMARY KEY,at TEXT DEFAULT CURRENT_TIMESTAMP,action TEXT,kind TEXT,id TEXT,actor TEXT);'+
    'CREATE TABLE receipts(seq INTEGER PRIMARY KEY,token TEXT,payload TEXT,paymentId TEXT);')
  db.prepare('INSERT INTO agency_binding VALUES(?,?)').run(id,'agency-'+id)
  function add(kind,data){db.prepare('INSERT INTO records VALUES(?,?,?)').run(kind,String(data.id),JSON.stringify(data))}
  if(!empty){
    add('developments',{id:5,name:'Démo',city:'Grand-Lahou',ownerId:1})
    for(const lot of [1,2,3])add('lots',{id:lot,number:String(lot),developmentId:5,area:500,status:'Disponible'})
  }
  const list=k=>db.prepare('SELECT data FROM records WHERE kind=?').all(k).map(r=>JSON.parse(r.data))
  const registry=register(db,list)
  const vault=createGeoVault(db,list,{cloud})
  const backup=createBackupService(db,{agencyId:id})
  return {db,registry,vault,backup}
}

test('GEO047 · un seul BLOB par agence, rattachements multiples et rejeu sans double événement',async t=>{
  const {db,registry,vault}=agency(t)
  const revision=registry.read(actor).revision
  const first=vault.save({...deposit,lotIds:[1,2]},actor)
  assert.deepEqual(first,{id:1,lotIds:[1,2],replay:false})
  assert.notEqual(registry.read(actor).revision,revision)
  assert.deepEqual([...registry.blocked()],[1,2])
  const second=vault.save({...deposit,name:'Autre nom.pdf',lotIds:[2,3]},actor)
  assert.deepEqual(second,{id:1,lotIds:[3],replay:false})
  assert.deepEqual(vault.save({...deposit,lotIds:[1,2,3]},actor),{id:1,lotIds:[],replay:true})
  assert.equal(db.prepare('SELECT count(*) n FROM geo_vault').get().n,1)
  const events=registry.read(actor).records
  assert.equal(events.length,2)
  assert.equal(JSON.stringify(events).includes(deposit.name),false)
  assert.equal(JSON.stringify(events).includes(deposit.base64),false)
  const [row]=vault.list(actor).originals
  assert.deepEqual(row.lotIds,[1,2,3])
  assert.equal(row.name,deposit.name)
  assert.equal('bytes' in row,false)
  const copy=vault.read(1,actor)
  assert.equal(copy.sha256,digest(pdf))
  assert.deepEqual(Buffer.from(await (await geovault.checkedBlob(row,copy)).arrayBuffer()),pdf)
  const bad=Buffer.from(pdf)
  bad[9]^=1
  await assert.rejects(geovault.checkedBlob(row,{...copy,base64:bad.toString('base64')}),/Empreinte/)
  assert.equal(db.prepare("SELECT count(*) n FROM audit WHERE action='read' AND kind='geo_vault'").get().n,1)
})

test('GEO048 · file privée calculée sans ancrage sur le lot ouvert puis rapprochement atomique',t=>{
  const {vault,registry}=agency(t)
  const revision=registry.read(actor).revision
  const {id}=vault.save(deposit,actor)
  assert.deepEqual(vault.list(actor).originals.filter(e=>!e.lotIds.length).map(e=>e.id),[id])
  assert.equal(registry.read(actor).revision,revision)
  assert.deepEqual([...registry.blocked()],[])
  const link={action:'link',source:id,lotIds:[2]}
  assert.throws(()=>vault.save({...link,lotIds:[2,404]},actor),/hors agence/)
  assert.throws(()=>vault.save({...link,sha256:'f'.repeat(64)},actor),/différent/)
  assert.equal(vault.list(actor).originals[0].lotIds.length,0)
  assert.equal(vault.save(link,actor).replay,false)
  assert.equal(vault.save(link,actor).replay,true)
  assert.deepEqual([...registry.blocked()],[2])
  assert.equal(vault.list(actor).originals.filter(e=>!e.lotIds.length).length,0)
})

test('Coffre · agences cloisonnées et refus complet après restriction ou changement de rôle',t=>{
  const {vault}=agency(t)
  const other=agency(t,{id:8}).vault
  vault.save(deposit,actor)
  const user8={...actor,agencyId:8}
  assert.deepEqual(other.list(user8).originals,[])
  assert.throws(()=>other.read(1,user8),{status:404})
  assert.equal(other.save(deposit,user8).replay,false)
  for(const user of [user8,{...actor,role:'foncier'},{...actor,active:false},...['readOnly','exports','scanner','delete'].map(r=>({...actor,restrictions:[r]}))]){
    for(const call of [()=>vault.list(user),()=>vault.save(deposit,user),()=>vault.read(1,user)])assert.throws(call,{status:403})
  }
})

test('Coffre · refus de faux formats, octets altérés, dépassements et annulation en cas de journal indisponible',t=>{
  const {vault,db}=agency(t,{cloud:true})
  for(const data of [{name:'../plan.pdf'},{name:'x.exe'},{name:'photo.jpg'},{base64:'abc!'},{sha256:'b'.repeat(64)},{lotIds:[404]}])
    assert.throws(()=>vault.save({...deposit,...data},actor))
  assert.equal(hasGeoVault(db),false)
  db.exec("CREATE TRIGGER refuse BEFORE INSERT ON geo_register BEGIN SELECT RAISE(ABORT,'interruption'); END")
  assert.throws(()=>vault.save({...deposit,lotIds:[1]},actor),/interruption/)
  assert.equal(hasGeoVault(db),false)
  const heavy=Buffer.concat([pdf,Buffer.alloc(2500000)])
  const input={...deposit,base64:heavy.toString('base64')}
  assert.ok(Buffer.byteLength(JSON.stringify(input))<4*1024*1024)
  vault.save(input,actor)
  heavy[2000]=22
  assert.throws(()=>vault.save({...deposit,base64:heavy.toString('base64')},actor),{status:413})
  assert.throws(()=>vault.save({...deposit,base64:Buffer.alloc(2900001).toString('base64')},actor),{status:413})
  db.prepare('UPDATE geo_vault SET bytes=?').run(heavy)
  assert.throws(()=>vault.read(1,actor),/altéré/)
  assert.throws(()=>vault.save(input,actor),/altéré/)
})

test('Coffre · restauration chiffrée sur agence vide, pièces orphelines et liens préservés',t=>{
  const {vault,backup}=agency(t)
  const target=agency(t,{empty:true})
  const before=backup.createSnapshot()
  vault.save(deposit,actor)
  assert.throws(()=>backup.restoreSnapshot(before,{mode:'replace'}),/originaux/)
  vault.save({...deposit,name:'Autre.pdf',base64:Buffer.concat([pdf,Buffer.from('\n')]).toString('base64'),lotIds:[1,3]},actor)
  const passphrase='coffre temporaire de recette'
  const encrypted=backup.createSnapshot({encryptPassphrase:passphrase})
  const dry=target.backup.restoreSnapshot(encrypted,{passphrase})
  assert.equal(dry.backupCounts.geoVault,2)
  assert.equal(dry.geo560.links,2)
  assert.equal(hasGeoVault(target.db),false)
  target.backup.restoreSnapshot(encrypted,{passphrase,mode:'replace'})
  assert.deepEqual(target.vault.list(actor),vault.list(actor))
  assert.equal(target.vault.read(1,actor).base64,deposit.base64)
  assert.deepEqual([...target.registry.blocked()],[1,3])
  target.backup.restoreSnapshot(encrypted,{passphrase,mode:'replace'})
  assert.equal(target.vault.list(actor).originals.length,2)
})

test('Coffre · restauration refusée pour un BLOB absent, un lot manquant ou une empreinte divergente',t=>{
  const {vault,backup}=agency(t)
  const target=agency(t,{empty:true})
  vault.save({...deposit,lotIds:[1]},actor)
  for(const damage of [
    data=>{delete data.geoVault},
    data=>{data.geoVault[0].agencyId=8},
    data=>{data.geoVault[0].sha256='0'.repeat(64)},
    data=>{data.geo560.events[0].data.lotIds=[990]},
    data=>{data.geoVault[0].base64=Buffer.from('%PDF-1.4\naltéré').toString('base64')}
  ]){
    const copy=backup.createSnapshot()
    damage(copy.data)
    copy.checksum=digest(JSON.stringify(copy.data))
    assert.throws(()=>target.backup.restoreSnapshot(copy,{mode:'replace'}))
    assert.equal(hasGeoVault(target.db),false)
    assert.equal(target.db.prepare('SELECT count(*) n FROM records').get().n,0)
  }
})

const executablePath=process.env.CHROMIUM_PATH||'/usr/bin/chromium'
let chromium
try{chromium=createRequire(import.meta.url)('playwright').chromium}catch{}
test('Coffre · parcours mobile réel de dépôt, rapprochement puis récupération contrôlée',{
  skip:!chromium||!existsSync(executablePath)
},async t=>{
  const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),stdio:['ignore','pipe','inherit'],
    env:{...process.env,HOST:'127.0.0.1',PORT:'0',DB_PATH:':memory:',NODE_ENV:'test'}})
  t.after(()=>server.kill())
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(20000)})
  const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
  const browser=await chromium.launch({executablePath})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:800},serviceWorkers:'block'})
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('dialog',d=>d.accept())
  await page.goto(url)
  await demoLogin(page)
  await page.waitForSelector('.dash-qa-primary')
  await page.evaluate(()=>go('lots'))
  await page.click('[data-action=geo560]')
  await page.click('[data-lot="3"]')
  await page.click('[data-tab=files]')
  const box=page.locator('.geo-vault')
  await box.getByText('Déposer un original',{exact:true}).click()
  await box.locator('[data-upload]').setInputFiles({name:deposit.name,mimeType:'application/pdf',buffer:pdf})
  await box.locator('[data-submit]').click()
  await box.locator('[data-origin] summary').click()
  assert.equal(await box.evaluate(n=>n.scrollWidth<=n.clientWidth+2),true)
  assert.equal(await page.evaluate(async()=>(await api('geo-vault')).originals[0].lotIds.length),0)
  const sent=page.waitForResponse(res=>res.url().endsWith('/api/geo-vault')&&res.request().method()==='POST')
  await box.locator('[data-link]').click()
  assert.equal((await sent).ok(),true)
  await box.getByText('Originaux du lot · 1',{exact:true}).waitFor()
  const checks=await page.evaluate(async()=>({
    links:(await api('geo-vault')).originals[0].lotIds,
    publicState:JSON.stringify(await api('state?photos=0')),
    journal:JSON.stringify(await api('geo560')),
    method:(await fetch('/api/geo-vault/1')).status
  }))
  assert.deepEqual(checks.links,[3])
  assert.equal(checks.method,405)
  const verification=await page.evaluate(async()=>{
    const snapshot=await api('backup/export')
    const summary=await api('backup/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({snapshot,mode:'dry-run'})})
    return {size:snapshot.data.geoVault[0].size,count:summary.backupCounts.geoVault,leak:JSON.stringify(summary).includes(snapshot.data.geoVault[0].base64)}
  })
  assert.deepEqual(verification,{size:pdf.length,count:1,leak:false})
  for(const str of [checks.publicState,checks.journal]){
    assert.equal(str.includes(deposit.base64),false)
    assert.equal(str.includes(deposit.name),false)
  }
  await box.locator('[data-origin] summary').click()
  const download=page.waitForEvent('download')
  await box.locator('[data-download]').click()
  const file=await download
  assert.equal(file.suggestedFilename(),deposit.name)
  assert.deepEqual(readFileSync(await file.path()),pdf)
  assert.deepEqual(errors,[])
})

test('Coffre · un rattachement retire un visa existant, le rejeu après nouvelle revue le préserve',t=>{
  const {db,registry,vault}=agency(t)
  function put(kind,row){db.prepare('INSERT OR REPLACE INTO records VALUES(?,?,?)').run(kind,String(row.id),JSON.stringify(row))}
  put('lots',{id:1,number:'007',area:500,developmentId:5,blockCode:'04',phaseCode:'B',status:'Disponible',price:1000000,usageType:'Commercialisable'})
  put('developments',{id:5,name:'Lagune Démo',city:'Grand-Lahou',planVersion:'V1',regime:'Urbain',ownerId:7,visa:'PV',reviewedBy:'Direction'})
  put('mandates',{id:3,ownerId:7,start:'2020-01-01',end:'2099-12-31',landRight:'Réservation et vente'})
  const read=()=>registry.read(actor)
  const add=(kind,data,user=actor)=>registry.append({kind,data,lotId:1,revision:read().revision},user)
  const date=read().today,later=new Date(Date.parse(date)+86400000*7).toISOString().slice(0,10)
  add('refs',{type:'designation',plan:'Plan A',version:'V1',phase:'B',blockMode:'numbered',block:'04',number:'007',from:'2025-01-01',source:'Plan signé',approval:'AP-1'})
  add('map',{contour:[[-5,5],[-4.9998,5],[-4.9998,5.0002],[-5,5.0002]]})
  const outline='A 0 0;B 20 0;C 20 25;D 0 25'
  add('topo',{method:'GNSS professionnel',source:'PV 1',technician:'Démo',date,crs:'LOCAL M',frame:'Trame T',unit:'m',accuracy:0.03,tolerance:2,distanceTolerance:0.2,near:0.05,outline,baseline:outline,end:'0 0',roads:'0 0;20 0'})
  const title={title:'007',jurisdiction:'Grand-Lahou',date}
  const requestId=add('checks',{action:'request',...title,service:'Conservation',applicant:'Mandataire A',authority:'Mandat 11',reference:'Dépôt 17',followUp:later}).id
  add('checks',{action:'response',...title,requestId,scope:'individual',reference:'État 587',outcome:'clear',assessment:'Droits et titulaires examinés',reviewOn:later})
  const approve=()=>add('decision',{action:'approve',reason:'Lecture du dossier complet',documents:true,boundaries:true,rights:true,proof:'PV-02'},{...actor,id:9,login:'second'})
  approve()
  const request={...deposit,lotIds:[1]}
  vault.save(deposit,actor)
  assert.equal(read().status[1].state,'Visé')
  vault.save(request,actor)
  assert.equal(read().status[1].state,'Visa requis')
  assert.throws(()=>registry.guard([1]),{status:409})
  approve()
  assert.equal(vault.save(request,actor).replay,true)
  assert.equal(read().status[1].state,'Visé')
})
