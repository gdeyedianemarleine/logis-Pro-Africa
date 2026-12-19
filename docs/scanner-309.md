# Scanner un document sur le même réseau que le PC

1. Sur le poste Windows, ouvrir Logis Pro Africa et le dossier du client. Choisir le scanner de la pièce puis l’onglet smartphone. Le poste affiche un QR temporaire.
2. Connecter le téléphone au même Wi-Fi privé. Le PC peut être raccordé par câble sur ce même sous-réseau IPv4. Dans l’APK Logis, sélectionner **Scanner le QR du PC** depuis l’accueil ou le menu. Autoriser la caméra et viser l’écran. Aucun code à saisir, aucun lien à recopier.
3. Vérifier le nom de l’agence affiché sur le téléphone. Choisir la pièce et photographier le recto puis le verso s’il y en a un. Pour un passeport, cadrer la page d’identité et la zone de lecture. Vérifier les images puis transmettre.
4. Sur le PC, comparer le nom, les prénoms, la date, le lieu de naissance, la nationalité et le numéro proposés à la pièce originale. Rectifier les erreurs avant d’appliquer les données. Un QR ne sert qu’à une transmission. Après une interruption, vérifier l’historique avant de recommencer.

## En cas de difficulté

- Installer sur les deux appareils une version compatible à partir de la 3.0.9. Si l’appareil photo standard affiche du texte, utiliser le bouton dans l’APK.
- Sur un ordinateur avec plusieurs connexions, choisir le réseau de l’agence dans la liste. Éviter les réseaux invités qui isolent les appareils. Si Windows le demande, autoriser l’accès sur le réseau privé de confiance uniquement. Conserver le pare-feu actif.
- Si la session expire, fermer l’ancien écran et demander un nouveau QR. Vérifier les horloges des deux appareils. En cas de doute sur le destinataire, annuler la session.
- Sur le site HTTPS, le QR web utilise le service en ligne. La caméra du téléphone peut demander une confirmation du navigateur. Pour travailler sans Internet entre le PC et le téléphone, utiliser l’exécutable Windows et l’APK.

## Limites du contrôle

Le poste conserve l’application principale en boucle locale. Un service HTTPS temporaire distinct accepte seulement la lecture de la session et son envoi sur les interfaces IPv4 privées du poste. L’APK vérifie le sous-réseau Wi-Fi et l’empreinte du certificat éphémère fournie par le QR. Le premier contact réserve la session locale à son adresse IP. L’adresse ne prouve pas l’identité du porteur. Garder l’écran du poste confidentiel et annuler en cas de connexion inattendue.

Le transfert local n’exige pas d’Internet. Les politiques de sauvegarde, la conservation des originaux et les opérations de synchronisation de l’agence restent distinctes. Ne pas confondre la reconnaissance de caractères avec la vérification de l’authenticité d’une pièce.

Consulter le [plan de recette](pilote-309.md) et la [fiche de confidentialité](conformite-309.md).
