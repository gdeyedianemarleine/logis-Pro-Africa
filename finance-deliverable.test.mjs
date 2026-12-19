import test from 'node:test'
import assert from 'node:assert/strict'
import './public/cases-core.js'
import './public/cases-finance.js'
import './public/cases-property.js'
import './public/finance-deliverable.js'
import {apply} from './effects-finance.mjs'

const {make}=logisFinanceDeliverable
const at='2026-02-01T10:00:00.000Z'
function file(caseType,details,values={},metrics={},extras={}){
  return {id:10,originEx:'EX438',stage:'approved',approvedBy:'Direction',preparedBy:'Gestion',
    caseType,details,metrics,revision:3,linkedId:1,application:{at,result:{values}},...extras}
}
function rows(input,state){
  const csv=make(input,state)
  assert.ok(csv?.length>1,input.caseType)
  const [headers,...records]=csv
  assert.equal(new Set(headers).size,headers.length)
  for(const line of records)assert.equal(line.length,headers.length)
  return records.map(line=>Object.fromEntries(headers.map((k,i)=>[k,line[i]])))
}
test('EX433 et EX438 · le relevé du mandant reprend les montants visés et isole la simulation finale',()=>{
  const owner={id:1,role:'Propriétaire'}
  const state={payments:[120000,180000].map((amount,i)=>({id:i+1,amount,date:'2026-01-01',method:'Virement',
    snapshot:{owner,property:{id:5+i,name:'Villa '+i},mandate:{commission:8}}})),
    expenses:[{ownerId:1,imputer:'Propriétaire',date:'2026-01-02',amount:36000}],payouts:[],caseFiles:[]}
  state.reconciliations=state.payments.map(p=>({paymentId:p.id,date:p.date,amount:p.amount}))
  const details={start:'2026-01-01',date:'2026-01-31',opening:0,authorized:'Non',requested:240000,verified:'Oui'}
  const f=file('principalFunds',details)
  delete f.application
  const context={state,today:details.date,record:owner,stage:'approved',id:f.id}
  const control=caseTools.review(caseTools.find(f.caseType),details,context)
  assert.deepEqual(control.errors,[])
  f.metrics=control.metrics
  f.application={at,result:apply(f,{...context,get:()=>owner,check:(ok,msg)=>assert.ok(ok,msg)})}
  state.caseFiles.push(f)
  const initial=rows(f,state)
  assert.deepEqual(initial.filter(x=>x.Poste.startsWith('Bien nº')).map(x=>x['Entrée FCFA']),[120000,180000])
  assert.equal(initial.find(x=>x.Poste==='Honoraires')['Sortie FCFA'],24000)
  assert.equal(initial.find(x=>x.Poste==='Dépenses')['Sortie FCFA'],36000)
  assert.equal(initial.at(-2)['Solde courant FCFA'],240000)
  assert.equal(initial.at(-1).Nature,'Simulation sans paiement')
  assert.equal(initial.at(-1)['Solde courant FCFA'],0)
  state.payments[0].amount=0
  state.expenses.push({...state.expenses[0]})
  assert.deepEqual(rows(f,state),initial)
  f.metrics['Honoraires agence']='Non lisible'
  assert.equal(make(f,state),null)
})

test('EX273 et EX278 · les variations et la libération suivent le bon marché à date sans additionner les cumuls',()=>{
  const line=(id,contract,gross,paid,stamp)=>file('sitePayment',{contract,reference:'S'+id,gross,paid,rate:5}, {}, {},
    {id,history:[{stage:'approved',stamp}]})
  const prior=line(2,'A',600000,120000,'2026-01-02')
  const target=line(3,'A',1000000,250000,'2026-01-09')
  const state={caseFiles:[target,line(4,'B',100000,0,'2026-01-10'),line(5,'A',1300000,320000,'2026-02-20'),prior]}
  const r=rows(target,state)
  assert.deepEqual(r.map(x=>x.Situation),['S2','S3'])
  assert.equal(r[1]['Variation brute FCFA'],400000)
  assert.equal(r[1]['Variation réglée FCFA'],130000)
  assert.equal(r[1]['Reste payable FCFA'],700000)
  const release=file('siteRelease',{contract:'A',reference:'S3',visa:'VISA-18'},{'Montant à libérer (FCFA)':50000})
  assert.deepEqual(rows(release,state).map(x=>x['À libérer hors règlements FCFA']),['',50000])
})
test('EX275 et EX279 · coût de revient par lot conservé même après modification du plan',()=>{
  const f=file('siteAllocation',{invoice:'Travaux-01',directCosts:'17 : 35000 ; 18 : 58000'},{
    'Commun (FCFA) · 04/007 · nº 17':300000,'Commun (FCFA) · 04/008 · nº 18':600000})
  const r=rows(f,{lots:[{id:17,number:'nouveau'}]})
  assert.deepEqual(r.map(x=>x['Lot au traitement']),['04/007','04/008'])
  assert.deepEqual(r.map(x=>x['Revient FCFA']),[335000,658000])
})
test('EX366 et EX369 · échéancier du bail, sans mois non appliqué, autre bail ni terme ajouté après arrivée de la fiche',()=>{
  const term=(id,period,amount)=>file('leaseTermCheck',{period,prepaid:0,charges:0,occupied:30,basis:'30 jours',waived:'Non'},
    {'Loyer restant':amount,'Solde à réclamer':amount,'Appel unique':'BAIL-1-'+period.slice(0,7)},
    {'Encaissements connus':(120000-amount).toLocaleString('fr-FR')+' FCFA','Dont reçus d’avance':'0 F CFA'},{id})
  const current=term(2,'2026-02-01',120000),early=term(1,'2026-01-01',0),late=term(3,'2026-03-01',120000)
  late.application.at='2026-02-02'
  const unissued=term(4,'2026-04-01',20000)
  delete unissued.application
  const caseFiles=[late,current,early,{...early,id:5,linkedId:2},unissued]
  const snapshot=structuredClone(caseFiles)
  const r=rows(current,{caseFiles})
  assert.deepEqual(r.map(x=>[x.Mois,x['À réclamer FCFA'],x['Encaissements FCFA']]),[['2026-01',0,120000],['2026-02',120000,0]])
  assert.deepEqual(caseFiles,snapshot)
})
test('EX380, EX387 et EX431 · fractions et part du dernier franc',()=>{
  const f=file('leaseRefundPlan',{first:140000,second:70000,kind:'Dommage imputé',proof:'P1'},{'Après fraction 1':70000,'Reste à planifier':0})
  assert.deepEqual(rows(f).map(x=>x['Solde après fraction FCFA']),[70000,0])
  const guard=file('chargeGuard',{served:'7,1,8',amount:10001,invoice:'G-1'})
  assert.deepEqual(rows(guard).map(x=>[x['Bien desservi'],x['Part finale FCFA']]),[[1,3334],[7,3334],[8,3333]])
  const split=file('jointShares',{reference:'M',shares:'60,40'}, {},{'Titulaire 1':'144 001 FCFA','Titulaire 2':'96 000 F CFA'})
  assert.deepEqual(rows(split).map(x=>x['Montant proposé FCFA']),[144001,96000])
})
test('EX436 et EX437 · les instructions sont regroupées par référence, sans compter le projet puis son exécution',()=>{
  const entry=(id,result,reference,linkedId)=>file('bankBatchLine',{batch:'B1',statement:'État A',reference,result,amount:35000},{},{},{id,linkedId})
  const current=entry(3,'Rejeté','V2',1)
  const state={caseFiles:[entry(1,'Préparé','V1',2),entry(2,'Exécuté','V1',2),current,entry(4,'Préparé','V2',1)]}
  const r=rows(current,state)
  assert.deepEqual(r.map(x=>[x.Mandant,x['Lettré FCFA'],x['À reprendre FCFA']]),[[2,35000,0],[1,0,35000]])
})
test('EX497 · trois périodes de 30 jours traversent février bissextile, les promesses restent distinctes',()=>{
  const f=file('rentForecast',{start:'2024-02-01'},{'Jours 1 à 30':'120 000 FCFA','Jours 31 à 60':'10 FCFA','Jours 61 à 90':'0 FCFA','Promesses hors total':'45 000 FCFA'})
  const r=rows(f)
  assert.equal(r[0]['Au inclus'],'2024-03-01')
  assert.equal(r[2]['Au inclus'],'2024-04-30')
  assert.deepEqual(r.map(x=>x['Prévision FCFA']),[120000,10,0,''])
  assert.deepEqual(r.map(x=>x['Promesses hors prévision FCFA']),['','','',45000])
})
test('EX402 et EX423 · les coupures et écritures restent numériques, sans chaîne CSV préformatée',()=>{
  const count=file('cashCount',{date:'2026-01-01',desk:'Est ; détail',units500:2,units10000:3})
  assert.deepEqual(rows(count).map(x=>x['Sous-total FCFA']),[30000,1000])
  const pair=file('journalPair',{date:'2026-01-01',reference:'PJ1',debit:3500,credit:3500,debitAccount:'521100',creditAccount:'467100'})
  assert.deepEqual(rows(pair).map(x=>[x['Débit FCFA'],x['Crédit FCFA']]),[[3500,0],[0,3500]])
})
test('Les dossiers hors sujet, non appliqués ou périmés n’offrent pas ce téléchargement',()=>{
  const row=file('cashCount',{desk:'A',units500:1})
  assert.equal(make({...row,caseType:'salePlan'}),null)
  assert.equal(make({...row,application:null}),null)
  assert.equal(make({...row,stage:'review'}),null)
  assert.equal(make(row,{caseFiles:[{...row,revision:4}]}),null)
  assert.equal(make(null),null)
})

test('EX042–047, EX068 · titulaires par numéro, sans exporter les noms ni les pièces privées',()=>{
  const f=file('ownerShares',{owners:'27:60:Acte A;28:40:Acte B',from:'2026-01-01'},{
    'Base mensuelle (FCFA)':250000,'Titulaire #27':'Privé · 150 000 FCFA · Acte A','Titulaire #28':'Privé · 100 000 FCFA · Acte B'})
  const allocation=rows(f)
  assert.deepEqual(allocation.map(r=>r['Loyer théorique FCFA']),[150000,100000])
  assert.doesNotMatch(JSON.stringify(allocation),/Privé|Acte/)
  const fees=file('mandateFees',{rate:4,upper:5,payer:'Vendeur'},{'Tranche basse':6000000,'Tranche haute':4000000,'Part vendeur':450000,'Part acheteur':0,'Minimum ajouté':10000})
  assert.deepEqual(rows(fees).map(r=>r['Honoraires FCFA']),[240000,200000,10000])
})

test('EX396 et EX398 · les lignes du sinistre doivent expliquer les totaux du dossier',()=>{
  const details={reference:'SIN-4',loss:140000,payment:110000,event:'2026-01-10'}
  const source=file('chargeClaim',details,{}, {},{id:5,linkedId:8})
  const target=file('chargeClaim',details,{'Dommages cumulés':280000,'Indemnités cumulées':220000})
  const listed=rows(target,{caseFiles:[source,target]})
  assert.deepEqual(listed.map(r=>[r['Nº bien'],r['Reste non couvert FCFA']]),[[8,30000],[1,30000]])
  assert.equal(make(target,{caseFiles:[target]}),null)
})
test('EX423, EX424 et EX440 · distinguer les comptes mappés, le prix et la marge hors stock',()=>{
  const pair=file('journalPair',{debitAccount:'Banque',creditAccount:'Mandant',debit:15000,credit:15000},
    {'Ligne débit':'521100 · 15000','Ligne crédit':'467100 · 15000'})
  assert.deepEqual(rows(pair).map(r=>r['Compte proposé']),['521100','467100'])
  const map=file('ledgerMapping',{accounts:'Banque,Mandant',targets:'521100,467100'})
  assert.deepEqual(rows(map).map(r=>r['Cible SYSCOHADA']),['521100','467100'])
  const margin=file('programMargin',{reference:'PJ-44',cost:8000000,remaining:14000000},{'Prix de cession':12000000,'Marge sur cessions':4000000})
  const values=rows(margin)
  assert.deepEqual(values.map(r=>r['Valeur FCFA']),[12000000,8000000,4000000,14000000])
  assert.equal(values.at(-1)['Inclusion dans la marge'],'Hors calcul')
})
