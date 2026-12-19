# LOGIS PRO AFRICA — Recette complémentaire du 19 décembre 2026

Base du dépôt GitHub **3f1c4ed**. Branche de travail **feature/recette-foncier-560**. Cette version complète le bilan historique de [l’intégration initiale](integration-560.md). Consulter [les 69 lignes reprises](recette-69.csv) ou [le registre complet](couverture-560.csv).

## Lecture des résultats

Les 42 critères EX et 27 critères GEO précédemment partiels ont chacun une preuve pour le comportement décrit dans la colonne « Critère de recette ». Le statut vérifié désigne ce périmètre logiciel en environnement d’essai. Il inclut des simulations et des vérifications manuelles assistées. Il ne vaut ni réception par une agence, ni homologation des fournisseurs, ni qualification en production.

| Parcours | Contrôle exercé |
|---|---|
| Agences et tiers | Suppléance en lecture seule, expiration des droits, transfert des tâches, conservation de la commission et des libellés après regroupement et séparation |
| Loyers et fonds | Prorata et franchise visés, charges distinctes, contrôle de la limite encaissable, refus des événements invalides, rejeu et rapprochement sur archives signées de test |
| Dossiers fonciers | Enquête sans résultat, titre mère distinct, restriction, mainlevée rattachée, avis rural, échéance et suspension des visas dépendants |
| Vente et division | Concurrence HTTP sur deux paniers partageant un lot. Aucun verrou sur le lot exclusif du panier refusé. Division arrêtée si une ventilation survient après visa |
| Diffusion | Retrait toujours signalé après dégel jusqu’à confirmation du canal. Vérification interne, aucune annonce transmise |
| Relevés | Sélection explicite du lot correspondant, comparaison de deux tracés projetés et refus du dossier de référence périmé. Le choix est soumis à un second responsable |
| Cartographie | Position déclarée après refus GPS, légende, comparaison de programmes à projection commune, accès au portail, emprise de tournée et copie de sécurité |
| Fichiers | Import XLSX en base de test, conservation des zéros, contrôle des lots de fichiers, lecture des zones OCR et expurgation raster |
| Reprise | Réponse HTTP perdue, reprise du même registre sans doublon, réouverture des pièces, conflit à deux profils, vente définitive hors ligne refusée |
| Navigation | 41 destinations historiques parcourues à 1 440 et 390 pixels. Aucun débordement relevé par le script d’audit dans les pages inspectées |

## Rejouer les tests

Utiliser une copie isolée du projet avec Node 24.24.0, les dépendances du fichier de verrouillage, Playwright disponible pour Node et CHROMIUM_PATH défini vers Chromium. Les scripts doivent être lancés depuis la racine avec des profils de démonstration. La commande suivante sous PowerShell interrompt la vérification au premier échec.

```powershell
npm ci
if ($LASTEXITCODE -ne 0) { throw "Installation en échec" }
npm test
if ($LASTEXITCODE -ne 0) { throw "Tests Node en échec" }
Get-ChildItem -Path scripts -Filter *.cjs | ForEach-Object {
    node $_.FullName
    if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
```

Le [journal de recette](tests-69.txt) indique le résultat de chaque script. Les 1 022 tests Node comprennent 1 021 réussites, zéro échec et un saut conditionnel. La machine ne présente aucune interface IPv4 privée pour le test HTTPS du scanner. Le refus d’appairage en l’absence de réseau a été vérifié. Les 56 scripts Chromium ont terminé sans échec.

## Conditions d’exploitation restant à qualifier

- Utiliser un réseau privé réel pour l’essai HTTPS, puis un scanner et un téléphone physiques. La caméra, le micro, les positions GPS et certains retours d’API ont été simulés. Les profils hors ligne utilisent une même machine.
- Confirmer les pièces foncières et leur valeur auprès des services compétents. Aucun appel officiel, aucune signature juridique, aucun virement ni publication externe. Les archives opérateur sont des données de test. La distance directe remplace le trajet routier lorsqu’aucun moteur n’est disponible.
- Le filtre SHP contrôle les composants et la projection déclarée. L’aperçu GeoPackage est limité aux couches autorisées. Le parcours DAO lit du DXF texte. La conversion DWG et l’expurgation de PDF multicouches ne sont pas fournies.
- Avant toute adoption, sauvegarder et tester la restauration de la base, des pièces et des cartes locales. Contrôler les soldes, les droits et les doubles visas en conditions d’agence. Le registre de reprise et les numéros de lignes doivent rester stables. Vérifier la charge et la concurrence distribuée sur l’infrastructure cible.
- La branche ne modifie pas les workflows de distribution, le schéma SQL ni la branche principale. Les artefacts des builds GitHub sont distincts de cette recette locale. Pour écarter la version, conserver la branche isolée et ne pas fusionner. Ne pas rouvrir des données réelles modifiées dans une version antérieure sans rapprochement.
