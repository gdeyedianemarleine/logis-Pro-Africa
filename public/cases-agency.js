// Contrôles de direction. Les simulations ne modifient pas les comptes, les droits ni les écritures.
;(() => {
  const key = s => String(s || '').trim().replace(/\s+/g,' ').toUpperCase()
  const parts = s => String(s || '').split(/[,;\n]/).map(key).filter(Boolean)
  const days = (from,to) => Math.round((Date.parse(to)-Date.parse(from))/86400000)
  const shift = (date,n) => new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
  const money = n => n.toLocaleString('fr-FR')+' FCFA'
  const rate = (n,base) => base ? (100*n/base).toLocaleString('fr-FR',{maximumFractionDigits:2})+' %' : 'Non applicable'
  const result = (metrics,...errors) => ({metrics, errors:errors.filter(Boolean)})
  const others = (ctx,type) => (ctx.state.caseFiles || []).filter(f=>f.caseType===type && f.id!==ctx.id)
  const approved = (ctx,type) => others(ctx,type).filter(f=>f.stage==='approved')
  // Un visa archivé reste une preuve pour les rapports historiques et les reprises.
  const history = (ctx,type) => others(ctx,type).filter(f=>f.stage==='approved' || (f.stage==='archived' && f.approvedBy)).map(f=>f.details)
  const latest = rows => rows.sort((a,b)=>b.date.localeCompare(a.date))[0]
  function suspended(ctx,person,date) {
    return latest(history(ctx,'brokerStatus').filter(r=>key(r.member)===key(person) && r.date<=date))?.status==='Suspendu'
  }
  // Le visa fige la liste des révisions. Chaque changement ultérieur impose une nouvelle revue.
  function tasksFor(d,ctx){
    const tokens=parts(d.taskIds)
    const ids=tokens.map(Number)
    const rows=ctx.state.caseFiles||[]
    const byId=new Map(rows.map(row=>[row.id,row]))
    const tasks=ids.map(id=>byId.get(id))
    const errors=[]
    if(!tokens.length||tokens.some(v=>!(/^[1-9]\d*$/.test(v)))||new Set(ids).size!==ids.length)
      errors.push('Indiquez des numéros de dossier distincts.')
    if(tasks.some(r=>!r||r.id===ctx.id||r.caseType==='portfolioTransfer'||!['review','draft'].includes(r.stage)||
      key(r.assignee)!==key(d.from)||key(r.reviewSector||r.details.sector)!==key(d.sector)))
      errors.push('Chaque dossier doit être ouvert, dans ce secteur et affecté au titulaire sortant.')
    if(tokens.some(v=>parts(d.closed).includes(v)))errors.push('Un dossier clôturé ne peut pas être réaffecté.')
    const revisions=tasks.filter(Boolean).map(r=>r.id+' v'+r.revision).join(', ')
    return {tasks,revisions,errors}
  }
  const portfolioHistory=(ctx,portfolio)=>others(ctx,'portfolioTransfer').filter(r=>key(r.details.portfolio)===key(portfolio)&&
    (r.stage==='approved'||(r.stage==='archived'&&r.approvedBy&&(!r.details.taskIds||r.execution))))
  globalThis.applyPortfolioTransfer=(file,ctx)=>{
    const {check,actor,today}=ctx
    const d=file.details
    check(file.stage==='approved'&&file.caseType==='portfolioTransfer'&&file.approvedBy&&file.approvedBy!==file.preparedBy&&
      file.approvedBy!==file.author&&!file.execution&&d.taskIds,'Transfert de dossiers à faire viser.',409)
    check(['manager','superadmin'].includes(ctx.role),'Responsable habilité requis.',403)
    check(d.date<=today,'La date du transfert n’est pas atteinte.',409)
    const context={state:{caseFiles:ctx.list('caseFiles')},id:file.id}
    const {tasks,revisions,errors}=tasksFor(d,context)
    check(!errors.length&&revisions===file.metrics?.['Révisions des dossiers'],'Un dossier a été réaffecté, clôturé ou modifié depuis le visa.',409)
    const team=approved(context,'sectorTeam').some(({details:r})=>key(r.member)===key(d.to)&&key(r.team)===key(d.team)&&
      key(r.sector)===key(d.sector)&&r.date<=today&&(!r.end||r.end>=today))
    check(team&&!suspended(context,d.to,today),'Le nouveau titulaire est indisponible pour ce secteur.',409)
    check(!portfolioHistory(context,d.portfolio).some(x=>x.details.date>=d.date),
      'Un autre transfert a été visé depuis cette décision.',409)
    const stamp=new Date().toISOString()
    for(const task of tasks){
      const revision=task.revision+1
      const event={stage:task.stage,actor,stamp,revision,transferId:file.id,from:task.assignee,to:d.to}
      ctx.update('caseFiles',{...task,assignee:d.to,revision,history:[...(task.history||[]),event]})
    }
    return {taskIds:tasks.map(r=>r.id),previousAssignee:d.from,assignee:d.to,originAgent:d.original,earned:d.earned}
  }
  const yesNo = ['Non','Oui']
  const sealed=f=>f.stage==='approved'||(f.stage==='archived'&&f.approvedBy)
  function loanRegister(files,today){
    const returns=new Map(files.filter(f=>f.caseType==='originalReturn'&&sealed(f)).map(f=>[f.details.loanId,f.details.returned]))
    return files.filter(f=>f.caseType==='originalLoan'&&sealed(f)).map(f=>{
      const returned=f.details.returned||returns.get(f.id)
      return {id:f.id,client:f.linkedId,reference:f.details.reference,out:f.details.out,due:f.details.due,returned,
        status:returned?'Restitué':today>f.details.due?'En retard':'Emprunt en cours'}
    }).sort((a,b)=>a.due.localeCompare(b.due))
  }
  globalThis.logisLoans=loanRegister
  const conditions=['Bon état','Altéré','Incomplet']

  // Le calcul reprend la règle du serveur : un loyer entier pour chaque mois couvert.
  function rentWindow(state,start,end,asOf) {
    const paid = new Map()
    for (const p of state.payments || []) {
      if (p.date > asOf || p.rejectedAt<=asOf) continue
      const k = p.leaseId+'/'+p.month
      paid.set(k,(paid.get(k)||0)+p.amount)
    }
    let due=0, received=0, count=0
    // Une fenêtre de 90 jours peut toucher jusqu’à quatre mois civils.
    for (let month=start.slice(0,7),i=0; i<4 && month<=end.slice(0,7); i++,month=shift(month+'-28',4).slice(0,7)) {
      for (const lease of state.leases || []) {
        if (month<lease.start.slice(0,7) || month>lease.end.slice(0,7)) continue
        const scheduled=month+'-'+String(lease.dueDay).padStart(2,'0')
        const date=scheduled<lease.start ? lease.start : scheduled>lease.end ? lease.end : scheduled
        if (date<start || date>end) continue
        due+=lease.rent
        received+=Math.min(lease.rent,paid.get(lease.id+'/'+month)||0)
        count++
      }
    }
    return {due,received,count}
  }

  globalThis.logisCases.push(
    {
      id:'brokerStatus',module:1,title:'Suspension ou réactivation d’un intermédiaire',link:'agency',
      fields:[['member','Matricule','text'],['status','Décision',['Suspendu','Actif']],['date','Date d’effet','date'],['reason','Motif','text']],
      evaluate(d,ctx){
        const duplicate=history(ctx,'brokerStatus').some(r=>key(r.member)===key(d.member)&&r.date===d.date)
        return result({'Date d’effet': d.date,'Décision':d.status==='Suspendu'?'Bloquées':'Permises sous réserve du secteur'},
          duplicate && 'Une décision existe déjà pour cet intermédiaire à cette date.')
      }
    },
    {
      id:'sectorTeam',module:1,title:'Équipes commerciales par secteur',link:'agency',
      fields:[['sector','Secteur','text'],['team','Équipe','text'],['member','Matricule','text'],
        ['date','Début d’affectation','date'],['end','Fin incluse','date',true]],
      evaluate(d,ctx){
        const rows=approved(ctx,'sectorTeam').map(f=>f.details).filter(r=>key(r.sector)===key(d.sector))
        const teams=new Set([...rows,d].filter(r=>r.date<=d.date&&(!r.end||r.end>=d.date)&&!suspended(ctx,r.member,d.date)).map(r=>key(r.team)))
        return result({'Équipes à la date d’effet':[...teams].sort().join(', ')||'Aucune'},
          d.end && d.end<d.date && 'La fin doit suivre le début.',
          suspended(ctx,d.member,d.date) && 'Intermédiaire suspendu à la date de cette affectation.',
          rows.some(r=>key(r.team)===key(d.team)&&key(r.member)===key(d.member)&&(!r.end||r.end>=d.date)&&(!d.end||d.end>=r.date)) && 'Affectation déjà en vigueur sur cette période.')
      }
    },
    {
      id:'portfolioTransfer',module:1,title:'Transfert de portefeuille et commissions acquises',link:'agency',
      fields:[['portfolio','Référence du portefeuille','text'],['date','Date de transfert','date'],
        ['sector','Secteur','text'],['team','Équipe destinataire','text'],['from','Matricule sortant','text'],['to','Matricule entrant','text'],
        ['original','Matricule du commercial d’origine','text'],['earned','Commissions déjà acquises (FCFA)','number'],
        ['taskIds','N° des dossiers ouverts à réaffecter après visa, séparés par des virgules','text',true],
        ['open','Autres tâches ouvertes, références informatives','text',true],['closed','Tâches closes, références séparées par virgules','text',true]],
      evaluate(d,ctx){
        const previous=portfolioHistory(ctx,d.portfolio)
        const last=latest(previous.map(r=>r.details))
        const member=approved(ctx,'sectorTeam').some(({details:r})=>key(r.member)===key(d.to)&&key(r.team)===key(d.team)&&key(r.sector)===key(d.sector)&&r.date<=d.date&&(!r.end||r.end>=d.date))
        const open=[...new Set([...parts(d.taskIds),...parts(d.open)])],closed=parts(d.closed)
        const transfer=d.taskIds?tasksFor(d,ctx):null
        return result({'Révisions des dossiers':transfer?.revisions||'Aucune réaffectation automatique','Ouvertes à transférer':open.length?d.to+' · '+open.join(', '):'Aucune',
          'Closes sans changement':closed.join(', ')||'Aucune','Commissions conservées':d.original+' · '+money(d.earned)},
          ...(transfer?.errors||[]),
          previous.some(r=>r.details.taskIds&&!r.execution)&&'Exécutez ou archivez le transfert en attente avant de poursuivre.',
          key(d.from)===key(d.to) && 'Choisissez un autre titulaire.',
          !member && 'Le destinataire doit être affecté au secteur dans cette équipe.',
          suspended(ctx,d.to,d.date) && 'Le destinataire est suspendu.',
          new Set([...open,...closed]).size!==open.length+closed.length && 'Chaque tâche ne peut figurer qu’une fois.',
          d.earned<0 && 'Commissions négatives interdites.',
          last && (last.date>=d.date || key(last.to)!==key(d.from)) && 'Vérifiez le dernier titulaire et la chronologie du transfert.',
          last && (key(last.original)!==key(d.original)||last.earned!==d.earned) && 'Le transfert doit conserver le commercial initial et ses commissions acquises.')
      }
    },
    {
      id:'branchLicense', module:1, title:'Agrément et série de dossiers par entité', link:'agency',
      fields:[
        ['entity','Entité ou établissement','text'],['unit','Type',['Siège','Filiale','Antenne']],
        ['activity','Activité autorisée',['Transaction','Gestion locative','Transaction et gestion locative']],
        ['license','Agrément propre à l’entité','text'],['prefix','Préfixe des dossiers','text'],
        ['source','Source du contrôle professionnel','text'],['checked','Contrôle effectué le','date'],
        ['controller','Contrôleur','text'],['expires','Fin de validité','date',true],
        ['closed','Date de fermeture','date',true]
      ],
      evaluate(d,ctx) {
        const records=approved(ctx,'branchLicense').map(f=>f.details)
        const distinct=records.filter(f=>key(f.entity)!==key(d.entity))
        const inactive=d.closed && d.closed<=ctx.today
        const expired=d.expires && d.expires<ctx.today
        return result({
          'Navigation':d.unit==='Siège'&&d.activity==='Transaction'&&!inactive?'Après visa, accueil commercial et navigation sans gestion locative.':'Aucun masquage supplémentaire.',
          'Situation':inactive?'Établissement fermé':expired?'Agrément expiré':d.activity,
          'Série':key(d.prefix)+'-'+ctx.today.slice(0,4)+'-…',
          'Contrôle':d.checked+' · '+d.controller+' · '+d.source
        },
        d.unit==='Siège'&&!inactive&&records.some(f=>f.unit==='Siège'&&(!f.closed||f.closed>ctx.today)) && 'Archivez la déclaration active du siège avant de la remplacer.',
        d.checked>ctx.today && 'La date du contrôle ne peut pas être future.',
        !/^[A-Z0-9][A-Z0-9-]{0,15}$/.test(key(d.prefix)) && 'Préfixe attendu sur 1 à 16 caractères, lettres, chiffres et tirets.',
        distinct.some(f=>key(f.prefix)===key(d.prefix)) && 'Cette série est déjà attribuée à un autre établissement.',
        records.some(f=>key(f.license)===key(d.license) && [f.unit,d.unit].includes('Filiale')) && 'La filiale doit présenter son propre agrément.',
        d.unit==='Filiale' && key(d.license)===key(ctx.record?.license) && 'L’agrément du siège ne peut pas être attribué à la filiale.',
        ctx.stage==='approved' && !inactive && expired && 'Renouvelez l’agrément avant validation.')
      }
    },
    {
      id:'discountReview', module:1, title:'Plafond de remise et visa indépendant', link:'agency',
      fields:[
        ['role','Fonction commerciale','text'],['author','Saisi par','text'],
        ['base','Montant avant remise (FCFA)','number'],['limit','Plafond de la fonction (%)','decimal'],
        ['discount','Remise demandée (%)','decimal'],['reviewer','Responsable du visa','text',true],
        ['visa','Référence du visa','text',true]
      ],
      evaluate(d,ctx) {
        const required=d.discount>d.limit
        // Les pourcentages sont exprimés au centième de point. Arrondi au franc.
        const precise=[d.limit,d.discount].every(n=>n>=0 && n<=100 && Math.abs(n*100-Math.round(n*100))<1e-8)
        const saving=precise ? Number((BigInt(d.base)*BigInt(Math.round(d.discount*100))+5000n)/10000n) : 0
        return result({'Visa':required?'Obligatoire':'Dans le plafond','Remise':money(saving),'Net':money(d.base-saving)},
          d.base<=0 && 'Le montant initial doit être positif.',
          !precise && 'Le plafond et la remise doivent être compris entre 0 et 100 % avec deux décimales au plus.',
          d.reviewer && key(d.author)===key(d.reviewer) && 'Le créateur ne peut pas viser sa propre dérogation.',
          required && ctx.stage==='approved' && (!d.reviewer || !d.visa) && 'Remise hors plafond. Un responsable distinct et une référence de visa sont requis.')
      }
    },
    {
      id:'taskDelegation',module:1,title:'Suppléance · partager le suivi d’une tâche en lecture seule',link:'agency',
      fields:[['task','N° du dossier ouvert','number'],['holder','Titulaire actuel','text'],
        ['agency','N° d’agence du suppléant','number'],['recipient','N° du compte suppléant','number'],
        ['substitute','Identifiant de connexion du suppléant','text'],
        ['start','Premier jour','date'],['end','Dernier jour inclus','date']],
      evaluate(d,ctx){
        const task=(ctx.state.caseFiles||[]).find(r=>r.id===d.task)
        return result({'Accès':'Lecture de l’avancement uniquement · révocation par archivage',
          'Référence à transmettre':'Agence émettrice et numéro de cette délégation'},
          (!task||task.caseType==='taskDelegation'||!['draft','review'].includes(task.stage)||
            key(task.assignee)!==key(d.holder))&&'Vérifiez le dossier ouvert et son titulaire.',
          (d.agency<=0||d.recipient<=0||key(d.holder)===key(d.substitute))&&'Précisez un compte suppléant distinct.',
          d.start>d.end&&'Période inversée.',
          suspended(ctx,d.substitute,ctx.today)&&'Suppléant suspendu.')
      }
    },
    {
      id:'delegationCheck', module:1, title:'Simulation d’une délégation temporaire', link:'agency',
      fields:[
        ['holder','Titulaire','text'],['substitute','Suppléant','text'],
        ['start','Premier jour','date'],['end','Dernier jour inclus','date'],
        ['status','Statut du suppléant',['Actif','Suspendu']],
        ['scope','Périmètre',['Même agence','Autre agence']],
        ['right','Droit délégué',['Lecture','Lecture et modification']],
        ['action','Action simulée',['Consulter','Modifier']],['asOf','Date de simulation','date']
      ],
      evaluate(d,ctx) {
        const reasons=[]
        if (d.status==='Suspendu' || suspended(ctx,d.substitute,d.asOf)) reasons.push('Intermédiaire suspendu')
        if (d.asOf<d.start || d.asOf>d.end) reasons.push('Hors période de délégation')
        if (d.action==='Modifier' && (d.scope==='Autre agence' || d.right==='Lecture')) reasons.push('Lecture seule')
        return result({'Simulation':reasons.length?'Refus · '+reasons.join(' · '):'Compatible avec la délégation','Fin incluse':d.end,
          'Validité aujourd’hui':ctx.today<d.start?'À venir':ctx.today>d.end?'Terminée':d.status==='Suspendu'||suspended(ctx,d.substitute,ctx.today)?'Suspendue':d.right},
          d.end<d.start && 'Période de délégation inversée.',
          key(d.holder)===key(d.substitute) && 'Désignez un suppléant distinct.',
          d.scope==='Autre agence' && d.right!=='Lecture' && 'La délégation interagences doit rester en lecture seule.')
      }
    },
    {
      id:'dutyRotation', module:1, title:'Prochaine permanence et rotation par secteur', link:'agency',
      fields:[
        ['sector','Secteur','text'],['team','Équipe','text'],['roster','Agents dans l’ordre de rotation, séparés par des virgules','text'],
        ['last','Dernier agent servi','text',true],['absent','Absents ou suspendus, séparés par des virgules','text',true],
        ['from','Rechercher à partir du','date'],['weekdays','Jours (1 = lundi, 7 = dimanche), séparés par des virgules','text'],
        ['closure','Fermeture exceptionnelle','date',true]
      ],
      evaluate(d,ctx) {
        const staff=parts(d.roster), excluded=new Set(parts(d.absent)), weekdays=parts(d.weekdays)
        const last=staff.indexOf(key(d.last))
        const next=Array.from({length:14},(_,i)=>shift(d.from,i)).find(date=>
          date!==d.closure && weekdays.includes(String(new Date(date).getUTCDay() || 7)))
        const agent=[...staff.slice(last+1),...staff.slice(0,last+1)].find(a=>!excluded.has(a)&&!suspended(ctx,a,next))
        return result({'Secteur':d.sector+' · '+d.team,'Prochain créneau':next||'Aucun','Agent proposé':agent||'Aucun'},
          staff.length!==new Set(staff).size && 'Un agent est présent deux fois dans la rotation.',
          d.last && last===-1 && 'Le dernier agent ne figure pas dans la rotation.',
          !agent && 'Aucun agent disponible.',
          (!next||weekdays.some(n=>!/^[1-7]$/.test(n))) && 'Indiquez des numéros de jours de 1 à 7.')
      }
    },
    {
      id:'documentReview', module:24, title:'Pièces attendues et contrôle des références', link:'contacts',
      fields:[
        ['operation','Opération',['Vente','Bail','Mandat']],['extra','Pièces complémentaires, séparées par des virgules','text',true],
        ['received','Pièces reçues, séparées par des virgules','text'],
        ['control','Contrôle du fichier',['À contrôler','Accepté','Refusé']],
        ['ocr','Lecture de la référence',['Sans OCR','Certaine','Incertaine']],
        ['confirmedBy','Contrôleur ayant confirmé la référence','text',true]
      ],
      evaluate(d,ctx) {
        const byType={Vente:['Titre','Acte de vente'],Bail:['Bail','État des lieux'],Mandat:['Mandat']}
        const required=[...new Set([...byType[d.operation],...parts(d.extra)].map(key))]
        const received=new Set(parts(d.received))
        const missing=required.filter(k=>!received.has(k))
        const blocked=d.control!=='Accepté'
        const uncertain=d.ocr==='Incertaine' && !d.confirmedBy
        return result({'Liste de contrôle interne':required.join(', '),'Manquantes':missing.join(', ')||'Aucune',
          'Classement':blocked?'Quarantaine':uncertain?'Confirmation humaine attendue':'Vérifié'},
          ctx.stage==='approved' && blocked && 'Un fichier sans contrôle favorable reste en quarantaine.',
          ctx.stage==='approved' && missing.length && 'Complétez les pièces manquantes avant validation.',
          ctx.stage==='approved' && uncertain && 'Confirmez la référence OCR et indiquez le contrôleur.')
      }
    },
    {
      id:'originalVault',module:24,title:'Dépôt d’un original au coffre',link:'contacts',
      fields:[['reference','Référence interne de l’original','text'],['locker','Casier privé du dépositaire (auteur)','text'],
        ['received','Entrée au coffre','date'],['kind','Nature de la pièce','text'],['condition','État constaté',conditions]],
      evaluate(d,ctx){
        const exists=approved(ctx,'originalVault').some(c=>key(c.details.reference)===key(d.reference))
        return result({'Entrée':d.received,'État':d.condition},
          exists&&'Cette référence est déjà enregistrée au coffre.',
          d.received>ctx.today&&'L’entrée au coffre ne peut pas être future.')
      }
    },
    {
      id:'originalReturn',module:24,title:'Retour d’un original au coffre',link:'contacts',
      fields:[['loanId','N° du prêt visé','number'],['returned','Retour constaté','date'],['condition','État à la restitution',conditions]],
      evaluate(d,ctx){
        const loan=loanRegister(ctx.state.caseFiles||[],ctx.today).find(r=>r.id===d.loanId&&r.client===ctx.record.id)
        if(!loan||loan.returned)return result({},'Prêt en cours introuvable pour ce client.')
        return result({'Original':loan.reference,'Retour attendu':loan.due,'Retard':Math.max(0,days(loan.due,d.returned))+' j'},
          (d.returned<loan.out||d.returned>ctx.today)&&'Date de restitution incohérente.')
      }
    },
    {
      id:'originalLoan', module:24, title:'Registre de prêt des originaux', link:'contacts',
      fields:[
        ['reference','Référence interne de l’original','text'],['holder','Emprunteur','text'],['locker','Casier · auteur uniquement','text',true],
        ['out','Date de sortie','date'],['due','Retour attendu','date'],['returned','Retour constaté','date',true]
      ],
      evaluate(d,ctx) {
        const deposit=approved(ctx,'originalVault').find(c=>key(c.details.reference)===key(d.reference))
        const overlap=loanRegister(ctx.state.caseFiles||[],ctx.today).some(f=>(!ctx.id||f.id!==ctx.id)&&
          key(f.reference)===key(d.reference) && (!f.returned || f.returned>d.out) && (!d.returned || d.returned>f.out))
        return result({'Retour attendu':d.due,'Situation':d.returned?'Restitué':d.due<ctx.today?'En retard':'Emprunt en cours',
          'Retard':Math.max(0,days(d.due,d.returned||ctx.today))+' j'},
          (d.out>ctx.today || d.returned>ctx.today) && 'La sortie et le retour constatés ne peuvent pas être futurs.',
          (d.due<d.out || d.returned<d.out) && 'Le retour ne peut pas précéder la sortie.',
          deposit&&(deposit.linkedId!==ctx.record.id||deposit.details.received>d.out)&&'Vérifiez le déposant et la date d’entrée au coffre.',
          overlap && 'Un autre prêt de cet original couvre cette période.')
      }
    },
    {
      id:'privacyAccess', module:24, title:'Demande d’accès et contrôle avant remise', link:'contacts',
      fields:[
        ['request','Demande reçue le','date'],['checked','Identité vérifiée le','date',true],
        ['agent','Contrôleur de l’identité','text',true],['redacted','Données des tiers retirées ou absentes',yesNo],
        ['released','Remise effectuée le','date',true]
      ],
      evaluate(d,ctx) {
        const ready=d.checked && d.agent && d.redacted==='Oui'
        return result({'Transmission':d.released?'Remise déclarée':ready?'Prête à remettre':'Suspendue',
          'Délai':days(d.request,d.released||ctx.today)+' j'},
          [d.request,d.checked,d.released].some(v=>v>ctx.today) && 'Un événement constaté ne peut pas être futur.',
          (d.checked<d.request || d.released<d.checked) && 'Vérifiez la chronologie de la demande, du contrôle et de la remise.',
          (d.released || ctx.stage==='approved') && !ready && 'Vérifiez l’identité et retirez les données des tiers avant remise.')
      }
    },
    {
      id:'retentionReview', module:24, title:'Finalité, conservation et visa de purge', link:'agency',
      fields:[
        ['category','Catégorie de données','text'],['purpose','Finalité du traitement','text'],
        ['since','Début de conservation','date'],['duration','Durée proposée en jours','number'],
        ['hold','Conservation obligatoire ou litige',yesNo],['action','Décision',['Conserver','Proposer la purge','Purger un scan']],
        ['visa','Référence du visa de purge','text',true],
        ['targetScan','N° de scan à supprimer','number',true],['targetDigest','Empreinte SHA-256 de la cible','text',true]
      ],
      evaluate(d,ctx) {
        const valid=Number.isSafeInteger(d.duration) && d.duration>0 && d.duration<=days(d.since,'9999-12-31')
        const deadline=valid?shift(d.since,d.duration):''
        const targeted=d.action==='Purger un scan'
        const purge=targeted||d.action==='Proposer la purge'
        const suspended=d.hold==='Oui'||approved(ctx,'retentionReview').some(c=>key(c.details.category)===key(d.category)&&c.details.hold==='Oui')
        return result({'Échéance':deadline||'Durée à préciser','Purge':suspended||!valid||deadline>ctx.today?'Exclue':purge&&d.visa&&ctx.stage==='approved'?(targeted?'Exécution séparée après visa':'Éligibilité visée · aucune suppression'):'Visa requis','Conservation':suspended?'Obligatoire':deadline && deadline<=ctx.today?'À réexaminer':'En cours'},
          targeted&&(!(d.targetScan>0)||!Number.isSafeInteger(d.targetScan)||!/^[0-9a-f]{64}$/.test(d.targetDigest||'')||!['document','photo','id_card'].includes(d.category))&&'Vérifiez le scan pour renseigner sa date et son empreinte.',
          !targeted&&(d.targetScan||d.targetDigest)&&'Sélectionnez la décision Purger un scan pour désigner une pièce.',
          targeted&&ctx.state.caseFiles?.some(f=>f.id!==ctx.id&&f.caseType==='retentionReview'&&f.details.targetScan===d.targetScan&&['approved','review'].includes(f.stage)&&!f.execution)&&'Une demande de purge existe déjà pour ce scan.',
          !valid && 'Indiquez une durée de conservation valide en jours.',
          d.since>ctx.today && 'Le début de conservation ne peut pas être futur.',
          purge && suspended && 'Cette catégorie reste soumise à conservation obligatoire.',
          purge && deadline>ctx.today && 'Le délai de conservation n’est pas écoulé.',
          purge && ctx.stage==='approved' && !d.visa && 'Le visa de purge est requis. Aucune donnée ne sera effacée automatiquement.')
      }
    },
    {
      id:'privacyIncident', module:24, title:'Incident de confidentialité et mesures prises', link:'agency',
      fields:[
        ['incident','Référence interne sans donnée personnelle','text'],['event','Détection le','date'],
        ['eventTime','Heure de détection UTC (HH:MM)','text'],['impact','Nature',['Divulgation','Perte','Altération','Indisponibilité']],
        ['action','Mesure prise, sans contenu des pièces','text'],['date','Intervention le','date'],['time','Heure UTC (HH:MM)','text']
      ],
      evaluate(d,ctx) {
        const valid=[d.eventTime,d.time].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t))
        const minutes=valid?(Date.parse(d.date+'T'+d.time+'Z')-Date.parse(d.event+'T'+d.eventTime+'Z'))/60000:null
        const prior=history(ctx,'privacyIncident').filter(r=>key(r.incident)===key(d.incident))
        return result({'Mesures consignées':String(prior.length+1),'Mesure':d.action,'Intervention UTC':d.date+' '+d.time,'Délai':minutes!=null && minutes>=0 ? minutes+' min':'À corriger'},
          prior.some(r=>r.event!==d.event||r.eventTime!==d.eventTime||r.impact!==d.impact)&&'Conservez la détection et la nature de l’incident initial.',
          prior.some(r=>r.date===d.date&&r.time===d.time&&key(r.action)===key(d.action))&&'Cette intervention est déjà inscrite.',
          !valid && 'Saisissez les heures au format HH:MM.',
          d.date>ctx.today && 'La mesure doit déjà avoir été prise.',
          minutes<0 && 'La mesure ne peut pas précéder la détection.')
      }
    },
    {
      id:'branchActivity',module:25,title:'Relevé journalier par établissement',link:'agency',
      fields:[['entity','Établissement','text'],['date','Journée','date'],['sector','Secteur','text'],
        ['amount','Encaissements du jour (FCFA)','number'],['proof','Référence du journal','text']],
      evaluate(d,ctx){
        const branch=history(ctx,'branchLicense').filter(r=>key(r.entity)===key(d.entity)).sort((a,b)=>b.checked.localeCompare(a.checked))[0]
        const duplicate=history(ctx,'branchActivity').some(r=>key(r.entity)===key(d.entity)&&r.date===d.date&&key(r.sector)===key(d.sector))
        return result({'Établissement':branch?.unit||'Inconnu','Encaissements':money(d.amount)},
          !branch && 'Validez la fiche de l’établissement.',
          branch?.closed && branch.closed<=d.date && 'Établissement fermé à cette date.',
          d.date>ctx.today && 'La journée doit être passée ou en cours.',
          d.amount<0 && 'Montant négatif interdit.',duplicate && 'Un relevé existe déjà pour cette journée et ce secteur.')
      }
    },
    {
      id:'branchComparison',module:25,title:'Comparaison des encaissements à périmètre constant',link:'agency',
      fields:[['a','Établissement A','text'],['b','Établissement B','text'],['sector','Secteur commun','text'],
        ['start','Première journée','date'],['end','Dernière journée incluse','date']],
      evaluate(d,ctx){
        const rows=history(ctx,'branchActivity').filter(r=>r.date>=d.start&&r.date<=d.end&&key(r.sector)===key(d.sector))
        const series=name=>new Map(rows.filter(r=>key(r.entity)===key(name)).map(r=>[r.date,r.amount]))
        const a=series(d.a),b=series(d.b)
        const common=[...a.keys()].filter(date=>b.has(date))
        const sum=items=>common.reduce((s,date)=>s+BigInt(items.get(date)),0n)
        const first=sum(a),second=sum(b)
        return result({'Journées communes':String(common.length),'Journées sans équivalent exclues':String(a.size+b.size-2*common.length),
          'A':d.a+' · '+money(first),'B':d.b+' · '+money(second),'Écart A − B':money(first-second)},
          key(d.a)===key(d.b) && 'Choisissez deux établissements distincts.',d.end<d.start && 'Période inversée.',
          !common.length && 'Aucun relevé commun sur cette période et ce secteur.')
      }
    },
    {
      id:'migrationReplay',module:25,title:'Plan de reprise après interruption',link:'agency',
      fields:[['registry','Registre source','text'],['batch','Lot de reprise','text'],
        ['rows','Identifiants à examiner, séparés par virgules','text'],['done','Déjà importés dans ce lot, séparés par virgules','text',true]],
      evaluate(d,ctx){
        const rows=parts(d.rows),done=parts(d.done)
        const seen=new Set(history(ctx,'migrationReplay').filter(r=>key(r.registry)===key(d.registry)).flatMap(r=>parts(r.done)))
        for(const r of history(ctx,'legacyOwner'))if(key(r.registry)===key(d.registry))seen.add(key(r.legacy))
        done.forEach(ref=>seen.add(ref))
        const pending=[...new Set(rows)].filter(ref=>!seen.has(ref))
        return result({'À reprendre une seule fois':pending.join(', ')||'Aucune ligne','Lignes ignorées':String(rows.length-pending.length)},
          !rows.length && 'Indiquez les identifiants du lot.',
          done.some(ref=>!rows.includes(ref)) && 'Une ligne déclarée importée est absente du lot.')
      }
    },
    {
      id:'restoreCheck',module:25,title:'Contrôle après restauration d’un bien de test',link:'properties',
      fields:[['snapshot','Référence de l’instantané','text'],['documents','Documents attendus','number'],['photos','Photos attendues','number'],
        ['opened','Pièces rouvertes manuellement depuis le dossier restauré','number']],
      evaluate(d,ctx){
        const files=ctx.record.attachments||[]
        const count=category=>files.filter(f=>f.category===category&&/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(f.image)).length
        const docs=count('document'),photos=count('photo')
        return result({'Bien':String(ctx.record.id),'Documents liés':String(docs),'Photos liées':String(photos),'Ouvertures attestées':String(d.opened)},
          d.documents<0||d.photos<0||d.documents+d.photos<1?'Manifeste vide ou invalide.':'',
          docs!==d.documents||photos!==d.photos||files.length!==docs+photos?'Les pièces liées ne correspondent pas au manifeste.':'',
          d.opened<0||d.opened>files.length?'Nombre d’ouvertures impossible.':'',
          ctx.stage==='approved'&&d.opened!==files.length&&'Vérifiez l’ouverture de toutes les pièces avant validation.')
      }
    },
    {
      id:'conflictReview',module:25,title:'Arbitrage d’une modification concurrente',link:'agency',
      fields:[['reference','Dossier et champ concernés','text'],['local','Version locale','text'],['remote','Version distante','text'],
        ['choice','Décision',['Locale','Distante','Fusion']],['merged','Valeur fusionnée','text',true],['reason','Motif','text']],
      evaluate(d){
        const chosen=d.choice==='Locale'?d.local:d.choice==='Distante'?d.remote:d.merged
        return result({'Locale':d.local,'Distante':d.remote,'Valeur proposée':chosen||'À compléter'},
          d.local===d.remote && 'Les versions sont identiques.',
          d.choice==='Fusion'&&!d.merged&&'Saisissez la valeur fusionnée.',
          d.choice!=='Fusion'&&d.merged&&'Retirez la fusion inutilisée.')
      }
    },
    {
      id:'migrationInventory', module:25, title:'Inventaire et contrôle de reprise des registres', link:'agency',
      fields:[
        ['expected','Registres JSON attendus, séparés par des virgules','text'],
        ['found','Registres JSON reçus, séparés par des virgules','text'],
        ['rows','Lignes source','number'],['imported','Lignes reprises','number'],
        ['quarantine','Lignes ambiguës isolées','number'],['duplicates','Doublons justifiés, ignorés','number']
      ],
      evaluate(d,ctx) {
        const files=parts(d.found), required=parts(d.expected)
        const missing=required.filter(f=>!files.includes(f)), extra=files.filter(f=>!required.includes(f))
        const delta=d.rows-d.imported-d.quarantine-d.duplicates
        return result({'Fichiers absents':missing.join(', ')||'Aucun','Non attendus':extra.join(', ')||'Aucun',
          'Lignes non rapprochées':String(delta),'Quarantaine':String(d.quarantine)},
          [d.rows,d.imported,d.quarantine,d.duplicates].some(n=>n<0) && 'Les volumes ne peuvent pas être négatifs.',
          [files,required].some(arr=>!arr.length || arr.length!==new Set(arr).size) && 'Chaque liste doit contenir des noms de fichiers distincts.',
          delta<0 && 'Le décompte dépasse le volume source.',
          ctx.stage==='approved' && (missing.length||extra.length||delta||d.quarantine) && 'Rapprochez les fichiers et traitez toutes les lignes avant validation.')
      }
    },
    {
      id:'legacyOwner', module:25, title:'Correspondance des anciens dossiers propriétaires', link:'contacts',
      fields:[
        ['registry','Registre source','text'],['legacy','Identifiant d’origine, zéros compris','text'],
        ['matches','Nombre de correspondances possibles','number'],
        ['matchProof','Preuve de rapprochement',['Référence vérifiée','À examiner']]
      ],
      evaluate(d,ctx) {
        const prior=others(ctx,'legacyOwner').find(({details:f,stage,approvedBy})=>
          (stage==='approved'||stage==='archived'&&approvedBy)&&key(f.registry)===key(d.registry)&&key(f.legacy)===key(d.legacy))
        const ambiguous=d.matches!==1 || d.matchProof!=='Référence vérifiée' || ctx.record.role!=='Propriétaire'
        return result({'Référence source':d.legacy,'Contact cible':prior?String(prior.linkedId):ambiguous?'Non attribué':String(ctx.record.id),'Statut':prior?'Déjà rapproché':ambiguous?'Quarantaine':'Correspondance unique'},
          d.matches<0 && 'Nombre de correspondances invalide.',
          prior && 'Cet identifiant a déjà été repris dans ce registre.',
          ctx.stage==='approved' && ambiguous && 'Le rapprochement exige un propriétaire unique et vérifié.')
      }
    },
    {
      id:'migrationBalance', module:25, title:'Rapprochement des soldes avant bascule', link:'agency',
      fields:[
        ['ledger','Registre ou compte contrôlé','text'],['cutoff','Date d’arrêté commune','date'],
        ['before','Solde source signé (FCFA)','number'],['after','Solde repris signé (FCFA)','number'],
        ['justified','Écart justifié signé (FCFA)','number',true],['reason','Justificatif de l’écart','text',true]
      ],
      evaluate(d,ctx) {
        const delta=BigInt(d.after)-BigInt(d.before)
        const unexplained=delta-BigInt(d.justified||0)
        return result({'Écart brut':money(delta),'Écart inexpliqué':money(unexplained),'Bascule':unexplained || (d.justified&&!d.reason)?'Bloquée':'Soldes rapprochés'},
          d.cutoff>ctx.today && 'L’arrêté de reprise ne peut pas être futur.',
          d.justified && !d.reason && 'Indiquez la preuve de la correction du solde.',
          ctx.stage==='approved' && unexplained!==0n && 'Un écart inexpliqué, même d’un franc, bloque la bascule.')
      }
    },
    {
      id:'syncAnomaly', module:25, title:'Ancienneté des anomalies de synchronisation', link:'agency',
      fields:[
        ['device','Référence du poste','text'],['operation','Référence locale de l’opération','text'],
        ['since','Premier échec','date'],['kind','Anomalie',['Connexion','Conflit de version','Doublon','Droits','Autre']],
        ['fixed','Résolution constatée le','date',true]
      ],
      evaluate(d,ctx) {
        const open=[d,...others(ctx,'syncAnomaly').filter(f=>['review','approved'].includes(f.stage)).map(f=>f.details)]
          .filter(f=>!f.fixed && f.since<=ctx.today).sort((a,b)=>a.since.localeCompare(b.since))
        return result({'Signalements ouverts':String(open.length),'Plus ancien signalement':open[0]?.since||'Aucun',
          'Ancienneté maximale':open.length?days(open[0].since,ctx.today)+' j':'Non applicable'},
          (d.since>ctx.today || d.fixed>ctx.today || d.fixed<d.since) && 'Vérifiez les dates de premier échec et de résolution.')
      }
    },
    {
      id:'marketableStock', module:25, title:'Stock commercialisable par lotissement', link:'developments',
      fields:[['scope','Périmètre',['Tout le lotissement','Phase']],['phase','Code de la phase','text',true]],
      evaluate(d,ctx) {
        const {lots=[],mandates=[],caseFiles=[]}=ctx.state
        const rows=lots.filter(l=>l.status!=='Inactif'&&l.developmentId===ctx.record.id && (d.scope!=='Phase' || key(l.phaseCode)===key(d.phase)))
        let sold=0,reserved=0,frozen=0,other=0,available=0,value=0n
        // Chaque lot contribue à une seule catégorie, même si plusieurs verrous s’appliquent.
        for (const lot of rows) {
          if (lot.status==='Vendu') sold++
          else if (lot.status==='Réservé') reserved++
          else if (lot.freeze) frozen++
          else if (lot.status!=='Disponible' || globalThis.logisLand.reasons(ctx.record,lot,mandates,ctx.today).length ||
            globalThis.logisOptionLock?.({...lot,clientId:null},caseFiles,ctx.today).length) other++
          else { available++; value+=BigInt(lot.price) }
        }
        return result({'Lots':String(rows.length),'Vendus':String(sold),'Réservés':String(reserved),'Autres lots gelés':String(frozen),
          'Autres exclusions':String(other),'Commercialisables':String(available),'Valeur disponible':money(value)},
          d.scope==='Phase' && !d.phase && 'Indiquez le code de phase.',
          d.scope==='Phase' && d.phase && !rows.length && 'Aucun lot de cette phase dans le lotissement.')
      }
    },
    {
      id:'transferDuration', module:25, title:'Durée entre délivrance de l’ACD et mutation', link:'developments',
      fields:[['start','ACD délivrés à partir du','date'],['end','ACD délivrés jusqu’au','date']],
      evaluate(d,ctx) {
        const lots=new Set((ctx.state.lots||[]).filter(l=>l.developmentId===ctx.record.id).map(l=>l.id))
        const tracked=new Map()
        for (const c of approved(ctx,'urbanDeed')) {
          const info=c.details
          if(!lots.has(c.linkedId)||!info.issued||info.issued<d.start||info.issued>d.end)continue
          const ref=c.linkedId+'/'+key(info.reference)
          if (!tracked.has(ref) || tracked.get(ref).id<c.id) tracked.set(ref,c)
        }
        const closed=[...tracked.values()].map(c=>c.details)
          .filter(f=>f.publication==='Accomplie' && f.confirmed>=f.issued && f.confirmed<=ctx.today)
        const mean=closed.reduce((sum,f)=>sum+days(f.issued,f.confirmed),0)/closed.length
        return result({'Mutations confirmées':String(closed.length),'Dossiers ouverts exclus':String(tracked.size-closed.length),
          'Délai moyen':closed.length?mean.toLocaleString('fr-FR',{maximumFractionDigits:1})+' j':'Non applicable'},
          (d.end<d.start || d.end>ctx.today) && 'La période doit être ordonnée et se terminer au plus tard aujourd’hui.')
      }
    },
    {
      id:'rentCollection', module:25, title:'Taux de recouvrement mensuel à date', link:'agency',
      fields:[['cutoff','Date d’arrêté du mois','date']],
      evaluate(d,ctx) {
        const {due,received,count}=rentWindow(ctx.state,d.cutoff.slice(0,7)+'-01',d.cutoff,d.cutoff)
        return result({'Échéances exigibles':String(count),'Exigible du mois':money(due),'Reçu sur ces échéances':money(received),
          'Reste à percevoir':money(due-received),'Recouvrement':rate(received,due)},
          (!Number.isSafeInteger(due)||!Number.isSafeInteger(received)) && 'Montants cumulés trop élevés.',
          d.cutoff>ctx.today && 'Une date d’arrêté future n’est pas admise.')
      }
    },
    {
      id:'rentForecast', module:25, title:'Prévisions locatives sur 90 jours', link:'agency',
      fields:[['start','Premier jour de la prévision','date']],
      evaluate(d,ctx) {
        if (d.start>'9999-10-03') return result({},'Date trop éloignée pour calculer les 90 jours.')
        const end=shift(d.start,89)
        const {due,received}=rentWindow(ctx.state,d.start,end,ctx.today)
        const promises=(ctx.state.recoveries||[]).filter(r=>r.status==='Promesse' && r.promisedDate>=d.start && r.promisedDate<=end)
        return result({'Fin incluse':end,'Échéances contractuelles':money(due),'Règlements déjà confirmés':money(received),
          'Reste prévisionnel':money(due-received),'Promesses distinctes, non additionnées':money(promises.reduce((sum,r)=>sum+BigInt(r.promisedAmount||0),0n))},
          (!Number.isSafeInteger(due)||!Number.isSafeInteger(received)) && 'Montants cumulés trop élevés.',
          d.start<ctx.today && 'Choisissez une date de départ à partir d’aujourd’hui.')
      }
    }
  )
})()

// La consultation prépare une cible. La suppression nécessite un visa puis une action distincte.
globalThis.mountPurgeTarget=(form,row,read)=>{
  const field=name=>form.elements.namedItem(name)
  const action=field('action'),scan=field('targetScan'),digest=field('targetDigest')
  const since=field('since'),category=field('category')
  const panel=document.createElement('section')
  panel.className='stack'
  panel.innerHTML='<small>Le numéro figure dans l’historique du scanner. Cette décision cible une seule fiche du scanner de l’agence, ses deux faces et son texte extrait. Le visa ne supprime rien. Les sauvegardes antérieures restent intactes.</small><button type="button" class="btn">Vérifier le scan</button><span role="status"></span>'
  const button=panel.querySelector('button'),status=panel.querySelector('span')
  form.querySelector('fieldset').after(panel)
  digest.readOnly=true
  let generation=0
  function refresh(){
    const targeted=action.value==='Purger un scan'
    for(const node of [panel,scan.parentElement,digest.parentElement])node.style.display=targeted?'':'none'
    since.readOnly=category.readOnly=targeted
    button.hidden=read
  }
  function invalidate(){
    generation++
    button.disabled=false
    status.textContent=''
    digest.value=''
    since.value=category.value=''
  }
  refresh()
  if(read)return
  scan.addEventListener('input',invalidate)
  let previous=action.value
  action.addEventListener('input',()=>{
    if(previous==='Purger un scan'||action.value==='Purger un scan'){scan.value='';invalidate()}
    previous=action.value
    refresh()
  })
  button.onclick=async()=>{
    invalidate()
    const id=Number(scan.value),ticket=generation
    if(!Number.isSafeInteger(id)||id<=0)return status.textContent='Indiquez le numéro du scan.'
    button.disabled=true
    status.textContent='Contrôle en cours…'
    try{
      const target=await api('scanner/purge-target/'+id)
      if(ticket!==generation||!form.isConnected)return
      if(target.id!==id)throw Error('Cible différente du scan demandé.')
      digest.value=target.digest
      category.value=target.category
      since.value=target.since
      status.textContent='Scan n° '+id+' · '+target.category+' · enregistré le '+target.since+'. Vérifiez la durée de conservation applicable.'
    }catch(error){if(ticket===generation)status.textContent=error.message}
    finally{
      if(ticket===generation){
        button.disabled=false
        digest.dispatchEvent(new Event('input',{bubbles:true}))
      }
    }
  }
}
