import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-people.js'

const record={id:38,start:'2026-01-01',end:'2026-12-31',tenantId:2,area:400,price:9800000}
const state={
  contacts:['Aya','Charles','Eric'].map((name,i)=>({id:i+1,name})),
  leases:[{id:8,propertyId:38,start:'2026-01-01',end:'2026-09-30'}],
  developments:['Dabou','Daloa','Bouaké'].map((city,i)=>({id:i+1,city})),
  lots:[1,2,3].map(id=>({id,developmentId:id,area:300,price:5000000,status:'Disponible'}))
}
const file=(id,caseType,details,linkedId=38)=>({id,caseType,details,linkedId,stage:'approved'})
function check(type,data,files=[],row=record){
  return caseTools.review(caseTools.find(type),data,{state:{...state,caseFiles:files},record:row,id:99,stage:'approved',today:'2026-04-01'})
}
function ok(r){assert.deepEqual(r.errors,[]);return r.metrics}
function rejected(r,pattern){assert.match(r.errors.join(' '),pattern)}
const amount=s=>Number(s.replace(/[^0-9-]/g,''))
const search=d=>check('buyerSearch',{purpose:'Résidence',cities:'Dabou, daloa, DABOU',minimum:220,budget:6000000,paused:'Non',...d})
const parcel=d=>check('buyerParcel',{buyer:2,minimum:380,easement:20,networkRequired:'Oui',network:'Raccordé',proofRequired:'Oui',proof:'Contrôlée',decision:'Retenue',...d})
const budget=d=>check('buyerBudget',{project:'Résidence',price:9800000,fees:400000,declared:4000000,received:0,available:3000000,budget:10000000,...d})
const bank=d=>check('buyerLoan',{bank:'A-7',status:'Accord de principe',expiry:'2026-04-01',expertise:'Reçue',...d})
const parties=d=>check('buyerSignatures',{buyer:1,signed:'Oui',payer:3,...d})
test('EX081 · besoins de résidence et objectif de placement séparés',()=>{
  assert.equal(ok(search({residentialNeed:'École'}))['Critère spécifique'],'École')
  rejected(search({targetYield:7}),/rendement/)
  assert.equal(ok(search({purpose:'Investissement',targetYield:7}))['Critère spécifique'],'7 %')
})
test('EX082 · union dédoublonnée des communes',()=>assert.equal(ok(search())['Présélection interne'],'#1, #2'))
test('EX083 · servitude et seuil de surface utile',()=>{
  assert.equal(ok(parcel())['Surface utile'],'380 m²')
  rejected(parcel({easement:20.01}),/insuffisante/)
})
test('EX084 · viabilisation planifiée sans raccordement',()=>rejected(parcel({network:'Prévu'}),/Raccordement/))
test('EX085 · preuve déclarative insuffisante',()=>rejected(parcel({proof:'Déclarée'}),/non contrôlée/))
test('EX086 · coût frais inclus',()=>assert.equal(amount(ok(budget())['Coût complet']),10200000))
test('EX087 · les fonds annoncés ne sont pas encaissés',()=>{
  const m=ok(budget({received:500000}))
  assert.equal(amount(m['Apport annoncé']),4000000)
  assert.equal(amount(m['Apport reçu']),500000)
})
test('EX088 · besoin net sur apport mobilisable',()=>assert.equal(amount(ok(budget({price:11600000}))['Financement nécessaire']),9000000))
test('EX089 · accord de principe sans déblocage',()=>{
  assert.match(ok(bank()).Fonds,/attente/)
  rejected(bank({funding:'F-2'}),/confirmation/)
})
test('EX090 · seuil de validité inclusif',()=>{ok(bank());rejected(bank({expiry:'2026-03-31'}),/échue/)})
test('EX091 · expertise manquante avant déblocage',()=>{
  assert.match(ok(bank({expertise:'Manquante'})).Réserves,/fournir/)
  rejected(bank({expertise:'Manquante',status:'Déblocage confirmé',funding:'PJ'}),/expertise/)
})
test('EX092 · signatures individuelles des coacquéreurs',()=>{
  rejected(parties({joint:2}),/signature/)
  assert.equal(ok(parties({joint:2,jointSigned:'Non'}))['Signatures attendues'],'1')
})
test('EX093 · qualité du tiers payeur',()=>assert.equal(ok(parties()).Payeur,'Tiers payeur uniquement'))
test('EX094 · pouvoir du représentant à distance',()=>{
  rejected(parties({agent:2}),/pouvoir/)
  rejected(parties({power:'ACT'}),/mandaté/)
  ok(parties({agent:2,power:'ACT'}))
})
test('EX096 · seul le dépassement est chiffré',()=>{
  assert.equal(amount(ok(budget())['Dépassement du budget']),200000)
  assert.equal(amount(ok(budget({fees:10}))['Dépassement du budget']),0)
})
test('EX097 · veille et reprise des propositions',()=>{
  assert.equal(ok(search({paused:'Oui'}))['Lots à examiner'],'0')
  assert.equal(ok(search())['Lots à examiner'],'2')
})
test('EX098 · refus motivé pour le couple acquéreur et lot',()=>{
  rejected(parcel({decision:'Refusée'}),/motif/)
  assert.equal(ok(parcel({decision:'Refusée',reason:'Trajet'}))['Dossier de sélection'],'Acheteur n° 2 · Lot n° 38')
})
test('EX100 · signalement sans rejet de la mensualité excessive',()=>assert.equal(amount(ok(budget({peak:115000,limit:100000})).Échéancier),15000))

const admission={company:'Non',candidate:1,wanted:'2026-10-01',decision:'Admise'}
const initial=file(10,'tenantApplication',{...admission,reason:'secret'})
const second=file(11,'tenantApplication',{...admission,candidate:2,decision:'En étude'})
const apply=(d,files=[],row)=>check('tenantApplication',{...admission,...d},files,row)
const income=d=>check('tenantIncome',{recent:300000,rent:90000,charges:20000,proof:'Habituel',...d})
const guarantee={guarantor:1,from:'2026-01-01',until:'2026-12-31',limit:100000,called:40000,debt:'DET-1',amount:100000,request:60000}
const pledge=(d,files=[])=>check('tenantGuarantee',{...guarantee,...d},files)
test('EX101 · le ménage peut postuler à deux logements',()=>ok(apply({},[initial],{...record,id:39})))
test('EX102 · occupant non signataire',()=>{
  const m=ok(apply({occupant:2}))
  assert.equal(m.Preneur,'Aya')
  assert.equal(m['Occupant non signataire'],'Charles')
})
test('EX103 · société et salarié logé',()=>{
  rejected(apply({company:'Oui'}),/occupant/)
  rejected(apply({company:'Oui',occupant:1}),/distinct/)
  ok(apply({company:'Oui',occupant:3}))
})
test('EX104 · mois inconnu et mois sans revenu',()=>{
  assert.equal(amount(ok(income())['Revenu moyen déclaré']),300000)
  assert.equal(amount(ok(income({earlier:0}))['Revenu moyen déclaré']),150000)
})
test('EX105 · revue de pièce alternative pour indépendant',()=>{
  rejected(income({proof:'Alternatif'}),/revue/)
  ok(income({proof:'Alternatif',review:'REV-1'}))
})
test('EX106 · reste mensuel après loyer et engagements',()=>assert.equal(amount(ok(income())['Reste mensuel']),190000))
test('EX108 · tiers garant sans mouvement du dépôt',()=>{
  rejected(pledge({guarantor:2}),/distinct/)
  const lease={...record,deposit:20000}
  ok(check('tenantGuarantee',guarantee,[],lease))
  assert.equal(lease.deposit,20000)
})
test('EX109 · dates de garantie inversées',()=>rejected(pledge({until:'2025-12-31'}),/inversée/))
test('EX110 · demande bornée au solde de garantie',()=>{
  assert.equal(amount(ok(pledge())['Plafond résiduel']),60000)
  rejected(pledge({request:60001}),/plafond/)
})
test('EX111 · seconde garantie plafonnée par la dette commune',()=>{
  const prior=[file(12,'tenantGuarantee',guarantee)]
  ok(pledge({guarantor:3,request:40000},prior))
  rejected(pledge({guarantor:3,request:40001},prior),/dette/)
})
test('EX112 · pièces déjà validées exclues des relances',()=>{
  assert.equal(ok(check('tenantEvidence',{required:'CNI, adresse',accepted:'cni'}))['À demander'],'adresse')
})
test('EX113 · libération du logement après le dernier jour du bail',()=>{
  rejected(apply({wanted:'2026-09-30'}),/Bail en cours/)
  ok(apply({wanted:'2026-10-01'}))
  rejected(apply({},[],{...record,mergedInto:49}),/fusionné/)
})
test('EX114 · comparaison sans motif confidentiel',()=>{
  const m=ok(check('tenantComparison',{first:10,second:11},[initial,second]))
  assert.doesNotMatch(JSON.stringify(m),/secret/)
  assert.match(m['Candidature B'],/étude/)
})
test('EX115 · refus motivé en interne',()=>{
  rejected(apply({decision:'Refusée'}),/motivé/)
  ok(apply({decision:'Refusée',reason:'Demande incomplète'}))
})
test('EX116 · désistement et proposition au suivant',()=>{
  const result=ok(check('tenantWithdrawal',{file:10,withdrawn:'2026-03-01',reason:'PJ'},[initial,second]))
  assert.equal(result['Proposition sans signature'],'Candidature n° 11')
  assert.equal(second.details.decision,'En étude')
})
test('EX117 · deux visas simultanés ne verrouillent le logement qu’une fois',async t=>{
  rejected(apply({candidate:3},[initial]),/réservation/)
  const {admin,manager,applications}=await tenantFixture(t)
  const attempts=await Promise.all(applications.map(a=>manager('PATCH','caseFiles/'+a.id,{stage:'approved',expectedRevision:1},null)))
  assert.deepEqual(attempts.sort(),[200,422])
  const files=(await admin('GET','state')).caseFiles.filter(f=>applications.some(a=>a.id===f.id))
  assert.deepEqual(files.map(f=>f.stage).sort(),['approved','review'])
})
test('EX118 · référence de brouillon stable au rejeu et bail unique au serveur',async t=>{
  const draft=()=>ok(check('tenantDraft',{application:10},[initial]))
  assert.equal(draft()['Référence du projet'],'PROJET-38-10')
  assert.deepEqual(draft(),draft())
  const {admin,manager,applications:[a,b]}=await tenantFixture(t)
  const approve=f=>manager('PATCH','caseFiles/'+f.id,{stage:'approved',expectedRevision:1})
  await approve(a)
  const project=await approve(await admin('POST','caseFiles',{caseType:'tenantDraft',linkedId:a.linkedId,stage:'review',evidence:'Admission',details:{application:a.id}},201))
  const body={propertyId:a.linkedId,tenantId:a.details.candidate,sourceDraftId:project.id,start:a.details.wanted,end:'2099-12-31',dueDay:5,rent:75000,advance:0,deposit:0}
  await admin('POST','leases',{...body,tenantId:b.details.candidate},409)
  const lease=await admin('POST','leases',body,201)
  await admin('POST','leases',body,409)
  await admin('PATCH','leases/'+lease.id,{sourceDraftId:null},409)
  assert.equal((await admin('GET','leases')).filter(l=>l.sourceDraftId===project.id).length,1)
})
test('EX120 · durée de conservation après candidature refusée',()=>{
  const result=ok(check('tenantRetention',{file:10,policy:'P-33',closed:'2026-03-01',days:30},[file(10,'tenantApplication',{...admission,decision:'Refusée'})]))
  assert.equal(result.Politique,'P-33')
  assert.equal(result['Réexamen sans suppression automatique'],'31/03/2026')
})

async function tenantFixture(t){
  const {application}=await import('./server.mjs')
  const {createServer}=await import('node:http')
  const {once}=await import('node:events')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>{
    res.statusCode=err.status||500
    res.end(JSON.stringify({error:err.message}))
  }))
  t.after(()=>{server.close();app.close()})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  async function login(login,password,code){
    let cookie=''
    async function request(method,path,body,expected=200){
      const result=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
        method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)
      })
      if(expected===null){await result.text();return result.status}
      const data=await result.json()
      assert.equal(result.status,expected,method+' '+path+' '+(data?.error||''))
      if(result.headers.has('set-cookie'))cookie=result.headers.get('set-cookie').split(';')[0]
      return data
    }
    await request('POST','auth/login',{login,password,code})
    return request
  }
  const admin=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const manager=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026')

  const unit=await admin('POST','properties',{type:'Studio',city:'Abidjan',address:'Cocody',rent:75000,ownerId:27,name:'T-20'},201)
  const applications=[]
  for(const index of [1,2]){
    const person=await admin('POST','contacts',{name:'Demandeur '+index,role:'Locataire',phone:'070000000'+index},201)
    applications.push(await admin('POST','caseFiles',{caseType:'tenantApplication',stage:'review',linkedId:unit.id,evidence:'PJ',
      details:{candidate:person.id,company:'Non',decision:'Admise',wanted:'2098-01-01'}},201))
  }
  return {admin,manager,applications}
}
