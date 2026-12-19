# Commandes vocales en français

Dans une agence connectée à son compte, ouvrez **Commandes vocales**. Écrivez une phrase puis choisissez **Comprendre**, ou appuyez sur **Dicter** pour une seule phrase. Vous pouvez corriger la transcription au clavier. Cliquer sur une proposition ouvre la page ou le formulaire. Aucun formulaire ne s’enregistre automatiquement.

| Exemple | Résultat proposé |
| --- | --- |
| Ouvre les reçus | Historique des paiements et reçus |
| Cherche Cocody | Jusqu’à huit correspondances dans les contacts, biens, lotissements et lots accessibles |
| Rappelle-moi de vérifier les mandats demain | Tâche dans Conformité pour les responsables habilités. Compléter la consigne et vérifier l’échéance |
| Planifie une visite demain à 10 h | Date et heure d’Abidjan préremplies. Sélectionner le client et le bien puis vérifier les autres champs |
| Comment préparer un bail ? | Centre d’aide |

La reconnaissance des dates couvre aujourd’hui, demain et après-demain. Utilisez des chiffres pour les heures, par exemple **10 h 30**. Les tâches de conformité ont une échéance journalière. Les dates complexes, les formulations multiples et les noms propres peuvent être mal interprétés. Vérifiez chaque proposition. L’assistant ne peut ni encaisser, ni signer, ni valider une décision.

## Confidentialité

La saisie au clavier et le classement fonctionnent sur l’appareil. La dictée demande un microphone autorisé. Elle essaie uniquement le service local par défaut, via Web Speech avec `processLocally` ou le module Android LogisVoice. Le service local nécessite un système compatible et éventuellement un pack de langue française. En cas d’indisponibilité, utilisez le clavier. La case facultative de transcription en ligne autorise le service du navigateur ou du téléphone à recevoir l’audio et se réinitialise à la fermeture. Ne dictez ni secrets ni données personnelles. **Annuler la dictée** interrompt l’écoute. La limite est de 30 secondes.

Le module ne tient aucun historique vocal et n’envoie pas les commandes à un service de classement. Les informations enregistrées manuellement dans un formulaire suivent les règles habituelles de stockage et de synchronisation. Les pratiques du fournisseur de dictée dépendent de l’appareil.

## Moteur et essais

Le classifieur naïf bayésien multinomial de `public/voice.js` adapte [bayes 1.0.0](https://www.npmjs.com/package/bayes/v/1.0.0) de Tolga Tezel, licence MIT reproduite dans le fichier. Un petit corpus français embarqué entraîne le classement des pages par comptage de mots, avec lissage de Laplace. Les mots inconnus sont ignorés. Les deux premières propositions doivent avoir un rapport de scores d’au moins 1,5. Ce seuil sert à écarter les ambiguïtés et ne garantit aucune précision statistique. Les préparations de formulaires, recherches, refus et demandes d’aide suivent des règles explicites. Aucune donnée de l’agence ne sert à entraîner ce modèle.

```sh
node --test voice.test.mjs
CHROMIUM_PATH=/usr/bin/chromium node scripts/test-voice-browser.cjs
```

Le parcours Chromium utilise un serveur éphémère, une agence de démonstration et des transcriptions simulées. Il vérifie la confirmation, les droits, l’absence d’écriture automatique, l’annulation et le consentement réseau. La qualité acoustique, les permissions réelles et les services de dictée restent à vérifier sur chaque appareil cible.
