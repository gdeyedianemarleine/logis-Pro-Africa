# Bilan technique du pilote 3.0.17

Six agents ont examiné les parcours à risque. Les contrôles automatisés et les fiches de recette servent à préparer une validation en agence. Ils ne suffisent pas pour certifier la conformité juridique ou l’usage sur appareils physiques.

- [Scanner du PC et terminal mobile](essais-qr-317.md). Le raccourci « Afficher le QR du PC » ouvre directement le terminal local depuis la fiche ou Scanner & OCR. Le téléphone doit disposer de l’application Android pour ce parcours.
- [Pièces, visas distincts et bail unique](essais-dossiers-317.md)
- [Encaissements et reversements](audit-finance-317.md)
- [Foncier et divisions](audit-foncier-317.md)
- [Sauvegardes et reprise](audit-sync-317.md)
- [Navigation et affichage](audit-ui-317.md)

## Aide à la décision

Dans CRM & Prospection, l’analyse commerciale estime les conversions par source et type de bien. Le modèle bayésien naïf utilise les résultats de l’agence disponibles localement. Il attend au moins 20 dossiers clôturés dont cinq gagnés et cinq perdus, et trois observations par modalité. Les estimations dépendent de la qualité et de la représentativité des saisies. Elles ne mesurent pas la solvabilité et ne doivent pas servir à accepter ou refuser un locataire.

LOGIS AI permet de retrouver les baux en retard et les échéances proches. La prévision utilise le recouvrement observé sur les douze derniers mois clos avec au moins trois mois exploitables. Vérifier les régularisations et la couverture affichée avant toute décision de trésorerie.

## Références de conception

La documentation officielle Odoo 19 décrit [la probabilité de gain](https://github.com/odoo/documentation/blob/19.0/content/applications/sales/crm/track_leads/lead_scoring.rst), [les activités](https://github.com/odoo/documentation/blob/19.0/content/applications/essentials/activities.rst) et [le suivi des paiements](https://github.com/odoo/documentation/blob/19.0/content/applications/finance/accounting/payments/follow_up.rst). L’agence conserve la main sur les relances et visas. Aucun envoi automatique à un client ne découle d’un score.
