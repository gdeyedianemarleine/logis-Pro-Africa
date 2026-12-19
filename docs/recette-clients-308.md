# Recette 3.0.8 — Agence, clients, mandats et patrimoine

Cette revue porte sur les modules 1 à 7, d’EX001 à EX140. Les contrôles utilisent des données de démonstration locales et des fiches fictives. Le nombre de tests inclut des tests communs à plusieurs exigences et des vérifications complémentaires hors de ces modules. Il ne mesure pas le taux de couverture fonctionnelle.

## Parcours EX034 et EX035

Le [test de rapprochement](../scripts/test-client-history-browser.cjs) utilise deux sessions Chromium distinctes, une agence à 360 px et un compte de validation à 1 280 px. Le serveur local ouvre une base SQLite temporaire. Les requêtes utilisent les véritables routes du serveur. Le test crée un contact fictif et utilise comme fiche secondaire un locataire de démonstration disposant déjà d’un reçu.

1. Dans **Clients**, ouvrir la comparaison, sélectionner les deux fiches par identifiant et demander le regroupement sous la nouvelle référence. Avant le visa, la recherche par numéro de reçu retrouve toujours le locataire initial.
2. Dans **Contrôles métier**, le second responsable vise la demande. La même recherche retrouve le dossier regroupé. Depuis **Chronologie**, le bouton **Voir le justificatif** ouvre le reçu d’origine. Son texte intégral correspond à celui relevé avant le rapprochement, y compris le nom du locataire.
3. Demander la dissociation depuis le dossier regroupé. L’API refuse l’auto-validation (403) et l’archivage anticipé du regroupement (409). Le lien reste actif jusqu’au second visa.
4. Après validation, la recherche par reçu retrouve exclusivement la fiche initiale. Les deux décisions sont archivées. Le serveur est arrêté puis relancé sur la même base. Une nouvelle session retrouve les deux fiches distinctes, la trace des deux visas et le justificatif sur la seule fiche du locataire initial.

Le test compare les tableaux complets des paiements et des baux à leur état initial à chaque consultation. Les liens de recherche se reconstruisent à partir des décisions. Le rapprochement ne réécrit aucune pièce. L’assertion visuelle porte sur le texte du reçu rendu dans le navigateur. Les octets d’un PDF imprimé et les sauvegardes externes ne sont pas comparés.

## Preuves et limites par module

| Module | Vérifications effectuées | Limites |
|---|---|---|
| 1 · EX001–020 | [Agence](../individual-agency.test.mjs) et [navigation](../transaction-navigation.test.mjs). Menus commerciaux, agréments, absences, suspension, relecture des affectations, contrôle de version et refus de l’auto-visa. | La délégation temporaire et la lecture interagences simulent des permissions. Le transfert effectif concerne les dossiers ouverts désignés par numéro. |
| 2 · EX021–040 | [Fiches clients](../client-match.test.mjs), recherche multi-rôle, téléphone partagé, pièces masquées, chronologie, rectification et parcours complet décrit ci-dessus. | La vue regroupée est réservée aux profils disposant du registre. Aucune vérification physique des justificatifs. |
| 3 · EX041–060 | [Propriétaires](../individual-agency.test.mjs). Parts, pièces des indivisaires, signatures, délégation, prorata au franc, contrôle bancaire, succession et bordereau. | Les ventilations sont des calculs de contrôle. Elles ne versent pas les fonds et ne confèrent aucun titre foncier. |
| 4 · EX061–080 | [Mandats](../individual-agency.test.mjs). Périmètre, exclusivité, seuils, préavis, révocation, dépenses cumulées, périodes closes et fonds en transit. | Les montants reposent sur les clauses déclarées. Le retrait de publicité externe et la remise physique des clés ne sont pas exécutés. |
| 5 · EX081–100 | [Acquéreurs](../individual-people.test.mjs) et [contrôles complémentaires](../cases-people.test.mjs). Recherche par commune, budget, surface utile, apport, disponibilité et signatures. | Aucun échange avec une banque. Un accord de principe reste distinct du déblocage de fonds. |
| 6 · EX101–120 | [Candidatures](../individual-people.test.mjs). Deux demandes concurrentes donnent une seule admission. Le projet conserve son identifiant et la conversion refuse le mauvais candidat et le second bail. | La signature requiert une démarche distincte. La date de réexamen du dossier refusé ne déclenche aucune suppression. |
| 7 · EX121–140 | [Patrimoine](../individual-property.test.mjs) et [fusion de locaux](../property-merge.test.mjs). Numéros de porte, équipements, compteurs, disponibilité, filiation et refus après modification. | Les surfaces, relevés et états physiques restent à contrôler sur place. |

## Reproduction

Depuis la racine du dépôt, avec Node.js doté de SQLite, Playwright et Chromium. La première commande a réussi avec 254 tests. La seconde a validé trois scénarios d’intégration supplémentaires, couvrant les restrictions de compte, le masquage bancaire et la fusion de locaux. Les trois parcours Chromium ont réussi, y compris la lecture OCR hors ligne, la journalisation sans contenu de pièce et la conversion en bail sans signature automatique. Les scénarios navigateur utilisent un serveur local sur un port libre. Le parcours de rapprochement supprime son répertoire temporaire à la fin.

```sh
node --test client-match.test.mjs individual-agency.test.mjs individual-people.test.mjs individual-property.test.mjs cases-agency.test.mjs cases-people.test.mjs cases-property.test.mjs property-merge.test.mjs transaction-navigation.test.mjs
node --test --test-name-pattern='EX010|EX011|EX138' integration.test.mjs
node scripts/test-client-history-browser.cjs
CHROMIUM_PATH=/usr/bin/chromium node scripts/test-scanner-browser.cjs
node scripts/test-lease-project-browser.cjs
```

Les largeurs de fenêtre vérifient les interfaces web. Cette recette ne lance ni l’APK sur téléphone physique, ni l’application iOS, ni l’exécutable Windows.
