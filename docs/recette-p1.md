# Recette P1 de Logis Pro Africa

La direction d’agence doit rejouer les critères sur des dossiers anonymisés représentatifs avant de prononcer la recette métier. Les libellés EX dans les tests indiquent le périmètre des scénarios, y compris les tests groupés. Un contrôle interne ne vaut ni titre foncier ni décision administrative.

## Contrôles reproductibles

Avec Node.js 24, exécuter `npm ci` et `npm test`. Pour les parcours d’interface, installer Playwright dans l’environnement de test et définir CHROMIUM_PATH vers Chromium. Exécuter les scripts test-*-browser.cjs et test-historical-menus.cjs du répertoire scripts. Ils utilisent des agences de démonstration locales.

- EX001, EX010, EX011, EX034, EX035 et EX107. Vérifier en API les profils, restrictions, refus journalisés et visas. Le secteur de validation filtre les files de travail et les totaux anonymes. Les droits d’accès restent gérés séparément. Une candidature retirée perd ses liens privés. Les documents déjà consultés ne peuvent pas être rappelés.
- EX258 et EX260. Le QR interne exige une session autorisée et une connexion pour relire le lot. L’historique commercial commence lors du déploiement et se lit à la clôture UTC. Test HTTP à cheval sur deux jours dans stock-history.test.mjs.
- EX401, EX403 à EX405, EX407 à EX409 et EX411. Les guichets sont contrôlés par caissier. Mobile Money reste désactivé. Les imports de relevés servent uniquement aux contrôles historiques. Les refus et doublons ne doivent créer aucune écriture financière.
- EX488, EX489, EX491 et EX500. Tester le redémarrage avec une photo, le changement de compte, la reconnexion et le rejeu d’une visite. Une intention de vente reste locale et ne se transforme jamais automatiquement en vente. La réouverture après expiration de session exige une connexion. L’effacement du profil peut effacer des travaux non synchronisés.

## Provenance des relevés historiques

La variable serveur LOGIS_ARCHIVE_PUBLIC_KEYS contient un objet JSON indexé par identifiant d’agence, puis opérateur et alias du portefeuille. La valeur de chaque alias est une clé publique Ed25519 au format PEM. Utiliser uniquement des clés publiques dont la provenance a été validée. Le format des lignes signées est défini par archiveMessage dans finance.mjs. Ce format interne ne remplace pas une intégration officielle auprès des opérateurs.

Avec cette configuration, une signature manquante, altérée ou rattachée à une autre agence est refusée. Sans configuration, les lignes non signées restent des archives non authentifiées. Ne pas y enregistrer de clé privée. Un rejet de chèque rouvre la créance dans les contrôles et bloque le reversement. La contrepassation effective reste une opération comptable distincte.

## Points à vérifier sur le terrain

Les tests Chromium à plusieurs largeurs ne remplacent pas les essais sur téléphones réels. Vérifier aussi les dossiers de contrôle des mandats et échéanciers avec le gestionnaire, les références notariales avec le professionnel habilité et les soldes avec le comptable. Les justificatifs d’habilitation sont déclaratifs. Les calculs et filtres locaux ne modifient pas à eux seuls les contrats ou les écritures.
