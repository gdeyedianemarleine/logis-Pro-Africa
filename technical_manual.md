# Manuel Technique ImmoVia

**Version du code audité :** `0.5.0` (`immovia-ci`)  
**Runtime :** Node.js `>=24` (ES Modules natifs, zéro dépendance applicative hors `@vercel/blob` `2.9.0`)  
**Base de données :** `node:sqlite` (`DatabaseSync`) en mode `WAL` + `synchronous = FULL`

Ce manuel décrit l’architecture réelle du code source présent dans `out/dpl_EHRK1orPb7vgbESVnax2hv3EYfHB/source/` ainsi que les écarts identifiés par rapport aux spécifications cibles et documents de checklist.

---

## 1. Architecture globale

### 1.1 Principes techniques
- **Backend monolithique léger en ESM pur** (`server.mjs`, `auth.mjs`, `finance.mjs`, `conformite.mjs`, `paystack.mjs`, `platform-store.mjs`, `tarifs.mjs`, `seed.mjs`).
- **Frontend Vanilla JS / CSS / SVG** sans bundler ni framework ni CDN externe (`public/`), servi directement en statique par Vercel (`outputDirectory: "public"`) ou par `serveFile()` dans `server.mjs`.
- **Deux modes d’exécution :**
  1. **Mode serveur Node autonome (`node server.mjs`) :** Serveur HTTP persistant sur `HOST:PORT` (défaut `127.0.0.1:5173`), temps réel via **Server-Sent Events (`GET /api/events`)** avec heartbeat toutes les 5 secondes.
  2. **Mode Vercel Serverless (`api/index.mjs`) :** Reçoit toutes les routes `/api/*` via rewrite Vercel (`vercel.json`), télécharge et déchiffre l’archive `immovia/v1.bin` depuis **Vercel Blob** privé dans un répertoire temporaire (`os.tmpdir()/immovia-*`), exécute la requête en mode `cloud=true`, puis — pour les requêtes non-GET réussies ou `/api/auth/*` — rechiffre et téléverse l’archive avec verrouillage optimiste `ETag` (`ifMatch`), avant de supprimer le répertoire temporaire (`rm(..., {recursive: true, force: true})`). Le header `X-ImmoVia-Sync: poll` bascule automatiquement le client en **polling toutes les 60 secondes** (et `/api/events` renvoie `404`).

---

## 2. Structure des fichiers & séparation multi-agences

### 2.1 Arborescence source réelle

```text
source/
├── api/
│   └── index.mjs              # Point d'entrée Serverless Vercel + chiffrement Blob AES-256-GCM/gzip
├── public/
│   ├── index.html             # Coquille SPA (charge 17 CSS + 18 JS dans l'ordre)
│   ├── manifest.webmanifest   # Manifest PWA
│   ├── sw.js                  # Service Worker (fallback offline 503 uniquement sur / et /index.html)
│   ├── install.js / .css      # Guide installation PWA + modale bloquante #connectionLost
│   ├── app.js / .css          # Routeur hash, navigation, paramètres, relevés propriétaires, SSE/polling
│   ├── login.js / .css        # Écran de connexion, démo, profil, activation/désactivation MFA
│   ├── admin.js / .css        # Interface Super Admin (agences, utilisateurs, journal sécurité)
│   ├── platform.js / .css     # Vue d'ensemble SaaS & gestion des abonnements
│   ├── dashboard.js / .css    # KPIs, graphique SVG 3/6/12 mois, donut, panneau Priorités
│   ├── gestion.js / .css      # CRUD générique + export CSV (contacts, biens, baux, mandats, lotissements, lots)
│   ├── contracts.js / .css    # Modèles imprimables (bail d'habitation, mandat de gestion)
│   ├── loyers.js / .css       # Suivi des loyers, encaissements, quittances & reçus partiels
│   ├── finance.js / .css      # Rapprochements bancaires/Mobile Money & reversements propriétaires
│   ├── field.js / .css        # Helpers dossiers de bail, printSheet(), alertes terrain
│   ├── visits.js / .css       # Calendrier mensuel, détection de conflits, bon de visite
│   ├── inspections.js / .css  # États des lieux entrée/sortie + compression photo JPEG < 120 Ko
│   ├── quotes.js / .css       # Devis de réparation post-sortie & simulation de retenue
│   ├── deposits.js / .css     # Dépôts de garantie, décomptes de sortie & règlements finaux
│   ├── conformite.js / .css   # Registre de conformité CI & points de contrôle
│   ├── audit.js / .css        # Journal d'activité de l'agence + export CSV
│   ├── tarifs.js / .css       # Barèmes par défaut de l'agence
│   ├── icons.js               # Dictionnaire d'icônes SVG inline
│   └── (*.woff, *.svg, *.png, *.webp, *-license.txt)
├── auth.mjs                   # Authentification, sessions, MFA TOTP, RBAC, routes /api/auth et /api/admin
├── conformite.mjs             # Logique et stockage versionné du registre de conformité
├── finance.mjs                # Schéma et validation des rapprochements et reversements
├── paystack.mjs               # Vérification serveur Paystack GET /transaction/verify/:ref
├── platform-store.mjs         # Clés de liaison multi-agences, abonnements et vue d'ensemble plateforme
├── seed.mjs                   # Jeu de données de démonstration (agence 1 uniquement si hors prod)
├── server.mjs                 # Store SQLite, schémas, validations métier, routeur API & serveur HTTP
├── tarifs.mjs                 # Validation des barèmes d'agence
├── package.json               # Node >=24, dépendance @vercel/blob 2.9.0
└── vercel.json                # Région cdg1, maxDuration 30s, rewrites /api/*, headers sécurité
```

### 2.2 Séparation multi-agences & liaison cryptographique

En production (`DB_PATH = 'agency.sqlite'`, ou `'data.sqlite'` en dev) :
- **`agency.sqlite.auth.sqlite`** : Base centrale d’authentification, sessions, facteurs MFA, agences, abonnements et événements de sécurité.
- **`agency.sqlite`** : Base métier de l’**agence principale (`agencyId = 1`)**.
- **`agency.sqlite.agency-{id}.sqlite`** : Base métier isolée pour chaque agence supplémentaire (`id >= 2`).

**Mécanisme de liaison (`agency_keys` ↔ `agency_binding`) :**
- Lorsqu’une agence est créée dans `auth.sqlite`, `platform-store.mjs` lui attribue un `uuid` unique dans `agency_keys(agencyId, uuid, initialized)` (`initialized = 0`, `-1` pour migration legacy, `1` une fois initialisée).
- À la création du store d’une agence (`server.mjs:48-58`), la table `agency_binding(agencyId, uuid)` est inscrite dans le fichier SQLite de l’agence et vérifiée à chaque ouverture (`saved.agencyId === binding.agencyId && saved.uuid === binding.uuid`), empêchant toute permutation ou restauration croisée entre agences.
- `PRAGMA application_id` distingue strictement les bases de développement (`1`) et de production (`2`) dans `auth.sqlite` et chaque base d’agence.

---

## 3. Modèle de données & schémas SQLite

### 3.1 Base d’authentification (`*.auth.sqlite`)

| Table | Colonnes principales | Rôle |
| :--- | :--- | :--- |
| **`agencies`** | `id` (PK), `name`, `active` (0/1) | Registre des agences de la plateforme |
| **`used_codes`** | `hash` (PK) | Empreintes SHA-256 de tous les codes d’accès émis (interdit la réutilisation) |
| **`users`** | `id` (PK), `agencyId` (FK), `login` (UNIQUE), `name`, `role`, `active`, `salt`, `hash`, `code` (UNIQUE FK `used_codes`), `version` | Comptes utilisateurs. Index unique partiel `sole_admin` sur `role='superadmin'` |
| **`sessions`** | `token` (PK, SHA-256 du cookie), `userId` (FK), `expires` (epoch ms) | Sessions actives (durée 8h). Index `sessions_user(userId)` |
| **`limits`** | `bucket` (PK), `attempts`, `until` | Limitation de débit (login par identifiant, par IP, MFA par utilisateur) |
| **`events`** | `seq` (PK), `date` (ISO), `actor`, `action`, `target` | Journal de sécurité plateforme. Index `events_activity(action, date)` |
| **`factors`** | `userId` (PK FK), `cipher` (BLOB AES-256-GCM), `lastStep` (INTEGER), `recovery` (SHA-256) | Secrets TOTP chiffrés et anti-replay |
| **`pending_factors`** | `userId` (PK FK), `cipher` (BLOB), `actor` (FK `sessions`), `expires` | Enrôlement MFA en attente de confirmation (TTL 10 min) |
| **`demo_key`** | `id` (PK), `secret` (BLOB 32 octets) | Clé MFA auto-générée uniquement hors production |
| **`agency_keys`** | `agencyId` (PK FK), `uuid` (UNIQUE), `initialized` | Clé de liaison fichier SQLite ↔ agence |
| **`subscriptions`** | `agencyId` (PK FK), `plan`, `amount`, `status`, `renewal`, `revision` | État commercial courant par agence |
| **`subscription_history`** | `agencyId`, `revision`, `actor`, `at`, `details` (JSON) | Historique immuable des modifications d’abonnements |

### 3.2 Base métier par agence (`agency.sqlite` / `agency.sqlite.agency-{id}.sqlite`)

| Table | Colonnes principales | Rôle |
| :--- | :--- | :--- |
| **`agency_binding`** | `agencyId` (PK), `uuid` (UNIQUE) | Preuve d’appartenance de la base à l’agence |
| **`counters`** | `kind` (PK), `n` (INTEGER) | Séquenceurs d’identifiants auto-incrémentés par `kind` |
| **`records`** | `kind`, `id`, `data` (JSON validé via `CHECK(json_valid(data))`) | Stockage documentaire JSON de toutes les entités métier (`PK(kind, id)`) |
| **`receipts`** | `seq` (PK AUTOINCREMENT), `token` (UNIQUE), `payload`, `paymentId` (UNIQUE) | Numérotation séquentielle `RL-AAAA-XXXXXX` et table d’idempotence (`Idempotency-Key`) |
| **`audit`** | `seq` (PK), `at`, `action`, `kind`, `id`, `actor` | Piste d’audit de toutes les écritures métier (`create`/`update`/`delete`) |
| **`conformite`** | `id`, `revision`, `data` (JSON), `actor`, `at` (`PK(id, revision)`) | Registre versionné des obligations légales et réglementaires |

**Entités stockées dans `records` (`kind`) et leurs champs (`server.mjs` + `finance.mjs`) :**
- `agency` : `name phone address email agent license? tarifs?` (enregistrement unique `id = 1`, modification uniquement)
- `contacts` : `name role phone email? address? identity?` (`role` ∈ `Locataire | Propriétaire | Prospect`)
- `properties` : `name type address city rooms area? rent ownerId`
- `mandates` : `propertyId start end commission notes?`
- `leases` : `propertyId tenantId start end rent deposit advance dueDay notes?` *(hors `Commerce`, `deposit ≤ 2*rent` et `advance ≤ 2*rent`)*
- `developments` : `name city reference? area ownerId`
- `lots` : `developmentId number area price status clientId? reference?`
- `payments` : `leaseId month amount date method reference? agent` *(immuable après création, génère `receipt` et `snapshot`)*
- `visits` : `propertyId clientId leaseId? date time duration type status agent notes?`
- `inspections` : `leaseId type date agent notes? water? electricity? keys status items` *(items avec photos JPEG base64 ≤ 120 Ko)*
- `quotes` : `leaseId date agent status notes? items`
- `deposits` : `leaseId date amount method reference agent`
- `settlements` : `leaseId date amount reference notes? agent` *(immuable)*
- `returns` : `leaseId date method reference agent` *(immuable)*
- `reconciliations` : `paymentId date reference amount` *(immuable, réservé manager/superadmin)*
- `payouts` : `paymentId date reference amount method` *(immuable, réservé manager/superadmin)*

---

## 4. Référence des endpoints API réellement implémentés

Toutes les routes préfixées par `/api/` retournent `application/json; charset=utf-8` (sauf `/api/events`) avec `Cache-Control: no-store`. Les requêtes non-GET imposent `Content-Type: application/json` et un payload ≤ 128 Ko (6 Mo pour `/api/inspections`).

### 4.1 Authentification & MFA (`/api/auth/*`)

| Méthode & Route | Accès | Description |
| :--- | :--- | :--- |
| `GET /api/auth/me` | Public | Retourne `{user, demo}` (`user: null` si non authentifié) |
| `POST /api/auth/login` | Public | Corps `{login, code, password, otp?}`. Pose le cookie de session et retourne `{user}` |
| `POST /api/auth/logout` | Session | Supprime la session en base et efface le cookie |
| `GET /api/auth/mfa/status` | Authentifié | Retourne `{enabled, available}` |
| `POST /api/auth/mfa/start` | Authentifié | Vérifie `password`, crée un secret TOTP en attente (10 min), retourne `{secret}` (Base32) |
| `POST /api/auth/mfa/enable` | Authentifié | Vérifie `otp`, active la MFA, révoque les autres sessions, retourne `{enabled: true, recovery}` |
| `POST /api/auth/mfa/disable` | Authentifié | Vérifie `password` + `otp`, supprime le facteur MFA |

### 4.2 Administration SaaS (`/api/admin/*`) — `superadmin` uniquement

| Méthode & Route | Description |
| :--- | :--- |
| `GET /api/admin/overview` | Liste complète des utilisateurs, agences et 200 derniers événements de sécurité |
| `GET /api/admin/dashboard` | Agrégats plateforme (sessions, échecs 24h, agences + abonnements courants, 6 derniers événements) |
| `POST /api/admin/agencies` | Crée une agence (`{name}`) et enregistre sa clé de liaison dans `agency_keys` |
| `PUT /api/admin/agencies/:id` | Active/suspend l’agence (`{active}`, interdit sur `id = 1`) |
| `POST /api/admin/users` | Crée un utilisateur (`{agencyId, login, name, role, password}`) et retourne `{user, code}` |
| `PUT /api/admin/users/:id` | Met à jour `{name?, role?, active?, password?, rotateCode?, revoke?}` et révoque ses sessions |
| `GET /api/admin/subscriptions/:id` | Historique des révisions d’abonnement d’une agence |
| `PUT /api/admin/subscriptions/:id` | Met à jour l’abonnement (`{plan, amount, status, renewal, revision}`) |

### 4.3 Données d’agence, finance, conformité & audit

| Méthode & Route | Accès | Description |
| :--- | :--- | :--- |
| `GET /api/state` | Authentifié | Retourne toutes les collections de l’agence. `?photos=0` supprime les chaînes base64 (`hasPhoto: true`). `reconciliations`, `payouts` et `conformite` sont filtrés selon le rôle |
| `GET /api/events` | Authentifié | Flux SSE en mode serveur local uniquement (`404` sur Vercel) |
| `GET /api/audit` | `manager` / `superadmin` | Retourne `{rows}` (1 000 dernières entrées de la table `audit`) |
| `GET /api/conformite` | `manager` / `superadmin` | Liste des dernières révisions de chaque obligation |
| `GET /api/conformite/:id` | `manager` / `superadmin` | Retourne `{row, history}` |
| `POST /api/conformite` | `manager` / `superadmin` | Crée une obligation |
| `PUT /api/conformite/:id` | `manager` / `superadmin` | Crée une nouvelle révision (contrôle optimiste `revision`) |
| `GET /api/:kind` / `/:id` | Authentifié* | Lecture d’une collection ou d’un enregistrement (*`reconciliations` et `payouts` réservés `manager`/`superadmin`) |
| `POST /api/payments/months` | Droit d’encaissement | `{leaseId, date, method, reference, amount, allocations:[{month, applied}]}` avec `Idempotency-Key`. 1 à 60 mois du bail, un reçu par mois, solde partiel admis sur le dernier uniquement (`409` si un solde a changé) |
| `POST /api/rentals` | Droit sur les baux (et sur chaque fiche créée) | `{owner?, property, tenant, lease, payment?}` avec `Idempotency-Key`. `{id}` désigne une fiche existante. Transaction unique, corps ≤ 4 Mo |
| `POST /api/:kind` | `agent` / `manager` / `superadmin`* | Création (`Idempotency-Key` supporté sur `payments` ; `Paystack`, `reconciliations`, `payouts` réservés `manager`/`superadmin`) |
| `PUT \| PATCH /api/:kind/:id` | `agent` / `manager` / `superadmin`* | Mise à jour (`405` sur `payments`, `reconciliations`, `payouts` ; `agency` réservé `manager`/`superadmin`) |
| `DELETE /api/:kind/:id` | `manager` / `superadmin` | Suppression avec vérification d’intégrité référentielle (`405` sur `agency`, `payments`, `reconciliations`, `payouts`) |

### 4.4 Registres fonciers (`/api/land-rows`)

- `GET` renvoie les lignes que le rôle peut lire. `POST` reçoit `{ops:[…]}`, 1 000 opérations au plus : `add` (`sheet`, `cells`), `set` (`id`, `cells`, `was`), `del` (`id`).
- Le lot est atomique et exige `Idempotency-Key`. `was` porte l’ancienne valeur de chaque cellule : une différence répond 409 sans rien écrire.
- `public/land-schema.js` décrit registres, colonnes, droits et calculs. Le navigateur et `land-sheets.mjs` partagent ce fichier. Une colonne ajoutée là apparaît dans la grille, le formulaire, l’import et l’export.
- Les registres marqués `final` (règlements) refusent modification et suppression.
- Les lignes sont stockées dans `records` sous `landRows` et suivent sauvegarde, restauration et audit. Le service `rental` reçoit 403.
- Après modification de `scripts/couverture-500.txt`, lancez `node scripts/couverture-500.mjs`.

### 4.5 Accès externes du service foncier (`land-open.mjs`)

| Route | Accès | Rôle |
| :### 4.6 Sources ouvertes et protocoles

| Route | Module | Rôle |
| :--- | :--- | :--- |
| `GET /api/land-earth` | `land-earth.mjs` | Images Sentinel-2 et relief Copernicus, lus par plages HTTP |
| `GET /api/land-around` | `land-around.mjs` | Bâtiments et voies d’Overture Maps autour d’un point |
| `/api/v1/ogc` | `land-ogc.mjs` | OGC API Features pour QGIS et GDAL (`GET`, `POST`, `PUT`) |
| `/api/land-files` | `land-files.mjs`, `object-store.mjs` | Fichiers chiffrés AES-256-GCM dans un stockage S3 |
| `GET /api/metrics` | `metrics.mjs` | Mesures Prometheus, protégées par `METRICS_TOKEN` |

- Hôtes à joindre depuis le serveur : `sentinel-cogs.s3.us-west-2.amazonaws.com`, `copernicus-dem-30m.s3.amazonaws.com`, `overturemaps-us-west-2.s3.amazonaws.com`. Aucune adresse libre n’est acceptée et les redirections sont refusées.
- Overture Maps retire ses anciennes versions. Relancez alors `node scripts/referentiels-ci.mjs --only=index`, sinon les bâtiments et les voies ne répondent plus. Les autres données sont dans `public/ref-ci/`.
- Preuves de date : `land-ots.mjs` et `land-anchors.mjs` écrivent le format `.ots`. L’état « Ancré » exige un en-tête de bloc vérifié.
- `jobs.mjs` : file de travaux avec bail de 2 minutes et 8 essais. Sur Vercel, elle avance seulement pendant une requête d’écriture.
- Post-traitement : RTKLIB 2.4.3 b34 en WebAssembly (`public/rtklib/`), reconstruit par `scripts/build-rtklib.sh`.
- Messagerie : `courier.mjs` et `smtp.mjs`, TLS vérifié obligatoire. Sur Vercel, `/api/cron/messages` prépare vers 8 h et `/api/cron/messages/envoi` envoie vers 10 h UTC, avec `CRON_SECRET`.
- Notifications : `push.mjs` (RFC 8291 et VAPID). Assistant : `assistant.mjs`, vers un serveur compatible Ollama choisi par la direction.
- Sorties réseau : `outbound.mjs` refuse les adresses privées absentes de `LOGIS_PRIVATE_HOSTS` et ne suit aucune redirection.
- Sur un poste sans `VAULT_KEY`, la clé des secrets est dans `<base>.cle`. Sauvegardez-la à part.
- Paiement en ligne : `pay-online.mjs` et `land-pay.mjs`. Le montant est calculé par le serveur, puis la transaction est revérifiée chez Paystack. Confirmez le montant affiché avec une clé `sk_test_` avant tout encaissement.
- `land-guard.mjs` : double visa contrôlé dans `store.landBatch`, donc aussi pour l’API et QGIS. `audit-chain.mjs` : chaîne d’empreintes posée par un déclencheur SQLite.
- `tsa.mjs` et `land-stamps.mjs` : RFC 3161, contrôle complet du jeton, sans contrôle de révocation. `doc-signer.mjs` : ECDSA P-256 par agence.
- `land-trade.mjs` et `/api/trade` : options, attribution, enquêtes, terrains publiés et fusion. Tables `trade_*`, reprises dans la sauvegarde et l’effacement RGPD. `/api/avis` est public, avec un lien à usage unique. `public/land-figures.js` calcule tous les chiffres.
- `land-watch.mjs` : surveillance satellite programmée par `jobs.mjs`, sur un serveur permanent seulement. Sur Vercel, elle se lance à la main.
- `plan-numbers.mjs` : numéros de plan émis dans la transaction de validation. Une restauration ne fait jamais reculer le compteur.
- Copies distantes : `backup-copies.mjs`, chaque heure sur un serveur permanent, chaque jour sur Vercel. Sans `BACKUP_S3_*`, le stockage des pièces sert aussi aux copies. Conservez `VAULT_KEY` hors du serveur.
- Reprise : `node scripts/restaurer-copie.mjs agence <numéro> <fichier.json>` ou `node scripts/restaurer-copie.mjs comptes <fichier.sqlite>`.
- Supervision : exemples dans `supervision/`. Essai de charge : `node scripts/charge.mjs 8 8 2000`, jamais sur la production.

--- | :--- | :--- |
| `POST /api/portal` | jeton du lien + code à 8 chiffres | `action` : `voir`, `demander`, `deposer`, `fichier` |
| `GET /api/verify-document/<code>` | public | État d’un document vérifiable, sans client ni montant |
| `GET, POST /api/v1/<registre>` | `Authorization: Bearer lpa_…` | Lecture (`limit`, `after`, `since`, `format=csv`) et écriture avec `Idempotency-Key` |
| `GET /api/v1/openapi.json` | clé | Description OpenAPI 3.1 |
| `GET, POST /api/open` | session | Gestion des accès, QR, clés, notifications et appareils |

- Une clé agit au plus comme un agent `foncier`. Seules les empreintes des jetons, codes et clés sont conservées.
- Avis sortant : `POST` HTTPS avec `X-Logis-Date` et `X-Logis-Signature: sha256=HMAC(secret, date + "." + corps)`. Les adresses privées sont refusées et l’adresse IP vérifiée est celle utilisée. Nouvel essai après 1, 5, 25, 125 et 625 minutes.
- **Sur Vercel**, chaque instance a sa propre mémoire : les quotas et la limite d’essais ne sont pas partagés, les dates de dernier usage lues par `GET` ne sont pas conservées, et les avis en attente partent lors d’une écriture suivante. Pour une passerelle à quota global, utilisez un serveur permanent.
- `POST /api/v1/graphql` : lecture seule, 4 niveaux et 20 000 valeurs au plus. `POST /api/v1/oauth/token` : jeton OAuth 2.0 *client credentials* de 15 minutes.
- Appareils : `X-Logis-Device` identifie un navigateur, pas un matériel. Effacer les données du site crée un nouvel identifiant ; activez la liste autorisée pour bloquer les inconnus. Un appareil jamais reconnecté garde ses copies.
- Une sauvegarde contient les documents vérifiables. Les accès partenaires et leurs fichiers n’y figurent pas et sont fermés après une restauration.

---

## 5. Mécanismes de sécurité

### 5.1 Hachage des mots de passe & codes d’accès
- **Mots de passe (`auth.mjs:40-44`) :** Dérivation `crypto.scrypt` avec paramètres `N = 32768`, `r = 8`, `p = 3`, `maxmem = 64 MiB`, longueur de clé 32 octets, sel aléatoire 16 octets (`base64url`). Longueur exigée : 12 à 256 caractères. Limitation de concurrence (`running < 4`) pour prévenir le déni de service CPU.
- **Codes d’accès (`auth.mjs:36-39`) :** Empreinte `SHA-256` comparée via `timingSafeEqual`. Même en cas d’identifiant inconnu, `signIn()` exécute une dérivation `scrypt` factice contre le sel de l’utilisateur 1 pour éviter les attaques temporelles (timing attacks).

### 5.2 Cookies de session
- **Important :** Contrairement à certaines architectures HMAC stateless, ImmoVia utilise un **jeton opaque aléatoire** (`randomBytes(32).toString('base64url')`), dont seul le **hash SHA-256** est stocké dans `sessions.token` (ce n’est pas un cookie signé HMAC).
- Attributs : nom `__Host-immovia` en production (`immovia` en dev), `Path=/`, `HttpOnly`, `SameSite=Strict`, `Max-Age=28800` (8 heures), et `Secure` en production.
- **Protection anti-dérive de session côté SPA :** Le client envoie `X-User-Id` ; le serveur rejette avec `401` toute requête dont l’utilisateur courant diffère, et revalide la session après toute opération asynchrone (`scrypt` ou appel Paystack).

### 5.3 MFA TOTP (RFC 6238) & chiffrement `MFA_KEY`
- Secret aléatoire de 20 octets (160 bits, encodé en 32 caractères Base32).
- Chiffrement **AES-256-GCM** avec clé `MFA_KEY` (32 octets hex), IV aléatoire 12 octets, tag d’authentification 16 octets et **AAD (`Additional Authenticated Data`) = `String(userId)`** liant le secret chiffré à l’identifiant utilisateur.
- Validation TOTP : `HMAC-SHA1`, pas de 30 secondes, 6 chiffres, fenêtre de tolérance ±1 pas (`[-1, 0, +1]`), avec rejet strict de tout pas `<= lastStep` (anti-replay).
- Code de secours à usage unique (24 octets base64url, stocké en SHA-256), révoquant le facteur MFA et les sessions à l’usage.

### 5.4 Chiffrement Vercel Blob (`VAULT_KEY`)
- `api/index.mjs` sérialise l’ensemble des fichiers `.sqlite` autorisés en JSON (base64), compresse via `gzipSync`, puis chiffre en **AES-256-GCM** avec `VAULT_KEY` (IV 12 octets + ciphertext + tag 16 octets), dans la limite de 32 Mo décompressés.

### 5.5 CSRF, Rate Limiting, CSP & Paystack
- **CSRF :** Pour toute requête non-GET, `server.mjs:477-481` vérifie que `Origin` (si présent) n’est pas `'null'` et correspond au `Host` (ou `Sec-Fetch-Site === 'same-origin'`), rejette explicitement `Sec-Fetch-Site` égal à `'cross-site'` ou `'same-site'`, et impose `Content-Type: application/json`.
- **Rate Limiting :** Table `limits` (fenêtre glissante 60 s) : 50 tentatives/min par IP, 8 tentatives/min par identifiant (`login:...`), 8 tentatives/min par utilisateur pour la MFA.
- **CSP & En-têtes (`vercel.json`) :** `default-src 'self'`, `script-src 'self' 'unsafe-inline'`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob:`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Permissions-Policy: geolocation=(), microphone=()`. *(Attention : en mode `node server.mjs` local, `Content-Security-Policy` et `Permissions-Policy` ne sont pas injectés par Node).*
- **Paystack (`paystack.mjs`) :** Appel serveur `GET https://api.paystack.co/transaction/verify/:reference` (timeout 8 s, sans redirection) vérifiant `status === 'success'`, `domain` (`live` en prod / `test` en dev), `reference`, `currency === 'XOF'`, `amount === montant_FCFA * 100`, `paid_at` et parsing sécurisé des IDs 64 bits.

---

## 6. Déploiement Vercel & variables d’environnement

### 6.1 Variables requises en production (`NODE_ENV=production`)

| Variable | Obligatoire | Format / Contraintes | Usage |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | Oui | `production` | Active le mode production (`PRAGMA application_id = 2`, `__Host-immovia`, `Secure`, désactive le seed démo) |
| `ADMIN_LOGIN` | Oui (1er boot) | 3–100 car. `[a-zA-Z0-9_.@+-]` | Identifiant du Super Admin initial |
| `ADMIN_PASSWORD` | Oui (1er boot) | 12–256 car. ≠ `ImmoVia!2026` et ≠ `ADMIN_CODE` | Mot de passe du Super Admin initial |
| `ADMIN_CODE` | Oui (1er boot) | 8–256 car. ≠ `IMMO-DEMO-2026` et ≠ `ADMIN_PASSWORD` | Code d’accès du Super Admin initial |
| `MFA_KEY` | Oui | 64 caractères hexadécimaux (32 octets) | Clé AES-256-GCM pour les secrets TOTP |
| `VAULT_KEY` | Oui (Vercel) | 64 caractères hexadécimaux (32 octets) | Clé AES-256-GCM de l’archive `immovia/v1.bin` sur Vercel Blob |
| `BLOB_READ_WRITE_TOKEN` | Oui (Vercel) | Token Vercel Blob privé | Accès lecture/écriture au store Blob |
| `PAYSTACK_SECRET_KEY` | Optionnel | `sk_live_...` (prod) / `sk_test_...` (dev) | Clé Paystack par défaut (agence 1) |
| `PAYSTACK_SECRET_KEY_{id}` | Optionnel | `sk_live_...` / `sk_test_...` | Clé Paystack spécifique à l’agence `{id}` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_FROM_NAME`, `SMTP_REPLY_TO`, `SMTP_CA_FILE` | Optionnel | Port 465, 587, 2525 ou 25 | Serveur de courriel, sinon réglé à l’écran |
| `PUBLIC_URL` | Optionnel | Adresse HTTPS du site | Liens de désinscription |
| `LOGIS_PRIVATE_HOSTS` | Optionnel | Ex. `localhost:11434` | Adresses privées autorisées pour le modèle ou le courriel |
| `METRICS_TOKEN` | Optionnel | 32 caractères au moins | Ouvre `/api/metrics` à Prometheus |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Optionnel | Avec `VAULT_KEY` | Fichiers volumineux. Sans `VAULT_KEY`, les fichiers déjà déposés sont illisibles |
| `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_REGION`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | Optionnel | Avec `VAULT_KEY` | Second stockage pour les copies de sauvegarde |
| `DB_PATH`, `HOST`, `PORT` | Local uniquement | Défauts : `agency.sqlite` / `data.sqlite`, `127.0.0.1`, `5173` | Configuration du serveur Node autonome |

### 6.2 Configuration `vercel.json`
- Région : `cdg1` (Paris, latence optimisée vers l’Afrique de l’Ouest).
- Timeout fonction serverless `api/index.mjs` : `30` secondes.
- Rewrite : `/api/:path*` → `/api/index?route=:path*`.

---

## 7. Procédure de récupération Super Admin & Tests automatisés

### 7.1 Récupération hors-ligne du Super Admin (`recoverAdmin`)

La fonction `recoverAdmin(path, production, identifier, input, password)` exportée par `auth.mjs` (lignes 409–433) **n’est exposée sur aucune route HTTP**. Elle s’exécute localement sur le fichier `.auth.sqlite` (en veillant à arrêter le serveur ou, sur Vercel, à télécharger/ré-encapsuler `immovia/v1.bin`) :

```js
// Exemple d'exécution ponctuelle en local (adapter le chemin et les secrets)
import { recoverAdmin } from './auth.mjs'
await recoverAdmin(
  './agency.sqlite.auth.sqlite',
  true, // true = production (application_id 2), false = dev (1)
  'admin@mon-agence.ci',
  'NOUVEAU-CODE-ADMIN-2026',
  'NouveauMotDePasseTresRobuste123!'
)
```

Ce que fait `recoverAdmin` dans une transaction atomique (`BEGIN IMMEDIATE`) :
1. Vérifie que le `PRAGMA application_id` correspond au mode et que l’utilisateur `superadmin` existe.
2. Vérifie que le nouveau code n’a jamais été utilisé (`used_codes`) et diffère du mot de passe.
3. Met à jour `salt`, `hash`, `code` et incrémente `version`.
4. **Supprime le facteur MFA (`factors`)**, **ferme toutes les sessions**, **réinitialise le compteur de blocage (`limits`)** et inscrit l’événement dans `events`.

### 7.2 Tests automatisés (`npm test`)

- `package.json` déclare `"test": "node --test *.test.mjs"` et `"desktop": "node desktop.mjs"`.
- **État actuel :** **Aucun fichier `*.test.mjs` ni `desktop.mjs` n’est présent dans le répertoire `source/`**. L’exécution de `npm test` échoue donc faute de fichiers de test.

---

## 8. Écarts d’audit & fonctionnalités documentées mais absentes (`v0.5.0`)

Les éléments suivants, parfois mentionnés dans la feuille de route ou dans les checklists (`PRODUCTION_CHECKLIST.md`, `ENVIRONMENT_SETUP.md`, `SECURITY_REVIEW.md`), **ne sont pas implémentés** dans le code source actuel :

1. **Endpoints API absents :**
   - `/api/health` (non implémenté, renvoie `404`).
   - `/api/finance` (les routes réelles sont `/api/reconciliations` et `/api/payouts`).
   - `/api/accounting`, `/api/backup/*`, `/api/rgpd/*` (non implémentés).
   - Aucune route `/api/auth/register` d’auto-inscription (contrairement aux mentions dans `ENVIRONMENT_SETUP.md` et `PRODUCTION_CHECKLIST.md`).
2. **Tables absentes :** `rgpd_policy`, tables comptables SYSCOHADA, tables de dépenses/charges.
3. **Écarts de documentation existante :**
   - `SECURITY_REVIEW.md` évoque un jeton de session `HMAC-SHA256` et un arrondi « en centimes de FCFA » : dans le code réel, le cookie est un jeton aléatoire stocké en `SHA-256`, et les montants sont strictement des **entiers de FCFA** (sauf la conversion `amount * 100` exigée par l’API Paystack).
   - `PRODUCTION_CHECKLIST.md` référence `politique_confidentialite.html`, `cgu.html` et `backup_plan.md`, qui n’existent pas dans le dépôt.
   - `package.json` référence `desktop.mjs` et `*.test.mjs`, tous absents.

## Preuves de terrain, direction et page publique
- `public/land-studio.js` contient les calculs sans écran (visée, répartition, tournée, zones, offre) ; `land-proof.js` et `land-board.js` les affichent.
- Les photos, vidéos et sons ne sont jamais envoyés au serveur. Le registre `preuves` garde la légende, la position et l’empreinte SHA-256. Les voix des enquêtes restent dans la base locale `logis_langues`, supprimée par l’effacement à distance.
- L’actualisation automatique attend la fin d’un enregistrement ou d’une saisie dans ces écrans.
- `POST /api/public-page` ne publie que le cabinet, les tarifs actifs, les délais d’au moins cinq dossiers et les questions publiées. Le lien contient un jeton révocable.
- La réponse à un devis exige l’empreinte de ses montants : un devis modifié entre-temps doit être relu.
- Les adresses IP autorisées sont dans la table `network_rules`. Derrière un proxy, l’adresse vient de la même fonction que la limite de connexions.
- L’alerte de téléchargement massif compte les exports signalés par l’application (15 en 10 minutes). Elle ne remplace pas les droits d’accès.
