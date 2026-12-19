# Côte d’Ivoire · Revue documentaire et écarts du logiciel 3.0.8

**État au 19 décembre 2026, date de l’environnement de revue.** Cette note sert à préparer les vérifications du responsable d’agence, de son conseil et de son expert-comptable. Elle ne délivre aucun avis de conformité. Les constats portent sur les fichiers du projet dans leur état de travail.

## Portée de la recherche

Le cahier fourni *LOGIS PRO AFRICA · Extension agence et foncier*, proposition 2.1 du 19 décembre 2026, section 4, donne des pistes documentaires. Les pièces jointes contiennent un cahier et ses déclinaisons, sans exemplaire officiel des lois. Le 19 décembre, le relais réseau a refusé les connexions HTTPS vers les portails institutionnels ci-dessous avec `CONNECT 403`, y compris lors du second essai. Les pages et les textes consolidés n’ont donc pas pu être lus. Ce refus du relais ne renseigne pas sur la disponibilité des sites pour le public.

**Statut des références.** Les dates et articles ci-dessous sont des repères de recherche à contrôler sur les éditions officielles, amendements et dispositions transitoires inclus. Aucun extrait n’est présenté comme vérifié. La date de consultation effective, la version en vigueur et le numéro de publication restent à renseigner. Les constats logiciels sont reliés au code pour permettre leur vérification indépendamment de cette recherche.

## Textes et sources à rapprocher des dossiers

| Dossier | Références à retrouver | Vérifications à documenter et points d’accès institutionnels |
|---|---|---|
| Bail à usage d’habitation | Loi ivoirienne n° 2019-576 du 26 juin 2019 instituant le Code de la construction et de l’habitat. Repérer les dispositions sur le bail d’habitation, l’avance, le dépôt, la quittance et la restitution. Numérotation précise à confirmer. | Vérifier l’usage réel du local, le régime du contrat, les formalités et les justificatifs. [Fiche Service public citée au cahier](https://servicepublic.gouv.ci/accueil/detaildemarcheparticulier/2/432/100) · [Ministère de la Construction](https://construction.gouv.ci/) · [DGI](https://www.dgi.gouv.ci/) |
| Bail à usage professionnel | Acte uniforme OHADA portant sur le droit commercial général, adopté le 15 décembre 2010. Le modèle du projet cite les articles 101 à 134, notamment 116, 123 et 133. | Confronter le champ d’application, la révision, le renouvellement et les conditions de résiliation avec le texte applicable. [OHADA · actes uniformes](https://www.ohada.org/actes-uniformes/) |
| Foncier urbain et lotissements | Loi n° 2020-624 du 14 août 2020 instituant le Code de l’urbanisme et du domaine foncier urbain. Rechercher la version modifiée et les textes d’application relatifs aux lotissements, à l’ADU et à l’ACD. Articles non identifiés dans les documents disponibles. | Le cahier renvoie à une communication concernant les nouveaux lotissements approuvés depuis 2023. Confirmer la date de l’approbation, le périmètre et les mesures transitoires dossier par dossier. [Communication gouvernementale sur l’ADU](https://www.gouv.ci/actualite/attestation-de-droit-dusage-coutumier-le-document-est-delivre-sur-les-lotissements-nouveaux-approuves-depuis-2023-ministere-2393) · [Consultation SIGFU](https://sigfu.gouv.ci/parcelles) |
| Foncier rural | Loi n° 98-750 du 23 décembre 1998 relative au domaine foncier rural, dans sa rédaction applicable. Articles 1 et 4 à examiner, notamment pour les titulaires et la distinction entre constatation des droits coutumiers et immatriculation. | Identifier la parcelle, la qualité du demandeur, l’enquête, le procès-verbal signé, la publicité effective, les oppositions et leurs suites. [AFOR · certificat foncier](https://www.afor.ci/public/index.php/procedures/certificat-foncier) |
| Données personnelles | Loi n° 2013-450 du 19 juin 2013 relative à la protection des données à caractère personnel. Vérifier en priorité les articles 5 et 7 sur les formalités, les articles 14 et suivants sur les principes de traitement et l’article 26 sur les transferts. | Déterminer la formalité applicable à chaque finalité, aux scans d’identité, aux destinataires, à l’hébergement distant et aux transferts éventuels. [ARTCI](https://www.artci.ci/) · [Communiqués de l’ARTCI mentionnés au cahier](https://artci.ci/communique-de-presse-2/) |
| Comptabilité de l’agence et fonds de tiers | Acte uniforme OHADA relatif au droit comptable et à l’information financière, adopté le 26 janvier 2017, et SYSCOHADA annexé. Examiner les articles 17, 19, 20, 22 et 24 pour l’organisation des écritures, les livres, les corrections, les traitements informatisés et la conservation. | Faire déterminer le référentiel et les obligations propres à l’entité. Vérifier séparément le régime fiscal, les textes et l’éligibilité à la facturation normalisée électronique. [OHADA](https://www.ohada.org/) · [Direction générale des impôts](https://www.dgi.gouv.ci/) |

## Écarts observables et vérifications de recette

### 1. Baux et reçus

- [Validation des baux dans le serveur](../server.mjs) applique au résidentiel deux comparaisons distinctes contre deux mois de loyer, l’une pour le dépôt et l’autre pour l’avance. [L’assistant de configuration](../public/logis-setup-wizard.js) présente des valeurs modifiables. Comparer les réglages de l’agence, les règles effectivement appliquées par le serveur et le document généré, notamment pour un usage mixte.
- [Les modèles de contrats](../public/contracts.js) comportent des mentions affirmatives et des références à l’AUDCG. [La configuration initiale](../licensing.mjs) a été corrigée pour retirer la mention générale de conformité des nouveaux modèles. Le contrôle du bail porte sur deux montants. Examiner les anciens pieds de page enregistrés et les modèles personnalisés avant diffusion. Faire relire les clauses de résiliation, de mandat et les délais avant utilisation.
- [Les loyers](../public/loyers.js) distinguent le reçu partiel et la quittance selon le solde. Vérifier un versement partiel, son complément, la réimpression et un chèque rejeté. Distinguer l’émission de la pièce, le rapprochement et la disponibilité pour le mandant. L’existence d’un reçu ne démontre pas l’enregistrement du bail auprès de la DGI.

### 2. Terrain, lotissement et opposition

- [Les contrôles fonciers](../public/cases-land.js) rapprochent les références saisies. La recherche SIGFU, l’acte, le visa du géomètre et la preuve de levée d’une opposition nécessitent un examen externe. L’ADU et l’ACD sont instruits séparément. Conserver l’origine et la date des recherches, y compris un résultat divergent ou absent.
- [La disponibilité du lot](../public/land-rules.js) dépend notamment des champs du mandat, du plan et du gel. Un lot sans gel enregistré peut avoir une opposition hors système. Comparer les numéros déclarés au plan contrôlé, relever les unités recoupées et vérifier leur exclusion de la vente. Un avis interne sur le contour ne vaut pas bornage professionnel.
- Dans le parcours rural, distinguer l’enquête, le certificat et l’immatriculation. [Le diagnostic de dossier](../public/conformite.js) lit seulement les fiches accessibles. Un contrôle manquant dans cette vue ne démontre pas l’absence d’une pièce dans les archives de l’agence.

### 3. Données, copies et sauvegardes

- [Le module de politique interne](../rgpd.mjs) enregistre des consentements et prévoit des limites techniques de conservation. Le libellé RGPD ne démontre ni l’applicabilité du droit européen ni l’accomplissement des formalités ivoiriennes. Vérifier le fondement du traitement, les notices, habilitations, journaux, prestataires et lieux de stockage, y compris les copies hors ligne.
- [La purge documentaire](../document-purge.mjs) vérifie certaines associations et oppositions sur les scans identifiés. Tester une preuve sous gel, deux oppositions indépendantes et la levée d’une seule. Vérifier aussi les exports et les restaurations depuis [les sauvegardes](../backup.mjs). La suppression d’une image active ne démontre pas l’effacement de toutes ses copies. Éviter toute purge automatique fondée sur une durée globale non validée.

### 4. Comptabilité et reversements

- [Le rapport comptable](../accounting.mjs) ventile les loyers, honoraires et fonds de tiers. Les écritures du rapport sont calculées à partir des opérations. L’équilibre des colonnes ne prouve pas à lui seul la tenue de livres définitifs, la clôture irréversible ou la conservation des justificatifs. Contrôler les écritures rétroactives, les reprises et la reconstitution des soldes après restauration.
- [Le contrôle de reversement](../finance.mjs) vérifie le rapprochement et le disponible enregistré. Les réserves ou litiges seulement déclarés dans [les fiches internes](../public/cases-finance.js) doivent être rapprochés de ce disponible avant tout ordre réel. Confronter le compte auxiliaire, le relevé bancaire, la ventilation par immeuble et la preuve du virement.
- Le calcul indicatif de TVA sur honoraires dans [le rapport](../accounting.mjs) utilise 18 %. Ne pas en déduire un taux applicable à l’agence. Vérifier la base, la date, les exonérations et le statut fiscal avec l’expert-comptable. [L’export CSV](../public/accounting.js) et un reçu de loyer ne constituent aucune preuve de transmission ou d’acceptation par une plateforme fiscale.

## Preuves à recueillir avant décision

Pour chaque point retenu, inscrire au registre l’entité, la catégorie de dossier, la référence exacte du texte consolidé, l’article et sa date d’effet, la référence de la pièce contrôlée, le responsable, le résultat, les réserves et la date de réexamen convenue. Conserver les justificatifs dans un espace habilité. Éviter les numéros de pièces d’identité et secrets dans les observations.

Les scénarios de [contrôle financier](../individual-finance.test.mjs), de [mutation du bailleur](../owner-transfer.test.mjs), de [foncier](../cases-land.test.mjs) et de [diagnostic](../conformite-diagnostic.test.mjs) vérifient le comportement logiciel. Leur réussite ne remplace pas la revue des textes, des actes et des pratiques réelles.
