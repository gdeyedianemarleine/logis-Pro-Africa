import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.logisCases=[]
await import('./public/cases-finance.js')
const controls=new Map(globalThis.logisCases.map(c=>[c.id,c]))
const payment={id:1,receipt:'R1',method:'Virement',date:'2026-02-01',month:'2026-01',leaseId:10,amount:100000,snapshot:{owner:{id:8},mandate:{commission:10}}}
const proof={paymentId:1,amount:100000,date:'2026-02-03'}
const state={payments:[payment],reconciliations:[proof]}
const record={id:8,role:'Propriétaire'}
const lease={id:10,start:'2026-01-01',end:'2026-12-31',dueDay:1,rent:150000}
const run=(id,d,override={})=>controls.get(id).evaluate(d,{state,record,today:'2026-03-01',stage:'approved',...override})
const amount=(result,k)=>Number(result.metrics[k].replace(/[^0-9-]/g,''))
const date='2026-02-05'
const term='2026-01-01'

test('EX402 et EX418 • billetage et signe de l’écart',()=>{
  const d={date,desk:'A',units10000:3,expected:35000}
  const r=run('cashCount',d)
  assert.equal(amount(r,'Espèces comptées'),30000)
  assert.equal(amount(r,'Écart de fermeture'),-5000)
  assert.equal(r.errors.length,1)
  assert.deepEqual(run('cashCount',{...d,reason:'Recomptage demandé'}).errors,[])
  assert.ok(run('cashCount',{...d,units10000:Number.MAX_SAFE_INTEGER}).errors.length)
})

test('EX406, EX410, EX412 et EX414 • ni une capture, ni une remise, ni un virement ambigu ne confirment un paiement',()=>{
  const ctx={record:payment,state:{payments:[payment,{...payment,id:2,receipt:'R2'}]}}
  const d={reference:'ref',amount:100000,proof:'Capture client'}
  assert.equal(run('paymentEvidence',d,ctx).metrics.Contrôle,'En attente de rapprochement')
  assert.equal(run('paymentEvidence',{...d,amount:90000},ctx).metrics.Contrôle,'Rapprochement manuel')
  const t={date:payment.date,amount:100000,statement:'L2'}
  const ambiguous=run('transferMatch',t,ctx)
  assert.equal(ambiguous.metrics.Candidats,'2')
  assert.equal(ambiguous.errors.length,1)
  assert.equal(run('transferMatch',t,{state:{...ctx.state,reconciliations:[proof]}}).metrics['Reçu à vérifier'],'R2')
  const result=run('checkDeposit',{date,reference:'CH',result:'En attente'},{...ctx,record:{...payment,method:'Chèque'}})
  assert.deepEqual(result.errors,[])
  assert.equal(result.metrics['Situation du chèque'],'En attente de rapprochement')
})

test('EX423, EX425–427 • partie double, facture impayée, exclusion du dépôt et barème daté',()=>{
  const pair={date,reference:'A',debitAccount:'521',creditAccount:'411',debit:1000,credit:0}
  assert.ok(run('journalPair',pair).errors.length)
  assert.deepEqual(run('journalPair',{...pair,credit:1000}).errors,[])
  const d={date,reference:'B',base:100000,deposit:200000,rate:7.5,received:0}
  const r=run('feeReview',d)
  assert.equal(amount(r,'À encaisser'),7500)
  assert.equal(r.metrics['Fiscalité sur honoraires'],'En revue')
  assert.ok(r.errors.length)
  const tax={...d,tax:18,start:'2026-01-01',end:'2026-03-01',source:'Barème de test'}
  assert.equal(amount(run('feeReview',tax),'Fiscalité sur honoraires'),1350)
  assert.ok(run('feeReview',{...tax,end:'2026-02-04'}).errors.length)
})

test('EX421, EX428–430 et EX432 • disponible fondé sur le mandant et les seuls encaissements rapprochés',()=>{
  const d={start:term,date,opening:0,expense:20000,authorized:'Non',requested:90001,verified:'Oui'}
  const other={...payment,id:2,snapshot:{...payment.snapshot,owner:{id:9}}}
  const ctx={state:{payments:[payment,other,{...payment,id:3}],reconciliations:[proof,{...proof,paymentId:2}]}}
  const r=run('principalFunds',d,ctx)
  assert.equal(amount(r,'Disponible'),90000)
  assert.equal(amount(r,'Honoraires agence'),10000)
  assert.equal(r.errors.length,1)
  assert.deepEqual(run('principalFunds',{...d,requested:90000},ctx).errors,[])
  const s=run('principalFunds',{...d,opening:10000,authorized:'Oui',excluded:5000,reserve:9000,held:7000,release:2000,requested:0},{state:{...state,payouts:[{ownerId:8,date,amount:3000}]}})
  assert.equal(amount(s,'Disponible'),65000)
  assert.equal(amount(s,'Réserve au crédit du mandant'),14000)
  assert.deepEqual(s.errors,[])
  assert.ok(run('principalFunds',{...d,release:1,requested:0}).errors.length)
})

test('EX431 • plus forts restes et égalité au franc près',()=>{
  for(const n of [1,2,7,100000,2000000001]){
    const r=run('jointShares',{amount:n,shares:'1,1,1'})
    assert.equal(amount(r,'Total réparti'),n)
    assert.equal(amount(r,'Titulaire 1'),Math.ceil(n/3))
  }
  assert.ok(run('jointShares',{amount:10,shares:'0,1'}).errors.length)
})

test('EX445–446, EX448–449, EX458 • ancienneté, contestation et promesse partiellement honorée',()=>{
  const d={date:'2026-02-01',term,disputed:10000,legal:2000,other:500}
  const ctx={record:lease}
  const r=run('disputedRent',d,ctx)
  assert.equal(r.metrics.Ancienneté,'31 à 60 jours')
  assert.equal(amount(r,'Principal non contesté'),140000)
  assert.equal(amount(r,'Frais de procédure hors principal'),2500)
  assert.equal(run('disputedRent',{...d,date:'2026-01-31'},ctx).metrics.Ancienneté,'1 à 30 jours')
  const p=run('paymentPromise',{term,date,made:'2026-01-20',deadline:'2026-02-04',amount:120000},ctx)
  assert.equal(amount(p,'Reste dû'),50000)
  assert.equal(amount(p,'Reliquat de la promesse'),20000)
  assert.equal(p.metrics.Suivi,'Reliquat à revoir')
})

test('EX441, EX450–451, EX453 et EX455 • référence croisée, preuve de réception et recours',()=>{
  const d={date,first:'A-1',second:'B-2'}
  const c={id:2,caseType:'saleConflict',linkedId:5,details:d,stage:'approved'}
  const ctx={record:{id:5,number:'LOT5'},state:{caseFiles:[c]}}
  assert.ok(run('saleConflict',{date,first:'b-2',second:'A-1'},ctx).errors.length)
  assert.deepEqual(run('saleConflict',d,{...ctx,id:2}).errors,[])
  const letter={date,reference:'1',visa:'Non',authorized:'Oui',result:'Échec'}
  assert.ok(run('letterDelivery',letter).errors.length)
  assert.equal(run('letterDelivery',{...letter,visa:'Oui'}).metrics.Réception,'Non établie')
  const hearing=run('hearingReview',{reference:'1',hearing:term,postponed:date,appeal:'Oui',close:'Oui',scope:'Délai accordé'})
  assert.equal(hearing.metrics['Audience initiale'],term)
  assert.equal(hearing.metrics['Audience retenue'],date)
  assert.ok(hearing.errors.length)
})

test('Les quantités et réserves négatives ne peuvent augmenter un disponible',()=>{
  assert.ok(run('cashCount',{date,expected:0,units10000:-1}).errors.length)
  assert.ok(run('principalFunds',{date,start:term,opening:0,reserve:-1,requested:90001,verified:'Oui',authorized:'Non'}).errors.length)
  assert.ok(run('jointShares',{amount:-1,shares:'1,1'}).errors.length)
})

const file=(caseType,details,linkedId=8)=>({id:14,caseType,details,linkedId,stage:'approved',approvedBy:'Direction'})
const context=(record,...caseFiles)=>({record,state:{...state,caseFiles}})

test('EX417, EX419, EX420 et EX439 • transferts, contrepassation et cumul, y compris après archivage',()=>{
  assert.equal(amount(run('bankDeposit',{date,reference:'B',amount:50000}),'Produit'),0)
  const lock=file('monthLock',{date})
  const ctx=context(payment,lock)
  const undo=run('reverseReceipt',{date:'2026-03-01'},ctx)
  assert.deepEqual(undo.errors,[])
  assert.equal(undo.metrics['Reçu conservé'],'R1 · 2026-02-01')
  assert.ok(run('journalPair',{date,debit:1,credit:1,debitAccount:'1',creditAccount:'2'},ctx).errors.length)
  const d={reference:'1',amount:10000,credit:15000,verified:'Oui'}
  const prior={...file('refundCheck',d,1),stage:'archived'}
  assert.ok(run('refundCheck',{...d,reference:'2'},context(payment,prior)).errors.length)
  assert.deepEqual(run('refundCheck',{...d,reference:'2',amount:5000},context(payment,prior)).errors,[])
})

test('EX422, EX424, EX433–437 • auxiliaire par ID, biens, mapping et suivi ligne par ligne',()=>{
  const d={date,start:term,opening:0,requested:0}
  const aux=run('principalFunds',d,{state:{...state,payments:[{...payment,snapshot:{...payment.snapshot,property:{id:6,name:'Résidence'}}}]}})
  assert.equal(amount(aux,'Bien nº 6 · Résidence'),100000)
  assert.equal(amount(run('principalFunds',d,{record:{...record,id:9}}),'Disponible'),0)
  assert.ok(run('ledgerMapping',{accounts:'a,b',targets:'521,'}).errors.length)
  const line={verified:'Oui',amount:1000,batch:'A',statement:'R1',reference:'V1',result:'Exécuté'}
  const ctx=context(record,file('bankBatchLine',line))
  assert.ok(run('bankBatchLine',line,ctx).errors.length)
  assert.ok(run('bankBatchLine',{...line,verified:'Non'}).errors.length)
  assert.equal(run('bankBatchLine',{...line,reference:'V2',result:'Rejeté'},ctx).metrics.Ligne,'En attente')
  assert.equal(run('bankBatchLine',line).metrics.Ligne,'Lettrée')
})

test('EX440, EX447, EX456 • marge du programme, relance soldée et clause tardive',()=>{
  const lots=[{developmentId:8,status:'Vendu',price:150},{developmentId:8,status:'Réservé',price:80},{developmentId:7,status:'Vendu',price:500}]
  const r=run('programMargin',{cost:100,remaining:30},{state:{lots}})
  assert.equal(amount(r,'Marge brute'),50)
  assert.equal(r.metrics['Lots non cédés'],'1')
  const reminder=run('friendlyReminder',{term,scheduled:date},{record:{...lease,rent:100000}})
  assert.equal(reminder.metrics.Relance,'Annulée, dette soldée')
  assert.equal(run('settlementClause',{deadline:date}).metrics.État,'En retard')
})

test('EX457, EX459, EX460 • double opposition et réouverture sans modification de la fiche archivée',()=>{
  const hold={proof:'P',reference:'O1',action:'Opposition'}
  const a=file('evidenceHold',hold,10), b=file('evidenceHold',{...hold,reference:'O2'},10)
  const release={...hold,action:'Mainlevée'}
  assert.equal(run('evidenceHold',release,context(lease,a,b)).metrics.Pièce,'Gel maintenu')
  assert.ok(run('evidenceHold',{...hold,action:'Purge'},context(lease,a,b,file('evidenceHold',release,10))).errors.length)
  const original=Object.freeze({...file('hearingReview',{},10),stage:'archived',history:['draft','review','approved','archived']})
  assert.equal(run('litigationReopen',{original:14},context(lease,original)).metrics['Étapes conservées'],'4')
  assert.ok(run('litigationReopen',{original:14},context(record,original)).errors.length)
})

test('EX403–411 • retour historique, dédoublonnage, frais et option expirée sans effet financier',()=>{
  const {operators,header,parseArchive}=globalThis.logisOperatorArchive
  assert.deepEqual(operators.slice(0,4),['Wave','Orange Money','MTN Money','Moov Money'])
  const [{receipt,details}]=parseArchive(header+'\nWave;Collecte-A;TX-94;R1;2026-02-04;100000;225;Banque-12;2026-02-02')
  assert.equal(receipt,'R1')
  assert.throws(()=>parseArchive(header+'\nWave;X;Y;Z;A;ABC;0;R;'))
  const p={...payment,method:'Wave'}
  const ctx={record:p,state:{payments:[p],caseFiles:[]}}
  const snapshot=structuredClone(ctx)
  const r=run('operatorArchive',details,ctx)
  assert.deepEqual(r.errors,[])
  assert.equal(amount(r,'Net crédité déclaré'),99775)
  assert.equal(r.metrics['Référence de collecte'],'WAVE/COLLECTE-A/TX-94')
  assert.match(r.metrics.Option,/non réactivée/)
  for(const invalid of [{operator:'Moov Money'},{proof:''},{fees:120000},{gross:20000}]){
    assert.ok(run('operatorArchive',{...details,...invalid},ctx).errors.length)
  }
  assert.deepEqual(ctx,snapshot)
  for(const stage of ['review','approved','archived']){
    ctx.state.caseFiles=[{...file('operatorArchive',details,p.id),stage}]
    const duplicate=run('operatorArchive',{...details,event:'tx-94'},ctx)
    assert.match(duplicate.errors[0],/R1/)
    assert.equal(duplicate.metrics['Reçu initial'],'R1')
  }
})

test('EX413 • rejet visé, créance rouverte à date et reversement bloqué',async()=>{
  const {validateFinance}=await import('./finance.mjs')
  const check={...payment,method:'Chèque'}
  const rejection={reference:'CH-1',result:'Rejeté',date,bankProof:'Refus banque'}
  const blocked=run('checkDeposit',rejection,{record:check})
  assert.match(blocked.errors.join(),/déjà rapproché/)
  assert.equal(amount(blocked,'Créance à rouvrir après visa'),0)
  const r=run('checkDeposit',rejection,{record:check,state:{...state,reconciliations:[]}})
  assert.deepEqual(r.errors,[])
  assert.equal(amount(r,'Créance à rouvrir après visa'),100000)
  const row=file('checkDeposit',rejection,check.id)
  const ledger={...state,payments:[check],caseFiles:[row]}
  const at=date=>run('disputedRent',{term,date,disputed:0},{record:lease,state:ledger})
  assert.equal(amount(at('2026-02-04'),'Reste dû'),50000)
  assert.equal(amount(at(date),'Reste dû'),150000)
  assert.equal(amount(at(date),'Dont en attente de rapprochement'),0)
  assert.equal(amount(run('principalFunds',{date,start:term,opening:0,requested:0},{state:ledger}),'Disponible'),0)
  const store={get:()=>check,list:k=>ledger[k],check:(ok,msg)=>assert.ok(ok,msg)}
  for(const kind of ['payouts','reconciliations'])assert.throws(()=>validateFinance(kind,{paymentId:1},store),/Chèque rejeté/)
  row.stage='review'
  assert.equal(amount(at(date),'Reste dû'),50000)
})

test('EX438 • le solde initial et chaque mouvement expliquent le disponible final',()=>{
  const d={start:term,date,opening:20000,excluded:5000,expense:9000,authorized:'Oui',held:10000,reserve:5000,release:2000,requested:0}
  const r=run('principalFunds',d,{state:{...state,payouts:[{ownerId:8,date,amount:12000}]}})
  const n=key=>amount(r,key)
  assert.equal(n('Variation du solde libre'),n('Encaissements rapprochés')-n('Exclusions')-n('Dépenses retenues')-n('Honoraires agence')-n('Réserves constituées')+n('Reprises')-n('Déjà reversé'))
  assert.equal(n('Solde libre initial')+n('Variation du solde libre'),n('Disponible'))
  assert.equal(n('Disponible'),81000)
})

test('EX452 • mandat de conseil circonscrit au seul dossier confié',()=>{
  const d={reference:'Litige A',mandate:'M1',counsel:'Cabinet A'}
  const ctx=context(lease,file('legalCounsel',d,lease.id))
  assert.equal(run('legalCounsel',d,ctx).metrics['Accès externe'],'Aucun accès créé')
  assert.ok(run('legalCounsel',{...d,reference:'Litige B'},ctx).errors.length)
  assert.ok(run('legalCounsel',d,{...ctx,record:{...lease,id:22}}).errors.length)
})

test('EX454 • décision documentée avec portée et référence d’habilitation',()=>{
  const d={reference:'Litige A',mandate:'M1',counsel:'Cabinet A',scope:'Délai de deux mois'}
  assert.ok(run('legalCounsel',d,{record:lease}).errors.length)
  const r=run('legalCounsel',{...d,authority:'HAB-10'},{record:lease})
  assert.deepEqual(r.errors,[])
  assert.equal(r.metrics.Décision,d.scope)
  assert.equal(r.metrics['Habilitation déclarée'],'HAB-10')
})
