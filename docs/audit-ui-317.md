# Revue des écrans de l’agence · 3.0.17

Sur la base de démonstration en mémoire, la session Super Admin a ouvert l’espace agence dans Chromium aux formats 360 × 850 et 1 440 × 850. Les 34 rubriques du menu ont fourni du contenu aux deux tailles. Aucun débordement horizontal de la page ou de la zone principale n’a été observé.

| Périmètre | Rubriques |
| --- | --- |
| Accueil | Tableau de bord, LOGIS AI |
| Gestion | Patrimoine et carte, biens, clients, CRM, baux, mandats, propriétaires, portails |
| Terrain | Maintenance, recouvrement, visites, états des lieux, devis, cautions |
| Finances | Paiements, suivi des loyers, caisse, relevés, rapports, rapprochements, comptabilité |
| Foncier et contrôles | Contrôles métier, lotissements, lots, scanner |
| Administration | Entreprise, mises à jour, synchronisation, activité, sauvegardes, conformité, paramètres |

## Corrections vérifiées

- Sur téléphone, certains onglets restaient hors champ en comptabilité, dans le scanner et les rapports. Ils se répartissent désormais sur plusieurs lignes.
- Le relevé propriétaire présente chaque règlement avec ses six libellés et le lien vers le reçu. Le format tableau reste disponible sur ordinateur et à l’impression.
- Dans le menu, **Trouver un module** ouvre une recherche locale limitée à l’espace et aux autorisations du compte. Le raccourci `/` fonctionne hors des champs de saisie. Essayez « quittance » ou « depenses ». Les flèches parcourent les propositions et Entrée ouvre la sélection.

## Reproduction et limites

Exécuter `CHROMIUM_PATH=/usr/bin/chromium node scripts/test-ui-audit-browser.cjs`. Pour conserver les captures, ajouter `AUDIT_CAPTURES` avec le chemin d’un dossier existant. Les tests complémentaires sont `node --test navigation.test.mjs` et `CHROMIUM_PATH=/usr/bin/chromium node scripts/test-navigation-browser.cjs`.

Ce contrôle porte sur le premier affichage des rubriques, les dimensions et le lanceur. Il ne vérifie ni chaque sous-onglet ou formulaire ni les données réelles des agences. Le format mobile a été simulé dans Chromium. Les applications installées et les claviers virtuels restent à tester sur appareil.
