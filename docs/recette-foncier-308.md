# Recette technique du foncier · 3.0.8

Les modules 8 à 14 couvrent les références EX141 à EX280 du [tableau de traçabilité](tracabilite-exigences.md). La sélection de tests ci-dessous a donné **199 réussites, aucun échec** sous Node.js 24.22.3. Plusieurs tests portent sur la même exigence. Le total ne mesure donc pas un pourcentage de conformité.

Les essais emploient des dossiers fictifs, des données géométriques simulées et, pour les parcours HTTP, une base SQLite en mémoire. Le visa est une décision interne à l’agence. Les essais ne constituent ni une certification, ni une validation de titres ou de travaux par l’autorité compétente.

## Incident corrigé sur les divisions

Un responsable pouvait soumettre la division d’un lot déjà attribué à un partenaire pour une date future. Dans l’ordre inverse, une division visée laissait encore déposer une attribution sur le lot parent. Ces dossiers se contredisaient sans que le stock du lot lui-même ait changé.

Les deux appels de soumission ont donné le statut HTTP 201 avant correction. Dans les mêmes scénarios, ils renvoient désormais 422. La vente du lot déjà attribué est refusée avec le statut 409. La réservation d’un autre lot du même îlot reste possible.

Le contrôle de disponibilité protège le lot dès le visa d’une attribution à un partenaire ou d’une compensation, y compris avant sa prise d’effet. La protection couvre les options commerciales et la division. Elle court jusqu’à la date de fin incluse ou jusqu’à l’archivage motivé de l’attribution. Sans date de fin, elle reste active tant que le dossier est visé. Une division visée en attente d’exécution suspend les nouvelles affectations du parent.

Les trois scénarios « Régression » de [individual-land.test.mjs](../individual-land.test.mjs) testent les deux ordres de soumission et le cas d’une division anciennement visée. Dans ce dernier cas, le test appelle directement le gestionnaire d’exécution avec deux dossiers contradictoires et vérifie qu’il ne tente aucune écriture. Les cas témoins portent sur une attribution échue, archivée ou rattachée à un autre lot et sur une simple offre publique.

## Preuves et limites par module

| Module | Vérifications exécutées | Limites à prendre en compte |
|---|---|---|
| 8 · Identification des terrains · EX141–160 | [Scénarios individuels](../individual-land.test.mjs) et [contrôles](../cases-land.test.mjs). La référence cadastrale conserve ses zéros en CSV. Deux cédants concurrents suspendent la réservation. Une mesure de 495 m² sur un acte de 500 m² donne −1 %. | Le rapprochement dépend des références et des noms saisis dans l’agence. Les données sur les détenteurs, emprises et servitudes restent déclaratives. La détection des doublons ne consulte aucun registre national. |
| 9 · Foncier urbain · EX161–180 | [Mutation interne](../land-transfer.test.mjs) et [registre des dépôts](../individual-land.test.mjs). L’API exige deux responsables, refuse une confirmation erronée et conserve une seule inscription après rejeu. Les contrôles portent sur les parties, les dates, l’ACD, la publicité, les charges et le justificatif de mutation. | Le transfert interne concerne une vente urbaine à acquéreur unique. L’agence renseigne la consultation SIGFU et les références des pièces. Le logiciel ne délivre aucun ACD, ne vérifie pas les originaux auprès de l’administration et ne transfère pas juridiquement un titre. |
| 10 · Foncier rural · EX181–200 | [Enquête et bordereau](../cases-land.test.mjs) et [cas individuels](../individual-land.test.mjs). Une opposition ouverte ou un accord partiel suspend la cession interne. Le bordereau retient la dernière version signée et visée du procès-verbal. Les surfaces cultivées sont rapprochées par période. | Le contrôle de présence dépend de la liste des riverains renseignée. Les revendications concurrentes restent visibles sans arbitrage. Le bordereau énumère les références des pièces rurales. Le certificat et l’immatriculation restent deux démarches distinctes. |
| 11 · Cartographie et bornage · EX201–220 | [Essais géométriques](../survey.test.mjs) et [scénarios terrain](../individual-field.test.mjs). Vérifications des axes, systèmes projetés, contours ouverts ou croisés, chevauchements, vides, précision simulée, repères et export SVG. | Les calculs de repérage sont locaux et indicatifs. Aucun relevé GPS réel, fond officiel ni contrôle de la précision sur parcelle n’a été réalisé pour cette recette. Les bornes et limites restent à vérifier sur le terrain. |
| 12 · Lotissements · EX221–240 | [Découpage simulé](../land-simulation.test.mjs) et [contrôles des plans](../individual-land.test.mjs). Les variantes laissent le stock inchangé. Le rendement de 6 000 m² vendables sur 10 000 m² atteint 60 %. Un litige sur une tranche laisse la tranche voisine exploitable. | Le rendement dépend des réserves et des surfaces déclarées. Le contrôle d’une version ou d’une décision enregistrée ne publie aucun plan administratif. |
| 13 · Îlots et lots · EX241–260 | [Division et stock](../individual-land.test.mjs), [historique](../stock-history.test.mjs), [import CSV](../lot-import.test.mjs) et [QR](../lot-qr.test.mjs). Une division de 500 m² crée deux enfants de 210,25 et 289,75 m². Le parent devient inactif et reste lié aux enfants. Une vente le lendemain ne modifie pas le stock de la veille. | Les enfants sont créés sous gel technique, à prix nul, sans reprise automatique du numéro cadastral ou de l’IDUFCI du parent. Le regroupement contrôle les surfaces sans remplacer les lots. L’historique commence au premier instant enregistré et utilise des journées UTC. La consultation par QR exige la connexion au serveur. |
| 14 · Travaux et viabilisation · EX261–280 | [Contrôles de chantier](../cases-property.test.mjs), [scénarios terrain](../individual-field.test.mjs) et [rapports](../property-reports.test.mjs). Les essais distinguent quantités mesurées et validées, paiements déclarés, retenues, réserves et coûts ventilés. Une fermeture visée retire le chemin des accès proposés. | Le rapport additionne les factures ventilées et visées. Il ne confirme ni l’exécution physique des travaux, ni les paiements bancaires. Le contrôle d’une libération de retenue ne déclenche pas de versement. |

## Reproduction

Depuis la racine du dépôt, lancer la sélection métier puis le contrôle distinct des références documentaires.

```sh
node --test --test-name-pattern='EX(14[1-9]|1[5-9][0-9]|2[0-7][0-9]|280)\b' \
  individual-land.test.mjs individual-field.test.mjs cases-land.test.mjs \
  land-rules.test.mjs land-simulation.test.mjs land-transfer.test.mjs \
  survey.test.mjs lot-import.test.mjs lot-qr.test.mjs stock-history.test.mjs \
  cases-property.test.mjs property-reports.test.mjs
node scripts/check-criteria.mjs
```

Le second contrôle vérifie les liens de la matrice. Il ne rejoue pas les essais métier.

## Vérification sur une agence de démonstration

1. Créer deux lots libres du même lotissement et préparer une affectation partenaire du premier lot pour le mois suivant. Faire viser le dossier par un second responsable.
2. Vérifier que le premier lot est exclu des lots vendables et que le deuxième reste réservable. Contrôler le motif affiché sur la fiche du premier.
3. Sur un autre lot libre, utiliser « Préparer la division ». Renseigner les numéros et les surfaces des enfants, puis soumettre le projet avec sa référence justificative. Faire viser le dossier par le second responsable.
4. Contrôler les numéros et les surfaces avant de confirmer l’exécution. Dans « Lots », filtrer sur « Inactif » pour retrouver le parent. Ouvrir chaque lien enfant et vérifier le gel technique, la filiation et la somme des surfaces.
5. Conserver les observations et les pièces du contrôle dans l’agence. Toute vérification de propriété, de bornage ou d’approbation officielle relève des professionnels et autorités compétents.
