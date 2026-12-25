# Extraits réels utilisés par les essais automatiques

- `ots/` : exemples officiels du dépôt https://github.com/opentimestamps/opentimestamps-client, dossier `examples/`, copiés sans modification le 23 décembre 2026. Licence GNU LGPL version 3 ou suivante. Le fichier `hello-world.txt.ots` contient une attestation du bloc Bitcoin 358391.
- `aws-sigv4/` : cas de la suite officielle de signature AWS version 4, dépôt https://github.com/awslabs/aws-c-auth, dossier `tests/aws-signing-test-suite/v4/`, copiés sans modification le 23 décembre 2026. Licence Apache 2.0. Les clés qui y figurent sont des clés d’exemple publiques.
- L’en-tête du bloc Bitcoin 0 (genèse), utilisé dans `land-ots.test.mjs`, est une donnée publique du réseau Bitcoin.
- `nuages/` : `simple.las` et `simple.laz`, extraits du paquet laspy 2.7.0 (PyPI, dossier `tests/data/`), copiés sans modification le 23 décembre 2026. Licence BSD à 2 clauses. Même nuage de 1 065 points réels, sans compression puis compressé.
- `video-position.mp4` : mire de 64 × 64 pixels fabriquée avec ffmpeg pour ces essais, avec une piste de texte et des fiches qui contiennent une fausse position GPS. Aucune prise de vue réelle.
