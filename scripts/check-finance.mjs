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
