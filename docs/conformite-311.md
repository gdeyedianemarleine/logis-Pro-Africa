# Côte d’Ivoire · registre de revue 3.0.11

**Point au 19 décembre 2026.** Le [registre des 500 exigences](Revue-500-v311.csv) prépare la revue par l’agence. Aucun texte officiel n’a pu être consulté pendant cette passe. Aucun avis favorable, agrément, délai réglementaire ou certificat de conformité n’est déduit des tests.

## Ce qui a été vérifié

Le rapprochement avec le CSV du cahier fonctionnel donne 500 identifiants uniques de EX001 à EX500, 25 modules de 20 lignes, 340 P1 et 160 P2. Les identifiants, priorités, modules, intitulés et critères de recette correspondent ligne à ligne. Les 76 groupes de contrôles complémentaires proposent un interlocuteur, une vérification concrète et une preuve à réunir. Ces affectations servent à commencer l’instruction, elles ne déterminent pas à elles seules quelle autorité a compétence.

- 490 lignes renvoient à une piste externe à vérifier. Le blocage réseau est consigné dans le statut des sources.
- 10 lignes renvoient d’abord à une procédure interne. Leur classement ne dispense pas d’examiner les textes applicables.
- Les 500 avis restent à recueillir. Les colonnes de décision sont vierges. Les repères de tests proviennent de la [matrice logicielle](tracabilite-exigences.md). Le générateur contrôle les références sans exécuter ces tests.

## Journal de recherche institutionnelle

Deux passages le 19 décembre 2026 sur les 22 adresses ci-dessous. Pour chacune, le relais a répondu `CONNECT 403` et curl a enregistré `000` pour la réponse de destination. La tentative s’arrête avant la lecture des pages. Leur disponibilité publique, leur contenu et l’actualité des liens restent inconnus. Les références issues du cahier fonctionnel et des [recherches antérieures](conformite-309.md) sont des pistes à confronter à une publication officielle datée. Un portail de démarches ou un communiqué peut orienter la recherche du texte applicable.

| Recherche à mener | Points d’entrée essayés | Question à trancher sur pièces |
|---|---|---|
| Publication et version des textes | [Secrétariat général du Gouvernement](https://www.sgg.gouv.ci/) · [Assemblée nationale](https://www.assnat.ci/) · [Justice](https://www.justice.gouv.ci/) · [Gouvernement](https://www.gouv.ci/) | Retrouver publication, modifications, textes d’application, dates d’effet et régime transitoire au jour de l’opération. |
| Activité immobilière et habitation, loi n° 2019-576 à rechercher | [Construction](https://construction.gouv.ci/) · [Autre adresse du ministère](https://www.construction.gouv.ci/) · [Service public](https://servicepublic.gouv.ci/accueil/detaildemarcheparticulier/2/432/100) | Examiner agrément, pouvoir de gérer, type du bail, plafonds distincts d’avance et de garantie, reçu partiel, quittance et restitution. |
| Urbanisme, loi n° 2020-624 à rechercher | [Communication sur l’ADU](https://www.gouv.ci/actualite/attestation-de-droit-dusage-coutumier-le-document-est-delivre-sur-les-lotissements-nouveaux-approuves-depuis-2023-ministere-2393) · [SIGFU](https://sigfu.gouv.ci/parcelles) | Examiner plan approuvé, lot, îlot, pouvoirs du professionnel, date et périmètre. Instruire séparément ADU, ACD, oppositions et mainlevées. Aucune conclusion sur la propriété à partir de la seule fiche. |
| Domaine rural, loi n° 98-750 et modifications à retrouver | [Agriculture](https://www.agriculture.gouv.ci/) · [Autre adresse du ministère](https://agriculture.gouv.ci/) · [AFOR](https://www.afor.ci/) · [Certificat foncier](https://www.afor.ci/public/index.php/procedures/certificat-foncier) | Confirmer le régime de la parcelle, les droits allégués, le traitement des oppositions et la portée des actes successifs. |
| Protection des données, loi n° 2013-450 à examiner | [ARTCI](https://www.artci.ci/) · [Communiqués](https://artci.ci/communique-de-presse-2/) · [Autorité de protection](https://www.autoritedeprotection.ci/) | Documenter finalités, justification, formalités, information, droits, accès, durées et transferts liés au scanner, à l’OCR, aux copies hors ligne et aux sauvegardes distantes. |
| Fiscalité et formalités | [Finances](https://www.finances.gouv.ci/) · [Budget](https://www.budget.gouv.ci/) · [DGI](https://www.dgi.gouv.ci/) | Obtenir le barème applicable à la période, vérifier assiette, régime, exemptions, enregistrement, forme de facture et justificatif requis. Garder les calculs logiciels au statut de simulations avant rapprochement. |
| Sources régionales complémentaires | [OHADA](https://www.ohada.org/) · [Actes uniformes](https://www.ohada.org/actes-uniformes/) · [BCEAO](https://www.bceao.int/) | Faire examiner l’AUDCG pour l’usage professionnel, l’AUDCIF et le SYSCOHADA pour les flux et la tenue des comptes. Pour EX403 à EX411, limiter la recette aux historiques et simulations internes. Mobile Money reste désactivé. |

## Comment instruire une ligne

1. Copier le registre pour le [pilote en agence](pilote-309.md). Sélectionner un code, identifier l’activité, le lieu, le rôle, la date et le régime de l’opération. Ajouter les autres sources pertinentes si le cas croise plusieurs domaines.
2. Le référent relève le texte ou la procédure, la publication et sa version, l’article, les dates de prise d’effet et de consultation, les exceptions et le champ retenu. Si la source manque, consigner l’incertitude et suspendre toute conclusion sur cette règle.
3. Rejouer le critère sur données fictives, avec un cas autorisé et un refus attendu lorsque pertinent. Pour un changement de bailleur EX373, comparer par exemple l’ancienne ventilation, le visa, la date d’effet et l’affectation du règlement suivant. Joindre uniquement une référence à la preuve expurgée conservée dans un espace habilité. Exclure les pièces d’identité, QR, identifiants d’accès et liens privés du registre.
4. Noter l’écart et l’action, distinguer le résultat technique de l’avis du professionnel, puis faire dater la décision de l’agence. Motiver toute exclusion. Réexaminer la ligne après évolution du texte ou du logiciel.

## Reproduction

Depuis la racine du projet, avec Node.js 24, exécuter `node scripts/revue-ci.mjs nouvelle-revue.csv` vers un fichier inexistant. Le [générateur](../scripts/revue-ci.mjs) refuse d’écraser une revue annotée. Le CSV UTF-8 avec marqueur initial contient 24 colonnes séparées par un point-virgule. Les statuts de recherche reflètent cette passe datée. La génération locale ne relance aucune requête institutionnelle.
