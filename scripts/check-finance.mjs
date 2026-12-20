import assert from 'node:assert/strict'

export async function verify(file,after,before,{post,manager,today}){
  const n=Number(file.originEx.slice(2)),d=file.details,id=file.linkedId
  const register=file.application.automation
  const rows=register.entries,[a,b]=rows
  const eq=assert.equal
  const sum=fn=>rows.reduce((s,e)=>s+fn(e),0)
  const total=()=>sum(e=>e.value)
  const payment=before.payments.find(p=>p.id===id)
  const has=label=>rows.find(e=>e.label===label)
  for(const k of ['deposits','reconciliations','payouts','expenses','returns','lots'])assert.deepEqual(after[k],before[k])
  // Le visa du rejet actualise seulement la projection de lecture, jamais la pièce.
  if(n===413){
    const originals=state=>state.payments.map(({rejectedAt,correctedBalance,...p})=>p)
    assert.deepEqual(originals(after),originals(before))
    eq(after.payments.find(p=>p.id===id).rejectedAt,d.date)
  }else assert.deepEqual(after.payments,before.payments)
  if(register.debit!=null){
    eq(sum(e=>e.debit),sum(e=>e.credit))
    eq(sum(e=>e.debit),register.debit)
    assert.ok(rows.every(e=>e.compte&&e.debit*e.credit===0))
  }
  const review=(details,status=409,caseType=file.caseType,linkedId=id)=>post('caseFiles',{caseType,linkedId,stage:'review',details,evidence:'Contrôle croisé'},'POST',status)
  const rejects=async(req,rx)=>assert.match((await req).error,rx)
  const patch=(data,status=409)=>post('leases/'+id,data,'PATCH',status)
  const expense=(reference,amount,status,extra={})=>post('expenses',{reference,amount,date:today,method:'Virement',vendor:'Cabinet de constat',
    category:'Charges locatives',propertyId:id,imputer:'Propriétaire',...extra},'POST',status)
  const point=(p,reference,status=201)=>post('reconciliations',{reference,date:today,paymentId:p.id,amount:p.amount},'POST',status)
  const pay=(p,amount,status=409)=>post('payouts',{paymentId:p.id,date:today,reference:d.reference||file.originEx,method:'Virement',amount},'POST',status)
  const journal={date:today,reference:d.reference||'Journal',debitAccount:'521100',creditAccount:'467100',debit:100000,credit:100000}
  const lease=after.leases.find(l=>l.id===id)
  switch(n){
    case 361:case 362:case 363:case 364:
      await rejects(patch(n===364?{deposit:d.deposit-1}:{advance:d.advance-1}),/version visée/)
      eq((await patch({notes:'Contrat vérifié'},200)).advance,d.advance)
      break
    case 365:{
      const link={leaseId:id,propertyId:lease.propertyId}
      await rejects(expense(d.receipt,d.amount+1,409,link),/justificatif d’entrée/)
      const other=after.leases.find(l=>l.id!==id)
      const shared=await post('caseFiles',{caseType:file.caseType,linkedId:other.id,originEx:'EX365',stage:'review',
        details:{...d,amount:7000},evidence:'Seconde ligne de facture sur un autre bail'},'POST',201)
      const applied=await manager('caseFiles/'+shared.id,{stage:'approved',expectedRevision:shared.revision,applyOnApproval:true},'PATCH',200,'partage-365')
      const otherRef=applied.application.automation.entries[0].référenceDépense
      assert.notEqual(otherRef,a.référenceDépense)
      await rejects(expense(otherRef,7000,409,link),/autre bail/)
      eq((await expense(d.receipt,d.amount,201,link)).vendor,d.recipient)
      await rejects(expense(a.référenceDépense,d.amount,409,link),/déjà imputée/)
      const otherLink={leaseId:other.id,propertyId:other.propertyId}
      await rejects(expense(d.receipt,7000,409,otherLink),/déjà utilisée/)
      eq((await expense(otherRef,7000,201,otherLink)).entryCostReceipt,d.receipt)
      break
    }
    case 366:case 367:case 368:case 369:await rejects(patch({dueDay:10}),/Jour d’appel/);break
    case 370:await rejects(review(d),/Reçu administratif/);break
    case 371:case 372:{
      const term=await review({period:d.effective,occupied:30,basis:'30 jours',waived:'Non',charges:0,prepaid:0},201,'leaseTermCheck')
      eq(term.metrics['Variation mensuelle à l’ouverture'],5000)
      eq(Number(term.metrics['Loyer proratisé'].replace(/\D/g,'')),d.rent)
      break
    }
    case 374:{
      await rejects(review({...d,subtenant:'Autre personne'}),/nominative/)
      const end=new Date(Date.parse(lease.end)+30*86400000).toISOString().slice(0,10)
      eq((await patch({end},200)).end,end)
      const original=(await post('state?photos=0')).caseFiles.find(f=>f.id===file.id)
      eq(original.application.automation.entries[1].value,lease.end)
      eq(original.application.automation.entries[0].fin,undefined)
      break
    }
    case 375:await rejects(review({...d,ownerNote:'Aucune réserve'}),/contradictoires/);break
    case 376:await rejects(review({...d,initial:0}),/Index d’entrée/);break
    case 377:await rejects(patch({end:d.departure}),/remise effective/);break
    case 378:case 379:case 380:{
      const deposit=after.deposits.find(x=>x.leaseId===id)
      await rejects(post('deposits/'+deposit.id,{revision:deposit.revision,amount:deposit.amount-1},'PATCH',409),/ventilé/)
      await rejects(post('deposits/'+deposit.id,undefined,'DELETE',409),/ventilé/)
      const settlement=amount=>({leaseId:id,date:today,amount,reference:'Sortie-'+n})
      await rejects(post('settlements',settlement(1),'POST',409),/Retenue ou fractions/)
      const settled=await post('settlements',settlement(n===378?0:30000),'POST',201)
      eq(settled.refundPlan.qualification,d.kind)
      eq(settled.refundPlan.proof,d.proof||'')
      assert.deepEqual(settled.refundPlan.fractions,[d.first,d.second])
      const returned=await post('returns',{leaseId:id,date:today,method:'Virement',reference:'Restitution-'+n},'POST',201,'remise-'+n)
      eq(returned.refundPlanId,file.id);eq(returned.amount,d.first+d.second)
      assert.deepEqual(returned.refundBreakdown,{fractions:[d.first,d.second],remainder:0})
      break
    }
    case 381:case 382:{
      const charge=await expense(file.originEx,5000,201)
      assert.deepEqual(charge.meterReadings,[{meter:d.meter,caseId:file.id,privateTotal:850,common:150}])
      break
    }
    case 384:case 385:case 386:{
      const link={leaseId:after.leases.find(l=>l.propertyId===id).id,imputer:'Locataire'}
      await rejects(expense(a.référenceDépense,d.bill,409,link),/vacance et provisions/)
      if(n!==386)eq((await expense(a.référenceDépense,12000,201,link)).amount,12000)
      break
    }
    case 387:
      await rejects(expense(a.référenceDépense,d.amount,409,{propertyId:a.bien}),/gardiennage/)
      for(const entry of rows)eq((await expense(entry.référenceDépense,entry.value,201,{propertyId:entry.bien})).amount,entry.value)
      break
    case 391:case 392:case 393:case 394:{
      const link=n===394?{imputer:'Locataire',leaseId:after.leases.find(l=>l.propertyId===id).id}:{}
      await rejects(expense(a.référenceDépense,d.bill,409,link),/Solde fournisseur/)
      eq((await expense(a.référenceDépense,d.bill-d.advance-d.disputed,201,link)).amount,rows[2].credit)
      break
    }
    case 396:case 397:case 398:{
      const ref=rows.find(e=>e.bien===id).référenceDépense
      await rejects(expense(ref,d.loss,409),n===397?/Rapport/:/Solde du sinistre/)
      if(n!==397)eq((await expense(ref,d.loss-d.payment,201)).amount,30000)
      break
    }
    case 399:{
      const charges={start:d.start,end:d.end,occupied:1,bill:10000,provisions:0}
      await rejects(review(charges,409,'chargeOccupancy'),/jours de fermeture/)
      eq((await review({...charges,occupied:0},201,'chargeOccupancy')).metrics['Jours indisponibles déduits'],6)
      break
    }
    case 402:{
      const close=countedBalance=>({status:'Clôturée',desk:d.desk,date:today,openingBalance:d.expected,countedBalance})
      await rejects(post('cashboxes',close(20000),'POST',409),/billetage/)
      eq((await post('cashboxes',close(30000),'POST',201)).variance,0)
      break
    }
    case 403:case 404:case 405:case 407:case 408:case 409:case 411:{
      await rejects(point(payment,d.event,409),/justificatif opérateur/)
      const p=await point(payment,d.proof)
      assert.deepEqual(p.operatorTrace,{caseId:file.id,operator:d.operator,wallet:d.wallet,event:d.event,net:d.gross-d.fees,fees:d.fees,provenance:file.metrics.Provenance,late:n===409})
      eq(p.amount,d.gross)
      await rejects(point(payment,'Autre référence',409),/déjà rapproché/)
      break
    }
    case 406:
      await rejects(point(payment,d.reference,409),/capture client/)
      eq((await point(payment,'Relevé EX406')).evidenceCaseId,file.id)
      break
    case 410:await rejects(point(payment,'Banque',409),/contradictoires/);break
    case 413:{
      await rejects(point(payment,d.reference,409),/Chèque rejeté/)
      const paid=await post('payments',{leaseId:payment.leaseId,month:payment.month,date:today,method:'Virement',
        amount:payment.amount,reference:d.reference},'POST',201,'remplacement-413')
      assert.deepEqual(paid.reopenedReceipts,[payment.receipt])
      break
    }
    case 414:eq((await point(after.payments.find(p=>p.receipt===a.reçu),d.statement)).matchCaseId,file.id);break
    case 417:
      await rejects(review(journal,409,'journalPair'),/Remise à passer/)
      eq((await review({...journal,creditAccount:'571000',debit:d.amount,credit:d.amount},201,'journalPair')).details.credit,50000)
      break
    case 419:await rejects(point(payment,d.reference,409),/contrepassation/);break
    case 420:await rejects(pay(payment,payment.amount-Math.round(payment.amount*payment.snapshot.mandate.commission/100)),/crédit client/);break
    case 423:await rejects(review(d),/Écriture déjà/);break
    case 424:
      await rejects(review({...journal,debitAccount:'999999'},409,'journalPair'),/Compte absent/)
      eq((await review(journal,201,'journalPair')).details.credit,100000)
      break
    case 425:
      await rejects(review(d),/encaissement supplémentaire/)
      eq((await review({...d,received:12000},201)).details.received,12000)
      break
    case 426:await rejects(review({...d,base:d.base+d.deposit}),/Assiette/);break
    case 427:await rejects(review({...d,reference:'Autre',tax:d.tax+1}),/Taux différent/);break
    case 428:case 433:case 438:{
      const proofs=after.reconciliations.filter(r=>r.ownerId===id)
      let balance=register.disponible
      for(const proof of proofs){
        const p=after.payments.find(x=>x.id===proof.paymentId)
        const out=await post('payouts',{paymentId:p.id,date:today,amount:1000,reference:'Versement '+p.id,method:'Virement'},'POST',201)
        eq(out.statementCaseId,file.id);eq(out.balanceAfterStatement,balance-=1000)
      }
      eq(proofs.length,n===433?2:1)
      break
    }
    case 431:case 434:case 435:case 436:case 437:{
      const p=after.payments.find(p=>(n===431?p.snapshot.property.id:p.snapshot.owner.id)===id&&p.amount>=110000&&p.snapshot.mandate&&!['Chèque'].includes(p.method))
      await point(p,'Justificatif '+n)
      if(n===431)await rejects(pay(p,1000),/ventilation indivise/)
      else if(n===437){
        await rejects(pay(p,1000),/ligne exécutée/)
        eq((await pay(p,d.amount,201)).batchCaseId,file.id)
      }else await rejects(pay(p,1000),/non exécuté/)
      break
    }
    case 440:await rejects(review({...d,reference:'Bilan suivant',cost:d.cost-1}),/coût cumulé/);break
  }
  switch(n){
    case 361:eq(a.mois,3);eq(a.plafond,'Libre selon contrat');break
    case 362:eq(a.version,d.version);eq(b.version,d.version);break
    case 363:eq(a.value,240000);eq(a.plafond,a.value);break
    case 364:eq(b.value,240000);eq(b.plafond,b.value);break
    case 365:eq(a.cumul,25000);eq(a.pièce,d.receipt);break
    case 366:case 367:case 368:case 369:{
      const rent={366:0,367:0,368:60000,369:120000}[n]
      eq(a.value,rent);eq(b.value,n===367?8000:0);eq(a.échéance,n===368?'2001-01-17':'2001-01-08')
      eq(a.avanceHorsReçus,n===366?120000:0)
      const pay=amount=>({leaseId:id,month:'2001-01',amount,date:'2001-01-18',method:'Virement',reference:file.originEx,agent:'Direction'})
      if(n!==369)assert.match((await post('payments',pay(rent+1),'POST',409,'terme-refus')).error,/terme appliqué/)
      if(n===368){
        const valid=await post('payments',pay(rent),'POST',201,'terme-ok')
        eq(valid.snapshot.balance,0);eq(valid.snapshot.netRent,60000)
        eq((await post('payments',pay(rent),'POST',200,'terme-ok')).receipt,valid.receipt)
        assert.match((await post('payments',pay(1),'POST',409,'terme-suite')).error,/terme appliqué/)
      }
      break
    }
    case 370:eq(a.value,d.signed);eq(b.pièce,d.receipt);break
    case 371:eq(a.effet,d.eligible);eq(a.variation,5000);break
    case 372:eq(a.label,d.effective.slice(0,7));eq(a.value,d.rent);break
    case 374:eq(a.value,'Accordée');eq(a.accèsCréé,'Non');break
    case 375:eq(a.value,d.tenantNote);eq(b.value,d.ownerNote);break
    case 376:eq(rows[2].value,'Reconstitution requise');eq(rows[2].sortie,5);break
    case 377:eq(rows[2].value,d.actual);eq(b.value,d.departure);break
    case 378:eq(total(),500000);eq(a.retenue,0);break
    case 379:eq(a.retenue,30000);eq(a.justification,d.proof);break
    case 380:eq(a.après,b.avant);eq(b.après,0);eq(total(),470000);break
    case 381:eq(a.début,d.start);eq(a.fin,d.end);break
    case 382:eq(total(),1000);eq(b.partPourcent,15);eq(b.value,150);break
    case 384:eq(a.value,12000);eq(total(),30000);break
    case 385:eq(b.value,18000);eq(b.refacturable,0);break
    case 386:eq(a.crédit,3000);eq(a.àAppeler,0);break
    case 387:eq(total(),10001);eq(a.value,5001);eq(b.value,5000);break
    case 391:eq(a.accord,d.approval);eq(register.debit,45000);break
    case 392:eq(b.credit,15000);eq(rows[2].credit,30000);break
    case 393:eq(a.service,'Accepté');eq(a.debit,45000);break
    case 394:eq(a.contestation,5000);eq(a.locatif,40000);eq(register.debit,40000);break
    case 396:eq(rows.length,2);eq(total(),60000);break
    case 397:eq(a.rapport,'À obtenir');eq(a.expertise,d.expert);break
    case 398:eq(a.value,30000);eq(a.reçu,110000);break
    case 399:eq(a.value,13);eq(b.value,13);break
    case 402:eq(a.quantité,3);eq(a.cumul,30000);break
    case 403:assert.ok(a.label.startsWith(d.operator+' /'));break
    case 404:assert.ok(a.label.includes(d.wallet));break
    case 405:eq(rows.length,1);eq(a.encaissementCréé,0);break
    case 406:eq(a.suite,'Vérifier le relevé');eq(a.présenté,payment.amount);eq(a.value,0);break
    case 407:assert.match(a.provenance,/Ed25519 vérifiée/);break
    case 408:eq(a.reçu,payment.receipt);eq(a.encaissementCréé,0);break
    case 409:eq(a.retourTardif,true);break
    case 410:eq(rows.length,2);eq(rows.find(r=>r.value===-1).suite,'Rapprochement manuel');break
    case 411:eq(a.value,payment.amount-250);eq(a.frais,250);break
    case 412:
      eq(a.rapprochement,'Bloqué')
      assert.match((await post('reconciliations',{date:today,paymentId:id,amount:payment.amount,reference:'Retour à vérifier'},'POST',409)).error,/crédit bancaire/)
      break
    case 413:eq(a.reliquatAprèsRejet,payment.amount);break
    case 414:eq(a.écart,0);eq(a.validationAutomatique,'Non');break
    case 417:eq(a.compte,'521100');eq(b.compte,'571000');eq(register.debit,50000);break
    case 419:eq(a.périodeOrigine,payment.month);eq(register.credit,payment.amount);break
    case 420:eq(b.soldeAutorisé,0);eq(b.credit,15000);break
    case 423:eq(a.debit,100000);eq(b.credit,100000);break
    case 424:eq(rows.length,3);eq(a.value,'521100');eq(b.value,'467100');break
    case 425:eq(has('Honoraires restant à percevoir').debit,24000);break
    case 426:eq(register.credit,24000);eq(a.horsDépôt,100000);break
    case 427:eq(a.fiscalitéIndicative,2400);eq(a.barème,d.source);break
    case 428:eq(has('Dépenses imputées').value,-36000);break
    case 429:case 430:{
      const held=n===429?20000:18000
      const v=file.application.result.values
      eq(register.réserve,held)
      eq(v['Plafond indicatif'],v['Journal rapproché cumulé']-held)
      const report=(opening,status)=>post('caseFiles',{caseType:'principalFunds',linkedId:id,originEx:'EX430',stage:'review',
        evidence:'Vérification du report',details:{...d,reserve:0,held:opening,release:opening?5000:0}},'POST',status)
      assert.match((await report(0,409)).error,/Report de réserve/)
      eq((await report(held,201)).details.held,held)
      if(n===430)eq(has('Reprise de réserve').value,12000)
      else eq(has('Constitution de réserve').value,-20000)
      const p=after.reconciliations.find(r=>r.ownerId===id)
      const transfer=amount=>({paymentId:p.paymentId,amount,method:'Virement',date:today,reference:'Réserve'})
      const free=v['Plafond indicatif']
      assert.match((await post('payouts',transfer(free+1),'POST',409)).error,/Réserve du mandant/)
      eq((await post('payouts',transfer(free),'POST',201)).amount,free)
      break
    }
    case 431:eq(total(),240001);eq(a.arrondi,1);eq(a.value,144001);break
    case 433:eq(new Set(rows.filter(e=>e.bien).map(e=>e.bien)).size,2);break
    case 434:eq(a.état,'Préparé');eq(a.mandant,id);break
    case 435:assert.notEqual(a.préparateur,a.visa);eq(a.visa,file.approvedBy);break
    case 436:eq(sum(e=>e.àReprendre),96000);eq(sum(e=>e.lettré),96000);break
    case 437:eq(rows.length,1);eq(a.lettré,96000);break
    case 438:eq(total(),register.disponible);eq(rows.at(-1).solde,total());break
    case 439:{
      eq(a.pièces,before.payments.filter(p=>p.date.startsWith(d.date.slice(0,7))).length)
      const expense={category:'Autre',amount:1000,method:'Virement',imputer:'Agence',reference:'CLOTURE-439',vendor:'Artisan',agent:'Direction'}
      assert.match((await post('expenses',{...expense,date:d.date},'POST',409)).error,/Mois clôturé/)
      const current=await post('expenses',{...expense,date:today},'POST',201)
      eq((await post('expenses/'+current.id,undefined,'DELETE',200)).id,current.id)
      const date='2001-04-01'
      const past=await post('expenses',{...expense,date,reference:'DEPENSE-AVANT-CLOTURE'},'POST',201)
      const lock=await post('caseFiles',{caseType:'monthLock',linkedId:id,stage:'review',originEx:'EX439',
        evidence:'Journal avril 2001',details:{date,reference:'CLOTURE-AVRIL-2001'}},'POST',201)
      await manager('caseFiles/'+lock.id,{stage:'approved',expectedRevision:lock.revision,applyOnApproval:true},'PATCH',200,'visa-avril-2001')
      const route='expenses/'+past.id
      assert.match((await post(route,{date:today},'PATCH',409)).error,/Mois clôturé/)
      assert.match((await post(route,undefined,'DELETE',409)).error,/Mois clôturé/)
      eq((await post('state?photos=0')).expenses.find(x=>x.id===past.id).date,date)
      break
    }
    case 440:eq(has('Stock non cédé').value,d.remaining);eq(has('Coût des lots cédés').marge,total()-d.remaining);break
    default:assert.fail(file.originEx)
  }
}
