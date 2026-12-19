# Campagne pilote en agence · Windows et Android · cible 3.0.9

**Plan proposé le 19 décembre 2026.** Aucun passage sur appareil physique ni avis d’agence n’est attesté par ce document. La version inscrite sur les installateurs, leur provenance et leur fonctionnement doivent être constatés sur place. Les [résultats antérieurs](recette-308.md) servent à préparer les essais.

## Préparer la séance

La direction désigne un responsable du pilote, un suppléant, un référent informatique, un responsable de la confidentialité et un arbitre par domaine métier. Les testeurs utilisent des comptes distincts. Pour les doubles visas, le préparateur et le valideur agissent chacun avec leur propre compte.

- Réserver un PC Windows d’agence, deux terminaux Android si possible, un accès Wi-Fi privé de test et un navigateur destiné au parcours Web. Relever modèles, versions du système, taille d’écran, version réellement installée, origine du paquet et empreinte SHA-256 du fichier. Contrôler l’éditeur et la signature de mise à jour avant installation. Distinguer cette empreinte de celle du certificat TLS du scanner.
- Utiliser une agence de test isolée et un second périmètre de test pour les refus interagences. Vérifier la restauration d’une sauvegarde de test avant modification. Prévoir un réseau local sans accès Internet, puis une fenêtre avec Internet pour tester la reprise. Ne pas ouvrir de port sur le réseau public.
- Préparer des documents synthétiques marqués « ESSAI », avec deux faces distinctes, un nom composé, une référence avec zéros initiaux, une copie inclinée et une image peu lisible. Préparer deux propriétaires homonymes, deux locataires, un bail, des biens et un lot sous opposition. Utiliser un jeu indépendant par équipe. Les paiements Mobile Money restent désactivés, y compris pendant les essais.
- Désigner le dossier protégé où seront consignées les décisions et les constats expurgés. Appliquer la [fiche de confidentialité](conformite-309.md) avant d’allumer la caméra. Ne pas filmer la séance.

## Calendrier proposé, en jours ouvrés

Les plages sont relatives au démarrage décidé par l’agence. Les cinq équipes travaillent en parallèle. Réserver deux plages quotidiennes de 90 minutes pour les essais et 30 minutes pour l’arbitrage. Prolonger la campagne si les volumes ou les corrections l’exigent. Ces durées sont logistiques.

| Période | Travaux et livrable attendu |
|---|---|
| J−2 à J−1 | Informatique et direction contrôlent les paquets, l’isolement, la restauration et les comptes. Affecter les 500 lignes à des personnes nommées. |
| J1 | Essais scanner S1 à S7 ci-dessous et refus d’accès. Essai de reprise. Décision de poursuivre ou suspendre le pilote. |
| J2 à J7 | Rejouer les 340 P1 par équipe. Réserver chaque fin de journée aux écarts critiques et aux nouveaux essais après correction. |
| J8 à J10 | Rejouer les 160 P2, y compris les documents, le partage, les sauvegardes et la synchronisation. Les contrôles de sécurité du scanner sont déjà requis à J1. |
| J11 à J12 | Refaire les refus, les parcours voisins et les tests sur le paquet corrigé. Réconcilier les comptes, les pièces et les 500 décisions. |
| J13 | Comité de décision, procès-verbal de périmètre, revue des risques résiduels et décision de déploiement, de maintien en pilote ou de retour arrière. |

| Équipe pilote et référent | Plage de la [matrice de traçabilité](tracabilite-exigences.md) | P1 | P2 |
|---|---|---:|---:|
| Direction, gestionnaire et chargé de clientèle | EX001 à EX140 | 120 | 20 |
| Foncier et géomètre | EX141 à EX280 | 80 | 60 |
| Commercial, gestion locative et technique | EX281 à EX400 | 60 | 60 |
| Caisse, comptabilité et contentieux | EX401 à EX460 | 60 | 0 |
| Documents, confidentialité et informatique | EX461 à EX500 | 20 | 20 |
| **Total** | **500 exigences distinctes** | **340** | **160** |

## Parcours à jouer devant le responsable

| Essai | Manipulation | Résultat à constater |
|---|---|---|
| S1 · Entrée | Sur Windows, ouvrir la fiche cible avec un compte habilité et demander un appairage temporaire. Sur l’APK Android, partir de l’accueil sans entrer d’identifiants et choisir le scanner. | Le PC affiche le QR temporaire. L’APK permet la capture sans donner accès aux clients, soldes, menus internes ou autres dossiers. Un compte Windows sans droit de scan ne peut pas lancer l’opération. |
| S2 · Réseau local | Relier les deux appareils au même Wi-Fi privé. Couper les données mobiles et l’accès Internet du réseau tout en maintenant le réseau local. Lire le QR directement à l’écran du PC. | L’APK joint le poste Windows sur le réseau local et vérifie l’empreinte TLS transmise par le QR. Aucun appel à une plateforme externe n’est nécessaire pour le parcours local annoncé. Relever toute dépendance au téléchargement préalable du moteur OCR. |
| S3 · Recto et verso | Capturer le recto puis le verso du spécimen. Reprendre une face floue, relire la proposition OCR, corriger une erreur et confirmer sur la fiche cible. Refaire sur un autre client fictif. | Les faces ne sont ni inversées ni dupliquées. Une reprise préserve l’autre face. La référence garde ses zéros. Les valeurs incertaines restent soumises à contrôle humain. Aucune donnée du premier client ne passe au suivant. |
| S4 · Refus | Utiliser le banc de test pour présenter une empreinte différente, un QR expiré puis un QR déjà consommé. Refuser la caméra, perdre le Wi-Fi et relancer avec une nouvelle session. | Aucun document n’est accepté sur le mauvais poste, avec une empreinte non reconnue ou par rejeu. Aucun repli HTTP, aucune désactivation de TLS. Le refus indique comment reprendre. Si aucun banc n’est disponible, consigner le test TLS comme bloqué. |
| S5 · Interruption et isolation | Fermer la fiche avant envoi, changer de compte, essayer une deuxième lecture concurrente, interrompre après envoi et rouvrir le PC. Contrôler l’autre agence et le second téléphone. | Aucune pièce transférée sur une fiche différente. Un envoi produit au plus une réception. Les sessions échues ou consommées ne redonnent pas accès au document. Contrôler les fichiers résiduels selon la fiche de confidentialité. |
| S6 · Web distinct | Depuis un navigateur, ouvrir le service Web en HTTPS avec un certificat reconnu. Refaire l’appairage Web et l’essai d’expiration. | Consigner séparément le résultat Web. Le navigateur ne doit pas demander d’accepter un certificat invalide. Le fonctionnement Web ne vaut pas preuve du parcours local APK. |
| S7 · Exploitation | Vérifier le droit de lecture, la quarantaine, l’expurgation d’une copie, la révocation d’un lien, puis la suppression sur pièce de test sous opposition et après mainlevée visée. | Contrôler les effets réels sur l’original, les copies et les accès. Conserver des résultats expurgés pour EX461 à EX480. |
| S8 · Gestion | Encaisser 40 000 puis 60 000 FCFA sur un loyer de 100 000. Rejouer la première demande, rapprocher chaque paiement et contrôler la caisse. Réserver un lot gelé. | Un reçu partiel avec solde de 60 000 puis une quittance à solde nul. Le rejeu ne double rien. La réimpression conserve le journal. Le lot gelé reste indisponible. Distinguer le QR de vérification du reçu de celui du scanner. |
| S9 · Reprise | Couper Internet, créer un constat avec photo, redémarrer, rétablir la connexion puis rapprocher la file locale et la base distante. Procéder à une restauration dans une autre instance de test autorisée. | Un seul constat, conflits exposés, fichier relisible et séparation des comptes. Comparer les identifiants et les totaux avant et après. Un succès de capture locale ne suffit pas à valider la synchronisation. |

## Une décision pour chaque exigence

1. Partir des 500 identifiants de la matrice. Si une suite automatisée vient d’aboutir, utiliser une copie de son `recette.csv` selon [la procédure](recette-308.md). Garder les résultats automatisés inchangés. L’agence conserve sa propre colonne de décision.
2. Créer une ligne maîtresse par code, de EX001 à EX500. Pour les variantes, ajouter des essais enfants avec le même code et un identifiant distinct. Distinguer Windows, APK et navigateur, rôle, date et heure d’Abidjan, version, jeu d’essai, action, attendu, observé, référence de preuve expurgée, anomalie et gravité.
3. Le référent métier inscrit son nom, la date et l’un des avis suivants. **Accepté** exige les preuves des variantes concernées. **Refusé** décrit un écart reproductible. **Bloqué** précise le prérequis manquant. **Hors périmètre** demande une justification approuvée par la direction. **À recueillir** reste le statut initial. Un refus attendu par le scénario peut constituer une réussite. Une action seulement simulée garde cette qualification.
4. Réexaminer chaque correction sans effacer le résultat antérieur. Recompter les identifiants uniques par priorité et par avis. La somme des cinq avis doit donner 500 et chaque code doit avoir exactement une ligne maîtresse. Aucun avis manquant ou hors périmètre ne compte comme réussite.

**Arrêt immédiat proposé** en cas de fuite, d’erreur de destinataire, de contournement TLS, de duplication financière ou de perte de pièce. Isoler le poste, arrêter les sessions, préserver des traces expurgées et prévenir les référents désignés. Pour revenir en arrière, bloquer les nouveaux essais, relever la file en attente, restaurer la version et la copie de test validées sur instance isolée, puis rapprocher les opérations avant reprise.

**Décision de mise en service proposée.** La direction documente le périmètre, les versions exactes, le bilan par priorité, les anomalies, les échéances internes et les responsables. Aucune bascule du périmètre concerné avec une anomalie critique, un P1 refusé ou bloqué, un scanner sans preuve d’isolation ou une restauration non vérifiée. Toute réserve P2 est examinée explicitement. Une fonctionnalité désactivée garde son statut, même si le contrôle de son historique a réussi.
