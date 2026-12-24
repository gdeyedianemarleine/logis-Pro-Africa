// Contenu statique uniquement. Le manuel imprimé n’inclut aucune donnée de dossier.
;(() => {
  const chapters = [
    ['Prise en main', 'Retrouvez vos outils et choisissez le bon espace.', [
      ['dashboard','Commencer sa journée','Vérifiez le nom de l’agence et la période du tableau de bord. Sélectionnez un mois pour suivre son activité. Sur téléphone, ouvrez Menu pour changer de rubrique. Si votre agence utilise les deux services, choisissez Locatif pour les baux et loyers ou Foncier pour les lotissements et les lots. Les clients et les outils communs restent accessibles dans les deux menus. Sur ordinateur, Ctrl + K lance la recherche générale.'],
      ['dashboard','Organiser ses favoris','Ouvrez Mes raccourcis puis Personnaliser. Choisissez la couleur de votre espace, la densité des tableaux sur ordinateur et les animations. Enregistrez pour conserver vos choix sur cet appareil. Choisissez les rubriques que vous utilisez le plus et vérifiez les raccourcis affichés. Un favori ouvre un écran avec les permissions de votre compte.'],
      ['dashboard','Apprendre par la vidéo ou la voix','Ouvrez Démonstration vidéo pour suivre le parcours guidé. Dans Assistant vocal, écrivez « Ouvre les clients » ou choisissez Dicter, puis Comprendre. Vérifiez la proposition avant de confirmer. La transcription en ligne peut transmettre votre voix au service vocal. Évitez toute donnée confidentielle.'],
      ['dashboard','Travailler à plusieurs','Utilisez votre propre compte. Un lecteur consulte les données. Les actions dépendent du métier, du service souscrit et des restrictions du compte. Si un bouton manque, faites vérifier ces trois éléments par le responsable. Déconnectez-vous avant de quitter un poste partagé.'],
      ['settings','Préparer les documents','Dans Paramètres, vérifiez la raison sociale et le téléphone de l’agence avant le premier reçu. Contrôlez le logo et les mentions du document à l’aperçu avant de remettre un exemplaire au client.','agency'],
      ['dashboard','Se repérer dans le manuel','Saisissez un terme comme « versement » ou « parcelle ». Choisissez un thème pour le parcourir. Utilisez Imprimer / PDF puis Enregistrer au format PDF pour conserver les fiches affichées. Effacez la recherche et sélectionnez Tous les thèmes pour imprimer le guide complet de votre profil.']
    ]],
    ['Clients et prospection','De la première demande à la visite.',[
      ['contacts','Rechercher avant de créer','Dans Clients, recherchez le numéro de téléphone puis le nom. Comparez les références et les rôles avant de choisir Ajouter un client. Un même contact peut intervenir dans plusieurs dossiers. Évitez de créer une nouvelle fiche pour corriger une simple faute.','contacts'],
      ['contacts','Retrouver un profil','Choisissez Propriétaires, Locataires ou Prospects. Tous regroupe les fiches par profil et par nom. Les prospects commerciaux portent la mention CRM. Revenez à Tous pour chercher dans chaque groupe.'],
      ['contacts','Réunir les justificatifs','Ouvrez le propriétaire ou le locataire puis Compléter l’identité. Vérifiez le type, le numéro et la validité. Joignez le recto et le verso, ou la page d’identité du passeport. Utilisez Scanner un justificatif pour les pièces administratives et notez le numéro du scan. Ne transmettez aucune pièce au support.'],
      ['caseFiles','Contrôler le dossier client','Dans la fiche, choisissez Joindre un document. Indiquez la référence et ajoutez les faces du scan dans l’ordre. Soumettez le document au visa d’un autre responsable. Après son visa, choisissez Contrôler le dossier, sélectionnez le justificatif et vérifiez les originaux. Un autre responsable doit viser le contrôle. Renouvelez-le si l’identité change ou si la pièce expire.'],
      ['contacts','Rapprocher deux dossiers','Comparez les identités sur les pièces originales. En cas de ressemblance, demandez au responsable de contrôler le regroupement. En cas d’erreur, identifiez le regroupement visé et documentez la dissociation. Conservez les historiques et les références de chaque dossier.'],
      ['crm','Analyser les conversions','Dans Analyse commerciale, sélectionnez un canal et un type de bien. Le tableau affiche les prospects en cours du groupe. Le modèle bayésien exploite les issues passées de votre agence. Les résultats peuvent refléter des biais commerciaux. Ne les utilisez jamais pour admettre un locataire.'],
      ['contacts','Suivre les pièces','Dans Pièces à suivre sur le tableau de bord, choisissez une alerte. Complétez le recto ou le verso manquant, vérifiez la date et enregistrez. Le rappel à 30 jours nécessite une date d’expiration renseignée.'],
      ['crm','Suivre un prospect','Dans CRM & Prospection, choisissez Nouveau prospect. Renseignez le besoin, les coordonnées et le budget. Après chaque échange, actualisez l’étape commerciale et notez la prochaine action. Avant de transmettre une photo, vérifiez son contenu et le filigrane.','prospects'],
      ['visits','Planifier une visite','Dans Visites, choisissez Planifier une visite. Identifiez le bien, le visiteur et le créneau. Après le rendez-vous, consignez le résultat et la prochaine étape. En cas de report, retrouvez le rendez-vous existant avant de créer un autre créneau.','visits'],
      ['portals','Préparer une consultation client','Dans Portails Client, ouvrez Portail Propriétaire ou Portail Locataire. Sélectionnez la bonne personne puis contrôlez le bien, le bail ou l’année affichée. Vérifiez cette sélection avant de montrer l’écran à un tiers. Pour un accès à distance, choisissez Créer un accès, puis envoyez le lien et le code par deux moyens différents.']
    ]],
    ['Patrimoine et baux','Reliez chaque contrat à la bonne unité.',[
      ['proprietaires','Identifier le propriétaire','Dans Propriétaires, retrouvez la personne ou créez sa fiche. Comparez l’identité et les coordonnées avec les justificatifs. Vérifiez ensuite les biens rattachés pour éviter une erreur de bénéficiaire.','contacts'],
      ['properties','Décrire le bien','Dans Biens immobiliers, choisissez Ajouter un bien. Donnez une référence distincte à chaque unité, par exemple « Résidence A · étage 2 · porte 4 ». Renseignez l’adresse et le propriétaire. Vérifiez la disponibilité avant de vous engager.','properties'],
      ['patrimoine-pro','Contrôler la localisation','Ouvrez Patrimoine & Carte. Retrouvez la fiche en grille ou en tableau et comparez son emplacement à l’adresse. Corrigez les coordonnées erronées avant de communiquer un itinéraire.'],
      ['mandates','Formaliser la gestion','Dans Mandats de gestion, créez un mandat pour le propriétaire concerné. Vérifiez le périmètre, les dates et la commission sur l’original signé. En cas d’échéance, faites confirmer le renouvellement avant toute opération couverte par le mandat.','mandates'],
      ['properties','Louer un bien libre','Choisissez Nouvelle location, ou Louer sur un bien libre. Indiquez la période, le propriétaire et un bien non loué, ou ajoutez un nouveau bien. Choisissez ou créez le locataire et joignez sa pièce recto et verso. Vérifiez le bail. L’avance règle les loyers des premiers mois.'],
      ['leases','Établir un bail','Dans Contrats de bail, choisissez Nouveau bail. Sélectionnez le locataire et l’unité. Un locataire ne peut louer qu’un bien à la fois. En cas de déménagement, le nouveau bail commence au plus tôt le lendemain de la fin du précédent. Vérifiez début, fin et loyer mensuel. Pour un brouillon issu d’un dossier visé, conservez sa référence. Relisez puis faites signer séparément. Contrôlez la première échéance.','leases']
    ]],
    ['Loyers et reçus','Du paiement au justificatif remis au locataire.',[
      ['bilans','Lire un bilan','Dans Bilans & analyses, choisissez Mensuel ou Annuel puis l’agence ou un propriétaire. Les loyers attendus et réglés suivent le mois du loyer. La caisse et les commissions suivent la date du paiement. Imprimez ou exportez la sélection affichée.'],
      ['dues','Choisir la bonne échéance','Dans Suivi des loyers, choisissez le mois du loyer et retrouvez le bail. Comparez le montant attendu, les paiements déjà confirmés et le solde. Un loyer de mars payé en avril reste affecté à mars.'],
      ['payments','Encaisser un loyer','Choisissez Encaisser un loyer. Vérifiez Locataire et bien. Cochez un ou plusieurs Mois de loyer à encaisser et contrôlez la Date de paiement. Saisissez le montant réellement reçu en FCFA, le mode et la référence éventuelle. Appuyez une fois sur Encaisser et générer le reçu.','payments'],
      ['payments','Remettre le justificatif','Après confirmation, contrôlez le numéro, le nom, la date et le montant du reçu généré. Utilisez Imprimer / PDF. Pour un duplicata, retrouvez le paiement dans Paiements et reçus et ouvrez le justificatif existant.'],
      ['payments','Traiter un paiement partiel','Exemple pour un loyer de 100 000 FCFA. Après un versement de 60 000 FCFA, le solde attendu est de 40 000 FCFA. Remettez le reçu du versement. Enregistrez les 40 000 FCFA uniquement à leur réception, sur la même échéance. Vérifiez le solde avant la quittance.'],
      ['payments','Réagir à une coupure','Si « Versement en attente de confirmation » apparaît, gardez les données de l’appareil et laissez la synchronisation reprendre. Ne ressaisissez pas le versement. Recherchez le reçu après confirmation. En cas de doute, communiquez au responsable le bail, le mois, la date et le montant.'],
      ['meubles','Louer un meublé à la nuit','Dans Locations meublées, enregistrez le tarif de base du bien puis ses saisons. Choisissez une date libre dans le calendrier. L’application refuse deux séjours aux mêmes dates et un séjour pendant un bail. Enregistrez l’acompte puis le solde.'],
      ['fiscal-bailleurs','Préparer les revenus d’un propriétaire','Dans Revenus des propriétaires, choisissez la personne et l’année. Saisissez les règles confirmées par votre fiscaliste, avec leur référence légale. L’application ne fournit aucun taux. Faites vérifier l’état avant de l’utiliser.'],
      ['recovery','Relancer avec discernement','Dans Recouvrement, vérifiez les anciens soldes, les versements récents et les promesses. Contrôlez les coordonnées et le texte de la relance, puis consignez la suite convenue.','recoveries']
    ]],
    ['Terrain et départs','Documentez les faits puis justifiez les coûts.',[
      ['inspections','Constater l’entrée','Dans États des lieux, créez une entrée pour le bail. Parcourez chaque pièce, décrivez son état et photographiez les anomalies. Contrôlez les compteurs et les clés. Relisez le document avec les parties.','inspections'],
      ['maintenance','Suivre un incident','Dans Maintenance, choisissez Nouveau ticket. Précisez le logement, la panne et l’urgence. Affectez le suivi, renseignez l’intervention et son coût, puis vérifiez le résultat avant de clôturer.','tickets'],
      ['quotes','Chiffrer les travaux','Dans Devis de réparation, ouvrez Nouveau devis. Détaillez les quantités et les prix. Vérifiez les totaux et la répartition proposée. Faites valider les responsabilités sur justificatifs avant toute retenue.','quotes'],
      ['inspections','Comparer à la sortie','Créez la sortie sur le même bail. Comparez les équipements, compteurs, clés et clichés à ceux de l’entrée. Notez les réserves et conservez les documents signés.','inspections'],
      ['deposits','Régler la caution','Dans Cautions et départs, sélectionnez le bail et vérifiez le dépôt effectivement versé. Reportez uniquement les retenues justifiées. Exemple pour 150 000 FCFA déposés et 20 000 FCFA retenus, le solde à restituer est de 130 000 FCFA en l’absence d’autres mouvements. Consignez la restitution effective.','deposits']
    ]],
    ['Caisse et comptabilité','Contrôlez les flux avant de produire vos états.',[
      ['cashbox','Ouvrir et clôturer la caisse','Dans Caisse & Clôture, vérifiez le jour, le poste et le fonds initial. En fin de service, comptez les espèces et comparez au solde attendu. Justifiez tout écart avant de clôturer. Gardez la preuve du comptage.','cashboxes'],
      ['finance','Rapprocher puis reverser','Dans Rapprochements, comparez la référence et le montant du reçu au justificatif financier. Confirmez le rapprochement après vérification. Contrôlez le propriétaire, les frais et les reversements antérieurs avant de saisir le versement réalisé.','reconciliations'],
      ['statements','Expliquer un relevé','Dans Relevés propriétaires, sélectionnez le propriétaire et la période. Comparez les encaissements par date de paiement aux reçus. Vérifiez les commissions avec le mandat et distinguez les montants estimés des reversements réalisés.'],
      ['accounting','Saisir et contrôler une dépense','Dans Comptabilité, choisissez Enregistrer une dépense. Vérifiez date, nature, montant et justificatif. Contrôlez ensuite le journal et la balance sur la même période. Faites valider les écritures et états SYSCOHADA par le professionnel chargé des comptes.','expenses'],
      ['reports','Produire un rapport','Dans Documents & Rapports, choisissez le document et sa période. Vérifiez les filtres et le total à l’aperçu. Pour un export autorisé, limitez les destinataires et conservez le fichier dans un emplacement protégé.'],
      ['logis-ai','Priorités de la journée','Ouvrez le bail depuis Actions à examiner pour contrôler un retard ou préparer la sortie. La prévision utilise le taux de règlement en fin de mois sur les 12 derniers mois clos disponibles, avec au moins trois mois de loyers. Les baux à venir et les paiements déjà affectés sont pris en compte.'],
      ['logis-ai','Interpréter les prévisions','Dans LOGIS AI, vérifiez les hypothèses de votre simulation. Comparez les prévisions aux encaissements réels et testez un scénario prudent avant de prendre une décision.']
    ]],
    ['Lotissements et ventes','Suivez une parcelle de la création à la vente.',[
      ['foncier','Ouvrir l’espace foncier','L’accueil foncier est classé en onglets : vue d’ensemble, alertes à traiter, commercialisation et activités. Il réunit les dossiers en retard, les titres à vérifier et les sommes à encaisser. Choisissez une alerte pour ouvrir la fiche concernée. Choisissez Locatif pour revenir aux baux et loyers.'],
      ['tableur','Saisir dans le tableur','Dans le menu, ouvrez une rubrique (Parcellaire, Dossiers fonciers, Facturation…) puis un registre. Les registres de la rubrique sont aussi en onglets au-dessus de la grille. Tapez dans une cellule et validez avec Entrée ou Tab. Commencez par = pour un calcul, par exemple =20*25. Ctrl+Z annule. L’indication Enregistré confirme l’envoi. En cas de coupure, les modifications restent sur cet appareil : choisissez Réessayer ou rouvrez le tableur une fois en ligne.'],
      ['tableur','Reprendre un fichier Excel','Copiez les cellules dans Excel et collez-les dans la grille, ou choisissez Importer pour un fichier CSV ou XLSX. Vérifiez la correspondance des colonnes avant de confirmer. Les valeurs refusées sont signalées.'],
      ['tableur','Travailler sans réseau','Ouvrez une première fois l’espace foncier en ligne. Sans réseau, continuez dans le tableur : les saisies restent sur l’appareil, sans chiffrement, et partent au retour du réseau. Si une valeur a changé entre-temps, choisissez Saisies à vérifier, comparez les deux valeurs, puis gardez l’une ou l’autre.'],
      ['tableur','Lire l’indice de risque','L’indice va de 0 à 100. Litigieux signale un litige, une opposition ou un doublon. Risque élevé peut venir de renseignements manquants. Ouvrez la fiche pour lire les motifs. Seul le service compétent confirme un droit.'],
      ['foncier-cadastre','Vérifier un terrain','Dans Parcellaire, ouvrez Contrôle cadastral et choisissez un terrain, un lot ou un lotissement. Corrigez les points en rouge. Pour chaque service, copiez la référence, consultez le portail ou le guichet, puis choisissez Consigner. Seul le service compétent confirme un droit.'],
      ['foncier-cadastre','Importer des zones','Dans Contrôle cadastral, ouvrez Importer une couche et choisissez un fichier GeoJSON ou KML. Indiquez sa nature et sa source. Les terrains qui touchent ces zones sont signalés aussitôt.'],
      ['foncier-cadastre','Contrôler l’eau, les forêts et les reculs','Le contrôle d’un terrain mesure sa distance à la mer, à la lagune, aux cours d’eau et aux aires protégées des données ouvertes. Ces données sont incomplètes. Dans Reculs réglementaires, saisissez chaque distance avec la référence du texte : l’application n’en propose aucune.'],
      ['foncier-cadastre','Lire un extrait topographique','Dans Importer une couche, choisissez la photo ou le PDF du tableau des bornes. Comparez chaque ligne avec le document, corrigez les cases signalées, choisissez le système de coordonnées, puis placez le terrain sur la carte.'],
      ['foncier-carte','Mesurer et se guider','Dans Carte foncière, choisissez Mesurer puis touchez les sommets. Pour rejoindre une borne, choisissez un terrain, une borne, puis Ma position. La flèche suit la direction du nord, tenez compte de la marge du GPS affichée.'],
      ['foncier-carte','Ajouter une image ou un plan','Ouvrez Calques et fonds. Ajoutez l’image satellite, ou un plan scanné calé sur trois points connus au moins. Lisez les écarts avant d’accepter. Ces fonds restent sur l’appareil. Changez l’ordre et l’opacité des calques dans le même panneau.'],
      ['foncier-carte','Préparer une zone sans réseau','Avant de partir, centrez la carte, ouvrez Calques et fonds, choisissez l’étendue puis Préparer cette zone. Vérifiez la liste de ce qui est gardé. Le fond OpenStreetMap n’est pas copié.'],
      ['foncier-carte','Estimer une surface en marchant','Choisissez Mesurer puis Mesurer en marchant et faites le tour du terrain. L’écran donne la surface et son erreur probable. Cette estimation ne remplace pas un levé.'],
      ['foncier-carte','Implanter un piquet','Connectez un récepteur RTK dans Récepteur GNSS et contrôlez-vous sur une borne connue. Dans la carte, choisissez le terrain, le sommet, puis Ma position. L’écart est et nord s’affiche en centimètres. Le téléphone seul ne suffit pas.'],
      ['foncier-environnement','Regarder autour d’un terrain','Dans Parcellaire, ouvrez Environnement du terrain, choisissez un terrain localisé puis Chercher autour du terrain. Les distances partent du contour ou du point GPS. Enregistrez un cours d’eau ou une piste dans vos zones pour qu’il serve aux contrôles. Ces données communautaires sont incomplètes : ce qui n’apparaît pas peut exister.'],
      ['foncier-calendrier','Planifier une mission','Dans Équipes & matériel, ouvrez Calendrier terrain et choisissez un jour. Une mission rouge partage une personne, un véhicule ou un instrument avec une autre. Utilisation du matériel montre les appareils peu ou très employés.'],
      ['foncier-relances','Relancer une échéance impayée','Dans Aménagement & ventes, ouvrez Relances des échéances. Préparez la lettre, relisez-la et imprimez-la. Après la remise, choisissez Consigner l’envoi : le niveau suivant est proposé à la fin du délai. Faites relire une mise en demeure par votre juriste.'],
      ['foncier-demandes','Trouver un lot pour une demande','Dans Demandes et lots libres, ajoutez la commune, la surface et le budget recherchés. Ouvrez les lots compatibles puis choisissez Proposer. Le lot reste disponible : réservez-le depuis sa propre fiche.'],
      ['foncier-objectifs','Suivre les objectifs','Dans Facturation, ouvrez Objectifs et prévisions. Fixez un objectif pour l’agence ou un lotissement. Le réalisé vient des règlements, des ventes et des dossiers obtenus.'],
      ['foncier-clients','Voir tout le dossier d’un client','Dans Relation & services, ouvrez Dossiers clients et cherchez un nom. Vous pouvez imprimer le dossier. Les registres interdits à votre rôle n’apparaissent pas.'],
      ['atelier-topo','Calculer une surface','Dans Atelier topographique, collez les sommets dans l’ordre. Contrôlez le croquis, la surface et les distances. Exportez en DXF, KML ou CSV, ou enregistrez une parcelle. Le plan officiel reste établi et signé par un géomètre-expert agréé.'],
      ['atelier-topo','Charger un fichier d’instrument','Dans Atelier topographique, ouvrez Terrain puis Carnet et fichiers. Chargez un fichier GSI, SDR, RW5, Topcon GTS, Nikon RAW, JobXML, LandXML, DXF ou CSV. Les mesures d’angle passent dans Station et rayonnement : ajoutez au moins deux références connues pour contrôler l’orientation.'],
      ['atelier-topo','Dessiner les courbes et les profils','Dans Relief, ouvrez Modèle et courbes de niveau et choisissez Reprendre un levé. Fixez l’équidistance. Volumes entre surfaces compare une plateforme ou deux levés. Profils et voirie calcule les déblais et remblais le long d’un axe.'],
      ['atelier-topo','Imprimer un plan à l’échelle','Dans Plans, saisissez les bornes, les riverains et le cartouche. Choisissez le format et l’échelle, puis Imprimer le plan. Réglez l’imprimante sur 100 %. Mesurez l’échelle graphique avant de remettre le plan.'],
      ['atelier-topo','Filtrer un nuage de points','Dans Relief, ouvrez Nuage de points et chargez un fichier LAS, LAZ ou OBJ. Choisissez la maille, les classes et le filtre de terrain. Contrôlez le résultat sous les arbres et près des bâtiments, puis envoyez les points vers le modèle de terrain.'],
      ['atelier-topo','Comparer des découpages','Dans Plans, ouvrez Découpage avec voirie. Saisissez le terrain, la surface des lots et la largeur des voies. Comparez les variantes et leurs calculs. Le projet reste à valider par un géomètre-expert et un urbaniste.'],
      ['atelier-topo','Retoucher un fichier DXF','Dans Plans, ouvrez Dessin DXF et chargez le fichier. Déplacez, ajoutez, supprimez ou changez de calque, puis exportez. Lisez la liste des objets non repris avant de remplacer un original. Un fichier DWG doit d’abord être enregistré en DXF.'],
      ['foncier-coproprietes','Répartir les charges','Dans Copropriétés, créez l’immeuble et ses lots avec leur surface. Retenez les tantièmes une fois validés par le géomètre-expert. Quand la répartition est complète, choisissez Préparer un appel de fonds : chaque lot reçoit sa part.'],
      ['foncier-terrain','Suivre une journée de terrain','Dans Journée terrain, choisissez la mission. Pointez l’arrivée, cochez les contrôles avant de partir et écrivez au bureau. En cas de danger, appelez d’abord les secours, puis alertez le cabinet.'],
      ['foncier-equipe','Faire l’inventaire du matériel','Dans Équipe et matériel, ouvrez Étiquettes et inventaire. Imprimez les étiquettes QR et collez-les. Saisissez ou photographiez le code de chaque appareil : la liste indique ceux qui restent à retrouver.'],
      ['foncier-calculs','Estimer des honoraires','Remplissez d’abord la Grille tarifaire. Dans Calculs et aides, choisissez la prestation et les quantités. Créer le devis ouvre une fiche préremplie, à vérifier avant l’envoi.'],
      ['foncier-calculs','Appliquer une grille de prix','Dans Calculs et aides, ouvrez Prix des lots. Écrivez vos règles de prix, choisissez le lotissement et contrôlez chaque majoration. Seuls les lots disponibles changent de prix. Une campagne de remise se rattache à la vente.'],
      ['foncier-acces','Ouvrir un accès à un notaire ou à un client','Dans Relation & services, ouvrez Accès externes puis Ouvrir un accès. Choisissez les dossiers et terrains à montrer et la durée. Envoyez le lien et le code par deux moyens différents. Les demandes reçues arrivent dans Échanges partenaires.'],
      ['foncier-acces','Rendre un document vérifiable','Dans Accès externes, ouvrez Documents vérifiables puis Créer un QR. Imprimez l’étiquette et collez-la sur le document. La page publique ne montre ni nom de client, ni montant.'],
      ['foncier-acces','Ouvrir le parcellaire dans QGIS','Dans Accès externes, ouvrez Logiciels puis Créer une clé pour QGIS. Téléchargez le projet, ouvrez-le dans QGIS, saisissez « qgis » comme nom et la clé comme mot de passe. Les modifications reviennent dans vos registres si la clé l’autorise. La suppression demande une autorisation distincte et reste définitive.'],
      ['foncier-acces','Prouver la date d’un document','Dans Accès externes, ouvrez Preuves de date, choisissez le fichier et acceptez l’envoi de son empreinte brouillée. La preuve reste « En attente » quelques heures. Gardez le fichier d’origine et la preuve .ots.'],
      ['foncier-acces','Conserver un fichier volumineux','Dans Accès externes, ouvrez Fichiers volumineux. Si le stockage est configuré, choisissez la fiche puis Choisir et envoyer. Sinon, l’écran indique ce que l’administrateur doit renseigner.'],
      ['foncier-acces','Demander l’accord d’un second responsable','Dans Accès externes, ouvrez Double visa et cochez les actions concernées. La personne qui demande indique un motif. Un autre responsable lit le détail puis accorde ou refuse. Il faut deux comptes de direction actifs.'],
      ['foncier-acces','Ranger une clé ou un certificat','Dans Accès externes, ouvrez Coffre. Le contenu est chiffré et chaque ouverture est notée. L’administrateur garde la clé VAULT_KEY hors du serveur : sans elle, le coffre ne peut pas être restauré.'],
      ['foncier-acces','Effacer une tablette perdue','Dans Accès externes, ouvrez Appareils et choisissez Effacer à distance. Les sessions sont fermées tout de suite. Les copies locales partent quand la tablette ouvre l’application avec Internet : changez aussi le mot de passe.'],
      ['foncier-preuves','Garder une preuve de terrain','Dans Topographie, ouvrez Preuves de terrain et écrivez la légende. La photo reçoit la date et la position. Gardez le fichier téléchargé : le registre conserve seulement son empreinte.'],
      ['foncier-pv','Faire signer un procès-verbal','Dans Dossiers, ouvrez Procès-verbaux et signatures et choisissez un modèle. Remplissez les personnes et les constatations, puis Mettre à la signature : le texte est verrouillé. Chaque personne signe au doigt. Clore vérifie que tous les présents ont signé ou refusé. Cette signature interne n’est pas une signature électronique qualifiée.'],
      ['foncier-procedures','Suivre une procédure','Dans Dossiers, ouvrez Procédures foncières. Délais montre les durées réelles par commune et par bureau. Dossiers liés regroupe un lotissement et ses lots. Courriers prépare une relance ou une demande d’audience. Sources mesure la réponse des services ouverts et propose une solution de repli.'],
      ['foncier-expertise','Produire un rapport d’expertise','Dans Expertise, ouvrez Rapports d’expertise. Ajoutez vos coefficients, les équipements et les photos, puis imprimez le rapport avec ses trois valeurs. Côte à côte compare une contre-expertise. Scénarios contrôle un projet avec les règles du certificat d’urbanisme que vous avez saisies.'],
      ['foncier-preuves','Voir les limites avec la caméra','Dans Preuves de terrain, ouvrez Viser une borne, choisissez un sommet puis Ouvrir la caméra. Visez un repère connu et corrigez la boussole. Lisez la précision sous l’image. N’implantez jamais une borne avec cet écran.'],
      ['foncier-imagerie','Voir le terrain à une date passée','Dans Parcellaire, ouvrez Imagerie et relief et choisissez la parcelle. Cherchez une image claire par année, puis comparez deux dates. Un pixel couvre 10 m : une clôture ou une petite maison ne se voit pas. Faites vérifier tout changement sur le terrain.'],
      ['foncier-imagerie','Lire le relief et l’eau','Dans Imagerie et relief, ouvrez Relief et eaux puis Étudier le relief. Les altitudes comprennent les toits et les arbres. Le bassin versant montre les terrains dont l’eau rejoint la parcelle. Cette étude ne remplace pas un levé.'],
      ['foncier-imagerie','Surveiller une parcelle','Dans Imagerie et relief, ouvrez Surveillance, réglez la fréquence et la surface d’alerte. Le passage automatique demande un serveur allumé en permanence. Sinon, choisissez Vérifier maintenant. Contrôlez chaque changement sur place.'],
      ['foncier-gnss','Lire un récepteur GNSS','Dans Topographie, ouvrez Récepteur GNSS avec Chrome ou Edge. Activez sur le récepteur les phrases GGA, GST, RMC et GSA. Choisissez le port, le levé et la hauteur d’antenne, puis Mesurer le point. Un point hors de vos seuils n’est pas enregistré.'],
      ['foncier-gnss','Calculer un point après le levé','Dans Récepteur GNSS, ouvrez Post-traitement. Ajoutez les fichiers RINEX du mobile, de la base et de navigation, puis les coordonnées connues de la base. Un résultat « flottant » n’a pas la précision d’une borne.'],
      ['foncier-visites','Ajouter une visite 360°','Dans Aménagement & ventes, ouvrez Visites 360°, choisissez le terrain et ajoutez la photo complète de l’appareil 360°. Visez un détail puis ajoutez son nom. L’image reste sur votre appareil.'],
      ['foncier-rapports','Construire un rapport','Dans Facturation, ouvrez Rapports et résultats. Choisissez un registre, puis glissez les champs vers Mesures, Regrouper par et Filtres. Au clavier, choisissez la zone puis le champ. Enregistrez le modèle et exportez-le en Excel, PowerPoint, CSV ou PDF. Résultat et trésorerie part des soldes relevés dans Comptes de trésorerie. Alertes prévient quand une mesure franchit votre limite.'],
      ['foncier-tresorerie','Rapprocher un relevé','Dans Facturation, ouvrez Trésorerie et pièces. Choisissez le compte, puis importez le relevé de la banque ou de l’opérateur : CSV, Excel, OFX ou MT940. Contrôlez la proposition et confirmez-la : le règlement et le lien sont créés ensemble. Le même onglet donne accès aux avoirs, aux pénalités, au journal, à la TVA et aux reçus vérifiables.'],
      ['foncier-ventes','Suivre les ventes de lots','Dans Aménagement et ventes, ouvrez Force de vente. Le tableau de bord compare vendeurs, objectifs et canaux. Options et lots sert à poser une option en heures ou en jours, à enregistrer un désistement et à transférer une vente. Les autres onglets suivent les commissions, la marge des opérations, les documents de vente et les terrains publiés.'],
      ['foncier-relation','Suivre la relation client','Dans Suivi, ouvrez Relation client. Enregistrez des segments, comparez les fiches en double, suivez les devis sans réponse et envoyez une enquête après la livraison. L’onglet Appels garde le compte rendu et les rappels. Le fil complet d’un client se trouve dans Clients fonciers.'],
      ['foncier-direction','Préparer une réunion ou une offre','Dans Aménagement & ventes, ouvrez Direction et développement. Lancez la présentation en plein écran, ou composez une offre avec votre grille tarifaire.'],
      ['foncier-images','Lire un document ou une facture','Dans Expertise, ouvrez Analyse d’images et choisissez une photo nette. Relisez chaque valeur proposée avant de l’enregistrer. L’image reste sur votre appareil.'],
      ['developments','Créer le lotissement','Dans Lotissements, choisissez Nouveau lotissement. Indiquez la référence et la localisation. Vérifiez les pièces foncières et le découpage avec le professionnel compétent. Distinguez les tranches pour suivre le stock.','developments'],
      ['lots','Constituer le stock','Dans Lots de terrain, choisissez Ajouter un lot et rattachez-le au bon lotissement. Contrôlez îlot, numéro, surface et prix. Pour un import, vérifiez les colonnes et les doublons à l’aperçu. Comparez le nombre de lots après validation.','lots'],
      ['lots','Contrôler un plan','Comparez les limites et les surfaces au plan de référence. Vérifiez les coordonnées et les chevauchements signalés. Après une division, contrôlez les lots créés et écartez le lot source inactif du calcul du stock disponible.'],
      ['lots','Réserver pour un acheteur','Recherchez le lot par référence ou ouvrez sa fiche depuis son QR. Confirmez sa disponibilité à jour avant la réservation. Vérifiez l’identité de l’acquéreur, le prix convenu et les conditions de la réservation.','lots'],
      ['lots','Suivre la vente','Reprenez la fiche réservée. Comparez le prix, les versements justifiés et le solde. Vérifiez les actes requis avec le professionnel habilité avant de finaliser. Contrôlez ensuite le statut du lot et le stock. Une simulation ou un QR ne prouve pas la propriété.','lots']
    ]],
    ['Scanner et documents','Obtenez une copie lisible et protégez les originaux.',[
      ['scanner','Associer le téléphone','Dans Scanner & OCR, choisissez Terminal & Numérisation puis le type de capture. Affichez le QR de votre poste. Pour une liaison locale Android, placez les appareils sur le même réseau et ouvrez le terminal dans l’application. Pour un QR web, utilisez la caméra du téléphone. Vérifiez le poste indiqué.'],
      ['scanner','Photographier les faces','Choisissez la CNI, le permis, le passeport, l’acte ou le document selon la session. Cadrez les quatre coins sans reflet. Capturez le recto puis touchez Verso pour ajouter l’autre face. Pour un document à page unique, transmettez le recto seul.'],
      ['scanner','Vérifier la lecture OCR','Utilisez Lire sur ce téléphone pour vérifier le texte. Comparez nom, dates et numéro à l’original. Reprenez une image floue. Transmettez au poste attendu et vérifiez Scans & Pièces reçues. Si le QR expire, générez-en un nouveau. Gardez le QR confidentiel.'],
      ['scanner','Comprendre la compression','La compression peut réduire la taille des images jusqu’à 80 % selon leur contenu et leur lisibilité. Le gain varie selon le fichier. Zoomez sur les chiffres et les signatures avant validation. Conservez l’original selon vos obligations. Pour réduire les reflets, placez la feuille à plat près d’une lumière diffuse.'],
      ['scanner','Créer un ZIP sans perte','Dans Terminal & Numérisation ou Scans & Pièces reçues, choisissez Créer un ZIP sans perte. Sélectionnez un fichier de 20 Mo maximum. Comparez les tailles puis choisissez Télécharger le ZIP. Le traitement est local et conserve les originaux. Les formulaires photo attendent une image.'],
      ['caseFiles','Faire viser un contrôle','Dans Contrôles métier, choisissez le modèle et la fiche liée. Enregistrez le brouillon, corrigez les erreurs et soumettez le dossier à la revue. Le visa et l’exécution sont distincts. Avant une purge irréversible, vérifiez la cible, l’échéance et toute obligation de conservation.'],
      ['assistant-ia','Chercher dans vos textes de loi','Dans Assistant et textes, importez un texte avec sa source. Posez ensuite une question : l’application affiche le passage exact. Un modèle installé par l’agence peut rédiger une réponse citée ou un brouillon à relire. Sans modèle, seule la recherche fonctionne.'],
      ['foncier-coproprietes','Faire voter à distance','Dans l’assemblée, ajoutez les résolutions avec leur majorité, puis choisissez Vote en ligne. Chaque copropriétaire reçoit un lien et un code. Son vote compte une fois, selon ses tantièmes. Après la date de fin, clôturez : le résultat s’inscrit dans les résolutions. Vérifiez avant que votre règlement permet ce vote.'],
      ['vie-bail','Suivre la vie d’un bail','Dans Vie du bail, préparez une révision de loyer avec son préavis, relevez les compteurs, suivez les assurances et les sinistres, tenez la chronologie d’une procédure et rangez les logements par immeuble. L’application ne fournit ni indice, ni délai légal : saisissez la référence retenue par votre juriste.'],
      ['liens-paiement','Recevoir un paiement en ligne','La direction saisit la clé du compte Paystack de l’agence. Dans Liens de paiement, choisissez le loyer, la vente ou la facture. Le montant vient du solde. Envoyez le lien vous-même. Le reçu est créé quand Paystack confirme le paiement. Une somme reçue mais non affectée reste dans À traiter.'],
      ['messagerie','Écrire aux clients par courriel','Dans Messagerie, réglez le serveur de courriel de l’agence et envoyez un essai. Enregistrez l’accord de chaque client avant de lui écrire. Préparez une campagne, vérifiez le nombre de destinataires, puis suivez le journal. Chaque message contient un lien de désinscription.'],
      ['conformite','Suivre les obligations','Dans Conformité, repérez les échéances et les justificatifs manquants. Limitez les accès aux personnes habilitées. En cas de litige ou de doute sur la conservation, suspendez toute suppression et consultez le responsable.']
    ]],
    ['Plateforme et sécurité','Administrez les accès et la continuité du service.',[
      ['platform','Surveiller la plateforme','Depuis Super Admin, examinez les échéances et l’activité récente. Ouvrez Agences pour vérifier la bonne entreprise. Espace agence vous ramène à la gestion opérationnelle.'],
      ['admin','Attribuer les droits','Dans Utilisateurs, sélectionnez la bonne agence et attribuez le rôle nécessaire. Vérifiez les restrictions de saisie et d’export. En cas de départ, retirez l’accès et consultez le Journal de sécurité.'],
      ['subscriptions','Valider un abonnement','Comparez Plans SaaS et Abonnements. Contrôlez le service, le montant convenu et les dates avant validation. Vérifiez les coordonnées et la signature configurée. Le client retrouve Ma proforma annuelle sur son tableau de bord lorsqu’elle est disponible. Conservez séparément la facture fiscale requise.'],
      ['posts','Activer un poste','Dans Postes & clés, vérifiez la demande, le poste et son agence avant autorisation. Gardez la clé confidentielle. Dans Entreprise & Licence, vérifiez aussi l’identité légale, la numérotation et les éditions.'],
      ['sync-cloud','Reprendre après une coupure','Ouvrez une première fois votre agence en ligne. Hors connexion, seules les données disponibles localement et les opérations prises en charge sont utilisables. Au retour du réseau, surveillez Offline & Sync. Comparez les versions en conflit avant de trancher.'],
      ['backup','Préserver les données','Vérifiez les dernières sauvegardes et protégez la clé de chiffrement séparément. Testez la restauration sur un environnement isolé. Consultez le Journal d’activité pour retracer une opération.'],
      ['updates','Installer une mise à jour','Dans Mises à jour, contrôlez la version et la plateforme. Attendez la fin de la synchronisation, puis suivez les indications de l’appareil. Si le système demande une autorisation, vérifiez la provenance. Après redémarrage, contrôlez la version et l’accès à votre agence.']
    ]]
  ]
  const fold = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  window.openManual = function (route) {
    if (!sessionUser || document.querySelector('#lpManual[open]')) return
    const visible = key => allows(key) && !hiddenRental(key) &&
      (key !== 'caseFiles' || (state ? !!state.caseFiles : isAdmin()))
    const themes = chapters.map(([name,desc,rows],i) => ({
      name,desc,i, rows:rows.filter(([key])=>visible(key))
    })).filter(t=>t.rows.length)
    const box=document.createElement('dialog')
    box.id='lpManual'
    box.setAttribute('aria-labelledby','lpManualTitle')
    box.innerHTML=`
      <div class="lm-head">
        <div class="lm-line"><div><small>LOGIS PRO AFRICA · 3.0.14 · ${roleTitle()}</small><h2 id="lpManualTitle">Manuel de prise en main</h2></div>
        <button type="button" data-close aria-label="Fermer le manuel">✕</button></div>
        <div class="lm-filter"><input type="search" aria-label="Rechercher dans le manuel" placeholder="Rechercher dans le manuel…">
        <select aria-label="Thème du manuel"><option value="">Tous les thèmes</option>${themes.map(t=>`<option value="${t.i}">${t.name}</option>`).join('')}</select></div>
        <div class="lm-tools">
          <button type="button" data-print>Imprimer / PDF</button>
          <button type="button" data-tool="openGuide">Mode d’emploi interactif</button>
          <button type="button" data-tool="openDemoVideo">Démonstration vidéo</button>
          <button type="button" data-tool="openVoice">Assistant vocal</button>
        </div>
        <div class="lm-line"><span role="status"></span><button type="button" data-reset>Tout afficher</button></div>
      </div><div class="lm-results" tabindex="0"></div>`
    const find=s=>box.querySelector(s)
    const input=find('input'), select=find('select'), output=find('.lm-results')
    const theme=themes.find(t=>t.rows.some(([key])=>key===route))
    if(theme)select.value=theme.i
    const paper=document.createElement('div')
    paper.id='lmPaper'
    paper.setAttribute('aria-hidden','true')
    function render(){
      const words=fold(input.value).split(/\s+/).filter(Boolean)
      let count=0
      output.innerHTML=themes.map(({name,desc,i,rows})=>{
        if(select.value && Number(select.value)!==i)return ''
        const cards=rows.filter(([key,title,text])=>{
          const full=fold([name,title,text,nav[key][0]].join(' '))
          return words.every(w=>full.includes(w))
        })
        if(!cards.length)return ''
        count+=cards.length
        return `<section class="lm-chapter">
          <div class="lm-label">LOGIS PRO AFRICA · Manuel · ${String(i+1).padStart(2,'0')}</div>
          <h3>${name}</h3><p>${desc}</p>
          ${cards.map(([key,title,text,write])=>`<article>
          <div class="lm-label">${nav[key][0]}${write&&!canWrite(write)?' · Consultation':''}</div>
          <h4>${title}</h4><p>${text}</p>
          <button type="button" data-route="${key}">Ouvrir · ${nav[key][0]} →</button>
          </article>`).join('')}</section>`
      }).join('') || '<p>Aucun résultat. Retirez un mot ou changez de thème.</p>'
      find('[role=status]').textContent=count+' fiche'+(count===1?'':'s')
      find('[data-print]').disabled=!count
      output.scrollTop=0
      paper.replaceChildren(...Array.from(output.children,n=>n.cloneNode(true)))
      paper.querySelectorAll('button').forEach(b=>b.remove())
    }
    select.onchange=input.oninput=render
    find('[data-reset]').onclick=()=>{input.value=select.value=''; render()}
    find('[data-print]').onclick=()=>window.print()
    find('[data-close]').onclick=()=>box.close()
    box.querySelectorAll('[data-tool]').forEach(btn=>{
      const tool=btn.dataset.tool
      btn.hidden=typeof window[tool]!=='function'
      btn.onclick=()=>{box.close();window[tool]()}
    })
    output.onclick=e=>{
      const key=e.target.closest('[data-route]')?.dataset.route
      if(!key||!sessionUser||!visible(key))return
      box.close()
      go(key)
    }
    const leave=()=>box.close()
    window.addEventListener('hashchange',leave)
    box.onclose=()=>{
      window.removeEventListener('hashchange',leave)
      box.remove()
      paper.remove()
    }
    render()
    document.body.append(box,paper)
    box.showModal()
  }
})()
