import test from 'node:test'
import assert from 'node:assert/strict'
await import('./public/land-rules.js')
await import('./public/cases-core.js')
await import('./public/cases-sales.js')
const {caseTools,logisOptionLock}=globalThis
const today='2026-04-01'
const project={id:7,ownerId:9,regime:'Urbain',planVersion:'A',reviewedBy:'Direction',visa:'OK'}
const lots=[1,2,3].map(id=>({id,number:'L'+id,blockCode:'B'+(4-id),developmentId:7,usageType:'Commercialisable',status:'Disponible',price:100000}))
const contacts=[{id:11},{id:12}]
const state={lots,contacts,developments:[project],mandates:[{ownerId:9,landRight:'Réservation et vente',start:'2026-01-01',end:'2026-12-31'}]}
const file=(caseType,details,linkedId=1,stage='approved')=>({caseType,details,linkedId,stage,id:733})
const policy=file('optionPolicy',{threshold:20,limit:2,duration:5},7)
function review(type,data,files=[],record=lots[0],stage='approved'){
  return caseTools.review(caseTools.find(type),data,{today,stage,id:999,state:{...state,caseFiles:files},record})
}
function valid(...args){
  const {errors,metrics}=review(...args)
  assert.deepEqual(errors,[])
  return metrics
}
function invalid(pattern,...args){
  assert.match(review(...args).errors.join(' '),pattern)
}
const amount=v=>Number(v.replace(/[^0-9-]/g,''))
const option={reference:'G1',buyer:11,others:'2',kind:'Option',expires:'2026-04-06',received:0}
test('EX301, EX302, EX304, EX305, EX312, EX314 · options exclusives, seuil et signature',()=>{
  const evaluate=(d={},files=[])=>review('salesOption',{...option,...d},[policy,...files])
  assert.deepEqual(evaluate().errors,[])
  assert.match(evaluate({expires:'2026-04-07'}).errors.join(),/délai/)
  assert.match(evaluate({others:'2,3'}).errors.join(),/Plafond/)
  assert.match(evaluate({others:'99'}).errors.join(),/introuvable/)
  assert.match(evaluate({buyer:12,reference:'G2'},[file('salesOption',option)]).errors.join(),/retenu/)
  invalid(/gelé/,'salesOption',option,[policy],{...lots[0],freeze:'Litige'})
  const booking={kind:'Réservation',received:40000,payment:'P1'}
  assert.match(evaluate(booking).errors.join(),/signature/)
  assert.deepEqual(evaluate({...booking,signature:'S1'}).errors,[])
  assert.match(evaluate({...booking,signature:'S1',received:39999}).errors.join(),/Seuil/)
})
test('EX308, EX309 · les fonds protègent le verrou échu jusqu’à la revue et l’archivage',()=>{
  const held=file('salesOption',option)
  const other={...lots[1],clientId:12}
  assert.equal(logisOptionLock(other,[held],option.expires).length,1)
  assert.deepEqual(logisOptionLock(other,[held],'2026-04-07'),[])
  const protectedLot=file('salesOption',{...option,received:100})
  assert.match(logisOptionLock({...other,clientId:11},[protectedLot],'2026-04-07').join(),/financier/)
  assert.deepEqual(logisOptionLock(other,[{...protectedLot,stage:'archived'}],today),[])
})
test('EX283, EX289, EX290, EX291, EX293, EX295, EX297 · prospection et tournée',()=>{
  const lead={reference:'P',channel:'WhatsApp',campaign:'A',opened:today,target:'2026-04-30',messages:2,result:'Convertie'}
  assert.equal(valid('salesOpportunity',lead,[],contacts[0])['Délai d’achat'],'Moins de 30 jours')
  const ad={channel:'Presse',published:99000,connector:'Non'}
  assert.match(valid('salesListing',ad).Action,/Corriger/)
  assert.match(valid('salesListing',ad,[],{...lots[0],status:'Vendu'}).Action,/manuellement/)
  const tour={reference:'V',others:'2',meeting:'Marché',vehicle:'AB-12',start:'08:00',end:'09:00',date:today,status:'Absence',barrier:'Accès difficile'}
  const m=valid('salesTour',tour)
  assert.match(m.Circuit,/L2.*L1/)
  assert.equal(m['Visites réalisées'],0)
  const files=[file('salesTour',{...tour,status:'Effectuée'})]
  invalid(/véhicule/,'salesTour',{...tour,reference:'V2',vehicle:'ab12'},files)
  valid('salesTour',{...tour,reference:'V2',previous:'V',start:'09:00',end:'10:00'},files)
})
const offer={reference:'O',buyer:11,written:'D',date:today,until:today,price:100000,fees:5000,delay:2,decision:'Acceptée',signature:'S'}
test('EX321–325 · offre datée, contre-offre liée et acceptation exclusive',()=>{
  assert.equal(amount(valid('salesOffer',offer)['Net vendeur']),95000)
  invalid(/validité/,'salesOffer',{...offer,until:'2026-03-31'})
  invalid(/consentement/,'salesOffer',{...offer,signature:''})
  invalid(/précédente/,'salesOffer',{...offer,previous:'N'})
  invalid(/déjà été acceptée/,'salesOffer',{...offer,reference:'O2',buyer:12},[file('salesOffer',offer)])
  assert.equal(valid('salesOffer',{...offer,decision:'Verbale'}).Consentement,'Non signé')
})
test('EX327–331, EX335–337, EX340 · transmission partielle, procuration et clôture',()=>{
  const delivery={reference:'B1',office:'Office',contact:'Maître X',date:today,sent:'Acte,Plan',received:'Plan',ack:today}
  assert.equal(valid('notaryDelivery',delivery)['À obtenir'],'ACTE')
  const condition={promise:'P',condition:'Prêt',due:today,owner:'Banque',result:'Levée'}
  invalid(/Justification/,'saleCondition',condition)
  invalid(/revue/,'saleCondition',{...condition,result:'Défaillante'})
  const deed={promise:'P',date:'2026-02-01',buyer:11,promisedBuyer:11,signature:today,act:'A',pending:0,close:'Oui'}
  invalid(/Mutation/,'deedClosing',deed)
  invalid(/expirée/,'deedClosing',{...deed,authority:'2026-03-31'})
  invalid(/attente/,'deedClosing',{...deed,transfer:'M'},[file('saleCondition',{...condition,result:'En attente'})])
  valid('deedClosing',{...deed,transfer:'M'})
})
test('EX332–334, EX339 · un franc d’écart empêche le visa du décompte',()=>{
  const balance={price:100000,estimate:2000,invoice:1000,fees:10000,advance:5000,thirdParty:17000,statement:84001}
  invalid(/Écart/,'notaryBalance',balance)
  assert.equal(amount(valid('notaryBalance',{...balance,statement:84000})['Solde vendeur']),84000)
})
const plan={reference:'P1',price:100000,deposit:0,fees:123,count:3,period:'Mensuel',first:'2026-01-31',monthEnd:'Oui',paid:60000}
test('EX341–348, EX350–353, EX357, EX360 · reliquat, calendrier, retard FIFO et simulation',()=>{
  const m=valid('salePlan',{...plan,early:10000,freezeUntil:today})
  assert.equal(amount(m['Principal restant']),40000)
  assert.equal(amount(m['Solde simulé']),30000)
  assert.equal(m.Appels,'Suspendus')
  assert.equal(m['Retard en jours'],32)
  assert.match(m.Échéancier.replace(/\s/g,''),/2026-01-31·33333FCFA.*2026-02-28·33333FCFA.*2026-03-31·33334FCFA/)
  assert.equal(amount(valid('salePlan',{...plan,price:10000000,deposit:2000000})['Capital après acompte']),8000000)
  assert.match(valid('salePlan',{...plan,period:'Trimestriel',count:4}).Échéancier,/2026-10-31/)
  assert.match(valid('salePlan',{...plan,period:'Saisonnier',harvests:'2026-01-31,2026-04-09,2026-10-30'}).Échéancier,/2026-04-09/)
  invalid(/récolte/,'salePlan',{...plan,period:'Saisonnier',harvests:'2026-01-31,2026-02-30,2026-10-30'})
  assert.match(valid('salePlan',{...plan,extra:10000}).Échéancier.replace(/\s/g,''),/40000FCFA/)
  const over=valid('salePlan',{...plan,paid:100001})
  assert.equal(amount(over['Crédit acquéreur']),1)
  assert.equal(over['Retard en jours'],0)
  assert.match(over.Appels,/sans mutation/)
})
test('EX349, EX350, EX359 · ventilation par lot et crédit non affecté',()=>{
  const d={buyer:11,reference:'V',payment:'R1',received:100,amount:60,split:'2:30'}
  const assigned=lots.map(l=>({...l,clientId:11}))
  const evaluate=data=>caseTools.review(caseTools.find('saleAllocation'),data,{today,stage:'approved',id:2,state:{...state,lots:assigned},record:assigned[0]})
  assert.equal(amount(evaluate(d).metrics['Crédit non affecté']),10)
  assert.match(evaluate({...d,amount:71}).errors.join(),/dépassent/)
  assert.match(evaluate({...d,split:'1:30'}).errors.join(),/double/)
})
test('EX317, EX318 · l’instruction de l’annulation conserve les verrous et ne vaut pas remboursement',()=>{
  const records=[file('salesOption',{...option,received:8000,payment:'P'})]
  for(const initiator of ['Agence','Client']){
    const m=valid('salesCancellation',{option:'G1',date:today,initiator,reason:'Changement de projet'},records)
    assert.equal(amount(m['Montant reçu']),8000)
    assert.match(m.Remboursement,/distincte/)
    assert.equal(logisOptionLock({...lots[1],clientId:12},records,today).length,1)
  }
})
test('EX338 et EX355 · remise liée à l’acte et comparaison des plans avant signature',()=>{
  const d={reference:'PV',buyer:11,date:today,act:'A',keys:1,markers:4}
  const deed=file('deedClosing',{buyer:11,signature:today,act:'A'})
  invalid(/Acte signé/,'saleHandover',d)
  assert.equal(valid('saleHandover',d,[deed])['Bornes remises'],4)
  const m=valid('salePlan',{...plan,reference:'P2',fees:124,count:4,compare:'P1'},[file('salePlan',plan)])
  assert.equal(m['Variation du nombre de termes'],1)
  assert.equal(amount(m['Variation du coût total']),1)
})

test('Signalement de double vente • protection du lot jusqu’à clôture',()=>{
  for(const stage of ['draft','review','approved','archived']){
    const record={caseType:'saleConflict',stage,linkedId:1}
    assert.equal(logisOptionLock({id:1},[record],today).length,['review','approved'].includes(stage)?1:0)
    assert.equal(logisOptionLock({id:2},[record],today).length,0)
  }
})
test('EX057, EX320 · quarantaine, désaccord entre titulaires et contrôle avant toute nouvelle option',()=>{
  const lot={...lots[0],status:'Réservé',clientId:11}
  invalid(/incohérent/,'optionReconciliation',{finding:'Concordance',reason:'A'},[],lot)
  for(const type of ['ownerDispute','optionReconciliation']) {
    const issue=file(type,{finding:'Incohérence'},1,'review')
    assert.equal(logisOptionLock(lot,[issue],today).length,1)
    assert.deepEqual(logisOptionLock(lot,[{...issue,stage:'archived'}],today),[])
    invalid(/Désaccord|quarantaine/,'salesOption',option,[issue,policy])
    invalid(/Désaccord|quarantaine/,'salesOffer',offer,[issue])
  }
})
test('EX306, EX307 · premier inscrit à rang égal et une seule relance par date même après archivage',()=>{
  const q=file('optionQueue',{buyer:12,rank:1})
  q.history=[{stamp:'2026-03-31T18:10:01Z'}]
  assert.equal(valid('optionQueue',{buyer:11,rank:1},[q])['Position au visa'],2)
  const first=file('salesOption',option)
  const reminder={source:first.id,date:today,channel:'Appel'}
  valid('optionNotice',reminder,[first])
  invalid(/déjà enregistrée/,'optionNotice',reminder,[first,{...file('optionNotice',reminder),stage:'archived',history:[{stage:'approved'}]}])
})
test('EX310–311 · ancien terme conservé, prolongation sur tous les lots et tarif au visa',()=>{
  const held=file('salesOption',option)
  const d={source:held.id,previous:option.expires,until:'2026-04-09',reason:'Accord écrit'}
  const source=[held,policy]
  assert.equal(valid('optionExtension',d,source)['Échéance précédente'],option.expires)
  invalid(/date antérieure/,'optionExtension',{...d,previous:today},source)
  assert.equal(logisOptionLock(lots[1],[...source,file('optionExtension',d)],d.until).length,1)
  assert.equal(held.details.expires,option.expires)
  const snapshot=valid('salesOption',option,[policy])
  assert.match(snapshot['Conditions figées au visa'],/L1.*L2/)
  assert.equal(amount(snapshot['Prix cumulé']),200000)
})
test('EX315, EX316, EX319 · substitution et conversion sans libération du verrou initial',()=>{
  const held=file('salesOption',{...option,payer:12})
  const d={source:held.id,operation:'Substitution',target:3,agreement:'Écrit'}
  invalid(/verrouillé/,'optionChange',d,[held])
  valid('optionChange',d,[held,file('salesOption',{...option,others:''},3)])
  const change={...d,operation:'Bénéficiaire',newBuyer:12}
  assert.equal(valid('optionChange',change,[held])['Payeur d’origine'],12)
  valid('optionChange',{...d,operation:'Passage en vente'},[held,file('salesOffer',offer)])
  assert.equal(logisOptionLock(lots[0],[held],today).length,1)
})
test('EX354, EX356, EX358 · préserver les termes payés et plafonner les remises cumulées',()=>{
  const initial=file('salePlan',{...plan,first:'2026-05-31',paid:33333})
  const target={...file('salePlan',{...initial.details,period:'Trimestriel'}),id:777}
  const amendment={reference:'A1',initial:initial.id,target:target.id,signature:'S1'}
  const result=valid('planAmendment',amendment,[initial,target])
  assert.equal(result['Termes conservés'],1)
  assert.equal(result['Anciens termes futurs écartés du scénario'],2)
  invalid(/intangibles/,'planAmendment',amendment,[initial,{...target,details:{...target.details,first:'2026-06-01'}}])
  const discount={reference:'R',plan:initial.id,amount:60000,reason:'Accord'}
  assert.equal(amount(valid('saleDiscount',discount,[initial])['Solde théorique']),6667)
  invalid(/supérieure/,'saleDiscount',{...discount,reference:'R2'},[initial,file('saleDiscount',discount)])
  invalid(/remplacé/,'saleDiscount',discount,[initial,file('planAmendment',amendment)])
})
test('EX494 · vitesse distincte des annulations, actes dupliqués décomptés une seule fois',()=>{
  const sold={...lots[0],status:'Vendu',clientId:11}
  const deed=file('deedClosing',{buyer:11,act:'A1',signature:today})
  const caseFiles=[deed,deed,file('salesCancellation',{date:today},2)]
  const {metrics}=caseTools.review(caseTools.find('salesVelocity'),{start:'2026-03-03',end:today},
    {record:project,state:{lots:[sold,lots[1]],caseFiles},today,id:888,stage:'review'})
  assert.equal(metrics['Ventes confirmées avec acte'],1)
  assert.equal(metrics['Demandes d’annulation visées'],1)
  assert.equal(metrics['Lots vendus pour 30 jours'],'1,00')
})
test('Les contrôles sans option, contrat ou plan visé rendent une erreur exploitable',()=>{
  invalid(/introuvable/,'optionNotice',{source:55,date:today,channel:'Appel'})
  invalid(/introuvable/,'optionExtension',{source:55,previous:today,until:'2026-04-02',reason:'Test'})
  invalid(/introuvable/,'optionChange',{source:55,operation:'Substitution',agreement:'Test'})
  assert.deepEqual(review('saleDiscount',{reference:'S',plan:55,amount:5,reason:'Test'}).metrics,{})
})

await import('./public/prospect-tools.js')
const {prospectTools,prospectSales}=globalThis
test('EX282, EX284 · rattachement et réponse hors week-end et fermeture',()=>{
  const source=file('salesOpportunity',{reference:'OP',opened:'2026-03-27',messages:1,result:'En cours'},11)
  const msg={reference:'M',opportunity:'op',channel:'Site',received:today,summary:'Terrain'}
  assert.equal(valid('salesMessage',msg,[source],contacts[0])['Total des demandes'],2)
  invalid(/introuvable/,'salesMessage',msg,[source],contacts[1])
  const reply={opportunity:'OP',arrival:'16:30',time:'09:30',answered:'2026-03-31',start:'09:00',end:'17:00',week:'1,2,3,4,5',holidays:'2026-03-30'}
  assert.equal(valid('salesResponse',reply,[source],contacts[0])['Délai ouvré'],'1 h 00 min')
  invalid(/Calendrier/,'salesResponse',{...reply,week:'9'},[source],contacts[0])
})
test('EX285, EX286 · expiration, retrait et annonce sans données personnelles',()=>{
  const details={reference:'S',lots:'1,2',expires:today}
  valid('salesSelection',details,[],contacts[0])
  const s={...state,caseFiles:[file('salesSelection',details,11)],lots:lots.map(l=>({...l,area:300,number:'0777777777',note:'secret'}))}
  assert.equal(prospectTools.selection(733,s,today).length,2)
  assert.doesNotMatch(prospectTools.selection(733,s,today).join(),/0777777777|secret/)
  assert.deepEqual(prospectTools.selection(733,s,'2026-04-02'),[])
  s.lots[0].held=true
  assert.equal(prospectTools.selection(733,s,today).length,1)
})
test('EX294, EX296 · bon groupé et photo contestée',()=>{
  const tour=file('salesTour',{reference:'V',others:'2,3',status:'Effectuée'})
  assert.equal(prospectTools.visitLines(tour,state).length,3)
  const d={tour:'V',observation:'Accès',photo:'Contestée',proof:'INTERNE'}
  assert.equal(valid('salesObservation',d,[tour],lots[1])['Diffusion de photo'],'Interdite')
  tour.details.status='Absence'
  assert.deepEqual(prospectTools.visitLines(tour,state),[])
  invalid(/introuvable/,'salesObservation',d,[tour])
})
test('EX299 · recherche, budget, canal, refus et baisse confirmée',()=>{
  const lot={...lots[0],area:300}
  const search=file('buyerSearch',{cities:'Abidjan',minimum:290,budget:100000,paused:'Non'},11)
  const consent=file('clientCommunication',{channel:'Téléphone',effective:today,commercial:'Oui'},11)
  const s={contacts:[{id:11,phone:'1234'}],developments:[{...project,city:'Abidjan'}],caseFiles:[search,consent]}
  const ids=()=>prospectSales.candidates(lot,s,today,'Téléphone')
  assert.deepEqual(ids(),[11])
  assert.deepEqual(prospectSales.candidates(lot,s,today,'Courriel'),[])
  search.details.minimum=301
  assert.deepEqual(ids(),[])
  search.details.minimum=290
  consent.details.commercial='Non'
  assert.deepEqual(ids(),[])
  valid('salesPriceDrop',{listing:733,channel:'Téléphone'},[file('salesListing',{published:120000})])
  invalid(/supérieur/,'salesPriceDrop',{listing:733,channel:'Téléphone'},[file('salesListing',{published:80000})])
})

test('EX287, EX288 · le filigrane utilise une surface vierge, les métadonnées ne sont jamais recopiées',async t=>{
  const original=Object.freeze({type:'image/jpeg',size:4500,metadata:{gps:'privé'}})
  const bitmap={width:4000,height:2000,close(){this.closed=true}}
  const operations=[]
  const canvas={getContext:()=>({
    drawImage:(...args)=>operations.push(args),fillRect:()=>{},fillText:text=>operations.push(text)
  })}
  t.after(()=>{delete globalThis.createImageBitmap;delete globalThis.document})
  globalThis.createImageBitmap=async image=>{assert.equal(image,original);return bitmap}
  globalThis.document={createElement:type=>{assert.equal(type,'canvas');return canvas}}
  await assert.rejects(prospectTools.watermark(original,''),/filigrane/)
  await assert.rejects(prospectTools.watermark({type:'image/svg+xml'},'Agence'),/JPEG/)
  const result=await prospectTools.watermark(original,'Agence')
  assert.deepEqual(operations,[[bitmap,0,0,2048,1024],'Agence'])
  assert.ok(bitmap.closed)
  assert.equal(result.metadata,undefined)
  assert.equal(original.metadata.gps,'privé')
})

test('EX283, EX290, EX291 · horizon strict à 30 jours et retrait dès verrouillage',()=>{
  const near=(target,result='En cours')=>prospectTools.nearTerm({details:{target,result}},today)
  assert.equal(near('2026-04-30'),true)
  assert.equal(near('2026-05-01'),false)
  assert.equal(near('2026-03-31'),false)
  assert.equal(near(today,'Convertie'),false)
  const held=[file('salesOption',option)]
  const listing={channel:'Presse',published:100000,connector:'Non'}
  assert.match(valid('salesListing',listing,held).Action,/Retirer/)
  invalid(/indisponible/,'salesTour',{reference:'V',meeting:'Place',vehicle:'AB',date:today,start:'08:00',end:'09:00',status:'Prévue',barrier:'Aucun'},held)
})
test('EX309, EX312, EX315 · le même règlement ne garantit pas deux options, substitution sous quarantaine',()=>{
  const previous={...file('salesOption',{...option,payment:'P 92',received:20}),stage:'archived',approvedBy:'Visa'}
  invalid(/déjà affecté/,'salesOption',{...option,payment:'ｐ   92',received:10},[policy,previous])
  const held=file('salesOption',option)
  const target={...file('salesOption',{...option,others:''},3),id:444}
  const change={source:held.id,operation:'Substitution',agreement:'A',target:3}
  invalid(/quarantaine/,'optionChange',change,[held,target,file('optionReconciliation',{finding:'Incohérence'},3,'review')])
  invalid(/financier/,'optionChange',change,[held,{...target,details:{...target.details,received:10,expires:'2026-03-31'}}])
})
test('EX324, EX325, EX328, EX336, EX340 · mandat, engagement, acte et accusé incomplet',()=>{
  const ctx={record:lots[0],state:{...state,mandates:[]},stage:'approved',today}
  assert.match(caseTools.review(caseTools.find('salesOffer'),offer,ctx).errors.join(),/Mandat/)
  const deed={promise:'P',date:today,promisedBuyer:11,buyer:11,signature:today,act:'A',transfer:'M',pending:0,close:'Oui'}
  invalid(/autre acquéreur/,'deedClosing',deed,[file('salesOffer',{...offer,buyer:12})])
  invalid(/incompatibles/,'deedClosing',deed,[file('deedClosing',{...deed,act:'B',close:'Non'})])
  const delivery={reference:'B',office:'Notaire',contact:'Vérifié',date:today,sent:'Plan, Acte',received:'Plan',ack:today}
  invalid(/double/,'notaryDelivery',{...delivery,received:'Plan, PLAN'})
  invalid(/ACTE/,'deedClosing',deed,[file('notaryDelivery',delivery)])
  valid('deedClosing',deed,[file('notaryDelivery',{...delivery,received:'acte,plan'})])
})
test('EX349–350, EX359 · relevé détaillé par lot, identité isolée et déduplication des reçus archivés',()=>{
  const receipt={reference:'V1',buyer:11,payment:'R1',received:100,amount:60,split:'2 : 30'}
  const archived={...file('saleAllocation',receipt),stage:'archived',approvedBy:'Visa'}
  const others=file('saleAllocation',{...receipt,buyer:12,payment:'secret'})
  const snapshot={...state,caseFiles:[archived,others]}
  const statement=prospectSales.buyerStatement(11,snapshot)
  assert.deepEqual(statement.lines.map(r=>[r.lotId,r.value]),[[1,60],[2,30],[null,10]])
  assert.equal(statement.credit+statement.allocated,statement.received)
  assert.doesNotMatch(prospectTools.statementLines(11,snapshot).join(),/secret/)
  invalid(/déjà ventilé/,'saleAllocation',{...receipt,payment:'ｒ1'},[archived])
})
test('EX354–358, EX360 · l’avenant signé conserve les remises et ne réactive aucun ancien calendrier',()=>{
  const initial=file('salePlan',plan)
  const target={...file('salePlan',{...plan,reference:'P2',compare:'P1'}),id:777}
  const discount=file('saleDiscount',{plan:initial.id,amount:10000})
  const amendment={...file('planAmendment',{initial:initial.id,target:target.id}),stage:'archived',approvedBy:'Visa'}
  const files=[initial,target,discount]
  const status=c=>prospectSales.planStatus(c,{caseFiles:files},today)
  assert.equal(status(target),null)
  assert.equal(status(initial).outstanding,30000)
  files.push(amendment)
  assert.equal(status(initial),null)
  assert.equal(status(target).outstanding,30000)
  assert.equal(status(target).next,'2026-03-31')
  assert.equal(status(target).delay,1)
  const request={reference:'R2',plan:target.id,amount:30001,reason:'Solde'}
  invalid(/supérieure/,'saleDiscount',request,files)
  files.push(file('saleDiscount',{...request,amount:30000}))
  assert.equal(status(target).outstanding,0)
  assert.equal(status(target).next,null)
  assert.equal(status(target).due,0)
  assert.equal(lots[0].status,'Disponible')
})
test('EX342–346 · conservation exacte des montants, année bissextile et limite de calendrier',()=>{
  for(const count of [1,2,3,12,360]){
    const row=file('salePlan',{...plan,first:'2028-01-31',count,monthEnd:'Non',paid:1})
    const result=prospectSales.planStatus(row,{caseFiles:[row]},today)
    assert.equal(result.payments.reduce((s,t)=>s+t.amount,0),plan.price)
    assert.equal(result.outstanding,plan.price-1)
    if(count>=2)assert.equal(result.payments[1].date,'2028-02-29')
    if(count>=3)assert.equal(result.payments[2].date,'2028-03-31')
  }
  invalid(/hors plage/,'salePlan',{...plan,first:'9999-12-31'})
})
test('EX303 · seule la date du contexte serveur détermine la validité',()=>{
  const ctx={stage:'approved',record:lots[0],state:{...state,caseFiles:[policy]}}
  const result=today=>caseTools.review(caseTools.find('salesOption'),{...option,today:'2026-01-01',createdAt:'2000-01-01'}, {...ctx,today})
  assert.equal(result(option.expires).metrics['Jours restants'],0)
  assert.match(result('2026-04-07').errors.join(),/dépassée/)
})
test('EX313 · la demande de règlement ne vaut pas reçu et cesse après annulation ou échéance',()=>{
  const held={...file('salesOption',option),metrics:valid('salesOption',option,[policy])}
  const snapshot={caseFiles:[held]}
  const text=prospectTools.paymentRequest(held,snapshot,today)
  assert.match(text.replace(/\s/g,''),/40000FCFA/)
  assert.match(text,/ne vaut pas reçu/)
  assert.equal(prospectTools.paymentRequest(held,snapshot,'2026-04-07'),'')
  snapshot.caseFiles.push(file('salesCancellation',{option:'g1'}))
  assert.equal(prospectTools.paymentRequest(held,snapshot,today),'')
  assert.equal(held.details.received,0)
})
test('EX326 · l’office et le contact vérifié restent au bordereau',()=>{
  const d={reference:'B1',office:'Étude 5',contact:'Clerc A',date:today,sent:'Acte'}
  assert.equal(valid('notaryDelivery',d).Office,'Étude 5 · Clerc A')
  invalid(/Contact vérifié/,'notaryDelivery',{...d,contact:'   '})
})

test('EX281, EX282, EX283, EX300 · l’issue conserve la campagne initiale malgré plusieurs messages et visas',()=>{
  const lead={reference:'CM',channel:'WhatsApp',campaign:'Riviera',opened:today,target:today,messages:1,result:'En cours'}
  const source=file('salesOpportunity',lead,11)
  assert.equal(valid('salesOpportunity',lead,[],contacts[0]).Origine,'WhatsApp · Riviera')
  const msg={reference:'M2',opportunity:'CM',received:today,channel:'Site',summary:'Demande'}
  const history=[source,file('salesMessage',msg,11)]
  const decision={source:source.id,result:'Convertie',date:today,proof:'Acte'}
  assert.equal(valid('salesOutcome',decision,history,contacts[0]).Origine,'WhatsApp · Riviera')
  invalid(/introuvable/,'salesOutcome',decision,history,contacts[1])
  history.push(file('salesOutcome',decision,11))
  assert.equal(prospectTools.nearTerm(source,today,history),false)
  assert.deepEqual(prospectSales.campaignReport(history),[{channel:'WhatsApp',campaign:'Riviera',won:1,count:1,percent:100}])
  invalid(/introuvable/,'salesOutcome',decision,history,contacts[0])
  invalid(/introuvable/,'salesMessage',{...msg,reference:'M3'},history,contacts[0])
  history.push(file('salesOpportunity',{...lead,reference:'CM2',campaign:'RIVIERA'},12))
  assert.equal(prospectSales.campaignReport(history)[0].percent,50)
})
test('EX284 · horaires ouvrés aux bornes et conservation de la première réponse archivée',()=>{
  const source=file('salesOpportunity',{reference:'OP',opened:today},11)
  const reply={opportunity:'OP',arrival:'07:00',answered:today,time:'19:00',start:'08:30',end:'17:00',week:'3'}
  assert.equal(valid('salesResponse',reply,[source],contacts[0])['Délai ouvré'],'8 h 30 min')
  assert.equal(valid('salesResponse',{...reply,holidays:today},[source],contacts[0])['Délai ouvré'],'0 h 00 min')
  invalid(/déjà enregistrée/,'salesResponse',reply,[source,{...file('salesResponse',reply,11,'archived'),approvedBy:'Responsable'}],contacts[0])
})
test('EX289, EX290, EX292, EX294, EX298 · repère, retrait, corrections par canal et freins regroupés',()=>{
  const tour={reference:'V1',vehicle:'A1',meeting:'Après la gare',date:today,start:'10:00',end:'11:00',status:'Absence',barrier:'Accès difficile'}
  assert.equal(valid('salesTour',tour)['Rendez-vous'],tour.meeting)
  const caseFiles=[file('salesTour',tour),file('salesTour',{...tour,reference:'V2',status:'Effectuée'}),file('salesListing',{channel:'Presse',published:80000,connector:'Non'})]
  const review=prospectTools.crmReview({...state,caseFiles},today)
  assert.deepEqual(review.barriers,[['Accès difficile',2]])
  assert.match(review.ads[0].action,/Corriger/)
  caseFiles.push(file('salesOption',option))
  assert.match(prospectTools.crmReview({...state,caseFiles},today).ads[0].action,/Retrait manuel/)
  assert.deepEqual(prospectTools.visitLines(file('salesTour',{...tour,status:'Effectuée',others:'2,99'}),state),[])
})
test('EX299 · aucun rappel aux contacts anonymisés, suspendus ou sans coordonnées',()=>{
  const lot={...lots[0],area:200}
  const files=[file('buyerSearch',{cities:'Ville',minimum:150,budget:100000,paused:'Non'},11),file('clientCommunication',{channel:'Téléphone',effective:today,commercial:'Oui'},11)]
  const candidates=p=>prospectSales.candidates(lot,{contacts:[{id:11,phone:'0123456789',...p}],caseFiles:files,developments:[{...project,city:'Ville'}]},today,'Téléphone')
  assert.deepEqual(candidates({}),[11])
  assert.deepEqual(candidates({anonymizedAt:today}),[])
  assert.deepEqual(candidates({phone:'  '}),[])
  files.push(file('buyerSearch',{paused:'Oui'},11,'review'))
  assert.deepEqual(candidates({}),[])
})
