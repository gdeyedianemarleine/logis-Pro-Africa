import assert from 'node:assert/strict'
export async function verify(file,after,before,{post,today}){
  const n=Number(file.originEx.slice(2)),{entries:r,register}=file.application.automation,[a,b,c]=r,d=file.details
  const eq=assert.equal,values=r.map(x=>x.value),sum=values.reduce((s,x)=>s+x,0)
  assert.deepEqual(after.payments,before.payments)
  assert.ok(register&&r.length)
  assert.doesNotMatch(JSON.stringify(r),/CASIER-|CONSEIL-DE-RECETTE|data:image/)
  switch(n){
    case 442:case 443:case 444:{
      eq(r.length,d.ids.split(';').length)
      assert.ok(r.every(l=>l.Gel==='Opposition'))
      if(n===442){
        const denied=await post('lots/'+Number(d.ids.split(';')[0]),{freeze:null},'PATCH',409)
        assert.match(denied.error,/périmètre contesté/)
      }else if(n===443)assert.match(a.Intervention,/extrémités/)
      else eq(a['Échéance'],d.visit)
      break
    }
    case 445:{
      eq(a.value,75000);eq(b.value,25000)
      const denied=await post('caseFiles',{caseType:'paymentPromise',linkedId:file.linkedId,stage:'review',evidence:'Test hors solde',details:{term:d.term,made:today,deadline:today,date:today,amount:75001}},'POST',409)
      assert.match(denied.error,/solde non contesté/)
      break
    }
    case 446:eq(c.value,90000);eq(c['Part contestée'],10000);eq(sum,90000);break
    case 447:eq(a.value,0);eq(a.Traitement,'Annulé');break
    case 448:case 449:eq(a.value,65000);eq(b.value,n===448?65000:45000);eq(c.value,35000);break
    case 450:case 451:eq(a.Envoi,'Manuel');eq(b.value,n===450?'Préparer le pli':'Reprendre la remise');eq(b['Accusé validé'],'Non');break
    case 452:case 454:eq(a['Accès externe'],'Fermé');eq(a.value,n===452?'Mandat limité au bail':'Décision habilitée');break
    case 453:eq(a.value,d.hearing);eq(b.value,d.postponed);break
    case 455:{
      eq(c.value,'Bloquée par le recours')
      const denied=await post('caseFiles',{caseType:'hearingReview',linkedId:file.linkedId,stage:'review',evidence:'Avis',details:{...d,close:'Oui',appeal:'Non',scope:'Clôture'}},'POST',409)
      assert.match(denied.error,/recours antérieur/)
      break
    }
    case 456:eq(a['Retard ouvert'],5);break
    case 457:case 459:eq(r.length,1);eq(a.value,'Purge bloquée');await post('scanner/scans/'+d.targetScan,undefined,'DELETE',409);break
    case 458:assert.deepEqual(values,[90000,10000,15000,3000]);break
    case 460:assert.deepEqual(r.slice(0,-1).map(x=>x['Étape']),['Revue','Visa','Clôture']);eq(r.at(-1).value,today);break
    case 461:assert.deepEqual(r.map(x=>x.label),['Titre','Acte de vente','Lecture de la référence']);break
    case 464:eq(r.at(-1).value,'Confirmée manuellement');break
    case 462:case 463:case 467:case 473:
      assert.deepEqual(values,['Verso','Recto']);eq(b['Autres occurrences'],n===467?1:0);eq(b.Version,n===467?2:1)
      if(n===473)eq(a.Contrôle,'Réception vérifiée')
      break
    case 465:eq(a.value,d.received);assert.ok(!JSON.stringify(r).includes(d.locker));break
    case 466:eq(b['Retour prévu'],d.due);break
    case 477:assert.deepEqual(values,[d.request,d.checked,'Oui',d.released]);break
    case 478:case 479:eq(b['Suppression automatique'],'Interdite');eq(b.value,'Examiner les exclusions');break
    case 480:eq(a['Minutes depuis détection'],25);break
    case 481:eq(r.length,4);eq(a.value,42);eq(b.value,0);break
    case 482:case 484:eq(a.Largeur,4);eq(a['Préfixe nul'],3);eq(b.value,'Unique');break
    case 485:assert.deepEqual(values,['Déjà repris','Déjà repris','Reprendre','Doublon du lot']);break
    case 486:assert.deepEqual(values,[100000,-1,99999,0]);break
    case 487:eq(r.length,2);assert.ok(r.every(x=>x.value>0&&x.Format==='png'));break
    case 490:eq(c.value,'Aucune');eq(c.Arbitrage,'Fusion');break
    case 492:eq(a['Jours en échec'],11);eq(b['Jours en échec'],3);break
    case 493:eq(sum,after.lots.filter(l=>l.developmentId===file.linkedId&&l.status!=='Inactif').length);assert.ok(c.value>=1);break
    case 494:eq(r.length,1);eq(a.value,0);eq(a['Demandes d’annulation'],1);break
    case 495:assert.deepEqual(values,[1,0,0,1]);break
    case 496:eq(a['Taux (%)'],'Non applicable');break
    case 497:
      eq(r.length,13)
      eq(sum,Number(file.metrics['Reste prévisionnel'].replace(/\D/g,'')))
      assert.ok(r.reduce((s,x)=>s+x['Promesses hors solde'],0)>=30000)
      break
    case 498:eq(r.length,1);eq(a.value,10000);break
    default:assert.fail('Code inattendu '+n)
  }
  await exercise(file,after,post,today)
}

// Une nouvelle opération HTTP, avec relecture des calculs effectivement enregistrés.
async function exercise(file,after,post,today){
  const n=Number(file.originEx.slice(2)),{details:d,linkedId:id,caseType:t}=file
  const eq=assert.equal,amount=x=>Number(String(x).replace(/\s|FCFA/g,''))
  const day=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10)
  async function follow(details,caseType=t,linkedId=id,refusal){
    const r=await post('caseFiles',{caseType,linkedId,stage:'review',details,evidence:'Justificatif du suivi'},'POST',refusal?409:undefined)
    if(refusal){assert.match(r.error,refusal);return}
    const saved=(await post('state?photos=0')).caseFiles.find(x=>x.id===r.id)
    eq(saved.stage,'review')
    assert.deepEqual(saved.metrics,r.metrics)
    return saved.metrics
  }
  switch(n){
    case 443:case 444:{
      const denied=await post('lots/'+Number(d.ids.split(';')[1]),{freeze:null},'PATCH',409)
      assert.match(denied.error,/périmètre contesté/)
      break
    }
    case 446:case 447:case 458:
      await follow({term:d.term,made:today,deadline:day(3),date:today,amount:n===447?1:n===458?108000:90001},'paymentPromise',id,/solde non contesté/)
      break
    case 448:case 449:{
      const m=await follow({term:d.term,scheduled:today},'friendlyReminder')
      eq(amount(m['Dernière promesse à pointer']),n===448?65000:45000)
      eq(amount(m['Montant à relancer']),n===448?35000:80000)
      eq(amount(m['Promesse en retard']),n===448?0:45000)
      break
    }
    case 450:case 451:{
      const m=await follow({...d,result:'Reçu',proof:'Accusé signé'})
      eq(m['Délai depuis le dernier contrôle (jours)'],0)
      eq(m['Remise après échec'],n===450?'Non':'Oui')
      break
    }
    case 452:case 454:case 460:{
      const m=await follow({reference:d.reference,hearing:day(7),appeal:'Non',close:'Non'},'hearingReview')
      if(n===460)eq(m['Délai depuis clôture (jours)'],7)
      else {eq(m['Mandats liés'],1);eq(m['Décisions habilitées'],n===454?1:0)}
      break
    }
    case 453:eq((await follow({...d,hearing:day(8),postponed:day(9)}))['Écart au renvoi (jours)'],3);break
    case 456:eq((await follow({...d,done:today}))['Retard sur échéance initiale (jours)'],5);break
    case 457:case 459:{
      const m=await follow({...d,reference:n===457?d.reference:'Autre opposition',action:'Mainlevée'})
      eq(m['Oppositions actives avant décision'],1)
      eq(m['Après visa sur la pièce entière'],'Vérifier les autres obligations de conservation')
      await post('scanner/scans/'+d.targetScan,undefined,'DELETE',409)
      break
    }
    case 461:case 464:{
      const m=await follow({...d,received:d.received.split(',')[0],confirmedBy:undefined})
      eq(m['Pièces antérieures non représentées'],1)
      eq(m['Confirmations OCR à renouveler'],n===464?1:0)
      break
    }
    case 462:case 463:case 467:case 473:{
      const m=await follow({...d,version:d.version+1,pages:d.pages.split(' ')[0],hashes:d.hashes.split(' ')[0],signed:today})
      eq(m['Faces retirées'],1);eq(m['Faces reprises'],1);eq(m['Nouvelles faces'],0);eq(m['Versions franchies'],1)
      if(n===473)eq(m['Faces issues de la réception'],1)
      break
    }
    case 465:eq((await follow({reference:d.reference,out:today,due:day(5),holder:'Emprunteur'},'originalLoan'))['Jours entre dépôt et sortie'],7);break
    case 466:eq((await follow({loanId:file.id,returned:today,condition:'Bon état'},'originalReturn'))['Avance au retour (jours)'],5);break
    case 477:eq((await follow({request:today,redacted:'Non'}))['Jours depuis la dernière remise'],0);break
    case 478:eq((await follow({...d,duration:300}))['Jours de conservation additionnels'],65);break
    case 479:await follow({...d,duration:300},t,id,/visa de purge est déjà utilisé/);break
    case 480:eq((await follow({...d,time:'15:00',action:'Revue des habilitations'}))['Minutes depuis la précédente mesure'],25);break
    case 481:eq((await follow({...d,rows:46,imported:44}))['Variation des lignes reprises'],4);break
    case 482:case 484:{
      const m=await follow({registry:d.registry,batch:'B-2',rows:'0007,7,0009'},'migrationReplay',after.agency[0].id)
      eq(m['Identifiants exacts déjà affectés'],1);eq(m['Clés à vérifier avant reprise'],1)
      break
    }
    case 485:eq((await follow({...d,done:'0008,0009'}))['Nouveaux imports du lot'],1);break
    case 486:eq(amount((await follow({...d,after:100000,justified:0}))['Variation du solde repris']),1);break
    case 487:{
      const p=await post('properties/'+id)
      await post('properties/'+id,{attachmentRevision:p.attachmentRevision,attachments:p.attachments.filter(x=>x.category==='photo')},'PATCH')
      eq((await follow({...d,documents:0,opened:1}))['Écart de documents restaurés'],-1)
      break
    }
    case 490:await follow({...d,choice:'Locale',merged:undefined},t,id,/décision incompatible/);break
    case 492:eq((await follow({...d,fixed:today}))['Durée cumulée depuis premier échec (jours)'],3);break
    case 493:{
      const lot=after.lots.find(l=>l.developmentId===id&&l.freeze==='Litige')
      await post('lots/'+lot.id,{freeze:null},'PATCH')
      eq((await follow(d))['Variation des gels manuels'],-1)
      break
    }
    case 494:eq((await follow({...d,end:day(-1)}))['Évolution des annulations demandées'],-1);break
    case 495:eq((await follow({...d,start:day(-10)}))['Évolution des dossiers ouverts'],-1);break
    case 496:{
      const m=await follow({cutoff:'2000-01-10'})
      eq(m['Jours entre arrêtés'],9);eq(amount(m['Variation de l’exigible']),0)
      break
    }
    case 497:{
      await post('recoveries',{leaseId:after.leases[0].id,date:today,channel:'Appel',promisedDate:day(15),promisedAmount:5000,status:'Promesse'})
      const m=await follow(d)
      eq(amount(m['Variation des promesses hors solde']),5000)
      eq(amount(m['Variation du reste à percevoir']),0)
      break
    }
    case 498:{
      const activity={date:today,sector:d.sector,entity:d.a,amount:90000,proof:'JA'}
      eq((await follow(activity,'branchActivity'))['Écart journalier à l’autre antenne'],'Relevé correspondant attendu')
      break
    }
  }
}
