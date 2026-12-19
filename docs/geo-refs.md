# Références cadastrales et filiation · GEO001 à GEO010

Dans **Registre cadastral**, sélectionner un lot, puis **Références**. Le travail porte sur les fiches et déclarations de l’agence. Les documents et droits doivent être examinés par les personnes habilitées. L’application ne délivre aucun titre.

## Parcours de contrôle

1. Rechercher un numéro, un plan ou un programme. Comparer la localité, le lotissement, la tranche, l’îlot, l’approbation et les périodes de chaque résultat avant de choisir une fiche. Par exemple, la recherche de 007 suggère aussi 7 et 7 bis. Les trois graphies restent distinctes.
2. Ouvrir **Consigner une désignation du plan**. Renseigner la référence, la version, l’approbation urbaine, le numéro, la date de début et la source. Pour une désignation historique, ajouter la fin incluse. Lorsque la désignation courante change, la période affichée de la précédente se termine la veille de la nouvelle, sauf correction au même jour. Les événements antérieurs restent accessibles.
3. Un changement de tranche demande confirmation avant de vider le numéro et les champs d’îlot. Une absence prévue au plan exige sa justification. Un îlot inconnu laisse la fiche en instruction. Les écarts entre la désignation et le catalogue commercial restent bloquants.
4. Relier séparément chaque parcelle cadastrale avec sa section, son ressort, une explication et une source. La recherche cadastrale exige les trois valeurs exactes. Les zéros restent significatifs. Consigner chaque titre en précisant sa portée. Le titre mère ne préremplit aucun titre individuel.
5. Déclarer chaque IDUFCI avec sa source. En présence de plusieurs valeurs, le choix motivé exige un responsable distinct des déclarants. Seule une valeur déjà documentée peut être retenue. La nouvelle déclaration ou la modification des références comparées impose un nouvel examen. Un même identifiant revendiqué sur plusieurs lots nécessite de clarifier les autres dossiers aussi.
6. Pour une homonymie, examiner chaque fiche et joindre la référence de la comparaison justifiant la distinction. La levée ne s’applique qu’au lot examiné. Un visa commercial séparé reste nécessaire. Le responsable d’un examen devient également auteur d’un événement de ce dossier et ne peut donc pas signer lui-même le visa final.
7. Dans **Documenter les lots parents**, sélectionner un parent pour une division, deux à vingt pour une fusion. Le registre restitue les liens déjà issus du stock et les nouvelles déclarations, avec navigation vers les ancêtres. Les boucles et la substitution d’une filiation persistée sont refusées. Ce parcours ne transforme pas le stock.

## Portée et essais

Le rapprochement par numéro, tranche et îlot compare les numéros avec ou sans zéros initiaux au sein du programme ou de programmes homonymes de la même ville. Les autres suffixes comme « bis » font partie des suggestions sans justifier à eux seuls un gel. Le rapprochement textuel ne tranche pas une limite physique. Les approbations, ressorts et justificatifs sont déclarés et doivent être vérifiés sur les pièces. Une erreur de filiation validée réclame une instruction distincte, sans remplacement direct dans cet écran.

Les droits d’écriture relèvent du registre commun. Les examens de concordance sont réservés à la direction. Chaque ajout contient une source et conserve l’auteur et l’horodatage fournis par le registre. Le serveur contrôle la révision puis valide les données. Une ancienne désignation n’écrase pas le numéro commercial. Les références du catalogue existant restent disponibles sans migration ni réécriture.

```sh
CHROMIUM_PATH=/usr/bin/chromium node --test geo-refs.test.mjs
```

Le parcours GEO004 utilise Chromium avec une largeur de 360 pixels et une sauvegarde refusée simulée dans le composant pour vérifier la conservation de la saisie. Les autres scénarios utilisent des données fictives et vérifient les fonctions partagées par le navigateur et le serveur. Aucun service cadastral externe n’est interrogé.
