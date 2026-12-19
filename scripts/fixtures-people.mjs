import assert from 'node:assert/strict'

// Recette sur la base de démonstration isolée. Les visas préparatoires sont de vrais dossiers.
const shift=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10)

export async function prepare(ctx,e){
  const {state:s,today,approve}=ctx
  const n=Number(e.id.slice(2)),day=offset=>shift(today,offset)
  const [buyer,second,third,agent]=s.contacts.filter(c=>c.role==='Prospect').map(c=>c.id)
  const parcels=s.lots.filter(l=>l.status==='Disponible'&&l.price>0&&l.area>0)
  const [a,b]=parcels
  const project=s.developments.find(p=>p.id===a.developmentId)
  const lease=s.leases.find(l=>l.start<=today&&today<=l.end)||s.leases[0]
  const free=s.properties.filter(p=>!s.leases.some(l=>l.propertyId===p.id)&&!p.mergedInto)
  const fixture=(row,details,nextDate)=>({
    verify:(file,after)=>verifyResult(ctx,n,file,after),
    linkedId:typeof row==='number'?row:row.id,details,evidence:'RECETTE-'+e.id+' · '+e.title,...(nextDate?{nextDate}:{})
  })
  const parcel={buyer,minimum:300,easement:20,networkRequired:'Oui',network:'Raccordé',proofRequired:'Oui',proof:'Contrôlée',decision:'À étudier'}
  const budget={project:'Résidence',price:9800000,fees:400000,budget:10000000,declared:3500000,available:3000000,received:1200000}
  const application=(candidate,decision='En étude')=>({candidate,company:'Non',wanted:day(31),decision})
  const apply=(unit,candidate,decision)=>approve('tenantApplication',unit.id,application(candidate,decision))
  switch(e.caseType){
    case 'buyerSearch':return fixture(buyer,{
      cities:[project.city,...s.developments.map(p=>p.city)].join(', '),minimum:350,budget:18000000,paused:n===97?'Oui':'Non',
      ...(n===81?{purpose:'Investissement',targetYield:6.5}:{purpose:'Résidence',residentialNeed:'École et desserte par bus'})
    })
    case 'buyerParcel':return fixture(a,{
      ...parcel,...(n===83?{minimum:a.area-10}:n===84?{network:'Prévu'}:n===85?{proof:'Déclarée'}:
        {decision:'Refusée',reason:'Accès trop éloigné du lieu de travail'})
    })
    case 'buyerBudget':{
      if(n===99){
        const prior=await approve('buyerBudget',buyer,budget)
        return fixture(buyer,{...budget,price:9400000,prior:prior.id})
      }
      if(n===88)return fixture(buyer,{...budget,price:11600000,budget:12000000})
      return fixture(buyer,{...budget,...(n===100?{limit:175000,peak:190000}:{})})
    }
    case 'buyerLoan':return fixture(buyer,{
      bank:'BANQUE-'+e.id,status:n===90?'En instruction':'Accord de principe',expiry:day(n===90?-1:90),
      expertise:n===91?'Manquante':'Reçue'
    },day(7))
    case 'buyerComparison':{
      const first=await approve('buyerParcel',a.id,parcel)
      const next=await approve('buyerParcel',b.id,{...parcel,easement:10})
      return fixture(buyer,{first:first.id,second:next.id,basis:'Utile après servitude'})
    }
    case 'buyerSignatures':return fixture(b,{
      buyer,signed:'Oui',joint:second,jointSigned:'Non',payer:third,...(n===94?{agent,power:'POUVOIR-094'}:{})
    })
    case 'tenantApplication':{
      if(n===101)await apply(free[0],buyer)
      const property=n===113?lease.propertyId:n===117?free[3]:free[1]
      const details=application(buyer,n===115?'Refusée':n===117?'Admise':'En étude')
      if(n===102||n===103)details.occupant=second
      if(n===103)details.company='Oui'
      if(n===113)details.wanted=lease.start
      if(n===115)details.reason='Pièces de solvabilité insuffisantes après relance'
      return fixture(property,details)
    }
    case 'tenantIncome':return fixture(buyer,{
      recent:300000,previous:n===104?0:300000,...(n===104?{}:{earlier:300000}),rent:90000,charges:20000,
      ...(n===105?{proof:'Alternatif',review:'REVUE-REVENUS-105'}:{proof:'Habituel'})
    })
    case 'tenantGuarantee':{
      const details={guarantor:third,from:lease.start,until:lease.end,limit:500000,called:50000,debt:'RETARD-'+e.id,amount:120000,request:60000}
      if(n===111)await approve('tenantGuarantee',lease.id,{...details,guarantor:second,request:50000})
      return fixture(lease,details)
    }
    case 'tenantEvidence':return fixture(buyer,{required:'Identité, Revenus, Domicile',accepted:'Identité, Revenus'})
    case 'tenantComparison':{
      const first=await apply(free[0],buyer),next=await apply(free[0],second)
      return fixture(free[0],{first:first.id,second:next.id})
    }
    case 'tenantWithdrawal':{
      const first=await apply(free[2],second)
      await apply(free[2],third)
      return fixture(free[2],{file:first.id,withdrawn:today,reason:'COURRIER-116'})
    }
    case 'tenantDraft':{
      const admission=await apply(free[4],third,'Admise')
      return fixture(free[4],{application:admission.id})
    }
    case 'tenantReplacement':return fixture(lease,{
      former:lease.tenantId,incoming:second,effective:shift(lease.start,1),asOf:lease.start,reference:'AVENANT-119'
    })
    case 'tenantRetention':{
      const denied=await approve('tenantApplication',free[1].id,{...application(second,'Refusée'),reason:'Pièces manquantes après relance'})
      return fixture(free[1],{file:denied.id,policy:'CONSERVATION-CANDIDATURES-120',closed:today,days:90},day(90))
    }
    case 'unitAddress':{
      const property=s.properties[n-121]
      const villa=n===123||n===124
      const address={site:'Résidence des cocotiers',building:'Bâtiment '+n,door:'01',entrance:'Portail nord',use:villa?'Villa basse':'Logement',
        bedrooms:2,toilets:1,built:property.area,living:property.area-5,basis:n===128?'Bâtie':'Utile ou habitable'}
      if(n===121||n===122)await approve('unitAddress',s.properties[12].id,{...address,building:'Bâtiment témoin'})
      return fixture(property,address)
    }
    case 'unitAnnex':return fixture(free[0],{reference:'GARAGE-'+n,kind:'Garage',...(n===125?{mode:'Inclus'}:{mode:'Location séparée',separateLease:lease.id})})
    case 'unitEquipment':return fixture(free[1],{item:'Climatiseur',inventory:'CLIM-129',serial:'SERIE-129',checked:today})
    case 'unitSupply':{
      const supply={network:'CIE',meter:'CIE-COMMUN',effective:day(-120)}
      if(n===130){
        await approve('unitSupply',free[0].id,supply)
        return fixture(free[1],supply)
      }
      if(n===131)await approve('unitSupply',free[1].id,supply)
      return fixture(free[1],n===131?{network:'CIE',meter:'CIE-NEUF',oldMeter:supply.meter,lastIndex:312,effective:today}:
        {network:'Forage',effective:today})
    }
    case 'unitSiteVisit':return fixture(free[1],{
      observed:today,access:n===135?'Difficile':'Praticable',water:n===135?'Signalée':'Non signalée',last:day(-21),interval:60
    },day(39))
    case 'chargeClosure':return fixture(free[5],{start:day(-10),end:day(3),reason:'Réfection de la toiture'})
    case 'leaseNotice':return fixture(lease,{received:today,departure:lease.end})
    case 'unitMerge':{
      const first=s.properties[0]
      const other=s.properties.find(p=>p.id!==first.id&&p.ownerId===first.ownerId&&p.address===first.address)
      const latest=[today,...[...s.leases,...s.mandates].filter(r=>[first.id,other.id].includes(r.propertyId)).map(r=>r.end)].sort().at(-1)
      return fixture(first,{second:other.id,target:'Résidence Palmiers réunion 138',effective:shift(latest,30),visa:'AUTORISATION-138',type:'Appartement'})
    }
    case 'unitSplit':return fixture(free[5],{first:30,second:free[5].area-35,common:5})
    case 'unitVacancy':
      await approve('chargeClosure',free[5].id,{start:day(-10),end:day(3),reason:'Réfection de la toiture'})
      return fixture(free[5],{start:day(-30),end:day(7)})
    case 'landOrigin':return fixture(project,{
      regime:project.regime||'Urbain',commune:project.city,village:'Akandjé',formerName:'Ancien Akandjé',
      cadastre:'REC-000142',idufci:'DEMO-000142',title:n===146?'Titre mère':'Titre individuel',
      source:'ACTE-'+e.id,seller:'Cédant de démonstration',
      occupation:n===150?'Occupé':n===160?'À vérifier':'Libre',visit:day(-3)
    })
    case 'landLimits':return fixture(project,{
      limit0:'indéterminé',limit1:'Lot A03',limit2:'Rue des écoles',limit3:'Lot A04',route:'Bande est de trois mètres',holder:'Riverains du lot A04',
      former:'Cédant de démonstration',ended:day(-90),current:'Acquéreur de démonstration',started:day(-89)
    })
    case 'landMeasure':return fixture(parcels.find(p=>p.area===500)||a,{
      ha:n===153?1:0,ares:n===153?2:5,ca:n===153?3:0,measured:n===153?10203:n===155?495:500,
      threshold:2,publicArea:n===151?12:0,rate:15000,works:n===158?225000:0
    })
    default:throw Error('Aucun formulaire métier pour '+e.id)
  }
}

// Assertions sur les résultats relus après réouverture et sur les refus métier en base isolée.
async function verifyResult(ctx,n,row,after){
  const {caseType,linkedId,details:d,metrics:m}=row
  const amount=key=>Number(m[key].replace(/[^0-9-]/g,''))
  const rejected=async (changes,message,link=linkedId)=>{
    const body=await ctx.post('caseFiles',{caseType,linkedId:link,details:{...d,...changes},evidence:'Contre-exemple '+n,stage:'review'},'POST',422)
    assert.match(body.error,message)
  }
  const related=after.caseFiles.filter(f=>f.id!==row.id&&f.stage==='approved')
  switch(n){
    case 81:return rejected({residentialNeed:'École'},/résidentiel/)
    case 82:{
      const ids=m['Présélection interne'].split(', ')
      assert.equal(ids.length,new Set(ids).size)
      assert.equal(Number(m['Lots à examiner']),after.lots.filter(l=>l.status==='Disponible'&&l.area>=d.minimum&&l.price<=d.budget).length)
      break
    }
    case 83:case 84:case 85:return rejected({decision:'Retenue'},[/insuffisante/,/Raccordement/,/non contrôlée/][n-83])
    case 86:assert.equal(amount('Coût complet'),10200000);break
    case 87:assert.equal(amount('Apport annoncé'),3500000);assert.equal(amount('Apport reçu'),1200000);break
    case 88:assert.equal(amount('Financement nécessaire'),9000000);break
    case 89:assert.match(m.Fonds,/attente/);break
    case 90:assert.match(m.Attestation,/Échue/);return rejected({status:'Accord de principe'},/échue/)
    case 91:assert.match(m.Réserves,/Expertise/);return rejected({status:'Déblocage confirmé',funding:'TEST'},/expertise/)
    case 92:assert.equal(m['Signatures attendues'],'1');break
    case 93:assert.match(m.Payeur,/Tiers/);break
    case 94:return rejected({power:''},/pouvoir/)
    case 95:assert.equal(m['Base hors frais'],d.basis);assert.ok(m['Premier lot']!==m['Second lot']);break
    case 96:assert.equal(amount('Dépassement du budget'),200000);break
    case 97:assert.equal(m['Lots à examiner'],'0');break
    case 98:assert.match(m['Dossier de sélection'],new RegExp('Acheteur n° '+d.buyer+' · Lot n° '+linkedId));break
    case 99:assert.ok(related.some(f=>f.id===d.prior&&f.details.price===9800000));break
    case 100:assert.match(m.Échéancier,/Dépassement/);break
    case 101:assert.ok(related.some(f=>f.details.candidate===d.candidate&&f.linkedId!==linkedId));break
    case 102:assert.notEqual(m.Preneur,m['Occupant non signataire']);break
    case 103:return rejected({occupant:d.candidate},/occupant/)
    case 104:assert.equal(m['Mois renseignés'],'2 / 3');assert.equal(amount('Revenu moyen déclaré'),150000);break
    case 105:assert.equal(d.review,'REVUE-REVENUS-105');break
    case 106:assert.equal(amount('Reste mensuel'),190000);break
    case 107:assert.deepEqual(Object.keys(globalThis.logisTenantSummary(row)),['Entrée souhaitée','Type de bail','Occupation']);break
    case 108:assert.equal(after.deposits.length,ctx.state.deposits.length);break
    case 109:return rejected({until:shift(d.from,-1)},/inversée/)
    case 110:assert.equal(amount('Plafond résiduel'),450000);return rejected({request:450001},/plafond/)
    case 111:assert.equal(amount('Déjà demandé sur cette dette'),50000);assert.equal(amount('Demande maximale'),70000);break
    case 112:assert.equal(m['À demander'],'domicile');break
    case 113:assert.match(m.Disponibilité,/Bail en cours/);break
    case 114:assert.doesNotMatch(JSON.stringify(m),/nom|revenus|téléphone/i);break
    case 115:return rejected({reason:''},/motivé/)
    case 116:assert.match(m['Proposition sans signature'],/Candidature n°/);break
    case 117:return rejected({candidate:after.contacts.find(c=>c.role==='Prospect'&&c.id!==d.candidate).id},/réservation/)
    case 118:assert.equal(m['Référence du projet'],'PROJET-'+linkedId+'-'+d.application);break
    case 119:assert.equal(m['Colocataire à la date choisie'],after.contacts.find(c=>c.id===d.former).name);break
    case 120:assert.equal(m.Politique,d.policy);assert.equal(m['Réexamen sans suppression automatique'],shift(d.closed,90).split('-').reverse().join('/'));break
    case 121:return rejected({},/porte/)
    case 122:assert.equal(m['Unités sur cette entrée'],'2');break
    case 123:assert.equal(d.floor,undefined);break
    case 124:assert.equal(m.Destination,'Villa basse');break
    case 125:assert.match(m.Disponibilité,/Incluse/);break
    case 126:assert.match(m['Échéancier indépendant'],/chaque mois/);break
    case 127:assert.equal(m.Chambres,'2');break
    case 128:assert.match(m['Surface retenue'],/Bâtie/);break
    case 129:return rejected({},/inventaire/)
    case 130:assert.equal(m['Biens référencés sur ce compteur'],'2');break
    case 131:assert.equal(m['Ancien index'],'312');break
    case 132:assert.equal(m.Raccordement,'Alimentation autonome');break
    case 133:assert.equal(m['Prochaine vidange'],shift(d.last,d.interval));break
    case 134:assert.ok(m['Accès constaté'].includes(d.observed));break
    case 135:assert.match(m['Exposition aux eaux'],/sans valeur/);break
    case 136:assert.equal(m['Situation du jour'],'Indisponible');break
    case 137:assert.equal(m['Vacance prévisionnelle'],shift(d.departure,1));break
    case 138:assert.match(m['Baux conservés'],/Bail/);break
    case 139:return rejected({first:d.first-1},/répartir/)
    case 140:assert.equal(m['Fermeture pour travaux'],'14 j');assert.equal(m['Vacance hors travaux'],'24 j');break
    case 142:assert.notEqual(m.Village,m.Commune);break
    case 143:assert.equal(m['Ancien toponyme'],d.formerName);break
    case 145:return rejected({},/IDUFCI/,after.developments.find(p=>p.id!==linkedId).id)
    case 146:assert.match(m['Portée du titre'],/aucun titre individuel/);break
    case 147:assert.equal(m['Pièce source'],d.source);break
    case 148:return rejected({started:shift(d.ended,2)},/Rupture/)
    case 149:assert.equal(m['Voisins indéterminés'],'Nord');break
    case 150:return rejected({visit:''},/Visite/)
    case 151:assert.equal(amount('Surface estimée hors emprise'),488);break
    case 152:assert.equal(m['Bénéficiaire déclaré'],d.holder);break
    case 153:assert.equal(amount('Acte'),10203);break
    case 154:assert.equal(after.lots.find(l=>l.id===linkedId).area,ctx.state.lots.find(l=>l.id===linkedId).area);break
    case 155:assert.equal(m['Écart terrain / acte'],'-1 %');break
    case 156:return rejected({measured:485},/au-delà du seuil/)
    case 157:return rejected({seller:'Autre cédant'},/concurrents/)
    case 158:assert.equal(amount('Améliorations'),225000);break
    case 159:assert.equal(amount('Valeur du terrain hors emprise'),7500000);break
    case 160:assert.match(m['Données non vérifiées'],/Occupation/);break
    default:throw Error('Contrôle métier manquant pour '+n)
  }
}
