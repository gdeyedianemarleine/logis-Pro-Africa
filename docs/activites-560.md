# Activités des agences et registre cadastral

## Tableau de bord

Sur le tableau de bord de l’agence, le bloc du service affiche le rôle, les modules accessibles et les raccourcis. « Toutes mes activités » ouvre le catalogue filtré. Rechercher un code tel que EX305, un mot du titre ou du critère. Le registre cadastral se trouve aussi dans Lots. Le tableau de bord de gestion des abonnements du superadministrateur reste séparé.

Les 500 références EX occupent 25 modules. 429 entrées ouvrent 177 formulaires de contrôle dont certains couvrent plusieurs critères. Les 71 autres entrées orientent vers 24 familles d’outils, pages ou sélecteurs. Le nombre d’entrées ne mesure ni le nombre de traitements indépendants ni les critères acceptés par l’agence. Le catalogue provient des sources du dépôt et se régénère avec `node scripts/generate-ex-catalog.mjs`.

Le service choisi par l’agence filtre les activités de location, de foncier et les actions communes. Le mode transaction seule est traité comme foncier. Les activités de la direction gardent la règle de contrôle du serveur. Seuls les responsables et superadministrateurs habilités peuvent préparer et viser les dossiers. Un préparateur ne peut pas viser son propre dossier. Les restrictions de compte peuvent réduire les accès. Les restrictions de présentation ne constituent pas une barrière de sécurité.

## Historique et données

Le champ facultatif `caseFiles.originEx` porte le code à l’origine des nouveaux dossiers ouverts depuis le catalogue. Le serveur vérifie son association au type de contrôle, puis interdit toute substitution. La recherche dans Contrôles métier retrouve ce code. Deux activités qui utilisent un même formulaire retrouvent ainsi leurs propres dossiers. Les anciens dossiers et ceux créés directement sans code restent accessibles avec l’indication « Origine non renseignée ». Le code ne certifie pas que le critère a été validé.

Les tables SQLite `geo_register` et `geo_vault` sont créées de façon additive. Le coffre conserve les originaux déposés volontairement, avec rattachements multiples. Relire les [modalités et quotas](geo-vault.md) avant reprise. Tester sauvegarde et restauration sur une copie isolée. Les manifestes anciens ne permettent pas de reconstruire les octets. Aucun effacement ni reclassement automatique des archives. Aucun transfert de données de production pour ces essais.

## Contrôles approfondis

- GEO045 et GEO049 couvrent la qualification des polylignes DXF et les copies expurgées d’images ou PDF. Voir [Pièces](geo-files.md). Le contrôle des zones masquées reste humain.
- GEO047 et GEO048 gèrent l’original unique lié à plusieurs lots et la file privée des originaux non rattachés.
- GEO056 gèle la diffusion interne et suit les confirmations par annonce. Voir [Retraits](geo-withdraw.md). Les plateformes externes ne sont pas pilotées.
- GEO057 conserve les relevés concurrents, leur reprise chiffrée et la justification de l’arbitrage. Voir [Conflits](geo-conflict.md). Un relevé ou un visa interne ne remplace pas une certification cadastrale.
- Les essais de [location et comptabilité](finance-chapitre-8.md) portent sur les avances, dépôts, soldes, rapprochements, rejets, reversements, indivision et clôtures. Les paiements Mobile Money restent désactivés.

## Reproduire les preuves

Utiliser Node 24, Chromium et Playwright sur un poste de test. Préparer un répertoire « sources » avec les deux documents LOGIS_PRO_AFRICA_Suivi_560.csv et LOGIS_PRO_AFRICA_Foncier_560.md. Le répertoire « campagne » doit être nouveau.

```sh
export CHROMIUM_PATH=/usr/bin/chromium GEO_BROWSER=1
export EX_EVIDENCE="$PWD/../sources/access.json"
node --test --test-reporter=spec scripts/activities-api.test.mjs scripts/geo560-api.test.mjs > ../sources/api2.log
node scripts/recette-500.mjs ../campagne
python3 scripts/matrice-560.py ../campagne ../sources
```

Les tests d’ouverture vérifient les champs des formulaires et le passage vers les écrans ou sélecteurs. L’API rejette la soumission des 429 dossiers sans justificatif puis sans détails, vérifie que la révision initiale reste intacte et relit les 429 brouillons après redémarrage. Le test des rôles utilise des comptes locaux en mode mixte. Les 27 combinaisons de rôle et service du fichier access.json sont des simulations du filtrage. Les preuves nommées dans la matrice précisent les opérations réellement exercées. Les essais physiques et les validations en agence restent à recueillir.
