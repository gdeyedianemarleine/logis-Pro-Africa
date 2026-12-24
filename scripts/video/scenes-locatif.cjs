// Scénario de la vidéo locative · une phrase dite, puis les gestes faits à l’écran pendant cette phrase.
module.exports=[
['accueil',[
  ['Bienvenue dans Logis Pro Africa, gestion locative. Cette vidéo montre chaque étape, du premier client jusqu’aux bilans. Les données affichées sont fictives.',[['see','.dash-hero']]],
  ['Le tableau de bord résume le mois : les encaissements, les loyers en retard et ceux à venir.',[['see','text=Encaissements du mois'],['wait',900],['see','text=Loyers en retard'],['wait',900],['see','text=À venir']]],
  ['Les boutons du dessous ouvrent les gestes du quotidien : encaisser un loyer, louer un bien, ajouter un client ou scanner une pièce.',[['see','main >> text=Encaisser un loyer'],['wait',700],['see','main >> text=Nouvelle location'],['wait',700],['see','main >> text=Nouveau client'],['wait',600],['see','main >> text=Scanner une pièce']]],
  ['Plus bas, vous retrouvez vos raccourcis, les alertes et l’activité récente.',[['scroll',420],['wait',1300],['scroll',420]]]]],
['menu',[
  ['Le menu de gauche regroupe tous les écrans par thème : loyers, gestion locative, entretien, finances, clients et outils.',[['scroll',-2000],['side',500],['wait',1200],['side',500],['wait',1200],['side',-2000]]],
  ['Pour aller plus vite, cherchez un bien ou un client en haut de l’écran, ou appuyez sur Contrôle et K.',[['see','#top input, #top [class*=search]']]],
  ['Le bouton en forme de lune active l’affichage sombre. L’indication En ligne confirme que vos saisies partent bien au serveur.',[['see','#top >> text=En ligne'],['wait',1200],['btn','#top [aria-label*="sombre" i], #top [title*="sombre" i], #top [aria-label*="thème" i]'],['wait',1600],['btn','#top [aria-label*="clair" i], #top [title*="clair" i], #top [aria-label*="thème" i]']]]]],
['parametres',[
  ['Avant tout, ouvrez Paramètres. Le nom, l’adresse et le téléphone de l’agence figurent sur les reçus et les contrats.',[['menu','settings'],['see','main input >> nth=0']]],
  ['Plus bas, les barèmes préremplissent les nouveaux contrats : jour d’échéance, dépôt, avance et commission.',[['scroll',600],['wait',1000],['scroll',500]]],
  ['Le bouton Personnaliser Contrats et Reçus permet de modifier les textes, le logo, le cachet et la couleur de vos documents.',[['btn','Personnaliser Contrats'],['wait',1500],['see','[name=leaseClauses]']]],
  ['Enregistrez vos changements. Ils s’appliquent aux prochains documents.',[['see','dialog >> text=Enregistrer mes modèles'],['wait',900],['close']]]]],
['clients',[
  ['L’écran Clients réunit les propriétaires, les locataires et les prospects. Cherchez toujours la personne avant de créer une fiche.',[['menu','contacts'],['wait',500],['see','main input[type=search], main input >> nth=0']]],
  ['Cliquez sur Ajouter un client. Le formulaire avance en six étapes : identité, contacts, profession, pièce, garant et validation.',[['btn','Ajouter un client'],['wait',700],['see','dialog >> text=1. Identité'],['wait',700],['see','dialog >> text=4. Pièce ID']]],
  ['Choisissez le rôle, puis saisissez le nom et les prénoms comme sur la pièce d’identité.',[['fill','lastName','Kouamé'],['fill','firstName','Awa Estelle']]],
  ['Vous pouvez aussi scanner la pièce, recto et verso. L’application propose le texte lu, et vous le vérifiez.',[['see','dialog >> text=Scanner une pièce'],['wait',1500],['close']]]]],
['proprietaires',[
  ['Dans Propriétaires, chaque ligne montre les biens confiés, les loyers encaissés, les impayés et le montant à reverser.',[['menu','proprietaires'],['wait',700],['see','main >> text=Encaissé'],['wait',900],['see','main >> text=Impayé']]],
  ['Ouvrez un propriétaire pour voir ses informations, tous ses biens et leur occupation.',[['btn','Issa Doumbia'],['wait',900],['scrolldlg',300]]],
  ['Depuis cette fiche, vous pouvez ajouter plusieurs biens, créer un mandat global ou afficher le bilan des baux.',[['see','dialog >> text=Ajouter des biens'],['wait',900],['see','dialog >> text=Mandat global'],['wait',900],['see','dialog >> text=Bilan des baux'],['wait',500],['close']]]]],
['mandats',[
  ['Le mandat autorise votre agence à gérer le bien. Ouvrez Mandats de gestion.',[['menu','mandates']]],
  ['Cliquez sur Nouveau mandat. Choisissez le propriétaire, la commission et les dates, puis cochez les biens concernés.',[['btn','Nouveau mandat'],['pick','ownerId',2],['wait',500],['fill','commission','10'],['see','[name=start]']]],
  ['Après l’enregistrement, le bouton Document prépare le mandat à imprimer et à faire signer.',[['close'],['see','main >> text=Document >> nth=0']]]]],
['biens',[
  ['Dans Biens immobiliers, vous voyez en un coup d’œil les biens libres et les biens loués.',[['menu','properties'],['wait',500],['see','main >> text=Libre >> nth=0']]],
  ['Pour en ajouter un, indiquez le propriétaire, le type, la commune, les pièces, la surface et le loyer.',[['btn','Ajouter un bien'],['pick','ownerId',1],['fill','name','Résidence Akwaba · étage 2 · porte 4'],['scrolldlg',260],['wait',600],['see','[name=rooms]']]],
  ['Le bouton Géolocaliser place le bien sur la carte. Vous pouvez aussi joindre une photo.',[['see','dialog >> text=Géolocaliser'],['wait',900],['see','dialog >> text=Photo du bien']]],
  ['La fiche d’un bien réunit son propriétaire, tous ses locataires, ses baux, ses reçus et ses travaux.',[['close'],['fillcss','main input[type=search], main input >> nth=0','Villa Serena'],['wait',500],['btn','Villa Serena'],['wait',700],['scrolldlg',320]]]]],
['carte',[
  ['Patrimoine et Carte affiche les mêmes biens en grille, en tableau ou sur la carte.',[['close'],['menu','patrimoine-pro'],['wait',900],['btn','Tableau'],['wait',900],['btn','Carte']]],
  ['Filtrez les biens occupés, disponibles ou en travaux. Le taux d’occupation est calculé pour vous.',[['btn','Grille'],['btn','Disponible'],['wait',900],['see','main >> text=Taux d’occupation']]]]],
['location',[
  ['Pour louer un bien, le plus simple est Nouvelle location. L’application vous guide du bien jusqu’au bail.',[['menu','leases'],['btn','Nouvelle location'],['wait',500]]],
  ['Un bail dure un an, renouvelable. Saisissez la date de début, la date de fin se calcule toute seule.',[['see','dialog input >> nth=0'],['wait',1200],['see','dialog input >> nth=4']]],
  ['Choisissez un bien libre, ou créez-le sur place. Sélectionnez ensuite le locataire et joignez sa pièce d’identité.',[['see','dialog select >> nth=0'],['wait',1400],['see','dialog >> text=Continuer']]],
  ['L’avance versée à l’entrée règle les premiers mois de loyer. Le dépôt de garantie reste séparé.',[['close'],['btn','Nouveau bail'],['wait',500],['scrolldlg',300],['see','[name=deposit]'],['wait',900],['see','[name=advance]']]]]],
['bail',[
  ['Dans Contrats de bail, vous retrouvez tous les contrats avec leur date de fin et leur état.',[['close'],['menu','leases'],['see','main >> text=En cours >> nth=0']]],
  ['Le bouton Document affiche le contrat complet, prêt à imprimer ou à enregistrer en PDF.',[['btn','Document'],['wait',900],['scrolldlg',500],['wait',900],['scrolldlg',500]]],
  ['Relisez les clauses avec le locataire avant la signature.',[['wait',900],['close']]]]],
['encaisser',[
  ['Voici le geste le plus courant : encaisser un loyer. Cliquez sur Encaisser un loyer et choisissez le locataire.',[['menu','payments'],['btn','Encaisser un loyer'],['wait',600],['pick','leaseId',3]]],
  ['Cochez un ou plusieurs mois. Le montant se met à jour, et vous pouvez saisir un versement partiel.',[['see','dialog input[type=checkbox], dialog [name=amount]'],['wait',1300],['fill','amount','50000']]],
  ['Choisissez le mode de paiement : espèces, virement ou chèque. Ajoutez la référence du virement ou le numéro du chèque.',[['pick','method',1],['wait',800],['fill','reference','VIR-2026-0458']]],
  ['Vérifiez, puis appuyez une seule fois sur Encaisser et générer le reçu.',[['see','dialog >> text=Encaisser et générer le reçu'],['wait',1000],['btn','Encaisser et générer le reçu'],['wait',1500]]]]],
['recu',[
  ['Le reçu est créé aussitôt avec son numéro. Un paiement complet donne une quittance, un versement partiel donne un reçu.',[['closeall'],['menu','payments'],['wait',500],['btn','DEMO-2026-0110'],['wait',700]]],
  ['Trois formats sont proposés : A5, A4 détaillé et ticket thermique.',[['btn','A4 Détaillé'],['wait',1200],['btn','Ticket Thermique'],['wait',1200],['btn','A5 Officiel']]],
  ['Pour un duplicata, retrouvez le paiement dans cette liste. Ne saisissez jamais deux fois le même versement.',[['see','dialog >> text=Imprimer / PDF'],['wait',900],['close']]]]],
['echeances',[
  ['Suivi des loyers montre, pour chaque mois, le total attendu, l’encaissé et le reste à recouvrer.',[['menu','dues'],['wait',500],['see','main >> text=Total attendu'],['wait',900],['see','main >> text=Reste à recouvrer']]],
  ['Chaque ligne indique l’état du loyer. Vous pouvez encaisser ou relancer sans changer d’écran.',[['scroll',350],['see','main button >> text=Relancer >> nth=0']]],
  ['Relancer prépare un message adapté. Choisissez le ton, relisez, puis envoyez-le par WhatsApp, par courriel ou en lettre.',[['btn','Relancer'],['wait',800],['see','dialog select'],['wait',900],['see','dialog >> text=WhatsApp'],['wait',700],['see','dialog >> text=Lettre PDF'],['wait',500],['close']]]]],
['recouvrement',[
  ['Pour les retards anciens, ouvrez Recouvrement. Les impayés sont classés par ancienneté.',[['menu','recovery'],['wait',600],['btn','+90j'],['wait',1000],['btn','Tous']]],
  ['Relance et Promesse garde la trace de chaque échange : la date, le moyen utilisé, le montant promis et le jour prévu.',[['btn','Relancer / Promesse'],['wait',700],['see','[name=channel]'],['wait',800],['fill','promisedAmount','150000']]],
  ['Répartir affecte un règlement aux loyers les plus anciens d’abord.',[['close'],['see','main button >> text=Répartir >> nth=0']]]]],
['viebail',[
  ['Vie du bail suit ce qui change pendant la location : révisions de loyer, compteurs, assurances, procédures et immeubles.',[['menu','vie-bail'],['btn','Compteurs'],['wait',700],['btn','Assurances et sinistres'],['wait',700],['btn','Procédures'],['wait',700],['btn','Immeubles']]],
  ['Pour une révision, saisissez l’indice, le nouveau loyer, le préavis et la référence du texte. L’application ne fournit aucun indice légal.',[['btn','Révisions'],['btn','Préparer une révision'],['wait',600],['see','[name=noticeDays]'],['wait',900],['see','[name=legalRef]']]],
  ['Le nouveau loyer s’applique partout à partir de la date choisie.',[['see','[name=newRent]'],['wait',800],['close']]]]],
['meubles',[
  ['Pour la courte durée, ouvrez Locations meublées. Enregistrez d’abord le tarif par nuit et les saisons.',[['menu','meubles'],['btn','Ajouter un tarif'],['wait',500],['pick','propertyId',1],['fill','label','Tarif de base'],['fill','nightly','35000']]],
  ['Le calendrier refuse deux séjours aux mêmes dates. L’acompte et le solde sont suivis séparément.',[['btn','Enregistrer le tarif'],['wait',1200],['scroll',250]]]]],
['etatlieux',[
  ['À l’entrée et à la sortie, créez un état des lieux. Choisissez le bail et le type de constat.',[['closeall'],['menu','inspections'],['btn','Nouvel état des lieux'],['wait',500],['pick','leaseId',2],['see','[name=kind]']]],
  ['Pour chaque élément, notez l’état, ajoutez une remarque et une photo. Relevez aussi les compteurs et les clés.',[['close'],['btn','Les Alizés B2'],['wait',900],['scrolldlg',300],['wait',900],['scrolldlg',300]]],
  ['À la sortie, comparez avec l’entrée pour voir les dégradations.',[['closeall'],['menu','inspections'],['btn','Résidence Eden B4'],['wait',900],['scrolldlg',250],['wait',500]]]]],
['maintenance',[
  ['Un locataire signale une fuite ? Ouvrez Maintenance, puis Nouveau ticket.',[['closeall'],['menu','maintenance'],['btn','Nouveau ticket'],['wait',400],['fill','title','Fuite sous l’évier de la cuisine']]],
  ['Choisissez le bien, la catégorie et l’urgence. Indiquez le technicien, le coût et la personne qui paie.',[['pick','propertyId',2],['wait',400],['pick','priority',2],['wait',400],['fill','technician','Équipe plomberie'],['fill','estimatedCost','25000']]],
  ['Le ticket avance ensuite d’ouvert à assigné, puis en cours et terminé.',[['btn','Enregistrer le ticket'],['wait',900],['see','main button >> text=Assigné'],['wait',600],['see','main button >> text=Terminé']]]]],
['devis',[
  ['Devis de réparation chiffre les travaux après un état des lieux. Cliquez sur Chiffrer.',[['closeall'],['menu','quotes'],['btn','Chiffrer'],['wait',900]]],
  ['Ajoutez chaque intervention avec sa quantité, son prix et le payeur : le locataire ou le propriétaire.',[['fill','work','Peinture du salon'],['fill','quantity','1'],['fill','price','45000'],['see','[name=payer]']]],
  ['Justifiez toute retenue. Une fois validé, le devis sert au décompte de la caution.',[['see','[name=reason]'],['wait',800],['see','dialog >> text=Valider le devis'],['wait',500],['close']]]]],
['cautions',[
  ['Cautions et départs calcule ce que vous devez rendre au locataire.',[['closeall'],['menu','deposits'],['wait',600],['see','main >> text=Cautions non liquidées']]],
  ['Ouvrez un dossier : le dépôt versé, les retenues justifiées et le solde à restituer sont affichés.',[['btn','Nadia Ahoussou'],['wait',1000],['scrolldlg',300]]],
  ['Enregistrez la restitution seulement après avoir réellement payé le locataire.',[['wait',900],['closeall']]]]],
['caisse',[
  ['Chaque matin, ouvrez la caisse du jour et saisissez le fonds de départ.',[['menu','cashbox'],['btn','Ouvrir la caisse du jour'],['wait',500],['fill','openingBalance','50000']]],
  ['Les espèces reçues s’ajoutent toutes seules. Le soir, comptez l’argent et comparez avec le solde attendu.',[['btn','Ouvrir la caisse'],['wait',1200],['see','main >> text=Ventilation des encaissements']]],
  ['Tout écart doit être expliqué avant la clôture.',[['see','main >> text=Historique des sessions'],['wait',600]]]]],
['reversement',[
  ['Dans Rapprochements, comparez chaque reçu avec l’argent réellement arrivé sur le compte.',[['closeall'],['menu','finance'],['btn','DEMO-2026-0110'],['wait',900],['see','[name=reference]']]],
  ['Après confirmation, la commission est calculée et la somme due au propriétaire devient disponible.',[['see','dialog >> text=Confirmer le rapprochement'],['wait',900],['close']]],
  ['Relevés propriétaires présente les loyers perçus, la commission et le net estimé à reverser, prêt à imprimer.',[['menu','statements'],['wait',700],['see','main >> text=Net estimé'],['wait',900],['see','main >> text=Imprimer / PDF']]]]],
['bilans',[
  ['Bilans et analyses se met à jour en direct. Choisissez le mois ou l’année, puis toute l’agence ou un propriétaire.',[['menu','bilans'],['wait',900],['btn','Annuel'],['wait',1100],['btn','Mensuel']]],
  ['Vous y trouvez les loyers attendus, réglés et impayés, les commissions, les dépenses et l’occupation.',[['see','main >> text=Loyers attendus'],['wait',800],['see','main >> text=Occupation'],['wait',600],['scroll',420]]],
  ['Exportez le bilan vers Excel, ou imprimez-le en PDF pour vos réunions.',[['scroll',-900],['see','main >> text=Excel (CSV)'],['wait',800],['see','main >> text=Imprimer / PDF']]]]],
['comptabilite',[
  ['La Comptabilité présente la trésorerie, les dépenses, le journal, le grand livre et la balance.',[['menu','accounting'],['wait',600],['btn','Journal & Grand Livre'],['wait',1100],['btn','Balance & Résultat']]],
  ['Enregistrez chaque dépense avec sa pièce, son fournisseur et le bien concerné.',[['btn','Enregistrer une dépense'],['wait',500],['fill','amount','25000'],['fill','vendor','Plomberie du Plateau'],['close']]],
  ['Documents et Rapports imprime les avis d’échéance, les reçus de caution, les factures et les relevés sur douze mois.',[['menu','reports'],['wait',800],['scroll',400],['wait',800],['scroll',400]]],
  ['Revenus des propriétaires prépare l’état annuel. Vous saisissez les règles fiscales données par votre fiscaliste.',[['menu','fiscal-bailleurs'],['wait',900],['see','main >> text=Montants selon vos règles']]]]],
['prospects',[
  ['CRM et Prospection suit les demandes, du premier contact à la signature.',[['menu','crm'],['btn','Nouveau prospect'],['wait',400],['fill','name','Koffi Adjoua'],['fill','phone','0700000099'],['fill','budget','200000']]],
  ['Notez la source, le budget, le type de bien recherché et l’étape en cours.',[['pick','desiredType',1],['wait',500],['btn','Enregistrer le prospect'],['wait',1000]]],
  ['Dans Visites, planifiez le rendez-vous, puis écrivez le compte rendu juste après.',[['closeall'],['menu','visits'],['wait',600],['btn','Planifier une visite'],['wait',800],['see','[name=time]'],['wait',500],['close']]]]],
['portails',[
  ['Portails Client donne à un propriétaire ou à un locataire un accès personnel à sa situation, depuis son téléphone.',[['menu','portals'],['wait',500],['btn','Créer un accès'],['wait',900]]],
  ['Envoyez le lien et le code par deux moyens différents. Vous pouvez retirer l’accès à tout moment.',[['see','dialog >> text=Créer l’accès'],['wait',900],['close']]],
  ['Liens de paiement permet de régler un loyer en ligne. Il faut d’abord un contrat avec Paystack et la clé de votre agence.',[['menu','liens-paiement'],['wait',700],['see','main >> text=Régler la clé Paystack']]]]],
['messages',[
  ['Messagerie envoie vos courriels et vos campagnes. Réglez votre serveur, puis enregistrez l’accord de chaque client.',[['menu','messagerie'],['wait',600],['btn','Accords'],['wait',900],['btn','Campagnes']]],
  ['Les envois automatiques rappellent les échéances, et le journal garde la trace de chaque message.',[['btn','Envois automatiques'],['wait',1100],['btn','Journal']]]]],
['scanner',[
  ['Avec Scanner et OCR, votre téléphone devient un scanner. Affichez le code QR et lisez-le avec le téléphone.',[['menu','scanner'],['wait',500],['see','main >> text=Afficher le QR du PC']]],
  ['Photographiez le recto puis le verso, sans reflet. Vérifiez toujours le nom, les dates et le numéro proposés.',[['btn','Scans & Pièces reçues'],['wait',1200],['btn','Terminal & Numérisation'],['scroll',400]]]]],
['assistant',[
  ['Logis A I signale les priorités du jour : impayés critiques, baux qui se terminent et prévisions sur trois mois.',[['menu','logis-ai'],['wait',600],['btn','Baux expirants'],['wait',1200],['btn','Prévisions 3 mois']]],
  ['Assistant et textes cherche dans les lois que vous avez importées et affiche le passage exact.',[['menu','assistant-ia'],['wait',700],['btn','Textes importés'],['wait',900],['btn','Chercher dans les textes']]]]],
['conformite',[
  ['Conformité rappelle les obligations et les pièces à vérifier pour chaque bail.',[['menu','conformite'],['wait',700],['scroll',300]]],
  ['Contrôles métier garde une trace des opérations sensibles. Un deuxième responsable doit donner son visa.',[['menu','caseFiles'],['wait',700],['see','main >> text=Nouveau contrôle']]]]],
['fin',[
  ['Une coupure d’Internet ? Les versements en attente restent sur l’appareil et partent au retour du réseau. Ne les ressaisissez pas.',[['menu','dashboard'],['wait',500],['see','#top >> text=En ligne']]],
  ['Le mode d’emploi interactif reprend chaque étape de cette vidéo, avec un bouton pour ouvrir l’écran concerné. Bonne gestion avec Logis Pro Africa.',[['see','.np-board'],['wait',1500]]]]]
]
