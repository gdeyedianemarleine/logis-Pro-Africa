# Essais des dossiers clients et de la location unique · 3.0.17

Utiliser une agence d’essai en gestion locative ou mixte, deux comptes distincts et des documents fictifs. Effectuer les visas en ligne. Le profil Super Admin doit ouvrir l’espace de la même agence.

## Qui peut intervenir ?

- Un Responsable ou un Super Admin sans restriction peut préparer les dossiers. Pour chaque visa, le second compte doit être différent de l’auteur et du dernier préparateur.
- Un Responsable ou Super Admin avec la seule restriction « Lecture seule » consulte les contrôles sans les modifier. Une autre restriction retire l’accès aux contrôles.
- Les autres profils qui ont accès aux clients et au scanner voient les alertes d’identité. Ils n’ont pas accès au registre des visas. La restriction scanner ou clients masque ces alertes. Le droit de modifier le client est requis pour corriger sa fiche.
- Lorsque le scanner ne conserve pas les images, demander au Super Admin d’examiner le réglage « Conserver l’image scannée dans l’historique » selon la politique de l’agence. Un scan sans image conservée ne peut pas alimenter le lecteur des originaux.

## Vérifier les deux visas

1. Dans **Clients**, créer ou ouvrir un Locataire ou Propriétaire. Cliquer sur l’état de ses pièces puis **Compléter l’identité**. Renseigner le type, le numéro, le recto et un verso distinct, facultatif pour un passeport. Si applicable, saisir la date d’expiration. Enregistrer.
2. Dans la fiche, choisir **Scanner un justificatif** puis **Document administratif** dans **Scanner & OCR**. Relever le numéro du scan conservé. Revenir sur le client, choisir **Joindre un document**, saisir la référence stable et la date de signature. Pour chaque face, saisir le numéro dans **Scan enregistré**, choisir Recto ou Verso et cliquer sur **Ajouter la face**. Vérifier la lecture et l’ordre. Sept faces maximum. Pour une réception en ligne, confirmer le contrôle du fichier. Si l’OCR a proposé une référence, la vérifier sur la pièce. Choisir **Validé** pour l’ordre, renseigner **Référence justificative** puis **Soumettre au visa**.
3. Le second responsable ouvre **Contrôles métier** dans **Outils** ou **Foncier & Outils**, filtre **Visa attendu**, ouvre le dossier numéroté et lit les faces avant **Viser le dossier**. En cas d’écart, choisir **Renvoyer en préparation**. Chez l’auteur, le bouton de visa est désactivé.
4. Le premier responsable revient dans **Clients → Contrôle à finaliser**, ouvre la fiche et choisit **Contrôler le dossier**. Sélectionner le justificatif visé et sa nature. Après comparaison avec les originaux, répondre Oui aux deux vérifications, saisir la référence justificative et soumettre au visa. Le second responsable reprend l’étape 3 sur ce nouveau contrôle.
5. Vérifier **Clients → Dossier validé**. Modifier le numéro d’identité puis enregistrer. L’ancien visa devient historique et la fiche rejoint **Contrôle à finaliser**. Une nouvelle version visée du justificatif remplace la précédente. Archiver cette nouvelle version ne réactive pas l’ancienne.

## Vérifier les alertes et les baux

- Dans **Pièces à suivre** sur l’accueil, cliquer sur un compteur pour retrouver les clients concernés. La date du jour reste valable et figure dans **Expiration sous 30 jours**. La veille relève de **Pièce expirée**. Les compteurs peuvent se cumuler. Les prospects et les clients anonymisés sont exclus.
- Avec le droit de modifier les baux, ouvrir **Contrats de bail → Nouveau bail**. Choisir le même locataire et un autre bien libre. Faire commencer le nouveau bail le dernier jour du premier. L’avertissement bloque l’enregistrement. Recommencer le lendemain du dernier jour. Le conflit doit disparaître. Vérifier aussi la modification et le renouvellement.
- Le contrôle porte sur la fiche locataire et ses rapprochements visés, jusqu’à dissociation visée. Il ne déduit pas une identité commune d’un simple nom identique. La vérification serveur reste déterminante si le profil ne voit pas les rapprochements. Une candidature vérifie la date d’entrée seule. Le bail vérifie toute la période.

## Preuves reproductibles

Depuis la racine avec Node, Playwright et Chromium disponibles, exécuter les commandes suivantes. Les essais utilisent des bases de démonstration isolées.

```sh
export CHROMIUM_PATH=/usr/bin/chromium
node --test dossiers-317.test.mjs client-verification.test.mjs cases-people.test.mjs document-packet.test.mjs individual-people.test.mjs
node --test --test-name-pattern='Location · un seul bien' integration.test.mjs
node scripts/test-dossiers-317-browser.cjs
node scripts/test-client-alerts-browser.cjs
node scripts/test-client-verification-browser.cjs
node scripts/test-client-history-browser.cjs
node scripts/test-lease-occupancy-browser.cjs
node scripts/test-lease-project-browser.cjs
```

Le scénario à deux comptes prépare la fiche et le scan par API, puis passe par les écrans pour les deux visas. Les alertes de différents profils sont aussi exercées avec des données simulées. Ces essais ne vérifient ni une caméra physique ni les comptes de production.
