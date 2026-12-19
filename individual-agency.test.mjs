// Recette individuelle du registre, des affectations, du rapprochement et des mandats.
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {application} from './server.mjs'
import match from './public/client-match.js'

const today='2025-07-01'
const clients=[
  {id:1,name:'Ada Koffi',role:'Propriétaire',phone:'0701122334',address:'Quartier Nord',postalAddress:'BP 1',birthName:'Yao',idNumber:'CI009874',birthDate:'1980-04-01'},
  {id:2,name:'Ada Koffi',phone:'+2250701122334',role:'Locataire',birthDate:'1993-04-01'},
  {id:3,name:'Ali',role:'Prospect',phone:'+33611111111'},
  {id:4,name:'Dago',role:'Prospect',phone:'0100000000'}
]
const property={id:10,ownerId:1}
const mandate={id:20,propertyId:10,ownerId:1,start:'2025-01-01',end:'2025-12-31'}
const agency={id:1,license:'SIEGE'}
const data={contacts:clients,properties:[property],lots:[{id:31},{id:32}],prospects:[{id:15,name:'Ama'}]}
const entry=(caseType,details,linkedId=1,id=91)=>({id,caseType,details,linkedId,stage:'approved'})
function review(type,d,{files=[],stage='approved',record,extra={},day=today}={}){
  const def=caseTools.find(type)
  return caseTools.review(def,d,{record:record||({properties:property,contacts:clients[0],mandates:mandate,agency})[def.link],
    state:{...data,caseFiles:files,...extra},stage,today:day,id:9999})
}
function ok(type,d,ctx){
  const result=review(type,d,ctx)
  assert.deepEqual(result.errors,[],type+' · '+result.errors.join())
  return result.metrics
}
function rejects(pattern,type,d,ctx){assert.match(review(type,d,ctx).errors.join(),pattern)}
const fcfa=s=>Number(s.replace(/[^0-9-]/g,''))
let app,admin,manager
after(()=>app?.close())
async function request(cookie,method,path,body,status=200){
  const input=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
  const req={method,url:'/api/'+path,headers:{host:'127.0.0.1:5173','content-type':'application/json',cookie},
    socket:{remoteAddress:'127.0.0.1'},[Symbol.asyncIterator]:()=>input[Symbol.asyncIterator]()}
  let value,session
  const res={statusCode:200,setHeader(k,v){if(k.toLowerCase()==='set-cookie')session=String(v).split(';')[0]},end(v){value=JSON.parse(v)}}
  try{await app.respond(req,res)}catch(e){res.statusCode=e.status||500;value={error:e.message}}
  assert.equal(res.statusCode,status,method+' '+path+' '+(value?.error||''))
  return session&&path==='auth/login'?session:value
}
async function connect(){
  if(manager)return
  app=await application(':memory:')
  admin=await request('','POST','auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
  const account={role:'manager',agencyId:1,login:'review.manager',name:'Direction',password:'CheckManager!2026'}
  const {code}=await request(admin,'POST','admin/users',account)
  manager=await request('','POST','auth/login',{login:account.login,password:account.password,code})
}
const submit=(caseType,details,linkedId=1,fields={})=>request(admin,'POST','caseFiles',{caseType,details,linkedId,stage:'review',evidence:'PJ',...fields},201)
const approve=file=>request(manager,'PATCH','caseFiles/'+file.id,{stage:'approved',expectedRevision:file.revision})
const reload=id=>request(admin,'GET','caseFiles/'+id)

const branch={entity:'Sud',unit:'Antenne',license:'SUD',prefix:'SD',source:'Registre A',controller:'Yao',checked:'2025-04-01',activity:'Transaction'}
const team={member:'B',team:'Ouest',sector:'Grand-Lahou',date:'2024-01-01'}
const rotation={sector:team.sector,team:team.team,roster:'A,B,C',last:'A',from:'2025-07-01',weekdays:'2'}
const transfer={sector:team.sector,team:team.team,from:'A',to:'B',original:'X',earned:156000,portfolio:'PT-1',date:'2025-01-03'}
const delegation={holder:'A',substitute:'B',start:'2025-06-01',end:'2025-06-30',scope:'Même agence',status:'Actif',right:'Lecture',action:'Consulter',asOf:'2025-06-30'}
const discount={role:'Commercial',author:'Maha',base:500000,limit:5,discount:6}
test('EX002 · refus de reprise de l’agrément principal même avec le même nom commercial',()=>{
  const subsidiary={...branch,unit:'Filiale'}
  rejects(/siège/,'branchLicense',{...subsidiary,license:' siege '})
  const ctx={files:[entry('branchLicense',{...branch,unit:'Siège',license:'N° 1'})]}
  rejects(/propre agrément/,'branchLicense',{...subsidiary,license:'n° 1'},ctx)
  ok('branchLicense',subsidiary,ctx)
})
test('EX003 · relecture de la preuve de contrôle après visa',async()=>{
  await connect()
  const saved=await approve(await submit('branchLicense',branch))
  const row=await reload(saved.id)
  assert.equal(row.metrics.Contrôle,'2025-04-01 · Yao · Registre A')
  assert.equal(row.details.source,branch.source)
  assert.equal(row.approvedBy,'review.manager')
})
test('EX004 · la suspension bloque dès sa prise d’effet et prend fin à la réactivation',()=>{
  const ctx={files:[entry('brokerStatus',{member:'b',date:today,status:'Suspendu'})]}
  ok('sectorTeam',{...team,date:'2025-06-30'},ctx)
  rejects(/suspendu/,'sectorTeam',{...team,date:today},ctx)
  ctx.files.push(entry('brokerStatus',{member:'B',date:'2025-07-02',status:'Actif'}))
  ok('sectorTeam',{...team,date:'2025-07-02'},ctx)
})
test('EX005 · le rapport historique conserve l’antenne fermée et exclut les nouveaux relevés',()=>{
  const day={entity:'Sud',sector:'Plateau',date:'2025-06-30',amount:79000,proof:'PJ'}
  const ctx={files:[{...entry('branchLicense',{...branch,closed:today}),stage:'archived',approvedBy:'X'}]}
  assert.equal(ok('branchActivity',day,ctx).Établissement,'Antenne')
  rejects(/fermé/,'branchActivity',{...day,date:today},ctx)
  ctx.files.push(entry('branchActivity',day),entry('branchActivity',{...day,entity:'Nord',amount:17000}))
  const report=ok('branchComparison',{a:'Sud',b:'Nord',sector:'Plateau',start:day.date,end:today},ctx)
  assert.equal(fcfa(report.A),79000)
})
test('EX006 · deux équipes actives couvrent Grand-Lahou sans compter les équipes sortantes',()=>{
  const files=[entry('sectorTeam',team),entry('sectorTeam',{...team,team:'Est',end:'2024-12-31'})]
  const r=ok('sectorTeam',{...team,team:'Nord',member:'C',date:today},{files})
  assert.equal(r['Équipes à la date d’effet'],'NORD, OUEST')
})
test('EX007 · simulation de suppléance à la date limite puis le lendemain',()=>{
  assert.match(ok('delegationCheck',delegation).Simulation,/Compatible/)
  const end=ok('delegationCheck',{...delegation,asOf:today})
  assert.match(end.Simulation,/Hors période/)
  assert.equal(end['Validité aujourd’hui'],'Terminée')
})
test('EX008 · le plafond de remise est inclusif et le dépassement exige une référence de visa',()=>{
  assert.equal(ok('discountReview',{...discount,discount:5}).Visa,'Dans le plafond')
  rejects(/hors plafond/,'discountReview',{...discount,reviewer:'Alex'})
  assert.equal(fcfa(ok('discountReview',{...discount,reviewer:'Alex',visa:'V'}).Net),470000)
})
test('EX009 · le déclarant ne peut approuver la dérogation avec un autre nom dans le formulaire',async()=>{
  await connect()
  rejects(/créateur/,'discountReview',{...discount,reviewer:' MAHA ',visa:'V'})
  const row=await submit('discountReview',{...discount,reviewer:'Alex',visa:'V'})
  await request(admin,'PATCH','caseFiles/'+row.id,{expectedRevision:1,stage:'approved'},403)
  assert.equal((await reload(row.id)).stage,'review')
  assert.equal((await approve(row)).stage,'approved')
})
test('EX012 · la rotation évite les absences et les suspensions au prochain créneau',()=>{
  const ctx={files:[entry('brokerStatus',{member:'C',date:today,status:'Suspendu'})]}
  assert.equal(ok('dutyRotation',{...rotation,absent:'b'},ctx)['Agent proposé'],'A')
  rejects(/disponible/,'dutyRotation',{...rotation,absent:'A,B'},ctx)
})
test('EX013 · les dossiers ouverts passent au nouveau titulaire après exécution, une seule fois',async()=>{
  await connect()
  await approve(await submit('sectorTeam',team))
  const task=stage=>submit('clientProfile',{purpose:'Visite d’achat',identity:'Non demandée',mobile:'0700123456'},1,{stage,assignee:'A',reviewSector:team.sector})
  const first=await task('draft'),second=await task('review'),closed=await approve(await task('review'))
  const row=await approve(await submit('portfolioTransfer',{...transfer,taskIds:first.id+','+second.id,closed:String(closed.id)}))
  assert.equal((await reload(first.id)).assignee,'A')
  const path='case-executions/'+row.id,confirm={confirmation:String(row.id),expectedRevision:row.revision}
  const result=await request(manager,'POST',path,confirm)
  assert.deepEqual(result.execution.result.taskIds,[first.id,second.id])
  assert.equal((await request(manager,'POST',path,confirm)).replay,true)
  for(const id of [first.id,second.id]){
    const saved=await reload(id)
    assert.equal(saved.assignee,'B')
    assert.equal(saved.revision,2)
    assert.equal(saved.history.at(-1).transferId,row.id)
  }
  assert.equal((await reload(closed.id)).assignee,'A')
  const fresh=await task('draft'),stale=await task('draft')
  const later=await approve(await submit('portfolioTransfer',{...transfer,portfolio:'PT-2',taskIds:fresh.id+','+stale.id}))
  await request(admin,'PATCH','caseFiles/'+stale.id,{stage:'draft',note:'Changement de périmètre',expectedRevision:1})
  await request(manager,'POST','case-executions/'+later.id,{confirmation:String(later.id),expectedRevision:later.revision},409)
  assert.equal((await reload(fresh.id)).assignee,'A')
  assert.equal((await reload(stale.id)).assignee,'A')
})
test('EX014 · le changement de titulaire conserve le commercial initial et les commissions acquises',()=>{
  const ctx={files:[entry('portfolioTransfer',transfer),entry('sectorTeam',{...team,member:'C'})]}
  const next={...transfer,from:'B',to:'C',date:today}
  const r=ok('portfolioTransfer',next,ctx)
  assert.match(r['Commissions conservées'],/^X · /)
  assert.equal(fcfa(r['Commissions conservées']),156000)
  for(const patch of [{original:'B'},{earned:155999}])rejects(/commissions/,'portfolioTransfer',{...next,...patch},ctx)
})
test('EX015 · délégation interagences en consultation uniquement',()=>{
  const other={...delegation,scope:'Autre agence'}
  assert.match(ok('delegationCheck',other).Simulation,/Compatible/)
  assert.match(ok('delegationCheck',{...other,action:'Modifier'}).Simulation,/Lecture seule/)
  rejects(/lecture seule/,'delegationCheck',{...other,right:'Lecture et modification'})
})
test('EX016 · deux antennes avec des séries distinctes et refus de préfixe homographe',()=>{
  const ctx={files:[entry('branchLicense',branch)]}
  const north={...branch,entity:'Nord',license:'NRD',prefix:'ND'}
  assert.equal(ok('branchLicense',north,ctx).Série,'ND-2025-…')
  assert.equal(ok('branchLicense',branch).Série,'SD-2025-…')
  rejects(/déjà attribuée/,'branchLicense',{...north,prefix:' sd '},ctx)
})
test('EX017 · un mardi fermé reporte le seul créneau au mardi suivant',()=>{
  assert.equal(ok('dutyRotation',rotation)['Prochain créneau'],today)
  assert.equal(ok('dutyRotation',{...rotation,closure:today})['Prochain créneau'],'2025-07-08')
})
test('EX018 · liste et totaux des visas selon le secteur sélectionné',()=>{
  const elements={}
  const root={querySelector:s=>elements[s]??={value:''}}
  const file=(id,sector,stage='review')=>({...entry('sectorTeam',{...team,sector},1,id),stage})
  const state={agency:[agency],contacts:[],caseFiles:[file(51,'Est'),file(52,'Ouest'),file(53,'Est','approved'),{...file(54,'Ouest'),reviewSector:' est '}]}
  const window={}
  runInNewContext(readFileSync(new URL('./public/cases-ui.js',import.meta.url),'utf8'),
    {window,caseTools,logisCases,el:()=>root,state,esc:String,canWrite:()=>false,canExport:()=>false,today:()=>today})
  window.renderCaseFiles()
  elements['[data-status]'].value='review'
  elements['[data-sector]'].value='EST'
  elements['[data-sector]'].onchange()
  const html=elements['[data-list]'].innerHTML
  assert.match(html,/data-id="51"/)
  assert.match(html,/data-id="54"/)
  assert.doesNotMatch(html,/data-id="5[23]"/)
  assert.match(elements['.case-stats'].innerHTML,/Visas attendus.*?<strong>2<\/strong>/)
})

const profile={purpose:'Visite d’achat',identity:'Non demandée'}
const company={representative:2,branch:'Cocody',localContact:3,authority:'ACT-3'}
const people=()=>match.dossiers(data,today)
test('EX021 · un bailleur acheteur garde son identifiant dans la recherche par lot ou bail',()=>{
  const rows=match.dossiers({...data,lots:[{clientId:1,status:'Vendu',number:'C-123'}],leases:[{id:76,propertyId:10,tenantId:2}]},today)
  const owner=match.search(rows,'Lot C-123')[0]
  assert.equal(owner.id,1)
  assert.ok(owner.roles.includes('Bailleur')&&owner.roles.includes('Acheteur'))
  assert.equal(rows.filter(r=>r.id===1).length,1)
  assert.ok(match.search(rows,'Bail 76').some(r=>r.id===1))
})
test('EX022 · le nom de naissance reste indexé après un changement de nom usuel',()=>{
  const rows=match.dossiers({contacts:[{...clients[0],name:'Ada Yapi',usageName:'Yapi'}]},today)
  assert.equal(match.search(rows,'YAO')[0].name,'Ada Yapi')
  assert.equal(match.search(rows,'Yapi')[0].id,1)
})
test('EX023 · conservation du zéro après l’indicatif ivoirien',()=>{
  assert.equal(ok('clientProfile',{...profile,mobile:'01 02 03 04 05'}).Téléphone,'+2250102030405')
  assert.equal(match.phone('00225 01 02 03 04 05'),'+2250102030405')
  rejects(/chiffres/,'clientProfile',{...profile,mobile:'+225102030405'})
})
test('EX024 · deux membres d’une famille partageant un téléphone ont deux résultats',()=>{
  const rows=match.search(people(),'07 01 12 23 34')
  assert.deepEqual(rows.map(r=>r.id),[1,2])
  assert.ok(rows.every(r=>r.flags.includes('Téléphone partagé')))
  assert.equal(ok('clientProfile',profile)['Autres fiches avec ce numéro'],'1')
})
test('EX025 · conservation du préfixe français dans la fiche et la recherche',()=>{
  const number=ok('clientProfile',{...profile,mobile:'00 33 6 11 11 11 11'}).Téléphone
  assert.equal(number,'+33611111111')
  assert.deepEqual(match.search(people(),number).map(r=>r.id),[3])
})
test('EX026 · changement réel de boîte postale sans réécriture du domicile',async()=>{
  await connect()
  const person=await request(admin,'POST','contacts',{name:'Bamba Aya',phone:'0101122334',role:'Prospect',address:'Centre',postalAddress:'BP 3'},201)
  await request(admin,'PATCH','contacts/'+person.id,{postalAddress:'BP 31'})
  const record=await request(admin,'GET','contacts/'+person.id)
  assert.equal(record.address,'Centre')
  assert.equal(ok('clientProfile',profile,{record})['Boîte postale'],'BP 31')
})
test('EX027 · un repère suffit sans numéro de rue',()=>{
  const record={id:8,phone:'0101122334',landmark:'après le marché'}
  const m=ok('clientProfile',profile,{record})
  assert.equal(m.Repère,'après le marché')
  assert.equal(m.Domicile,'Non renseigné')
})
test('EX028 · le représentant doit exister et être distinct de la société',()=>{
  const ctx={record:{id:5,name:'Agence SAS'}}
  assert.equal(ok('clientCompany',company,ctx).Représentant,clients[1].name)
  for(const representative of [5,999])rejects(/distincte/,'clientCompany',{...company,representative},ctx)
})
test('EX029 · les interlocuteurs locaux ne se remplacent pas entre succursales',()=>{
  const ctx={files:[entry('clientCompany',company)]}
  const other=ok('clientCompany',{...company,branch:'Marcory',localContact:4},ctx)
  assert.equal(other.Interlocuteur,'Dago')
  assert.equal(ok('clientCompany',company).Interlocuteur,'Ali')
  rejects(/désignation/,'clientCompany',{...company,branch:' cocody ',localContact:4},ctx)
})
test('EX030 · expiration la veille et pièce encore valide le dernier jour',()=>{
  const record={...clients[0],idExpiry:'2025-06-30'}
  assert.equal(ok('clientProfile',profile,{record}).Identité,'Pièce expirée à revoir')
  const rental={purpose:'Location',identity:'Contrôlée'}
  rejects(/pièce/,'clientProfile',rental,{record})
  ok('clientProfile',rental,{record,day:record.idExpiry})
})
test('EX031 · la recherche et la comparaison ne renvoient jamais le numéro complet',()=>{
  const row=match.search(people(),'#1')[0]
  assert.equal(row.document,'••••74')
  assert.doesNotMatch(JSON.stringify(row),/CI009874/)
  assert.deepEqual(match.search(people(),'CI009874'),[])
  assert.equal(match.dossiers(data,today,false)[0].document,'')
})
test('EX032 · homonymes avec téléphone commun et dates de naissance incompatibles',()=>{
  const rows=match.search(people(),'Ada')
  assert.equal(rows.length,2)
  assert.ok(rows.every(r=>r.flags.includes('Homonyme')))
  rejects(/contradictoires/,'identityUnion',{secondary:2,proof:'P',consent:'Oui'})
})
test('EX033 · la comparaison affiche les deux dates contradictoires et distingue les valeurs identiques',()=>{
  const diff=match.compare(...people().slice(0,2))
  assert.deepEqual(diff.find(x=>x.key==='birthDate').values,['1980-04-01','1993-04-01'])
  assert.equal(diff.find(x=>x.key==='birthDate').different,true)
  assert.equal(diff.find(x=>x.key==='phone').different,false)
})
async function linkedReceipt(){
  await connect()
  const before=await request(admin,'GET','state')
  const payment=before.payments.find(p=>p.snapshot?.tenant?.id)
  const tenant=payment.snapshot.tenant
  const duplicate=await request(admin,'POST','contacts',{name:'Nouvelle fiche '+tenant.name,role:'Prospect',phone:'0701234501'},201)
  const pending=await submit('identityUnion',{secondary:tenant.id,proof:'Original',consent:'Oui'},duplicate.id)
  const union=await approve(pending)
  return {union,payment,duplicate,tenant}
}
test('EX034 · une fusion visée retrouve le reçu sous son nouveau dossier avec le libellé initial',async()=>{
  const {payment,duplicate,tenant}=await linkedReceipt()
  const state=await request(admin,'GET','state')
  const found=match.search(match.dossiers(state,today),payment.receipt)
  assert.equal(found[0].id,duplicate.id)
  const original=state.payments.find(r=>r.id===payment.id)
  assert.equal(original.snapshot.tenant.name,tenant.name)
  assert.notEqual(original.snapshot.tenant.name,duplicate.name)
  assert.deepEqual(original,payment)
})
test('EX035 · le journal restaure les deux références sans accepter une dissociation non visée',async()=>{
  const union=entry('identityUnion',{secondary:2},1,30)
  const split={...entry('identitySplit',{unionId:30,reason:'Homonymie'},1,31),stage:'review'}
  const state={...data,caseFiles:[union,split],payments:[{receipt:'REC-221',snapshot:{tenant:{id:2}},date:today}]}
  const byReceipt=()=>match.search(match.dossiers(state,today),'REC-221')[0]
  assert.equal(byReceipt().id,1)
  split.stage='archived'
  split.approvedBy='Direction'
  const restored=byReceipt()
  assert.equal(restored.id,2)
  assert.match(restored.journal[0],/Dissociation visée #31/)
  assert.equal(match.search(match.dossiers(state,today),'#1')[0].id,1)
})
test('EX036 · un interlocuteur actif par canal et usage, remplacement après archivage',()=>{
  const d={recipient:3,channel:'Téléphone',purpose:'Relevés'}
  const ctx={files:[entry('clientMainContact',d)]}
  rejects(/Archiver/,'clientMainContact',{...d,recipient:4},ctx)
  ok('clientMainContact',{...d,recipient:4,channel:'Courrier'},ctx)
  ok('clientMainContact',{...d,recipient:4,purpose:'Prospection'},ctx)
  ctx.files[0].stage='archived'
  assert.equal(ok('clientMainContact',{...d,recipient:4},ctx).Interlocuteur,'Dago')
})
test('EX037 · le refus commercial conserve les avis contractuels et exclut les relances',()=>{
  const d={channel:'Téléphone',commercial:'Non',notices:'Oui',source:'Accord',effective:today}
  assert.equal(ok('clientCommunication',d)['Avis contractuels'],'Oui')
  const record={...data,lots:[],developments:[{id:1,city:'Dabou'}],caseFiles:[
    entry('buyerSearch',{cities:'Dabou',minimum:100,budget:500000,paused:'Non'}),entry('clientCommunication',d)]}
  const candidates=()=>prospectSales.candidates({status:'Disponible',id:8,area:200,developmentId:1,price:300000},record,today,d.channel)
  assert.deepEqual(candidates(),[])
  d.commercial='Oui'
  assert.deepEqual(candidates(),[1])
})
test('EX039 · la visite d’achat sans pièce reste possible, la location exige un contrôle',()=>{
  assert.equal(ok('clientProfile',profile).Identité,'Non demandée')
  rejects(/Contrôler la pièce/,'clientProfile',{...profile,purpose:'Location'})
})
test('EX040 · motif, auteur et visa conservés à la relecture de la rectification acceptée',async()=>{
  await connect()
  const d={field:'Adresse',reason:'Erreur de quartier',source:'REC-01',decision:'Acceptée'}
  const row=await approve(await submit('clientCorrection',d))
  const saved=await reload(row.id)
  assert.equal(saved.author,'admin')
  assert.equal(saved.approvedBy,'review.manager')
  assert.equal(saved.details.reason,d.reason)
  assert.equal(saved.details.decision,'Acceptée')
})

const shares={from:'2025-01-01',right:'Indivision',owners:'1:60:ACT-A;2:40:ACT-B',expected:3,signed:3}
const power={chain:'1 > 2',authority:'Louer',requested:'Louer',proof:'PRO-1',death:'Non'}
const mutation={previous:1,next:3,effective:'2025-04-16',proof:'C-1',rent:150001,cost:0}
test('EX041 · un déclarant reste à vérifier en l’absence de référence d’examen',()=>{
  const d={person:3,right:'Succession',proof:'PJ'}
  assert.equal(ok('ownerClaim',d,{stage:'review'}).Contrôle,'À vérifier')
  rejects(/examen/,'ownerClaim',d)
  assert.equal(ok('ownerClaim',{...d,exam:'V-2'}).Contrôle,'Examiné en interne')
})
test('EX042 · refus des dates de jouissance inversées et acceptation d’un jour unique',()=>{
  rejects(/inversée/,'ownerShares',{...shares,until:'2024-12-31'})
  ok('ownerShares',{...shares,until:shares.from})
})
test('EX043 · une ventilation complète 60 et 40 conserve les parts par bien',()=>{
  assert.equal(ok('ownerShares',shares).Répartition,'100 %')
  const files=[entry('ownerShares',shares,10)]
  for(const [i,part] of [[0,60],[1,40]]){
    assert.equal(ok('ownerPortfolio',{asOf:today},{record:clients[i],files})['Quotes-parts'],'#10 · '+part+' %')
  }
})
test('EX044 · une ventilation de 95 % est refusée même avec toutes les signatures',()=>{
  const result=review('ownerShares',{...shares,owners:'1:60:A;2:35:B'})
  assert.equal(result.metrics.Répartition,'95 %')
  assert.match(result.errors.join(),/100 %/)
})
test('EX045 · l’usufruit et la nue-propriété exigent une instruction de versement',()=>{
  for(const right of ['Usufruit','Nue-propriété']){
    rejects(/instruction/,'ownerShares',{...shares,right})
    ok('ownerShares',{...shares,right,instruction:'Acte 83'})
  }
})
test('EX046 · chaque indivisaire est lié à sa pièce dans le dossier visé persistant',async()=>{
  await connect()
  const state=await request(admin,'GET','state')
  const ids=state.contacts.slice(0,2).map(c=>c.id)
  const owners=ids[0]+':60:ACT-A;'+ids[1]+':40:ACT-B'
  const row=await approve(await submit('ownerShares',{...shares,owners},state.properties[0].id))
  const saved=await reload(row.id)
  assert.deepEqual(saved.details.owners.split(';'),[ids[0]+':60:ACT-A',ids[1]+':40:ACT-B'])
  rejects(/justificatif/,'ownerShares',{...shares,owners:'1:60:A;2:40:'})
})
test('EX047 · deux signatures sur les trois exigées empêchent la validation',()=>{
  const result=review('ownerShares',{...shares,signed:2})
  assert.equal(result.metrics['Signatures manquantes'],'1')
  assert.match(result.errors.join(),/signatures/)
  assert.equal(ok('ownerShares',shares)['Signatures manquantes'],'0')
})
test('EX048 · une désignation familiale ne confère pas le pouvoir de vendre',()=>{
  rejects(/ne couvre/,'ownerDelegation',{...power,authority:'Porte-parole familial',requested:'Vendre'})
  ok('ownerDelegation',{...power,authority:'Vendre',requested:'Vendre'})
})
test('EX049 · le signalement du décès suspend la validation de la vente en attente de revue',()=>{
  const d={...power,authority:'Vendre',requested:'Vendre',death:'Oui'}
  rejects(/succession/,'ownerDelegation',d)
  ok('ownerDelegation',{...d,review:'Contrôle succession'})
})
test('EX050 · déclarer deux héritiers ne leur attribue aucune part à l’insu des titulaires',()=>{
  const files=[entry('ownerShares',shares,10)],before=structuredClone(files)
  const d={...power,death:'Oui',review:'V1',heirs:'3,4'}
  assert.equal(ok('ownerDelegation',d,{files})['Héritiers déclarés sans mutation des parts'],'2')
  assert.deepEqual(files,before)
  assert.equal(ok('ownerPortfolio',{asOf:today},{files,record:clients[2]})['Biens avec répartition visée'],'0')
  assert.equal(ok('ownerPortfolio',{asOf:today},{files})['Quotes-parts'],'#10 · 60 %')
})
test('EX051 · un pouvoir locatif autorise la location et refuse une vente',()=>{
  assert.equal(ok('ownerDelegation',power)['Dernier mandataire'],clients[1].name)
  rejects(/ne couvre/,'ownerDelegation',{...power,requested:'Vendre'})
})
test('EX052 · une boucle entre délégataires intermédiaires est refusée',()=>{
  rejects(/circulaire/,'ownerDelegation',{...power,chain:'1 > 2 > 3 > 2 > 4'})
  assert.equal(ok('ownerDelegation',{...power,chain:'1 > 2 > 3 > 4'}).Délégations,'3')
})
test('EX053 · les bénéficiaires de la projection historique changent exactement à la date de cession',()=>{
  const d={seller:1,recipient:3,before:60,transferred:20,effective:today}
  const prior=ok('ownerTransfer',{...d,statement:'2025-06-30'})
  const current=ok('ownerTransfer',{...d,statement:today})
  assert.equal(prior.Cédant,'Ada Koffi · 60 %')
  assert.equal(prior['Part transmise sur le relevé'],'Aucune à cette date')
  assert.equal(current.Cédant,'Ada Koffi · 40 %')
  assert.equal(current['Part transmise sur le relevé'],'Ali · 20 %')
})
test('EX054 · prorata au jour réel et conservation du franc indivisible',()=>{
  const m=ok('ownerProration',mutation)
  assert.equal(m['Jours du cédant'],'15')
  assert.equal(m['Jours du cessionnaire'],'15')
  assert.equal(fcfa(m['Part brute du cédant']),75001)
  assert.equal(fcfa(m['Part du cessionnaire']),75000)
})
test('EX055 · le pouvoir de réception du relevé cesse dès la date de retrait',()=>{
  const d={recipient:3,from:'2025-01-01',end:'2025-08-31',exit:today,delivery:'2025-06-30'}
  assert.equal(ok('ownerStatement',d).Destinataire,'Ali')
  rejects(/pouvoir/,'ownerStatement',{...d,delivery:today})
})
test('EX056 · contrôle bancaire inactif avant visa et refus du même contrôleur',()=>{
  const d={requestedBy:'Mariam',checkedBy:'Alex',ending:'A910',proof:'PJ'}
  assert.match(ok('ownerBankReview',d,{stage:'review'}).Contrôle,/Inactif/)
  rejects(/distinct/,'ownerBankReview',{...d,checkedBy:' MARIAM '})
  assert.equal(ok('ownerBankReview',d).Compte,'•••• A910')
})
test('EX058 · les frais du cédant ne réduisent pas le net de l’autre bénéficiaire',()=>{
  const without=ok('ownerProration',mutation),withCost=ok('ownerProration',{...mutation,cost:10235})
  assert.equal(withCost['Part du cessionnaire'],without['Part du cessionnaire'])
  assert.equal(fcfa(without['Net du cédant'])-fcfa(withCost['Net du cédant']),10235)
})
test('EX059 · la consolidation retient une seule fois la dernière ventilation valable par bien',()=>{
  const newer={...shares,from:today,owners:'1:25:C;3:75:B'}
  const files=[entry('ownerShares',newer,10,43),entry('ownerShares',shares,10,42)]
  const m=ok('ownerPortfolio',{asOf:today},{files})
  assert.equal(m['Biens avec répartition visée'],'1')
  assert.equal(m['Quotes-parts'],'#10 · 25 %')
  assert.equal(ok('ownerPortfolio',{asOf:'2025-06-30'},{files})['Quotes-parts'],'#10 · 60 %')
})
test('EX060 · bordereau signé exhaustif sans substitution ni double comptage',()=>{
  const d={returned:'ACT-1, ACT-2',listed:'ACT-2,ACT-1',receipt:'BORD-3'}
  assert.equal(ok('ownerOriginals',d)['Pièces restituées'],'2')
  for(const listed of ['ACT-1','ACT-1,ACT-3','ACT-1,ACT-2,ACT-2'])rejects(/correspondre|plusieurs/,'ownerOriginals',{...d,listed})
  rejects(/bordereau signé/,'ownerOriginals',{...d,receipt:''})
})

const act={allowed:'Visiter',requested:'Visiter',operation:today,renewal:'Non',notice:30}
const fees={offer:1500000,charges:75000,include:'Non',threshold:1000000,rate:5,upper:2,minimum:0,payer:'Vendeur',floor:0,trigger:'Signature',reached:'Signature'}
const limits={first:70,other:30,cap:100000,used:0,extra:60000,keys:0,transit:0}
const amendment={prior:'V1',next:'V2',previous:7,updated:9,effective:'2025-06-01',listing:'Retirée'}
test('EX061 · un droit de visite n’ouvre aucun droit d’encaissement',()=>{
  ok('mandatePower',act)
  rejects(/ne permet pas/,'mandatePower',{...act,requested:'Encaisser'})
})
test('EX062 · le lot voisin existe mais reste hors du périmètre de l’autorisation',()=>{
  const d={...act,lots:'31',target:31}
  ok('mandatePower',d)
  rejects(/périmètre/,'mandatePower',{...d,target:32})
  rejects(/périmètre/,'mandatePower',{...d,lots:'31,88'})
})
test('EX063 · une seule journée commune au même droit et au même bien suffit au conflit',()=>{
  const first={property:10,right:'Vente',from:mandate.start,until:today}
  const ctx={files:[entry('mandateExclusivity',first,21)]}
  const next={...first,from:today,until:mandate.end}
  rejects(/exclusivité/,'mandateExclusivity',next,ctx)
  ok('mandateExclusivity',{...next,right:'Location'},ctx)
  ok('mandateExclusivity',{...next,from:'2025-07-02'},ctx)
})
test('EX064 · le plancher net vendeur se vérifie après les honoraires',()=>{
  const d={...fees,floor:1440001}
  rejects(/instruction/,'mandateFees',d)
  ok('mandateFees',{...d,consent:'Instruction 02'})
  ok('mandateFees',{...d,floor:1440000})
})
test('EX065 · le devis sépare le net vendeur de la rémunération',()=>{
  const r=ok('mandateFees',fees)
  assert.equal(fcfa(r['Net vendeur']),1440000)
  assert.equal(fcfa(r['Honoraires prévus']),60000)
  assert.equal(fcfa(r['Net vendeur'])+fcfa(r['Honoraires prévus']),fees.offer)
})
test('EX066 · les honoraires vendeur ne sont pas refacturés à l’acheteur',()=>{
  const seller=ok('mandateFees',fees)
  const buyer=ok('mandateFees',{...fees,payer:'Acheteur'})
  assert.equal(fcfa(seller['Total acheteur']),1575000)
  assert.equal(fcfa(buyer['Total acheteur']),1635000)
  assert.equal(fcfa(buyer['Net vendeur']),fees.offer)
})
test('EX067 · la base ne grossit avec les charges que sur inclusion contractuelle',()=>{
  const without=ok('mandateFees',fees)
  assert.equal(fcfa(without.Assiette),fees.offer)
  const changed=ok('mandateFees',{...fees,charges:500000})
  assert.equal(changed['Honoraires prévus'],without['Honoraires prévus'])
  assert.equal(fcfa(ok('mandateFees',{...fees,include:'Oui'}).Assiette),1575000)
})
test('EX068 · seule la fraction supérieure au seuil est facturée au second taux',()=>{
  const at=ok('mandateFees',{...fees,offer:fees.threshold})
  const above=ok('mandateFees',{...fees,offer:fees.threshold+100})
  assert.equal(fcfa(at['Honoraires prévus']),50000)
  assert.equal(fcfa(above['Honoraires prévus']),50002)
})
test('EX069 · un minimum supérieur aux honoraires produit une ligne d’ajustement distincte',()=>{
  const m=ok('mandateFees',{...fees,minimum:72000})
  assert.equal(fcfa(m['Ajustement au minimum']),12000)
  assert.equal(fcfa(m['Honoraires prévus']),72000)
  assert.equal(fcfa(ok('mandateFees',fees)['Ajustement au minimum']),0)
})
test('EX070 · le jalon de visite ne rend pas exigible la commission de signature',()=>{
  assert.equal(fcfa(ok('mandateFees',{...fees,reached:'Visite'})['Exigibles au jalon']),0)
  assert.equal(fcfa(ok('mandateFees',fees)['Exigibles au jalon']),60000)
})
test('EX071 · la référence d’apport lie la convention au prospect et reste réservée après archivage',()=>{
  const d={agent:1,prospect:15,reference:'APP 01',contract:'Contrat 4'}
  const m=ok('mandateReferral',d)
  assert.equal(m.Prospect,'Ama')
  assert.equal(m.Convention,d.contract)
  const files=[{...entry('mandateReferral',d,21),stage:'archived',approvedBy:'X'}]
  rejects(/déjà été utilisée/,'mandateReferral',{...d,reference:' app  01 '},{files})
  rejects(/introuvable/,'mandateReferral',{...d,prospect:16})
})
test('EX072 · un centième de point au-delà de 100 % empêche le partage',()=>{
  ok('mandateLimits',{...limits,first:69.99,other:30.01})
  rejects(/100 %/,'mandateLimits',{...limits,other:30.01})
})
test('EX073 · l’archivage de la première dépense ne réinitialise pas le plafond de travaux',()=>{
  const ctx={files:[{...entry('mandateLimits',limits,20),stage:'archived',approvedBy:'Alex'}]}
  rejects(/inférieur/,'mandateLimits',{...limits,extra:10000},ctx)
  const next={...limits,used:60000,extra:45000}
  rejects(/plafond/,'mandateLimits',next,ctx)
  const m=ok('mandateLimits',{...next,visa:'TR-01'},ctx)
  assert.equal(fcfa(m['Travaux cumulés']),105000)
  assert.equal(fcfa(m.Dépassement),5000)
})
test('EX074 · aucune reconduction implicite à l’expiration du mandat',()=>{
  assert.equal(ok('mandatePower',{...act,operation:mandate.end})['Au terme'],'Fin du mandat')
  rejects(/période signée/,'mandatePower',{...act,operation:'2026-01-01'})
})
test('EX075 · le préavis suit le nombre de jours du contrat même en année bissextile',()=>{
  const ctx={record:{...mandate,start:'2024-01-01',end:'2024-03-01'}}
  const m=notice=>ok('mandatePower',{...act,operation:'2024-02-01',notice},ctx)['Date limite du préavis']
  assert.equal(m(1),'29/02/2024')
  assert.equal(m(31),'30/01/2024')
})
test('EX076 · fin de diffusion sans effacement de la fiche interne du mandat',()=>{
  const ctx={record:structuredClone(mandate),day:'2026-02-01'}
  rejects(/diffusion publique/,'mandateAmendment',{...amendment,listing:'Publique'},ctx)
  assert.equal(ok('mandateAmendment',amendment,ctx)['Fiche interne'],'Mandat #20 conservé')
  assert.deepEqual(ctx.record,mandate)
})
test('EX077 · la révocation conserve son effet après archivage de la décision',()=>{
  const d={received:'2025-05-08',effective:today,reference:'R-2025'}
  ok('mandateRevocation',d)
  const ctx={files:[{...entry('mandateRevocation',d,20),stage:'archived',approvedBy:'Contrôle'}]}
  ok('mandatePower',{...act,operation:'2025-06-30'},ctx)
  rejects(/révocation/,'mandatePower',act,ctx)
  rejects(/révocation/,'mandatePower',{...act,operation:'2025-09-30'},ctx)
})
test('EX078 · la période close protège l’ancienne commission et refuse l’avenant rétroactif',()=>{
  const payments=[{id:1,month:'2025-05',snapshot:{mandate:{id:20,commission:7}},commission:7000}]
  const before=structuredClone(payments)
  const ctx={extra:{payments}}
  rejects(/clôturée/,'mandateAmendment',{...amendment,closed:amendment.effective},ctx)
  const m=ok('mandateAmendment',{...amendment,closed:'2025-05-31'},ctx)
  assert.equal(m['Taux antérieur'],'7 %')
  assert.equal(m['Taux à compter du 01/06/2025'],'9 %')
  assert.deepEqual(payments,before)
})
test('EX079 · la clôture exige une justification pour chaque situation avec clés sorties',()=>{
  rejects(/clés/,'mandateLimits',{...limits,keys:1})
  ok('mandateLimits',{...limits,keys:1,reason:'Remise programmée au notaire'})
  ok('mandateLimits',limits)
})
test('EX080 · le solde en transit reste visible et signalé comme à rapprocher',()=>{
  const m=ok('mandateLimits',{...limits,transit:17001})
  assert.equal(fcfa(m['Fonds en transit']),17001)
  assert.match(m.Suivi,/à rapprocher/)
  assert.equal(ok('mandateLimits',limits).Suivi,'Aucun fonds en transit')
})
