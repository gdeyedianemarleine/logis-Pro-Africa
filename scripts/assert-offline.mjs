// Vérifications métier sur les dossiers réels préparés par fixtures-offline.
import assert from 'node:assert/strict'

export async function verify(file,after,before){
  const {details:d,originEx,linkedId}=file
  const {values:v,due,title,summary}=file.application.result
  const n=Number(originEx.slice(2))
  const eq=(label,expected)=>assert.equal(v[label],expected,originEx+' · '+label)
  const francs=label=>{
    assert.match(v[label],/FCFA$/)
    return Number(v[label].replace(/[^\d-]/g,''))
  }
  assert.ok(title.trim()&&summary.trim()&&Object.keys(v).length>1)
  assert.ok(Object.values(v).every(x=>Number.isFinite(x)||typeof x==='string'&&x.trim()))
  if(due)assert.match(due,/^\d{4}-\d{2}-\d{2}$/)
  const output=JSON.stringify(file.application.result)
  for(const field of ['locker','hashes','proof','targetDigest','counsel','holder','agent','local','remote','merged']){
    if(d[field])assert.equal(output.includes(d[field]),false,'Champ privé exposé · '+field)
  }
  for(const kind of ['contacts','properties','payments','reconciliations','recoveries','leases','payouts','expenses']){
    assert.deepEqual(after[kind],before[kind],originEx+' · '+kind)
  }
  if(n!==441)assert.deepEqual(after.lots,before.lots)
  switch(n){
    case 441:{
      const previous=before.lots.find(l=>l.id===linkedId)
      const frozen=after.lots.find(l=>l.id===linkedId)
      assert.ok(!previous.freeze)
      assert.equal(frozen.freeze,'Litige')
      assert.equal(frozen.status,'Disponible')
      assert.equal(frozen.price,previous.price)
      assert.deepEqual(after.lots.filter(l=>l.id!==linkedId),before.lots.filter(l=>l.id!==linkedId))
      eq('Gel en vigueur',frozen.freeze)
      eq('Dossiers à confronter',2)
      break
    }
    case 442:case 443:case 444:{
      const ids=d.ids.split(';').map(Number)
      const lots=after.lots.filter(l=>ids.includes(l.id))
      assert.ok(lots.every(l=>l.freeze&&l.developmentId===linkedId))
      eq('Lots immobilisés',ids.length)
      eq('Surface cumulée en m²',lots.reduce((s,l)=>s+l.area,0))
      if(n===443){eq('Bornes à vérifier',2);assert.match(title,/limite contestée/)}
      if(n===444){eq('Visite nécessaire','Oui');assert.equal(due,d.visit)}
      break
    }
    case 445:eq('Décision','Programmée');assert.equal(francs('Principal à relancer'),75000);assert.equal(due,d.scheduled);break
    case 446:eq('Retard en jours',31);eq('Tranche actuelle','31 à 60 jours');break
    case 447:eq('Décision','Annulée');assert.ok(!due);assert.equal(francs('Principal à relancer'),0);break
    case 448:case 449:{
      const debt=n===449?80000:100000
      assert.equal(francs('Dette rapprochée'),debt)
      assert.equal(francs('Promesse encore exigible'),n===449?45000:65000)
      assert.equal(francs('Part non couverte par la promesse'),35000)
      eq('Retard de la promesse en jours',n===449?1:0)
      assert.equal(due,d.deadline)
      break
    }
    case 450:case 451:eq('Remise prouvée','Non');eq('Envoi automatique','Non');eq('Nouvelle tentative',n===451?'Oui':'Non');break
    case 452:case 454:eq('Accès au logiciel accordé','Non');eq('Décisions consignées',n===454?1:0);break
    case 453:eq('Report en jours',15);eq('Date initiale',d.hearing);assert.equal(due,d.postponed);break
    case 455:eq('Clôture envisageable','Non');assert.match(title,/Recours ouvert/);assert.ok(due<d.postponed);break
    case 456:eq('Clauses échues',1);eq('Retard maximal en jours',5);assert.equal(due,d.deadline);break
    case 457:case 459:eq('Oppositions actives',1);eq('Pièce supprimée','Non');eq('Mainlevées distinctes',n===459?1:0);break
    case 458:assert.equal(francs('Principal à relancer'),90000);assert.equal(francs('Frais séparés du loyer'),18000);break
    case 460:
      eq('Archive interne',d.original)
      eq('Révision de clôture',3)
      assert.deepEqual(after.caseFiles.find(f=>f.id===d.original),before.caseFiles.find(f=>f.id===d.original))
      break
    case 461:eq('Pièces de base','Titre et Acte de vente');eq('Hors liste',0);break
    case 462:case 463:case 467:case 473:
      eq('Faces relues',2)
      eq('Ordre vérifié','1 verso · 2 recto')
      eq('Versions conservées',n===467?2:1)
      eq('Dossiers réutilisant une face',n===467?1:0)
      eq('Réception en ligne contrôlée',n===473?'Oui':'Sans objet')
      break
    case 464:eq('Référence contrôlée manuellement','Oui');eq('Pièces obligatoires',2);break
    case 465:eq('À récupérer',0);eq('Prêts enregistrés',0);break
    case 466:eq('Retour attendu',d.due);eq('À récupérer',1);assert.equal(due,d.due);break
    case 477:eq('Instruction en jours',2);eq('Délai après vérification en jours',3);eq('Envoi effectué par le registre','Non');break
    case 478:case 479:eq('Suppression effectuée','Non');eq('Jours restants',0);assert.ok(due>=v['Réexamen théorique']);break
    case 480:eq('Première réponse en minutes',25);eq('Interventions enregistrées',1);break
    case 481:eq('Registres rapprochés',2);eq('Lignes justifiées',42);break
    case 482:case 484:eq('Zéros initiaux',3);eq('Correspondances sur ce propriétaire',1);eq('Fiche de correspondance',file.id);break
    case 485:eq('Positions à reprendre','3');eq('À traiter',1);eq('Lignes à ignorer',3);break
    case 486:assert.equal(francs('Solde source corrigé'),d.after);eq('Bascule effectuée','Non');break
    case 487:eq('Contenus distincts',2);eq('Fichiers relus',2);assert.ok(v['Volume décodé en octets']>0);break
    case 490:eq('Choix visé','Fusion');eq('Caractères de la solution',d.merged.length);break
    case 492:eq('Âge en jours',11);eq('Postes concernés',2);assert.notEqual(v['Prochain dossier'],file.id);break
    case 493:
      eq('Périmètre actif',after.lots.filter(l=>l.developmentId===linkedId&&l.status!=='Inactif').length)
      assert.ok(v['Exclus sans double décompte']>=1)
      assert.equal(v['Lots mobilisables']+v['Exclus sans double décompte'],v['Périmètre actif'])
      break
    case 494:eq('Lots avec acte',0);eq('Demandes à contrôler',1);eq('Jours par vente','Non applicable');break
    case 495:eq('Mutations closes',1);eq('Délai moyen en jours',15);eq('Dossiers à relancer',1);eq('Ancienneté maximale en jours',20);break
    case 496:eq('Taux à la date demandée','Non applicable');eq('Baux à rapprocher',0);break
    case 497:
      assert.equal(francs('Total attendu'),['Jours 1 à 30','Jours 31 à 60','Jours 61 à 90'].reduce((s,k)=>s+francs(k),0))
      assert.ok(francs('Promesses hors total')>=30000)
      assert.equal(francs('Total attendu'),Number(file.metrics['Reste prévisionnel'].replace(/\D/g,'')))
      break
    case 498:eq('Jours retenus',1);eq('Jours où A dépasse B',1);assert.equal(francs('Écart total A moins B'),10000);break
    default:throw Error('Vérification non définie '+originEx)
  }
}
