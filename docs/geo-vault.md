# Coffre privé des originaux fonciers

Le registre cadastral propose deux opérations distinctes dans « Pièces & imports ». **Déposer au coffre** conserve le fichier dans la base de l’agence. **Enregistrer sur le lot courant**, dans « Pièces locales », conserve uniquement un manifeste. La documentation des simulations locales concerne ce deuxième parcours. Les pièces auparavant enregistrées sous forme de manifeste ne sont pas transférées automatiquement.

## Déposer, rapprocher et récupérer

1. Ouvrir **Lots → Registre cadastral → choisir une fiche → Pièces & imports** avec un compte responsable ou super administrateur sans restriction.
2. Dans **Coffre privé des originaux**, choisir **Déposer un original**. Sélectionner un PDF, JPEG, PNG, TIFF, ZIP ou GeoPackage. Les octets du fichier sont conservés sans recompression.
3. Sélectionner tous les lots concernés, ou laisser le choix vide si le dossier reste à déterminer. La liste commence sans sélection. Le lot ouvert n’est jamais présumé être le bon.
4. Cliquer sur **Déposer au coffre**. Attendre la confirmation avec le numéro de l’original. En cas de réponse perdue, vérifier le coffre et redéposer exactement les mêmes octets si nécessaire. Le premier nom et le premier déposant sont conservés. Seuls les nouveaux rattachements sont ajoutés.
5. Pour le rapprochement ultérieur, ouvrir le bon lot puis **Originaux sans lot** ou **Autres originaux de l’agence**. Comparer la pièce et son empreinte, puis sélectionner **Rattacher au lot courant**. Le lien est durable. Le contrôle des lots concernés est rouvert et leur visa doit être réexaminé. Une pièce encore sans lot ne change aucun visa.
6. **Récupérer l’original** télécharge un fichier après vérification de sa taille et de son empreinte sur le serveur et le poste. La copie téléchargée relève ensuite de la protection du poste. Contrôler sa provenance et l’analyser avant ouverture.

## Intégrité et protection

- La table SQLite `geo_vault` est créée à la première écriture ou restauration. La liaison `agency_binding` doit correspondre à l’agence de la session. Chaque base a son propre index unique sur l’empreinte SHA-256. Les doublons entre agences ne sont ni recherchés ni signalés.
- Les rattachements sont des événements `files` d’action `vault` dans `geo_register`. Ils contiennent l’identifiant de la pièce et les identifiants des lots ajoutés. La file sans lot est recalculée par absence de rattachement à chaque consultation. Elle couvre les fichiers effectivement versés au coffre. Elle ne parcourt ni les disques, ni les autres applications, ni les anciens scans.
- Le dépôt et les rattachements sont atomiques avec le journal d’audit. Une répétition identique ne crée aucune seconde écriture métier. Les téléchargements sont journalisés par POST. Ni le nom, ni le contenu des originaux ne sont transmis dans l’état général ou le journal cadastral. Il n’y a aucun lien public de consultation.
- Le serveur contrôle l’extension, l’en-tête binaire, la taille et l’empreinte. Ces contrôles ne constituent ni un antivirus, ni une validation complète des formats, ni une preuve d’authenticité juridique. Le coffre ne prévoit pas de purge ou de détachement. Une nouvelle version dont le contenu diffère devient un nouvel original.
- Les sauvegardes complètes contiennent les originaux, y compris ceux sans dossier. Les écrans de simulation n’exposent que des compteurs. Le remplacement refuse d’effacer une pièce existante, d’introduire un rattachement incohérent ou de charger une pièce altérée. Sur une base vierge initialisée pour la même agence, le coffre est recréé dans la transaction de restauration.
- Un export JSON complet contient les octets encodés en base64 et reste lisible. Préférer une sauvegarde chiffrée pour tout transfert. Le coffre local utilise les protections de la base et du système de fichiers, sans chiffrement individuel des pièces.

## Limites du déploiement

Chaque pièce est limitée à 2 900 000 octets avant encodage, pour tenir dans la limite de 4 Mio de la route. Le coffre accepte 500 originaux et 10 000 liens au total, dont 500 nouveaux lots par action. Capacité brute par agence de 16 Mio en local ou 4 Mio en mode cloud. Les plafonds globaux du serveur et de l’hébergeur restent prioritaires. Le pilote Vercel limite à 32 Mio la sérialisation de l’ensemble des bases. Une sauvegarde complète peut dépasser la limite de transport HTTP de l’hébergement avant que le coffre soit plein. Dans ce cas privilégier les sauvegardes distantes internes si elles sont configurées. La lecture et les opérations du coffre nécessitent une connexion au serveur.

## Preuves locales

`node --test geo-vault.test.mjs` vérifie la déduplication, la file sans affectation, les restrictions, l’isolement de deux agences, les limites, l’annulation sur erreur SQL, une restauration chiffrée sur base vide et le refus des sauvegardes altérées. Le parcours Chromium en largeur 360 px utilise le vrai serveur local et une base en mémoire. Il contrôle le téléchargement octet par octet, la confidentialité de l’état général, le refus du GET de téléchargement et les compteurs de simulation. Il requiert Playwright et Chromium, via `CHROMIUM_PATH` ou `/usr/bin/chromium`. Aucune opération en production.
