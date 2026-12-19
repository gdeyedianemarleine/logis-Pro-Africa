# Registre cadastral · Droits & services

GEO011 à GEO020 couvrent les déclarations manuelles de consultation et les demandes d’état des droits réels. Le registre ne transmet rien aux administrations. Les liens ouvrent les services publics sans paramètres de dossier. Les références des pièces permettent de retrouver les originaux que le responsable doit examiner. Aucune saisie ne constitue une preuve de propriété.

## Reproduire une consultation

Dans **Lots → Registre cadastral**, sélectionner le lot puis **Droits & services**. L’agence doit disposer du volet foncier. Les responsables habilités peuvent écrire. Un compte en lecture seule consulte les constats, les échéances et les tâches.

1. Sur un dossier fictif, utiliser le lot **007**, l’îlot **04**, la tranche **B**, le lotissement **Lagune Démo** à Grand-Lahou. Vérifier les références affichées avant de choisir **Copier les références**. La liste exclut les champs des clients et des agents. Si le navigateur refuse l’accès au presse-papiers, copier la sélection dans le champ. Ne pas placer de données personnelles dans les références cadastrales.
2. Si le portail couvre la zone, ouvrir **SIGFU**. Dans **Consigner la consultation**, indiquer la date, le service et la référence de la capture ou du constat autorisé. Déplier **Critères réellement utilisés**, enlever les critères non recherchés et saisir ceux effectivement consultés. Conserver les zéros initiaux.
3. Distinguer **Portail indisponible** de **non trouvé à cette date**. Les deux constats demandent une date de relance. Enregistrer une nouvelle consultation lorsque le service redevient accessible ou que la recherche évolue. Les constats précédents restent dans l’historique.
4. Pour **Résultats à comparer**, utiliser **Ajouter un candidat** par résultat, jusqu’à douze. Reporter sa source, ses valeurs, la décision et le motif. Vérifier que **007 / 05** présente le même numéro et un autre îlot. Les différences et valeurs manquantes apparaissent dans le tableau. Aucune sélection automatique. Une divergence sur le candidat retenu, un résultat à examiner ou l’absence de sélection impose une relance.
5. Ouvrir les lignes de l’historique pour revoir les critères et les comparaisons tels qu’enregistrés. Une capture même concordante laisse le contrôle des droits ouvert.

## Instruire les droits

1. Ouvrir **Préparer une demande d’état des droits réels**. Distinguer service destinataire, numéro du titre, ressort, demandeur habilité et référence de son pouvoir. Déposer la demande auprès du service compétent hors de l’application. Saisir la date et la référence du dépôt, fixer une relance puis sélectionner **Enregistrer le dépôt**. Chaque demande reste en attente jusqu’à sa réponse, y compris après la date de relance.
2. Dans **Enregistrer une réponse**, choisir la demande, reporter la réception, la référence de l’état reçu, le titre et le ressort effectivement couverts. Indiquer **Titre mère** ou **Titre individuel**, motiver l’examen et fixer la date de revue. Une réponse mère laisse le titre individuel à instruire. Si plusieurs titres individuels figurent aux références, chacun requiert un contrôle concordant.
3. En cas d’inscription ou de doute, choisir **Inscription ou restriction** ou **À examiner**. La tâche juridique apparaît immédiatement et empêche le visa. Une réponse favorable ultérieure ne l’efface pas. Un autre responsable ouvre **Examiner une levée**, sélectionne la réponse, date et motive l’examen en indiquant la preuve. Refaire ensuite la demande et le contrôle individuel.
4. À compter du jour de revue inclus, une nouvelle demande et une réponse à jour sont nécessaires. Les contrôles sont recalculés à la lecture et avant décision. Cliquer sur **Actualiser** si l’écran est resté ouvert. Même en l’absence de réserve, le visa commercial requiert les autres contrôles du registre et un responsable distinct des préparateurs.

## Essais et limites

- `node --test geo-checks.test.mjs` exécute les dix scénarios dédiés aux règles et aux données fictives.
- `GEO_BROWSER=1 CHROMIUM_PATH=/usr/bin/chromium node --test geo-checks.test.mjs` ajoute le scénario du composant à 320 px sous Chromium. Les sauvegardes et le presse-papiers y sont simulés pour vérifier les messages d’échec, la conservation de la saisie et le parcours jusqu’à la levée des réserves.
- Les relances sont des tâches internes datées. Aucun courriel, rappel téléphonique ou envoi de demande n’est réalisé. Les contrôles de date ne dépendent pas d’un traitement nocturne.
- Le service compétent, l’authenticité de la réponse et la qualité du demandeur restent à vérifier par une personne habilitée. L’outil ne certifie ni la disponibilité des portails ni la couverture SIGFU. Les zones non couvertes peuvent faire l’objet d’une demande de droits sans consultation cartographique préalable. Une consultation enregistrée en attente exige un nouveau constat concordant.
- Pour GEO059, `geochecks.requests(ctx)` apparie chaque dépôt à une réponse de la même fiche, ou à `null`. Les dates utilisées sont celles du dépôt et de la réception, indépendamment de l’horodatage de saisie.

Essai complémentaire en local à 320 px avec Chromium et la base de démonstration en mémoire. Dans l’agence, ouvrir le lot n° 3. Déposer une demande fictive auprès de la Conservation, titre 007 de Grand-Lahou, demandeur Mandataire A, pouvoir Mandat 11 et référence Dépôt 17. Enregistrer une réponse individuelle de référence État 587 avec le même ressort, le même titre, une conclusion motivée et une date de revue future. Les deux requêtes HTTP ont abouti et l’onglet a affiché « Aucune réserve en cours ». Cet essai ne délivre aucun visa commercial.
