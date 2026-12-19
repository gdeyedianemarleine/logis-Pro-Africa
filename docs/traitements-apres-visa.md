# Traitements après visa

## Utilisation

La direction habilitée ouvre **Tableau de bord → Suivi après visa**. Ce raccourci apparaît lorsqu’un dossier admissible est accessible pour le service choisi. Le contrôle reste consultable dans le dossier associé à l’activité. Les six opérations spécialisées (EX013, EX014, EX138, EX179, EX252 et EX373) conservent leur propre procédure.

1. Ouvrir un dossier soumis et obtenir le visa d’un autre responsable.
2. Choisir **Prévisualiser le traitement**. Lire les calculs, l’échéance éventuelle et les modifications énumérées. Une fiche liée modifiée depuis le visa peut exiger une nouvelle validation.
3. Choisir **Confirmer et enregistrer**. Cette action nécessite une connexion au serveur de l’agence. Après une interruption, rouvrir la fiche pour consulter le résultat avant de réessayer.
4. Utiliser le filtre de retard, le CSV de la sélection ou le calendrier des échéances ouvertes. L’agenda importé est un instantané. Il faut retirer séparément les anciens événements dans son calendrier.
5. Consigner la décision et sa référence, puis clôturer le suivi. L’archivage du contrôle reste une action distincte et conserve les restrictions du métier.

Les calculs et décisions sont datés. La fiche imprimable inclut le résultat enregistré. Les exports détaillés sont proposés selon les données disponibles et les habilitations. La vCard exige un consentement compatible par canal. Un contour GeoJSON est indicatif, sans portée cadastrale officielle. Le tracé du lotissement ne peut pas se substituer à celui du lot. Les CSV téléchargés et les cartes de contact restent sous la responsabilité de l’agence.

## Effets et limites

Les 423 activités produisent un résultat spécifique enregistré au dossier, calculé à partir des fiches de l’agence. Une échéance alimente le suivi. Selon les conditions, le serveur complète des coordonnées ou un descriptif de logement, gèle des lots, enregistre une réservation simple ou groupée, ou crée une intervention. Le registre distingue ces écritures des instructions, simulations, états de contrôle et projets d’actes. Le comportement déjà déclenché au visa (par exemple la portée de navigation et les engagements d’option) est conservé.

Les propositions de règlement, contrepassations préparées, relances et projets d’avenant ne réalisent aucun mouvement financier, envoi à un tiers ou transfert de propriété. Les pièces administratives demandent un examen externe. Le paiement Mobile Money reste désactivé. Un scénario réussi sur données synthétiques couvre les assertions du scénario et ne certifie ni les autres variantes ni la conformité juridique.

## Stockage et vérification

Aucune réinitialisation ni migration SQL. Les enregistrements JSON caseFiles reçoivent sourceAtVisa à la validation et application après confirmation. Les anciens visas sans empreinte peuvent produire un état interne. Une modification de la source exige alors un nouveau visa. Les sauvegardes de l’agence reprennent ces données. La conservation doit donc suivre les règles de confidentialité des pièces originales.

POST /api/case-applications/:id accepte preview, apply et close dans action. Le contrôle de session, le rôle, les restrictions et le domaine du service sont vérifiés côté serveur. Une transaction SQLite et un point de reprise permettent de prévisualiser puis annuler les écritures. Le serveur recalcule et compare l’empreinte de l’aperçu avant confirmation. Une révision périmée ou une divergence renvoie 409. La répétition d’une application déjà enregistrée restitue son résultat. Sur Vercel, les sauvegardes restent conditionnées à la version du stockage privé. Tester les restaurations sur une copie isolée.

Pour reproduire depuis la racine avec Node 24, Playwright, Chromium et un dossier de sortie neuf, sur une machine de test sans configuration de production, exécuter les commandes suivantes. L’étape Python utilise les fichiers issus de docs/recette-ex-integrale.md et XlsxWriter.

```sh
set -e
export CHROMIUM_PATH=/usr/bin/chromium
mkdir -p preuves/api preuves/web
for group in agency people land sales finance offline
do
  EX_APPLY=1 EX_RESULTS=preuves/api node scripts/verify-ex.mjs "$group"
  EX_BROWSER=1 EX_APPLY=1 EX_RESULTS=preuves/web node scripts/verify-ex.mjs "$group"
done
node scripts/application-flow.mjs
python3 scripts/matrice-effets.py recette-initiale preuves recette-actualisee
python3 scripts/classeur-ex.py recette-actualisee
```

Les scénarios sont indépendants. Chaque test prépare sa propre base, refuse l’auto-visa, confirme avec un second compte, vérifie les refus, l’aperçu, le rejeu, le redémarrage, les résultats spécifiques du domaine et la clôture. En mode navigateur les formulaires et la confirmation passent par Chromium. Les contrôles négatifs et la clôture utilisent l’API. Le scénario EX002 exerce aussi la clôture dans l’interface.
