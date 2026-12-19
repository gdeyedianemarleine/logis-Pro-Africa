# Recette 3.0.8 · Caisse, comptes mandants et recouvrement

Cette revue porte sur EX401 à EX460. Les contrôles ont été exécutés localement, sur données d’essai et serveurs HTTP en mémoire. Les 168 tests Node ci-dessous comprennent des tests voisins et plusieurs scénarios pour certaines exigences. Ce nombre ne mesure pas une couverture fonctionnelle de 100 %.

## Module 21 · Caisse et Mobile Money · EX401 à EX420

**Preuves.** [logis-domain.test.mjs](../logis-domain.test.mjs) vérifie l’ouverture concurrente des guichets, le rattachement du reçu à la caisse et le rejeu. [individual-finance.test.mjs](../individual-finance.test.mjs) couvre notamment le billetage, la provenance des archives opérateurs, les écarts, le rapprochement et l’unicité du reçu. [rejected-check.test.mjs](../rejected-check.test.mjs) envoie des requêtes sous deux identités pour contrôler le visa, le refus d’un rapprochement incompatible, le retour de la créance au tableau de bord, la vérification publique et le réencaissement partiel puis FIFO. [test-documents-browser.cjs](../scripts/test-documents-browser.cjs) compare les paiements et les caisses avant et après réimpression avec mention « Duplicata ».

**Correction EX413 et EX419.** Un chèque de 100 000 FCFA remis en janvier et rejeté en février apparaissait dans le journal de janvier, mais disparaissait du journal cumulé. Le rapport conserve maintenant les trois lignes d’origine pour une commission de 10 %, puis trois lignes inverses en février sous la même référence. Le montant net annuel est nul. La synthèse précise le montant des rejets inclus dans les sorties. [finance-periods.test.mjs](../finance-periods.test.mjs) compare les deux mois et leur cumul, les comptes et le contenu des données avant et après calcul.

**Limites.** Le rapport calcule les corrections à la lecture. Aucun ordre bancaire n’est envoyé. Le rejet se décide par reçu, y compris pour un chèque ventilé sur plusieurs termes. Les exports déjà remis aux clients restent inchangés. Les retours Mobile Money testés concernent des archives et des signatures de test. Aucun paiement opérateur réel n’a été effectué.

## Module 22 · Comptes mandants et pilotage financier · EX421 à EX440

**Preuves.** [accountancy.test.mjs](../accountancy.test.mjs), [cases-finance.test.mjs](../cases-finance.test.mjs) et [individual-finance.test.mjs](../individual-finance.test.mjs) couvrent la séparation des fonds, les auxiliaires, la partie double, les correspondances d’export, les commissions, les provisions, les arrondis, le visa, le lettrage et la marge. Le parcours HTTP de [logis-domain.test.mjs](../logis-domain.test.mjs) rapproche des loyers sous mandat, enregistre les charges et vérifie le disponible.

**Correction EX432.** Après déduction des honoraires, un mandant dispose de 90 000 FCFA le 1er janvier. Une charge de 70 000 le 3 laisse 20 000. Un encaissement le 5 porte ensuite le solde à 110 000. Le contrôle limité à la date saisie et au jour courant autorisait à tort 20 001 le 2. Le nouveau contrôle parcourt les soldes journaliers à compter de la date demandée. Il accepte 20 000 et refuse le franc supplémentaire en indiquant la date du déficit. Le test vérifie aussi qu’une recette ne devient disponible qu’au rapprochement.

**Clôture EX439.** Une remise d’un mois clos peut être rejetée au cours d’un mois ouvert. Si le mois du rejet est clos, le contrôle demande la réouverture. Ce scénario porte sur le dossier de rejet et ne certifie pas le verrouillage de toutes les routes comptables.

**Limites.** Les données enregistrent des dates sans ordre entre mouvements du même jour. Les tests vérifient le solde en fin de journée. Les contrôles de lots de virements et de réserves ne prouvent ni l’exécution bancaire ni la conformité fiscale du paramétrage d’une agence.

## Module 23 · Litiges et recouvrement · EX441 à EX460

**Preuves.** [cases-land.test.mjs](../cases-land.test.mjs) contrôle le segment contesté. [individual-finance.test.mjs](../individual-finance.test.mjs) couvre les incidents et gels, les montants contestés, l’ancienneté, les promesses et relances, les audiences, recours, coûts et réouvertures. Les essais HTTP EX457 et EX459 vérifient la protection des scans contre la purge et la persistance d’une seconde opposition. [cases-finance.test.mjs](../cases-finance.test.mjs) vérifie le rattachement du mandat de conseil et la présence d’une référence d’habilitation pour la décision.

**Limites.** EX452 ne crée aucun accès externe. EX454 contrôle une référence déclarée sans consulter un registre d’habilitation. Les tests de courrier portent sur les règles de préparation et de visa. Aucun envoi réel ou acte judiciaire n’a été réalisé.

## Reproduire la recette

Depuis la racine du dépôt, avec Node.js 24, Playwright et Chromium installés, exécuter les commandes suivantes.

```sh
node --test finance-periods.test.mjs finance.test.mjs accountancy.test.mjs cases-finance.test.mjs individual-finance.test.mjs rejected-check.test.mjs logis-domain.test.mjs cases-land.test.mjs
CHROMIUM_PATH=/usr/bin/chromium node scripts/test-documents-browser.cjs
CHROMIUM_PATH=/usr/bin/chromium node scripts/test-rent-browser.cjs
```
