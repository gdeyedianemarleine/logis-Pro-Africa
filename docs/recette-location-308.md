# Recette 3.0.8 — Prospection, ventes et location

La vérification couvre les modules 15 à 20 de la [matrice des exigences](tracabilite-exigences.md). Les 120 identifiants EX281 à EX400 apparaissent dans les intitulés des tests réussis. Les scénarios utilisent des agences de démonstration, des bases SQLite de test et Chromium sous Linux. Ils n’ont déclenché aucun règlement ni envoi à un client réel.

## Résultats

- 219 tests réussis dans huit fichiers de tests métier et de persistance.
- 4 tests d’intégration HTTP réussis sur l’encaissement, la restauration, les sélections privées et la mutation de bailleur.
- 5 parcours Chromium réussis, dont la fiche de bien à 320 px et le registre à 390 px.

Le décompte inclut des tests complémentaires hors de la plage. Plusieurs scénarios peuvent vérifier la même exigence. Un test de règle interne ne certifie pas une opération effectuée auprès d’un tiers.

## Preuves et limites par module

| Module | Scénarios vérifiés | Limites |
|---|---|---|
| 15 · EX281–300 · Prospection et visites | [Tests de prospection](../individual-sales.test.mjs) et [parcours CRM](../scripts/test-prospect-browser.cjs). Origine d’un contact répété préservée, retrait d’une sélection expirée, photo filigranée sans copie des métadonnées EXIF, indisponibilité du véhicule sur deux créneaux qui se chevauchent. | La préparation d’un partage ne garantit pas sa livraison par le canal externe. |
| 16 · EX301–320 · Options et réservations | [Tests de réservation](../individual-sales.test.mjs) et [contrôles de vente](../cases-sales.test.mjs). Deux demandes de visa concurrentes via HTTP donnent un seul engagement accepté. Une option échue avec fonds conserve son verrou. Le passage au dossier de vente préserve la réservation. | Une demande de règlement ne vaut pas encaissement. L’annulation n’ordonne aucun remboursement bancaire. |
| 17 · EX321–340 · Vente et suivi notarial | [Tests des offres et de la clôture](../individual-sales.test.mjs). Vérification d’une acceptation exclusive, du bordereau de transmission et des pièces de clôture. Un écart d’un franc dans le décompte empêche le visa. | La recette contrôle les références et les décisions saisies. Elle ne vérifie ni le registre foncier officiel ni une transmission réelle au notaire. |
| 18 · EX341–360 · Vente à tempérament | [Tests des échéanciers](../individual-sales.test.mjs) et [tests des avenants](../cases-sales.test.mjs). Conservation du total au franc près, dernier jour de février, mensualité déjà partiellement payée préservée, solde nul sans mutation automatique. | Aucune mise en recouvrement auprès d’une banque. Les simulations ne constituent pas une preuve de paiement. |
| 19 · EX361–380 · Baux et occupation | [Tests des baux](../individual-property.test.mjs), [mutation de bailleur](../owner-transfer.test.mjs), [appels](../rent-calls.test.mjs) et [encaissement sous Chromium](../scripts/test-rent-browser.cjs). Plafonds distincts du dépôt et de l’avance, franchise, révision proratisée, versement partiel puis quittance après paiement complet, reprise après perte de réponse sans doublon et ventilation des arriérés. | Les appels affichent le loyer hors charges. Ils ne prélèvent rien et n’envoient aucun message. Les formats A4, A5 et 80 mm ont été vérifiés en mode impression du navigateur, sans imprimante physique. |
| 20 · EX381–400 · Charges et interventions | [Tests des charges](../individual-property.test.mjs) et [carnet d’entretien](../property-reports.test.mjs). Relevé en double rejeté, part vacante isolée, service refusé bloqué au visa, durée des fermetures sans double compte et exclusion des identités et champs libres du carnet. | EX383 signale une inspection à programmer. Le test ne constate pas la création d’un rendez-vous. Le contrôle du solde fournisseur ne déclenche aucun virement. |

## Correction du registre des appels de loyer

**Défaut reproduit sur EX369.** Un mandat révoqué rétroactivement, raccourci ou supprimé après génération pouvait laisser un solde indicatif visible. Deux tests de régression ont échoué avant correction.

Le [registre SQLite](../rent-calls.mjs) vérifie maintenant le mandat d’origine à la date de chaque échéance. Une révocation prenant effet le 8 janvier place les appels du 8 janvier et du 8 février en réexamen. L’appel de décembre reste inchangé. Un mandat de remplacement ne reprend pas silencieusement les anciennes références. Un contrôle de terme visé reste une autorisation indépendante.

Le [registre affiché](../public/loyers.js) indique le nombre d’appels à réexaminer et le motif de chacun. Les lignes concernées gardent leur montant historique et ne présentent plus de solde indicatif. Les tests SQLite vérifient aussi une mutation rétroactive de propriétaire et l’absence de modification des appels et des paiements. Le [test mobile](../scripts/test-rent-calls-browser.cjs) simule le signal de réexamen dans l’état du navigateur après une synchronisation réelle avec le serveur local.

Les [tests de sauvegarde](../rent-calls-backup.test.mjs) couvrent la restauration chiffrée sur une base neuve ou existante, la conservation des dates initiales, le rejet des doublons et l’annulation intégrale en cas d’erreur d’écriture. Une sauvegarde ancienne sans registre exige une reconstruction à la synchronisation suivante.

## Reproduction depuis la racine du projet

Les commandes ont été exécutées avec Node.js 24, Playwright et Chromium installé dans `/usr/bin/chromium`.

```sh
node --test individual-sales.test.mjs cases-sales.test.mjs individual-property.test.mjs cases-property.test.mjs property-reports.test.mjs owner-transfer.test.mjs rent-calls.test.mjs rent-calls-backup.test.mjs
node --test --test-name-pattern='EX136 EX285|EX138 EX373|Encaissement de loyer|restauration' integration.test.mjs
export CHROMIUM_PATH=/usr/bin/chromium
node scripts/test-prospect-browser.cjs
node scripts/test-rent-browser.cjs
node scripts/test-property-layout-browser.cjs
node scripts/test-case-execution-browser.cjs
node scripts/test-rent-calls-browser.cjs
```

Les tests navigateur ont été exécutés sur le serveur web local. Une installation APK, iOS ou Windows et la livraison des mises à jour en environnement de production restent hors de cette recette.
