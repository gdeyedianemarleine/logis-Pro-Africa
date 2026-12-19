// Données tabulaires brutes. Le téléchargement, le droit d’export et la
// protection contre les formules relèvent du point de sortie CSV commun.
;(() => {
  const key=s=>String(s??'').normalize('NFC').trim().replace(/\s+/g,' ').toUpperCase()
  const shift=(iso,n)=>new Date(Date.parse(iso)+n*86400000).toISOString().slice(0,10)
  const money=v=>{
    if(Number.isSafeInteger(v))return v
    const raw=String(v??'').replace(/\s/g,'').replace(/FCFA$/,'')
    if(!/^-?\d+$/.test(raw))return ''
    return Number.isSafeInteger(+raw)?Number(raw):raw
  }
  const visa=f=>f.history?.find(h=>h.stage==='approved')?.stamp||f.application?.at
  // Les pièces ajoutées après l’arrêté ne réécrivent pas une situation ancienne.
  // Les sources sans date de visa ne sont pas utilisées pour reconstituer le passé.
  function related(file,state,type,cutoff=file.application.at,all=false){
    return (state?.caseFiles||[]).filter(f=>f.id!==file.id&&f.caseType===type&&(all||f.linkedId===file.linkedId)&&
      (f.stage==='approved'||(f.stage==='archived'&&f.approvedBy))&&f.details&&visa(f)&&visa(f)<=cutoff)
      .sort((a,b)=>visa(a).localeCompare(visa(b))||a.id-b.id)
  }
  function build(file,state){
    if(!file?.application?.result?.values||!file.details||file.stage&&file.stage!=='approved')return null
    const {details:d,caseType:type,application:a,metrics:m={}}=file
    const v=a.result.values
    const table=(columns,rows)=>{
      if(!rows.length)return null
      const prefix=[file.id,file.originEx,file.linkedId,a.at]
      return [['Dossier','Activité','Fiche liée','Application UTC',...columns],
        ...rows.map(row=>[...prefix,...row].map(value=>value??''))]
    }
    const movements=(items)=>{
      let balance=0
      return table(['Du','Au','Nature','Poste','Entrée FCFA','Sortie FCFA','Solde courant FCFA'],
        items.map(([name,change,kind='Situation'])=>{
          balance+=change
          return [d.start,d.date,kind,name,Math.max(change,0),Math.max(-change,0),balance]
        }))
    }
    switch(type){
      case 'ownerShares':{
        const lines=d.owners.split(';').map(item=>{
          const [id,percent]=item.split(':')
          const amount=/ · ([\d\s]+) FCFA · /.exec(v['Titulaire #'+Number(id)]||'')
          return [d.from,d.until,Number(id),Number(percent.replace(',','.')),money(amount?.[1])]
        })
        if(lines.some(r=>!Number.isSafeInteger(r[4]))||lines.reduce((s,r)=>s+r[4],0)!==v['Base mensuelle (FCFA)'])return null
        return table(['Du','Au','Nº titulaire','Quote-part %','Loyer théorique FCFA'],lines)
      }
      case 'mandateFees':{
        // L’arrondi porte sur le cumul des deux tranches et le minimum est ajouté une seule fois.
        const first=v['Tranche basse'],second=v['Tranche haute']
        const low=Number((BigInt(first)*BigInt(Math.round(d.rate*100))+5000n)/10000n)
        const fee=v['Part vendeur']+v['Part acheteur']
        const extra=v['Minimum ajouté']
        return table(['Payeur','Tranche','Assiette FCFA','Taux %','Honoraires FCFA','Cumul FCFA'],[
          [d.payer,'Basse',first,d.rate,low,low],
          [d.payer,'Haute',second,d.upper,fee-extra-low,fee-extra],
          [d.payer,'Complément au minimum','','',extra,fee]])
      }
      case 'sitePayment':
      case 'siteRelease':{
        const release=type==='siteRelease'
        const sameMarket=f=>key(f.details.contract)===key(d.contract)
        const files=related(file,state,'sitePayment',visa(file)).filter(sameMarket)
        if(!release)files.push(file)
        const rows=files.map(({details:r,id},i)=>{
          const previous=files[i-1]?.details
          const held=Math.round(r.gross*r.rate/100)
          return [id,r.contract,r.reference,r.clause,r.rate,r.gross,
            previous?r.gross-previous.gross:'',held,r.gross-held,r.paid,previous?r.paid-previous.paid:'',
            r.gross-held-r.paid,release&&key(d.reference)===key(r.reference)?d.visa:'',
            release&&key(d.reference)===key(r.reference)?v['Montant à libérer (FCFA)']:'']
        })
        if(release&&!rows.some(r=>r[12]))rows.push(['',d.contract,d.reference,'','','','','','','','','',d.visa,v['Montant à libérer (FCFA)']])
        return table(['Dossier source','Marché','Situation','Clause','Retenue %','Brut cumulé FCFA','Variation brute FCFA',
          'Retenue cumulée FCFA','Acquis net cumulé FCFA','Déjà réglé cumulé FCFA','Variation réglée FCFA',
          'Reste payable FCFA','Visa de libération','À libérer hors règlements FCFA'],rows)
      }
      case 'siteAllocation':{
        const rows=[]
        const direct=new Map((d.directCosts||'').split(';').filter(Boolean).map(pair=>pair.split(':').map(Number)))
        for(const [label,amount] of Object.entries(v)){
          const match=/^Commun \(FCFA\) · (.+) · nº (\d+)$/.exec(label)
          if(!match)continue
          const id=Number(match[2]),cost=direct.get(id)||0
          rows.push([d.invoice,id,match[1],amount,cost,amount+cost])
        }
        return table(['Facture','Nº lot','Lot au traitement','Quote-part commune FCFA','Coût direct FCFA','Revient FCFA'],rows)
      }
      case 'siteMeasurement':{
        const files=related(file,state,type,visa(file)).filter(r=>key(r.details.section)===key(d.section)&&r.details.work===d.work)
        files.push(file)
        const unit={'Voirie':'m','Terrassement':'m³','Débroussaillage':'m²'}[d.work]
        return table(['Attachement','Tronçon','Lots','Poste','Unité','Prévu du tronçon','Mesuré','Validé','À justifier','Ordre de service','Visa'],
          files.map(({details:r})=>[r.reference,r.section,r.lots,r.work,unit,r.planned,r.measured,r.validated,
            Number((r.measured-r.validated).toFixed(4)),r.order,r.visa]))
      }
      case 'siteComparison':
        return table(['Poste','Offre','Quantité','Unitaire FCFA','Total FCFA','Comparaison'],['A','B'].map(k=>
          [d.item,k,d.quantity,d['price'+k],v[k+' (FCFA)'],v.Classement]))
      case 'leaseTermCheck':{
        const terms=related(file,state,type).filter(f=>f.application?.at<=a.at&&f.application.result?.values)
        terms.push(file)
        terms.sort((x,y)=>x.details.period.localeCompare(y.details.period))
        return table(['Dossier du terme','Mois','Appel','Échéance','Base','Jours','Franchise','Loyer proratisé FCFA',
          'Avance hors reçus FCFA','Charges FCFA','Encaissements FCFA','Dont reçus d’avance FCFA','Loyer restant FCFA',
          'Charges restantes FCFA','À réclamer FCFA','Crédit à examiner FCFA'],terms.map(t=>{
          const r=t.details,z=t.application.result.values,s=t.metrics||{}
          return [t.id,r.period.slice(0,7),z['Appel unique'],s['Échéance'],r.basis,r.occupied,r.waived,money(s['Loyer proratisé']),
            r.prepaid,r.charges,money(s['Encaissements connus']),money(s['Dont reçus d’avance']),z['Loyer restant'],
            z['Charges restant à justifier'],z['Solde à réclamer'],z['Crédit à examiner']]
        }))
      }
      case 'leaseRefundPlan':{
        const first=v['Après fraction 1']
        return table(['Fraction proposée','Qualification','Justificatif','Solde initial FCFA','Proposition FCFA','Solde après fraction FCFA'],
          [[1,d.kind,d.proof,first+d.first,d.first,first],[2,d.kind,d.proof,first,d.second,v['Reste à planifier']]])
      }
      case 'leaseEntryCost':{
        const lines=related(file,state,type)
        lines.push(file)
        if(v['Total des frais']!==lines.reduce((s,r)=>s+r.details.amount,0))return null
        return table(['Source','Nature','Bénéficiaire','Base','Justificatif','Montant FCFA'],
          lines.map(({id,details:r})=>[id,r.item,r.recipient,r.basis,r.receipt,r.amount]))
      }
      case 'leaseEntryPolicy':
        return table(['Profil','Version','Poste','Montant demandé FCFA','Au bail FCFA','Marge FCFA'],[
          [d.profile,d.version,'Avance',d.advance,money(m['Avance prévue au bail']),v['Marge avance']],
          [d.profile,d.version,'Dépôt',d.deposit,money(m['Dépôt prévu au bail']),v['Marge dépôt']],
          [d.profile,d.version,'Frais justifiés',v['Frais justifiés'],'','']])
      case 'leaseRevision':
        return table(['Avenant','Admissible dès le','Effet prévu','Loyer initial FCFA','Loyer révisé FCFA','Variation mensuelle FCFA','Variation sur 12 mois pleins FCFA'],
          [[d.agreement,d.eligible,d.effective,v['Tarif antérieur'],d.rent,d.rent-v['Tarif antérieur'],v['Variation pour douze mois pleins']]])
      case 'chargeClaim':{
        const files=related(file,state,type,a.at,true).filter(c=>key(c.details.reference)===key(d.reference)&&c.details.event===d.event)
        files.push(file)
        if(files.reduce((s,c)=>s+c.details.loss,0)!==v['Dommages cumulés']||files.reduce((s,c)=>s+c.details.payment,0)!==v['Indemnités cumulées'])return null
        return table(['Sinistre','Jour','Nº bien','Expertise','Rapport','Dommages FCFA','Indemnité FCFA','Reste non couvert FCFA'],
          files.map(({linkedId,details:r})=>[r.reference,r.event,linkedId,r.expert,r.report,r.loss,r.payment,r.loss-r.payment]))
      }
      case 'chargeGuard':{
        const ids=d.served.split(',').map(Number).sort((a,b)=>a-b)
        const share=Math.floor(d.amount/ids.length)
        return table(['Facture','Bien desservi','Part de base FCFA','Ajustement FCFA','Part finale FCFA'],ids.map((id,i)=>{
          const extra=Number(i<d.amount%ids.length)
          return [d.invoice,id,share,extra,share+extra]
        }))
      }
      case 'chargeOccupancy':
        return table(['Du','Au','Affectation','Jours','Charge FCFA','Provision FCFA','Solde FCFA'],[
          [d.start,d.end,'Occupation',d.occupied,v['Part occupée'],d.provisions,v['Solde après provisions']],
          [d.start,d.end,'Vacance non refacturée',v['Jours vacants'],v['Part non réaffectable'],'','']])
      case 'chargeContractor':
        return table(['Budget FCFA','Accord','Facture FCFA','Contesté FCFA','Admis FCFA','Avance FCFA','Excédent à régulariser FCFA',
          'Solde fournisseur proposé FCFA','Responsabilité','Part locative justifiée FCFA'],[
          [d.budget,d.approval,d.bill,d.disputed,v['Part admise'],d.advance,v['Excédent à régulariser'],v['Solde fournisseur proposé'],d.responsibility,v['Part locative justifiée']]])
      case 'cashCount':
        return table(['Guichet','Jour','Coupure FCFA','Quantité','Sous-total FCFA'],
          Object.keys(d).filter(k=>/^units\d+$/.test(k)).map(k=>[d.desk,d.date,Number(k.slice(5)),d[k],Number(k.slice(5))*d[k]]).sort((x,y)=>y[2]-x[2]))
      case 'jointShares':
        return table(['Justificatif','Rang du titulaire','Parts','Montant proposé FCFA'],d.shares.split(',').map((p,i)=>
          [d.reference,i+1,Number(p),money(m['Titulaire '+(i+1)])]))
      case 'principalFunds':{
        const receipts=Object.entries(m).filter(([name])=>name.startsWith('Bien nº ')).map(([name,amount])=>[name,money(amount)])
        if(!receipts.length)receipts.push(['Encaissements rapprochés',money(m['Encaissements rapprochés'])])
        if(['Honoraires agence','Net antérieur annulé sur rejet','Déjà reversé'].some(label=>!Number.isSafeInteger(money(m[label]))))return null
        const entries=[['Ouverture',d.opening],...receipts,['Net antérieur annulé sur rejet',-money(m['Net antérieur annulé sur rejet'])],
          ['Exclusions',-(d.excluded||0)],['Honoraires',-money(m['Honoraires agence'])],['Dépenses',-v['Dépenses imputées']],
          ['Réserve constituée',-(d.reserve||0)],['Reprise de réserve',d.release||0],['Déjà reversé',-money(m['Déjà reversé'])]]
        if(entries.some(([,n])=>!Number.isSafeInteger(n))||entries.reduce((s,[,n])=>s+n,0)!==v['Libre après réserves'])return null
        return movements([...entries,['Reversement envisagé',-d.requested,'Simulation sans paiement']])
      }
      case 'bankBatchLine':{
        const files=related(file,state,type,a.at,true)
        const fold=s=>String(s).normalize('NFKC').replace(/\s/g,'').toUpperCase()
        const lines=new Map()
        for(const f of [...files,file]){
          const r=f.details
          if(fold(r.batch)!==fold(d.batch))continue
          if(!lines.has(fold(r.reference))||r.result!=='Préparé')lines.set(fold(r.reference),f)
        }
        const totals={'Préparé':'En préparation','Exécuté':'Lettré','Rejeté':'À reprendre'}
        for(const [status,label] of Object.entries(totals)){
          const amount=[...lines.values()].reduce((s,r)=>s+(r.details.result===status?r.details.amount:0),0)
          if(v[label]!=null&&v[label]!==amount)return null
        }
        return table(['Lot','Source','Mandant','Relevé','Référence','État déclaré','Préparé FCFA','Lettré FCFA','À reprendre FCFA'],
          [...lines.values()].map(({id,linkedId,details:r})=>[r.batch,id,linkedId,r.statement,r.reference,r.result,
            ...['Préparé','Exécuté','Rejeté'].map(status=>status===r.result?r.amount:0)]))
      }
      case 'ledgerMapping':{
        const targets=d.targets.split(',')
        return table(['Plan','Ligne','Compte source','Cible SYSCOHADA'],d.accounts.split(',').map((x,i)=>[d.reference,i+1,x.trim(),targets[i]?.trim()]))
      }
      case 'journalPair':{
        const mapped=(label,source)=>v[label]?.replace(/ · \d+$/,'')||source
        return table(['Pièce','Jour','Compte saisi','Compte proposé','Débit FCFA','Crédit FCFA'],[
          [d.reference,d.date,d.debitAccount,mapped('Ligne débit',d.debitAccount),d.debit,0],
          [d.reference,d.date,d.creditAccount,mapped('Ligne crédit',d.creditAccount),0,d.credit]])
      }
      case 'reverseReceipt':
        return table(['Pièce','Reçu initial','Période close','Jour correctif','Compte proposé','Débit FCFA','Crédit FCFA'],
          [['467100',v['Débit proposé 467100'],0],['706100',v['Débit proposé 706100'],0],['Trésorerie',0,v['Crédit trésorerie proposé']]]
            .map(line=>[d.reference,v['Reçu original'],v['Période close'],d.date,...line]))
      case 'feeReview':
        return table(['Référence','Jour','Assiette FCFA','Dépôt exclu FCFA','Taux %','Acquis FCFA','Perçu FCFA','Reste FCFA',
          'Barème','Du','Au','Taux fiscal %','Fiscalité indicative FCFA'],[[d.reference,d.date,d.base,d.deposit||0,d.rate,
          money(m['Honoraires acquis']),d.received,v['Créance d’honoraires'],d.source,d.start,d.end,d.tax,v['Montant fiscal indicatif']]])
      case 'programMargin':
        return table(['Justificatif','Poste','Valeur FCFA','Inclusion dans la marge'],[
          [d.reference,'Prix des lots cédés',v['Prix de cession'],'Produit de cession déclaré'],
          [d.reference,'Coût des lots cédés',d.cost,'À déduire'],
          [d.reference,'Marge brute',v['Marge sur cessions'],'Résultat'],
          [d.reference,'Coût du stock restant',d.remaining,'Hors calcul']])
      case 'rentForecast':
        return table(['Du','Au inclus','Prévision FCFA','Promesses hors prévision FCFA'],[
          ...[0,30,60].map(i=>[shift(d.start,i),shift(d.start,i+29),money(v['Jours '+(i+1)+' à '+(i+30)]),'']),
          [d.start,shift(d.start,89),'',money(v['Promesses hors total'])]])
      case 'rentCollection':
        return table(['Arrêté','Nombre de termes','Exigible FCFA','Reçu FCFA','Reste FCFA','Recouvrement','Première échéance à solder'],
          [[d.cutoff,money(m['Échéances exigibles']),money(m['Exigible du mois']),money(m['Reçu sur ces échéances']),
            money(v['Solde mensuel']),v['Taux à la date demandée'],v['Premier terme à solder']]])
      default:return null
    }
  }
  // Une ancienne reprise incomplète ne doit ni masquer le dossier ni produire un faux zéro.
  function make(file,state){
    try{
      if(!file)return null
      const current=state?.caseFiles?.find(r=>r.id===file.id)
      if(current&&['caseType','linkedId','revision','originEx'].some(k=>current[k]!==file[k]))return null
      const rows=build(current||file,state)
      if(!rows||rows.some(r=>r.length!==rows[0].length||r.some(x=>typeof x!=='string'&&!Number.isFinite(x))))return null
      return rows
    }catch{return null}
  }
  globalThis.logisFinanceDeliverable=Object.freeze({make})
})()
