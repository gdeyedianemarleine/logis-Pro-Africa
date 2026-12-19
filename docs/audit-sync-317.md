# Audit de reprise et de restauration 3.0.17

## Risques corrigés

- Une demande de restauration par clé pouvait sélectionner la première sauvegarde du même jour. La lecture privée utilise maintenant la clé exacte. Une clé disparue échoue. Une date seule avec plusieurs versions est refusée. Le catalogue et la rétention parcourent toutes les pages avant de décider.
- Un retrait local pouvait effacer un paiement pendant son envoi et faire perdre la clé de reprise. La suppression vérifie désormais le compte, les droits, le statut et la version affichée dans la transaction IndexedDB. Les opérations en attente et les conflits restent protégés. Une relance pendant un envoi conserve sa révision.
- Le retrait du droit scanner masquait les pièces sur le serveur mais la file locale pouvait encore les exposer. Les contacts avec recto ou verso et les biens avec pièces jointes restent conservés et exclus de la consultation, de la transmission et du nettoyage jusqu’au retour des droits.
- Le formulaire refuse le remplacement de la base si la file visible du compte contient un envoi en attente ou en erreur. Changer de fichier invalide une simulation en cours.

## Vérifications locales

- `node --test sync-backup-317.test.mjs offline.test.mjs backup.test.mjs` couvre notamment une réponse différée, une restriction puis un rétablissement des droits, deux archives du même jour sur deux pages, une disparition après simulation et le changement de fichier. SQLite en mémoire et stockage Blob simulé.
- `node scripts/test-offline-devices-browser.cjs` vérifie sous Chromium la reprise entre deux postes, la saisie en cours, la concurrence entre onglets et une réponse de modification perdue.

## Limites

Le contrôle avant remplacement ne couvre ni les autres appareils, ni les autres comptes, ni une nouvelle saisie concurrente après le contrôle. Avant une restauration, suspendre les saisies et vérifier les files de chaque poste. Une restauration ancienne peut rétablir des identifiants et des clés de reprise obsolètes. Les droits hors ligne ne reflètent une révocation distante qu’une fois la session actualisée. Les filtres locaux ne chiffrent pas IndexedDB. Aucun essai sur Blob réel ou sur les données de production.
