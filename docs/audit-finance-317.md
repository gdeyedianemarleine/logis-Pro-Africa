# Audit ciblé des loyers et reversements · 3.0.17

## Défauts corrigés et preuves reproductibles

| Parcours | Constat et résultat attendu après correction |
|---|---|
| Balance âgée | La date du jour pouvait modifier un arrêté passé. Pour 100 000 FCFA exigibles et un chèque de 40 000 reçu en janvier, le solde au 31 janvier reste 60 000 malgré un rejet en février et un règlement en mars. La date d’arrêté est plafonnée à aujourd’hui. Le retard commence le lendemain de l’échéance, bornée aux dates du bail. |
| Changement de bailleur | Les arriérés étaient regroupés sous le titulaire actuel. Un même bail produit désormais deux lignes si deux bailleurs ont des créances. Une dépense saisie après la mutation reste affectée au propriétaire à la date du règlement. Une dépense récupérable sur un locataire exige le bail correspondant. |
| Reversement | Un reçu mal rapproché pouvait être financé par le solde d’un autre reçu. Le montant, la chronologie, le mode et le titulaire du rapprochement sont contrôlés, ces deux derniers lorsqu’ils sont renseignés. |
| Bordereau propriétaire | Une charge pouvait apparaître chez le cédant et l’acquéreur. Le titulaire enregistré prime désormais sur l’affectation actuelle du bien. Sur 40 000 encaissés et rapprochés, 4 000 de commission, 1 000 de dépenses et 20 000 reversés le mois suivant, le reste ressort à 15 000. Le net des reçus sans rapprochement ou sans taux exploitable est exclu du reste à reverser. |
| Duplicata | Une réimpression ancienne pouvait récupérer les coordonnées actuelles ou devenir une quittance après un versement ultérieur. Les données figées sont préservées. En l’absence de solde enregistré, les règlements sont reconstitués par ordre d’émission sur le même bail et le même mois. |

Les six scénarios de [finance-audit.test.mjs](../finance-audit.test.mjs) vérifient les calculs et les documents rendus. Les 96 tests complémentaires des six autres fichiers ont réussi. Les deux parcours Chromium locaux ont aussi réussi, dont le paiement partiel, la perte de réponse après validation, la synchronisation sans doublon, l’impression simulée et le bordereau regroupant deux biens.

```sh
node --test finance-audit.test.mjs finance-periods.test.mjs finance.test.mjs cases-finance.test.mjs individual-finance.test.mjs rejected-check.test.mjs owner-transfer.test.mjs
CHROMIUM_PATH=/usr/bin/chromium node scripts/test-payout-browser.cjs
CHROMIUM_PATH=/usr/bin/chromium node scripts/test-rent-browser.cjs
```

## Limites

Le reste mensuel du bordereau dépend des encaissements sélectionnés et des charges de la période. Le disponible global de toutes les périodes est contrôlé séparément lors du reversement. Aucun historique comptabilisé n’a été réécrit. Les opérations anciennes sans titulaire figé et les soldes reconstruits nécessitent une comparaison avec les originaux. Les essais utilisent des données fictives et ne prouvent ni l’exécution bancaire ni la conformité comptable ou fiscale. Les paiements Mobile Money restent désactivés.
