# Revue ivoirienne et confidentialité du scanner · cible 3.0.9

**Fiche de décision préparée le 19 décembre 2026.** À joindre au [pilote en agence](pilote-309.md). Cette revue identifie des vérifications à mener. Elle ne constitue ni une certification, ni une autorisation administrative, ni un avis juridique. La direction conserve la décision de mise en service.

## État des sources

Nouvelle tentative le 19 décembre 2026 depuis l’environnement de travail. Le relais réseau a répondu `CONNECT 403` pour les douze adresses institutionnelles ci-dessous, y compris lors de la seconde tentative. Le refus précède la consultation de ces sites. **Aucun texte officiel consolidé n’a pu être lu ou daté lors de cette vérification.** Les références reprennent les pistes du cahier fonctionnel fourni, section 4, et de la [revue 3.0.8](revue-ci-308.md). Les numéros, dates, articles, amendements et conditions d’application sont à rapprocher des publications officielles. Cette liste ne préjuge pas de la disponibilité des portails en Côte d’Ivoire.

| Domaine et repère documentaire à confirmer | Sources institutionnelles à consulter | À verser au dossier de décision |
|---|---|---|
| Données personnelles · loi n° 2013-450 du 19 juin 2013 | [ARTCI](https://www.artci.ci/) · [Communiqués](https://artci.ci/communique-de-presse-2/) · [Autorité de protection](https://www.autoritedeprotection.ci/) | Finalités et justification du traitement, formalités applicables, information des personnes, exercice des droits, destinataires, sécurité et transferts. Contrôler notamment les repères des articles 5, 7, 14 et suivants et 26 indiqués pour recherche dans la revue précédente. |
| Activité immobilière et habitation · loi n° 2019-576 du 26 juin 2019 | [Assemblée nationale](https://www.assnat.ci/) · [Ministère de la Construction](https://construction.gouv.ci/) · [Service public](https://servicepublic.gouv.ci/accueil/detaildemarcheparticulier/2/432/100) | Vérifier l’agrément de l’entité, les pouvoirs du mandataire, l’usage du local, les plafonds d’avance et de dépôt séparément, l’enregistrement, les quittances et la restitution. |
| Foncier urbain · loi n° 2020-624 du 14 août 2020 et textes d’application | [Communication gouvernementale sur l’ADU](https://www.gouv.ci/actualite/attestation-de-droit-dusage-coutumier-le-document-est-delivre-sur-les-lotissements-nouveaux-approuves-depuis-2023-ministere-2393) · [SIGFU](https://sigfu.gouv.ci/parcelles) | Retrouver la version du plan, le périmètre, le visa du professionnel, la date d’approbation et les éventuelles mesures transitoires. Instruire séparément l’ADU, l’ACD, les charges et leurs mainlevées. Aucune conclusion de propriété à partir du scan. |
| Foncier rural · loi n° 98-750 du 23 décembre 1998 dans sa rédaction applicable | [AFOR](https://www.afor.ci/) · [Procédure du certificat foncier](https://www.afor.ci/public/index.php/procedures/certificat-foncier) | Identifier la parcelle, les droits revendiqués, les procès-verbaux, les oppositions, le certificat et les suites d’immatriculation. Garder trace des divergences non réglées. |
| Bail professionnel, comptabilité et fiscalité | [OHADA](https://www.ohada.org/) · [DGI](https://www.dgi.gouv.ci/) | Rechercher l’AUDCG du 15 décembre 2010 et l’AUDCIF du 26 janvier 2017 avec le SYSCOHADA applicable. Faire confirmer le champ du bail, les obligations de tenue et de conservation, la séparation des fonds, les taux, les formalités et la facturation normalisée électronique. |

Le juriste ou le professionnel compétent renseigne pour chaque règle la publication officielle, le texte consolidé et son article, la date de consultation, la date d’effet, le champ territorial et matériel, les exceptions, la règle retenue, la pièce justificative et le nom du valideur. Si ce contrôle manque, garder la mention **À confirmer**. Le calendrier du pilote ne vaut pas échéance administrative.

## Décision préalable à la capture de documents

**Pour les essais, utiliser exclusivement des pièces fictives.** Avant la première pièce réelle, consigner la décision du responsable et les éléments ci-dessous dans l’espace sécurisé de l’agence.

| Question | Preuve demandée au responsable |
|---|---|
| Pourquoi numériser cette pièce et ces faces ? | Opération, catégorie de personne, finalité, champs indispensables et justification. Écarter le verso ou la conservation de l’original si le besoin n’est pas établi. |
| Qui traite quoi ? | Entité responsable, opérateur Windows habilité, terminal Android autorisé, rôle de contrôle, prestataires, hébergeurs, pays et destinataires. Associer chaque accès à une fonction. |
| Où vont les données ? | Diagramme daté des flux, mode OCR, caches, emplacement de la base, sauvegardes, synchronisation, exports et journaux. Vérifier les flux sortants mesurés avec une pièce fictive. |
| Quelle protection pour la personne ? | Notice d’information, fondement retenu, modalités de demande d’accès et de rectification, vérification d’identité, formalités examinées et références des réponses le cas échéant. |
| Combien de temps et qui efface ? | Décision distincte pour l’image, les champs extraits, le résultat temporaire d’appairage, les journaux, les exports, les copies locales et les sauvegardes. Identifier l’événement de départ, les gels et le responsable du contrôle de purge. |

## Contrôles techniques à exiger du pilote

### Appairage, réseau et appareils

1. Le poste Windows habilité lance une session temporaire pour une agence, une catégorie et une destination déterminées. La personne à l’accueil utilise la fonction scanner de l’APK sans saisir les identifiants de l’agence. Ce parcours ne doit exposer aucun menu métier ni autoriser la consultation des dossiers.
2. Le QR est un secret temporaire. Le lire directement sur le poste attendu, à l’abri des tiers. Ne jamais l’envoyer par messagerie, le joindre à un incident ou le conserver dans une capture d’écran. En cas de doute sur le poste ou l’affichage, abandonner l’appairage.
3. Sur Wi-Fi local, contrôler la liaison TLS et la correspondance entre l’empreinte attendue obtenue par le QR et le certificat présenté par le poste. Faire constater le refus d’une empreinte modifiée sur un banc isolé. Ne pas désactiver la vérification TLS ou accepter un certificat inconnu pour réussir un essai. La lecture d’un QR substitué reste un risque physique à prévenir.
4. Distinguer la session locale APK de la version Web servie par HTTPS avec la chaîne de confiance habituelle du navigateur. Consigner les deux essais séparément. Couper Internet pour le test local, en gardant le Wi-Fi actif. Si le réseau empêche la communication entre terminaux, demander un segment de test autorisé au référent informatique.
5. Tester expiration, utilisation concurrente, perte de réponse, déconnexion de l’opérateur et changement d’agence. Vérifier dans la base de test le nombre de pièces effectivement conservées. Une seule réponse positive à l’écran ne suffit pas à démontrer l’absence de doublons.
6. Inspecter galerie, historique, presse-papiers, miniatures, fichiers temporaires et sauvegarde automatique du téléphone après succès, annulation et redémarrage. Sur le PC, contrôler le cache, les téléchargements et les journaux. Restreindre les permissions du téléphone aux besoins du parcours.

### Extraction, validation et conservation

- [Le service scanner](../scanner-service.mjs) expose plusieurs modes d’extraction. Choisir explicitement l’OCR local pour le pilote local. Vérifier l’absence d’appel externe avec Internet disponible puis indisponible. La connexion Wi-Fi ou le seul libellé du mode ne démontrent pas le lieu réel du traitement. Examiner séparément tout prestataire distant, son contrat, ses sous-traitants, ses lieux de traitement et les formalités de transfert avant activation.
- Vérifier les faces, le cadrage, les caractères incertains, les dates et la correspondance avec la personne concernée. Une validation humaine précède la mise à jour de la fiche. L’OCR ne prouve ni l’identité du porteur ni l’authenticité du titre. Consigner le nombre de champs corrects, corrigés et illisibles sur le jeu d’essai.
- Tester l’option de conservation des originaux dans les deux états, sur les deux faces. Rechercher aussi les données dérivées, le résultat temporaire de session, les caches et les copies distantes. L’expiration d’un accès et l’effacement de toutes les copies sont deux vérifications distinctes.
- Pour un original placé sous opposition, relier le numéro du scan à la fiche de gel. Rejouer les refus de suppression directe et de purge visée, puis vérifier qu’une seule mainlevée ne lève pas deux oppositions. [Le contrôle de purge](../document-purge.mjs) et [les tests de conservation](../individual-finance.test.mjs) fournissent des points d’entrée. Examiner aussi les pièces non rattachées et les copies déjà exportées.
- Vérifier les accès sur un compte restreint et dans une autre agence. Inscrire au registre uniquement une référence interne, jamais le contenu d’une pièce ou son numéro d’identité. Conserver le journal de décision et les preuves expurgées dans l’espace habilité. Contrôler les copies après restauration sur une instance isolée.

## Écarts à examiner avant décision

- Les pieds de page par défaut de [la configuration](../licensing.mjs) et de [l’assistant](../public/logis-setup-wizard.js) ont un libellé neutre dans les fichiers examinés. Relire les anciens modèles personnalisés et les documents effectivement imprimés.
- Le contrôle de deux mois sur chaque montant résidentiel dans [le serveur](../server.mjs) et l’estimation de TVA à 18 % dans [le calcul comptable](../accounting.mjs) sont des comportements logiciels. Contrôler leur pertinence pour chaque situation avant diffusion. Une écriture d’essai ne prouve pas une déclaration fiscale.
- Le [registre de suivi](../public/conformite.js) prépare des tâches sur les données visibles. Un dossier absent de cette vue peut exister dans d’autres archives. Une clôture de tâche ne prouve aucune approbation administrative.
- Les résultats Chromium et les essais automatisés du dépôt ne prouvent pas l’isolation, la signature des paquets ou l’effacement sur les appareils physiques. Inscrire les résultats réels dans le [registre pilote](pilote-309.md).

**Incident ou doute.** Suspendre les captures, isoler le terminal, fermer les sessions concernées et préserver la chronologie expurgée. Alerter le référent sécurité et le responsable de traitement. Faire qualifier l’exposition, les obligations éventuelles d’information ou de notification et leurs délais par les personnes compétentes. Documenter la correction et refaire le test avant reprise. La décision finale indique le périmètre, les restrictions, les pièces consultées et les responsables qui la prennent.
