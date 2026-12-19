# Essais QR 3.0.17 · Du téléphone au dossier client

## Choisir le bon dossier

| Votre objectif | À ouvrir sur le PC | À ouvrir sur le téléphone |
| --- | --- | --- |
| Enregistrer dans la base Windows du poste, y compris sans Internet | Lanceur Windows, **Ce poste** puis **Connexion locale**. Le serveur principal utilise 127.0.0.1. | APK LOGIS PRO AFRICA sous Android, **Scanner le QR du PC**. Wi-Fi privé de l’agence requis. |
| Travailler dans l’agence du service en ligne | **Espace partagé**, puis **Ouvrir l’espace partagé**, ou [site de l’agence](https://gestlocatif.vercel.app/). Une application web installée depuis ce site utilise également le service en ligne. | Appareil photo du téléphone puis lien HTTPS proposé. Connexion Internet nécessaire aux deux appareils. |

Le choix **Espace partagé** ouvre une autre fenêtre. La session locale peut rester ouverte. Le raccourci Windows de l’espace partagé ouvre directement le site. Le lanceur reste disponible pour choisir **Ce poste**. Les deux environnements ont des comptes et des bases distincts. Le changement d’écran ne migre aucun dossier. Une capture envoyée au PC local ne devient pas automatiquement une pièce de l’espace partagé.

## Préparer la séance

1. Utiliser deux appareils de recette et des images entièrement fictives portant les mentions « RECTO » et « VERSO ». Relever les versions Windows, Android et LOGIS. Pour valider les changements décrits ici, utiliser les versions contenant les sources 3.0.17.
2. Vérifier le dossier ouvert sur le PC. Le responsable se connecte avec ses accès dans cet environnement et termine l’activation du poste si elle est demandée. Le téléphone en mode terminal ne nécessite ni compte ni code personnel.
3. Dans **Scanner & OCR**, faire contrôler **Configuration Scanner & OCR** par un responsable habilité. Vérifier le module, l’autorisation du terminal mobile, la durée de session et les droits du compte pour le dossier concerné. La session dure 15 minutes par défaut, réglables de 3 à 60 minutes.
4. Vérifier la politique de conservation de l’agence. Lorsque la conservation des images est désactivée, le scan mobile peut alimenter les champs d’identité mais aucune image n’est renvoyée pour la joindre à un dossier. Le poste le signale et ne propose plus de joindre un fichier vide. Respecter le réglage validé par l’agence.

## Essai A · Transfert direct Android vers Windows

1. Relier le PC et le téléphone au même sous-réseau IPv4 privé. Le PC peut utiliser un câble Ethernet. Le téléphone doit utiliser le Wi-Fi. Éviter les réseaux invités qui isolent les appareils. Vérifier les horloges. Pour tester sans Internet, conserver le réseau local actif et désactiver les données mobiles ainsi que la sortie Internet du réseau de recette.
2. Sur le PC, ouvrir la fiche du client fictif puis **Compléter l’identité → Afficher le QR du PC**. Le même bouton dans **Scanner & OCR** permet un essai sans modifier une fiche. Pour un essai indépendant, choisir **Scanner & OCR** puis **Terminal & Numérisation** et lancer le scanner de CNI. Ouvrir l’onglet **Smartphone Android / iOS**.
3. Repérer **Ce poste · Android en réseau local**. Le QR local est destiné à l’APK Android. Si plusieurs interfaces sont proposées, sélectionner le **Réseau du PC** correspondant à l’agence. Une carte physique est proposée avant les adaptateurs virtuels reconnus. Une sélection manuelle est reprise lors du renouvellement si la même interface est encore disponible.
4. Sur Android, toucher **Scanner le QR du PC** à l’accueil ou dans le menu. Autoriser la caméra à l’usage. Viser uniquement le QR affiché directement par le poste de confiance. Le lecteur générique du téléphone peut afficher du texte technique. Dans ce cas, le fermer et revenir dans l’APK.
5. Attendre **Téléphone connecté** et la disparition du QR local sur Windows. Vérifier le nom de l’agence et l’adresse locale du PC affichés sur le téléphone. En cas d’écart, fermer la fenêtre du poste et recommencer avec le bon dossier. Le nom affiché seul ne prouve pas l’identité du destinataire.
6. Photographier le **Recto** puis le **Verso** ou importer deux images ensemble. Vérifier l’ordre et utiliser **Inverser le recto et le verso** si nécessaire. Contrôler chaque face puis choisir **Lire et transmettre le recto et le verso** pour une CNI. Ne pas fermer la fenêtre du PC avant la réception.
7. Sur Windows, comparer les champs proposés à la pièce fictive, corriger les erreurs et vérifier le client avant de préremplir puis d’enregistrer. Dans **Scans & Pièces reçues**, vérifier une seule entrée et, si la conservation est autorisée, les deux images dans le bon ordre. La lecture automatique ne certifie pas l’identité.

## Essai B · Espace partagé

1. Rétablir Internet et ouvrir le compte en ligne de recette. Refaire le parcours sur un dossier fictif de cette agence. Le titre attendu est **Espace partagé · Scanner web**.
2. Avec l’appareil photo, lire le QR et ouvrir le lien du site. Vérifier le domaine de l’agence puis le destinataire affiché avant toute transmission. L’adresse de boucle locale du PC n’est pas un lien pour le téléphone.
3. Refaire l’envoi et la vérification des deux faces. Sur le web, l’ouverture du lien ne déclenche pas forcément la disparition immédiate du QR sur le PC. Vérifier la réception dans l’espace partagé et l’absence de changement dans la fiche Windows locale.

## Incidents à reproduire sans données réelles

| Situation | Résultat attendu ou action |
| --- | --- |
| Refus de la première connexion HTTPS | La lecture refusée ne marque pas le téléphone comme connecté. Le QR reste disponible sur le poste local. |
| Mauvaise interface ou Wi-Fi incompatible | Vérifier le réseau affiché, le sous-réseau et l’isolation des clients. Demander le contrôle du pare-feu sur le profil privé uniquement. Conserver les protections actives et ne publier aucun port sur Internet. |
| Certificat non reconnu | Vérifier les dates et heures, puis demander **Nouveau QR**. Suspendre si l’erreur persiste. Ne jamais installer le certificat temporaire sur le téléphone. |
| QR renouvelé, expiré ou fenêtre fermée | L’ancien QR ne doit plus permettre de transmettre. Renouveler sur le PC puis relire depuis l’APK. |
| Coupure pendant l’envoi | Consulter l’historique du poste avant toute répétition. Une confirmation perdue ne suffit pas à conclure à un échec. En cas de doublon, suspendre la séance. |
| Lecteur Android indisponible | Vérifier la version APK et les autorisations. La page web installée sur le téléphone ne fournit pas le pont natif Android du réseau local. |
| Plusieurs tentatives rapprochées refusées | Attendre une minute et vérifier la validité de la session avant de reprendre. |

Noter la version, le mode, l’étape, le résultat attendu et le résultat observé. Ne conserver aucun jeton, QR, secret ni original de pièce dans le procès-verbal. La conformité matérielle reste à vérifier sur place.

## Contrôles effectués sur les sources

- Les 15 tests Node des modules scanner ont réussi. Le test réseau a utilisé une interface IPv4 privée réelle de la machine Linux et TLS. Les essais couvrent notamment la première connexion refusée, l’unicité de l’envoi, les adresses réservées, l’ordre des interfaces et la mise à niveau SQLite.
- Cinq parcours Chromium ont réussi avec des profils séparés, des documents fictifs et des caméras ou ponts simulés. Un essai complémentaire a relié le terminal Chromium au serveur du poste par HTTPS privé avec vérification de l’empreinte du certificat, réception des deux vues et effacement de l’aperçu.
- ADB ne détectait aucun appareil. La caméra physique, le pont Capacitor exécuté sur téléphone, le pare-feu Windows et le réseau d’une agence restent à tester. Les essais web utilisent un serveur isolé et ne modifient aucune agence de production.

Pour répéter les contrôles, utiliser Node.js 24, les dépendances du projet, Playwright et Chromium. Adapter le chemin du navigateur.

```sh
node --test scanner-network.test.mjs scanner-service.test.mjs
export CHROMIUM_PATH=/usr/bin/chromium
node scripts/test-scanner-pairing-browser.cjs
node scripts/test-qr-terminal-browser.cjs
node scripts/test-scanner-camera.cjs
node scripts/test-scanner-duplex-browser.cjs
node scripts/test-scanner-browser.cjs
```
