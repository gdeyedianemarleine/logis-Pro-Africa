# Audit foncier et ventes · 3.1.7

## Risque principal

Une promesse visée au nom du client 35 laissait encore enregistrer la vente définitive du lot au client 36. La requête HTTP a renvoyé 200 avant correction. Dans le même scénario après correction, elle renvoie 409. Le lot conserve sa révision et son statut initial, sort des offres disponibles et reste vendable au bénéficiaire après les contrôles habituels.

Dès la soumission pour visa et jusqu’à l’archivage, le contrôle de promesse protège le lot contre une option, une acceptation ou une vente à un tiers. La fiche et le formulaire signalent le conflit. L’avertissement disparaît pour le bon bénéficiaire. Le serveur tranche à nouveau au moment de la transaction.

## Autres corrections vérifiées

- Une promesse sans acte signé tient compte des gels, des options concurrentes et des divisions visées.
- Une affectation à un partenaire ne peut plus contourner une offre acceptée, une promesse ni une option groupée sur un lot secondaire.
- La prorogation ou la modification d’une option recontrôle tous ses lots. Des fonds reçus sur une option expirée imposent une revue financière avant changement de bénéficiaire.
- Une division tient compte des numéros enfants déjà réservés par une autre division visée dans le même îlot. L’exécution relit le dossier enregistré, sa révision, les responsables du visa et le justificatif avant toute écriture.

## Résultats et portée

Les huit nouveaux scénarios Node ont chacun échoué avant leur correction. La sélection finale compte **288 essais réussis, aucun échec**, y compris la conservation des baux lors des mutations et fusions de biens, la cartographie et le stock historique. Le parcours Chromium à 360 pixels a également réussi. Il utilise une promesse fictive en mémoire. Le test de vente HTTP utilise deux comptes sur une base SQLite éphémère.

```sh
node --test foncier-317.test.mjs cases-sales.test.mjs cases-land.test.mjs \
  individual-land.test.mjs individual-sales.test.mjs land-availability-regression.test.mjs \
  land-transfer.test.mjs land-rules.test.mjs survey.test.mjs lot-import.test.mjs \
  lot-qr.test.mjs stock-history.test.mjs land-simulation.test.mjs \
  property-merge.test.mjs owner-transfer.test.mjs
CHROMIUM_PATH=/usr/bin/chromium node scripts/test-foncier-317-browser.cjs
```

Ces contrôles utilisent les dossiers saisis dans une seule agence. Ils ne consultent aucun registre foncier officiel, ne certifient aucun titre et ne régularisent pas automatiquement une vente antérieure. Les projets de division restent soumis à une nouvelle vérification du stock à l’exécution. La réservation des numéros entre projets ne garantit pas leur disponibilité face à une création manuelle ultérieure.
