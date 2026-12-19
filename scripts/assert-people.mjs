// Contrôles après réouverture des dossiers appliqués avec les jeux fixtures-people.
import assert from 'node:assert/strict'
const shift=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10)
export async function verify(file,after,before){
  const {originEx,details:d,linkedId:id}=file
  const n=Number(originEx.slice(2))
  const {title,summary,values:v,due}=file.application.result
  const eq=(k,x)=>assert.equal(v[k],x,originEx+' · '+k+' · '+v[k]+' attendu '+x)
  assert.ok(title.trim()&&summary.trim())
  assert.ok(Object.values(v).every(x=>typeof x==='string'&&x.trim()||Number.isFinite(x)))
  if(due)assert.match(due,/^\d{4}-\d\d-\d\d$/)
  for(const kind of ['leases','payments','deposits','lots'])assert.deepEqual(after[kind],before[kind])
  if(n!==127)assert.deepEqual(after.properties,before.properties)
  const control=key=>after.caseFiles.find(c=>c.id===key)
  const unit=state=>state.properties.find(p=>p.id===id)
  switch(n){
    case 81:eq('Rendement cible (%)',6.5);assert.ok(v['Loyer mensuel cible 1 (FCFA)']>0&&!v['Proximité souhaitée']);break
    case 82:{
      const options=Object.keys(v).filter(k=>k.startsWith('Option ')).map(k=>v[k].split(' · ')[0])
      assert.ok(options.length>0)
      assert.equal(new Set(options).size,options.length)
      const cities=v['Communes ciblées'].split(', ')
      assert.equal(new Set(cities).size,cities.length)
      break
    }
    case 83:eq('Déficit (m²)',10);eq('Diffusion','Suspendue');break
    case 84:assert.match(summary,/raccordement/);eq('Diffusion','Suspendue');break
    case 85:assert.match(summary,/contrôler la pièce/);eq('Diffusion','Suspendue');break
    case 86:eq('Prix plafond (FCFA)',9600000);eq('Budget restant (FCFA)',-200000);break
    case 87:eq('Annoncé moins reçu',2300000);eq('Mobilisable moins reçu',1800000);break
    case 88:eq('Capital requis (FCFA)',9000000);eq('Part à financer (%)',75);break
    case 89:eq('Financement','En attente');assert.equal(due,d.expiry);break
    case 90:assert.ok(due>d.expiry);assert.match(summary,/Renouveler/);break
    case 91:assert.match(summary,/expertise/);eq('Réserves à traiter',2);break
    case 92:eq('Signatures déclarées','#'+d.buyer);eq('À signer','#'+d.joint);break
    case 93:eq('Qualité du payeur','Tiers');eq('Acquéreurs','#'+d.buyer+', #'+d.joint);break
    case 94:eq('Mandat','#'+d.agent+' · '+d.power);break
    case 95:{
      const prices=[d.first,d.second].map(key=>{const c=control(key),l=after.lots.find(l=>l.id===c.linkedId);return l.price/(l.area-c.details.easement)})
      eq('Minimum (FCFA/m²)',Number(Math.min(...prices).toFixed(4)))
      eq('Maximum (FCFA/m²)',Number(Math.max(...prices).toFixed(4)))
      break
    }
    case 96:eq('Réduction nécessaire (FCFA)',200000);break
    case 97:eq('Lots admissibles',0);assert.ok(!v['Option 1']);break
    case 98:eq('Sélection',d.buyer+'/'+id);eq('Motif interne',d.reason);eq('Diffusion','Suspendue');break
    case 99:eq('Variation du coût',-400000);eq('Précédente',d.prior);assert.equal(control(d.prior).details.price,9800000);break
    case 100:eq('À reporter (FCFA)',15000);assert.match(summary,/lissage/);break
    case 101:eq('Candidatures ouvertes',2);assert.equal(v.Logements.split(', ').length,2);break
    case 102:eq('Preneur signataire',d.candidate);eq('Occupant sans signature',d.occupant);break
    case 103:eq('Qualité','Employeur');eq('Salarié logé',d.occupant);break
    case 104:eq('Mois absents','M-3');eq('Mois à zéro',1);eq('Moyenne renseignée',150000);break
    case 105:eq('Revue',d.review);eq('Périodes à compléter',0);break
    case 106:eq('Reste moyen',190000);eq('Mois déficitaires',0);break
    case 107:assert.deepEqual(Object.keys(v).sort(),['Entrée souhaitée','Occupation','Type de bail']);break
    case 108:eq('Espèces encaissées',0);eq('Plafond garanti',500000);break
    case 109:eq('Jours hors garantie',0);assert.equal(due,d.until);break
    case 110:eq('Plafond après demande',390000);break
    case 111:eq('Solde non affecté',10000);eq('Demandes cumulées',110000);break
    case 112:assert.match(v['Projet de message'],/domicile/);assert.doesNotMatch(v['Projet de message'],/revenus|identité/i);break
    case 113:assert.ok(due>d.wanted&&v['Report (jours)']>0);break
    case 114:eq('Décalage (jours)',0);assert.doesNotMatch(JSON.stringify(v),/revenu|nom|candidat|pièce|justificatif/i);break
    case 115:eq('Motivation interne','Consignée dans le dossier');assert.ok(!JSON.stringify(v).includes(d.reason));break
    case 116:eq('En attente',1);assert.equal(control(v['Dossier suivant']).details.decision,'En étude');break
    case 117:eq('Jours restants inclus',32);assert.equal(due,d.wanted);break
    case 118:eq('Projet','PROJET-'+id+'-'+d.application);eq('Preneur',control(d.application).details.candidate);break
    case 119:eq('Occupant au jour demandé',d.former);eq('Dernier jour sortant',shift(d.effective,-1));break
    case 120:eq('Politique',d.policy);assert.equal(due,shift(d.closed,90));break
    case 121:eq('Portes de même numéro',2);assert.ok(v.Étiquette.includes(d.building));break
    case 122:eq('Jeux de clés à vérifier',2);assert.equal(v.Logements.split(', ').length,2);break
    case 123:eq('Niveau','Plain-pied');assert.ok(v['Point de rencontre'].includes(d.building));break
    case 124:eq('Circuit','Habitation');assert.match(v.Annonce,/Villa basse.*2 chambre/);break
    case 125:eq('À proposer séparément','Non');eq('Mensualité séparée',0);break
    case 126:{
      const lease=after.leases.find(l=>l.id===d.separateLease)
      eq('Bail autonome',lease.id);eq('Mensualité séparée',lease.rent)
      if(due)assert.equal(Number(due.slice(-2)),lease.dueDay)
      break
    }
    case 127:{
      const a=unit(before),b=unit(after)
      assert.equal(b.rooms,a.rooms)
      assert.equal(b.toilets,a.toilets??1)
      if(a.bedrooms!=null)assert.equal(b.bedrooms,a.bedrooms)
      else if(a.rooms>=2&&(a.salons==null||a.salons+2===a.rooms))assert.equal(b.bedrooms,2)
      eq('Champs complétés',Number(a.bedrooms!==b.bedrooms)+Number(a.toilets!==b.toilets))
      break
    }
    case 128:eq('Base','Bâtie');eq('Surface (m²)',d.built);eq('Écart bâti / utile (m²)',5);break
    case 129:eq('Étiquette','BIEN-'+id+' / CLIM-129');eq('Jours depuis contrôle',0);break
    case 130:eq('Nombre de dessertes',2);assert.equal(v.Logements.split(', ').length,2);break
    case 131:eq('Index de clôture',312);eq('Arrêté au',shift(d.effective,-1));eq('Nouvelle relève',d.meter);break
    case 132:eq('Contrat réseau','Sans objet');eq('Point de contrôle','Pompage');break
    case 133:assert.equal(due,shift(d.last,60));eq('Retard (jours)',0);break
    case 134:eq('Ancienneté (jours)',0);eq('Constaté le',d.observed);break
    case 135:assert.match(v.Nature,/sans valeur/);assert.equal(due,d.observed);break
    case 136:eq('Jours neutralisés',14);assert.equal(due,shift(d.end,1));break
    case 137:eq('Vacance prévisionnelle',shift(d.departure,1));eq('Remise effective','À confirmer');break
    case 139:assert.equal(v['Communs affectés à A']+v['Communs affectés à B'],5);eq('Surface totale',unit(before).area);break
    case 140:eq('Jours fermés',14);eq('Jours vacants',24);eq('Vacance hors travaux (%)',100);break
    case 142:eq('Concordance','Oui');assert.ok(v.Localisation.startsWith(d.commune+' / '+d.village));break
    case 143:assert.ok(v['Index normalisé'].includes('ancien akandjé')&&v['Index normalisé'].includes(' | akandjé'));break
    case 145:eq('Identifiant communiqué',d.idufci);eq('Dossiers concurrents','Aucun');break
    case 146:eq('Titres individuels déduits',0);assert.ok(v['Lots à examiner']>0);break
    case 147:eq('Index',[d.commune,d.cadastre,d.source].join(' / '));break
    case 148:eq('Jours sans détenteur',0);eq('Transition','Jour suivant');break
    case 149:eq('Nord','indéterminé');eq('À reconnaître','Nord');break
    case 150:eq('Jours depuis visite',3);assert.match(summary,/visite contradictoire/);break
    case 151:eq('Disponible provisoire (m²)',488);eq('Valeur exclue (FCFA)',180000);break
    case 152:assert.ok(v['Projet de mention'].includes(d.route)&&v['Projet de mention'].includes(d.holder));break
    case 153:eq('Total (m²)',10203);eq('Total (ha)',1.0203);break
    case 154:eq('Acte (m²)',500);eq('Stock (m²)',before.lots.find(l=>l.id===id).area);break
    case 155:eq('Variation (%)',-1);eq('Incidence (FCFA)',-75000);break
    case 156:eq('Minimum (m²)',490);eq('Maximum (m²)',510);break
    case 157:eq('Déclarations concurrentes',0);eq('Lots concernés',0);break
    case 158:eq('Estimation totale (FCFA)','7725000');eq('Sol (FCFA)',7500000);break
    case 159:eq('Estimation (FCFA)',7500000);eq('Base nette (m²)',500);break
    case 160:eq('Occupation','Non vérifiée');assert.ok(due);break
    default:throw Error('Critère absent '+originEx)
  }
}
