# Passage en production et recette du scanner

## État vérifié avant la version 3.0.12

Référence contrôlée sur GitHub en lecture seule : [v3.0.11](https://github.com/gdeyedianemarleine/logis-Pro-Africa/releases/tag/v3.0.11), révision `c201e08d8e96b8a04efc1c1a7f0db50293ef29b2`. Ces résultats ne valident aucune version ultérieure.

| Contrôle | Résultat |
| --- | --- |
| Intégrité | Les SHA-256 locaux du manifeste, de l’APK, de l’AAB, du ZIP Windows et du Setup correspondent aux empreintes des fichiers GitHub. |
| Android | `apksigner verify --print-certs` valide l’APK. Son certificat correspond à `scripts/build_android_signer.sha256`. Préserver cette identité pour les mises à niveau directes. |
| Windows | Les signatures et horodatages du lanceur et de l’installateur passent avec le certificat public de test explicitement approuvé pour la vérification, sans contrôle de révocation. Sujet et émetteur identiques, `LOGIS PRO AFRICA - TEST`. La vérification contre les racines publiques Linux échoue sur le certificat autosigné. Aucun certificat commercial constaté. |
| iOS | Le [travail macOS](https://github.com/gdeyedianemarleine/logis-Pro-Africa/actions/runs/50516127359) a produit uniquement `ios-simulator`. Le [contrôle de publication](https://github.com/gdeyedianemarleine/logis-Pro-Africa/actions/runs/50516127475) signalait les six noms Apple manquants lors de cette exécution. |
| Accès actuel | Les listes GitHub des noms de secrets, variables et agents auto-hébergés renvoient HTTP 403. Aucun des noms de signature attendus dans l’environnement local ni de PFX, P12 ou profil de distribution trouvé dans le projet. L’état actuel du coffre GitHub reste inconnu. |
| Matériel | Environnement Linux x86-64, aucun appareil listé par ADB, aucun périphérique USB, vidéo ou KVM visible. Aucun Windows interactif ni Xcode local. |

### Essai croisé des archives publiées

Les 2 788 fichiers utilisés depuis l’extraction Windows ont été comparés octet par octet au ZIP. Le serveur de cette distribution a fonctionné sous Node.js Linux avec une base en mémoire. Chromium a chargé directement le terminal web extrait de l’APK. Un pont de test a fourni le texte du QR et vérifié l’empreinte du certificat avant de transmettre les requêtes HTTPS sur une interface privée. Le terminal a pris deux vues avec la caméra synthétique, transmis deux JPEG, vidé son aperçu et reçu la confirmation du poste. Le poste a ensuite supprimé la session. Résultat réussi avec deux requêtes du terminal. Le pont simulé ne teste ni la lecture optique ni le code natif exécuté sur Android.

Pour répéter les contrôles dans les sources, installer les dépendances, rendre Playwright disponible, définir `CHROMIUM_PATH` puis lancer :

```sh
node --test scanner-network.test.mjs scanner-service.test.mjs
node scripts/test-scanner-camera.cjs
node scripts/test-qr-terminal-browser.cjs
node scripts/test-scanner-pairing-browser.cjs
```

## Recette sur deux appareils réels

1. Préparer un poste Windows de recette et un téléphone Android. Relever version, système et empreinte SHA-256 de chaque installation. Vérifier la signature Android avec `apksigner verify --print-certs fichier.apk`. Contrôler les périphériques avec `adb devices -l` uniquement sur le poste de test autorisé. Une ligne au statut `device` est nécessaire pour les essais ADB. Ne pas conserver les identifiants matériels.
2. Utiliser une agence de test et des documents fictifs. Connecter le poste et le téléphone au même Wi-Fi privé sans isolation des clients. Couper Internet et les données mobiles. Garder le pare-feu actif. Si la politique du poste le permet, limiter toute exception au processus du serveur local, au profil privé et au sous-réseau local. Ne publier aucun port sur Internet.
3. Ouvrir une session de scan depuis le poste. Choisir la bonne interface privée. Refuser puis accorder la permission caméra du téléphone. Lire le QR, prendre les deux faces, mettre l’application en arrière-plan puis la reprendre. Vérifier le cadrage et transmettre. Le poste doit recevoir une seule pièce et les deux images dans le bon ordre.
4. Rejouer avec le QR consommé, un QR annulé et un QR expiré. Le terminal doit refuser chaque transfert. Couper le Wi-Fi pendant un envoi, vérifier la réception avant de recommencer puis vérifier l’absence de doublon. Éviter les captures de QR, jetons ou données client dans le compte rendu.
5. Noter les résultats séparément pour la caméra, le pont natif, TLS local et le pare-feu. En cas d’échec, conserver uniquement les versions, l’étape et l’erreur expurgée. Répéter après mise à niveau en vérifiant la présence des anciens dossiers.

## Remplacer le signataire de test Windows

1. Faire valider par l’éditeur une identité de signature de code publiquement reconnue. Les scripts actuels nécessitent un PFX avec clé privée utilisable, EKU de signature de code et chaîne valide. Pour une clé protégée sur matériel ou en service de signature distant, intégrer le fournisseur dans les deux étapes de signature avant diffusion. Ne pas extraire une clé non exportable.
2. Pour la voie PFX uniquement, configurer dans GitHub Actions `WINDOWS_PFX_BASE64` et `WINDOWS_PFX_PASSWORD` via un administrateur habilité. Retirer la variable de test `WINDOWS_SELF_SIGNED_SHA256` lors de la bascule. Ne pas installer de racine de test sur les postes clients.
3. Contrôler le lanceur et le Setup sur un Windows vierge du certificat de test avec `Get-AuthenticodeSignature`. Exiger le statut `Valid`, un horodatage, le même certificat éditeur pour les deux et l’empreinte attendue vérifiée indépendamment. Exécuter `scripts/build_verify_windows.ps1` dans l’espace de construction avec la version correspondante.
4. Prévoir une migration contrôlée. Le programme existant vérifie le signataire inscrit dans `windows-signer.txt`. Il refusera une mise à jour automatique signée avec un autre certificat. Distribuer la première version commerciale par le canal administré de l’éditeur après sauvegarde vérifiée, tester les données existantes puis la mise à niveau suivante. Conserver les contrôles d’identité.

## Signer et tester iOS

1. Dans Apple Developer, utiliser l’identifiant `com.logisproafrica.app`, un certificat Apple Distribution avec sa clé privée et un profil App Store Connect valide pour la même équipe et le même certificat. Configurer `IOS_P12_BASE64`, `IOS_P12_PASSWORD`, `IOS_PROFILE_BASE64` dans les secrets Actions.
2. Anticiper l’automatisation sur chaque envoi à `main`. Le flux **Build iOS** peut signer puis envoyer à TestFlight lorsque les deux groupes sont configurés. Pour limiter la première validation à l’IPA, choisir l’exécution manuelle `ipa` sur `main` avec la version voulue. Ne pas activer les identifiants TestFlight avant autorisation de diffusion.
3. Contrôler le profil, le certificat et les versions avec `scripts/build_verify_ios.py`. Exiger le succès de `codesign --verify --deep --strict` et la présence de l’artefact `ios-app-store` avec sa somme SHA-256. Une archive simulateur ne permet pas l’installation sur iPhone.
4. Pour TestFlight autorisé, configurer `ASC_KEY_ID`, `ASC_ISSUER_ID` et `ASC_KEY_BASE64` avec une clé App Store Connect habilitée. Vérifier l’application et le numéro de build dans App Store Connect après traitement Apple. Effectuer la recette sur iPhone avant toute soumission publique.

Les prérequis Android gérés par Actions sont `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS` et `ANDROID_KEY_PASS`. Contrôler aussi la variable `LOGIS_API_BASE` et lancer `node scripts/build_verify_api.mjs` avec cette origine HTTPS. N’inscrire aucune valeur secrète dans le dépôt, les journaux, les documents ou une demande d’assistance.
