# Déploiement et personnalisation

Chaque fusion sur la branche principale déclenche les compilations et le déploiement. Le délai inclut les tests, la signature et la mise à disposition des fichiers. Un brouillon local ou une branche de travail ne modifie pas la version des clients.

| Plateforme | Détection à partir de la version 3.0.12 | Activation |
| --- | --- | --- |
| Web et PWA | À l’ouverture, toutes les 60 secondes au premier plan et au retour du réseau ou de l’onglet | Le navigateur vérifie le cache avant bascule. La page peut redémarrer seule à l’accueil sans saisie en cours. En cas de message, terminer la saisie et synchroniser avant d’actualiser. |
| Android APK et Windows installé | Contrôle au démarrage connecté, à la reprise et toutes les 150 secondes au premier plan si le service automatique est actif | Le bouton de mise à jour lance le parcours de vérification. Terminer les opérations en cours avant de confirmer. Les autorisations du système restent nécessaires. |
| iPhone | PWA sur Safari. Pour le programme natif, la diffusion dépend d’Apple. | Pas de paquet iPhone distribuable sans signature et profil Apple. |

Les contrôles natifs partagent un cache de métadonnées de deux minutes et ralentissent si GitHub applique un quota. Ces cadences ne garantissent aucun délai maximal. Sur une installation antérieure, utiliser la notification de cette version ou télécharger le premier paquet signé compatible. Une mise à jour ne change ni le régime juridique d’un bail ni les autorisations de l’utilisateur.

## Apparence

Dans **Mes raccourcis**, ouvrir **Personnaliser**. Choisir Lagune, Forêt, Indigo ou Argile. Le réglage de densité rapproche les lignes des tableaux sur ordinateur avec souris. La réduction des animations s’applique également aux petits écrans. Fermer sans enregistrer annule l’aperçu. Les choix restent sur l’appareil et sont séparés par serveur, agence, espace et compte. Réinitialiser puis enregistrer efface aussi les épingles et l’historique des raccourcis.
