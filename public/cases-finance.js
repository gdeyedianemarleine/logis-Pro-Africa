// Contrôles internes. Les calculs ne créent ni reçu, ni paiement, ni écriture.
;(() => {
  const fcfa = value => value.toLocaleString('fr-FR')+' FCFA'
  const sum = rows => rows.reduce((total,r)=>total+r.amount,0)
  const fold = s => s.trim().normalize('NFKC').toUpperCase().replace(/\s+/g,'')
  const approved = (ctx,type) => (ctx.state.caseFiles||[]).filter(c=>c.id!==ctx.id && c.caseType===type && c.stage==='approved')
  const confirmations = (state,date) => new Map((state.reconciliations||[]).filter(r=>r.date<=date).map(r=>[r.paymentId,r]))
  const matched = (p,proof) => proof?.amount===p.amount && p.date<=proof.date &&
    (proof.ownerId==null||proof.ownerId===p.snapshot?.owner?.id) && (proof.method==null||proof.method===p.method)
  function distribute(d){
    if(!Number.isSafeInteger(d.amount)||d.amount<=0)return {errors:['Montant entier positif à répartir requis.'],metrics:{}}
    const parts=d.shares.split(',').map(s=>s.trim())
    if(parts.length<2||parts.length>20||parts.some(s=>!/^\d{1,8}$/.test(s)||!Number(s)))return {errors:['Indiquez 2 à 20 parts entières positives séparées par des virgules.'],metrics:{}}
    const total=parts.reduce((s,p)=>s+BigInt(p),0n)
    const lines=parts.map((p,i)=>{
      const n=BigInt(d.amount)*BigInt(p)
      return {i,amount:Number(n/total),rest:Number(n%total)}
    })
    const missing=d.amount-sum(lines)
    const order=[...lines].sort((a,b)=>b.rest-a.rest||a.i-b.i)
    for(let i=0;i<missing;i++)order[i].amount++
    return {errors:[],metrics:{...Object.fromEntries(lines.map(l=>['Titulaire '+(l.i+1),fcfa(l.amount)])),'Total réparti':fcfa(sum(lines))}}
  }
  const cash = [10000,5000,2000,1000,500,250,200,100,50,25,10,5,1]
  const reference = ['reference','Référence de la pièce','text']
  const date = ['date','Date du contrôle','date']
  const optional = (k,label) => [k,label,'number',true]
  const yesNo = ['Non','Oui']
  const term = ['term','Mois du loyer (choisir une date du mois)','date']
  function rejectedChecks(ctx,date){
    return new Set(validated(ctx,'checkDeposit').filter(c=>c.details.result==='Rejeté'&&c.details.date<=date).map(c=>c.linkedId))
  }
  function debt(ctx,d){
    const lease=ctx.record, month=d.term.slice(0,7)
    const errors=[]
    if(month<lease.start.slice(0,7)||month>lease.end.slice(0,7))errors.push('Le mois choisi ne fait pas partie du bail.')
    if(d.date>ctx.today)errors.push('La date de contrôle ne peut pas être future.')
    const due=month+'-'+String(lease.dueDay).padStart(2,'0')
    const start=due<lease.start?lease.start:due>lease.end?lease.end:due
    const days=Math.floor((Date.parse(d.date)-Date.parse(start))/86400000)
    const proofs=confirmations(ctx.state,d.date)
    const receipts=(ctx.state.payments||[]).filter(p=>p.leaseId===lease.id&&p.month===month&&p.date<=d.date)
    const rejected=rejectedChecks(ctx,d.date)
    const refused=receipts.filter(p=>p.method==='Chèque'&&rejected.has(p.id))
    const paid=receipts.filter(p=>!rejected.has(p.id)&&matched(p,proofs.get(p.id)))
    // Le visa peut réduire le loyer principal : les charges ne deviennent
    // pas du loyer et les versements du mois ne sont déduits qu'une fois.
    const termFile=validated(ctx,'leaseTermCheck').find(c=>c.linkedId===lease.id&&c.details.period===month+'-01')
    let principal=lease.rent
    if(termFile){
      const frozen=String(termFile.metrics?.['Loyer proratisé']??'').replace(/\s/g,'')
      if(termFile.details.waived==='Oui')principal=0
      else if(/^\d+FCFA$/.test(frozen))principal=Math.max(0,Number(frozen.slice(0,-4))-(termFile.details.prepaid||0))
      else errors.push('Montant du terme visé introuvable. Vérifiez le dossier avant relance.')
    }
    const balance=Math.max(0,principal-sum(paid))
    const age=!balance?'Soldé':days<=0?'Sans retard':days<=30?'1 à 30 jours':days<=60?'31 à 60 jours':days<=90?'61 à 90 jours':'Plus de 90 jours'
    const metrics={'Loyer exigible hors charges':fcfa(principal),'Échéance':start,'Ancienneté':age,'Reste dû':fcfa(balance),'Chèques rejetés':fcfa(sum(refused)),'Dont en attente de rapprochement':fcfa(sum(receipts)-sum(paid)-sum(refused))}
    return {errors,metrics,balance,paid,proofs}
  }
  const validated = (ctx,type) => (ctx.state.caseFiles||[]).filter(c=>c.id!==ctx.id&&c.caseType===type&&
    (c.stage==='approved'||(c.stage==='archived'&&c.approvedBy)))
  const periodClosed = (ctx,day) => approved(ctx,'monthLock').some(c=>c.details.date.slice(0,7)===day.slice(0,7))
  // Les archives sont rapprochées d’un reçu existant. Aucune ligne ne peut
  // ouvrir un paiement, prolonger une option ou produire une écriture.
  const operators=['Wave','Orange Money','MTN Money','Moov Money','Paystack']
  const operatorRef=d=>[d.operator,d.wallet,d.event].map(fold).join('/')
  const header='operateur;compte;transaction;recu;date;brut;frais;preuve;expiration'
  function parseArchive(text){
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(l=>l.trim())
    const columns=lines.shift()?.trim().toLowerCase()
    const signed=columns===header+';signature'
    if((!signed&&columns!==header)||!lines.length)throw Error('En-tête ou contenu du relevé invalide.')
    return lines.map((line,i)=>{
      const cells=line.split(';').map(v=>v.trim())
      const [operator,wallet,event,receipt,date,gross,fees,proof,expires,signature]=cells
      if(cells.length!==(signed?10:9)||(signed&&!signature)||!receipt||!/^\d+$/.test(gross)||!/^\d+$/.test(fees)||cells.some(s=>s.length>160))
        throw Error('Ligne '+(i+2)+' invalide. Vérifiez les colonnes et les montants entiers.')
      return {receipt,details:{operator,wallet,event,date,gross:Number(gross),fees:Number(fees),proof,expires:expires||undefined,signature}}
    })
  }
  function journal(receipts,operator=''){
    return receipts.filter(p=>operators.includes(p.method)&&(!operator||p.method===operator))
  }
  globalThis.logisOperatorArchive={operators,header,parseArchive,operatorRef,journal}
  const controls=[
    {
      id:'operatorArchive',module:21,title:'Retour opérateur historique · contrôle sans encaissement',link:'payments',
      fields:[['operator','Opérateur historique',operators],['wallet','Alias du compte de collecte','text'],['event','Identifiant de transaction','text'],
        ['date','Date du retour opérateur','date'],['gross','Brut client (FCFA)','number'],['fees','Frais opérateur (FCFA)','number'],
        ['proof','Référence du justificatif opérateur','text'],['expires','Expiration de l’option','date',true],
        ['signature','Signature Ed25519 de la ligne (Base64)','text',true]],
      evaluate(d,ctx){
        const errors=[],p=ctx.record
        if(d.operator!==p.method||!operators.includes(d.operator))errors.push('Choisissez le reçu historique du même opérateur.')
        if([d.wallet,d.event].some(v=>!v.trim()||v.normalize('NFKC').includes('/')))errors.push('Alias et transaction requis sans barre oblique.')
        if(!d.gross||d.fees>d.gross||d.date>ctx.today||d.date<p.date)errors.push('Date ou montants du retour incohérents.')
        if(!d.proof?.trim())errors.push('Pièce opérateur requise.')
        const origin=ctx.verifyOperatorArchive?.(d,p.receipt)??(d.signature?'pending':'unsigned')
        if(origin==='untrusted')errors.push('Signature ou clé publique de confiance absente pour ce compte opérateur.')
        if(origin==='invalid')errors.push('Signature opérateur invalide. Relevé refusé.')
        const provenance={verified:'Signature Ed25519 vérifiée',pending:'Signature à contrôler sur le serveur',
          unsigned:'Non authentifiée · contrôle documentaire',invalid:'Signature invalide',untrusted:'Origine non vérifiée'}[origin]
        const duplicate=(ctx.state.caseFiles||[]).find(c=>(ctx.id==null||c.id!==ctx.id)&&c.caseType==='operatorArchive'&&
          (['review','approved'].includes(c.stage)||c.approvedBy)&&
          (operatorRef(c.details)===operatorRef(d)||c.linkedId===p.id))
        const initial=duplicate&&(ctx.state.payments||[]).find(r=>r.id===duplicate.linkedId)
        if(duplicate)errors.push('Retour déjà documenté sur le reçu '+(initial?.receipt||duplicate.linkedId)+'.')
        const delta=d.gross-p.amount
        if(delta&&ctx.stage==='approved')errors.push('Écart de montant à résoudre manuellement.')
        const late=d.expires&&d.date>d.expires
        return {errors,metrics:{'Référence de collecte':operatorRef(d),'Reçu initial':initial?.receipt||p.receipt,
          'Brut client':fcfa(d.gross),'Frais':fcfa(d.fees),'Net crédité déclaré':fcfa(d.gross-d.fees),'Écart brut':fcfa(delta),
          'Provenance':provenance,'Vérification':delta?'Rapprochement manuel':'Contrôle documentaire uniquement',
          'Option':late?'Retour tardif, option non réactivée':'Sans modification'}}
      }
    },
    {
      id:'cashCount',module:21,title:'Billetage et écart de clôture',link:'agency',
      fields:[['desk','Guichet','text'],date,['expected','Solde théorique (FCFA)','number'],
        ...cash.map(n=>optional('units'+n,'Nombre de coupures de '+fcfa(n))),['reason','Motif de l’écart','text',true]],
      evaluate(d,ctx){
        const errors=[]
        if(d.date>ctx.today)errors.push('Le comptage ne peut pas être futur.')
        if(!cash.some(n=>d['units'+n]!==undefined))errors.push('Saisissez au moins une quantité, même nulle.')
        const total=cash.reduce((s,n)=>s+n*(d['units'+n]??0),0)
        if(!Number.isSafeInteger(total))errors.push('Total de comptage hors limites.')
        const deskKey=v=>(v||'Principal').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleUpperCase('fr')
        const session=(ctx.state.cashboxes||[]).find(b=>b.date===d.date&&deskKey(b.desk)===deskKey(d.desk)&&b.status==='Clôturée')
        if(session&&session.theoreticalBalance!==d.expected)errors.push('Le solde théorique diffère de celui de la caisse clôturée.')
        if(session&&session.countedBalance!==total)errors.push('Le billetage diffère du comptage de la caisse clôturée.')
        const gap=total-(session?.theoreticalBalance??d.expected)
        if(gap&&!d.reason&&ctx.stage==='approved')errors.push('Expliquez l’écart de fermeture avant validation.')
        return {errors,metrics:{'Source du solde':session?'Session clôturée nº '+session.id:'Solde déclaré','Espèces comptées':fcfa(total),'Écart de fermeture':fcfa(gap)}}
      }
    },
    {
      id:'paymentEvidence',module:21,title:'Justificatif client et écart de montant',link:'payments',
      fields:[reference,['proof','Nature du justificatif',['Capture client','Bordereau','Relevé bancaire']],['amount','Montant sur pièce (FCFA)','number']],
      evaluate(d,ctx){
        const p=ctx.record, gap=d.amount-p.amount, errors=[]
        const reconciled=!rejectedChecks(ctx,ctx.today).has(p.id)&&matched(p,confirmations(ctx.state,ctx.today).get(p.id))
        if(gap&&ctx.stage==='approved')errors.push('Écart à rapprocher manuellement avant validation.')
        return {errors,metrics:{'Attendu':fcfa(p.amount),'Écart':fcfa(gap),'Contrôle':gap?'Rapprochement manuel':reconciled?'Déjà rapproché en caisse':'En attente de rapprochement'}}
      }
    },
    {
      id:'checkDeposit',module:21,title:'Suivi d’une remise de chèque',link:'payments',
      fields:[reference,date,['result','Retour bancaire',['En attente','Crédité','Rejeté']],['bankProof','Référence du retour bancaire','text',true]],
      evaluate(d,ctx){
        const errors=[],p=ctx.record
        if(p.method!=='Chèque')errors.push('Sélectionnez un reçu par chèque.')
        if(d.date<p.date||d.date>ctx.today)errors.push('Contrôlez la date de remise du chèque.')
        if(d.result==='Rejeté'&&periodClosed(ctx,d.date))errors.push('Mois du rejet clôturé. Procédure de réouverture requise.')
        if(d.result!=='En attente'&&!d.bankProof)errors.push('Référence du retour bancaire requise.')
        if(rejectedChecks(ctx,ctx.today).has(p.id))errors.push('Chèque déjà rejeté. Enregistrez séparément une nouvelle remise.')
        const confirmed=matched(p,confirmations(ctx.state,d.date).get(p.id))
        const blocked=d.result==='Rejeté'&&['reconciliations','payouts'].some(k=>ctx.state[k]?.some(r=>r.paymentId===p.id))
        if(blocked)errors.push('Chèque déjà rapproché ou reversé. Rejet bloqué.')
        const status=d.result==='Rejeté'?(blocked?'Rejet bloqué':'Créance à rouvrir'):d.result==='Crédité'&&confirmed?'Rapproché':'En attente de rapprochement'
        return {errors,metrics:{'Situation du chèque':status,'Montant en jeu':fcfa(p.amount),'Créance à rouvrir après visa':fcfa(!blocked&&d.result==='Rejeté'?p.amount:0)}}
      }
    },
    {
      id:'transferMatch',module:21,title:'Recherche de virement sans référence',link:'agency',
      fields:[date,['amount','Montant du virement (FCFA)','number'],['statement','Ligne du relevé bancaire','text']],
      evaluate(d,ctx){
        const errors=[],proofs=confirmations(ctx.state,ctx.today)
        const candidates=(ctx.state.payments||[]).filter(p=>p.method==='Virement'&&p.date===d.date&&p.amount===d.amount&&!matched(p,proofs.get(p.id)))
        if(d.date>ctx.today||!d.amount)errors.push('Vérifiez la date et le montant du virement.')
        if(candidates.length!==1&&ctx.stage==='approved')errors.push('Aucun rapprochement univoque. Vérification manuelle requise.')
        return {errors,metrics:{'Candidats':String(candidates.length),'Reçu à vérifier':candidates.length===1?candidates[0].receipt:'Aucune imputation automatique'}}
      }
    },
    {
      id:'journalPair',module:22,title:'Équilibre d’une écriture simple',link:'agency',
      fields:[reference,date,['debitAccount','Compte débité','text'],['debit','Débit (FCFA)','number'],['creditAccount','Compte crédité','text'],['credit','Crédit (FCFA)','number']],
      evaluate(d,ctx){
        const errors=[]
        if(periodClosed(ctx,d.date))errors.push('Mois clôturé. Procédure de réouverture requise.')
        if(!d.debit||d.debit!==d.credit)errors.push('Le débit doit être positif et égal à sa contrepartie.')
        if(fold(d.debitAccount)===fold(d.creditAccount))errors.push('Choisissez deux comptes distincts.')
        return {errors,metrics:{'Écart débit − crédit':fcfa(d.debit-d.credit)}}
      }
    },
    {
      id:'feeReview',module:22,title:'Honoraires acquis, encaissés et fiscalité',link:'contacts',
      fields:[reference,date,['base','Sommes admissibles hors dépôt (FCFA)','number'],optional('deposit','Dépôt exclu (FCFA)'),
        ['rate','Commission (%)','decimal'],['received','Commission encaissée (FCFA)','number'],
        ['tax','Taux fiscal applicable (%)','decimal',true],['start','Début du barème','date',true],['end','Fin du barème','date',true],['source','Référence du barème','text',true]],
      evaluate(d,ctx){
        const errors=[]
        if(d.rate>100||d.tax>100)errors.push('Le taux ne peut dépasser 100 %.')
        const fee=Math.round(d.base*d.rate/100)
        if(d.received>fee)errors.push('Les honoraires perçus dépassent les honoraires acquis.')
        const applicable=d.tax!==undefined&&d.start<=d.date&&d.date<=d.end&&d.source
        if(!applicable&&ctx.stage==='approved')errors.push('Barème fiscal applicable à documenter avant validation.')
        return {errors,metrics:{'Dépôt exclu':fcfa(d.deposit||0),'Honoraires acquis':fcfa(fee),'Honoraires encaissés':fcfa(d.received),'À encaisser':fcfa(fee-d.received),'Fiscalité sur honoraires':applicable?fcfa(Math.round(fee*d.tax/100)):'En revue'}}
      }
    },
    {
      id:'principalFunds',module:22,title:'Compte mandant et plafond de reversement',link:'contacts',
      fields:[['start','Début de période','date'],date,['opening','Solde libre initial (FCFA)','number'],
        optional('excluded','Part litigieuse ou détenue ailleurs (FCFA)'),optional('expense','Total des dépenses à vérifier (FCFA)'),['authorized','Dépense hors journal validée',yesNo],
        optional('held','Réserve initiale (FCFA)'),optional('release','Reprise de réserve initiale (FCFA)'),optional('reserve','Nouvelle réserve (FCFA)'),
        ['requested','Reversement envisagé (FCFA)','number'],['verified','Bénéficiaire vérifié',yesNo],
        ['shares','Parts du reversement par titulaire dans l’ordre du mandat (ex. 60,40)','text',true]],
      evaluate(d,ctx){
        const errors=[],owner=ctx.record
        if(owner.role!=='Propriétaire')errors.push('Sélectionnez un propriétaire.')
        if(d.start>d.date||d.date>ctx.today)errors.push('Période du relevé invalide.')
        const proofs=confirmations(ctx.state,d.date)
        const rejected=rejectedChecks(ctx,d.date)
        const receipts=(ctx.state.payments||[]).filter(p=>p.snapshot?.owner?.id===owner.id&&!rejected.has(p.id)&&matched(p,proofs.get(p.id))&&proofs.get(p.id).date>=d.start)
        // Le solde d'ouverture inclut les anciens reçus rapprochés. Un rejet
        // de la période doit donc en retirer le net, honoraires extournés.
        const returns=new Set(validated(ctx,'checkDeposit').filter(c=>c.details.result==='Rejeté'&&c.details.date>=d.start&&c.details.date<=d.date).map(c=>c.linkedId))
        let recovered=0
        for(const p of ctx.state.payments||[]){
          if(p.method!=='Chèque'||!returns.has(p.id)||p.snapshot?.owner?.id!==owner.id)continue
          const proof=proofs.get(p.id),rate=p.snapshot.mandate?.commission
          if(matched(p,proof)&&proof.date<d.start&&Number.isFinite(rate)&&rate>=0&&rate<=100)
            recovered+=p.amount-Math.round(p.amount*rate/100)
        }
        const payouts=(ctx.state.payouts||[]).filter(p=>p.ownerId===owner.id&&p.date>=d.start&&p.date<=d.date)
        const amounts=sum(receipts),paid=sum(payouts)
        let fees=0
        for(const p of receipts){
          const rate=p.snapshot.mandate?.commission
          if(!Number.isFinite(rate)||rate<0||rate>100){errors.push('Mandat à vérifier sur le reçu '+p.receipt);continue}
          fees+=Math.round(p.amount*rate/100)
        }
        const {release=0,held=0,reserve=0,excluded=0}=d
        if(release>held)errors.push('Reprise supérieure à la réserve initiale.')
        if(excluded>amounts)errors.push('Les exclusions dépassent les encaissements rapprochés.')
        // Le total saisi sert au pointage, jamais à doubler ou effacer une dépense du journal.
        const posted=(ctx.state.expenses||[]).filter(e=>e.imputer==='Propriétaire'&&e.ownerId===owner.id&&
          e.date>=d.start&&e.date<=d.date&&e.stage!=='draft'&&e.stage!=='review'&&e.status!=='Brouillon')
        const expense=posted.length?sum(posted):(d.authorized==='Oui'?d.expense||0:0)
        if(posted.length&&d.expense!=null&&d.expense!==expense)errors.push('Dépenses différentes du journal mandant ('+fcfa(expense)+').')
        const available=d.opening+amounts-excluded-expense-fees-reserve+release-paid-recovered
        if(available<0)errors.push('Solde négatif à revoir.')
        if(d.requested>available)errors.push('Le reversement excède le disponible.')
        if(d.requested&&d.verified!=='Oui')errors.push('Bénéficiaire à vérifier avant reversement.')
        const allocation=d.shares&&!errors.length?distribute({amount:d.requested,shares:d.shares}):{metrics:{},errors:[]}
        errors.push(...allocation.errors)
        const buildings=new Map()
        for(const p of receipts){
          const prop=p.snapshot.property
          const k=prop?'Bien nº '+prop.id+' · '+prop.name:'Bien à identifier'
          buildings.set(k,(buildings.get(k)||0)+p.amount)
        }
        return {errors,metrics:{'Auxiliaire mandant':'Mandant nº '+owner.id,'Période':d.start+' – '+d.date,
          'Solde libre initial':fcfa(d.opening),'Net antérieur annulé sur rejet':fcfa(recovered),'Exclusions':fcfa(excluded),'Réserves constituées':fcfa(reserve),'Reprises':fcfa(release),
          ...Object.fromEntries([...buildings].map(([k,v])=>[k,fcfa(v)])),'Encaissements rapprochés':fcfa(amounts),'Fonds admissibles':fcfa(amounts-excluded),'Honoraires agence':fcfa(fees),
          'Source des dépenses':posted.length?'Journal · '+posted.length+' pièce(s)':expense?'Justificatif hors journal':'Aucune dépense retenue','Dépenses retenues':fcfa(expense),'Réserve au crédit du mandant':fcfa(held+reserve-release),'Déjà reversé':fcfa(paid),
          'Variation du solde libre':fcfa(available-d.opening),'Disponible':fcfa(available),'Après projet de reversement':fcfa(available-d.requested),...allocation.metrics}}
      }
    },
    {
      id:'jointShares',module:22,title:'Répartition en indivision',link:'properties',
      fields:[['amount','Total à répartir (FCFA)','number'],['shares','Parts entières dans l’ordre des titulaires (ex. 2,1,1)','text'],reference],
      evaluate(d){
        return distribute(d)
      }
    },
    {
      id:'disputedRent',module:23,title:'Ancienneté et part contestée du loyer',link:'leases',
      fields:[term,date,['disputed','Montant contesté (FCFA)','number'],optional('legal','Honoraires de conseil (FCFA)'),optional('other','Autres frais contentieux (FCFA)')],
      evaluate(d,ctx){
        const {errors,metrics,balance}=debt(ctx,d)
        if(d.disputed>balance)errors.push('La contestation dépasse le reste dû.')
        return {errors,metrics:{...metrics,'Principal non contesté':fcfa(Math.max(0,balance-d.disputed)),'Honoraires de conseil':fcfa(d.legal||0),'Autres frais':fcfa(d.other||0),'Frais de procédure hors principal':fcfa((d.legal||0)+(d.other||0))}}
      }
    },
    {
      id:'paymentPromise',module:23,title:'Pointage d’une promesse de paiement',link:'leases',
      fields:[term,['made','Date de la promesse','date'],['deadline','Date promise','date'],['amount','Montant promis (FCFA)','number'],date],
      evaluate(d,ctx){
        const {errors,metrics,paid,proofs}=debt(ctx,d)
        if(!d.amount||d.made>d.deadline||d.made>d.date)errors.push('Vérifiez le montant et les dates de la promesse.')
        const payments=paid.filter(p=>p.date>=d.made)
        const left=Math.max(0,d.amount-sum(payments))
        const timely=sum(payments.filter(p=>proofs.get(p.id).date<=d.deadline))
        const result=!left?(timely>=d.amount?'Tenue':'Régularisée après échéance'):d.date>d.deadline?'Reliquat à revoir':'En cours'
        return {errors,metrics:{...metrics,'Reliquat de la promesse':fcfa(left),'Suivi':result}}
      }
    },
    {
      id:'letterDelivery',module:23,title:'Contrôle du courrier et preuve de remise',link:'leases',
      fields:[reference,date,['visa','Visa obtenu',yesNo],['authorized','Envoi autorisé',yesNo],
        ['result','Remise',['À préparer','Échec','Reçu']],['proof','Référence de la preuve de remise','text',true]],
      evaluate(d,ctx){
        const errors=[]
        if((ctx.stage==='approved'||d.result!=='À préparer')&&(d.visa!=='Oui'||d.authorized!=='Oui'))errors.push('Visa et autorisation nécessaires.')
        if(d.result==='Reçu'&&!d.proof)errors.push('Joignez la référence de la preuve de réception.')
        if(d.date>ctx.today)errors.push('Contrôle futur interdit.')
        return {errors,metrics:{'Réception':d.result==='Reçu'&&d.proof&&!errors.length?'Justifiée':'Non établie'}}
      }
    },
    {
      id:'hearingReview',module:23,title:'Audience, renvoi et recours',link:'leases',
      fields:[reference,['hearing','Audience initiale','date'],['postponed','Date de renvoi','date',true],['scope','Portée de la décision','text',true],['appeal','Recours ouvert',yesNo],['close','Clôture demandée',yesNo]],
      evaluate(d){
        const errors=[]
        if(d.postponed&&d.postponed<=d.hearing)errors.push('Le renvoi doit suivre la date initiale.')
        if(d.close==='Oui'&&(d.appeal==='Oui'||!d.scope))errors.push('Clôture bloquée en cas de recours ouvert ou décision non documentée.')
        return {errors,metrics:{'Audience initiale':d.hearing,'Audience retenue':d.postponed||d.hearing,'Recours ouvert':d.appeal}}
      }
    },
    {
      id:'saleConflict',module:23,title:'Incident de double vente',link:'lots',
      fields:[date,['first','Référence du premier dossier','text'],['second','Référence du dossier concurrent','text'],['segment','Segment du plan contesté','text',true]],
      evaluate(d,ctx){
        const errors=[],refs=[fold(d.first),fold(d.second)].sort()
        if(refs[0]===refs[1])errors.push('Deux dossiers distincts sont requis.')
        if(approved(ctx,'saleConflict').some(c=>c.linkedId===ctx.record.id&&
          [fold(c.details.first),fold(c.details.second)].sort().every((v,i)=>v===refs[i])))errors.push('Incident déjà référencé sur ce lot.')
        if(d.date>ctx.today)errors.push('Le signalement ne peut être futur.')
        return {errors,metrics:{'Lot concerné':String(ctx.record.number),'Dossiers concurrents':d.first+' / '+d.second,'Action recommandée':'Vérifier les deux dossiers et instruire le gel du lot'}}
      }
    }
  ]
  controls.push(
    {
      id:'bankDeposit',module:21,title:'Remise d’espèces en banque',link:'agency',
      fields:[reference,date,['cashDesk','Guichet','text'],['bank','Compte bancaire','text'],['amount','Remise (FCFA)','number']],
      evaluate(d,ctx){
        const errors=[]
        if(!d.amount||d.date>ctx.today)errors.push('Montant positif et date non future requis.')
        if(validated(ctx,'bankDeposit').some(c=>fold(c.details.reference)===fold(d.reference)))errors.push('Bordereau déjà enregistré.')
        return {errors,metrics:{'Sortie de caisse':fcfa(-d.amount),'Entrée en banque':fcfa(d.amount),'Produit':fcfa(0)}}
      }
    },
    {
      id:'reverseReceipt',module:21,title:'Contrepassation en période ouverte',link:'payments',
      fields:[date,reference,['reason','Motif','text']],
      evaluate(d,ctx){
        const errors=[],p=ctx.record
        if(!periodClosed(ctx,p.date)||periodClosed(ctx,d.date)||d.date<=p.date||d.date>ctx.today)errors.push('Le reçu doit relever d’un mois clôturé et la correction d’une période ouverte postérieure.')
        if(validated(ctx,'reverseReceipt').some(c=>c.linkedId===p.id))errors.push('Contrepassation déjà instruite.')
        return {errors,metrics:{'Reçu conservé':p.receipt+' · '+p.date,'Contrepassation proposée':fcfa(-p.amount)}}
      }
    },
    {
      id:'refundCheck',module:21,title:'Crédit remboursable par reçu',link:'payments',
      fields:[reference,['channel','Canal',['Virement','Chèque','Espèces']],['verified','Canal vérifié',yesNo],['credit','Crédit remboursable total (FCFA)','number'],['amount','Demande (FCFA)','number']],
      evaluate(d,ctx){
        const errors=[],p=ctx.record
        const prior=validated(ctx,'refundCheck').filter(c=>c.linkedId===p.id).map(c=>c.details)
        const total=sum(prior)+d.amount
        if(d.verified!=='Oui'||!matched(p,confirmations(ctx.state,ctx.today).get(p.id)))errors.push('Canal vérifié et reçu rapproché obligatoires.')
        if(prior.some(r=>r.credit!==d.credit||fold(r.reference)===fold(d.reference)))errors.push('Crédit initial modifié ou référence déjà utilisée.')
        if(!d.amount||d.credit>p.amount||total>d.credit)errors.push('Vérifiez le cumul et le crédit remboursable.')
        return {errors,metrics:{'Cumul demandé':fcfa(total),'Crédit restant':fcfa(d.credit-total)}}
      }
    },
    {
      id:'monthLock',module:22,title:'Clôture mensuelle des écritures de contrôle',link:'agency',
      fields:[date,reference],
      evaluate(d,ctx){
        const errors=[]
        if(d.date.slice(0,7)>=ctx.today.slice(0,7)||periodClosed(ctx,d.date))errors.push('Ce mois est en cours, futur ou déjà clôturé.')
        return {errors,metrics:{'Mois à clôturer':d.date.slice(0,7),'Réouverture':'Archiver la clôture visée avec la décision de réouverture.'}}
      }
    },
    {
      id:'ledgerMapping',module:22,title:'Correspondances SYSCOHADA avant export',link:'agency',
      fields:[reference,['accounts','Comptes sources séparés par des virgules','text'],['targets','Comptes SYSCOHADA dans le même ordre','text']],
      evaluate(d){
        const sources=d.accounts.split(',').map(fold),targets=d.targets.split(',').map(fold)
        const errors=[]
        if(new Set(sources).size!==sources.length||sources.includes(''))errors.push('Un compte source unique par ligne est requis.')
        if(sources.length!==targets.length||targets.some(t=>!/^[1-9]\d{1,11}$/.test(t)))errors.push('Toute ligne doit avoir un compte SYSCOHADA numérique.')
        return {errors,metrics:{'Lignes':String(sources.length),'Contrôle avant export':errors.length?'Bloqué':'Correspondances complètes'}}
      }
    },
    {
      id:'bankBatchLine',module:22,title:'Virement du lot et lettrage par destinataire',link:'contacts',
      fields:[['batch','Numéro de lot','text'],['statement','Référence du relevé mandant','text'],reference,['verified','Destinataire vérifié',yesNo],
        ['amount','Montant de la ligne (FCFA)','number'],['result','État bancaire',['Préparé','Exécuté','Rejeté']]],
      evaluate(d,ctx){
        const errors=[]
        if(d.verified!=='Oui'||!d.amount||ctx.record.role!=='Propriétaire')errors.push('Ligne écartée. Vérifiez le mandant et le montant.')
        const prior=validated(ctx,'bankBatchLine').filter(c=>fold(c.details.reference)===fold(d.reference))
        if(prior.some(c=>c.details.result!=='Préparé'||d.result==='Préparé'||c.linkedId!==ctx.record.id||
          c.details.amount!==d.amount||fold(c.details.statement)!==fold(d.statement)||fold(c.details.batch)!==fold(d.batch)))errors.push('Virement déjà traité ou ligne initiale différente.')
        return {errors,metrics:{'Lot':d.batch,'Ligne':errors.length?'Écartée':d.result==='Rejeté'?'En attente':d.result==='Exécuté'?'Lettrée':'À viser','Montant lettré':fcfa(!errors.length&&d.result==='Exécuté'?d.amount:0)}}
      }
    },
    {
      id:'programMargin',module:22,title:'Marge et stock du programme',link:'developments',
      fields:[reference,['cost','Coût des lots cédés (FCFA)','number'],['remaining','Coût du stock restant (FCFA)','number']],
      evaluate(d,ctx){
        const lots=(ctx.state.lots||[]).filter(l=>l.developmentId===ctx.record.id)
        const sold=lots.filter(l=>l.status==='Vendu')
        const sales=sold.reduce((s,l)=>s+l.price,0)
        const errors=[]
        if((!sold.length&&d.cost)||(sold.length===lots.length&&d.remaining))errors.push('Vérifiez les coûts par rapport aux lots du programme.')
        return {errors,metrics:{'Ventes':fcfa(sales),'Coût des lots cédés':fcfa(d.cost),'Marge brute':fcfa(sales-d.cost),
          'Lots non cédés':String(lots.length-sold.length),'Stock restant au coût':fcfa(d.remaining)}}
      }
    },
    {
      id:'friendlyReminder',module:23,title:'Relance amiable à recontrôler avant envoi',link:'leases',
      fields:[term,['scheduled','Date prévue','date'],optional('disputed','Montant contesté (FCFA)')],
      evaluate(d,ctx){
        const {errors,metrics,balance}=debt(ctx,{...d,date:ctx.today})
        const target=Math.max(0,balance-(d.disputed||0))
        const action=!balance?'Annulée, dette soldée':!target?'Suspendue, dette contestée':d.scheduled>ctx.today?'Programmée':'À vérifier avant envoi'
        return {errors,metrics:{...metrics,'Montant à relancer':fcfa(target),'Relance':action}}
      }
    },
    {
      id:'legalCounsel',module:23,title:'Mandat du conseil et décision',link:'leases',
      fields:[reference,['counsel','Conseil externe','text'],['mandate','Référence du mandat limité au dossier','text'],
        ['scope','Portée de la décision','text',true],['authority','Référence de l’habilitation du rédacteur','text',true]],
      evaluate(d,ctx){
        const errors=[]
        if(validated(ctx,'legalCounsel').some(c=>fold(c.details.mandate)===fold(d.mandate)&&
          (c.linkedId!==ctx.record.id||fold(c.details.reference)!==fold(d.reference)||fold(c.details.counsel)!==fold(d.counsel))))
          errors.push('Mandat déjà réservé à un autre dossier ou conseil.')
        if(d.scope&&!d.authority)errors.push('Référence de l’habilitation obligatoire pour consigner une décision.')
        if(d.authority&&!d.scope)errors.push('Précisez la portée de la décision.')
        return {errors,metrics:{'Périmètre':'Bail nº '+ctx.record.id+' · dossier '+d.reference,'Accès externe':'Aucun accès créé',
          'Décision':d.scope||'Aucune décision consignée','Habilitation déclarée':d.authority||'Sans objet'}}
      }
    },
    {
      id:'settlementClause',module:23,title:'Suivi d’une clause du protocole',link:'leases',
      fields:[reference,['clause','Clause','text'],['deadline','Échéance','date'],['done','Exécution constatée','date',true]],
      evaluate(d,ctx){
        const errors=[]
        if(d.done>ctx.today)errors.push('Une exécution future ne peut être constatée.')
        const late=(d.done||ctx.today)>d.deadline
        return {errors,metrics:{'Clause':d.clause,'État':d.done?(late?'Exécutée en retard':'Exécutée'):late?'En retard':'À suivre'}}
      }
    },
    {
      id:'evidenceHold',module:23,title:'Gel de preuve et contrôle avant purge',link:'leases',
      fields:[['proof','Référence de la pièce','text'],optional('targetScan','N° du scan à protéger contre la suppression'),reference,['action','Demande',['Opposition','Mainlevée','Purge']]],
      evaluate(d,ctx){
        const errors=[]
        if(d.targetScan!=null&&(!d.targetScan||(ctx.scanDigest&&!ctx.scanDigest(d.targetScan,'image'))))errors.push('Scan à protéger introuvable.')
        const past=validated(ctx,'evidenceHold').filter(c=>c.linkedId===ctx.record.id&&fold(c.details.proof)===fold(d.proof)&&c.details.targetScan===d.targetScan).map(c=>c.details)
        const holds=new Set(past.filter(x=>x.action==='Opposition').map(x=>fold(x.reference)))
        for(const e of past)if(e.action==='Mainlevée')holds.delete(fold(e.reference))
        const key=fold(d.reference)
        if(d.action==='Opposition'){
          if(past.some(x=>fold(x.reference)===key))errors.push('Référence déjà utilisée.')
          holds.add(key)
        }
        if(d.action==='Mainlevée'&&!holds.delete(key))errors.push('Opposition active introuvable.')
        if(d.action==='Purge'&&holds.size)errors.push('Purge interdite sous gel.')
        return {errors,metrics:{'Oppositions restantes':String(holds.size),'Pièce':holds.size?'Gel maintenu':'Sans opposition recensée'}}
      }
    },
    {
      id:'litigationReopen',module:23,title:'Réouverture d’un dossier contentieux',link:'leases',
      fields:[['original','Numéro de fiche archivée','number'],['reason','Motif de réouverture','text'],reference],
      evaluate(d,ctx){
        const errors=[]
        const original=(ctx.state.caseFiles||[]).find(c=>c.id===d.original&&c.id!==ctx.id&&c.stage==='archived'&&c.approvedBy&&c.linkedId===ctx.record.id&&
          controls.some(def=>def.module===23&&def.link==='leases'&&def.id===c.caseType))
        if(!original)errors.push('Dossier contentieux visé et archivé introuvable pour ce bail.')
        if(approved(ctx,'litigationReopen').some(c=>c.details.original===d.original))errors.push('Réouverture déjà visée.')
        return {errors,metrics:{'Dossier initial':'Fiche nº '+d.original,'Étapes conservées':String(original?.history?.length||0)}}
      }
    }
  )
  for(const control of controls){
    const evaluate=control.evaluate
    control.evaluate=(d,ctx)=>{
      const errors=[]
      for(const [key,label,type] of control.fields){
        if((type==='number'||type==='decimal')&&d[key]<0)errors.push(label+' doit être positif ou nul.')
      }
      if(errors.length)return {errors,metrics:{}}
      return evaluate(d,ctx)
    }
  }
  globalThis.logisCases.push(...controls)
})()
