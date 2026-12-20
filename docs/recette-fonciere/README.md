# LOGIS PRO AFRICA · Recette du tableau de bord foncier

## Accéder aux outils

Dans une agence avec le service **Foncier** ou **Les deux**, ouvrez **Accueil → Gestion foncière**. Choisissez une des huit familles, utilisez **Tout le foncier** ou saisissez un libellé, un code EX ou un code GEO. La recherche accepte par exemple « geo 21 ». Les nombres des cartes indiquent les entrées accessibles pour le compte courant. Les entrées réservées ne déclenchent aucune action. Le service locatif seul conserve son accueil.

Les 312 entrées correspondent à 252 des 500 exigences historiques, y compris la prospection, et à 60 références GEO. Plusieurs ouvrent le même outil avec un contexte différent. Les activités transversales, les aides et les autres menus restent disponibles selon le profil. Les essais du catalogue complet utilisent un compte de démonstration avec les deux services.

| Profil de démonstration | Entrées accessibles | Réservées | Usage |
|---|---:|---:|---|
| Super administrateur | 312 | 0 | Inclut la sauvegarde GEO060 |
| Responsable d’agence | 311 | 1 | Préparation, suivi et validation selon habilitation |
| Foncier sans restriction supplémentaire | 271 | 41 | Dont 209 contrôles en préparation uniquement |

Pour soumettre un relevé terrain, ouvrez le contrôle, sélectionnez la fiche concernée, renseignez au moins une donnée du contrôle et la référence du justificatif. Choisissez **Transmettre au responsable**. La direction retrouve le numéro dans **Brouillons**. Elle peut compléter et soumettre la fiche. Un autre responsable doit ensuite statuer. Le brouillon ne déclenche ni vente, ni paiement, ni validation cadastrale.

## Points corrigés

- Le simulateur retranche uniquement les lots actifs du programme choisi. La simulation compare deux découpages sans créer de lot. EX227 ouvre le stock du programme sans reprendre une ancienne recherche. Vérifiez les équipements dans le stock complet puis dans **Vendables**.
- Les fiches et imports conservent le programme sélectionné. Des sélecteurs permettent de retrouver les clients, contacts et biens par libellé. Les actions sur des lots réservés ou gelés tiennent compte des restrictions serveur.
- Les impayés tiennent compte des échéances nettes. Les retenues et compléments de réparation sont affectés au compte interne 467200 dans le rapport recalculé. Cette affectation, y compris son impact sur les rapports historiques, reste à faire valider par le comptable de l'agence. La marge d'un programme distingue les prix de cession des fonds reçus.
- La détection des ressources PWA reconnaît les chemins Windows et les changements de fichiers pendant le fonctionnement du serveur. L'application web, le moteur desktop et Capacitor utilisent les ressources partagées du répertoire public.

## Architecture et vérification

La nouvelle route POST /api/land-drafts vérifie session, service, droits sur la ressource liée, correspondance code et type, état brouillon, champs admis et justificatif. Elle utilise les contrôles caseFiles et le mécanisme de dédoublonnage existants. La clé est limitée au compte dans la base de l'agence. Le profil terrain reçoit l'identifiant du dépôt sans obtenir le registre confidentiel. Aucune nouvelle table ni migration de données.

La matrice **Recette-500.xlsx** sépare résultats techniques, preuves et décisions en agence. Le volet **Tableau foncier** indique la portée du test par profil. **Suivi-560-actualise.csv** reprend les 500 EX et les 60 GEO. Les colonnes de recette technique complètent la documentation existante. **Effets-369** est un sous-ensemble des 411 comparaisons.

- 411 dossiers ont un essai par API et un essai dans Chromium. Les scripts contrôlent le registre et les conséquences d'une opération effectuée avec ou sans activation sur une copie témoin. Une conséquence peut être un refus avec données inchangées.
- 12 essais contrôlent une écriture sur fiche liée et 6 une procédure spécialisée.
- Les 71 parcours directs ont des assertions individuelles. Les 20 essais principalement API et les 5 calculs ont aussi un contrôle d'interface complémentaire. Certains scénarios partagent une session, créent leurs prérequis par API ou manipulent une horloge simulée. Les niveaux exacts figurent dans le classeur.
- Les autorisations de neuf profils sur trois services sont simulées dans le catalogue général. Les contrôles du tableau foncier utilisent trois sessions authentifiées distinctes, aux largeurs de 320, 360 et 1 366 pixels.

Pour rejouer depuis la racine, prévoir Node 24, les dépendances du projet dont Playwright, Chromium et Python 3 avec XlsxWriter. Définir CHROMIUM_PATH si nécessaire. Lancer la commande suivante avec un nouveau répertoire de sortie.

```sh
bash scripts/recette-locale.sh ../essais-fonciers
```

Pour régénérer seulement les matrices depuis les preuves décompressées, lancer la commande suivante.

```sh
python3 scripts/recette-fonciere.py ../preuves ../matrices
```

Les essais sont locaux sur données fictives. La géolocalisation, les liens publics et les consultations de pièces utilisent des données de démonstration. Les essais de ressources mobiles et de cache ne valident pas une installation native sur appareil. Les applications natives déjà installées ont besoin de nouveaux paquets contenant ces changements. Aucun paquet publié, aucune migration distante, aucune qualification juridique ou validation en agence.

## Résultats de cette exécution

Les 1 157 tests de la suite Node ont réussi. Le contrôle des accès a ouvert 429 formulaires et 71 destinations directes. Les 209 contrôles accessibles en préparation terrain ont chacun reçu un brouillon avec une référence et une première donnée. Le compte de direction a retrouvé chaque code une fois, avec le champ attendu et le statut brouillon. Le test EX161 vérifie en plus la reprise de la même transmission, le refus d'une élévation de droits et l'ouverture depuis la boîte de réception. Ces contrôles de transmission ne remplacent pas la validation de tous les champs par un agent métier.

Pour EX488, EX489 et EX491, un premier lancement concurrent a dépassé le délai d'activation du cache. La reprise isolée a réussi avec les mêmes assertions et le même délai. Le journal initial est conservé. Les copies de ressources Android et iOS ont été préparées dans un répertoire temporaire. La mise à jour du cache a été testée sur une ancienne installation PWA simulée.
