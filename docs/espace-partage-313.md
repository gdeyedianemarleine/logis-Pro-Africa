# Démarrer le pilote connecté 3.0.13

## Créer les accès sans installer de script

Sur https://gestlocatif.vercel.app/ avec le compte Super Admin du site, ouvrir **Agences → Ouvrir le pilote**. Contrôler le nom **PILOTE 312 · ESSAI FICTIF**, choisi pour conserver la compatibilité avec le premier assistant. Taper **PILOTE**, puis cliquer sur **Créer les comptes manquants**. Aucun paiement ou abonnement ne sera créé.

Se placer hors partage d’écran. Pour chacun des cinq comptes, conserver son code personnel et son mot de passe initial dans un coffre privé. Cocher la confirmation puis passer au suivant. Vérifier les cinq comptes. Distribuer individuellement les accès et renouveler les mots de passe à la première connexion. En cas de coupure, relancer le pilote. Les comptes conformes restent inchangés. Si les accès initiaux ont été perdus, les renouveler depuis **Utilisateurs → Gérer**. Une agence ambiguë ou un profil incompatible bloque les ajouts.

| Identifiant | Essai |
| --- | --- |
| pilote312 | Configuration du volet locatif et foncier |
| pilote312.agent | Biens et clients fictifs, scanner |
| pilote312.caisse | Encaissement et reçus |
| pilote312.foncier | Lotissements et lots |
| pilote312.lecture | Lecture sans modification, scanner ni export |

## Connecter les appareils

1. Le responsable configure le pilote en ligne. Installer la PWA si demandé. Le Super Admin vérifie les identifiants des postes dans **Postes & clés** avant de générer les codes d’activation. Ce code diffère du code personnel.
2. Sous Windows, lancer **LOGIS PRO AFRICA - Espace partagé** dans le menu Démarrer, ou ouvrir le site. Dans le dossier portable, lancer `LogisProAfrica.exe --agency-online`. Le raccourci partagé ouvre le service commun dans une fenêtre Edge ou Chrome, ou dans le navigateur par défaut. Le lanceur local conserve sa propre base et son journal d’attente.
3. Sur Android utiliser le nouvel APK ou installer la PWA du même site. Vérifier le nom de l’agence sur chaque poste. Ne pas saisir une opération dans les deux espaces. Ne jamais remplacer la base commune par un export du poste.
4. Créer un prospect fictif côté bureau puis vérifier sa présence sur mobile. Modifier sa fiche sur mobile et vérifier la modification sur le bureau. Sur un troisième profil PWA, couper le réseau après connexion, créer un autre prospect, puis rétablir le réseau. Vérifier une seule fiche et aucune opération en attente. Tester la lecture seule.
5. Sur deux appareils ouvrir la même fiche, modifier et enregistrer sur le premier, puis tenter une modification concurrente sur le second. En cas de conflit, conserver la saisie, rouvrir et comparer. Pour un paiement incertain, consulter le journal et les reçus avant toute nouvelle saisie.

## Limites

La consultation des changements a lieu environ toutes les quatre secondes au premier plan, avec ralentissement en cas d’erreur. Une fenêtre de saisie ouverte ou un filtre en cours peut différer l’affichage. Le délai réseau varie. Les créations prises en charge et les modifications de visites et constats peuvent être reprises avec la même clé. Les validations et autres opérations sensibles nécessitent encore une connexion. Conserver la session et le stockage du navigateur jusqu’à la fin de la reprise. Les anciens enregistrements SQLite locaux ne sont pas fusionnés automatiquement avec le serveur. Une déduplication par clé ne reconnaît pas nécessairement deux saisies manuelles distinctes. Ne pas utiliser de données personnelles réelles pendant la recette.
