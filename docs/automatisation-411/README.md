# Registres et contrôles après visa

Dans le tableau de bord du service de l’agence, ouvrir l’activité et renseigner sa fiche source. Soumettre au visa. Un second utilisateur habilité peut sélectionner **Viser et activer**. Si une modification de fiche liée exige une confirmation séparée, le serveur annule la tentative complète. Utiliser alors **Viser seulement**, examiner l’aperçu et confirmer l’application. La réouverture du dossier donne accès au registre et à son export. Signaler un écart sur une ligne empêche la clôture jusqu’à sa résolution.

Les lignes sont un instantané au moment du traitement. Elles sont conservées dans les données d’application du dossier, sans réinitialisation ni conversion en masse. Pour un ancien dossier éligible, utiliser **Activer le registre de ce dossier antérieur**. Le serveur vérifie que les données et le calcul sont toujours compatibles. Conserver les anciens reçus. Le loyer net d’un terme visé tient compte du prorata, des avances imputées et des remises. Vérifier les versements et le solde du mois suivant en cas de ventilation.

## Portée des essais locaux

Le classeur distingue les 411 scénarios de cette campagne des 89 autres exigences historiques. Le suivi élargi conserve les 60 entrées GEO. Les 411 essais passent par le navigateur et par l’API sur bases SQLite temporaires. Les deux parcours utilisent des données fictives. La comparaison conserve les valeurs exactes sauf les heures de création distinctes des options et candidatures EX303 et EX306, vérifiées en UTC au même jour. Exécuter les deux séries le même jour UTC.

- 41 scénarios vérifient aussi le refus d’au moins une écriture sur une autre ressource, par exemple l’ouverture d’un bail incompatible avec l’activité autorisée. La colonne J précise les requêtes observées.
- Pour 370 scénarios la preuve couvre le calcul, l’enregistrement et le suivi du registre. Une modification supplémentaire de fiche métier n’est pas démontrée par ce résultat.
- Les contrôles internes ne constituent ni une certification cadastrale, ni un ordre de paiement, ni une preuve de réception par un tiers. Mobile Money reste désactivé. Les vérifications en agence restent à renseigner par l’opérateur. Les essais Chromium n’attestent pas le comportement sur téléphone ou poste Windows physique.

## Reproduire depuis la racine

Utiliser Node 24 avec les dépendances du projet, Chromium et Python avec XlsxWriter. Adapter CHROMIUM_PATH à la machine.

```sh
export CHROMIUM_PATH=/usr/bin/chromium
mkdir -p preuves/api preuves/web
for group in agency people land sales finance offline; do
  EX_AUTO=1 EX_RESULTS=preuves/api node scripts/verify-ex.mjs "$group" || exit 1
  EX_INSTANT=1 EX_BROWSER=1 EX_RESULTS=preuves/web node scripts/verify-ex.mjs "$group" || exit 1
done
node scripts/application-flow.mjs
GEO_BROWSER=1 node --test --test-concurrency=2 *.test.mjs scripts/activities-api.test.mjs scripts/geo560-api.test.mjs scripts/build_verify_api.test.mjs
python3 scripts/matrice-411.py preuves docs/automatisation-411
python3 scripts/classeur-ex.py docs/automatisation-411
```

Le script de rapprochement lit les matrices de référence dans docs/recette-apres-visa. Il vérifie l’unicité et l’égalité des ensembles de codes, la présence des lignes et les résultats des deux parcours. Régénérer dans un dossier séparé si le classeur a été annoté en agence.
