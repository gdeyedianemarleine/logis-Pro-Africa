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
  const yesNo = ['Non','Oui']

  // Le calcul reprend la règle du serveur : un loyer entier pour chaque mois couvert.
  function rentWindow(state,start,end,asOf) {
    const paid = new Map()
    for (const p of state.payments || []) {
      if (p.date > asOf) continue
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
          'Situation':inactive?'Établissement fermé':expired?'Agrément expiré':d.activity,
          'Série':key(d.prefix)+'-'+ctx.today.slice(0,4)+'-…',
          'Contrôle':d.checked+' · '+d.controller+' · '+d.source
        },
        d.checked>ctx.today && 'La date du contrôle ne peut pas être future.',
        !/^[A-Z0-9][A-Z0-9-]{0,15}$/.test(key(d.prefix)) && 'Préfixe attendu sur 1 à 16 caractères, lettres, chiffres et tirets.',
        distinct.some(f=>key(f.prefix)===key(d.prefix)) && 'Cette série est déjà attribuée à un autre établissement.',
        distinct.some(f=>key(f.license)===key(d.license) && [f.unit,d.unit].includes('Filiale')) && 'La filiale doit présenter son propre agrément.',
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
      id:'delegationCheck', module:1, title:'Simulation d’une délégation temporaire', link:'agency',
      fields:[
        ['holder','Titulaire','text'],['substitute','Suppléant','text'],
        ['start','Premier jour','date'],['end','Dernier jour inclus','date'],
        ['status','Statut du suppléant',['Actif','Suspendu']],
        ['scope','Périmètre',['Même agence','Autre agence']],
        ['right','Droit délégué',['Lecture','Lecture et modification']],
        ['action','Action simulée',['Consulter','Modifier']],['asOf','Date de simulation','date']
      ],
      evaluate(d) {
        const reasons=[]
        if (d.status==='Suspendu') reasons.push('Intermédiaire suspendu')
        if (d.asOf<d.start || d.asOf>d.end) reasons.push('Hors période de délégation')
        if (d.action==='Modifier' && (d.scope==='Autre agence' || d.right==='Lecture')) reasons.push('Lecture seule')
        return result({'Simulation':reasons.length?'Refus · '+reasons.join(' · '):'Compatible avec la délégation','Fin incluse':d.end},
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
      evaluate(d) {
        const staff=parts(d.roster), excluded=new Set(parts(d.absent)), weekdays=parts(d.weekdays)
        const last=staff.indexOf(key(d.last))
        const agent=[...staff.slice(last+1),...staff.slice(0,last+1)].find(a=>!excluded.has(a))
        const next=Array.from({length:14},(_,i)=>shift(d.from,i)).find(date=>
          date!==d.closure && weekdays.includes(String(new Date(date).getUTCDay() || 7)))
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
      id:'originalLoan', module:24, title:'Registre de prêt des originaux', link:'contacts',
      fields:[
        ['reference','Référence interne de l’original','text'],['holder','Emprunteur','text'],
        ['out','Date de sortie','date'],['due','Retour attendu','date'],['returned','Retour constaté','date',true]
      ],
      evaluate(d,ctx) {
        const overlap=approved(ctx,'originalLoan').some(({details:f})=>
          key(f.reference)===key(d.reference) && (!f.returned || f.returned>d.out) && (!d.returned || d.returned>f.out))
        return result({'Retour attendu':d.due,'Situation':d.returned?'Restitué':d.due<ctx.today?'En retard':'Emprunt en cours',
          'Retard':Math.max(0,days(d.due,d.returned||ctx.today))+' j'},
          (d.out>ctx.today || d.returned>ctx.today) && 'La sortie et le retour constatés ne peuvent pas être futurs.',
          (d.due<d.out || d.returned<d.out) && 'Le retour ne peut pas précéder la sortie.',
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
        ['hold','Conservation obligatoire ou litige',yesNo],['action','Décision',['Conserver','Proposer la purge']],
        ['visa','Référence du visa de purge','text',true]
      ],
      evaluate(d,ctx) {
        const valid=Number.isSafeInteger(d.duration) && d.duration>0 && d.duration<=days(d.since,'9999-12-31')
        const deadline=valid?shift(d.since,d.duration):''
        const purge=d.action==='Proposer la purge'
        return result({'Échéance':deadline||'Durée à préciser','Conservation':d.hold==='Oui'?'Obligatoire':deadline && deadline<=ctx.today?'À réexaminer':'En cours'},
          !valid && 'Indiquez une durée de conservation valide en jours.',
          purge && d.hold==='Oui' && 'Cette catégorie reste soumise à conservation obligatoire.',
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
        return result({'Mesure':d.action,'Intervention UTC':d.date+' '+d.time,'Délai':minutes!=null && minutes>=0 ? minutes+' min':'À corriger'},
          !valid && 'Saisissez les heures au format HH:MM.',
          d.date>ctx.today && 'La mesure doit déjà avoir été prise.',
          minutes<0 && 'La mesure ne peut pas précéder la détection.')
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
        const prior=approved(ctx,'legacyOwner').find(({details:f})=>key(f.registry)===key(d.registry) && key(f.legacy)===key(d.legacy))
        const ambiguous=d.matches!==1 || d.matchProof!=='Référence vérifiée' || ctx.record.role!=='Propriétaire'
        return result({'Référence source':d.legacy,'Contact cible':String(ctx.record.id),'Statut':prior?'Déjà rapproché':ambiguous?'Quarantaine':'Correspondance unique'},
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
        const rows=lots.filter(l=>l.developmentId===ctx.record.id && (d.scope!=='Phase' || key(l.phaseCode)===key(d.phase)))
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
