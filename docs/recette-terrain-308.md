# Recette terrain 3.0.8 · EX461 à EX500

**Résultat de cette campagne** — Les sept fichiers Node sélectionnés ont exécuté 141 tests avec succès. Ce nombre inclut des critères hors de cette plage. Les neuf scénarios Chromium ci-dessous ont abouti. Une correction concerne la copie locale après arbitrage d’une visite.

Les essais ont utilisé Node 24.22.3 et Chromium 156.0.8078.79 sous Linux, avec des données de démonstration. Les serveurs applicatifs ont utilisé SQLite en mémoire. Playwright a coupé puis rétabli le réseau du navigateur. Le stockage IndexedDB, les caches du navigateur et le service worker ont réellement fonctionné. Le test PWA simule les versions déployées et l’invite d’installation. Les essais ne couvrent aucun serveur de production.

## Module 24 · Pièces, espaces clients et confidentialité

| Critères | Vérification effectuée | Limite du constat |
|---|---|---|
| EX461 à EX467 | Listes différenciées, ordre recto verso, détection des copies, versionnement, contrôle humain, visibilité du casier et retour attendu. Le scanner Chromium a reconnu six champs sur des images synthétiques hors connexion. | L’essai OCR ne mesure pas la précision sur des originaux dégradés. Les images conservées au serveur demandent une connexion pour une nouvelle consultation. |
| EX468 à EX474 | Contrôles d’accès par destinataire, masquage, révocation, séparation des anciens locataires, quarantaine des pièces et contenu du QR. Le navigateur a vérifié l’ouverture d’un lien sans session puis son refus après révocation. | Aucune vérification en direct d’un QR imprimé par téléphone. La vérification publique et la révocation nécessitent le serveur. |
| EX475 à EX480 | Repli du rappel en français, aperçu sans référence privée, contrôle d’identité, durée de conservation, interdiction de purger une pièce protégée, double visa et horodatage des incidents. | Aucun message transmis. La purge a porté sur des données d’essai. Les sauvegardes antérieures ont leur propre durée de conservation. |

## Module 25 · Reprise, synchronisation et tableaux de bord

| Critères | Vérification effectuée | Limite du constat |
|---|---|---|
| EX481 à EX486 | Inventaire des fichiers, références avec zéros initiaux, refus des propriétaires ambigus, calcul des lignes à reprendre et blocage pour un écart d’un franc. | EX485 vérifie le calcul des références restantes. L’arrêt forcé d’une migration réelle en cours d’écriture reste à essayer. |
| EX487 | Export et restauration par API avec relecture du scan et comparaison de son contenu. Une restauration visant une autre agence est refusée. | Aucun essai de reprise d’un site distant complet avec ses fichiers externes. |
| EX488 et EX489 | Sauvegarde hors ligne d’un constat avec photo, arrêt du navigateur, réouverture du profil, reprise de la saisie, synchronisation d’une visite et rejeu avec la même clé sans doublon. Un changement de compte simulé masque la file. | La réouverture du profil commence en ligne. Le rechargement hors ligne est contrôlé séparément dans une session toujours valide. La perte de réponse est simulée dans le test Node. |
| EX490 à EX492 | Deux contextes Chromium ont modifié la même visite. La file a signalé le conflit et son ancienneté. Après arbitrage, la version distante reste lisible après une nouvelle coupure et un rechargement. Une intention de vente reste locale au retour du réseau. | L’essai de conflit désactive le flux d’événements du premier poste pour isoler la résolution manuelle. Il ne simule aucune vente réelle. |
| EX493 à EX499 | Contrôle des gels et réservations, vitesse de vente, mutations ouvertes, taux sans dénominateur, prévision à 90 jours, périmètre des antennes et export CSV sans données nominatives. | Jeux de données de test. Rapprocher les résultats avec les écritures réelles avant bascule. |
| EX500 | Les 41 destinations historiques ont répondu aux clics à 390 et 1 440 pixels. Aide, profil et déconnexion ont fonctionné. Le registre a ouvert 180 formulaires sur 25 modules à 360 et 1 366 pixels sans débordement détecté. | Ces parcours ne couvrent pas chaque commande de chaque rôle, ni les applications natives Windows, Android et iOS. |

### Correction du choix distant

Le choix « Conserver la version distante » pouvait terminer la synchronisation sans remplacer la copie locale en l’absence du flux d’événements. Le client relit désormais l’état du serveur et compare la révision choisie. Si celle-ci a changé, le conflit reste ouvert. Sinon le client enregistre la copie dans IndexedDB avant de clôturer le conflit. Le test Node couvre le changement de révision pendant la décision. Le test Chromium vérifie la relecture hors connexion.

### Reproduire les essais depuis la racine

Utiliser Playwright avec Chromium installé. Adapter le chemin si nécessaire.

```sh
node --test individual-field.test.mjs document-packet.test.mjs cases-agency.test.mjs document-purge.test.mjs lot-qr.test.mjs cases-sales.test.mjs offline.test.mjs
export CHROMIUM_PATH=/usr/bin/chromium
node scripts/test-offline-field-browser.cjs
node scripts/test-offline-conflict-browser.cjs
node scripts/test-rent-browser.cjs
node scripts/test-pwa-browser.cjs
node scripts/test-scanner-browser.cjs
node scripts/test-sharing-browser.cjs
node scripts/test-register-browser.cjs
node scripts/test-dashboard-browser.cjs
node scripts/test-historical-menus.cjs
```

Le parcours loyers contrôle aussi le reçu partiel, la quittance, la création hors connexion d’un contact puis son envoi unique. Le parcours PWA vérifie le rejet d’une version incomplète et la conservation de la saisie. Avant un déploiement terrain, refaire les parcours sur les appareils cibles avec stockage limité, expiration de session et redémarrage complet du système.
