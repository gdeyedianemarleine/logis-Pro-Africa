// Les appels HTTP passent par une agence de démonstration en mémoire.
// Aucun retour opérateur, ordre de paiement ou courrier ne sort du processus.
import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {generateKeyPairSync,sign} from 'node:crypto'
import {application} from './server.mjs'
import {archiveMessage,validateFinance} from './finance.mjs'
import {buildAccountingReport} from './accounting.mjs'
import {guardScanDelete} from './document-purge.mjs'
import {validateLogis} from './logis-domain.mjs'

const now='2026-03-31',start='2026-01-01',date='2026-02-08',term=start
const owner={id:17,name:'A. Koné',role:'Propriétaire'}
const lease={id:7,start,end:'2026-12-31',dueDay:1,rent:100000}
const pay={id:41,month:'2026-01',date:'2026-01-23',leaseId:7,method:'Virement',amount:100000,receipt:'RL-41',
  snapshot:{owner,property:{id:5,name:'Villa'},mandate:{commission:10}}}
const proof={id:31,date:'2026-01-25',paymentId:41,amount:pay.amount}
const ledger={payments:[pay],reconciliations:[proof],contacts:[owner],expenses:[],payouts:[],caseFiles:[]}
const file=(caseType,details,linkedId=owner.id)=>({id:82,linkedId,caseType,stage:'approved',details,
  preparedBy:'Comptable',author:'Comptable',approvedBy:'Direction'})
const stateOf=(...caseFiles)=>({...ledger,caseFiles})
const run=(key,d,record=owner,state=ledger,stage='approved')=>caseTools.review(caseTools.find(key),d,{id:999,stage,today:now,record,state})
const ok=(...args)=>{
  const r=run(...args)
  assert.deepEqual(r.errors,[])
  return r.metrics
}
const bad=(pattern,...args)=>assert.match(run(...args).errors.join(' '),pattern)
const money=(m,k)=>{assert.ok(k in m,k);return Number(m[k].replace(/[^\d-]/g,''))}
const check=(valid,message,status)=>{if(!valid)throw Object.assign(Error(message),{status})}
const report=state=>buildAccountingReport(state,{from:start,to:now,today:now})
const archive=globalThis.logisOperatorArchive
const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const previousConfig=process.env.LOGIS_ARCHIVE_PUBLIC_KEYS
let server,app,prepare,approve,initial
const day=new Date().toISOString().slice(0,10)
async function login(login,password,code){
  const base='http://127.0.0.1:'+server.address().port+'/api/'
  let cookie=''
  async function call(method,path,data,status=200,token){
    const headers={'Content-Type':'application/json'}
    if(cookie)headers.cookie=cookie
    if(token)headers['idempotency-key']=token
    const res=await fetch(base+path,{headers,method,body:JSON.stringify(data)})
    const body=await res.json()
    cookie=res.headers.get('set-cookie')?.split(';')[0]||cookie
    assert.ok([status].flat().includes(res.status),path+' '+res.status+' '+(body.error||''))
    return body
  }
  await call('POST','auth/login',{login,password,code})
  return call
}
before(async()=>{
  const pub=publicKey.export({format:'pem',type:'spki'})
  process.env.LOGIS_ARCHIVE_PUBLIC_KEYS=JSON.stringify({1:Object.fromEntries(archive.operators.map(op=>[op,{K01:pub}]))})
  app=await application(':memory:')
  server=createServer((req,res)=>app.respond(req,res).catch(e=>{
    res.statusCode=e.status||500
    res.end(JSON.stringify({error:e.message}))
  }))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  prepare=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  approve=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
  initial=await prepare('GET','state?photos=0')
})
after(()=>{
  server?.close()
  app?.close()
  if(previousConfig===undefined)delete process.env.LOGIS_ARCHIVE_PUBLIC_KEYS
  else process.env.LOGIS_ARCHIVE_PUBLIC_KEYS=previousConfig
})

function signedHistory(operator,overrides={}){
  const p=initial.payments.find(p=>p.method===operator)
  const d={operator,wallet:'K01',date:p.date,gross:p.amount,fees:123,event:p.reference,proof:'Extrait '+operator,...overrides}
  d.signature=sign(null,archiveMessage(d,p.receipt,1),privateKey).toString('base64')
  return {p,d,send:(details=d,status=201)=>prepare('POST','caseFiles',{
    linkedId:p.id,caseType:'operatorArchive',details,evidence:d.proof,stage:'review'
  },status)}
}

test('EX402 • le billetage distingue les quantités et valeurs faciales',()=>{
  const box={desk:'B',date,expected:30000,units10000:3}
  assert.equal(money(ok('cashCount',box),'Espèces comptées'),30000)
  assert.equal(money(ok('cashCount',{...box,units10000:2,units5000:2}),'Espèces comptées'),30000)
  assert.throws(()=>run('cashCount',{...box,units10000:0.5}),/invalide/)
})

test('EX403 • chaque filtre du journal restitue exclusivement les reçus de son opérateur',()=>{
  const ids=new Set()
  for(const operator of ['Wave','Orange Money','MTN Money','Moov Money']){
    const rows=archive.journal(initial.payments,operator)
    assert.ok(rows.length>0)
    for(const p of rows){
      assert.equal(p.method,operator)
      assert.ok(!ids.has(p.id))
      ids.add(p.id)
    }
  }
  assert.ok(!archive.journal(initial.payments).some(p=>p.method==='Virement'))
})

test('EX404 • deux comptes de collecte distinguent une même référence de transaction',()=>{
  const d={operator:'Wave',wallet:'Grand Bassam',event:'WX-12'}
  assert.equal(archive.operatorRef(d),'WAVE/GRANDBASSAM/WX-12')
  assert.notEqual(archive.operatorRef(d),archive.operatorRef({...d,wallet:'Abidjan'}))
  assert.equal(archive.operatorRef(d),archive.operatorRef({...d,wallet:' grand  bassam '}))
})

test('EX405 • le second chargement du CSV ne persiste aucune ligne supplémentaire',async()=>{
  const {p,d,send}=signedHistory('Orange Money')
  const csv='\uFEFF'+archive.header+';signature\r\n'+[d.operator,d.wallet,d.event,p.receipt,d.date,d.gross,d.fees,d.proof,'',d.signature].join(';')
  const first=await send(archive.parseArchive(csv)[0].details)
  const retry=await send(archive.parseArchive(csv)[0].details,422)
  assert.match(retry.error,/déjà documenté/)
  const result=await prepare('GET','state?photos=0')
  assert.deepEqual(result.caseFiles.filter(f=>f.caseType==='operatorArchive'&&f.linkedId===p.id).map(f=>f.id),[first.id])
  assert.equal(result.payments.length,initial.payments.length)
})

test('EX406 • une capture client ne crée aucun rapprochement même avec un montant exact',async()=>{
  const p=initial.payments.find(p=>p.method==='Virement')
  const body={stage:'review',caseType:'paymentEvidence',linkedId:p.id,evidence:'capture',
    details:{proof:'Capture client',reference:'capture',amount:p.amount}}
  const f=await prepare('POST','caseFiles',body,201)
  const done=await approve('PATCH','caseFiles/'+f.id,{stage:'approved',expectedRevision:f.revision})
  assert.equal(done.metrics.Contrôle,'En attente de rapprochement')
  assert.deepEqual((await prepare('GET','state?photos=0')).reconciliations,initial.reconciliations)
})

test('EX407 • un retour altéré ou non signé sous clé configurée reste sans effet financier',async()=>{
  const {d,send}=signedHistory('Wave')
  const before=await prepare('GET','state?photos=0')
  assert.match((await send({...d,gross:d.gross+1},422)).error,/Signature opérateur invalide/)
  assert.match((await send({...d,signature:''},422)).error,/Signature ou clé/)
  const after=await prepare('GET','state?photos=0')
  for(const k of ['payments','reconciliations','payouts','caseFiles'])assert.deepEqual(after[k],before[k])
})

test('EX408 • un événement répété sur un autre reçu désigne le numéro initial sans nouvelle écriture',async()=>{
  const {p,d,send}=signedHistory('MTN Money')
  await send()
  const other=initial.payments.find(x=>x.method===p.method&&x.id!==p.id)
  const details={...d,date:day,gross:other.amount}
  details.signature=sign(null,archiveMessage(details,other.receipt,1),privateKey).toString('base64')
  const error=await prepare('POST','caseFiles',{caseType:'operatorArchive',linkedId:other.id,details,evidence:'Rejeu',stage:'review'},422)
  assert.ok(error.error.includes(p.receipt))
  const files=(await prepare('GET','state?photos=0')).caseFiles
  assert.ok(!files.some(c=>c.caseType==='operatorArchive'&&c.linkedId===other.id))
})

test('EX409 • un retour signé tardif conserve la date d’expiration et le stock inchangé',async()=>{
  const {send}=signedHistory('Moov Money',{expires:'2001-01-01'})
  const before=await prepare('GET','state?photos=0')
  const received=await send()
  assert.equal(received.details.expires,'2001-01-01')
  assert.match(received.metrics.Option,/non réactivée/)
  const after=await prepare('GET','state?photos=0')
  assert.deepEqual(after.lots,before.lots)
  assert.deepEqual(after.caseFiles.filter(c=>c.caseType==='salesOption'),before.caseFiles.filter(c=>c.caseType==='salesOption'))
})

test('EX410 • tous les écarts de justificatif passent en revue manuelle avant visa',()=>{
  for(const gap of [-1,1]){
    const d={reference:'B1',amount:pay.amount+gap,proof:'Relevé bancaire'}
    const m=ok('paymentEvidence',d,pay,{},'review')
    assert.equal(money(m,'Écart'),gap)
    assert.equal(m.Contrôle,'Rapprochement manuel')
    bad(/manuellement/,'paymentEvidence',d,pay,{})
  }
})

test('EX411 • la retenue opérateur réduit le net sans réduire le montant brut du reçu',()=>{
  const p={...pay,method:'Wave'}
  const d={operator:'Wave',wallet:'K01',event:'WX01',date,gross:p.amount,fees:375,proof:'Extrait'}
  const m=ok('operatorArchive',d,p,{})
  assert.equal(money(m,'Brut client'),p.amount)
  assert.equal(money(m,'Net crédité déclaré')+money(m,'Frais'),p.amount)
  assert.equal(money(m,'Écart brut'),0)
  bad(/montants/,'operatorArchive',{...d,fees:p.amount+1},p,{})
})

test('EX412 • une remise de chèque en attente ne rend aucun fonds disponible',()=>{
  const p={...pay,method:'Chèque'}
  const d={reference:'CH',date,result:'En attente'}
  const state={...ledger,payments:[p],reconciliations:[]}
  assert.equal(ok('checkDeposit',d,p,state)['Situation du chèque'],'En attente de rapprochement')
  assert.equal(report(state).ownerBalances[0].confirmedBalance,0)
  bad(/retour bancaire/,'checkDeposit',{...d,result:'Crédité'},p,state)
})

test('EX414 • le candidat unique n’est affiché qu’après exclusion des virements rapprochés',()=>{
  const d={date:pay.date,amount:pay.amount,statement:'L7'}
  const state={payments:[pay,{...pay,id:42,receipt:'RL-42'},{...pay,id:43,method:'Chèque'}]}
  const m=ok('transferMatch',d,owner,state,'review')
  assert.equal(m.Candidats,'2')
  assert.equal(m['Reçu à vérifier'],'Aucune imputation automatique')
  bad(/univoque/,'transferMatch',d,owner,state)
  assert.equal(ok('transferMatch',d,owner,{...state,reconciliations:[proof]})['Reçu à vérifier'],'RL-42')
})

test('EX415 • deux requêtes simultanées attribuent un seul numéro de reçu définitif',async()=>{
  const month=day.slice(0,7)
  const l=initial.leases.find(l=>l.start<=day&&day<=l.end&&!initial.payments.some(p=>p.leaseId===l.id&&p.month===month))
  const d={leaseId:l.id,month,date:day,amount:500,method:'Espèces'}
  const [a,b]=await Promise.all([1,2].map(()=>prepare('POST','payments',d,[200,201],'recu-unique')))
  assert.match(a.receipt,/^RL-\d{4}-\d{6}$/)
  assert.equal(a.receipt,b.receipt)
  assert.equal(a.id,b.id)
  assert.equal((await prepare('GET','payments')).filter(p=>p.receipt===a.receipt).length,1)
})

test('EX417 • une remise en banque compense la caisse sans produit supplémentaire',()=>{
  const d={reference:'B-88',bank:'BIC',cashDesk:'A',date,amount:79000}
  const m=ok('bankDeposit',d)
  assert.equal(money(m,'Sortie de caisse'),-79000)
  assert.equal(money(m,'Entrée en banque'),79000)
  assert.equal(money(m,'Produit'),0)
  bad(/déjà enregistré/,'bankDeposit',d,owner,stateOf(file('bankDeposit',d)))
})

test('EX418 • la clôture physique enregistre le signe négatif du déficit de caisse',()=>{
  const box={id:1,status:'Ouverte',date,openingBalance:50000,desk:'Nord'}
  const row={...box,status:'Clôturée',countedBalance:45000}
  validateLogis('cashboxes',row,box,{actor:'Comptable',check,list:()=>[]})
  assert.equal(row.variance,-5000)
  assert.equal(row.theoreticalBalance,50000)
  assert.throws(()=>validateLogis('cashboxes',{...row,countedBalance:50000},row,{check}),/verrouillée/)
})

test('EX419 • la proposition de contrepassation ultérieure laisse la pièce et sa période intactes',()=>{
  const state=stateOf(file('monthLock',{date:pay.date}))
  const before=structuredClone(state)
  const d={reference:'AJ-7',date,reason:'Rectification'}
  const m=ok('reverseReceipt',d,pay,state)
  assert.equal(m['Reçu conservé'],pay.receipt+' · '+pay.date)
  assert.equal(money(m,'Contrepassation proposée'),-pay.amount)
  bad(/ouverte/,'reverseReceipt',{...d,date:'2026-01-31'},pay,state)
  assert.deepEqual(state,before)
})

test('EX420 • plafond cumulé même sur demande archivée et contrôle du canal',()=>{
  const prior={reference:'R1',amount:8000,credit:10000,channel:'Virement',verified:'Oui'}
  const state=stateOf({...file('refundCheck',prior,pay.id),stage:'archived'})
  const request={...prior,reference:'R2',amount:2000}
  assert.equal(money(ok('refundCheck',request,pay,state),'Crédit restant'),0)
  bad(/cumul/,'refundCheck',{...request,amount:2001},pay,state)
  bad(/Canal/,'refundCheck',{...request,verified:'Non'},pay,state)
})

const journalPair={reference:'OD-6',date,debitAccount:'521100',creditAccount:'467100',debit:4000,credit:4000}
const fee={reference:'FACT-1',date,base:100000,rate:7.5,received:0,tax:18,start,end:now,source:'Barème de test'}
const account={start,date,opening:0,authorized:'Non',requested:0,verified:'Oui'}
const batch={batch:'Mars',statement:'RE-1',reference:'RV-1',amount:6000,verified:'Oui',result:'Préparé'}

test('EX421 • la quote-part du tiers est exclue des produits d’agence',()=>{
  const r=report(ledger)
  const thirdParty=r.entries.find(e=>e.account==='467100')
  assert.equal(thirdParty.credit,90000)
  assert.equal(r.incomeStatement.totalRevenues,10000)
  assert.equal(r.incomeStatement.totalRevenues+thirdParty.credit,pay.amount)
  assert.equal(r.trialBalance.totals.debit,r.trialBalance.totals.credit)
})

test('EX422 • des mandants homonymes ont des auxiliaires indépendants',()=>{
  const other={...owner,id:18}
  const expense={imputer:'Propriétaire',ownerId:other.id,method:'Espèces',date,amount:4200}
  const r=report({...ledger,contacts:[owner,other],expenses:[expense]})
  const balances=new Map(r.ownerBalances.map(o=>[o.ownerId,o.confirmedBalance]))
  assert.equal(balances.get(owner.id),90000)
  assert.equal(balances.get(other.id),-4200)
})

test('EX423 • une écriture sans contrepartie ne peut être soumise au visa',async()=>{
  const data={caseType:'journalPair',linkedId:initial.agency[0].id,stage:'review',evidence:'OD',details:{...journalPair,credit:0}}
  const error=await prepare('POST','caseFiles',data,422)
  assert.match(error.error,/contrepartie/)
  assert.equal(money(ok('journalPair',journalPair),'Écart débit − crédit'),0)
  bad(/distincts/,'journalPair',{...journalPair,creditAccount:journalPair.debitAccount})
})

test('EX424 • toutes les lignes de l’export SYSCOHADA exigent une correspondance après visa du plan',()=>{
  const d={reference:'Plan test',accounts:'467100,521100',targets:'467001,521010'}
  const first=file('ledgerMapping',d)
  const second=file('ledgerMapping',{reference:'Suite',accounts:'706100',targets:'706004'})
  const partial=report(stateOf(first))
  assert.match(partial.fec.errors.join(' '),/706100/)
  const full=report(stateOf(first,second))
  assert.deepEqual(full.fec.errors,[])
  assert.equal(full.entries.find(e=>e.account==='706100').exportAccount,'706004')
  assert.ok(full.entries.every(e=>e.exportAccount))
  const conflict=file('ledgerMapping',{...second.details,targets:'706005'})
  assert.match(report(stateOf(first,second,conflict)).fec.errors.join(' '),/contradictoires/)
  assert.equal(report(stateOf({...first,stage:'review'})).fec.custom,false)
})

test('EX425 • une facture impayée conserve les honoraires acquis et le reste à encaisser',()=>{
  const m=ok('feeReview',fee)
  assert.equal(money(m,'Honoraires acquis'),7500)
  assert.equal(money(m,'Honoraires encaissés'),0)
  assert.equal(money(m,'À encaisser'),7500)
  assert.equal(money(ok('feeReview',{...fee,received:5000}),'À encaisser'),2500)
  bad(/dépassent/,'feeReview',{...fee,received:7501})
})

test('EX426 • une caution même supérieure au loyer ne produit aucun honoraire',()=>{
  assert.equal(money(ok('feeReview',{...fee,base:0,deposit:200000}),'Honoraires acquis'),0)
  assert.equal(money(ok('feeReview',{...fee,deposit:200000}),'Honoraires acquis'),7500)
  assert.equal(money(ok('feeReview',{...fee,base:120000,deposit:200000}),'Honoraires acquis'),9000)
})

test('EX427 • un taux absent ou expiré demande une revue tandis qu’un taux nul explicite est applicable',()=>{
  for(const d of [{...fee,tax:undefined},{...fee,end:'2026-02-07'},{...fee,start:'2026-02-09'}]){
    assert.equal(ok('feeReview',d,owner,ledger,'review')['Fiscalité sur honoraires'],'En revue')
    bad(/Barème/,'feeReview',d)
  }
  assert.equal(money(ok('feeReview',{...fee,start:date,end:date,tax:0}),'Fiscalité sur honoraires'),0)
  assert.equal(money(ok('feeReview',fee),'Fiscalité sur honoraires'),1350)
})

test('EX428 • la dépense non autorisée est neutralisée jusqu’à sa validation',()=>{
  const draft={...account,expense:12500}
  const m=ok('principalFunds',draft)
  assert.equal(money(m,'Dépenses retenues'),0)
  assert.equal(money(m,'Disponible'),90000)
  assert.equal(money(ok('principalFunds',{...draft,authorized:'Oui'}),'Disponible'),77500)
})

test('EX429 • la retenue travaux reste au crédit du mandant',()=>{
  const m=ok('principalFunds',{...account,held:5000,reserve:20000})
  assert.equal(money(m,'Réserve au crédit du mandant'),25000)
  assert.equal(money(m,'Disponible'),70000)
  assert.equal(money(m,'Honoraires agence'),10000)
  assert.equal(money(m,'Disponible')+money(m,'Réserve au crédit du mandant'),95000)
})

test('EX430 • la reprise de provision augmente le disponible sans recette additionnelle',()=>{
  const d={...account,held:30000,opening:10000}
  const m=ok('principalFunds',{...d,release:12000},owner,{})
  assert.equal(money(m,'Encaissements rapprochés'),0)
  assert.equal(money(m,'Disponible'),22000)
  assert.equal(money(m,'Réserve au crédit du mandant'),18000)
  bad(/supérieure/,'principalFunds',{...d,release:30001})
})

test('EX432 • le plafond mandant de 90 000 refuse le franc supplémentaire lors du reversement',()=>{
  const store={get:()=>pay,list:key=>ledger[key],check,actor:'comptable'}
  const po={date,paymentId:pay.id,amount:90000,method:'Virement',reference:'RV10'}
  assert.throws(()=>validateFinance('payouts',{...po,amount:90001},store),/dépasse/)
  validateFinance('payouts',po,store)
  assert.equal(po.balance,0)
  assert.equal(po.commission,10000)
})

test('EX433 • le relevé regroupe deux immeubles du mandant sans masquer le détail',()=>{
  const other={...pay,id:42,amount:150000,snapshot:{...pay.snapshot,property:{id:6,name:'Cour'}}}
  const m=ok('principalFunds',account,owner,{payments:[pay,other],reconciliations:[proof,{...proof,paymentId:42,amount:150000}]})
  assert.equal(money(m,'Bien nº 5 · Villa'),100000)
  assert.equal(money(m,'Bien nº 6 · Cour'),150000)
  assert.equal(money(m,'Encaissements rapprochés'),250000)
  assert.equal(money(m,'Disponible'),225000)
})

test('EX434 • un destinataire non vérifié est écarté du lot',()=>{
  const r=run('bankBatchLine',{...batch,verified:'Non'})
  assert.match(r.errors.join(' '),/mandant/)
  assert.equal(r.metrics.Ligne,'Écartée')
  assert.equal(money(r.metrics,'Montant lettré'),0)
  assert.equal(ok('bankBatchLine',batch).Ligne,'À viser')
})

test('EX435 • le préparateur ne peut pas viser sa propre ligne bancaire',async()=>{
  const data={caseType:'bankBatchLine',linkedId:initial.contacts.find(c=>c.role==='Propriétaire').id,details:batch,evidence:'Ordre test',stage:'review'}
  const row=await prepare('POST','caseFiles',data,201)
  const approval={stage:'approved',expectedRevision:row.revision}
  const error=await prepare('PATCH','caseFiles/'+row.id,approval,403)
  assert.match(error.error,/autre responsable/)
  const done=await approve('PATCH','caseFiles/'+row.id,approval)
  assert.notEqual(done.approvedBy,done.preparedBy)
  assert.equal(done.stage,'approved')
  assert.deepEqual((await prepare('GET','state?photos=0')).payouts,initial.payouts)
})

test('EX436 • le rejet de la deuxième ligne ne remet pas la première en attente',()=>{
  const line2={...batch,statement:'RE-2',reference:'RV-2'}
  const state=stateOf(file('bankBatchLine',batch),file('bankBatchLine',line2))
  const first=ok('bankBatchLine',{...batch,result:'Exécuté'},owner,state)
  const next=ok('bankBatchLine',{...line2,result:'Rejeté'},owner,state)
  assert.equal(first.Ligne,'Lettrée')
  assert.equal(next.Ligne,'En attente')
  assert.equal(money(first,'Montant lettré')+money(next,'Montant lettré'),batch.amount)
})

test('EX437 • un virement exécuté ne peut pas être réaffecté à un autre relevé',()=>{
  const done={...batch,result:'Exécuté'}
  const prior={...file('bankBatchLine',done),stage:'archived'}
  for(const statement of ['RE-1','RE-2']){
    bad(/déjà traité/,'bankBatchLine',{...done,statement,reference:' rv- 1 '},owner,stateOf(prior))
  }
})

test('EX439 • une écriture de contrôle rétroactive exige la réouverture du mois',()=>{
  const lock=file('monthLock',{date:'2026-02-28',reference:'Clôture 02'})
  bad(/réouverture/,'journalPair',journalPair,owner,stateOf(lock))
  ok('journalPair',{...journalPair,date:'2026-03-01'},owner,stateOf(lock))
  ok('journalPair',journalPair,owner,stateOf({...lock,stage:'archived',closure:'Autorisation 1'}))
  bad(/déjà clôturé/,'monthLock',{date,reference:'Clôture bis'},owner,stateOf(lock))
})

test('EX440 • marge calculée sur les seuls lots vendus du programme et coût résiduel isolé',()=>{
  const lots=[{developmentId:7,status:'Vendu',price:5700000},{developmentId:7,status:'Réservé',price:6000000},
    {developmentId:7,status:'Disponible',price:6250000},{developmentId:8,status:'Vendu',price:3000000}]
  const m=ok('programMargin',{reference:'PR',cost:3200000,remaining:4000000},{id:7},{lots})
  assert.equal(money(m,'Ventes'),5700000)
  assert.equal(money(m,'Coût des lots cédés'),3200000)
  assert.equal(money(m,'Marge brute'),2500000)
  assert.equal(money(m,'Stock restant au coût'),4000000)
  assert.equal(m['Lots non cédés'],'2')
})

const parcel={id:6,developmentId:20,usageType:'Commercialisable',number:'A12',price:600000,status:'Disponible'}
const project={id:20,ownerId:17,regime:'Urbain',planVersion:'2',visa:'Plan',reviewedBy:'Mgr'}
const dispute={plan:'2',ids:'6;7',from:'A',to:'B',occupation:'Sans objet'}
const partiallyPaid={payments:[{...pay,amount:15000}],reconciliations:[{...proof,amount:15000}]}
const promise={term,made:'2026-01-21',amount:40000,deadline:'2026-01-31',date}
const letter={date,reference:'LE-1',visa:'Oui',authorized:'Oui',result:'À préparer'}
const hearing={reference:'RG42',hearing:'2026-01-02',appeal:'Non',close:'Non'}

test('EX441 • l’incident conserve les deux références sur le même lot et interdit le doublon inversé',()=>{
  const details={date,first:'Vente-AB',second:'Vente-CD'}
  const m=ok('saleConflict',details,parcel,{})
  assert.equal(m['Lot concerné'],'A12')
  assert.equal(m['Dossiers concurrents'],'Vente-AB / Vente-CD')
  const state=stateOf(file('saleConflict',details,parcel.id))
  bad(/déjà référencé/,'saleConflict',{date,first:'vente-cd',second:'Vente-ab'},parcel,state)
  bad(/distincts/,'saleConflict',{...details,second:'vente-AB'},parcel,{})
})

test('EX442 • le périmètre exige le gel de chaque lot recensé et préserve les lots voisins',()=>{
  const lots=[parcel,{...parcel,id:7,number:'B3'},{...parcel,id:8,number:'B4'}]
  const mandates=[{ownerId:17,start,end:now,landRight:'Réservation et vente'}]
  const reasons=l=>logisLand.reasons(project,l,mandates,date)
  assert.deepEqual(reasons(lots[0]),[])
  const frozen=lots.map(l=>l.id===8?l:{...l,freeze:'Opposition'})
  bad(/Gel à poser/,'landDispute',dispute,project,{lots:[frozen[0],lots[1]]})
  ok('landDispute',dispute,project,{lots:frozen})
  assert.deepEqual(frozen.filter(l=>!reasons(l).length).map(l=>l.id),[8])
})

test('EX444 • une occupation non résolue impose une visite contradictoire non passée',()=>{
  const d={...dispute,ids:'6',occupation:'Non résolue'}
  const state={lots:[{...parcel,freeze:'Litige'}]}
  bad(/visite contradictoire/,'landDispute',d,project,state)
  bad(/visite contradictoire/,'landDispute',{...d,visit:date},project,state)
  const m=ok('landDispute',{...d,visit:'2026-04-01'},project,state)
  assert.match(m['Suivi occupation'],/Visite contradictoire · 2026-04-01/)
})

test('EX445 • la relance isole le solde contesté sans annuler la dette initiale',()=>{
  const d={term,scheduled:now,disputed:25000}
  const m=ok('friendlyReminder',d,lease,partiallyPaid)
  assert.equal(money(m,'Reste dû'),85000)
  assert.equal(money(m,'Montant à relancer'),60000)
  const all=ok('friendlyReminder',{...d,disputed:85000},lease,partiallyPaid)
  assert.equal(money(all,'Montant à relancer'),0)
  assert.match(all.Relance,/Suspendue/)
})

test('EX446 • les bornes à 30 et 60 jours répartissent chaque arriéré sans chevauchement',()=>{
  const age=date=>ok('disputedRent',{term,date,disputed:0},lease,{}).Ancienneté
  assert.equal(age('2026-01-31'),'1 à 30 jours')
  assert.equal(age('2026-02-01'),'31 à 60 jours')
  assert.equal(age('2026-03-02'),'31 à 60 jours')
  assert.equal(age('2026-03-03'),'61 à 90 jours')
})

test('EX447 • la dette soldée pendant le délai annule la relance après rapprochement',()=>{
  const d={term,scheduled:'2026-04-12'}
  assert.equal(ok('friendlyReminder',d,lease,{}).Relance,'Programmée')
  assert.equal(ok('friendlyReminder',d,lease,{payments:[pay]}).Relance,'Programmée')
  const settled=ok('friendlyReminder',d,lease,ledger)
  assert.match(settled.Relance,/Annulée/)
  assert.equal(money(settled,'Montant à relancer'),0)
})

test('EX448 • une promesse de règlement ne modifie jamais le principal à recouvrer',()=>{
  const m=ok('paymentPromise',{...promise,date:'2026-01-22'},lease,{})
  assert.equal(money(m,'Reste dû'),lease.rent)
  assert.equal(money(m,'Reliquat de la promesse'),promise.amount)
  assert.equal(m.Suivi,'En cours')
  bad(/dates/,'paymentPromise',{...promise,deadline:start},lease,{})
})

test('EX449 • un versement partiel laisse uniquement le reliquat promis à revoir',()=>{
  const m=ok('paymentPromise',promise,lease,partiallyPaid)
  assert.equal(money(m,'Reliquat de la promesse'),25000)
  assert.equal(m.Suivi,'Reliquat à revoir')
  const past=ok('paymentPromise',{...promise,made:'2026-01-24'},lease,partiallyPaid)
  assert.equal(money(past,'Reliquat de la promesse'),40000)
  assert.equal(money(past,'Reste dû'),85000)
})

test('EX450 • le visa du courrier et l’autorisation sont nécessaires indépendamment',()=>{
  for(const field of ['visa','authorized']){
    const d={...letter,[field]:'Non'}
    ok('letterDelivery',d,lease,{},'review')
    bad(/autorisation/,'letterDelivery',d,lease,{})
    bad(/autorisation/,'letterDelivery',{...d,result:'Reçu',proof:'AR'},lease,{},'review')
  }
  assert.equal(ok('letterDelivery',letter,lease,{}).Réception,'Non établie')
})

test('EX451 • un bordereau d’échec ne constitue jamais une preuve de réception',()=>{
  const d={...letter,result:'Échec',proof:'Suivi-42'}
  assert.equal(ok('letterDelivery',d,lease,{}).Réception,'Non établie')
  bad(/preuve/,'letterDelivery',{...letter,result:'Reçu'},lease,{})
  assert.equal(ok('letterDelivery',{...d,result:'Reçu'},lease,{}).Réception,'Justifiée')
})

test('EX453 • le renvoi présente les deux dates et refuse un report vers le passé',()=>{
  const m=ok('hearingReview',{...hearing,postponed:date},lease,{})
  assert.equal(m['Audience initiale'],hearing.hearing)
  assert.equal(m['Audience retenue'],date)
  bad(/renvoi/,'hearingReview',{...hearing,postponed:start},lease,{})
})

test('EX455 • la décision documentée ne suffit pas à clore tant que le recours est ouvert',()=>{
  const d={...hearing,close:'Oui',scope:'Accord homologué',appeal:'Oui'}
  bad(/recours/,'hearingReview',d,lease,{})
  ok('hearingReview',{...d,appeal:'Non'},lease,{})
  assert.equal(ok('hearingReview',{...d,close:'Non'},lease,{})['Recours ouvert'],'Oui')
})

test('EX456 • une clause exécutée tardivement reste signalée après son exécution',()=>{
  const d={reference:'PROTO',clause:'Versement initial',deadline:date}
  assert.equal(ok('settlementClause',d,lease,{}).État,'En retard')
  assert.equal(ok('settlementClause',{...d,done:date},lease,{}).État,'Exécutée')
  assert.equal(ok('settlementClause',{...d,done:'2026-03-01'},lease,{}).État,'Exécutée en retard')
})

const sourceImage='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
async function scannedProof(){
  await approve('PUT','scanner/config',{enabled:true,keepOriginalImage:true})
  const {scanId}=await approve('POST','scanner/extract',{category:'document',imageDataUrl:sourceImage})
  assert.ok(scanId)
  return scanId
}
async function instruction(targetScan,reference,action){
  const f=await prepare('POST','caseFiles',{caseType:'evidenceHold',linkedId:initial.leases[0].id,stage:'review',
    details:{targetScan,reference,action,proof:'Original '+targetScan},evidence:'Mandat contentieux'},201)
  const visa={stage:'approved',expectedRevision:f.revision}
  if(action==='Mainlevée')await prepare('PATCH','caseFiles/'+f.id,visa,403)
  return approve('PATCH','caseFiles/'+f.id,visa)
}

test('EX457 • une opposition visée préserve le scan contre une suppression réelle même après archivage',async()=>{
  const scanId=await scannedProof()
  const hold=await instruction(scanId,'OP1','Opposition')
  await approve('PATCH','caseFiles/'+hold.id,{expectedRevision:hold.revision,stage:'archived',closure:'Archive du visa'})
  const rejected=await approve('DELETE','scanner/scans/'+scanId,undefined,409)
  assert.match(rejected.error,/opposition/)
  assert.equal((await approve('GET','scanner/scans/'+scanId)).image,sourceImage)
  assert.doesNotThrow(()=>guardScanDelete(scanId+1,[hold],check,'document'))
})

test('EX458 • honoraires de conseil et frais sont isolés du principal du litige',()=>{
  const d={term,date,disputed:20000,legal:9000,other:1800}
  const m=ok('disputedRent',d,lease,partiallyPaid)
  assert.equal(money(m,'Honoraires de conseil'),9000)
  assert.equal(money(m,'Autres frais'),1800)
  assert.equal(money(m,'Frais de procédure hors principal'),10800)
  assert.equal(money(m,'Principal non contesté'),65000)
  assert.equal(money(m,'Reste dû'),85000)
})

test('EX459 • deux visas indépendants libèrent les oppositions séparément avant suppression',async()=>{
  const scanId=await scannedProof()
  await instruction(scanId,'Litige A','Opposition')
  await instruction(scanId,'Litige B','Opposition')
  const first=await instruction(scanId,'Litige A','Mainlevée')
  assert.equal(first.metrics.Pièce,'Gel maintenu')
  assert.equal(first.metrics['Oppositions restantes'],'1')
  await approve('DELETE','scanner/scans/'+scanId,undefined,409)
  const last=await instruction(scanId,'Litige B','Mainlevée')
  assert.equal(last.metrics['Oppositions restantes'],'0')
  await approve('DELETE','scanner/scans/'+scanId)
  await approve('GET','scanner/scans/'+scanId,undefined,404)
})

test('EX460 • la réouverture crée un nouveau dossier sans toucher à l’historique archivé',async()=>{
  const linkedId=initial.leases[0].id
  const f=await prepare('POST','caseFiles',{caseType:'hearingReview',linkedId,stage:'review',details:{...hearing,scope:'Accord',close:'Oui'},evidence:'Audience'},201)
  const done=await approve('PATCH','caseFiles/'+f.id,{stage:'approved',expectedRevision:f.revision})
  const closed=await approve('PATCH','caseFiles/'+f.id,{stage:'archived',closure:'Clôture du litige',expectedRevision:done.revision})
  const reopened=await prepare('POST','caseFiles',{caseType:'litigationReopen',linkedId,stage:'review',
    details:{original:f.id,reason:'Fait nouveau',reference:'RE-OUV'},evidence:'Pièce nouvelle'},201)
  assert.notEqual(reopened.id,closed.id)
  assert.equal(reopened.details.original,closed.id)
  assert.deepEqual((await prepare('GET','caseFiles/'+closed.id)).history,closed.history)
  assert.equal(reopened.metrics['Étapes conservées'],String(closed.history.length))
})
