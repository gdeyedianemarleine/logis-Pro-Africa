import {rentDue} from './rent-due.mjs'
import {blockedByLand} from './automation-land.mjs'
// EX441–500. Effets des dossiers sur visa. Les états publics du registre ne
// reprennent ni identités, ni messages libres, ni casiers, ni contenu des scans.
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
const key=v=>String(v??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
const compact=v=>key(v).replace(/\s/g,'')
const split=v=>String(v??'').split(/[;,\n]/).map(key).filter(Boolean)
const approved=f=>f.stage==='approved'||(f.stage==='archived'&&f.approvedBy)
const money=n=>n.toLocaleString('fr-FR')+' FCFA'
const rate=(n,total)=>total?(100*n/total).toLocaleString('fr-FR',{maximumFractionDigits:2})+' %':'Non applicable'
const report=(title,summary,values,due)=>({title,summary,values,...(due?{due}:{})})
const maxDate=(a,b)=>a>b?a:b
const minDate=(a,b)=>a<b?a:b

// Utiliser les échéances réelles, même sur les mois incomplets. Les promesses
// sont un indicateur séparé et ne viennent jamais réduire les loyers exigibles.
function rentReport(state,start,end,at,forecast,check){
  const refused=new Set(state.caseFiles.filter(f=>approved(f)&&f.caseType==='checkDeposit'&&
    f.details.result==='Rejeté'&&f.details.date<=at).map(f=>f.linkedId))
  const paid=new Map()
  for(const p of state.payments){
    if(p.date>at||refused.has(p.id)||p.rejectedAt&&p.rejectedAt<=at)continue
    const k=p.leaseId+'/'+p.month
    paid.set(k,(paid.get(k)||0)+p.amount)
  }
  const buckets=[0,0,0]
  const remaining=new Set()
  let due=0,covered=0,first=null
  for(let m=start.slice(0,7);m<=end.slice(0,7);){
    for(const l of state.leases){
      if(m<l.start.slice(0,7)||m>l.end.slice(0,7))continue
      const date=minDate(l.end,maxDate(l.start,m+'-'+String(l.dueDay).padStart(2,'0')))
      if(date<start||date>end)continue
      const amount=rentDue(state,l,m)
      const credited=Math.min(amount,paid.get(l.id+'/'+m)||0)
      due+=amount
      covered+=credited
      if(credited===amount)continue
      buckets[Math.floor(days(start,date)/30)]+=amount-credited
      remaining.add(l.id)
      if(!first||date<first)first=date
    }
    if(m===end.slice(0,7))break
    m=shift(m+'-28',4).slice(0,7)
  }
  check(Number.isSafeInteger(due)&&Number.isSafeInteger(covered),'Cumul des échéances hors limites.',409)
  if(!forecast)return report('Revue des impayés du mois',!due?'Aucun terme exigible. Exclure cette période des moyennes.':
    remaining.size?'Rapprocher les reçus des baux restant à solder.':'Toutes les échéances de la période sont couvertes.',
    {'Taux à la date demandée':rate(covered,due),'Baux à rapprocher':remaining.size,'Solde mensuel':money(due-covered),
      'Premier terme à solder':first||'Aucun'},remaining.size?at:undefined)
  const pledges=state.recoveries.filter(r=>r.status==='Promesse'&&r.promisedDate>=start&&r.promisedDate<=end)
  return report('Plan de trésorerie sur trois périodes de 30 jours','Les promesses restent à confirmer séparément. Les montants attendus excluent les paiements déjà reçus.',
    {'Jours 1 à 30':money(buckets[0]),'Jours 31 à 60':money(buckets[1]),'Jours 61 à 90':money(buckets[2]),
      'Baux à suivre':remaining.size,'Total attendu':money(due-covered),'Promesses à contrôler':pledges.length,
      'Promesses hors total':money(pledges.reduce((s,r)=>s+BigInt(r.promisedAmount||0),0n))},first)
}

// Aucune référence de litige commune aux deux formulaires. Un même dossier
// ne compte qu’une fois. Plusieurs dossiers exigent un rapprochement humain.
export function termBalance(state,lease,term,metrics,current,check,today){
  const month=term.slice(0,7)
  const read=k=>Number(String(metrics[k]).replace(/\s|FCFA/g,''))
  const due=rentDue(state,lease,month)
  const principal=read('Loyer exigible hors charges')
  const remaining=read('Reste dû')
  const pending=read('Dont en attente de rapprochement')
  check([principal,due,remaining,pending].every(x=>Number.isSafeInteger(x)&&x>=0)&&
    due===principal&&remaining<=due,'Solde de loyer incohérent. Recontrôlez le terme visé.',409)
  const reservations=new Map()
  for(const f of state.caseFiles){
    if(f.stage!=='approved'||!f.application?.automation||f.application.closed||f.linkedId!==lease.id||
       !['disputedRent','friendlyReminder'].includes(f.caseType)||f.details.term.slice(0,7)!==month||!f.details.disputed)continue
    reservations.set(f.id,f.details.disputed)
  }
  if(current?.details.disputed)reservations.set(current.id,current.details.disputed)
  const ambiguous=reservations.size>1&&remaining>0
  const held=ambiguous?0:Math.min(remaining,reservations.values().next().value||0)
  const available=ambiguous?0:Math.max(0,remaining-held-pending)
  const balance={remaining,pending,held,ambiguous,net:available,due:metrics['Échéance']}
  if(current?.caseType!=='friendlyReminder')return balance
  const promise=state.caseFiles.filter(f=>f.caseType==='paymentPromise'&&f.linkedId===lease.id&&
    f.stage==='approved'&&f.application?.automation&&!f.application.closed&&f.details.term.slice(0,7)===month)
    .sort((a,b)=>b.details.made.localeCompare(a.details.made)||b.id-a.id)[0]?.details
  if(!promise)return balance
  // Recalculer le reliquat au jour du contrôle, même si la relance a déjà été visée.
  const review=globalThis.caseTools.review(globalThis.caseTools.find('paymentPromise'),{...promise,date:today},
    {record:lease,state,today,stage:'approved'})
  const left=Number(String(review.metrics['Reliquat de la promesse']).replace(/\s|FCFA/g,''))
  check(!review.errors.length&&Number.isSafeInteger(left)&&left>=0,'Recontrôlez la promesse avant relance.',409)
  const promised=Math.min(available,left)
  const waiting=promise.deadline>=today&&promise.deadline>=current.details.scheduled?promised:0
  return {...balance,net:available-waiting,promised,waiting,latePromise:promise.deadline<today?promised:0}
}

export function apply(file,ctx){
  const {today,check,get}=ctx
  const {details:d,linkedId:id,caseType:type,originEx:code}=file
  check(file.stage==='approved'&&file.approvedBy&&file.approvedBy!==file.author&&file.approvedBy!==file.preparedBy,
    'Visa indépendant requis avant application.',409)
  check(['manager','superadmin'].includes(ctx.role)&&ctx.userId,'Direction habilitée requise.',403)
  check(globalThis.logisExCatalog.some(e=>e.id===code&&e.caseType===type),'Activité et contrôle incompatibles.',422)
  const state=typeof ctx.state==='function'?ctx.state():ctx.state
  const list=state.caseFiles
  const history=kind=>list.filter(f=>f.caseType===kind&&approved(f))
  const sameLease=kind=>history(kind).filter(f=>f.linkedId===id)
  const signed=kind=>history(kind).filter(f=>f.stage==='approved')
  const late=date=>Math.max(0,days(date,today))
  const review=(details=d)=>{
    const def=globalThis.caseTools.find(type)
    const result=globalThis.caseTools.review(def,details,{state,record:get(def.link,id),today,id:file.id,
      stage:'approved',nextDate:file.nextDate,scanDigest:ctx.scanDigest})
    check(!result.errors.length,'Dossier à réexaminer. '+result.errors.join(' · '),409)
    return result.metrics
  }
  switch(type){
    case 'saleConflict':{
      const lot=get('lots',id)
      check(lot.status==='Disponible'&&!lot.clientId,'Gel automatique impossible. Examiner les engagements du lot.',409)
      if(!lot.freeze)ctx.mutate('lots',id,{freeze:'Litige',expectedRevision:lot.revision??0})
      const frozen=get('lots',id)
      check(frozen.freeze&&frozen.status==='Disponible','Le gel n’a pas été confirmé.',409)
      return report('Double vente signalée · lot gelé','Comparer les deux titres et faire instruire la levée du gel séparément.',
        {'Gel en vigueur':frozen.freeze,'Signalements liés':sameLease(type).length,'Dossiers à confronter':2,
          'Ancienneté du signalement en jours':late(d.date)},today)
    }
    case 'landDispute':{
      const parcels=d.ids.split(';').map(s=>Number(s.trim())).filter(Boolean).map(n=>get('lots',n))
      check(parcels.length&&parcels.every(p=>p.freeze&&p.developmentId===id&&p.status==='Disponible'),'Le périmètre a changé. Recontrôlez le gel des lots.',409)
      const visit=d.occupation==='Non résolue'
      const segment=code==='EX443'
      return report(visit?'Visite contradictoire à organiser':segment?'Relevé de la limite contestée':'Contrôle du périmètre gelé',
        visit?'Confirmer la présence des parties avant le déplacement.':segment?'Faire relever les deux bornes sur le plan visé.':'Maintenir les parcelles recensées hors des offres commerciales.',
        {'Lots immobilisés':parcels.length,'Surface cumulée en m²':Number(parcels.reduce((s,p)=>s+p.area,0).toFixed(2)),
          'Bornes à vérifier':2,'Plan de travail':'Fiche n° '+file.id,'Visite nécessaire':visit?'Oui':'Non'},visit?d.visit:today)
    }
    case 'friendlyReminder':
    case 'disputedRent':
    case 'paymentPromise':{
      // Rapprochements et rejets peuvent avoir changé entre le visa et la confirmation.
      const metrics=review({...d,date:today,...(type==='disputedRent'?{disputed:0}:{})})
      const number=label=>{
        const raw=String(metrics[label]).replace(/\s/g,'')
        check(/^\d+FCFA$/.test(raw),'Montant de l’échéance indisponible.',409)
        return Number(raw.slice(0,-4))
      }
      const {remaining:debt,held,pending,ambiguous,net:collectible,waiting}=termBalance(state,get('leases',id),d.term,metrics,file,check,today)
      const values={'Terme':d.term.slice(0,7),'Dette rapprochée':money(debt),'Réserve contestée':ambiguous?'Contestations à rapprocher':money(held),
        'Encaissements à pointer':money(pending),'Principal à relancer':money(collectible)}
      if(type==='friendlyReminder'){
        if(waiting)values['En attente de la date promise']=money(waiting)
        const action=!debt?'Annulée':!collectible?'Suspendue':'Programmée'
        return report('Relance amiable · '+action,!debt?'Dette soldée. Écarter ce terme de la relance.':
          collectible?'Recontrôler le solde et le destinataire avant tout envoi.':waiting?'Attendre la date promise avant relance.':'Résoudre les contestations et pointer les encaissements avant de relancer.',
          {...values,'Décision':action},!debt?undefined:collectible?d.scheduled:today)
      }
      if(type==='paymentPromise'){
        const left=Math.min(collectible,number('Reliquat de la promesse'))
        return report('Suivi du paiement promis',ambiguous?'Rapprocher les contestations avant toute relance.':left?(today>d.deadline?'Reprendre contact pour le reliquat seulement.':'Attendre la date convenue avant toute relance.'):
          'Contrôler les reçus et les éventuels règlements en attente avant clôture.',
          {...values,'Promesse encore exigible':money(left),'Part non couverte par la promesse':money(collectible-left),
            'Retard de la promesse en jours':left?late(d.deadline):0},left?d.deadline:pending||ambiguous?today:undefined)
      }
      const age=late(metrics['Échéance'])
      const charges=BigInt(d.legal||0)+BigInt(d.other||0)
      return report(code==='EX458'?'Suivi des frais de justice':'Ventilation du contentieux',ambiguous?'Suspendre les relances et rapprocher les contestations de ce mois.':charges?'Rapprocher séparément les frais de procédure des factures du conseil.':'Affecter le solde au suivi de sa tranche d’ancienneté.',
        {...values,'Retard en jours':debt?age:0,'Tranche actuelle':metrics.Ancienneté,'Frais séparés du loyer':money(charges),
          'Frais rapportés au principal':rate(Number(charges),debt)},debt||charges?today:undefined)
    }
    case 'letterDelivery':{
      review()
      const received=d.result==='Reçu',retry=d.result==='Échec'
      return report(received?'Justificatif de remise à classer':retry?'Remise à renouveler':'Courrier autorisé à préparer',
        received?'Conserver la preuve avec la version autorisée.':retry?'Vérifier les coordonnées et organiser une nouvelle remise.':'Faire contrôler la version finale avant expédition.',
        {'Remise prouvée':received?'Oui':'Non','Nouvelle tentative':retry?'Oui':'Non','Délai depuis contrôle en jours':late(d.date),'Envoi automatique':'Non'},received?undefined:today)
    }
    case 'legalCounsel':{
      const assigned=sameLease(type).filter(f=>key(f.details.mandate)===key(d.mandate))
      return report(d.scope?'Décision à examiner avec le conseil':'Préparer le dossier du conseil',
        d.scope?'Vérifier les délais de recours et le périmètre de l’habilitation avant exécution.':'Constituer un extrait limité au bail et contrôler chaque pièce avant remise.',
        {'Mandats rapprochés':assigned.length,'Décisions consignées':assigned.filter(f=>f.details.scope&&f.details.authority).length,
          'Accès au logiciel accordé':'Non','Audience à venir':sameLease('hearingReview').filter(f=>(f.details.postponed||f.details.hearing)>=today).length},today)
    }
    case 'hearingReview':{
      const day=d.postponed||d.hearing
      return report(d.appeal==='Oui'?'Recours ouvert · conserver le dossier':'Calendrier de comparution',
        d.appeal==='Oui'?'Obtenir la date limite du recours auprès du conseil avant toute clôture.':day<today?'Obtenir le compte rendu de l’audience.':'Préparer les pièces pour la date retenue.',
        {'Date initiale':d.hearing,'Date retenue':day,'Report en jours':days(d.hearing,day),
          'Clôture envisageable':d.appeal==='Non'&&d.close==='Oui'&&d.scope?'Oui':'Non'},d.appeal==='Oui'?today:maxDate(today,day))
    }
    case 'settlementClause':{
      const open=sameLease(type).filter(f=>key(f.details.reference)===key(d.reference)&&!f.details.done)
      const next=open.map(f=>f.details.deadline).sort()[0]
      return report('Revue des engagements du protocole',open.length?'Obtenir la preuve d’exécution des clauses encore en attente.':'Classer les justificatifs de réalisation.',
        {'Clauses ouvertes':open.length,'Clauses échues':open.filter(f=>f.details.deadline<today).length,
          'Retard maximal en jours':next?late(next):0},next)
    }
    case 'evidenceHold':{
      const match=history(type).filter(f=>d.targetScan?f.details.targetScan===d.targetScan:
        !f.details.targetScan&&f.linkedId===id&&compact(f.details.proof)===compact(d.proof))
      const ref=f=>JSON.stringify([f.linkedId,compact(f.details.proof),compact(f.details.reference)])
      const released=new Set(match.filter(f=>f.details.action==='Mainlevée'&&f.approvedBy!==f.author&&f.approvedBy!==f.preparedBy).map(ref))
      const open=match.filter(f=>f.details.action==='Opposition'&&!released.has(ref(f)))
      return report(open.length?'Conservation de preuve maintenue':'Réexamen des conditions de conservation',
        open.length?'Ne pas détruire la pièce. Examiner chaque opposition encore active.':'Contrôler les autres obligations de conservation avant toute décision.',
        {'Oppositions actives':open.length,'Baux encore concernés':new Set(open.map(f=>f.linkedId)).size,
          'Mainlevées distinctes':released.size,'Pièce supprimée':'Non'},today)
    }
    case 'litigationReopen':{
      const initial=get('caseFiles',d.original)
      check(initial.stage==='archived'&&initial.approvedBy&&initial.linkedId===id,'Archive contentieuse à contrôler.',409)
      return report('Nouvelle instruction du litige','Reprendre les actes et échéances depuis le dossier clos. Conserver la première décision.',
        {'Archive interne':initial.id,'Nouvelle instruction':file.id,'Révision de clôture':initial.revision,
          'Jours depuis la clôture':late(initial.history.at(-1).stamp.slice(0,10))},today)
    }
    case 'documentReview':{
      const required={Vente:['Titre','Acte de vente'],Bail:['Bail','État des lieux'],Mandat:['Mandat']}[d.operation]
      const received=new Set(split(d.received))
      const expected=new Set([...required.map(key),...split(d.extra)])
      check([...expected].every(k=>received.has(k))&&d.control==='Accepté'&&(d.ocr!=='Incertaine'||d.confirmedBy),'Dossier à compléter avant classement.',409)
      return report('Classement des pièces · '+d.operation,'Réserver les documents excédentaires à une revue séparée avant tout partage.',
        {'Pièces de base':required.join(' et '),'Pièces obligatoires':expected.size,'Hors liste':received.size-expected.size,
          'Référence contrôlée manuellement':d.ocr==='Incertaine'?'Oui':'Non requise'},received.size>expected.size?today:undefined)
    }
    case 'documentPacket':{
      const pages=d.pages.split(' '),hashes=d.hashes.split(' ')
      check(ctx.scanDigest&&pages.length===hashes.length&&pages.every((p,i)=>ctx.scanDigest(Number(p.slice(0,-1)),p.endsWith('R')?'image':'backImage')===hashes[i]),
        'Une face est absente ou différente de la pièce visée.',409)
      const versions=sameLease(type).filter(f=>key(f.details.reference)===key(d.reference))
      const current=Math.max(...versions.map(f=>f.details.version))
      const copies=history(type).filter(f=>f.id!==file.id&&f.details.hashes.split(' ').some(h=>hashes.includes(h)))
      const sequence=pages.map((p,i)=>(i+1)+' '+(p.endsWith('R')?'recto':'verso')).join(' · ')
      return report(current===d.version?'Inventaire de la version courante':'Inventaire d’une version antérieure',
        current===d.version?'Empreintes relues sur les originaux. Conserver l’ordre du bordereau interne.':'Écarter cette version des remises et consulter la version la plus récente.',
        {'Ordre vérifié':sequence,'Faces relues':pages.length,'Scans distincts':new Set(pages.map(p=>p.slice(0,-1))).size,
          'Versions conservées':versions.length,'Dernière version':current,'Dossiers réutilisant une face':copies.length,
          'Réception en ligne contrôlée':d.source==='Réception en ligne'&&d.inspection==='Contrôlé'?'Oui':'Sans objet'})
    }
    case 'originalVault':
    case 'originalLoan':{
      const loans=globalThis.logisLoans(list,today).filter(l=>l.client===id&&key(l.reference)===key(d.reference))
      const pending=loans.filter(l=>!l.returned)
      const due=pending[0]?.due
      return report(type==='originalVault'?'Inventaire des originaux en dépôt':'Suivi de restitution de l’original',
        due?'Obtenir un accusé de retour et contrôler l’état de la pièce.':'Contrôler la présence physique et rapprocher le registre des retours.',
        {'Prêts enregistrés':loans.length,'Restitutions constatées':loans.length-pending.length,
          'À récupérer':pending.length,'Retour attendu':due||'Aucun','Retard en jours':due?late(due):0},due|| (type==='originalVault'?today:undefined))
    }
    case 'privacyAccess':
      check(d.checked&&d.agent&&d.redacted==='Oui','Identité ou expurgation à vérifier.',409)
      return report('Traçabilité du droit d’accès',d.released?'Archiver la preuve de remise dans le dossier habilité.':'Recueillir la preuve de remise après contrôle du destinataire.',
        {'Instruction en jours':days(d.request,d.checked),'Délai après vérification en jours':days(d.checked,d.released||today),
          'Remise constatée':d.released?'Oui':'Non','Envoi effectué par le registre':'Non'},d.released?undefined:today)
    case 'retentionReview':{
      const deadline=shift(d.since,d.duration)
      const holds=list.filter(f=>f.caseType===type&&['review','approved'].includes(f.stage)&&f.details.hold==='Oui'&&
        (key(f.details.category)===key(d.category)||['TOUT','TOUS','TOUTES'].includes(key(f.details.category))))
      return report('Calendrier de conservation',holds.length?'Examiner le maintien des obligations avant révision.':
        deadline>today?'Conserver la catégorie jusqu’à son réexamen.':'Échéance atteinte. Vérifier les obligations et les preuves avant tout traitement distinct.',
        {'Réexamen théorique':deadline,'Jours restants':Math.max(0,days(today,deadline)),'Obligations signalées':holds.length,
          'Suppression effectuée':'Non'},holds.length?today:maxDate(deadline,today))
    }
    case 'privacyIncident':{
      const events=history(type).filter(f=>key(f.details.incident)===key(d.incident)).map(f=>Date.parse(f.details.date+'T'+f.details.time+'Z'))
      return report('Chronologie des mesures de protection','Vérifier les mesures restantes et documenter la résolution sans reproduire le contenu des pièces.',
        {'Interventions enregistrées':events.length,'Première réponse en minutes':(Math.min(...events)-Date.parse(d.event+'T'+d.eventTime+'Z'))/60000,
          'Durée des interventions en minutes':(Math.max(...events)-Math.min(...events))/60000},today)
    }
    case 'migrationInventory':{
      review()
      return report('Bordereau de reprise des registres','Conserver les justificatifs des doublons avec le rapprochement des volumes.',
        {'Registres rapprochés':split(d.expected).length,'Lignes justifiées':d.imported+d.duplicates,
          'Part importée':rate(d.imported,d.rows),'Taux de doublons':rate(d.duplicates,d.rows)},d.duplicates?today:undefined)
    }
    case 'legacyOwner':{
      review()
      const aliases=sameLease(type).filter(f=>key(f.details.registry)===key(d.registry))
      return report('Index des anciennes références','Retrouver la correspondance sur la fiche habilitée. Conserver la graphie du registre source.',
        {'Fiche de correspondance':file.id,'Longueur de la clé':d.legacy.length,'Zéros initiaux':d.legacy.match(/^0*/)[0].length,
          'Correspondances sur ce propriétaire':aliases.length})
    }
    case 'migrationReplay':{
      const entries=split(d.rows)
      const known=new Set(split(d.done))
      for(const f of [...history(type),...history('legacyOwner')]){
        if(key(f.details.registry)!==key(d.registry))continue
        if(f.caseType==='legacyOwner')known.add(key(f.details.legacy))
        else for(const token of split(f.details.done))known.add(token)
      }
      const positions=[]
      entries.forEach((token,i)=>{if(!known.has(token)){positions.push(i+1);known.add(token)}})
      return report('Plan de reprise par position','Reprendre uniquement les positions indiquées dans la liste contrôlée. Les identifiants restent dans la fiche source.',
        {'Positions à reprendre':positions.slice(0,40).join(', ')||'Aucune','À traiter':positions.length,
          'Positions non affichées':Math.max(0,positions.length-40),'Lignes à ignorer':entries.length-positions.length},positions.length?today:undefined)
    }
    case 'migrationBalance':{
      const adjusted=BigInt(d.before)+BigInt(d.justified||0)
      check(adjusted===BigInt(d.after)&&(!d.justified||d.reason),'Un écart de reprise reste à justifier.',409)
      return report('Contrôle des écritures de reprise','Conserver le rapprochement à la date commune avant toute bascule distincte.',
        {'Solde source corrigé':money(adjusted),'Correction documentée':money(d.justified||0),
          'Jours depuis arrêté':late(d.cutoff),'Bascule effectuée':'Non'},d.justified?today:undefined)
    }
    case 'restoreCheck':{
      review()
      const files=get('properties',id).attachments||[]
      const sizes=files.map(a=>Buffer.from(a.image.split(',')[1],'base64').length)
      check(sizes.length&&sizes.every(n=>n>0),'Pièce restaurée vide.',409)
      return report('Contrôle de relecture des pièces restaurées','Rapprocher les tailles décodées avec les originaux conservés avant la reprise.',
        {'Fichiers relus':sizes.length,'Volume décodé en octets':sizes.reduce((s,n)=>s+n,0),
          'Contenus distincts':new Set(files.map(a=>a.image.split(',')[1])).size,'Pièces à ouvrir':sizes.length-d.opened})
    }
    case 'conflictReview':{
      review()
      const target=d.choice==='Locale'?d.local:d.choice==='Distante'?d.remote:d.merged
      return report('Instruction de résolution du conflit','Recontrôler la révision distante sur le poste à synchroniser. La décision ne remplace aucune donnée distante.',
        {'Choix visé':d.choice,'Caractères de la solution':target.length,'Écart de longueur avec le serveur':target.length-d.remote.length,
          'Intervention sur le poste':target===d.remote?'Retenir le serveur':'Comparer avant transmission'},today)
    }
    case 'syncAnomaly':{
      const recent=new Map()
      for(const f of history(type).sort((a,b)=>a.id-b.id))recent.set(JSON.stringify([key(f.details.device),key(f.details.operation)]),f)
      const open=[...recent.values()].filter(f=>!f.details.fixed).sort((a,b)=>a.details.since.localeCompare(b.details.since)||a.id-b.id)
      return report('File de reprise priorisée',open.length?'Traiter en premier le dossier le plus ancien puis contrôler sa confirmation sur le poste.':'Toutes les opérations inventoriées ont été traitées.',
        {'Prochain dossier':open[0]?.id||'Aucun','Postes concernés':new Set(open.map(f=>key(f.details.device))).size,
          'Opérations en attente':open.length,'Âge en jours':open.length?late(open[0].details.since):0},open.length?today:undefined)
    }
    case 'marketableStock':{
      const lots=state.lots.filter(l=>l.developmentId===id&&l.status!=='Inactif'&&(d.scope!=='Phase'||key(l.phaseCode)===key(d.phase)))
      const blocked=ctx.geoBlocked?.(lots.map(l=>l.id))||new Set()
      const project=get('developments',id)
      const available=lots.filter(l=>l.status==='Disponible'&&!l.freeze&&!blocked.has(l.id)&&!blockedByLand(l,{state,today,get})&&
        !globalThis.logisLand.reasons(project,l,state.mandates,today).length&&!globalThis.logisOptionLock({...l,clientId:null},list,today).length)
      return report('Contrôle du stock avant publication','Recontrôler chaque fiche et ses engagements lors de la réservation.',
        {'Périmètre actif':lots.length,'Lots mobilisables':available.length,'Exclus sans double décompte':lots.length-available.length,
          'Surface mobilisable en m²':Number(available.reduce((s,l)=>s+l.area,0).toFixed(2)),
          'Valeur mobilisable':money(available.reduce((s,l)=>s+BigInt(l.price),0n))})
    }
    case 'salesVelocity':{
      const lots=new Map(state.lots.filter(l=>l.developmentId===id).map(l=>[l.id,l]))
      const within=t=>t>=d.start&&t<=d.end
      const sold=new Set(signed('deedClosing').filter(f=>f.details.act&&within(f.details.signature)&&
        lots.get(f.linkedId)?.status==='Vendu'&&lots.get(f.linkedId)?.clientId===f.details.buyer).map(f=>f.linkedId))
      const requests=signed('salesCancellation').filter(f=>lots.has(f.linkedId)&&within(f.details.date))
      return report('Cadence des actes et demandes d’annulation','Examiner les demandes en attente séparément. Elles ne libèrent aucun lot et ne réduisent pas les ventes confirmées.',
        {'Lots avec acte':sold.size,'Demandes à contrôler':requests.length,'Jours par vente':sold.size?Number(((days(d.start,d.end)+1)/sold.size).toFixed(2)):'Non applicable',
          'Prix cumulés des lots avec acte':money([...sold].reduce((s,n)=>s+BigInt(lots.get(n).price),0n))},requests.length?today:undefined)
    }
    case 'transferDuration':{
      const lots=new Set(state.lots.filter(l=>l.developmentId===id).map(l=>l.id))
      const last=new Map()
      for(const f of signed('urbanDeed').sort((a,b)=>a.id-b.id)){
        const x=f.details
        if(lots.has(f.linkedId)&&x.issued>=d.start&&x.issued<=d.end)last.set(f.linkedId+'/'+key(x.reference),f)
      }
      const pending=[],closed=[]
      for(const f of last.values()){
        const x=f.details
        if(x.publication==='Accomplie'&&x.confirmed>=x.issued&&x.confirmed<=today)closed.push(days(x.issued,x.confirmed))
        else pending.push(f)
      }
      pending.sort((a,b)=>a.details.issued.localeCompare(b.details.issued))
      return report('Suivi des mutations non confirmées',pending.length?'Relancer le dossier ouvert le plus ancien.':'Aucune formalité ouverte dans la période.',
        {'Mutations closes':closed.length,'Délai moyen en jours':closed.length?Number((closed.reduce((s,n)=>s+n,0)/closed.length).toFixed(1)):'Non applicable',
          'Dossiers à relancer':pending.length,'Dossier prioritaire':pending[0]?.id||'Aucun',
          'Ancienneté maximale en jours':pending.length?late(pending[0].details.issued):0},pending.length?today:undefined)
    }
    case 'rentCollection':return rentReport(state,d.cutoff.slice(0,7)+'-01',d.cutoff,d.cutoff,false,check)
    case 'rentForecast':return rentReport(state,d.start,shift(d.start,89),today,true,check)
    case 'branchComparison':{
      const records=history('branchActivity').map(f=>f.details).filter(r=>r.date>=d.start&&r.date<=d.end&&key(r.sector)===key(d.sector))
      const series=name=>new Map(records.filter(r=>key(r.entity)===key(name)).map(r=>[r.date,BigInt(r.amount)]))
      const a=series(d.a),b=series(d.b)
      const daysBoth=[...a.keys()].filter(day=>b.has(day))
      check(daysBoth.length,'Aucune journée commune.',409)
      const delta=daysBoth.reduce((s,day)=>s+a.get(day)-b.get(day),0n)
      return report('Écart journalier entre antennes','La comparaison porte uniquement sur les journées renseignées par les deux établissements.',
        {'Jours retenus':daysBoth.length,'Couverture de la période':rate(daysBoth.length,days(d.start,d.end)+1),
          'Écart total A moins B':money(delta),'Écart moyen en FCFA entiers':money(delta/BigInt(daysBoth.length)),
          'Jours où A dépasse B':daysBoth.filter(day=>a.get(day)>b.get(day)).length})
    }
    default:throw Object.assign(Error('Aucune application pour ce contrôle.'),{status:422})
  }
}
