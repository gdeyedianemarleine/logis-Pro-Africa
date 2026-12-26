# Couverture des 500 exigences foncières

Relevé établi par lecture du code et des essais automatiques. Il ne vaut pas homologation par une administration.

| État | Exigences | Signification |
| --- | ---: | --- |
| Disponible | 321 | Utilisable dans le tableur ou l’atelier |
| Déjà présent | 26 | Couvert par un module antérieur |
| Partiel | 123 | Une partie fonctionne, la limite est indiquée |
| Service externe requis | 28 | Convention, matériel ou contrat à obtenir |
| Non réalisé | 2 | Aucun développement livré |

## 1. Interconnexions administratives

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 1 | Connecteur API/WFS préparé pour la consultation du SIGFU (Système Intégré de Gestion du Foncier Urbain). | Service externe requis | Convention SIGFU requise. Suivi manuel des consultations. |
| 2 | Synchronisation des statuts de dossiers en temps réel via les identifiants de dépôt du GUF (Guichet Unique du Foncier). | Service externe requis | Statut saisi à la main avec le récépissé GUFH. |
| 3 | Connecteur de lecture des couches cadastrales officielles (Sections, Parcelles, Lots, Îlots) en WMS/WMTS. | Service externe requis | Couches officielles non fournies. Import local de fichiers. |
| 4 | Module d'interrogation par numéro d'Arrêté de Concession Définitive (ACD) pour vérifier son existence et son statut. | Service externe requis | Numéro et contrôle d’ACD saisis, sans interrogation officielle. |
| 5 | Module de vérification des numéros de Titre Foncier (TF) auprès des référentiels de la Conservation Foncière. | Service externe requis | Numéro et contrôle du titre saisis, sans interrogation officielle. |
| 6 | Vérification croisée des Certificats de Propriété Foncière (CPF) et Certificats de Mutation. | Service externe requis | Vérification consignée à la main. |
| 7 | Connecteur dédié au FONCIER RURAL (AFOR) : suivi des dossiers de Certificats Fonciers (CF) individuels et collectifs. | Partiel | Suivi des certificats, sans connexion à l’AFOR. |
| 8 | Import automatisé des référentiels administratifs (Districts, Régions, Départements, Sous-préfectures, Communes, Villages). | Partiel | Districts, régions, départements, sous-préfectures et villages importés. Départements d’une source ouverte, non officielle. Liste officielle des communes absente. |
| 9 | Parser intelligent de fichiers XML/JSON/PDF issus du e-Cadastre de la Direction Générale des Impôts (DGI). | Partiel | GeoJSON, KML et texte des PDF lus. Aucun export e-Cadastre réel disponible pour l’essai. |
| 10 | Récupération automatisée des avis d'imposition foncière liés à un numéro de parcelle (Impôt Foncier). | Service externe requis | Avis enregistré à la main. |
| 11 | Vérification en ligne de la validité des Quitus fiscaux et Attestations de régularité fiscale. | Service externe requis | Quitus et échéance suivis, sans contrôle en ligne. |
| 12 | Synchronisation des arrêtés d'approbation de lotissement publiés au Journal Officiel / portail MCLU. | Service externe requis | Référence à saisir à la main. |
| 13 | Scanner et décodeur natif des QR Codes officiels apposés sur les nouveaux ACD, extraits topographiques et attestations. | Partiel | QR lus et affichés. Aucun QR officiel essayé, authenticité à vérifier auprès du service émetteur. |
| 14 | Validation cryptographique de la signature numérique des documents émis par le Ministère de la Construction. | Service externe requis | Clé publique et format du ministère non disponibles. |
| 15 | Connecteur OneCI / ONI (pré-architecture) pour la vérification de l'identité des propriétaires et requérants. | Service externe requis | Lecture des pièces, sans vérification ONECI. |
| 16 | Interface de suivi des Certificats d'Urbanisme (zones constructibles, hauteurs autorisées R+X, emprises). | Disponible | Contrôle limité aux règles saisies depuis le certificat. |
| 17 | Interconnexion avec les référentiels des Plans Directeurs d'Urbanisme (PDU) du Grand Abidjan et des villes de l'intérieur. | Service externe requis | Données du PDU non fournies. |
| 18 | Récupération des couches de servitudes publiques officielles (lignes HT CIE, canalisations SODECI, AGEROUTE). | Service externe requis | Lignes et canalisations communautaires seulement. Couches CIE, SODECI et AGEROUTE à obtenir. |
| 19 | Synchronisation avec le registre du commerce (CEPICI / RCCM) pour vérifier l'identité des sociétés civiles immobilières (SCI). | Service externe requis | Référence saisie, sans interrogation du RCCM. |
| 20 | Système de mise en file d'attente (Webhook/Polling) pour notifier le cabinet dès qu'un statut change au MCLU. | Service externe requis | Dépend des connecteurs officiels. |
| 21 | Export formaté conforme aux standards d'échange de l'OGE-CI (Ordre des Géomètres-Experts de Côte d'Ivoire). | Service externe requis | Exports DXF et CSV. Format OGE-CI non communiqué. |
| 22 | Gestion sécurisée des certificats numériques et clés API gouvernementales (coffre-fort HSM / AES-256). | Partiel | Coffre AES-256-GCM, avec chiffrement de bout en bout au choix. Sans module matériel. |
| 23 | Mode de repli intelligent (OCR + saisie guidée) lorsque les serveurs administratifs externes sont indisponibles. | Disponible | Sans QR ni texte, le lecteur de texte local prend le relais. Relecture nécessaire. |
| 24 | Journalisation horodatée de chaque requête envoyée aux plateformes étatiques (preuve d'audit). | Partiel | Ouverture du portail notée, pas la requête faite dessus. |
| 25 | Tableau de bord de santé des connecteurs (statut en ligne/hors ligne des services tiers). | Partiel | Sources ouvertes mesurées, pas les services de l’État. |

## 2. Vérification foncière

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 26 | Moteur de recherche instantanée par combinaison Commune / Quartier / Lotissement / Îlot / Lot. | Disponible |  |
| 27 | Détection automatique des homonymies de lotissements (très fréquent dans le Grand Abidjan : ex. Songon, Bingerville, Anyama). | Disponible |  |
| 28 | Anti-Double Vente : alerte rouge immédiate si un couple Lot/Îlot existe déjà dans la base du cabinet ou d'un partenaire. | Disponible |  |
| 29 | Contrôle d'unicité de l'identifiant cadastral national (Numéro de Parcelle / Section). | Disponible |  |
| 30 | Vérification de cohérence entre la superficie déclarée sur l'attestation villageoise et la superficie réelle levée. | Disponible |  |
| 31 | Détection de tolérance d'écart de superficie (paramétrable : ex. alerte si écart > 2% ou 5%). | Disponible |  |
| 32 | Vérification de l'existence légale de l'îlot dans le plan de lotissement approuvé correspondant. | Partiel | Îlot et lot comparés au lotissement enregistré ou importé, pas au plan officiel approuvé. |
| 33 | Détection automatique des lots situés en zone non aedificandi (bas-fonds, talus instables, marécages, lits de rivière). | Partiel | Cours d’eau et zones humides ouverts, incomplets. Talus instables d’après vos zones saisies. |
| 34 | Vérification d'empiètement sur le domaine public maritime (littoral) ou lagunaire (lagune Ébrié, etc.). | Partiel | Mer et lagune d’après des données ouvertes, sans limite officielle du domaine public. |
| 35 | Vérification d'empiètement sur les réserves administratives (écoles, hôpitaux, marchés, espaces verts, voiries). | Partiel | Réserves du lotissement et zones saisies. Aucune couche officielle. |
| 36 | Détection des lots issus de lotissements non approuvés ou frappés d'un arrêté de suspension/annulation. | Disponible |  |
| 37 | Analyse de l'historique des morcellements : vérification que le lot enfant ne dépasse pas les limites du titre mère. | Disponible | Il faut les deux contours, sinon seules les surfaces sont comparées. |
| 38 | Vérification du statut des compensations villageoises (lots attribués aux propriétaires terriens coutumiers). | Disponible | Contrôle sur les données de l’agence. |
| 39 | Contrôle croisé entre le nom du Lotisseur / Guide villageois et le registre des lotisseurs autorisés. | Service externe requis | Registre des lotisseurs non fourni. |
| 40 | Vérification de l'authenticité du cachet et du numéro d'inscription OGE-CI d'un extrait topo externe importé (IA Vision). | Service externe requis | Annuaire OGE-CI non fourni. |
| 41 | Score de fiabilité foncière automatique (Indice de risque de 0 à 100 : Vert = Sécurisé, Orange = À vérifier, Rouge = Litigieux). | Disponible |  |
| 42 | Rapport de Due Diligence Foncière généré en PDF en un clic pour les acheteurs, banques et notaires. | Disponible |  |
| 43 | Détection automatique des litiges judiciaires enregistrés sur un lot (saisies conservatoires, hypothèques, oppositions). | Service externe requis | Litiges saisis à la main. Aucune source judiciaire ouverte. |
| 44 | Vérification de concordance entre le numéro de borne physique et le tableau de coordonnées du plan. | Disponible |  |
| 45 | Alerte si un lot chevauche une forêt classée ou un parc national (données SODEFOR / OIPR). | Partiel | Données ouvertes partielles, sans données SODEFOR ni OIPR. |
| 46 | Vérification automatique des distances réglementaires par rapport aux axes routiers majeurs (alignement). | Partiel | Reculs saisis avec leur référence, contrôlés sur les zones et, après recherche, sur les voies ouvertes. Tracé proche de l’axe, à mesurer sur place. |
| 47 | Détection de discordance entre le nom du propriétaire sur la Lettre d'Attribution et la pièce d'identité fournie. | Disponible |  |
| 48 | Contrôle de validité temporelle des pièces (ex. Certificat de localisation de moins de 3 mois). | Disponible |  |
| 49 | Liste noire (Blacklist) partagée et anonymisée des faux documents et numéros de lots litigieux détectés. | Partiel | Liste interne à l’agence, sans partage entre cabinets. |
| 50 | Archivage à valeur probante de chaque vérification effectuée avec horodatage certifié. | Partiel | Horodatage RFC 3161 automatique si une autorité est réglée. Aucune autorité publique essayée. |

## 3. Géolocalisation et SIG

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 51 | Géolocalisation inversée par saisie : tapez Lot X, Îlot Y, Lotissement Z pour centrer automatiquement la carte satellite. | Disponible | Image satellite à 10 m. |
| 52 | Géolocalisation par scan/photo d'un extrait topographique : OCR automatique des coordonnées X/Y du tableau des bornes et placement instantané sur la carte. | Disponible | Lecture sur l’appareil, relecture obligatoire avant placement. |
| 53 | Conversion instantanée et bidirectionnelle entre WGS 84 / UTM Zone 30N, Zone 29N et Latitude/Longitude (EPSG:4326). | Disponible |  |
| 54 | Conversion vers les anciens systèmes locaux ivoiriens (Clarke 1880 / Locaux Abidjan) avec paramètres de transformation Helmert. | Disponible | Paramètres saisis avec leur origine. |
| 55 | Saisie directe de coordonnées DMS (Degrés, Minutes, Secondes) ou Degrés Décimaux pour localiser une borne. | Disponible |  |
| 56 | Affichage multi-fonds de carte : Satellite haute résolution (Maxar/ESRI/Google), OpenStreetMap, CartoDB et Orthophotos drone. | Partiel | Sentinel-2, OpenStreetMap et orthophoto locale. Les fonds commerciaux demandent un contrat. |
| 57 | Superposition (Overlay) dynamique de plans papier scannés (géoréférencement par 3 points de calage minimum). | Disponible | Calage sur trois points au moins. Le fond reste sur l’appareil, non chiffré. |
| 58 | Calcul automatique du centroïde (point central GPS) d'un lot pour générer un lien de guidage Google Maps / Waze. | Disponible |  |
| 59 | Partage d'itinéraire exact vers un lot via WhatsApp/SMS en un clic pour guider les clients ou les ouvriers. | Disponible |  |
| 60 | Affichage en temps réel de la position du géomètre sur le terrain avec flèche de guidage vers chaque borne (Stakeout / Implantation). | Disponible |  |
| 61 | Mesure instantanée sur carte : distances, azimuts, gisements, périmètres et surfaces exactes en m², ares et hectares. | Disponible |  |
| 62 | Génération automatique de couches de chaleur (Heatmaps) des zones d'intervention, des ventes et des prix au m². | Disponible | D’après les éléments localisés de l’agence. |
| 63 | Visualisation des courbes de niveau et du Modèle Numérique de Terrain (MNT) pour détecter les pentes et bassins versants. | Disponible | Relief à 30 m, toits et arbres compris. Bassin versant limité à la zone étudiée. |
| 64 | Analyse automatique d'inondabilité (simulation d'écoulement des eaux de pluie sur une parcelle). | Partiel | Écoulement, creux et bassin versant estimés, sans nappe, caniveaux ni ouvrages. |
| 65 | Gestion des calques SIG hiérarchisés (Parcelles, Bornes, Voiries, Bâti, Réseaux CIE/SODECI, Hydrographie, Toponymie). | Partiel | Réseaux CIE et SODECI officiels absents. Couches importées seulement. |
| 66 | Filtrage spatial avancé (ex. : "Afficher tous les lots disponibles de plus de 500 m² dans un rayon de 2 km d'un lycée"). | Disponible |  |
| 67 | Export géoréférencé en KML / KMZ (ouvrable directement sur Google Earth), GeoJSON, Shapefile (.SHP) et GeoTIFF. | Disponible | UTM WGS 84, 4 096 pixels au plus, sans fond OpenStreetMap. |
| 68 | Import massif de fichiers SIG/DAO sans perte de projection géographique. | Partiel | DXF texte et binaire lus. DWG non lu. 5 000 éléments et 20 Mo au plus. |
| 69 | Snapping (Accrochage aux objets) intelligent sur les bornes et limites cadastrales existantes. | Disponible |  |
| 70 | Recherche de proximité (Points d'intérêt : écoles, hôpitaux, pharmacies, routes bitumées, arrêts de bus SOTRA, lagune). | Disponible | Base ouverte jusqu’à 5 km, communautaire et incomplète. |
| 71 | Calcul automatique de la distance linéaire entre le lot et la route bitumée ou le réseau électrique le plus proche. | Disponible | Distance à vol d’oiseau. Revêtement et lignes selon la source. |
| 72 | Historique satellitaire (Time-lapse) pour vérifier si le terrain était déjà occupé ou bâti à une date antérieure. | Disponible | Images de 10 m par pixel depuis 2017. Une petite maison ne se voit pas. |
| 73 | Génération d'une fiche de localisation GPS imprimable avec QR Code Google Maps et vue satellite cadrée. | Disponible | Fiche avec QR Google Maps et image à 10 m. |
| 74 | Synchronisation bidirectionnelle avec QGIS (via plugin PostGIS intégré). | Partiel | Lecture, ajout, modification et suppression avec un droit distinct. Contour multiple ou troué enregistré en une fiche par partie. Pas de PostGIS. |
| 75 | Mode boussole / réalité augmentée (AR) sur mobile pour visualiser virtuellement les limites du lot à travers la caméra du téléphone. | Disponible | Plusieurs mètres d’erreur avec un téléphone. À essayer sur votre appareil. |

## 4. Topographie

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 76 | Import natif des carnets de terrain GPS/GNSS RTK (CSV, TXT, RINEX, RW5, JOB, DC). | Partiel | CSV, TXT, RW5, JobXML et Nikon RAW dans le carnet, RINEX dans Récepteur GNSS. JOB et DC non lus. |
| 77 | Import natif des levés de Stations Totales (Leica GSI, Trimble SDR, Topcon RAW, Sokkia). | Partiel | Leica GSI, Sokkia SDR, Topcon GTS et Nikon RAW. Formats binaires et autres variantes Topcon absents. |
| 78 | Connexion Bluetooth directe aux récepteurs GNSS/RTK pour enregistrer les points sans fichier intermédiaire. | Partiel | Récepteurs NMEA 0183 dans Chrome ou Edge, corrections NTRIP comprises. Non essayé avec un matériel ni un réseau réels. Pas de réglage du récepteur. |
| 79 | Traitement des données Post-Processing (PPK) et correction différentielle (compatibilité stations permanentes). | Disponible | Fichiers RINEX 2 et 3 à fournir. Aucun téléchargement de stations. |
| 80 | Import des relevés Photogrammétrie Drone (nuages de points LAS/LAZ, orthomosaïques, modèles 3D OBJ). | Partiel | LAS, LAZ et OBJ lus, faces OBJ affichées en 3D sans texture. Orthomosaïques non affichées. |
| 81 | Gestion automatique des tolérances de précision (HRMS, VRMS, PDOP, statut Fix/Float) avec rejet des points imprécis. | Disponible |  |
| 82 | Calcul automatique des cheminements polygonaux (fermés, encadrés, antenne) avec compensation par les moindres carrés. | Disponible |  |
| 83 | Calcul des rayonnements, intersections, relèvements et rabattements. | Disponible |  |
| 84 | Calcul des dénivelés et nivellement direct/indirect avec compensation des erreurs de fermeture. | Disponible |  |
| 85 | Édition et filtrage des nuages de points (suppression automatique du bruit, végétation ou véhicules). | Partiel | Bruit, maille, classes, retours et hauteur. Pas de reconnaissance des véhicules. |
| 86 | Création automatique de triangulation de Delaunay (TIN) et génération de courbes de niveau maîtresses et secondaires. | Disponible |  |
| 87 | Calcul précis des cubatures (volumes de déblais et remblais) entre deux levés à des dates différentes. | Disponible |  |
| 88 | Génération des profils en long et profils en travers pour les études de VRD (Voirie et Réseaux Divers). | Disponible |  |
| 89 | Codification automatique sur le terrain (ex. CL = clôture, BD = borne, AR = arbre, PV = poteau) pour le dessin auto. | Disponible |  |
| 90 | Gestion de la hauteur de prisme et de l'excentrement de station avec recalcul dynamique. | Disponible |  |
| 91 | Comparaison automatique entre les coordonnées théoriques (plan de projet) et coordonnées réelles (implantation). | Disponible |  |
| 92 | Génération du carnet de levé normalisé et exportable en PDF/Excel pour vérification par les ingénieurs. | Disponible |  |
| 93 | Historisation complète des campagnes de levé sur un même site (suivi de l'évolution d'un chantier). | Disponible |  |
| 94 | Gestion des levés d'intérieur et de façades (plans de récolement, plans d'architecture existante). | Disponible | Rectangles, murs obliques et murs en arc. |
| 95 | Import des données LiDAR (terrestre ou aéroporté) pour les grands domaines agricoles ou forestiers. | Partiel | LAS jusqu’à 1 Go et LAZ jusqu’à 200 Mo, réduits à 4 500 points. Très gros fichier non essayé. |
| 96 | Calcul de la superficie réelle en pente vs superficie projetée à l'horizontale. | Disponible |  |
| 97 | Validation des levés par le Chef de Brigade avant envoi au service DAO. | Disponible |  |
| 98 | Export direct des listes de coordonnées d'implantation vers le contrôleur terrain. | Disponible |  |
| 99 | Outil de vérification de géométrie (détection de polygones croisés, auto-intersections, doublons de points). | Disponible |  |
| 100 | Calcul des erreurs moyennes quadratiques (EMQ) exigées pour les rapports techniques. | Disponible |  |

## 5. Plans et DAO

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 101 | Génération automatique en 1 clic des Extraits Topographiques conformes au modèle officiel du MCLU. | Partiel | Plan de projet imprimable. Modèle MCLU non fourni. |
| 102 | Génération automatique des Plans de Situation et Plans de Localisation aux échelles normalisées (1/200, 1/500, 1/1000, 1/2000, 1/5000). | Disponible | Du 1/200 au 1/5000. |
| 103 | Insertion automatique du tableau des coordonnées (X, Y, Z), des distances entre bornes et des gisements. | Disponible |  |
| 104 | Calcul et affichage automatique de la contenance légale (ex: 05 a 00 ca / 500 m²). | Disponible |  |
| 105 | Habillage cartographique automatique : rose des vents, nord magnétique/géographique, échelle graphique et numérique. | Disponible | Modèle WMM2025 valable jusqu’au 31/12/2029, sans anomalies locales. |
| 106 | Gestion des cartouches personnalisables aux couleurs du cabinet avec logo, agrément OGE-CI et signature. | Disponible | Signature à apposer par le géomètre. |
| 107 | Génération automatique des Plans de Morcellement et Plans de Lotissement (numérotation séquentielle des lots et îlots). | Disponible | Projet à valider par un géomètre-expert et un urbaniste. |
| 108 | Algorithme d'aide au découpage parcellaire (division d'un grand terrain en lots de surfaces égales avec voirie optimisée). | Disponible |  |
| 109 | Génération des Plans de Bornage Contradictoire avec zone dédiée aux signatures des riverains. | Disponible | Texte du procès-verbal à faire valider par le cabinet. |
| 110 | Production des Plans d'État des Lieux (bâti existant, clôtures, puits, plantations, cultures pérennes). | Disponible | Repose sur les codes saisis sur le terrain. |
| 111 | Export vectoriel natif AutoCAD (.DXF et .DWG) avec respect strict des calques (layers), couleurs et épaisseurs de trait. | Partiel | DXF 2000 avec calques, couleurs et épaisseurs. Pas de DWG. |
| 112 | Import et édition légère de fichiers DXF/DWG directement dans le navigateur (sans licence AutoCAD obligatoire). | Partiel | DXF texte et binaire. Splines, ellipses et cotes en lignes, hachures par leur contour. Pas de DWG. |
| 113 | Génération de Dossiers Techniques complets (Page de garde, mémoire technique, tableau des coordonnées, extrait topo, plan de situation, PV). | Disponible | Mémoire rédigé par le géomètre. Photos à recharger à chaque session. |
| 114 | Numérotation automatique et infalsifiable de chaque plan émis (ex: CAB-2026-ABJ-00452-V1). | Partiel | Numéro chaîné, attribué par le serveur et jamais réutilisé. Un accès direct à la base permettrait de refaire la chaîne. |
| 115 | Gestion du versionnement des plans (V1, V2, V3) avec blocage de modification sur une version validée. | Disponible |  |
| 116 | Filigrane automatique ("PROJET / NON VALABLE POUR VENTE") sur les brouillons et versions non soldées. | Disponible | Choisir une parcelle enregistrée pour relier le solde. |
| 117 | Export PDF haute résolution (300/600 DPI) prêt pour traceur grand format (A0, A1, A2, A3, A4). | Disponible | PDF vectoriel du A4 au A0. Traceur non piloté. |
| 118 | Génération automatique des fiches d'identification de parcelles avec photos intégrées. | Disponible | Photos ajoutées à la main, non conservées. |
| 119 | Bibliothèque de symboles topographiques normalisés (bornes ciment, bornes fer, regards, pylônes, arbres, tombes). | Disponible |  |
| 120 | Annotations automatiques des noms de riverains (Nord, Sud, Est, Ouest) et des voies adjacentes. | Disponible | Proposés d’après les parcelles et voies enregistrées, à contrôler. |
| 121 | Génération des États Descriptifs de Division (EDD) pour la mise en copropriété d'immeubles. | Partiel | Projet à faire établir par un notaire. |
| 122 | Mise en page automatique de Plans de Récolement (après travaux VRD ou construction). | Disponible | Nomenclature tirée des codes de réseaux levés. |
| 123 | Conversion directe de PDF vectoriels en polylignes modifiables dans le module DAO. | Disponible |  |
| 124 | Calcul et insertion automatique du bilan des surfaces sur les plans de lotissement (cessible, voirie, équipements, espaces verts). | Disponible |  |
| 125 | Envoi direct des plans générés vers la file d'attente d'impression grand format (traceurs HP DesignJet, etc.). | Service externe requis | Traceur et pilote de l’agence requis. |

## 6. Procédures urbaines

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 126 | Pipeline Kanban configurable pour le suivi des dossiers d'Arrêté de Concession Définitive (ACD). | Disponible |  |
| 127 | Checklist dynamique des pièces obligatoires pour chaque procédure (Demande, CNI, Attestation villageoise, Dossier technique, etc.). | Disponible | Liste à adapter par l’agence et à valider par un juriste. |
| 128 | Suivi étape par étape au Guichet Unique du Foncier (GUF) avec numéros de récépissé et dates de dépôt. | Disponible |  |
| 129 | Gestion des dossiers de Titre Foncier (TF) et suivi des réquisitions d'immatriculation. | Disponible |  |
| 130 | Gestion des demandes de Certificat de Propriété Foncière (CPF) et états fonciers. | Disponible |  |
| 131 | Suivi des procédures de Mutation Foncière (vente, donation, succession, apport en société). | Disponible |  |
| 132 | Gestion des Lettres d'Attribution (LA) et suivi de leur régularisation vers l'ACD. | Disponible |  |
| 133 | Suivi des Arrêtés de Concession Provisoire (ACP) et des mises en valeur exigées. | Disponible | Délais recopiés de l’acte. |
| 134 | Gestion complète des dossiers de Permis de Construire (dépôt, instruction, conformité). | Disponible |  |
| 135 | Suivi des Certificats de Conformité et Permis de Démolir. | Disponible |  |
| 136 | Gestion des dossiers d'Approbation de Lotissement (de l'enquête publique jusqu'à l'arrêté ministériel). | Disponible | Délais recopiés de l’acte. |
| 137 | Suivi des Frais et Taxes Domanières (frais d'instruction, prix de cession du terrain, droits d'enregistrement, timbre). | Disponible | Montants recopiés des avis. |
| 138 | Alerte automatique de délai dépassé à chaque étape (SLA configurables par ministère/service). | Disponible |  |
| 139 | Enregistrement des observations et motifs de rejet du Cadastre ou du Domaine Urbain avec suivi des corrections. | Disponible |  |
| 140 | Gestion des dossiers de régularisation foncière (quartiers précaires ou lotissements irréguliers). | Disponible |  |
| 141 | Suivi des Actes Administratifs et publication au Journal Officiel. | Disponible | Publication au Journal officiel saisie à la main. |
| 142 | Gestion des procurations et mandats spéciaux donnés au cabinet ou à un tiers. | Disponible |  |
| 143 | Suivi de la commission de bornage contradictoire (convocations, date, membres présents, résultats). | Disponible | Convocations imprimées, pas envoyées. |
| 144 | Génération automatique des courriers administratifs (lettres de relance, demandes d'état foncier, demandes d'audience). | Disponible | Courrier imprimé et consigné, pas transmis. |
| 145 | Affectation des dossiers à des agents de suivi (coursiers administratifs) avec suivi de leurs déplacements. | Disponible | Position relevée à l’arrivée et au départ, avec accord. |
| 146 | Regroupement des dossiers par client / promoteur / lotissement (dossiers parents et dossiers enfants). | Disponible | Rattachement fait à la main. |
| 147 | Calcul automatique du taux de réussite et du délai moyen d'obtention d'un ACD par commune. | Disponible | Peu fiable sous cinq dossiers terminés, ce que l’écran signale. |
| 148 | Gestion des dossiers de morcellement et fusion de parcelles. | Disponible |  |
| 149 | Suivi de la mainlevée d'hypothèque ou de saisie auprès de la Conservation Foncière. | Disponible |  |
| 150 | Archivage numérique indexé du Titre Définitif (ACD/TF) scanné avec lien direct vers la fiche client. | Partiel | Copie image réduite. Le PDF original demande le stockage externe. |

## 7. Foncier rural

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 151 | Workflow complet conforme à la Loi n°98-750 relative au Domaine Foncier Rural. | Partiel | Points manquants signalés. Conformité à valider avec l’AFOR. |
| 152 | Gestion des opérations de Délimitation des Territoires de Villages (DTV). | Partiel | Village et sous-préfecture suggérés et comparés à la position, sans tracé officiel. |
| 153 | Enregistrement des Comités Villageois de Gestion Foncière Rurale (CVGFR) et listes des membres. | Disponible |  |
| 154 | Gestion des Sous-préfets et présidents des Comités de Gestion Foncière Rurale (CGFR). | Disponible |  |
| 155 | Suivi des Certificats Fonciers (CF) Individuels et Certificats Fonciers Collectifs. | Disponible |  |
| 156 | Enregistrement numérique du Dossier d'Enquête Officielle (PV d'ouverture et de clôture). | Disponible | Modèle interne, pas un formulaire officiel. |
| 157 | Saisie guidée du Constat d'existence continue et paisible des droits coutumiers. | Disponible | Modèle interne, pas un formulaire officiel. |
| 158 | Gestion des PV de palabre avec capture des signatures / empreintes digitales des chefs de village et notables. | Partiel | Signature à l’écran, aucune empreinte digitale. |
| 159 | Suivi de la Publicité foncière rurale (période légale d'affichage de 3 mois avec compteur de fin automatique). | Disponible |  |
| 160 | Gestion des oppositions et contestations survenues pendant la période de publicité et suivi de leur règlement. | Disponible |  |
| 161 | Workflow de conversion du Certificat Foncier en Titre Foncier (pour les nationaux) ou en Bail Emphytéotique (pour les non-nationaux). | Disponible |  |
| 162 | Inventaire des cultures pérennes (cacao, hévéa, palmier à huile, anacarde, café, teck) avec estimation de surface et âge. | Disponible |  |
| 163 | Gestion des contrats agraires (bail rural, métayage, planter-partager) conformes aux règles AFOR. | Disponible | Clauses à faire valider. |
| 164 | Identification et cartographie des forêts sacrées, cimetières villageois et zones de pâturage. | Partiel | Cimetières et bois de la source enregistrables. Forêts sacrées et pâturages à tracer. |
| 165 | Gestion des sociétés agro-industrielles (grands périmètres de plusieurs milliers d'hectares). | Disponible | Blocs dessinés et cliquables sur la carte, créés depuis une mesure. |
| 166 | Calcul automatique des redevances et indemnités de déguerpissement / destruction de cultures. | Disponible | Barème saisi par l’agence. |
| 167 | Interface multilingue audio/visuelle simplifiée pour recueillir les déclarations sur le terrain rural. | Partiel | Voix locales à enregistrer par le cabinet. |
| 168 | Gestion des mandataires de famille dans le cadre des certificats fonciers collectifs (liste de tous les ayants droit). | Disponible |  |
| 169 | Suivi des dossiers d'immatriculation au nom de l'État pour les terres sans maître. | Disponible |  |
| 170 | Génération automatique des fiches d'enquête socio-foncière. | Disponible | Modèle interne, pas la fiche officielle. |
| 171 | Module d'export conforme aux cahiers des charges des programmes financés par les bailleurs (Banque Mondiale, UE, AFD, etc.). | Partiel | Colonnes configurables, aucun format officiel fourni. |
| 172 | Suivi des opérations de sécurisation foncière de masse (tableaux de bord d'avancement par village). | Disponible |  |
| 173 | Cartographie des cours d'eau, pistes rurales et limites de sous-préfectures. | Disponible | Cours d’eau, pistes et sous-préfectures d’après des sources ouvertes, sans valeur officielle. |
| 174 | Gestion de la traçabilité des opérateurs techniques agréés (OTA) intervenant en sous-traitance. | Disponible | Agrément contrôlé d’après la saisie, pas auprès de l’AFOR. |
| 175 | Reporting statistique sur le nombre d'hectares sécurisés, le genre (part des femmes propriétaires) et le nombre de CF signés. | Disponible |  |

## 8. Lotissement et commercialisation

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 176 | Gestion de A à Z d'une opération de lotissement (du terrain brut à la revente des lots individuels). | Disponible |  |
| 177 | Plan de masse interactif du lotissement avec coloration dynamique par statut (Libre, Option, Réservé, Vendu, Payé, Litigieux, Équipement). | Déjà présent |  |
| 178 | Filtrage instantané sur le plan de lotissement par tranche de prix, surface, orientation ou proximité d'une voie bitumée. | Disponible | Façade calculée si le contour et l’emprise de la voie existent. |
| 179 | Gestion des grilles tarifaires par zone (ex. bordure de grande voie = prix premium, lot d'angle = +15%, intérieur = prix standard). | Disponible | Taux fixés par l’agence. |
| 180 | Gestion des propriétaires terriens (villageois) : calcul automatique de la clé de répartition (ex: 60% village / 40% aménageur ou géomètre). | Disponible |  |
| 181 | Suivi des quittances de cession villageoise et des attestations signées par le chef du village et le comité foncier. | Disponible | Pièces saisies à la main. |
| 182 | Gestion des options de réservation temporaires (expiration automatique après X heures/jours si l'acompte n'est pas versé). | Disponible | À activer par la direction. Contrôle quotidien en ligne. |
| 183 | Suivi des ventes échelonnées (apport initial + mensualités sur 12, 24, 36 ou 60 mois). | Disponible |  |
| 184 | Génération automatique des contrats de réservation, promesses de vente et attestations de vente définitive. | Partiel | Trames factuelles. Clauses à fournir par un juriste. |
| 185 | Suivi des travaux d'aménagement (VRD) : décapage, ouverture de voies, reprofilage, électrification, adduction d'eau. | Disponible |  |
| 186 | Calcul du coût de revient au m² aménagé (acquisition + topographie + taxes + travaux VRD + frais commerciaux). | Disponible |  |
| 187 | Suivi des commissions des apporteurs d'affaires et agents commerciaux sur chaque lot vendu. | Disponible | Un versement ne dépasse jamais la commission due. |
| 188 | Gestion des désistements, annulations et transferts/cessions de lots entre clients. | Disponible | Le transfert change l’acquéreur de la vente et celui du lot. |
| 189 | Suivi de la remise physique des clés / présentation officielle du lot sur le terrain avec PV signé. | Disponible | PV de remise signé, sans suivi séparé des clés. |
| 190 | Gestion de l'inventaire des bornes physiques posées vs bornes arrachées/à remplacer. | Disponible |  |
| 191 | Tableau de bord commercial de la force de vente (objectif vs réalisé par lotissement et par mois). | Disponible |  |
| 192 | Microsite public / Catalogue en ligne généré automatiquement pour présenter les lots disponibles aux acheteurs (y compris la diaspora). | Disponible | Page publique et catalogue avec une adresse courte choisie, réservée et révocable. |
| 193 | Gestion des campagnes de promotion et remises exceptionnelles (ex: paiement cash -10%). | Disponible | La campagne se rattache à la vente, le serveur en contrôle les conditions. |
| 194 | Gestion des groupements / mutuelles d'acquisition de terrains (entreprises, coopératives). | Disponible |  |
| 195 | Calcul automatique de la marge nette prévisionnelle vs réelle de l'opération de lotissement. | Disponible | Dépend des dépenses rattachées. |
| 196 | Suivi des dossiers de viabilisation (plans d'exécution, attachements de travaux, décomptes entrepreneurs). | Disponible | Quantités saisies. |
| 197 | Gestion des réserves foncières stratégiques conservées par le promoteur. | Disponible | Un lot en réserve ne peut pas être vendu. |
| 198 | Alerte de retard de paiement d'échéance avec procédure de mise en demeure graduée. | Disponible |  |
| 199 | Export des listes de bénéficiaires conformes aux formats exigés par le Ministère pour l'approbation finale. | Partiel | Format du Ministère non fourni. |
| 200 | Intégration de visites virtuelles 3D / Drone 360° directement rattachées aux lots sur le plan interactif. | Disponible | Vue 360° et points d’intérêt publiés au choix sur le portail ou la page publique, sans position GPS. |

## 9. Gestion locative

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 201 | Gestion complète du patrimoine immobilier (terrains nus, villas, duplex, appartements, bureaux, magasins, entrepôts). | Déjà présent |  |
| 202 | Base de données hiérarchisée : Immeuble > Bâtiment > Étage > Unité/Lot. | Disponible | Immeuble, bâtiment, étage et porte saisis à la main. |
| 203 | États des lieux d'entrée et de sortie numériques sur tablette avec photos horodatées, commentaires et signatures tactiles. | Déjà présent |  |
| 204 | Comparaison automatique entre l'état des lieux d'entrée et de sortie pour calculer les retenues sur caution. | Déjà présent |  |
| 205 | Génération automatique des baux d'habitation et baux commerciaux (conformes au droit OHADA). | Partiel | Modèles de baux à faire valider par un juriste. |
| 206 | Gestion des cautions, avances sur loyers et frais d'agence selon les plafonds légaux en Côte d'Ivoire. | Déjà présent |  |
| 207 | Génération et envoi automatique des appels de loyers et quittances mensuelles par email/WhatsApp/SMS. | Partiel | Envoi par courriel seulement. WhatsApp et SMS restent manuels. |
| 208 | Gestion des révisions annuelles/triennales de loyers avec notifications légales préalables. | Partiel | Indice saisi par l’agence, aucune source officielle. |
| 209 | Suivi automatisé des impayés de loyers et workflow de relance (amiable → mise en demeure → huissier). | Déjà présent |  |
| 210 | Reddition des comptes propriétaires mensuelle/trimestrielle avec déduction automatique des honoraires de gestion et impôts. | Déjà présent |  |
| 211 | Gestion des travaux et maintenance : création de tickets par les locataires, demande de devis, suivi des artisans/prestataires. | Déjà présent |  |
| 212 | Calcul automatique des tantièmes de copropriété et quotes-parts des charges communes. | Disponible |  |
| 213 | Gestion du syndic de copropriété : appels de fonds, budget prévisionnel, gestion du fonds de réserve travaux. | Disponible | Appels, budget, fonds de travaux et comptabilité en partie double, avec régularisation et clôture. À faire valider par un expert-comptable. |
| 214 | Organisation des Assemblées Générales (AG) : convocations, feuilles de présence, votes électroniques et PV d'AG. | Disponible | Clôture manuelle. Le directeur confirme que la loi et le règlement permettent ce vote. |
| 215 | Gestion des contrats de prestataires d'immeuble (gardiennage, nettoyage, ascenseur, groupe électrogène, piscine). | Disponible |  |
| 216 | Suivi des compteurs individuels (CIE prépayé/postpayé, SODECI, gaz) lors des entrées/sorties. | Disponible | Relevés saisis à la main. |
| 217 | Calcul et déclaration des impôts locatifs (impôt sur le revenu foncier et impôt sur le patrimoine foncier). | Partiel | État préparatoire en espace locatif. Taux et références à saisir, aucune déclaration. |
| 218 | Gestion des assurances multirisques immeuble et loyers impayés avec alertes de renouvellement. | Disponible | Aucune transmission à l’assureur. |
| 219 | Portail dédié aux propriétaires-bailleurs pour suivre la rentabilité nette de leur patrimoine en temps réel. | Disponible | Rendement affiché si la valeur de tous les biens est saisie. |
| 220 | Portail dédié aux locataires pour payer leur loyer par Mobile Money et télécharger leurs quittances. | Partiel | Portail disponible. Paiement en ligne non essayé avec un compte réel. |
| 221 | Suivi du taux de vacance locative et du rendement locatif brut/net par immeuble. | Déjà présent |  |
| 222 | Gestion des locations saisonnières / meublées (calendrier de réservation et tarification à la nuitée). | Disponible | En espace locatif. Paiements des séjours non repris en caisse ni en comptabilité. |
| 223 | Gestion des mandats de gestion locative et alertes avant échéance de renouvellement. | Déjà présent |  |
| 224 | Suivi des litiges locatifs et procédures d'expulsion (dossier avocat/huissier/tribunal). | Partiel | Pièces jointes de 900 Ko, échéances et agenda. Aucun délai légal fourni. |
| 225 | Historique financier et technique complet de chaque bien depuis sa mise en gestion. | Déjà présent |  |

## 10. Expertise

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 226 | Module d'estimation de la valeur vénale et de la valeur locative selon les normes internationales (RICS/TEGoVA) et locales. | Partiel | Calculs indicatifs, conformité IVS non certifiée. |
| 227 | Base de données interne des transactions comparables au m² par commune, quartier et type de bien. | Disponible |  |
| 228 | Méthode par comparaison directe avec coefficients d'ajustement (standing, vétusté, emplacement, vue, titre foncier). | Disponible | Coefficients fixés par l’expert. |
| 229 | Méthode par capitalisation des revenus et actualisation des flux de trésorerie (DCF). | Disponible |  |
| 230 | Méthode par coût de remplacement / bilan promoteur (pour les terrains à bâtir). | Disponible | Calcul hors impôts. |
| 231 | Génération automatique de rapports d'expertise immobilière complets pour les banques (garantie hypothécaire). | Disponible | Valeurs figées à la validation. Les photos n’y sont pas comprises. |
| 232 | Modèles de rapports adaptés aux expertises judiciaires (nomination par le tribunal, délimitation, partage successoral). | Disponible |  |
| 233 | Module de gestion des partages successoraux (calcul des parts légales entre héritiers et tirage au sort de lots). | Partiel | Parts et référence saisies, aucune part légale calculée. |
| 234 | Évaluation des indemnités d'expropriation pour cause d'utilité publique (sol + bâtis + cultures + préjudice moral). | Disponible | État des indemnités par opération, imprimable et exportable. |
| 235 | Calcul automatique des coefficients de vétusté du bâti selon l'année de construction et l'état d'entretien. | Disponible |  |
| 236 | Intégration de la valeur des aménagements intérieurs (piscine, forage, groupe électrogène, clôture, climatisation). | Disponible | Coûts et vétusté fixés par l’expert. |
| 237 | Analyse de l'impact du statut juridique sur la valeur (ex: décote automatique pour un terrain sans ACD vs TF/ACD). | Disponible | Décotes fixées par l’expert. |
| 238 | Génération de tableaux de synthèse de valorisation (valeur de marché, valeur de vente forcée / liquidation, valeur assurable). | Disponible | Calculée si la décote est saisie. |
| 239 | Historisation des évolutions des prix du foncier dans le temps (courbe d'appréciation du quartier). | Disponible | Transactions de l’agence uniquement. |
| 240 | Gestion des frais et honoraires d'expertise (barèmes tribunaux ou banques). | Partiel | Tranches calculées, aucun barème officiel fourni. |
| 241 | Annexes photographiques automatiques (légendées et géolocalisées) intégrées dans le rapport PDF. | Disponible | 12 photos imprimées au maximum. |
| 242 | Workflow de relecture et de validation par un Expert Immobilier / Géomètre agréé près les tribunaux. | Partiel | Numéro d’agrément non vérifié. |
| 243 | Gestion des oppositions et contre-expertises avec comparaison côte à côte des rapports. | Disponible | Deux rapports à la fois. |
| 244 | Calcul de la valeur des baux emphytéotiques et droits d'usufruit / nue-propriété. | Partiel | Valeur indicative, barème fiscal à saisir. |
| 245 | Estimation du coût de construction prévisionnel (gros œuvre, second œuvre) via des ratios FCFA/m². | Disponible |  |
| 246 | Comparaison de plusieurs scénarios d'aménagement (ex: construire R+2 vs R+5 sur une même parcelle). | Disponible | Calcul hors impôts. |
| 247 | Export des données d'expertise vers des tableaux Excel / CSV pour les analystes bancaires. | Disponible |  |
| 248 | Gestion des audits de portefeuilles immobiliers (multi-actifs pour assurances, banques ou fonds d'investissement). | Disponible | Un bien sans valeur compte pour zéro. |
| 249 | Certification et horodatage des rapports d'expertise via QR Code anti-falsification. | Partiel | QR signé. Date certifiée si une autorité d’horodatage est réglée, révocation contrôlée. |
| 250 | Archivage légal de 10+ ans pour répondre aux réquisitions judiciaires ultérieures. | Partiel | Suppression bloquée après validation. Conservation externe à organiser. |

## 11. Sécurité et authentification

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 251 | Génération automatique d'un QR Code cryptographique unique sur chaque plan, extrait, devis, facture et rapport. | Disponible | QR signé sur les impressions foncières, baux, mandats, états des lieux, devis, décomptes et avis de révision. |
| 252 | Page web publique de vérification instantanée accessible en scannant le QR Code (affiche authenticité, nom du géomètre, superficie, date, aperçu flouté/miniature). | Disponible | Aperçu choisi et fourni par le cabinet. |
| 253 | Signature électronique qualifiée du Géomètre-Expert agréé avec intégration du cachet officiel et numéro d'ordre OGE-CI. | Service externe requis | Prestataire de signature qualifiée requis. |
| 254 | Horodatage cryptographique (RFC 3161 / Hash SHA-256) prouvant la date exacte de création d'un document. | Partiel | Autorité à choisir par la direction. Révocation contrôlée par OCSP et CRL, « inconnu » sans réponse. |
| 255 | Option d'ancrage des empreintes numériques (Hash) de titres et plans sur une Blockchain (preuve d'antériorité immuable). | Partiel | Preuve OpenTimestamps codée, envoi et contrôle Bitcoin non vérifiés en conditions réelles. |
| 256 | Chiffrement de bout en bout (AES-256 / TLS 1.3) pour les documents sensibles stockés et transmis. | Partiel | Bout en bout au choix, par élément du coffre. Autres documents : HTTPS et chiffrement au repos. |
| 257 | Authentification multi-facteurs (2FA / MFA par SMS, email ou application Authenticator) obligatoire pour les comptes sensibles. | Disponible | Application d’authentification seulement, ni SMS ni courriel. |
| 258 | Gestion granulaire des accès (RBAC) : permissions au niveau de la création, lecture, modification, suppression, export et validation. | Déjà présent |  |
| 259 | Verrouillage géographique / IP (possibilité de restreindre l'accès au back-office aux adresses IP du cabinet). | Disponible |  |
| 260 | Journal d'audit (Audit Log) immuable : trace de toute action (qui a vu, modifié, supprimé ou téléchargé quel fichier, quand et depuis quel appareil). | Disponible | Ouvertures de registres et de fiches notées si la direction active la règle. Hors ligne, heure de l’appareil. |
| 261 | Protection contre le vol de base de données : filigrane dynamique invisible/visible comportant l'ID de l'utilisateur qui exporte un plan. | Partiel | Marque dans les plans, CSV, XLSX, PPTX, PNG et TIFF. Fichiers Sage et Odoo retrouvés par leur empreinte s’ils n’ont pas changé. |
| 262 | Alerte de sécurité en temps réel en cas de téléchargement massif ou de tentatives de connexion suspectes. | Partiel | Alertes par règles fixes. |
| 263 | Système de validation à double clé (Four-Eyes Principle) avant la suppression d'un dossier ou l'émission d'un document officiel. | Disponible | Deux comptes tenus par une même personne ne sont pas détectables. |
| 264 | Sauvegardes automatisées quotidiennes chiffrées avec réplication multi-zones (RPO < 1h, RTO < 4h). | Partiel | Copie horaire sur serveur permanent, quotidienne sur Vercel. Aucun hébergeur réel essayé. |
| 265 | Plan de reprise d'activité (PRA) automatisé et tests de restauration périodiques. | Partiel | Reprise dans une base neuve essayée et mesurée par script. Pas de bascule automatique. |
| 266 | Conformité avec la Loi ivoirienne n°2013-450 relative à la protection des données à caractère personnel (déclarations ARTCI). | Partiel | Outils RGPD et ARTCI, démarches à la charge de l’agence. |
| 267 | Gestion des consentements clients pour le traitement des données personnelles et biométriques. | Déjà présent |  |
| 268 | Anonymisation automatique des données sensibles lors de l'exportation pour des études statistiques. | Disponible |  |
| 269 | Déconnexion automatique des sessions inactives (délai paramétrable). | Disponible | Délai réglé par la direction. |
| 270 | Contrôle strict de la liste des appareils mobiles autorisés (Mobile Device Management léger) pour les tablettes terrain. | Disponible | Liste par navigateur, pas par numéro de série. |
| 271 | Effacement à distance (Remote Wipe) des données hors-ligne sur une tablette perdue ou volée. | Partiel | Effacement quand l’appareil ouvre l’application avec Internet. |
| 272 | Sécurisation des API par OAuth2 / JWT avec expiration courte et limitation de débit (Rate Limiting). | Disponible | Jeton de 15 minutes, 120 appels par minute et par clé. |
| 273 | Scans de vulnérabilités et journalisation des accès API des partenaires externes (notaires, banques). | Partiel | Appels journalisés 90 jours. Failles suivies par l’audit npm hebdomadaire. |
| 274 | Détection automatique des tentatives d'usurpation de document interne (altération d'un seul pixel = invalidation du hash). | Disponible | Contrôle quotidien sur serveur permanent, sinon par bouton. |
| 275 | Espace coffre-fort numérique dédié aux actes authentiques et pièces maîtresses du cabinet. | Disponible | 2,9 Mo par pièce. La clé VAULT_KEY est nécessaire pour restaurer. |

## 12. Facturation et finances

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 276 | Devis intelligents avec grilles tarifaires paramétrables (bornage, morcellement, ACD, levé de masse, expertise, VRD). | Disponible |  |
| 277 | Calcul automatique des honoraires selon le barème OGE-CI ou au prorata de la superficie / valeur vénale. | Service externe requis | Barème OGE-CI non fourni. |
| 278 | Facturation conforme aux exigences de la DGI (Direction Générale des Impôts) de Côte d'Ivoire (NCC, Régime d'imposition, TVA 18%, Retenues AIRSI). | Partiel | Mentions saisies par l’agence. Pas de facture normalisée électronique. |
| 279 | Intégration native de la Facture Normalisée Électronique (FNE) de la DGI. | Service externe requis | Agrément et accès FNE de la DGI requis. |
| 280 | Paiements Mobiles locaux intégrés : Wave CI, Orange Money, MTN MoMo, Moov Money via agrégateurs ou API directes. | Service externe requis | Contrat avec un agrégateur requis. Paiement constaté à la main. |
| 281 | Paiement par carte bancaire (Visa / Mastercard), idéal pour les clients de la diaspora à l'étranger. | Service externe requis | Code prêt. Contrat et clé Paystack requis, aucun paiement réel essayé. |
| 282 | Génération de liens de paiement sécurisés envoyés directement par WhatsApp ou SMS au client. | Service externe requis | Code prêt. Contrat et clé Paystack requis, aucun paiement réel essayé. |
| 283 | Réconciliation bancaire et Mobile Money automatique (mise à jour instantanée du solde client après paiement). | Partiel | CSV, Excel, OFX et MT940. À essayer avec un vrai relevé. |
| 284 | Gestion des paiements par tranches / échéanciers (ex: 40% commande, 30% levé terrain, 30% livraison du plan). | Disponible |  |
| 285 | Gestion des débours (avances de frais administratifs payées pour le compte du client : timbres, droits de bornage, GUF). | Disponible |  |
| 286 | Séparation comptable stricte entre honoraires du cabinet et fonds débours / taxes étatiques. | Disponible |  |
| 287 | Gestion des avoirs, remises commerciales et pénalités de retard. | Disponible | La clause de pénalité vient de l’agence. |
| 288 | Suivi automatique des créances clients (balance âgée : 30, 60, 90+ jours) avec relances automatisées. | Disponible |  |
| 289 | Gestion des budgets de mission terrain (carburant, péages, hébergement, per diem, main-d'œuvre temporaire, location 4x4). | Disponible |  |
| 290 | Validation des notes de frais des chefs de brigade avec scan photo des reçus sur mobile. | Disponible | Photo jointe à la dépense. À essayer avec votre téléphone. |
| 291 | Suivi de la petite caisse (espèces) du cabinet avec journal quotidien des entrées/sorties et justificatifs. | Déjà présent |  |
| 292 | Multi-devises (gestion native en FCFA / XOF, avec conversion indicative en EUR / USD pour la diaspora et les bailleurs). | Partiel | Pièces en FCFA avec contre-valeur. Cours saisis, euro à parité fixe. |
| 293 | Gestion des commandes fournisseurs et sous-traitants (bureau d'études, dessinateurs externes, huissiers). | Disponible |  |
| 294 | Calcul automatique de la rentabilité par dossier (chiffre d'affaires - temps passé - frais de mission - sous-traitance). | Disponible | Coûts horaires à saisir. |
| 295 | Tableau de bord financier en temps réel : CA encaissé, CA facturé, charges, trésorerie disponible, prévisions à 90 jours. | Disponible |  |
| 296 | Export comptable direct compatible SYSCOHADA (Sage Saari, Odoo, Excel). | Partiel | Mois clôturés, figés et chaînés par empreinte, régularisations au mois suivant. Import non essayé dans Sage ou Odoo. |
| 297 | Génération de reçus de paiement numérotés avec QR Code infalsifiable. | Disponible | Numéros jamais réutilisés, vérifiables par QR. |
| 298 | Gestion des retenues de garantie sur les gros marchés publics ou BTP. | Disponible |  |
| 299 | Alertes automatiques de seuils de dépenses (ex: dépassement du budget carburant sur un dossier). | Disponible |  |
| 300 | Reporting fiscal périodique (TVA collectée/déductible, AIRSI, synthèses mensuelles pour l'expert-comptable). | Partiel | TVA et AIRSI d’après vos taux. Ni formulaire DGI ni télédéclaration. |

## 13. Mobilité terrain

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 301 | Fonctionnement 100% hors-ligne (Offline-First) avec base de données locale chiffrée (SQLite / WatermelonDB). | Disponible | Tableur et carte préparée, après une première ouverture en ligne. Copies chiffrées sur l’appareil, hors fond de carte. |
| 302 | Synchronisation différentielle intelligente et reprise sur erreur dès le retour de la connexion 3G/4G/Wi-Fi. | Disponible |  |
| 303 | Téléchargement préalable des fonds de carte et couches SIG d'une zone géographique (cache tuiles hors-ligne). | Partiel | 20 zones au plus, sans copie des tuiles OpenStreetMap. |
| 304 | Réception des ordres de mission quotidiens avec détails du client, type de levé, coordonnées GPS et contact téléphonique. | Partiel | Avis limité aux appareils abonnés. Réception réelle non essayée. |
| 305 | Guidage GPS routier puis pédestre vers le site d'intervention. | Disponible |  |
| 306 | Prise de photos géolocalisées et horodatées des bornes implantées (avec filigrane GPS + date + numéro de borne). | Disponible |  |
| 307 | Capture vidéo courte du tour du terrain et des limites voisines (preuve de l'état d'occupation). | Disponible |  |
| 308 | Enregistrement audio des témoignages et déclarations coutumières sur le terrain (avec transcription IA optionnelle). | Disponible |  |
| 309 | Saisie guidée du PV de bornage contradictoire directement sur tablette ou smartphone. | Disponible | Le plan officiel reste établi par le géomètre-expert. |
| 310 | Signature tactile du propriétaire, des voisins riverains, des témoins et du géomètre directement sur l'écran. | Disponible | Signature interne, non qualifiée. |
| 311 | Capture photo des pièces d'identité (CNI/Passeport) des personnes présentes avec découpage automatique. | Déjà présent |  |
| 312 | Checklist de vérification terrain avant départ (ex. : "Toutes les bornes sont-elles photographiées ?", "Voisin Nord présent ?"). | Disponible |  |
| 313 | Suivi de la consommation carburant et du kilométrage véhicule au départ et au retour de mission. | Disponible | Compteur au départ et au retour, carburant et écart avec la distance estimée. Recul refusé sans motif. |
| 314 | Signalement instantané d'incidents terrain (opposition d'un tiers, menace, terrain inaccessible, borne détruite). | Disponible |  |
| 315 | Bouton SOS / Alerte sécurité envoyant immédiatement la position GPS de la brigade au cabinet en cas de litige tendu. | Partiel | Bandeau sur les écrans ouverts de l’agence. Ni SMS, ni appel des secours. |
| 316 | Mode d'économie d'énergie et d'écran lisible en plein soleil (contraste élevé pour usage extérieur). | Disponible | Lisibilité non essayée dehors. |
| 317 | Synchronisation directe des coordonnées brutes collectées depuis le carnet Bluetooth RTK vers le dossier du cloud. | Partiel | Points envoyés au carnet, données brutes enregistrées en fichier sur l’appareil. Non essayé avec un matériel réel. |
| 318 | Affichage des plans de lotissement et superposition de la position actuelle de l'opérateur pour implanter les piquets. | Disponible | Centimètres avec un récepteur RTK. Le téléphone seul sert à retrouver l’endroit. |
| 319 | Outil rapide de mesure de distance et surface par marche GPS (pour une première estimation de visite). | Disponible | Surface et erreur probable affichées, points à plus de 25 m écartés. |
| 320 | Messagerie terrain intégrée liée au dossier (permet au chef de brigade d'envoyer une photo au bureau pour avis immédiat). | Disponible | Connexion nécessaire pour joindre la photo. |
| 321 | Suivi du temps d'intervention réel sur le site (pointage géolocalisé début/fin). | Disponible |  |
| 322 | Compression intelligente des photos/vidéos avant upload pour économiser les données mobiles (Data-Saving Mode). | Déjà présent |  |
| 323 | Support Android et iOS optimisé pour tablettes durcies (IP67/IP68) et smartphones d'entrée/milieu de gamme. | Partiel | Application web et Android. iOS à valider sur appareil. |
| 324 | Fonctionnement fluide même avec peu de mémoire vive (RAM) et stockage local optimisé. | Partiel | Affichage limité aux lignes visibles. |
| 325 | Interface vocale de saisie rapide des notes terrain (pour opérateurs avec les mains occupées). | Déjà présent |  |

## 14. Portails clients

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 326 | Portail Client individuel (responsive web/mobile) permettant de suivre son dossier 24h/24. | Disponible |  |
| 327 | Barre de progression visuelle des étapes du dossier (ex: Devis validé → Levé effectué → Traitement DAO → Dépôt GUF → ACD obtenu). | Disponible |  |
| 328 | Dépôt sécurisé des pièces manquantes par le client depuis son téléphone (photo de CNI, ancienne attestation). | Disponible | Images et PDF, 700 Ko par fichier. |
| 329 | Téléchargement sécurisé des devis, factures, reçus de paiement, plans validés et titres finaux. | Partiel | Fichiers lourds déposés et repris par le portail, chiffrés et contrôlés. Stockage réel non essayé. |
| 330 | Paiement direct en ligne des tranches dues depuis le portail client (Wave, OM, MTN, CB). | Service externe requis | Code prêt. Contrat et clé Paystack requis, aucun paiement réel essayé. |
| 331 | Portail Notaires : espace multi-dossiers dédié aux études notariales partenaires. | Disponible |  |
| 332 | Envoi direct par le notaire de demandes de certificats de localisation, bornages et dossiers techniques. | Disponible |  |
| 333 | Accès en lecture seule pour le notaire aux rapports de vérification anti-fraude avant signature d'un acte de vente. | Disponible | Alertes issues des registres du cabinet. |
| 334 | Portail Banques & Établissements Financiers : suivi des demandes d'expertise immobilière et de garantie hypothécaire. | Disponible |  |
| 335 | Portail Promoteurs & Lotisseurs : visualisation en temps réel de l'avancement des ventes et encaissements de leur lotissement. | Disponible |  |
| 336 | Portail Diaspora : parcours simplifié à distance avec paiement international, procuration électronique et vidéos drone régulières du terrain. | Partiel | Procuration déposée, visée et révocable, photos et vidéos datées. Acte légalisé nécessaire, paiement international non essayé. |
| 337 | Messagerie contextuelle intégrée à chaque dossier (historique centralisé entre client, géomètre et notaire). | Disponible |  |
| 338 | Prise de rendez-vous en ligne avec le cabinet ou pour une visite de terrain selon les créneaux disponibles. | Disponible |  |
| 339 | Module de parrainage et satisfaction client (notation automatique après clôture de chaque dossier). | Disponible | Note saisie par l’agence. |
| 340 | Notifications multicanales personnalisables à chaque changement d'étape (WhatsApp Business API, SMS, Email, Push). | Partiel | Courriel et notifications. WhatsApp et SMS exigent un contrat. |
| 341 | Partage temporaire et sécurisé d'un dossier avec un tiers (ex: un avocat ou acheteur potentiel) via lien expirant. | Disponible |  |
| 342 | FAQ interactive intégrée expliquant aux clients les démarches foncières en Côte d'Ivoire (combien de temps pour un ACD, etc.). | Disponible |  |
| 343 | Simulateur de frais et honoraires indicatifs intégré au portail public du cabinet. | Disponible |  |
| 344 | Espace marque blanche (White-Label) : personnalisation du portail aux logo, couleurs et nom de domaine du cabinet. | Partiel | Logo, couleur à contraste vérifié et adresse courte par cabinet. Pas de nom de domaine propre. |
| 345 | Signature électronique à distance des devis et mandats directement sur le portail. | Partiel | Accord daté sur PDF, sans signature qualifiée. |
| 346 | Gestion des multi-comptes clients (ex: un directeur financier d'entreprise gérant les terrains de plusieurs filiales). | Disponible |  |
| 347 | Historique complet de tous les échanges et notifications envoyées au client. | Partiel | Courriels suivis. SMS et WhatsApp non automatiques. |
| 348 | Mode d'accessibilité simplifié pour les utilisateurs peu familiarisés avec l'informatique. | Disponible | Page unique sur le portail, texte agrandi et contraste renforcé par appareil. |
| 349 | Support de la langue Française (et Anglaise en option pour les investisseurs internationaux). | Disponible | Pages externes en français et anglais. Application interne en français. |
| 350 | Journal des connexions et téléchargements effectués par chaque client ou partenaire. | Disponible |  |

## 15. Matériel et logistique

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 351 | Inventaire détaillé de tous les équipements : GPS/GNSS RTK, Stations totales, Niveaux optiques/laser, Drones, Théodolites, Véhicules. | Disponible |  |
| 352 | Fiche matériel complète : marque, modèle, numéro de série, date d'achat, valeur, fournisseur, garantie et photo. | Disponible |  |
| 353 | Système de QR Code / Code-barres collé sur chaque appareil pour un scan rapide d'entrée/sortie du magasin. | Disponible | Étiquettes QR lues par caméra ou photo. Pas de code-barres. |
| 354 | Suivi en temps réel de l'affectation du matériel (En stock, Sur le terrain avec Brigade X, En maintenance, En panne). | Disponible |  |
| 355 | Gestion des check-in / check-out des valises d'instruments avec vérification des accessoires (trépied, batterie, chargeur, canne, prisme, radio). | Disponible |  |
| 356 | Alertes automatiques des dates obligatoires d'étalonnage / calibration / révision annuelle des instruments. | Disponible |  |
| 357 | Archivage des certificats d'étalonnage délivrés par les laboratoires agréés. | Disponible | Date, laboratoire, certificat et emplacement. |
| 358 | Suivi des heures d'utilisation et des vols (pour les drones : nombre de cycles batterie, temps de vol total). | Disponible |  |
| 359 | Gestion des pannes, réparations et garanties avec historique des coûts de maintenance par appareil. | Disponible |  |
| 360 | Gestion du stock de consommables : bornes en ciment, fer à béton, peinture fluorescente, piquets bois, rubans de signalisation. | Disponible |  |
| 361 | Alertes de stock bas sur les bornes et consommables avec déclenchement de bons de commande. | Disponible |  |
| 362 | Suivi de la flotte automobile (4x4, pick-up, motos) : assurance, visite technique, vidange, vignette, consommation carburant. | Disponible |  |
| 363 | Affectation des véhicules aux brigades avec relevé du compteur kilométrique. | Disponible |  |
| 364 | Gestion des permis et autorisations de vol drone (conformité ANAC Côte d'Ivoire). | Partiel | N° et date d’autorisation contrôlés, sans lien avec l’ANAC. |
| 365 | Calcul du coût d'amortissement et de la rentabilité de chaque appareil topographique. | Disponible | Amortissement, entretien, jours d’emploi et résultat par appareil. |
| 366 | Réservation anticipée d'un matériel sur un calendrier pour éviter les conflits entre deux brigades. | Disponible |  |
| 367 | Rapports de pertes, casses ou vols avec imputation éventuelle et dossier d'assurance. | Disponible |  |
| 368 | Inventaire des licences logicielles installées sur les PC (AutoCAD, Covadis, Pix4D, Agisoft, QGIS) et dates d'expiration. | Disponible |  |
| 369 | Suivi de l'affectation des tablettes terrain et cartes SIM professionnelles. | Disponible |  |
| 370 | Gestion des prêts / locations d'équipements auprès de confrères (coût journalier et date de retour). | Disponible |  |
| 371 | Audit périodique d'inventaire physique par scan mobile. | Disponible |  |
| 372 | Alertes automatiques de fin de contrat d'assurance du matériel contre le vol et la casse. | Disponible |  |
| 373 | Fiches techniques et manuels d'utilisation PDF rattachés directement à chaque appareil. | Partiel | Certificat et notice PDF joints à l’appareil. Demande un stockage externe. |
| 374 | Statistiques de taux d'utilisation du parc (identifier les appareils sous-utilisés ou sur-sollicités). | Disponible |  |
| 375 | Transferts de matériel inter-agences (ex: transfert d'un GPS RTK entre l'agence d'Abidjan et celle de Yamoussoukro ou San-Pédro). | Disponible |  |

## 16. Équipes et planning

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 376 | Calendrier collaboratif de planification des brigades terrain (Chef de brigade, Opérateurs, Porte-mires, Chauffeurs). | Disponible | Cinq postes par mission, les autres personnes en texte. |
| 377 | Visualisation de la charge de travail de chaque employé et détection automatique des surcharges ou disponibilités. | Disponible |  |
| 378 | Génération automatique des Ordres de Mission (OM) PDF signés avec itinéraire, matériel, véhicule et budget alloué. | Disponible |  |
| 379 | Affectation intelligente des missions selon la compétence (ex: drone, rural, urbain) et la proximité géographique. | Disponible | Distance à vol d’oiseau, si le départ et le terrain ont des coordonnées. |
| 380 | Suivi de la présence et pointage (au bureau via Wi-Fi/badge, sur le terrain via géolocalisation mobile). | Partiel | Badge QR signé du jour et position avec accord. Pas de pointage par Wi-Fi. |
| 381 | Gestion des feuilles de temps (Timesheets) imputées sur chaque dossier pour calculer le coût réel de la main-d'œuvre. | Disponible |  |
| 382 | Gestion des congés, absences, arrêts maladie et remplacements automatiques dans le planning. | Disponible | Trois remplaçants proposés. L’affectation reste une décision humaine. |
| 383 | Gestion des journaliers et manœuvres locaux recrutés temporairement sur les chantiers ruraux (suivi de la paie journalière). | Disponible | Feuille de paie des journaliers, émargement, bulletin et protection contre le double paiement. À faire valider par un expert-comptable. |
| 384 | Calcul automatique des primes de mission / primes de terrain et heures supplémentaires. | Disponible | Heures supplémentaires et primes calculées depuis les pointages et les tarifs saisis. |
| 385 | Dossiers numériques RH : contrats de travail, CNI, diplômes, certificats d'aptitude médicale, numéro CNPS. | Non réalisé | Données sensibles volontairement exclues du tableur. |
| 386 | Suivi des formations et habilitations (pilote de drone, sécurité chantier, nouveaux logiciels, réglementation). | Disponible |  |
| 387 | Gestion des objectifs individuels et KPIs de productivité (nombre de levés/mois, nombre de plans livrés, taux de retouche). | Disponible |  |
| 388 | Pipeline de traitement DAO interne : assignation d'un levé à un dessinateur, délai cible, validation par l'ingénieur. | Disponible |  |
| 389 | Alertes de goulot d'étranglement (ex: trop de levés en attente de dessin au bureau). | Disponible |  |
| 390 | Gestion multi-agences / succursales (siège + bureaux régionaux) avec cloisonnement ou partage des ressources. | Disponible | Cloisonnement au choix de la direction : registres, pièces, reçus, liens de paiement et assistant. Clients, lots et programmes partagés. |
| 391 | Organigramme dynamique et annuaire interne de contact rapide. | Disponible | Responsable à saisir sur chaque fiche. |
| 392 | Évaluations périodiques de performance des équipes. | Disponible |  |
| 393 | Suivi des EPI (Équipements de Protection Individuelle) : bottes, gilets haute visibilité, casques, machettes, trousses de secours. | Disponible |  |
| 394 | Gestion des prêts / avances sur salaire pour le personnel. | Disponible | Sans intérêt ni plafond légal. Chaque retenue est à valider. |
| 395 | Export des variables de paie (jours travaillés, absences, primes, retenues) vers le logiciel de paie / CNPS. | Partiel | Export CSV, format CNPS non fourni. |
| 396 | Espace d'annonces internes et partage de notes de service (ex: nouvelles circulaires du MCLU). | Disponible |  |
| 397 | Base de connaissances interne (tutoriels, procédures internes du cabinet, guides de bonnes pratiques terrain). | Disponible |  |
| 398 | Suivi des stagiaires et élèves géomètres (conventions, encadreurs, notes de stage). | Disponible | Registre des stages, tuteur, convention et évaluation. |
| 399 | Gestion des sous-traitants externes avec notation de qualité et respect des délais. | Disponible |  |
| 400 | Rapport hebdomadaire automatique envoyé à la Direction Générale résumant l'activité terrain et bureau. | Partiel | Totaux de l’équipe dans la synthèse par courriel. Envoi réel non essayé. |

## 17. Relation client

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 401 | Base de données unifiée de tous les contacts : particuliers, entreprises, promoteurs, notaires, banques, collectivités, chefferies villageoises. | Déjà présent |  |
| 402 | Historique 360° sur la fiche client : tous ses terrains, ses dossiers, ses devis, ses factures, ses appels et ses messages. | Disponible | Messages visibles selon les droits. |
| 403 | Pipeline commercial (CRM) pour suivre les prospects : Nouveau lead → Qualification → Visite terrain → Devis envoyé → Négociation → Gagné / Perdu. | Déjà présent |  |
| 404 | Attribution automatique des nouveaux leads aux commerciaux ou chargés d'affaires. | Disponible | Règles par commune, à activer par la direction. |
| 405 | Gestion des relances programmées (tâches automatiques de rappel de devis non signés). | Partiel | Accord du client requis. À essayer avec votre serveur d’envoi. |
| 406 | Segmentation avancée des clients (ex: VIP, Diaspora, Promoteurs, Clients inactifs depuis 1 an, Propriétaires terriens). | Disponible |  |
| 407 | Campagnes SMS / WhatsApp / Email groupées pour annoncer de nouveaux lotissements ou des rappels d'échéances. | Partiel | Campagnes par courriel seulement, avec accord et désinscription. |
| 408 | Gestion des apporteurs d'affaires et démarcheurs avec suivi des prospects apportés et des commissions dues. | Disponible |  |
| 409 | Capture automatique des leads depuis le site web du cabinet, Facebook Ads, Instagram ou WhatsApp Business. | Partiel | Formulaire du site. Réseaux sociaux par lien, sans import des publicités. |
| 410 | Suivi des motifs de perte de devis (prix, délai, concurrent, financement) pour ajuster la stratégie. | Disponible |  |
| 411 | Gestion des litiges clients / réclamations avec système de tickets et suivi des délais de résolution. | Disponible |  |
| 412 | Notation et suivi du NPS (Net Promoter Score) après chaque livraison de dossier. | Partiel | Lien personnel à usage unique. Envoi à essayer avec votre serveur. |
| 413 | Envoi automatique de messages de fidélisation (vœux de fin d'année, anniversaire, alertes sur les nouvelles lois foncières). | Disponible | Au client ayant donné son accord. En ligne, envoi manuel ou une fois par jour. |
| 414 | Détection automatique des doublons de contacts et fusion assistée. | Disponible | Réservé à la direction, bloqué si le double visa protège les suppressions. |
| 415 | Gestion des comptes familiaux et indivisions (relier plusieurs membres d'une même famille à un patrimoine commun). | Disponible | Quotes-parts saisies, sans valeur juridique. |
| 416 | Cartographie des clients et prospects sur la carte pour organiser les tournées commerciales. | Disponible | Prospects dont les coordonnées sont saisies. |
| 417 | Gestion des appels entrants/sortants (journaux d'appels et notes de compte rendu). | Partiel | Saisie manuelle. Aucune téléphonie raccordée. |
| 418 | Suivi des appels d'offres publics et privés (dates de clôture, pièces administratives requises, caution de soumission). | Disponible |  |
| 419 | Génération automatique des propositions techniques et financières pour les marchés publics (AFOR, ministères, mairies). | Disponible |  |
| 420 | Analyse des canaux d'acquisition les plus rentables (bouche-à-oreille, notaires, réseaux sociaux, site web). | Disponible | Dépend du canal et des dépenses saisis. |
| 421 | Rappel automatique des échéances de renouvellement des contrats de gestion locative ou d'entretien. | Disponible | Un avis par échéance, contrôle quotidien en ligne. |
| 422 | Gestion des listes d'attente pour des zones très demandées (ex: alerte dès qu'un lot se libère à Cocody ou Bingerville). | Disponible |  |
| 423 | Export sécurisé des contacts (restreint par rôle pour éviter le vol de fichier client). | Déjà présent |  |
| 424 | Tableau de bord des ventes : taux de transformation devis → commande, panier moyen, chiffre d'affaires par commercial. | Disponible |  |
| 425 | Intégration native avec WhatsApp Business pour transformer une conversation client en ticket/dossier en un clic. | Service externe requis | WhatsApp Business API requis. |

## 18. Intelligence artificielle

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 426 | OCR & IA Vision pour documents fonciers : lecture automatique d'un extrait topo scanné (coordonnées X/Y, numéros de bornes, superficie, lot, îlot, nom du géomètre). | Partiel | Lecture de texte locale, contrôle humain nécessaire. |
| 427 | Détection IA d'anomalies visuelles sur les attestations et plans scannés (ratures suspectes, police incohérente, tampon dupliqué). | Partiel | Zones recopiées, compression inégale et logiciel de retouche. Polices non comparées. |
| 428 | Assistant IA juridique et réglementaire : réponses instantanées basées sur le Code de la Construction, la Loi foncière rurale et les arrêtés du MCLU. | Partiel | Brouillon rédigé par un modèle libre à installer, jamais essayé avec un vrai modèle. |
| 429 | Estimation automatique de la valeur immobilière par IA (prédiction de prix au m² selon la zone, la proximité des infrastructures et l'historique). | Partiel | 20 ventes au moins. Rien n’est affiché si le modèle ne bat pas la médiane. |
| 430 | Vectorisation IA des vieux plans papier : conversion automatique d'un plan scanné en lignes/polygones exploitables en DAO. | Partiel | Lignes en DXF par calcul local. Texte et symboles non interprétés. |
| 431 | Analyse satellitaire par IA (Computer Vision) : détection automatique des nouvelles constructions, clôtures ou déforestations sur un périmètre surveillé. | Partiel | Signal par indices, sans IA. Clôtures et petites maisons invisibles à 10 m. |
| 432 | Synthèse vocale / Transcription IA des enregistrements audio de PV de palabre et réunions de bornage en comptes rendus structurés. | Partiel | Compte rendu d’un texte déjà transcrit. Un modèle doit être installé. |
| 433 | Chatbot WhatsApp / Web IA 24h/24 pour répondre aux questions fréquentes des clients sur l'état de leur dossier ou les tarifs. | Partiel | Page publique et formulaire permanents, sans robot WhatsApp. |
| 434 | Prédiction IA des délais d'obtention d'ACD selon la commune, le type de dossier et l'encombrement actuel des services. | Partiel | 20 dossiers obtenus au moins. |
| 435 | Rédaction assistée par IA des mémoires techniques, courriers administratifs, rapports d'expertise et mises en demeure. | Partiel | Recherche dans vos textes importés. Réponse rédigée selon le modèle installé. |
| 436 | Classification automatique et nommage intelligent de tout document uploadé (reconnaît si c'est une CNI, une LA, un ACD ou un reçu). | Disponible | Lot de 30 fichiers, nature et nom proposés par règles, à relire. |
| 437 | Extraction automatique des limites d'une parcelle à partir d'une orthophoto drone haute résolution. | Partiel | Limite par teinte homogène à partir d’un point touché, à confirmer au levé. |
| 438 | Optimisation IA du découpage de lotissement (propose plusieurs plans de morcellement maximisant la surface cessible). | Partiel | Variantes comparées sur trame et raccordées aux voies enregistrées ou ouvertes, avec avertissement. Sans IA. |
| 439 | Scoring IA des risques d'impayés sur les ventes de lots échelonnées et les locataires. | Partiel | 60 échéances, 15 payeurs et 10 retards au moins. |
| 440 | Détection automatique des incohérences entre le texte d'un contrat et les données techniques du dossier. | Partiel | Texte à coller. Ne juge pas la validité du contrat. |
| 441 | Routage intelligent et optimisation de tournée pour les brigades terrain (ordre optimal des visites pour minimiser le carburant). | Partiel | Tournée par distance. |
| 442 | Recommandation automatique de prix pour la grille tarifaire d'un nouveau lotissement selon les ventes environnantes. | Disponible | Médiane d’au moins trois ventes, sinon aucun prix. |
| 443 | Résumé automatique des litiges et historiques longs sur une fiche dossier. | Disponible |  |
| 444 | Traduction automatique des rapports d'expertise et dossiers techniques (Français ↔ Anglais). | Partiel | 12 000 caractères et relecture exigée. Un modèle doit être installé. |
| 445 | Alerte IA de dérive budgétaire ou de retard anormal sur un chantier VRD ou dossier administratif. | Partiel | Fin probable des travaux d’après l’avancement, budget et délai des dossiers. Règles fixes. |
| 446 | Auto-complétion intelligente des formulaires à partir des données déjà présentes sur le dossier. | Partiel | Nouvelle fiche foncière, à partir de cinq fiches semblables. |
| 447 | Assistant de recherche en langage naturel (ex: "Montre-moi tous les lots litigieux de plus de 600 m² à Songon"). | Partiel | Un registre à la fois. Les mots non compris sont affichés. |
| 448 | Détection de fraude interne (IA détectant des comportements anormaux de modification de prix ou de suppression). | Partiel | 20 exemples au moins, foncier seulement. |
| 449 | Extraction automatique des données de factures fournisseurs (carburant, matériel) pour la pré-comptabilité. | Disponible | Articles, HT, TVA, total et doublon contrôlés. À relire sur le papier. |
| 450 | Génération automatique de textes marketing et descriptions de lots/biens pour la vitrine en ligne. | Disponible |  |

## 19. Pilotage

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 451 | Tableau de bord exécutif DG / Associés en temps réel (chiffre d'affaires, trésorerie, dossiers actifs, alertes critiques). | Disponible |  |
| 452 | Suivi des KPIs métiers clés : nombre de bornages, nombre d'ACD déposés/obtenus, hectares levés, lots vendus. | Disponible |  |
| 453 | Analyse de la rentabilité par type de prestation (Urbain vs Rural vs VRD vs Gestion Locative vs Expertise). | Disponible | Marge fiable si les temps, coûts horaires et dépenses sont saisis. |
| 454 | Analyse de la rentabilité par commune / zone géographique. | Disponible | Même condition, par commune. |
| 455 | Suivi de la performance des brigades terrain et des dessinateurs DAO (temps moyen par dossier). | Disponible | Dépend des temps et missions saisis. |
| 456 | Analyse du taux de conversion commercial et du coût d'acquisition client. | Disponible | D’après les dépenses commerciales saisies. |
| 457 | Reporting financier consolidé (Compte de résultat simplifié, marge brute, cash-flow, créances clients, dettes fournisseurs). | Disponible | Données de l’application seulement. |
| 458 | Suivi des délais moyens administratifs par bureau (GUF, Cadastre, Conservation Foncière, Mairie). | Disponible | Dépend de la saisie des passages. |
| 459 | Cartographie stratégique des parts de marché et zones de croissance du cabinet. | Partiel | Activité du cabinet par commune, sans données des confrères. |
| 460 | Constructeur de rapports personnalisés (glisser-déposer des métriques et filtres). | Disponible | Modèles enregistrés, au doigt ou au clavier. |
| 461 | Exportation automatique des rapports en PDF, Excel, CSV, PowerPoint. | Disponible | Le PDF passe par l’impression du navigateur. |
| 462 | Envoi programmé de rapports par email (ex: synthèse hebdomadaire chaque lundi à 8h00 aux associés). | Disponible | Heure exacte sur serveur permanent seulement. |
| 463 | Graphiques comparatifs Année N vs Année N-1 (saisonnalité des commandes). | Disponible |  |
| 464 | Suivi des objectifs annuels et prévisions de chiffre d'affaires (Forecast). | Disponible |  |
| 465 | Tableau de bord dédié au taux de satisfaction client et motifs de réclamations. | Disponible | Dépend des motifs saisis. |
| 466 | Suivi des indicateurs RSE / Impact (nombre de femmes sécurisées en foncier rural, hectares de forêts préservés). | Disponible |  |
| 467 | Suivi des risques et contentieux en cours (exposition financière potentielle des dossiers litigieux). | Disponible |  |
| 468 | Analyse du temps passé non facturable (retouches, réunions internes, déplacements annulés). | Disponible |  |
| 469 | Visualisation consolidée de la valeur totale du portefeuille foncier et immobilier géré par le cabinet. | Disponible |  |
| 470 | Reporting spécifique pour les bailleurs de fonds et partenaires institutionnels (format standardisé). | Partiel | Cadre de résultats réglable par bailleur, exporté en Excel. Aucun format officiel fourni. |
| 471 | Comparaison des performances multi-agences (ex: Abidjan vs Bouaké vs Yamoussoukro). | Disponible | Comparaison des agences d’une même base, d’après la colonne Agence, la personne ou le dossier. |
| 472 | Alertes personnalisables sur seuils critiques (ex: trésorerie < X millions FCFA, dossiers en retard > 15%). | Disponible | Contrôle quotidien en ligne, continu sur un serveur permanent. |
| 473 | Indicateurs de disponibilité et d'utilisation du parc matériel topographique. | Disponible |  |
| 474 | Mode présentation Conseil d'Administration (plein écran, chiffres clés lisibles). | Disponible |  |
| 475 | Accès à une API BI pour connecter directement des outils externes (Power BI, Looker Studio, Metabase). | Partiel | JSON, CSV, GraphQL et OData 4.0 avec une clé. Non essayé dans Power BI, Looker ou Metabase. |

## 20. Architecture technique

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
| 476 | Architecture Multi-Tenant (un seul socle logiciel capable d'héberger des centaines de cabinets de géomètres avec isolation stricte des données). | Déjà présent |  |
| 477 | Base de données géographique haute performance PostgreSQL + PostGIS (indexation spatiale GiST pour requêtes ultra-rapides sur millions de parcelles). | Non réalisé | SQLite est conservé. Aucune migration vers PostGIS. |
| 478 | API RESTful et GraphQL documentées (OpenAPI / Swagger) pour l'interconnexion aux systèmes tiers. | Disponible | GraphQL en lecture seule : 4 niveaux et 20 000 valeurs au plus. |
| 479 | Frontend Web moderne réactif et rapide (Next.js / React / TypeScript) avec moteur cartographique Mapbox GL / OpenLayers / Leaflet. | Partiel | Interface réactive sans React ni TypeScript. |
| 480 | Application Mobile cross-platform (React Native / Flutter) avec moteur de synchronisation locale Offline-First. | Partiel | Application Android et web, sans React Native. |
| 481 | Architecture Microservices ou Monolithe Modulaire facilitant la maintenance et l'ajout de nouveaux connecteurs. | Déjà présent |  |
| 482 | Traitement asynchrone des tâches lourdes (Files de messages Redis / BullMQ pour le traitement des nuages de points drone, OCR, génération de gros PDF). | Partiel | File pour les preuves et les fichiers, sur serveur permanent seulement. |
| 483 | Stockage objet compatible S3 (AWS S3 / Cloudflare R2 / MinIO local) pour les orthophotos, DXF, PDF et photos terrain. | Disponible | Stockage à configurer. Vérifié avec MinIO, pas avec AWS ni Cloudflare R2. |
| 484 | CDN (Content Delivery Network) pour accélérer le chargement des tuiles cartographiques et documents partout en Afrique de l'Ouest. | Partiel | Dépend de l’hébergement choisi. |
| 485 | Support d'un mode Hybride / On-Premise (déploiement possible sur un serveur local sécurisé dans les locaux du cabinet pour les données ultra-sensibles). | Déjà présent |  |
| 486 | Conformité aux exigences d'hébergement souverain (possibilité d'héberger sur un Datacenter local en Côte d'Ivoire si requis par l'État). | Partiel | Hébergement à choisir par l’agence. |
| 487 | Optimisation pour connexions internet faibles ou instables (compression Brotli/Gzip, lazy loading des cartes, cache intelligent). | Partiel | Compression Brotli. Pas de cache partagé. |
| 488 | Mises à jour logicielles sans interruption de service (Zero-Downtime Deployment / CI-CD). | Partiel | Coupure au redémarrage de 0,3 seconde mesurée sur une machine. Production non mesurée. |
| 489 | Monitoring technique et alertes de performance en temps réel (Sentry, Prometheus, Grafana). | Disponible | Mesures Prometheus protégées. Prometheus et Grafana à installer. Par instance sur Vercel. |
| 490 | Gestion multi-environnements (Développement, Test/Staging, Production). | Disponible | Développement, préproduction et production. En préproduction, aucun message ni paiement réel. |
| 491 | API dédiée pour l'importation massive initiale de l'historique papier/Excel/QGIS d'un cabinet existant (Migration Tool). | Disponible | 5 000 lignes par fichier, CSV ou XLSX. |
| 492 | Système de Webhooks sortants configurables pour notifier les ERP externes des clients ou promoteurs. | Disponible |  |
| 493 | Architecture API Gateway gérant l'authentification, le chiffrement et les quotas d'appels externes. | Partiel | Quota par clé tenu dans la base, sans passerelle dédiée. |
| 494 | Tests automatisés unitaires, d'intégration et de charge (garantissant la stabilité des calculs géométriques et financiers). | Partiel | Essais unitaires, navigateur, charge, reprise et redémarrage sur une machine. Production non mesurée. |
| 495 | Support complet des raccourcis clavier pour les opérateurs et dessinateurs travaillant au bureau. | Disponible |  |
| 496 | Thème Clair / Sombre adaptatif (mode sombre confortable pour les sessions longues de DAO). | Disponible |  |
| 497 | Documentation technique et fonctionnelle interactive intégrée à la plateforme. | Déjà présent |  |
| 498 | Système de Feature Flags permettant d'activer/désactiver des modules selon l'abonnement du cabinet (Starter, Pro, Entreprise, Institutionnel). | Partiel | Modules réglables par formule. Noms Starter et Institutionnel non créés. |
| 499 | Console d'administration Super-Admin SaaS pour gérer les abonnements, factures des cabinets, quotas de stockage et support technique. | Déjà présent |  |
| 500 | Exportation intégrale et réversible des données du cabinet (garantie d'absence d'enfermement propriétaire / Vendor Lock-in). | Déjà présent |  |
