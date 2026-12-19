# Catalogue des 500 parcours EX

Le script classique `public/ex-catalog.js` déclare `globalThis.logisExCatalog`. Il contient les exigences EX001 à EX500 dans leur ordre d’origine, sans les lignes GEO. Chaque entrée donne l’identifiant, le numéro de module de 1 à 25, le nom court du module dans le CSV à 560 exigences, le titre et le critère de recette.

| Destination | Entrées | Champs |
| --- | ---: | --- |
| Fiche de contrôle | 429 | `caseType` contient l’identifiant du registre. `key` est vide. |
| Parcours direct | 71 | `key` contient la clé logique précédée de @. `caseType` est vide. |

Ces rattachements représentent 177 fiches et 24 clés distinctes. Les clés ne sont pas des URL. Le catalogue n’accorde aucun droit. L’interface et le serveur doivent contrôler les habilitations et le périmètre de l’agence.

## Points de vigilance

Le module est celui de l’exigence. Retrouver le formulaire avec `caseTools.find(caseType)`. Trois fiches relèvent d’un autre module du registre.

| Exigence | Module de départ | Fiche | Module de la fiche |
| --- | ---: | --- | ---: |
| EX005 | 1 | branchActivity | 25 |
| EX136 | 7 | chargeClosure | 20 |
| EX137 | 7 | leaseNotice | 19 |

Le parcours principal peut dépendre de formulaires complémentaires. Conserver l’accès aux quatre fiches suivantes.

- EX030 permet le contrôle du profil. La validation des justificatifs relève de `clientVerification`.
- EX189 nécessite l’ouverture et le visa de `ruralRequest` avant `ruralInquiry`.
- EX304 et EX305 utilisent les conditions du programme validées dans `optionPolicy` avant `salesOption`.
- EX466 enregistre le prêt dans `originalLoan`. Le retour au coffre se fait dans `originalReturn`.

## Régénérer et contrôler

Utiliser Node 24 depuis la racine du dépôt. La génération écrit uniquement le fichier public. Elle récupère les intervalles et les clés directes dans les données statiques de `scripts/audit-ex560.mjs`, sans exécuter l’audit. Elle vérifie tous les titres et critères dans la matrice Markdown et le CSV de revue inclus au dépôt.

```sh
node scripts/generate-ex-catalog.mjs
node --test ex-catalog.test.mjs
```

Pour contrôler également les noms courts et le contenu de la livraison 560, fournir le CSV original comme argument. Les deux commandes de génération doivent donner le même résultat.

```sh
node scripts/generate-ex-catalog.mjs ../audit560/LOGIS_PRO_AFRICA_Suivi_560.csv
node --test ex-catalog.test.mjs
```

Les tests comparent les 500 destinations à l’audit et à l’empreinte initiale, puis chargent les formulaires dans l’ordre de la page. Ils contrôlent les définitions, les types, les champs obligatoires et les renvois entre modules. Ils ne vérifient ni la navigation par rôle, ni l’enregistrement, ni la recette métier. Toute modification volontaire des destinations impose une revue du rapprochement avant modification de l’empreinte.
