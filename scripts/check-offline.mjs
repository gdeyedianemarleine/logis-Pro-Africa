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
}
