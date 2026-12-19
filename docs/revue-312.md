# Côte d’Ivoire · revue ciblée 3.0.12

**19 décembre 2026 · Décision proposée à la direction** — poursuivre les essais avec des dossiers fictifs. Réserver l’emploi des modèles contractuels, le traitement de pièces réelles et les déclarations fiscales à une décision documentée pour chaque usage. Aucune conformité juridique n’a été établie par cette revue.

## Sources et niveau de preuve

Les deux nouvelles tentatives de consultation des [22 adresses institutionnelles recensées](conformite-311.md#journal-de-recherche-institutionnelle) ont donné, pour chaque adresse, `CONNECT 403` au relais réseau et `000` pour la réponse de destination. Aucun contenu officiel n’est parvenu à l’environnement de travail. Cela ne permet de conclure ni sur l’état des sites ni sur le droit en vigueur. Les fichiers HTML, CSV et Markdown fournis portent sur les exigences métier. La section 4 du cahier 2.1 énumère les vérifications attendues. Elle ne contient pas les textes officiels consolidés.

Les observations ci-dessous viennent du code inspecté et des essais locaux. Les références juridiques sont des **pistes de recherche**. Aucun numéro d’article ou délai des modèles n’a été confirmé auprès d’une autorité.

## Écarts observés et cas à rejouer avant usage

### Bail, dépôt et avance · EX361 à EX365

Le [serveur](../server.mjs#L514) compare séparément dépôt et avance au double du loyer pour les types classés résidentiels. Le [classement](../public/property-layout.js#L5) écartait « Commerce » et « Immeuble ». Lors de la lecture initiale, le [générateur de contrat](../public/contracts.js#L493) choisissait le modèle professionnel uniquement pour « Commerce ». Un dossier de type « Immeuble » pouvait donc, s’il atteignait le générateur, recevoir un modèle d’habitation sans avoir subi ce contrôle serveur. Cette version aligne la règle de l’API sur le contrat d’habitation pour « Immeuble ». Le [test d’intégration](../integration.test.mjs#L1473) démontre le refus de chacun des deux montants dépassant le plafond d’un franc et l’acceptation à la limite. Cela ne détermine pas le régime légal des immeubles mixtes. Le type « Commerce » est réservé au parcours professionnel.

**Recette proposée.** Pour un loyer fictif de 100 000 FCFA, essayer un dépôt et une avance de 200 000 chacun, puis porter une seule valeur à 200 001, à tour de rôle. Comparer l’API et l’édition sur logement, commerce et immeuble. Faire examiner l’usage réel et la destination mixte. Vérifier que le montant promis au bail ne se confond pas avec la somme reçue en caisse.

Le [modèle d’habitation](../public/contracts.js#L352) contient des clauses préremplies de reconduction, assurance et congé, dont des préavis de trois et six mois à la clause 9. Le [mandat](../public/contracts.js#L304) propose un reversement au plus tard le 10 du mois suivant. Ces valeurs observées dans le modèle sont à examiner avant signature, y compris leurs exceptions et la faculté de les convenir. Rechercher le texte applicable de la loi n° 2019-576 auprès de la [Construction](https://construction.gouv.ci/) et du [Secrétariat général du Gouvernement](https://www.sgg.gouv.ci/), puis l’AUDCG auprès de l’[OHADA](https://www.ohada.org/actes-uniformes/) selon l’activité.

### Justificatif du loyer · EX413 à EX416

Le [rendu du justificatif](../public/loyers.js#L622) distingue solde nul, paiement partiel et chèque rejeté. Lors de la revue initiale, le [portail locataire](../public/logis-portals.js#L304) retenait aussi les paiements partiels tandis que le [bouton](../public/logis-portals.js#L519) portait le libellé « Quittance ». La correction 3.0.12 emploie désormais « Justificatif ». Le [test du portail](../tenant-portal.test.mjs) vérifie qu’un clic transmet l’identifiant du paiement partiel au lecteur, sans afficher les chèques rejetés ni les règlements d’un autre bail. Il ne simule pas une impression physique.

**Recette proposée.** Sur une échéance de 100 000 FCFA, encaisser 40 000 puis 60 000 par chèque. Contrôler le reçu de 40 000 et son reste dû de 60 000, le justificatif soldé, puis le rejet du chèque et la réouverture du solde. Comparer historique, portail, duplicata, vérification de la référence et journal. Conserver les quatre états expurgés et obtenir un avis sur les mentions obligatoires. Mobile Money demeure désactivé.

### Identité et copies · EX461 à EX480

La [configuration initiale](../scanner-service.mjs#L14) prévoit la conservation de l’image et une session de 15 minutes. L’[extraction distante](../scanner-service.mjs#L259) peut envoyer une image à Gemini si le mode `cloud_ai` et une clé sont configurés. Le réseau local entre téléphone et PC ne préjuge donc pas du trajet ultérieur de l’image. La [purge ciblée](../document-purge.mjs#L55) vérifie visa, gels, empreintes et liens, puis contrôle la disparition de la ligne du scanner. Cet essai ne démontre pas l’effacement des sauvegardes, caches de terminaux ou copies restaurées.

**Recette proposée.** Utiliser une pièce fictive identifiable. Comparer avec et sans conservation de l’image, vérifier les champs OCR encore présents, révoquer la session et tester les accès par rôle. Rechercher les copies après restauration isolée. Avant toute transmission réelle, identifier les prestataires, lieux de traitement, finalités, justification, durées et mesures d’exercice des droits. Rechercher la loi n° 2013-450 et ses formalités auprès de l’[ARTCI](https://www.artci.ci/) et de l’[Autorité de protection](https://www.autoritedeprotection.ci/).

### Lotissement et inscription du titulaire · EX165, EX177, EX179, EX337

Les [contrôles de lot](../server.mjs#L544) examinent notamment doublons, surfaces, gel et évolution du plan. L’[inscription interne](../land-transfer.mjs#L6) requiert un visa distinct, réexamine les pièces et modifie le titulaire enregistré dans l’agence. L’opération ne délivre aucun titre administratif et ne démontre pas l’authenticité des actes.

**Pièces à obtenir.** Documenter le régime urbain ou rural et les dates d’effet avant d’appliquer une procédure. Pour un lot urbain, rapprocher plan approuvé, lot, îlot, charges et oppositions avec une consultation datée du [SIGFU](https://sigfu.gouv.ci/parcelles). Distinguer l’ADU et l’ACD et vérifier le régime transitoire auprès de la [Construction](https://www.construction.gouv.ci/). Pour une parcelle rurale, faire examiner enquête, certificat et suites auprès de l’[AFOR](https://www.afor.ci/public/index.php/procedures/certificat-foncier). Rechercher selon le dossier les versions applicables des lois n° 2020-624 et n° 98-750.

### Comptabilité, fiscalité et reversement · EX419, EX432, EX439

Le [moteur comptable](../accounting.mjs#L500) arrondit à l’unité une estimation de 18 % des commissions. L’[état imprimé](../public/accounting.js#L161) la présente comme indicative. Une commission de 10 000 FCFA donne donc 1 800 FCFA selon cette formule. Le régime de l’agence, la période, l’assiette, les éventuelles exonérations et les exigences de facturation restent à déterminer auprès de la [DGI](https://www.dgi.gouv.ci/). Rapprocher séparément le journal, les justificatifs, le compte du mandant et le reversement, puis soumettre les correspondances de comptes à l’expert-comptable au regard de l’AUDCIF et du SYSCOHADA. Une balance équilibrée ne suffit pas à établir la validité d’une déclaration.

## Résultats reproductibles et décision

Sous Node.js 24.22.3 depuis la racine, les sept fichiers ci-dessous ont donné **45 tests réussis, aucun échec, aucun test ignoré**.

```sh
node --test --test-reporter=spec conformite-diagnostic.test.mjs land-transfer.test.mjs document-purge.test.mjs scanner-service.test.mjs finance.test.mjs finance-periods.test.mjs tenant-portal.test.mjs
```

Les scénarios portent notamment sur le diagnostic de dossiers, la mutation interne à deux responsables, les gels de purge, l’expiration d’une session, les rejets de chèques et le disponible du mandant. Les cas proposés plus haut restent à rejouer sur les interfaces et appareils cibles. Aucun essai sur appareil physique, dépôt auprès d’une administration ou contrôle de pièces authentiques n’a eu lieu dans cette revue.

Dans le [registre de décision](Revue-500-v311.csv), joindre à chaque usage la référence officielle obtenue, son article et sa version, ses dates d’effet et de consultation, les exceptions, la preuve expurgée de recette et l’avis daté du responsable. Laisser les décisions en attente tant que ces éléments manquent.
