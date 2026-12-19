import {test} from 'node:test'
import assert from 'node:assert/strict'
import './public/property-layout.js'
import './public/cases-core.js'
import './public/cases-property.js'

const unit={id:7,name:'Logement 7',type:'Villa',area:85}
const lease={id:50,propertyId:7,tenantId:3,start:'2026-01-01',end:'2026-12-31',rent:120000,dueDay:8,advance:120000}
const file=(caseType,details,linkedId=7,id=10)=>({caseType,details,linkedId,id,stage:'approved'})
function review(type,details,state={},options={}){
  const def=caseTools.find(type)
  const ctx={id:25,record:def.link==='leases'?lease:unit,today:'2026-11-01',stage:'approved',state:{properties:[unit],caseFiles:[],...state},...options}
  return caseTools.review(def,details,ctx)
}
function valid(...args){
  const {errors,metrics}=review(...args)
  assert.deepEqual(errors,[])
  return metrics
}
const reject=(pattern,...args)=>assert.match(review(...args).errors.join(' '),pattern)
const fcfa=text=>Number(text.replace(/[^0-9-]/g,''))

const door={site:'Résidence',building:'A',door:'01',entrance:'Cour Est',use:'Logement',bedrooms:2,toilets:1,built:85,living:64,basis:'Bâtie'}
const visits={observed:'2026-06-01',access:'Difficile',water:'Signalée'}
const supply={network:'CIE',meter:'PRINCIPAL',effective:'2026-01-01'}
const closure={start:'2026-01-11',end:'2026-01-20',reason:'Réfection'}
test('EX121 · les numéros de porte sont propres au bâtiment et au niveau',()=>{
  const state={caseFiles:[file('unitAddress',door,8)]}
  assert.match(valid('unitAddress',{...door,building:'B'},state)['Adresse interne'],/B \/ RDC \/ 01$/)
  assert.match(valid('unitAddress',{...door,floor:'R+1'},state)['Adresse interne'],/R\+1/)
  reject(/porte/,'unitAddress',{...door,floor:'RDC'},state)
})
test('EX122 · décompte des logements de la même cour sans mélanger les sites',()=>{
  const state={caseFiles:[file('unitAddress',{...door,door:'02'},8),file('unitAddress',{...door,site:'Autre'},9,11)]}
  const result=valid('unitAddress',door,state)
  assert.equal(result.Accès,'Cour Est')
  assert.equal(result['Unités sur cette entrée'],'2')
})
test('EX123 · villa basse au rez-de-chaussée sans niveau explicite',()=>{
  const villa={...door,use:'Villa basse'}
  assert.match(valid('unitAddress',villa)['Adresse interne'],/RDC/)
  reject(/plain-pied/,'unitAddress',{...villa,floor:'2e'})
})
test('EX124 · les destinations commerciales demeurent distinctes des villas',()=>{
  for(const use of ['Magasin','Bureau','Villa basse']){
    const result=valid('unitAddress',{...door,use,bedrooms:use==='Villa basse'?1:0})
    assert.equal(result.Destination,use)
    if(use==='Villa basse')assert.doesNotMatch(JSON.stringify(result),/Magasin|Bureau/)
  }
})
test('EX125 · un garage inclus ne peut être remis en location séparée',()=>{
  const garage={reference:'G1',kind:'Garage',mode:'Inclus'}
  const result=valid('unitAnnex',garage)
  assert.equal(result.Disponibilité,'Incluse dans le logement')
  assert.equal(result['Loyer indépendant'],'Aucun')
  reject(/affectée/,'unitAnnex',{...garage,mode:'Location séparée',separateLease:9},{caseFiles:[file('unitAnnex',garage)]})
})
test('EX126 · le parking utilise les dates et le loyer du second bail',()=>{
  const parking={...lease,id:51,propertyId:8,dueDay:18,rent:25000,start:'2026-03-15'}
  const data={reference:'P1',kind:'Parking',mode:'Location séparée',separateLease:51}
  const result=valid('unitAnnex',data,{leases:[lease,parking]})
  assert.match(result['Échéancier indépendant'],/2026-03-15.*le 18/)
  assert.equal(fcfa(result['Loyer indépendant']),25000)
  reject(/indépendant/,'unitAnnex',{...data,separateLease:50},{leases:[lease]})
})
test('EX127 · quatre WC séparés ne changent ni les chambres ni les pièces principales',()=>{
  const result=valid('unitAddress',{...door,toilets:4})
  assert.equal(result.Chambres,'2')
  assert.equal(result['WC séparés'],'4')
  assert.equal(propertyLayout.normalize({type:'Maison',bedrooms:2,toilets:4}).rooms,3)
})
test('EX128 · rapport de surface avec la valeur correspondant à la base choisie',()=>{
  assert.equal(valid('unitAddress',door)['Surface retenue'],'Bâtie · 85 m²')
  assert.equal(valid('unitAddress',{...door,basis:'Utile ou habitable'})['Surface retenue'],'Utile ou habitable · 64 m²')
  reject(/surfaces/,'unitAddress',{...door,living:86})
})
test('EX129 · inventaire exigé pour le ventilateur et unique entre logements',()=>{
  const item={item:'Ventilateur',checked:'2026-01-01',inventory:'V-3'}
  assert.equal(valid('unitEquipment',item).Inventaire,'V-3')
  reject(/inventaire/,'unitEquipment',{...item,inventory:''})
  reject(/attribué/,'unitEquipment',{...item,inventory:'v-3'},{caseFiles:[file('unitEquipment',item,9)]})
})
test('EX130 · compteur CIE partagé par deux logements sans confondre SODECI',()=>{
  const state={caseFiles:[file('unitSupply',supply,8),file('unitSupply',{...supply,network:'SODECI'},9,11)]}
  assert.equal(valid('unitSupply',supply,state)['Biens référencés sur ce compteur'],'2')
})
test('EX131 · remplacement SODECI avec reprise exacte de l’index antérieur',()=>{
  const old={...supply,network:'SODECI'}
  const current={...old,oldMeter:old.meter,meter:'NEUF',effective:'2026-04-01'}
  const state={caseFiles:[file('unitSupply',old)]}
  reject(/index/,'unitSupply',current,state)
  assert.equal(valid('unitSupply',{...current,lastIndex:875.5},state)['Ancien index'],'875,5')
})
test('EX132 · forage autonome accepté sans numéro du réseau public',()=>{
  const data={network:'Forage',effective:'2026-01-01'}
  assert.equal(valid('unitSupply',data).Raccordement,'Alimentation autonome')
  reject(/compteur principal/,'unitSupply',{...data,network:'CIE'})
})
test('EX133 · date de vidange calculée depuis l’intervention, année bissextile comprise',()=>{
  const input={...visits,last:'2024-02-28',interval:2}
  assert.equal(valid('unitSiteVisit',input)['Prochaine vidange'],'2024-03-01')
  reject(/intervalle/,'unitSiteVisit',{...input,interval:0})
})
test('EX134 · accès impraticable daté sans accepter un constat futur',()=>{
  assert.equal(valid('unitSiteVisit',{...visits,access:'Impraticable'})['Accès constaté'],'Impraticable · 2026-06-01')
  reject(/aujourd’hui/,'unitSiteVisit',{...visits,observed:'2027-01-01'})
})
test('EX135 · le signalement d’exposition aux eaux conserve une réserve explicite',()=>{
  assert.match(valid('unitSiteVisit',visits)['Exposition aux eaux'],/^Signalée.*sans valeur d’expertise/)
})
test('EX136 · indisponibilité en cours de travaux jusqu’au dernier jour inclus',()=>{
  const files=[file('chargeClosure',closure)]
  const input={...lease,start:'2026-01-20'}
  assert.equal(logisLeaseConflicts(input,files).length,1)
  assert.deepEqual(logisLeaseConflicts({...input,start:'2026-01-21'},files),[])
})
test('EX137 · distinction entre préavis, vacance théorique et disponibilité après chantier',()=>{
  const m=valid('leaseNotice',{received:'2026-01-01',departure:'2026-01-10'},{caseFiles:[file('chargeClosure',closure)]})
  assert.equal(m['Vacance prévisionnelle'],'2026-01-11')
  assert.equal(m['Première date hors travaux'],'2026-01-21')
  assert.equal(m['Remise des clés'],'En attente')
})
test('EX139 · la division rend visible la surface commune restant à ventiler',()=>{
  const split={first:40,second:42.5}
  reject(/2,5 m² restent/,'unitSplit',split)
  assert.equal(valid('unitSplit',{...split,common:2.5}).Écart,'0 m²')
  reject(/dépassent/,'unitSplit',{...split,common:3})
})
test('EX140 · les jours fermés sont isolés des jours loués et des jours vacants',()=>{
  const m=valid('unitVacancy',{start:'2026-01-01',end:'2026-01-31'},{leases:[{...lease,end:'2026-01-15'}],caseFiles:[file('chargeClosure',closure)]})
  assert.equal(m['Fermeture pour travaux'],'10 j')
  assert.equal(m['Occupation hors travaux'],'10 j')
  assert.equal(m['Vacance hors travaux'],'11 j')
})

const entry={profile:'Habitation plafonnée',version:'2025-V1',advance:0,deposit:0}
const term={period:'2026-01-01',occupied:30,basis:'30 jours',charges:0,prepaid:0,waived:'Non'}
const revision={eligible:'2026-09-01',effective:'2026-10-01',rent:150000,agreement:'L-2'}
const inspection={tenantNote:'Peinture écaillée',ownerNote:'Fenêtre à vérifier',initial:520,final:530,meter:'CIE-A'}
const depositState={deposits:[{leaseId:50,amount:240000}]}
const plan={kind:'Dommage imputé',cost:30000,proof:'Facture et photos',first:140000,second:70000}
test('EX361 · le plafond résidentiel ne limite pas le dépôt du commerce',()=>{
  const commerce={properties:[{...unit,type:'Commerce'}]}
  const data={...entry,profile:'Professionnel',deposit:480000}
  assert.match(valid('leaseEntryPolicy',data,commerce)['Plafond par poste'],/professionnel/)
  reject(/destination/,'leaseEntryPolicy',data,{properties:[{...unit,type:'Villa triplex'}]})
})
test('EX362 · le règlement historique du bail résiste au changement de version',()=>{
  const prior={caseFiles:[{...file('leaseEntryPolicy',entry,50),stage:'archived',approvedBy:'Direction'}]}
  reject(/version/,'leaseEntryPolicy',{...entry,version:'2026-V2'},prior)
  assert.equal(valid('leaseEntryPolicy',entry,prior)['Version applicable'],'2025-V1')
})
test('EX363 · avance à deux loyers autorisée et trois loyers refusés',()=>{
  const ceiling=2*lease.rent
  assert.equal(fcfa(valid('leaseEntryPolicy',{...entry,advance:ceiling})['Plafond par poste']),ceiling)
  reject(/avance/,'leaseEntryPolicy',{...entry,advance:lease.rent*3})
})
test('EX364 · le dépôt et l’avance disposent chacun de leur propre plafond',()=>{
  const data={...entry,advance:240000,deposit:240000}
  assert.equal(fcfa(valid('leaseEntryPolicy',data)['Avance et dépôt']),480000)
  reject(/dépôt/,'leaseEntryPolicy',{...data,advance:0,deposit:240001})
})
test('EX365 · traçabilité du destinataire, de la base et du justificatif de chaque frais',()=>{
  const fee={item:'Ouverture',recipient:'Cabinet',basis:'Forfait',receipt:'F1',amount:5000}
  const m=valid('leaseEntryCost',fee)
  assert.equal(m.Bénéficiaire,'Cabinet')
  assert.equal(m['Base retenue'],'Forfait')
  assert.equal(m.Justificatif,'F1')
  for(const key of ['recipient','basis','receipt'])reject(/requis/,'leaseEntryCost',{...fee,[key]:''})
})
test('EX366 · une avance consommée au premier mois ne se réimpute pas au suivant',()=>{
  const january={...term,prepaid:120000}
  assert.equal(fcfa(valid('leaseTermCheck',january)['Solde à appeler']),0)
  const state={caseFiles:[file('leaseTermCheck',january,50)]}
  reject(/Avance/,'leaseTermCheck',{...january,period:'2026-02-01',prepaid:1},state)
})
test('EX367 · la franchise écarte le loyer et laisse seulement les charges résiduelles',()=>{
  const result=valid('leaseTermCheck',{...term,waived:'Oui',charges:14500},{payments:[{leaseId:50,month:'2026-01',amount:5000}]})
  assert.equal(fcfa(result['Loyer proratisé']),0)
  assert.equal(fcfa(result['Solde à appeler']),9500)
})
test('EX368 · prise d’effet en cours de mois avec quinze jours sur trente',()=>{
  const partial={record:{...lease,start:'2026-01-17'}}
  assert.equal(fcfa(valid('leaseTermCheck',{...term,occupied:15},{},partial)['Loyer proratisé']),60000)
  reject(/jours/,'leaseTermCheck',{...term,occupied:16},{},partial)
})
test('EX369 · l’échéance du huit donne une référence unique par mois et par bail',()=>{
  const m=valid('leaseTermCheck',term)
  assert.equal(m.Terme,'BAIL-50-2026-01')
  assert.equal(m.Échéance,'2026-01-08')
  const state={caseFiles:[file('leaseTermCheck',term,50)]}
  reject(/déjà/,'leaseTermCheck',term,state)
  assert.equal(valid('leaseTermCheck',{...term,period:'2026-02-01'},state).Échéance,'2026-02-08')
})
test('EX370 · la signature seule ne vaut pas reçu d’enregistrement',()=>{
  const contract={signed:'2026-03-01'}
  assert.equal(valid('leaseRegistration',contract).Enregistrement,'En attente')
  reject(/reçu/,'leaseRegistration',{...contract,registered:'2026-03-02'})
  assert.equal(valid('leaseRegistration',{...contract,registered:'2026-03-02',receipt:'ADMIN-2'}).Enregistrement,'2026-03-02 · ADMIN-2')
})
test('EX371 · révision admise au premier jour autorisé mais pas la veille',()=>{
  reject(/prématurée/,'leaseRevision',{...revision,effective:'2026-08-31'})
  assert.equal(valid('leaseRevision',{...revision,effective:revision.eligible})['Date d’effet'],revision.eligible)
})
test('EX372 · le terme précédent conserve le loyer initial malgré le nouvel avenant',()=>{
  const state={caseFiles:[file('leaseRevision',revision,50)]}
  const rentAt=period=>fcfa(valid('leaseTermCheck',{...term,period},state)['Loyer proratisé'])
  assert.equal(rentAt('2026-09-01'),120000)
  assert.equal(rentAt('2026-10-01'),150000)
  assert.equal(lease.rent,120000)
})
test('EX374 · suspension de la sous-location tant que l’autorisation écrite manque',()=>{
  const data={subtenant:'Candidat',status:'En attente'}
  assert.equal(valid('leaseSublet',data,{},{stage:'review'}).Autorisation,'En attente')
  reject(/sans autorisation/,'leaseSublet',data)
  reject(/écrite/,'leaseSublet',{...data,status:'Accordée'})
  assert.equal(valid('leaseSublet',{...data,status:'Accordée',reference:'ACC-4'}).Justificatif,'ACC-4')
})
test('EX375 · les deux réserves contradictoires restent attribuées aux bonnes parties',()=>{
  const result=valid('leaseCondition',inspection)
  assert.equal(result.Locataire,inspection.tenantNote)
  assert.equal(result.Bailleur,inspection.ownerNote)
  reject(/requis/,'leaseCondition',{...inspection,ownerNote:''})
})
test('EX376 · un compteur remplacé ne produit aucune consommation négative',()=>{
  assert.equal(valid('leaseCondition',inspection).Consommation,'10')
  reject(/recul/,'leaseCondition',{...inspection,final:5})
  assert.equal(valid('leaseCondition',{...inspection,final:5,reason:'Remplacement'}).Consommation,'À reconstituer')
})
test('EX377 · le congé distingue réception, départ annoncé et remise effective',()=>{
  const notice={received:'2026-06-10',departure:'2026-07-31',actual:'2026-08-03'}
  const result=valid('leaseNotice',notice)
  assert.equal(result['Congé reçu le'],notice.received)
  assert.equal(result['Remise des clés'],notice.actual)
  assert.equal(result['Vacance prévisionnelle'],'2026-08-01')
  reject(/dates/,'leaseNotice',{...notice,departure:'2026-06-09'})
})
test('EX378 · l’usure admise ne diminue pas la somme restituable',()=>{
  const worn=valid('leaseRefundPlan',{...plan,kind:'Usure admise',proof:null},depositState)
  assert.equal(fcfa(worn['Retenue envisagée']),0)
  assert.equal(fcfa(worn.Restituable),240000)
  assert.equal(fcfa(valid('leaseRefundPlan',plan,depositState).Restituable),210000)
})
test('EX379 · la retenue pour dommage reste bloquée jusqu’à justification',()=>{
  reject(/justificatif/,'leaseRefundPlan',{...plan,proof:'   '},depositState)
  assert.equal(fcfa(valid('leaseRefundPlan',plan,depositState)['Retenue envisagée']),30000)
})
test('EX380 · deux fractions respectent le plafond réel du solde de sortie',()=>{
  const state={...depositState,settlements:[{leaseId:50,refund:200000}]}
  reject(/dépassent/,'leaseRefundPlan',plan,state)
  assert.equal(fcfa(valid('leaseRefundPlan',{...plan,second:60000},state)['Solde après fractions']),0)
})

const reading={meter:'CIE-7',start:'2026-04-01',end:'2026-04-30',main:1000,privateTotal:850,threshold:15}
const bill={start:reading.start,end:reading.end,occupied:12,bill:30000,provisions:0}
const ticket={reference:'T1',reported:'2026-04-30',priority:'Ordinaire'}
const work={budget:50000,bill:45000,advance:15000,disputed:0,service:'Accepté',responsibility:'Validée'}
const incident={reference:'D-4',event:'2026-03-04',loss:140000,payment:110000}
test('EX381 · chevauchement d’un relevé refusé sur le même compteur seulement',()=>{
  const state={caseFiles:[file('chargeReading',reading)]}
  reject(/recoupe/,'chargeReading',{...reading,start:'2026-04-30',end:'2026-05-10'},state)
  assert.equal(valid('chargeReading',{...reading,meter:'CIE-8'},state)['Part commune'],'15 %')
})
test('EX382 · bilan de mille unités dont huit cent cinquante privatives',()=>{
  assert.equal(valid('chargeReading',reading)['Consommation commune'],'150')
  reject(/volumes/,'chargeReading',{...reading,privateTotal:1001})
})
test('EX383 · demande d’inspection en cas de dépassement strict du seuil de fuite',()=>{
  assert.equal(valid('chargeReading',reading).Inspection,'Seuil non dépassé')
  assert.match(valid('chargeReading',{...reading,privateTotal:849}).Inspection,/À programmer.*fuite possible/)
  assert.doesNotMatch(valid('chargeReading',{...reading,main:0,privateTotal:0}).Inspection,/fuite/)
})
test('EX384 · prorata sur douze jours occupés sur trente avec contrôle du bail',()=>{
  const state={leases:[{...lease,start:'2026-04-19'}]}
  assert.equal(fcfa(valid('chargeOccupancy',bill,state)['Quote-part occupée']),12000)
  reject(/jours/,'chargeOccupancy',{...bill,occupied:13},state)
})
test('EX385 · la vacance absorbe le reliquat exact sans le reporter sur un voisin',()=>{
  const result=valid('chargeOccupancy',{...bill,bill:30001})
  assert.equal(fcfa(result['Part vacante non transférée']),18001)
  assert.equal(fcfa(result['Complément à appeler']),12000)
  assert.equal(fcfa(valid('chargeOccupancy',{...bill,occupied:0})['Part vacante non transférée']),30000)
})
test('EX386 · une provision excédentaire devient crédit et annule le complément',()=>{
  const result=valid('chargeOccupancy',{...bill,provisions:14500})
  assert.equal(fcfa(result['Crédit à reporter']),2500)
  assert.equal(fcfa(result['Complément à appeler']),0)
})
test('EX387 · les biens desservis se partagent aussi le dernier franc de gardiennage',()=>{
  const properties=[unit,{id:8},{id:9}]
  const invoice={invoice:'G1',amount:10001,served:'8,7'}
  const state={properties}
  const shares=properties.slice(0,2).map(record=>fcfa(valid('chargeGuard',invoice,state,{record})['Quote-part à parts égales']))
  assert.deepEqual(shares,[5001,5000])
  reject(/absent/,'chargeGuard',invoice,state,{record:properties[2]})
})
test('EX388 · le signalement reprend le bâtiment et la porte du bail déclaré',()=>{
  const state={leases:[lease,{...lease,id:51,propertyId:8}],caseFiles:[file('unitAddress',door),file('unitAddress',{...door,door:'02'},8,11)]}
  assert.equal(valid('chargeTicket',{...ticket,leaseId:50},state).Porte,'Résidence / A / RDC / 01')
  reject(/bail/,'chargeTicket',{...ticket,leaseId:51},state)
})
test('EX389 · le délai de dépannage dépend de la priorité même à cheval sur deux mois',()=>{
  for(const [priority,target] of [['Critique','2026-04-30'],['Urgente','2026-05-01'],['Ordinaire','2026-05-07']]){
    assert.equal(valid('chargeTicket',{...ticket,priority})['Date cible indicative'],target)
  }
})
test('EX390 · un créneau accepté remplace l’accès à convenir',()=>{
  assert.equal(valid('chargeTicket',ticket).Accès,'À convenir')
  const slot='02/05/2026 de 8 h à 10 h'
  assert.equal(valid('chargeTicket',{...ticket,slot}).Accès,slot)
})
test('EX391 · dépassement du budget en attente de l’accord du propriétaire',()=>{
  const over={...work,budget:44999}
  assert.equal(valid('chargeContractor',over,{},{stage:'review'})['Reste fournisseur'],'Bloqué')
  reject(/accord/,'chargeContractor',over)
  assert.equal(fcfa(valid('chargeContractor',{...over,approval:'VISA-1'})['Reste fournisseur']),30000)
})
test('EX392 · l’avance fournisseur est déduite une seule fois du solde',()=>{
  assert.equal(fcfa(valid('chargeContractor',work)['Reste fournisseur']),30000)
  assert.equal(fcfa(valid('chargeContractor',{...work,advance:45000})['Reste fournisseur']),0)
  reject(/avances/,'chargeContractor',{...work,advance:45001})
})
test('EX393 · un service refusé demeure bloqué même si le budget est respecté',()=>{
  const refused={...work,service:'Refusé'}
  reject(/non accepté/,'chargeContractor',refused)
  const result=valid('chargeContractor',refused,{},{stage:'review'})
  assert.equal(result['Reste fournisseur'],'Bloqué')
  assert.equal(fcfa(result['Refacturable au locataire']),0)
})
test('EX394 · une contestation demeure séparée de la part locative validée',()=>{
  const data={...work,disputed:5000}
  const dispute=valid('chargeContractor',data)
  assert.equal(fcfa(dispute.Contesté),5000)
  assert.equal(fcfa(dispute['Refacturable au locataire']),40000)
  assert.equal(fcfa(valid('chargeContractor',{...data,responsibility:'En attente'})['Refacturable au locataire']),0)
})
test('EX395 · la reprise sous garantie doit viser le ticket antérieur du même bien',()=>{
  const reopened={...ticket,reference:'T2',prior:'T1',reported:'2026-05-01'}
  assert.equal(valid('chargeTicket',reopened,{caseFiles:[file('chargeTicket',ticket)]}).Garantie,'T1')
  reject(/origine/,'chargeTicket',reopened,{caseFiles:[file('chargeTicket',ticket,8)]})
})
test('EX396 · un incident partagé conserve sa date et ne compte chaque bien qu’une fois',()=>{
  const state={caseFiles:[file('chargeClaim',incident,8)]}
  assert.equal(valid('chargeClaim',incident,state)['Biens concernés'],'2')
  reject(/incohérente/,'chargeClaim',{...incident,event:'2026-03-06'},state)
  reject(/déjà/,'chargeClaim',incident,state,{record:{id:8}})
})
test('EX397 · le passage de l’expert laisse son rapport en attente jusqu’à réception',()=>{
  const inspected={...incident,expert:'2026-03-05'}
  assert.equal(valid('chargeClaim',incident).Expertise,'À programmer')
  assert.equal(valid('chargeClaim',inspected).Expertise,'Rapport attendu')
  assert.equal(valid('chargeClaim',{...inspected,report:'R-1'}).Expertise,'Rapport reçu')
  reject(/dates/,'chargeClaim',{...incident,report:'R-1'})
})
test('EX398 · le solde non indemnisé reste distinct du paiement de l’assureur',()=>{
  assert.equal(fcfa(valid('chargeClaim',incident)['Reste non couvert']),30000)
  assert.equal(fcfa(valid('chargeClaim',{...incident,payment:140000})['Reste non couvert']),0)
  reject(/supérieure/,'chargeClaim',{...incident,payment:140001})
})
test('EX399 · deux fermetures en partie superposées forment une seule période',()=>{
  const state={caseFiles:[file('chargeClosure',closure),file('chargeClosure',{...closure,start:'2026-01-12',end:'2026-01-14'},7,11)]}
  const extension={...closure,start:'2026-01-18',end:'2026-01-23'}
  const result=valid('chargeClosure',extension,state,{today:'2026-01-23'})
  assert.equal(result['Jours fermés cumulés'],'13')
  assert.equal(result['Situation du jour'],'Indisponible')
})
