# Compilation et mises à jour

GitHub Actions lance les compilations Windows et Android à chaque push de branche. La compilation iOS se lance à la main, depuis l’onglet Actions, « Build iOS ». Les artefacts des branches sont réservés aux tests. Les applications mobiles embarquent la copie de `public/` produite par Capacitor. Elles accèdent aux données via le serveur de l’agence, à déployer séparément.

## Configuration dans GitHub

Les workflows GitHub et les compilations mobiles locales signées utilisent par défaut `https://gestlocatif.vercel.app`. Pour cibler un autre serveur, définir `LOGIS_API_BASE` dans **Settings → Secrets and variables → Actions** ou dans l’environnement local. Utiliser une origine HTTPS sans chemin, paramètres ou identifiants. Les tests locaux non signés ne contactent pas le serveur par défaut.

Renseigner les éléments suivants dans **Secrets**. Encoder les fichiers en base64 sur une seule ligne et conserver les originaux dans un coffre sécurisé. Protéger la branche `main`, les tags `v*` et les modifications des workflows.

| Destination | Secrets |
| --- | --- |
| APK et AAB | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASS` |
| Signature Authenticode Windows | `WINDOWS_PFX_BASE64`, `WINDOWS_PFX_PASSWORD` |
| IPA pour App Store Connect | `IOS_P12_BASE64`, `IOS_P12_PASSWORD`, `IOS_PROFILE_BASE64` |
| Envoi automatique à TestFlight | `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_BASE64` pour la clé privée .p8 |

## Distribution

- Sur `main`, **Automated Release** teste le projet puis construit les paquets des plateformes dont toutes les clés de signature sont présentes. Si une seule plateforme dispose de ses clés, elle peut être publiée seule. L’échec de la compilation ou des contrôles d’une plateforme sélectionnée interrompt la publication. Android requiert aussi une API de production opérationnelle. Chaque client recherche sa plateforme parmi les 500 publications les plus récentes et utilise les empreintes de la version retenue. La version dépasse celle de `package.json` et des tags stables existants. En cas de pushes rapprochés, seul le dernier commit de la branche doit être publié. Un tag stable `vX.Y.Z` permet de demander une version explicite.
- Pour mettre à jour une installation Android, conserver la même clé et un code de version croissant. L’APK direct demande la confirmation système. L’AAB est compilé séparément sans droit d’installation externe et doit être distribué par Google Play.
- Les artefacts Windows non signés ou auto-signés servent uniquement aux essais. Ne jamais installer un certificat de test dans le magasin de confiance. Le workflow vérifie les ressources livrées et le démarrage du lanceur avec une base temporaire. La publication exige un certificat Authenticode valide et horodaté pour le lanceur et l’installateur. Conserver le même signataire entre versions. Le contrôle UAC reste applicable.
- **Build iOS** compile le simulateur sur macOS. Un profil App Store pour `com.logisproafrica.app` et son certificat Apple Distribution permettent aussi de générer l’IPA sur `main`. Le workflow contrôle le profil Apple, l’identité de signature, les ressources OCR, la version et le contenu de l’IPA exportée. Il produit un fichier SHA-256. La clé App Store Connect active l’envoi à TestFlight. La diffusion aux utilisateurs dépend de la configuration Apple, de la validation et des réglages de mise à jour de leur appareil.

Avant diffusion, installer une version sur un appareil de test, saisir un paiement, installer la suivante, puis vérifier la conservation de la session, des données et du reçu. Les tests sur simulateur ne valident ni les signatures ni la mise à niveau d’un appareil physique.

## Données et sauvegardes

Pour un serveur persistant en production, configurer dans son environnement une clé `VAULT_KEY` de 64 caractères hexadécimaux et un jeton `BLOB_READ_WRITE_TOKEN` pour un stockage Vercel Blob privé dédié à cette installation. Ne jamais intégrer ces valeurs aux applications distribuées. Conserver la clé dans un coffre pour la restauration. Le serveur sauvegarde les données métier de chaque agence initialisée après le démarrage, puis quotidiennement en UTC. Il réessaie après cinq minutes en cas de panne. Un redémarrage relance la sauvegarde.

Sur Vercel, le serveur conserve l’état chiffré après les écritures et utilise la tâche planifiée de 02 h UTC définie dans `vercel.json`. Configurer aussi `CRON_SECRET` (au moins 32 caractères) et les paramètres de production de `ENVIRONMENT_SETUP.md`. Les postes Windows utilisant une base SQLite autonome ne fusionnent pas automatiquement leurs bases entre eux. Une copie de sauvegarde distante ne remplace pas un serveur partagé.

Avant la migration, synchroniser la file provisoire des anciens clients. Pour contrôler les parcours dans Chrome, exécuter les sept scripts `scripts/test-*-browser.cjs` avec Playwright installé et `CHROMIUM_PATH` pointant vers Chrome ou Chromium. Les tests utilisent une base de démonstration en mémoire. Le contrôle des mises à jour simule les interfaces natives et les réponses des boutiques.

## Contrôles avant publication

1. Déployer la branche de production via l’intégration Git Vercel de l’agence. Configurer le stockage Blob privé et les variables d’environnement de production sur Vercel. Les clés de chiffrement et le jeton Blob restent sur le serveur. Les workflows de compilation ne remplacent pas le déploiement Vercel.
2. Exécuter `node scripts/build_verify_api.mjs` avec `LOGIS_API_BASE` définie. La publication Android et l’envoi TestFlight exigent des réponses JSON valides sur `/api/health` et `/api/auth/me` en HTTPS, sans redirection, en production et en session anonyme. Ce contrôle vérifie la disponibilité, sans écriture de données ni preuve de la révision distante.
3. Utiliser le magasin de clés original qui a signé `logis-pro-africa-release-signed.apk` dans la publication `v3.0.0`. Pour contrôler le certificat public au format DER, exécuter `bash scripts/build_verify_android.sh certificate certificat.der` sous Linux. La même identité est contrôlée avant compilation, puis sur l’APK et l’AAB. Le script utilise l’empreinte publique SHA-256 du certificat, jamais la clé privée. Un nouveau magasin incompatible empêcherait la mise à jour des installations existantes.
4. Confirmer que les licences du SDK Android sont déjà acceptées sur les agents de compilation habilités. Aucune licence n’est acceptée automatiquement par ces workflows.
5. Pour Windows, installer la première version signée depuis une source vérifiée. Le programme d’installation de la publication `v3.0.0` ne contient pas de signature Authenticode. Le premier passage à la version signée peut donc demander une installation manuelle.

Si un paquet n’apparaît pas, examiner le résumé de **Automated Release** puis les étapes de validation des signatures. Une compilation CI réussie ne prouve pas la publication. Ne transmettre ni mot de passe, ni clé privée, ni fichier de signature dans une issue ou un journal.

L’ancien fichier `logis-pro-africa-release.aab` de la publication `v3.0.0` ne contient pas de signature JAR. Il est rejeté par le nouveau contrôle. Pour cette version historique, seul l’APK portant le suffixe `-signed.apk` a servi de référence pour la signature de mise à jour directe.

### Préparer une nouvelle signature Apple Distribution

Si une identité de distribution valide existe déjà, son titulaire peut l’exporter avec sa clé en P12 protégé. Pour une nouvelle identité, lancer sur le poste sécurisé du titulaire la commande `bash scripts/apple-csr.sh "$HOME/logis-apple-distribution"`. Le script crée un nouveau dossier privé hors du projet et chiffre la clé avec le mot de passe saisi au terminal.

1. Dans Apple Developer, demander **Apple Distribution** avec le fichier `distribution.certSigningRequest`. Seule Apple délivre le certificat.
2. Dans ce dossier privé, convertir le certificat reçu avec `openssl x509 -inform DER -in distribution.cer -out distribution.pem` puis créer le P12 avec `openssl pkcs12 -export -inkey distribution.key -in distribution.pem -out distribution.p12`. Conserver les mots de passe dans le coffre de l’éditeur.
3. Créer un profil App Store Connect pour l’identifiant `com.logisproafrica.app` associé à ce certificat. Configurer les secrets Apple du tableau ci-dessus dans le dépôt privé de compilation ou dans le dépôt de publication avec branches protégées. Aucun fichier de clé ne doit être ajouté au code.

Les certificats auto-signés de test ne permettent pas une publication Apple ou une mise à jour de production Windows approuvée. Sur Android, ne pas remplacer la clé historique pour les applications déjà installées.

## Activer la publication de ce dépôt

1. Dans [les installations GitHub](https://github.com/settings/installations), ouvrir **ChatGPT Codex Connector** et inclure uniquement les dépôts nécessaires, dont **gdeyedianemarleine/logis-Pro-Africa**. Enregistrer et vérifier l’accès en écriture du compte. Les changements de fichiers sous `.github/workflows` exigent **Contents** et **Workflows** en écriture. Pour créer une demande de fusion via le connecteur, autoriser également **Pull requests** en écriture. Si l’application ne propose pas de modifier ces droits, utiliser un compte habilité pour importer la branche et faire examiner les workflows.
2. Dans [Actions → General](https://github.com/gdeyedianemarleine/logis-Pro-Africa/settings/actions), autoriser GitHub Actions, les actions officielles utilisées et les runners Linux, Windows et macOS. Garder le jeton par défaut en lecture. Le seul job qui crée une publication demande `contents: write`. Vérifier que les règles du dépôt permettent à GitHub Actions de créer les tags de version. L’administration des secrets peut rester chez le propriétaire.
3. Dans [Secrets and variables → Actions](https://github.com/gdeyedianemarleine/logis-Pro-Africa/settings/secrets/actions), utiliser **New repository secret** pour chaque nom du tableau. Les valeurs binaires sont encodées en base64, les mots de passe restent du texte brut dans les champs secrets. Un encodage base64 n’est pas un chiffrement. Ne placer aucun fichier privé dans Git, les variables publiques ou la messagerie. Si un fichier dépasse la limite GitHub de 48 Ko après encodage, utiliser un coffre externe et adapter le workflow avant tout envoi.
4. Dans [Variables](https://github.com/gdeyedianemarleine/logis-Pro-Africa/settings/variables/actions), définir `LOGIS_API_BASE` uniquement pour remplacer l’origine de production par défaut. Maintenir `IOS_AUTO_SUBMIT` désactivée jusqu’à la préparation de la fiche Apple. Examiner les workflows et les résultats de la CI avant de fusionner la branche de livraison dans `main`.
5. Après fusion, [Automated Release](https://github.com/gdeyedianemarleine/logis-Pro-Africa/actions/workflows/auto-release.yml) récapitule les noms de secrets absents pour les quatre groupes. La présence ne garantit ni leur validité ni l’accès au service de signature. Contrôler les fichiers sur [Releases](https://github.com/gdeyedianemarleine/logis-Pro-Africa/releases) et l’état de [Build iOS](https://github.com/gdeyedianemarleine/logis-Pro-Africa/actions/workflows/build-ios.yml). Sauvegarder un secret ne relance pas les workflows. Pour une relance manuelle, sélectionner `main`, une version encore libre pour la publication Android et Windows et le même numéro pour iOS. La sélection `ipa` signe l’archive. La sélection `testflight` l’envoie aussi à Apple.

### Identités et canaux de distribution

- **Android** — la clé privée du certificat référencé dans `scripts/build_android_signer.sha256` doit être disponible. Pour l’APK direct, une clé de téléversement Google Play distincte ne suffit pas. Les workflows publient l’APK et l’AAB sur GitHub Releases. Ils ne déploient pas sur Google Play.
- **Windows** — le workflow actuel importe un certificat Authenticode de confiance pour la signature de code avec sa clé privée dans un PFX. Un certificat limité à un jeton matériel ou à un service de signature géré exige une intégration avec ce fournisseur. Ne pas extraire une clé protégée. La chaîne de confiance et l’horodatage doivent être vérifiables.
- **iOS** — disposer d’un programme Apple Developer actif, d’une fiche App Store Connect pour `com.logisproafrica.app` et d’une clé API d’équipe disposant du rôle **App Manager** pour la soumission. La clé privée .p8 va dans `ASC_KEY_BASE64`, son identifiant et l’identifiant de l’émetteur dans les deux autres secrets ASC. Le profil de distribution doit correspondre au P12. GitHub conserve l’IPA comme artefact de compilation. La distribution aux utilisateurs passe par Apple.

### Soumission automatique après TestFlight

Pour activer la soumission publique, préparer dans [App Store Connect](https://appstoreconnect.apple.com/apps) la version iOS exacte X.Y.Z avec ses métadonnées, captures, renseignements de revue, confidentialité et déclarations réglementaires. Choisir la diffusion automatique après approbation. Ne pas sélectionner un autre build ni engager une revue en parallèle. Activer la variable de dépôt `IOS_AUTO_SUBMIT=true` avant le push sur `main`.

Après l’envoi, le workflow attend jusqu’à 30 minutes le traitement de ce build précis. Il vérifie la conformité export renseignée, la version, le choix de diffusion et la révision de `main` avant de demander la revue. En cas de déclaration manquante, d’échec ou de délai dépassé, consulter App Store Connect avant toute relance. Une soumission partiellement créée peut rester en brouillon. La décision et le calendrier de validation appartiennent à Apple. Les relances manuelles TestFlight ne demandent aucune publication publique.
