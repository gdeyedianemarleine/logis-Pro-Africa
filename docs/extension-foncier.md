# Agence et foncier • Première livraison du cahier 2.1

## Préparer un dossier

1. Dans Clients, ouvrir « Comparer des fiches ». Chercher un nom de naissance, un téléphone, une référence de lot ou un reçu. Sélectionner deux fiches et contrôler les différences. Le téléphone partagé ne déclenche aucune fusion. Les rôles proviennent des dossiers accessibles.
2. Dans Mandats, la direction renseigne « Réservation et vente » uniquement si le mandat global du propriétaire l’autorise. La date du jour doit être incluse dans la période.
3. Dans Lotissements, distinguer commune, village et ancien nom. Renseigner le régime présumé, la référence source et la version du plan. La direction saisit la référence du visa interne après examen. Ce visa ne certifie aucun droit légal. Faire valider séparément les formalités urbaines ou rurales applicables.
4. Déduire uniquement les voies et équipements situés hors des lots. Dans la fiche du lotissement, utiliser « Simuler un découpage » pour comparer deux variantes sans modifier le stock.
5. Dans Lots, saisir tranche, îlot, numéro, affectation, superficie et prix. Conserver les références individuelles séparées du titre mère. Filtrer sur « Vendables » pour connaître le stock réellement proposé par le logiciel. Un lot libre sous contrôle reste consultable.
6. Examiner les motifs indiqués sur chaque lot. La direction peut lever un gel après instruction. Un changement de plan impose un nouveau visa et une revue des réservations. Ne libérer une réservation qu’après examen des engagements et des fonds. Toute vente enregistrée reste définitive.
7. Au tableau de bord, choisir la période et la date d’arrêté. Le recouvrement utilise les règlements rapprochés et les loyers contractuels échus avant commission. Les avoirs ne sont pas modélisés.

## Déploiement

Les anciens dossiers ne reçoivent ni visa ni pouvoir de vente par défaut. Compléter les dossiers avant toute nouvelle réservation ou vente. Pour une ancienne réservation sans affectation, examiner les engagements avant toute libération et nouvelle saisie. Les clients de versions précédentes ne présentent pas les nouveaux champs. Mettre à niveau les postes ensemble et tester sur une copie avant déploiement.

Cette livraison ne couvre pas la délivrance de titres, les circuits complets de formalités notariales, la géométrie cadastrale, la fusion des identités, ni la totalité des 500 critères. Mobile Money reste désactivé. La validation sur données fictives ne vaut pas recette par une agence.

## Registre de contrôle de la direction

Dans Foncier & Outils, ouvrir **Contrôles métier** avec un compte Responsable ou Super Admin sans restriction. Les comptes en lecture seule peuvent consulter si aucune autre restriction ne s’applique. Les autres rôles n’accèdent ni aux données de ce registre ni à ses écritures.

1. Filtrer sur un module, choisir le contrôle et ouvrir une fiche. Sélectionner le bien, client, lot, paiement, mandat, bail, lotissement ou agence de rattachement. Pour les liens secondaires numériques, saisir l’identifiant de la fiche indiquée.
2. Préparer les éléments et enregistrer un brouillon, y compris incomplet. Conserver les originaux dans le dossier habilité. Indiquer la référence du justificatif, sans copier de secret ni de coordonnées bancaires complètes dans les notes.
3. Soumettre au visa après correction des anomalies. Un autre responsable doit réexaminer le dossier. Il peut le renvoyer en préparation ou le viser. Une modification simultanée oblige à recharger le dossier. Un seul responsable ne peut pas viser ses propres fiches.
4. Filtrer sur les visas ou échéances à traiter. Une fiche visée conserve ses indicateurs et son historique. Archiver après décision et référence de clôture. Les dossiers archivés restent consultables.
5. Une option visée protège les lots concernés. Une opposition pour double vente soumise au visa bloque les nouveaux engagements sur le lot. En cas de fonds reçus, traiter séparément la décision financière et obtenir le visa d’annulation avant libération. L’archivage ne rembourse pas les fonds.

Les contrôles du registre préparent une décision interne. Sauf verrou explicite du stock, les simulations ne modifient ni habilitations, ni contrats, ni caisse, ni documents officiels. Les écritures doivent passer par les écrans métier correspondants. Un taux ou une durée saisi en contrôle n’a pas valeur de règle légale. Les visas internes ne remplacent aucune démarche administrative.

### Vérifications techniques

Les tests d’intégration couvrent les schémas et la persistance des formulaires des 25 modules, le contrôle d’accès et le circuit du visa. Les tests cases-*.test.mjs ciblent les calculs et cas de refus par domaine. Une recette distincte reste nécessaire pour chaque exigence EX.

### Répertoire des contrôles

- **Module 1** — Agrément et série de dossiers par entité • Plafond de remise et visa indépendant • Simulation d’une délégation temporaire • Prochaine permanence et rotation par secteur
- **Module 2** — Coordonnées et identité • Société et établissements • Interlocuteur principal par usage • Demande de rectification • Préférences de communication
- **Module 3** — Droits et répartition entre titulaires • Pouvoirs et chaîne de représentation • Mutation et prorata convenu des loyers • Contrôle du changement de compte
- **Module 4** — Périmètre et validité du mandat • Honoraires progressifs et prix net vendeur • Partage, travaux et clôture • Exclusivité par droit et par bien
- **Module 5** — Recherche par projet et communes • Budget d’acquisition et financement • Réserves et validité bancaires • Adéquation d’une parcelle au projet • Acquéreurs, payeur et représentant
- **Module 6** — Candidature et disponibilité du logement • Pièces de candidature manquantes • Revenus irréguliers et reste mensuel • Garantie personnelle et plafond résiduel
- **Module 7** — Adresse, configuration et surfaces • Inventaire du mobilier • Compteur et mode d’alimentation • Assainissement et accès en saison des pluies • Contrôle de division d’une unité • Bilan de vacance hors travaux • Dépendance et autonomie du bail
- **Module 8** — Identification et provenance du terrain • Limites, servitude et succession des détenteurs • Superficie, emprises et estimation
- **Module 9** — Approbation, SIGFU et ADU • ACD, charges et mutation
- **Module 10** — Certificat rural et oppositions • Exploitation agricole et accord d’usage
- **Module 11** — Bornage et contrôle du contour
- **Module 12** — Convention et budget d’aménagement • Bilan des superficies du lotissement • Version du plan et réserves par tranche
- **Module 13** — Aperçu d’une série de lots et état du stock • Affectation, façade et prix du lot • Contrôle de division ou de regroupement
- **Module 14** — Tronçon et attachement de travaux • Réception technique et levée des réserves • Dépendances et retards de chantier • Situation de travaux et retenue • Ventilation des coûts communs par surface • Comparaison des devis à quantité identique • Contrôle de libération de la retenue
- **Module 15** — Origine et suivi d’une affaire • Prix par canal et retrait des annonces • Tournée et disponibilité du véhicule
- **Module 16** — Conditions des options par programme • Option ou réservation sur un ou plusieurs lots • Instruction d’une demande d’annulation
- **Module 17** — Offre écrite et consentement vendeur • Bordereau et accusé de réception du notaire • Condition suspensive de la promesse • Décompte du notaire et solde vendeur • Signature, mutation et clôture de vente • Procès-verbal de remise matérielle
- **Module 18** — Échéancier acquéreur et simulation de solde • Imputation d’un reçu sur plusieurs lots
- **Module 19** — Avance et dépôt à l’entrée • Justificatif des frais d’entrée • Terme, prorata et franchise • Signature et enregistrement administratif • Éligibilité et avenant au loyer • Autorisation de sous-location • État contradictoire et index • Congé reçu et vacance prévisionnelle • Dépôt, retenues et fractions à restituer
- **Module 20** — Relevé et consommation commune • Prorata des charges et provisions • Dépannage, accès et garantie • Mandat et règlement d’intervention • Sinistre commun et indemnisation • Période d’indisponibilité • Ventilation du gardiennage
- **Module 21** — Billetage et écart de clôture • Justificatif client et écart de montant • Suivi d’une remise de chèque • Recherche de virement sans référence
- **Module 22** — Équilibre d’une écriture simple • Honoraires acquis, encaissés et fiscalité • Compte mandant et plafond de reversement • Répartition en indivision
- **Module 23** — Ancienneté et part contestée du loyer • Pointage d’une promesse de paiement • Contrôle du courrier et preuve de remise • Audience, renvoi et recours • Incident de double vente
- **Module 24** — Pièces attendues et contrôle des références • Registre de prêt des originaux • Demande d’accès et contrôle avant remise • Finalité, conservation et visa de purge • Incident de confidentialité et mesures prises
- **Module 25** — Inventaire et contrôle de reprise des registres • Correspondance des anciens dossiers propriétaires • Rapprochement des soldes avant bascule • Ancienneté des anomalies de synchronisation • Stock commercialisable par lotissement • Durée entre délivrance de l’ACD et mutation • Taux de recouvrement mensuel à date • Prévisions locatives sur 90 jours
