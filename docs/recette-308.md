# Recette de la version 3.0.8

[Les 500 exigences](tracabilite-exigences.md) sont reliées aux essais du dépôt. Les revues par module décrivent les scénarios joués, les anomalies et ce qui reste à constater sur le terrain.

| Modules | Revue |
|---|---|
| 01 à 07 | [Agence, clients et patrimoine](recette-clients-308.md) |
| 08 à 14 | [Foncier et lotissement](recette-foncier-308.md) |
| 15 à 20 | [Transactions et location](recette-location-308.md) |
| 21 à 23 | [Caisse et comptabilité](recette-caisse-308.md) |
| 24 à 25 | [Documents et synchronisation](recette-terrain-308.md) |

Consulter la [revue réglementaire](revue-ci-308.md) avant toute décision de mise en service. Un contrôle de montant ne certifie ni un bail ni une quittance. Les anciens pieds de page personnalisés doivent être relus.

## Reproduire les vérifications

Depuis la racine sous Node 24 après npm ci, avec Playwright disponible et CHROMIUM_PATH défini vers Chromium, lancer la commande suivante en choisissant un répertoire de sortie inexistant.

```
node scripts/recette-500.mjs ../resultat-recette
```

Le programme vérifie les références sources, exécute les tests Node et les parcours Chromium sur données fictives, puis rapproche les résultats avec chaque exigence. Pour les scripts navigateur, le résultat concerne le parcours complet. Un scénario de calcul ou de simulation garde cette portée. Les journaux tests.log et browser.log permettent de diagnostiquer un arrêt. Le fichier recette.csv est produit après réussite de la suite et résolution de chaque lien.

## Recueillir les avis

Pour chaque ligne, consigner dans un espace d’agence protégé le rôle du testeur, la date, la version, l’appareil, le résultat observé et la référence de la preuve anonymisée. Documenter tout refus et rejouer les opérations après correction. Les décisions d’acceptation relèvent des responsables métier. Aucune donnée d’identité ni pièce réelle ne doit être jointe au dépôt public.
