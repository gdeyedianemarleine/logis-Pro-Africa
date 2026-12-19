# Traçabilité des 500 exigences

Les 25 modules regroupent 340 exigences P1 et 160 exigences P2. Chaque ligne indique l’essai à rejouer. Les repères **Dédiée** désignent les 434 scénarios individuels ajoutés en version 3.0.7. Les 66 repères **Individuelle** désignent les références individuelles préexistantes.

Lancer `npm test` sous Node 24. Pour rejouer seulement la nouvelle série, utiliser `node --test individual-*.test.mjs`. Vérifier les liens de la nouvelle série avec `node scripts/check-criteria.mjs`. Les parcours navigateur utilisent Playwright et Chromium. Un test peut valider un calcul, un refus ou une simulation. La recette par l’agence et la vérification réglementaire restent distinctes.

## Vérifications complémentaires prioritaires

| Critères | Ce que les repères seuls ne permettent pas de conclure |
|---|---|
| EX013, EX014 | Vérifier le transfert des dossiers ouverts et la conservation des commissions acquises. |
| EX034, EX035 | Vérifier avec deux fiches réelles anonymisées la conservation des liens et du libellé des anciens reçus après dissociation. |
| EX201, EX217, EX220 | Distinguer la position simulée, la précision constatée sur place et le visa professionnel. Vérifier le fichier SVG produit avant de le communiquer. |
| EX403 à EX411 | Les archives opérateur et les paiements en production suivent des parcours distincts. Contrôler la provenance du fichier, les doublons et les retours tardifs en environnement de test. |
| EX485, EX487 | Vérifier l’exécution de la reprise et la réouverture des pièces après une restauration intégrale. Une simulation de reprise ou une attestation d’ouverture seule ne suffit pas. |
| EX488 à EX491 | Refaire le parcours sur les appareils visés, avec changement de compte, perte de réponse et redémarrage. Les intentions de vente doivent rester locales. |
| EX500 | La navigation Chromium vérifie l’accès aux destinations. Tester les actions internes de chaque menu selon le rôle sur les appareils visés. |

## Répartition des repères

| Priorité | Critères | Repères préexistants | Nouveaux tests dédiés |
|---|---:|---:|---:|
| P1 | 340 | 49 | 291 |
| P2 | 160 | 17 | 143 |

Les critères reprennent le catalogue LOGIS_PRO_AFRICA_500. Les tests de suppléance et de délégation interagences vérifient les décisions de contrôle internes. Ils n’accordent aucun droit interagences. Les dossiers de prorata et franchise ne modifient pas automatiquement les montants des reçus. Les opérations de paiement mobile restent désactivées.

## Agence et habilitations · EX001 à EX020

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX001 | P1 | Déclarer les activités autorisées | Transaction seule masque la gestion locative | Individuelle | [cases-agency.test.mjs L220](../cases-agency.test.mjs#L220) · [transaction-navigation.test.mjs L6](../transaction-navigation.test.mjs#L6) · [integration.test.mjs L1287](../integration.test.mjs#L1287) |
| EX002 | P1 | Référencer l’agrément par entité | La filiale ne récupère aucun numéro du siège | Dédiée | [individual-agency.test.mjs L64](../individual-agency.test.mjs#L64) |
| EX003 | P1 | Conserver la preuve du contrôle professionnel | La fiche affiche source, date et contrôleur | Dédiée | [individual-agency.test.mjs L71](../individual-agency.test.mjs#L71) |
| EX004 | P1 | Suspendre un intermédiaire | Ses nouvelles affectations échouent | Dédiée | [individual-agency.test.mjs L79](../individual-agency.test.mjs#L79) |
| EX005 | P1 | Distinguer siège et antenne | Une antenne fermée reste dans les rapports passés | Dédiée | [individual-agency.test.mjs L86](../individual-agency.test.mjs#L86) |
| EX006 | P1 | Délimiter les secteurs commerciaux | Grand-Lahou peut relever de deux équipes | Dédiée | [individual-agency.test.mjs L95](../individual-agency.test.mjs#L95) |
| EX007 | P1 | Désigner un suppléant temporaire | Les droits cessent à la date prévue | Dédiée | [individual-agency.test.mjs L100](../individual-agency.test.mjs#L100) |
| EX008 | P1 | Plafonner les remises par fonction | 6 % exige un visa si le seuil vaut 5 % | Dédiée | [individual-agency.test.mjs L106](../individual-agency.test.mjs#L106) |
| EX009 | P1 | Séparer saisie et visa | Le créateur ne valide pas sa propre dérogation | Dédiée | [individual-agency.test.mjs L111](../individual-agency.test.mjs#L111) |
| EX010 | P1 | Limiter les exports nominatifs | Un commercial sans droit reçoit un refus journalisé | Individuelle | [integration.test.mjs L1113](../integration.test.mjs#L1113) |
| EX011 | P1 | Masquer les coordonnées bancaires | Seuls les derniers caractères sont visibles en lecture simple | Individuelle | [integration.test.mjs L1175](../integration.test.mjs#L1175) |
| EX012 | P1 | Attribuer les dossiers par rotation | Un agent absent est ignoré | Dédiée | [individual-agency.test.mjs L119](../individual-agency.test.mjs#L119) |
| EX013 | P1 | Réaffecter un portefeuille | Les tâches ouvertes suivent le nouveau titulaire | Dédiée | [individual-agency.test.mjs L124](../individual-agency.test.mjs#L124) |
| EX014 | P1 | Conserver le commercial d’origine | Le transfert ne modifie pas les commissions acquises | Dédiée | [individual-agency.test.mjs L149](../individual-agency.test.mjs#L149) |
| EX015 | P1 | Déléguer une lecture interagences | Le partage ne donne aucun droit de modification | Dédiée | [individual-agency.test.mjs L157](../individual-agency.test.mjs#L157) |
| EX016 | P1 | Paramétrer les séries de dossier | Deux antennes peuvent utiliser des préfixes différents | Dédiée | [individual-agency.test.mjs L163](../individual-agency.test.mjs#L163) |
| EX017 | P1 | Gérer les jours de permanence | Le prochain créneau respecte la fermeture exceptionnelle | Dédiée | [individual-agency.test.mjs L170](../individual-agency.test.mjs#L170) |
| EX018 | P1 | Afficher les validations en attente | Les dossiers hors secteur sont exclus | Dédiée | [individual-agency.test.mjs L174](../individual-agency.test.mjs#L174) |
| EX019 | P1 | Auditer les consultations sensibles | Une ouverture de pièce laisse une trace sans contenu | Individuelle | [test-scanner-browser.cjs L133](../scripts/test-scanner-browser.cjs#L133) |
| EX020 | P1 | Simuler les droits effectifs | La direction voit la cause d’un refus sans usurper le compte | Individuelle | [cases-agency.test.mjs L34](../cases-agency.test.mjs#L34) |

## Fiche client unique · EX021 à EX040

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX021 | P1 | Cumuler les qualités du client | Un bailleur acheteur conserve un seul identifiant | Dédiée | [individual-agency.test.mjs L196](../individual-agency.test.mjs#L196) |
| EX022 | P1 | Saisir les noms d’usage | La recherche retrouve le nom de naissance | Dédiée | [individual-agency.test.mjs L204](../individual-agency.test.mjs#L204) |
| EX023 | P1 | Normaliser les mobiles ivoiriens | Le zéro initial des dix chiffres locaux est conservé après +225 | Dédiée | [individual-agency.test.mjs L209](../individual-agency.test.mjs#L209) |
| EX024 | P1 | Gérer un téléphone familial | Deux personnes partageant un numéro restent distinctes | Dédiée | [individual-agency.test.mjs L214](../individual-agency.test.mjs#L214) |
| EX025 | P1 | Admettre les contacts diaspora | Un numéro français conserve son indicatif | Dédiée | [individual-agency.test.mjs L220](../individual-agency.test.mjs#L220) |
| EX026 | P1 | Distinguer domicile et adresse postale | Modifier la boîte postale ne déplace pas le domicile | Dédiée | [individual-agency.test.mjs L225](../individual-agency.test.mjs#L225) |
| EX027 | P1 | Décrire un accès par repère | Le dossier accepte « après le marché » sans numéro de rue | Dédiée | [individual-agency.test.mjs L233](../individual-agency.test.mjs#L233) |
| EX028 | P1 | Identifier une personne morale | La société et son représentant ont des fiches liées | Dédiée | [individual-agency.test.mjs L239](../individual-agency.test.mjs#L239) |
| EX029 | P1 | Rattacher plusieurs établissements | Chaque succursale conserve son interlocuteur | Dédiée | [individual-agency.test.mjs L244](../individual-agency.test.mjs#L244) |
| EX030 | P1 | Contrôler une pièce d’identité | Une expiration passée déclenche une revue | Dédiée | [individual-agency.test.mjs L251](../individual-agency.test.mjs#L251) |
| EX031 | P1 | Limiter la visibilité du numéro de pièce | Le résultat de recherche est masqué | Dédiée | [individual-agency.test.mjs L258](../individual-agency.test.mjs#L258) |
| EX032 | P1 | Détecter les homonymes | Deux dates de naissance différentes empêchent la fusion automatique | Dédiée | [individual-agency.test.mjs L265](../individual-agency.test.mjs#L265) |
| EX033 | P1 | Comparer deux fiches candidates | Les champs contradictoires apparaissent côte à côte | Dédiée | [individual-agency.test.mjs L271](../individual-agency.test.mjs#L271) |
| EX034 | P1 | Fusionner avec visa | Les reçus gardent leur libellé historique | Dédiée | [individual-agency.test.mjs L287](../individual-agency.test.mjs#L287) |
| EX035 | P1 | Annuler une fusion erronée | Les liens initiaux sont reconstitués depuis le journal | Dédiée | [individual-agency.test.mjs L297](../individual-agency.test.mjs#L297) |
| EX036 | P1 | Désigner le contact principal | Une seule préférence active par canal et usage | Dédiée | [individual-agency.test.mjs L310](../individual-agency.test.mjs#L310) |
| EX037 | P1 | Recueillir les choix de communication | Le refus commercial laisse accessibles les avis contractuels autorisés | Dédiée | [individual-agency.test.mjs L319](../individual-agency.test.mjs#L319) |
| EX038 | P1 | Composer une chronologie client | Une visite et un paiement apparaissent dans leur ordre réel | Individuelle | [client-match.test.mjs L55](../client-match.test.mjs#L55) |
| EX039 | P1 | Mesurer la complétude par rôle | Une pièce locative absente ne bloque pas une simple visite d’achat | Dédiée | [individual-agency.test.mjs L329](../individual-agency.test.mjs#L329) |
| EX040 | P1 | Ouvrir une demande de rectification | La correction acceptée conserve le motif et l’auteur | Dédiée | [individual-agency.test.mjs L333](../individual-agency.test.mjs#L333) |

## Propriétaires et ayants droit · EX041 à EX060

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX041 | P1 | Qualifier le droit revendiqué | Le déclarant reste à vérifier avant examen | Dédiée | [individual-agency.test.mjs L347](../individual-agency.test.mjs#L347) |
| EX042 | P1 | Dater l’entrée en jouissance | Une période inversée est refusée | Dédiée | [individual-agency.test.mjs L353](../individual-agency.test.mjs#L353) |
| EX043 | P1 | Renseigner les quotes-parts par bien | 60 et 40 % autorisent la ventilation | Dédiée | [individual-agency.test.mjs L357](../individual-agency.test.mjs#L357) |
| EX044 | P1 | Contrôler les répartitions incomplètes | Un total de 95 % bloque le versement intégral | Dédiée | [individual-agency.test.mjs L364](../individual-agency.test.mjs#L364) |
| EX045 | P1 | Distinguer usufruit et nue-propriété | Le bénéficiaire des loyers requiert une instruction validée | Dédiée | [individual-agency.test.mjs L369](../individual-agency.test.mjs#L369) |
| EX046 | P1 | Ouvrir un dossier d’indivision | Chaque indivisaire garde ses justificatifs | Dédiée | [individual-agency.test.mjs L375](../individual-agency.test.mjs#L375) |
| EX047 | P1 | Définir les signatures attendues | Deux visas sur trois requis bloquent la transmission | Dédiée | [individual-agency.test.mjs L385](../individual-agency.test.mjs#L385) |
| EX048 | P1 | Enregistrer un porte-parole familial | La désignation seule ne donne aucun pouvoir de vente | Dédiée | [individual-agency.test.mjs L391](../individual-agency.test.mjs#L391) |
| EX049 | P1 | Suivre une succession | Les opérations sensibles passent en revue au signalement du décès | Dédiée | [individual-agency.test.mjs L395](../individual-agency.test.mjs#L395) |
| EX050 | P1 | Recenser les héritiers déclarés | Un ajout ne modifie aucune quote-part validée | Dédiée | [individual-agency.test.mjs L400](../individual-agency.test.mjs#L400) |
| EX051 | P1 | Répertorier les actes de représentation | Un pouvoir limité à la location exclut la vente | Dédiée | [individual-agency.test.mjs L408](../individual-agency.test.mjs#L408) |
| EX052 | P1 | Contrôler les mandataires en cascade | Une délégation circulaire est rejetée | Dédiée | [individual-agency.test.mjs L412](../individual-agency.test.mjs#L412) |
| EX053 | P1 | Historiser une cession partielle | Le relevé antérieur conserve les anciens bénéficiaires | Dédiée | [individual-agency.test.mjs L416](../individual-agency.test.mjs#L416) |
| EX054 | P1 | Répartir par période de propriété | Une mutation en milieu de mois déclenche le prorata convenu | Dédiée | [individual-agency.test.mjs L425](../individual-agency.test.mjs#L425) |
| EX055 | P1 | Désigner le destinataire des relevés | Un mandataire sortant perd les prochains envois | Dédiée | [individual-agency.test.mjs L432](../individual-agency.test.mjs#L432) |
| EX056 | P1 | Vérifier un nouveau compte de règlement | Le changement reste inactif avant contrôle indépendant | Dédiée | [individual-agency.test.mjs L437](../individual-agency.test.mjs#L437) |
| EX057 | P1 | Consigner un désaccord entre titulaires | Le lot concerné est gelé sans bloquer les autres | Individuelle | [cases-people.test.mjs L177](../cases-people.test.mjs#L177) · [cases-sales.test.mjs L141](../cases-sales.test.mjs#L141) |
| EX058 | P1 | Rattacher les frais personnels | Une dépense privative ne réduit pas la part des autres | Dédiée | [individual-agency.test.mjs L443](../individual-agency.test.mjs#L443) |
| EX059 | P1 | Afficher le patrimoine consolidé | Un bien en indivision compte une fois avec sa quote-part | Dédiée | [individual-agency.test.mjs L448](../individual-agency.test.mjs#L448) |
| EX060 | P1 | Préparer la restitution des originaux | Chaque pièce rendue figure sur le bordereau signé | Dédiée | [individual-agency.test.mjs L456](../individual-agency.test.mjs#L456) |

## Mandats et honoraires · EX061 à EX080

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX061 | P1 | Décomposer les pouvoirs du mandat | Visiter ne permet pas d’encaisser | Dédiée | [individual-agency.test.mjs L467](../individual-agency.test.mjs#L467) |
| EX062 | P1 | Cibler une liste de lots | Le lot voisin reste exclu | Dédiée | [individual-agency.test.mjs L471](../individual-agency.test.mjs#L471) |
| EX063 | P1 | Détecter deux exclusivités | Une période commune sur le même droit déclenche un blocage | Dédiée | [individual-agency.test.mjs L477](../individual-agency.test.mjs#L477) |
| EX064 | P1 | Fixer le prix net vendeur | Une offre inférieure nécessite une nouvelle instruction | Dédiée | [individual-agency.test.mjs L485](../individual-agency.test.mjs#L485) |
| EX065 | P1 | Séparer prix affiché et frais | Le devis distingue le montant revenant au vendeur | Dédiée | [individual-agency.test.mjs L491](../individual-agency.test.mjs#L491) |
| EX066 | P1 | Attribuer les honoraires au payeur convenu | La part vendeur ne figure pas au débit acheteur | Dédiée | [individual-agency.test.mjs L497](../individual-agency.test.mjs#L497) |
| EX067 | P1 | Choisir une assiette de commission | Les charges exclues ne majorent pas la base | Dédiée | [individual-agency.test.mjs L504](../individual-agency.test.mjs#L504) |
| EX068 | P1 | Appliquer des tranches progressives | Seule la portion dépassant le seuil change de taux | Dédiée | [individual-agency.test.mjs L511](../individual-agency.test.mjs#L511) |
| EX069 | P1 | Définir un minimum contractuel | Le plancher apparaît comme ajustement identifiable | Dédiée | [individual-agency.test.mjs L517](../individual-agency.test.mjs#L517) |
| EX070 | P1 | Déclencher au jalon convenu | La visite seule ne crée pas une commission de signature | Dédiée | [individual-agency.test.mjs L523](../individual-agency.test.mjs#L523) |
| EX071 | P1 | Gérer les apporteurs | Une référence d’apport unique relie prospect et convention | Dédiée | [individual-agency.test.mjs L527](../individual-agency.test.mjs#L527) |
| EX072 | P1 | Partager entre agences | Un partage cumulé supérieur à 100 % est refusé | Dédiée | [individual-agency.test.mjs L536](../individual-agency.test.mjs#L536) |
| EX073 | P1 | Accorder un budget de réparation | Deux dépenses cumulées dépassant le plafond demandent un visa | Dédiée | [individual-agency.test.mjs L540](../individual-agency.test.mjs#L540) |
| EX074 | P1 | Traiter la reconduction | Sans clause configurée le mandat arrive à terme | Dédiée | [individual-agency.test.mjs L549](../individual-agency.test.mjs#L549) |
| EX075 | P1 | Notifier le délai de dénonciation | La date calculée reprend le préavis du contrat | Dédiée | [individual-agency.test.mjs L553](../individual-agency.test.mjs#L553) |
| EX076 | P1 | Suspendre les annonces à expiration | La fiche interne subsiste après retrait public | Dédiée | [individual-agency.test.mjs L559](../individual-agency.test.mjs#L559) |
| EX077 | P1 | Enregistrer une révocation | Les pouvoirs futurs cessent à la date d’effet | Dédiée | [individual-agency.test.mjs L565](../individual-agency.test.mjs#L565) |
| EX078 | P1 | Comparer deux avenants | Le nouveau taux ne recalcule pas les écritures closes | Dédiée | [individual-agency.test.mjs L573](../individual-agency.test.mjs#L573) |
| EX079 | P1 | Suivre les clés sous mandat | Une clé sortie interdit la clôture sans justification | Dédiée | [individual-agency.test.mjs L583](../individual-agency.test.mjs#L583) |
| EX080 | P1 | Produire le solde de fin de gestion | Les sommes en transit restent signalées | Dédiée | [individual-agency.test.mjs L588](../individual-agency.test.mjs#L588) |

## Acquéreurs et financement · EX081 à EX100

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX081 | P1 | Décrire le projet d’acquisition | Résidence et investissement ont des critères séparés | Dédiée | [individual-people.test.mjs L25](../individual-people.test.mjs#L25) |
| EX082 | P1 | Choisir plusieurs communes | Les résultats couvrent leur union sans doublon | Dédiée | [individual-people.test.mjs L30](../individual-people.test.mjs#L30) |
| EX083 | P1 | Fixer une superficie utile minimale | Une servitude déduite peut exclure une parcelle | Dédiée | [individual-people.test.mjs L31](../individual-people.test.mjs#L31) |
| EX084 | P1 | Filtrer par état de viabilisation | Un réseau prévu ne satisfait pas « raccordé » | Dédiée | [individual-people.test.mjs L35](../individual-people.test.mjs#L35) |
| EX085 | P1 | Définir les pièces foncières souhaitées | Une pièce déclarée ne satisfait pas « contrôlée » | Dédiée | [individual-people.test.mjs L36](../individual-people.test.mjs#L36) |
| EX086 | P1 | Calculer le budget frais inclus | Un bien à 9,8 millions plus 400 000 dépasse 10 millions | Dédiée | [individual-people.test.mjs L37](../individual-people.test.mjs#L37) |
| EX087 | P1 | Renseigner l’apport mobilisable | Les fonds annoncés restent distincts des fonds reçus | Dédiée | [individual-people.test.mjs L38](../individual-people.test.mjs#L38) |
| EX088 | P1 | Calculer le besoin de financement | Budget de 12 millions moins 3 millions donne 9 millions | Dédiée | [individual-people.test.mjs L43](../individual-people.test.mjs#L43) |
| EX089 | P1 | Suivre l’accord de principe | Le dossier reste en attente du déblocage | Dédiée | [individual-people.test.mjs L44](../individual-people.test.mjs#L44) |
| EX090 | P1 | Dater la validité bancaire | Une attestation échue revient en revue | Dédiée | [individual-people.test.mjs L48](../individual-people.test.mjs#L48) |
| EX091 | P1 | Tracer les conditions du prêteur | Une expertise manquante apparaît parmi les réserves | Dédiée | [individual-people.test.mjs L49](../individual-people.test.mjs#L49) |
| EX092 | P1 | Enregistrer les coacquéreurs | Chaque participant possède un statut de signature | Dédiée | [individual-people.test.mjs L53](../individual-people.test.mjs#L53) |
| EX093 | P1 | Distinguer payeur et bénéficiaire | Le tiers payeur ne devient pas acquéreur | Dédiée | [individual-people.test.mjs L57](../individual-people.test.mjs#L57) |
| EX094 | P1 | Organiser une acquisition à distance | Le représentant local est lié à son pouvoir | Dédiée | [individual-people.test.mjs L58](../individual-people.test.mjs#L58) |
| EX095 | P1 | Préparer une comparaison de biens | Le prix au m² utilise la même base de surface | Individuelle | [cases-people.test.mjs L314](../cases-people.test.mjs#L314) |
| EX096 | P1 | Expliciter les écarts de sélection | Le seul dépassement de budget est chiffré | Dédiée | [individual-people.test.mjs L63](../individual-people.test.mjs#L63) |
| EX097 | P1 | Mettre une recherche en veille | Aucune nouvelle suggestion avant la reprise | Dédiée | [individual-people.test.mjs L67](../individual-people.test.mjs#L67) |
| EX098 | P1 | Tracer les refus de proposition | Le motif est rattaché au couple acheteur et bien | Dédiée | [individual-people.test.mjs L71](../individual-people.test.mjs#L71) |
| EX099 | P1 | Conserver les versions du plan de financement | Le scénario initial reste consultable | Individuelle | [cases-people.test.mjs L206](../cases-people.test.mjs#L206) |
| EX100 | P1 | Vérifier la capacité à tenir l’échéancier | Un mois supérieur au plafond déclaré est signalé sans rejet automatique | Dédiée | [individual-people.test.mjs L75](../individual-people.test.mjs#L75) |

## Candidats locataires et garants · EX101 à EX120

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX101 | P1 | Créer une candidature par unité | Le même ménage peut postuler à deux logements | Dédiée | [individual-people.test.mjs L84](../individual-people.test.mjs#L84) |
| EX102 | P1 | Rattacher les occupants prévus | Un occupant simple ne signe pas comme preneur | Dédiée | [individual-people.test.mjs L85](../individual-people.test.mjs#L85) |
| EX103 | P1 | Distinguer employeur et locataire | Le bail d’entreprise identifie le salarié logé | Dédiée | [individual-people.test.mjs L90](../individual-people.test.mjs#L90) |
| EX104 | P1 | Accepter des revenus irréguliers | Les mois sans donnée sont distincts des revenus nuls | Dédiée | [individual-people.test.mjs L95](../individual-people.test.mjs#L95) |
| EX105 | P1 | Documenter une activité indépendante | Un justificatif alternatif peut être soumis à revue | Dédiée | [individual-people.test.mjs L99](../individual-people.test.mjs#L99) |
| EX106 | P1 | Calculer le reste mensuel déclaré | 300 000 moins 90 000 et 20 000 donne 190 000 | Dédiée | [individual-people.test.mjs L103](../individual-people.test.mjs#L103) |
| EX107 | P1 | Restreindre les justificatifs financiers | Le bailleur reçoit une synthèse expurgée | Individuelle | [cases-people.test.mjs L241](../cases-people.test.mjs#L241) · [integration.test.mjs L1287](../integration.test.mjs#L1287) |
| EX108 | P1 | Enregistrer une garantie personnelle | Le garant est distinct du dépôt en espèces | Dédiée | [individual-people.test.mjs L104](../individual-people.test.mjs#L104) |
| EX109 | P1 | Fixer la durée de garantie | La date de fin antérieure au début est refusée | Dédiée | [individual-people.test.mjs L110](../individual-people.test.mjs#L110) |
| EX110 | P1 | Plafonner l’engagement du garant | La demande préparée respecte le plafond résiduel | Dédiée | [individual-people.test.mjs L111](../individual-people.test.mjs#L111) |
| EX111 | P1 | Suivre plusieurs garants | Le même impayé ne double pas la dette | Dédiée | [individual-people.test.mjs L115](../individual-people.test.mjs#L115) |
| EX112 | P1 | Demander les seules pièces manquantes | Une pièce déjà acceptée disparaît de la liste | Dédiée | [individual-people.test.mjs L120](../individual-people.test.mjs#L120) |
| EX113 | P1 | Planifier la disponibilité du candidat | Une entrée avant libération est signalée | Dédiée | [individual-people.test.mjs L123](../individual-people.test.mjs#L123) |
| EX114 | P1 | Comparer les candidatures sur critères déclarés | Les justificatifs bruts restent masqués | Dédiée | [individual-people.test.mjs L128](../individual-people.test.mjs#L128) |
| EX115 | P1 | Recueillir la décision motivée | Un refus sans motif interne est rejeté | Dédiée | [individual-people.test.mjs L133](../individual-people.test.mjs#L133) |
| EX116 | P1 | Gérer le désistement | La place suivante est proposée sans signature automatique | Dédiée | [individual-people.test.mjs L137](../individual-people.test.mjs#L137) |
| EX117 | P1 | Réserver temporairement une unité | Deux admissions simultanées ne peuvent la verrouiller | Dédiée | [individual-people.test.mjs L142](../individual-people.test.mjs#L142) |
| EX118 | P1 | Convertir en bail | La conversion répétée renvoie au même brouillon | Dédiée | [individual-people.test.mjs L150](../individual-people.test.mjs#L150) |
| EX119 | P1 | Remplacer un colocataire | L’ancien reste dans les périodes antérieures | Individuelle | [cases-people.test.mjs L234](../cases-people.test.mjs#L234) |
| EX120 | P1 | Clore les dossiers non retenus | La conservation suit la politique liée à la candidature | Dédiée | [individual-people.test.mjs L165](../individual-people.test.mjs#L165) |

## Patrimoine bâti et unités · EX121 à EX140

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX121 | P2 | Structurer site, bâtiment, niveau et porte | Deux portes 01 de bâtiments différents coexistent | Dédiée | [individual-property.test.mjs L27](../individual-property.test.mjs#L27) |
| EX122 | P2 | Gérer une cour commune | Les logements partagent une entrée identifiée | Dédiée | [individual-property.test.mjs L33](../individual-property.test.mjs#L33) |
| EX123 | P2 | Décrire une villa basse | La fiche fonctionne sans étage | Dédiée | [individual-property.test.mjs L39](../individual-property.test.mjs#L39) |
| EX124 | P2 | Distinguer magasins et bureaux | Les champs commerciaux ne polluent pas la villa | Dédiée | [individual-property.test.mjs L44](../individual-property.test.mjs#L44) |
| EX125 | P2 | Associer une dépendance | Un garage inclus ne ressort pas comme libre | Dédiée | [individual-property.test.mjs L51](../individual-property.test.mjs#L51) |
| EX126 | P2 | Louer un parking séparément | Son échéancier est indépendant du logement | Dédiée | [individual-property.test.mjs L58](../individual-property.test.mjs#L58) |
| EX127 | P2 | Détailler les pièces et sanitaires | Les toilettes séparées ne gonflent pas le nombre de chambres | Dédiée | [individual-property.test.mjs L66](../individual-property.test.mjs#L66) |
| EX128 | P2 | Distinguer surfaces bâtie et habitable | Le rapport indique la base utilisée | Dédiée | [individual-property.test.mjs L72](../individual-property.test.mjs#L72) |
| EX129 | P2 | Tracer les équipements meublés | Un appareil possède un numéro d’inventaire | Dédiée | [individual-property.test.mjs L77](../individual-property.test.mjs#L77) |
| EX130 | P2 | Partager un compteur CIE | Deux logements peuvent dépendre du même compteur principal | Dédiée | [individual-property.test.mjs L83](../individual-property.test.mjs#L83) |
| EX131 | P2 | Identifier un compteur SODECI | Un remplacement conserve le dernier index de l’ancien | Dédiée | [individual-property.test.mjs L87](../individual-property.test.mjs#L87) |
| EX132 | P2 | Déclarer une alimentation autonome | Le forage apparaît sans contrat réseau | Dédiée | [individual-property.test.mjs L94](../individual-property.test.mjs#L94) |
| EX133 | P2 | Suivre la vidange de fosse | La prochaine échéance suit la dernière intervention | Dédiée | [individual-property.test.mjs L99](../individual-property.test.mjs#L99) |
| EX134 | P2 | Qualifier l’accès en saison des pluies | La fiche visite indique la date du constat | Dédiée | [individual-property.test.mjs L104](../individual-property.test.mjs#L104) |
| EX135 | P2 | Signaler une zone exposée aux eaux | Le signalement ne vaut pas expertise officielle | Dédiée | [individual-property.test.mjs L108](../individual-property.test.mjs#L108) |
| EX136 | P2 | Bloquer pour travaux | Une période fermée est exclue des disponibilités | Dédiée | [individual-property.test.mjs L111](../individual-property.test.mjs#L111) |
| EX137 | P2 | Anticiper la vacance | Un préavis crée une date prévisionnelle distincte | Dédiée | [individual-property.test.mjs L117](../individual-property.test.mjs#L117) |
| EX138 | P2 | Fusionner deux locaux | Les anciens contrats restent liés aux anciennes portes | Individuelle | [property-merge.test.mjs L37](../property-merge.test.mjs#L37) · [cases-property.test.mjs L143](../cases-property.test.mjs#L143) · [integration.test.mjs L1406](../integration.test.mjs#L1406) |
| EX139 | P2 | Scinder une unité bâtie | La surface non répartie déclenche une alerte | Dédiée | [individual-property.test.mjs L123](../individual-property.test.mjs#L123) |
| EX140 | P2 | Calculer la vacance en jours | Les périodes de travaux sont isolées dans le rapport | Dédiée | [individual-property.test.mjs L129](../individual-property.test.mjs#L129) |

## Identification des terrains · EX141 à EX160

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX141 | P1 | Qualifier le régime présumé | Un régime inconnu bloque la mise en vente | Dédiée | [individual-land.test.mjs L95](../individual-land.test.mjs#L95) |
| EX142 | P1 | Hiérarchiser la localisation | La commune reste distincte du village | Dédiée | [individual-land.test.mjs L99](../individual-land.test.mjs#L99) |
| EX143 | P1 | Enregistrer les anciens toponymes | La recherche retrouve les deux noms | Individuelle | [cases-land.test.mjs L259](../cases-land.test.mjs#L259) |
| EX144 | P1 | Saisir la référence cadastrale | Les zéros initiaux subsistent à l’export | Dédiée | [individual-land.test.mjs L103](../individual-land.test.mjs#L103) |
| EX145 | P1 | Indexer l’IDUFCI communiqué | Un doublon dans l’organisation déclenche une enquête | Dédiée | [individual-land.test.mjs L110](../individual-land.test.mjs#L110) |
| EX146 | P1 | Distinguer titre mère et titre individuel | Le titre mère ne qualifie pas chaque lot | Dédiée | [individual-land.test.mjs L115](../individual-land.test.mjs#L115) |
| EX147 | P1 | Tracer la provenance du terrain | Chaque acquisition renvoie à sa pièce source | Dédiée | [individual-land.test.mjs L119](../individual-land.test.mjs#L119) |
| EX148 | P1 | Reconstituer les détenteurs successifs | Une rupture chronologique est signalée | Dédiée | [individual-land.test.mjs L123](../individual-land.test.mjs#L123) |
| EX149 | P1 | Décrire les quatre limites | Un voisin inconnu reste explicitement indéterminé | Dédiée | [individual-land.test.mjs L127](../individual-land.test.mjs#L127) |
| EX150 | P1 | Identifier les occupations constatées | Une construction occupée déclenche une visite | Dédiée | [individual-land.test.mjs L131](../individual-land.test.mjs#L131) |
| EX151 | P1 | Localiser les emprises publiques | La zone recoupée sort du disponible provisoire | Dédiée | [individual-land.test.mjs L137](../individual-land.test.mjs#L137) |
| EX152 | P1 | Décrire les servitudes de passage | Le tracé indique le bénéficiaire déclaré | Dédiée | [individual-land.test.mjs L141](../individual-land.test.mjs#L141) |
| EX153 | P1 | Convertir hectares, ares et centiares | 1 ha 2 a 3 ca donne 10 203 m² | Dédiée | [individual-land.test.mjs L146](../individual-land.test.mjs#L146) |
| EX154 | P1 | Conserver la surface figurant à l’acte | Une mesure terrain ne l’écrase pas | Dédiée | [individual-land.test.mjs L150](../individual-land.test.mjs#L150) |
| EX155 | P1 | Calculer l’écart relatif | 495 contre 500 m² affiche −1 % | Dédiée | [individual-land.test.mjs L154](../individual-land.test.mjs#L154) |
| EX156 | P1 | Fixer un seuil de revue | Un écart absolu de 3 % dépasse un seuil de 2 % | Dédiée | [individual-land.test.mjs L157](../individual-land.test.mjs#L157) |
| EX157 | P1 | Détecter les références concurrentes | Deux vendeurs pour la même parcelle déclenchent un gel | Dédiée | [individual-land.test.mjs L161](../individual-land.test.mjs#L161) |
| EX158 | P1 | Rattacher les améliorations au sol | La clôture est valorisée séparément | Dédiée | [individual-land.test.mjs L171](../individual-land.test.mjs#L171) |
| EX159 | P1 | Évaluer au mètre carré | 500 m² à 15 000 donnent 7 500 000 FCFA | Dédiée | [individual-land.test.mjs L176](../individual-land.test.mjs#L176) |
| EX160 | P1 | Produire la fiche de reconnaissance | Les données non vérifiées portent leur statut | Dédiée | [individual-land.test.mjs L179](../individual-land.test.mjs#L179) |

## Foncier urbain et formalités · EX161 à EX180

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX161 | P1 | Orienter le dossier selon la date du lotissement | Une date inconnue exige une revue manuelle | Dédiée | [individual-land.test.mjs L185](../individual-land.test.mjs#L185) |
| EX162 | P1 | Archiver la décision d’approbation | Le périmètre et la référence sont consultables | Dédiée | [individual-land.test.mjs L189](../individual-land.test.mjs#L189) |
| EX163 | P1 | Comparer plan présenté et plan approuvé | Un îlot absent bloque la diffusion | Dédiée | [individual-land.test.mjs L194](../individual-land.test.mjs#L194) |
| EX164 | P1 | Consigner une consultation SIGFU | Date, requête et résultat restent liés | Dédiée | [individual-land.test.mjs L201](../individual-land.test.mjs#L201) |
| EX165 | P1 | Traiter une recherche infructueuse | Une absence de résultat ne valide aucun droit | Dédiée | [individual-land.test.mjs L205](../individual-land.test.mjs#L205) |
| EX166 | P1 | Enregistrer une attestation villageoise ancienne | Elle conserve son intitulé original | Dédiée | [individual-land.test.mjs L211](../individual-land.test.mjs#L211) |
| EX167 | P1 | Identifier l’ADU | Son bénéficiaire est comparé au déclarant | Dédiée | [individual-land.test.mjs L215](../individual-land.test.mjs#L215) |
| EX168 | P1 | Contrôler la concordance ADU et lot | Un numéro différent suspend le dossier | Dédiée | [individual-land.test.mjs L219](../individual-land.test.mjs#L219) |
| EX169 | P1 | Distinguer demande et délivrance d’ACD | Un récépissé ne produit aucun statut délivré | Dédiée | [individual-land.test.mjs L222](../individual-land.test.mjs#L222) |
| EX170 | P1 | Tenir le registre des dépôts | Le numéro de dépôt retrouve le dossier | Dédiée | [individual-land.test.mjs L227](../individual-land.test.mjs#L227) |
| EX171 | P1 | Suivre les compléments administratifs | Une pièce rejetée rouvre la demande | Dédiée | [individual-land.test.mjs L233](../individual-land.test.mjs#L233) |
| EX172 | P1 | Enregistrer l’ACD présenté | Le titulaire et la date restent soumis au contrôle | Dédiée | [individual-land.test.mjs L238](../individual-land.test.mjs#L238) |
| EX173 | P1 | Rapprocher l’acte et la parcelle | Une surface divergente nécessite un avis | Dédiée | [individual-land.test.mjs L243](../individual-land.test.mjs#L243) |
| EX174 | P1 | Demander un état foncier | Le retour attendu figure dans les tâches | Dédiée | [individual-land.test.mjs L248](../individual-land.test.mjs#L248) |
| EX175 | P1 | Examiner les charges inscrites | Une sûreté signalée empêche le visa simple | Dédiée | [individual-land.test.mjs L255](../individual-land.test.mjs#L255) |
| EX176 | P1 | Tracer une mainlevée | La restriction demeure avant examen de la preuve | Dédiée | [individual-land.test.mjs L258](../individual-land.test.mjs#L258) |
| EX177 | P1 | Préparer la mutation | La liste des parties reprend les signataires validés | Individuelle | [cases-land.test.mjs L129](../cases-land.test.mjs#L129) · [land-transfer.test.mjs L86](../land-transfer.test.mjs#L86) |
| EX178 | P1 | Suivre la formalité de publicité | Le dépôt reste distinct de l’accomplissement | Dédiée | [individual-land.test.mjs L263](../individual-land.test.mjs#L263) |
| EX179 | P1 | Consigner une confirmation de mutation | Le nouveau titulaire est daté et sourcé | Individuelle | [land-transfer.test.mjs L60](../land-transfer.test.mjs#L60) · [cases-land.test.mjs L50](../cases-land.test.mjs#L50) |
| EX180 | P1 | Éditer le dossier de contrôle urbain | Le rapport sépare copies, constats et réserves | Individuelle | [cases-land.test.mjs L240](../cases-land.test.mjs#L240) |

## Foncier rural et droits coutumiers · EX181 à EX200

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX181 | P2 | Distinguer certificat individuel et collectif | Le collectif accepte plusieurs membres | Dédiée | [individual-land.test.mjs L528](../individual-land.test.mjs#L528) |
| EX182 | P2 | Identifier le groupement demandeur | La liste datée accompagne la demande | Dédiée | [individual-land.test.mjs L533](../individual-land.test.mjs#L533) |
| EX183 | P2 | Tracer les droits revendiqués | Deux prétentions restent visibles sans arbitrage automatique | Dédiée | [individual-land.test.mjs L537](../individual-land.test.mjs#L537) |
| EX184 | P2 | Référencer le territoire villageois | Une limite incertaine est signalée | Dédiée | [individual-land.test.mjs L544](../individual-land.test.mjs#L544) |
| EX185 | P2 | Identifier les exploitants effectifs | Un exploitant ne devient pas propriétaire | Dédiée | [individual-land.test.mjs L549](../individual-land.test.mjs#L549) |
| EX186 | P2 | Recenser les cultures pérennes | La surface cultivée est ventilée par espèce | Dédiée | [individual-land.test.mjs L555](../individual-land.test.mjs#L555) |
| EX187 | P2 | Documenter les accords d’usage | Le droit saisonnier porte ses dates | Dédiée | [individual-land.test.mjs L562](../individual-land.test.mjs#L562) |
| EX188 | P2 | Suivre un contrat agraire | La part de récolte reste distincte du loyer | Dédiée | [individual-land.test.mjs L566](../individual-land.test.mjs#L566) |
| EX189 | P2 | Ouvrir une enquête foncière | La référence de demande précède le résultat | Dédiée | [individual-land.test.mjs L573](../individual-land.test.mjs#L573) |
| EX190 | P2 | Associer les intervenants de l’enquête | La qualité de chaque intervenant est affichée | Dédiée | [individual-land.test.mjs L578](../individual-land.test.mjs#L578) |
| EX191 | P2 | Organiser la reconnaissance contradictoire | Chaque riverain possède un état de présence | Dédiée | [individual-land.test.mjs L582](../individual-land.test.mjs#L582) |
| EX192 | P2 | Archiver les procès-verbaux | Une version non signée reste provisoire | Dédiée | [individual-land.test.mjs L586](../individual-land.test.mjs#L586) |
| EX193 | P2 | Consigner la publicité de l’enquête | Les dates réelles remplacent les prévisions | Dédiée | [individual-land.test.mjs L592](../individual-land.test.mjs#L592) |
| EX194 | P2 | Recevoir les oppositions | Une opposition ouverte empêche le feu vert interne | Dédiée | [individual-land.test.mjs L597](../individual-land.test.mjs#L597) |
| EX195 | P2 | Tracer les conciliations | Un accord partiel laisse le solde en litige | Dédiée | [individual-land.test.mjs L602](../individual-land.test.mjs#L602) |
| EX196 | P2 | Enregistrer le certificat foncier | Le certificat ne devient jamais un ACD | Dédiée | [individual-land.test.mjs L608](../individual-land.test.mjs#L608) |
| EX197 | P2 | Comparer membres et titulaires | Une omission déclenche une demande de vérification | Dédiée | [individual-land.test.mjs L615](../individual-land.test.mjs#L615) |
| EX198 | P2 | Suivre l’immatriculation séparément | Un certificat seul ne clôt pas cette étape | Dédiée | [individual-land.test.mjs L620](../individual-land.test.mjs#L620) |
| EX199 | P2 | Examiner l’éligibilité de l’opération | Sans avis compétent la cession reste suspendue | Individuelle | [test-scanner-browser.cjs L49](../scripts/test-scanner-browser.cjs#L49) · [cases-land.test.mjs L276](../cases-land.test.mjs#L276) |
| EX200 | P2 | Préparer un dossier pour l’interlocuteur rural | Les pièces urbaines non pertinentes sont exclues | Dédiée | [individual-land.test.mjs L625](../individual-land.test.mjs#L625) |

## Cartographie et bornage · EX201 à EX220

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX201 | P2 | Capturer un point GPS | Le rayon de précision est visible | Dédiée | [individual-field.test.mjs L122](../individual-field.test.mjs#L122) |
| EX202 | P2 | Saisir les coordonnées projetées | Le système de référence est obligatoire | Dédiée | [individual-field.test.mjs L135](../individual-field.test.mjs#L135) |
| EX203 | P2 | Importer un contour GeoJSON | Un anneau non fermé est signalé | Dédiée | [individual-field.test.mjs L145](../individual-field.test.mjs#L145) |
| EX204 | P2 | Charger un fichier KML | Les objets incompatibles figurent au rapport | Individuelle | [survey.test.mjs L24](../survey.test.mjs#L24) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX205 | P2 | Transformer les coordonnées | Les valeurs sources restent consultables | Dédiée | [individual-field.test.mjs L152](../individual-field.test.mjs#L152) |
| EX206 | P2 | Repérer les axes inversés | Un point hors zone attendue exige confirmation | Dédiée | [individual-field.test.mjs L164](../individual-field.test.mjs#L164) |
| EX207 | P2 | Numéroter les bornes | Deux bornes du même relevé ne partagent pas un code | Dédiée | [individual-field.test.mjs L173](../individual-field.test.mjs#L173) |
| EX208 | P2 | Calculer les distances de côtés | Chaque longueur est exprimée en mètres | Dédiée | [individual-field.test.mjs L181](../individual-field.test.mjs#L181) |
| EX209 | P2 | Calculer l’aire projetée | Un rectangle de 20 sur 25 m donne 500 m² | Dédiée | [individual-field.test.mjs L188](../individual-field.test.mjs#L188) |
| EX210 | P2 | Détecter un contour croisé | Un polygone en papillon est refusé | Dédiée | [individual-field.test.mjs L197](../individual-field.test.mjs#L197) |
| EX211 | P2 | Identifier les chevauchements | Une frontière commune seule ne déclenche aucun conflit | Individuelle | [survey.test.mjs L42](../survey.test.mjs#L42) · [test-survey-browser.cjs L1](../scripts/test-survey-browser.cjs#L1) |
| EX212 | P2 | Vérifier l’inclusion dans la parcelle mère | Une saillie hors limite est quantifiée | Dédiée | [individual-field.test.mjs L201](../individual-field.test.mjs#L201) |
| EX213 | P2 | Mesurer les vides entre lots | Les espaces non classés apparaissent sur le plan | Dédiée | [individual-field.test.mjs L212](../individual-field.test.mjs#L212) |
| EX214 | P2 | Photographier une borne | Le cliché est rattaché au sommet choisi | Dédiée | [individual-field.test.mjs L220](../individual-field.test.mjs#L220) |
| EX215 | P2 | Déclarer une borne disparue | Une tâche de réimplantation est créée | Dédiée | [individual-field.test.mjs L229](../individual-field.test.mjs#L229) |
| EX216 | P2 | Comparer deux campagnes | Les bornes déplacées affichent leur écart | Dédiée | [individual-field.test.mjs L239](../individual-field.test.mjs#L239) |
| EX217 | P2 | Valider un relevé professionnel | Une capture mobile reste indicative avant visa | Dédiée | [individual-field.test.mjs L246](../individual-field.test.mjs#L246) |
| EX218 | P2 | Afficher un fond local autorisé | Le contour reste visible sans Internet | Dédiée | [individual-field.test.mjs L253](../individual-field.test.mjs#L253) |
| EX219 | P2 | Générer un plan de repérage | Échelle, nord, date et mention indicative figurent ensemble | Dédiée | [individual-field.test.mjs L263](../individual-field.test.mjs#L263) |
| EX220 | P2 | Anonymiser une carte publique | Les noms des détenteurs sont absents des métadonnées | Dédiée | [individual-field.test.mjs L271](../individual-field.test.mjs#L271) |

## Montage du lotissement · EX221 à EX240

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX221 | P1 | Enregistrer une convention d’aménagement | Les obligations sont ventilées par partie | Dédiée | [individual-land.test.mjs L300](../individual-land.test.mjs#L300) |
| EX222 | P1 | Associer plusieurs titres sources | Chaque emprise conserve son origine | Individuelle | [cases-land.test.mjs L136](../cases-land.test.mjs#L136) |
| EX223 | P1 | Délimiter des tranches opérationnelles | Un lot appartient à une seule tranche active | Dédiée | [individual-land.test.mjs L306](../individual-land.test.mjs#L306) |
| EX224 | P1 | Simuler plusieurs découpages | Le scénario alternatif ne modifie pas le stock | Dédiée | [individual-land.test.mjs L314](../individual-land.test.mjs#L314) |
| EX225 | P1 | Budgéter les études | Les frais de géomètre sont isolés | Dédiée | [individual-land.test.mjs L321](../individual-land.test.mjs#L321) |
| EX226 | P1 | Réserver les voies | La voirie est exclue des surfaces à vendre | Dédiée | [individual-land.test.mjs L326](../individual-land.test.mjs#L326) |
| EX227 | P1 | Affecter les équipements collectifs | Une école réservée reste hors catalogue | Dédiée | [individual-land.test.mjs L330](../individual-land.test.mjs#L330) |
| EX228 | P1 | Identifier les espaces verts | Une tentative de tarification est rejetée | Dédiée | [individual-land.test.mjs L335](../individual-land.test.mjs#L335) |
| EX229 | P1 | Consolider les surfaces | Le bilan signale toute surface non affectée | Dédiée | [individual-land.test.mjs L341](../individual-land.test.mjs#L341) |
| EX230 | P1 | Calculer le rendement parcellaire | 6 000 m² vendables sur 10 000 donnent 60 % | Dédiée | [individual-land.test.mjs L348](../individual-land.test.mjs#L348) |
| EX231 | P1 | Définir les contributions en nature | Un apport de terrain reste distinct d’une avance | Dédiée | [individual-land.test.mjs L352](../individual-land.test.mjs#L352) |
| EX232 | P1 | Simuler le partage de lots | Les écarts de valeur apparaissent par partenaire | Individuelle | [land-simulation.test.mjs L27](../land-simulation.test.mjs#L27) |
| EX233 | P1 | Soumettre un projet de plan | La version déposée devient immuable | Dédiée | [individual-land.test.mjs L358](../individual-land.test.mjs#L358) |
| EX234 | P1 | Suivre les avis techniques | Une réserve ouverte est visible avant validation | Dédiée | [individual-land.test.mjs L365](../individual-land.test.mjs#L365) |
| EX235 | P1 | Consigner un rejet de plan | La version refusée reste consultable | Dédiée | [individual-land.test.mjs L370](../individual-land.test.mjs#L370) |
| EX236 | P1 | Versionner le plan rectificatif | Le rapport liste les lots impactés | Dédiée | [individual-land.test.mjs L377](../individual-land.test.mjs#L377) |
| EX237 | P1 | Rattacher l’approbation à la bonne version | Une référence antérieure ne valide pas le nouveau plan | Dédiée | [individual-land.test.mjs L382](../individual-land.test.mjs#L382) |
| EX238 | P1 | Publier le plan interne approuvé | Une seule version fait foi par tranche à une date | Dédiée | [individual-land.test.mjs L388](../individual-land.test.mjs#L388) |
| EX239 | P1 | Bloquer une tranche litigieuse | Les autres tranches indépendantes restent exploitables | Dédiée | [individual-land.test.mjs L393](../individual-land.test.mjs#L393) |
| EX240 | P1 | Établir un procès-verbal de fin de tranche | Les réserves non levées apparaissent en annexe | Individuelle | [cases-land.test.mjs L156](../cases-land.test.mjs#L156) |

## Îlots et stock de lots · EX241 à EX260

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX241 | P1 | Générer les îlots par série | Les codes réservés sont sautés | Dédiée | [individual-land.test.mjs L401](../individual-land.test.mjs#L401) |
| EX242 | P1 | Importer un tableau de lots | Une ligne erronée indique son numéro et son motif | Individuelle | [integration.test.mjs L1267](../integration.test.mjs#L1267) · [lot-import.test.mjs L17](../lot-import.test.mjs#L17) |
| EX243 | P1 | Prévisualiser les créations en masse | La simulation ne modifie aucun stock | Individuelle | [land-simulation.test.mjs L41](../land-simulation.test.mjs#L41) · [lot-import.test.mjs L25](../lot-import.test.mjs#L25) · [cases-land.test.mjs L89](../cases-land.test.mjs#L89) |
| EX244 | P1 | Garantir la clé lotissement, îlot et lot | Le lot 12 peut exister dans deux îlots | Individuelle | [lot-import.test.mjs L34](../lot-import.test.mjs#L34) · [stock-history.test.mjs L6](../stock-history.test.mjs#L6) |
| EX245 | P1 | Gérer les suffixes bis et ter | 12 bis reste distinct de 12 | Dédiée | [individual-land.test.mjs L405](../individual-land.test.mjs#L405) |
| EX246 | P1 | Classer les lots d’angle | Le filtre restitue les lots à double façade | Dédiée | [individual-land.test.mjs L414](../individual-land.test.mjs#L414) |
| EX247 | P1 | Mesurer la façade utile | Une largeur insuffisante est signalée | Dédiée | [individual-land.test.mjs L419](../individual-land.test.mjs#L419) |
| EX248 | P1 | Définir des usages admis | Une recherche commerciale écarte le résidentiel exclusif | Dédiée | [individual-land.test.mjs L423](../individual-land.test.mjs#L423) |
| EX249 | P1 | Réserver les lots de compensation | Le commercial ne peut poser d’option publique | Dédiée | [individual-land.test.mjs L428](../individual-land.test.mjs#L428) |
| EX250 | P1 | Allouer les lots aux partenaires | Une seconde attribution active est refusée | Dédiée | [individual-land.test.mjs L436](../individual-land.test.mjs#L436) |
| EX251 | P1 | Numéroter après remaniement | L’ancienne référence retrouve le nouveau lot | Dédiée | [individual-land.test.mjs L442](../individual-land.test.mjs#L442) |
| EX252 | P1 | Diviser un lot non engagé | Le parent devient inactif et référence ses enfants | Dédiée | [individual-land.test.mjs L447](../individual-land.test.mjs#L447) |
| EX253 | P1 | Regrouper plusieurs lots libres | Les surfaces sources sont rapprochées du résultat | Dédiée | [individual-land.test.mjs L483](../individual-land.test.mjs#L483) |
| EX254 | P1 | Protéger les lots déjà engagés | Une subdivision avec promesse active est refusée | Dédiée | [individual-land.test.mjs L489](../individual-land.test.mjs#L489) |
| EX255 | P1 | Distinguer statut technique et commercial | Un lot libre mais bloqué reste invendable | Dédiée | [individual-land.test.mjs L493](../individual-land.test.mjs#L493) |
| EX256 | P1 | Tarifer par catégorie | Le tarif de façade prime selon la grille validée | Dédiée | [individual-land.test.mjs L500](../individual-land.test.mjs#L500) |
| EX257 | P1 | Dater les changements de grille | Une réservation ferme conserve son prix convenu | Individuelle | [cases-land.test.mjs L249](../cases-land.test.mjs#L249) · [stock-history.test.mjs L6](../stock-history.test.mjs#L6) |
| EX258 | P1 | Imprimer une fiche de lot par QR interne | Le code ouvre une fiche soumise aux droits | Individuelle | [lot-qr.test.mjs L30](../lot-qr.test.mjs#L30) |
| EX259 | P1 | Afficher la disponibilité par îlot | La somme des statuts exclusifs égale le stock actif | Individuelle | [cases-land.test.mjs L106](../cases-land.test.mjs#L106) |
| EX260 | P1 | Reconstituer le stock à date | Une vente postérieure ne modifie pas l’état demandé | Dédiée | [individual-land.test.mjs L504](../individual-land.test.mjs#L504) |

## Viabilisation et travaux · EX261 à EX280

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX261 | P2 | Découper les travaux en tronçons | Chaque tronçon dessert une liste de lots | Dédiée | [individual-field.test.mjs L290](../individual-field.test.mjs#L290) |
| EX262 | P2 | Suivre le débroussaillage | La surface exécutée ne dépasse pas la surface prévue sans visa | Dédiée | [individual-field.test.mjs L295](../individual-field.test.mjs#L295) |
| EX263 | P2 | Mesurer le terrassement | Les volumes validés sont exprimés en m³ | Dédiée | [individual-field.test.mjs L304](../individual-field.test.mjs#L304) |
| EX264 | P2 | Pointer les mètres de voirie | Deux attachements identiques ne doublent pas le cumul | Dédiée | [individual-field.test.mjs L313](../individual-field.test.mjs#L313) |
| EX265 | P2 | Contrôler le drainage | Un défaut de caniveau ouvre une réserve localisée | Dédiée | [individual-field.test.mjs L321](../individual-field.test.mjs#L321) |
| EX266 | P2 | Suivre l’adduction d’eau | Le réseau de rue ne vaut pas branchement individuel | Dédiée | [individual-field.test.mjs L327](../individual-field.test.mjs#L327) |
| EX267 | P2 | Suivre l’électrification | La pose des poteaux ne vaut pas mise en service | Dédiée | [individual-field.test.mjs L332](../individual-field.test.mjs#L332) |
| EX268 | P2 | Tracer les accès provisoires | Le chemin fermé disparaît des itinéraires proposés | Individuelle | [cases-property.test.mjs L161](../cases-property.test.mjs#L161) · [property-reports.test.mjs L113](../property-reports.test.mjs#L113) |
| EX269 | P2 | Planifier les dépendances de chantier | Une boucle entre tâches est refusée | Dédiée | [individual-field.test.mjs L337](../individual-field.test.mjs#L337) |
| EX270 | P2 | Enregistrer un arrêt pour intempéries | Le retard imputé apparaît séparément | Dédiée | [individual-field.test.mjs L345](../individual-field.test.mjs#L345) |
| EX271 | P2 | Comparer des devis à quantités égales | Les postes absents sont marqués non chiffrés | Dédiée | [individual-field.test.mjs L351](../individual-field.test.mjs#L351) |
| EX272 | P2 | Attacher les ordres de service | Les travaux supplémentaires exigent une référence | Dédiée | [individual-field.test.mjs L361](../individual-field.test.mjs#L361) |
| EX273 | P2 | Valider une situation de travaux | Le payable exclut le cumul déjà réglé | Dédiée | [individual-field.test.mjs L367](../individual-field.test.mjs#L367) |
| EX274 | P2 | Calculer la retenue conventionnelle | 5 % sur 1 million donne 50 000 si convenu | Dédiée | [individual-field.test.mjs L374](../individual-field.test.mjs#L374) |
| EX275 | P2 | Ventiler les coûts par surface | Deux lots de 300 et 600 reçoivent un et deux tiers | Dédiée | [individual-field.test.mjs L380](../individual-field.test.mjs#L380) |
| EX276 | P2 | Réceptionner avec réserves | La réception provisoire n’efface aucun défaut | Dédiée | [individual-field.test.mjs L392](../individual-field.test.mjs#L392) |
| EX277 | P2 | Lever une réserve de chantier | La preuve datée accompagne la levée | Dédiée | [individual-field.test.mjs L398](../individual-field.test.mjs#L398) |
| EX278 | P2 | Libérer la retenue après visa | Le versement répété est refusé | Dédiée | [individual-field.test.mjs L405](../individual-field.test.mjs#L405) |
| EX279 | P2 | Calculer le coût de revient par lot | Les coûts partagés ne sont comptés qu’une fois | Individuelle | [property-reports.test.mjs L165](../property-reports.test.mjs#L165) · [cases-property.test.mjs L79](../cases-property.test.mjs#L79) |
| EX280 | P2 | Publier l’avancement technique | Le rapport distingue mesuré, validé et payé | Individuelle | [property-reports.test.mjs L21](../property-reports.test.mjs#L21) |

## Prospection, annonces et visites · EX281 à EX300

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX281 | P2 | Identifier la source du contact | Un prospect WhatsApp conserve sa campagne d’origine | Dédiée | [individual-sales.test.mjs L341](../individual-sales.test.mjs#L341) |
| EX282 | P2 | Rapprocher les demandes répétées | Deux messages alimentent une même opportunité | Dédiée | [individual-sales.test.mjs L346](../individual-sales.test.mjs#L346) |
| EX283 | P2 | Qualifier le délai d’achat | Les demandes à moins de trente jours sont filtrables | Dédiée | [individual-sales.test.mjs L351](../individual-sales.test.mjs#L351) |
| EX284 | P2 | Calculer le temps de première réponse | Le compteur exclut les fermetures configurées | Individuelle | [cases-sales.test.mjs L394](../cases-sales.test.mjs#L394) |
| EX285 | P2 | Créer une sélection privée | Le lien expiré ne révèle aucune fiche | Dédiée | [individual-sales.test.mjs L356](../individual-sales.test.mjs#L356) |
| EX286 | P2 | Produire une annonce sans coordonnées privées | Le téléphone personnel du propriétaire est absent | Dédiée | [individual-sales.test.mjs L364](../individual-sales.test.mjs#L364) |
| EX287 | P2 | Filigraner les photos diffusées | L’original demeure intact | Dédiée | [individual-sales.test.mjs L387](../individual-sales.test.mjs#L387) |
| EX288 | P2 | Supprimer la géolocalisation publique des clichés | Les données GPS intégrées sont retirées | Dédiée | [individual-sales.test.mjs L392](../individual-sales.test.mjs#L392) |
| EX289 | P2 | Comparer les prix par canal | Une divergence déclenche une correction proposée | Dédiée | [individual-sales.test.mjs L398](../individual-sales.test.mjs#L398) |
| EX290 | P2 | Retirer les publications obsolètes | Un canal sans connecteur génère une tâche manuelle | Dédiée | [individual-sales.test.mjs L403](../individual-sales.test.mjs#L403) |
| EX291 | P2 | Organiser une tournée de lots | Les étapes sont classées par secteur | Dédiée | [individual-sales.test.mjs L409](../individual-sales.test.mjs#L409) |
| EX292 | P2 | Fixer un point de rencontre | Le repère est consultable sans carte | Dédiée | [individual-sales.test.mjs L412](../individual-sales.test.mjs#L412) |
| EX293 | P2 | Réserver un véhicule de visite | Un chevauchement de créneaux est refusé | Dédiée | [individual-sales.test.mjs L415](../individual-sales.test.mjs#L415) |
| EX294 | P2 | Préparer un bon de visite groupé | Chaque bien visité possède une ligne | Dédiée | [individual-sales.test.mjs L420](../individual-sales.test.mjs#L420) |
| EX295 | P2 | Enregistrer une absence | Le rendez-vous manqué ne compte pas comme visite réalisée | Dédiée | [individual-sales.test.mjs L425](../individual-sales.test.mjs#L425) |
| EX296 | P2 | Recueillir les observations terrain | Une photo contestée reste interne | Dédiée | [individual-sales.test.mjs L428](../individual-sales.test.mjs#L428) |
| EX297 | P2 | Programmer une contre-visite | La seconde visite référence la première | Dédiée | [individual-sales.test.mjs L433](../individual-sales.test.mjs#L433) |
| EX298 | P2 | Identifier les freins récurrents | Les refus pour accès difficile sont regroupés | Dédiée | [individual-sales.test.mjs L438](../individual-sales.test.mjs#L438) |
| EX299 | P2 | Relancer sur baisse de prix | Seuls les candidats autorisés et concernés sont proposés | Individuelle | [cases-sales.test.mjs L243](../cases-sales.test.mjs#L243) |
| EX300 | P2 | Mesurer la conversion par apporteur | Un acheteur converti compte une fois par affaire | Dédiée | [individual-sales.test.mjs L443](../individual-sales.test.mjs#L443) |

## Options et réservations · EX301 à EX320

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX301 | P1 | Contrôler l’éligibilité avant option | Un lot gelé ne peut être retenu | Dédiée | [individual-sales.test.mjs L23](../individual-sales.test.mjs#L23) |
| EX302 | P1 | Poser une option atomique | Deux demandes concurrentes donnent un seul gagnant | Dédiée | [individual-sales.test.mjs L26](../individual-sales.test.mjs#L26) |
| EX303 | P1 | Horodater selon le serveur | Changer l’heure du poste ne prolonge rien | Individuelle | [cases-sales.test.mjs L354](../cases-sales.test.mjs#L354) |
| EX304 | P1 | Fixer une échéance par programme | Le compte à rebours reprend le délai configuré | Dédiée | [individual-sales.test.mjs L66](../individual-sales.test.mjs#L66) |
| EX305 | P1 | Limiter les options par acquéreur | Le dépassement exige un visa | Dédiée | [individual-sales.test.mjs L70](../individual-sales.test.mjs#L70) |
| EX306 | P1 | Gérer la liste d’attente | Le premier inscrit reste prioritaire à rang égal | Dédiée | [individual-sales.test.mjs L75](../individual-sales.test.mjs#L75) |
| EX307 | P1 | Notifier la prochaine expiration | Une relance donnée est produite une seule fois | Dédiée | [individual-sales.test.mjs L80](../individual-sales.test.mjs#L80) |
| EX308 | P1 | Expirer automatiquement une option simple | À l’échéance le verrou sans engagement est libéré | Dédiée | [individual-sales.test.mjs L84](../individual-sales.test.mjs#L84) |
| EX309 | P1 | Protéger une option avec fonds reçus | L’expiration déclenche une revue financière | Dédiée | [individual-sales.test.mjs L88](../individual-sales.test.mjs#L88) |
| EX310 | P1 | Proroger avec justification | L’ancienne date demeure au journal | Dédiée | [individual-sales.test.mjs L92](../individual-sales.test.mjs#L92) |
| EX311 | P1 | Figer les conditions proposées | Le changement de grille ne modifie pas l’offre signée | Dédiée | [individual-sales.test.mjs L99](../individual-sales.test.mjs#L99) |
| EX312 | P1 | Enregistrer une réservation multi-lots | Un seul lot indisponible annule toute la commande groupée | Dédiée | [individual-sales.test.mjs L106](../individual-sales.test.mjs#L106) |
| EX313 | P1 | Émettre une demande de règlement | Elle ne vaut pas reçu de paiement | Individuelle | [cases-sales.test.mjs L360](../cases-sales.test.mjs#L360) |
| EX314 | P1 | Confirmer une réservation sous conditions | Le seuil seul ne remplace pas la signature exigée | Dédiée | [individual-sales.test.mjs L115](../individual-sales.test.mjs#L115) |
| EX315 | P1 | Substituer un lot avec accord | Le nouveau verrou précède la libération de l’ancien | Dédiée | [individual-sales.test.mjs L121](../individual-sales.test.mjs#L121) |
| EX316 | P1 | Changer de bénéficiaire avec contrôle | Le payeur d’origine reste identifiable | Dédiée | [individual-sales.test.mjs L125](../individual-sales.test.mjs#L125) |
| EX317 | P1 | Annuler à la demande du client | La décision de remboursement est distincte | Dédiée | [individual-sales.test.mjs L132](../individual-sales.test.mjs#L132) |
| EX318 | P1 | Traiter une annulation par l’agence | Le motif et les montants concernés sont restitués | Dédiée | [individual-sales.test.mjs L136](../individual-sales.test.mjs#L136) |
| EX319 | P1 | Transformer en dossier de vente | Le verrou persiste sans fenêtre de disponibilité | Dédiée | [individual-sales.test.mjs L141](../individual-sales.test.mjs#L141) |
| EX320 | P1 | Réconcilier les verrous orphelins | Une incohérence met le lot en quarantaine | Dédiée | [individual-sales.test.mjs L145](../individual-sales.test.mjs#L145) |

## Vente et suivi notarial · EX321 à EX340

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX321 | P1 | Enregistrer une offre écrite | La date limite est contrôlée | Dédiée | [individual-sales.test.mjs L149](../individual-sales.test.mjs#L149) |
| EX322 | P1 | Gérer les contre-offres | La nouvelle proposition référence la précédente | Dédiée | [individual-sales.test.mjs L152](../individual-sales.test.mjs#L152) |
| EX323 | P1 | Présenter les offres au mandant | Le tableau sépare prix net et délai de paiement | Dédiée | [individual-sales.test.mjs L158](../individual-sales.test.mjs#L158) |
| EX324 | P1 | Archiver le consentement du vendeur | Une acceptation verbale n’est pas classée signée | Dédiée | [individual-sales.test.mjs L163](../individual-sales.test.mjs#L163) |
| EX325 | P1 | Empêcher deux acceptations incompatibles | La deuxième opération échoue sans écriture partielle | Dédiée | [individual-sales.test.mjs L166](../individual-sales.test.mjs#L166) |
| EX326 | P1 | Choisir un office notarial | Le contact vérifié figure au dossier | Individuelle | [cases-sales.test.mjs L371](../cases-sales.test.mjs#L371) |
| EX327 | P1 | Préparer un bordereau de transmission | Seules les pièces sélectionnées apparaissent | Dédiée | [individual-sales.test.mjs L171](../individual-sales.test.mjs#L171) |
| EX328 | P1 | Tracer l’accusé de réception du notaire | Les pièces non reçues restent à traiter | Dédiée | [individual-sales.test.mjs L174](../individual-sales.test.mjs#L174) |
| EX329 | P1 | Gérer une promesse sous conditions | Chaque condition possède responsable et échéance | Dédiée | [individual-sales.test.mjs L178](../individual-sales.test.mjs#L178) |
| EX330 | P1 | Lever une condition suspensive | Une justification est exigée | Dédiée | [individual-sales.test.mjs L182](../individual-sales.test.mjs#L182) |
| EX331 | P1 | Traiter la défaillance d’une condition | Le dossier passe en revue sans confiscation automatique | Dédiée | [individual-sales.test.mjs L187](../individual-sales.test.mjs#L187) |
| EX332 | P1 | Ventiler le prix et les débours | Les estimations sont séparées des factures | Dédiée | [individual-sales.test.mjs L193](../individual-sales.test.mjs#L193) |
| EX333 | P1 | Tracer les fonds détenus chez un tiers | Ils ne majorent pas la caisse de l’agence | Dédiée | [individual-sales.test.mjs L198](../individual-sales.test.mjs#L198) |
| EX334 | P1 | Rapprocher le décompte notarial | Un écart de 1 FCFA reste explicite | Dédiée | [individual-sales.test.mjs L201](../individual-sales.test.mjs#L201) |
| EX335 | P1 | Planifier la signature finale | Une procuration expirée déclenche une alerte bloquante | Dédiée | [individual-sales.test.mjs L205](../individual-sales.test.mjs#L205) |
| EX336 | P1 | Enregistrer l’acte signé | La date et les parties sont comparées à la promesse | Dédiée | [individual-sales.test.mjs L209](../individual-sales.test.mjs#L209) |
| EX337 | P1 | Distinguer vente signée et transfert confirmé | La signature seule ne clôt pas la mutation | Dédiée | [individual-sales.test.mjs L213](../individual-sales.test.mjs#L213) |
| EX338 | P1 | Organiser la remise matérielle | Les clés et bornes remises figurent au procès-verbal | Dédiée | [individual-sales.test.mjs L216](../individual-sales.test.mjs#L216) |
| EX339 | P1 | Calculer le solde vendeur | Les avances déjà reversées sont déduites | Dédiée | [individual-sales.test.mjs L220](../individual-sales.test.mjs#L220) |
| EX340 | P1 | Clôturer la transaction | Les formalités obligatoires en attente empêchent la clôture | Dédiée | [individual-sales.test.mjs L223](../individual-sales.test.mjs#L223) |

## Vente à tempérament · EX341 à EX360

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX341 | P1 | Déduire l’acompte confirmé | 10 millions moins 2 millions laissent 8 millions | Dédiée | [individual-sales.test.mjs L232](../individual-sales.test.mjs#L232) |
| EX342 | P1 | Répartir le solde en mensualités | 100 000 sur trois termes finit par 33 334 après deux fois 33 333 | Dédiée | [individual-sales.test.mjs L235](../individual-sales.test.mjs#L235) |
| EX343 | P1 | Créer des versements trimestriels | Quatre termes couvrent un an selon la date de départ | Dédiée | [individual-sales.test.mjs L238](../individual-sales.test.mjs#L238) |
| EX344 | P1 | Prévoir des échéances saisonnières | Le calendrier accepte des dates de récolte irrégulières | Dédiée | [individual-sales.test.mjs L242](../individual-sales.test.mjs#L242) |
| EX345 | P1 | Fixer une dernière échéance majorée | Le total reste égal au solde | Dédiée | [individual-sales.test.mjs L247](../individual-sales.test.mjs#L247) |
| EX346 | P1 | Gérer le dernier jour du mois | Le 31 janvier mène au dernier jour de février selon option | Dédiée | [individual-sales.test.mjs L250](../individual-sales.test.mjs#L250) |
| EX347 | P1 | Séparer principal et frais convenus | Le capital restant exclut les frais | Dédiée | [individual-sales.test.mjs L253](../individual-sales.test.mjs#L253) |
| EX348 | P1 | Affecter un paiement partiel | 60 000 sur 100 000 laissent 40 000 | Dédiée | [individual-sales.test.mjs L258](../individual-sales.test.mjs#L258) |
| EX349 | P1 | Ventiler un versement multi-lots | La somme affectée ne dépasse pas le reçu | Dédiée | [individual-sales.test.mjs L264](../individual-sales.test.mjs#L264) |
| EX350 | P1 | Reporter un excédent | Le surplus demeure un crédit identifié | Dédiée | [individual-sales.test.mjs L270](../individual-sales.test.mjs#L270) |
| EX351 | P1 | Anticiper plusieurs échéances | Les termes soldés ne génèrent plus de rappel | Dédiée | [individual-sales.test.mjs L275](../individual-sales.test.mjs#L275) |
| EX352 | P1 | Simuler un remboursement anticipé | La simulation ne modifie pas les créances | Dédiée | [individual-sales.test.mjs L280](../individual-sales.test.mjs#L280) |
| EX353 | P1 | Geler temporairement les appels | Les sommes dues restent consultables | Dédiée | [individual-sales.test.mjs L288](../individual-sales.test.mjs#L288) |
| EX354 | P1 | Négocier un rééchelonnement | Les périodes déjà payées ne changent pas | Dédiée | [individual-sales.test.mjs L297](../individual-sales.test.mjs#L297) |
| EX355 | P1 | Comparer les plans avant signature | Le nombre de termes et le coût total sont rapprochés | Dédiée | [individual-sales.test.mjs L302](../individual-sales.test.mjs#L302) |
| EX356 | P1 | Activer un avenant financier | Les anciennes lignes futures deviennent inactives | Dédiée | [individual-sales.test.mjs L307](../individual-sales.test.mjs#L307) |
| EX357 | P1 | Suivre le retard par contrat | La plus ancienne échéance ouverte détermine l’ancienneté | Dédiée | [individual-sales.test.mjs L314](../individual-sales.test.mjs#L314) |
| EX358 | P1 | Valider une remise sur solde | La réduction possède sa propre écriture | Dédiée | [individual-sales.test.mjs L317](../individual-sales.test.mjs#L317) |
| EX359 | P1 | Produire un relevé acquéreur | Le relevé détaille chaque imputation par lot | Dédiée | [individual-sales.test.mjs L325](../individual-sales.test.mjs#L325) |
| EX360 | P1 | Solder financièrement une vente | Un reste nul ne déclenche aucun transfert de propriété | Dédiée | [individual-sales.test.mjs L330](../individual-sales.test.mjs#L330) |

## Baux et occupation · EX361 à EX380

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX361 | P2 | Orienter habitation et usage professionnel | La règle habitation ne s’applique pas au commerce | Dédiée | [individual-property.test.mjs L142](../individual-property.test.mjs#L142) |
| EX362 | P2 | Versionner les règles d’entrée | Un bail ancien garde sa version | Dédiée | [individual-property.test.mjs L148](../individual-property.test.mjs#L148) |
| EX363 | P2 | Contrôler l’avance habitation | Trois mois sont refusés sous le profil plafonné à deux | Dédiée | [individual-property.test.mjs L153](../individual-property.test.mjs#L153) |
| EX364 | P2 | Contrôler séparément le dépôt | Le plafond du dépôt est indépendant de l’avance | Dédiée | [individual-property.test.mjs L158](../individual-property.test.mjs#L158) |
| EX365 | P2 | Décomposer les frais d’entrée | Chaque ligne indique bénéficiaire, base et justificatif | Dédiée | [individual-property.test.mjs L163](../individual-property.test.mjs#L163) |
| EX366 | P2 | Contrôler la période couverte par l’avance | Le premier mois prépayé ne revient pas à payer | Dédiée | [individual-property.test.mjs L171](../individual-property.test.mjs#L171) |
| EX367 | P2 | Gérer une franchise de loyer | Les charges maintenues restent exigibles | Dédiée | [individual-property.test.mjs L177](../individual-property.test.mjs#L177) |
| EX368 | P2 | Proratiser le premier mois | 15 jours sur 30 à 120 000 donnent 60 000 | Dédiée | [individual-property.test.mjs L182](../individual-property.test.mjs#L182) |
| EX369 | P2 | Générer les appels à date fixe | Deux exécutions créent un seul terme par période | Dédiée | [individual-property.test.mjs L187](../individual-property.test.mjs#L187) |
| EX370 | P2 | Suivre l’enregistrement du contrat | Le reçu administratif est distinct de la signature | Dédiée | [individual-property.test.mjs L195](../individual-property.test.mjs#L195) |
| EX371 | P2 | Planifier la révision autorisée | Une date prématurée bloque l’application | Dédiée | [individual-property.test.mjs L201](../individual-property.test.mjs#L201) |
| EX372 | P2 | Préparer un avenant de loyer | Le nouveau montant commence à la date convenue | Dédiée | [individual-property.test.mjs L205](../individual-property.test.mjs#L205) |
| EX373 | P2 | Gérer un changement de bailleur | Les loyers passés restent attribués selon l’historique | Individuelle | [cases-property.test.mjs L253](../cases-property.test.mjs#L253) · [owner-transfer.test.mjs L32](../owner-transfer.test.mjs#L32) · [integration.test.mjs L1406](../integration.test.mjs#L1406) |
| EX374 | P2 | Documenter une sous-location | Le contrôle de l’autorisation reste visible | Dédiée | [individual-property.test.mjs L212](../individual-property.test.mjs#L212) |
| EX375 | P2 | Tracer les observations contradictoires d’entrée | Chaque partie conserve sa réserve | Dédiée | [individual-property.test.mjs L219](../individual-property.test.mjs#L219) |
| EX376 | P2 | Comparer les index d’entrée et de sortie | Un recul inexpliqué exige vérification | Dédiée | [individual-property.test.mjs L225](../individual-property.test.mjs#L225) |
| EX377 | P2 | Enregistrer un congé reçu | La date de réception est distincte de la date de départ | Dédiée | [individual-property.test.mjs L230](../individual-property.test.mjs#L230) |
| EX378 | P2 | Distinguer usure et dommage imputé | Une usure admise ne réduit pas le dépôt | Dédiée | [individual-property.test.mjs L238](../individual-property.test.mjs#L238) |
| EX379 | P2 | Justifier les retenues de sortie | Une ligne sans preuve reste en attente | Dédiée | [individual-property.test.mjs L244](../individual-property.test.mjs#L244) |
| EX380 | P2 | Restituer le dépôt par fractions | Deux restitutions ne dépassent pas le disponible | Dédiée | [individual-property.test.mjs L248](../individual-property.test.mjs#L248) |

## Charges et interventions · EX381 à EX400

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX381 | P2 | Relever les sous-compteurs | Une période déjà saisie est signalée | Dédiée | [individual-property.test.mjs L259](../individual-property.test.mjs#L259) |
| EX382 | P2 | Calculer la consommation commune | 1 000 unités moins 850 privatives donnent 150 communes | Dédiée | [individual-property.test.mjs L264](../individual-property.test.mjs#L264) |
| EX383 | P2 | Signaler une fuite probable | Un écart hors seuil crée une inspection | Dédiée | [individual-property.test.mjs L268](../individual-property.test.mjs#L268) |
| EX384 | P2 | Répartir les charges par jours occupés | Une occupation partielle reçoit sa fraction | Dédiée | [individual-property.test.mjs L273](../individual-property.test.mjs#L273) |
| EX385 | P2 | Isoler la part des logements vacants | La somme n’est pas reportée silencieusement aux voisins | Dédiée | [individual-property.test.mjs L278](../individual-property.test.mjs#L278) |
| EX386 | P2 | Régulariser les provisions | Une provision excédentaire crée un crédit | Dédiée | [individual-property.test.mjs L284](../individual-property.test.mjs#L284) |
| EX387 | P2 | Rattacher la facture de gardiennage | Seuls les bâtiments desservis participent | Dédiée | [individual-property.test.mjs L289](../individual-property.test.mjs#L289) |
| EX388 | P2 | Déclarer une panne depuis le dossier locataire | La demande reprend la bonne porte | Dédiée | [individual-property.test.mjs L297](../individual-property.test.mjs#L297) |
| EX389 | P2 | Qualifier une intervention urgente | Le délai cible suit le niveau choisi | Dédiée | [individual-property.test.mjs L302](../individual-property.test.mjs#L302) |
| EX390 | P2 | Obtenir l’accès au logement | Le créneau accepté est archivé | Dédiée | [individual-property.test.mjs L307](../individual-property.test.mjs#L307) |
| EX391 | P2 | Contrôler le budget du mandat | Le dépassement attend l’accord du bailleur | Dédiée | [individual-property.test.mjs L312](../individual-property.test.mjs#L312) |
| EX392 | P2 | Gérer une avance fournisseur | Le règlement final en tient compte | Dédiée | [individual-property.test.mjs L318](../individual-property.test.mjs#L318) |
| EX393 | P2 | Constater le service fait | Une intervention refusée ne passe pas au paiement ordinaire | Dédiée | [individual-property.test.mjs L323](../individual-property.test.mjs#L323) |
| EX394 | P2 | Refacturer selon responsabilité validée | Un montant contesté reste séparé | Dédiée | [individual-property.test.mjs L330](../individual-property.test.mjs#L330) |
| EX395 | P2 | Réouvrir sous garantie | Le nouveau ticket référence l’intervention initiale | Dédiée | [individual-property.test.mjs L337](../individual-property.test.mjs#L337) |
| EX396 | P2 | Déclarer un sinistre commun | Plusieurs logements partagent un événement | Dédiée | [individual-property.test.mjs L342](../individual-property.test.mjs#L342) |
| EX397 | P2 | Suivre le passage de l’expert | Le rapport attendu reste dans la file | Dédiée | [individual-property.test.mjs L348](../individual-property.test.mjs#L348) |
| EX398 | P2 | Rapprocher une indemnité | Le reste non couvert est chiffré | Dédiée | [individual-property.test.mjs L355](../individual-property.test.mjs#L355) |
| EX399 | P2 | Évaluer la durée d’indisponibilité | Deux fermetures superposées ne doublent pas les jours | Dédiée | [individual-property.test.mjs L360](../individual-property.test.mjs#L360) |
| EX400 | P2 | Éditer le carnet d’entretien | Le document exclut les données privées des occupants | Individuelle | [property-reports.test.mjs L7](../property-reports.test.mjs#L7) |

## Caisse et Mobile Money · EX401 à EX420

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX401 | P1 | Ouvrir une session par guichet | Une seconde ouverture simultanée est refusée | Individuelle | [logis-domain.test.mjs L190](../logis-domain.test.mjs#L190) |
| EX402 | P1 | Compter les espèces par coupure | Trois billets de 10 000 donnent 30 000 | Dédiée | [individual-finance.test.mjs L85](../individual-finance.test.mjs#L85) |
| EX403 | P1 | Distinguer Wave, Orange, MTN et Moov | Le journal filtre chaque opérateur séparément | Dédiée | [individual-finance.test.mjs L92](../individual-finance.test.mjs#L92) |
| EX404 | P1 | Identifier le portefeuille marchand | La référence inclut le compte de collecte | Dédiée | [individual-finance.test.mjs L106](../individual-finance.test.mjs#L106) |
| EX405 | P1 | Importer un relevé opérateur | Le rechargement du fichier ne double aucun flux | Dédiée | [individual-finance.test.mjs L113](../individual-finance.test.mjs#L113) |
| EX406 | P1 | Associer un justificatif client | Une capture seule ne confirme aucun paiement | Dédiée | [individual-finance.test.mjs L124](../individual-finance.test.mjs#L124) |
| EX407 | P1 | Traiter un retour opérateur authentifié | Un événement invalide reste sans effet financier | Dédiée | [individual-finance.test.mjs L134](../individual-finance.test.mjs#L134) |
| EX408 | P1 | Ignorer un retour dupliqué | Le reçu initial est retrouvé sans nouvelle écriture | Dédiée | [individual-finance.test.mjs L143](../individual-finance.test.mjs#L143) |
| EX409 | P1 | Traiter un retour tardif | Une option expirée n’est pas réactivée automatiquement | Dédiée | [individual-finance.test.mjs L155](../individual-finance.test.mjs#L155) |
| EX410 | P1 | Comparer montant attendu et reçu | Un écart passe en rapprochement manuel | Dédiée | [individual-finance.test.mjs L166](../individual-finance.test.mjs#L166) |
| EX411 | P1 | Isoler les frais opérateur | Le net crédité et le brut client restent distincts | Dédiée | [individual-finance.test.mjs L176](../individual-finance.test.mjs#L176) |
| EX412 | P1 | Enregistrer un chèque en attente | La remise ne vaut pas encaissement définitif | Dédiée | [individual-finance.test.mjs L186](../individual-finance.test.mjs#L186) |
| EX413 | P1 | Traiter un chèque rejeté | La créance correspondante est rouverte si nécessaire | Individuelle | [cases-finance.test.mjs L194](../cases-finance.test.mjs#L194) |
| EX414 | P1 | Rapprocher un virement sans référence | Deux candidats possibles empêchent l’imputation automatique | Dédiée | [individual-finance.test.mjs L195](../individual-finance.test.mjs#L195) |
| EX415 | P1 | Émettre un reçu numéroté | Le numéro reste unique après nouvelle tentative | Dédiée | [individual-finance.test.mjs L205](../individual-finance.test.mjs#L205) |
| EX416 | P1 | Réimprimer avec mention duplicata | Le journal de caisse reste inchangé | Individuelle | [test-documents-browser.cjs L64](../scripts/test-documents-browser.cjs#L64) |
| EX417 | P1 | Enregistrer une remise en banque | Le transfert ne crée aucun revenu | Dédiée | [individual-finance.test.mjs L216](../individual-finance.test.mjs#L216) |
| EX418 | P1 | Contrôler l’écart de fermeture | Le comptage inférieur de 5 000 affiche −5 000 | Dédiée | [individual-finance.test.mjs L225](../individual-finance.test.mjs#L225) |
| EX419 | P1 | Contrepasser après clôture | Le reçu initial demeure dans la période close | Dédiée | [individual-finance.test.mjs L234](../individual-finance.test.mjs#L234) |
| EX420 | P1 | Rembourser par canal vérifié | Le cumul ne dépasse pas le crédit remboursable | Dédiée | [individual-finance.test.mjs L245](../individual-finance.test.mjs#L245) |

## Comptes mandants et pilotage financier · EX421 à EX440

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX421 | P1 | Séparer fonds propres et fonds de tiers | Le prix collecté pour autrui est exclu du chiffre d’affaires agence | Dédiée | [individual-finance.test.mjs L259](../individual-finance.test.mjs#L259) |
| EX422 | P1 | Ouvrir un auxiliaire par mandant | Deux homonymes ont des soldes indépendants | Dédiée | [individual-finance.test.mjs L268](../individual-finance.test.mjs#L268) |
| EX423 | P1 | Équilibrer les écritures | Un débit sans contrepartie empêche la validation | Dédiée | [individual-finance.test.mjs L277](../individual-finance.test.mjs#L277) |
| EX424 | P1 | Configurer les correspondances SYSCOHADA | Une ligne non mappée bloque l’export définitif | Dédiée | [individual-finance.test.mjs L285](../individual-finance.test.mjs#L285) |
| EX425 | P1 | Distinguer commission acquise et encaissée | Une facture impayée reste identifiable | Dédiée | [individual-finance.test.mjs L300](../individual-finance.test.mjs#L300) |
| EX426 | P1 | Calculer les honoraires sur sommes admissibles | Un dépôt exclu ne produit aucun honoraire | Dédiée | [individual-finance.test.mjs L309](../individual-finance.test.mjs#L309) |
| EX427 | P1 | Appliquer un barème fiscal daté | Un taux absent provoque une revue sans valeur inventée | Dédiée | [individual-finance.test.mjs L315](../individual-finance.test.mjs#L315) |
| EX428 | P1 | Déduire les dépenses autorisées | Une facture en brouillon ne réduit pas le disponible | Dédiée | [individual-finance.test.mjs L324](../individual-finance.test.mjs#L324) |
| EX429 | P1 | Constituer une réserve travaux | Le montant retenu reste au crédit du mandant | Dédiée | [individual-finance.test.mjs L332](../individual-finance.test.mjs#L332) |
| EX430 | P1 | Libérer une provision inutilisée | Le disponible augmente sans nouvelle recette | Dédiée | [individual-finance.test.mjs L340](../individual-finance.test.mjs#L340) |
| EX431 | P1 | Répartir les arrondis d’indivision | Le total distribué égale exactement le montant initial | Individuelle | [cases-finance.test.mjs L72](../cases-finance.test.mjs#L72) |
| EX432 | P1 | Bloquer un reversement excessif | Un disponible de 90 000 interdit 90 001 | Dédiée | [individual-finance.test.mjs L349](../individual-finance.test.mjs#L349) |
| EX433 | P1 | Consolider plusieurs biens du même bénéficiaire | Le détail par immeuble reste accessible | Dédiée | [individual-finance.test.mjs L358](../individual-finance.test.mjs#L358) |
| EX434 | P1 | Préparer un lot de virements | Un destinataire non vérifié est écarté | Dédiée | [individual-finance.test.mjs L367](../individual-finance.test.mjs#L367) |
| EX435 | P1 | Valider les paiements à deux niveaux | Le préparateur ne peut donner le visa final | Dédiée | [individual-finance.test.mjs L375](../individual-finance.test.mjs#L375) |
| EX436 | P1 | Traiter un rejet bancaire partiel | Seule la ligne rejetée revient en attente | Dédiée | [individual-finance.test.mjs L387](../individual-finance.test.mjs#L387) |
| EX437 | P1 | Lettrer les reversements | Un même virement ne solde pas deux fois le relevé | Dédiée | [individual-finance.test.mjs L397](../individual-finance.test.mjs#L397) |
| EX438 | P1 | Produire le compte rendu de gestion | Solde initial et mouvements expliquent le solde final | Individuelle | [cases-finance.test.mjs L213](../cases-finance.test.mjs#L213) · [logis-domain.test.mjs L284](../logis-domain.test.mjs#L284) |
| EX439 | P1 | Clôturer un mois comptable | Une écriture rétroactive exige une procédure de réouverture | Dédiée | [individual-finance.test.mjs L405](../individual-finance.test.mjs#L405) |
| EX440 | P1 | Calculer la marge par programme | Le rapport distingue ventes, coût des lots cédés et stock restant | Dédiée | [individual-finance.test.mjs L413](../individual-finance.test.mjs#L413) |

## Litiges et recouvrement · EX441 à EX460

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX441 | P1 | Déclarer une suspicion de double vente | Les dossiers concurrents sont reliés au même incident | Dédiée | [individual-finance.test.mjs L432](../individual-finance.test.mjs#L432) |
| EX442 | P1 | Geler un périmètre contesté | Les lots intersectés quittent la vente | Dédiée | [individual-finance.test.mjs L442](../individual-finance.test.mjs#L442) |
| EX443 | P1 | Contester une limite | Le segment concerné est identifié au plan | Individuelle | [cases-land.test.mjs L187](../cases-land.test.mjs#L187) |
| EX444 | P1 | Signaler une occupation non résolue | Une visite contradictoire est proposée | Dédiée | [individual-finance.test.mjs L453](../individual-finance.test.mjs#L453) |
| EX445 | P1 | Isoler un montant contesté | La relance distingue le solde non contesté | Dédiée | [individual-finance.test.mjs L462](../individual-finance.test.mjs#L462) |
| EX446 | P1 | Ventiler les arriérés par ancienneté | Un terme de 31 jours sort de la tranche 1 à 30 | Dédiée | [individual-finance.test.mjs L472](../individual-finance.test.mjs#L472) |
| EX447 | P1 | Programmer une relance amiable | Une dette soldée avant envoi annule la tâche | Dédiée | [individual-finance.test.mjs L480](../individual-finance.test.mjs#L480) |
| EX448 | P1 | Tracer une promesse de paiement | Le montant promis ne réduit pas la dette | Dédiée | [individual-finance.test.mjs L489](../individual-finance.test.mjs#L489) |
| EX449 | P1 | Pointer une promesse non tenue | Le versement partiel laisse le reliquat à revoir | Dédiée | [individual-finance.test.mjs L497](../individual-finance.test.mjs#L497) |
| EX450 | P1 | Préparer un courrier pour validation | Aucun courrier ne part sans visa et autorisation | Dédiée | [individual-finance.test.mjs L506](../individual-finance.test.mjs#L506) |
| EX451 | P1 | Conserver une preuve de remise | Un échec de livraison ne devient pas réception | Dédiée | [individual-finance.test.mjs L516](../individual-finance.test.mjs#L516) |
| EX452 | P1 | Désigner un conseil externe | Son accès est limité au seul dossier confié | Individuelle | [cases-finance.test.mjs L222](../cases-finance.test.mjs#L222) |
| EX453 | P1 | Tenir le calendrier des audiences | Un renvoi conserve la date précédente | Dédiée | [individual-finance.test.mjs L523](../individual-finance.test.mjs#L523) |
| EX454 | P1 | Consigner une décision | La portée est saisie par un habilité | Individuelle | [cases-finance.test.mjs L230](../cases-finance.test.mjs#L230) |
| EX455 | P1 | Tracer une voie de recours | Le recours ouvert empêche la clôture automatique | Dédiée | [individual-finance.test.mjs L530](../individual-finance.test.mjs#L530) |
| EX456 | P1 | Suivre un protocole amiable | Une clause en retard reste signalée | Dédiée | [individual-finance.test.mjs L537](../individual-finance.test.mjs#L537) |
| EX457 | P1 | Suspendre la purge des preuves | Une pièce sous gel ne peut être détruite | Dédiée | [individual-finance.test.mjs L559](../individual-finance.test.mjs#L559) |
| EX458 | P1 | Chiffrer les coûts contentieux | Les honoraires sont distincts du principal réclamé | Dédiée | [individual-finance.test.mjs L569](../individual-finance.test.mjs#L569) |
| EX459 | P1 | Lever un gel sous double contrôle | Une autre opposition active maintient le blocage | Dédiée | [individual-finance.test.mjs L579](../individual-finance.test.mjs#L579) |
| EX460 | P1 | Rouvrir un litige clos | Le premier historique reste intact | Dédiée | [individual-finance.test.mjs L593](../individual-finance.test.mjs#L593) |

## Pièces, espaces clients et confidentialité · EX461 à EX480

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX461 | P2 | Définir les pièces par opération | Une vente et un bail ont des listes différentes | Dédiée | [individual-field.test.mjs L413](../individual-field.test.mjs#L413) |
| EX462 | P2 | Numériser un document multipage | Le lecteur conserve l’ordre validé | Individuelle | [document-packet.test.mjs L13](../document-packet.test.mjs#L13) |
| EX463 | P2 | Détecter une copie identique | Le même fichier est signalé sans dévoiler un autre client | Individuelle | [document-packet.test.mjs L23](../document-packet.test.mjs#L23) |
| EX464 | P2 | Extraire une référence par OCR | Un résultat incertain attend une confirmation humaine | Dédiée | [individual-field.test.mjs L423](../individual-field.test.mjs#L423) |
| EX465 | P2 | Gérer les originaux au coffre | Le casier est visible aux seuls dépositaires | Dédiée | [individual-field.test.mjs L469](../individual-field.test.mjs#L469) |
| EX466 | P2 | Enregistrer un prêt d’original | La date de retour attendue apparaît au registre | Individuelle | [cases-agency.test.mjs L57](../cases-agency.test.mjs#L57) · [document-packet.test.mjs L65](../document-packet.test.mjs#L65) |
| EX467 | P2 | Contrôler les versions signées | Le remplacement crée une nouvelle version | Individuelle | [document-packet.test.mjs L34](../document-packet.test.mjs#L34) |
| EX468 | P2 | Expurger un dossier de partage | La copie masque les données non autorisées | Dédiée | [individual-field.test.mjs L484](../individual-field.test.mjs#L484) |
| EX469 | P2 | Partager par lien révocable | Après révocation le téléchargement échoue | Dédiée | [individual-field.test.mjs L495](../individual-field.test.mjs#L495) |
| EX470 | P2 | Ouvrir l’espace propriétaire | Un mandant ne consulte que ses relevés autorisés | Dédiée | [individual-field.test.mjs L508](../individual-field.test.mjs#L508) |
| EX471 | P2 | Ouvrir l’espace acheteur | La progression financière est séparée des formalités | Dédiée | [individual-field.test.mjs L521](../individual-field.test.mjs#L521) |
| EX472 | P2 | Ouvrir l’espace locataire | Un ancien locataire ne voit aucun document du suivant | Dédiée | [individual-field.test.mjs L541](../individual-field.test.mjs#L541) |
| EX473 | P2 | Recevoir des pièces en ligne | Un fichier non contrôlé reste en quarantaine | Dédiée | [individual-field.test.mjs L555](../individual-field.test.mjs#L555) |
| EX474 | P2 | Vérifier une référence de reçu par QR | La réponse publique ne divulgue aucune identité | Individuelle | [lot-qr.test.mjs L57](../lot-qr.test.mjs#L57) · [integration.test.mjs L555](../integration.test.mjs#L555) |
| EX475 | P2 | Paramétrer la langue des rappels | Un modèle absent revient au français validé | Dédiée | [individual-field.test.mjs L582](../individual-field.test.mjs#L582) |
| EX476 | P2 | Préparer un message WhatsApp | La prévisualisation masque les numéros de pièces | Dédiée | [individual-field.test.mjs L600](../individual-field.test.mjs#L600) |
| EX477 | P2 | Suivre une demande d’accès aux données | L’identité est vérifiée avant remise | Dédiée | [individual-field.test.mjs L618](../individual-field.test.mjs#L618) |
| EX478 | P2 | Documenter les finalités de traitement | Chaque catégorie possède une durée à valider | Dédiée | [individual-field.test.mjs L625](../individual-field.test.mjs#L625) |
| EX479 | P2 | Purger à échéance après visa | Les pièces sous conservation obligatoire sont exclues | Individuelle | [document-purge.test.mjs L16](../document-purge.test.mjs#L16) · [cases-agency.test.mjs L243](../cases-agency.test.mjs#L243) |
| EX480 | P2 | Tenir le registre des incidents de confidentialité | Les mesures prises sont horodatées | Dédiée | [individual-field.test.mjs L635](../individual-field.test.mjs#L635) |

## Reprise, synchronisation et tableaux de bord · EX481 à EX500

| ID | Priorité | Exigence | Critère de recette | Référence | Emplacements |
|---|---|---|---|---|---|
| EX481 | P1 | Inventorier les registres JSON | Le rapport rapproche volumes et fichiers manquants | Dédiée | [individual-field.test.mjs L30](../individual-field.test.mjs#L30) |
| EX482 | P1 | Préserver les identifiants anciens | Une table de correspondance retrouve chaque dossier repris | Dédiée | [individual-field.test.mjs L42](../individual-field.test.mjs#L42) |
| EX483 | P1 | Importer les listes Excel d’agence | Les références texte gardent les zéros initiaux | Individuelle | [test-register-browser.cjs L26](../scripts/test-register-browser.cjs#L26) · [lot-import.test.mjs L10](../lot-import.test.mjs#L10) |
| EX484 | P1 | Mettre en quarantaine les lignes ambiguës | Aucune affectation arbitraire de propriétaire | Dédiée | [individual-field.test.mjs L53](../individual-field.test.mjs#L53) |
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
| EX497 | P1 | Prévoir les entrées sur 90 jours | Les promesses restent séparées des règlements confirmés | Dédiée | [individual-field.test.mjs L63](../individual-field.test.mjs#L63) |
| EX498 | P1 | Comparer les antennes à périmètre constant | Le filtre de période s’applique aux deux séries | Dédiée | [individual-field.test.mjs L75](../individual-field.test.mjs#L75) |
| EX499 | P1 | Exporter une synthèse anonymisée | Les noms et téléphones sont absents du fichier | Dédiée | [individual-field.test.mjs L90](../individual-field.test.mjs#L90) |
| EX500 | P1 | Contrôler la non-régression des anciens menus | Chaque entrée historique possède une destination testée | Individuelle | [test-historical-menus.cjs L1](../scripts/test-historical-menus.cjs#L1) |
