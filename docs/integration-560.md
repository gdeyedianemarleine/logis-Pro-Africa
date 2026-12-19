# LOGIS PRO AFRICA — Rapport d’intégration du 19 décembre 2026

> Bilan initial conservé. Voir [la recette complémentaire des 69 critères](recette-69.md) pour les résultats actuels.
Base GitHub gdeyedianemarleine/logis-Pro-Africa, branche main, commit 3f1c4edc0080c800e68caca3b10297c0fc70df0b. Modifications sur branche locale integration-560. Aucun envoi sur GitHub et aucun déploiement. Le dossier out du dépôt contient des sorties anciennes, à ne pas lancer pour évaluer cette version. Utiliser la racine de l’archive.

## Lire le résultat

| Périmètre | Vérifié en test | Partiel | Total |
|---|---:|---:|---:|
| EX après intégration | 458 | 42 | 500 |
| GEO | 33 | 27 | 60 |
| Ensemble | 491 | 69 | 560 |

Le registre docs/couverture-560.csv est le bilan final. Les fichiers docs/audit-ex560.md et docs/ex560.csv décrivent la situation initiale. L’audit a retrouvé les 500 exigences EX dans le dépôt. Deux réserves sur les copies de photos EX287 et EX288 ont été levées sur un JPEG avec données GPS synthétiques. Le risque opérationnel, la validation administrative et les tests terrain restent à examiner indépendamment. Le statut vérifié se rapporte au comportement couvert par les scénarios automatisés, parfois partagé entre plusieurs lignes. Il ne signifie pas qu’un agent a joué chaque geste en agence.

## Essai local indépendant sous Windows

Décompresser dans un nouveau dossier. Depuis cette racine, utiliser Node.js 24 et PowerShell. On peut utiliser la même procédure sur une branche dédiée après application du correctif. Le ZIP des sources et le patch sont deux modes de livraison alternatifs.

```powershell
npm ci
$env:DB_PATH = ':memory:'
$env:HOST = '127.0.0.1'
$env:PORT = '5173'
$env:NODE_ENV = 'test'
npm start
```

Ouvrir http://127.0.0.1:5173 puis la démonstration agence. Les données de cette base d’essai disparaissent à l’arrêt. Les campagnes IndexedDB du navigateur restent locales. Employer un profil de test distinct et ne saisir aucune donnée personnelle réelle.

Pour appliquer uniquement le patch sur une copie propre de la base Git, placer le fichier à côté du dossier du dépôt et exécuter depuis sa racine après contrôle de git status et git rev-parse HEAD.

```powershell
git switch -c recette-foncier-560
git apply --check ../LOGIS_PRO_AFRICA_560.patch
git apply ../LOGIS_PRO_AFRICA_560.patch
```

## Parcours à examiner

1. Dans le tableau de bord d’une agence avec activité transaction et droits sur lots et dossiers, sélectionner un lotissement. Afficher les lots sans tracé puis saisir un contour individuel. Pour un essai, utiliser un plan actif et EPSG:32630, avec A 410000 550000; B 410020 550000; C 410020 550025; D 410000 550025. Ces points fictifs forment 500 m². Ne saisir aucun visa professionnel fictif dans un dossier réel.
2. Ouvrir le plan des lots enregistrés. Les tracés d’une autre version ou sans projection compatible sont écartés. Choisir la couche UTM. Rechercher un numéro et cliquer sur la frontière entre deux polygones pour retrouver les deux fiches. Le plan affiche jusqu’à 500 contours avant filtrage. Les couleurs distinguent le niveau de contrôle du tracé, indépendamment de l’état de vente.
3. Dans les contrôles et visas, ouvrir le registre cadastral. Essayer une désignation ancienne, comparer les candidats et préparer une consultation manuelle. Distinguer titre mère, références individuelles et restrictions. Une recherche sans résultat ne justifie pas de conclure à une absence de droits.
4. Dans la cartographie du lotissement, utiliser des polygones GeoJSON simples ou des bornes en mètres. Examiner voisins, écarts, mesures de fermeture, réserves et accès. Créer une copie locale avant modification. La récupération vérifie les contours, surfaces et photos puis permet de revenir en arrière. Cette copie sur le même support ne protège pas contre la perte de l’appareil. La carte locale ne publie pas automatiquement ses points dans le registre.
5. Contrôler les retraits d’annonces et décisions foncières. Les conflits de relevés exigent la saisie des deux tracés puis un choix motivé et un visa. Le retrait sur un canal externe doit être confirmé. Les dossiers déjà soumis avant l’ajout des empreintes peuvent exiger un retour en préparation puis une nouvelle soumission.
6. Dans les outils d’import, comparer les aperçus Excel et CSV avant validation. Le lecteur XLSX utilise la première feuille visible et refuse les formules. Dans l’atelier photo, vérifier la copie et conserver l’original.

## Compatibilité et retour arrière

L’application réelle repose sur Node, SQLite et JavaScript. Les ajouts réutilisent les dossiers JSON, les autorisations, la navigation et les mécanismes de cache existants. Les ressources référencées dans index.html sont découvertes par le service worker. Aucun changement de schéma SQL ou réécriture générale du parc. Aucune migration Python, Streamlit ou PostGIS. Les nouvelles données doivent rester lisibles par la version qui les a créées.

Avant une adoption, sauvegarder les bases et les pièces, relever les compteurs et soldes, exporter séparément les relevés locaux puis tester une restauration sur copie. Pour revenir en arrière avant toute saisie, rouvrir la branche d’origine dans un espace séparé. Après saisie, conserver la base et le profil mis à jour, suspendre les écritures, restaurer la copie initiale sur un environnement isolé et rapprocher les opérations intervenues avant toute bascule. Une ancienne version peut ignorer les nouveaux gels. Ne pas la connecter directement aux données modifiées.

## Tests et suites à donner

Version d’origine sous Node 24.24.0, 968 réussites sur 970. Deux échecs de lecture des interfaces privées. Désormais le scanner refuse l’appairage si l’interface réseau est inaccessible. Version intégrée, 1 002 tests Node réussis, aucun échec et un scénario conditionnel HTTPS non exécuté faute d’interface IPv4 privée. Les 18 scripts Chromium sélectionnés ont réussi. Le parcours historique vérifie 41 destinations en largeurs 1 440 et 390 px. Un test de fond KML initialement en échec a été corrigé puis rejoué. Les données de la capture d’écran sont fictives.

Lancer npm test, puis, sur un poste où Playwright est disponible pour Node et CHROMIUM_PATH pointe vers Chromium, rejouer les commandes navigateur inscrites dans docs/tests-560.txt. Les scripts utilisent des bases de démonstration. Les tests Excel utilisent un envoi simulé. Les essais du GPS utilisent des positions simulées.

Priorités avant exploitation, détaillées dans la colonne Réserves du CSV filtré sur partiel.

- Tester les délégations et les mutations de portefeuille, les transitions financières et les refus entre agences sur copie représentative.
- Valider les règles et accès avec les services compétents. Aucun flux SIGFU ou Conservation n’a été activé. Les contrôles de documents et le dessin des plans sont indicatifs.
- Compléter le routage, la comparaison interappareils, le traitement des PDF multicouches et la conversion SIG. Les paquets SHP décompressés, le catalogue GeoPackage et les tracés DXF bénéficient d’une préqualification locale. Le DWG n’est pas converti.
- Qualifier la lecture GPS sur téléphone, le scanner et son transfert privé, les retours opérateurs en environnement de test, la restauration complète, la charge de 20 sessions et la concurrence de réservations réellement distribuées. Aucun paiement, publication, compilation APK ou test physique de matériel dans cette livraison.
