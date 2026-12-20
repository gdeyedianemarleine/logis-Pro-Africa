import {rentDue} from './rent-due.mjs'
import {blockedByLand} from './automation-land.mjs'
import {termBalance} from './effects-offline.mjs'
// Les sorties exportables ne contiennent ni saisies libres, ni numéros de pièces.
// Les interdictions sont réévaluées depuis l'état courant et non depuis l'export.
const day=86400000
const distance=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/day)
const shift=(date,n)=>new Date(Date.parse(date)+day*n).toISOString().slice(0,10)
const fold=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
const compact=s=>fold(s).replace(/\s/g,'')
const split=s=>String(s||'').split(/[,;\n]/).map(fold).filter(Boolean)
const approved=f=>f.stage==='approved'||(f.stage==='archived'&&f.approvedBy)
const open=f=>f.stage==='approved'&&f.application?.automation&&!f.application.closed
const money=s=>Number(String(s).replace(/\s|FCFA/g,''))
const percent=(num,den)=>den?Number((100*num/den).toFixed(2)):'Non applicable'
const item=(label,value,extra)=>({label,value,...extra})
function book(register,entries){
  const rows=entries.slice(0,40)
  if(entries.length>40)rows.push(item('Autres lignes du registre',entries.length-40))
  return {register,entries:rows.length?rows:[item('Aucune ligne sur la période',0)]}
}
function activeHolds(files,scan,linkedId,proof){
  const matches=files.filter(f=>approved(f)&&f.caseType==='evidenceHold'&&(scan?f.details.targetScan===scan:
    !f.details.targetScan&&f.linkedId===linkedId&&compact(f.details.proof)===compact(proof)))
  const k=f=>JSON.stringify([f.linkedId,compact(f.details.proof),compact(f.details.reference)])
  const lifted=new Set(matches.filter(f=>f.details.action==='Mainlevée'&&f.approvedBy&&f.approvedBy!==f.author&&
    f.approvedBy!==f.preparedBy).map(k))
  return matches.filter(f=>f.details.action==='Opposition'&&!lifted.has(k(f)))
}
function principal(ctx,id,term,file){
  const {state,today,check}=ctx
  const record=ctx.get('leases',id)
  const {metrics,errors}=globalThis.caseTools.review(globalThis.caseTools.find('friendlyReminder'),
    {term,scheduled:today},{record,state,today,stage:'approved'})
  check(!errors.length,'Vérifiez le mois de loyer et les encaissements.',409)
  return termBalance(state,record,term,metrics,file,check,today)
}

export function guard(kind,row,old,ctx){
  if(!row||!['lots','caseFiles'].includes(kind))return
  const {check}=ctx
  if(kind==='lots'){
    if(!old?.freeze||(row.freeze===old.freeze&&row.developmentId===old.developmentId))return
    check(!ctx.state.caseFiles.some(f=>open(f)&&f.caseType==='landDispute'&&f.linkedId===old.developmentId&&
      split(f.details.ids).some(x=>Number(x)===old.id)),'Un périmètre contesté reste en suivi. Instruisez la levée avant de modifier le gel.',409)
    return
  }
  if(!['review','approved'].includes(row.stage))return
  const files=ctx.state.caseFiles
  const d=row.details
  const related=files.filter(f=>f.id!==row.id&&open(f)&&f.linkedId===row.linkedId)
  consumeFollowup(row,ctx,related,files)
  if(row.caseType==='paymentPromise'&&d.term&&related.some(f=>['friendlyReminder','disputedRent'].includes(f.caseType)&&
    f.details.term.slice(0,7)===d.term.slice(0,7))){
    const p=principal(ctx,row.linkedId,d.term)
    check(!p.ambiguous,'Plusieurs contestations du même terme restent à rapprocher avant de valider la promesse.',409)
    check(money(row.metrics?.['Reliquat de la promesse']??d.amount)<=p.net,'Promesse supérieure au solde non contesté après encaissements. Rapprochez le terme.',409)
  }
  if(row.caseType==='hearingReview'&&d.close==='Oui'){
    check(!related.some(f=>f.caseType==='hearingReview'&&f.details.appeal==='Oui'&&compact(f.details.reference)===compact(d.reference)),
      'Un recours antérieur reste ouvert sur ce dossier. Documentez son issue avant clôture.',409)
  }
  if(row.caseType==='retentionReview'&&d.action==='Purger un scan'&&d.targetScan){
    check(!activeHolds(files,d.targetScan).length,'Une opposition active protège cette pièce. Nouvelle demande de purge interdite.',409)
  }

}

// Les calculs suivants sont intégrés à la nouvelle fiche en revue puis refaits au
// visa. Les données libres, justificatifs et identités du dossier source restent privés.
function consumeFollowup(row,ctx,related,files){
  const {caseType:t,linkedId:id,details:d,metrics:m}=row
  const {today,check}=ctx
  const same=(kind,match=()=>true)=>related.filter(f=>f.caseType===kind&&match(f.details)).sort((a,b)=>b.id-a.id)
  const ref=x=>compact(x.reference)===compact(d.reference)
  const last=same(t)[0]
  const latest=(kind,match)=>same(kind,match)[0]?.details
  const francs=n=>n.toLocaleString('fr-FR')+' FCFA'
  switch(t){
    case 'friendlyReminder':{
      const term=x=>x.term.slice(0,7)===d.term.slice(0,7)
      const promises=same('paymentPromise',term)
      if(!promises.length&&!same('disputedRent',term).length&&!same(t,term).length)return
      const p=principal(ctx,id,d.term,row)
      m['Montant à relancer']=francs(p.net)
      if(!p.net)m.Relance=p.remaining?'Suspendue, rapprochement requis':'Annulée, dette soldée'
      if(p.promised!==undefined){
        m['Dernière promesse à pointer']=francs(p.promised)
        m['Promesse en retard']=francs(p.latePromise)
        if(!p.net&&p.waiting)m.Relance='Attendre la date promise'
      }
      break
    }
    case 'letterDelivery':{
      const prior=latest(t,ref)
      if(!prior)return
      m['Délai depuis le dernier contrôle (jours)']=distance(prior.date,d.date)
      m['Remise après échec']=prior.result==='Échec'&&d.result==='Reçu'?'Oui':'Non'
      check(!(prior.result==='Reçu'&&d.result==='Reçu'&&compact(d.proof)===compact(prior.proof)&&d.proof),
        'La même preuve de remise figure déjà sur ce courrier.',409)
      break
    }
    case 'hearingReview':{
      const counsel=same('legalCounsel',ref)
      if(counsel.length){
        m['Mandats liés']=new Set(counsel.map(f=>compact(f.details.mandate))).size
        m['Décisions habilitées']=counsel.filter(f=>f.details.authority&&f.details.scope).length
      }
      const prior=latest(t,ref)
      if(prior?.postponed)m['Écart au renvoi (jours)']=distance(prior.postponed,d.hearing)
      const reopen=latest('litigationReopen',ref)
      if(reopen){
        const initial=ctx.get('caseFiles',reopen.original)
        m['Délai depuis clôture (jours)']=distance(initial.history.at(-1).stamp.slice(0,10),d.hearing)
      }
      break
    }
    case 'settlementClause':{
      const prior=latest(t,x=>ref(x)&&fold(x.clause)===fold(d.clause))
      if(prior){
        m['Report du délai (jours)']=distance(prior.deadline,d.deadline)
        m['Retard sur échéance initiale (jours)']=Math.max(0,distance(prior.deadline,d.done||today))
      }
      break
    }
    case 'evidenceHold':{
      if(!same(t,x=>x.targetScan===d.targetScan&&compact(x.proof)===compact(d.proof)).length)return
      // Une proposition de mainlevée ne modifie jamais l’état réel du gel.
      const outstanding=activeHolds(files,d.targetScan,id,d.proof)
      const matched=outstanding.some(f=>f.linkedId===id&&compact(f.details.proof)===compact(d.proof)&&compact(f.details.reference)===compact(d.reference))
      const projected=outstanding.length+(d.action==='Opposition'?1:d.action==='Mainlevée'&&matched?-1:0)
      m['Oppositions actives avant décision']=outstanding.length
      m['Après visa sur la pièce entière']=projected?'Gel maintenu':'Vérifier les autres obligations de conservation'
      break
    }
    case 'documentReview':{
      const prior=latest(t,x=>x.operation===d.operation)
      if(prior){
        const received=split(d.received)
        m['Pièces antérieures non représentées']=new Set(split(prior.received).filter(x=>!received.includes(x))).size
        m['Confirmations OCR à renouveler']=prior.ocr==='Incertaine'&&d.ocr==='Incertaine'&&!d.confirmedBy?1:0
      }
      break
    }
    case 'documentPacket':{
      const prior=same(t,ref).sort((a,b)=>b.details.version-a.details.version)[0]?.details
      if(!prior)return
      const previous=prior.hashes.split(' '),current=d.hashes.split(' ')
      m['Faces reprises']=current.filter(x=>previous.includes(x)).length
      m['Faces retirées']=previous.filter(x=>!current.includes(x)).length
      m['Nouvelles faces']=current.length-m['Faces reprises']
      m['Versions franchies']=d.version-prior.version
      if(prior.source==='Réception en ligne')m['Faces issues de la réception']=m['Faces reprises']
      break
    }
    case 'originalLoan':{
      const vault=latest('originalVault',ref)
      if(vault){
        m['Jours entre dépôt et sortie']=distance(vault.received,d.out)
        m['État au dépôt']=vault.condition
      }
      break
    }
    case 'originalReturn':{
      const loan=same('originalLoan').find(f=>f.id===d.loanId)?.details
      if(loan){
        m['Durée du prêt (jours)']=distance(loan.out,d.returned)
        m['Avance au retour (jours)']=Math.max(0,distance(d.returned,loan.due))
      }
      break
    }
    case 'privacyAccess':{
      const prior=same(t,x=>x.released&&x.released<=d.request).map(f=>f.details.released).sort().at(-1)
      if(prior)m['Jours depuis la dernière remise']=distance(prior,d.request)
      break
    }
    case 'retentionReview':{
      const active=same(t,x=>fold(x.category)===fold(d.category)&&fold(x.purpose)===fold(d.purpose)&&x.since===d.since)
      if(!active.length)return
      const duration=Math.max(d.duration,...active.map(f=>f.details.duration))
      m['Fin commune de conservation']=shift(d.since,duration)
      m['Jours de conservation additionnels']=duration-d.duration
      check(d.action==='Conserver'||m['Fin commune de conservation']<=today,
        'La durée antérieure de conservation reste applicable. Réexaminez la politique avant purge.',409)
      if(d.action!=='Conserver'&&d.visa)check(!active.some(f=>f.details.action===d.action&&compact(f.details.visa)===compact(d.visa)&&f.details.targetScan===d.targetScan),
        'Ce visa de purge est déjà utilisé pour ce périmètre.',409)
      break
    }
    case 'privacyIncident':{
      const now=d.date+'T'+d.time+'Z'
      const prior=same(t,x=>fold(x.incident)===fold(d.incident)).map(f=>f.details.date+'T'+f.details.time+'Z').filter(x=>x<=now).sort().at(-1)
      if(prior)m['Minutes depuis la précédente mesure']=(Date.parse(now)-Date.parse(prior))/60000
      break
    }
    case 'migrationInventory':{
      const key=x=>JSON.stringify(split(x.expected).sort())
      const prior=latest(t,x=>key(x)===key(d))
      if(prior){
        m['Variation du volume source']=d.rows-prior.rows
        m['Variation des lignes reprises']=d.imported-prior.imported
        m['Variation des doublons']=d.duplicates-prior.duplicates
      }
      break
    }
    case 'migrationReplay':{
      const registry=x=>fold(x.registry)===fold(d.registry)
      const keys=new Set(files.filter(f=>open(f)&&f.caseType==='legacyOwner'&&registry(f.details)).map(f=>fold(f.details.legacy)))
      const rows=[...new Set(split(d.rows))]
      if(keys.size){
        const unpad=k=>k.replace(/^0+(?=\d+$)/,'')
        const text=new Set([...keys].map(unpad))
        m['Identifiants exacts déjà affectés']=rows.filter(k=>keys.has(k)).length
        m['Clés à vérifier avant reprise']=rows.filter(k=>!keys.has(k)&&text.has(unpad(k))).length
      }
      const prior=latest(t,x=>registry(x)&&fold(x.batch)===fold(d.batch))
      if(prior){
        const done=new Set(split(prior.done))
        const pending=new Set(split(prior.rows).filter(k=>!done.has(k)&&!keys.has(k)))
        m['Nouveaux imports du lot']=new Set(split(d.done).filter(k=>pending.has(k))).size
        m['Lignes ajoutées au lot']=rows.filter(k=>!split(prior.rows).includes(k)).length
      }
      break
    }
    case 'migrationBalance':{
      const prior=latest(t,x=>fold(x.ledger)===fold(d.ledger)&&x.cutoff===d.cutoff)
      if(prior){
        m['Variation du solde repris']=francs(BigInt(d.after)-BigInt(prior.after))
        m['Variation du solde source']=francs(BigInt(d.before)-BigInt(prior.before))
      }
      break
    }
    case 'restoreCheck':
      if(last){
        m['Écart de documents restaurés']=d.documents-last.details.documents
        m['Écart de photos restaurées']=d.photos-last.details.photos
      }
      break
    case 'conflictReview':{
      const previous=latest(t,x=>ref(x)&&x.local===d.local&&x.remote===d.remote)
      const value=x=>x.choice==='Fusion'?x.merged:x.choice==='Locale'?x.local:x.remote
      check(!previous||value(previous)===value(d),'Une décision incompatible existe sur ces versions. Réexaminez le conflit ouvert.',409)
      break
    }
    case 'syncAnomaly':{
      const first=same(t,x=>fold(x.device)===fold(d.device)&&fold(x.operation)===fold(d.operation)&&!x.fixed&&x.since<=d.since)
        .map(f=>f.details.since).sort()[0]
      if(first)m['Durée cumulée depuis premier échec (jours)']=distance(first,d.fixed||today)
      break
    }
    case 'marketableStock':{
      const prev=same(t,x=>x.scope===d.scope&&fold(x.phase)===fold(d.phase))[0]
      if(prev){
        m['Variation des gels manuels']=Number(m['Autres lots gelés'])-Number(prev.metrics['Autres lots gelés'])
        m['Variation du stock actif']=Number(m.Lots)-Number(prev.metrics.Lots)
      }
      break
    }
    case 'salesVelocity':
      if(last){
        m['Évolution des annulations demandées']=m['Demandes d’annulation visées']-last.metrics['Demandes d’annulation visées']
        m['Évolution des actes']=m['Ventes confirmées avec acte']-last.metrics['Ventes confirmées avec acte']
      }
      break
    case 'transferDuration':
      if(last){
        m['Évolution des dossiers ouverts']=m['Dossiers ouverts exclus']-last.metrics['Dossiers ouverts exclus']
        m['Évolution des mutations confirmées']=m['Mutations confirmées']-last.metrics['Mutations confirmées']
      }
      break
    case 'rentCollection':
      if(last){
        const sum=key=>last.application.automation.entries.reduce((s,r)=>s+r[key],0)
        m['Variation du recouvrement']=francs(money(m['Reçu sur ces échéances'])-sum('Couvert'))
        m['Variation de l’exigible']=francs(money(m['Exigible du mois'])-sum('Exigible'))
        m['Jours entre arrêtés']=distance(last.details.cutoff,d.cutoff)
      }
      break
    case 'rentForecast':{
      const prior=same(t,x=>x.start===d.start)[0]
      if(prior){
        const sum=key=>prior.application.automation.entries.reduce((s,r)=>s+BigInt(r[key]),0n)
        m['Variation des promesses hors solde']=francs(BigInt(String(m['Promesses distinctes, non additionnées']).replace(/\s|FCFA/g,''))-sum('Promesses hors solde'))
        m['Variation du reste à percevoir']=francs(BigInt(money(m['Reste prévisionnel']))-sum('value'))
      }
      break
    }
    case 'branchActivity':{
      const comparison=latest('branchComparison',x=>fold(x.sector)===fold(d.sector)&&[fold(x.a),fold(x.b)].includes(fold(d.entity))&&d.date>=x.start&&d.date<=x.end)
      if(!comparison)return
      const other=fold(comparison.a)===fold(d.entity)?comparison.b:comparison.a
      const counterpart=files.find(f=>approved(f)&&f.caseType===t&&f.details.date===d.date&&fold(f.details.sector)===fold(d.sector)&&fold(f.details.entity)===fold(other))
      m['Écart journalier à l’autre antenne']=counterpart?francs(d.amount-counterpart.details.amount):'Relevé correspondant attendu'
    }
  }
}

// Répartition chronologique des loyers et pointage des versements de la période.
function schedule(state,start,end,cutoff,forecast,check){
  const refused=new Set(state.caseFiles.filter(f=>approved(f)&&f.caseType==='checkDeposit'&&
    f.details.result==='Rejeté'&&f.details.date<=cutoff).map(f=>f.linkedId))
  const payments=new Map()
  for(const p of state.payments){
    if(p.date>cutoff||refused.has(p.id)||p.rejectedAt&&p.rejectedAt<=cutoff)continue
    const ref=p.leaseId+'/'+p.month
    payments.set(ref,(payments.get(ref)||0)+p.amount)
  }
  const periods=Array.from({length:Math.ceil((distance(start,end)+1)/7)},(_,i)=>{
    const from=shift(start,i*7),to=shift(start,Math.min(i*7+6,distance(start,end)))
    return {from,to,due:0,paid:0,count:0,promised:0}
  })
  for(let month=start.slice(0,7);month<=end.slice(0,7);){
    for(const l of state.leases){
      if(month<l.start.slice(0,7)||month>l.end.slice(0,7))continue
      const due=month+'-'+String(l.dueDay).padStart(2,'0')
      const date=due<l.start?l.start:due>l.end?l.end:due
      if(date<start||date>end)continue
      const week=periods[Math.floor(distance(start,date)/7)]
      const amount=rentDue(state,l,month)
      week.due+=amount
      week.paid+=Math.min(amount,payments.get(l.id+'/'+month)||0)
      week.count++
    }
    if(month===end.slice(0,7))break
    month=shift(month+'-28',4).slice(0,7)
  }
  if(forecast)for(const r of state.recoveries){
    if(r.status==='Promesse'&&r.promisedDate>=start&&r.promisedDate<=end)
      periods[Math.floor(distance(start,r.promisedDate)/7)].promised+=r.promisedAmount
  }
  return book(forecast?'Prévisions hebdomadaires · FCFA':'Recouvrement hebdomadaire · FCFA',periods.map(w=>{
    check([w.due,w.paid,w.promised].every(Number.isSafeInteger),'Cumul hebdomadaire hors limites.',409)
    return item(w.from+' au '+w.to,w.due-w.paid,{'Termes':w.count,'Exigible':w.due,'Couvert':w.paid,
      'Taux (%)':percent(w.paid,w.due),...(forecast?{'Promesses hors solde':w.promised}:{})})
  }))
}

export function automate(file,ctx,result){
  const {today,state,get,check}=ctx
  const {details:d,linkedId:id,originEx}=file
  const n=Number(originEx.slice(2))
  const files=state.caseFiles
  const signed=kind=>files.filter(f=>approved(f)&&f.caseType===kind)
  const late=dt=>Math.max(0,distance(dt,today))
  const relevant=kind=>signed(kind).filter(f=>f.linkedId===id)
  if(n>=442&&n<=444){
    const parcels=split(d.ids).map(v=>get('lots',Number(v)))
    return book(n===444?'Feuille de visite contradictoire':n===443?'Ordre de bornage contradictoire':'Périmètre d’exclusion des offres',
      parcels.map(l=>item('Lot interne n° '+l.id,l.area,{'Unité':'m²','Gel':l.freeze,'Offre':'Exclue',
        'Intervention':n===444?'Constater l’occupation':n===443?'Relever les deux extrémités':'Retirer des sélections',
        'Échéance':d.visit||today})))
  }
  if([445,446,447,448,449,458].includes(n)){
    const p=principal(ctx,id,d.term,file)
    if(p.ambiguous)return book('Rapprochement des contestations · FCFA',[
      item('Principal à relancer',0,{'Traitement':'Suspendu','Motif':'Plusieurs contestations du même terme'}),
      item('Solde avant contestations',p.remaining),item('À rapprocher en caisse',p.pending),
      ...(n===458?[item('Honoraires à justifier',d.legal||0),item('Autres frais à justifier',d.other||0)]:[])])
    const age=late(p.due)
    if(n===446)return book('Balance âgée du principal · FCFA',[
      ['Non échu',0,0],['1 à 30 jours',1,30],['31 à 60 jours',31,60],['61 à 90 jours',61,90],['Plus de 90 jours',91,Infinity]
    ].map(([label,min,max])=>item(label,age>=min&&age<=max?p.net:0,{'Part contestée':age>=min&&age<=max?p.held:0})))
    if(n===458)return book('Comptes distincts du litige · FCFA',[
      item('Principal mobilisable',p.net,{'Relance':'Après pointage'}),item('Principal contesté',p.held,{'Relance':'Suspendue'}),
      item('Honoraires à justifier',d.legal||0,{'Relance':'Exclue'}),item('Autres frais à justifier',d.other||0,{'Relance':'Exclue'})])
    if(n===448||n===449){
      const left=Math.min(p.net,money(result.values['Promesse encore exigible']))
      return book('Pointage du paiement promis · FCFA',[
        item('Montant promis',d.amount,{'Date':d.made,'Écriture de caisse':'Aucune'}),
        item('Reliquat à contrôler',left,{'Échéance':d.deadline,'Action':!left?'Pointer les reçus':d.deadline<today?'Réexaminer le retard':'Attendre'}),
        item('Principal hors promesse',p.net-left)])
    }
    return book('File de relance par terme · FCFA',[
      item('Envoi à réexaminer',p.net,{'Mois':d.term.slice(0,7),'Traitement':!p.remaining?'Annulé':p.net?'Recontrôler avant envoi':'Suspendu','Prévu':d.scheduled}),
      item('Montant en contestation',p.held),item('À rapprocher en caisse',p.pending),
      ...(p.waiting?[item('En attente de la date promise',p.waiting)]:[])])
  }
  switch(n){
    case 450:case 451:return book('Bordereau de correspondance',[
      item('Préparation',d.visa==='Oui'&&d.authorized==='Oui'?'Autorisée':'Bloquée',{'Envoi':'Manuel'}),
      item('Suite de la remise',d.result==='Échec'?'Reprendre la remise':d.result==='Reçu'?'Classer la preuve':'Préparer le pli',{'Accusé validé':d.result==='Reçu'&&d.proof?'Oui':'Non'})])
    case 452:case 454:{
      const related=relevant('legalCounsel').filter(f=>compact(f.details.mandate)===compact(d.mandate))
      return book('Journal des habilitations du dossier',related.map(f=>item('Contrôle n° '+f.id,
        f.details.scope&&f.details.authority?'Décision habilitée':'Mandat limité au bail',{'Accès externe':'Fermé','Transmission de pièces':'Aucune'})))
    }
    case 453:case 455:return book('Rôle des audiences',[
      item('Audience initiale',d.hearing,{'Suite':d.postponed?'Renvoyée':'Maintenue'}),
      ...(d.postponed?[item('Audience de renvoi',d.postponed,{'Jours restants':Math.max(0,distance(today,d.postponed))})]:[]),
      item('Clôture du dossier',d.appeal==='Oui'?'Bloquée par le recours':d.close==='Oui'?'À examiner':'Non demandée')])
    case 456:return book('Échéancier du protocole',relevant('settlementClause').filter(f=>fold(f.details.reference)===fold(d.reference))
      .sort((a,b)=>a.details.deadline.localeCompare(b.details.deadline)).map(f=>item('Clause n° '+f.id,f.details.deadline,
        {'État':f.details.done?'Réalisée':late(f.details.deadline)?'À relancer':'À suivre','Retard ouvert':f.details.done?0:late(f.details.deadline)})))
    case 457:case 459:{
      const active=activeHolds(files,d.targetScan,id,d.proof)
      return book('Oppositions restant à lever',active.length?active.map(f=>item('Décision n° '+f.id,'Purge bloquée',{'Portée':d.targetScan?'Scan protégé':'Pièce référencée'})):
        [item('Contrôle de conservation','Requis avant purge')])
    }
    case 460:{
      const first=get('caseFiles',d.original)
      return book('Chronologie de la reprise contentieuse',[...first.history.map(h=>item('Révision initiale '+h.revision,h.stamp.slice(0,10),
        {'Étape':({review:'Revue',approved:'Visa',archived:'Clôture',draft:'Préparation'})[h.stage]})),item('Nouvelle instruction',today)])
    }
    case 461:case 464:{
      const names={Bail:['Bail','État des lieux'],Vente:['Titre','Acte de vente'],Mandat:['Mandat']}[d.operation]
      const got=split(d.received)
      const extra=[...new Set(split(d.extra))].filter(name=>!names.map(fold).includes(name))
      return book('Bordereau documentaire',[
        ...names.map(name=>item(name,got.includes(fold(name))?'Reçu':'Manquant')),
        ...extra.map((name,i)=>item('Complément '+(i+1),got.includes(name)?'Reçu':'Manquant')),
        item('Lecture de la référence',d.ocr==='Incertaine'?'Confirmée manuellement':d.ocr)])
    }
    case 462:case 463:case 467:case 473:{
      const other=signed('documentPacket').filter(f=>f.id!==file.id)
      const previous=other.filter(f=>f.linkedId===id&&fold(f.details.reference)===fold(d.reference)&&f.details.version<d.version)
      const hashes=d.hashes.split(' ')
      return book('Index des faces contrôlées',d.pages.split(' ').map((face,i)=>{
        const count=other.filter(f=>f.details.hashes.split(' ').includes(hashes[i])).length
        return item('Page '+(i+1),face.endsWith('R')?'Recto':'Verso',{'Version':d.version,'Autres occurrences':count,
          'Déjà présente en version antérieure':previous.some(f=>f.details.hashes.split(' ').includes(hashes[i]))?'Oui':'Non',
          'Contrôle':d.source==='Réception en ligne'?'Réception vérifiée':'Interne'})
      }))
    }
    case 465:case 466:{
      const loans=globalThis.logisLoans(files,today).filter(l=>l.client===id&&fold(l.reference)===fold(d.reference))
      const deposits=relevant('originalVault').filter(f=>fold(f.details.reference)===fold(d.reference))
      return book('Mouvements de garde',[
        ...deposits.map(f=>item('Entrée',f.details.received,{'État':f.details.condition})),
        ...loans.map(l=>item('Sortie',l.out,{'Retour prévu':l.due,'État':l.status,'Retour constaté':l.returned||'À pointer'}))])
    }
    case 477:return book('Circuit de remise sécurisé',[
      item('Réception',d.request),item('Identité contrôlée',d.checked),item('Données des tiers retirées ou absentes',d.redacted),
      item('Remise',d.released||'À organiser')])
    case 478:case 479:{
      const policies=signed('retentionReview').filter(f=>fold(f.details.category)===fold(d.category))
      const until=policies.map(f=>shift(f.details.since,f.details.duration)).sort().at(-1)
      const blocked=policies.some(f=>f.details.hold==='Oui')
      return book('Durées de conservation cumulées',[
        item('Échéance la plus tardive',until,{'Décisions comparées':policies.length}),
        item('Traitement',blocked?'Conservation obligatoire':until>today?'Conserver':'Examiner les exclusions',{'Suppression automatique':'Interdite'})])
    }
    case 480:return book('Interventions par ordre chronologique',signed('privacyIncident').filter(f=>fold(f.details.incident)===fold(d.incident))
      .map(f=>f.details).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).map((x,i)=>item('Intervention '+(i+1),x.date+' '+x.time+' UTC',
        {'Impact':x.impact,'Minutes depuis détection':distance(x.event,x.date)*1440+Number(x.time.slice(0,2))*60+Number(x.time.slice(3))-Number(x.eventTime.slice(0,2))*60-Number(x.eventTime.slice(3))})))

    case 481:{
      const found=split(d.found)
      return book('Contrôle des lots de migration',[
        item('Volume source',d.rows),item('À réintégrer',d.rows-d.duplicates-d.imported),
        ...split(d.expected).map((name,i)=>item('Registre '+(i+1),found.includes(name)?'Présent':'À obtenir'))])
    }
    case 482:case 484:{
      const matches=signed('legacyOwner').filter(f=>fold(f.details.registry)===fold(d.registry)&&fold(f.details.legacy)===fold(d.legacy))
      return book('Affectation après quarantaine',[
        item('Clé source','Conserver comme texte',{'Largeur':d.legacy.length,'Préfixe nul':d.legacy.match(/^0*/)[0].length}),
        item('Affectation',d.matches===1&&d.matchProof==='Référence vérifiée'&&matches.length===1?'Unique':'Isoler',{'Dossier de contrôle':file.id})])
    }
    case 485:{
      const seen=new Set(split(d.done))
      for(const f of [...signed('migrationReplay'),...signed('legacyOwner')]){
        if(fold(f.details.registry)!==fold(d.registry))continue
        if(f.details.legacy)seen.add(fold(f.details.legacy))
        else for(const k of split(f.details.done))seen.add(k)
      }
      const batch=new Set()
      return book('Ordre de reprise sans doublon',split(d.rows).map((k,i)=>{
        const value=seen.has(k)?'Déjà repris':batch.has(k)?'Doublon du lot':'Reprendre'
        batch.add(k)
        return item('Position '+(i+1),value)
      }))
    }
    case 486:{
      const remainder=BigInt(d.after)-BigInt(d.before)-BigInt(d.justified||0)
      return book('Balance de contrôle avant bascule',[
        item('Source',d.before),item('Correction justifiée',d.justified||0),item('Destination',d.after),
        item('Écart inexpliqué',Number(remainder),{'Avis':remainder?'Bloqué':'Rapproché'})])
    }
    case 487:return book('Manifeste de relecture après restauration',get('properties',id).attachments.map((a,i)=>{
      const bytes=Buffer.from(a.image.split(',')[1],'base64')
      return item('Annexe '+(i+1),bytes.length,{'Unité':'octets','Pièce':a.category==='photo'?'Photo':'Document','Format':a.image.split(';')[0].split('/')[1]})
    }))
    case 490:{
      const choice=d.choice==='Fusion'?d.merged:d.choice==='Locale'?d.local:d.remote
      return book('Plan de rapprochement des versions',[
        item('Version du poste',d.local===choice?'Conserver':'Comparer avant remplacement',{'Longueur':d.local.length}),
        item('Version du serveur',d.remote===choice?'Conserver':'Relire la révision',{'Longueur':d.remote.length}),
        item('Écriture distante','Aucune',{'Arbitrage':d.choice})])
    }
    case 492:{
      const latest=new Map()
      for(const f of signed('syncAnomaly').sort((a,b)=>a.id-b.id))latest.set(JSON.stringify([fold(f.details.device),fold(f.details.operation)]),f)
      const outstanding=[...latest.values()].filter(f=>!f.details.fixed).sort((a,b)=>a.details.since.localeCompare(b.details.since))
      return book('Ordre des reprises restant à traiter',outstanding.map((f,i)=>item('Rang '+(i+1),f.details.kind,
        {'Contrôle':f.id,'Jours en échec':late(f.details.since)})))
    }
    case 493:{
      const project=get('developments',id)
      const lots=state.lots.filter(l=>l.developmentId===id&&l.status!=='Inactif'&&(d.scope!=='Phase'||fold(d.phase)===fold(l.phaseCode)))
      const blocked=ctx.geoBlocked?.(lots.map(l=>l.id))||new Set()
      const categories=['Vendus','Réservés','Gel manuel','Contrôle cadastral','Mandat ou affectation','Autres engagements','Commercialisables']
      const grouped=categories.map(label=>item(label,0,{'Surface en m²':0,'Valeur affichable en FCFA':0}))
      for(const l of lots){
        const bucket=l.status==='Vendu'?0:l.status==='Réservé'?1:l.freeze?2:blocked.has(l.id)?3:
          globalThis.logisLand.reasons(project,l,state.mandates,today).length?4:
          l.status!=='Disponible'||blockedByLand(l,ctx)||globalThis.logisOptionLock({...l,clientId:null},files,today).length?5:6
        const line=grouped[bucket]
        line.value++
        line['Surface en m²']+=Math.round(l.area*100)
        if(bucket===6)line['Valeur affichable en FCFA']+=l.price
      }
      for(const entry of grouped){
        check(Number.isSafeInteger(entry['Valeur affichable en FCFA']),'Cumul foncier hors limites.',409)
        entry['Surface en m²']/=100
      }
      return book('Répartition exclusive du stock',grouped)
    }
    case 494:{
      const lots=new Map(state.lots.filter(l=>l.developmentId===id).map(l=>[l.id,l]))
      const within=date=>date>=d.start&&date<=d.end
      const months=new Map(),sold=new Set()
      const period=date=>{
        const key=date.slice(0,7)
        if(!months.has(key))months.set(key,item(key,0,{'Demandes d’annulation':0}))
        return months.get(key)
      }
      for(const f of signed('deedClosing').filter(f=>f.stage==='approved').sort((a,b)=>String(a.details.signature||'').localeCompare(String(b.details.signature||'')))){
        const lot=lots.get(f.linkedId),x=f.details
        if(!lot||!x.act||!within(x.signature)||lot.status!=='Vendu'||lot.clientId!==x.buyer||sold.has(lot.id))continue
        period(x.signature).value++
        sold.add(lot.id)
      }
      for(const f of signed('salesCancellation'))if(f.stage==='approved'&&lots.has(f.linkedId)&&within(f.details.date))
        period(f.details.date)['Demandes d’annulation']++
      return book('Ventes signées par mois actif',[...months.values()].sort((a,b)=>a.label.localeCompare(b.label)))
    }
    case 495:{
      const lots=new Set(state.lots.filter(l=>l.developmentId===id).map(l=>l.id))
      const last=new Map()
      for(const f of signed('urbanDeed').sort((a,b)=>a.id-b.id)){
        const x=f.details
        if(f.stage==='approved'&&lots.has(f.linkedId)&&x.issued>=d.start&&x.issued<=d.end)last.set(f.linkedId+'/'+fold(x.reference),x)
      }
      const bands=[0,0,0,0]
      for(const x of last.values()){
        const delay=distance(x.issued,x.confirmed)
        bands[x.publication!=='Accomplie'||!x.confirmed||x.confirmed>today||delay<0?3:delay<=30?0:delay<=90?1:2]++
      }
      return book('Distribution des délais de mutation',['0 à 30 jours','31 à 90 jours','Plus de 90 jours','En cours hors moyenne'].map((s,i)=>item(s,bands[i])))
    }
    case 496:return schedule(state,d.cutoff.slice(0,7)+'-01',d.cutoff,d.cutoff,false,check)
    case 497:return schedule(state,d.start,shift(d.start,89),today,true,check)
    case 498:{
      const rows=signed('branchActivity').map(f=>f.details).filter(x=>x.date>=d.start&&x.date<=d.end&&fold(x.sector)===fold(d.sector))
      const journal=name=>new Map(rows.filter(x=>fold(x.entity)===fold(name)).map(x=>[x.date,x.amount]))
      const a=journal(d.a),b=journal(d.b)
      return book('Comparaison quotidienne des antennes · FCFA',[...new Set([...a.keys(),...b.keys()])].sort().map(date=>
        item(date,a.has(date)&&b.has(date)?a.get(date)-b.get(date):'Hors comparaison',{'A':a.get(date)??'Absent','B':b.get(date)??'Absent'})))
    }
    default:check(false,'Aucun registre de suivi pour cette activité.',422)
  }
}
