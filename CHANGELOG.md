# Changelog

All notable changes to LOGIS PRO AFRICA V3.0 will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Paie des journaliers, badges de pointage signés, carnet de bord des véhicules et lecture QR par caméra ou photo
- Comptabilité de syndic en partie double, avec régularisation aux tantièmes et exercices figés
- Cadres de résultats réglables par bailleur de fonds, exportés en Excel
- Portails : procurations, photos, vidéos et vues 360° publiées au choix, fichiers lourds, logo et couleur, pages en anglais
- Adresse courte de la page publique (`/c/nom`) et réglages « texte agrandi » et « contraste renforcé »
- Coffre : chiffrement de bout en bout au choix, avec une phrase secrète connue du seul cabinet
- Trace des consultations hors ligne, contrôle OCSP et CRL des certificats d’horodatage, recherche d’un export par son empreinte
- Lecture OData 4.0 des registres (`/api/v1/odata`) et essai de reprise (`scripts/essai-continuite.mjs`)
- DXF binaire, contours en plusieurs parties, modèles OBJ en 3D, raccordement des voies d’un lotissement
- Cloisonnement par succursale : chaque compte voit sa succursale et les fiches communes (`land-branch.mjs`)
- Clôture mensuelle du journal comptable foncier, avec régularisation des pièces modifiées après coup (`land-ledger.mjs`)
- Préproduction (`APP_STAGE=preproduction`, `docker-compose.preprod.yml`) : bandeau, aucun message ni paiement réel
- Carte foncière : ouverture d’un bloc au clavier
- Copies locales chiffrées (AES-GCM) : consultation hors ligne, saisies en attente, constats et campagnes
- QR signé et vérifiable sur les baux, mandats, états des lieux validés, devis validés, décomptes et avis de révision
- Procédures locatives : pièces jointes, échéances à venir et export vers l’agenda
- Analyse d’images : classement d’un lot de documents, articles de facture, lecture du texte quand aucun QR n’est trouvé
- Rapports fonciers : rentabilité des appareils et état des indemnités ; registre des stages ; blocs agro-industriels sur la carte
- Import DXF : splines, ellipses, contours de hachures, cotes et blocs déformés ; plan d’intérieur avec murs obliques et courbes
- Nom de l’exportateur dans les CSV, Excel, PowerPoint et images du service foncier
- Mode d’emploi interactif (`/guide.html`) : 31 fiches locatives et 27 foncières, recherche, étapes à cocher, vidéos, test, impression
- Deux vidéos de prise en main commentées et sous-titrées, une par métier, à la place de la vidéo unique
- Assistant « Nouvelle location » : propriétaire, bien, locataire, bail et avance en une opération (`POST /api/rentals`)
- Encaissement de plusieurs mois choisis en une fois, un reçu par mois (`POST /api/payments/months`)
- Affichage automatique des mois à encaisser, y compris sur la fiche du bail
- Choix du propriétaire et de ses seuls biens libres pendant la création d’un bail
- Pièces d’identité UEMOA (CNI, passeport, permis, attestation, carte CEDEAO, carte consulaire…) avec import recto et verso
- Page « Bilans & analyses » mensuelle et annuelle, pour l’agence et chaque propriétaire, impression et export CSV
- Modifier, supprimer et louer depuis les listes, avec explication des suppressions impossibles

- Espace foncier séparé de l’espace locatif, avec son accueil, son menu et ses alertes
- Tableur foncier : 64 registres reliés, collage Excel, import CSV/XLSX, calculs, annulation, Kanban, fiches, carte et synthèse (`/api/land-rows`)
- Atelier topographique : surfaces, conversion UTM/GPS, cheminement, partage, cubature, implantation, exports DXF, KML et CSV
- État de couverture des 500 exigences foncières (`docs/couverture-foncier-500.md`)
- Tableur foncier : les modifications en attente sont conservées sur l’appareil et reprises sans doublon après une fermeture
- Fiche d’un bien : propriétaire, tous les locataires, loyers de chaque bail, historique des reçus, dépenses et états des lieux
- Fiche d’un bail : tous les loyers, mois par mois, avec leurs reçus
- Calendrier terrain : missions, absences et conflits du mois, taux d’utilisation des instruments, véhicules et chefs de brigade
- Relances des échéances de vente : rappel, relance puis mise en demeure, lettre modifiable, envoi consigné dans les courriers
- Demandes et lots libres : liste d’attente rapprochée des lots vendables, avec le motif des lots bloqués
- Objectifs et prévisions : encaissements par mois, comparaison à période égale avec l’an passé, montants attendus et objectifs
- Preuves de terrain : photo gravée, vidéo, témoignage, visée d’une borne, enquête simplifiée et rapport d’expertise illustré
- Direction et développement : présentation plein écran, zones d’activité, répartition des demandes, tournée et offre à un marché
- Portail : devis acceptés ou refusés, rendez-vous par créneau et comptes regroupés ; page publique avec estimation des honoraires (`POST /api/public-page`)
- Accès limité aux adresses IP du cabinet, auteur inscrit dans les exports et alerte de téléchargement massif (`POST /api/land-exports`)
- Pentes et écoulement des eaux dans l’atelier topographique, PDF vectoriel converti en DXF
- Imagerie et relief : images Sentinel-2 datées depuis 2017, comparaison avant et après, altitudes, pentes et bassin versant autour d’une parcelle, avec exports
- Environnement du terrain : commune et sous-préfecture d’après la position, voies, eau, réseaux, bâtiments et équipements proches, avec distances et sources
- Limites administratives, villes et villages sur la carte foncière et en suggestion dans les registres, d’après des données ouvertes sans valeur officielle
- QGIS : ouvrir, ajouter et modifier parcelles, zones et bornes par la norme OGC API Features (`/api/v1/ogc`)
- Preuves de date OpenTimestamps pour un document, avec contrôle du bloc Bitcoin
- Fichiers jusqu’à 40 Mo, chiffrés, dans un stockage compatible S3 (4 Mo sur l’hébergement en ligne)
- Mesures Prometheus (`/api/metrics`), alertes, tableau Grafana et essai de charge (`scripts/charge.mjs`)
- Récepteur GNSS : lecture directe NMEA 0183, seuils de refus et enregistrement au carnet
- Post-traitement RINEX 2 et 3 sur l’appareil avec RTKLIB
- Visites 360° des parcelles et des lots, avec points d’intérêt
- Messagerie par le serveur de courriel de l’agence : accords, modèles, campagnes, messages d’étape, synthèse et désinscription
- Notifications Web Push par appareil, sans donnée personnelle
- Assistant et textes : recherche avec le passage exact, brouillons par un modèle libre installé par l’agence
- Formulaire public de demande de terrain, relié au registre des demandes
- Espace locatif : séjours meublés par saison et état préparatoire des revenus des propriétaires
- Dossier foncier d’un client : parcelles, lots, dossiers, ventes, factures et litiges réunis et imprimables
- Copropriétés : état de division, tantièmes, appels de fonds, assemblées, votes, assurances et contrats
- Journée terrain : pointage, contrôles avant départ, messages et alerte au cabinet
- Équipe et matériel : production, rapport hebdomadaire, signaux à revoir, étiquettes QR, inventaire, éléments de paie, notes de service
- Calculs et aides : honoraires, devises, flux actualisés, partage et tirage au sort, recherche en phrase, résumés, délais, annonces, exports Shapefile et KMZ
- Accès externes : portails notaire, banque, diaspora, client et promoteur, en français ou en anglais, avec lien expirant, code séparé et journal des visites
- Documents vérifiables : QR public, comparaison du fichier remis, révocation (`/verifier.html`)
- Interface pour logiciels tiers : lecture, écriture, CSV, description OpenAPI, clés limitées et notifications signées (`/api/v1`)
- Appareils : liste autorisée, blocage et effacement des copies hors ligne à la reconnexion
- Analyse d’images sur l’appareil : nature d’un document, facture fournisseur, contrôle d’un scan, plan papier vers DXF, contour sur orthophoto
- Registres : groupements d’acquéreurs, retenues de garantie, usufruit et emphytéose, carnet de vol, documents signalés, seuils d’alerte réglables
- Atelier du géomètre : fichiers d’instruments (GSI, SDR, RW5, JobXML, LandXML, DXF, LAS), station, station libre et réseau par moindres carrés, nivellement compensé, intersections, relèvement, calage et raccordement circulaire
- Modèle de terrain, courbes de niveau, volumes entre surfaces, plateforme équilibrée, profils en long et en travers
- Plan coté à l’échelle, du A4 au A0, avec cartouche, riverains, symboles et bilan des surfaces ; exports DXF et LandXML
- Contrôle cadastral des terrains, lots et lotissements : chevauchements, empiètements, doublons, surfaces, numérotation et approbation, avec rapport imprimable
- Consultations officielles : référence à rechercher, lien vers le portail ou guichet, résultat consigné et délai de validité
- Registres Vérifications officielles, Zones & servitudes et Repères & équipements
- Import de couches GeoJSON et KML dans les zones, repères et parcelles
- Carte foncière : recherche, mesure avec accrochage, proximité, prix au m², guidage vers une borne, fond OpenStreetMap facultatif, export GeoJSON et KML
- Six encarts sur l’accueil foncier et sept entrées dans les rubriques du menu
- Saisie des dates en jour / mois / année, avec avance automatique, collage et calendrier
- Portails du locataire et du propriétaire, paiement en ligne vérifié (clé Paystack requise), vie du bail, appels et reçus par courriel
- Vote de copropriété pondéré, accord d’un partenaire sur un mandat, équipe complète par mission et mode plein soleil
- Procès-verbaux guidés et signés à l’écran, photos dans les messages, suivi des procédures et rapports d’expertise aux valeurs figées
- Double facteur par rôle, double visa, journal vérifiable, coffre chiffré, horodatage RFC 3161 et QR signés
- Jetons OAuth 2.0, GraphQL en lecture, copie S3 distante et essai de restauration
- Prévisions explicables, signaux internes, contrôle de contrat, compte rendu et traduction
- Plans : nord magnétique, riverains proposés, réseaux, dossier technique, PDF vectoriel, DXF modifiable, intérieurs et façades
- Lotissement : découpages avec voirie comparés, prix des lots par règles et campagnes de remise contrôlées par le serveur
- Numéros de plan attribués par le serveur, chaînés et jamais réutilisés
- Nuages LAZ et OBJ avec filtres, carnets Topcon GTS et Nikon RAW
- Carte : calques ordonnés, image Sentinel-2 datée, plans scannés calés, carte de chaleur, export GeoTIFF et fiche GPS
- Import GeoJSON, KML, KMZ, Shapefile et DXF avec projection, lecture d’un tableau de bornes photographié, paramètres Helmert
- Contrôles d’eau, d’aires protégées, de reculs cités, d’îlot, de réserves et de parcelle mère
- Tableur foncier et zone de carte utilisables sans réseau, marche GPS, limites sur la caméra et guidage par récepteur RTK
- QGIS : suppression avec un droit distinct, soumise au double visa
- Surveillance satellite d’une parcelle par indices, sans IA, automatique sur un serveur permanent
- Rapports à construire, exportés en Excel, PowerPoint, CSV ou PDF, rentabilité et alertes de gestion
- Trésorerie : relevés bancaires et Mobile Money rapprochés, avoirs, pénalités, journal comptable, reçus numérotés vérifiables par QR
- Ventes : options à durée limitée, désistements, transferts, commissions, objectifs, décomptes et terrains publiés
- Relation client : segments, doublons, appels, enquête après livraison et fil des échanges
- Un lot ne peut plus porter deux ventes en cours

### Changed
- Une agence n’a accès qu’à son domaine, locatif ou foncier, dans les menus comme sur le serveur. La formule mixte n’est plus proposée
- Bail d’un an renouvelable : l’échéance se remplit à partir de la date d’entrée
- Espace foncier classé en rubriques, sous-menus et onglets
- Couleurs de texte et de statut communes aux thèmes clair et sombre, avec des contrastes lisibles sur tous les écrans
- Page Propriétaires présentée en colonnes : biens, encaissé, impayé et net à reverser
- Tableaux affichés en fiches et indicateurs sur deux colonnes sur téléphone
- Les activités d’une agence mixte suivent l’espace ouvert, avec une option pour chercher dans les deux
- Intitulés simplifiés, accords du pluriel et boutons en double retirés
- Le tableau de bord locatif n’affiche plus les indicateurs fonciers
- Choisir Locatif ou Foncier ouvre l’accueil de l’espace, retrouvé à la connexion suivante
- L’avance du bail est présentée partout comme les loyers des premiers mois
- Menu « L’essentiel » regroupant les tâches courantes de gestion locative

### Fixed
- Paiement en ligne : le montant demandé tient compte des révisions de loyer
- Notification Paystack : signature contrôlée en SHA-512, comme l’exige le prestataire
- Une saisie commencée n’est plus effacée par l’actualisation d’un écran foncier
- Registre cadastral : la saisie suivante n’est plus perdue juste après un enregistrement
- Tableur foncier : une ligne ajoutée hors ligne reste affichée au retour du réseau
- Image Docker : tous les modules du serveur sont copiés
- Accès externes : une saisie commencée n’est plus effacée par l’actualisation de l’écran
- Tableur foncier : le menu d’une colonne ne se referme plus seul pendant une actualisation
- Coursiers : la case « Joindre ma position » reste cochée pendant l’enregistrement
- Règles d’accès : le motif d’un refus et les cases cochées restent affichés si l’écran s’actualise pendant l’envoi

## [3.0.0] - 2026-12-18

### Added
- CI/CD pipeline automatisé pour les releases GitHub
  - Workflow `auto-release.yml` déclenché par tags git (`v*`)
  - Build automatisé Windows (portable ZIP) et Android (APK/AAB)
  - Publication automatique des releases avec SHA256 checksums
  - Notification clients mise à jour via `updater-service.mjs`

### Changed
- Correction du nom du dépôt GitHub dans `updater-service.mjs` (immovia → logis-Pro-Africa)
- Correction du nom du package dans `package.json` (immovia-ci → logis-pro-africa)

## [0.4.0] - 2025-XX-XX

### Added
- Scanner & OCR Terminal smartphone Android/iOS
- Extraction CNI/Passeport avec OCR open source
- Configuration OCR personnalisable
- Mode bureau et mode mobile

## [0.3.0] - 2025-XX-XX

### Added
- Interface de gestion web (`public/gestion.js`)
- Gestion des rôles SaaS granulaire
- Support multi-langue (FR/EN)

## [0.2.0] - 2025-XX-XX

### Added
- Version initiale avec fonctionnalités de base
- Build cross-platform (Windows, Android)

---

[Unreleased]: https://github.com/gdeyedianemarleine/logis-Pro-Africa/compare/v3.0.0...HEAD
[3.0.0]: https://github.com/gdeyedianemarleine/logis-Pro-Africa/releases/tag/v3.0.0