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

const file=(id,caseType,details,linkedId=record.id)=>({id,caseType,details,linkedId,stage:'approved'})
const context=(...caseFiles)=>({state:{...state,caseFiles}})

test('EX041, EX053, EX055 · droits, historiques et retrait du pouvoir',()=>{
 const claim={person:1,right:'Propriété',proof:'A'}
 assert.equal(run('ownerClaim',claim,{stage:'review'}).metrics.Contrôle,'À vérifier')
 invalid(run('ownerClaim',claim))
 const transfer={seller:1,recipient:2,before:75,transferred:25,effective:'2026-03-20',statement:'2026-03-19'}
 assert.match(run('ownerTransfer',transfer).metrics.Cédant,/75 %/)
 assert.match(run('ownerTransfer',{...transfer,statement:transfer.effective}).metrics.Cédant,/50 %/)
 const delivery={recipient:2,from:'2026-01-01',end:'2026-12-31',exit:'2026-03-20',delivery:'2026-03-19'}
 valid(run('ownerStatement',delivery))
 invalid(run('ownerStatement',{...delivery,delivery:delivery.exit}))
})
test('EX057 · le litige ne retire que le lot visé des suggestions',()=>{
 const details={first:1,second:2,reported:'2026-02-01',reason:'Répartition contestée'}
 valid(run('ownerDispute',details))
 const ctx=context(file(5,'ownerDispute',details,11))
 ctx.state.developments=[{id:1,city:'Grand-Lahou'}]
 ctx.state.lots=state.lots.map(l=>({...l,developmentId:1,status:'Disponible',price:1000,area:400}))
 const r=run('buyerSearch',{purpose:'Résidence',cities:'Grand-Lahou',minimum:300,budget:2000,paused:'Non'},ctx)
 assert.equal(r.metrics['Présélection interne'],'#12')
})
test('EX059–060 · consolidation par bien et références restituées',()=>{
 const ctx=context(file(1,'ownerShares',{from:'2026-01-01',owners:'1:50:A;2:50:B'}),file(2,'ownerShares',{from:'2026-04-01',owners:'1:60:A;2:40:B'}))
 ctx.record={id:1}
 const result=run('ownerPortfolio',{asOf:'2026-04-01'},ctx)
 assert.equal(result.metrics['Biens avec répartition visée'],'1')
 assert.equal(result.metrics['Quotes-parts'],'#38 · 60 %')
 invalid(run('ownerOriginals',{returned:'A,B',listed:'A',receipt:'REF'}))
 valid(run('ownerOriginals',{returned:'A,B',listed:'B,A',receipt:'REF'}))
})
test('EX071, EX076, EX078 · convention unique, publicité et périodes closes',()=>{
 const details={agent:1,prospect:2,reference:'A-01',contract:'C'}
 const ctx=context(file(10,'mandateReferral',details))
 ctx.state.prospects=[{id:2,name:'Prospect'}]
 invalid(run('mandateReferral',{...details,reference:'a-01'},ctx))
 valid(run('mandateReferral',{...details,reference:'A-02'},ctx))
 const change={prior:'A',next:'B',previous:8,updated:9,effective:'2026-02-01',closed:'2026-01-31',listing:'Publique'}
 valid(run('mandateAmendment',change))
 invalid(run('mandateAmendment',{...change,effective:change.closed}))
 invalid(run('mandateAmendment',change,{today:'2027-01-01'}))
})
test('EX099 · référence au scénario initial et conservation de ses montants',()=>{
 const original={project:'Résidence',price:9000000,fees:1000000,budget:11000000,declared:3000000,available:3000000,received:0}
 const ctx=context(file(10,'buyerBudget',original))
 const r=run('buyerBudget',{...original,price:8000000,prior:10},ctx)
 valid(r)
 assert.match(r.metrics['Scénario précédent'].replace(/\s/g,''),/#10·10000000FCFA/)
 assert.equal(original.price,9000000)
 invalid(run('buyerBudget',{...original,prior:99},ctx))
})
test('EX114, EX116, EX118, EX120 · comparaison expurgée, projet stable, désistement et rétention',()=>{
 const a=file(10,'tenantApplication',{decision:'Admise',candidate:1,wanted:'2026-10-01',company:'Non',reason:'CONFIDENTIEL'})
 const b=file(11,'tenantApplication',{decision:'En étude',candidate:2,wanted:'2026-10-01',company:'Oui'})
 const ctx=context(a,b)
 const comparison=run('tenantComparison',{first:10,second:11},ctx)
 valid(comparison)
 assert.ok(!JSON.stringify(comparison).includes('CONFIDENTIEL'))
 const draft=()=>run('tenantDraft',{application:10},ctx)
 valid(draft())
 assert.equal(draft().metrics['Référence du projet'],'PROJET-38-10')
 assert.deepEqual(draft(),draft())
 const withdrawal={file:10,withdrawn:'2026-02-15',reason:'COURRIER'}
 assert.equal(run('tenantWithdrawal',withdrawal,ctx).metrics['Proposition sans signature'],'Candidature n° 11')
 const retention={file:10,policy:'P',days:30,closed:'2026-03-01'}
 invalid(run('tenantRetention',retention,ctx))
 ctx.state.caseFiles.push(file(12,'tenantWithdrawal',withdrawal))
 invalid(draft())
 assert.equal(run('tenantRetention',retention,ctx).metrics['Réexamen sans suppression automatique'],'31/03/2026')
})
test('EX119 · rattachement du colocataire à la bonne période',()=>{
 const d={former:1,incoming:2,effective:'2026-03-01',asOf:'2026-02-28',reference:'AV1'}
 const who=asOf=>run('tenantReplacement',{...d,asOf}).metrics['Colocataire à la date choisie']
 assert.equal(who(d.asOf),'A')
 assert.equal(who(d.effective),'B')
})

test('EX107 · projection stricte sans identité, justificatif, décision ou texte libre',()=>{
 const details={company:'Oui',wanted:'2026-10-01',candidate:1,occupant:2,decision:'En étude',reason:'CONFIDENTIEL',salary:800000,proof:'secret'}
 const application=file(12,'tenantApplication',details)
 assert.deepEqual(logisTenantSummary(application),{'Entrée souhaitée':'01/10/2026','Type de bail':'Entreprise','Occupation':'Occupant distinct du preneur'})
 for(const patch of [{decision:'Refusée'},{wanted:'2026-02-31'},{wanted:'2026-02-01 SECRET'},{company:'SECRET'},{occupant:1},{occupant:null}]){
   assert.equal(logisTenantSummary({...application,details:{...details,...patch}}),null)
 }
 for(const patch of [{stage:'review'},{caseType:'tenantIncome'},{details:null}])assert.equal(logisTenantSummary({...application,...patch}),null)
})

test('EX113, EX117–118 · réservation sur dates distinctes, expiration et fermeture après admission',()=>{
 const d={company:'Non',candidate:1,wanted:'2026-10-02',decision:'Admise',holdUntil:'2026-04-01'}
 const saved=file(10,'tenantApplication',d)
 const next={...d,candidate:2,wanted:'2026-10-05',holdUntil:'2026-04-04'}
 invalid(run('tenantApplication',next,context(saved)))
 valid(run('tenantApplication',next,{...context(saved),today:'2026-04-02'}))
 invalid(run('tenantDraft',{application:10},{...context(saved),today:'2026-04-02'}))
 const closure=file(14,'chargeClosure',{start:'2026-10-01',end:'2026-10-03'})
 invalid(run('tenantApplication',d,context(closure)))
 invalid(run('tenantDraft',{application:10},context(saved,closure)))
 valid(run('tenantApplication',next,context(closure)))
})
test('EX050, EX089–091, EX109–111 · héritier, déblocage prématuré et périodes du garant',()=>{
 invalid(run('ownerDelegation',{chain:'1>2',authority:'Louer',requested:'Louer',proof:'P',death:'Oui',review:'S',heirs:'1,3'}))
 const bank={status:'Déblocage confirmé',bank:'B',expiry:'2026-06-01',expertise:'Manquante',funding:'R'}
 invalid(run('buyerLoan',bank))
 invalid(run('buyerLoan',{...bank,status:'Accord de principe'}))
 valid(run('buyerLoan',{...bank,expertise:'Reçue'}))
 const d={guarantor:1,from:'2026-01-01',until:'2026-12-31',limit:100000,called:90000,debt:'A',amount:100000,request:10000}
 const ctx=context(file(12,'tenantGuarantee',d))
 invalid(run('tenantGuarantee',{...d,from:'2026-01-02'},ctx))
 invalid(run('tenantGuarantee',{...d,called:0,request:11000},ctx))
 invalid(run('tenantGuarantee',{...d,from:'2025-01-01',until:'2025-12-01'}))
})
test('EX061–063, EX073, EX076–078 · révocation, avenants et budget cumulé',()=>{
 const revoked={received:'2026-03-01',effective:'2026-04-01',reference:'R'}
 valid(run('mandateRevocation',revoked))
 invalid(run('mandateRevocation',{...revoked,received:'2026-05-01'}))
 const ctx=context(file(11,'mandateRevocation',revoked))
 const power={allowed:'Louer',requested:'Louer',operation:'2026-04-01',renewal:'Non',notice:10}
 invalid(run('mandatePower',power,ctx))
 valid(run('mandatePower',{...power,operation:'2026-03-31'},ctx))
 invalid(run('mandatePower',{...power,lots:'11,11',target:11}))
 invalid(run('mandateExclusivity',{from:'2026-02-01',until:'2026-04-01',property:38,right:'Gestion'},ctx))
 const first={prior:'A',next:'B',previous:8,updated:10,effective:'2026-02-01',listing:'Publique'}
 invalid(run('mandateAmendment',first,ctx))
 const next={prior:'B',next:'C',previous:10,updated:11,effective:'2026-03-01',listing:'Interne'}
 const history=context(file(10,'mandateAmendment',first))
 valid(run('mandateAmendment',next,history))
 invalid(run('mandateAmendment',{...next,previous:9},history))
 const work={first:20,other:80,cap:20000,used:0,extra:15000,keys:0,transit:0}
 const prior=context(file(10,'mandateLimits',work))
 invalid(run('mandateLimits',work,prior))
 invalid(run('mandateLimits',{...work,used:15000},prior))
 valid(run('mandateLimits',{...work,used:15000,visa:'A'},prior))
})
test('EX026, EX027 · boîte postale indépendante du domicile et accès sans numéro de rue',()=>{
 const client={...state.contacts[0],address:'Quartier Koko'}
 const check=d=>run('clientProfile',{purpose:'Visite d’achat',identity:'Non demandée',landmark:'après le marché',...d},{record:client})
 const first=check({postal:'BP 15'})
 const second=check({postal:'BP 19'})
 valid(first)
 valid(second)
 assert.equal(first.metrics.Domicile,'Quartier Koko')
 assert.equal(second.metrics.Domicile,first.metrics.Domicile)
 assert.equal(second.metrics['Boîte postale'],'BP 19')
 assert.equal(second.metrics.Repère,'après le marché')
 assert.equal(check({home:'Kouadiokro',postal:'BP 19'}).metrics.Domicile,'Kouadiokro')
 assert.equal(client.address,'Quartier Koko')
 const landmark=run('clientProfile',{purpose:'Visite d’achat',identity:'Non demandée',landmark:'après le marché'},{record:state.contacts[0]})
 valid(landmark)
 assert.equal(landmark.metrics.Repère,'après le marché')
})
test('EX095 · deux prix au m² sur une même base et uniquement pour le même acheteur',()=>{
 const ctx=context(file(10,'buyerParcel',{buyer:1,easement:50},11),file(12,'buyerParcel',{buyer:1,easement:100},12),file(13,'buyerParcel',{buyer:2,easement:20},12))
 ctx.record=state.contacts[0]
 ctx.state.lots=[{id:11,price:3000000,area:200},{id:12,price:4800000,area:300}]
 const check=patch=>run('buyerComparison',{first:10,second:12,basis:'Utile après servitude',...patch},ctx)
 valid(check())
 assert.equal(amount(check().metrics['Écart absolu par m²']),4000)
 assert.equal(amount(check({basis:'Brute'}).metrics['Écart absolu par m²']),1000)
 invalid(check({second:10}))
 invalid(check({second:13}))
 ctx.state.lots[0].area=50
 invalid(check())
 ctx.state.caseFiles[1].stage='review'
 invalid(check({basis:'Brute'}))
})

test('Validation client · justificatif actif du bon titulaire et identité complète',()=>{
  const record={id:6,role:'Locataire',idType:'CNI',idNumber:'TEST',idFrontImage:'recto',idBackImage:'verso'}
  const packet={id:7,linkedId:6,caseType:'documentPacket',stage:'approved',approvedBy:'Responsable',details:{reference:'DOC'}}
  const verify=(client={},file={},fields={})=>run('clientVerification',{
    revision:1,packet:7,original:'Oui',consistent:'Oui',category:'Justificatif de domicile',...fields
  },{record:{...record,...client},state:{caseFiles:[{...packet,...file}]}})
  valid(verify())
  valid(verify({role:'Propriétaire',idType:'Passeport',idBackImage:''}))
  for(const change of [{role:'Prospect'},{idExpiry:'2020-01-01'},{idBackImage:''},{idFrontImage:''},{identityRevision:2}])invalid(verify(change))
  for(const change of [{linkedId:9},{stage:'review'},{stage:'archived'},{approvedBy:''}])invalid(verify({},change))
  invalid(verify({},{},{consistent:'Non'}))
})

test('Attestation bancaire en instruction · signaler une échéance passée sans masquer les réserves',()=>{
 const d={bank:'B-90',status:'En instruction',expertise:'Manquante',expiry:'2026-03-31'}
 const result=run('buyerLoan',d)
 valid(result)
 assert.match(result.metrics.Attestation,/Échue/)
 assert.match(result.metrics.Réserves,/Expertise à fournir/)
 assert.match(run('buyerLoan',{...d,expiry:'2026-04-01'}).metrics.Attestation,/Valide/)
 invalid(run('buyerLoan',{...d,status:'Accord de principe'}))
})

test('Recherche · écarter les refus de cet acheteur, les lots suspendus et les prix non renseignés',()=>{
 const ctx=context(file(4,'buyerParcel',{buyer:1,decision:'Refusée'},1),file(5,'buyerParcel',{buyer:2,decision:'Refusée'},4))
 ctx.record={id:1}
 ctx.state.developments=[{id:1,city:'Dabou'}]
 ctx.state.lots=[1,2,3,4,5].map(id=>({id,developmentId:1,status:'Disponible',price:id===2?0:5000,area:id===5?600:400,geoHold:id===3}))
 const result=run('buyerSearch',{purpose:'Résidence',cities:'Dabou',minimum:300,budget:8000,paused:'Non'},ctx)
 assert.equal(result.metrics['Présélection interne'],'#5, #4')
 assert.equal(result.metrics['Lots à examiner'],'2')
})
