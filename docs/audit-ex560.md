# Audit des 500 critères historiques du programme LOGIS PRO AFRICA

Le dépôt de départ `3f1c4edc0080c800e68caca3b10297c0fc70df0b` contient déjà les **500 exigences EX** du cahier des charges. L’identifiant, le titre et le critère de recette correspondent exactement, ligne par ligne, à ceux du fichier de suivi transmis. Les 60 critères GEO sont hors de ce volet de l’audit. Les résultats ci-dessous ne mesurent donc pas 500 nouveaux développements.

## Résultats de la sélection automatisée

| Priorité | Exigences | Scénarios vérifiés | Réserves complémentaires |
|---|---:|---:|---:|
| P1 | 340 | 308 | 32 |
| P2 | 160 | 148 | 12 |
| Total | 500 | 456 | 44 |

- Les 30 fichiers Node référencés par [la matrice de traçabilité](tracabilite-exigences.md) ont donné **719 tests réussis** sous Node 24.24.0, sans échec ni saut dans cette sélection. Le total inclut des tests complémentaires présents dans ces fichiers. Il ne représente pas toute la suite du dépôt.
- Le rapprochement sur le couple fichier et ligne retrouve **518 points de contrôle Node distincts** dans les résultats. Les six scripts Chromium de référence ont réussi sur la version initiale. Ils contiennent sept autres points de contrôle. Des références partagées peuvent servir à plusieurs critères.
- Les critères EX019, EX416 et EX500 exigent uniquement un script navigateur dans la matrice. EX204, EX483, EX493 et EX496 combinent navigateur et Node. Pour EX500, le test historique parcourt les 41 destinations à 1440 et 390 px, avec aide, compte et déconnexion.
- Les 434 lignes « Dédiée » et les 66 lignes « Individuelle » reprennent la classification historique. Trois listes de références ont évolué depuis [la revue 3.11](Revue-500-v311.csv). Pour EX199, le scénario rural de `cases-land.test.mjs` remplace le repère scanner non pertinent. Pour EX204, le contrôle navigateur cible la ligne KML. Pour EX211, le test géométrique de `survey.test.mjs` fait foi.

## Lecture de la matrice

Dans [ex560.csv](ex560.csv), **vérifié** signifie que les contrôles automatiques référencés ont réussi et qu’aucune réserve prioritaire supplémentaire n’a été relevée dans ce rapprochement. **Partiel** signifie que ces contrôles ont réussi mais laissent une question d’intégration, de portée ou de validation opérationnelle explicitée dans la colonne Réserves. Cette qualification n’établit ni l’aptitude à la production ni la conformité réglementaire. Une assertion sur une simulation peut être correcte alors que l’action réelle reste à vérifier.

Les identifiants des dossiers métier présents littéralement dans les tests ont été rapprochés du registre `globalThis.logisCases` pour 369 lignes. Pour les 131 autres, les colonnes Service et Données indiquent uniquement les fichiers et types de liens associés au module. Ces indications facilitent la relecture sans prouver qu’un chemin d’interface précis exerce le service. Le pilote proposé provient de la revue métier et ne confère aucune habilitation. Les migrations et les parcours complets par rôle n’ont pas été validés par cette sélection.

## Points à traiter avant une recette en agence

| Références | Contrôle complémentaire |
|---|---|
| EX007, EX013 à EX015, EX034 et EX035 | Vérifier la portée effective des mandats temporaires et la conservation des commissions, relations et pièces après transfert ou dissociation. |
| EX054, EX367 et EX368 | Comparer les calculs du dossier aux termes appelés et aux reçus émis dans les cas de prorata et de franchise. |
| EX164, EX165, EX174 à EX179 et EX199 | Consigner la réponse datée du service ou du professionnel habilité. Le registre local ne fournit pas de visa officiel. |
| EX201, EX214, EX217, EX218 et EX220 | Mesurer la précision sur place, vérifier les pièces des bornes et le fond hors connexion, inspecter l’export public. |
| EX287, EX288, EX462 et EX464 | Utiliser des documents et photographies de test représentatifs sur appareil pour contrôler la confidentialité et l’OCR. |
| EX403 à EX411 | Rejouer les événements en environnement de test de l’opérateur. Les pièces et événements synthétiques ne prouvent pas la disponibilité d’un canal réel. |
| EX483, EX485 et EX487 | Distinguer CSV compatible Excel et classeur natif. Réaliser une reprise interrompue et rouvrir les binaires après restauration. |
| EX488 à EX491 et EX500 | Vérifier deux postes physiques, le redémarrage, la perte de session, la révocation et les opérations propres à chaque rôle. |

## Rejouer la sélection

Depuis la racine du dépôt avec les dépendances installées, Node 24, Playwright et Chromium disponibles, exécuter sous Bash les commandes suivantes. Faire les essais sur des données fictives isolées. Le contrôle des liens importe la matrice et valide les repères, puis la commande Node sélectionne les fichiers concernés.

```bash
set -e
node scripts/check-criteria.mjs
node --input-type=module -e '
  import {criteria} from "./scripts/check-criteria.mjs"
  import {execFileSync} from "node:child_process"
  const refs = criteria.flatMap(c => c.refs)
  const files = browser => [...new Set(refs.filter(r => r.browser === browser).map(r => r.file))]
  execFileSync(process.execPath, ["--test", "--test-concurrency=3", ...files(false)], {stdio:"inherit"})
  for (const f of files(true)) execFileSync(process.execPath, [f], {stdio:"inherit"})
'
```

Pour une recette intégrale, lancer ensuite `npm test` et les parcours navigateur applicables. Le dépôt utilise Node, SQLite et une interface web JavaScript. La conservation des mécanismes existants évite d’introduire une seconde base ou un système d’accès parallèle. Le passage à PostgreSQL/PostGIS et la qualification de l’exploitation multi-serveur demandent une étude de migration séparée.
