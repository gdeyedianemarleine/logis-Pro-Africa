import assert from 'node:assert/strict'

// Vérifier les conséquences du dossier réellement relu après l'application.
export async function verify(file,after,before){
  const {details:d,originEx,linkedId}=file
  const n=Number(originEx.slice(2)),{values:v,summary,title,due}=file.application.result
  const eq=(key,expected)=>assert.equal(v[key],expected,originEx+' · '+key)
  const source=id=>after.caseFiles.find(c=>c.id===id)
  const lot=id=>after.lots.find(l=>l.id===id)
  assert.ok(title.trim()&&summary.trim())
  assert.ok(Object.values(v).every(x=>typeof x==='string'&&x.trim()||Number.isFinite(x)),originEx)
  if(due)assert.match(due,/^\d{4}-\d\d-\d\d$/)
  for(const key of ['payments','contacts','cashboxes','payouts','expenses'])assert.deepEqual(after[key],before[key])
  if(n===312||n===314){
    const members=[linkedId,...(d.others?d.others.split(',').map(Number):[])]
    eq('Lots réservés',members.length)
    eq('Accord signé',d.signature)
    eq('Complément au seuil (FCFA)',0)
    for(const old of before.lots){
      if(!members.includes(old.id)){assert.deepEqual(lot(old.id),old);continue}
      assert.equal(old.status,'Disponible')
      assert.equal(lot(old.id).status,'Réservé')
      assert.equal(lot(old.id).clientId,d.buyer)
      assert.equal(lot(old.id).price,old.price)
      assert.equal(lot(old.id).revision,old.revision+1)
    }
  }else assert.deepEqual(after.lots,before.lots)
  switch(n){
    case 281:eq('Origine','WhatsApp');eq('Campagne','Lagune');break
    case 282:eq('Nombre de demandes',3);assert.match(v['Canaux utilisés'],/WhatsApp.*Appel.*Site/);break
    case 283:eq('Jours avant projet',15);assert.ok(due<d.target);break
    case 284:eq('Minutes ouvrées',75);eq('Minutes de fermeture',30);break
    case 285:eq('Nombre de lots',2);assert.equal(due,d.expires);assert.ok(!JSON.stringify(v).includes('A03'));break
    case 289:eq('Écart (FCFA)',500000);eq('Prix publié (FCFA)',d.published);break
    case 290:eq('Mode','Manuel');assert.ok(due);break
    case 291:case 294:assert.match(v['Étape 1'],/A03/);assert.match(v['Étape 2'],/A04/);break
    case 292:eq('Repère',d.meeting);assert.equal(due,d.date);break
    case 293:eq('Véhicule',d.vehicle);assert.match(v.Créneau,/08:30.*09:30/);break
    case 295:eq('Passages réalisés',0);assert.ok(due);break
    case 296:eq('Photo autorisée','Non');eq('Situation','Contestée');break
    case 297:assert.equal(source(v['Visite initiale']).details.reference,d.previous);break
    case 298:eq('Occurrences',2);eq('Frein','Accès difficile');break
    case 299:eq('Prospects admissibles',1);eq('Canal de relance','Courriel');break
    case 300:eq('Taux de conversion (%)',100);eq('Origine','Apporteur');break
    case 301:case 302:eq('Acquéreur',d.buyer);assert.ok(lot(linkedId).held);break
    case 303:eq('Visa enregistré',file.history.find(h=>h.stage==='approved').stamp);break
    case 304:eq('Jours disponibles',7);assert.equal(due,d.expires);break
    case 305:eq('Encours du client (lots)',2);eq('Limite par client',1);eq('Dérogation',d.visa);break
    case 306:eq('Position actuelle',2);assert.notEqual(v['Premier contact'],d.buyer);break
    case 307:eq('Jours avant échéance',1);assert.equal(due,d.date);break
    case 308:assert.match(v['Issue à échéance'],/Expiration automatique/);break
    case 309:assert.match(v['Issue à échéance'],/Maintenir/);eq('Montant déclaré (FCFA)',250000);break
    case 310:eq('Jours ajoutés',5);eq('Ancienne date',d.previous);assert.equal(due,d.until);break
    case 311:eq('Prix total (FCFA)',12000000);assert.match(v['Prix par lot'],/007/);break
    case 312:eq('Lots réservés',2);break
    case 313:assert.match(summary,/Ne vaut pas reçu/);eq('Complément au seuil (FCFA)',2400000);break
    case 314:eq('Lots réservés',1);eq('Seuil (FCFA)',2400000);break
    case 315:assert.equal(source(v['Verrou cible']).linkedId,d.target);assert.ok(lot(d.target).held&&lot(linkedId).held);break
    case 316:eq('Payeur initial',source(d.source).details.payer);eq('Bénéficiaire proposé',d.newBuyer);break
    case 317:eq('Initiateur','Client');eq('Somme remboursée ici (FCFA)',0);break
    case 318:eq('Initiateur','Agence');eq('Fonds déclarés (FCFA)',250000);eq('Motif',d.reason);break
    case 319:assert.equal(source(v['Offre liée']).details.decision,'Acceptée');assert.ok(lot(linkedId).held);break
    case 320:eq('Contrôle','Incohérence');assert.match(summary,/quarantaine/);break
    case 321:eq('Jours avant expiration',7);assert.equal(due,d.until);break
    case 322:eq('Variation (FCFA)',500000);assert.equal(source(v['Offre antérieure']).details.reference,d.previous);break
    case 323:eq('Net vendeur (FCFA)',11500000);eq('Règlement sous (jours)',30);break
    case 324:eq('Accord signé','Non');break
    case 325:eq('Accord signé','Oui');assert.ok(lot(linkedId).held);break
    case 326:eq('Interlocuteur',d.contact);eq('Office',d.office);break
    case 327:assert.deepEqual(Object.keys(v).filter(k=>k.startsWith('Pièce ')),['Pièce 1','Pièce 2']);break
    case 328:eq('Pièces manquantes',1);assert.match(v['Pièce 1'],/À confirmer/);break
    case 329:eq('Responsable',d.owner);assert.equal(due,d.due);break
    case 330:eq('Conditions ouvertes',0);eq('Justificatif',d.proof);break
    case 331:eq('Défaillances en revue',1);assert.match(summary,/sans confiscation/);break
    case 332:eq('Variation sur estimation (FCFA)',20000);break
    case 333:eq('Mouvement de caisse (FCFA)',0);eq('Fonds tiers (FCFA)',1800000);break
    case 334:eq('Écart (FCFA)',0);break
    case 335:eq('Acte déclaré','À signer');assert.equal(due,d.signature);break
    case 336:eq('Délai de signature (jours)',30);eq('Acquéreur',d.promisedBuyer);break
    case 337:eq('Clôture interne','Non');eq('Mutation déclarée','À vérifier');break
    case 338:eq('Clés',0);eq('Bornes',4);break
    case 339:eq('Solde à examiner (FCFA)',10300000);eq('Avances déduites (FCFA)',1000000);break
    case 340:eq('Formalités restantes',0);eq('Clôture interne','Oui');break
    case 341:eq('Principal initial (FCFA)',10000000);break
    case 342:eq('Nombre de termes',5);assert.match(v['Terme 5'],/2000000 FCFA/);break
    case 343:assert.ok(Date.parse(v['Terme 2'].slice(0,10))-Date.parse(d.first)>=89*86400000);break
    case 344:assert.deepEqual([1,2,3].map(i=>v['Terme '+i].slice(0,10)),d.harvests.split(','));break
    case 345:eq('Dernier terme (FCFA)',2800000);break
    case 346:assert.equal(new Date(Date.parse(v['Terme 2'].slice(0,10))+86400000).getUTCDate(),1);break
    case 347:eq('Frais distincts (FCFA)',150000);eq('Principal ouvert (FCFA)',10000000);break
    case 348:eq('Versements imputés (FCFA)',300000);assert.match(v['Terme 1'],/reste 1700000/);break
    case 349:eq('Total ventilé du client (FCFA)',2000000);eq('Crédit du reçu (FCFA)',0);break
    case 350:eq('Crédit cumulé (FCFA)',500000);assert.ok(due);break
    case 351:eq('Termes soldés',2);assert.equal(due,v['Terme 3'].slice(0,10));break
    case 352:eq('Après simulation (FCFA)',7000000);eq('Principal ouvert (FCFA)',10000000);break
    case 353:eq('Prochain appel','Aucun');eq('Exigible (FCFA)',2000000);assert.ok(due>d.freezeUntil);break
    case 354:eq('Termes conservés',1);eq('Avenant signé',d.signature);break
    case 355:eq('Termes avant',5);eq('Termes proposés',6);eq('Coût proposé (FCFA)',12180000);break
    case 356:eq('Plan remplacé',d.initial);eq('Plan',source(d.target).details.reference);break
    case 357:assert.ok(v['Ancienneté (jours)']>50);eq('Plus ancienne échéance impayée',due);break
    case 358:eq('Remise du dossier (FCFA)',50000);eq('Principal ouvert (FCFA)',9950000);break
    case 359:assert.match(v['Imputation 1'],/007/);assert.match(v['Imputation 2'],/008/);break
    case 360:eq('Principal ouvert (FCFA)',0);eq('Prochain appel','Aucun');assert.ok(!due);break
    default:assert.fail(originEx+' sans assertion')
  }
}
