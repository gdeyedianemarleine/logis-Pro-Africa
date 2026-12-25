# Limites Connues & Dettes Techniques (`KNOWN_ISSUES`)

> Inventaire honnête et factuel des limitations actuelles constatées dans le code source de **LOGIS PRO AFRICA V3.0 (ImmoVia)** avant mise en production commerciale à grande échelle.

---

## 1. Base de données & Scalabilité

### 1.1 Pas d'adaptateur PostgreSQL multi-nœuds
- **Constat** : Toute la persistance (`server.mjs`, `auth.mjs`, `platform-store.mjs`, `rgpd.mjs`, `conformite.mjs`) utilise directement `DatabaseSync` de `node:sqlite`.
- **Impact** : Parfait pour une agence en mode bureau ou un serveur VPS unique (jusqu'à plusieurs dizaines d'agences), mais **ne permet pas le déploiement horizontal multi-nœuds** (cluster haute disponibilité sans état partagé).
- **Évolution requise** : Introduire une couche d'abstraction de stockage (Repository/Adapter) pour supporter PostgreSQL en SaaS haute charge.

### 1.2 Contention et limite de taille du mode Serverless Vercel Blob (`api/index.mjs`)
- **Constat** : En mode Vercel, l'ensemble des fichiers SQLite est regroupé, compressé (gzip) et chiffré (AES-256-GCM) dans un **unique blob** `immovia/v1.bin` plafonné à **32 Mo** (`const max = 32 * 1024 * 1024`). Les écritures concurrentes sont arbitrées par verrouillage optimiste ETag (`409 Modification simultanée`).
- **Impact** : Ce mode est adapté à un pilote ou à de faibles volumes, mais inadapté à un SaaS multi-agences à fort trafic ou contenant de nombreuses photos d'états des lieux / scans. De plus, SSE (`/api/events`) est désactivé sur Vercel (repli en mode polling `X-ImmoVia-Sync: poll`).

---

## 2. Intégrations Paiements & Services Externes

### 2.1 Mobile Money en mode manuel / Paystack uniquement
- **Constat** : Seule la vérification serveur-à-serveur **Paystack** (`paystack.mjs`) et le webhook `charge.success` (`/api/webhook/paystack`) sont implémentés.
- **Impact** : Les paiements **Orange Money, MTN MoMo, Moov Money et Wave** sans passerelle Paystack restent en **saisie manuelle de référence** (sans initiation push USSD ni réconciliation API directe opérateur).

### 2.2 OCR Vision IA dépendant d'une clé externe (`GEMINI_API_KEY`)
- **Constat** : Dans `scanner-service.mjs`, le parseur MRZ ICAO 9303 et le parseur texte CNI fonctionnent 100 % hors-ligne/localement, mais l'extraction IA depuis une photo brute requiert une clé API Gemini (`process.env.GEMINI_API_KEY` ou clé saisie dans la configuration agence).
- **Impact** : Sans clé API configurée et sans saisie/lecture MRZ, le scan d'une image seule ne peut pas extraire automatiquement les champs d'identité par vision IA.

### 2.3 SMS et WhatsApp non automatiques
- **Constat** : les courriels partent par le serveur d’envoi que l’agence configure (`courier.mjs`, `smtp.mjs`). SMS et WhatsApp ouvrent seulement l’application du téléphone avec le texte préparé.
- **Impact** : un envoi automatique par SMS ou WhatsApp exige un contrat avec un opérateur. L’envoi de courriels n’a pas été essayé avec un serveur réel.

---

## 3. Architecture Frontend, Portails & Offline

### 3.1 Portails propriétaire et locataire
- **Constat** : chaque propriétaire ou locataire reçoit un lien personnel et un code (`rent-portal.mjs`). Il ne voit que ses propres biens ou baux.
- **Impact** : ce n’est pas un compte avec mot de passe choisi. Le lien expire et l’agence peut le retirer.

### 3.2 Hors ligne
- **Constat** : `public/sw.js` garde l’application après une première ouverture en ligne. Les copies de données et les saisies en attente sont chiffrées avec une clé propre à l’appareil, non extractible.
- **Impact** : ce chiffrement protège des fichiers copiés du disque, pas un appareil laissé ouvert avec la session active. Un navigateur sans stockage sécurisé garde les saisies non chiffrées, pour ne pas les perdre.

### 3.3 Cloisonnement par succursale
- **Constat** : la règle porte sur les registres fonciers et leurs pièces. Les clients, les lots et les programmes restent communs à toute l’agence.
- **Impact** : les clés d’accès des logiciels et la direction voient toutes les succursales. Un appareil garde ses copies hors ligne jusqu’à sa prochaine connexion.

### 3.4 Coffre, portails et restauration
- **Coffre de bout en bout** : phrase perdue, document perdu. Le nom donné, le type, la note et la date restent lisibles.
- **Journal d’activité** : une restauration dans une base neuve ne le remet pas. Il reste dans le fichier de sauvegarde.
- **Portails** : vidéos et fichiers de plus de 700 Ko demandent un stockage externe. Les noms courts sont dans la base des comptes, pas dans la sauvegarde d’une agence. Une position codée dans l’image d’une vidéo n’est pas retirée.

### 3.5 CSP autorisant `'unsafe-inline'`
- **Constat** : La politique CSP (`server.mjs` et `vercel.json`) inclut `script-src 'self' 'unsafe-inline'` et `style-src 'self' 'unsafe-inline'` en raison des gestionnaires d'événements inline (`onclick="..."`) présents dans le HTML généré par les vues Vanilla JS.
- **Impact** : Réduit la défense en profondeur contre une éventuelle faille XSS stockée (malgré l'échappement `esc()`).

---

## 4. Packaging & Distribution

### 4.1 Paquets Android, iOS et Windows
- **Constat** : les paquets sont construits par `.github/workflows/build-android.yml`, `build-ios.yml` et `build-windows.yml`. Windows et Android sont joints aux versions publiées. iOS se construit seulement à la demande.
- **Impact** : l’application iOS reste à valider sur un appareil réel.
