// Recette sur base de démonstration isolée par exigence.
// Les dépendances sont soumises par les mêmes routes et visas que le dossier final.
import assert from 'node:assert/strict'
const addDays=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10)

export async function prepare(ctx,e){
  const {state,post,approve,today}=ctx
  const {caseType:type,id}=e
  const day=n=>addDays(today,n)
  const ref=s=>s+'-'+id
  const file=(linkedId,details)=>({linkedId,details,evidence:ref('Recette agence'),
    verify:(row,after)=>verifySale(ctx,e,row,after)})
  const [buyer,second,payer]=state.contacts.filter(p=>p.role==='Prospect').map(p=>p.id)
  if(!buyer||!second)throw Error('Deux prospects de démonstration sont nécessaires.')

  if(['salesOpportunity','salesMessage','salesResponse','salesOutcome'].includes(type)){
    const lead={reference:ref('AFF'),channel:id==='EX300'?'Apporteur':'WhatsApp',campaign:'Lagune',opened:today,target:day(15),messages:1,result:'En cours'}
    if(type==='salesOpportunity')return file(buyer,lead)
    const source=await approve('salesOpportunity',buyer,lead)
    const message={opportunity:lead.reference,channel:'Site',received:today,summary:'Disponibilités à Grand-Bassam',reference:ref('MSG')}
    if(type==='salesOutcome')return file(buyer,{source:source.id,result:'Convertie',date:today,proof:ref('ACTE')})
    if(type==='salesResponse')return file(buyer,{opportunity:lead.reference,arrival:'07:30',answered:today,time:'09:15',
      start:'08:00',end:'17:00',week:'1,2,3,4,5,6,7'})
    if(id==='EX282')await approve('salesMessage',buyer,{...message,channel:'Appel',reference:ref('PREMIER')})
    return file(buyer,message)
  }

  if(e.module===15){
    const [a,b]=state.lots.filter(l=>l.status==='Disponible'&&!l.freeze&&!l.held&&l.price>0)
    const listing={channel:'Journal local',published:a.price+500000,connector:'Non'}
    if(type==='salesSelection')return file(buyer,{reference:ref('SEL'),lots:[a.id,b.id].join(','),expires:day(5)})
    if(type==='salesListing')return file(id==='EX290'?state.lots.find(l=>l.status==='Vendu').id:a.id,listing)
    if(type==='salesPriceDrop'){
      const ad=await approve('salesListing',a.id,listing)
      await approve('buyerSearch',buyer,{purpose:'Résidence',cities:state.developments.find(p=>p.id===a.developmentId).city,
        minimum:a.area,budget:a.price,paused:'Non'})
      await approve('clientCommunication',buyer,{channel:'Courriel',commercial:'Oui',notices:'Non',source:ref('ACCORD'),effective:today})
      return file(a.id,{listing:ad.id,channel:'Courriel'})
    }
    const tour={reference:ref('VIS'),others:String(b.id),meeting:'Devant le portail du programme',vehicle:'DEMO-123',
      date:today,start:'08:30',end:'09:30',status:'Effectuée',barrier:'Aucun'}
    if(['EX296','EX297','EX298'].includes(id))await approve('salesTour',a.id,{...tour,date:day(-1),barrier:'Accès difficile'})
    if(type==='salesObservation')return file(a.id,{tour:tour.reference,observation:'Voie secondaire à dégager',photo:'Contestée',proof:ref('INT')})
    if(type==='salesTour'){
      if(id==='EX297')return file(a.id,{...tour,reference:ref('RETOUR'),previous:tour.reference})
      if(id==='EX298')return file(a.id,{...tour,reference:ref('SUIVI'),barrier:'Accès difficile'})
      if(['EX292','EX293'].includes(id))return file(a.id,{...tour,status:'Prévue',date:day(2)})
      return file(a.id,{...tour,status:id==='EX295'?'Absence':'Effectuée'})
    }
  }

  const price=12000000
  if(e.module===18&&type!=='saleAllocation'){
    const sold=state.lots.find(l=>l.status==='Vendu'&&l.clientId)
    const plan={reference:ref('PLAN'),price,deposit:2000000,fees:150000,count:5,period:'Mensuel',first:day(15),monthEnd:'Non',paid:0}
    if(type==='saleDiscount'){
      const initial=await approve('salePlan',sold.id,plan)
      return file(sold.id,{reference:ref('REM'),plan:initial.id,amount:50000,reason:'Rabais négocié sur le reliquat'})
    }
    if(type==='planAmendment'||id==='EX355'){
      const initial=await approve('salePlan',sold.id,{...plan,paid:2000000})
      const revised={...plan,reference:ref('RÉVISÉ'),compare:plan.reference,paid:2000000,period:'Trimestriel'}
      if(id==='EX355')return file(sold.id,{...revised,count:6,fees:180000})
      const target=await approve('salePlan',sold.id,revised)
      return file(sold.id,{reference:ref('AVENANT'),initial:initial.id,target:target.id,signature:ref('SIGNÉ')})
    }
    const schedules={
      EX343:{period:'Trimestriel'},
      EX344:{period:'Saisonnier',count:3,harvests:[15,170,360].map(day).join(',')},
      EX345:{extra:1000000},EX346:{monthEnd:'Oui'},EX348:{paid:300000},
      EX351:{paid:4000000},EX352:{early:3000000},EX353:{first:day(-10),freezeUntil:day(15)},
      EX357:{first:day(-90),paid:2100000},EX360:{paid:price-plan.deposit}
    }
    return file(sold.id,{...plan,...schedules[id]})
  }

  // Les lots initiaux de la démonstration ne disposent pas d'un visa de plan.
  const ownerId=state.contacts.find(c=>c.role==='Propriétaire').id
  await post('mandates',{ownerId,commission:5,landRight:'Réservation et vente',start:day(-90),end:day(365)})
  const project=await post('developments',{ownerId,name:'Lagune '+id,city:'Grand-Bassam',area:2000,regime:'Urbain',
    reference:ref('PROGRAMME'),planVersion:'V1',sourceRef:ref('PLAN'),visa:ref('VISA')})
  const makeLot=number=>post('lots',{number,developmentId:project.id,area:400,price,blockCode:'04',usageType:'Commercialisable',
    ...(type==='saleAllocation'?{status:'Vendu',clientId:buyer,reference:ref('ACTE-'+number)}:
      id==='EX320'?{status:'Réservé',clientId:buyer}:{status:'Disponible'})})
  const lot=await makeLot('007')
  const save=details=>file(lot.id,details)
  const dependency=(name,d)=>approve(name,lot.id,d)
  const offer={reference:ref('OFFRE'),buyer,written:ref('LETTRE'),date:today,until:day(7),price,fees:500000,
    delay:30,decision:'Acceptée',signature:ref('ACCORD')}
  if(type==='saleAllocation'){
    const payment={buyer,reference:ref('IMPUTATION'),payment:ref('REÇU'),received:2000000,amount:1500000}
    if(id==='EX350')return save(payment)
    const other=await makeLot('008')
    return save({...payment,split:other.id+':500000'})
  }
  if(e.module===16){
    if(type==='optionReconciliation')return save({finding:'Incohérence',reason:'Réservation sans option visée'})
    if(type==='optionQueue'){
      await dependency('optionQueue',{buyer:second,rank:1})
      return save({buyer,rank:1})
    }
    await approve('optionPolicy',project.id,{duration:7,limit:id==='EX305'?1:3,threshold:20})
    const opt={reference:ref('OPTION'),buyer,kind:'Option',expires:day(7),received:0}
    if(['EX308','EX309'].includes(id))opt.expires=today
    if(['EX309','EX316','EX317','EX318'].includes(id))Object.assign(opt,{received:250000,payment:ref('VIREMENT')})
    if(id==='EX316')opt.payer=payer
    if(['EX305','EX312'].includes(id))opt.others=String((await makeLot('008')).id)
    if(id==='EX305')opt.visa=ref('DÉROGATION')
    if(['EX312','EX314'].includes(id))Object.assign(opt,{kind:'Réservation',received:opt.others?4800000:2400000,
      payment:ref('VIREMENT'),signature:ref('RÉSERVATION')})
    if(type==='salesOption')return save(opt)
    const source=(await dependency('salesOption',opt)).id
    if(type==='optionNotice')return save({source,date:day(6),channel:'Appel'})
    if(type==='optionExtension')return save({source,previous:opt.expires,until:day(12),reason:'Délai de réponse de la banque'})
    if(type==='salesCancellation')return save({option:opt.reference,initiator:id==='EX317'?'Client':'Agence',
      reason:'Financement non obtenu',date:today})
    const change={source,agreement:ref('ACCORD')}
    if(id==='EX315'){
      const target=await makeLot('008')
      await approve('salesOption',target.id,{...opt,reference:ref('CIBLE')})
      return save({...change,operation:'Substitution',target:target.id})
    }
    if(id==='EX316')return save({...change,operation:'Bénéficiaire',newBuyer:second})
    if(id==='EX319'){
      await dependency('salesOffer',offer)
      return save({...change,operation:'Passage en vente'})
    }
  }
  if(type==='salesOffer'){
    if(id==='EX322'){
      const previous=ref('INITIALE')
      await dependency(type,{...offer,reference:previous,written:ref('ÉCRIT'),price:11500000,decision:'En attente',signature:undefined})
      return save({...offer,previous})
    }
    if(id==='EX324')return save({...offer,decision:'Verbale',signature:undefined})
    return save(offer)
  }
  if(type==='notaryDelivery')return save({reference:ref('BORD'),office:'Office de démonstration',contact:'Clerc de permanence',
    date:day(-1),sent:'Acte, Plan',ack:today,received:id==='EX328'?'Plan':'Acte, Plan'})
  if(type==='notaryBalance')return save({price,estimate:180000,invoice:200000,fees:500000,advance:1000000,thirdParty:1800000,statement:10300000})
  const promise=ref('PROMESSE')
  if(type==='saleCondition'){
    const term={promise,condition:'Accord de prêt',owner:'Acquéreur',due:day(15),result:'En attente'}
    if(id==='EX330')return save({...term,result:'Levée',proof:ref('ACCORD-BANQUE')})
    if(id==='EX331'){
      // Une condition défaillante doit rester en revue. Le visa porte sur le suivi.
      await post('caseFiles',{caseType:type,linkedId:lot.id,stage:'review',evidence:ref('REFUS'),
        details:{...term,result:'Défaillante',due:day(-1)}})
      return save({...term,condition:'Nouvelle garantie de financement'})
    }
    return save(term)
  }
  const deed={promise,date:day(-30),buyer,promisedBuyer:buyer,signature:today,pending:1,close:'Non',act:ref('ACTE')}
  if(type==='saleHandover'){
    await dependency('deedClosing',deed)
    return save({reference:ref('PV'),buyer,act:deed.act,date:today,keys:0,markers:4})
  }
  if(type==='deedClosing'){
    if(id==='EX335')return save({...deed,act:undefined,signature:day(2),authority:day(5)})
    if(id==='EX340')return save({...deed,pending:0,transfer:ref('MUTATION'),close:'Oui'})
    return save(deed)
  }
  throw Error('Contrôle de vente non couvert · '+id)
}

// Recalculs après redémarrage, à partir des pièces effectivement conservées.
async function verifySale({state,today,manager},e,row,after){
  const {details:d,metrics:m,linkedId,caseType}=row
  const {id}=e
  const amount=v=>Number(v.replace(/[^0-9-]/g,''))
  const linked=after.lots.find(l=>l.id===linkedId)
  const source=n=>after.caseFiles.find(c=>c.id===n)
  const files=t=>after.caseFiles.filter(c=>c.caseType===t&&c.linkedId===linkedId)
  const status=n=>prospectSales.planStatus(source(n),after,today)
  const day=n=>addDays(today,n)
  // Ni un visa commercial ni la ventilation d'un reçu déclaré ne créent un encaissement de loyer.
  assert.equal(after.payments.length,state.payments.length)
  if(caseType==='salesOption'){
    const count=['EX305','EX312'].includes(id)?2:1
    assert.equal(m['Lots concernés'],count)
    assert.equal(amount(m['Prix cumulé']),count*12000000)
    assert.equal(amount(m['Minimum de réservation']),count*2400000)
    assert.equal(amount(m['À demander, sans valeur de reçu']),count*2400000-d.received)
    assert.equal(m['Jours restants'],['EX308','EX309'].includes(id)?0:7)
    assert.ok(linked.held)
    assert.ok(row.history.every(h=>h.stamp.slice(0,10)===today))
    if(id==='EX312')assert.ok(after.lots.find(l=>l.id===Number(d.others)).held)
    if(id==='EX308')assert.deepEqual(logisOptionLock(linked,after.caseFiles,day(1)),[])
    if(id==='EX309')assert.match(logisOptionLock(linked,after.caseFiles,day(1)).join(),/financier/)
    return
  }
  if(caseType==='salesOffer'){
    assert.equal(amount(m['Net vendeur']),11500000)
    assert.equal(m['Délai de règlement'],'30 jours')
    assert.equal(m.Consentement,id==='EX324'?'Non signé':'Signé')
    if(id==='EX322')assert.ok(files('salesOffer').some(r=>r.details.reference===d.previous&&r.details.buyer===d.buyer))
    if(id==='EX325')assert.ok(linked.held)
    return
  }
  if(caseType==='notaryBalance'){
    assert.equal(amount(m['Solde vendeur']),10300000)
    assert.equal(amount(m['Facturé moins estimé']),20000)
    assert.equal(amount(m['Chez le tiers, hors caisse']),1800000)
    assert.equal(amount(m['Écart au décompte']),0)
    return
  }
  if(caseType==='saleAllocation'){
    const statement=prospectSales.buyerStatement(d.buyer,after)
    assert.equal(statement.received,2000000)
    assert.equal(statement.credit,id==='EX350'?500000:0)
    assert.equal(statement.allocated+statement.credit,statement.received)
    assert.equal(statement.lines.filter(l=>l.lotId).length,id==='EX350'?1:2)
    return
  }
  if(caseType==='salePlan'){
    const balance=status(row.id)
    if(id==='EX355'){
      assert.equal(balance,null)
      assert.equal(m['Variation du nombre de termes'],1)
      assert.equal(amount(m['Variation du coût total']),30000)
      return
    }
    const terms=balance.payments
    assert.equal(terms.length,d.count)
    assert.equal(terms.reduce((n,t)=>n+t.amount,0),10000000)
    assert.equal(balance.outstanding,10000000-d.paid)
    assert.equal(amount(m['Coût avec frais']),12150000)
    if(id==='EX343')assert.ok(Date.parse(terms[1].date)-Date.parse(terms[0].date)>=89*86400000)
    if(id==='EX344')assert.equal(terms.map(t=>t.date).join(','),d.harvests)
    if(id==='EX345')assert.equal(terms.at(-1).amount-terms[0].amount,1000000)
    if(id==='EX346')assert.ok(terms.every(t=>addDays(t.date,1).endsWith('-01')))
    if(id==='EX348')assert.equal(terms[0].open,1700000)
    if(id==='EX351')assert.equal(balance.next,terms[2].date)
    if(id==='EX352')assert.equal(amount(m['Solde simulé']),7000000)
    if(id==='EX353'){assert.equal(balance.next,null);assert.ok(balance.due>0)}
    if(id==='EX357')assert.equal(balance.delay,(Date.parse(today)-Date.parse(terms[1].date))/86400000)
    if(id==='EX360')assert.deepEqual(linked,state.lots.find(l=>l.id===linkedId))
    return
  }
  switch(id){
    case 'EX281':assert.equal(files('salesOpportunity')[0].details.channel,'WhatsApp');break
    case 'EX282':assert.equal(m['Total des demandes'],3);break
    case 'EX283':assert.equal(m['Délai d’achat'],'Moins de 30 jours');break
    case 'EX284':assert.equal(m['Délai ouvré'],'1 h 15 min');break
    case 'EX285':assert.equal(m.Lots,2);break
    case 'EX289':assert.match(m.Action,/Corriger/);break
    case 'EX290':assert.match(m.Action,/manuellement/);break
    case 'EX291':case 'EX294':assert.equal(m.Circuit.split(' → ').length,2);break
    case 'EX292':assert.equal(m['Rendez-vous'],d.meeting);break
    case 'EX293':case 'EX295':assert.equal(m['Visites réalisées'],0);break
    case 'EX296':assert.equal(m['Diffusion de photo'],'Interdite');break
    case 'EX297':assert.ok(files('salesTour').some(r=>r.details.reference===d.previous&&r.details.status==='Effectuée'));break
    case 'EX298':assert.equal(m['Même frein, tournée incluse'],2);break
    case 'EX299':assert.equal(m['Candidats à vérifier dans l’atelier CRM'],1);break
    case 'EX300':assert.equal(prospectSales.campaignReport(after.caseFiles).find(g=>g.channel==='Apporteur').percent,100);break
    case 'EX306':assert.equal(m['Position au visa'],2);break
    case 'EX307':assert.equal(m['Échéance'],day(7));break
    case 'EX310':assert.equal(source(d.source).details.expires,d.previous);assert.equal(prospectSales.expiry(source(d.source),after.caseFiles),d.until);break
    case 'EX315':assert.ok(linked.held&&after.lots.find(l=>l.id===d.target).held);break
    case 'EX316':assert.equal(m['Payeur d’origine'],source(d.source).details.payer);assert.notEqual(d.newBuyer,m['Payeur d’origine']);break
    case 'EX317':case 'EX318':assert.ok(linked.held);assert.equal(amount(m['Montant reçu']),250000);break
    case 'EX319':assert.ok(linked.held&&files('salesOffer').some(c=>c.details.decision==='Acceptée'));break
    case 'EX320':assert.match(m.Mesure,/Quarantaine/);break
    case 'EX326':case 'EX327':assert.equal(m.Bordereau,'ACTE, PLAN');break
    case 'EX328':assert.equal(m['À obtenir'],'ACTE');break
    case 'EX329':assert.match(m.Suite,/Acquéreur/);break
    case 'EX330':assert.equal(m.Suite,'Justifiée');break
    case 'EX331':{
      const failed=files('saleCondition').find(r=>r.details.result==='Défaillante')
      assert.equal(failed.stage,'review')
      const refusal=await manager('caseFiles/'+failed.id,{stage:'approved',expectedRevision:failed.revision},'PATCH',422)
      assert.match(refusal.error,/revue/)
      break
    }
    case 'EX335':assert.equal(m.Situation,'Signature prévue');break
    case 'EX336':case 'EX337':assert.match(m.Situation,/mutation à confirmer/);break
    case 'EX338':assert.equal(m['Bornes remises'],4);break
    case 'EX340':assert.equal(m.Situation,'Mutation confirmée');break
    case 'EX354':case 'EX356':assert.equal(status(d.initial),null);assert.equal(status(d.target).payments[0].applied,2000000);break
    case 'EX358':assert.equal(status(d.plan).outstanding,9950000);break
    default:throw Error('Assertion métier absente pour '+id)
  }
}
