# GEO056 · Retirer une annonce litigieuse

## Procédure en agence

1. Dans **Lots → Registre cadastral**, sélectionner le lot et ouvrir **Décision**. Ouvrir une opposition motivée ou suspendre la commercialisation. L’opposition vise aussi les parcelles descendantes connues. La suspension reste locale.
2. Consulter **Retraits externes**. Chaque annonce visée possède son numéro, même si le même canal en diffuse plusieurs. Dans l’atelier CRM, consulter le suivi des annonces pour retrouver les dossiers à traiter, y compris ceux archivés depuis l’ouverture de l’opposition.
3. Contacter effectivement le diffuseur. Dans la carte de l’annonce, saisir le détail ou la référence de la demande puis choisir **Consigner la demande**. Pour un canal absent du CRM, utiliser **Suivre un retrait externe** et indiquer le diffuseur et le motif.
4. À réception de la réponse, revenir sur la demande et choisir **Consigner la confirmation** avec sa référence. Un retrait déjà confirmé ne peut pas servir à une autre annonce. Une nouvelle publication doit avoir son propre dossier.
5. Traiter séparément la cause du litige. Archiver une annonce ou lever l’opposition ne solde aucune demande. La confirmation ne lève aucune opposition. Le visa interne reste soumis aux contrôles du registre.

## Effets et limites

- Le registre conserve, dans la décision, le numéro du lot, celui du dossier d’annonce et son canal. Les décisions de retrait sont datées et attribuées par le serveur. Une confirmation renvoie à une demande préalable du même lot et du même canal.
- Une annonce enregistrée à retirer ou en attente de réponse suspend la commercialisation du lot. Une demande manuelle sur un canal sans annonce associée reste visible dans le suivi et n’immobilise pas à elle seule un lot. Ouvrir une opposition en cas de litige.
- La création de texte d’annonce, la consultation d’une sélection et le bon de visite sont suspendus dès que le client reçoit l’état bloqué. Un seul lot en litige suspend le groupe. La demande de règlement d’une option groupée est masquée. Les encaissements passés ne sont pas modifiés.
- Les relances pour baisse du prix d’une annonce retirée restent interdites après confirmation. Les substitutions réexaminent le mandat du programme cible. Un acte signé et visé empêche le retour à une simple prévision de signature.
- Aucune API de diffuseur n’est sollicitée. La confirmation est déclarée par l’agence et n’authentifie pas la réponse du diffuseur. Les copies déjà remises à des tiers et les postes hors ligne ne peuvent pas être effacés à distance. Les retraits ne sont pas enregistrés hors connexion.
- L’inventaire automatique est établi pour les annonces visées au moment de chaque nouvelle opposition ou suspension. Pour un gel plus ancien, un simple gel de fiche ou un canal non renseigné, vérifier les annonces existantes et consigner les demandes manuellement. Aucune diffusion historique n’est inventée.

## Vérification locale

Exécuter depuis la racine du dépôt avec Chromium disponible.

```sh
CHROMIUM_PATH=/usr/bin/chromium node --test geo-withdraw.test.mjs geo-register.test.mjs cases-sales.test.mjs individual-sales.test.mjs
```

Les huit tests de `geo-withdraw.test.mjs` comprennent deux parcours HTTP sur base en mémoire et un parcours Chromium en 360 × 780. Ils vérifient notamment la confirmation par annonce, la levée et l’archivage pendant une demande, les descendants, l’absence de motif dans le résumé CRM et le refus d’une relance après retrait. Les scénarios de vente couvrent aussi les groupes, la substitution et la chronologie d’un acte. Les tests n’envoient aucun message à des diffuseurs réels.
