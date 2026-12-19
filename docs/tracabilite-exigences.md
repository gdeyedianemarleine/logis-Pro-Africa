# Traçabilité des 500 exigences

Ce relevé associe chaque critère P1 ou P2 aux fichiers de test qui citent son identifiant. Une référence groupée peut ne vérifier qu'une partie des critères mentionnés. Cette liste ne constitue ni un résultat d'exécution des tests ni une recette métier signée.

- **Individuelle** indique qu'au moins un intitulé de test ou repère de script cite ce seul identifiant. **Groupée** correspond à une plage ou à une liste d'identifiants sans référence individuelle trouvée.
- Les liens ciblent le premier repère de chaque fichier, avec priorité aux références individuelles. Les tests Node se lancent avec `node --test nom.test.mjs` et les parcours avec `node scripts/nom.cjs`, Playwright et Chromium. Les scripts utilisent des données de test.
- Les références des fichiers `cases-*.test.mjs` visent principalement les règles de contrôle. Lorsqu'elles constituent l'unique preuve référencée, vérifier aussi la saisie, le stockage et les effets attendus dans l'application. Une simulation validée n'exécute pas nécessairement une opération réelle.
- Pour les résultats historiques de paiement, la présence de tests de rapprochement sur archives ne prouve aucune connexion à un opérateur en production. Pour les plans, les campagnes locales et la saisie GPS simulée ne remplacent pas une vérification professionnelle. Pour les téléchargements, les essais Chromium ne couvrent pas chaque système d'exploitation.

## Vérifications complémentaires prioritaires

| Critères | Ce que les repères seuls ne permettent pas de conclure |
|---|---|
| EX013, EX014 | Un contrôle de transfert peut calculer les tâches et les commissions sans réaffecter les dossiers existants. Vérifier les écritures persistées et les droits du nouveau titulaire. |
| EX034, EX035 | Vérifier avec deux fiches réelles anonymisées la conservation des liens et du libellé des anciens reçus après dissociation. |
| EX201, EX217, EX220 | Distinguer la position simulée, la précision constatée sur place et le visa professionnel. Vérifier le fichier SVG produit avant de le communiquer. |
| EX403 à EX411 | Les archives opérateur et les paiements en production suivent des parcours distincts. Contrôler la provenance du fichier, les doublons et les retours tardifs en environnement de test. |
| EX485, EX487 | Vérifier l’exécution de la reprise et la réouverture des pièces après une restauration intégrale. Une simulation de reprise ou une attestation d’ouverture seule ne suffit pas. |
| EX488 à EX491 | Refaire le parcours sur les appareils visés, avec changement de compte, perte de réponse et redémarrage. Les intentions de vente doivent rester locales. |
| EX500 | La navigation Chromium vérifie l’accès aux destinations. Tester les actions internes de chaque menu selon le rôle sur les appareils visés. |

## Répartition des repères

| Priorité | Critères | Individuelle | Groupée uniquement | Node | Chromium | Fichiers cases uniquement |
|---|---:|---:|---:|---:|---:|---:|
| P1 | 340 | 49 | 291 | 335 | 8 | 270 |
| P2 | 160 | 17 | 143 | 158 | 26 | 97 |

Les colonnes Node et Chromium peuvent porter sur les mêmes exigences. Les libellés du fichier LOGIS_PRO_AFRICA_500.csv sont classés par module. Les 340 priorités P1 et 160 priorités P2 ont été rapprochées des deux listes de recette.

## Agence et habilitations · EX001 à EX020

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX001 | P1 | Déclarer les activités autorisées | Transaction seule masque la gestion locative | Individuelle | [cases-agency.test.mjs L220](../cases-agency.test.mjs#L220) · [transaction-navigation.test.mjs L6](../transaction-navigation.test.mjs#L6) · [integration.test.mjs L1287](../integration.test.mjs#L1287) |
| EX002 | P1 | Référencer l’agrément par entité | La filiale ne récupère aucun numéro du siège | Groupée | [cases-agency.test.mjs L15](../cases-agency.test.mjs#L15) |
| EX003 | P1 | Conserver la preuve du contrôle professionnel | La fiche affiche source, date et contrôleur | Groupée | [cases-agency.test.mjs L15](../cases-agency.test.mjs#L15) |
| EX004 | P1 | Suspendre un intermédiaire | Ses nouvelles affectations échouent | Groupée | [cases-agency.test.mjs L149](../cases-agency.test.mjs#L149) |
| EX005 | P1 | Distinguer siège et antenne | Une antenne fermée reste dans les rapports passés | Groupée | [cases-agency.test.mjs L181](../cases-agency.test.mjs#L181) |
| EX006 | P1 | Délimiter les secteurs commerciaux | Grand-Lahou peut relever de deux équipes | Groupée | [cases-agency.test.mjs L149](../cases-agency.test.mjs#L149) |
| EX007 | P1 | Désigner un suppléant temporaire | Les droits cessent à la date prévue | Groupée | [cases-agency.test.mjs L173](../cases-agency.test.mjs#L173) |
| EX008 | P1 | Plafonner les remises par fonction | 6 % exige un visa si le seuil vaut 5 % | Groupée | [cases-agency.test.mjs L25](../cases-agency.test.mjs#L25) |
| EX009 | P1 | Séparer saisie et visa | Le créateur ne valide pas sa propre dérogation | Groupée | [cases-agency.test.mjs L25](../cases-agency.test.mjs#L25) |
| EX010 | P1 | Limiter les exports nominatifs | Un commercial sans droit reçoit un refus journalisé | Individuelle | [integration.test.mjs L1113](../integration.test.mjs#L1113) |
| EX011 | P1 | Masquer les coordonnées bancaires | Seuls les derniers caractères sont visibles en lecture simple | Individuelle | [integration.test.mjs L1175](../integration.test.mjs#L1175) |
| EX012 | P1 | Attribuer les dossiers par rotation | Un agent absent est ignoré | Groupée | [cases-agency.test.mjs L41](../cases-agency.test.mjs#L41) |
| EX013 | P1 | Réaffecter un portefeuille | Les tâches ouvertes suivent le nouveau titulaire | Groupée | [cases-agency.test.mjs L149](../cases-agency.test.mjs#L149) |
| EX014 | P1 | Conserver le commercial d’origine | Le transfert ne modifie pas les commissions acquises | Groupée | [cases-agency.test.mjs L149](../cases-agency.test.mjs#L149) |
| EX015 | P1 | Déléguer une lecture interagences | Le partage ne donne aucun droit de modification | Groupée | [cases-agency.test.mjs L173](../cases-agency.test.mjs#L173) |
| EX016 | P1 | Paramétrer les séries de dossier | Deux antennes peuvent utiliser des préfixes différents | Groupée | [cases-agency.test.mjs L15](../cases-agency.test.mjs#L15) |
| EX017 | P1 | Gérer les jours de permanence | Le prochain créneau respecte la fermeture exceptionnelle | Groupée | [cases-agency.test.mjs L41](../cases-agency.test.mjs#L41) |
| EX018 | P1 | Afficher les validations en attente | Les dossiers hors secteur sont exclus | Groupée | [test-register-browser.cjs L63](../scripts/test-register-browser.cjs#L63) |
| EX019 | P1 | Auditer les consultations sensibles | Une ouverture de pièce laisse une trace sans contenu | Individuelle | [test-scanner-browser.cjs L133](../scripts/test-scanner-browser.cjs#L133) |
| EX020 | P1 | Simuler les droits effectifs | La direction voit la cause d’un refus sans usurper le compte | Individuelle | [cases-agency.test.mjs L34](../cases-agency.test.mjs#L34) |

## Fiche client unique · EX021 à EX040

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX021 | P1 | Cumuler les qualités du client | Un bailleur acheteur conserve un seul identifiant | Groupée | [client-match.test.mjs L33](../client-match.test.mjs#L33) |
| EX022 | P1 | Saisir les noms d’usage | La recherche retrouve le nom de naissance | Groupée | [client-match.test.mjs L33](../client-match.test.mjs#L33) |
| EX023 | P1 | Normaliser les mobiles ivoiriens | Le zéro initial des dix chiffres locaux est conservé après +225 | Groupée | [client-match.test.mjs L23](../client-match.test.mjs#L23) · [cases-people.test.mjs L16](../cases-people.test.mjs#L16) |
| EX024 | P1 | Gérer un téléphone familial | Deux personnes partageant un numéro restent distinctes | Groupée | [client-match.test.mjs L23](../client-match.test.mjs#L23) · [cases-people.test.mjs L16](../cases-people.test.mjs#L16) |
| EX025 | P1 | Admettre les contacts diaspora | Un numéro français conserve son indicatif | Groupée | [client-match.test.mjs L23](../client-match.test.mjs#L23) · [cases-people.test.mjs L16](../cases-people.test.mjs#L16) |
| EX026 | P1 | Distinguer domicile et adresse postale | Modifier la boîte postale ne déplace pas le domicile | Groupée | [cases-people.test.mjs L297](../cases-people.test.mjs#L297) |
| EX027 | P1 | Décrire un accès par repère | Le dossier accepte « après le marché » sans numéro de rue | Groupée | [cases-people.test.mjs L297](../cases-people.test.mjs#L297) |
| EX028 | P1 | Identifier une personne morale | La société et son représentant ont des fiches liées | Groupée | [cases-people.test.mjs L28](../cases-people.test.mjs#L28) |
| EX029 | P1 | Rattacher plusieurs établissements | Chaque succursale conserve son interlocuteur | Groupée | [cases-people.test.mjs L28](../cases-people.test.mjs#L28) |
| EX030 | P1 | Contrôler une pièce d’identité | Une expiration passée déclenche une revue | Groupée | [client-match.test.mjs L44](../client-match.test.mjs#L44) · [cases-people.test.mjs L16](../cases-people.test.mjs#L16) |
| EX031 | P1 | Limiter la visibilité du numéro de pièce | Le résultat de recherche est masqué | Groupée | [client-match.test.mjs L44](../client-match.test.mjs#L44) |
| EX032 | P1 | Détecter les homonymes | Deux dates de naissance différentes empêchent la fusion automatique | Groupée | [client-match.test.mjs L44](../client-match.test.mjs#L44) |
| EX033 | P1 | Comparer deux fiches candidates | Les champs contradictoires apparaissent côte à côte | Groupée | [client-match.test.mjs L44](../client-match.test.mjs#L44) |
| EX034 | P1 | Fusionner avec visa | Les reçus gardent leur libellé historique | Groupée | [client-match.test.mjs L83](../client-match.test.mjs#L83) · [integration.test.mjs L1287](../integration.test.mjs#L1287) |
| EX035 | P1 | Annuler une fusion erronée | Les liens initiaux sont reconstitués depuis le journal | Groupée | [client-match.test.mjs L83](../client-match.test.mjs#L83) · [integration.test.mjs L1287](../integration.test.mjs#L1287) |
| EX036 | P1 | Désigner le contact principal | Une seule préférence active par canal et usage | Groupée | [cases-people.test.mjs L126](../cases-people.test.mjs#L126) |
| EX037 | P1 | Recueillir les choix de communication | Le refus commercial laisse accessibles les avis contractuels autorisés | Groupée | [cases-people.test.mjs L28](../cases-people.test.mjs#L28) |
| EX038 | P1 | Composer une chronologie client | Une visite et un paiement apparaissent dans leur ordre réel | Individuelle | [client-match.test.mjs L55](../client-match.test.mjs#L55) |
| EX039 | P1 | Mesurer la complétude par rôle | Une pièce locative absente ne bloque pas une simple visite d’achat | Groupée | [cases-people.test.mjs L16](../cases-people.test.mjs#L16) |
| EX040 | P1 | Ouvrir une demande de rectification | La correction acceptée conserve le motif et l’auteur | Groupée | [cases-people.test.mjs L126](../cases-people.test.mjs#L126) |

## Propriétaires et ayants droit · EX041 à EX060

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX041 | P1 | Qualifier le droit revendiqué | Le déclarant reste à vérifier avant examen | Groupée | [cases-people.test.mjs L166](../cases-people.test.mjs#L166) |
| EX042 | P1 | Dater l’entrée en jouissance | Une période inversée est refusée | Groupée | [cases-people.test.mjs L36](../cases-people.test.mjs#L36) |
| EX043 | P1 | Renseigner les quotes-parts par bien | 60 et 40 % autorisent la ventilation | Groupée | [cases-people.test.mjs L36](../cases-people.test.mjs#L36) |
| EX044 | P1 | Contrôler les répartitions incomplètes | Un total de 95 % bloque le versement intégral | Groupée | [cases-people.test.mjs L36](../cases-people.test.mjs#L36) |
| EX045 | P1 | Distinguer usufruit et nue-propriété | Le bénéficiaire des loyers requiert une instruction validée | Groupée | [cases-people.test.mjs L36](../cases-people.test.mjs#L36) |
| EX046 | P1 | Ouvrir un dossier d’indivision | Chaque indivisaire garde ses justificatifs | Groupée | [cases-people.test.mjs L36](../cases-people.test.mjs#L36) |
| EX047 | P1 | Définir les signatures attendues | Deux visas sur trois requis bloquent la transmission | Groupée | [cases-people.test.mjs L36](../cases-people.test.mjs#L36) |
| EX048 | P1 | Enregistrer un porte-parole familial | La désignation seule ne donne aucun pouvoir de vente | Groupée | [cases-people.test.mjs L43](../cases-people.test.mjs#L43) |
| EX049 | P1 | Suivre une succession | Les opérations sensibles passent en revue au signalement du décès | Groupée | [cases-people.test.mjs L43](../cases-people.test.mjs#L43) |
| EX050 | P1 | Recenser les héritiers déclarés | Un ajout ne modifie aucune quote-part validée | Groupée | [cases-people.test.mjs L43](../cases-people.test.mjs#L43) |
| EX051 | P1 | Répertorier les actes de représentation | Un pouvoir limité à la location exclut la vente | Groupée | [cases-people.test.mjs L43](../cases-people.test.mjs#L43) |
| EX052 | P1 | Contrôler les mandataires en cascade | Une délégation circulaire est rejetée | Groupée | [cases-people.test.mjs L43](../cases-people.test.mjs#L43) |
| EX053 | P1 | Historiser une cession partielle | Le relevé antérieur conserve les anciens bénéficiaires | Groupée | [cases-people.test.mjs L166](../cases-people.test.mjs#L166) |
| EX054 | P1 | Répartir par période de propriété | Une mutation en milieu de mois déclenche le prorata convenu | Groupée | [cases-people.test.mjs L136](../cases-people.test.mjs#L136) |
| EX055 | P1 | Désigner le destinataire des relevés | Un mandataire sortant perd les prochains envois | Groupée | [cases-people.test.mjs L166](../cases-people.test.mjs#L166) |
| EX056 | P1 | Vérifier un nouveau compte de règlement | Le changement reste inactif avant contrôle indépendant | Groupée | [cases-people.test.mjs L43](../cases-people.test.mjs#L43) |
| EX057 | P1 | Consigner un désaccord entre titulaires | Le lot concerné est gelé sans bloquer les autres | Individuelle | [cases-people.test.mjs L177](../cases-people.test.mjs#L177) · [cases-sales.test.mjs L141](../cases-sales.test.mjs#L141) |
| EX058 | P1 | Rattacher les frais personnels | Une dépense privative ne réduit pas la part des autres | Groupée | [cases-people.test.mjs L136](../cases-people.test.mjs#L136) |
| EX059 | P1 | Afficher le patrimoine consolidé | Un bien en indivision compte une fois avec sa quote-part | Groupée | [cases-people.test.mjs L186](../cases-people.test.mjs#L186) |
| EX060 | P1 | Préparer la restitution des originaux | Chaque pièce rendue figure sur le bordereau signé | Groupée | [cases-people.test.mjs L186](../cases-people.test.mjs#L186) |

## Mandats et honoraires · EX061 à EX080

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX061 | P1 | Décomposer les pouvoirs du mandat | Visiter ne permet pas d’encaisser | Groupée | [cases-people.test.mjs L54](../cases-people.test.mjs#L54) |
| EX062 | P1 | Cibler une liste de lots | Le lot voisin reste exclu | Groupée | [cases-people.test.mjs L54](../cases-people.test.mjs#L54) |
| EX063 | P1 | Détecter deux exclusivités | Une période commune sur le même droit déclenche un blocage | Groupée | [cases-people.test.mjs L54](../cases-people.test.mjs#L54) |
| EX064 | P1 | Fixer le prix net vendeur | Une offre inférieure nécessite une nouvelle instruction | Groupée | [cases-people.test.mjs L66](../cases-people.test.mjs#L66) |
| EX065 | P1 | Séparer prix affiché et frais | Le devis distingue le montant revenant au vendeur | Groupée | [cases-people.test.mjs L66](../cases-people.test.mjs#L66) |
| EX066 | P1 | Attribuer les honoraires au payeur convenu | La part vendeur ne figure pas au débit acheteur | Groupée | [cases-people.test.mjs L66](../cases-people.test.mjs#L66) |
| EX067 | P1 | Choisir une assiette de commission | Les charges exclues ne majorent pas la base | Groupée | [cases-people.test.mjs L66](../cases-people.test.mjs#L66) |
| EX068 | P1 | Appliquer des tranches progressives | Seule la portion dépassant le seuil change de taux | Groupée | [cases-people.test.mjs L66](../cases-people.test.mjs#L66) |
| EX069 | P1 | Définir un minimum contractuel | Le plancher apparaît comme ajustement identifiable | Groupée | [cases-people.test.mjs L66](../cases-people.test.mjs#L66) |
| EX070 | P1 | Déclencher au jalon convenu | La visite seule ne crée pas une commission de signature | Groupée | [cases-people.test.mjs L66](../cases-people.test.mjs#L66) |
| EX071 | P1 | Gérer les apporteurs | Une référence d’apport unique relie prospect et convention | Groupée | [cases-people.test.mjs L195](../cases-people.test.mjs#L195) |
| EX072 | P1 | Partager entre agences | Un partage cumulé supérieur à 100 % est refusé | Groupée | [cases-people.test.mjs L77](../cases-people.test.mjs#L77) |
| EX073 | P1 | Accorder un budget de réparation | Deux dépenses cumulées dépassant le plafond demandent un visa | Groupée | [cases-people.test.mjs L77](../cases-people.test.mjs#L77) |
| EX074 | P1 | Traiter la reconduction | Sans clause configurée le mandat arrive à terme | Groupée | [cases-people.test.mjs L54](../cases-people.test.mjs#L54) |
| EX075 | P1 | Notifier le délai de dénonciation | La date calculée reprend le préavis du contrat | Groupée | [cases-people.test.mjs L54](../cases-people.test.mjs#L54) |
| EX076 | P1 | Suspendre les annonces à expiration | La fiche interne subsiste après retrait public | Groupée | [cases-people.test.mjs L195](../cases-people.test.mjs#L195) |
| EX077 | P1 | Enregistrer une révocation | Les pouvoirs futurs cessent à la date d’effet | Groupée | [cases-people.test.mjs L54](../cases-people.test.mjs#L54) |
| EX078 | P1 | Comparer deux avenants | Le nouveau taux ne recalcule pas les écritures closes | Groupée | [cases-people.test.mjs L195](../cases-people.test.mjs#L195) |
| EX079 | P1 | Suivre les clés sous mandat | Une clé sortie interdit la clôture sans justification | Groupée | [cases-people.test.mjs L77](../cases-people.test.mjs#L77) |
| EX080 | P1 | Produire le solde de fin de gestion | Les sommes en transit restent signalées | Groupée | [cases-people.test.mjs L77](../cases-people.test.mjs#L77) |

## Acquéreurs et financement · EX081 à EX100

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX081 | P1 | Décrire le projet d’acquisition | Résidence et investissement ont des critères séparés | Groupée | [cases-people.test.mjs L145](../cases-people.test.mjs#L145) |
| EX082 | P1 | Choisir plusieurs communes | Les résultats couvrent leur union sans doublon | Groupée | [cases-people.test.mjs L145](../cases-people.test.mjs#L145) |
| EX083 | P1 | Fixer une superficie utile minimale | Une servitude déduite peut exclure une parcelle | Groupée | [cases-people.test.mjs L95](../cases-people.test.mjs#L95) |
| EX084 | P1 | Filtrer par état de viabilisation | Un réseau prévu ne satisfait pas « raccordé » | Groupée | [cases-people.test.mjs L95](../cases-people.test.mjs#L95) |
| EX085 | P1 | Définir les pièces foncières souhaitées | Une pièce déclarée ne satisfait pas « contrôlée » | Groupée | [cases-people.test.mjs L95](../cases-people.test.mjs#L95) |
| EX086 | P1 | Calculer le budget frais inclus | Un bien à 9,8 millions plus 400 000 dépasse 10 millions | Groupée | [cases-people.test.mjs L84](../cases-people.test.mjs#L84) |
| EX087 | P1 | Renseigner l’apport mobilisable | Les fonds annoncés restent distincts des fonds reçus | Groupée | [cases-people.test.mjs L84](../cases-people.test.mjs#L84) |
| EX088 | P1 | Calculer le besoin de financement | Budget de 12 millions moins 3 millions donne 9 millions | Groupée | [cases-people.test.mjs L84](../cases-people.test.mjs#L84) |
| EX089 | P1 | Suivre l’accord de principe | Le dossier reste en attente du déblocage | Groupée | [cases-people.test.mjs L263](../cases-people.test.mjs#L263) |
| EX090 | P1 | Dater la validité bancaire | Une attestation échue revient en revue | Groupée | [cases-people.test.mjs L263](../cases-people.test.mjs#L263) |
| EX091 | P1 | Tracer les conditions du prêteur | Une expertise manquante apparaît parmi les réserves | Groupée | [cases-people.test.mjs L263](../cases-people.test.mjs#L263) |
| EX092 | P1 | Enregistrer les coacquéreurs | Chaque participant possède un statut de signature | Groupée | [cases-people.test.mjs L95](../cases-people.test.mjs#L95) |
| EX093 | P1 | Distinguer payeur et bénéficiaire | Le tiers payeur ne devient pas acquéreur | Groupée | [cases-people.test.mjs L95](../cases-people.test.mjs#L95) |
| EX094 | P1 | Organiser une acquisition à distance | Le représentant local est lié à son pouvoir | Groupée | [cases-people.test.mjs L95](../cases-people.test.mjs#L95) |
| EX095 | P1 | Préparer une comparaison de biens | Le prix au m² utilise la même base de surface | Individuelle | [cases-people.test.mjs L314](../cases-people.test.mjs#L314) |
| EX096 | P1 | Expliciter les écarts de sélection | Le seul dépassement de budget est chiffré | Groupée | [cases-people.test.mjs L84](../cases-people.test.mjs#L84) |
| EX097 | P1 | Mettre une recherche en veille | Aucune nouvelle suggestion avant la reprise | Groupée | [cases-people.test.mjs L145](../cases-people.test.mjs#L145) |
| EX098 | P1 | Tracer les refus de proposition | Le motif est rattaché au couple acheteur et bien | Groupée | [cases-people.test.mjs L95](../cases-people.test.mjs#L95) |
| EX099 | P1 | Conserver les versions du plan de financement | Le scénario initial reste consultable | Individuelle | [cases-people.test.mjs L206](../cases-people.test.mjs#L206) |
| EX100 | P1 | Vérifier la capacité à tenir l’échéancier | Un mois supérieur au plafond déclaré est signalé sans rejet automatique | Groupée | [cases-people.test.mjs L84](../cases-people.test.mjs#L84) |

## Candidats locataires et garants · EX101 à EX120

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX101 | P1 | Créer une candidature par unité | Le même ménage peut postuler à deux logements | Groupée | [cases-people.test.mjs L105](../cases-people.test.mjs#L105) |
| EX102 | P1 | Rattacher les occupants prévus | Un occupant simple ne signe pas comme preneur | Groupée | [cases-people.test.mjs L105](../cases-people.test.mjs#L105) |
| EX103 | P1 | Distinguer employeur et locataire | Le bail d’entreprise identifie le salarié logé | Groupée | [cases-people.test.mjs L105](../cases-people.test.mjs#L105) |
| EX104 | P1 | Accepter des revenus irréguliers | Les mois sans donnée sont distincts des revenus nuls | Groupée | [cases-people.test.mjs L105](../cases-people.test.mjs#L105) |
| EX105 | P1 | Documenter une activité indépendante | Un justificatif alternatif peut être soumis à revue | Groupée | [cases-people.test.mjs L105](../cases-people.test.mjs#L105) |
| EX106 | P1 | Calculer le reste mensuel déclaré | 300 000 moins 90 000 et 20 000 donne 190 000 | Groupée | [cases-people.test.mjs L105](../cases-people.test.mjs#L105) |
| EX107 | P1 | Restreindre les justificatifs financiers | Le bailleur reçoit une synthèse expurgée | Individuelle | [cases-people.test.mjs L241](../cases-people.test.mjs#L241) · [integration.test.mjs L1287](../integration.test.mjs#L1287) |
| EX108 | P1 | Enregistrer une garantie personnelle | Le garant est distinct du dépôt en espèces | Groupée | [cases-people.test.mjs L115](../cases-people.test.mjs#L115) |
| EX109 | P1 | Fixer la durée de garantie | La date de fin antérieure au début est refusée | Groupée | [cases-people.test.mjs L115](../cases-people.test.mjs#L115) |
| EX110 | P1 | Plafonner l’engagement du garant | La demande préparée respecte le plafond résiduel | Groupée | [cases-people.test.mjs L115](../cases-people.test.mjs#L115) |
| EX111 | P1 | Suivre plusieurs garants | Le même impayé ne double pas la dette | Groupée | [cases-people.test.mjs L115](../cases-people.test.mjs#L115) |
| EX112 | P1 | Demander les seules pièces manquantes | Une pièce déjà acceptée disparaît de la liste | Groupée | [cases-people.test.mjs L153](../cases-people.test.mjs#L153) |
| EX113 | P1 | Planifier la disponibilité du candidat | Une entrée avant libération est signalée | Groupée | [cases-people.test.mjs L251](../cases-people.test.mjs#L251) |
| EX114 | P1 | Comparer les candidatures sur critères déclarés | Les justificatifs bruts restent masqués | Groupée | [cases-people.test.mjs L215](../cases-people.test.mjs#L215) |
| EX115 | P1 | Recueillir la décision motivée | Un refus sans motif interne est rejeté | Groupée | [cases-people.test.mjs L105](../cases-people.test.mjs#L105) |
| EX116 | P1 | Gérer le désistement | La place suivante est proposée sans signature automatique | Groupée | [cases-people.test.mjs L215](../cases-people.test.mjs#L215) |
| EX117 | P1 | Réserver temporairement une unité | Deux admissions simultanées ne peuvent la verrouiller | Groupée | [cases-people.test.mjs L153](../cases-people.test.mjs#L153) |
| EX118 | P1 | Convertir en bail | La conversion répétée renvoie au même brouillon | Groupée | [cases-people.test.mjs L251](../cases-people.test.mjs#L251) |
| EX119 | P1 | Remplacer un colocataire | L’ancien reste dans les périodes antérieures | Individuelle | [cases-people.test.mjs L234](../cases-people.test.mjs#L234) |
| EX120 | P1 | Clore les dossiers non retenus | La conservation suit la politique liée à la candidature | Groupée | [cases-people.test.mjs L215](../cases-people.test.mjs#L215) |

## Patrimoine bâti et unités · EX121 à EX140

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX121 | P2 | Structurer site, bâtiment, niveau et porte | Deux portes 01 de bâtiments différents coexistent | Groupée | [cases-property.test.mjs L221](../cases-property.test.mjs#L221) |
| EX122 | P2 | Gérer une cour commune | Les logements partagent une entrée identifiée | Groupée | [cases-property.test.mjs L221](../cases-property.test.mjs#L221) |
| EX123 | P2 | Décrire une villa basse | La fiche fonctionne sans étage | Groupée | [cases-property.test.mjs L221](../cases-property.test.mjs#L221) |
| EX124 | P2 | Distinguer magasins et bureaux | Les champs commerciaux ne polluent pas la villa | Groupée | [cases-property.test.mjs L221](../cases-property.test.mjs#L221) |
| EX125 | P2 | Associer une dépendance | Un garage inclus ne ressort pas comme libre | Groupée | [cases-property.test.mjs L221](../cases-property.test.mjs#L221) |
| EX126 | P2 | Louer un parking séparément | Son échéancier est indépendant du logement | Groupée | [cases-property.test.mjs L221](../cases-property.test.mjs#L221) |
| EX127 | P2 | Détailler les pièces et sanitaires | Les toilettes séparées ne gonflent pas le nombre de chambres | Groupée | [cases-property.test.mjs L28](../cases-property.test.mjs#L28) |
| EX128 | P2 | Distinguer surfaces bâtie et habitable | Le rapport indique la base utilisée | Groupée | [cases-property.test.mjs L28](../cases-property.test.mjs#L28) |
| EX129 | P2 | Tracer les équipements meublés | Un appareil possède un numéro d’inventaire | Groupée | [cases-property.test.mjs L40](../cases-property.test.mjs#L40) |
| EX130 | P2 | Partager un compteur CIE | Deux logements peuvent dépendre du même compteur principal | Groupée | [cases-property.test.mjs L173](../cases-property.test.mjs#L173) |
| EX131 | P2 | Identifier un compteur SODECI | Un remplacement conserve le dernier index de l’ancien | Groupée | [cases-property.test.mjs L173](../cases-property.test.mjs#L173) |
| EX132 | P2 | Déclarer une alimentation autonome | Le forage apparaît sans contrat réseau | Groupée | [cases-property.test.mjs L173](../cases-property.test.mjs#L173) |
| EX133 | P2 | Suivre la vidange de fosse | La prochaine échéance suit la dernière intervention | Groupée | [cases-property.test.mjs L40](../cases-property.test.mjs#L40) |
| EX134 | P2 | Qualifier l’accès en saison des pluies | La fiche visite indique la date du constat | Groupée | [cases-property.test.mjs L40](../cases-property.test.mjs#L40) |
| EX135 | P2 | Signaler une zone exposée aux eaux | Le signalement ne vaut pas expertise officielle | Groupée | [cases-property.test.mjs L40](../cases-property.test.mjs#L40) |
| EX136 | P2 | Bloquer pour travaux | Une période fermée est exclue des disponibilités | Groupée | [cases-property.test.mjs L208](../cases-property.test.mjs#L208) · [integration.test.mjs L1348](../integration.test.mjs#L1348) |
| EX137 | P2 | Anticiper la vacance | Un préavis crée une date prévisionnelle distincte | Groupée | [cases-property.test.mjs L234](../cases-property.test.mjs#L234) |
| EX138 | P2 | Fusionner deux locaux | Les anciens contrats restent liés aux anciennes portes | Individuelle | [property-merge.test.mjs L37](../property-merge.test.mjs#L37) · [cases-property.test.mjs L143](../cases-property.test.mjs#L143) · [integration.test.mjs L1406](../integration.test.mjs#L1406) |
| EX139 | P2 | Scinder une unité bâtie | La surface non répartie déclenche une alerte | Groupée | [cases-property.test.mjs L28](../cases-property.test.mjs#L28) |
| EX140 | P2 | Calculer la vacance en jours | Les périodes de travaux sont isolées dans le rapport | Groupée | [cases-property.test.mjs L52](../cases-property.test.mjs#L52) |

## Identification des terrains · EX141 à EX160

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX141 | P1 | Qualifier le régime présumé | Un régime inconnu bloque la mise en vente | Groupée | [land-rules.test.mjs L9](../land-rules.test.mjs#L9) · [cases-land.test.mjs L22](../cases-land.test.mjs#L22) |
| EX142 | P1 | Hiérarchiser la localisation | La commune reste distincte du village | Groupée | [cases-land.test.mjs L230](../cases-land.test.mjs#L230) |
| EX143 | P1 | Enregistrer les anciens toponymes | La recherche retrouve les deux noms | Individuelle | [cases-land.test.mjs L259](../cases-land.test.mjs#L259) |
| EX144 | P1 | Saisir la référence cadastrale | Les zéros initiaux subsistent à l’export | Groupée | [cases-land.test.mjs L22](../cases-land.test.mjs#L22) |
| EX145 | P1 | Indexer l’IDUFCI communiqué | Un doublon dans l’organisation déclenche une enquête | Groupée | [cases-land.test.mjs L22](../cases-land.test.mjs#L22) |
| EX146 | P1 | Distinguer titre mère et titre individuel | Le titre mère ne qualifie pas chaque lot | Groupée | [cases-land.test.mjs L22](../cases-land.test.mjs#L22) |
| EX147 | P1 | Tracer la provenance du terrain | Chaque acquisition renvoie à sa pièce source | Groupée | [cases-land.test.mjs L22](../cases-land.test.mjs#L22) |
| EX148 | P1 | Reconstituer les détenteurs successifs | Une rupture chronologique est signalée | Groupée | [cases-land.test.mjs L22](../cases-land.test.mjs#L22) |
| EX149 | P1 | Décrire les quatre limites | Un voisin inconnu reste explicitement indéterminé | Groupée | [cases-land.test.mjs L22](../cases-land.test.mjs#L22) |
| EX150 | P1 | Identifier les occupations constatées | Une construction occupée déclenche une visite | Groupée | [cases-land.test.mjs L22](../cases-land.test.mjs#L22) |
| EX151 | P1 | Localiser les emprises publiques | La zone recoupée sort du disponible provisoire | Groupée | [cases-land.test.mjs L33](../cases-land.test.mjs#L33) |
| EX152 | P1 | Décrire les servitudes de passage | Le tracé indique le bénéficiaire déclaré | Groupée | [cases-land.test.mjs L22](../cases-land.test.mjs#L22) |
| EX153 | P1 | Convertir hectares, ares et centiares | 1 ha 2 a 3 ca donne 10 203 m² | Groupée | [cases-land.test.mjs L33](../cases-land.test.mjs#L33) |
| EX154 | P1 | Conserver la surface figurant à l’acte | Une mesure terrain ne l’écrase pas | Groupée | [cases-land.test.mjs L33](../cases-land.test.mjs#L33) |
| EX155 | P1 | Calculer l’écart relatif | 495 contre 500 m² affiche −1 % | Groupée | [cases-land.test.mjs L33](../cases-land.test.mjs#L33) |
| EX156 | P1 | Fixer un seuil de revue | Un écart absolu de 3 % dépasse un seuil de 2 % | Groupée | [cases-land.test.mjs L33](../cases-land.test.mjs#L33) |
| EX157 | P1 | Détecter les références concurrentes | Deux vendeurs pour la même parcelle déclenchent un gel | Groupée | [cases-land.test.mjs L22](../cases-land.test.mjs#L22) |
| EX158 | P1 | Rattacher les améliorations au sol | La clôture est valorisée séparément | Groupée | [cases-land.test.mjs L33](../cases-land.test.mjs#L33) |
| EX159 | P1 | Évaluer au mètre carré | 500 m² à 15 000 donnent 7 500 000 FCFA | Groupée | [cases-land.test.mjs L33](../cases-land.test.mjs#L33) |
| EX160 | P1 | Produire la fiche de reconnaissance | Les données non vérifiées portent leur statut | Groupée | [cases-land.test.mjs L230](../cases-land.test.mjs#L230) |

## Foncier urbain et formalités · EX161 à EX180

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX161 | P1 | Orienter le dossier selon la date du lotissement | Une date inconnue exige une revue manuelle | Groupée | [cases-land.test.mjs L43](../cases-land.test.mjs#L43) |
| EX162 | P1 | Archiver la décision d’approbation | Le périmètre et la référence sont consultables | Groupée | [cases-land.test.mjs L43](../cases-land.test.mjs#L43) |
| EX163 | P1 | Comparer plan présenté et plan approuvé | Un îlot absent bloque la diffusion | Groupée | [cases-land.test.mjs L43](../cases-land.test.mjs#L43) |
| EX164 | P1 | Consigner une consultation SIGFU | Date, requête et résultat restent liés | Groupée | [cases-land.test.mjs L43](../cases-land.test.mjs#L43) |
| EX165 | P1 | Traiter une recherche infructueuse | Une absence de résultat ne valide aucun droit | Groupée | [cases-land.test.mjs L43](../cases-land.test.mjs#L43) |
| EX166 | P1 | Enregistrer une attestation villageoise ancienne | Elle conserve son intitulé original | Groupée | [cases-land.test.mjs L116](../cases-land.test.mjs#L116) |
| EX167 | P1 | Identifier l’ADU | Son bénéficiaire est comparé au déclarant | Groupée | [cases-land.test.mjs L43](../cases-land.test.mjs#L43) |
| EX168 | P1 | Contrôler la concordance ADU et lot | Un numéro différent suspend le dossier | Groupée | [cases-land.test.mjs L43](../cases-land.test.mjs#L43) |
| EX169 | P1 | Distinguer demande et délivrance d’ACD | Un récépissé ne produit aucun statut délivré | Groupée | [cases-land.test.mjs L50](../cases-land.test.mjs#L50) |
| EX170 | P1 | Tenir le registre des dépôts | Le numéro de dépôt retrouve le dossier | Groupée | [cases-land.test.mjs L116](../cases-land.test.mjs#L116) |
| EX171 | P1 | Suivre les compléments administratifs | Une pièce rejetée rouvre la demande | Groupée | [cases-land.test.mjs L116](../cases-land.test.mjs#L116) |
| EX172 | P1 | Enregistrer l’ACD présenté | Le titulaire et la date restent soumis au contrôle | Groupée | [cases-land.test.mjs L50](../cases-land.test.mjs#L50) |
| EX173 | P1 | Rapprocher l’acte et la parcelle | Une surface divergente nécessite un avis | Groupée | [cases-land.test.mjs L50](../cases-land.test.mjs#L50) |
| EX174 | P1 | Demander un état foncier | Le retour attendu figure dans les tâches | Groupée | [cases-land.test.mjs L116](../cases-land.test.mjs#L116) |
| EX175 | P1 | Examiner les charges inscrites | Une sûreté signalée empêche le visa simple | Groupée | [cases-land.test.mjs L50](../cases-land.test.mjs#L50) |
| EX176 | P1 | Tracer une mainlevée | La restriction demeure avant examen de la preuve | Groupée | [cases-land.test.mjs L50](../cases-land.test.mjs#L50) |
| EX177 | P1 | Préparer la mutation | La liste des parties reprend les signataires validés | Individuelle | [cases-land.test.mjs L129](../cases-land.test.mjs#L129) · [land-transfer.test.mjs L86](../land-transfer.test.mjs#L86) |
| EX178 | P1 | Suivre la formalité de publicité | Le dépôt reste distinct de l’accomplissement | Groupée | [cases-land.test.mjs L50](../cases-land.test.mjs#L50) |
| EX179 | P1 | Consigner une confirmation de mutation | Le nouveau titulaire est daté et sourcé | Individuelle | [land-transfer.test.mjs L60](../land-transfer.test.mjs#L60) · [cases-land.test.mjs L50](../cases-land.test.mjs#L50) |
| EX180 | P1 | Éditer le dossier de contrôle urbain | Le rapport sépare copies, constats et réserves | Individuelle | [cases-land.test.mjs L240](../cases-land.test.mjs#L240) |

## Foncier rural et droits coutumiers · EX181 à EX200

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX181 | P2 | Distinguer certificat individuel et collectif | Le collectif accepte plusieurs membres | Groupée | [cases-land.test.mjs L276](../cases-land.test.mjs#L276) |
| EX182 | P2 | Identifier le groupement demandeur | La liste datée accompagne la demande | Groupée | [cases-land.test.mjs L276](../cases-land.test.mjs#L276) |
| EX183 | P2 | Tracer les droits revendiqués | Deux prétentions restent visibles sans arbitrage automatique | Groupée | [cases-land.test.mjs L197](../cases-land.test.mjs#L197) |
| EX184 | P2 | Référencer le territoire villageois | Une limite incertaine est signalée | Groupée | [cases-land.test.mjs L276](../cases-land.test.mjs#L276) |
| EX185 | P2 | Identifier les exploitants effectifs | Un exploitant ne devient pas propriétaire | Groupée | [cases-land.test.mjs L276](../cases-land.test.mjs#L276) |
| EX186 | P2 | Recenser les cultures pérennes | La surface cultivée est ventilée par espèce | Groupée | [cases-land.test.mjs L310](../cases-land.test.mjs#L310) |
| EX187 | P2 | Documenter les accords d’usage | Le droit saisonnier porte ses dates | Groupée | [cases-land.test.mjs L310](../cases-land.test.mjs#L310) |
| EX188 | P2 | Suivre un contrat agraire | La part de récolte reste distincte du loyer | Groupée | [cases-land.test.mjs L310](../cases-land.test.mjs#L310) |
| EX189 | P2 | Ouvrir une enquête foncière | La référence de demande précède le résultat | Groupée | [cases-land.test.mjs L197](../cases-land.test.mjs#L197) |
| EX190 | P2 | Associer les intervenants de l’enquête | La qualité de chaque intervenant est affichée | Groupée | [cases-land.test.mjs L197](../cases-land.test.mjs#L197) |
| EX191 | P2 | Organiser la reconnaissance contradictoire | Chaque riverain possède un état de présence | Groupée | [cases-land.test.mjs L197](../cases-land.test.mjs#L197) |
| EX192 | P2 | Archiver les procès-verbaux | Une version non signée reste provisoire | Groupée | [cases-land.test.mjs L197](../cases-land.test.mjs#L197) |
| EX193 | P2 | Consigner la publicité de l’enquête | Les dates réelles remplacent les prévisions | Groupée | [cases-land.test.mjs L197](../cases-land.test.mjs#L197) |
| EX194 | P2 | Recevoir les oppositions | Une opposition ouverte empêche le feu vert interne | Groupée | [cases-land.test.mjs L298](../cases-land.test.mjs#L298) |
| EX195 | P2 | Tracer les conciliations | Un accord partiel laisse le solde en litige | Groupée | [cases-land.test.mjs L298](../cases-land.test.mjs#L298) |
| EX196 | P2 | Enregistrer le certificat foncier | Le certificat ne devient jamais un ACD | Groupée | [cases-land.test.mjs L276](../cases-land.test.mjs#L276) |
| EX197 | P2 | Comparer membres et titulaires | Une omission déclenche une demande de vérification | Groupée | [cases-land.test.mjs L276](../cases-land.test.mjs#L276) |
| EX198 | P2 | Suivre l’immatriculation séparément | Un certificat seul ne clôt pas cette étape | Groupée | [cases-land.test.mjs L276](../cases-land.test.mjs#L276) |
| EX199 | P2 | Examiner l’éligibilité de l’opération | Sans avis compétent la cession reste suspendue | Individuelle | [test-scanner-browser.cjs L49](../scripts/test-scanner-browser.cjs#L49) · [cases-land.test.mjs L276](../cases-land.test.mjs#L276) |
| EX200 | P2 | Préparer un dossier pour l’interlocuteur rural | Les pièces urbaines non pertinentes sont exclues | Groupée | [cases-land.test.mjs L197](../cases-land.test.mjs#L197) |

## Cartographie et bornage · EX201 à EX220

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX201 | P2 | Capturer un point GPS | Le rayon de précision est visible | Groupée | [survey.test.mjs L32](../survey.test.mjs#L32) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX202 | P2 | Saisir les coordonnées projetées | Le système de référence est obligatoire | Groupée | [cases-land.test.mjs L64](../cases-land.test.mjs#L64) · [survey.test.mjs L87](../survey.test.mjs#L87) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX203 | P2 | Importer un contour GeoJSON | Un anneau non fermé est signalé | Groupée | [survey.test.mjs L12](../survey.test.mjs#L12) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX204 | P2 | Charger un fichier KML | Les objets incompatibles figurent au rapport | Individuelle | [survey.test.mjs L24](../survey.test.mjs#L24) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX205 | P2 | Transformer les coordonnées | Les valeurs sources restent consultables | Groupée | [survey.test.mjs L32](../survey.test.mjs#L32) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX206 | P2 | Repérer les axes inversés | Un point hors zone attendue exige confirmation | Groupée | [survey.test.mjs L12](../survey.test.mjs#L12) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX207 | P2 | Numéroter les bornes | Deux bornes du même relevé ne partagent pas un code | Groupée | [cases-land.test.mjs L64](../cases-land.test.mjs#L64) · [survey.test.mjs L87](../survey.test.mjs#L87) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX208 | P2 | Calculer les distances de côtés | Chaque longueur est exprimée en mètres | Groupée | [cases-land.test.mjs L64](../cases-land.test.mjs#L64) · [survey.test.mjs L87](../survey.test.mjs#L87) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX209 | P2 | Calculer l’aire projetée | Un rectangle de 20 sur 25 m donne 500 m² | Groupée | [cases-land.test.mjs L64](../cases-land.test.mjs#L64) · [survey.test.mjs L87](../survey.test.mjs#L87) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX210 | P2 | Détecter un contour croisé | Un polygone en papillon est refusé | Groupée | [cases-land.test.mjs L64](../cases-land.test.mjs#L64) · [survey.test.mjs L87](../survey.test.mjs#L87) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX211 | P2 | Identifier les chevauchements | Une frontière commune seule ne déclenche aucun conflit | Individuelle | [survey.test.mjs L42](../survey.test.mjs#L42) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX212 | P2 | Vérifier l’inclusion dans la parcelle mère | Une saillie hors limite est quantifiée | Groupée | [survey.test.mjs L49](../survey.test.mjs#L49) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX213 | P2 | Mesurer les vides entre lots | Les espaces non classés apparaissent sur le plan | Groupée | [survey.test.mjs L49](../survey.test.mjs#L49) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX214 | P2 | Photographier une borne | Le cliché est rattaché au sommet choisi | Groupée | [survey.test.mjs L57](../survey.test.mjs#L57) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX215 | P2 | Déclarer une borne disparue | Une tâche de réimplantation est créée | Groupée | [survey.test.mjs L57](../survey.test.mjs#L57) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX216 | P2 | Comparer deux campagnes | Les bornes déplacées affichent leur écart | Groupée | [survey.test.mjs L57](../survey.test.mjs#L57) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX217 | P2 | Valider un relevé professionnel | Une capture mobile reste indicative avant visa | Groupée | [cases-land.test.mjs L64](../cases-land.test.mjs#L64) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX218 | P2 | Afficher un fond local autorisé | Le contour reste visible sans Internet | Groupée | [survey.test.mjs L71](../survey.test.mjs#L71) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX219 | P2 | Générer un plan de repérage | Échelle, nord, date et mention indicative figurent ensemble | Groupée | [survey.test.mjs L114](../survey.test.mjs#L114) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX220 | P2 | Anonymiser une carte publique | Les noms des détenteurs sont absents des métadonnées | Groupée | [survey.test.mjs L114](../survey.test.mjs#L114) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |

## Montage du lotissement · EX221 à EX240

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX221 | P1 | Enregistrer une convention d’aménagement | Les obligations sont ventilées par partie | Groupée | [cases-land.test.mjs L74](../cases-land.test.mjs#L74) |
| EX222 | P1 | Associer plusieurs titres sources | Chaque emprise conserve son origine | Individuelle | [cases-land.test.mjs L136](../cases-land.test.mjs#L136) |
| EX223 | P1 | Délimiter des tranches opérationnelles | Un lot appartient à une seule tranche active | Groupée | [stock-history.test.mjs L6](../stock-history.test.mjs#L6) |
| EX224 | P1 | Simuler plusieurs découpages | Le scénario alternatif ne modifie pas le stock | Groupée | [land-simulation.test.mjs L13](../land-simulation.test.mjs#L13) |
| EX225 | P1 | Budgéter les études | Les frais de géomètre sont isolés | Groupée | [cases-land.test.mjs L74](../cases-land.test.mjs#L74) |
| EX226 | P1 | Réserver les voies | La voirie est exclue des surfaces à vendre | Groupée | [land-rules.test.mjs L18](../land-rules.test.mjs#L18) · [cases-land.test.mjs L74](../cases-land.test.mjs#L74) |
| EX227 | P1 | Affecter les équipements collectifs | Une école réservée reste hors catalogue | Groupée | [land-rules.test.mjs L18](../land-rules.test.mjs#L18) · [cases-land.test.mjs L74](../cases-land.test.mjs#L74) |
| EX228 | P1 | Identifier les espaces verts | Une tentative de tarification est rejetée | Groupée | [land-rules.test.mjs L18](../land-rules.test.mjs#L18) · [cases-land.test.mjs L74](../cases-land.test.mjs#L74) |
| EX229 | P1 | Consolider les surfaces | Le bilan signale toute surface non affectée | Groupée | [land-rules.test.mjs L18](../land-rules.test.mjs#L18) · [cases-land.test.mjs L74](../cases-land.test.mjs#L74) |
| EX230 | P1 | Calculer le rendement parcellaire | 6 000 m² vendables sur 10 000 donnent 60 % | Groupée | [land-simulation.test.mjs L13](../land-simulation.test.mjs#L13) · [land-rules.test.mjs L18](../land-rules.test.mjs#L18) · [cases-land.test.mjs L74](../cases-land.test.mjs#L74) |
| EX231 | P1 | Définir les contributions en nature | Un apport de terrain reste distinct d’une avance | Groupée | [cases-land.test.mjs L74](../cases-land.test.mjs#L74) |
| EX232 | P1 | Simuler le partage de lots | Les écarts de valeur apparaissent par partenaire | Individuelle | [land-simulation.test.mjs L27](../land-simulation.test.mjs#L27) |
| EX233 | P1 | Soumettre un projet de plan | La version déposée devient immuable | Groupée | [cases-land.test.mjs L143](../cases-land.test.mjs#L143) |
| EX234 | P1 | Suivre les avis techniques | Une réserve ouverte est visible avant validation | Groupée | [cases-land.test.mjs L82](../cases-land.test.mjs#L82) |
| EX235 | P1 | Consigner un rejet de plan | La version refusée reste consultable | Groupée | [cases-land.test.mjs L143](../cases-land.test.mjs#L143) |
| EX236 | P1 | Versionner le plan rectificatif | Le rapport liste les lots impactés | Groupée | [cases-land.test.mjs L82](../cases-land.test.mjs#L82) |
| EX237 | P1 | Rattacher l’approbation à la bonne version | Une référence antérieure ne valide pas le nouveau plan | Groupée | [cases-land.test.mjs L82](../cases-land.test.mjs#L82) |
| EX238 | P1 | Publier le plan interne approuvé | Une seule version fait foi par tranche à une date | Groupée | [cases-land.test.mjs L82](../cases-land.test.mjs#L82) |
| EX239 | P1 | Bloquer une tranche litigieuse | Les autres tranches indépendantes restent exploitables | Groupée | [cases-land.test.mjs L82](../cases-land.test.mjs#L82) |
| EX240 | P1 | Établir un procès-verbal de fin de tranche | Les réserves non levées apparaissent en annexe | Individuelle | [cases-land.test.mjs L156](../cases-land.test.mjs#L156) |

## Îlots et stock de lots · EX241 à EX260

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX241 | P1 | Générer les îlots par série | Les codes réservés sont sautés | Groupée | [cases-land.test.mjs L89](../cases-land.test.mjs#L89) |
| EX242 | P1 | Importer un tableau de lots | Une ligne erronée indique son numéro et son motif | Individuelle | [integration.test.mjs L1267](../integration.test.mjs#L1267) · [lot-import.test.mjs L17](../lot-import.test.mjs#L17) |
| EX243 | P1 | Prévisualiser les créations en masse | La simulation ne modifie aucun stock | Individuelle | [land-simulation.test.mjs L41](../land-simulation.test.mjs#L41) · [lot-import.test.mjs L25](../lot-import.test.mjs#L25) · [cases-land.test.mjs L89](../cases-land.test.mjs#L89) |
| EX244 | P1 | Garantir la clé lotissement, îlot et lot | Le lot 12 peut exister dans deux îlots | Individuelle | [lot-import.test.mjs L34](../lot-import.test.mjs#L34) · [stock-history.test.mjs L6](../stock-history.test.mjs#L6) |
| EX245 | P1 | Gérer les suffixes bis et ter | 12 bis reste distinct de 12 | Groupée | [stock-history.test.mjs L6](../stock-history.test.mjs#L6) |
| EX246 | P1 | Classer les lots d’angle | Le filtre restitue les lots à double façade | Groupée | [cases-land.test.mjs L163](../cases-land.test.mjs#L163) |
| EX247 | P1 | Mesurer la façade utile | Une largeur insuffisante est signalée | Groupée | [cases-land.test.mjs L95](../cases-land.test.mjs#L95) |
| EX248 | P1 | Définir des usages admis | Une recherche commerciale écarte le résidentiel exclusif | Groupée | [cases-land.test.mjs L95](../cases-land.test.mjs#L95) |
| EX249 | P1 | Réserver les lots de compensation | Le commercial ne peut poser d’option publique | Groupée | [land-rules.test.mjs L23](../land-rules.test.mjs#L23) · [cases-land.test.mjs L95](../cases-land.test.mjs#L95) |
| EX250 | P1 | Allouer les lots aux partenaires | Une seconde attribution active est refusée | Groupée | [cases-land.test.mjs L95](../cases-land.test.mjs#L95) |
| EX251 | P1 | Numéroter après remaniement | L’ancienne référence retrouve le nouveau lot | Groupée | [cases-land.test.mjs L163](../cases-land.test.mjs#L163) |
| EX252 | P1 | Diviser un lot non engagé | Le parent devient inactif et référence ses enfants | Groupée | [cases-land.test.mjs L163](../cases-land.test.mjs#L163) |
| EX253 | P1 | Regrouper plusieurs lots libres | Les surfaces sources sont rapprochées du résultat | Groupée | [cases-land.test.mjs L95](../cases-land.test.mjs#L95) |
| EX254 | P1 | Protéger les lots déjà engagés | Une subdivision avec promesse active est refusée | Groupée | [cases-land.test.mjs L95](../cases-land.test.mjs#L95) |
| EX255 | P1 | Distinguer statut technique et commercial | Un lot libre mais bloqué reste invendable | Groupée | [land-rules.test.mjs L23](../land-rules.test.mjs#L23) · [stock-history.test.mjs L6](../stock-history.test.mjs#L6) · [cases-land.test.mjs L95](../cases-land.test.mjs#L95) |
| EX256 | P1 | Tarifer par catégorie | Le tarif de façade prime selon la grille validée | Groupée | [cases-land.test.mjs L95](../cases-land.test.mjs#L95) |
| EX257 | P1 | Dater les changements de grille | Une réservation ferme conserve son prix convenu | Individuelle | [cases-land.test.mjs L249](../cases-land.test.mjs#L249) · [stock-history.test.mjs L6](../stock-history.test.mjs#L6) |
| EX258 | P1 | Imprimer une fiche de lot par QR interne | Le code ouvre une fiche soumise aux droits | Individuelle | [lot-qr.test.mjs L30](../lot-qr.test.mjs#L30) |
| EX259 | P1 | Afficher la disponibilité par îlot | La somme des statuts exclusifs égale le stock actif | Individuelle | [cases-land.test.mjs L106](../cases-land.test.mjs#L106) |
| EX260 | P1 | Reconstituer le stock à date | Une vente postérieure ne modifie pas l’état demandé | Groupée | [stock-history.test.mjs L6](../stock-history.test.mjs#L6) |

## Viabilisation et travaux · EX261 à EX280

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX261 | P2 | Découper les travaux en tronçons | Chaque tronçon dessert une liste de lots | Groupée | [property-reports.test.mjs L74](../property-reports.test.mjs#L74) · [cases-property.test.mjs L61](../cases-property.test.mjs#L61) |
| EX262 | P2 | Suivre le débroussaillage | La surface exécutée ne dépasse pas la surface prévue sans visa | Groupée | [property-reports.test.mjs L74](../property-reports.test.mjs#L74) · [cases-property.test.mjs L61](../cases-property.test.mjs#L61) |
| EX263 | P2 | Mesurer le terrassement | Les volumes validés sont exprimés en m³ | Groupée | [property-reports.test.mjs L74](../property-reports.test.mjs#L74) · [cases-property.test.mjs L61](../cases-property.test.mjs#L61) |
| EX264 | P2 | Pointer les mètres de voirie | Deux attachements identiques ne doublent pas le cumul | Groupée | [property-reports.test.mjs L74](../property-reports.test.mjs#L74) · [cases-property.test.mjs L61](../cases-property.test.mjs#L61) |
| EX265 | P2 | Contrôler le drainage | Un défaut de caniveau ouvre une réserve localisée | Groupée | [property-reports.test.mjs L95](../property-reports.test.mjs#L95) · [cases-property.test.mjs L61](../cases-property.test.mjs#L61) |
| EX266 | P2 | Suivre l’adduction d’eau | Le réseau de rue ne vaut pas branchement individuel | Groupée | [property-reports.test.mjs L95](../property-reports.test.mjs#L95) · [cases-property.test.mjs L61](../cases-property.test.mjs#L61) |
| EX267 | P2 | Suivre l’électrification | La pose des poteaux ne vaut pas mise en service | Groupée | [property-reports.test.mjs L95](../property-reports.test.mjs#L95) · [cases-property.test.mjs L61](../cases-property.test.mjs#L61) |
| EX268 | P2 | Tracer les accès provisoires | Le chemin fermé disparaît des itinéraires proposés | Individuelle | [cases-property.test.mjs L161](../cases-property.test.mjs#L161) · [property-reports.test.mjs L113](../property-reports.test.mjs#L113) |
| EX269 | P2 | Planifier les dépendances de chantier | Une boucle entre tâches est refusée | Groupée | [cases-property.test.mjs L74](../cases-property.test.mjs#L74) · [property-reports.test.mjs L127](../property-reports.test.mjs#L127) |
| EX270 | P2 | Enregistrer un arrêt pour intempéries | Le retard imputé apparaît séparément | Groupée | [cases-property.test.mjs L74](../cases-property.test.mjs#L74) · [property-reports.test.mjs L127](../property-reports.test.mjs#L127) |
| EX271 | P2 | Comparer des devis à quantités égales | Les postes absents sont marqués non chiffrés | Groupée | [cases-property.test.mjs L74](../cases-property.test.mjs#L74) · [property-reports.test.mjs L127](../property-reports.test.mjs#L127) |
| EX272 | P2 | Attacher les ordres de service | Les travaux supplémentaires exigent une référence | Groupée | [property-reports.test.mjs L74](../property-reports.test.mjs#L74) · [cases-property.test.mjs L61](../cases-property.test.mjs#L61) |
| EX273 | P2 | Valider une situation de travaux | Le payable exclut le cumul déjà réglé | Groupée | [property-reports.test.mjs L138](../property-reports.test.mjs#L138) · [cases-property.test.mjs L79](../cases-property.test.mjs#L79) |
| EX274 | P2 | Calculer la retenue conventionnelle | 5 % sur 1 million donne 50 000 si convenu | Groupée | [property-reports.test.mjs L138](../property-reports.test.mjs#L138) · [cases-property.test.mjs L79](../cases-property.test.mjs#L79) |
| EX275 | P2 | Ventiler les coûts par surface | Deux lots de 300 et 600 reçoivent un et deux tiers | Groupée | [property-reports.test.mjs L154](../property-reports.test.mjs#L154) · [cases-property.test.mjs L79](../cases-property.test.mjs#L79) |
| EX276 | P2 | Réceptionner avec réserves | La réception provisoire n’efface aucun défaut | Groupée | [property-reports.test.mjs L95](../property-reports.test.mjs#L95) · [cases-property.test.mjs L61](../cases-property.test.mjs#L61) |
| EX277 | P2 | Lever une réserve de chantier | La preuve datée accompagne la levée | Groupée | [property-reports.test.mjs L95](../property-reports.test.mjs#L95) · [cases-property.test.mjs L61](../cases-property.test.mjs#L61) |
| EX278 | P2 | Libérer la retenue après visa | Le versement répété est refusé | Groupée | [property-reports.test.mjs L138](../property-reports.test.mjs#L138) · [cases-property.test.mjs L79](../cases-property.test.mjs#L79) |
| EX279 | P2 | Calculer le coût de revient par lot | Les coûts partagés ne sont comptés qu’une fois | Individuelle | [property-reports.test.mjs L165](../property-reports.test.mjs#L165) · [cases-property.test.mjs L79](../cases-property.test.mjs#L79) |
| EX280 | P2 | Publier l’avancement technique | Le rapport distingue mesuré, validé et payé | Individuelle | [property-reports.test.mjs L21](../property-reports.test.mjs#L21) |

## Prospection, annonces et visites · EX281 à EX300

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX281 | P2 | Identifier la source du contact | Un prospect WhatsApp conserve sa campagne d’origine | Groupée | [cases-sales.test.mjs L377](../cases-sales.test.mjs#L377) |
| EX282 | P2 | Rapprocher les demandes répétées | Deux messages alimentent une même opportunité | Groupée | [cases-sales.test.mjs L215](../cases-sales.test.mjs#L215) |
| EX283 | P2 | Qualifier le délai d’achat | Les demandes à moins de trente jours sont filtrables | Groupée | [cases-sales.test.mjs L279](../cases-sales.test.mjs#L279) |
| EX284 | P2 | Calculer le temps de première réponse | Le compteur exclut les fermetures configurées | Individuelle | [cases-sales.test.mjs L394](../cases-sales.test.mjs#L394) |
| EX285 | P2 | Créer une sélection privée | Le lien expiré ne révèle aucune fiche | Groupée | [cases-sales.test.mjs L224](../cases-sales.test.mjs#L224) · [integration.test.mjs L1348](../integration.test.mjs#L1348) |
| EX286 | P2 | Produire une annonce sans coordonnées privées | Le téléphone personnel du propriétaire est absent | Groupée | [cases-sales.test.mjs L224](../cases-sales.test.mjs#L224) |
| EX287 | P2 | Filigraner les photos diffusées | L’original demeure intact | Groupée | [cases-sales.test.mjs L260](../cases-sales.test.mjs#L260) |
| EX288 | P2 | Supprimer la géolocalisation publique des clichés | Les données GPS intégrées sont retirées | Groupée | [cases-sales.test.mjs L260](../cases-sales.test.mjs#L260) |
| EX289 | P2 | Comparer les prix par canal | Une divergence déclenche une correction proposée | Groupée | [cases-sales.test.mjs L401](../cases-sales.test.mjs#L401) |
| EX290 | P2 | Retirer les publications obsolètes | Un canal sans connecteur génère une tâche manuelle | Groupée | [cases-sales.test.mjs L279](../cases-sales.test.mjs#L279) |
| EX291 | P2 | Organiser une tournée de lots | Les étapes sont classées par secteur | Groupée | [cases-sales.test.mjs L279](../cases-sales.test.mjs#L279) |
| EX292 | P2 | Fixer un point de rencontre | Le repère est consultable sans carte | Groupée | [cases-sales.test.mjs L401](../cases-sales.test.mjs#L401) |
| EX293 | P2 | Réserver un véhicule de visite | Un chevauchement de créneaux est refusé | Groupée | [cases-sales.test.mjs L49](../cases-sales.test.mjs#L49) |
| EX294 | P2 | Préparer un bon de visite groupé | Chaque bien visité possède une ligne | Groupée | [cases-sales.test.mjs L234](../cases-sales.test.mjs#L234) |
| EX295 | P2 | Enregistrer une absence | Le rendez-vous manqué ne compte pas comme visite réalisée | Groupée | [cases-sales.test.mjs L49](../cases-sales.test.mjs#L49) |
| EX296 | P2 | Recueillir les observations terrain | Une photo contestée reste interne | Groupée | [cases-sales.test.mjs L234](../cases-sales.test.mjs#L234) |
| EX297 | P2 | Programmer une contre-visite | La seconde visite référence la première | Groupée | [cases-sales.test.mjs L49](../cases-sales.test.mjs#L49) |
| EX298 | P2 | Identifier les freins récurrents | Les refus pour accès difficile sont regroupés | Groupée | [cases-sales.test.mjs L401](../cases-sales.test.mjs#L401) |
| EX299 | P2 | Relancer sur baisse de prix | Seuls les candidats autorisés et concernés sont proposés | Individuelle | [cases-sales.test.mjs L243](../cases-sales.test.mjs#L243) |
| EX300 | P2 | Mesurer la conversion par apporteur | Un acheteur converti compte une fois par affaire | Groupée | [cases-sales.test.mjs L377](../cases-sales.test.mjs#L377) |

## Options et réservations · EX301 à EX320

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX301 | P1 | Contrôler l’éligibilité avant option | Un lot gelé ne peut être retenu | Groupée | [cases-sales.test.mjs L27](../cases-sales.test.mjs#L27) |
| EX302 | P1 | Poser une option atomique | Deux demandes concurrentes donnent un seul gagnant | Groupée | [cases-sales.test.mjs L27](../cases-sales.test.mjs#L27) |
| EX303 | P1 | Horodater selon le serveur | Changer l’heure du poste ne prolonge rien | Individuelle | [cases-sales.test.mjs L354](../cases-sales.test.mjs#L354) |
| EX304 | P1 | Fixer une échéance par programme | Le compte à rebours reprend le délai configuré | Groupée | [cases-sales.test.mjs L27](../cases-sales.test.mjs#L27) |
| EX305 | P1 | Limiter les options par acquéreur | Le dépassement exige un visa | Groupée | [cases-sales.test.mjs L27](../cases-sales.test.mjs#L27) |
| EX306 | P1 | Gérer la liste d’attente | Le premier inscrit reste prioritaire à rang égal | Groupée | [cases-sales.test.mjs L152](../cases-sales.test.mjs#L152) |
| EX307 | P1 | Notifier la prochaine expiration | Une relance donnée est produite une seule fois | Groupée | [cases-sales.test.mjs L152](../cases-sales.test.mjs#L152) |
| EX308 | P1 | Expirer automatiquement une option simple | À l’échéance le verrou sans engagement est libéré | Groupée | [cases-sales.test.mjs L40](../cases-sales.test.mjs#L40) |
| EX309 | P1 | Protéger une option avec fonds reçus | L’expiration déclenche une revue financière | Groupée | [cases-sales.test.mjs L40](../cases-sales.test.mjs#L40) |
| EX310 | P1 | Proroger avec justification | L’ancienne date demeure au journal | Groupée | [cases-sales.test.mjs L161](../cases-sales.test.mjs#L161) |
| EX311 | P1 | Figer les conditions proposées | Le changement de grille ne modifie pas l’offre signée | Groupée | [cases-sales.test.mjs L161](../cases-sales.test.mjs#L161) |
| EX312 | P1 | Enregistrer une réservation multi-lots | Un seul lot indisponible annule toute la commande groupée | Groupée | [cases-sales.test.mjs L290](../cases-sales.test.mjs#L290) |
| EX313 | P1 | Émettre une demande de règlement | Elle ne vaut pas reçu de paiement | Individuelle | [cases-sales.test.mjs L360](../cases-sales.test.mjs#L360) |
| EX314 | P1 | Confirmer une réservation sous conditions | Le seuil seul ne remplace pas la signature exigée | Groupée | [cases-sales.test.mjs L27](../cases-sales.test.mjs#L27) |
| EX315 | P1 | Substituer un lot avec accord | Le nouveau verrou précède la libération de l’ancien | Groupée | [cases-sales.test.mjs L173](../cases-sales.test.mjs#L173) |
| EX316 | P1 | Changer de bénéficiaire avec contrôle | Le payeur d’origine reste identifiable | Groupée | [cases-sales.test.mjs L173](../cases-sales.test.mjs#L173) |
| EX317 | P1 | Annuler à la demande du client | La décision de remboursement est distincte | Groupée | [cases-sales.test.mjs L115](../cases-sales.test.mjs#L115) |
| EX318 | P1 | Traiter une annulation par l’agence | Le motif et les montants concernés sont restitués | Groupée | [cases-sales.test.mjs L115](../cases-sales.test.mjs#L115) |
| EX319 | P1 | Transformer en dossier de vente | Le verrou persiste sans fenêtre de disponibilité | Groupée | [cases-sales.test.mjs L173](../cases-sales.test.mjs#L173) |
| EX320 | P1 | Réconcilier les verrous orphelins | Une incohérence met le lot en quarantaine | Groupée | [cases-sales.test.mjs L141](../cases-sales.test.mjs#L141) |

## Vente et suivi notarial · EX321 à EX340

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX321 | P1 | Enregistrer une offre écrite | La date limite est contrôlée | Groupée | [cases-sales.test.mjs L64](../cases-sales.test.mjs#L64) |
| EX322 | P1 | Gérer les contre-offres | La nouvelle proposition référence la précédente | Groupée | [cases-sales.test.mjs L64](../cases-sales.test.mjs#L64) |
| EX323 | P1 | Présenter les offres au mandant | Le tableau sépare prix net et délai de paiement | Groupée | [cases-sales.test.mjs L64](../cases-sales.test.mjs#L64) |
| EX324 | P1 | Archiver le consentement du vendeur | Une acceptation verbale n’est pas classée signée | Groupée | [cases-sales.test.mjs L64](../cases-sales.test.mjs#L64) |
| EX325 | P1 | Empêcher deux acceptations incompatibles | La deuxième opération échoue sans écriture partielle | Groupée | [cases-sales.test.mjs L64](../cases-sales.test.mjs#L64) |
| EX326 | P1 | Choisir un office notarial | Le contact vérifié figure au dossier | Individuelle | [cases-sales.test.mjs L371](../cases-sales.test.mjs#L371) |
| EX327 | P1 | Préparer un bordereau de transmission | Seules les pièces sélectionnées apparaissent | Groupée | [cases-sales.test.mjs L72](../cases-sales.test.mjs#L72) |
| EX328 | P1 | Tracer l’accusé de réception du notaire | Les pièces non reçues restent à traiter | Groupée | [cases-sales.test.mjs L299](../cases-sales.test.mjs#L299) |
| EX329 | P1 | Gérer une promesse sous conditions | Chaque condition possède responsable et échéance | Groupée | [cases-sales.test.mjs L72](../cases-sales.test.mjs#L72) |
| EX330 | P1 | Lever une condition suspensive | Une justification est exigée | Groupée | [cases-sales.test.mjs L72](../cases-sales.test.mjs#L72) |
| EX331 | P1 | Traiter la défaillance d’une condition | Le dossier passe en revue sans confiscation automatique | Groupée | [cases-sales.test.mjs L72](../cases-sales.test.mjs#L72) |
| EX332 | P1 | Ventiler le prix et les débours | Les estimations sont séparées des factures | Groupée | [cases-sales.test.mjs L84](../cases-sales.test.mjs#L84) |
| EX333 | P1 | Tracer les fonds détenus chez un tiers | Ils ne majorent pas la caisse de l’agence | Groupée | [cases-sales.test.mjs L84](../cases-sales.test.mjs#L84) |
| EX334 | P1 | Rapprocher le décompte notarial | Un écart de 1 FCFA reste explicite | Groupée | [cases-sales.test.mjs L84](../cases-sales.test.mjs#L84) |
| EX335 | P1 | Planifier la signature finale | Une procuration expirée déclenche une alerte bloquante | Groupée | [cases-sales.test.mjs L72](../cases-sales.test.mjs#L72) |
| EX336 | P1 | Enregistrer l’acte signé | La date et les parties sont comparées à la promesse | Groupée | [cases-sales.test.mjs L299](../cases-sales.test.mjs#L299) |
| EX337 | P1 | Distinguer vente signée et transfert confirmé | La signature seule ne clôt pas la mutation | Groupée | [land-transfer.test.mjs L40](../land-transfer.test.mjs#L40) · [cases-sales.test.mjs L72](../cases-sales.test.mjs#L72) |
| EX338 | P1 | Organiser la remise matérielle | Les clés et bornes remises figurent au procès-verbal | Groupée | [cases-sales.test.mjs L124](../cases-sales.test.mjs#L124) |
| EX339 | P1 | Calculer le solde vendeur | Les avances déjà reversées sont déduites | Groupée | [cases-sales.test.mjs L84](../cases-sales.test.mjs#L84) |
| EX340 | P1 | Clôturer la transaction | Les formalités obligatoires en attente empêchent la clôture | Groupée | [cases-sales.test.mjs L299](../cases-sales.test.mjs#L299) |

## Vente à tempérament · EX341 à EX360

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX341 | P1 | Déduire l’acompte confirmé | 10 millions moins 2 millions laissent 8 millions | Groupée | [cases-sales.test.mjs L90](../cases-sales.test.mjs#L90) |
| EX342 | P1 | Répartir le solde en mensualités | 100 000 sur trois termes finit par 33 334 après deux fois 33 333 | Groupée | [cases-sales.test.mjs L343](../cases-sales.test.mjs#L343) |
| EX343 | P1 | Créer des versements trimestriels | Quatre termes couvrent un an selon la date de départ | Groupée | [cases-sales.test.mjs L343](../cases-sales.test.mjs#L343) |
| EX344 | P1 | Prévoir des échéances saisonnières | Le calendrier accepte des dates de récolte irrégulières | Groupée | [cases-sales.test.mjs L343](../cases-sales.test.mjs#L343) |
| EX345 | P1 | Fixer une dernière échéance majorée | Le total reste égal au solde | Groupée | [cases-sales.test.mjs L343](../cases-sales.test.mjs#L343) |
| EX346 | P1 | Gérer le dernier jour du mois | Le 31 janvier mène au dernier jour de février selon option | Groupée | [cases-sales.test.mjs L343](../cases-sales.test.mjs#L343) |
| EX347 | P1 | Séparer principal et frais convenus | Le capital restant exclut les frais | Groupée | [cases-sales.test.mjs L90](../cases-sales.test.mjs#L90) |
| EX348 | P1 | Affecter un paiement partiel | 60 000 sur 100 000 laissent 40 000 | Groupée | [cases-sales.test.mjs L90](../cases-sales.test.mjs#L90) |
| EX349 | P1 | Ventiler un versement multi-lots | La somme affectée ne dépasse pas le reçu | Groupée | [cases-sales.test.mjs L107](../cases-sales.test.mjs#L107) |
| EX350 | P1 | Reporter un excédent | Le surplus demeure un crédit identifié | Groupée | [cases-sales.test.mjs L107](../cases-sales.test.mjs#L107) |
| EX351 | P1 | Anticiper plusieurs échéances | Les termes soldés ne génèrent plus de rappel | Groupée | [cases-sales.test.mjs L90](../cases-sales.test.mjs#L90) |
| EX352 | P1 | Simuler un remboursement anticipé | La simulation ne modifie pas les créances | Groupée | [cases-sales.test.mjs L90](../cases-sales.test.mjs#L90) |
| EX353 | P1 | Geler temporairement les appels | Les sommes dues restent consultables | Groupée | [cases-sales.test.mjs L90](../cases-sales.test.mjs#L90) |
| EX354 | P1 | Négocier un rééchelonnement | Les périodes déjà payées ne changent pas | Groupée | [cases-sales.test.mjs L183](../cases-sales.test.mjs#L183) |
| EX355 | P1 | Comparer les plans avant signature | Le nombre de termes et le coût total sont rapprochés | Groupée | [cases-sales.test.mjs L124](../cases-sales.test.mjs#L124) |
| EX356 | P1 | Activer un avenant financier | Les anciennes lignes futures deviennent inactives | Groupée | [cases-sales.test.mjs L183](../cases-sales.test.mjs#L183) |
| EX357 | P1 | Suivre le retard par contrat | La plus ancienne échéance ouverte détermine l’ancienneté | Groupée | [cases-sales.test.mjs L321](../cases-sales.test.mjs#L321) |
| EX358 | P1 | Valider une remise sur solde | La réduction possède sa propre écriture | Groupée | [cases-sales.test.mjs L183](../cases-sales.test.mjs#L183) |
| EX359 | P1 | Produire un relevé acquéreur | Le relevé détaille chaque imputation par lot | Groupée | [cases-sales.test.mjs L107](../cases-sales.test.mjs#L107) |
| EX360 | P1 | Solder financièrement une vente | Un reste nul ne déclenche aucun transfert de propriété | Groupée | [land-transfer.test.mjs L108](../land-transfer.test.mjs#L108) · [cases-sales.test.mjs L321](../cases-sales.test.mjs#L321) |

## Baux et occupation · EX361 à EX380

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX361 | P2 | Orienter habitation et usage professionnel | La règle habitation ne s’applique pas au commerce | Groupée | [cases-property.test.mjs L92](../cases-property.test.mjs#L92) |
| EX362 | P2 | Versionner les règles d’entrée | Un bail ancien garde sa version | Groupée | [cases-property.test.mjs L240](../cases-property.test.mjs#L240) |
| EX363 | P2 | Contrôler l’avance habitation | Trois mois sont refusés sous le profil plafonné à deux | Groupée | [cases-property.test.mjs L92](../cases-property.test.mjs#L92) |
| EX364 | P2 | Contrôler séparément le dépôt | Le plafond du dépôt est indépendant de l’avance | Groupée | [cases-property.test.mjs L92](../cases-property.test.mjs#L92) |
| EX365 | P2 | Décomposer les frais d’entrée | Chaque ligne indique bénéficiaire, base et justificatif | Groupée | [cases-property.test.mjs L183](../cases-property.test.mjs#L183) |
| EX366 | P2 | Contrôler la période couverte par l’avance | Le premier mois prépayé ne revient pas à payer | Groupée | [cases-property.test.mjs L240](../cases-property.test.mjs#L240) |
| EX367 | P2 | Gérer une franchise de loyer | Les charges maintenues restent exigibles | Groupée | [cases-property.test.mjs L240](../cases-property.test.mjs#L240) |
| EX368 | P2 | Proratiser le premier mois | 15 jours sur 30 à 120 000 donnent 60 000 | Groupée | [cases-property.test.mjs L240](../cases-property.test.mjs#L240) |
| EX369 | P2 | Générer les appels à date fixe | Deux exécutions créent un seul terme par période | Groupée | [cases-property.test.mjs L240](../cases-property.test.mjs#L240) |
| EX370 | P2 | Suivre l’enregistrement du contrat | Le reçu administratif est distinct de la signature | Groupée | [cases-property.test.mjs L107](../cases-property.test.mjs#L107) |
| EX371 | P2 | Planifier la révision autorisée | Une date prématurée bloque l’application | Groupée | [cases-property.test.mjs L107](../cases-property.test.mjs#L107) |
| EX372 | P2 | Préparer un avenant de loyer | Le nouveau montant commence à la date convenue | Groupée | [cases-property.test.mjs L240](../cases-property.test.mjs#L240) |
| EX373 | P2 | Gérer un changement de bailleur | Les loyers passés restent attribués selon l’historique | Individuelle | [cases-property.test.mjs L253](../cases-property.test.mjs#L253) · [owner-transfer.test.mjs L32](../owner-transfer.test.mjs#L32) · [integration.test.mjs L1406](../integration.test.mjs#L1406) |
| EX374 | P2 | Documenter une sous-location | Le contrôle de l’autorisation reste visible | Groupée | [cases-property.test.mjs L107](../cases-property.test.mjs#L107) |
| EX375 | P2 | Tracer les observations contradictoires d’entrée | Chaque partie conserve sa réserve | Groupée | [cases-property.test.mjs L107](../cases-property.test.mjs#L107) |
| EX376 | P2 | Comparer les index d’entrée et de sortie | Un recul inexpliqué exige vérification | Groupée | [cases-property.test.mjs L107](../cases-property.test.mjs#L107) |
| EX377 | P2 | Enregistrer un congé reçu | La date de réception est distincte de la date de départ | Groupée | [cases-property.test.mjs L234](../cases-property.test.mjs#L234) |
| EX378 | P2 | Distinguer usure et dommage imputé | Une usure admise ne réduit pas le dépôt | Groupée | [cases-property.test.mjs L114](../cases-property.test.mjs#L114) |
| EX379 | P2 | Justifier les retenues de sortie | Une ligne sans preuve reste en attente | Groupée | [cases-property.test.mjs L114](../cases-property.test.mjs#L114) |
| EX380 | P2 | Restituer le dépôt par fractions | Deux restitutions ne dépassent pas le disponible | Groupée | [cases-property.test.mjs L114](../cases-property.test.mjs#L114) |

## Charges et interventions · EX381 à EX400

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX381 | P2 | Relever les sous-compteurs | Une période déjà saisie est signalée | Groupée | [cases-property.test.mjs L121](../cases-property.test.mjs#L121) |
| EX382 | P2 | Calculer la consommation commune | 1 000 unités moins 850 privatives donnent 150 communes | Groupée | [cases-property.test.mjs L121](../cases-property.test.mjs#L121) |
| EX383 | P2 | Signaler une fuite probable | Un écart hors seuil crée une inspection | Groupée | [cases-property.test.mjs L121](../cases-property.test.mjs#L121) |
| EX384 | P2 | Répartir les charges par jours occupés | Une occupation partielle reçoit sa fraction | Groupée | [cases-property.test.mjs L264](../cases-property.test.mjs#L264) |
| EX385 | P2 | Isoler la part des logements vacants | La somme n’est pas reportée silencieusement aux voisins | Groupée | [cases-property.test.mjs L264](../cases-property.test.mjs#L264) |
| EX386 | P2 | Régulariser les provisions | Une provision excédentaire crée un crédit | Groupée | [cases-property.test.mjs L121](../cases-property.test.mjs#L121) |
| EX387 | P2 | Rattacher la facture de gardiennage | Seuls les bâtiments desservis participent | Groupée | [cases-property.test.mjs L121](../cases-property.test.mjs#L121) |
| EX388 | P2 | Déclarer une panne depuis le dossier locataire | La demande reprend la bonne porte | Groupée | [cases-property.test.mjs L264](../cases-property.test.mjs#L264) |
| EX389 | P2 | Qualifier une intervention urgente | Le délai cible suit le niveau choisi | Groupée | [cases-property.test.mjs L264](../cases-property.test.mjs#L264) |
| EX390 | P2 | Obtenir l’accès au logement | Le créneau accepté est archivé | Groupée | [cases-property.test.mjs L264](../cases-property.test.mjs#L264) |
| EX391 | P2 | Contrôler le budget du mandat | Le dépassement attend l’accord du bailleur | Groupée | [cases-property.test.mjs L199](../cases-property.test.mjs#L199) |
| EX392 | P2 | Gérer une avance fournisseur | Le règlement final en tient compte | Groupée | [cases-property.test.mjs L199](../cases-property.test.mjs#L199) |
| EX393 | P2 | Constater le service fait | Une intervention refusée ne passe pas au paiement ordinaire | Groupée | [cases-property.test.mjs L199](../cases-property.test.mjs#L199) |
| EX394 | P2 | Refacturer selon responsabilité validée | Un montant contesté reste séparé | Groupée | [cases-property.test.mjs L199](../cases-property.test.mjs#L199) |
| EX395 | P2 | Réouvrir sous garantie | Le nouveau ticket référence l’intervention initiale | Groupée | [cases-property.test.mjs L199](../cases-property.test.mjs#L199) |
| EX396 | P2 | Déclarer un sinistre commun | Plusieurs logements partagent un événement | Groupée | [cases-property.test.mjs L130](../cases-property.test.mjs#L130) |
| EX397 | P2 | Suivre le passage de l’expert | Le rapport attendu reste dans la file | Groupée | [cases-property.test.mjs L130](../cases-property.test.mjs#L130) |
| EX398 | P2 | Rapprocher une indemnité | Le reste non couvert est chiffré | Groupée | [cases-property.test.mjs L130](../cases-property.test.mjs#L130) |
| EX399 | P2 | Évaluer la durée d’indisponibilité | Deux fermetures superposées ne doublent pas les jours | Groupée | [property-reports.test.mjs L44](../property-reports.test.mjs#L44) · [cases-property.test.mjs L52](../cases-property.test.mjs#L52) |
| EX400 | P2 | Éditer le carnet d’entretien | Le document exclut les données privées des occupants | Individuelle | [property-reports.test.mjs L7](../property-reports.test.mjs#L7) |

## Caisse et Mobile Money · EX401 à EX420

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX401 | P1 | Ouvrir une session par guichet | Une seconde ouverture simultanée est refusée | Individuelle | [logis-domain.test.mjs L190](../logis-domain.test.mjs#L190) |
| EX402 | P1 | Compter les espèces par coupure | Trois billets de 10 000 donnent 30 000 | Groupée | [cases-finance.test.mjs L17](../cases-finance.test.mjs#L17) |
| EX403 | P1 | Distinguer Wave, Orange, MTN et Moov | Le journal filtre chaque opérateur séparément | Groupée | [logis-domain.test.mjs L245](../logis-domain.test.mjs#L245) · [cases-finance.test.mjs L168](../cases-finance.test.mjs#L168) |
| EX404 | P1 | Identifier le portefeuille marchand | La référence inclut le compte de collecte | Groupée | [logis-domain.test.mjs L245](../logis-domain.test.mjs#L245) · [cases-finance.test.mjs L168](../cases-finance.test.mjs#L168) |
| EX405 | P1 | Importer un relevé opérateur | Le rechargement du fichier ne double aucun flux | Groupée | [logis-domain.test.mjs L245](../logis-domain.test.mjs#L245) · [cases-finance.test.mjs L168](../cases-finance.test.mjs#L168) |
| EX406 | P1 | Associer un justificatif client | Une capture seule ne confirme aucun paiement | Groupée | [cases-finance.test.mjs L27](../cases-finance.test.mjs#L27) |
| EX407 | P1 | Traiter un retour opérateur authentifié | Un événement invalide reste sans effet financier | Groupée | [logis-domain.test.mjs L245](../logis-domain.test.mjs#L245) · [cases-finance.test.mjs L168](../cases-finance.test.mjs#L168) |
| EX408 | P1 | Ignorer un retour dupliqué | Le reçu initial est retrouvé sans nouvelle écriture | Groupée | [logis-domain.test.mjs L245](../logis-domain.test.mjs#L245) · [cases-finance.test.mjs L168](../cases-finance.test.mjs#L168) |
| EX409 | P1 | Traiter un retour tardif | Une option expirée n’est pas réactivée automatiquement | Groupée | [logis-domain.test.mjs L245](../logis-domain.test.mjs#L245) · [cases-finance.test.mjs L168](../cases-finance.test.mjs#L168) |
| EX410 | P1 | Comparer montant attendu et reçu | Un écart passe en rapprochement manuel | Groupée | [cases-finance.test.mjs L27](../cases-finance.test.mjs#L27) |
| EX411 | P1 | Isoler les frais opérateur | Le net crédité et le brut client restent distincts | Groupée | [logis-domain.test.mjs L245](../logis-domain.test.mjs#L245) · [cases-finance.test.mjs L168](../cases-finance.test.mjs#L168) |
| EX412 | P1 | Enregistrer un chèque en attente | La remise ne vaut pas encaissement définitif | Groupée | [cases-finance.test.mjs L27](../cases-finance.test.mjs#L27) |
| EX413 | P1 | Traiter un chèque rejeté | La créance correspondante est rouverte si nécessaire | Individuelle | [cases-finance.test.mjs L194](../cases-finance.test.mjs#L194) |
| EX414 | P1 | Rapprocher un virement sans référence | Deux candidats possibles empêchent l’imputation automatique | Groupée | [cases-finance.test.mjs L27](../cases-finance.test.mjs#L27) |
| EX415 | P1 | Émettre un reçu numéroté | Le numéro reste unique après nouvelle tentative | Groupée | [logis-domain.test.mjs L212](../logis-domain.test.mjs#L212) |
| EX416 | P1 | Réimprimer avec mention duplicata | Le journal de caisse reste inchangé | Individuelle | [test-documents-browser.cjs L64](../scripts/test-documents-browser.cjs#L64) |
| EX417 | P1 | Enregistrer une remise en banque | Le transfert ne crée aucun revenu | Groupée | [cases-finance.test.mjs L119](../cases-finance.test.mjs#L119) |
| EX418 | P1 | Contrôler l’écart de fermeture | Le comptage inférieur de 5 000 affiche −5 000 | Groupée | [cases-finance.test.mjs L17](../cases-finance.test.mjs#L17) · [logis-domain.test.mjs L284](../logis-domain.test.mjs#L284) |
| EX419 | P1 | Contrepasser après clôture | Le reçu initial demeure dans la période close | Groupée | [cases-finance.test.mjs L119](../cases-finance.test.mjs#L119) |
| EX420 | P1 | Rembourser par canal vérifié | Le cumul ne dépasse pas le crédit remboursable | Groupée | [cases-finance.test.mjs L119](../cases-finance.test.mjs#L119) |

## Comptes mandants et pilotage financier · EX421 à EX440

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX421 | P1 | Séparer fonds propres et fonds de tiers | Le prix collecté pour autrui est exclu du chiffre d’affaires agence | Groupée | [cases-finance.test.mjs L56](../cases-finance.test.mjs#L56) · [logis-domain.test.mjs L284](../logis-domain.test.mjs#L284) |
| EX422 | P1 | Ouvrir un auxiliaire par mandant | Deux homonymes ont des soldes indépendants | Groupée | [cases-finance.test.mjs L133](../cases-finance.test.mjs#L133) · [logis-domain.test.mjs L284](../logis-domain.test.mjs#L284) |
| EX423 | P1 | Équilibrer les écritures | Un débit sans contrepartie empêche la validation | Groupée | [cases-finance.test.mjs L42](../cases-finance.test.mjs#L42) · [logis-domain.test.mjs L284](../logis-domain.test.mjs#L284) |
| EX424 | P1 | Configurer les correspondances SYSCOHADA | Une ligne non mappée bloque l’export définitif | Groupée | [cases-finance.test.mjs L133](../cases-finance.test.mjs#L133) |
| EX425 | P1 | Distinguer commission acquise et encaissée | Une facture impayée reste identifiable | Groupée | [cases-finance.test.mjs L42](../cases-finance.test.mjs#L42) |
| EX426 | P1 | Calculer les honoraires sur sommes admissibles | Un dépôt exclu ne produit aucun honoraire | Groupée | [cases-finance.test.mjs L42](../cases-finance.test.mjs#L42) |
| EX427 | P1 | Appliquer un barème fiscal daté | Un taux absent provoque une revue sans valeur inventée | Groupée | [cases-finance.test.mjs L42](../cases-finance.test.mjs#L42) |
| EX428 | P1 | Déduire les dépenses autorisées | Une facture en brouillon ne réduit pas le disponible | Groupée | [cases-finance.test.mjs L56](../cases-finance.test.mjs#L56) · [logis-domain.test.mjs L284](../logis-domain.test.mjs#L284) |
| EX429 | P1 | Constituer une réserve travaux | Le montant retenu reste au crédit du mandant | Groupée | [cases-finance.test.mjs L56](../cases-finance.test.mjs#L56) |
| EX430 | P1 | Libérer une provision inutilisée | Le disponible augmente sans nouvelle recette | Groupée | [cases-finance.test.mjs L56](../cases-finance.test.mjs#L56) |
| EX431 | P1 | Répartir les arrondis d’indivision | Le total distribué égale exactement le montant initial | Individuelle | [cases-finance.test.mjs L72](../cases-finance.test.mjs#L72) |
| EX432 | P1 | Bloquer un reversement excessif | Un disponible de 90 000 interdit 90 001 | Groupée | [cases-finance.test.mjs L56](../cases-finance.test.mjs#L56) · [logis-domain.test.mjs L284](../logis-domain.test.mjs#L284) |
| EX433 | P1 | Consolider plusieurs biens du même bénéficiaire | Le détail par immeuble reste accessible | Groupée | [cases-finance.test.mjs L133](../cases-finance.test.mjs#L133) · [logis-domain.test.mjs L284](../logis-domain.test.mjs#L284) |
| EX434 | P1 | Préparer un lot de virements | Un destinataire non vérifié est écarté | Groupée | [cases-finance.test.mjs L133](../cases-finance.test.mjs#L133) |
| EX435 | P1 | Valider les paiements à deux niveaux | Le préparateur ne peut donner le visa final | Groupée | [cases-finance.test.mjs L133](../cases-finance.test.mjs#L133) |
| EX436 | P1 | Traiter un rejet bancaire partiel | Seule la ligne rejetée revient en attente | Groupée | [cases-finance.test.mjs L133](../cases-finance.test.mjs#L133) |
| EX437 | P1 | Lettrer les reversements | Un même virement ne solde pas deux fois le relevé | Groupée | [cases-finance.test.mjs L133](../cases-finance.test.mjs#L133) · [logis-domain.test.mjs L284](../logis-domain.test.mjs#L284) |
| EX438 | P1 | Produire le compte rendu de gestion | Solde initial et mouvements expliquent le solde final | Individuelle | [cases-finance.test.mjs L213](../cases-finance.test.mjs#L213) · [logis-domain.test.mjs L284](../logis-domain.test.mjs#L284) |
| EX439 | P1 | Clôturer un mois comptable | Une écriture rétroactive exige une procédure de réouverture | Groupée | [cases-finance.test.mjs L119](../cases-finance.test.mjs#L119) |
| EX440 | P1 | Calculer la marge par programme | Le rapport distingue ventes, coût des lots cédés et stock restant | Groupée | [cases-finance.test.mjs L147](../cases-finance.test.mjs#L147) |

## Litiges et recouvrement · EX441 à EX460

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX441 | P1 | Déclarer une suspicion de double vente | Les dossiers concurrents sont reliés au même incident | Groupée | [cases-finance.test.mjs L95](../cases-finance.test.mjs#L95) |
| EX442 | P1 | Geler un périmètre contesté | Les lots intersectés quittent la vente | Groupée | [cases-land.test.mjs L175](../cases-land.test.mjs#L175) |
| EX443 | P1 | Contester une limite | Le segment concerné est identifié au plan | Individuelle | [cases-land.test.mjs L187](../cases-land.test.mjs#L187) |
| EX444 | P1 | Signaler une occupation non résolue | Une visite contradictoire est proposée | Groupée | [cases-land.test.mjs L175](../cases-land.test.mjs#L175) |
| EX445 | P1 | Isoler un montant contesté | La relance distingue le solde non contesté | Groupée | [cases-finance.test.mjs L81](../cases-finance.test.mjs#L81) |
| EX446 | P1 | Ventiler les arriérés par ancienneté | Un terme de 31 jours sort de la tranche 1 à 30 | Groupée | [cases-finance.test.mjs L81](../cases-finance.test.mjs#L81) |
| EX447 | P1 | Programmer une relance amiable | Une dette soldée avant envoi annule la tâche | Groupée | [cases-finance.test.mjs L147](../cases-finance.test.mjs#L147) |
| EX448 | P1 | Tracer une promesse de paiement | Le montant promis ne réduit pas la dette | Groupée | [cases-finance.test.mjs L81](../cases-finance.test.mjs#L81) |
| EX449 | P1 | Pointer une promesse non tenue | Le versement partiel laisse le reliquat à revoir | Groupée | [cases-finance.test.mjs L81](../cases-finance.test.mjs#L81) |
| EX450 | P1 | Préparer un courrier pour validation | Aucun courrier ne part sans visa et autorisation | Groupée | [cases-finance.test.mjs L95](../cases-finance.test.mjs#L95) |
| EX451 | P1 | Conserver une preuve de remise | Un échec de livraison ne devient pas réception | Groupée | [cases-finance.test.mjs L95](../cases-finance.test.mjs#L95) |
| EX452 | P1 | Désigner un conseil externe | Son accès est limité au seul dossier confié | Individuelle | [cases-finance.test.mjs L222](../cases-finance.test.mjs#L222) |
| EX453 | P1 | Tenir le calendrier des audiences | Un renvoi conserve la date précédente | Groupée | [cases-finance.test.mjs L95](../cases-finance.test.mjs#L95) |
| EX454 | P1 | Consigner une décision | La portée est saisie par un habilité | Individuelle | [cases-finance.test.mjs L230](../cases-finance.test.mjs#L230) |
| EX455 | P1 | Tracer une voie de recours | Le recours ouvert empêche la clôture automatique | Groupée | [cases-finance.test.mjs L95](../cases-finance.test.mjs#L95) |
| EX456 | P1 | Suivre un protocole amiable | Une clause en retard reste signalée | Groupée | [cases-finance.test.mjs L147](../cases-finance.test.mjs#L147) |
| EX457 | P1 | Suspendre la purge des preuves | Une pièce sous gel ne peut être détruite | Groupée | [cases-finance.test.mjs L157](../cases-finance.test.mjs#L157) |
| EX458 | P1 | Chiffrer les coûts contentieux | Les honoraires sont distincts du principal réclamé | Groupée | [cases-finance.test.mjs L81](../cases-finance.test.mjs#L81) |
| EX459 | P1 | Lever un gel sous double contrôle | Une autre opposition active maintient le blocage | Groupée | [cases-finance.test.mjs L157](../cases-finance.test.mjs#L157) |
| EX460 | P1 | Rouvrir un litige clos | Le premier historique reste intact | Groupée | [cases-finance.test.mjs L157](../cases-finance.test.mjs#L157) |

## Pièces, espaces clients et confidentialité · EX461 à EX480

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX461 | P2 | Définir les pièces par opération | Une vente et un bail ont des listes différentes | Groupée | [cases-agency.test.mjs L49](../cases-agency.test.mjs#L49) |
| EX462 | P2 | Numériser un document multipage | Le lecteur conserve l’ordre validé | Individuelle | [document-packet.test.mjs L13](../document-packet.test.mjs#L13) |
| EX463 | P2 | Détecter une copie identique | Le même fichier est signalé sans dévoiler un autre client | Individuelle | [document-packet.test.mjs L23](../document-packet.test.mjs#L23) |
| EX464 | P2 | Extraire une référence par OCR | Un résultat incertain attend une confirmation humaine | Groupée | [document-packet.test.mjs L49](../document-packet.test.mjs#L49) · [cases-agency.test.mjs L49](../cases-agency.test.mjs#L49) |
| EX465 | P2 | Gérer les originaux au coffre | Le casier est visible aux seuls dépositaires | Groupée | [cases-agency.test.mjs L229](../cases-agency.test.mjs#L229) · [document-packet.test.mjs L65](../document-packet.test.mjs#L65) |
| EX466 | P2 | Enregistrer un prêt d’original | La date de retour attendue apparaît au registre | Individuelle | [cases-agency.test.mjs L57](../cases-agency.test.mjs#L57) · [document-packet.test.mjs L65](../document-packet.test.mjs#L65) |
| EX467 | P2 | Contrôler les versions signées | Le remplacement crée une nouvelle version | Individuelle | [document-packet.test.mjs L34](../document-packet.test.mjs#L34) |
| EX468 | P2 | Expurger un dossier de partage | La copie masque les données non autorisées | Groupée | [integration.test.mjs L555](../integration.test.mjs#L555) · [test-sharing-browser.cjs L50](../scripts/test-sharing-browser.cjs#L50) |
| EX469 | P2 | Partager par lien révocable | Après révocation le téléchargement échoue | Groupée | [integration.test.mjs L1348](../integration.test.mjs#L1348) · [test-sharing-browser.cjs L50](../scripts/test-sharing-browser.cjs#L50) |
| EX470 | P2 | Ouvrir l’espace propriétaire | Un mandant ne consulte que ses relevés autorisés | Groupée | [integration.test.mjs L555](../integration.test.mjs#L555) |
| EX471 | P2 | Ouvrir l’espace acheteur | La progression financière est séparée des formalités | Groupée | [integration.test.mjs L1348](../integration.test.mjs#L1348) |
| EX472 | P2 | Ouvrir l’espace locataire | Un ancien locataire ne voit aucun document du suivant | Groupée | [integration.test.mjs L555](../integration.test.mjs#L555) · [test-sharing-browser.cjs L50](../scripts/test-sharing-browser.cjs#L50) |
| EX473 | P2 | Recevoir des pièces en ligne | Un fichier non contrôlé reste en quarantaine | Groupée | [document-packet.test.mjs L49](../document-packet.test.mjs#L49) · [cases-agency.test.mjs L49](../cases-agency.test.mjs#L49) |
| EX474 | P2 | Vérifier une référence de reçu par QR | La réponse publique ne divulgue aucune identité | Individuelle | [lot-qr.test.mjs L57](../lot-qr.test.mjs#L57) · [integration.test.mjs L555](../integration.test.mjs#L555) |
| EX475 | P2 | Paramétrer la langue des rappels | Un modèle absent revient au français validé | Groupée | [test-sharing-browser.cjs L50](../scripts/test-sharing-browser.cjs#L50) |
| EX476 | P2 | Préparer un message WhatsApp | La prévisualisation masque les numéros de pièces | Groupée | [test-sharing-browser.cjs L50](../scripts/test-sharing-browser.cjs#L50) |
| EX477 | P2 | Suivre une demande d’accès aux données | L’identité est vérifiée avant remise | Groupée | [cases-agency.test.mjs L64](../cases-agency.test.mjs#L64) |
| EX478 | P2 | Documenter les finalités de traitement | Chaque catégorie possède une durée à valider | Groupée | [cases-agency.test.mjs L243](../cases-agency.test.mjs#L243) |
| EX479 | P2 | Purger à échéance après visa | Les pièces sous conservation obligatoire sont exclues | Individuelle | [document-purge.test.mjs L16](../document-purge.test.mjs#L16) · [cases-agency.test.mjs L243](../cases-agency.test.mjs#L243) |
| EX480 | P2 | Tenir le registre des incidents de confidentialité | Les mesures prises sont horodatées | Groupée | [cases-agency.test.mjs L243](../cases-agency.test.mjs#L243) |

## Reprise, synchronisation et tableaux de bord · EX481 à EX500

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX481 | P1 | Inventorier les registres JSON | Le rapport rapproche volumes et fichiers manquants | Groupée | [cases-agency.test.mjs L78](../cases-agency.test.mjs#L78) |
| EX482 | P1 | Préserver les identifiants anciens | Une table de correspondance retrouve chaque dossier repris | Groupée | [cases-agency.test.mjs L78](../cases-agency.test.mjs#L78) |
| EX483 | P1 | Importer les listes Excel d’agence | Les références texte gardent les zéros initiaux | Individuelle | [test-register-browser.cjs L26](../scripts/test-register-browser.cjs#L26) · [lot-import.test.mjs L10](../lot-import.test.mjs#L10) |
| EX484 | P1 | Mettre en quarantaine les lignes ambiguës | Aucune affectation arbitraire de propriétaire | Groupée | [cases-agency.test.mjs L78](../cases-agency.test.mjs#L78) |
| EX485 | P1 | Rejouer une reprise interrompue | Les lignes déjà importées ne sont pas dupliquées | Individuelle | [cases-agency.test.mjs L198](../cases-agency.test.mjs#L198) |
| EX486 | P1 | Comparer les soldes avant bascule | Un seul franc inexpliqué bloque la validation | Individuelle | [cases-agency.test.mjs L89](../cases-agency.test.mjs#L89) |
| EX487 | P1 | Restaurer un instantané de test | Les documents liés se rouvrent avec leurs dossiers | Individuelle | [cases-agency.test.mjs L205](../cases-agency.test.mjs#L205) · [document-packet.test.mjs L65](../document-packet.test.mjs#L65) |
| EX488 | P1 | Saisir un constat en mode déconnecté | Le brouillon résiste au redémarrage du poste | Individuelle | [offline.test.mjs L129](../offline.test.mjs#L129) |
| EX489 | P1 | Synchroniser une file locale | Une retransmission ne crée pas de seconde visite | Individuelle | [offline.test.mjs L152](../offline.test.mjs#L152) |
| EX490 | P1 | Résoudre une modification concurrente | Les deux versions sont présentées au gestionnaire | Individuelle | [cases-agency.test.mjs L214](../cases-agency.test.mjs#L214) · [offline.test.mjs L175](../offline.test.mjs#L175) |
| EX491 | P1 | Interdire la vente définitive hors connexion partagée | Le poste ne produit qu’une intention | Individuelle | [offline.test.mjs L205](../offline.test.mjs#L205) |
| EX492 | P1 | Surveiller les erreurs de synchronisation | La plus ancienne anomalie affiche son âge | Individuelle | [cases-agency.test.mjs L96](../cases-agency.test.mjs#L96) · [offline.test.mjs L283](../offline.test.mjs#L283) |
| EX493 | P1 | Afficher le stock commercialisable | Les gels et réservations sont déduits sans double retrait | Individuelle | [cases-agency.test.mjs L102](../cases-agency.test.mjs#L102) · [test-dashboard-browser.cjs L102](../scripts/test-dashboard-browser.cjs#L102) · [land-rules.test.mjs L23](../land-rules.test.mjs#L23) |
| EX494 | P1 | Mesurer la vitesse d’écoulement | Les annulations sont isolées des ventes confirmées | Individuelle | [cases-sales.test.mjs L196](../cases-sales.test.mjs#L196) |
| EX495 | P1 | Afficher le délai moyen de mutation | Les dossiers ouverts sont exclus et dénombrés | Individuelle | [cases-agency.test.mjs L114](../cases-agency.test.mjs#L114) |
| EX496 | P1 | Mesurer le taux de recouvrement | Un dénominateur nul affiche non applicable | Individuelle | [test-dashboard-browser.cjs L96](../scripts/test-dashboard-browser.cjs#L96) · [cases-agency.test.mjs L123](../cases-agency.test.mjs#L123) |
| EX497 | P1 | Prévoir les entrées sur 90 jours | Les promesses restent séparées des règlements confirmés | Groupée | [cases-agency.test.mjs L123](../cases-agency.test.mjs#L123) |
| EX498 | P1 | Comparer les antennes à périmètre constant | Le filtre de période s’applique aux deux séries | Groupée | [cases-agency.test.mjs L181](../cases-agency.test.mjs#L181) |
| EX499 | P1 | Exporter une synthèse anonymisée | Les noms et téléphones sont absents du fichier | Groupée | [test-register-browser.cjs L63](../scripts/test-register-browser.cjs#L63) |
| EX500 | P1 | Contrôler la non-régression des anciens menus | Chaque entrée historique possède une destination testée | Individuelle | [test-historical-menus.cjs L1](../scripts/test-historical-menus.cjs#L1) |
