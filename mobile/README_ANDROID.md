# LOGIS PRO AFRICA V3.0 — Guide de Build Android (Capacitor)

Ce guide décrit l'installation des prérequis, la configuration de sécurité, la compilation Debug et la signature Release (APK et Android App Bundle `.aab`) de l'application Android **LOGIS PRO AFRICA** (`com.logisproafrica.app`).

---

## 1. Architecture & règles de sécurité

- **Bundle web embarqué** : Capacitor embarque les ressources statiques de `../public` (`webDir: "../public"`) et les sert localement sous le schéma sécurisé `https` (`server.androidScheme: "https"`).
- **HTTPS strict** : `android.allowMixedContent` est fixé à `false` et `server.cleartext` est fixé à `false`. Aucun trafic HTTP en clair n'est autorisé en production.
- **Zéro `localhost` en production** : le fichier `capacitor.config.json` ne doit **jamais** pointer vers `http://localhost` ou une IP locale pour un serveur distant de production.
- **Zéro secret serveur embarqué** : aucune clé API privée, aucun mot de passe de base de données, aucun secret JWT ou Paystack ne doit être placé dans `mobile/` ou `public/`. L'application mobile communique exclusivement avec l'API HTTPS de l'agence.
- **Aucun binaire factice** : les scripts `scripts/build_android.ps1` et `scripts/build_android.sh` vérifient la présence réelle du JDK et du SDK Android avant toute compilation.

---

## 2. Prérequis

| Outil | Version recommandée | Vérification |
| --- | --- | --- |
| **Node.js & npm** | Node.js >= 20 (Node 24 LTS utilisé par le projet) | `node -v` et `npm -v` |
| **JDK (Java Development Kit)** | **JDK 21** (Eclipse Temurin / OpenJDK 21) | `java -version` |
| **Android SDK** | API 35 (`platforms;android-35`, `build-tools;35.0.0`, `platform-tools`) | `sdkmanager --list` |
| **Gradle** | Wrapper Gradle 8.11.1 fourni avec le dépôt | `bash gradlew --version` |

### Variables d'environnement requises

**Windows (PowerShell) :**
```powershell
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-21"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:Path"
```

**Linux / macOS (Bash/Zsh) :**
```bash
export JAVA_HOME="/usr/lib/jvm/java-21-openjdk"
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
```

> **Note** : Acceptez les licences Android SDK avant la première compilation :
> ```bash
> sdkmanager --licenses
> ```

---

## 3. Initialisation du projet Capacitor Android

Depuis la racine du dépôt :

```bash
cd mobile
npm ci
# Le projet natif est déjà présent dans le dépôt.
npx cap sync android
```

Conservez le projet natif `mobile/android/`, qui contient le plugin de mise à jour. Relancez `npx cap sync android` après chaque mise à jour de `public/` ou des plugins Capacitor.

---

## 4. Permissions Android minimales

Dans `mobile/android/app/src/main/AndroidManifest.xml`, limitez strictement les permissions aux besoins réels de l'application :

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
<uses-permission android:name="android.permission.CAMERA" />

<uses-feature
    android:name="android.hardware.camera"
    android:required="false" />
```

- `INTERNET` : communication HTTPS avec le serveur de l'agence.
- `ACCESS_NETWORK_STATE` : détection du mode hors-ligne (`@capacitor/network`).
- `CAMERA` : scan de documents / pièces d'identité / photos d'états des lieux (`@capacitor/camera`). `required="false"` permet l'installation sur les tablettes sans caméra arrière.
- **Stockage** : `@capacitor/filesystem` et `@capacitor/preferences` utilisent le stockage interne privé de l'application (Scoped Storage Android 11+). N'ajoutez pas `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` sauf besoin spécifique documenté.

---

## 5. Configuration de l'URL HTTPS du serveur d'agence

L'application mobile ne doit pas contenir d'URL de serveur figée en `localhost`. Pour connecter l'application à l'instance de votre agence :

1. Déployez le serveur LOGIS PRO AFRICA derrière un certificat TLS valide (ex. `https://agence.logisproafrica.com`).
2. Définissez la variable `LOGIS_API_BASE` avant la compilation avec cette origine HTTPS, sans chemin ni identifiants. Les workflows utilisent `https://gestlocatif.vercel.app` par défaut. Vérifiez cette destination avant toute distribution.
3. Vérifiez que les en-têtes CORS du serveur autorisent l'origine Capacitor `https://localhost` (origine interne de la WebView Android lorsque `androidScheme` est `https`) sans exposer de secrets dans le client.

---

## 6. Build Debug APK

### Via les scripts automatisés (recommandé)

**Windows (PowerShell) :**
```powershell
.\scripts\build_android.ps1 -Mode debug
```

**Linux / macOS :**
```bash
bash scripts/build_android.sh debug
```

Le script vérifie le JDK et le SDK Android, synchronise les ressources Capacitor et lance Gradle. Il compare chaque ressource web, y compris les fichiers OCR et les données linguistiques, avec sa copie dans l’APK avant de livrer `dist/android/logis-pro-africa-debug.apk`.

### Via Gradle directement

```bash
cd mobile
npx cap sync android
node prepare-android.mjs
node ../scripts/mobile-config.mjs android
cd android
bash gradlew assembleDebug
```

Sortie Gradle : `mobile/android/app/build/outputs/apk/debug/app-debug.apk`.

---

## 7. Conservation de la clé de distribution

Pour mettre à jour les installations existantes, réutilisez le magasin de clés de la publication v3.0.0. Android refusera une signature différente. Conservez le magasin et ses sauvegardes chiffrées hors du dépôt.

## 8. Signature et compilation de distribution

La configuration de signature est déjà présente dans `mobile/android/app/build.gradle`. Pour une compilation locale, fournissez le chemin absolu `ANDROID_KEYSTORE_PATH` et les trois secrets `ANDROID_KEYSTORE_PASS`, `ANDROID_KEY_ALIAS` et `ANDROID_KEY_PASS` à l’aide de votre gestionnaire de secrets. Un fichier local `mobile/android/keystore.properties` existant est prioritaire. N'enregistrez aucune de ces valeurs dans Git.

Définissez `VERSION` au format `X.Y.Z` avec une valeur supérieure à la version précédente. Le script construit l’APK pour diffusion directe avec la permission d’installation et l’AAB séparément pour Google Play sans cette permission.

### Compiler l'APK Release et l'AAB Google Play

**Windows (PowerShell) :**
```powershell
# APK Release uniquement
.\scripts\build_android.ps1 -Mode release

# Android App Bundle (.aab) pour Google Play
.\scripts\build_android.ps1 -Mode bundle

# Debug APK + Release APK + Release AAB
.\scripts\build_android.ps1 -Mode all
```

**Linux / macOS :**
```bash
bash scripts/build_android.sh release
bash scripts/build_android.sh bundle
bash scripts/build_android.sh all
```

### Signature des releases automatiques GitHub

Dans **Settings > Secrets and variables > Actions** du dépôt GitHub, configurez ces secrets avec le même keystore de publication utilisé pour les versions déjà distribuées :

- `ANDROID_KEYSTORE_BASE64` : contenu du keystore encodé en Base64
- `ANDROID_KEYSTORE_PASS` : mot de passe du keystore
- `ANDROID_KEY_ALIAS` : alias de la clé de signature
- `ANDROID_KEY_PASS` : mot de passe de la clé

Les workflows de release refusent de publier si les secrets sont absents ou si l'APK/AAB n'est pas signé. Le `versionCode` Android est dérivé de la version SemVer. Les composantes mineure et patch doivent rester inférieures à 1000. Gardez le même keystore pour que les appareils puissent installer les mises à jour.

### Vérifier la signature avant publication

```bash
# Vérifier l'APK Release
apksigner verify --verbose dist/android/logis-pro-africa-release.apk

# Vérifier l'AAB Release
jarsigner -verify -verbose -certs dist/android/logis-pro-africa-release.aab
```

### Publication sur Google Play Console

1. Importez le fichier `dist/android/logis-pro-africa-release.aab` dans Google Play Console (piste Test interne puis Production).
2. Activez **Google Play App Signing** pour sécuriser la clé de distribution.
3. Renseignez la fiche de sécurité des données (permissions `INTERNET`, `ACCESS_NETWORK_STATE`, `CAMERA`).

---

## 9. Dépannage

- **Android SDK introuvable** : vérifiez `ANDROID_HOME` ou `ANDROID_SDK_ROOT`. Lancez `.\scripts\build_android.ps1 -CheckOnly` (ou `bash scripts/build_android.sh --check-only`) pour diagnostiquer l'environnement.
- **Erreur de version Java** : Capacitor 7 / Android Gradle Plugin requiert **JDK 21** avec Gradle 8.11.1. Vérifiez `java -version` et `JAVA_HOME`.
- **Licences SDK non acceptées** : exécutez `sdkmanager --licenses` puis relancez le build.
- **Sorties finales** : tous les artefacts réels générés par Gradle sont copiés dans `dist/android/`.
