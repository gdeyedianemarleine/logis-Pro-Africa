// Contrôles de direction. Les simulations ne créent ni paiement ni écriture comptable.
;(() => {
  const defs = []
  const txt = (key, label, optional=false) => [key,label,'text',optional]
  const date = (key, label, optional=false) => [key,label,'date',optional]
  const num = (key, label, optional=false) => [key,label,'number',optional]
  const dec = (key, label, optional=false) => [key,label,'decimal',optional]
  const pick = (key, label, ...choices) => [key,label,choices]
  const clean = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/g,' ').toUpperCase()
  const same = (a,b) => String(a) === String(b)
  const money = amount => Math.round(amount).toLocaleString('fr-FR')+' F CFA'
  const qty = amount => amount.toLocaleString('fr-FR',{maximumFractionDigits:4})
  const sum = (rows,fn) => rows.reduce((total,row)=>total+fn(row),0)
  const day = value => Date.parse(value+'T00:00:00Z')/86400000
  const iso = value => Number.isFinite(value) ? new Date(value*86400000).toISOString().slice(0,10) : 'Date à vérifier'
  const days = (a,b) => day(b)-day(a)+1
  const cases = (ctx,type,all=false) => (ctx.state.caseFiles||[])
    .filter(c=>c.caseType===type && ['review','approved'].includes(c.stage) && !same(c.id,ctx.id) && (all||same(c.linkedId,ctx.record.id)))
  const approved = (ctx,type) => cases(ctx,type).filter(c=>c.stage==='approved').map(c=>c.details)
  const committed = (ctx,type) => (ctx.state.caseFiles||[]).filter(c=>c.caseType===type && same(c.linkedId,ctx.record.id) && !same(c.id,ctx.id) && (['approved','review'].includes(c.stage)||c.approvedBy))
  const add = (module,id,title,link,fields,check) => {
    defs.push({module,id,title,link,fields,evaluate(d,ctx){
      const errors=[]
      for (const [key,label,kind] of fields) {
        if (d[key]==null || !['number','decimal'].includes(kind)) continue
        if (!Number.isFinite(d[key]) || d[key]<0 || d[key]>1e13 || (kind==='number'&&!Number.isSafeInteger(d[key]))) {
          errors.push(label+' doit être compris entre 0 et 10 000 milliards'+(kind==='number'?' sans décimales.':'.'))
        }
      }
      const metrics=errors.length ? {} : check(d,ctx,message=>errors.push(message))
      return {errors,metrics}
    }})
  }
  const building = (id,title,fields,check) => add(7,id,title,'properties',fields,check)
  const works = (id,title,fields,check) => add(14,id,title,'developments',fields,check)
  const lease = (id,title,fields,check) => add(19,id,title,'leases',fields,check)
  const charges = (id,title,fields,check) => add(20,id,title,'properties',fields,check)

  // EX136, EX138. Comparaison inclusive sur les jours du bail, sans mutation du patrimoine.
  globalThis.logisLeaseConflicts=(contract,files)=>{
    const reasons=new Set()
    for(const file of files||[]){
      if(file.stage!=='approved'||!file.details)continue
      const d=file.details
      const linked=same(file.linkedId,contract.propertyId)
      if(file.caseType==='chargeClosure'&&linked&&contract.start<=d.end&&contract.end>=d.start)
        reasons.add('Le bien est fermé pour travaux du '+d.start+' au '+d.end+'.')
      if(file.caseType==='unitMerge'&&(linked||same(d.second,contract.propertyId))&&contract.end>=d.effective)
        reasons.add('Cette ancienne porte est concernée par une fusion à compter du '+d.effective+'.')
    }
    return [...reasons]
  }

  // EX121–124, EX127–128
  building('unitAddress','Adresse, configuration et surfaces',[
    txt('site','Site'), txt('building','Bâtiment ou villa'),txt('floor','Niveau',true),txt('door','Porte'),
    txt('entrance','Entrée commune',true),pick('use','Destination','Logement','Villa basse','Magasin','Bureau'),
    num('bedrooms','Chambres'),num('toilets','WC séparés'),dec('built','Surface bâtie (m²)'),dec('living','Surface utile ou habitable (m²)'),
    pick('basis','Surface du rapport','Bâtie','Utile ou habitable')
  ],(d,c,fail)=>{
    const address=x=>[x.site,x.building,x.floor||'RDC',x.door].map(clean).join(' / ')
    if(cases(c,'unitAddress',true).some(x=>address(x.details)===address(d))) fail('Cette porte est déjà référencée au même niveau de ce bâtiment.')
    if(d.use==='Villa basse' && d.floor && clean(d.floor)!=='RDC') fail('Une villa basse est de plain-pied.')
    if(!d.built || !d.living || d.living>d.built) fail('Vérifiez les surfaces utiles et bâties.')
    const entrance=d.entrance?new Set(cases(c,'unitAddress',true).filter(x=>x.stage==='approved'&&clean(x.details.site)===clean(d.site)&&clean(x.details.entrance)===clean(d.entrance)).map(x=>x.linkedId)):new Set()
    entrance.add(c.record.id)
    return {'Adresse interne':address(d),'Accès':d.entrance||'Individuel','Unités sur cette entrée':String(entrance.size),'Destination':d.use,'Chambres':String(d.bedrooms),'WC séparés':String(d.toilets),
      'Surface retenue':d.basis+' · '+qty(d.basis==='Bâtie'?d.built:d.living)+' m²'}
  })
  // EX129
  building('unitEquipment','Inventaire du mobilier',[
    txt('item','Équipement'),txt('inventory','Numéro d’inventaire'),txt('serial','Numéro de série',true),date('checked','Dernier contrôle')
  ],(d,c,fail)=>{
    if(cases(c,'unitEquipment',true).some(x=>clean(x.details.inventory)===clean(d.inventory))) fail('Numéro d’inventaire déjà attribué.')
    if(d.serial&&cases(c,'unitEquipment',true).some(x=>clean(x.details.serial)===clean(d.serial)&&clean(x.details.item)===clean(d.item)))fail('Cet équipement porte déjà ce numéro de série.')
    if(d.checked>c.today) fail('La date de contrôle ne peut pas être future.')
    return {'Équipement':d.item,'Inventaire':d.inventory}
  })
  // EX130–132
  building('unitSupply','Compteur et mode d’alimentation',[
    pick('network','Alimentation','CIE','SODECI','Forage'),txt('meter','Identifiant du compteur principal',true),
    txt('oldMeter','Ancien compteur',true),dec('lastIndex','Dernier index avant remplacement',true),date('effective','Mise en service')
  ],(d,c,fail)=>{
    if(d.network!=='Forage'&&!d.meter) fail('Précisez le compteur principal du réseau.')
    if(Boolean(d.oldMeter)!==(d.lastIndex!=null)) fail('Le remplacement exige l’ancien numéro et son dernier index.')
    if(d.oldMeter && clean(d.oldMeter)===clean(d.meter)) fail('Les compteurs avant et après remplacement doivent différer.')
    const latest=new Map()
    for(const row of cases(c,'unitSupply',true)){
      const id=String(row.linkedId),x=row.details
      if(row.stage!=='approved'||x.network!==d.network||(!same(id,c.record.id)&&x.effective>d.effective))continue
      if(!latest.has(id)||latest.get(id).effective<x.effective)latest.set(id,x)
    }
    const prior=latest.get(String(c.record.id))
    if(prior){
      if(prior.effective>=d.effective)fail('La mise en service doit suivre celle du compteur précédent.')
      if(prior.meter&&clean(prior.meter)!==clean(d.oldMeter))fail('Indiquez le compteur actuellement référencé et son dernier index.')
    }
    const units=new Set([String(c.record.id)])
    if(d.meter)for(const [id,x] of latest){
      if(x.effective<=d.effective&&clean(x.meter)===clean(d.meter))units.add(id)
    }
    return {'Raccordement':d.meter||'Alimentation autonome','Biens référencés sur ce compteur':String(units.size),
      'Ancien index':d.lastIndex==null?'Sans remplacement':qty(d.lastIndex)}
  })
  // EX133–135
  building('unitSiteVisit','Assainissement et accès en saison des pluies',[
    date('observed','Date du constat'),pick('access','Accès','Praticable','Difficile','Impraticable'),
    pick('water','Exposition aux eaux','Signalée','Non signalée'),date('last','Dernière vidange',true),num('interval','Périodicité de vidange (jours)',true)
  ],(d,c,fail)=>{
    if(d.observed>c.today||d.last>d.observed) fail('La dernière vidange doit précéder ou accompagner le constat, daté au plus tard aujourd’hui.')
    if(Boolean(d.last)!==(d.interval!=null)||d.interval===0||d.interval>36500) fail('Indiquez la dernière vidange et un intervalle valide en jours.')
    return {'Accès constaté':d.access+' · '+d.observed,'Exposition aux eaux':d.water+' · observation sans valeur d’expertise',
      'Prochaine vidange':d.last&&d.interval>0&&d.interval<=36500?iso(day(d.last)+d.interval):'Non planifiée'}
  })
  // EX139
  building('unitSplit','Contrôle de division d’une unité',[
    dec('first','Surface A (m²)'),dec('second','Surface B (m²)'),dec('common','Parties communes (m²)',true)
  ],(d,c,fail)=>{
    const delta=Math.round((c.record.area-d.first-d.second-(d.common||0))*10000)/10000
    if(!c.record.area||!d.first||!d.second) fail('Les surfaces d’origine et des deux unités doivent être renseignées.')
    if(delta>0) fail(qty(delta)+' m² restent à répartir.')
    if(delta<0) fail('Les surfaces réparties dépassent la surface d’origine.')
    return {'Surface initiale':qty(c.record.area||0)+' m²','Écart':Number.isFinite(delta)?qty(delta)+' m²':'Inconnu'}
  })

  // EX261–264, EX272, EX280
  // Une clôture administrative ne doit ni annuler une mesure visée ni rouvrir un chemin.
  const siteHistory=(ctx,type)=>committed(ctx,type).filter(r=>r.stage==='approved'||r.stage==='archived'&&r.approvedBy)
  const siteStamp=r=>r.history?.find(e=>e.stage==='approved')?.stamp||''
  const statements=(ctx,contract)=>siteHistory(ctx,'sitePayment').filter(r=>clean(r.details.contract)===clean(contract))
    .sort((a,b)=>siteStamp(b).localeCompare(siteStamp(a))||b.id-a.id).map(r=>r.details)
  works('siteMeasurement','Tronçon et attachement de travaux',[
    txt('section','Tronçon'),txt('lots','Lots desservis, séparés par des virgules (numéro ou îlot/numéro)'),
    txt('reference','Référence de l’attachement'),pick('work','Poste','Débroussaillage','Terrassement','Voirie'),
    dec('planned','Quantité prévue du tronçon'),dec('measured','Quantité mesurée de cet attachement'),dec('validated','Quantité validée'),
    txt('visa','Visa de dépassement',true),txt('order','Ordre de service supplémentaire',true)
  ],(d,c,fail)=>{
    const unit={'Débroussaillage':'m²','Terrassement':'m³','Voirie':'m'}[d.work]
    const lots=d.lots.split(',').map(clean)
    const existing=(c.state.lots||[]).filter(l=>l.status!=='Inactif'&&same(l.developmentId,c.record.id))
    const ids=new Set()
    for(const code of lots){
      const matches=existing.filter(l=>clean(l.number)===code||l.blockCode&&clean(l.blockCode)+'/'+clean(l.number)===code)
      if(matches.length!==1||ids.has(matches[0].id)){
        fail('Lot absent, répété ou ambigu dans ce lotissement. Précisez îlot/numéro pour '+code+'.')
        break
      }
      ids.add(matches[0].id)
    }
    if(committed(c,'siteMeasurement').some(x=>clean(x.details.reference)===clean(d.reference))) fail('Cet attachement est déjà enregistré.')
    if(!d.planned||!d.measured||d.validated>d.measured) fail('La quantité validée ne peut pas dépasser la mesure. Vérifiez le prévisionnel.')
    const prior=siteHistory(c,'siteMeasurement').map(r=>r.details).filter(x=>clean(x.section)===clean(d.section)&&x.work===d.work)
    if(prior.some(x=>x.planned!==d.planned)) fail('Le prévisionnel diffère de celui des attachements approuvés.')
    const total=d.measured+sum(prior,x=>x.measured)
    if(total-d.planned>1e-8 && !(d.visa&&d.order)) fail('Le dépassement du prévisionnel exige un visa et un ordre de service.')
    return {'Lots desservis':lots.join(', '),'Cumul mesuré':qty(total)+' '+unit,'Cumul validé':qty(d.validated+sum(prior,x=>x.validated))+' '+unit}
  })
  // EX265–267, EX276–277
  works('siteReception','Réception technique et levée des réserves',[
    txt('section','Localisation du tronçon'),date('received','Réception provisoire'),
    pick('water','Eau','Non desservi','Réseau de rue','Branchement individuel'),
    pick('power','Électricité','Non desservi','Poteaux posés','En service'),pick('drain','Caniveau','Conforme','Défaut constaté'),
    txt('defect','Réserve localisée',true),date('cleared','Date de levée',true),txt('proof','Preuve de la levée',true)
  ],(d,c,fail)=>{
    if(d.drain==='Défaut constaté'&&!d.defect) fail('Le défaut du caniveau requiert une réserve localisée.')
    if(Boolean(d.cleared)!==Boolean(d.proof)||d.cleared&&!d.defect) fail('La levée doit préciser la réserve, la date et la preuve.')
    if(d.received>c.today||d.cleared>c.today||d.cleared<d.received) fail('Vérifiez les dates de réception et de levée.')
    return {'Branchement individuel':d.water==='Branchement individuel'?'Oui':'Non','Électricité en service':d.power==='En service'?'Oui':'Non',
      'Réserve':!d.defect?'Aucune':d.cleared?'Levée le '+d.cleared:'Ouverte · '+d.section}
  })
  // EX269–270
  works('siteTask','Dépendances et retards de chantier',[
    txt('task','Code de tâche'),txt('depends','Prédécesseur',true),num('weather','Arrêt pour intempéries (jours)'),num('other','Autre retard (jours)')
  ],(d,c,fail)=>{
    const deps=new Map(cases(c,'siteTask').map(x=>[clean(x.details.task),clean(x.details.depends)]))
    const key=clean(d.task)
    if(deps.has(key)) fail('Ce code de tâche existe déjà.')
    const seen=new Set([key])
    for(let prev=clean(d.depends);prev;prev=deps.get(prev)){
      if(seen.has(prev)){fail('Dépendance circulaire entre les tâches.');break}
      if(!deps.has(prev)){fail('Le prédécesseur doit déjà exister.');break}
      seen.add(prev)
    }
    return {'Intempéries':d.weather+' j','Autres causes':d.other+' j','Retard total':(d.weather+d.other)+' j'}
  })
  // EX273–274
  works('sitePayment','Situation de travaux et retenue',[
    txt('contract','Marché'),txt('reference','Situation'),num('gross','Cumul validé (F CFA)'),num('paid','Cumul net déjà réglé (F CFA)'),
    dec('rate','Retenue contractuelle (%)'),txt('clause','Référence de la clause de retenue',true)
  ],(d,c,fail)=>{
    if(committed(c,'sitePayment').some(x=>clean(x.details.contract)===clean(d.contract)&&clean(x.details.reference)===clean(d.reference))) fail('Situation déjà enregistrée pour ce marché.')
    const last=statements(c,d.contract)[0]
    if(last&&(last.gross>d.gross||last.paid>d.paid))fail('Le cumul validé ou réglé ne peut pas diminuer par rapport à la dernière situation visée.')
    if(siteHistory(c,'siteRelease').some(r=>clean(r.details.contract)===clean(d.contract)))fail('La retenue de ce marché a déjà été libérée.')
    if(d.rate>100||d.rate&&!d.clause) fail('La retenue requiert une clause et un taux entre 0 et 100 %.')
    const held=Math.round(d.gross*d.rate/100),net=d.gross-held-d.paid
    if(net<0) fail('Le cumul déjà réglé dépasse le montant net validé.')
    return {'Retenue cumulée':money(held),'Déjà payé':money(d.paid),'Reste payable':money(net)}
  })
  // EX275, EX279
  works('siteAllocation','Ventilation des coûts communs par surface',[
    txt('invoice','Référence de facture'),num('amount','Coût commun (F CFA)'),
    txt('directCosts','Coûts directs hors part commune (n° interne du lot : F CFA, séparés par ;)',true)
  ],(d,c,fail)=>{
    if(committed(c,'siteAllocation').some(x=>clean(x.details.invoice)===clean(d.invoice))) fail('Cette facture a déjà été ventilée.')
    const lots=(c.state.lots||[]).filter(l=>l.status!=='Inactif'&&same(l.developmentId,c.record.id)).sort((a,b)=>a.id-b.id)
    const area=sum(lots,l=>l.area)
    if(!lots.length||lots.some(l=>!(l.area>0))){fail('Renseignez les surfaces de chaque lot.');return {}}
    const metrics={'Surface totale':qty(area)+' m²'}
    const direct=new Map()
    for(const pair of d.directCosts?d.directCosts.split(';'):[]){
      const match=/^\s*(\d+)\s*:\s*(\d+)\s*$/.exec(pair)
      if(!match||!lots.some(l=>l.id===+match[1])||direct.has(+match[1])||+match[2]>1e13){
        fail('Coûts directs invalides. Utilisez une ligne par lot du chantier, par exemple 12 : 35000 ; 14 : 50000.')
        return {}
      }
      direct.set(+match[1],+match[2])
    }
    if(!d.amount&&![...direct.values()].some(Boolean)){fail('Renseignez au moins un coût direct ou commun.');return {}}
    let allocated=0,covered=0
    for(const lot of lots){
      covered+=lot.area
      const cumulative=Math.round(d.amount*covered/area)
      const label='Lot '+lot.number+' · nº '+lot.id
      metrics[label]=money(cumulative-allocated)
      if(direct.has(lot.id))metrics['Direct · '+label]=money(direct.get(lot.id))
      allocated=cumulative
    }
    return metrics
  })

  // EX361–364. Le profil plafonné est explicite et enregistré avec sa version.
  lease('leaseEntryPolicy','Avance et dépôt à l’entrée',[
    pick('profile','Profil contractuel','Habitation plafonnée','Professionnel'),
    txt('version','Référence et version du règlement'),num('advance','Avance demandée (F CFA)'),num('deposit','Dépôt demandé (F CFA)')
  ],(d,c,fail)=>{
    const property=(c.state.properties||[]).find(x=>same(x.id,c.record.propertyId))
    const housing=(globalThis.propertyLayout?.residential||['Appartement','Villa','Studio','Chambre salon','Chambre','Maison','Villa duplex','Villa triplex','Duplex','Triplex']).includes(property?.type)
    const cap=2*c.record.rent,limited=d.profile==='Habitation plafonnée'
    if(property && limited!==housing) fail('Le profil ne correspond pas à la destination du bien lié.')
    if(limited&&d.advance>cap) fail('L’avance dépasse le plafond de deux mois.')
    if(limited&&d.deposit>cap) fail('Le dépôt dépasse le plafond de deux mois.')
    if(committed(c,'leaseEntryPolicy').some(({details:x})=>clean(x.version)!==clean(d.version)||x.profile!==d.profile)) fail('La version validée à l’entrée doit être conservée.')
    const paid=sum((c.state.deposits||[]).filter(r=>same(r.leaseId,c.record.id)),r=>r.amount)
    return {'Avance prévue au bail':money(c.record.advance||0),'Dépôt prévu au bail':money(c.record.deposit||0),
      'Dépôt encaissé':money(paid),'Reste à encaisser sur le dépôt':money(Math.max(0,(c.record.deposit||0)-paid)),
      'Version applicable':d.version,'Plafond par poste':limited?money(cap):'Selon le contrat professionnel',
      'Avance et dépôt':money(d.advance+d.deposit)}
  })
  // EX365
  lease('leaseEntryCost','Justificatif des frais d’entrée',[
    txt('item','Nature du frais'),txt('recipient','Bénéficiaire'),txt('basis','Base de calcul'),
    num('amount','Montant (F CFA)'),txt('receipt','Justificatif')
  ],(d,c,fail)=>{
    if(!d.amount) fail('Indiquez le montant du frais.')
    if(committed(c,'leaseEntryCost').some(x=>clean(x.details.receipt)===clean(d.receipt)&&clean(x.details.item)===clean(d.item)))fail('Ce frais figure déjà sur ce justificatif.')
    return {'Bénéficiaire':d.recipient,'Base retenue':d.basis,'Justificatif':d.receipt,'Frais':money(d.amount)}
  })
  // EX366–369. Un seul calcul par terme, sans mouvement de caisse.
  lease('leaseTermCheck','Terme, prorata et franchise',[
    date('period','Premier jour du mois'),num('occupied','Jours facturables'),pick('basis','Base de calcul','30 jours','Jours calendaires'),
    pick('waived','Franchise de loyer','Non','Oui'),num('charges','Charges maintenues (F CFA)'),num('prepaid','Avance imputée hors reçus déjà saisis (F CFA)'),
    txt('advanceReceipts','Nº des reçus d’avance de ce terme, séparés par des virgules',true)
  ],(d,c,fail)=>{
    const month=d.period.slice(0,7)
    if(!d.period.endsWith('-01')||month<c.record.start.slice(0,7)||month>c.record.end.slice(0,7)) fail('Sélectionnez le premier jour d’un mois couvert par le bail.')
    const calendar=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate()
    const length=d.basis==='30 jours'?30:calendar
    const first=Math.max(day(d.period),day(c.record.start))
    const last=Math.min(day(d.period)+calendar-1,day(c.record.end))
    const covered=last-first+1
    const maximum=covered===calendar?length:Math.min(length,covered)
    if(!d.occupied||d.occupied>maximum) fail('Le nombre de jours excède la période couverte par le bail ou la base retenue.')
    if(committed(c,'leaseTermCheck').some(x=>x.details.period===d.period)) fail('Un contrôle existe déjà pour ce terme.')
    // L’échéance ne précède jamais le début du bail. Une révision à mi-mois exige une revue.
    const dueDay=Math.max(1,Math.min(c.record.dueDay||1,calendar))
    const due=iso(Math.max(first,Math.min(last,day(d.period)+dueDay-1)))
    const revisions=approved(c,'leaseRevision').sort((a,b)=>b.effective.localeCompare(a.effective))
    const current=revisions.find(x=>day(x.effective)<=first)
    const revisedInside=revisions.some(x=>day(x.effective)>first&&day(x.effective)<=last)
    let rent=d.waived==='Oui'?0:Math.round((current?.rent??c.record.rent)*d.occupied/length)
    if(revisedInside&&d.waived!=='Oui'){
      if(d.basis!=='Jours calendaires'||d.occupied!==covered)fail('Une révision en cours de mois requiert le calcul calendaire sur la période couverte.')
      else {
        let weighted=0
        for(let i=first;i<=last;i++)weighted+=revisions.find(x=>day(x.effective)<=i)?.rent??c.record.rent
        rent=Math.round(weighted/calendar)
      }
    }
    const payments=(c.state.payments||[]).filter(p=>!p.rejectedAt&&same(p.leaseId,c.record.id))
    const forMonth=payments.filter(p=>p.month===month)
    const paid=sum(forMonth,p=>p.amount)
    // Une avance déjà encaissée consomme le plafond contractuel, mais le reçu
    // est déjà dans le total payé. Seule l'imputation hors reçu est déduite en plus.
    const refs=x=>x.advanceReceipts?x.advanceReceipts.split(',').map(clean):[]
    const requested=refs(d)
    const selected=forMonth.filter(p=>p.receipt&&requested.includes(clean(p.receipt)))
    if(new Set(requested).size!==requested.length||requested.some(ref=>!ref||selected.filter(p=>clean(p.receipt)===ref).length!==1))
      fail('Chaque reçu d’avance doit être unique, valide et associé à ce bail et à ce mois.')
    const recorded=sum(selected,p=>p.amount)
    const prior=committed(c,'leaseTermCheck')
    const assigned=new Set(prior.flatMap(x=>refs(x.details)))
    const already=sum(prior,x=>x.details.prepaid)+sum(payments.filter(p=>p.receipt&&assigned.has(clean(p.receipt))),p=>p.amount)
    const applied=d.prepaid+recorded
    if(applied>rent||applied+already>(c.record.advance||0)) fail('Avance supérieure au loyer ou au solde disponible.')
    if(d.prepaid&&d.prepaid+paid>rent+d.charges) fail('Avance hors reçus supérieure au reste dû. Vérifiez les encaissements déjà enregistrés.')
    const balance=rent-d.prepaid+d.charges-paid
    return {'Terme':'BAIL-'+c.record.id+'-'+month,'Échéance':due,'Loyer proratisé':money(rent),'Charges dues':money(d.charges),'Encaissements connus':money(paid),
      'Dont reçus d’avance':money(recorded),'Avance hors reçus':money(d.prepaid),'Avance contractuelle non affectée':money(Math.max(0,(c.record.advance||0)-already-applied)),
      'Solde à appeler':money(Math.max(balance,0)),'Excédent':money(Math.max(-balance,0))}
  })
  // EX370
  lease('leaseRegistration','Signature et enregistrement administratif',[
    date('signed','Date de signature'),date('registered','Date d’enregistrement',true),txt('receipt','Reçu administratif',true)
  ],(d,c,fail)=>{
    if(d.signed>c.today||d.registered<d.signed||d.registered>c.today) fail('La chronologie de l’enregistrement est incohérente.')
    if(Boolean(d.receipt)!==Boolean(d.registered)) fail('Associez le reçu à sa date d’enregistrement.')
    return {'Contrat signé le':d.signed,'Enregistrement':d.registered?d.registered+' · '+d.receipt:'En attente'}
  })
  // EX371–372
  lease('leaseRevision','Éligibilité et avenant au loyer',[
    date('eligible','Première date autorisée'),date('effective','Date convenue'),num('rent','Nouveau loyer (F CFA)'),txt('agreement','Référence de l’avenant')
  ],(d,c,fail)=>{
    if(d.effective<d.eligible||d.effective<c.record.start||d.effective>c.record.end) fail('La date convenue est prématurée ou hors bail.')
    if(!d.rent) fail('Le nouveau loyer doit être positif.')
    const prior=approved(c,'leaseRevision').sort((a,b)=>b.effective.localeCompare(a.effective))
    if(prior.some(x=>x.effective>=d.effective||clean(x.agreement)===clean(d.agreement)))fail('L’avenant doit être inédit et postérieur aux révisions approuvées.')
    const current=[d,...prior].find(x=>x.effective<=c.today)
    return {'Date d’effet':d.effective,'Loyer simulé aujourd’hui':money(current?.rent??c.record.rent),
      'Écart mensuel':money(d.rent-(prior[0]?.rent??c.record.rent))}
  })
  // EX374
  lease('leaseSublet','Autorisation de sous-location',[
    txt('subtenant','Sous-locataire'),pick('status','Autorisation','En attente','Accordée','Refusée'),txt('reference','Référence écrite',true)
  ],(d,c,fail)=>{
    if(d.status==='Accordée'&&!d.reference) fail('Joignez la référence de l’autorisation écrite.')
    if(c.stage==='approved'&&d.status!=='Accordée') fail('Une sous-location sans autorisation ne peut pas être validée.')
    return {'Autorisation':d.status,'Justificatif':d.reference||'Non fourni'}
  })
  // EX375–376
  lease('leaseCondition','État contradictoire et index',[
    txt('tenantNote','Réserves du locataire'),txt('ownerNote','Réserves du bailleur'),
    txt('meter','Compteur'),dec('initial','Index d’entrée'),dec('final','Index de sortie'),txt('reason','Justification d’un recul',true)
  ],(d,c,fail)=>{
    if(d.final<d.initial&&!d.reason) fail('Index en recul. Vérifiez le compteur et indiquez la cause.')
    return {'Locataire':d.tenantNote,'Bailleur':d.ownerNote,'Consommation':d.final>=d.initial?qty(d.final-d.initial):'À reconstituer'}
  })
  // EX137, EX377
  lease('leaseNotice','Congé reçu et vacance prévisionnelle',[
    date('received','Réception du congé'),date('departure','Départ prévu'),date('actual','Remise effective des clés',true)
  ],(d,c,fail)=>{
    if(d.received>c.today||d.departure<d.received||d.actual<d.received||d.actual>c.today) fail('Vérifiez les dates du congé et de la remise des clés.')
    if(d.departure<c.record.start||d.actual<c.record.start)fail('Le départ ne peut pas précéder le début du bail.')
    const closures=cases(c,'chargeClosure',true).filter(x=>x.stage==='approved'&&same(x.linkedId,c.record.propertyId)).map(x=>x.details)
    let available=iso(day(d.actual||d.departure)+1)
    for(const period of closures.sort((a,b)=>a.start.localeCompare(b.start))){
      if(period.start<=available&&available<=period.end)available=iso(day(period.end)+1)
    }
    return {'Première date hors travaux':available,'Congé reçu le':d.received,'Vacance prévisionnelle':iso(day(d.departure)+1),
      'Remise des clés':d.actual||'En attente'}
  })
  // EX378–380. Les fractions restent des propositions, jamais des décaissements.
  lease('leaseRefundPlan','Dépôt, retenues et fractions à restituer',[
    pick('kind','Qualification','Usure admise','Dommage imputé','Sans dommage'),num('cost','Montant constaté (F CFA)'),
    txt('proof','Preuve du dommage',true),num('first','Première fraction (F CFA)'),num('second','Seconde fraction (F CFA)')
  ],(d,c,fail)=>{
    const deposit=(c.state.deposits||[]).find(x=>same(x.leaseId,c.record.id))
    const settled=(c.state.settlements||[]).find(x=>same(x.leaseId,c.record.id))
    if(!deposit) fail('Le dépôt doit avoir été encaissé.')
    if((c.state.returns||[]).some(x=>same(x.leaseId,c.record.id))) fail('Un règlement de sortie existe déjà.')
    if(committed(c,'leaseRefundPlan').length) fail('Un plan de restitution existe déjà.')
    if(d.kind==='Sans dommage'&&d.cost)fail('Un montant constaté est incompatible avec une absence de dommage.')
    const hold=d.kind==='Dommage imputé'?d.cost:0
    if(hold&&!d.proof) fail('Retenue en attente de justificatif.')
    const balance=Math.max(0,(deposit?.amount||0)-hold)
    const available=settled?Math.min(balance,settled.refund||0):balance
    if(d.first+d.second>available) fail('Les restitutions dépassent le disponible.')
    return {'Retenue envisagée':money(hold),'Restituable':money(available),'Solde après fractions':money(available-d.first-d.second)}
  })

  // EX381–383
  charges('chargeReading','Relevé et consommation commune',[
    txt('meter','Compteur principal'),date('start','Début du relevé'),date('end','Fin du relevé'),
    dec('main','Volume principal'),dec('privateTotal','Total des sous-compteurs'),dec('threshold','Seuil d’alerte (%)')
  ],(d,c,fail)=>{
    if(d.end<d.start||d.end>c.today) fail('Vérifiez la période du relevé.')
    if(cases(c,'chargeReading').some(x=>clean(x.details.meter)===clean(d.meter)&&x.details.start<=d.end&&x.details.end>=d.start)) fail('Cette période recoupe un relevé existant.')
    if(d.main<d.privateTotal||d.threshold>100) fail('Vérifiez les volumes et le seuil d’alerte.')
    const common=d.main-d.privateTotal,rate=d.main?100*common/d.main:0
    return {'Consommation commune':qty(common),'Part commune':qty(rate)+' %','Inspection':rate>d.threshold?'À programmer · fuite possible':'Seuil non dépassé'}
  })
  // EX384–386
  charges('chargeOccupancy','Prorata des charges et provisions',[
    date('start','Début de période'),date('end','Fin de période'),num('occupied','Jours occupés'),num('bill','Quote-part totale du bien (F CFA)'),
    num('provisions','Provisions reçues (F CFA)')
  ],(d,c,fail)=>{
    const total=days(d.start,d.end)
    if(total<=0||d.occupied>total){fail('Les jours occupés doivent appartenir à la période.');return {}}
    const leases=(c.state.leases||[]).filter(l=>same(l.propertyId,c.record.id))
    if(leases.length){
      const occupation=duration(union(leases.map(l=>[Math.max(day(l.start),day(d.start)),Math.min(day(l.end),day(d.end))])))
      if(d.occupied>occupation)fail('Les jours déclarés excèdent les jours couverts par les baux enregistrés.')
    }
    const due=Number((BigInt(d.bill)*BigInt(d.occupied)+BigInt(Math.floor(total/2)))/BigInt(total)),balance=due-d.provisions
    return {'Quote-part occupée':money(due),'Part vacante non transférée':money(d.bill-due),
      'Complément à appeler':money(Math.max(balance,0)),'Crédit à reporter':money(Math.max(-balance,0))}
  })
  // EX388–390, EX395
  charges('chargeTicket','Dépannage, accès et garantie',[
    txt('reference','Numéro du ticket'),date('reported','Signalement'),pick('priority','Urgence','Critique','Urgente','Ordinaire'),
    txt('slot','Créneau accepté',true),txt('prior','Ticket d’origine sous garantie',true),num('leaseId','N° de bail du déclarant',true)
  ],(d,c,fail)=>{
    const existing=cases(c,'chargeTicket')
    if(d.leaseId!=null&&!(c.state.leases||[]).some(x=>same(x.id,d.leaseId)&&same(x.propertyId,c.record.id)&&x.start<=d.reported&&d.reported<=x.end))
      fail('Le bail du déclarant doit couvrir ce logement à la date du signalement.')
    if(existing.some(x=>clean(x.details.reference)===clean(d.reference))) fail('Ce ticket existe déjà.')
    if(d.prior&&!approved(c,'chargeTicket').some(x=>clean(x.reference)===clean(d.prior)&&x.reported<=d.reported)) fail('Le ticket d’origine doit être antérieur ou du même jour et approuvé pour ce bien.')
    if(d.reported>c.today) fail('Un signalement ne peut pas être futur.')
    const target={Critique:0,Urgente:1,Ordinaire:7}[d.priority]
    const address=approved(c,'unitAddress')[0]
    const door=address?[address.site,address.building,address.floor||'RDC',address.door].join(' / '):'Bien n° '+c.record.id
    return {'Bien concerné':c.record.name,'Porte':door,'Date cible indicative':iso(day(d.reported)+target),'Accès':d.slot||'À convenir','Garantie':d.prior||'Non demandée'}
  })
  // EX391–394
  charges('chargeContractor','Mandat et règlement d’intervention',[
    num('budget','Budget autorisé (F CFA)'),num('bill','Facture fournisseur (F CFA)'),num('advance','Avance versée (F CFA)'),
    txt('approval','Accord du bailleur',true),pick('service','Service fait','Accepté','Refusé','À contrôler'),
    num('disputed','Part contestée (F CFA)'),pick('responsibility','Responsabilité locative','Validée','En attente','Non retenue')
  ],(d,c,fail)=>{
    const over=d.bill>d.budget&&!d.approval,blocked=over||d.service!=='Accepté'
    if(d.advance>d.bill||d.disputed>d.bill) fail('Les avances et les contestations doivent respecter la facture.')
    if(c.stage==='approved'&&over) fail('Dépassement de budget sans accord du bailleur.')
    if(c.stage==='approved'&&d.service!=='Accepté') fail('Service fait non accepté. Paiement ordinaire bloqué.')
    const advanceReview=d.advance+d.disputed>d.bill?{'Avance à régulariser':money(d.advance+d.disputed-d.bill)}:{}
    return {...advanceReview,'Reste fournisseur':blocked?'Bloqué':money(Math.max(0,d.bill-d.disputed-d.advance)),
      'Contesté':money(d.disputed),'Refacturable au locataire':money(!blocked&&d.responsibility==='Validée'?d.bill-d.disputed:0)}
  })
  // EX396–398
  charges('chargeClaim','Sinistre commun et indemnisation',[
    txt('reference','Référence du sinistre'),date('event','Date du sinistre'),date('expert','Passage de l’expert',true),
    txt('report','Référence du rapport',true),num('loss','Dommages du bien (F CFA)'),num('payment','Indemnité affectée (F CFA)')
  ],(d,c,fail)=>{
    if(d.event>c.today||d.expert<d.event||d.expert>c.today||d.report&&!d.expert) fail('Vérifiez les dates du sinistre, de l’expertise et du rapport.')
    if(d.payment>d.loss) fail('Indemnité supérieure aux dommages déclarés.')
    if(!d.loss)fail('Renseignez le montant des dommages du bien.')
    const related=cases(c,'chargeClaim',true).filter(x=>clean(x.details.reference)===clean(d.reference))
    if(related.some(x=>same(x.linkedId,c.record.id))) fail('Sinistre déjà rattaché à ce bien.')
    if(related.some(x=>x.details.event!==d.event)) fail('La date de l’événement partagé est incohérente.')
    return {'Biens concernés':String(related.length+1),'Expertise':!d.expert?'À programmer':d.report?'Rapport reçu':'Rapport attendu',
      'Reste non couvert':money(d.loss-d.payment)}
  })
  // EX136, EX140, EX399. Les dates de fermeture sont incluses dans les intervalles.
  charges('chargeClosure','Période d’indisponibilité',[
    date('start','Début de fermeture'),date('end','Dernier jour fermé'),txt('reason','Motif')
  ],(d,c,fail)=>{
    if(d.start>d.end) fail('La fermeture doit précéder la réouverture.')
    const merged=union([...approved(c,'chargeClosure'),d].map(x=>[day(x.start),day(x.end)]))
    return {'Jours fermés cumulés':String(duration(merged)),'Situation du jour':merged.some(([a,b])=>a<=day(c.today)&&day(c.today)<=b)?'Indisponible':'Hors fermeture'}
  })
  function union(periods){
    const result=[]
    for(const [a,b] of periods.filter(([a,b])=>a<=b).sort((x,y)=>x[0]-y[0])){
      const last=result.at(-1)
      if(last&&a<=last[1]+1) last[1]=Math.max(last[1],b)
      else result.push([a,b])
    }
    return result
  }
  const duration=periods=>sum(periods,([a,b])=>b-a+1)
  building('unitVacancy','Bilan de vacance hors travaux',[
    date('start','Premier jour du bilan'),date('end','Dernier jour du bilan')
  ],(d,c,fail)=>{
    if(d.start>d.end){fail('Période inversée.');return {}}
    const clip=x=>[Math.max(day(x.start),day(d.start)),Math.min(day(x.end),day(d.end))]
    const closures=approved(c,'chargeClosure').map(clip)
    const leases=(c.state.leases||[]).filter(x=>same(x.propertyId,c.record.id)).map(clip)
    const closed=duration(union(closures)),reserved=duration(union([...closures,...leases]))
    return {'Fermeture pour travaux':closed+' j','Occupation hors travaux':(reserved-closed)+' j','Vacance hors travaux':(days(d.start,d.end)-reserved)+' j'}
  })


  // EX125–126
  building('unitAnnex','Dépendance et autonomie du bail',[
    txt('reference','Référence de la dépendance'),pick('kind','Nature','Parking','Garage','Cellier'),
    pick('mode','Rattachement','Inclus','Location séparée'),num('separateLease','Numéro du bail indépendant',true)
  ],(d,c,fail)=>{
    if(cases(c,'unitAnnex').some(x=>clean(x.details.reference)===clean(d.reference))) fail('Cette dépendance est déjà affectée.')
    const included=d.mode==='Inclus'
    const linked=(c.state.leases||[]).find(x=>same(x.id,d.separateLease))
    if(included&&d.separateLease!=null) fail('Une annexe incluse ne peut pas avoir de bail séparé.')
    if(!included&&cases(c,'unitAnnex',true).some(x=>same(x.details.separateLease,d.separateLease)))fail('Ce bail indépendant couvre déjà une dépendance.')
    if(!included&&(!linked||same(linked.propertyId,c.record.id))) fail('Renseignez un bail indépendant sur une autre unité.')
    return {'Disponibilité':included?'Incluse dans le logement':'Bail indépendant nº '+d.separateLease,
      'Loyer indépendant':!included&&linked?money(linked.rent):'Aucun',
      'Échéancier indépendant':!included&&linked?'Du '+linked.start+' au '+linked.end+' · le '+linked.dueDay+' de chaque mois':'Sans échéancier séparé'}
  })
  // EX271
  works('siteComparison','Comparaison des devis à quantité identique',[
    txt('item','Poste'),dec('quantity','Quantité commune'),num('priceA','Prix unitaire A (F CFA)',true),num('priceB','Prix unitaire B (F CFA)',true)
  ],(d,c,fail)=>{
    if(!d.quantity || (d.priceA==null&&d.priceB==null)) fail('Précisez la quantité et au moins un prix.')
    if([d.priceA,d.priceB].some(p=>p!=null&&!Number.isSafeInteger(Math.round(p*d.quantity))))fail('Montant du devis trop élevé.')
    const cost=p=>p==null?'Non chiffré':money(p*d.quantity)
    return {'Offre A':cost(d.priceA),'Offre B':cost(d.priceB),'Écart':d.priceA==null||d.priceB==null?'Non comparable':money(Math.abs(d.priceA-d.priceB)*d.quantity)}
  })
  // EX278
  works('siteRelease','Contrôle de libération de la retenue',[
    txt('contract','Marché'),txt('reference','Dernière situation visée'),txt('visa','Référence du visa de libération')
  ],(d,c,fail)=>{
    const situations=statements(c,d.contract)
    const situation=situations.find(x=>clean(x.reference)===clean(d.reference))
    if(!situation||situation!==situations[0]||!Math.round(situation.gross*situation.rate/100)) fail('Indiquez la dernière situation cumulée approuvée avec retenue.')
    if(committed(c,'siteRelease').some(x=>clean(x.details.contract)===clean(d.contract))) fail('Libération déjà demandée pour ce marché.')
    return {'Retenue à libérer':situation?money(situation.gross*situation.rate/100):'À vérifier'}
  })
  // EX387
  charges('chargeGuard','Ventilation du gardiennage',[
    txt('invoice','Facture de gardiennage'),num('amount','Montant total (F CFA)'),txt('served','Identifiants des biens desservis, séparés par des virgules')
  ],(d,c,fail)=>{
    const ids=d.served.split(',').map(v=>Number(v.trim())).sort((a,b)=>a-b)
    if(!ids.includes(c.record.id)||new Set(ids).size!==ids.length||ids.some(id=>!(c.state.properties||[]).some(x=>x.id===id))) {
      fail('Liste des biens desservis incorrecte ou bien lié absent.')
      return {}
    }
    const previous=cases(c,'chargeGuard',true).filter(x=>clean(x.details.invoice)===clean(d.invoice))
    if(previous.some(x=>same(x.linkedId,c.record.id))) fail('Facture déjà ventilée pour ce bien.')
    if(previous.some(x=>x.details.amount!==d.amount||x.details.served.split(',').map(Number).sort((a,b)=>a-b).join()!==ids.join())) fail('Montant ou liste incohérents avec les autres parts de cette facture.')
    const share=Math.floor(d.amount/ids.length)+(ids.indexOf(c.record.id)<d.amount%ids.length?1:0)
    return {'Biens desservis':String(ids.length),'Quote-part à parts égales':money(share)}
  })
  // EX138. Le visa prépare la fusion. L’exécution recontrôle les deux portes sans déplacer les baux.
  building('unitMerge','Fusion de deux locaux',[
    num('second','N° du second local'),txt('target','Nom de la nouvelle porte'),date('effective','Date de fusion'),txt('visa','Autorisation de fusion'),
    ['type','Type du nouveau bien si différent',globalThis.propertyLayout?.types||['Appartement','Villa','Studio','Chambre salon','Chambre','Commerce','Maison','Immeuble','Villa duplex','Villa triplex','Duplex','Triplex'],true],
    num('rent','Nouveau loyer en F CFA (par défaut, somme des loyers)',true)
  ],(d,c,fail)=>{
    const properties=c.state.properties||[]
    const first=c.record,other=properties.find(x=>same(x.id,d.second))
    if(!other||same(first.id,d.second)){fail('Choisissez un second local distinct.');return {}}
    const sources=[first,other]
    if(sources.some(p=>p.mergedInto))fail('Une ancienne porte a déjà été fusionnée.')
    if(sources.some(p=>(p.unitCount??1)!==1))fail('Individualisez chaque porte avant la fusion.')
    if(sources.some(p=>p.mergedAt&&p.mergedAt>=d.effective))fail('La date doit suivre la précédente fusion.')
    if(!same(other.ownerId,first.ownerId))fail('Les propriétaires doivent correspondre.')
    if(clean(first.city)!==clean(other.city)&&first.city&&other.city)fail('Les communes doivent correspondre.')
    const ids=sources.map(p=>p.id)
    const onSource=id=>ids.some(i=>same(id,i))
    const addresses=cases(c,'unitAddress',true).filter(x=>x.stage==='approved')
    const [a,b]=ids.map(id=>addresses.find(x=>same(id,x.linkedId))?.details)
    if(a&&b){
      if(clean(a.site)!==clean(b.site)||clean(a.building)!==clean(b.building))fail('Les deux locaux doivent appartenir au même bâtiment et au même site.')
    }else if(first.address&&other.address&&clean(first.address)!==clean(other.address)){
      fail('Adresses différentes. Faites valider les fiches de bâtiment et de porte avant la fusion.')
    }
    if(first.type&&other.type&&first.type!==other.type&&!d.type)fail('Précisez le type du nouveau bien.')
    if(properties.some(x=>clean(x.name)===clean(d.target)))fail('La nouvelle référence doit être distincte.')
    if(cases(c,'unitMerge',true).some(r=>onSource(r.linkedId)||onSource(r.details.second)||clean(d.target)===clean(r.details.target)))fail('Une fusion est déjà prévue pour ces locaux ou cette référence.')
    const leases=(c.state.leases||[]).filter(x=>onSource(x.propertyId))
    if(leases.some(l=>!l.end||l.end>=d.effective))fail('Un bail couvre ou dépasse la date de fusion.')
    if((c.state.mandates||[]).some(m=>onSource(m.propertyId)&&m.scope!=='owner_all'&&(!m.end||m.end>=d.effective)))fail('Un mandat propre à une porte couvre ou dépasse la date de fusion.')
    if((c.state.visits||[]).some(v=>onSource(v.propertyId)&&v.status==='Planifiée'&&v.date>=d.effective))fail('Replanifiez les visites des anciennes portes.')
    if(cases(c,'chargeClosure',true).some(r=>onSource(r.linkedId)&&r.stage==='approved'&&r.details.end>=d.effective))fail('Des travaux approuvés couvrent ou dépassent la date de fusion.')
    const withdrawn=new Set(cases(c,'tenantWithdrawal',true).filter(r=>r.stage==='approved').map(r=>r.details.file))
    if(cases(c,'tenantApplication',true).some(r=>onSource(r.linkedId)&&r.stage==='approved'&&!withdrawn.has(r.id)&&r.details.decision==='Admise'&&
      (r.details.holdUntil||r.details.wanted)>=c.today&&r.details.wanted>=d.effective))fail('Une candidature admise réserve encore une ancienne porte.')
    const combinedType=globalThis.propertyLayout?.mergeType(first,other,d.type)||d.type||first.type
    if(['Studio','Chambre'].includes(combinedType)||combinedType==='Chambre salon'&&first.rooms+other.rooms!==2)fail('Le type choisi est incompatible avec la somme des pièces.')
    const area=Number(first.area)+Number(other.area)
    const rent=d.rent??(first.rent+other.rent)
    if(d.rent!=null||first.rent!=null&&other.rent!=null){
      if(!Number.isSafeInteger(rent)||rent<=0)fail('Précisez un nouveau loyer positif valide.')
    }
    return {'Nouvelle porte proposée':d.target,'Type retenu':combinedType||'À vérifier',
      'Loyer retenu':Number.isSafeInteger(rent)?money(rent):'À vérifier',
      'Surface cumulée':Number.isFinite(area)&&area>0?qty(area)+' m²':'À vérifier','Locaux sources':ids.join(' + '),
      'Baux conservés':leases.map(l=>'Bail '+l.id+' sur local '+l.propertyId).join(', ')||'Aucun'}
  })

  // EX268. Une fermeture approuvée remplace le dernier itinéraire connu.
  globalThis.logisSiteRoutes=(files,id,today)=>{
    const routes=new Map()
    for(const r of files||[]){
      if(r.caseType!=='siteAccess'||!(r.stage==='approved'||r.stage==='archived'&&r.approvedBy)||!same(r.linkedId,id)||r.details.effective>today)continue
      const key=clean(r.details.code)
      if(!routes.has(key)||routes.get(key).effective<r.details.effective||routes.get(key).effective===r.details.effective&&r.details.status==='Fermé')routes.set(key,r.details)
    }
    return [...routes.values()].filter(d=>d.status==='Ouvert')
  }
  works('siteAccess','Accès provisoire au chantier',[
    txt('code','Code du chemin'),date('effective','Date d’effet'),pick('status','État','Ouvert','Fermé'),txt('route','Itinéraire si ouvert',true)
  ],(d,c,fail)=>{
    const prior=siteHistory(c,'siteAccess').map(r=>r.details).filter(x=>clean(x.code)===clean(d.code)).sort((a,b)=>b.effective.localeCompare(a.effective)||Number(b.status==='Fermé')-Number(a.status==='Fermé'))[0]
    const immediateClosure=d.status==='Fermé'&&prior?.status==='Ouvert'&&prior.effective===d.effective
    if(prior&&prior.effective>=d.effective&&!immediateClosure)fail('La date doit suivre le dernier changement.')
    if(d.status==='Ouvert'&&!d.route)fail('Indiquez un itinéraire pour cet accès.')
    if(d.status==='Fermé'&&prior?.status!=='Ouvert')fail('Aucune ouverture approuvée pour ce chemin.')
    return {'Chemin':d.code,'État':d.status,'Itinéraire':d.status==='Ouvert'?d.route:'Retiré dès la fermeture'}
  })

  // EX373. Les quittances conservent l’identité capturée lors de l’encaissement.
  lease('leaseLandlordChange','Changement de bailleur',[
    num('owner','N° du nouveau propriétaire'),date('effective','Date d’effet'),txt('deed','Référence de l’acte'),
    num('previous','N° du bailleur actuel à vérifier',true)
  ],(d,c,fail)=>{
    const property=(c.state.properties||[]).find(p=>same(p.id,c.record.propertyId))
    const previousChanges=approved(c,'leaseLandlordChange').sort((a,b)=>b.effective.localeCompare(a.effective))
    if(previousChanges.some(x=>clean(x.deed)===clean(d.deed)))fail('Cet acte a déjà été enregistré sur le bail.')
    const prior=previousChanges[0]
    const previous=property?.ownerId??prior?.owner
    if(d.previous!=null&&!same(d.previous,previous))fail('Le propriétaire actuel ne correspond pas au cédant.')
    if(property?.ownerHistory?.at(-1)?.effective>=d.effective)fail('La date doit suivre la dernière mutation du bien.')
    if(c.stage==='approved'&&d.effective>c.today)fail('Attendez la date d’effet avant de viser le changement.')
    if(!previous||same(previous,d.owner)||!(c.state.contacts||[]).some(x=>same(x.id,d.owner)&&x.role==='Propriétaire'))fail('Indiquez un propriétaire distinct et connu.')
    if(d.effective<c.record.start||d.effective>c.record.end||prior&&prior.effective>=d.effective)fail('Vérifiez la date d’effet dans la chronologie du bail.')
    const history=new Map(),transition=new Map()
    for(const p of c.state.payments||[]){
      if(p.rejectedAt||!same(p.leaseId,c.record.id)||!p.month||p.month>d.effective.slice(0,7))continue
      const key=p.snapshot?.owner?.id??p.snapshot?.property?.ownerId??'à vérifier'
      const bucket=p.month===d.effective.slice(0,7)?transition:history
      bucket.set(key,(bucket.get(key)||0)+p.amount)
    }
    const byOwner=table=>Array.from(table,([id,n])=>'N° '+id+' · '+money(n)).join(' ; ')||'Aucun encaissement'
    return {'Bien concerné':String(property?.id??'Inconnu'),'Bailleur précédent':String(previous??'Inconnu'),
      'Portée':'Changement complet pour ce bien. Les mandats restent attachés à leurs titulaires.','Nouveau bailleur proposé':d.owner+' à compter du '+d.effective,
      'Loyers des mois antérieurs par bailleur':byOwner(history),'Mois de mutation selon les reçus':byOwner(transition),
      'Prorata de mutation':d.effective.endsWith('-01')?'Début du mois':'Selon la convention à vérifier, aucune réattribution des reçus'}
  })

  globalThis.logisCases.push(...defs)
})()
