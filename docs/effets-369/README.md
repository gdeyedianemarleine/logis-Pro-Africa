# Effets métier des dossiers activés

## Mode d’emploi en agence

1. Ouvrez l’activité depuis le tableau de bord du service concerné. Choisissez une fiche de votre agence et joignez la référence justificative.
2. Soumettez le dossier au visa. Un autre responsable habilité peut choisir **Viser et activer**. Si la procédure demande une modification de fiche à confirmer séparément, utilisez **Viser seulement**, puis examinez et confirmez l’aperçu.
3. Lors de l’opération suivante, le serveur recherche les dossiers applicables au même bien, contrat, client, lot ou périmètre. Il calcule les informations complémentaires ou refuse une incohérence avec un motif. En cas de refus, vérifiez la pièce source avant de corriger et de réessayer.
4. Dans le centre des contrôles, choisissez **Avec calculs liés**. Le champ de recherche accepte aussi le nom du calcul. Ouvrez le dossier pour consulter **Calculs issus des dossiers liés**. La valeur présentée en revue correspond à la soumission. Le serveur recalcule au visa et conserve le résultat lors de l’archivage.
5. Si des pièces obligatoires manquent, renvoyez le dossier en préparation. Une simulation ne confère aucun droit. Une alerte sur une copie de pièce doit être traitée avant suppression.

## Ce qui change

- Les consignes de communication suivent leur date d’effet. En cas de conflit le même jour, le refus prévaut pour l’usage concerné. Une cession tient compte des parts déjà cédées ou acquises. En l’absence de répartition, vérifier le premier solde déclaré.
- Les consignes de visite suivent le logement et le locataire du bail. Une nouvelle date est contrôlée. Une réaffectation retire les consignes automatiques devenues inapplicables.
- Le suivi rural et les versions de plans utilisent la version pertinente de la même demande ou tranche. Les contre-visites sont rattachées au bon lot. Les brouillons incomplets ne participent pas au suivi des conditions suspensives.
- Le terme de loyer tient compte de l’avenant applicable. Une restitution globale de dépôt distingue les fractions et le reliquat. Vérifier l’échéance propre à la sous-location sur l’accord écrit. La clôture d’un mois et les réserves du propriétaire restent contrôlées.
- Le contrôle de suppression d’un scan protège les originaux reliés par empreinte, y compris en cas de changement de type MIME. La comparaison porte sur les octets. Une copie recompressée peut avoir une autre empreinte.
- Les données complémentaires sont stockées dans les fiches existantes. Aucune migration destructive. Les anciennes fiches ne sont pas réécrites. Les règles prennent effet sur les opérations suivantes avec des dossiers déjà activés. Les dossiers archivés conservent leurs données historiques.

## Lecture des preuves

Le périmètre est figé à partir des 369 lignes « Aucune mutation métier supplémentaire testée » de la matrice 3.0.19. Les deux campagnes rejouent les 411 activités avec registre, y compris les 42 autres pour vérifier les régressions. Les résultats historiques des 89 autres exigences et des 60 références GEO sont conservés. La colonne de validation en agence demeure distincte.

- **Refus vérifié** signifie que la copie témoin accepte et enregistre l’opération, tandis que la base activée la refuse. Le test vérifie que la table des fiches reste identique.
- **Enrichissement vérifié** signifie que la même opération est enregistrée avec des champs ou valeurs supplémentaires. Le comparateur relit SQLite. Il écarte les identifiants, les dates techniques et les jetons de reçu. Les lignes avec les deux types d’effet ne sont comptées qu’une fois.
- **Sans activation** et **Avec activation** indiquent les codes HTTP. 200 ou 201 correspondent au succès. 409 signale un conflit et 422 une saisie incompatible. La copie témoin conserve le visa et retire uniquement le résultat d’application du dossier étudié. Toutes les copies sont générées localement à partir des données fictives du test.
- La campagne Chromium utilise une fenêtre de 1 366 px et une de 360 px. La soumission et le visa passent par l’interface. Les opérations suivantes sont envoyées à l’API depuis la session du navigateur. Les calculs liés sont relus sur la fiche mobile. La campagne API contrôle également le visa des dossiers suivants enrichis, y compris les refus attendus.
- Chaque résultat porte sur le scénario et les valeurs testés. Un calcul enregistré ne prouve ni une démarche administrative, ni la réception d’un document par un tiers, ni un transfert bancaire. Aucun essai sur données client, appareil physique ou service ministériel. Mobile Money reste désactivé.

## Reproduire les campagnes

Depuis la racine du dépôt avec Node 24, Chromium, Playwright et XlsxWriter. Utiliser une même journée UTC pour les deux campagnes, les données de démonstration variant selon la date. Conserver les annotations de recette dans un classeur séparé.

```sh
export CHROMIUM_PATH=/usr/bin/chromium
mkdir -p preuves/chain preuves/web
for group in agency people land sales finance offline; do
  EX_AUTO=1 EX_CHAIN=1 EX_CONTROL=1 EX_RESULTS=preuves/chain node scripts/verify-ex.mjs "$group" || exit 1
  EX_INSTANT=1 EX_BROWSER=1 EX_CONTROL=1 EX_RESULTS=preuves/web node scripts/verify-ex.mjs "$group" || exit 1
done
python3 scripts/matrice-369.py preuves sortie
python3 scripts/classeur-ex.py sortie
node scripts/application-flow.mjs
GEO_BROWSER=1 node --test --test-concurrency=2 *.test.mjs scripts/activities-api.test.mjs scripts/geo560-api.test.mjs scripts/build_verify_api.test.mjs
```
