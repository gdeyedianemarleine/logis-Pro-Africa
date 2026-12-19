# Logis Pro Africa — Recette de la phase 67

Base de travail 308a345. Les travaux sont locaux. Le classeur de suivi distingue les contrôles techniques de l’acceptation métier. La direction d’agence organise les essais sur une copie de test avec deux agences, des comptes de droits différents et des pièces fictives. Le responsable proposé consigne le résultat observé, la date, la version et la preuve avant validation.

## Parcours à vérifier en premier

1. Dans les contrôles internes, préparer un rapprochement de deux contacts avec justificatif. Faire viser par un second responsable. Retrouver les deux numéros dans la recherche de dossiers, vérifier les reçus originaux puis faire viser une dissociation avant d’archiver le rapprochement.
2. Sur une fiche contact, ouvrir **Partage privé**. Contrôler chaque ligne avant de communiquer le lien. Communiquer le code à huit chiffres par un canal distinct. Tester une fenêtre privée, un mauvais code et la révocation. La copie est figée. Une révocation empêche les prochaines lectures et ne retire pas les données déjà consultées. Un serveur HTTPS accessible au destinataire est nécessaire. Le rappel est un aperçu à copier.
3. Encaisser un loyer de test, récupérer le reçu, vérifier sa référence par QR. La vérification ne certifie ni le montant imprimé ni l’identité. Un lien localhost ne fonctionne que sur le poste d’origine.
4. Numériser les deux faces dans le scanner puis renseigner le numéro du scan dans **Document signé · pages et versions**. Vérifier l’ordre, le visa et la nouvelle version. Prévoir une conservation distincte des originaux du scanner. Les sauvegardes intégrales contiennent des informations sensibles dont les casiers. En restreindre l’accès et privilégier un export chiffré.
5. Dans les lots, consulter le stock à date et vérifier la clôture de la veille après une vente. L’historique débute au déploiement, ou à la restauration si la sauvegarde est antérieure à cette fonction. Les liens temporaires sont révoqués lors du remplacement des données.
6. Sur le lotissement, ouvrir **Plan et bornage**. Comparer un contour simple et une seconde campagne dans le même ordre de sommets. Les travaux restent dans le navigateur sur l’appareil. L’effacement du stockage local peut les supprimer. Le plan indicatif nécessite une vérification par un géomètre-expert.
7. Tester un constat et une visite après coupure réseau, rechargement et reconnexion. Contrôler l’absence de doublons. Vérifier que toute intention de vente reste locale jusqu’à reprise manuelle en ligne.
8. Vérifier les guichets et importer deux fois le même relevé fictif. Mobile Money demeure désactivé. Aucun versement réel ni validation de retour opérateur n’est requis.

## Reproduction des tests

Utiliser Node.js 24, Playwright et Chromium. Lancer `npm test` puis les scripts navigateur avec `CHROMIUM_PATH` pointant vers Chromium. Les scénarios principaux sont dans `scripts/test-sharing-browser.cjs`, `scripts/test-historical-menus.cjs` et `scripts/test-offline-field-browser.cjs`. Les résultats navigateur ne remplacent pas la recette sur appareils Android, iOS et postes Windows.
