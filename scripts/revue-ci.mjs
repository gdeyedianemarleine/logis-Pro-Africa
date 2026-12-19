// À lancer depuis la racine. Les scénarios référencés ne sont pas exécutés ici.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {criteria} from './check-criteria.mjs'

const matrix=readFileSync('docs/tracabilite-exigences.md','utf8')
const modules=[...matrix.matchAll(/^## (.+?) · EX(\d{3}) à EX(\d{3})$/gm)]
assert.equal(modules.length,25,'Nombre de modules inattendu')
const portal={
  agency:['Direction de l’agence','Procédure interne et périmètre des habilitations',''],
  privacy:['ARTCI · protection des données','Loi n° 2013-450 et formalités à déterminer','https://www.artci.ci/'],
  construction:['Ministère chargé de la Construction et du Logement','Code de la construction et de l’habitat et textes professionnels à examiner','https://construction.gouv.ci/'],
  urban:['Ministère chargé de l’urbanisme et du foncier urbain','Code de l’urbanisme et du domaine foncier urbain et textes d’application à retrouver','https://www.construction.gouv.ci/'],
  parcel:['SIGFU · renseignement foncier','Rechercher la parcelle et confronter le résultat aux pièces du dossier','https://sigfu.gouv.ci/parcelles'],
  adu:['Portail du Gouvernement ivoirien','Communication sur l’ADU et textes applicables à la date du lotissement à vérifier','https://www.gouv.ci/actualite/attestation-de-droit-dusage-coutumier-le-document-est-delivre-sur-les-lotissements-nouveaux-approuves-depuis-2023-ministere-2393'],
  rural:['AFOR et ministère chargé de l’Agriculture','Loi n° 98-750 dans sa version applicable et procédure du certificat foncier à vérifier','https://www.afor.ci/public/index.php/procedures/certificat-foncier'],
  legal:['Conseil de l’agence et interlocuteur compétent à confirmer','Actes, habilitations et procédure applicables à qualifier avec le conseil','https://www.justice.gouv.ci/'],
  tax:['Direction générale des impôts','Régime fiscal, barème daté, formalités ou facture à confirmer selon l’opération','https://www.dgi.gouv.ci/'],
  books:['OHADA et expert-comptable','AUDCIF et SYSCOHADA applicables à l’entité à confirmer','https://www.ohada.org/actes-uniformes/'],
  professional:['OHADA et conseil de l’agence','AUDCG à examiner pour les locaux à usage professionnel','https://www.ohada.org/'],
  money:['Prestataire concerné et BCEAO','Identifier le cadre des services de paiement applicable au prestataire','https://www.bceao.int/']
}

// Dernier code inclus, thème, piste principale et éventuel complément,
// référent interne proposé, vérification concrète, preuve à obtenir.
const review=[
  [5,'Activités et agrément','construction','Direction','Distinguer les habilitations de chaque entité et vérifier leur validité.','Agrément, assurance et justificatifs propres à l’établissement'],
  [9,'Délégation et seuils','agency','Direction','Tester un compte autorisé puis un compte hors périmètre.','Matrice de pouvoirs et journal des décisions'],
  [11,'Confidentialité des sorties','privacy','Responsable des données','Contrôler le masque et les refus sur écran, impression et export.','Sortie expurgée et journal de refus'],
  [15,'Continuité et suppléance','agency books','Direction','Rejouer un changement de responsable sans perdre les attributions passées.','Décision de délégation, relevé avant et après'],
  [20,'Paramétrage et audit','agency','Administration','Rejouer la règle avec deux profils et relever la portée réelle du changement.','Version des paramètres et extrait de journal expurgé'],
  [31,'Identification et minimisation','privacy','Responsable des données','Limiter les champs visibles selon le rôle et la finalité.','Fiche fictive et tableau des accès par rôle'],
  [35,'Doublons et rapprochement d’identités','privacy','Gestionnaire clients','Comparer deux personnes homonymes et vérifier les liens après dissociation.','Historique masqué des liens, pièces et reçus'],
  [40,'Relations et contacts','privacy','Gestionnaire clients','Contrôler la finalité des informations et le choix du destinataire.','Notice applicable, trace de choix et copie expurgée'],
  [49,'Titularité et ayants droit','legal','Juriste','Confronter les qualités déclarées aux actes et aux dates du dossier.','Références de titres et de pièces de représentation'],
  [53,'Pouvoirs de représentation','legal','Juriste','Remonter la chaîne de pouvoirs et repérer une révocation ou un cycle.','Chaîne datée des délégations et avis du conseil'],
  [60,'Répartition entre titulaires','books legal','Comptabilité','Comparer titularité, bénéficiaire effectif du versement et dates d’effet.','État de répartition, contrôle du bénéficiaire et pièces masquées'],
  [66,'Étendue du mandat','construction legal','Direction','Comparer bien, période et action demandée aux pouvoirs signés.','Extrait du mandat et refus hors pouvoir'],
  [73,'Honoraires et partage','books tax','Comptabilité','Recalculer la base, la commission et les éventuelles retenues selon le contrat.','Convention tarifaire datée, calcul indépendant et facture'],
  [80,'Vie du mandat','construction','Gestionnaire','Vérifier les dates, avenants, effets de la suspension et obligations restantes.','Mandat, versions, inventaire et preuve de remise'],
  [85,'Critères des acquéreurs','privacy','Commercial','Limiter la recherche aux critères utiles et autorisés.','Fiche fictive et résultat de recherche masqué'],
  [90,'Financement','agency privacy','Commercial','Distinguer budget, simulation et financement documenté.','Calcul indépendant et référence de justificatif expurgée'],
  [100,'Suivi de la demande','privacy','Commercial','Vérifier la diffusion des informations et l’historique des échanges.','Trace du choix client et aperçu sans envoi'],
  [107,'Candidature locative','privacy','Location','Comparer les vues gestionnaire et bailleur sur le même dossier.','Deux vues expurgées et preuve de refus'],
  [111,'Garanties de location','legal privacy','Juriste','Contrôler dates, plafonds et absence de double compte de la dette.','Engagements signés référencés et calcul masqué'],
  [120,'Sélection et entrée','construction privacy','Location','Suivre la décision de candidature et la clôture des dossiers concurrents.','Historique de candidature et règle de conservation'],
  [131,'Patrimoine bâti','construction','Gestionnaire','Comparer les locaux, annexes et équipements à l’inventaire.','Plan expurgé et état descriptif'],
  [140,'Disponibilité des unités','agency construction','Gestionnaire','Vérifier les dépendances et baux avant une modification du parc.','Inventaire avant et après, historique des baux'],
  [148,'Origine du terrain','urban rural','Foncier','Qualifier le régime avant de choisir la procédure. Confronter les références.','Document d’origine, chaîne de titres et avis sur le régime'],
  [160,'Limites et emprises','urban rural','Géomètre','Rapprocher les surfaces et charges déclarées du plan applicable.','Plan daté et écarts de superficie expliqués'],
  [163,'Approbation du lotissement','urban','Foncier','Identifier le périmètre, la date et la version de l’approbation.','Décision publiée ou copie contrôlée et plan associé'],
  [165,'Recherche parcellaire','parcel urban','Foncier','Comparer lot, îlot et localité avec un résultat de consultation daté.','Requête et réponse SIGFU expurgées, réserves documentées'],
  [169,'ADU et transition','adu urban','Foncier','Vérifier le champ temporel et distinguer ADU, demande et acte.','ADU, date d’approbation et texte transitoire applicable'],
  [180,'ACD, charges et mutation','urban legal','Juriste et notaire','Confronter acte, titulaire, formalités et éventuelles mainlevées.','Références de l’acte, de l’état foncier et des suites'],
  [188,'Droits coutumiers','rural','Foncier','Documenter les demandes concurrentes, le territoire et les qualités.','Liste datée des revendications et références de preuve'],
  [195,'Enquête rurale','rural','Foncier','Comparer la procédure déclarée aux événements et signatures réels.','Procès-verbal, dates de publicité et registre des oppositions'],
  [200,'Certificat rural et suites','rural legal','Juriste et foncier','Distinguer certificat, immatriculation, oppositions et accord d’usage.','Bordereau rural et références distinctes des décisions'],
  [209,'Relevés et mesures','urban rural','Géomètre','Vérifier système de coordonnées, unité et écart à une mesure de référence.','Fichier source, métadonnées et calcul indépendant'],
  [219,'Bornage et visa professionnel','urban rural','Géomètre','Revoir les anomalies et distinguer capture indicative et relevé professionnel.','Plan annoté et référence du visa réel'],
  [220,'Diffusion du plan','privacy','Responsable des données','Rechercher les données nominatives visibles ou embarquées dans le fichier.','Copie expurgée inspectée avant partage'],
  [224,'Convention de lotissement','urban legal','Aménageur','Confronter contributions et emprises aux conventions et décisions.','Convention signée et plan de masse de référence'],
  [232,'Bilan du projet','urban books','Aménageur et comptabilité','Réconcilier surfaces, coûts, réserves et affectations sans double compte.','État des surfaces et budget rapproché des pièces'],
  [240,'Dépôt et décision sur plan','urban','Foncier','Contrôler la version déposée, les réserves et la décision reçue.','Récépissé, plan versionné et décision de référence'],
  [250,'Stock et affectations','urban','Foncier','Repérer les doublons et exclure les emprises hors commerce.','Inventaire par lot et plan de référence'],
  [260,'Historique des lots','urban parcel','Foncier','Comparer la filiation et les affectations avant toute mise en vente.','Table des anciennes références et extrait du plan'],
  [273,'Viabilisation','urban','Responsable technique','Vérifier les travaux, les engagements et les contrôles des intervenants.','Convention, rapports de chantier et pièces du prestataire'],
  [280,'Réception des travaux','books urban','Responsable technique','Rapprocher les montants des travaux constatés et des réserves.','Procès-verbal de réception et décompte contradictoire'],
  [300,'Prospection et visites','privacy','Commercial','Vérifier les destinataires, retraits, canaux autorisés et traces de visite.','Annonce expurgée, bon de visite ou historique des choix'],
  [311,'Options et disponibilité','agency legal','Commercial','Rejouer deux demandes sur le même lot et contrôler les dates contractuelles.','Chronologie de l’option et refus de la demande incompatible'],
  [320,'Réservation et fonds','legal books','Commercial et caisse','Distinguer engagement, acompte, annulation et décision de remboursement.','Convention de réservation et rapprochement des fonds'],
  [331,'Vente et représentation','legal urban','Juriste et notaire','Comparer le dossier à transmettre aux engagements et pouvoirs documentés.','Bordereau notarial, pouvoirs et conditions à lever'],
  [340,'Acte et clôture de vente','legal tax','Notaire et comptabilité','Distinguer signatures, flux, justificatifs fiscaux et mutation effective.','Références de l’acte et des formalités, rapprochement des fonds'],
  [360,'Vente à tempérament','books legal','Comptabilité','Recalculer les échéances et suivre les révisions et règlements jusqu’au solde.','Échéancier signé, avenants et état des imputations'],
  [361,'Usage du local','construction professional','Juriste','Qualifier l’usage effectif avant de retenir un régime contractuel.','Note sur le régime et modèle de contrat relu'],
  [365,'Entrée dans les lieux','construction books','Location','Comparer les montants prévus, encaissés et justifiés du dépôt et de l’avance.','Contrat, reçu distinct et rapprochement de caisse'],
  [369,'Appels de loyer','construction','Location','Vérifier les dates, bases et proratas convenus sur un calendrier indépendant.','Convention et échéancier recalculé'],
  [370,'Enregistrement du bail','tax construction','Juriste','Distinguer date de signature, dépôt et référence du reçu administratif.','Référence de dépôt et justificatif DGI à contrôler'],
  [375,'Évolutions du bail','construction legal','Location','Comparer avenants, pouvoirs et dates d’effet aux anciennes attributions.','Bail versionné, acte et ventilation des reçus'],
  [380,'Sortie locative','construction books','Location','Rapprocher état des lieux et décompte des sommes à restituer.','État contradictoire, pièces de retenue et preuve de restitution'],
  [386,'Charges récupérables','books construction','Comptabilité','Contrôler les périodes, les clés et les sommes imputées au locataire.','Relevés et décompte justificatif'],
  [400,'Travaux et sinistres','construction books','Responsable technique','Vérifier qui autorise, supporte et justifie l’intervention.','Ordre, accord, facture et constat du service fait'],
  [402,'Guichets','books','Caisse','Recompter les coupures et comparer le solde théorique par guichet.','Feuille de caisse et état de clôture'],
  [405,'Archives opérateur','money books','Caisse','Importer un relevé synthétique puis répéter le chargement sans créer de flux.','Extrait fictif daté et journal de dédoublonnage'],
  [411,'Provenance et écarts opérateur','money books','Caisse','Rejouer sur archives un retour invalide, tardif ou répété. Séparer brut et net.','Compte masqué, contrôle de provenance et solde avant et après'],
  [414,'Rapprochements bancaires','books','Comptabilité','Distinguer remise, rapprochement, rejet et imputation.','Extrait bancaire expurgé et référence du contrôle'],
  [416,'Reçus et duplicatas','books tax','Caisse','Comparer le paiement, la pièce initiale et sa réimpression.','Numéro de reçu fictif et journal avant et après'],
  [420,'Clôture et correction','books','Comptabilité','Conserver l’opération d’origine et reconstituer le montant après correction.','Journal daté, pièce initiale et justificatif de correction'],
  [424,'Comptes mandants et plan comptable','books','Expert-comptable','Vérifier la séparation des tiers, le plan et l’équilibre des lignes.','Balance, auxiliaires et table de correspondance visée'],
  [426,'Commissions','books','Comptabilité','Recalculer les honoraires sur la base contractuelle admissible.','Mandat, facture et relevé de paiement'],
  [427,'Fiscalité datée','tax','Expert-comptable','Vérifier la base, la période et le taux auprès de la DGI.','Texte fiscal applicable et rapprochement de facture'],
  [433,'Disponible du mandant','books','Comptabilité','Rapprocher encaissements, frais, réserves et paiements par bénéficiaire.','Décompte par mandant et par immeuble'],
  [440,'Versements et états','books','Expert-comptable','Rapprocher la ventilation et les mouvements du solde présenté.','État de gestion et journal de rapprochement'],
  [444,'Litige foncier','legal urban','Juriste et géomètre','Confronter la zone contestée aux lots et oppositions signalés.','Référence de l’incident, plan contrôlé et lots gelés'],
  [451,'Recouvrement','legal books','Recouvrement','Isoler le principal et vérifier les versements avant toute relance.','Balance âgée, preuve de remise et historique des démarches'],
  [460,'Procédure et preuves','legal privacy','Juriste','Vérifier les pouvoirs, décisions, recours et gels de pièces par dossier.','Historique du dossier et références de visas expurgées'],
  [467,'Acquisition et originaux','privacy','Responsable documentaire','Tester les droits et la validation humaine des documents fictifs.','Trace de recette recto verso et versions sans données réelles'],
  [474,'Partage et portails','privacy','Responsable des données','Comparer deux bénéficiaires et vérifier le refus après révocation.','Vues masquées et réponse de refus sans lien secret'],
  [480,'Droits et conservation','privacy','Responsable des données','Examiner la finalité et le suivi des demandes et incidents.','Registre expurgé, décisions de conservation et réponses'],
  [487,'Reprise et restauration','agency privacy','Informatique','Comparer les références, totaux et pièces après restauration isolée.','Inventaire et procès-verbal de restauration expurgé'],
  [492,'Fonctionnement déconnecté','agency privacy','Informatique','Couper le réseau, redémarrer et rapprocher les deux copies après reprise.','Trace expurgée de file, conflit et reprise sans doublon'],
  [499,'Pilotage et exports','agency books','Direction','Reconstituer les données sources, périmètres et exclusions du résultat.','Calcul indépendant et extrait de rapport expurgé'],
  [500,'Navigation et habilitations','agency','Direction','Rejouer les commandes internes par rôle et appareil.','Matrice de menus, actions et refus observés']
]

assert.equal(review.at(-1)[0],500)
review.forEach(([end],i)=>assert.ok(end>(review[i-1]?.[0]??0),'Tranches non croissantes'))
const headers=['ID','Priorité','Module','Exigence','Critère métier','Thème','Autorité ou interlocuteur à confirmer','Référence à rechercher','Portail à consulter','Statut des sources','Contrôle à rejouer en complément du critère','Preuves à obtenir','Référent proposé','Repères logiciels sans verdict','Limite','Avis agence','Texte ou procédure vérifiée','Article ou section','Date d’effet','Date de consultation','Référence de preuve expurgée','Écart et action','Responsable de décision','Date de décision']
const rows=criteria.slice().sort((a,b)=>a.id.localeCompare(b.id)).map(({id,title,priority,acceptance,refs},i)=>{
  const n=i+1
  assert.equal(id,'EX'+String(n).padStart(3,'0'))
  const [,module,start,end]=modules[Math.floor(i/20)]
  assert.ok(+start<=n&&n<=+end&&end-start===19,id)
  const [,theme,keys,owner,check,evidence]=review.find(([last])=>last>=n)
  const sources=keys.split(' ').map(key=>{assert.ok(Object.hasOwn(portal,key),key);return portal[key]})
  const combine=index=>sources.map(source=>source[index]).filter(Boolean).join(' | ')
  const status=keys==='agency'?'Procédure interne à documenter':'Non vérifié · accès réseau bloqué'
  const limit=n>=403&&n<=411?'Mobile Money désactivé. Archives et simulations internes uniquement, aucun flux réel.':
    n>=461&&n<=480?'Pièces fictives uniquement. Exclure images, QR, liens et secrets des preuves.':
    'Recette et avis métier requis. Aucune conclusion juridique.'
  const row=[id,priority,module,title,acceptance,theme,combine(0),combine(1),combine(2),status,check,evidence,owner,refs.map(r=>r.file+':'+r.line).join(' | '),limit,'À recueillir',...Array(8).fill('')]
  assert.equal(row.length,headers.length)
  return row
})
assert.equal(rows.length,500)
assert.equal(new Set(rows.map(row=>row[0])).size,500)
for(const [priority,count] of [['P1',340],['P2',160]])assert.equal(rows.filter(r=>r[1]===priority).length,count)
const quote=value=>'"'+String(value).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
const csv=[headers,...rows].map(row=>row.map(quote).join(';')).join('\n')+'\n'
const output=process.argv[2]||'docs/Revue-500-v311.csv'
writeFileSync(output,'\uFEFF'+csv,{encoding:'utf8',flag:'wx'})
console.log(output,rows.length,'exigences',review.length,'tranches de contrôle')
