import {test} from 'node:test'
import assert from 'node:assert/strict'
globalThis.logisCases=[]
await import('./public/cases-people.js')
const state={
 contacts:[{id:1,name:'A',phone:'07 00 11 22 33',idExpiry:'2025-05-01'},{id:2,name:'B',phone:'+2250700112233'},{id:3,name:'C'}],
 lots:[{id:11},{id:12}],properties:[{id:38,ownerId:1}],
 leases:[{id:7,propertyId:38,start:'2026-01-01',end:'2026-09-30'}]
}
const record={id:38,start:'2026-01-01',end:'2026-12-31',ownerId:1,tenantId:2,price:9800000,area:400}
const run=(id,d,ctx={})=>globalThis.logisCases.find(f=>f.id===id).evaluate(d,{state,record,today:'2026-04-01',stage:'approved',id:3,...ctx})
const valid=result=>assert.deepEqual(result.errors,[])
const invalid=result=>assert.ok(result.errors.length,result.errors)
const amount=s=>Number(s.replace(/\s|FCFA/g,''))

test('EX023–025, EX030 et EX039 · téléphone familial, diaspora et justificatifs par usage',()=>{
 const profile={purpose:'Visite d’achat',identity:'Non demandée',landmark:'Après le marché'}
 const check=d=>run('clientProfile',{...profile,...d},{record:state.contacts[0]})
 const result=check()
 valid(result)
 assert.equal(result.metrics.Téléphone,'+2250700112233')
 assert.equal(result.metrics['Autres fiches avec ce numéro'],'1')
 assert.match(result.metrics.Identité,/expirée/)
 assert.equal(check({mobile:'+33 6 12 34 56 78'}).metrics.Téléphone,'+33612345678')
 invalid(check({purpose:'Location',identity:'Contrôlée'}))
 invalid(check({mobile:'+225700112233'}))
})
test('EX028–029, EX037 · représentation, établissement et consentements distincts',()=>{
 const d={representative:1,localContact:2,authority:'A1',branch:'Cocody'}
 valid(run('clientCompany',d))
 invalid(run('clientCompany',{...d,representative:38}))
 const consent=run('clientCommunication',{channel:'Courriel',commercial:'Non',notices:'Oui',source:'CR1',effective:'2026-02-01'})
 valid(consent)
 assert.equal(consent.metrics['Avis contractuels'],'Oui')
})
test('EX042–047 · jouissance, quotes-parts exactes et visas',()=>{
 const d={from:'2026-01-01',right:'Indivision',owners:'1:60:A ; 2:40:B',expected:3,signed:3}
 const check=extra=>run('ownerShares',{...d,...extra})
 valid(check())
 valid(check({owners:'1:60,45:A;2:39.55:B'}))
 for(const patch of [{owners:'1:60:A;2:35:B'},{owners:'1:60:A;1:40:B'},{signed:2},{right:'Usufruit'},{until:'2025-01-01'}])invalid(check(patch))
})
test('EX048–052, EX056 · décès, pouvoirs circonscrits, contrôleur indépendant',()=>{
 const d={chain:'1 > 2 > 3',authority:'Louer',requested:'Louer',proof:'ACT',death:'Non'}
 valid(run('ownerDelegation',d))
 const original=structuredClone(record)
 const estate=run('ownerDelegation',{...d,death:'Oui',review:'SUCCESSION-1',heirs:'2,3'})
 valid(estate)
 assert.deepEqual(record,original)
 assert.equal(estate.metrics['Héritiers déclarés sans mutation des parts'],'2')
 for(const patch of [{requested:'Vendre'},{authority:'Porte-parole familial'},{chain:'1>2>1'},{death:'Oui'}])invalid(run('ownerDelegation',{...d,...patch}))
 invalid(run('ownerBankReview',{ending:'1234',requestedBy:'Julie',checkedBy:' JULIE ',proof:'X'}))
})
test('EX061–063, EX074–075, EX077 · périmètre, exclusivité, préavis et révocation',()=>{
 const check=extra=>run('mandatePower',{allowed:'Visiter',requested:'Visiter',operation:'2026-05-10',renewal:'Non',notice:30,lots:'11',target:11,...extra})
 valid(check())
 assert.equal(check().metrics['Date limite du préavis'],'01/12/2026')
 for(const patch of [{requested:'Encaisser'},{target:12},{revoked:'2026-05-10'}])invalid(check(patch))
 const d={property:38,right:'Vente',from:'2026-01-01',until:'2026-02-15'}
 const saved={id:1,stage:'approved',caseType:'mandateExclusivity',details:d}
 const exclusive=patch=>run('mandateExclusivity',{...d,...patch},{state:{...state,caseFiles:[saved]}})
 invalid(exclusive())
 valid(exclusive({right:'Gestion'}))
 valid(exclusive({from:'2026-02-16',until:'2026-12-30'}))
})
test('EX064–070 · tranches progressives, minimum, débiteur, assiette et jalon',()=>{
 const check=extra=>run('mandateFees',{offer:10000000,charges:400000,include:'Non',threshold:8000000,rate:5,upper:2,minimum:500000,payer:'Vendeur',floor:9500000,trigger:'Signature',reached:'Visite',...extra})
 const {metrics}=check()
 valid(check())
 assert.equal(amount(metrics['Ajustement au minimum']),60000)
 assert.equal(amount(metrics['Exigibles au jalon']),0)
 assert.equal(amount(metrics['Net vendeur']),9500000)
 assert.equal(amount(metrics['Total acheteur']),10400000)
 assert.equal(amount(check({reached:'Signature'}).metrics['Exigibles au jalon']),500000)
 invalid(check({floor:9600000}))
})
test('EX072–073, EX079–080 · plafond, partage et clés',()=>{
 const d={first:60,other:40,cap:100000,used:90000,extra:20000,keys:1,transit:30000}
 const r=run('mandateLimits',d)
 assert.equal(r.errors.length,2)
 valid(run('mandateLimits',{...d,visa:'V',reason:'Remise prévue'}))
 invalid(run('mandateLimits',{...d,first:61,visa:'V',reason:'Remise prévue'}))
})
test('EX086–091, EX096, EX100 · coût complet, trésorerie et attestation',()=>{
 const d={project:'Résidence',price:9800000,fees:400000,budget:10000000,declared:4000000,available:3000000,received:0,limit:100000,peak:120000}
 const r=run('buyerBudget',d)
 valid(r)
 assert.equal(amount(r.metrics['Dépassement du budget']),200000)
 assert.match(r.metrics.Échéancier,/Dépassement/)
 assert.equal(amount(run('buyerBudget',{...d,price:11600000}).metrics['Financement nécessaire']),9000000)
 const bank={status:'Accord de principe',expiry:'2026-07-01',bank:'DOS-1',expertise:'Manquante'}
 assert.match(run('buyerLoan',bank).metrics.Fonds,/attente/)
 invalid(run('buyerLoan',{...bank,expiry:'2025-07-01'}))
})
test('EX083–085, EX092–094, EX098 · critères par lot et tiers payeur',()=>{
 const d={buyer:1,minimum:395,easement:20,networkRequired:'Oui',network:'Prévu',proofRequired:'Oui',proof:'Déclarée',decision:'Retenue'}
 assert.equal(run('buyerParcel',d).errors.length,3)
 invalid(run('buyerParcel',{...d,decision:'Refusée'}))
 const parties={buyer:1,signed:'Oui',joint:2,jointSigned:'Non',payer:3}
 const r=run('buyerSignatures',parties)
 assert.equal(r.metrics.Payeur,'Tiers payeur uniquement')
 assert.equal(r.metrics['Signatures attendues'],'1')
 invalid(run('buyerSignatures',{...parties,agent:3}))
})
test('EX101–106, EX113, EX115 · bail d’entreprise, disponibilité, refus et mois sans revenu',()=>{
 const d={candidate:1,occupant:2,company:'Oui',wanted:'2026-05-01',decision:'En étude'}
 assert.match(run('tenantApplication',d).metrics.Disponibilité,/Bail/)
 for(const patch of [{occupant:1},{decision:'Admise'},{decision:'Refusée'}])invalid(run('tenantApplication',{...d,...patch}))
 const income={recent:300000,rent:90000,charges:20000,proof:'Habituel'}
 const check=patch=>run('tenantIncome',{...income,...patch})
 assert.equal(amount(check().metrics['Reste mensuel']),190000)
 assert.equal(amount(check({previous:0}).metrics['Reste mensuel']),40000)
 invalid(check({proof:'Alternatif'}))
})
test('EX108–111 · plafond de chaque garant et dette partagée',()=>{
 const d={guarantor:1,from:'2026-01-01',until:'2026-12-31',limit:100000,called:40000,debt:'DET-12',amount:100000,request:60000}
 valid(run('tenantGuarantee',d))
 invalid(run('tenantGuarantee',{...d,until:'2025-01-01'}))
 invalid(run('tenantGuarantee',{...d,request:60001}))
 const saved={id:2,linkedId:record.id,caseType:'tenantGuarantee',stage:'approved',details:d}
 const next=request=>run('tenantGuarantee',{...d,guarantor:3,request},{state:{...state,caseFiles:[saved]}})
 invalid(run('tenantGuarantee',{...d,debt:'DET-13',request:40001},{state:{...state,caseFiles:[saved]}}))
 invalid(next(40001))
 valid(next(40000))
})
test('EX036, EX040 · interlocuteur unique et décision de rectification',()=>{
 const d={channel:'Courriel',purpose:'Avis contractuels',recipient:1}
 const saved={id:2,caseType:'clientMainContact',stage:'approved',linkedId:record.id,details:d}
 const ctx={state:{...state,caseFiles:[saved]}}
 invalid(run('clientMainContact',{...d,recipient:2},ctx))
 valid(run('clientMainContact',{...d,recipient:2,purpose:'Relevés'},ctx))
 const correction={field:'Nom',decision:'Acceptée',source:'D1',reason:'Rectification demandée'}
 valid(run('clientCorrection',correction))
 invalid(run('clientCorrection',{...correction,reason:''}))
})
test('EX054, EX058 · mois bissextile et dépense personnelle du cédant',()=>{
 const d={previous:1,next:2,effective:'2024-02-15',proof:'CONV',rent:290000,cost:25000}
 const r=run('ownerProration',d)
 valid(r)
 assert.equal(amount(r.metrics['Net du cédant']),115000)
 assert.equal(amount(r.metrics['Part du cessionnaire']),150000)
 const split=run('ownerProration',{...d,rent:100001,cost:0}).metrics
 assert.equal(amount(split['Part brute du cédant'])+amount(split['Part du cessionnaire']),100001)
})
test('EX081–082, EX097 · union des communes et mise en veille',()=>{
 const d={purpose:'Investissement',cities:'Grand-Lahou, Bingerville, GRAND-LAHOU',minimum:200,budget:10000000,paused:'Non'}
 const lots=[1,2,3].map(id=>({id,developmentId:id,status:'Disponible',area:500,price:2000000}))
 const developments=['Grand-Lahou','Bingerville','Dabou'].map((city,i)=>({city,id:i+1}))
 const ctx={state:{...state,lots,developments}}
 assert.equal(run('buyerSearch',d,ctx).metrics['Lots à examiner'],'2')
 assert.equal(run('buyerSearch',{...d,paused:'Oui'},ctx).metrics['Lots à examiner'],'0')
})
test('EX112, EX117 · pièces restantes et deux admissions le même jour',()=>{
 const result=run('tenantEvidence',{required:'Identité, adresse, REVENUS',accepted:'Adresse, identité'})
 assert.equal(result.metrics['À demander'],'revenus')
 const details={wanted:'2027-01-01',candidate:1,company:'Non',decision:'Admise'}
 const row={id:1,caseType:'tenantApplication',linkedId:38,stage:'approved',details}
 const ctx={state:{...state,caseFiles:[row]}}
 invalid(run('tenantApplication',{...details,candidate:2},ctx))
 valid(run('tenantApplication',{...details,candidate:2},{...ctx,record:{...record,id:39}}))
})
