# Audit des exigences EX001 à EX500

## Périmètre et résultat

Les 500 identifiants, intitulés et critères de l’édition 2.1 concordent avec le socle du CSV et du Markdown à 560 exigences, la matrice de traçabilité et la recette 317. Les libellés abrégés des modules du nouveau CSV ne changent pas les critères. Le socle contient 340 priorités P1 et 160 P2. Les 60 exigences GEO ajoutées sont hors de ce rapprochement.

**Aucune validation métier en agence n’est enregistrée dans la recette 317.** Les 500 lignes restent partielles malgré les succès techniques. Les journaux attestent l’exécution de scénarios sur les données d’essai. Ils ne prouvent ni l’intégralité des critères ni une recette sur les appareils de l’agence.

- 429 exigences passent par des fiches internes de contrôle. Un calcul, une alerte ou un visa ne garantit pas la modification effective d’un bail, d’un lot ou d’un solde. Les opérations distinctes à vérifier après visa incluent le transfert de portefeuille, la fusion de portes, la mutation foncière, les références de lots, le changement de bailleur et la purge de scan.
- Les 71 autres exigences sont reliées à des parcours applicatifs. La disponibilité d’un menu ne certifie pas toutes les actions accessibles depuis cet écran.
- Les 529 références initiales comprennent 522 liens Node et 7 liens Chromium. Avec les compléments, 537 liens renvoient à 526 lignes distinctes de tests.log et 18 exigences ont une preuve Chromium. Un test peut servir plusieurs critères. Ces nombres ne constituent pas un taux de couverture métier.

## Rectifications des preuves

EX401 et EX415 renvoient aussi à l’essai d’ouvertures concurrentes de logis-domain.test.mjs. Une agrégation comptable ne suffit pas à vérifier la concurrence. Pour EX493, EX496 et EX500, les renvois ciblent les assertions du navigateur au lieu des commentaires ou du début du fichier. Onze preuves Chromium complémentaires concernent EX018, EX034, EX035, EX118, EX468, EX469, EX475, EX476, EX490, EX492 et EX499. Les fichiers de recette d’origine restent intacts.

## Vérifications à reprendre en priorité

| Exigences | Limite de la preuve et essai complémentaire |
| --- | --- |
| EX010, EX145 | Rejouer avec le profil commercial réel puis deux agences distinctes. Le refus d’un responsable restreint et une séparation interne à une agence ne couvrent pas ces situations. |
| EX201, EX217, EX218 | Comparer aux mesures terrain et rouvrir les données depuis un second appareil. Une mesure simulée et une sérialisation locale restent insuffisantes. |
| EX287, EX288, EX302 | Refaire la capture sur appareil et la concurrence entre agences. Les simulations graphiques et les accès locaux couvrent un périmètre plus étroit. |
| EX403 à EX411 | Contrôler l’activation et le rapprochement avec le prestataire en environnement de test. Les archives opérateur et les clés fictives ne démontrent pas un encaissement réel. |
| EX459, EX470 | Vérifier le blocage de la vente puis rapprocher le relevé complet d’un propriétaire. La rétention de scan et la sélection de reçus ont une portée différente. |
| EX483, EX485, EX487 | Vérifier le format de classeur attendu, la migration complète et la restauration des originaux. Une exportation CSV, une simulation de reprise et des attestations ne suffisent pas. |
| EX488 à EX493, EX500 | Rejouer sur les supports cibles, y compris les nouveaux écrans GEO. Le test des menus historiques porte sur la navigation Chromium. |

La section technique du cahier décrit notamment Python, Streamlit, SQLAlchemy et Alembic. Les chemins du rapport décrivent le projet observé en JavaScript, Node et SQLite. Ils ne prouvent aucune migration vers cette autre architecture.

## Reproduire le rapprochement

Depuis la racine du dépôt, avec Node 24 et les dossiers de travail voisins du dépôt, relire la recette initiale avec la commande suivante.

```sh
node scripts/audit-ex560.mjs ../recette317/recette.csv ../audit560
```

Pour une nouvelle campagne, conserver le CSV, tests.log et browser.log dans le même répertoire, ainsi que les sources exactes de la campagne.

```sh
node scripts/recette-500.mjs ../recette560
node scripts/audit-ex560.mjs ../recette560/recette.csv ../audit560
```

Le troisième argument facultatif du script d’audit désigne le CSV historique. Sans ce fichier dans les pièces jointes, la matrice du dépôt sert de référence historique et la comparaison directe au CSV doit être signalée comme manquante. La commande régénère ex.json dans le répertoire d’audit. Les comptes ci-dessus décrivent uniquement la campagne 317.

Chaque entrée sépare le statut et le diagnostic de la preuve technique et de la réserve. Les parcours et services servent à retrouver les contrôles. Les données sont des objets logiques. Les rôles distinguent le pilote métier des restrictions applicatives. La migration décrit une vérification proposée sur copie. Pour clôturer une ligne, consigner le rôle, l’agence, les données fictives, la date, les résultats après réouverture, les refus d’accès, les doubles clics et l’absence d’écriture partielle après erreur, puis recueillir l’avis du responsable.
