# Chapitre 8 · Contrôles de location, caisse et compte mandant

Les six essais de `chapter8-finance.test.mjs` utilisent des francs CFA entiers et des données fictives. Trois parcours passent par l’API HTTP locale avec une agence SQLite en mémoire et deux responsables distincts. Trois autres exercent les calculs sur des historiques construits, dont certaines situations volontairement incohérentes. Aucun ordre bancaire ne sort du processus.

| Exigences exercées | Vérifications |
| --- | --- |
| EX421, EX423, EX426, EX428, EX431, EX432, EX435, EX437, EX438 | Le reçu rapproché de 300 000 donne 24 000 d’honoraires à 8 %. Les travaux inscrits pour 36 000 sont déduits une seule fois. La saisie d’un total différent est refusée. Un reversement de 240 001 est refusé. Le préparateur ne peut viser son propre contrôle. Les parts 60,40 du projet de 240 000 donnent 144 000 et 96 000. Deux inscriptions rejouées à clé constante soldent le compte 467100 sans doublon. Le dépôt de 100 000 reste au crédit du 165100. Le résultat de l’agence est 24 000. Débits et crédits s’équilibrent. |
| EX361, EX362, EX363, EX364, EX366, EX369, EX415 | Pour une villa à 120 000, deux mois d’avance et deux de dépôt représentent 480 000. Chaque dépassement du plafond fictif est refusé séparément. Le changement de profil ou de version est contrôlé. Les deux reçus numérotés sont conservés au rejeu. Le dépôt de 240 000 reste au 165100. Les trois termes donnent 0, 0 puis 120 000 à appeler. Deux lectures produisent les mêmes trois appels. Les cinq modes Wave, Orange Money, MTN Money, Moov Money et Paystack sont refusés pour ce versement. |
| EX401, EX402, EX418 | Ouverture à 5 000 et loyer en espèces de 30 000. Seconde ouverture refusée. Trois billets de 10 000 donnent un écart de −5 000. Un faux solde théorique ou un billetage incompatible avec la clôture bloque le contrôle. Le visa exige un motif. |
| EX406, EX410, EX422, EX428 | Une capture seule ne rapproche rien. Un écart de 1 nécessite une vérification manuelle. Montant, bailleur et canal du rapprochement sont contrôlés. Les homonymes gardent des soldes distincts. Les brouillons et factures en revue restent hors du journal. |
| EX413, EX419, EX438 | Une reprise historique avec un chèque rapproché en janvier puis rejeté en février conserve le solde initial de 276 000 en janvier, puis l’annule une fois en février. Les honoraires sont contrepassés. Le circuit normal interdit le rejet direct d’un chèque déjà rapproché. |
| EX367, EX368, EX445, EX446 | Quinze jours sur trente donnent 60 000 au lieu de 120 000. Avec 10 000 contestés, il reste 50 000 de principal non contesté. Une franchise maintient les 8 000 de charges hors du principal. Le jour d’échéance est plafonné à la fin du bail et le 31e jour de retard change de tranche. |

## Utilisation et limites

- Dans le contrôle du compte mandant, saisir les parts dans l’ordre des titulaires si une répartition est souhaitée. L’arrondi suit la règle des plus forts restes. Les deux inscriptions de reversement concernent le même compte mandant. L’identification bancaire individuelle et le transfert effectif restent extérieurs à cette répartition.
- Le solde initial, les réserves et les justificatifs hors journal restent déclaratifs. Les dépenses du journal du mandant sur la période ont priorité. Le visa documente le contrôle. Il ne déclenche aucun reversement et le test ne démontre pas qu’un visa est obligatoire sur toute opération.
- Dans le contrôle de chaque terme, indiquer les numéros des reçus d’avance du mois. Réserver le champ hors reçus aux avances non déjà encaissées dans le logiciel. La qualification en avance dépend de ce pointage. Le scénario rejoue les échéances de janvier à mars 2001. Le parcours FIFO ne couvre que les échéances déjà arrivées au jour de l’exécution.
- La comparaison du billetage au journal exploite une clôture du même guichet à la même date. En son absence, le contrôle indique que le solde est déclaré.
- Ces vérifications sont partielles. Elles ne constituent ni une certification comptable ni une validation juridique du profil utilisé.

## Reproduction

```sh
node --test chapter8-finance.test.mjs
node --test chapter8-finance.test.mjs cases-finance.test.mjs cases-property.test.mjs individual-property.test.mjs individual-finance.test.mjs finance*.test.mjs rent-calls.test.mjs logis-domain.test.mjs rejected-check.test.mjs
```
