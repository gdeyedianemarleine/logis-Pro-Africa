// Attentes numériques indépendantes pour les scénarios de fixtures-land.mjs.
import assert from 'node:assert/strict'

export async function verify(file,after,before){
  const n=Number(file.originEx.slice(2)),d=file.details
  const {title,summary,values:v,due}=file.application.result
  assert.ok(title&&summary)
  for(const k of ['lots','developments','payments'])assert.deepEqual(after[k],before[k],file.originEx+' · '+k)
  const expected={
    161:{'Délai jusqu’à consultation (j)':100},
    162:{'Îlots couverts':3,Périmètre:d.perimeter},
    163:{'Rang de l’îlot':2,Lot:'04/007'},
    164:{Consultation:d.queryDate+' · '+d.query,Résultat:'Correspondance'},
    165:{'Attribution automatique':'Aucune'},
    166:{Original:'Attestation villageoise de détention coutumière'},
    167:{Concordance:'Oui',Bénéficiaire:d.applicant},
    168:{'Numéro concordant':'Oui','Fiche interne':'04/007'},
    169:{Récépissé:d.deposit,'Acte présenté':d.reference+' · '+d.issued},
    170:{Dossier:file.id,'Traitement (j)':10},
    171:{Complément:'Accepté','Action suivante':'Classer la réponse'},
    172:{Titulaire:d.holder,Délivrance:d.issued},
    173:{'Différence (m²)':-1,'Écart absolu (%)':0.2,Avis:d.opinion},
    174:{Échéance:d.expected,'Retard (j)':0},
    175:{'Mainlevées documentées':1,Justificatif:d.proof},
    176:{Pièce:d.proof,Contrôle:'Mainlevée vérifiée'},
    177:{'Signatures attendues':2,Pouvoirs:d.proof},
    178:{Formalité:'Dépôt','Confirmation restante':'Oui'},
    180:{Copies:d.approval+' / '+d.adu,Réserves:'Authenticité des originaux à vérifier'},
    181:{Exemplaires:2,'Titulaire 2':'Awa'},
    182:{Date:d.membersDate,Effectif:2,'Membre 2':'Yao'},
    183:{Prétentions:2,Parcelle:'R-EX183'},
    184:{'Emprise (ha)':1,Limite:'Reconnue'},
    185:{'Figure parmi les titulaires':'Non',Exploitant:'Exploitant tiers'},
    186:{'Culture · MANIOC':1400,'Culture · CACAO':2000,'Reste disponible (m²)':6600},
    187:{'Durée inclusive (j)':121},
    188:{'Part à remettre (%)':12,'Solde récolte (%)':88,'Loyer (FCFA)':30000},
    189:{'Instruction avant visite (j)':11,Parcelle:'R-EX189'},
    190:{'Intervenant 2':'Koffi : Géomètre',Exemplaires:2},
    191:{Absents:1,'À relancer':'Jean : absent'},
    192:{Index:'R-EX192 / PV-EX192 / V1',Signature:'Oui'},
    193:{'Durée constatée (j)':20,'Décalage initial (j)':1},
    194:{État:'Résolue','Clôtures à documenter':1},
    195:{'Solde en litige':'Aucun déclaré',Personnes:2},
    196:{Classement:'Village témoin / Collectif / CF-EX196'},
    197:{'Membre 1':'Awa → titulaire nº 2','Membre 2':'Yao → titulaire nº 1'},
    198:{Étape:'En cours',Immatriculation:'À obtenir'},
    199:{Avis:d.opinion,Autorisation:'Aucune cession automatique'},
    200:{'Procès-verbal':'PV-EX200 V1','Annexe 1':'Déclaration A EX200'},
    208:{'Périmètre (m)':400,'Côté 4':'D–A · 100 m'},
    217:{Source:'Capture mobile',Visa:d.visa,'Précision (m)':3},
    221:{Apporteur:d.contributor+' · Apport du terrain',Aménageur:d.builder+' · Ouverture des voies'},
    222:{'Titre 1':'TF-01 · 3500 m² · 35 %','Titre 2':'TF-02 · 6500 m² · 65 %'},
    225:{'Géomètre (FCFA)':800000,'Financement restant (FCFA)':450000},
    229:{'Non affecté (m²)':0,'Emprises communes (m²)':4000,'Stock actif (m²)':500},
    230:{'Vendable (m²)':6000,'Rendement (%)':60},
    231:{'Nature (FCFA)':25000000,'Numéraire (FCFA)':500000,'Part en nature (%)':98.04},
    233:{Dépôt:d.reference,Index:'Lagune témoin EX233 / B / V2'},
    234:{Avis:d.opinion,'Réserves ouvertes':0},
    235:{Motif:d.reason,'Instruction (j)':18},
    236:{Révision:'V1 → V2','Lots concernés':2,'Lot 2':'04/008'},
    237:{Version:'V2',Dépôt:'Dépôt EX237','Décision antérieure de (j)':1},
    238:{'Au jour de l’application':'En vigueur',Tranche:'B'},
    239:{'Lots concernés':0,'Restriction locale':'Non'},
    240:{'Reprises attendues':2,'Réserve 2':'reprise de bordure'},
    241:{Codes:'04-2, 04-4, 04-6, 04-7','Numéros sautés':3,'Lots créés':0},
    247:{'Marge (m)':5,Façade:'Double'},
    249:{Bénéficiaire:'Bénéficiaire EX249','Active à l’application':'Oui'},
    250:{Bénéficiaire:'Bénéficiaire EX250',Lot:'04/007'},
    253:{'Sources (m²)':800,'Cible (m²)':800,'Origine 2':'04/008 · 37.5 %'},
    254:{Promesse:'Non','Enfants proposés':2,'Stock modifié':'Non'},
    256:{'Tarif retenu (FCFA/m²)':15000,'Proposition (FCFA)':7500000},
    257:{Début:d.rateFrom,Fin:d.rateTo,'Prix conservé (FCFA)':7500000},
    259:{Total:1,Disponible:1,Réservé:0,Vendu:0},
    261:{'Surface desservie (m²)':1000,Tronçon:d.section},
    262:{'Reste à mesurer':60,Unité:'m²'},
    263:{Validé:38,Unité:'m³','À contrôler':2},
    264:{Attachements:2,Mesuré:80,Validé:76,Unité:'m'},
    265:{Défaut:d.defect,Tronçon:d.section,'Réserves ouvertes':1},
    266:{Constat:'Réseau de rue','Service individuel constaté':'Non'},
    267:{Constat:'Poteaux posés','Service individuel constaté':'Non'},
    268:{'Accès disponibles':0,Chemin:'Voie B'},
    269:{Séquence:'Préparation → Terrassement','Prédécesseurs à vérifier':1},
    270:{'Météo (j)':3,'Autres (j)':2,'Part météo (%)':60},
    271:{'A (FCFA)':180000,'B (FCFA)':'Non chiffré',Classement:'Suspendu'},
    272:{Ordre:d.order,'Dépassement mesuré':10,'Dépassement validé':8},
    273:{'Reste payable (FCFA)':700000,'Réglé (FCFA)':250000},
    274:{'Retenue (FCFA)':50000,Clause:'Article 7'},
    275:{'Total commun (FCFA)':900000},
    276:{'Réserves ouvertes':1,'Ancienneté (j)':8},
    277:{'Délai de levée (j)':8,Levée:d.cleared,Justificatif:d.proof},
    278:{'Montant à libérer (FCFA)':50000,'Versement effectué':'Non'},
    279:{'Coût global (FCFA)':993000,'Total direct (FCFA)':93000}
  }
  assert.ok(expected[n],file.originEx)
  for(const [k,val] of Object.entries(expected[n]))assert.equal(v[k],val,file.originEx+' · '+k)
  if([196,200].includes(n))assert.doesNotMatch(JSON.stringify(v),/ACD|ADU|SIGFU/)
  if(n===183)assert.match([v['Déclaration 1'],v['Déclaration 2']].sort().join(' / '),/Awa .*Yao /)
  if(n===268)assert.doesNotMatch(JSON.stringify(v),/rond-point/)
  if(n===275||n===279){
    const amounts=k=>Object.entries(v).filter(([name])=>name.startsWith(k)).map(([,value])=>value).sort((a,b)=>a-b)
    assert.deepEqual(amounts('Commun ('),[300000,600000])
    if(n===279)assert.deepEqual(amounts('Revient ('),[335000,658000])
  }
  if([174,187,188,240,257].includes(n))assert.equal(due,({174:d.expected,187:d.end,188:d.end,240:d.deadline,257:d.rateTo})[n])
}
