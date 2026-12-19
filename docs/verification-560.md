# LOGIS PRO AFRICA — Vérification des 560 critères

Version de référence Git `997f6ae1b1c70174ae6b70d0c03419c0bfc3a5f4` · 19 décembre 2026. Essais locaux sur données de démonstration isolées, sous Linux, avec Node 24.24.0, Playwright 1.62.1 et Chromium 158.0.8127.0.

## Périmètre contrôlé

| Contrôle | Résultat |
|---|---|
| [Matrice](couverture-560.csv) | 500 identifiants EX et 60 GEO distincts, sans lacune dans les 31 modules |
| [Reprises](recette-69.csv) | 69 lignes cohérentes avec la matrice sur tous leurs champs |
| Références | 65 fichiers de test cités, tous présents et inclus dans les suites lancées |
| Suite Node initiale | 1 022 tests, 1 021 réussites, aucun échec, un saut conditionnel |
| Suite Node après correction de l’audit des lectures cloud | 1 023 tests, 1 022 réussites, aucun échec, même saut conditionnel. Stockage simulé dans cloud-read-audit.test.mjs |
| Suite navigateur | 56 scripts terminés avec code 0 |
| Navigation | 41 destinations du parcours EX500 à 390 et 1 440 pixels. Aucun débordement relevé par le contrôle des pages inspectées |

Le test HTTPS du scanner portant sur un refus avant connexion a été ignoré faute d’interface IPv4 privée. Le refus d’appairage sans interface a été contrôlé. Avant exploitation du scanner, rejouer `node --test scanner-network.test.mjs` sur un poste relié au réseau privé de test et vérifier le transfert avec le terminal.

## Portée et réserves

La matrice décrit les critères de recette vérifiables par le logiciel. Plusieurs critères partagent des scénarios. La présence d’une référence et le succès de sa suite ne prouvent ni la conformité juridique, ni une validation métier de chaque écran en conditions réelles. Les réserves par identifiant restent dans la matrice.

Les contrôles mobiles de cette suite utilisent un navigateur, des positions simulées, des profils distincts et des périphériques synthétiques. Les essais de l’APK sur Android et de l’installateur sur Windows sont distincts de ce rapport. Les traitements financiers utilisent des données de test. Aucune interrogation du cadastre officiel, aucun paiement réel et aucune intervention en production n’ont été réalisés par ces suites. La charge multi-instance et la restauration des données réelles de l’agence ne sont pas mesurées.

## Rejouer

Depuis la racine, utiliser une copie de test avec les dépendances de développement. Installer Playwright séparément si nécessaire et définir `CHROMIUM_PATH` vers un exécutable Chromium utilisable par la session de test.

```sh
set -eu
npm ci
node scripts/check-coverage-560.mjs
npm test
for script in scripts/*.cjs
do
  node "$script"
done
```

Le premier contrôle valide les identifiants, les références de fichiers, les champs documentés et la cohérence des deux CSV. Les commandes suivantes exécutent les suites. La vérification rapportée ci-dessus a limité la concurrence à trois scripts Chromium.

## Scripts navigateur rejoués

| Fichier | Code de sortie |
|---|---:|
| [geo-map-browser.cjs](../scripts/geo-map-browser.cjs) | 0 |
| [test-agency-analysis-browser.cjs](../scripts/test-agency-analysis-browser.cjs) | 0 |
| [test-agency-xlsx-browser.cjs](../scripts/test-agency-xlsx-browser.cjs) | 0 |
| [test-arbitrage560-browser.cjs](../scripts/test-arbitrage560-browser.cjs) | 0 |
| [test-cadastre-browser.cjs](../scripts/test-cadastre-browser.cjs) | 0 |
| [test-case-execution-browser.cjs](../scripts/test-case-execution-browser.cjs) | 0 |
| [test-client-alerts-browser.cjs](../scripts/test-client-alerts-browser.cjs) | 0 |
| [test-client-faces-browser.cjs](../scripts/test-client-faces-browser.cjs) | 0 |
| [test-client-groups-browser.cjs](../scripts/test-client-groups-browser.cjs) | 0 |
| [test-client-history-browser.cjs](../scripts/test-client-history-browser.cjs) | 0 |
| [test-client-verification-browser.cjs](../scripts/test-client-verification-browser.cjs) | 0 |
| [test-compression-browser.cjs](../scripts/test-compression-browser.cjs) | 0 |
| [test-dashboard-browser.cjs](../scripts/test-dashboard-browser.cjs) | 0 |
| [test-desktop-space-browser.cjs](../scripts/test-desktop-space-browser.cjs) | 0 |
| [test-documents-browser.cjs](../scripts/test-documents-browser.cjs) | 0 |
| [test-dossiers-317-browser.cjs](../scripts/test-dossiers-317-browser.cjs) | 0 |
| [test-files560-browser.cjs](../scripts/test-files560-browser.cjs) | 0 |
| [test-finance-archive-browser.cjs](../scripts/test-finance-archive-browser.cjs) | 0 |
| [test-foncier-317-browser.cjs](../scripts/test-foncier-317-browser.cjs) | 0 |
| [test-geo-files-browser.cjs](../scripts/test-geo-files-browser.cjs) | 0 |
| [test-historical-menus.cjs](../scripts/test-historical-menus.cjs) | 0 |
| [test-import-replay-browser.cjs](../scripts/test-import-replay-browser.cjs) | 0 |
| [test-land-dashboard.cjs](../scripts/test-land-dashboard.cjs) | 0 |
| [test-lease-occupancy-browser.cjs](../scripts/test-lease-occupancy-browser.cjs) | 0 |
| [test-lease-project-browser.cjs](../scripts/test-lease-project-browser.cjs) | 0 |
| [test-manual-browser.cjs](../scripts/test-manual-browser.cjs) | 0 |
| [test-map-register-browser.cjs](../scripts/test-map-register-browser.cjs) | 0 |
| [test-native-update-browser.cjs](../scripts/test-native-update-browser.cjs) | 0 |
| [test-navigation-browser.cjs](../scripts/test-navigation-browser.cjs) | 0 |
| [test-offline-conflict-browser.cjs](../scripts/test-offline-conflict-browser.cjs) | 0 |
| [test-offline-devices-browser.cjs](../scripts/test-offline-devices-browser.cjs) | 0 |
| [test-offline-field-browser.cjs](../scripts/test-offline-field-browser.cjs) | 0 |
| [test-payout-browser.cjs](../scripts/test-payout-browser.cjs) | 0 |
| [test-pilot-browser.cjs](../scripts/test-pilot-browser.cjs) | 0 |
| [test-property-capture-browser.cjs](../scripts/test-property-capture-browser.cjs) | 0 |
| [test-property-layout-browser.cjs](../scripts/test-property-layout-browser.cjs) | 0 |
| [test-prospect-browser.cjs](../scripts/test-prospect-browser.cjs) | 0 |
| [test-public-identity-browser.cjs](../scripts/test-public-identity-browser.cjs) | 0 |
| [test-pwa-browser.cjs](../scripts/test-pwa-browser.cjs) | 0 |
| [test-qr-terminal-browser.cjs](../scripts/test-qr-terminal-browser.cjs) | 0 |
| [test-recovery560-browser.cjs](../scripts/test-recovery560-browser.cjs) | 0 |
| [test-register-browser.cjs](../scripts/test-register-browser.cjs) | 0 |
| [test-rent-browser.cjs](../scripts/test-rent-browser.cjs) | 0 |
| [test-rent-calls-browser.cjs](../scripts/test-rent-calls-browser.cjs) | 0 |
| [test-scanner-browser.cjs](../scripts/test-scanner-browser.cjs) | 0 |
| [test-scanner-camera.cjs](../scripts/test-scanner-camera.cjs) | 0 |
| [test-scanner-duplex-browser.cjs](../scripts/test-scanner-duplex-browser.cjs) | 0 |
| [test-scanner-pairing-browser.cjs](../scripts/test-scanner-pairing-browser.cjs) | 0 |
| [test-service-plan-browser.cjs](../scripts/test-service-plan-browser.cjs) | 0 |
| [test-shared-browser.cjs](../scripts/test-shared-browser.cjs) | 0 |
| [test-sharing-browser.cjs](../scripts/test-sharing-browser.cjs) | 0 |
| [test-survey-browser.cjs](../scripts/test-survey-browser.cjs) | 0 |
| [test-ui-audit-browser.cjs](../scripts/test-ui-audit-browser.cjs) | 0 |
| [test-update-browser.cjs](../scripts/test-update-browser.cjs) | 0 |
| [test-video-browser.cjs](../scripts/test-video-browser.cjs) | 0 |
| [test-voice-browser.cjs](../scripts/test-voice-browser.cjs) | 0 |
