// Attentes des scénarios de démonstration après application et relecture.
import assert from 'node:assert/strict'

export async function verify(file,after,before){
  const {originEx,details:d,linkedId:id}=file
  const n=Number(originEx.slice(2))
  const {title,summary,values:v,due}=file.application.result
  assert.ok(title.trim()&&summary.trim())
  assert.ok(Object.values(v).every(x=>Number.isFinite(x)||typeof x==='string'&&x.trim()),originEx)
  if(due)assert.equal(new Date(due).toISOString().slice(0,10),due)
  const item=kind=>before[kind].find(r=>r.id===id)
  const eq=(k,amount)=>assert.equal(v[k],amount,originEx+' · '+k)
  for(const kind of ['payments','reconciliations','payouts','expenses','deposits','returns','leases','lots'])
    assert.deepEqual(after[kind],before[kind],originEx+' · mutation interdite '+kind)
  let intervention
  if([383,388,389,390,395].includes(n)){
    const added=after.tickets.filter(t=>!before.tickets.some(x=>x.id===t.id))
    assert.equal(added.length,1)
    intervention=added[0]
    eq('Nº intervention',intervention.id)
    eq('Bon de travail',intervention.reference)
    assert.equal(intervention.propertyId,id)
    assert.equal(intervention.status,'Ouvert')
    assert.ok(intervention.notes.includes('nº '+file.id+' ·'))
    if(n!==383)assert.equal(intervention.leaseId,d.leaseId)
  }else assert.deepEqual(after.tickets,before.tickets)
  switch(n){
    case 361:eq('Marge avance','Contractuelle');eq('Budget d’entrée',600000);break
    case 362:eq('Profil figé','Habitation plafonnée · Profil fictif V1');eq('Budget d’entrée',480000);break
    case 363:eq('Marge avance',0);eq('Écart avance au contrat',0);break
    case 364:eq('Marge dépôt',0);eq('Écart dépôt au contrat',0);break
    case 365:eq('Justificatif',d.receipt);eq('Budget avec avance et dépôt',item('leases').deposit+item('leases').advance+25000);break
    case 366:eq('Imputé en avance',120000);eq('Solde à réclamer',0);assert.equal(due,undefined);break
    case 367:eq('Loyer restant',0);eq('Solde à réclamer',8000);break
    case 368:eq('Loyer net avant reçus',60000);assert.equal(due,'2001-01-17');break
    case 369:{
      const calls=after.rentCalls.filter(c=>c.leaseId===id&&c.month==='2001-01')
      assert.equal(calls.length,1);eq('Appel unique',calls[0].reference);assert.equal(due,calls[0].dueDate);break
    }
    case 370:eq('Pièce d’enregistrement',d.receipt);eq('Jours écoulés depuis la signature',(Date.parse(d.registered)-Date.parse(d.signed))/86400000);break
    case 371:eq('Jours après admissibilité',0);assert.equal(due,d.eligible);break
    case 372:eq('Première période',d.effective.slice(0,7));eq('Variation pour douze mois pleins',60000);break
    case 374:eq('Référence',d.reference);assert.equal(due,item('leases').end);break
    case 375:eq('Réserve locataire',d.tenantNote);eq('Réserve bailleur',d.ownerNote);eq('Volume exploitable',25);break
    case 376:eq('Volume exploitable','Suspendu');eq('Écart à reconstituer',495);break
    case 377:eq('Préavis constaté en jours',27);eq('Décalage en jours',2);break
    case 378:eq('Retenue documentée',0);eq('Usure sans retenue',30000);break
    case 379:eq('Retenue documentée',30000);eq('Preuve',d.proof);break
    case 380:eq('Après fraction 1',d.second);eq('Reste à planifier',0);break
    case 381:eq('Période',d.start+' au '+d.end);eq('Volume par jour',5);break
    case 382:eq('Volume partagé',150);eq('Excès sur seuil',0);break
    case 383:eq('Excès sur seuil',50);assert.equal(intervention.category,'Plomberie');assert.ok(intervention.title.includes(d.meter));break
    case 384:eq('Part occupée',12000);eq('Jours occupés',12);break
    case 385:eq('Jours vacants',18);eq('Part non réaffectable',18000);break
    case 386:eq('Solde après provisions',-3000);eq('Crédit pour prochain relevé',3000);break
    case 387:eq('Part de ce bien',5001);eq('À ventiler sur les autres biens',5000);eq('Biens desservis',2);break
    case 388:assert.match(intervention.title,/Palmiers \/ A \/ RDC \/ 02/);break
    case 389:assert.equal(intervention.priority,'Urgente');assert.equal(due,d.reported);break
    case 390:assert.ok(intervention.notes.includes(d.slot));break
    case 391:eq('Dépassement autorisé',5000);eq('Accord',d.approval);break
    case 392:eq('Avance consommée',15000);eq('Solde fournisseur proposé',30000);break
    case 393:eq('Service fait','Accepté');eq('Part admise',45000);break
    case 394:eq('Part suspendue',5000);eq('Part locative justifiée',40000);break
    case 395:assert.ok(intervention.notes.includes('garantie '+d.prior));break
    case 396:eq('Dommages cumulés',280000);eq('Reste commun',60000);break
    case 397:eq('Rapport','À obtenir');assert.ok(due);break
    case 398:eq('Reste sur ce logement',30000);eq('Indemnités cumulées',110000);break
    case 399:eq('Durée continue',13);assert.equal(Date.parse(due)-Date.parse(d.end),86400000);break
    case 402:eq('Nombre de pièces et billets',3);eq('Total physique',30000);eq('Écart à expliquer',0);break
    case 403:eq('Reçus opérateur du jour',before.payments.filter(p=>p.date===item('payments').date&&p.method===d.operator).length);break
    case 404:assert.ok(v['Clé de collecte'].includes('/'+d.wallet.toUpperCase()+'/'));break
    case 405:eq('Frais du compte à la date du retour',d.fees);eq('Nouveau flux',0);break
    case 406:eq('Montant à pointer',item('payments').amount);eq('Nature','Capture client');break
    case 407:assert.match(v.Provenance,/Ed25519 vérifiée/);eq('Nouveau flux',0);break
    case 408:eq('Pièce initiale',item('payments').receipt);eq('Nouveau flux',0);break
    case 409:eq('Retard en jours',1);eq('Nouveau flux',0);break
    case 410:eq('Pièces divergentes',1);eq('Justificatifs examinés',2);break
    case 411:eq('Net du retour',d.gross-250);eq('Frais du compte à la date du retour',250);break
    case 412:eq('Montant en attente',item('payments').amount);eq('Relance après rejet',0);break
    case 413:eq('Relance après rejet',item('payments').amount);eq('Preuve de banque',d.bankProof);break
    case 414:{
      const payment=before.payments.find(p=>p.id===v.Paiement)
      eq('Reçu proposé',payment.receipt);eq('Écart à contrôler',0);assert.equal(payment.method,'Virement');break
    }
    case 417:eq('Total à pointer pour la journée',50000);eq('Produit comptabilisé',0);break
    case 419:eq('Crédit trésorerie proposé',v['Débit proposé 467100']+v['Débit proposé 706100']);assert.notEqual(v['Période close'],v['Période corrective']);break
    case 420:eq('Autres fractions',5000);eq('Disponible après demandes',0);break
    case 423:eq('Total des mouvements',200000);eq('Solde',0);break
    case 424:eq('Lignes mappées',3);assert.match(v.Plan,/MANDANTS → 467100/);break
    case 425:eq('Créance d’honoraires',24000);eq('Part mandant avant charges',276000);break
    case 426:eq('Montant à rapprocher avec dépôt',400000);eq('Part mandant avant charges',276000);break
    case 427:eq('Montant fiscal indicatif',2400);assert.ok(v['Barème documenté'].includes(d.source));break
    case 428:eq('Dépenses imputées',36000);eq('Journal rapproché cumulé',v['Libre après réserves']-d.opening);break
    case 429:eq('Réserve finale',20000);eq('Libre après réserves',d.opening+v['Journal rapproché cumulé']-20000);break
    case 430:eq('Réserve finale',18000);eq('Libre après réserves',d.opening+v['Journal rapproché cumulé']+12000);break
    case 431:eq('Montant cumulé',240001);assert.match(v['Parts et montants'],/144001.*96000/);break
    case 433:eq('Nombre de biens',2);assert.equal(v['Détail par immeuble'].match(/Bien nº/g).length,2);break
    case 434:eq('Destinataire',id);eq('En préparation',96000);break
    case 435:assert.notEqual(file.preparedBy,file.approvedBy);eq('Contrôleurs',file.preparedBy+' / '+file.approvedBy);break
    case 436:eq('À reprendre',96000);eq('Lettré',96000);eq('Lignes distinctes',2);break
    case 437:eq('Lettré',96000);eq('Lignes distinctes',1);eq('En préparation',0);break
    case 438:eq('Solde simulé',d.opening+v['Mouvement hors ouverture']-d.requested);break
    case 439:eq('Reçus conservés',before.payments.filter(p=>p.date.startsWith(d.date.slice(0,7))).length);assert.ok(v['Montant historique']>0);break
    case 440:eq('Coût total suivi',22000000);eq('Marge sur cessions',v['Prix de cession']-8000000);break
    default:assert.fail('Cas financier sans assertion '+originEx)
  }
}
