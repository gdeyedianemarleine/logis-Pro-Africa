// Scénario de la vidéo foncière · une phrase dite, puis les gestes faits à l’écran pendant cette phrase.
module.exports=[
['accueil',[
  ['Bienvenue dans Logis Pro Africa, gestion foncière. Cette vidéo suit un terrain, de sa vérification jusqu’à la vente. Les données affichées sont fictives.',[['see','main h1, #content h1']]],
  ['L’accueil résume les parcelles suivies, les dossiers en cours, les encaissements et les échéances en retard.',[['see','main >> text=Parcelles suivies'],['wait',900],['see','main >> text=Dossiers en cours'],['wait',900],['see','main >> text=Échéances en retard']]],
  ['La barre de fiabilité classe vos terrains : sécurisé, à vérifier, risque élevé ou litigieux.',[['see','main >> text=Fiabilité des parcelles']]],
  ['L’onglet À traiter liste les alertes. Cliquez sur une ligne pour ouvrir la fiche concernée.',[['btn','À traiter'],['wait',900],['scroll',300]]]]],
['menu',[
  ['Le menu suit l’ordre du travail : parcellaire, topographie, dossiers, ventes, facturation, expertise, équipes et relation client.',[['scroll',-2000],['side',260],['wait',1200],['side',260],['wait',1200],['side',-2000]]],
  ['Ouvrez une rubrique pour voir ses écrans. Le champ Trouver un module vous y conduit directement.',[['see','#side >> text=Trouver un module']]]]],
['tableur',[
  ['Le tableur foncier réunit tous vos registres dans une grille proche d’Excel. Voici les parcelles.',[['menu','tableur'],['wait',900],['see','main >> text=Parcelles & vérification >> nth=0']]],
  ['Cliquez sur une cellule, tapez, puis validez avec Entrée. Chaque modification est enregistrée aussitôt.',[['btn','Ajouter une parcelle'],['wait',900],['keys','Parcelle Anyama 3'],['wait',300],['press','Enter'],['wait',900],['see','main >> text=Enregistré']]],
  ['L’indice de risque, de zéro à cent, se calcule tout seul à partir du titre, des litiges et des chevauchements.',[['see','[role=columnheader]:has-text("Risque")']]],
  ['Les outils en haut à droite servent à annuler, importer un fichier Excel, exporter ou régler les colonnes.',[['see','.tb-tools, [data-land-grid] [aria-label*="Importer"], [data-land-grid] [title*="Importer"]']]]]],
['cadastre',[
  ['Contrôle cadastral vérifie vos terrains, vos lots et vos lotissements.',[['menu','foncier-cadastre'],['wait',600],['see','main >> text=À corriger >> nth=0'],['wait',700],['see','main >> text=Conformes']]],
  ['Ouvrez un contrôle. Les points en rouge sont à corriger : doublon, chevauchement, surface ou titre.',[['btn','Voir le contrôle'],['wait',1000],['scroll',350]]],
  ['Pour chaque service officiel, copiez la référence, consultez le portail ou le guichet, puis choisissez Consigner.',[['scroll',400],['see','main button >> text=Consigner >> nth=0']]],
  ['L’application prépare la vérification. Seul le service compétent confirme un droit.',[['scroll',-900],['see','main >> text=Imprimer le rapport']]]]],
['carte',[
  ['La carte foncière montre vos terrains, avec une couleur selon leur niveau de risque.',[['menu','foncier-carte'],['wait',1200],['see','.lma-map']]],
  ['Choisissez un terrain dans la liste pour voir sa fiche, son contour et ses mesures.',[['btn','Parcelle Akouédo 12'],['wait',1500]]],
  ['Mesurez une distance ou une surface, ajoutez un plan scanné ou une image satellite, et préparez une zone avant de partir sans réseau.',[['see','main button >> text=Mesurer'],['wait',1200],['see','main button >> text=Importer']]],
  ['Ma position vous guide jusqu’à une borne. Avec un récepteur RTK, l’écart s’affiche en centimètres.',[['see','main button >> text=Ma position']]]]],
['imagerie',[
  ['Imagerie et relief cherche des images satellite libres, année par année, pour voir l’évolution du terrain.',[['menu','foncier-imagerie'],['wait',700],['see','main button >> text=Chercher une image claire']]],
  ['Avant et après compare deux dates. Un point de l’image couvre dix mètres : une clôture ne se voit pas.',[['btn','Avant et après'],['wait',900]]],
  ['Relief et eaux étudie les pentes et le passage de l’eau. Surveillance signale les changements à contrôler sur place.',[['btn','Relief et eaux'],['wait',1500],['btn','Surveillance']]]]],
['environnement',[
  ['Environnement du terrain indique la commune, la sous-préfecture et les lieux proches, d’après des données ouvertes.',[['menu','foncier-environnement'],['wait',900],['see','main >> text=Situation administrative'],['wait',900],['see','main >> text=Lieux les plus proches']]],
  ['Lancez la recherche pour trouver les routes, les écoles et les cours d’eau autour de la parcelle. Ces données peuvent être incomplètes.',[['see','main >> text=Chercher autour du terrain']]]]],
['topographie',[
  ['L’atelier topographique fait les calculs du géomètre. Collez les coordonnées des bornes : la surface et le périmètre apparaissent.',[['menu','atelier-topo'],['wait',900],['see','textarea'],['wait',1200],['see','main >> text=Périmètre']]],
  ['Vous y trouvez aussi la conversion GPS, le cheminement, l’implantation et le partage d’un terrain.',[['btn','Conversion GPS'],['wait',1000],['btn','Cheminement'],['wait',1000],['btn','Partage du terrain']]],
  ['L’onglet Relief calcule les déblais et remblais, les courbes de niveau, les pentes et les profils.',[['btn','Relief'],['wait',1200],['btn','Modèle et courbes de niveau'],['wait',900]]],
  ['L’onglet Plans produit le plan coté à l’échelle. Exportez-le en PDF, en DXF pour AutoCAD ou en KML pour Google Earth.',[['btn','Plans'],['wait',1500],['scroll',300],['see','main button >> text=DXF (AutoCAD)']]]]],
['gnss',[
  ['Récepteur GNSS se connecte à votre antenne de précision par un port série, avec Chrome ou Edge.',[['menu','foncier-gnss'],['wait',700],['see','main >> text=Choisir un port série']]],
  ['Réglez la hauteur d’antenne et les seuils, puis mesurez chaque point. Le post-traitement calcule un levé après coup.',[['scroll',250],['wait',900],['btn','Post-traitement']]]]],
['preuves',[
  ['Sur le terrain, Preuves de terrain date et localise vos photos, vos vidéos et les témoignages.',[['menu','foncier-preuves'],['wait',700],['btn','Vidéo'],['wait',700],['btn','Témoignage']]],
  ['Viser une borne affiche les limites dans la caméra. C’est une aide pour chercher, jamais pour implanter.',[['btn','Viser une borne'],['wait',1200]]],
  ['Gardez le fichier d’origine. Le registre conserve son empreinte pour montrer qu’il n’a pas changé.',[['btn','Photo'],['see','main >> text=Registre des preuves']]]]],
['procedures',[
  ['Procédures foncières suit chaque dossier : concession définitive, certificat foncier, morcellement ou mutation.',[['menu','foncier-procedures'],['wait',900],['see','main >> text=Par commune']]],
  ['Vous comparez les délais réels par commune et par service, vous préparez les courriers et vous suivez les courses.',[['btn','Courriers'],['wait',1100],['btn','Courses'],['wait',900],['btn','Dossiers liés']]],
  ['Actes et frais garde les arrêtés, les taxes et les quittances du dossier.',[['btn','Actes et frais'],['wait',900],['scroll',300]]]]],
['pv',[
  ['Procès-verbaux propose neuf modèles, dont le bornage contradictoire, la palabre et la remise de lot.',[['menu','foncier-pv'],['wait',900],['see','main >> text=Palabre villageoise']]],
  ['Remplissez les personnes présentes et les constatations. Les données des registres peuvent être reprises.',[['btn','Bornage contradictoire'],['wait',900],['scroll',350],['wait',700],['scroll',350]]],
  ['Mettre à la signature verrouille le texte. Chacun signe au doigt. Cette signature interne n’est pas une signature électronique qualifiée.',[['scroll',2500],['see','main >> text=Mettre à la signature']]]]],
['lotissements',[
  ['Pour une opération, créez d’abord le lotissement : nom, commune, surface, références et propriétaire.',[['menu','developments'],['btn','Nouveau lotissement'],['wait',500],['fill','name','Les Terrasses d’Anyama'],['fill','area','12000'],['scrolldlg',250]]],
  ['Indiquez le régime du terrain, la surface des voies et la version du plan. Ces informations servent aux contrôles.',[['see','[name=regime]'],['wait',900],['see','[name=planVersion]'],['wait',700],['close']]]]],
['lots',[
  ['Lots de terrain affiche le stock : le prix moyen au mètre carré, les surfaces et l’état de chaque lot.',[['menu','lots'],['wait',700],['see','main >> text=Prix moyen']]],
  ['Ajoutez un lot à la main, ou importez toute la liste depuis un fichier.',[['btn','Ajouter un lot'],['wait',500],['fill','blockCode','B'],['fill','number','B07'],['fill','area','500'],['fill','price','9000000'],['close'],['see','main >> text=Importer des lots']]],
  ['Un lot marqué Libre sous contrôle doit être vérifié avant toute vente.',[['see','main >> text=Libre sous contrôle >> nth=0']]],
  ['Le registre cadastral et la fiche du lotissement s’ouvrent depuis cette page.',[['btn','Registre cadastral'],['wait',1200],['close']]]]],
['ventes',[
  ['Force de vente compare les ventes, les vendeurs et les objectifs sur la période choisie.',[['menu','foncier-ventes'],['wait',900],['see','main >> text=Lots vendus'],['wait',600],['scroll',250]]],
  ['Posez une option sur un lot, enregistrez un désistement ou transférez une vente à un autre client.',[['scroll',-600],['btn','Options et lots'],['wait',900],['see','main button >> text=Transférer >> nth=0'],['wait',600],['see','main button >> text=Désister >> nth=0']]],
  ['Les autres onglets calculent les commissions, la marge de l’opération et les documents de vente.',[['btn','Apporteurs et commissions'],['wait',900],['btn','Opérations et travaux'],['wait',900],['btn','Documents et listes']]]]],
['relances',[
  ['Relances des échéances repère les ventes en retard et propose le bon niveau : rappel, relance ou mise en demeure.',[['menu','foncier-relances'],['wait',700],['see','main >> text=Mise en demeure >> nth=0']]],
  ['Préparer la lettre rédige le courrier. Relisez-le, imprimez-le, puis consignez l’envoi.',[['btn','Préparer la lettre'],['wait',900],['see','[name=text]'],['wait',900],['see','dialog >> text=Consigner l’envoi'],['wait',400],['close']]],
  ['Demandes et lots libres rapproche chaque acheteur des lots qui correspondent à sa surface et à son budget.',[['menu','foncier-demandes'],['wait',900],['see','main >> text=Avec un lot compatible']]]]],
['visites',[
  ['Visites trois cent soixante degrés présente un terrain à distance avec vos photos panoramiques.',[['menu','foncier-visites'],['wait',900],['see','main select']]],
  ['Les visites sur place se planifient dans le calendrier, avec un compte rendu à la fin.',[['menu','visits'],['wait',900],['see','main >> text=Planifier une visite']]]]],
['copropriete',[
  ['Copropriétés gère les lots, les tantièmes, le budget et les charges.',[['menu','foncier-coproprietes'],['wait',900],['see','main >> text=copropriétaires renseignés'],['wait',700],['see','main >> text=Budget annuel']]],
  ['Préparer un appel de fonds répartit le montant entre les copropriétaires, selon leurs tantièmes.',[['btn','Préparer un appel de fonds'],['wait',900],['fill','montant','600000'],['close']]],
  ['L’assemblée générale se prépare ici : convocation, résolutions, vote en ligne et procès-verbal.',[['scroll',550],['wait',700],['see','main >> text=Vote en ligne >> nth=0']]]]],
['tresorerie',[
  ['Trésorerie et pièces rapproche vos relevés de banque ou de Mobile Money avec les factures.',[['menu','foncier-tresorerie'],['wait',700],['see','main >> text=Ajouter un compte']]],
  ['Vous gérez aussi les avoirs, les pénalités, le journal comptable, la TVA et les reçus.',[['btn','Avoirs et pénalités'],['wait',900],['btn','Journal comptable'],['wait',900],['btn','Fiscalité'],['wait',700],['btn','Reçus']]]]],
['rapports',[
  ['Dans Rapports et résultats, choisissez un registre et placez les champs voulus. Le tableau se construit devant vous.',[['menu','foncier-rapports'],['wait',900],['see','main >> text=Regrouper par >> nth=0'],['wait',800],['scroll',300]]],
  ['Résultat et trésorerie montre les produits et les charges de chaque mois.',[['scroll',-600],['btn','Résultat et trésorerie'],['wait',1300]]],
  ['Exportez en Excel, en PowerPoint ou en PDF. Alertes vous prévient quand une limite est franchie.',[['see','main >> text=PowerPoint'],['wait',1000],['btn','Alertes']]],
  ['Objectifs et prévisions compare vos encaissements avec ce que vous aviez prévu.',[['menu','foncier-objectifs'],['wait',1300],['see','main >> text=Encaissements par mois']]]]],
['expertise',[
  ['Rapports d’expertise estime la valeur d’un terrain : valeur de marché, vente forcée et valeur assurable.',[['menu','foncier-expertise'],['wait',900],['see','main >> text=Valeur de marché'],['wait',900],['see','main >> text=Vente forcée']]],
  ['Les coefficients viennent de vous. Prix au mètre carré et Scénarios appuient votre analyse.',[['btn','Prix au m²'],['wait',1200],['btn','Scénarios'],['wait',900],['btn','Rapport']]]]],
['calculs',[
  ['Calculs et aides prépare les honoraires, les prix des lots, les partages et les délais observés.',[['menu','foncier-calculs'],['wait',900],['see','main >> text=Honoraires HT'],['wait',600],['btn','Partage et tirage'],['wait',800],['btn','Délais observés']]],
  ['Le résultat des honoraires devient un devis en un clic.',[['btn','Honoraires'],['wait',600],['see','main >> text=Créer le devis']]],
  ['Analyse d’images lit un document, une facture ou un plan papier. Relisez chaque valeur avant de l’enregistrer.',[['menu','foncier-images'],['wait',900],['btn','Plan papier vers DAO'],['wait',900],['btn','Reconnaître un document']]]]],
['equipes',[
  ['Le calendrier terrain planifie les missions. Une mission en rouge partage une personne ou un appareil avec une autre.',[['menu','foncier-calendrier'],['wait',900],['see','main >> text=Planifier une mission'],['wait',900],['btn','Utilisation du matériel']]],
  ['Journée terrain accompagne la brigade : itinéraire, liste de contrôle, pointage et alerte au cabinet.',[['menu','foncier-terrain'],['wait',900],['see','main >> text=Avant de partir'],['wait',900],['see','main >> text=Alerter le cabinet']]],
  ['Équipe et matériel suit la production, l’inventaire et propose qui envoyer sur une mission.',[['menu','foncier-equipe'],['wait',900],['btn','Qui envoyer'],['wait',900]]]]],
['relation',[
  ['Dossiers clients rassemble tout ce qui concerne une personne : parcelles, dossiers, ventes et règlements.',[['menu','foncier-clients'],['wait',600],['btn','David Aka'],['wait',1000],['scroll',300]]],
  ['Relation client crée des groupes, repère les fiches en double et suit les devis, les appels et les enquêtes.',[['menu','foncier-relation'],['wait',900],['btn','Doublons'],['wait',900],['btn','Appels']]]]],
['acces',[
  ['Accès externes ouvre un portail limité à un notaire, une banque ou un client de la diaspora. Vous choisissez ce que chacun peut voir.',[['menu','foncier-acces'],['wait',600],['btn','Ouvrir un accès'],['wait',1000],['see','dialog [name=profile]'],['wait',900],['close']]],
  ['Documents vérifiables ajoute un code QR à vos documents, pour que chacun puisse contrôler leur authenticité.',[['btn','Documents vérifiables'],['wait',1200],['see','main >> text=Créer un QR']]],
  ['Appareils efface à distance une tablette perdue. Double visa demande l’accord d’un second responsable.',[['btn','Appareils'],['wait',1300],['btn','Double visa']]]]],
['direction',[
  ['Direction et développement présente l’activité en grand écran et prépare vos offres et vos tournées.',[['menu','foncier-direction'],['wait',900],['see','main >> text=Lancer la présentation'],['wait',700],['scroll',350]]],
  ['Vous disposez aussi de la comptabilité, de la messagerie, du scanner et de la conformité.',[['menu','accounting'],['wait',900],['menu','messagerie'],['wait',900],['menu','scanner']]],
  ['Couverture des exigences indique honnêtement ce qui est disponible, partiel, ou dépend d’un service extérieur.',[['menu','foncier-suivi'],['wait',900],['see','main >> text=Service externe requis >> nth=0']]]]],
['fin',[
  ['Sans réseau, le tableur garde vos saisies sur l’appareil, puis les envoie au retour de la connexion.',[['menu','tableur'],['wait',900],['see','#top >> text=En ligne']]],
  ['Le mode d’emploi interactif reprend chaque étape de cette vidéo, avec un bouton pour ouvrir l’écran concerné. Bon travail avec Logis Pro Africa.',[['menu','foncier'],['wait',1200]]]]]
]
