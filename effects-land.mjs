// Bordereaux opérationnels internes. Les pièces citées restent déclaratives.
// Un visa interne ne remplace ni un titre, ni un paiement, ni une inscription au livre foncier.
const list=v=>String(v||'').split(';').map(x=>x.trim()).filter(Boolean)
const key=v=>String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
const same=(a,b)=>key(a)===key(b)
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
const sum=(rows,fn)=>rows.reduce((s,r)=>s+fn(r),0)
const round=n=>Math.round(n*100)/100
const decimal=s=>Number(s.replace(',','.'))
const form=(title,summary,values,due)=>({title,summary,values,...(due?{due}:{})})
const numbered=(name,rows)=>Object.fromEntries(rows.map((x,i)=>[name+' '+(i+1),x]))
const label=l=>[l.blockCode,l.number].filter(Boolean).join('/')
export function apply(file,ctx){
  const {check,state,today}=ctx,{details:d,linkedId:id}=file
  check(file.stage==='approved'&&file.approvedBy&&file.approvedBy!==file.preparedBy&&!file.application,'Visa indépendant et opération inédite requis.',409)
  const code=Number(file.originEx.slice(2)),type=file.caseType
  const def=globalThis.caseTools.find(type)
  check(def&&['lots','developments'].includes(def.link),'Fiche foncière requise.')
  const lotCase=def.link==='lots'
  const row=ctx.get(def.link,id)
  // Rejouer le contrôle sur les données actuelles sans compter deux fois le visa.
  const data={...state,caseFiles:state.caseFiles.filter(c=>c.id!==file.id)}
  const review=globalThis.caseTools.review(def,d,{
    state:data,record:row,today,id:file.id,stage:'approved',nextDate:file.nextDate})
  check(!review.errors.length,review.errors.join(' · '),409)
  const records=(t,history=false)=>state.caseFiles.filter(c=>c.linkedId===id&&c.caseType===t&&
    (c.stage==='approved'||history&&c.stage==='archived'&&c.approvedBy))
  const details=(t=type,history=false)=>records(t,history).map(c=>c.details)
  const stock=()=>state.lots.filter(l=>l.developmentId===(lotCase?row.developmentId:id)&&l.status!=='Inactif')
  // Un formulaire peut servir plusieurs activités. Ne pas classer, par exemple,
  // un simple dépôt comme une décision de rejet.
  const prerequisites={
    166:[d.villageTitle,'Intitulé original requis.'],
    176:[d.charge==='Mainlevée vérifiée'&&d.proof,'Mainlevée examinée et justifiée requise.'],
    193:[d.start,'Date réelle de début de publicité requise.'],
    195:[d.objection==='Résolue','Aucune conciliation réglée à consigner.'],
    233:[d.result==='Déposé','Sélectionnez une version déposée.'],
    235:[d.result==='Rejeté','Une décision de rejet est nécessaire.'],
    236:[d.previous&&d.impacted,'Version remplacée et lots impactés requis.'],
    253:[d.action==='Regroupement','Un regroupement est requis.'],
    254:[d.change==='Projet de division','Un projet de division est requis.']
  }
  if(prerequisites[code])check(...prerequisites[code])
  const note=form
  const task=(title,summary,values,due=today)=>form(title,summary,values,due)
  switch(code){
    case 161:return note('Orientation du dossier urbain','Rattacher la consultation au dossier daté du lotissement.',{
      Création:d.created,'Année de classement':d.created.slice(0,4),'Délai jusqu’à consultation (j)':days(d.created,d.queryDate),Lot:label(row)})
    case 162:return note('Index des décisions','Classer la copie dans le périmètre de la décision.',{
      'Clé de classement':d.approval+' / '+label(row),Périmètre:d.perimeter,'Îlots couverts':list(d.blocks).length})
    case 163:return note('Table de concordance des îlots','Rapprochement avec la liste approuvée avant diffusion.',{
      Lot:label(row),Plan:d.approval,'Rang de l’îlot':list(d.blocks).findIndex(b=>same(b,d.block))+1,'Îlots comparés':list(d.blocks).length})
    case 164:return note('Journal des recherches SIGFU','Consultation déclarée à rapprocher de la copie conservée.',{
      Consultation:d.queryDate+' · '+d.query,Résultat:d.result,'Ancienneté au classement (j)':days(d.queryDate,today),Lot:label(row)})
    case 165:return task('Contrôle contradictoire SIGFU','Conserver la réponse et confronter les droits à une pièce indépendante.',{
      Recherche:d.query,Résultat:d.result,'Attribution automatique':'Aucune',Pièce:d.adu})
    case 166:return note('Bordereau des pièces anciennes','Conserver le libellé historique sans conversion de la pièce.',{
      Original:d.villageTitle||'Intitulé manquant',Classement:d.filed+' / '+d.deposit+' / '+label(row)})
    case 167:return note('Rapprochement nominatif ADU','Joindre la comparaison au lot sans modifier les titulaires.',{
      Référence:d.adu,Bénéficiaire:d.beneficiary,Déclarant:d.applicant,Concordance:same(d.beneficiary,d.applicant)?'Oui':'Non'})
    case 168:return note('Table de correspondance ADU','Reporter le rapprochement dans le dossier de la parcelle.',{
      ADU:d.adu+' / '+d.lot,'Fiche interne':label(row),'Numéro concordant':same(row.number,d.lot)?'Oui':'Non'})
    case 169:return note('Inventaire des pièces ACD','Séparer le récépissé de l’acte présenté sans certifier sa délivrance.',{
      Récépissé:d.deposit,'Acte présenté':d.reference+' · '+d.issued,'Âge de l’acte (j)':days(d.issued,today)})
    case 170:return note('Répertoire des dépôts','Retrouver la fiche et le lot à partir du dépôt.',{
      Dépôt:d.deposit,Dossier:file.id,Lot:label(row),'Traitement (j)':days(d.filed,d.received)})
    case 171:return note('Circuit des compléments','Conserver les retours du dépôt et rouvrir toute pièce rejetée.',{
      Dépôt:d.deposit,Complément:d.supplement,'Action suivante':d.supplement==='Déposé'?'Obtenir la décision':'Classer la réponse',Retour:d.response})
    case 172:return task('Vérification du titulaire déclaré','Comparer la pièce à l’original avant toute mutation.',{
      Acte:d.reference,Titulaire:d.holder,Délivrance:d.issued,Lot:label(row)})
    case 173:return note('Feuille des écarts de surface','Joindre l’avis au rapprochement sans corriger le cadastre.',{
      'Différence (m²)':round(d.area-row.area),'Écart absolu (%)':round(100*Math.abs(d.area-row.area)/row.area),Avis:d.opinion||'Surfaces concordantes'})
    case 174:return note('Suivi de l’état foncier','Retour classé avec son échéance initiale.',{
      Échéance:d.expected,Retour:d.received,Pièce:d.response,'Retard (j)':Math.max(0,days(d.expected,d.received))},d.expected)
    case 175:return note('Fiche des sûretés','Distinguer les charges levées des charges jamais déclarées.',{
      Acte:d.reference,'Mainlevées documentées':d.charge==='Mainlevée vérifiée'?1:0,Justificatif:d.proof||'Aucune charge déclarée'})
    case 176:return note('Bordereau de mainlevée','Conserver la chaîne de preuve sans effectuer de radiation.',{
      Contrôle:d.charge,Pièce:d.proof||'Sans objet',Rattachement:label(row)+' / '+d.reference})
    case 177:{
      const parties=value=>list(value).map(k=>ctx.get('contacts',Number(k))).map(c=>c.name+' · nº '+c.id)
      const sellers=parties(d.sellers),buyers=parties(d.buyers)
      return task('Feuille de signatures','Recueillir les signatures des parties et joindre les pouvoirs.',{
        Pouvoirs:d.proof,'Signatures attendues':sellers.length+buyers.length,...numbered('Cédant',sellers),...numbered('Acquéreur',buyers)})
    }
    case 178:return note('Échéancier de publicité','Suivre la formalité indépendamment du dépôt.',{
      Formalité:d.publication,Acte:d.reference,'Confirmation restante':d.publication==='Accomplie'?'Non':'Oui',Pièce:d.evidence||'À obtenir'},d.publication==='Accomplie'?null:today)
    case 180:return note('Rapport de contrôle urbain','Dossier interne du lot '+label(row)+' sans certification de propriété.',{
      Copies:[d.approval,d.adu].join(' / '),Constats:[d.queryDate,d.query,d.result].join(' · '),Réserves:'Authenticité des originaux à vérifier',Périmètre:d.perimeter})
    case 181:return note('Registre des bénéficiaires ruraux','Préparer un exemplaire par titulaire déclaré.',{
      Certificat:d.kind+' · '+d.certificate,Exemplaires:list(d.holders).length,...numbered('Titulaire',list(d.holders))})
    case 182:return note('Liste de représentation','Conserver la composition à la date de la demande.',{
      Groupement:d.group||'Demande individuelle, sans groupement',Date:d.membersDate,Effectif:list(d.members).length,...numbered('Membre',list(d.members))})
    case 183:{
      const claims=details().filter(x=>same(x.parcel,d.parcel))
      return task('Registre contradictoire des prétentions','Convoquer les déclarants sans départager les droits.',{
        Parcelle:d.parcel,Prétentions:claims.length,...numbered('Déclaration',claims.map(x=>[x.claimant,x.right,x.filed,x.proof].join(' · ')))})
    }
    case 184:return note('Répertoire des limites villageoises','Rattacher le programme et le certificat au village.',{
      Territoire:d.village,Programme:row.name,'Emprise (ha)':row.area/10000,Limite:d.boundary,Certificat:d.certificate})
    case 185:return note('Répertoire des exploitants','Identifier la personne à contacter pour la visite, sans transfert de droits.',{
      Exploitant:d.operator,'Figure parmi les titulaires':list(d.holders).some(x=>same(x,d.operator))?'Oui':'Non',Titulaires:d.holders})
    case 186:{
      const crops=new Map()
      for(const x of details().filter(x=>x.start<=d.start&&x.end>=d.start))crops.set(key(x.crop),round((crops.get(key(x.crop))||0)+x.area))
      return note('Assolement au début de la saison','Répartition des surfaces en m² pour les contrats simultanés.',{
        Date:d.start,'Reste disponible (m²)':round(row.area-sum([...crops.values()],n=>n)),...Object.fromEntries([...crops].map(([k,v])=>['Culture · '+k,v]))},d.end)
    }
    case 187:return task('Fin du droit saisonnier','Prévoir le constat de sortie ou un nouvel accord.',{
      Accord:d.agreement,Exploitant:d.operator,Début:d.start,Fin:d.end,'Durée inclusive (j)':days(d.start,d.end)+1},d.end)
    case 188:return task('Décompte du contrat agraire','Mesurer la récolte séparément du suivi financier.',{
      Contrat:d.agreement,'Part à remettre (%)':d.share,'Solde récolte (%)':round(100-d.share),'Loyer (FCFA)':d.rent},d.end)
    case 189:case 190:case 191:case 192:case 193:case 200:{
      const req=details('ruralRequest').find(x=>same(x.request,d.request))
      check(req,'Demande rurale absente.')
      if(code===189)return note('Chronologie de l’enquête','Relier la reconnaissance à la demande préalable.',{
        Demande:req.request,Parcelle:req.parcel,Dépôt:req.filed,Visite:d.visit,'Instruction avant visite (j)':days(req.filed,d.visit)})
      if(code===190)return note('Feuille de mission','Répartir les copies du procès-verbal entre les intervenants.',{
        Rapport:d.report,Exemplaires:list(d.actors).length,...numbered('Intervenant',list(d.actors))})
      if(code===191){
        const persons=list(d.neighbors),absent=persons.filter(x=>same(x.split(':')[1],'absent'))
        return note('Suivi des riverains','Documenter le retour des riverains absents.',{
          ...numbered('Riverain',persons),Absents:absent.length,'À relancer':absent.join(' / ')||'Aucun'},absent.length?today:null)
      }
      if(code===192)return note('Index des procès-verbaux','Classer séparément chaque version signée.',{
        Index:[req.parcel,d.report,'V'+d.version].join(' / '),Signature:d.signed,Reconnaissance:d.visit})
      if(code===193)return note('Calendrier de publicité rurale','Utiliser les dates constatées dès leur réception.',{
        Début:d.start||'Prévu le '+req.plannedStart,Fin:d.end||'Non constatée','Durée constatée (j)':d.end?days(d.start,d.end)+1:'En attente',
        'Décalage initial (j)':d.start?days(req.plannedStart,d.start):'En attente'},d.end?null:req.plannedEnd)
      const pv=details('ruralInquiry').filter(x=>same(x.request,d.request)).sort((a,b)=>b.version-a.version)[0]
      check(pv,'Procès-verbal rural absent.')
      const claims=details('ruralClaim').filter(x=>same(x.parcel,req.parcel))
      return task('Bordereau de transmission rurale','Vérifier les annexes avant remise au destinataire.',{
        Destinataire:d.recipient,Demande:req.request,Parcelle:req.parcel,'Procès-verbal':pv.report+' V'+pv.version,...numbered('Annexe',claims.map(x=>x.proof))})
    }
    case 194:return note('Registre des oppositions','Reporter la situation examinée pour le certificat.',{
      Certificat:d.certificate,État:d.objection,'Clôtures à documenter':d.objection==='Résolue'?1:0})
    case 195:return note('Compte rendu de conciliation','Conserver les preuves du règlement pour les titulaires.',{
      Accord:d.objection,Personnes:list(d.holders).length,'Solde en litige':['Aucune','Résolue'].includes(d.objection)?'Aucun déclaré':'À instruire'})
    case 196:return note('Index des certificats fonciers ruraux','Classer la pièce dans le fonds rural uniquement.',{
      Classement:[d.village,d.kind,d.certificate].join(' / '),Titulaires:d.holders,Date:d.membersDate})
    case 197:return note('État de rapprochement nominatif','Rattacher chaque membre à sa ligne du certificat.',{
      ...numbered('Membre',list(d.members).map(m=>m+' → titulaire nº '+(1+list(d.holders).findIndex(h=>same(h,m)))))})
    case 198:return note('Suivi distinct de l’immatriculation','Suivre la référence indépendante du certificat.',{
      Certificat:d.certificate,Étape:d.registration,Immatriculation:d.registrationRef||'À obtenir'},d.registration==='Achevée'?null:today)
    case 199:return task('Préparation de la revue de cession','Confirmer la portée de l’avis avant toute décision.',{
      Avis:d.opinion,Certificat:d.certificate,Opposition:d.objection,Autorisation:'Aucune cession automatique'})
    case 208:case 217:{
      const pts=list(d.points).map(s=>s.split(/\s+/))
      const lengths=pts.map(([,x,y],i)=>{
        const [,a,b]=pts[(i+1)%pts.length]
        return Math.hypot(x-a,y-b)
      })
      const perimeter=round(sum(lengths,n=>n))
      if(code===217)return note('Registre des relevés examinés','Conserver la source indicative et la référence du visa fourni, sans authentification externe.',{
        Source:d.source,Visa:d.visa,'Précision (m)':d.accuracy,'Périmètre (m)':perimeter,Système:d.crs})
      return note('Carnet de chaînage','Contrôler le tour complet, retour à la première borne compris.',{
        'Périmètre (m)':perimeter,...numbered('Côté',lengths.map((n,i)=>pts[i][0]+'–'+pts[(i+1)%pts.length][0]+' · '+round(n)+' m'))})
    }
    case 221:return task('Répartition des engagements','Faire confirmer chaque obligation par son responsable.',{
      Convention:d.agreement,Apporteur:d.contributor+' · '+d.obligations,Aménageur:d.builder+' · '+d.tasks})
    case 222:return note('Répartition des emprises','Reporter chaque origine avec sa quote-part dans la surface totale.',{
      ...numbered('Titre',list(d.sources).map(line=>{
        const [name,v]=line.split(':')
        return name+' · '+v.trim()+' m² · '+round(decimal(v)*100/row.area)+' %'
      }))})
    case 225:{
      const budget=d.surveyor+d.other
      check(Number.isSafeInteger(budget),'Budget hors plafond.')
      return note('Plan de financement des études','Déduire la seule avance en numéraire.',{
        'Géomètre (FCFA)':d.surveyor,'Autres études (FCFA)':d.other,'Financement restant (FCFA)':Math.max(0,budget-d.advance),
        'Avance excédentaire (FCFA)':Math.max(0,d.advance-budget)})
    }
    case 229:case 230:{
      const active=stock(),built=sum(active,l=>l.area)
      const sale=round(d.planned+sum(active.filter(l=>l.usageType==='Commercialisable'),l=>l.area))
      const remainder=round(row.area-built-d.planned-d.roads-d.equipment-d.green)
      if(code===229)return note('Réconciliation des emprises','Réserver les surfaces communes avant la création de nouveaux lots.',{
        'Emprises communes (m²)':round(d.roads+d.equipment+d.green),'Stock actif (m²)':round(built),'À lotir (m²)':d.planned,'Non affecté (m²)':remainder})
      return note('Tableau du rendement foncier','Comparer le programme à la surface totale enregistrée.',{
        'Vendable (m²)':sale,'Hors vente (m²)':round(row.area-sale),'Rendement (%)':round(100*sale/row.area),'Vendable par hectare (m²)':round(10000*sale/row.area)})
    }
    case 231:return note('Tableau des contributions','Ventiler les engagements sans assimiler le terrain à des liquidités.',{
      'Nature (FCFA)':d.inKind,'Numéraire (FCFA)':d.advance,'Part en nature (%)':d.inKind+d.advance?round(100*d.inKind/(d.inKind+d.advance)):0})
    case 233:return task('Registre des versions déposées','Attendre la décision sur cette version figée avant de déposer une révision.',{
      Index:[row.name,d.phase,d.version].join(' / '),Dépôt:d.reference,Date:d.filed,'Ancienneté (j)':days(d.filed,today)})
    case 234:return note('Suivi des avis techniques','Rattacher la décision à la version examinée.',{
      Version:d.phase+' / '+d.version,Avis:d.opinion,Conclusion:d.result,'Réserves ouvertes':list(d.reserves).length})
    case 235:return task('Correction après rejet','Ouvrir une version distincte et conserver le motif de rejet.',{
      Version:d.version,Dépôt:d.reference,Motif:d.reason||'À préciser',Décision:d.decision||'En attente','Instruction (j)':d.decisionDate?days(d.filed,d.decisionDate):'En attente'})
    case 236:return task('Diffusion du rectificatif','Prévenir les responsables des lots concernés par le remplacement.',{
      Révision:(d.previous||'Première version')+' → '+d.version,'Lots concernés':list(d.impacted).length,...numbered('Lot',list(d.impacted))},d.start)
    case 237:{
      const approval=details('landFiling',true).find(x=>x.result==='Accepté'&&same(x.phase,d.phase)&&same(x.version,d.version)&&same(x.decision,d.approval))
      return note('Rapprochement de la décision','Conserver le lien entre la version et le dépôt retrouvé.',{
        Décision:d.approval,Version:d.approvedVersion,Dépôt:approval?.reference||'Référence externe à vérifier',
        'Décision antérieure de (j)':approval?days(approval.decisionDate,d.start):'Non déterminé'},approval?null:today)
    }
    case 238:return note('Calendrier de diffusion interne','Utiliser cette version uniquement sur la tranche et la période indiquées.',{
      Tranche:d.phase,Version:d.version,Début:d.start,Fin:d.end||'Non déterminée',
      'Au jour de l’application':today<d.start?'À venir':d.end&&today>d.end?'Échue':'En vigueur'},today<d.start?d.start:d.end)
    case 239:{
      const blocked=state.caseFiles.filter(c=>c.caseType===type&&c.linkedId===id&&c.stage!=='archived'&&c.details.dispute==='Oui')
      const phases=[...new Set(blocked.map(c=>key(c.details.phase)))]
      return note('Périmètre des suspensions','Limiter les restrictions aux tranches signalées.',{
        'Tranches litigieuses':phases.join(', ')||'Aucune','Lots concernés':stock().filter(l=>phases.includes(key(l.phaseCode))).length,
        'Tranche contrôlée':d.phase,'Restriction locale':phases.includes(key(d.phase))?'Oui':'Non'})
    }
    case 240:return note('Annexe des réserves de tranche','Faire constater les reprises avant clôture du procès-verbal.',{
      PV:d.reference,Responsable:d.assigneeName||'Sans objet','Reprises attendues':list(d.pending).length,...numbered('Réserve',list(d.pending))},d.deadline)
    case 241:{
      const codes=review.metrics['Codes simulés sans création']
      check(codes===file.metrics['Codes simulés sans création'],'La numérotation a changé depuis le visa.',409)
      const pending=records(type).filter(c=>c.id!==file.id&&c.application&&!c.application.closed&&c.originEx==='EX241'&&same(c.details.prefix,d.prefix))
      const used=new Set(pending.flatMap(c=>c.application.result.values.Codes.split(', ')))
      check(!codes.split(', ').some(n=>used.has(n)),'Une proposition appliquée utilise déjà ces codes.',409)
      return task('Bon de numérotation prévisionnel','Contrôler les codes proposés avant création séparée des lots.',{
        Codes:codes,'Numéros sautés':Number(codes.split('-').at(-1))-d.first+1-d.count,'Surface (m²)':round(d.count*d.size),'Lots créés':0})
    }
    case 247:return note('Marge de façade utile','Reporter la marge mesurée pour l’usage demandé.',{
      Usage:d.requested,Lot:label(row),'Marge (m)':round(d.width-d.minimum),Façade:d.frontage})
    case 249:case 250:{
      const allocation=code===249?'Compensation':'Partenaire'
      check(d.allocation===allocation,'La destination doit correspondre à cette activité.')
      return note('Fiche d’affectation · '+allocation,'Écarter l’offre publique pendant la durée de l’affectation visée.',{
        Lot:label(row),Bénéficiaire:d.partner,Début:d.start,Fin:d.end||'Sans terme','Active à l’application':d.start<=today&&(!d.end||d.end>=today)?'Oui':'Non'},d.start>today?d.start:d.end)
    }
    case 253:{
      const inputs=[row,...list(d.others).map(n=>stock().find(l=>same(l.number,n)&&same(l.blockCode,row.blockCode)))]
      const proposed=sum(list(d.output),decimal)
      return task('Bordereau de rapprochement des lots','Contrôler le regroupement avant toute modification cadastrale.',{
        'Sources (m²)':round(sum(inputs,l=>l.area)),'Cible (m²)':proposed,...numbered('Origine',inputs.map(l=>label(l)+' · '+round(l.area*100/proposed)+' %'))})
    }
    case 254:return note('Suivi du verrou de division','Vérifier de nouveau les engagements avant exécution séparée.',{
      Lot:label(row),Promesse:d.commitment||'À vérifier',Opération:d.change,'Enfants proposés':list(d.children).length,'Stock modifié':'Non'})
    case 256:case 257:{
      const rate=d.frontage==='Double'?(d.cornerRate??d.rate):d.rate
      const price=Math.round(rate*row.area)
      return note(code===256?'Proposition de prix par façade':'Historique de grille','Conserver le prix contractuel et soumettre la grille avant tout changement de prix.',{
        'Tarif retenu (FCFA/m²)':rate,'Proposition (FCFA)':price,'Écart au stock (FCFA)':price-row.price,
        'Prix conservé (FCFA)':row.price,Début:d.rateFrom||d.start,Fin:d.rateTo||'Non définie'},d.rateTo)
    }
    case 259:{
      const block=stock().filter(l=>same(l.blockCode,d.prefix)),counts={}
      for(const l of block)counts[l.status]=(counts[l.status]||0)+1
      return note('Inventaire de l’îlot '+d.prefix,'Stock actif hors simulation et hors lots retirés.',{
        Total:block.length,Disponible:0,Réservé:0,Vendu:0,...counts,'Disponibilité (%)':block.length?round((counts.Disponible||0)*100/block.length):0})
    }
    case 261:case 262:case 263:case 264:case 272:{
      const rows=details(type,true).filter(x=>same(x.section,d.section)&&x.work===d.work)
      const measured=sum(rows,x=>x.measured),accepted=sum(rows,x=>x.validated)
      if(code===261){
        const lots=d.lots.split(',').map(k=>stock().find(l=>same(label(l),k)||same(l.number,k)))
        return note('Table de desserte','Repérer les unités du tronçon pour le suivi des interventions.',{
          Tronçon:d.section,'Surface desservie (m²)':round(sum(lots,l=>l.area)),...numbered('Lot',lots.map(l=>label(l)+' · nº '+l.id))})
      }
      const unit={'Débroussaillage':'m²',Terrassement:'m³',Voirie:'m'}[d.work]
      if(code===272)return note('Suivi des travaux supplémentaires','Rapprocher le dépassement et son ordre de service sans déclencher de paiement.',{
        Tronçon:d.section,Ordre:d.order||'Sans objet',Visa:d.visa||'Sans objet',Unité:unit,'Dépassement mesuré':round(Math.max(0,measured-d.planned)),
        'Dépassement validé':round(Math.max(0,accepted-d.planned))})
      check(d.work===({262:'Débroussaillage',263:'Terrassement',264:'Voirie'})[code],'Poste incompatible avec cette activité.')
      return note('Avancement · '+d.work,'Suivre le reliquat et les écarts des attachements distincts.',{
        Tronçon:d.section,Attachements:rows.length,Unité:unit,Mesuré:round(measured),Validé:round(accepted),
        'À contrôler':round(measured-accepted),'Reste à mesurer':round(Math.max(0,d.planned-measured)),'Achèvement validé (%)':round(100*accepted/d.planned)})
    }
    case 265:case 276:{
      const open=d.defect&&!d.cleared
      return note(code===265?'Intervention de drainage':'Annexe de réception provisoire',open?'Programmer une reprise et un contrôle contradictoire.':'Classer le constat de réception.',{
        Tronçon:d.section,Défaut:d.defect||'Aucun',Réception:d.received,'Réserves ouvertes':open?1:0,'Ancienneté (j)':days(d.received,d.cleared||today)},open?today:null)
    }
    case 277:{
      check(d.cleared&&d.proof&&d.defect,'Levée datée et justifiée requise.')
      return note('Bordereau de levée de réserve','Rapprocher le constat de reprise et la réserve initiale.',{
        Tronçon:d.section,Réserve:d.defect,Justificatif:d.proof,Levée:d.cleared,'Délai de levée (j)':days(d.received,d.cleared)})
    }
    case 266:case 267:{
      const water=code===266,status=water?d.water:d.power,ready=status===(water?'Branchement individuel':'En service')
      return note(water?'Raccordement à l’eau':'Mise en service électrique',ready?'Archiver le constat.':water?'Obtenir une preuve de raccordement individuel.':'Demander un constat de mise sous tension.',{
        Tronçon:d.section,Constat:status,'Service individuel constaté':ready?'Oui':'Non'},ready?null:today)
    }
    case 268:{
      const date=d.effective>today?d.effective:today
      const routes=globalThis.logisSiteRoutes(state.caseFiles,id,date)
      return note('Consignes d’accès au chantier','Distribuer les seuls itinéraires ouverts à la date indiquée.',{
        Date:date,Chemin:d.code,'Accès disponibles':routes.length,...numbered('Accès',routes.map(x=>x.code+' · '+x.route))},d.effective>today?date:null)
    }
    case 269:{
      const tasks=new Map(details().map(x=>[key(x.task),x]))
      const chain=[d]
      while(chain[0].depends){
        const prev=tasks.get(key(chain[0].depends))
        check(prev&&!chain.includes(prev),'Un prédécesseur doit être visé et non circulaire.')
        chain.unshift(prev)
      }
      return task('Ordre de lancement','Vérifier la fin des prédécesseurs avant démarrage.',{
        Séquence:chain.map(x=>x.task).join(' → '),'Prédécesseurs à vérifier':chain.length-1,'Retard de la chaîne (j)':sum(chain,x=>x.weather+x.other)})
    }
    case 270:return task('Révision du planning','Justifier les jours d’arrêt avant tout report de date contractuelle.',{
      Tâche:d.task,'Météo (j)':d.weather,'Autres (j)':d.other,'Report à examiner (j)':d.weather+d.other,'Part météo (%)':round(100*d.weather/(d.weather+d.other||1))})
    case 271:{
      const quoted=d.priceA!=null&&d.priceB!=null
      const total=p=>p==null?'Non chiffré':Math.round(p*d.quantity)
      return note('Comparatif normalisé',quoted?'Examiner la conformité technique avant attribution.':'Demander le chiffrage manquant avant classement.',{
        Poste:d.item,'A (FCFA)':total(d.priceA),'B (FCFA)':total(d.priceB),Classement:!quoted?'Suspendu':total(d.priceA)===total(d.priceB)?'Égalité':d.priceA<d.priceB?'A':'B'},quoted?null:today)
    }
    case 273:case 274:case 278:{
      const source=code===278?details('sitePayment',true).find(x=>same(x.contract,d.contract)&&same(x.reference,d.reference)):d
      check(source,'Situation à rapprocher introuvable.')
      if(code!==278){
        const current=details(type,true).filter(x=>same(x.contract,d.contract))
        check(current.every(x=>x.gross<=d.gross&&x.paid<=d.paid),'Une situation plus avancée existe pour ce marché.',409)
      }
      const retained=Math.round(source.gross*source.rate/100)
      if(code===278)return task('Bon unique de libération à contrôler','Rapprocher le visa et la retenue avant règlement séparé.',{
        Identifiant:[id,d.contract,d.reference].join(' / '),Visa:d.visa,'Montant à libérer (FCFA)':retained,'Versement effectué':'Non'})
      return task(code===273?'État du payable':'Décompte de retenue','Rapprocher cette situation cumulée avec la trésorerie avant tout versement.',{
        Marché:d.contract,Clause:d.clause||'Aucune','Retenue (FCFA)':retained,'Acquis net (FCFA)':d.gross-retained,
        'Réglé (FCFA)':d.paid,'Reste payable (FCFA)':d.gross-retained-d.paid})
    }
    case 275:case 279:{
      const lots=stock().sort((a,b)=>a.id-b.id)
      const direct=new Map(list(d.directCosts).map(x=>x.split(':').map(Number)))
      const area=sum(lots,l=>l.area)
      const values={Facture:d.invoice}
      let covered=0,allocated=0,cost=0
      for(const l of lots){
        covered+=l.area
        const cumul=Math.round(d.amount*covered/area)
        const portion=cumul-allocated,total=portion+(direct.get(l.id)||0)
        const k=label(l)+' · nº '+l.id
        values['Commun (FCFA) · '+k]=portion
        if(code===279)values['Revient (FCFA) · '+k]=total
        allocated=cumul
        cost+=total
      }
      check(allocated===d.amount&&Number.isSafeInteger(cost),'Ventilation incohérente ou montant excessif.')
      return note(code===275?'Bordereau de répartition':'Fiche de revient par lot','Ventilation de cette facture sans écriture comptable.',{
        ...values,'Total commun (FCFA)':allocated,'Total direct (FCFA)':cost-allocated,'Coût global (FCFA)':cost})
    }
    default:check(false,'Activité hors du périmètre foncier.')
  }
}
