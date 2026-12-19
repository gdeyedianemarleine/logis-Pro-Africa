# Vérifications locales des 500 exigences historiques

Cette campagne complète les tests de règles et la matrice du catalogue. Elle ne modifie aucune base d’agence. Chaque code possède une ligne de preuve. Une même opération peut servir à examiner plusieurs exigences, avec une assertion par code. Une ligne verte n’autorise aucune mise en production.

## Rejouer

Installer Node 24, les dépendances du dépôt, Playwright, Chromium et Python 3. Pour le classeur Excel, installer aussi XlsxWriter. Placer les documents d’origine LOGIS_PRO_AFRICA_Suivi_560.csv et LOGIS_PRO_AFRICA_Foncier_560.md dans le répertoire catalogue. Choisir un répertoire de sortie qui n’existe pas encore. Exécuter depuis la racine du dépôt dans un environnement de test sans configuration de production.

```sh
export CHROMIUM_PATH=/usr/bin/chromium
node scripts/recette-ex-integrale.mjs ../catalogue ../resultats-ex --xlsx
```

L’exécution séquentielle utilise des sessions de démonstration et des données synthétiques. Un échec interrompt la génération des matrices. Le détail figure dans le journal du groupe. Le dossier de sortie contient Recette-500.csv, Recette-500.xlsx si demandé et Suivi-560-actualise.csv. Le fichier intermédiaire Suivi-560.csv correspond à la première étape de rapprochement avant ajout des essais individuels.

Pour examiner un code à fiche, utiliser son groupe et son identifiant. La variable EX_EFFECTS active les scénarios supplémentaires portant sur EX013, EX014, EX138, EX179, EX252 et EX373. Sans EX_BROWSER, le harnais utilise uniquement les API locales. Une exécution API seule ne permet pas de valider la matrice des parcours avec interface.

```sh
EX_BROWSER=1 node scripts/verify-ex.mjs agency '^EX053$'
EX_BROWSER=1 EX_EFFECTS=1 node scripts/verify-ex.mjs finance '^EX373$'
node scripts/direct-survey.cjs
```

| Codes | Groupe des fiches | Cas avec fiche |
|---|---|---:|
| EX001 à EX080 | agency | 71 |
| EX081 à EX160 | people | 78 |
| EX161 à EX280 | land | 85 |
| EX281 à EX360 | sales | 77 |
| EX361 à EX440 | finance | 72 |
| EX441 à EX500 | offline | 46 |

## Lecture des résultats

- **Contrôle avec visa**. Le navigateur ouvre le formulaire depuis le tableau de bord, le renseigne et le soumet. Le serveur refuse l’auto-visa. Un autre compte ouvre le dossier et le vise depuis une fenêtre de largeur mobile. Le serveur refuse une deuxième validation. Le service redémarre sur le même fichier SQLite et le premier compte relit le dossier, sa révision et ses résultats. Les dépendances telles qu’une promesse préalable peuvent être préparées par API. Les critères de refus peuvent avoir un contre-exemple séparé du cas visé.
- **Opération exécutée**. Après le visa, le premier compte confirme également l’action dans l’interface. Le test vérifie le rejeu sans double effet et la relecture après redémarrage. Pour la fusion et le changement de bailleur, ce deuxième scénario emploie des biens dédiés avec une date d’effet atteinte.
- **Parcours direct**. Les scripts direct-*.cjs contrôlent des routes HTTP, des écrans ou des calculs et des fichiers. Plusieurs assertions partagent parfois un même contexte. Les tests de terrain couvrent EX488, EX489 et EX491. Le navigateur doit avoir installé le service worker avant la première coupure. EX500 parcourt les menus historiques sur deux tailles de fenêtre. EX473 associe un formulaire et un contrôle supplémentaire de la quarantaine.

Les résultats doivent être lus avec les réserves de la colonne M. Les 429 cas ne représentent pas 429 opérations financières ou juridiques exécutées. Le contrôle du document, la disponibilité d’un outil et les effets d’une opération sont des résultats différents. Les paiements Mobile Money restent désactivés. Les archives opérateur et la signature éphémère d’essai ne déclenchent aucun règlement. La position GPS est simulée, le calendrier de certains essais est contrôlé et les impressions sont examinées dans le navigateur. Aucun acte administratif, validation en agence ou essai sur appareil physique n’est déduit des résultats.
