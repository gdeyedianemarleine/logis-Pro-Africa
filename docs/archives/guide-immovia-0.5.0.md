# Guide Utilisateur ImmoVia

**Version documentée :** `0.5.0` (Côte d’Ivoire · FCFA · OHADA / ARTCI)  
**Fuseau horaire de référence :** Heure d’Abidjan (UTC / GMT)

ImmoVia est une application web progressive (PWA) de gestion locative et foncière conçue pour les agences immobilières en Côte d’Ivoire. Ce guide décrit pas à pas l’utilisation des fonctionnalités réellement disponibles dans l’application, ainsi que les limites et modules non encore activés dans la version `0.5.0`.

---

## 1. Prise en main & configuration initiale

### 1.1 Connexion à votre espace

Il n’existe pas d’inscription libre en ligne : tous les comptes sont créés et gérés par le **Super Admin** de la plateforme.

Pour vous connecter :
1. Ouvrez l’adresse HTTPS de votre espace ImmoVia.
2. Saisissez les trois informations transmises séparément par le Super Admin :
   - **Identifiant** (3 à 100 caractères alphanumériques sans accent, ou `._@+-`, insensible à la casse) ;
   - **Code d’accès** personnel (sensible aux majuscules/minuscules) ;
   - **Mot de passe** (12 caractères minimum, sensible à la casse).
3. Si vous avez activé la **double authentification (MFA)**, dépliez la section **Double authentification** et saisissez le code temporaire à 6 chiffres fourni par votre application d’authentification (ou votre code de secours à usage unique).
4. Cliquez sur **Se connecter**. La session reste active pendant **8 heures**.

> **Mode démonstration :** En environnement de démonstration (`NODE_ENV !== 'production'`), deux boutons d’accès rapide apparaissent sur l’écran de connexion : **Agence** (`agence` / `AGENCE-DEMO-2026` / `EssaiAgence!2026`, profil Responsable) et **Super Admin** (`admin` / `IMMO-DEMO-2026` / `ImmoVia!2026`).

### 1.2 Paramètres de l’agence & barèmes

Avant d’émettre votre premier reçu de loyer, configurez les coordonnées de votre agence :
1. Dans le menu latéral, cliquez sur le nom de votre agence en haut ou sur **Paramètres** (accessible également depuis votre menu de profil).
2. Renseignez les champs obligatoires dans la section **Votre agence** :
   - **Nom de l’agence**
   - **Adresse**
   - **Téléphone** *(obligatoire avant tout encaissement côté serveur)*
   - **Adresse e-mail**
   - **Agent responsable**
   - **Numéro d’agrément** *(facultatif, affiché sur les quittances et mandats)*
3. Dans la section **Montants et échéances** (barèmes), définissez vos valeurs par défaut qui prérempliront les nouveaux biens, baux, mandats et lots :
   - **Loyer mensuel proposé (FCFA)** (facultatif) ;
   - **Jour d’échéance** (entre le `1` et le `28`, défaut `5`) ;
   - **Dépôt de garantie (mois)** (entre `0` et `2` mois pour l’habitation, jusqu’à 2 décimales) ;
   - **Avance de loyer (mois)** (entre `0` et `2` mois pour l’habitation, jusqu’à 2 décimales) ;
   - **Commission de gestion (%)** (entre `0` et `100` %, jusqu’à 2 décimales) ;
   - **Prix des terrains (FCFA/m²)** (facultatif).
   Un aperçu en temps réel (**Simulation**) calcule automatiquement le dépôt, l’avance et la commission mensuelle dès qu’un loyer de référence est saisi.
4. Cliquez sur **Enregistrer**.

> **Important :** La modification des barèmes n’affecte jamais rétroactivement les contrats ni les reçus déjà enregistrés. Seuls les rôles **Responsable** et **Super Admin** peuvent modifier les paramètres de l’agence.

### 1.3 Sécurité du compte & Double authentification (MFA)

Chaque utilisateur peut activer la double authentification TOTP (RFC 6238, codes à 6 chiffres renouvelés toutes les 30 secondes, compatible Google Authenticator, Authy, FreeOTP, etc.) :
1. Cliquez sur votre nom en haut à droite pour ouvrir **Mon compte**.
2. Cliquez sur **Double authentification**.
3. Saisissez votre **mot de passe actuel**, puis cliquez sur **Configurer l’application**.
4. Dans votre application d’authentification, ajoutez manuellement un compte **TOTP (30 secondes, SHA-1)** avec la **clé secrète** affichée (aucun QR code n’est généré : la clé Base32 est à copier/saisir manuellement sous 10 minutes).
5. Saisissez le code à 6 chiffres généré par l’application et cliquez sur **Confirmer l’activation**.
6. **Conservez impérativement le code de secours à usage unique** affiché une seule fois : il permet de désactiver la MFA lors d’une connexion si vous perdez votre téléphone. Toutes vos autres sessions actives sont fermées automatiquement.

Pour désactiver la MFA, ouvrez **Mon compte → Double authentification**, puis saisissez votre mot de passe actuel et un code temporaire neuf.

> **Prérequis serveur :** En production, la MFA nécessite que la variable `MFA_KEY` soit configurée par l’exploitant.

---

## 2. Gestion des rôles et permissions

Le rôle fixe les droits maximaux du compte. Le Super Admin peut retirer certains droits à un utilisateur sans changer les autres comptes de son agence.

| Rôle | Libellé interface | Périmètre & droits |
| :--- | :--- | :--- |
| **`superadmin`** | **Super Admin** | Administre la plateforme multi-agences (création/suspension d’agences, gestion des comptes utilisateurs, réinitialisation de mots de passe et codes d’accès, suivi des abonnements, journal de sécurité) ET dispose de tous les droits d’un **Responsable** dans son agence d’affectation (agence n° 1 par défaut). |
| **`manager`** | **Responsable** | Accès complet à son agence : création, modification et **suppression** des fiches, encaissements des loyers, **Rapprochements & Reversements**, **Relevés propriétaires**, **Paramètres de l’agence**, **Journal d’activité** et registre **Conformité**. |
| **`agent`** | **Agent immobilier** | Crée, consulte et modifie les dossiers courants (Clients, Biens, Baux, Mandats, Lotissements, Lots, Visites, États des lieux, Devis, Cautions/Départs, Encaissements). **Ne peut pas** supprimer de fiches, modifier les paramètres de l’agence, ni accéder aux Rapprochements, à la Conformité ou au Journal d’activité. |
| **`viewer`** | **Lecteur** | Consultation uniquement (lecture seule sur les dossiers autorisés de l’agence, consultation des reçus et relevés, sans accès aux Rapprochements, à la Conformité ni au Journal d’activité). |
| **`comptable`** | **Comptable** | Encaissements, dépenses, rapprochements, reversements, caisse et comptabilité. |
| **`caisse`** | **Caisse** | Paiements, dépôts, décomptes, restitutions, dépenses et caisse. |
| **`juriste`** | **Juriste** | Mandats, biens, foncier et recouvrement. |
| **`foncier`** | **Foncier** | Biens, lotissements, lots, mandats, contacts et baux. |
| **`inspecteur`** | **Inspecteur** | Visites, états des lieux et maintenance. |

### Restrictions individuelles

Dans **Super Admin → Utilisateurs → Gérer**, ouvrez **Restreindre les droits de ce compte** et cochez les opérations à interdire. Pour autoriser les rapprochements sans permettre les reversements, choisissez le rôle Comptable et cochez uniquement **Reversements aux propriétaires**. Enregistrez pour fermer les sessions de ce compte. Le journal de sécurité conserve la modification.

Le blocage des exports désactive les commandes d’export et les routes d’export du serveur. Les données accessibles en consultation restent visibles et copiables. Les restrictions de scanner ou d’export interdisent aussi les sauvegardes manuelles. Toute restriction empêche le remplacement de la base entière. Un appareil déconnecté peut afficher son ancienne copie pendant la durée de la session locale. Le serveur contrôle les droits à la synchronisation.

### Console Super Admin (rôle `superadmin`)

Depuis le bouton **Super Admin** du menu latéral, le Super Admin accède à :
- **Vue d’ensemble** : indicateurs SaaS (Revenu mensuel prévu, Agences actives, Comptes actifs, Échéances d’abonnements à suivre), graphique de répartition des abonnements, échéances à horizon 7/14/30/60 jours, dernière activité sécurité.
- **Agences** : créer une nouvelle agence (espace de données SQLite isolé) ou suspendre/réactiver une agence (l’agence n° 1 est protégée contre la suspension).
- **Utilisateurs** : créer un compte dans une agence active (génération de mot de passe aléatoire de 24 caractères et affichage unique du **code d’accès personnel**), modifier le nom/rôle, renouveler le code d’accès, révoquer les sessions ou suspendre un compte.
- **Abonnements** permet de gérer les offres et de consulter l’historique de chaque agence. Le revenu mensuel prévisionnel répartit le coût d’un abonnement annuel sur douze mois.
- **Journal de sécurité** : historique des connexions, échecs de connexion et opérations d’administration (200 derniers événements).

### Valider le forfait annuel et remettre la proforma

1. Dans **Entreprise & Licence**, le responsable de l’agence vérifie la raison sociale, les coordonnées, le RCCM et le NCC. À défaut, la proforma utilise les coordonnées disponibles dans les paramètres de l’agence.
2. Dans **Super Admin → Abonnements**, choisir l’agence, puis **Annuel · 200 000 FCFA** et le statut **Actif**. Vérifier le signataire habilité et valider. Ce tarif HT inclut l’installation complète, l’activation et le service après-vente pendant un an. Une validation anticipée prolonge l’abonnement annuel actif à partir de sa prochaine échéance.
3. Le client retrouve **Ma proforma annuelle** sur son tableau de bord, avec l’action **Imprimer / PDF**. Chaque validation conserve les informations de l’entreprise et les conditions de cette date. Aucun débit ni envoi de courriel n’est effectué. La proforma ne remplace ni une preuve de paiement ni une facture normalisée électronique.

L’émetteur est celui de `public/saas-branding.json`. L’exploitant peut configurer les variables serveur `PROFORMA_RCCM`, `PROFORMA_NCC`, `PROFORMA_SIGNATORY` (nom et fonction) et `PROFORMA_SIGNATURE_DATA_URL` (image PNG ou JPEG encodée en URL de données base64, 100 000 caractères au maximum). Utiliser exclusivement une signature autorisée pour diffusion aux clients. En son absence, le document laisse une ligne à signer à la main. Cette image ne constitue pas une signature électronique certifiée.

---

## 3. Gestion locative et foncière

Tous les modules de gestion disposent d’une barre de recherche instantanée, d’un filtre par statut/profil, d’une pagination par 15 lignes, d’un bouton **Exporter** (CSV séparé par `;`, encodé UTF-8 avec BOM pour Excel) et de fiches détaillées avec liens croisés entre dossiers.

### 3.1 Contacts (`Clients`)

1. Allez dans **Gestion locative → Clients → Ajouter un client**.
2. Renseignez : **Nom complet ou raison sociale**, **Profil** (`Locataire`, `Propriétaire` ou `Prospect`), **Téléphone** *(obligatoire)*, et optionnellement **E-mail**, **Adresse**, **Pièce d’identité (type et n°)**.
3. **Verrouillage de profil :** Un contact déjà associé à un bien, un lotissement ou un bail ne peut plus changer de profil.

Dans l’assistant client ou le formulaire du propriétaire, **Scanner une pièce** permet de relire et corriger le nom, les prénoms, le numéro de pièce, la date et le lieu de naissance et la nationalité. Contrôlez le recto et le verso avant l’enregistrement. L’accès au scanner dépend des droits du compte.

### 3.2 Biens immobiliers

1. Allez dans **Gestion locative → Biens immobiliers → Ajouter un bien**.
2. Renseignez : **Nom ou désignation**, **Type** (`Appartement`, `Villa`, `Studio`, `Chambre salon`, `Chambre`, `Commerce`, `Maison`, `Immeuble`), **Commune ou ville**, **Adresse**, **Pièces** (entier ≥ 1), **Surface (m²)** *(facultatif)*, **Loyer mensuel (FCFA)** et **Propriétaire** (sélectionné parmi les contacts `Propriétaire`).
3. Dans **Propriétaires**, ouvrez le bailleur puis **Ajouter des biens**. Indiquez un type, le nombre de biens identiques et le loyer **par bien**. Par exemple, 3 chambres salon à 80 000 FCFA créent trois fiches numérotées, avec un loyer potentiel total de 240 000 FCFA par mois. Répétez l’opération pour chaque type. Chaque fiche peut recevoir son propre bail.
4. Pour diviser une ancienne fiche regroupée, ouvrez-la puis sélectionnez **Modifier → Fiche regroupée → Séparer**. Vérifiez que le loyer indiqué est unitaire. Les dossiers existants restent associés à la première unité.
5. Le statut **Loué / Libre** est calculé automatiquement selon l’existence d’un bail actif à la date du jour. Le changement de propriétaire est bloqué tant qu’un bail ou un mandat (même échu) reste associé au bien.

Les actions **Photo du bien** et **Numériser un document** permettent de joindre jusqu’à quatre images par bien, sans lecture des données d’identité. Dans une série, les pièces sont associées au premier bien. Pour ajouter ou retirer une image, ouvrez la fiche, cliquez sur **Modifier** puis **Gérer les pièces du bien**. La consultation des originaux nécessite l’accès au serveur.

### 3.3 Mandats de gestion

1. Allez dans **Gestion locative → Mandats de gestion → Nouveau mandat**.
2. Sélectionnez le **Propriétaire**, la **Commission globale (%)** (`0` à `100` %), les dates **Date de début** et **Date de fin**, ainsi que les éventuelles **Clauses particulières (imprimées)**.
3. Un mandat global couvre tous les biens actuels et futurs du propriétaire, sans chevauchement avec un autre mandat global. Un ancien mandat par bien reste consultable et conserve son périmètre. Le mandat global a priorité pour les nouveaux encaissements couverts par ses dates. Les reçus déjà émis conservent leur commission historique.
4. Cliquez sur l’icône d’impression (**Document**) pour prévisualiser le projet de **Mandat de gestion locative**, compléter les champs éditables surlignés (RCCM, représentant habilité, modalités d’exclusivité, reddition des comptes, fiscalité HT/TTC, lieu et date) et l’imprimer ou l’enregistrer en PDF.

> **Important :** Un mandat actif couvrant la date d’encaissement est indispensable pour pouvoir **reverser** les loyers au propriétaire dans le module Rapprochements.

### 3.4 Nouvelle location, baux d’habitation & baux professionnels OHADA

**Le plus simple · l’assistant « Nouvelle location »** (menu *L’essentiel*, tableau de bord, bouton **Louer** d’un bien libre). En quatre étapes, il choisit ou crée le propriétaire, le bien et le locataire, puis crée le bail et encaisse l’avance. Seuls les biens libres sur la période sont proposés. Si une information est refusée, rien n’est enregistré.

**L’avance** correspond aux loyers des premiers mois, payés d’avance. Deux mois d’avance sur un bail commençant en janvier règlent janvier et février. Le loyer suivant à encaisser est celui de mars.

**Durée** : un bail dure un an, renouvelable. Choisissez la date d’entrée : l’échéance se remplit seule (entrée le 01/01/2026, échéance le 31/12/2026). Pour arrêter un bail plus tôt, modifiez sa fiche.

**Dates** : tapez le jour, le mois puis l’année ; le curseur avance seul. Vous pouvez aussi coller une date ou ouvrir le calendrier.

**Tous les loyers** : la fiche d’un bail liste chaque mois avec l’échéance, le montant payé, le reste et le reçu. La fiche d’un bien réunit le propriétaire, tous les locataires, les loyers de chaque bail, l’historique des reçus et les dépenses.

Pour créer uniquement un bail :

1. Allez dans **Gestion locative → Contrats de bail → Nouveau bail**.
2. Choisissez le **Propriétaire** pour afficher ses biens non loués, puis le **Bien** (le loyer mensuel est prérempli) et le **Locataire**.
3. Renseignez **Date de début**, **Date de fin**, **Loyer mensuel (FCFA)**, **Jour d’échéance** (`1` à `28`), **Dépôt de garantie (FCFA)**, **Avance (FCFA)** et les **Clauses particulières**.
4. **Règles légales appliquées automatiquement :**
   - Aucun chevauchement de bail n’est autorisé sur un même bien.
   - Pour les biens d’habitation (tout type sauf `Commerce`), le **dépôt de garantie** et l’**avance de loyer** sont plafonnés **chacun à 2 mois de loyer** maximum.
   - L’avance devient un encaissement réel avec **Encaisser l’avance**, depuis la fiche du bail. Un reçu est émis pour chaque mois.
   - Une fois des reçus ou dossiers de sortie liés au bail, le bien, le locataire et le montant du loyer deviennent verrouillés.
5. **Impression du contrat :**
   - **Bail à usage d’habitation** : cliquez sur **Document** pour ouvrir le projet de bail personnalisable (champs éditables surlignés avant impression/PDF).
   - **Bail à usage professionnel (OHADA) :** Si le bien est de type **`Commerce`**, le plafond des 2 mois de dépôt/avance est levé à la saisie du bail, **mais aucun modèle imprimable de bail professionnel OHADA n’est intégré dans la version `0.5.0`**. Lors du clic sur *Document*, ImmoVia affiche un avertissement invitant à faire rédiger un bail professionnel conforme au droit OHADA (AUDCG) par un conseil juridique.

#### Séjours meublés et revenus des propriétaires

- **Locations meublées** : enregistrez le tarif de base du bien puis ses saisons, et choisissez une date libre. L’application refuse deux séjours aux mêmes dates et un séjour pendant un bail. Les paiements des séjours ne rejoignent pas la caisse ni la comptabilité.
- **Revenus des propriétaires** : choisissez la personne et l’année, puis saisissez les règles confirmées par votre fiscaliste. L’application ne fournit aucun taux et ne dépose aucune déclaration.

### 3.5 Lotissements & Lots de terrain (`Foncier`)

1. **Lotissements :** Créez une opération foncière dans **Foncier → Lotissements → Nouveau lotissement** (Nom, Commune ou ville, Surface totale en m², Propriétaire, Référence foncière facultative).
2. **Lots de terrain :** Ajoutez les parcelles dans **Foncier → Lots de terrain → Ajouter un lot** (Lotissement, N° de lot unique dans le lotissement, Surface en m², Prix de vente en FCFA, Statut `Disponible` / `Réservé` / `Vendu`, Client, Référence foncière).
3. Ouvrez une fiche de lotissement pour consulter la surface non découpée et les prix cumulés par statut. **Ajouter un lot** présélectionne ce lotissement. La somme des surfaces des lots ne peut jamais dépasser sa superficie. Le formulaire affiche la surface attribuable et le prix au m².
4. Choisissez **Réservé** puis le client. Pour libérer une réservation, repassez le lot en **Disponible** et enregistrez. Le client est alors retiré. Une réservation doit être libérée avant de changer le bénéficiaire ou de supprimer la parcelle.
5. Vérifiez le client, le prix positif et la référence foncière avant de confirmer une vente. Le statut **Vendu** verrouille la fiche, y compris pour la suppression. Le cumul des prix de vente ne constitue pas une preuve d’encaissement.
6. Dans **Lots de terrain**, combinez les filtres de lotissement et de statut avec la recherche avant d’exporter le résultat.

---

### 3.6 Espace foncier et tableur

Une agence travaille dans un seul domaine, locatif ou foncier. Les menus, les données et le serveur refusent les fonctions de l’autre domaine. Clients, biens, mandats, visites, prospects et comptabilité restent communs. Une agence restée sur l’ancienne formule mixte garde ses accès jusqu’à ce que son responsable choisisse ; les données de l’autre domaine sont conservées.

Les agences qui gèrent les deux activités choisissent **Locatif** ou **Foncier** en haut du menu. Chaque espace a son accueil et ses rubriques.

- **Menu** : une rubrique par métier (parcellaire, topographie, dossiers, foncier rural, aménagement et ventes, facturation, expertise, équipes, relation). Chaque rubrique déplie ses registres, repris en onglets au-dessus de la grille. L’accueil a quatre onglets : vue d’ensemble, à traiter, commercialisation, activités.
- **Tableur foncier** : 64 registres (parcelles, dossiers ACD et titres, oppositions, foncier rural, ventes échelonnées, factures, missions, matériel…). Saisissez dans les cellules, collez depuis Excel ou importez un fichier CSV/XLSX. Pendant une coupure, les modifications restent sur l’appareil et repartent à la prochaine ouverture en ligne, sans doublon.
- **Contrôle cadastral** (Parcellaire) : pour chaque terrain, lot ou lotissement, l’application compare vos registres : doublons, chevauchements, zones, surfaces, titre et litiges. Elle indique le service à consulter et la référence à rechercher. Ouvrez le portail ou allez au guichet, puis choisissez **Consigner**. Aucun service officiel n’est interrogé automatiquement.
- **Importer une couche** (Contrôle cadastral) : ajoutez des zones, repères ou parcelles depuis un fichier GeoJSON ou KML. Vérifiez la source du fichier : les alertes n’ont que sa précision.
- **Carte foncière** (Parcellaire) : cherchez un lot, mesurez en touchant la carte, filtrez par surface, prix ou proximité, et suivez la flèche vers une borne avec **Ma position**. Le fond OpenStreetMap se charge seulement si vous le cochez. La précision du guidage est celle du GPS de l’appareil.
- **Calendrier terrain** (Équipes & matériel) : touchez un jour pour planifier une mission. Le rouge signale une personne, un véhicule ou un instrument déjà pris. L’onglet *Utilisation du matériel* donne la part des jours occupés.
- **Relances des échéances** (Aménagement & ventes) : l’application calcule les échéances impayées et prépare un rappel, une relance ou une mise en demeure. Relisez, imprimez, puis choisissez **Consigner l’envoi**. Rien n’est envoyé automatiquement.
- **Demandes et lots libres** (Aménagement & ventes) : enregistrez les recherches de terrain. Les lots compatibles s’affichent, avec le contrôle à lever s’ils ne sont pas encore vendables. Proposer un lot ne le réserve pas.
- **Objectifs et prévisions** (Facturation) : comparez les encaissements avec l’an passé et avec vos objectifs. L’attendu ne compte que les échéances déjà prévues.
- **Dossiers clients** (Relation & services) : tout ce qui concerne un client sur une page. Le bouton **Dossier foncier** de sa fiche y mène aussi.
- **Vues** : tableur, fiches, Kanban pour les registres à étapes, carte pour les parcelles, synthèse.
- **Atelier topographique** : 19 outils en quatre familles.
  - *Terrain* : lecture de fichiers Leica GSI, Sokkia SDR, Carlson RW5, Trimble JobXML, LandXML, DXF, LAS et CSV ; station et rayonnement, nivellement, implantation et son contrôle.
  - *Calculs* : contour, conversions, cheminement, partage, station libre et réseau par moindres carrés, intersections, relèvement, calage et raccordement circulaire.
  - *Relief* : triangulation, courbes de niveau, surface en pente, volumes, profils en long et en travers.
  - *Plans* : plan coté du 1/100 au 1/10 000, du A4 au A0, avec cartouche, riverains, symboles, courbes et bilan des surfaces. Imprimez à 100 %. Le plan doit être vérifié et signé par un géomètre-expert agréé.
  Les angles sont en grades et les distances en mètres. **Reprendre un levé** charge les points du carnet ; **Enregistrer au carnet** les y range.
- **Copropriétés** (Copropriété & contrats) : lots, tantièmes proposés selon la surface et un coefficient, appels de fonds répartis au franc près, assemblées, votes, assurances et contrats. L’état de division et le procès-verbal imprimés sont des projets : l’acte définitif relève du notaire.
- **Journée terrain** (Équipes & matériel) : mission du jour, pointage avec ou sans position, points à contrôler avant de partir, messages avec le bureau. **Alerter le cabinet** affiche un bandeau rouge sur les écrans fonciers ouverts. Ce bouton n’appelle ni la police ni les pompiers.
- **Équipe et matériel** : production, rapport de la semaine, écritures à revoir, choix d’une personne disponible, étiquettes QR et inventaire, éléments de paie, notes de service. Les primes et avances ne sont visibles que de la direction et de la comptabilité ; les évaluations, de la direction seule.
- **Calculs et aides** (Expertise) : honoraires selon votre grille tarifaire, conversion en euros et dollars, flux actualisés, partage avec tirage au sort vérifiable, recherche en phrase simple, résumé d’un dossier, délais observés, texte d’annonce en français ou en anglais, exports Shapefile, KMZ et statistiques sans donnée personnelle.
- **Accès externes** (Relation & services), réservé à la direction :
  - *Portails* : ouvrez un accès limité à un notaire, une banque, un client, une personne à l’étranger ou un promoteur. Envoyez le lien et le code séparément. Les demandes arrivent dans **Échanges partenaires** ; la colonne *Réponse visible par le partenaire* s’affiche sur son portail. Le paiement en ligne n’est pas inclus.
  - *Documents vérifiables* : créez un QR pour un plan validé, une évaluation, un dossier, une facture ou un procès-verbal. La page publique confirme l’émission par le cabinet. Elle ne remplace pas une signature électronique qualifiée.
  - *Logiciels* : créez une clé pour un ERP ou un outil d’analyse, ou une adresse à prévenir quand une ligne change.
  - *Appareils* : bloquez ou effacez une tablette perdue. Les copies locales partent seulement quand elle ouvre l’application avec Internet.
- **Preuves de terrain** (Topographie) : photo avec cabinet, légende, date et position gravés, vidéo d’une minute, témoignage avec accord de la personne, recherche d’une borne à la caméra, enquête rurale simplifiée et rapport d’expertise illustré. Les fichiers restent sur l’appareil ; le registre garde leur empreinte. La visée ne remplace jamais une mesure
- **Direction et développement** (Aménagement & ventes) : présentation plein écran, activité par commune, répartition des demandes, tournée des clients et offre technique et financière
- **Rendez-vous et page publique** (Accès externes) : créneaux proposés sur les portails, page de démarches avec estimation des honoraires. Un client peut accepter un devis : c’est un accord daté, pas une signature électronique qualifiée
- **Adresses IP du cabinet** (Accès externes, Appareils) : le personnel se connecte seulement depuis les adresses choisies ; la direction garde l’accès
- **Pentes et eaux de pluie** (Atelier topographique) et **PDF vers DAO** (Analyse d’images) : écoulement estimé du terrain levé ; lignes d’un plan PDF converties en DXF
- **Analyse d’images** (Expertise) : reconnaître un document, lire une facture, chercher un tampon recopié, tracer un plan papier en DXF, délimiter une parcelle sur une orthophoto. Le calcul se fait sur l’appareil, sans service d’IA externe. Relisez toujours le résultat ; aucun contrôle ne prouve qu’un titre est authentique.
- **Imagerie et relief** (Parcellaire) : cherchez une image claire par année, puis comparez deux dates. Un changement affiché est un indice : faites-le vérifier sur le terrain. L’onglet *Relief et eaux* montre les altitudes, les pentes et les terrains dont l’eau rejoint la parcelle. Il ne remplace pas un levé.
- **Environnement du terrain** (Parcellaire) : choisissez un terrain et un rayon pour voir les voies, l’eau, les réseaux, les bâtiments et les équipements proches. **Enregistrer** ajoute un élément à vos zones ou repères. Les données ouvertes sont incomplètes et sans valeur officielle : une absence ne prouve rien.
- **Récepteur GNSS** (Topographie) : activez GGA, GST, RMC et GSA sur le récepteur. Ouvrez l’écran dans Chrome ou Edge, connectez-le, saisissez la hauteur d’antenne, puis mesurez. Contrôlez d’abord un repère connu : aucun matériel réel n’a encore été essayé.
  - *Post-traitement* : ajoutez les fichiers RINEX du mobile, de la base et de navigation, puis les coordonnées connues de la base. Un résultat flottant ne convient pas à une borne, et une solution fixe peut être fausse.
- **Visites 360°** (Aménagement & ventes) : choisissez la parcelle ou le lot et ajoutez la photo 360° complète. Conservez l’original : l’image reste sur cet appareil.
- **QGIS** (Accès externes, Logiciels) : créez une clé par personne, téléchargez le projet et ouvrez-le dans QGIS. Saisissez `qgis` comme nom et la clé comme mot de passe. La suppression demande un droit distinct sur la clé et reste soumise au double visa. Elle est définitive.
- **Preuves de date** (Accès externes) : l’application envoie une empreinte brouillée, jamais le document. La preuve est complète quand l’écran affiche *Ancré*, après plusieurs heures.
- **Fichiers volumineux** (Accès externes) : disponibles si votre hébergeur a configuré un stockage. Ils ne figurent pas dans la sauvegarde, qui n’en garde que la liste.
- **Messagerie** : réglez le serveur de courriel de l’agence et envoyez un essai. Enregistrez l’accord de chaque client avant de lui écrire. Chaque campagne contient un lien de désinscription. Rien ne part par défaut.
- **Assistant et textes** : importez un texte avec sa source, puis posez une question. L’application affiche le passage exact. Un modèle libre installé par l’agence peut rédiger une réponse citée ou un brouillon à relire.
- **Formulaire public** (Accès externes) : fermé par défaut. Ouvert, il ajoute les demandes de terrain au registre, avec l’accord de la personne.
- **Seuils d’alerte** et **Documents signalés** : fixez vos propres seuils et tenez la liste interne des numéros douteux. Une parcelle qui porte un numéro signalé voit son risque relevé.
- **Double facteur et double visa** (Accès externes, Sécurité et Double visa) : la direction choisit les rôles qui saisissent un code, puis les actions qui demandent l’accord d’un second responsable. Il faut deux comptes de direction actifs.
- **Journal protégé** (Accès externes, Sécurité) : contrôlez la chaîne et exportez-la. Gardez l’export hors de l’application.
- **Horodatage certifié** (Accès externes, Preuves de date) : saisissez l’adresse de l’autorité choisie. Seule l’empreinte du document lui est envoyée. La valeur juridique dépend de cette autorité.
- **Coffre** (Accès externes) : rangez-y les clés, certificats et pièces maîtresses du cabinet. La restauration demande la même clé `VAULT_KEY`.
- **Procès-verbaux** : remplissez le modèle, choisissez *Mettre à la signature*, puis faites signer chaque personne. Pour corriger, annulez puis créez une nouvelle version. Cette signature interne n’est pas qualifiée.
- **Lecture d’un QR ou d’un PDF** (Procédures foncières) : l’application montre le contenu lu. Elle ne prouve pas l’authenticité : vérifiez auprès du service émetteur.
- **Rapport d’expertise** : la validation fige les valeurs. Relisez avant de valider : un rapport validé ne peut plus être rouvert, seulement remplacé par une nouvelle version.
- **Accord sur un mandat** (Accès externes, Portails) : choisissez le PDF puis *Demander un accord*. Le partenaire le télécharge, puis l’accepte ou le refuse. Ce n’est pas une signature qualifiée.
- **Vote de copropriété** : ouvrez le vote depuis l’assemblée, après avoir vérifié que la loi et le règlement le permettent. Les choix restent cachés jusqu’à la clôture.
- **Qui envoyer ?** (Équipe et matériel) : choisissez les dates et le terrain. Les remplacements à prévoir s’affichent en haut.
- **Prêt à un salarié** (Éléments de paie) : ajoutez un prêt, validez-le, puis choisissez *Préparer un remboursement*.
- **Numéros de plan** (Accès externes, Documents vérifiables) : la direction choisit le préfixe. Un numéro émis n’est jamais réattribué.
- **Dossier technique et découpage** (Atelier topographique, Plans) : un filigrane reste tant que le client n’a pas soldé. Faites valider tout découpage par un géomètre-expert et un urbaniste.
- **Dessin DXF** : modifiez une copie et lisez la liste des objets non repris. Enregistrez d’abord un DWG en DXF.
- **Nuage de points** (Relief) : un fichier LAS, LAZ ou OBJ est lu sur l’appareil, sans envoi. Contrôlez le terrain calculé sous les arbres.
- **Travailler sans réseau** : ouvrez d’abord le tableur avec Internet. Les saisies partent au retour du réseau ; un conflit montre les deux valeurs. Sur la carte, préparez la zone avant de partir. Les données gardées sur l’appareil ne sont pas chiffrées : verrouillez-le.
- **Extrait topographique** (Contrôle cadastral) : photographiez le tableau des bornes, relisez chaque coordonnée, puis placez le terrain.
- **Surface en marchant** et **piquet** (Carte foncière) : l’écran affiche l’erreur probable. Seul un récepteur RTK permet une implantation précise.
- **Surveiller une parcelle** (Imagerie et relief) : le signal compare deux images à 10 m. Il ne voit ni clôture ni petite maison. Allez vérifier sur place.
- **Trésorerie, ventes et rapports : avant de commencer**, saisissez vos comptes avec leur solde relevé, vos coûts horaires, vos taux fiscaux avec leur référence et les mentions de vos factures. L’application ne propose ni taux ni clause.
- **Relevé de banque ou Mobile Money** (Trésorerie) : importez le fichier, relisez les rapprochements proposés, puis validez.
- **Automatismes** (Ventes et Relation client) : l’expiration des options, l’attribution des demandes et les relances de devis sont éteintes. Seule la direction les active.
- **Fusion de deux clients** : comparez les fiches, indiquez la raison, puis confirmez. Elle est bloquée si le double visa protège les suppressions.
- **Prix des lots** (Calculs et aides) : écrivez les règles, contrôlez chaque majoration, puis appliquez. Seuls les lots disponibles changent de prix.
- **Règlements** : un règlement enregistré ne se modifie plus. Corrigez-le par une écriture inverse.

L’indice de risque est une aide interne. L’application n’est raccordée à aucun service officiel (SIGFU, GUFH, Conservation foncière, AFOR, DGI) : ces consultations sont saisies à la main. La page **Couverture des 500 exigences** précise ce qui est disponible, partiel ou absent.

---

## 4. Suivi des loyers, encaissements, quittances & impayés

### 4.1 Tableau de bord & Suivi des loyers

- Le **Tableau de bord** affiche pour le mois sélectionné (changeable via le bouton de période en haut à droite) :
  - les 4 indicateurs clés (**Loyers encaissés**, **Reste à encaisser**, **Biens immobiliers**, **Locataires actifs**) ;
  - la courbe d’évolution des loyers sur **3, 6 ou 12 mois** ;
  - le diagramme circulaire d’état des loyers (**Payés**, **Partiels**, **En retard**, **À venir**) ;
  - le panneau **Priorités de l’agence** (onglets *Visites*, *Retards*, *Fins de bail*, *Départs*) ;
  - les 5 derniers encaissements.
- La page **Finances → Suivi des loyers** liste tous les baux actifs du mois avec leur échéance, montant dû, montant encaissé, reste dû et statut (`En retard`, `Partiel`, `À venir`, `Soldé`).

#### Loyers par propriétaire

1. Ouvrez **Loyers par propriétaire** et choisissez le mois de référence. Le tableau couvre le mois, le trimestre, le semestre ou l’année civile qui contient ce mois.
2. Recherchez un nom ou cochez **Avec solde**. Cliquez sur un en-tête pour trier, puis sur le nom pour consulter les échéances et les reçus. Le total inclut toutes les pages de la sélection.
3. **Reste à encaisser** inclut les échéances futures. **Dont en retard** se limite aux échéances dépassées. Un loyer de mars réglé en avril figure dans **Encaissé sur loyers** en mars et **Entrées de caisse** en avril. Ne cumulez pas ces deux colonnes. Les cautions sont exclues.
4. Cliquez sur **Exporter Excel** pour obtenir les feuilles filtrables **Propriétaires**, **Échéances** et **Caisse**. Le classeur reflète la sélection au moment de l’export. Les modifications dans Excel ne changent pas les écritures de l’agence.

### 4.1 bis Bilans mensuels et annuels

**L’essentiel → Bilans & analyses** présente, pour l’agence ou un propriétaire, les loyers attendus, réglés et impayés, la caisse, les commissions, les dépenses, le net et l’occupation, puis le détail par propriétaire et par bail. Le bilan annuel ajoute le suivi des 12 mois. L’écran se met à jour à chaque synchronisation. **Imprimer / PDF** et **Excel (CSV)** reprennent la sélection.

### 4.2 Encaisser un loyer & Modes de paiement

1. Cliquez sur **Encaisser un loyer** (depuis le Tableau de bord, *Suivi des loyers*, *Paiements et reçus*, ou la fiche d’un bail).
2. Choisissez le **Bail**. Les mois à encaisser s’affichent automatiquement : retards, mois en cours, avance et prochaine échéance. Cochez un ou plusieurs mois, puis indiquez la **Date de paiement** (non future). Chaque mois reçoit son propre justificatif. L’encaissement de plusieurs mois exige une connexion.
3. L’application calcule automatiquement le montant déjà versé et le **Reste dû**. Saisissez le **Montant (FCFA)** (entier positif ≤ reste dû — les paiements partiels sont acceptés).
4. Sélectionnez **Espèces**, **Virement** ou **Chèque**. Mobile Money et Paystack sont suspendus pour les nouvelles opérations locatives. Les anciens reçus restent consultables et peuvent être rapprochés.
5. Saisissez la référence du règlement si disponible. Le logiciel vérifie l’unicité des références de virement renseignées.
6. Cliquez sur **Encaisser et générer le reçu**. Une clé d’idempotence empêche les doubles enregistrements accidentels. **Tout encaissement validé est définitif et ne peut être ni modifié ni supprimé.**

### 4.3 Quittances de loyer & Reçus partiels

Chaque encaissement génère un numéro séquentiel (`RL-AAAA-000001`, ou `DEMO-...` en démo) avec un **instantané figé** des parties (agence, propriétaire, locataire, bien, mandat) à la date du paiement :
- Si le solde du mois devient nul (`0 FCFA`), le document est intitulé **Quittance de loyer**.
- S’il reste un solde à payer, il est intitulé **Reçu de paiement partiel**.
- Seul le montant de ce versement pour la période indiquée figure sur le justificatif. Le suivi des loyers conserve le solde et les versements antérieurs. La caution et l’avance ont leurs propres justificatifs.
- Le montant est automatiquement converti en toutes lettres en francs CFA.
- Cliquez sur **Imprimer / PDF** puis choisissez « Enregistrer au format PDF » dans la boîte d’impression du navigateur.

Le justificatif s’ouvre dès la confirmation du paiement. Pour le retrouver, ouvrez **Paiements et reçus** et recherchez son numéro ou le nom du locataire. Les formats A5, A4 et ticket de 80 mm sont disponibles.

Dans **Recouvrement**, choisissez **Ventiler FIFO** pour régler plusieurs mois en une fois. Contrôlez les montants proposés, du mois le plus ancien au plus récent. Si un solde a changé, toute la ventilation est annulée. Une fois l’opération confirmée, le sélecteur au-dessus du reçu permet de passer d’un mois à l’autre. Cette opération groupée nécessite une connexion au serveur.

#### En cas de coupure

Après une première connexion en ligne sur un appareil de confiance, conservez l’onglet et la session ouverts. Vous pouvez consulter la dernière copie locale et saisir un règlement en espèces, un chèque ou un virement. Le message **Versement en attente de confirmation** indique que la demande est conservée sur cet appareil. Attendez le reçu numéroté avant de remettre une quittance. Ne saisissez pas deux fois le même versement.

La file locale accepte aussi les nouvelles fiches de clients, prospects, biens, mandats, baux, lotissements et lots disponibles, les visites, tickets, dépenses et nouveaux brouillons de devis ou d’états des lieux. Choisissez des dossiers associés déjà synchronisés. Les modifications, les validations définitives, les réservations et ventes de lots demandent une connexion.

Consultez **Mon compte → Mes synchronisations** pour voir les demandes en attente et les refus du serveur. Gardez l’application ouverte à la reconnexion et reconnectez-vous au même compte si la session a expiré. N’effacez pas les données locales tant que des opérations sont en attente. Avant de mettre à jour une ancienne installation, synchronisez les opérations provisoires existantes. Les anciennes entrées sans identifiant de compte restent sur l’appareil pour éviter de les attribuer à une autre agence.

### 4.4 Suivi et relances des impayés

- **État actuel dans la v0.5.0 :** ImmoVia identifie automatiquement les impayés (loyers dont la date d’échéance du mois est dépassée avec un solde > 0) dans :
  1. L’onglet **Retards** du panneau **Priorités de l’agence** sur le Tableau de bord ;
  2. La page **Suivi des loyers** (filtre statut `En retard` ou `Partiel`) ;
  3. L’icône **Notifications** (cloche en haut à droite) qui liste les loyers à solder pour la période.
- **Limitation :** Il n’existe **pas de module d’envoi automatique de relances** (SMS, WhatsApp, e-mail ou courrier de mise en demeure) dans cette version. Les relances amiables sont effectuées manuellement par l’agent à partir des coordonnées de la fiche client.

---

## 5. Visites, états des lieux, devis et départs

Le parcours de sortie est structuré de manière chronologique et sécurisée autour du **dossier de bail**.

### 5.1 Visites

Dans **Visites et départs → Visites** :
- Consultez le calendrier mensuel et la liste des rendez-vous par jour ou par mois.
- Planifiez une visite (`Visite commerciale`, `Entrée`, `Pré-état des lieux`, `Sortie`, `Contrôle`, `Travaux`) avec date, heure d’Abidjan, durée (`5` à `480` min), agent et notes internes.
- Si vous associez un bail, le bien et le client sont renseignés et verrouillés automatiquement.
- L’application détecte en temps réel les **conflits d’horaire** (même agent ou même bien sur le même créneau).
- Depuis la fiche d’une visite non annulée, imprimez le **Bon de visite** à faire signer par le visiteur et l’agent.

### 5.2 États des lieux avec photos

Dans **Visites et départs → États des lieux** :
1. Choisissez un bail et le type (**Entrée** ou **Sortie**).
2. Renseignez la **Date**, l’**Agent**, les **index eau (m³)** et **électricité (kWh)**, le **nombre de clés** remises/rendues et les observations.
3. Constituez l’inventaire pièce par pièce :
   - Utilisez le sélecteur de pièce, le catalogue d’équipements (*Portes et accès*, *Revêtements*, *Électricité*, *Douche et toilettes*, *Cuisine*, *Mobilier*) ou le bouton **Ajouter les contrôles usuels de la pièce**.
   - Évaluez chaque élément : `Bon`, `Usé`, `Dégradé`, `Manquant` (ou `À vérifier` en brouillon).
4. **Ajout de photos :** Cliquez sur **Photo** sur n’importe quel élément. L’application compresse automatiquement l’image côté navigateur au format **JPEG** (≤ 120 Ko par photo, fichier source ≤ 20 Mo).
5. **Enregistrement :**
   - **Enregistrer le brouillon** permet de reprendre le constat ultérieurement.
   - **Valider** fige définitivement le constat (tous les éléments doivent avoir un état différent de `À vérifier`).
6. **Contrôles à la sortie :**
   - Lors d’un état des lieux de **Sortie**, tous les éléments présents sur l’état d’**Entrée** validé sont repris automatiquement pour comparaison côte à côte (`Entrée` vs `Sortie` avec photos d’entrée).
   - Si le nombre de clés rendues est inférieur à celui de l’entrée, l’application propose d’ajouter une ligne `Clés non restituées`.
   - La validation d’une sortie bloque définitivement toute modification de l’état des lieux d’entrée correspondant.

### 5.3 Devis de réparation

Dans **Visites et départs → Devis de réparation** (disponible dès qu’un état des lieux de **Sortie** est **Validé**) :
1. Ouvrez le dossier de sortie à chiffrer : ImmoVia pré-propose automatiquement les éléments notés `Dégradé` ou `Manquant`.
2. Pour chaque intervention : précisez les travaux, la quantité, le prix unitaire (FCFA), la prise en charge (**`Locataire`**, **`Propriétaire`** ou **`À déterminer`**) et une **justification** *(obligatoire pour toute ligne imputée au locataire lors de la validation)*.
3. Un bloc de **Simulation** calcule en temps réel le total des travaux, la part propriétaire, la part locataire et, si le dépôt de garantie est renseigné, la retenue possible, le montant à restituer ou le complément éventuel.
4. Enregistrez en **Brouillon** ou **Validez le devis** (`DEV-00001`). Un devis validé est définitif, imprimable pour signature des parties et permet de planifier directement une visite de type `Travaux`.

### 5.4 Dépôts de garantie & Décomptes de sortie

Dans **Visites et départs → Cautions et départs**, suivez chaque bail en 6 étapes :
1. **Dépôt de garantie :** Consignez le montant réellement versé par le locataire (0 FCFA compris, ≤ dépôt prévu au bail), la date, le mode et la référence. Imprimez le justificatif de dépôt.
2. **Visite** *(facultatif)* : planifiez un pré-état des lieux ou une visite de travaux.
3. **États des lieux (Entrée et Sortie)** : créez et validez les constats.
4. **Devis de réparation** : chiffrez et validez les travaux (même à `0 FCFA`).
5. **Décompte de sortie :** Saisissez le montant des frais de réparation approuvés par les parties (≤ part locataire du devis validé), la référence de l’accord écrit et vos observations. L’application calcule automatiquement la **retenue sur le dépôt**, la **restitution au locataire** ou le **complément du locataire**. Une fois validé, le décompte est définitif et imprimable.
6. **Restitution / Complément :** Confirmez le règlement effectif du solde (date ≥ date du décompte, mode de paiement, référence du justificatif).

> **Note :** Si la sortie a eu lieu avant la date de fin prévue au bail, un bouton **Ajuster la fin du bail** apparaît pour mettre à jour la fiche du bail.

---

## 6. Rapprochements & Reversements propriétaires

*(Module réservé aux rôles **Responsable**, **Comptable** et **Super Admin**)*

### 6.1 Rapprochements & Reversements (`Finances → Rapprochements`)

Ce module permet de contrôler chaque encaissement du mois sélectionné et de suivre les reversements au propriétaire :
1. **Étape 1 — Rapprocher le paiement :** Cliquez sur un reçu `À rapprocher`. Vérifiez votre relevé bancaire ou Mobile Money, saisissez la date du contrôle, le **montant exact du reçu** et la **référence unique du justificatif**, cochez la case de confirmation et validez **Confirmer le rapprochement**.
2. **Étape 2 — Enregistrer un reversement :** Une fois rapproché (et si le reçu comporte un **mandat exploitable**), l’application calcule automatiquement la **commission de l’agence** (arrondie au franc CFA) et le **Net disponible à reverser**. Saisissez un ou plusieurs reversements partiels ou total (Date, Montant ≤ disponible, Mode : `Virement`, `Chèque`, `Espèces`, Référence unique) puis cliquez sur **Enregistrer le reversement**.
3. Les écritures de rapprochement et de reversement sont **définitives** et horodatées. L’enregistrement ne déclenche aucun transfert bancaire.
4. Dans la fiche du reçu, cliquez sur **Bordereau propriétaire · Tous les biens**. Le document regroupe les encaissements du mois et les reversements enregistrés pour ces reçus, même effectués plus tard. Le solde déduit les commissions, les charges imputées au propriétaire et les versements déjà effectués.

### 6.2 Relevés propriétaires (`Finances → Relevés propriétaires`)

Sélectionnez un propriétaire et un mois : le relevé récapitule tous les loyers perçus à leur date d’encaissement, le taux et le montant des commissions estimées par reçu ainsi que le net estimé à reverser. Cliquez sur **Imprimer / PDF** pour éditer le relevé mensuel.

---

## 7. Comptabilité SYSCOHADA & Dépenses / Charges

> **État dans la version `0.5.0` — Module non implémenté :**  
> Malgré les références au référentiel SYSCOHADA dans la documentation projet, ImmoVia `0.5.0` **ne contient pas encore de module de comptabilité générale SYSCOHADA** (plan comptable, écritures de journal débit/crédit, grand livre, balance, compte de résultat) ni de **module de saisie des dépenses, factures fournisseurs ou charges locatives**.  
>
> Actuellement, le suivi financier se limite aux **encaissements de loyers**, **dépôts de garantie / décomptes de sortie**, **devis de réparation**, **rapprochements**, **reversements propriétaires** et **relevés de commissions**. Pour la tenue comptable SYSCOHADA et la TVA/FNE, exportez vos données en CSV vers votre logiciel comptable ou expert-comptable.

---

## 8. Conformité juridique (ARTCI, DGI, Habitat & RGPD)

### 8.1 Registre des obligations (`Conformité`)

*(Accessible aux rôles **Responsable** et **Super Admin**)*

Le module **Conformité** permet de piloter les échéances réglementaires de l’agence en Côte d’Ivoire :
- **9 points de contrôle pré-remplissables** en un clic :
  - *Activité immobilière* : agrément, assurance et garantie (loi n° 2019-576 / Code de la construction et de l’habitat) ;
  - *Contrats* : pouvoirs du mandataire, signature et enregistrement du bail (DGI) ;
  - *Dépôts et restitutions* : restitution dans le délai légal ;
  - *Données personnelles* : formalités et transferts auprès de l’**ARTCI** (loi n° 2013-450) ;
  - *Fiscalité* : facturation normalisée (**FNE / DGI**) ;
  - *Foncier* : titres et approbation de lotissement (loi n° 2020-624) ;
  - *Consommation* : frais et réclamations (loi n° 2016-412) ;
  - *Autre* : contrôle interne.
- Pour chaque obligation, renseignez le **Dossier / périmètre**, le **Responsable**, l’**Échéance**, le **Rappel anticipé (0 à 365 jours)**, le **Fondement**, et lors de la clôture (`Réalisée` ou `Non applicable`), la **Référence du justificatif** *(obligatoire)*.
- **Historique versionné :** Chaque mise à jour conserve toutes les versions précédentes avec auteur et horodatage UTC. Les obligations en retard ou arrivant à échéance apparaissent dans les **Notifications**.

### 8.2 Journal d’activité (`Audit`)

*(Accessible aux rôles **Responsable** et **Super Admin**)*

Le **Journal d’activité** retrace les **1 000 dernières opérations** de l’agence (créations, modifications, suppressions) avec utilisateur, date/heure UTC, ressource et lien vers la fiche actuelle, ainsi qu’un bouton **Exporter en CSV**.

### 8.3 Données personnelles, export & anonymisation (ARTCI / RGPD)

- **Limitation dans la version `0.5.0` :** Il n’existe **aucune fonction automatisée d’export individuel RGPD** (dossier complet d’une personne au format portable) ni **d’outil d’anonymisation automatique** des contacts dans l’application.
- **Pratiques disponibles aujourd’hui :**
  - Les fiches contacts sans bail, bien ou lotissement associé peuvent être **supprimées** par un Responsable.
  - Les fiches liées à des reçus ou dossiers conservés doivent rester intègres pour la traçabilité financière (les reçus contiennent un instantané des données à la date du paiement).
  - Ne saisissez jamais de numéros complets de pièces sensibles dans les champs libres du registre *Conformité*.

---

## 9. Sauvegardes, restauration & import/export CSV

### 9.1 Export CSV disponible

- **Par table de gestion** (*Clients*, *Biens*, *Baux*, *Mandats*, *Lotissements*, *Lots*) : cliquez sur **Exporter** pour télécharger un fichier `.csv` (séparateur `;`, UTF-8 avec BOM) correspondant aux filtres actifs.
- **Journal d’activité** : cliquez sur **Exporter en CSV** pour télécharger les opérations filtrées.

### 9.2 Sauvegardes chiffrées, restauration & import CSV

> **État dans la version `0.5.0` :**  
> - **Import CSV :** Non disponible dans l’interface ni via API. La saisie s’effectue depuis l’application.  
> - **Sauvegarde et restauration depuis l’interface utilisateur :** Non disponibles (aucun bouton de téléchargement d’archive chiffrée ni d’écran de restauration pour les agences).  
> - **Sauvegarde technique côté serveur :** En déploiement Vercel, l’ensemble des bases SQLite est automatiquement compressé (`gzip`), chiffré en **AES-256-GCM** et stocké sur **Vercel Blob** privé (`immovia/v1.bin`). En hébergement local/autonome, les sauvegardes et restaurations relèvent de l’opérateur système (copie des fichiers SQLite après arrêt ou checkpoint WAL).

---

## 10. Installation en tant qu’application (PWA)

ImmoVia peut être installée sur ordinateur et mobile pour un accès rapide en fenêtre dédiée. Un bouton **Installer ImmoVia** s’affiche automatiquement sur l’écran de connexion et dans le menu **Mon compte** lorsque l’application n’est pas encore installée.

- **Ordinateur (Chrome / Edge) :** Cliquez sur l’icône d’installation dans la barre d’adresse ou ouvrez le menu du navigateur → **Installer ImmoVia** (ou cliquez sur le bouton **Installer ImmoVia** dans l’application).
- **Android (Chrome) :** Ouvrez le menu **⋮** → **Ajouter à l’écran d’accueil** → **Installer**.
- **iPhone / iPad (Safari) :** Touchez le bouton **Partager** → **Sur l’écran d’accueil** → **Ajouter**.

> **Important :** Une **connexion Internet active** vers le serveur HTTPS reste indispensable pour utiliser ImmoVia. Par sécurité, aucune donnée métier ni aucun encaissement n’est mis en cache localement ; en cas de coupure réseau, un écran bloquant **Connexion indisponible** s’affiche afin d’éviter toute double saisie financière.

## Scanner une pièce d’identité ou un bien

Depuis **Scanner & OCR**, utilisez **Lancer le scan d’identité** ou ouvrez la capture depuis le dossier client. Cadrez la carte sur un fond contrasté avec les quatre angles visibles. Supprimez les reflets et vérifiez la netteté des caractères avant d’ajouter le verso.

- **Caméra / Photo locale** accepte une ou deux images. Le lecteur français fonctionne sans clé API. Sur le Web, attendez que l’application ait chargé ses ressources une première fois avant de passer hors ligne.
- **Smartphone Android / iOS** sert à relier un second appareil au poste. Sur le téléphone, ouvrez le lien du poste ou saisissez le code temporaire dans `/scanner.html`. Vérifiez l’agence affichée. Photographiez le recto puis sélectionnez **Verso** et faites la seconde prise. Un seul envoi transmet les deux faces au serveur de l’agence. Un nouveau document nécessite une nouvelle session.
- **Zone MRZ** accepte aussi les lignes imprimées au dos d’une pièce ou le texte copié. Une alerte signale les incohérences détectées. Un contrôle MRZ réussi ne garantit pas l’authenticité de la pièce.

Relisez le numéro, le nom, les prénoms, la date, le lieu de naissance et la nationalité dans les champs modifiables. Corrigez les erreurs avant de préremplir la fiche du locataire ou du propriétaire. Un lieu absent du document doit être saisi séparément.

La lecture des images se fait sur votre appareil. Dans la capture locale ouverte depuis une fiche, la case d’archivage séparé est décochée par défaut. Enregistrer la fiche transmet ses pièces jointes à l’agence. Le terminal appairé et l’archivage envoient les informations au serveur de l’agence. Le réglage de conservation de l’historique porte sur les images des scans, indépendamment des pièces jointes du dossier client. N’archivez que les justificatifs nécessaires.

Pour une façade ou un justificatif, choisissez **Photo bien** ou **Document**. La reconnaissance d’identité reste désactivée pour ces catégories. Le module accepte des photos de documents, sans lecture des fichiers PDF.
