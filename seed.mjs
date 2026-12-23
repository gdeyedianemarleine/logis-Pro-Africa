// Fictitious records for a new demo database. Dates follow Abidjan time (UTC).
const now = new Date()
const day = (offset, date = 1) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, date)).toISOString().slice(0,10)
const agency = [{
  id: 1, name: 'Lagune Immobilier', agent: 'Aminata Koné',
  address: 'Rue des Flamboyants, Cocody, Abidjan', phone: '+225 27 00 00 00 00',
  email: 'agence@lagune.example', license: 'DÉMO'
}]
const tenants = [
  'Nadia Ahoussou','Yao Kouassi','Irène Bamba','Alain Koffi','Mariam Ouattara',
  'Jean Assi','Salimata Soro','Régis N’Dri','Awa Traoré','Emmanuel Gnago',
  'Inès Yapi','Kader Coulibaly','Fatima Bakayoko','Lionel N’Guessan','Grâce Gnahoré',
  'Ibrahim Touré','Aya Konan','Serge Kouamé','Fatou Diabaté','Marc Tanoh',
  'Karim Sanogo','Estelle Adou','Wilfried Guei','Nina Aké','Paul Kouadio','Sarah Méité'
]
const owners = [
  'Florence N’Da','Issa Doumbia','Lucien Bédié','Marie Gnamien',
  'Souleymane Camara','Béatrice Kacou','Patrice Anoh','Rose Yoboué'
]
const prospects = ['David Aka','Sylvie Tano','Hervé Boli','Nadège Yao']
const contacts = [...tenants,...owners,...prospects].map((name,i) => ({
  id:i+1, name,
  role:i < tenants.length ? 'Locataire' : i < tenants.length+owners.length ? 'Propriétaire' : 'Prospect',
  phone:'+225 ' + ['07','05','01'][i%3] + ' 00 00 00 ' + String(i+1).padStart(2,'0'),
  email:name.normalize('NFD').replace(/[\u0300-\u036f’]/g,'').toLowerCase().replace(' ','.') + '@example.com',
  address:'Abidjan, Côte d’Ivoire'
}))
const properties = [
  ['Les Palmiers A2','Cocody, Riviera 3',3,85,250],
  ['Villa Azur','Bingerville, Feh Kessé',5,210,425,'Villa'],
  ['Résidence Eden B4','Marcory, Résidentiel',2,65,220],
  ['Les Oliviers 12','Yopougon, Maroc',3,80,140],
  ['Studio Ébène','Angré, 8ᵉ tranche',1,32,110,'Studio'],
  ['Les Hibiscus 03','Treichville, Avenue 16',2,60,125],
  ['Villa Harmonie','Songon, Kassemblé',4,130,195,'Villa'],
  ['Riviera Parc A1','Cocody, Riviera Golf',4,128,380],
  ['Résidence Akwaba','Abobo, Belleville',2,55,85],
  ['Les Acacias 05','Koumassi, Remblais',3,78,135],
  ['Villa Horizon','Port-Bouët, Gonzagueville',4,155,215,'Villa'],
  ['Le Jardin B3','Cocody, Mermoz',3,95,275],
  ['Résidence Soleil','Attécoubé, Agban',2,52,90],
  ['Studio Lagune','Plateau, Avenue Chardy',1,42,185,'Studio'],
  ['Les Perles C1','Marcory, Zone 4',3,102,350],
  ['Villa Orchidée','Cocody, Danga',5,240,550,'Villa'],
  ['Résidence Naya','Yopougon, Niangon',3,84,150],
  ['Les Jardins A3','Cocody, Deux Plateaux',3,98,250],
  ['Résidence Ivoire','Bingerville, Akandjé',3,87,180],
  ['Studio Lagon','Marcory, Anoumabo',1,30,80,'Studio'],
  ['Les Flamboyants','Yopougon, Toits Rouges',2,64,105],
  ['Villa Serena','Angré, Château',4,165,300,'Villa'],
  ['Résidence Émeraude','Cocody, Faya',3,90,175],
  ['Studio Olympe','Bingerville, Centre',1,35,75,'Studio'],
  ['Les Alizés B2','Port-Bouët, Vridi',2,65,115],
  ['Maison Akissi','Abobo, Avocatier',3,88,100,'Maison'],
  ['Villa Océane','Port-Bouët, Route de Bassam',5,185,380,'Villa'],
  ['Les Palmiers A3','Cocody, Riviera 3',3,85,250],
  ['Studio Améthyste','Koumassi, Campement',1,27,65,'Studio'],
  ['Galerie Centrale','Plateau, Avenue Noguès',2,74,450,'Commerce'],
  ['Maison Yasmine','Bingerville, Adjamé Bingerville',4,135,225,'Maison'],
  ['Les Acacias 06','Koumassi, Remblais',3,78,135]
].map(([name,address,rooms,area,price,type='Appartement'],i) => ({
  id:i+1, name, address, rooms, area, rent:price*1000, type, city:'Abidjan',
  ownerId:tenants.length+1+(i===27?0:i===31?1:i%owners.length)
}))
const leases = properties.slice(0,tenants.length).map(({id,rent},i) => ({
  id, propertyId:id, tenantId:id, rent, deposit:rent*2, advance:0,
  start:day(-6+Math.max(0,Math.floor((i-12)/2))),
  end:day(i<3?i+1:12,0), dueDay:[5,10,5,15,20][i%5]
}))
const mandates = properties.map(({id}) => ({
  id, propertyId:id, start:day(-6), end:day(18,0), commission:id%3===0?8:10
}))
const payments = []
const methods = ['Wave','Espèces','Orange Money','Virement','MTN Money','Wave','Chèque','Moov Money']
for (let offset=-6; offset<=0; offset++) {
  const month = day(offset).slice(0,7)
  const active = leases.filter(l => l.start <= day(offset)).slice(0,({[-5]:10,[-4]:15,[-3]:12,[-2]:18,[-1]:23,0:20})[offset] ?? leases.length)
  active.forEach((lease,i) => {
    const id = payments.length+1
    const date = day(offset, Math.max(1,Math.min(offset ? 12 : now.getUTCDate(),14) - Math.floor((active.length-1-i)/2)))
    const method = methods[(i-offset)%methods.length]
    const property = properties[lease.propertyId-1]
    const amount = offset===0 && i>=18 ? lease.rent/2 : lease.rent
    payments.push({
      id, leaseId:lease.id, month, amount, date, method, agent:agency[0].agent,
      receipt:'DEMO-'+date.slice(0,4)+'-'+String(id).padStart(4,'0'),
      reference:method==='Espèces'?'':'DEMO-'+id,
      snapshot:{lease, mandate:mandates[lease.id-1], tenant:contacts[lease.tenantId-1], property, owner:contacts[property.ownerId-1], agency:agency[0], balance:lease.rent-amount}
    })
  })
}
const developments = [
  {id:1,name:'Domaine des Manguiers',city:'Bingerville',area:5600,reference:'DEMO-BIN-01',ownerId:27},
  {id:2,name:'Les Coteaux de Modeste',city:'Grand-Bassam',area:7400,reference:'DEMO-GB-02',ownerId:28}
]
const lots = developments.flatMap(({id:developmentId},index) =>
  Array.from({length:8},(_,i) => {
    const id=index*8+i+1
    const area=[400,500,600,450][i%4]
    return {
      id, developmentId, number:(index?'B':'A')+'0'+(i+1), area, price:area*(index?24000:30000),
      status:i===0?'Vendu':i===1?'Réservé':'Disponible',
      ...(i<2?{clientId:35+index*2+i}:{}), reference:'DEMO-LOT-'+id
    }
  })
)
const relativeDay = delta => day(0,now.getUTCDate()+delta)
const agent = agency[0].agent
const visits = [
  [1,1,-4,'09:00',60,'Sortie','Effectuée','Remise des deux clés et relevé des compteurs.'],
  [2,2,-2,'10:30',90,'Sortie','Effectuée','Départ anticipé convenu avec le propriétaire.'],
  [3,3,-1,'15:00',60,'Sortie','Effectuée','Départ anticipé. Prévoir un devis pour le séjour.'],
  [28,35,0,'10:00',45,'Visite commerciale','Planifiée','Rendez-vous devant la résidence, bâtiment A.'],
  [25,25,0,'15:30',60,'Entrée','Planifiée','Vérifier les prises avant la remise des clés.'],
  [4,4,1,'09:30',45,'Pré-état des lieux','Planifiée','Le locataire envisage un départ anticipé.'],
  [27,36,1,'14:00',45,'Visite commerciale','Planifiée','Le client souhaite voir le jardin.'],
  [1,1,2,'08:00',120,'Travaux','Planifiée','Passage du vitrier et du plombier.'],
  [31,37,3,'11:00',30,'Visite commerciale','Annulée','Report demandé par le client.']
].map(([propertyId,clientId,delta,time,duration,type,status,notes],i)=>({
  id:i+1,revision:1,propertyId,clientId,date:relativeDay(delta),time,duration,type,status,notes,agent,
  ...(type==='Visite commerciale'?{}:{leaseId:leases.find(l=>l.propertyId===propertyId).id})
}))

const inventory = [
  ['Entrée','Serrure'],['Séjour','Vitres'],['Cuisine','Robinet'],
  ['Salle d’eau','Miroir'],['Séjour','Prises électriques'],['Séjour','Peinture']
]
const entries = leases.filter(l=>l.id<=4 || l.id===25).map(({id,start})=>({
  id:id===25?5:id,revision:1,leaseId:id,type:'Entrée',date:id===25?relativeDay(0):start,agent,
  water:String(92*id),electricity:String(845*id),keys:2,status:id===25?'Brouillon':'Validé',
  items:inventory.map(([room,label],i)=>({
    room,label,condition:id===25 && i>=4?'À vérifier':i===2?'Usé':'Bon',
    notes:i===2?'Traces de calcaire, aucune fuite.':''
  }))
}))
const defects = [
  {1:['Dégradé','Deux carreaux brisés lors du déménagement.'],2:['Usé','Joint usé, goutte à goutte.']},
  {3:['Manquant','Miroir mural absent.'],4:['Dégradé','Prise descellée près de la baie vitrée.']},
  {5:['Dégradé','Traces de colle et six trous de fixation.']}
]
const exits = entries.slice(0,3).map((entry,i)=>({
  ...entry,id:entries.length+i+1,type:'Sortie',date:visits[i].date,notes:visits[i].notes,
  water:String(Number(entry.water)+48+i),electricity:String(Number(entry.electricity)+720+i*41),
  items:entry.items.map((item,j)=>{
    const change = defects[i][j]
    return change ? {...item,condition:change[0],notes:change[1]} : {...item}
  })
}))
const inspections = [...entries,...exits]
const quotes = [
  [
    {index:1,work:'Remplacer les carreaux cassés',quantity:2,price:17500,payer:'Locataire',reason:'Bris lors du déménagement reconnu par le locataire.'},
    {index:2,work:'Changer le joint du robinet',quantity:1,price:7500,payer:'Propriétaire',reason:'Usure déjà constatée à l’entrée.'}
  ],
  [
    {index:3,work:'Fournir et poser un miroir mural',quantity:1,price:28000,payer:'Locataire',reason:'Miroir emporté par le locataire, qui confirme ne pas pouvoir le restituer.'},
    {index:4,work:'Refixer la prise du séjour',quantity:1,price:8500,payer:'À déterminer',reason:'Attente du diagnostic électrique.'}
  ]
].map((items,i)=>({
  id:i+1,revision:1,leaseId:exits[i].leaseId,date:relativeDay(i-1),agent,status:i?'Brouillon':'Validé',items,
  total:items.reduce((sum,item)=>sum+item.quantity*item.price,0),
  tenantTotal:items.reduce((sum,item)=>sum+(item.payer==='Locataire'?item.quantity*item.price:0),0)
}))
const deposits = leases.slice(0,4).map(({id,start,deposit})=>({
  id,revision:1,leaseId:id,date:start,amount:deposit,method:['Virement','Chèque','Wave','Espèces'][id-1],
  reference:'DEMO-DG-00'+id,agent
}))
// Registres du tableur foncier · exemples fictifs reliés entre eux.
const landRows=[]
const land=(sheet,cells)=>{
  const id=landRows.length+1
  landRows.push({id,sheet,cells:Object.fromEntries(Object.entries(cells).filter(([,v])=>v!==undefined)),createdAt:now.toISOString(),author:'Démonstration',updatedAt:now.toISOString(),editor:'Démonstration'})
  return id
}
const chef=land('personnel',{nom:'Brigade démo · Kouassi A.',fonction:'Chef de brigade',telephone:'+225 07 00 00 00 41',competences:'GNSS, bornage urbain',habilitation:day(5),actif:true})
const dessin=land('personnel',{nom:'Dessin démo · Traoré S.',fonction:'Dessinateur',telephone:'+225 05 00 00 00 42',competences:'DAO, plans de lotissement',actif:true})
const gps=land('materiel',{nom:'GNSS démo 01',type:'GNSS RTK',marque:'Récepteur RTK',serie:'DEMO-0001',etat:'En stock',etalonnage:day(0,28),assurance:day(8),achat:day(-20),valeur:9500000,duree:5,agence:'Abidjan'})
land('materiel',{nom:'Station démo 02',type:'Station totale',marque:'Station 2″',serie:'DEMO-0002',etat:'En maintenance',etalonnage:day(-1),assurance:day(3),achat:day(-40),valeur:6200000,duree:5,agence:'Abidjan'})
const pickup=land('vehicules',{immatriculation:'DEMO 01 CI',modele:'Pick-up 4x4',km:84200,vidange:84500,assurance:day(2),visite:day(6),etat:'Disponible'})
const square=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(p=>p.join(' ')).join('\n')
const outlines=[square(395820,593656,25,19.94),square(395862,593698,26,23.5),square(361455,588178,23,20.04),square(361470,588189,23,21.74)]
const plots=[
  ['Parcelle Akouédo 12','Cocody','Akouédo','Les Rosiers','4','12','ACD','ACD-DEMO-112','Conforme',500,498.6,'Oui','Aucune','Non',35000000,5.3702,-3.9402],
  ['Parcelle Akouédo 13','Cocody','Akouédo','Les Rosiers','4','13','Lettre d’attribution','LA-DEMO-13','Demandé',600,611,'Oui','Aucune','Non',42000000,5.3706,-3.9398],
  ['Parcelle Songon 7','Songon','Songon Kassemblé','Les Rosiers','2','7','Attestation villageoise','AV-DEMO-07','À faire',500,461,'À vérifier','Aucune','Non',6500000,5.3201,-4.2502],
  ['Parcelle Songon 7 bis','Songon','Songon Kassemblé','Les Rosiers','02','07','Attestation villageoise','AV-DEMO-31','À faire',500,undefined,'À vérifier','Aucune','Oui',6000000,5.3202,-4.2501],
  ['Parcelle Bingerville 21','Bingerville','Akandjé','Horizon Akandjé','6','21','ACD','ACD-DEMO-621','Conforme',400,400.8,'Oui','Aucune','Non',18000000,5.3561,-3.8721],
  ['Terrain bord de lagune','Bingerville','Eloka','Domaine Eloka','1','3','Aucun',undefined,'À faire',900,undefined,'Non','Domaine maritime ou lagunaire','À vérifier',undefined,5.3402,-3.8301]
].map(([designation,commune,quartier,lotissement,ilot,lot,titre,numero,controle,surface,levee,approuve,zone,litige,prix,lat,lon],i)=>
  land('parcelles',{designation,commune,quartier,lotissement,ilot,lot,titre,numero,controle,surface,levee,approuve,zone,litige,prix,lat,lon,contour:outlines[i],piece:day(-1,10),proprietaire:27+i%8}))
const files=[['ACD parcelle Akouédo 12','ACD','En instruction','GUFH',plots[0],'Cocody',-3,180],['Mutation Akouédo 13','Mutation','Déposé','Conservation foncière',plots[1],'Cocody',-4,60],
  ['Régularisation Songon 7','Régularisation','Constitution',undefined,plots[2],'Songon',undefined,undefined],['ACD Bingerville 21','ACD','Obtenu','GUFH',plots[4],'Bingerville',-9,180]]
  .map(([objet,procedure,etape,service,parcelle,commune,depot,objectif],i)=>land('dossiers',{objet,procedure,etape,service,parcelle,commune,client:27+i,ouverture:day(-10+i),depot:depot===undefined?undefined:day(depot),
    recepisse:depot===undefined?undefined:'DEMO-GUF-'+(100+i),objectif,obtenu:etape==='Obtenu'?day(-2):undefined,frais:350000+i*50000,mandat:true,agent:dessin}))
land('oppositions',{objet:'Double attribution signalée',parcelle:plots[3],nature:'Double vente',auteur:'Famille riveraine (démo)',date:day(-1,12),exposition:6000000,etat:'Ouverte'})
land('pieces',{nom:'Attestation villageoise',nature:'Attestation villageoise',parcelle:plots[2],dossier:files[2],emission:day(-14),controle:'À contrôler'})
land('pieces',{nom:'Certificat de localisation',nature:'Certificat de localisation',parcelle:plots[0],dossier:files[0],emission:day(-4),expiration:day(-1),original:true,controle:'Confirmée'})
const survey=land('leves',{chantier:'Bornage Akouédo 12',parcelle:plots[0],dossier:files[0],date:day(-1,8),methode:'GNSS RTK',systeme:'WGS 84 / UTM 30N',chef,materiel:gps,etat:'Validé'})
;[['B1',395844.12,593671.4,.012],['B2',395869.12,593671.4,.011],['B3',395869.12,593651.46,.014],['B4',395844.12,593651.46,.061]].forEach(([nom,x,y,hrms])=>
  land('points',{nom,leve:survey,code:'BD',x,y,z:42.1,statut:'Fix',hrms,vrms:.02,pdop:1.6,borne:'Posée'}))
land('plans',{titre:'Extrait topographique Akouédo 12',parcelle:plots[0],nature:'Extrait topographique',version:1,echelle:'1/500',date:day(-1,15),auteur:dessin,etat:'Validé'})
const village=land('ruraux',{reference:'CF-DEMO-01',village:'Village démo',sousprefecture:'Tiassalé',type:'Individuel',demandeur:30,femme:true,surface:4.2,etape:'Publicité',operateur:'Opérateur démo',enquete:day(-3),publicite:day(-2)})
land('ruraux',{reference:'CF-DEMO-02',village:'Village démo',sousprefecture:'Tiassalé',type:'Collectif',demandeur:31,surface:18.5,etape:'Délivré',enquete:day(-12),publicite:day(-10),delivre:day(-5),numero:'DEMO-CF-02'})
land('cultures',{culture:'Cacao',rural:village,exploitant:'Exploitant démo',surface:2.5,plantation:now.getUTCFullYear()-12,bareme:1200000,etat:80})
const sale=land('ventes',{reference:'VTE-DEMO-01',client:35,date:day(-6),prix:9600000,apport:2400000,mois:24,etat:'Réservation',apporteur:'Démarcheur démo',taux:3})
const sold=land('ventes',{reference:'VTE-DEMO-02',client:36,date:day(-3),prix:7000000,apport:3500000,mois:12,etat:'Promesse'})
const bill=land('factures',{reference:'FAC-DEMO-01',type:'Facture',client:27,dossier:files[0],prestation:'Dossier technique',date:day(-3),echeance:day(-2),ht:450000,tva:18,debours:120000,etat:'Émise'})
land('factures',{reference:'DEV-DEMO-02',type:'Devis',client:29,dossier:files[2],prestation:'Bornage',date:day(0),ht:300000,tva:18,etat:'Envoyé'})
land('reglements',{reference:'REG-DEMO-01',date:day(-6),vente:sale,client:35,montant:2400000,mode:'Virement'})
land('reglements',{reference:'REG-DEMO-02',date:day(-4),vente:sale,client:35,montant:600000,mode:'Espèces'})
land('reglements',{reference:'REG-DEMO-03',date:day(-3),vente:sold,client:36,montant:4375000,mode:'Virement'})
land('reglements',{reference:'REG-DEMO-04',date:day(-2),facture:bill,client:27,montant:300000,mode:'Chèque'})
const trip=land('missions',{objet:'Implantation Songon 7',dossier:files[2],parcelle:plots[2],debut:day(1,3),fin:day(1,4),chef,materiel:gps,vehicule:pickup,budget:150000,etat:'Planifiée',incident:'Aucun'})
land('depenses',{objet:'Carburant',nature:'Carburant',mission:trip,dossier:files[2],date:day(0),montant:45000,agent:chef,justificatif:true,etat:'À valider'})
land('attentes',{demandeur:'Acquéreur démo · Bamba L.',telephone:'+225 05 00 00 00 51',commune:'Bingerville',surface:300,budget:15000000,date:day(-2),etat:'En attente'})
land('attentes',{demandeur:'Coopérative démo',telephone:'+225 07 00 00 00 52',commune:'Songon',surface:1000,budget:20000000,date:day(-1),etat:'En attente'})
land('zones',{nom:'Lagune · secteur Eloka',nature:'Domaine maritime ou lagunaire',forme:'Surface',contour:'407950 590180\n408400 590180\n408400 590480\n407950 590480',source:'Exemple fictif'})
land('zones',{nom:'Voie projetée Akouédo',nature:'Emprise de voie',forme:'Ligne',recul:15,contour:'395700 593640\n395990 593640',source:'Exemple fictif'})
land('zones',{nom:'Plan Les Rosiers',nature:'Lotissement approuvé',forme:'Surface',contour:'395780 593600\n395990 593600\n395990 593800\n395780 593800',source:'Exemple fictif'})
land('reperes',{nom:'École démo',nature:'École',commune:'Cocody',lat:5.3725,lon:-3.9431,source:'Exemple fictif'})
land('reperes',{nom:'Centre de santé démo',nature:'Hôpital',commune:'Cocody',lat:5.3661,lon:-3.9355,source:'Exemple fictif'})
land('reperes',{nom:'Route démo',nature:'Route bitumée',commune:'Songon',lat:5.3222,lon:-4.2471,source:'Exemple fictif'})
land('verifications',{objet:'État foncier Akouédo 12',plateforme:'Conservation foncière',parcelle:plots[0],recherche:'ACD-DEMO-112',date:day(-1,8),resultat:'Conforme',preuve:'DEMO-EF-1'})
land('verifications',{objet:'Statut Songon 7',plateforme:'SIGFU',parcelle:plots[2],recherche:'AV-DEMO-07',date:day(-1,9),resultat:'Introuvable'})
land('objectifs',{nom:'Agence '+now.getUTCFullYear(),annee:now.getUTCFullYear(),encaissement:12000000,lots:6,dossiers:4})
land('stock',{article:'Borne ciment',quantite:18,seuil:25,cout:3500,agence:'Abidjan'})
land('stock',{article:'Peinture',quantite:14,seuil:5,cout:4200,agence:'Abidjan'})
land('comparables',{reference:'CMP-DEMO-1',commune:'Cocody',quartier:'Akouédo',type:'Terrain nu',titre:'ACD',surface:500,prix:36000000,date:day(-5),source:'Exemple fictif'})
land('comparables',{reference:'CMP-DEMO-2',commune:'Cocody',quartier:'Akouédo',type:'Terrain nu',titre:'ACD',surface:600,prix:40800000,date:day(-8),source:'Exemple fictif'})
land('comparables',{reference:'CMP-DEMO-3',commune:'Cocody',quartier:'Faya',type:'Terrain nu',titre:'ACD',surface:450,prix:29700000,date:day(-2),source:'Exemple fictif'})
land('expertises',{objet:'Valeur vénale Akouédo 12',parcelle:plots[0],client:27,commune:'Cocody',type:'Terrain nu',surface:500,ajustement:2,decote:25,etat:'Brouillon'})
land('operations',{nom:'Lotissement démo',terrain:60000000,topo:6500000,taxes:4000000,vrd:48000000,commercial:7000000,cessible:12000,village:40,prix:24000})
land('missions',{objet:'Bornage Akouédo 12',dossier:files[0],parcelle:plots[0],debut:day(-1,8),fin:day(-1,11),chef,materiel:gps,vehicule:pickup,etat:'Terminée',incident:'Aucun'})

const residence=land('copros',{nom:'Résidence démo',commune:'Cocody',syndic:'Agence démo',mandat:day(9),base:10000,budget:6000000,fonds:5})
const units=[['A1','RDC','Commerce',62.4,1.3,2700],['A2','1er','Appartement',84.2,1,2800],['A3','2e','Appartement',84.2,1.02,2857],['A4','Sous-sol','Parking',50,.98,1643]]
  .map(([numero,etage,nature,surface,coefficient,tantiemes],i)=>land('coprolots',{numero,copro:residence,batiment:'A',etage,nature,surface,coefficient,tantiemes,proprietaire:27+i}))
units.forEach((lot,i)=>land('appels',{objet:'Charges démo',lot,nature:'Charges courantes',date:day(-2),echeance:day(-1),montant:[425250,441000,449978,258772][i],regle:i<2?[425250,441000][i]:undefined}))
const meeting=land('assemblees',{objet:'Assemblée générale démo',copro:residence,type:'Ordinaire',date:day(1,12),heure:'16:00',lieu:'Siège de l’agence',convocation:day(0),delai:15,quorum:50,etat:'Convoquée'})
land('votes',{resolution:'Approbation du budget',assemblee:meeting,majorite:'Simple des voix exprimées'})
land('contrats',{objet:'Multirisque immeuble',nature:'Multirisque immeuble',copro:residence,prestataire:'Assureur démo',debut:day(-11),fin:day(1),preavis:15,montant:850000})
land('tarifs',{prestation:'Bornage',zone:'Abidjan',forfait:150000,borne:15000,km:500,minimum:200000,actif:true})
land('tarifs',{prestation:'Dossier technique',zone:'Toutes',forfait:120000,lot:80000,minimum:150000,actif:true})
land('messages',{texte:'Le riverain nord demande à être présent.',mission:trip,date:day(0),heure:'09:15'})
land('mouvements',{objet:'Sortie GNSS démo',materiel:gps,nature:'Sortie',date:day(0),personne:chef,retour:day(1,5),accessoires:'Canne, 2 batteries, chargeur, radio'})
land('temps',{tache:'Dessin',personne:dessin,dossier:files[0],date:day(0),heures:6,facturable:true})
land('annonces',{titre:'Photographier chaque borne',nature:'Procédure',date:day(-1),texte:'Prenez une photo de chaque borne avec son numéro lisible avant de quitter le terrain.'})
land('garanties',{objet:'Voirie démo',montant:40000000,taux:5,reception:day(-6),mois:12})

export const seed = {
  agency,contacts,properties,leases,mandates,payments,developments,lots,landRows,
  visits,inspections,quotes,deposits,settlements:[]
}
