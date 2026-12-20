import assert from 'node:assert/strict'
export async function verify(file,after,before,{post,manager,approve,today}={}){
  const n=Number(file.originEx.slice(2)),d=file.details
  const {entries:a,register}=file.application.automation
  const [r,s]=a
  const sum=field=>a.reduce((total,item)=>total+item[field],0)
  assert.ok(register&&a.length)
  // En visa instantané, le verrou commercial apparaît lors du passage de
  // review à approved sans écriture dans la ligne de stock.
  const stock=s=>s.lots.map(({held,...lot})=>{
    const locked=!!lot.geoHold||lot.status==='Disponible'&&logisOptionLock(lot,s.caseFiles,today).length>0
    assert.equal(held,locked?true:undefined,'Projection du lot n° '+lot.id)
    return lot
  })
  assert.deepEqual(stock(after),stock(before))
  assert.deepEqual(after.payments,before.payments)
  assert.notDeepEqual(r,file.application.result.values)
  if(n>=341&&![349,350,355,359].includes(n)){
    assert.equal(sum('principal'),10000000)
    assert.ok(a.every(t=>t.principal===t.verse+t.remise+t.reste))
    assert.equal(a.at(-1).soldeApresTerme,0)
  }
  const eq=assert.equal
  switch(n){
    case 281:eq(r.canal,'WhatsApp');eq(s.canal,'Site');eq(s.campagne,r.campagne);break
    case 282:eq(a.length,3);eq(new Set(a.map(x=>x.affaire)).size,1);break
    case 283:eq(r.value,15);eq(r.classe,'Prioritaire');break
    case 284:eq(sum('value'),75);eq(sum('ferme'),30);break
    case 285:eq(r.value,2);assert.ok(r.fermeture>d.expires);break
    case 289:eq(r.value,-500000);eq(r.action,'Corriger');break
    case 290:eq(r.action,'Retrait manuel');break
    case 291:case 294:eq(a.length,2);eq(r.lot,'A03');eq(s.lot,'A04');break
    case 292:eq(r.repere,d.meeting);break
    case 293:eq(sum('minutesVehicule'),60);break
    case 295:eq(sum('visites'),0);break
    case 296:eq(r.autorisation,'Interdite');assert.ok(!JSON.stringify(a).includes(d.proof));break
    case 297:eq(r.delaiDepuisVisite,1);break
    case 298:eq(r.value,2);eq(r.lots,4);break
    case 299:eq(a.length,1);eq(after.caseFiles.find(c=>c.id===r.accord).linkedId,r.value);break
    case 300:eq(r.value,100);eq(r.converties,1);break
    case 301:eq(r.usage,'Commercialisable');eq(r.mandant,27);break
    case 302:assert.ok(r.verrou);assert.ok(r.cle.endsWith('-'+file.linkedId));break
    case 303:eq(r.horodatage,file.history.find(h=>h.stage==='approved').stamp);break
    case 304:eq(r.duree,7);eq(r.joursRestants,7);break
    case 305:eq(r.depassement,false);eq(s.depassement,true);eq(s.visa,d.visa);break
    case 306:eq(a.length,2);eq(s.value,d.buyer);assert.ok(r.inscription<=s.inscription);break
    case 307:eq(r.jours,1);eq(r.cle,d.source+'-'+d.date);break
    case 308:assert.ok(r.libreAuPlusTot>d.expires);break
    case 309:eq(r.fondsDuGroupe,250000);eq(r.maintien,true);break
    case 310:eq(r.value,5);eq(r.debut,d.previous);eq(r.fin,d.until);break
    case 311:eq(r.prixM2,30000);eq(r.numero,'007');break
    case 313:eq(sum('complement'),2400000);eq(r.document,'Demande non encaissée');break
    case 315:eq(r.cible,d.target);eq(after.caseFiles.find(c=>c.id===r.verrouCible).linkedId,d.target);break
    case 316:eq(r.nouveau,d.newBuyer);assert.notEqual(r.payeur,d.newBuyer);break
    case 317:case 318:eq(r.rembourse,0);eq(r.value,250000);eq(r.demandeur,d.initiator);break
    case 319:eq(after.caseFiles.find(c=>c.id===r.offre).details.decision,'Acceptée');break
    case 320:eq(r.quarantaine,true);eq(r.value,0);break
    case 321:eq(r.joursRestants,7);break
    case 322:eq(r.variation,500000);eq(r.precedente,after.caseFiles.find(c=>c.details.reference===d.previous).id);break
    case 323:eq(r.value,11500000);eq(r.paiementJours,30);break
    case 324:eq(r.signature,false);break
    case 325:eq(r.signature,true);eq(r.client,d.buyer);break
    case 326:eq(r.contact,d.contact);break
    case 327:assert.deepEqual(a.map(x=>x.label),['ACTE','PLAN']);break
    case 328:eq(r.value,'En attente');eq(s.value,'Reçue');break
    case 329:eq(r.blocage,true);eq(r.joursRestants,15);break
    case 330:eq(r.blocage,false);eq(r.justificatif,d.proof);break
    case 331:eq(r.value,'Défaillante');eq(r.phase,'review');eq(r.confiscation,0);break
    case 332:eq(s.estime,180000);eq(s.value,-200000);break
    case 333:eq(a[4].value,1800000);eq(a[4].caisse,0);break
    case 334:eq(a.at(-1).value,0);break
    case 335:eq(s.value,'Prévue');eq(s.procuration,d.authority);break
    case 336:eq(s.delai,30);eq(s.client,r.client);break
    case 337:eq(s.value,'Signée');eq(a[2].value,'À vérifier');break
    case 338:eq(r.value,0);eq(s.value,4);break
    case 339:eq(a[3].solde,10300000);break
    case 340:eq(a[3].value,'Oui');eq(a[3].enAttente,0);break
    case 341:eq(sum('acompte'),2000000);break
    case 342:eq(a.length,5);eq(r.value,2000000);break
    case 343:assert.notEqual(r.trimestre,s.trimestre);break
    case 344:eq(s.intervalleJours,155);eq(a[2].intervalleJours,190);break
    case 345:eq(a.at(-1).ecartStandard,1000000);break
    case 346:assert.ok(a.every(x=>x.finDeMois==='Oui'));break
    case 347:eq(sum('fraisHorsCapital'),150000);break
    case 348:eq(r.paiement,'Partiel');eq(r.reste,1700000);break
    case 349:case 359:eq(sum('imputation'),2000000);eq(a.length,2);break
    case 350:eq(sum('credit'),500000);break
    case 351:eq(r.rappel,'Aucun');eq(s.rappel,'Aucun');eq(a[2].rappel,a[2].date);break
    case 352:eq(sum('anticipe'),3000000);eq(sum('resteSimule'),7000000);break
    case 353:eq(r.appel,'Suspendu');assert.ok(r.reprise>d.freezeUntil);break
    case 354:eq(r.intangible,'Oui');eq(r.ancienneDate,r.date);break
    case 355:eq(a.length,6);eq(a.at(-1).ecartCumule,0);eq(sum('variationFrais'),30000);break
    case 356:assert.notEqual(s.date,s.ancienneDate);break
    case 357:eq(r.retard,0);assert.ok(s.retard>50);break
    case 358:eq(sum('remise'),50000);eq(a.at(-1).cumulRemises,50000);break
    case 360:eq(sum('ecart'),0);eq(sum('reste'),0);break
    default:assert.fail(file.originEx)
  }
  if(!post)return
  const refused=async(path,payload,pattern,method='PATCH')=>{
    const response=await post(path,payload,method,409)
    assert.match(response.error,pattern)
    const now=await post('state?photos=0')
    assert.deepEqual(now.lots,after.lots)
    assert.deepEqual(now.caseFiles,after.caseFiles)
  }
  const target='lots/'+file.linkedId
  if(n===311)await refused(target,{cadastralRef:'Modification postérieure au visa'},/identité/)
  if(n===317)await refused(target,{status:'Réservé',clientId:r.client},/Annulation/)
  if(n===325)await refused(target,{status:'Vendu',clientId:d.buyer,price:d.price+1,reference:'Vente de test'},/prix accepté/)
  if(n===329)await refused(target,{status:'Vendu',clientId:35,reference:'Vente de test'},/suspensive/)
  if(n===331)await refused('caseFiles',{caseType:'deedClosing',linkedId:file.linkedId,stage:'review',evidence:'Acte',
    details:{buyer:35,promisedBuyer:35,promise:d.promise,act:'ACTE',signature:today,date:today,close:'Non',pending:0}},/suspensive/,'POST')
  if(n===335)await refused(target,{status:'Vendu',clientId:d.buyer,reference:'Vente de test'},/Signature prévue/)
  if(n===342)await refused('caseFiles',{caseType:'salePlan',linkedId:file.linkedId,details:{...d,reference:'VISE-BIS'},stage:'review',evidence:'Second plan'},/échéancier/,'POST')
  const save=(caseType,details,originEx)=>approve(caseType,file.linkedId,details,{originEx})
  const review=(caseType,details,status=201)=>post('caseFiles',{caseType,linkedId:file.linkedId,details,stage:'review',evidence:'Pièce de recette'},'POST',status)
  const preview=async row=>(await post('case-applications/'+row.id,{action:'preview',expectedRevision:row.revision})).preview
  const day=i=>new Date(Date.parse(today)+86400000*i).toISOString().slice(0,10)
  const submit=async(type,details,id=file.linkedId)=>{
    const row=await post('caseFiles',{caseType:type,linkedId:id,details,stage:'review',evidence:'Contrôle du dossier suivant'},'POST',201)
    assert.ok(row.derivedMetrics?.length,'Aucun calcul hérité pour '+type)
    return row.metrics
  }
  const blocked=async(type,details,re)=>assert.match((await review(type,details,409)).error,re)
  const lot=after.lots.find(l=>l.id===file.linkedId)
  const deed={promise:'PROM',date:today,signature:today,act:'ACTE',promisedBuyer:35,buyer:35,pending:1,close:'Non'}
  if(n<=284){
    const m=await submit('salesMessage',{reference:'SUIVI',opportunity:d.opportunity||d.reference,received:today,channel:'Appel',summary:'Disponibilités'})
    eq(m.Acquisition,'WhatsApp · Lagune')
    if(n===282){eq(m['Total des demandes'],4);assert.match(m['Canaux cumulés'],/Site/)}
    if(n===283)eq(m['Jours avant achat envisagé'],15)
    if(n===284)eq(m['Première réponse constatée'],'1 h 15 min')
  }
  if(n===285)await blocked('salesSelection',{...d,lots:d.lots.split(',').reverse().join(','),reference:'BIS'},/identique/)
  if(n===289||n===299){
    const m=await submit('salesListing',{channel:'Journal local',published:lot.price,connector:'Non'})
    if(n===289)eq(m['Correction du prix publié'],-500000)
    else eq(m['Destinataires encore admissibles'],1)
  }
  if(n===290)await blocked('salesListing',d,/republication/)
  if([291,294,297,298].includes(n)){
    const m=await submit('salesObservation',{tour:d.reference,observation:'Accès à vérifier',photo:'Aucune'},Number(d.others))
    eq(m['Lot du circuit'],2);eq(m['Lots visités ensemble'],2)
    if(n===297)eq(m['Visite initiale'],d.previous)
    if(n===298)eq(m['Occurrences du frein'],2)
  }
  if([292,293,295].includes(n)){
    const m=await submit('salesTour',{...d,reference:'SUITE',status:'Prévue',start:'10:00',end:'11:00'})
    eq(m['Retour précédent'],d.meeting);eq(m['Battement véhicule (min)'],30)
    if(n===295)eq(m['Reprise après absence'],d.reference)
  }
  if(n===296)await blocked('salesObservation',{...d,photo:'Interne'},/contesté/)
  if(n===300){
    const m=await submit('salesOpportunity',{reference:'NOUVELLE',channel:'Apporteur',campaign:'Lagune',opened:today,target:day(15),messages:1,result:'En cours'})
    eq(m['Conversion précédente (%)'],100);eq(m['Affaires cumulées'],2)
  }
  if([301,302,303,304,305,308,309,310,313,315,316,319].includes(n)){
    const m=await submit('optionNotice',{source:d.source||file.id,date:today,channel:'Appel'})
    eq(m['Titulaire du verrou'],35);eq(m['Mandant du rappel'],27)
    if(n===303)eq(m['Visa initial'],r.horodatage)
    if(n===304||n===310)eq(m['Marge après rappel (jours)'],n===304?7:12)
    if(n===305){eq(m['Dérogation'],d.visa);eq(m['Lots à rappeler'],2);eq(m['Plafond programme'],1)}
    if(n===308)eq(m['Libération théorique'],day(1))
    if(n===309){eq(m['Libération théorique'],'Suspendue');eq(m['Fonds à rapprocher'],250000)}
    if(n===313)eq(m['Complément à demander'],2400000)
    if(n===315)eq(m['Lot de substitution'],d.target)
    if(n===316){eq(m['Bénéficiaire proposé'],d.newBuyer);eq(m['Payeur à conserver'],37)}
    if(n===319)eq(m['Offre de conversion'],r.offre)
  }
  if(n===306)eq((await submit('optionQueue',{buyer:37,rank:1}))['Prédécesseur à appeler'],d.buyer)
  if(n===307)eq((await submit('optionExtension',{source:d.source,previous:day(7),until:day(9),reason:'Accord écrit'}))['Nouveau préavis (jours)'],3)
  if(n===318)await blocked('optionNotice',{source:r.source,date:today,channel:'Appel'},/Annulation/)
  if(n===320){
    const m=await submit('optionReconciliation',{...d,reason:'Nouvelle vérification du registre'})
    eq(m['Évolution du rapprochement'],'Anomalie persistante');eq(m['Réservation à vérifier'],35)
  }
  if([329,330,331].includes(n)){
    const m=await submit('deedClosing',{...deed,promise:d.promise,signature:day(3),act:undefined})
    eq(m['Priorité de levée'],n===330?'Aucune':d.condition)
    eq(m['Justificatifs de levée'],n===330?1:0)
  }
  if([321,322,323,324,326,327,328,332,333,334,339].includes(n)){
    const m=await submit('deedClosing',deed)
    if(n===321)eq(m['Validité de l’offre'],day(7))
    if(n===322)eq(m['Variation négociée'],500000)
    if(n===323){eq(m['Net proposé'],11500000);eq(m['Règlement envisagé'],day(30))}
    if(n===324)eq(m['Consentement à vérifier'],'Signature à obtenir')
    if(n===326)eq(m['Étude chargée'],d.office)
    if(n===327)eq(m['Délai d’accusé (jours)'],1)
    if(n===328)eq(m['À réclamer'],'ACTE')
    if(n===332)eq(m['Surcoût de l’étude'],20000)
    if(n===333)eq(m['Hors caisse agence'],1800000)
    if(n===334)eq(m['Solde à rapprocher'],d.statement)
    if(n===339)eq(m['Avance à déduire'],1000000)
  }
  if(n===336||n===340){
    const m=await submit('saleHandover',{reference:'PV',buyer:d.buyer,act:d.act,date:today,keys:1,markers:2})
    eq(m['Mutation à la remise'],d.transfer||'À confirmer');eq(m['Suspens à la remise'],d.pending)
  }
  if(n===338)await blocked('saleHandover',{...d,reference:'SECOND'},/Inventaire/)
  if([349,350,359,360].includes(n)){
    const m=await submit('saleAllocation',{reference:'SUITE',buyer:d.buyer||lot.clientId,payment:'NOUVEAU',amount:50000,received:50000})
    if(n===360)eq(m['Imputation à justifier hors capital'],50000)
    else{eq(m['Reçus cumulés'],2050000);eq(m['Crédit non affecté'],n===350?500000:0);eq(m['Lots imputés'],n===350?1:2);eq(m['Imputations de ce lot'],1550000)}
  }else if(n>=341&&![342,358].includes(n)){
    const plan=after.caseFiles.find(c=>c.caseType==='salePlan'&&(n===355?c.details.reference===d.compare:c.id===(d.target||file.id)))
    const m=await submit('saleDiscount',{reference:'GESTE',plan:plan.id,amount:50000,reason:'Geste commercial'})
    const terms=prospectSales.planStatus(plan,after,today).payments.filter(t=>t.open)
    eq(m['Premier reliquat'],terms[0].open-50000);eq(m['Dernier reliquat'],terms.at(-1).open)
    eq(m['Calendrier révisé'],terms.map(t=>t.date).join(', '));eq(m['Termes encore ouverts'],terms.length)
    eq(m['Coût révisé'],12100000)
    if(n===352)eq(m['Simulation avec anticipation'],6950000)
    if(n===353)eq(m['Relance après remise'],'Gelée')
    if(n===355)eq(m['Proposition à recalculer'],d.reference)
    if(n===357)assert.ok(m['Retard après remise']>50)
  }
  if(n===330){
    // L’ancienne preuve ne doit pas libérer une nouvelle condition homonyme.
    const deed={promise:d.promise,date:today,signature:today,act:'ACTE-RECETTE',promisedBuyer:35,buyer:35,pending:0,close:'Non'}
    const candidate=await review('deedClosing',deed)
    const pending=await save('saleCondition',{...d,result:'En attente',proof:undefined},'EX329')
    const path='case-applications/'+pending.id,confirmation=String(pending.id)
    const calculation=await preview(pending)
    await post(path,{action:'apply',expectedRevision:2,token:calculation.token,confirmation})
    await post(path,{action:'close',expectedRevision:3,confirmation,note:'Suivi administratif terminé'})
    const archive=status=>post('caseFiles/'+pending.id,{stage:'archived',closure:'Archivage après contrôle',expectedRevision:4},'PATCH',status)
    const confirm=status=>manager('caseFiles/'+candidate.id,{stage:'approved',expectedRevision:1},'PATCH',status)
    assert.match((await confirm(409)).error,/suspensive/)
    assert.match((await archive(409)).error,/levée/)
    await save('saleCondition',{...d,promise:'AUTRE-PROMESSE'},'EX330')
    await save('saleCondition',{...d,condition:'AUTRE-CONDITION'},'EX330')
    const sale=await post(target,{status:'Vendu',clientId:35,reference:'Vente de test'},'PATCH',409)
    assert.match(sale.error,/suspensive/)
    await save('saleCondition',{...d,proof:'Nouvelle garantie vérifiée'},'EX330')
    assert.equal((await confirm(200)).stage,'approved')
    assert.equal((await archive(200)).stage,'archived')
  }
  if(n===337){
    const term={promise:d.promise,condition:'Mainlevée',owner:'Banque',due:today,result:'En attente'}
    eq((await submit('saleCondition',term))['Acte à réexaminer'],d.act)
    const transfer=await review('deedClosing',{...d,transfer:'ATTESTATION'},409)
    assert.match(transfer.error,/suspensive/)
    const sale=await post(target,{status:'Vendu',clientId:d.buyer,reference:'Vente de test'},'PATCH',409)
    assert.match(sale.error,/suspensive/)
  }
  if(n===358){
    // Comparer puis activer le même calendrier. La somme des remises et
    // les restes du calendrier proposé doivent rester identiques.
    const initial=after.caseFiles.find(c=>c.id===d.plan)
    const next=await save('salePlan',{...initial.details,reference:'PLAN-REMISÉ',count:6,compare:initial.details.reference},'EX355')
    eq(next.metrics['Remise à reporter'],50000);eq(next.metrics['Capital net proposé'],9950000)
    const comparison=(await preview(next)).automation.entries
    const total=(rows,k)=>rows.reduce((v,t)=>v+t[k],0)
    assert.equal(total(comparison,'remiseActuelle'),d.amount)
    assert.equal(total(comparison,'remiseProposee'),d.amount)
    assert.equal(comparison.at(-1).ecartCumule,0)
    const amendment=await save('planAmendment',{reference:'AVENANT-A',initial:initial.id,target:next.id,signature:'SIGNATURE'},'EX354')
    const activated=(await preview(amendment)).automation.entries
    assert.equal(total(activated,'ancienneRemise'),d.amount)
    assert.equal(total(activated,'remise'),d.amount)
    assert.deepEqual(activated.map(r=>r.reste),comparison.map(r=>r.soldePropose))
    const third=await save('salePlan',{...next.details,reference:'PLAN-REMISÉ-B',count:8,compare:next.details.reference},'EX355')
    const inherited=(await preview(third)).automation.entries
    assert.equal(total(inherited,'remiseProposee'),d.amount)
    assert.equal(total(inherited,'soldePropose'),9950000)
  }
}
