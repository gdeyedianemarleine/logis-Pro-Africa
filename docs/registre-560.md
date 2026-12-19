# Registre cadastral et suivi des 560 exigences

> État de la première étape. Pour les évolutions du coffre, du DXF, des PDF, des retraits, des arbitrages et des tableaux de bord, consulter [Activités et recette](activites-560.md).

## Périmètre du travail local

Référence du dépôt avant travaux `3f1c4edc0080c800e68caca3b10297c0fc70df0b`. La consigne de conversation complète les trois fichiers reçus. Le document intitulé Prompt_560.md manque. Les 560 couples intitulé et critère des fichiers Foncier_560.md et Suivi_560.csv concordent, et le HTML contient les 560 identifiants. Le document évoque aussi une pile Python et Streamlit. Le projet réel est une application Node 24, HTML et JavaScript avec SQLite. La pile existante est conservée pour ne pas créer une deuxième source de données.

L’inventaire du dépôt avant travaux recense 534 fichiers suivis. Les règles existantes sont réparties entre les services de la racine, les formulaires et validateurs de public, les tests unitaires et les scénarios de scripts. Le point d’entrée Vercel api/index.mjs réutilise le serveur et des archives SQLite chiffrées, avec contrôle de concurrence du stockage. Le lanceur desktop réutilise le serveur en mode local. Les projets mobiles et les livrables générés ne sont pas recompilés. Les ressources servies aux navigateurs sont référencées dans public/index.html et intégrées au mécanisme de versionnement du cache existant. Aucune nouvelle dépendance de production. Le découpage des polygones et l’OCR utilisent les composants déjà présents. Aucun service administratif appelé automatiquement.

## Parcours et rôles

Ouvrir **Lots de terrain → Registre cadastral**. Choisir explicitement la fiche. Les compteurs de couverture excluent les lots inactifs. L’ancienneté maximale des demandes ouvertes et le délai moyen des réponses reçues utilisent des cohortes disjointes.

- [Références et filiation](geo-refs.md)
- [Demandes et contrôles externes](geo-checks.md)
- [Carte locale et GPS](geo-map.md)
- [Levé et comparaison des limites](geo-topo.md)
- [Pièces et simulations d’import](geo-files.md)
- [Audit de l’ancien catalogue](audit-ex560.md)

Le profil foncier autorisé lit la carte et les rapports techniques. Le registre filtre ses événements et masque les motifs des décisions. Les restrictions de modification des lots et de lecture seule bloquent sa saisie. Les responsables et super administrateurs autorisés par la politique des contrôles accèdent aux six rubriques, en consultation seulement si la seule restriction est la lecture seule. Les autres utilisateurs et les services exclusivement locatifs n’accèdent pas à l’API du registre. Le blocage commercial est calculé même pour les utilisateurs qui ne peuvent pas ouvrir le registre.

## Décision et effet sur le stock

1. Un lot sans instruction reste soumis aux règles historiques. La mise à niveau ne prononce aucun visa ou gel global. Un lot non instruit peut être bloqué par homonymie avec un dossier instruit ou par une opposition héritée.
2. Documenter références, services, relevé et contour. Un enregistrement déterminant ouvre l’instruction. Une opposition suspend la commercialisation des emprises concernées et de leurs descendants connus. Sa levée exige un second responsable et un justificatif. Les autres restrictions demeurent.
3. Enregistrer un état du plan avant de modifier le stock. Le dernier état est comparé à la situation courante par identifiant interne, désignation, empreinte du tracé et surface. Une modification d’ordre des sommets peut aussi changer l’empreinte.
4. Dans Décision, le visa exige des vérifications à jour, des références, la confirmation de l’examen des documents, droits et limites, et une personne différente des préparateurs des éléments déterminants. Une résolution instruite par un autre responsable peut donc nécessiter un troisième compte. Les contrôles ne certifient pas la propriété.
5. La garde serveur intervient dans la transaction des changements de statut d’un lot existant, des contrôles d’options groupées, des offres, sélections et annonces concernées et lors de l’exécution des divisions et mutations. Les liens de sélection privée sont revérifiés à la lecture. L’arrêt de la publication auprès d’un canal externe nécessite une demande et une confirmation humaines à consigner. Les fonds du parent ne sont pas transférés à ses enfants. Les imputations actives détectées suspendent la division.
6. En cas de coupure pendant l’envoi du contour, garder l’onglet ouvert. Le brouillon non chiffré est en sessionStorage, limité au contexte du compte et du lot. Utiliser « Transmettre le brouillon » après reconnexion. Le rejeu réutilise la clé de la tentative initiale. Si la révision a changé, le tracé devient une proposition concurrente. La direction compare les deux listes de points et motive son arbitrage. La fermeture de l’onglet peut perdre le brouillon. Il ne s’agit pas d’une synchronisation hors ligne complète.

## Données et migration

Chaque base d’agence ouvre une table supplémentaire via `register(db,list)` dans `geo-register.mjs`. L’initialisation est idempotente.

```sql
CREATE TABLE IF NOT EXISTS geo_register(
  seq INTEGER PRIMARY KEY,
  lot INTEGER NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload))
);
CREATE INDEX IF NOT EXISTS geo_register_lot ON geo_register(lot,seq);
```

Les événements sont ajoutés par le serveur avec identifiant de lot, catégorie, auteur, date et contenu validé. Les références au stock sont vérifiées par le service applicatif. Les contours sont des anneaux ouverts WGS84. Les mesures métriques sont documentées séparément. Les rejets ne modifient pas la table. Le journal d’audit reçoit l’identifiant de l’événement. Les lectures de `GET /api/geo560` incluent une révision. Les écritures de `POST /api/geo560` relisent l’utilisateur et comparent la révision du stock, des projets, du registre et des mandats sous transaction SQLite. Les changements sans rapport avec le lot peuvent donc imposer un rechargement.

Les archives de `backup.mjs` contiennent les événements, le nombre de contours et de liens ainsi qu’une empreinte calculée sur les surfaces témoins et l’historique. Une restauration dont l’historique géographique ne prolonge pas celui de la cible est refusée. Examiner les anciennes archives dans un espace isolé. Les manifestes ne restituent pas les originaux externes. Aucune base de production ou pièce client utilisée. Pour revenir au code précédent sur une copie, conserver la base enrichie et les pièces, et suspendre les opérations commerciales car l’ancien code ignore les gels géographiques.

## Reproduire les preuves

Utiliser Node 24, Playwright et Chromium. Les tests doivent utiliser les données de démonstration et une base temporaire. Renseigner le chemin local de Chromium. Le répertoire de sortie de la recette doit être nouveau.

```sh
export CHROMIUM_PATH=/usr/bin/chromium
export GEO_BROWSER=1 EX_EVIDENCE="$PWD/../audit560/access.json"
node --test --test-reporter=spec scripts/activities-api.test.mjs scripts/geo560-api.test.mjs > ../audit560/api2.log
node --test geo-*.test.mjs scripts/geo560-api.test.mjs
node scripts/test-geo560-browser.cjs
node scripts/recette-500.mjs ../recette560b
python3 scripts/matrice-560.py ../recette560b ../audit560
```

La dernière commande attend les deux sources LOGIS_PRO_AFRICA_Suivi_560.csv et LOGIS_PRO_AFRICA_Foncier_560.md dans le second répertoire. Elle relie le catalogue aux preuves locales sans écrire dans la base. Le statut Testé indique un scénario exercé sur le périmètre décrit. Le statut Partiel recouvre les contrôles existants dont les effets de bout en bout restent à confirmer et les extensions incomplètes. La recette en agence reste distincte.

## Points restant à instruire

- Les archives de production, les performances sur un stock très important, les usages simultanés de plusieurs agences sur le même programme et les appareils physiques restent à vérifier. Les agences disposent de bases séparées sans verrou partagé entre organisations. Le registre lit l’historique complet et certaines comparaisons spatiales sont quadratiques.
- Examiner la portée des restrictions par rôle avec la direction. Définir les modalités d’habilitation des techniciens pour arbitrer les relevés. Sécuriser les copies hors ligne sur les appareils partagés.
- Vérifier la portée juridique des justificatifs avec les services ivoiriens compétents. Les sources externes, titres, mesures et retraits saisis restent déclaratifs. Les pièces SIG, leur rétention et le stockage physique des originaux exigent un dispositif documentaire complémentaire.
- Les contrôles des dossiers historiques et les calculs existants ne démontrent pas à eux seuls l’ensemble des opérations réelles. Mobile Money demeure désactivé. Aucune activation de connecteur, publication de version, modification de l’agence en ligne ou validation réglementaire n’a été effectuée.
