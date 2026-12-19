# Contrôle topographique · GEO031 à GEO040

Dans le registre foncier, sélectionner le lot et son contour cartographique, puis ouvrir **Contrôle topographique**. Ce contrôle prépare une revue interne. Il ne prouve ni un droit, ni la position réglementaire des bornes.

## Essai sur un lot fictif de 500 m²

1. Choisir **GNSS professionnel** ou **Station totale**, puis saisir la référence du carnet, l’opérateur, la date et la grille métrique validée par le technicien. Une capture au téléphone reste indicative. La méthode vaut pour les bornes du levé enregistré.
2. Pour cet exemple, choisir **LOCAL M**, nommer la grille commune et choisir les mètres. Entrer 0,03 m de précision, 2 % d’écart de surface, 0,20 m de tolérance linéaire et 0,05 m de proximité. Ces valeurs fictives ne constituent pas des seuils réglementaires.
3. Coller `A 0 0; B 20 0; C 20 25; D 0 25` dans le levé et le plan. Saisir `0 0` comme retour réellement mesuré pour ce jeu fictif, puis `0 0;20 0` comme voie. En exploitation, laisser le retour vide si la mesure manque.
4. Cliquer **Calculer les écarts**. Le résultat reste une simulation. Le rectangle donne 500 m². Déplacer B et C du levé de 20 à 19,4 en Est donne 485 m², soit −15 m² et −3 %. Une valeur de référence nulle ou inconnue interdit le calcul du pourcentage.
5. Après vérification, **Enregistrer cette version** ajoute le contrôle au lot sélectionné. La liste des versions permet de consulter les mesures brutes et les résultats. Une modification du contour de la carte, de la version du plan, de la surface, de l’îlot ou du numéro du lot demande une nouvelle revue. Le visa distinct relève du circuit de décision.

## Données et calculs

- Le CSV UTF-8 simple de 32 Kio maximum accepte l’entête `borne;x;y;unite` puis, par exemple, `007;12,5;30;ft`. Une seule unité par fichier, `m` ou `ft`. L’unité vaut pour toutes les positions terrain, y compris voies, trous et réserves. Le pied international vaut 0,3048 m après confirmation explicite. Le fichier charge le levé seul. Les champs du plan et du retour restent à vérifier. Les coordonnées originales sont conservées avec le rapport.
- Les coordonnées sont déjà projetées dans les axes de la grille choisie, locale ou UTM WGS84 nord 29, 30 ou 31. Aucune conversion automatique de latitude et longitude. Le plan scanné nécessite la saisie des positions en pixels, trois appuis non alignés au moins et au moins un témoin indépendant. Le calcul affine aux moindres carrés utilise seulement les appuis. Le rapport indique les résidus de chaque point. Le logiciel ne numérise pas lui-même le raster.
- Le contour est saisi ouvert. La fermeture brute compare le point de retour distinct à la première station avant tout ajustement. Les longueurs du plan fermé sont indicatives. La comparaison par segment utilise le plus grand déplacement de ses deux bornes de même code. Les sommets proches sont signalés sans déplacement, avec un détail limité aux cent premières paires.
- Les trous doivent être strictement intérieurs et disjoints. Les surfaces réservées sont réunies puis découpées sur l’emprise nette avec la bibliothèque locale polygon-clipping. La surface utile est distincte de la surface nette comparée à la fiche. Une voie est une ligne. Un contact même ponctuel avec la limite extérieure est signalé sans garantie de desserte.
- Le contrôle interprogramme porte sur les dernières versions accessibles dans l’agence. Il compare les contours WGS84 de la carte et les levés dans une même grille métrique, à nom identique pour une grille locale. Une simple frontière commune ne suffit pas à constater une superposition. Une grille non comparable ou un contour absent ne permet aucune conclusion d’absence de conflit.
- Limites de saisie par champ multiligne de 6 000 caractères, 150 points par tracé, 12 tracés par couche facultative. Les séparateurs sont le saut de ligne ou le point-virgule entre points, et la barre verticale entre tracés. Décimales avec point ou virgule. Les calculs utilisent la précision numérique JavaScript et les seuils internes déclarés.

## Preuves locales du 19 décembre 2026

Depuis la racine, exécuter `node --test geo-topo.test.mjs`. Les 13 tests sur données fictives couvrent les critères du catalogue, la conversion des pieds, les versions de cartes et les valeurs inconnues. Un essai Chromium isolé à 360 pixels a également affiché la simulation de 500 m² sans bouton d’écriture en lecture seule et refusé le calcul du CSV en pieds avant confirmation. Cette recette de module ne vérifie pas à elle seule les autorisations HTTP, la persistance réelle entre deux sessions, l’isolement multi-agence ou la qualité d’un instrument terrain.
