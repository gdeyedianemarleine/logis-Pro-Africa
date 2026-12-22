// Registres du tableur foncier. Une seule définition pour l’écran, le serveur et les exports.
// Colonne · clé[*]|Libellé|type[:options] — l’astérisque marque un champ obligatoire.
;(()=>{
  const COMMUNES='Abobo,Adjamé,Anyama,Attécoubé,Bingerville,Cocody,Koumassi,Marcory,Plateau,Port-Bouët,Songon,Treichville,Yopougon,Grand-Bassam,Assinie,Jacqueville,Dabou,Yamoussoukro,Bouaké,San-Pédro,Korhogo,Daloa,Gagnoa,Man'
  const TITRES='ACD,Titre foncier,CPF,Lettre d’attribution,ACP,Attestation villageoise,Certificat foncier,Aucun'
  const OUI='Oui,Non,À vérifier'
  const num=v=>typeof v==='number'&&Number.isFinite(v)?v:0
  const has=v=>v!==undefined&&v!==null&&v!==''
  const day=86400000
  const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/day)
  const addDays=(d,n)=>new Date(Date.parse(d)+n*day).toISOString().slice(0,10)
  function addMonths(d,n){
    const [y,m,j]=d.split('-').map(Number),t=new Date(Date.UTC(y,m-1+n,1)),last=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate()
    t.setUTCDate(Math.min(j,last))
    return t.toISOString().slice(0,10)
  }
  const plain=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim().replace(/\b0+(?=\d)/g,'')
  const lotKey=r=>has(r.lot)&&has(r.lotissement)?[r.commune,r.lotissement,r.ilot,r.lot].map(plain).join('/'):null
  const sumBy=(ctx,sheet,key,id,field)=>ctx.index(sheet,key).get(id)?.reduce((n,r)=>n+num(r[field]),0)||0
  const countBy=(ctx,sheet,key,id)=>ctx.index(sheet,key).get(id)?.length||0

  // Indice interne d’aide à la revue. Il n’est ni un titre, ni un avis du Cadastre.
  function risk(r,ctx){
    const flags=[]
    const add=(points,text)=>flags.push([points,text])
    const key=lotKey(r)
    if(key&&(ctx.index('parcelles',lotKey).get(key)?.length||0)>1)add(45,'Même lot et îlot déjà enregistrés dans ce lotissement')
    if(has(r.section)&&(ctx.index('parcelles',x=>has(x.section)?plain(x.section):null).get(plain(r.section))?.length||0)>1)add(35,'Identifiant cadastral en double')
    if(has(r.lotissement)&&ctx.homonyms().has(plain(r.lotissement)))add(12,'Homonymie de lotissement entre plusieurs communes')
    const t=r.titre
    if(!has(t)||t==='Aucun')add(30,'Aucun titre renseigné')
    else if(t==='Attestation villageoise')add(20,'Attestation villageoise seule')
    else if(['Lettre d’attribution','ACP'].includes(t))add(12,'Titre provisoire à régulariser')
    if(has(t)&&t!=='Aucun'&&!has(r.numero))add(12,'Numéro du titre manquant')
    if(r.controle!=='Conforme')add(r.controle==='Non conforme'?45:15,r.controle==='Non conforme'?'Contrôle du titre non conforme':'Titre non contrôlé auprès du service compétent')
    if(r.approuve==='Non')add(30,'Lotissement non approuvé ou suspendu')
    else if(r.approuve!=='Oui')add(8,'Approbation du lotissement à vérifier')
    if(r.zone&&r.zone!=='Aucune')add(40,'Contrainte · '+r.zone)
    if(r.litige==='Oui')add(50,'Litige, saisie, hypothèque ou opposition signalé')
    if(has(r.surface)&&has(r.levee)&&r.surface){
      const gap=Math.abs(r.levee-r.surface)/r.surface*100
      if(gap>5)add(20,'Écart de superficie de '+gap.toFixed(1)+' %')
      else if(gap>2)add(8,'Écart de superficie de '+gap.toFixed(1)+' %')
    }else add(6,'Superficie levée à renseigner')
    if(has(r.piece)&&days(r.piece,ctx.today)>90)add(5,'Certificat de localisation de plus de 3 mois')
    const open=ctx.index('oppositions','parcelle').get(r.id)?.filter(o=>o.etat!=='Levée')
    if(open?.length)add(50,open.length>1?open.length+' oppositions ouvertes':'Une opposition ouverte')
    // « Litigieux » suppose un conflit signalé, jamais une simple absence de renseignement.
    const dispute=r.litige==='Oui'||!!open?.length||flags.some(f=>/déjà enregistrés|en double/.test(f[1]))
    return {dispute,score:Math.min(100,flags.reduce((n,f)=>n+f[0],0)),flags:flags.sort((a,b)=>b[0]-a[0]).map(f=>f[1])}
  }
  const riskLabel=x=>x.score>=50?x.dispute?'Litigieux':'Risque élevé':x.score>=20?'À vérifier':'Sécurisé'
  const late=(due,done,ctx)=>due&&!done&&due<ctx.today
  const expiry=(d,ctx,n=30)=>!has(d)?'':d<ctx.today?'Expiré':days(ctx.today,d)<=n?'À renouveler':'Valide'

  function schedule(r){
    const rest=Math.max(0,num(r.prix)-num(r.apport)),n=Math.max(0,Math.trunc(num(r.mois)))
    if(!n||!r.date)return []
    const base=Math.floor(rest/n)
    return Array.from({length:n},(_,i)=>({date:addMonths(r.date,i+1),amount:i===n-1?rest-base*(n-1):base}))
  }
  const saleDue=(r,ctx)=>r.date&&r.date<=ctx.today?num(r.apport)+schedule(r).filter(e=>e.date<=ctx.today).reduce((n,e)=>n+e.amount,0)+(num(r.mois)?0:Math.max(0,num(r.prix)-num(r.apport))):0
  const FINISHED=['Obtenu','Remis','Abandonné']
  const ruralEnd=r=>r.publicite?addMonths(r.publicite,3):''
  const ttc=r=>{const net=Math.round(num(r.ht)*(1-num(r.remise)/100));return net+Math.round(net*num(r.tva)/100)+num(r.debours)}

  // Listes internes, à adapter aux exigences du service saisi.
  const needed={
    ACD:['CNI','Lettre d’attribution|Attestation villageoise','Certificat de localisation'],'Titre foncier':['CNI','ACD'],CPF:['CNI','ACD|Titre foncier'],Mutation:['CNI','ACD|Titre foncier','Quitus fiscal'],
    Régularisation:['CNI','Attestation villageoise|Lettre d’attribution'],'Permis de construire':['ACD|Titre foncier','Certificat de localisation'],Morcellement:['ACD|Titre foncier'],Fusion:['ACD|Titre foncier'],'État foncier':['Titre foncier']
  }
  function missing(r,ctx){
    const have=new Set((ctx.index('pieces','dossier').get(r.id)||[]).filter(p=>p.controle!=='Rejetée'&&!(p.expiration&&p.expiration<ctx.today)).map(p=>p.nature))
    return (needed[r.procedure]||[]).filter(n=>!n.split('|').some(x=>have.has(x)||x==='CNI'&&(have.has('Passeport')||have.has('Attestation d’identité'))))
  }

  const groups={
    parcellaire:['Parcellaire','lots'],topo:['Topographie','pin'],dossiers:['Dossiers fonciers','file'],rural:['Foncier rural','map'],
    commercial:['Aménagement & ventes','building'],finances:['Facturation','wallet'],expertise:['Expertise','pie'],moyens:['Équipes & matériel','tools'],suivi:['Relation & services','users']
  }
  const defs=[
    {key:'parcelles',group:'parcellaire',title:'Parcelles & vérification',one:'une parcelle',hint:'Contrôle des lots, îlots et titres. L’indice de risque aide à la revue, il ne certifie aucun droit.',
      cols:['designation*|Désignation|text','indice|Risque|calc:score','niveau|Niveau|calc:tag','commune|Commune|pick+:'+COMMUNES,'quartier|Quartier|text','lotissement|Lotissement|text','ilot|Îlot|text','lot|Lot|text','section|Section / IDUFCI|text',
        'proprietaire|Propriétaire|ref:contacts','titre|Nature du titre|pick:'+TITRES,'numero|N° du titre|text',
        'controle|Contrôle du titre|pick:À faire,Demandé,Conforme,Non conforme','surface|Surface déclarée (m²)|num','levee|Surface levée (m²)|num','ecart|Écart|calc:pct',
        'approuve|Lotissement approuvé|pick:'+OUI,'zone|Contrainte|pick:Aucune,Bas-fond ou marécage,Talus instable,Domaine maritime ou lagunaire,Réserve administrative,Forêt classée ou parc,Emprise de voie,Ligne haute tension',
        'litige|Litige|pick:Non,Oui,À vérifier','piece|Date du certificat|date','prix|Valeur (FCFA)|money','prixm2|Prix au m²|calc:money','lat|Latitude|coord','lon|Longitude|coord','contour|Contour UTM (X Y par ligne)|long','reference|Réf. dossier|text','note|Observations|long'],
      group1:'niveau',geo:true,report:'diligence',
      calc:{indice:(r,c)=>c.risk(r).score,niveau:(r,c)=>riskLabel(c.risk(r)),ecart:r=>has(r.surface)&&has(r.levee)&&r.surface?(r.levee-r.surface)/r.surface*100:null,
        prixm2:r=>r.prix&&(r.levee||r.surface)?Math.round(r.prix/(r.levee||r.surface)):null}},
    {key:'plans',group:'parcellaire',title:'Plans & versions',one:'un plan',hint:'Un plan validé est verrouillé. Créez une nouvelle version pour le corriger.',
      cols:['titre*|Intitulé du plan|text','parcelle|Parcelle|ref:parcelles','nature|Nature|pick:Extrait topographique,Plan de situation,Plan de bornage,Plan de morcellement,Plan de lotissement,Plan de récolement,État des lieux,Dossier technique',
        'version|Version|num','numero|N° d’émission|calc:text','echelle|Échelle|pick:1/200,1/500,1/1000,1/2000,1/5000','date|Date|date','auteur|Auteur|ref:personnel','etat|État|pick:Brouillon,À relire,Validé,Remplacé','empreinte|Empreinte du fichier (SHA-256)|text','emplacement|Emplacement du fichier|text','note|Observations|long'],
      stage:'etat',locked:r=>['Validé','Remplacé'].includes(r.etat),unlock:{etat:['Remplacé']},
      calc:{numero:(r,c)=>'PLAN-'+(r.date||c.today).slice(0,4)+'-'+String(r.id).padStart(5,'0')+'-V'+(r.version||1)}},
    {key:'pieces',group:'parcellaire',title:'Pièces & validités',one:'une pièce',hint:'Inventaire des documents reçus et de leur durée de validité.',
      cols:['nom*|Pièce|text','nature|Nature|pick:CNI,Passeport,Attestation d’identité,Attestation villageoise,Lettre d’attribution,ACD,Titre foncier,CPF,Certificat foncier,Certificat de localisation,Quitus fiscal,Avis d’imposition,Procuration,Mandat,Autre','parcelle|Parcelle|ref:parcelles','dossier|Dossier|ref:dossiers','client|Client|ref:contacts',
        'numero|Numéro|text','emission|Émise le|date','expiration|Expire le|date','validite|Validité|calc:tag','original|Original vu|bool','controle|Authenticité|pick:À contrôler,Demandée,Confirmée,Rejetée','note|Observations|long'],
      calc:{validite:(r,c)=>expiry(r.expiration,c)}},

    {key:'verifications',group:'parcellaire',title:'Vérifications officielles',one:'une vérification',hint:'Résultat de chaque consultation faite sur un portail ou à un guichet. Un résultat consigné ne se modifie plus.',
      cols:['objet*|Objet|text','plateforme*|Plateforme ou service|pick+:SIGFU,IDUFCI,Conservation foncière,GUFH,Mairie ou service de l’urbanisme,Journal officiel,AFOR,OGE-CI','parcelle|Parcelle|ref:parcelles','lot|Lot|ref:lots','lotissement|Lotissement|ref:developments',
        'recherche|Référence recherchée|text','date*|Consultée le|date','resultat|Résultat|pick:En attente,Conforme,Discordance,Introuvable','valable|À refaire le|date','suivi|Suivi|calc:tag','preuve|N° du reçu ou de l’extrait|text','note|Constat|long'],
      stage:'resultat',locked:r=>!!r.resultat&&r.resultat!=='En attente',
      validate:r=>{if(!r.parcelle&&!r.lot&&!r.lotissement)fail('Choisissez une parcelle, un lot ou un lotissement.')},
      calc:{suivi:(r,c)=>!r.resultat||r.resultat==='En attente'?'En attente':r.resultat!=='Conforme'?r.resultat:(r.valable||addMonths(r.date,6))<=c.today?'À refaire':'Conforme'}},
    {key:'zones',group:'parcellaire',title:'Zones & servitudes',one:'une zone',hint:'Emprises à respecter et limites de référence. Elles servent aux contrôles automatiques et à la carte. Contour en UTM 30 Nord.',
      cols:['nom*|Nom|text','nature*|Nature|pick:Domaine maritime ou lagunaire,Réserve administrative,Forêt classée ou parc,Bas-fond ou marécage,Talus instable,Emprise de voie,Ligne haute tension,Canalisation,Titre mère,Lotissement approuvé,Autre servitude','forme|Forme|pick:Surface,Ligne','recul|Recul à respecter (m)|num',
        'source|Source|text','date|Date de la source|date','contour|Contour UTM (X Y par ligne)|long','note|Observations|long'],group1:'nature'},
    {key:'reperes',group:'parcellaire',title:'Repères & équipements',one:'un repère',hint:'Écoles, hôpitaux, routes et réseaux proches, pour mesurer les distances et filtrer la carte.',
      cols:['nom*|Nom|text','nature*|Nature|pick+:École,Hôpital,Pharmacie,Marché,Route bitumée,Arrêt de bus,Réseau électrique,Point d’eau,Lagune,Mairie','commune|Commune|pick+:'+COMMUNES,'lat*|Latitude|coord','lon*|Longitude|coord','source|Source|text','note|Observations|text'],group1:'nature'},

    {key:'leves',group:'topo',title:'Campagnes de levé',one:'un levé',hint:'Chaque levé est relu par le chef de brigade avant le dessin.',
      cols:['chantier*|Chantier|text','parcelle|Parcelle|ref:parcelles','dossier|Dossier|ref:dossiers','date|Date|date','methode|Méthode|pick:GNSS RTK,GNSS statique,Station totale,Drone,LiDAR,Nivellement,Ruban','systeme|Système|pick:WGS 84 / UTM 30N,WGS 84 / UTM 29N,Abidjan 1987 / UTM 30N,Abidjan 1987 / UTM 29N,Local',
        'chef|Chef de brigade|ref:personnel','materiel|Instrument|ref:materiel','points|Points levés|calc:num','hors|Hors tolérance|calc:num','etat|État|pick:Prévu,Sur le terrain,À valider,Validé,Au dessin,Livré','note|Observations|long'],
      stage:'etat',calc:{points:(r,c)=>countBy(c,'points','leve',r.id),hors:(r,c)=>(c.index('points','leve').get(r.id)||[]).filter(p=>pointState(p)==='Rejeté').length}},
    {key:'points',group:'topo',title:'Carnet de points',one:'un point',hint:'Collez un carnet depuis Excel ou importez un CSV. Tolérance 3 cm en plan, 5 cm en altitude, PDOP 4.',
      cols:['nom*|Point|text','leve|Levé|ref:leves','code|Code|pick+:BD,CL,AR,PV,BT,RT,PT','x|X · Est (m)|coord','y|Y · Nord (m)|coord','z|Z (m)|coord','statut|Solution|pick:Fix,Float,Autonome','hrms|HRMS (m)|coord','vrms|VRMS (m)|coord','pdop|PDOP|num','qualite|Qualité|calc:tag','borne|Borne|pick:Posée,Retrouvée,À remplacer,Détruite','note|Observations|text'],
      calc:{qualite:r=>pointState(r)}},

    {key:'dossiers',group:'dossiers',title:'Dossiers urbains',one:'un dossier',hint:'ACD, titres, mutations, permis et lotissements. Le délai est comparé à l’objectif fixé par l’agence.',
      cols:['objet*|Objet|text','procedure|Procédure|pick:ACD,Titre foncier,CPF,Mutation,Lettre d’attribution,ACP,Permis de construire,Certificat de conformité,Permis de démolir,Certificat d’urbanisme,Approbation de lotissement,Morcellement,Fusion,Régularisation,Mainlevée,État foncier',
        'client|Client|ref:contacts','parcelle|Parcelle|ref:parcelles','commune|Commune|pick+:'+COMMUNES,'etape|Étape|pick:Constitution,Levé,Dessin,Déposé,En instruction,Complément demandé,Signature,Obtenu,Remis,Abandonné','service|Service saisi|pick:GUFH,MCLU,Cadastre,Conservation foncière,Mairie,Notaire,Autre',
        'recepisse|N° de récépissé|text','ouverture|Ouvert le|date','depot|Déposé le|date','objectif|Objectif (jours)|num','echeance|Échéance|calc:date','alerte|Délai|calc:tag','obtenu|Obtenu le|date','duree|Durée (jours)|calc:num','frais|Frais et taxes (FCFA)|money','agent|Suivi par|ref:personnel','rejet|Motif de rejet|text','mandat|Procuration reçue|bool','pieces|Pièces|calc:num','manquantes|Pièces à réunir|calc:text','note|Observations|long'],
      stage:'etape',calc:{manquantes:(r,c)=>FINISHED.includes(r.etape)?'':missing(r,c).map(n=>n.replace('|',' ou ')).join(', '),echeance:r=>r.depot&&r.objectif?addDays(r.depot,r.objectif):'',
        alerte:(r,c)=>FINISHED.includes(r.etape)?'Terminé':!r.depot||!r.objectif?'':late(addDays(r.depot,r.objectif),r.obtenu,c)?'En retard':days(c.today,addDays(r.depot,r.objectif))<=15?'Proche':'Dans les temps',
        duree:(r,c)=>r.depot?days(r.depot,r.obtenu||c.today):null,pieces:(r,c)=>countBy(c,'pieces','dossier',r.id)}},
    {key:'oppositions',group:'dossiers',title:'Litiges & oppositions',one:'un litige',hint:'Une opposition ouverte relève l’indice de risque de la parcelle.',
      cols:['objet*|Objet|text','parcelle|Parcelle|ref:parcelles','rural|Dossier rural|ref:ruraux','nature|Nature|pick:Opposition coutumière,Double vente,Saisie conservatoire,Hypothèque,Limites,Succession,Autre','auteur|Opposant|text','date|Signalé le|date','juridiction|Juridiction ou autorité|text','exposition|Exposition (FCFA)|money','etat|État|pick:Ouverte,Médiation,Tribunal,Levée','levee|Levée le|date','preuve|Justificatif de levée|text','note|Observations|long'],stage:'etat'},
    {key:'courriers',group:'dossiers',title:'Courriers & démarches',one:'un courrier',hint:'Courriers, relances et consultations effectuées auprès des services.',
      cols:['objet*|Objet|text','sens|Sens|pick:Départ,Arrivée,Consultation','dossier|Dossier|ref:dossiers','destinataire|Service ou destinataire|text','date|Date|date','reponse|Réponse attendue le|date','recu|Réponse reçue le|date','suivi|Suivi|calc:tag','reference|Référence|text','resultat|Résultat|long'],
      calc:{suivi:(r,c)=>r.recu?'Répondu':late(r.reponse,r.recu,c)?'À relancer':r.reponse?'En attente':''}},

    {key:'ruraux',group:'rural',title:'Certificats fonciers',one:'un certificat',hint:'Suivi selon la loi n° 98-750. La publicité dure trois mois, à confirmer avec l’AFOR et la sous-préfecture.',
      cols:['reference*|Référence|text','village|Village|text','sousprefecture|Sous-préfecture|text','type|Type|pick:Individuel,Collectif,Immatriculation,Bail emphytéotique,Délimitation de territoire','demandeur|Demandeur|ref:contacts','femme|Femme bénéficiaire|bool','surface|Surface (ha)|num','etape|Étape|pick:Demande,Enquête,Constat,Publicité,Validation CGFR,Signature,Délivré,Immatriculation,Rejeté',
        'operateur|Opérateur agréé|text','enquete|Enquête ouverte le|date','publicite|Publicité débutée le|date','fin|Fin de publicité|calc:date','reste|Jours restants|calc:num','oppositions|Oppositions ouvertes|calc:num','delivre|Délivré le|date','numero|N° de certificat|text','note|Observations|long'],
      stage:'etape',calc:{fin:ruralEnd,reste:(r,c)=>r.publicite?Math.max(0,days(c.today,ruralEnd(r))):null,oppositions:(r,c)=>(c.index('oppositions','rural').get(r.id)||[]).filter(o=>o.etat!=='Levée').length}},
    {key:'ayants',group:'rural',title:'Ayants droit & comités',one:'une personne',hint:'Membres de famille, mandataires, comités villageois et autorités.',
      cols:['nom*|Nom complet|text','qualite|Qualité|pick:Ayant droit,Mandataire de famille,Héritier,Chef de village,Notable,Membre CVGFR,Président CGFR,Sous-préfet,Témoin,Riverain','rural|Dossier rural|ref:ruraux','village|Village|text','telephone|Téléphone|text','sexe|Sexe|pick:F,M','parts|Parts|num','present|Présent au constat|bool','signature|PV signé le|date','note|Observations|text']},
    {key:'cultures',group:'rural',title:'Cultures & indemnités',one:'une culture',hint:'Indemnité indicative · surface × barème retenu × taux d’état. Saisissez le barème officiel applicable.',
      cols:['culture*|Culture|pick+:Cacao,Hévéa,Palmier à huile,Anacarde,Café,Teck,Coco,Banane plantain,Manioc','rural|Dossier rural|ref:ruraux','parcelle|Parcelle|ref:parcelles','exploitant|Exploitant|text','surface|Surface (ha)|num','plantation|Année de plantation|num','age|Âge (ans)|calc:num','bareme|Barème (FCFA/ha)|money','etat|Taux d’état (%)|num','indemnite|Indemnité indicative|calc:money','note|Observations|text'],
      calc:{age:(r,c)=>r.plantation?Math.max(0,Number(c.today.slice(0,4))-r.plantation):null,indemnite:r=>r.surface&&r.bareme?Math.round(r.surface*r.bareme*(has(r.etat)?r.etat:100)/100):null}},
    {key:'agraires',group:'rural',title:'Contrats agraires',one:'un contrat',hint:'Baux ruraux, métayage et planter-partager.',
      cols:['objet*|Objet|text','type|Type|pick:Bail rural,Métayage,Planter-partager,Bail emphytéotique','proprietaire|Propriétaire|ref:contacts','exploitant|Exploitant|text','surface|Surface (ha)|num','debut|Début|date','fin|Fin|date','statut|Validité|calc:tag','redevance|Redevance annuelle|money','partage|Part du propriétaire (%)|num','note|Clauses|long'],calc:{statut:(r,c)=>expiry(r.fin,c,90)}},

    {key:'ventes',group:'commercial',title:'Ventes échelonnées',one:'une vente',hint:'Échéancier mensuel calculé. L’encaissé provient du registre Règlements.',
      cols:['reference*|Référence|text','client|Acquéreur|ref:contacts','lot|Lot|ref:lots','date|Date|date','prix|Prix (FCFA)|money','apport|Apport (FCFA)|money','mois|Mensualités|num','mensualite|Mensualité|calc:money','encaisse|Encaissé|calc:money','solde|Solde|calc:money','exigible|En retard|calc:money','paiement|Paiement|calc:tag','etat|Contrat|pick:Option,Réservation,Promesse,Vente définitive,Désistement','expiration|Option jusqu’au|date','apporteur|Apporteur|text','taux|Commission (%)|num','commission|Commission|calc:money','note|Observations|long'],
      stage:'etat',report:'echeancier',calc:{mensualite:r=>schedule(r)[0]?.amount??null,encaisse:(r,c)=>sumBy(c,'reglements','vente',r.id,'montant'),solde:(r,c)=>num(r.prix)-sumBy(c,'reglements','vente',r.id,'montant'),
        exigible:(r,c)=>r.etat==='Désistement'?0:Math.max(0,saleDue(r,c)-sumBy(c,'reglements','vente',r.id,'montant')),
        paiement:(r,c)=>{const p=sumBy(c,'reglements','vente',r.id,'montant');return r.etat==='Désistement'?'Annulé':r.prix&&p>=r.prix?'Soldé':saleDue(r,c)>p?'En retard':'À jour'},commission:r=>r.prix&&r.taux?Math.round(r.prix*r.taux/100):null}},
    {key:'attentes',group:'commercial',title:'Demandes de terrain',one:'une demande',hint:'Liste d’attente par commune, surface et budget. L’écran Demandes et lots libres la rapproche des lots vendables.',
      cols:['demandeur*|Demandeur|text','client|Client|ref:contacts','telephone|Téléphone|text','commune|Commune|pick+:'+COMMUNES,'surface|Surface minimale (m²)|num','budget|Budget maximal (FCFA)|money','date|Demande du|date','etat|Suivi|pick:En attente,Lot proposé,Visite prévue,Satisfaite,Abandonnée','lot|Lot proposé|ref:lots','note|Observations|long'],stage:'etat',dates:['date']},
    {key:'travaux',group:'commercial',title:'Travaux VRD',one:'un poste',hint:'Budget, engagé et avancement par poste de viabilisation.',
      cols:['poste*|Poste|pick+:Décapage,Ouverture de voies,Reprofilage,Assainissement,Adduction d’eau,Électrification,Bornage,Clôture','programme|Lotissement|ref:developments','entreprise|Entreprise|text','budget|Budget (FCFA)|money','engage|Engagé (FCFA)|money','ecart|Reste au budget|calc:money','avancement|Avancement (%)|num','fin|Fin prévue|date','etat|État|pick:À lancer,En cours,Réceptionné,Suspendu','alerte|Alerte|calc:tag','note|Observations|text'],
      stage:'etat',calc:{ecart:r=>num(r.budget)-num(r.engage),alerte:(r,c)=>r.budget&&num(r.engage)>r.budget?'Budget dépassé':r.etat!=='Réceptionné'&&r.fin&&r.fin<c.today?'En retard':''}},
    {key:'operations',group:'commercial',title:'Bilan d’opération',one:'une opération',hint:'Coût de revient au m² cessible et marge prévisionnelle.',
      cols:['nom*|Opération|text','programme|Lotissement|ref:developments','terrain|Acquisition|money','topo|Topographie|money','taxes|Taxes|money','vrd|Travaux VRD|money','commercial|Frais commerciaux|money','cessible|Surface cessible (m²)|num','village|Part du village (%)|num','prix|Prix de vente au m²|money','cout|Coût total|calc:money','revient|Revient au m²|calc:money','recettes|Recettes de l’aménageur|calc:money','marge|Marge|calc:money','taux|Marge (%)|calc:pct'],
      calc:(()=>{const cost=r=>['terrain','topo','taxes','vrd','commercial'].reduce((n,k)=>n+num(r[k]),0),own=r=>num(r.cessible)*(1-num(r.village)/100),income=r=>Math.round(own(r)*num(r.prix))
        return {cout:cost,revient:r=>own(r)?Math.round(cost(r)/own(r)):null,recettes:income,marge:r=>income(r)-cost(r),taux:r=>income(r)?(income(r)-cost(r))/income(r)*100:null}})()},
    {key:'marches',group:'commercial',title:'Appels d’offres',one:'un appel d’offres',hint:'Marchés publics et privés, pièces et cautions.',
      cols:['objet*|Objet|text','maitre|Maître d’ouvrage|text','limite|Date limite|date','delai|Échéance|calc:tag','montant|Montant (FCFA)|money','caution|Caution (FCFA)|money','etat|État|pick:Repéré,En préparation,Déposé,Gagné,Perdu','motif|Motif de perte|text','note|Pièces à réunir|long'],stage:'etat',calc:{delai:(r,c)=>['Déposé','Gagné','Perdu'].includes(r.etat)?'':expiry(r.limite,c,10)}},

    {key:'factures',group:'finances',title:'Devis & factures',one:'une pièce',hint:'Honoraires et débours séparés. Ce registre ne transmet pas de facture normalisée à la DGI.',finance:true,
      cols:['reference*|Référence|text','type|Type|pick:Devis,Facture,Avoir','client|Client|ref:contacts','dossier|Dossier|ref:dossiers','prestation|Prestation|pick+:Bornage,Morcellement,Dossier technique,ACD,Lotissement,Expertise,VRD,Foncier rural','date|Date|date','echeance|Échéance|date','ht|Honoraires HT|money','remise|Remise (%)|num','tva|TVA (%)|num','debours|Débours (FCFA)|money','total|Total TTC|calc:money','encaisse|Encaissé|calc:money','reste|Reste dû|calc:money','age|Ancienneté|calc:tag','etat|État|pick:Brouillon,Envoyé,Accepté,Refusé,Émise,Annulée','note|Observations|text'],
      stage:'etat',report:'facture',calc:{total:r=>r.type==='Avoir'?-ttc(r):ttc(r),encaisse:(r,c)=>sumBy(c,'reglements','facture',r.id,'montant'),reste:(r,c)=>r.type==='Facture'&&r.etat!=='Annulée'?ttc(r)-sumBy(c,'reglements','facture',r.id,'montant'):0,
        age:(r,c)=>{if(r.type!=='Facture'||r.etat==='Annulée')return '';const left=ttc(r)-sumBy(c,'reglements','facture',r.id,'montant');if(left<=0)return 'Soldée';if(!r.echeance||r.echeance>=c.today)return 'À échoir';const n=days(r.echeance,c.today);return n<=30?'1 à 30 j':n<=60?'31 à 60 j':n<=90?'61 à 90 j':'Plus de 90 j'}}},
    {key:'reglements',group:'finances',title:'Règlements',one:'un règlement',hint:'Un règlement est définitif. Pour l’annuler, saisissez un montant négatif avec un motif.',finance:true,final:true,
      cols:['reference*|N° de reçu ou référence|text','date*|Date|date','facture|Facture|ref:factures','vente|Vente de lot|ref:ventes','client|Client|ref:contacts','montant*|Montant (FCFA)|money','mode*|Mode|pick:Espèces,Virement,Chèque,Mobile Money (constaté)','motif|Motif d’annulation|text'],
      validate:r=>{if(!r.montant)fail('Montant non nul requis.');if(!r.facture===!r.vente)fail('Rattachez le règlement à une facture ou à une vente.');if(r.montant<0&&!r.motif)fail('Motif requis pour une annulation.')}},
    {key:'depenses',group:'finances',title:'Frais & débours',one:'des frais',hint:'Frais de mission et avances payées pour le compte des clients.',finance:true,
      cols:['objet*|Objet|text','nature|Nature|pick:Débours client,Carburant,Péage,Hébergement,Per diem,Main-d’œuvre,Location,Sous-traitance,Fournitures,Autre','dossier|Dossier|ref:dossiers','mission|Mission|ref:missions','date|Date|date','montant|Montant (FCFA)|money','agent|Payé par|ref:personnel','justificatif|Justificatif reçu|bool','etat|État|pick:À valider,Validé,Refusé,Remboursé','note|Observations|text'],stage:'etat'},

    {key:'objectifs',group:'finances',title:'Objectifs annuels',one:'un objectif',hint:'Un objectif par année, pour l’agence ou pour un lotissement. Le réalisé vient des registres.',finance:true,
      cols:['nom*|Objectif|text','annee*|Année|num','lotissement|Lotissement|ref:developments','encaissement|Encaissements visés (FCFA)|money','lots|Lots à vendre|num','dossiers|Dossiers à obtenir|num','note|Observations|text'],
      validate:r=>{if(!Number.isInteger(r.annee)||r.annee<2000||r.annee>2100)fail('Année attendue, par exemple 2026.');if(!r.encaissement&&!r.lots&&!r.dossiers)fail('Indiquez au moins un objectif chiffré.');if(r.lotissement&&r.dossiers)fail('Les dossiers à obtenir se fixent pour toute l’agence.')}},
    {key:'comparables',group:'expertise',title:'Transactions comparables',one:'une transaction',hint:'Références de prix observées par l’agence. Notez toujours la source.',
      cols:['reference*|Référence|text','commune|Commune|pick+:'+COMMUNES,'quartier|Quartier|text','type|Type|pick:Terrain nu,Villa,Appartement,Immeuble,Commerce,Terrain agricole','titre|Titre|pick:'+TITRES,'surface|Surface (m²)|num','prix|Prix (FCFA)|money','prixm2|Prix au m²|calc:money','date|Date|date','source|Source|text','note|Observations|text'],calc:{prixm2:r=>r.prix&&r.surface?Math.round(r.prix/r.surface):null}},
    {key:'expertises',group:'expertise',title:'Évaluations',one:'une évaluation',hint:'La comparaison utilise le prix médian de la commune et du type choisis. Le rapport doit être signé par l’expert compétent.',
      cols:['objet*|Objet|text','parcelle|Parcelle|ref:parcelles','client|Demandeur|ref:contacts','commune|Commune|pick+:'+COMMUNES,'type|Type|pick:Terrain nu,Villa,Appartement,Immeuble,Commerce,Terrain agricole','surface|Surface (m²)|num','references|Comparables|calc:num','median|Prix médian au m²|calc:money','ajustement|Ajustement (%)|num','comparaison|Par comparaison|calc:money','loyer|Loyer annuel net|money','taux|Taux de capitalisation (%)|num','capitalisation|Par capitalisation|calc:money','bati|Surface bâtie (m²)|num','construction|Coût neuf au m²|money','vetuste|Vétusté (%)|num','remplacement|Bâti déprécié|calc:money','decote|Décote vente forcée (%)|num','liquidation|Valeur de liquidation|calc:money','etat|État|pick:Brouillon,En relecture,Validée','note|Hypothèses|long'],
      stage:'etat',report:'expertise',calc:(()=>{
        const peers=(r,c)=>c.index('comparables',x=>x.prix&&x.surface?plain(x.commune)+'/'+x.type:null).get(plain(r.commune)+'/'+r.type)||[]
        const mid=(r,c)=>{const v=peers(r,c).map(x=>x.prix/x.surface).sort((a,b)=>a-b),n=v.length;return n?Math.round(n%2?v[(n-1)/2]:(v[n/2-1]+v[n/2])/2):null}
        const value=(r,c)=>{const m=mid(r,c);return m&&r.surface?Math.round(m*r.surface*(1+num(r.ajustement)/100)):null}
        return {references:(r,c)=>peers(r,c).length,median:mid,comparaison:value,capitalisation:r=>r.loyer&&r.taux?Math.round(r.loyer/r.taux*100):null,
          remplacement:r=>r.bati&&r.construction?Math.round(r.bati*r.construction*(1-num(r.vetuste)/100)):null,liquidation:(r,c)=>{const v=value(r,c);return v&&has(r.decote)?Math.round(v*(1-r.decote/100)):null}}})()},

    {key:'missions',group:'moyens',title:'Missions terrain',one:'une mission',hint:'Planning des brigades. Un chevauchement de personne, de véhicule ou d’instrument est signalé.',
      cols:['objet*|Objet|text','dossier|Dossier|ref:dossiers','parcelle|Parcelle|ref:parcelles','debut|Début|date','fin|Fin|date','chef|Chef de brigade|ref:personnel','equipe|Équipe|text','materiel|Instrument|ref:materiel','vehicule|Véhicule|ref:vehicules','budget|Budget (FCFA)|money','depense|Dépensé|calc:money','conflit|Planning|calc:tag','etat|État|pick:Planifiée,En cours,Terminée,Annulée','incident|Incident|pick:Aucun,Opposition d’un tiers,Terrain inaccessible,Borne détruite,Sécurité','note|Consignes|long'],
      stage:'etat',dates:['debut','fin'],report:'mission',calc:{depense:(r,c)=>sumBy(c,'depenses','mission',r.id,'montant'),
        conflit:(r,c)=>{if(!r.debut||['Annulée','Terminée'].includes(r.etat))return '';const hit=c.rows('missions').find(o=>o.id!==r.id&&o.debut&&!['Annulée','Terminée'].includes(o.etat)&&o.debut<=(r.fin||r.debut)&&(o.fin||o.debut)>=r.debut&&['chef','materiel','vehicule'].some(k=>r[k]&&r[k]===o[k]))
          const away=r.chef&&(c.index('absences','personne').get(r.chef)||[]).some(a=>a.etat==='Validée'&&a.debut&&a.debut<=(r.fin||r.debut)&&(a.fin||a.debut)>=r.debut)
          return hit||away?'Conflit':num(r.budget)&&sumBy(c,'depenses','mission',r.id,'montant')>r.budget?'Budget dépassé':'Libre'}}},
    {key:'materiel',group:'moyens',title:'Parc topographique',one:'un appareil',hint:'Étalonnages, garanties, affectations et amortissement linéaire.',
      cols:['nom*|Appareil|text','type|Type|pick:GNSS RTK,Station totale,Niveau,Drone,Théodolite,Tablette,Licence logicielle,Autre','marque|Marque et modèle|text','serie|N° de série|text','etat|État|pick:En stock,Sur le terrain,En maintenance,En panne,Prêté,Perdu','etalonnage|Prochain étalonnage|date','controle|Étalonnage|calc:tag','assurance|Assurance jusqu’au|date','couverture|Assurance|calc:tag','achat|Acheté le|date','valeur|Valeur (FCFA)|money','duree|Amortissement (ans)|num','net|Valeur nette|calc:money','agence|Agence|text','note|Observations|text'],
      stage:'etat',calc:{controle:(r,c)=>expiry(r.etalonnage,c),couverture:(r,c)=>expiry(r.assurance,c),net:(r,c)=>r.valeur&&r.achat&&r.duree?Math.round(r.valeur*Math.max(0,1-Math.max(0,days(r.achat,c.today))/365.25/r.duree)):r.valeur??null}},
    {key:'vehicules',group:'moyens',title:'Véhicules',one:'un véhicule',hint:'Assurance, visite technique, vidange et kilométrage.',
      cols:['immatriculation*|Immatriculation|text','modele|Modèle|text','km|Kilométrage|num','vidange|Prochaine vidange (km)|num','entretien|Entretien|calc:tag','assurance|Assurance jusqu’au|date','couverture|Assurance|calc:tag','visite|Visite technique|date','technique|Visite|calc:tag','etat|État|pick:Disponible,En mission,En réparation,Hors service','note|Observations|text'],
      stage:'etat',calc:{entretien:r=>r.vidange&&r.km?r.km>=r.vidange?'À faire':r.vidange-r.km<=500?'Proche':'À jour':'',couverture:(r,c)=>expiry(r.assurance,c),technique:(r,c)=>expiry(r.visite,c)}},
    {key:'stock',group:'moyens',title:'Bornes & consommables',one:'un article',hint:'Alerte dès que le stock atteint le seuil.',
      cols:['article*|Article|pick+:Borne ciment,Fer à béton,Peinture,Piquet bois,Ruban,EPI','quantite|En stock|num','seuil|Seuil|num','alerte|Niveau|calc:tag','cout|Coût unitaire|money','valeur|Valeur du stock|calc:money','fournisseur|Fournisseur|text','agence|Agence|text'],calc:{alerte:r=>has(r.quantite)&&has(r.seuil)?r.quantite<=r.seuil?'À commander':'Suffisant':'',valeur:r=>r.cout?Math.round(num(r.quantite)*r.cout):null}},
    {key:'personnel',group:'moyens',title:'Équipe',one:'une personne',hint:'Compétences et habilitations. Ce registre ne contient pas de données de paie.',
      cols:['nom*|Nom complet|text','fonction|Fonction|pick:Géomètre-expert,Chef de brigade,Opérateur,Porte-mire,Dessinateur,Chauffeur,Chargé d’affaires,Coursier,Stagiaire,Journalier','telephone|Téléphone|text','competences|Compétences|text','habilitation|Habilitation jusqu’au|date','validite|Habilitation|calc:tag','missions|Missions actives|calc:num','agence|Agence|text','actif|Actif|bool'],
      calc:{validite:(r,c)=>expiry(r.habilitation,c),missions:(r,c)=>(c.index('missions','chef').get(r.id)||[]).filter(m=>['Planifiée','En cours'].includes(m.etat)).length}},
    {key:'entretiens',group:'moyens',title:'Entretiens & pannes',one:'une intervention',hint:'Réparations, étalonnages et coûts par appareil ou véhicule.',
      cols:['objet*|Objet|text','materiel|Appareil|ref:materiel','vehicule|Véhicule|ref:vehicules','nature|Nature|pick:Panne,Réparation,Étalonnage,Vidange,Perte ou casse,Vol','date|Date|date','retour|Remis en service le|date','jours|Immobilisation (jours)|calc:num','cout|Coût (FCFA)|money','garantie|Sous garantie|bool','prestataire|Prestataire|text','etat|État|pick:Signalé,En réparation,Terminé','note|Observations|text'],
      stage:'etat',calc:{jours:(r,c)=>r.date?Math.max(0,days(r.date,r.retour||c.today)):null}},
    {key:'commandes',group:'moyens',title:'Commandes & sous-traitants',one:'une commande',hint:'Achats, prestations externes et respect des délais.',
      cols:['objet*|Objet|text','fournisseur|Fournisseur ou sous-traitant|text','dossier|Dossier|ref:dossiers','date|Date|date','livraison|Livraison prévue|date','recu|Reçu le|date','delai|Délai|calc:tag','montant|Montant (FCFA)|money','note10|Qualité sur 10|num','etat|État|pick:À valider,Commandée,Reçue,Payée,Annulée','note|Observations|text'],
      stage:'etat',calc:{delai:(r,c)=>r.etat==='Annulée'?'':late(r.livraison,r.recu,c)?'En retard':r.recu?'Terminé':r.livraison?'Dans les temps':''}},
    {key:'absences',group:'moyens',title:'Absences & formations',one:'une absence',hint:'Indisponibilités prises en compte dans le planning des missions. N’indiquez aucun motif médical.',
      cols:['objet*|Libellé|text','personne|Personne|ref:personnel','nature|Nature|pick:Congé,Absence,Formation,Repos','debut|Début|date','fin|Fin|date','remplacant|Remplaçant|ref:personnel','etat|État|pick:Demandée,Validée,Refusée'],stage:'etat'},
    {key:'temps',group:'moyens',title:'Feuilles de temps',one:'une saisie',hint:'Temps passé par dossier.',
      cols:['tache*|Tâche|pick+:Levé,Calcul,Dessin,Démarches,Réunion,Retouche,Déplacement','personne|Personne|ref:personnel','dossier|Dossier|ref:dossiers','date|Date|date','heures|Heures|num','facturable|Facturable|bool','note|Observations|text']},

    {key:'reclamations',group:'suivi',title:'Réclamations & satisfaction',one:'une réclamation',hint:'Suivi des réclamations et note après livraison.',
      cols:['objet*|Objet|text','client|Client|ref:contacts','dossier|Dossier|ref:dossiers','date|Reçue le|date','limite|À traiter avant|date','delai|Délai|calc:tag','etat|État|pick:Ouverte,En cours,Résolue','note10|Note sur 10|num','resolution|Résolution|long'],stage:'etat',calc:{delai:(r,c)=>r.etat==='Résolue'?'Terminé':late(r.limite,false,c)?'En retard':r.limite?'Dans les temps':''}},
    {key:'connecteurs',group:'suivi',title:'Services externes',one:'un service',hint:'État des conventions avec les administrations. Aucune connexion automatique n’est active.',
      cols:['service*|Service|pick+:SIGFU,GUFH,Cadastre DGI,Conservation foncière,AFOR,OGE-CI,ONECI,CEPICI,CIE,SODECI,AGEROUTE,SODEFOR','usage|Usage attendu|text','convention|Convention|pick:À demander,Demandée,Signée,Refusée,Sans objet','contact|Interlocuteur|text','portail|Adresse du portail|text','verification|Dernière consultation|date','etat|Disponibilité|pick:Non testé,Disponible,Indisponible','note|Observations|text'],stage:'convention'}
  ]
  function pointState(r){
    if(!['hrms','vrms','pdop','statut'].some(k=>has(r[k])))return 'Non qualifié'
    return (r.statut&&r.statut!=='Fix')||num(r.hrms)>.03||num(r.vrms)>.05||num(r.pdop)>4?'Rejeté':'Conforme'
  }
  const fail=m=>{throw Object.assign(Error(m),{status:422})}
  const sheets={}
  for(const def of defs){
    const columns=def.cols.map(spec=>{
      const [name,label,...rest]=spec.split('|'),[type,options]=[rest.join('|').split(':')[0],rest.join('|').split(':').slice(1).join(':')]
      const col={key:name.replace('*',''),label,type:type.replace('+',''),required:name.endsWith('*')}
      if(type.endsWith('+'))col.open=true
      if(col.type==='pick')col.options=options.split(',')
      if(col.type==='ref')col.ref=options
      if(col.type==='calc'){col.calc=true;col.format=options;col.type=options==='date'?'date':['tag','text'].includes(options)?'text':'num'}
      return Object.freeze(col)
    })
    const {cols,...rest}=def
    sheets[def.key]=Object.freeze({calc:{},...rest,columns,inputs:columns.filter(c=>!c.calc),name:columns[0].key})
  }

  function value(col,v){
    if(v===null||v===undefined||typeof v==='string'&&!v.trim())return null
    const bad=m=>fail(col.label+' · '+m)
    if(['num','money','coord'].includes(col.type)){
      const n=typeof v==='number'?v:typeof v==='string'?(v.trim().startsWith('=')?landCore.formula(v):Number(v.replace(/FCFA|XOF|m²|%/gi,'').replace(/[\s\u00a0\u202f]/g,'').replace(',','.'))):NaN
      if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER)bad('nombre attendu.')
      if(col.type==='money'&&!Number.isInteger(Math.round(n)))bad('montant invalide.')
      if(/ sur 10$/.test(col.label)&&n>10)bad('note de 0 à 10.')
      if(n<0&&!(col.type==='coord'||col.key==='ajustement'||col.key==='montant'))bad('valeur positive attendue.')
      if(/%/.test(col.label)&&n>100)bad('pourcentage de 0 à 100.')
      if(col.key==='lat'&&Math.abs(n)>90||col.key==='lon'&&Math.abs(n)>180)bad('coordonnée invalide.')
      if(col.key==='mois'&&(!Number.isInteger(n)||n>240))bad('de 0 à 240 mensualités.')
      if(col.key==='objectif'&&(!Number.isInteger(n)||n>3650))bad('nombre entier de jours, 3 650 au maximum.')
      return col.type==='money'?Math.round(n):n
    }
    if(col.type==='bool'){
      if(typeof v==='boolean')return v||null
      const t=plain(v)
      if(['OUI','VRAI','TRUE','1','X'].includes(t))return true
      if(['NON','FAUX','FALSE','0'].includes(t))return null
      bad('Oui ou Non attendu.')
    }
    if(col.type==='ref'){
      const n=Number(v)
      if(!Number.isSafeInteger(n)||n<1)bad('choisissez une fiche dans la liste.')
      return n
    }
    if(typeof v!=='string'&&typeof v!=='number')bad('texte attendu.')
    let s=String(v).trim()
    if(col.type==='date'){
      const fr=/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
      if(fr)s=fr[3]+'-'+fr[2].padStart(2,'0')+'-'+fr[1].padStart(2,'0')
      const d=new Date(s+'T00:00:00Z')
      if(!/^\d{4}-\d\d-\d\d$/.test(s)||Number.isNaN(+d)||d.toISOString().slice(0,10)!==s||s<'1900'||s>'2200')bad('date invalide, attendu JJ/MM/AAAA.')
      return s
    }
    if(col.type==='pick'){
      const hit=col.options.find(o=>plain(o)===plain(s))
      if(hit)return hit
      if(!col.open)bad('choix inconnu « '+s.slice(0,40)+' ».')
    }
    if(s.length>(col.type==='long'?8000:240))bad('texte trop long.')
    return s
  }
  // Nettoie les seules cellules transmises. null efface une cellule.
  function clean(sheet,cells){
    const def=Object.hasOwn(sheets,sheet)?sheets[sheet]:fail('Registre inconnu.')
    if(!cells||typeof cells!=='object'||Array.isArray(cells))fail('Cellules invalides.')
    const out={}
    for(const key of Object.keys(cells)){
      const col=def.inputs.find(c=>c.key===key)||fail('Colonne inconnue ou calculée · '+String(key).slice(0,40))
      out[key]=value(col,cells[key])
    }
    return out
  }
  function complete(sheet,row){
    const def=sheets[sheet],missing=def.inputs.filter(c=>c.required&&!has(row[c.key]))
    if(missing.length)fail('À compléter · '+missing.map(c=>c.label).join(', '))
    def.validate?.(row)
  }
  // Droits par registre. Le contrôle serveur utilise la même règle que l’écran.
  function right(sheet,user,perm='read'){
    const def=Object.hasOwn(sheets,sheet)&&sheets[sheet]
    if(!def||!user)return false
    const denied=user.restrictions||[]
    if(perm!=='read'){
      if(['readOnly','lots'].some(k=>denied.includes(k))||perm==='del'&&denied.includes('delete'))return false
      if(def.finance&&denied.includes('payments'))return false
    }
    const role=user.role
    if(['manager','superadmin'].includes(role))return !(perm==='del'&&def.final)
    if(perm==='read')return def.finance?['comptable','caisse','foncier','agent','viewer'].includes(role):true
    if(perm==='del')return role==='foncier'&&!def.finance
    if(def.finance)return role==='comptable'||role==='caisse'&&sheet==='reglements'
    if(['agent','foncier'].includes(role))return true
    if(role==='juriste')return ['parcellaire','dossiers','rural'].includes(def.group)
    return role==='inspecteur'&&(def.group==='topo'||sheet==='missions')
  }
  // Contexte de calcul · index construits une seule fois par lecture.
  function context(records,today){
    const store=new Map(),indexes=new Map(),risks=new Map()
    for(const r of records){
      if(!store.has(r.sheet))store.set(r.sheet,[])
      store.get(r.sheet).push({...r.cells,id:r.id})
    }
    let names
    const ctx={today,rows:s=>store.get(s)||[],
      index(sheet,key){
        let entry=indexes.get(sheet)
        if(!entry)indexes.set(sheet,entry=new Map())
        const slot=String(key)
        if(!entry.has(slot)){
          const map=new Map(),pick=typeof key==='function'?key:r=>r[key]
          for(const r of ctx.rows(sheet)){const k=pick(r);if(k===null||k===undefined)continue;if(map.has(k))map.get(k).push(r);else map.set(k,[r])}
          entry.set(slot,map)
        }
        return entry.get(slot)
      },
      homonyms(){
        if(names)return names
        const seen=new Map()
        for(const r of ctx.rows('parcelles'))if(has(r.lotissement)&&has(r.commune)){const k=plain(r.lotissement);if(!seen.has(k))seen.set(k,new Set());seen.get(k).add(plain(r.commune))}
        return names=new Set([...seen].filter(([,s])=>s.size>1).map(([k])=>k))
      },
      risk(r){if(!risks.has(r.id))risks.set(r.id,risk(r,ctx));return risks.get(r.id)},
      get:(sheet,col,row)=>{const def=sheets[sheet],c=def.columns.find(x=>x.key===col);return c?.calc?def.calc[col](row,ctx):row[col]}
    }
    return ctx
  }
  globalThis.landSheets=Object.freeze({sheets,groups,clean,complete,right,context,schedule,saleDue,missing,risk,riskLabel,plain,lotKey,addMonths,addDays,days,value})
})()
