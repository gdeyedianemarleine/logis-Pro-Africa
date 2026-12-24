# Vidéos de prise en main

Deux vidéos présentent l’application, une par métier : `public/formation-locatif.mp4` et `public/formation-foncier.mp4`. Dans l’application, choisir **Démonstration vidéo** depuis Mes raccourcis ou le Centre d’aide. Une agence locative ne voit que la vidéo locative ; une agence foncière, que la vidéo foncière. Le lecteur donne accès à chaque chapitre, aux sous-titres français et au téléchargement. La vidéo n’est demandée qu’à son ouverture et n’est pas gardée hors connexion : la télécharger au préalable si besoin.

Les écrans sont ceux de l’application réelle, filmés sur une base de démonstration fictive. Aucun compte réel n’est utilisé.

## Refaire une vidéo

1. Modifier les phrases et les gestes dans `scripts/video/scenes-locatif.cjs` ou `scenes-foncier.cjs`, et les titres dans `public/guide-data.js`.
2. Produire la voix : `python scripts/video/voix.py phrases.json modele.onnx <travail>/voix`.
3. Filmer : `node scripts/video/filmer.cjs <locatif|foncier> <travail> <part> <parts> [chapitres]`.
4. Monter : `node scripts/video/monter.cjs <locatif|foncier> <travail>` (FFmpeg requis). Les sous-titres, repères et images des fiches sont écrits en même temps.
5. Mettre à jour les documents : `node scripts/video/document.cjs`.

## Crédits

Voix de synthèse [sherpa-onnx et Piper fr_FR-siwis-medium](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models), d’après le [corpus SIWIS](https://datashare.is.ed.ac.uk/handle/10283/2353) sous [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Piste générée, normalisée et synchronisée aux actions.

## Gestion locative · 10:09

- 00:00 · Le tableau de bord
- 00:29 · Se repérer dans les menus
- 00:51 · Régler votre agence
- 01:17 · Ajouter un client
- 01:46 · Les propriétaires
- 02:05 · Le mandat de gestion
- 02:24 · Les biens immobiliers
- 02:49 · La carte du patrimoine
- 03:02 · Louer un bien
- 03:29 · Le contrat de bail
- 03:43 · Encaisser un loyer
- 04:09 · Reçus et quittances
- 04:31 · Suivre et relancer
- 04:52 · Les impayés anciens
- 05:10 · La vie du bail
- 05:33 · Les locations meublées
- 05:47 · L’état des lieux
- 06:06 · La maintenance
- 06:23 · Le devis de réparation
- 06:42 · Rendre une caution
- 06:57 · La caisse du jour
- 07:12 · Reverser au propriétaire
- 07:31 · Bilans mensuels et annuels
- 07:50 · Comptabilité et documents
- 08:16 · Prospects et visites
- 08:36 · Portails et paiement en ligne
- 08:55 · La messagerie
- 09:10 · Scanner avec le téléphone
- 09:25 · L’assistant
- 09:39 · Conformité et visas
- 09:51 · Sans réseau et aide

## Gestion foncière · 08:50

- 00:00 · L’espace foncier
- 00:28 · Se repérer dans les menus
- 00:45 · Le tableur foncier
- 01:13 · Le contrôle cadastral
- 01:38 · La carte foncière
- 02:03 · Images satellite et relief
- 02:24 · Autour du terrain
- 02:39 · L’atelier topographique
- 03:08 · Le récepteur GNSS
- 03:22 · Les preuves de terrain
- 03:41 · Les procédures foncières
- 04:00 · Procès-verbaux et signatures
- 04:23 · Créer un lotissement
- 04:38 · Gérer les lots
- 05:02 · La force de vente
- 05:21 · Relances et demandes
- 05:41 · Visites 360° et sur place
- 05:52 · Les copropriétés
- 06:10 · Trésorerie et pièces
- 06:24 · Rapports et objectifs
- 06:47 · L’expertise
- 07:01 · Calculs et lecture d’images
- 07:20 · Missions et équipes
- 07:41 · La relation client
- 07:54 · Accès externes et sécurité
- 08:15 · Direction et outils communs
- 08:34 · Sans réseau et aide
