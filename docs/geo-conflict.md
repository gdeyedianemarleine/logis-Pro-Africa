# GEO057 · Reprendre et arbitrer les relevés terrain

## Préparer la mission

Sur un appareil de confiance, se connecter avec un compte foncier habilité, un Responsable ou un Super Admin de la même agence. Ouvrir **Lots de terrain → Registre cadastral**, choisir le lot puis **Carte & GPS**. Attendre le message de préparation du stockage local. Le profil foncier peut traiter les tracés avec le droit d’écriture sur les lots. Les restrictions de lecture seule empêchent les modifications. Le visa commercial reste réservé à un responsable distinct des préparateurs.

## Saisir sans connexion

1. Avant de partir, actualiser le registre en ligne. Le cache géographique conserve les derniers contours actifs, leurs accès, les indications de provenance et les références minimales des lots et programmes. Les décisions, pièces, prix et identités des clients restent exclus de cette copie.
2. Saisir ou tracer les sommets, puis préciser le portail, le fournisseur et les droits d’usage. Attendre **Saisie conservée sur cet appareil** avant de quitter l’écran. Une saisie inachevée ne part jamais au serveur. À la réouverture du lot, une saisie locale unique reprend automatiquement en l’absence d’envoi en attente. Si plusieurs saisies existent, reprendre celle qui convient.
3. En cas de perte du réseau, rouvrir le registre dans la session encore valide. Seule la carte en cache est disponible. Vérifier la date de dernière lecture. Une absence de données locales impose une actualisation en ligne.
4. Choisir **Vérifier le tracé**, puis **Enregistrer une version**. Une version non confirmée reste dans la file locale. Un seul envoi en attente est proposé par lot sur cet appareil. **Transmettre le brouillon** relance cet envoi. **Abandonner le brouillon** retire la copie en attente après confirmation et ne revient pas sur une écriture déjà reçue.
5. Au retour du réseau, la reprise vérifie l’identité, l’agence, les droits et la disponibilité du lot. La tentative automatique se répète au retour de l’onglet et toutes les 30 secondes au premier plan dans une session valide. La révision initiale et l’identifiant unique de l’opération sont conservés, y compris si le serveur a reçu le relevé sans pouvoir livrer son accusé. **Actualiser** permet de consulter le nouvel état.

## Traiter deux versions concurrentes

Si la révision du registre a changé, le serveur conserve le tracé reçu comme proposition. Le lot reste bloqué tant que le conflit n’est pas résolu. Ouvrir **Carte & GPS → Tracé à arbitrer**. Les deux contours sont superposés à la même échelle, le vert continu pour la version serveur et l’orange pointillé pour la proposition. Déplier les deux fiches pour lire les sommets, accès, dates et sources. Comparer les surfaces, les périmètres et le déplacement des centroïdes. Deux surfaces égales peuvent correspondre à des terrains déplacés.

En ligne, choisir explicitement la version à conserver et renseigner un motif d’au moins huit caractères avec la référence du contrôle. Sans contour antérieur, on peut écarter la proposition sans créer de contour. Après **Enregistrer l’arbitrage**, les deux versions restent consultables dans **Arbitrage enregistré**. Le dossier doit ensuite suivre les autres contrôles et le visa commercial.

## Limites et essais

Les mesures utilisent une projection locale approximative WGS84. Un professionnel habilité contrôle le plan métrique et les limites. Aucun bornage légal, envoi à une administration ou engagement commercial ne résulte de la comparaison.

Le stockage terrain utilise IndexedDB et le chiffrement AES-GCM du navigateur, avec une clé locale non exportable par serveur, agence, compte et jeu de droits. La clé demeure sur cet appareil. Ce mécanisme ne remplace pas la protection du poste ni une sauvegarde distante. Effacer les données du navigateur ou perdre le poste avant confirmation peut faire perdre les relevés. Une connexion initiale, un contexte sécurisé compatible et une session encore valide sont nécessaires. La révocation distante d’un droit ne peut être connue qu’au retour du réseau. La reprise automatique exige l’application ouverte. Les fonds importés et zones de recherche restent temporaires.

Pour répéter les essais locaux avec Node, Playwright et Chromium, utiliser les commandes suivantes.

```sh
CHROMIUM_PATH=/usr/bin/chromium node --test geo-conflict.test.mjs geo-map.test.mjs
CHROMIUM_PATH=/usr/bin/chromium node scripts/test-geo560-browser.cjs
```

Le parcours Chromium utilise le serveur local et une base en mémoire. Il perd un accusé après une écriture réelle, rejoue la même opération, coupe le réseau, reprend la saisie, vérifie le stockage chiffré et l’isolation, modifie le lot sur un autre poste puis reconnecte le premier. Un technicien foncier de test active son poste et arbitre à 320 px. Les deux tracés restent visibles après décision. L’essai ne couvre pas un relevé GPS physique ni une mise en production.
