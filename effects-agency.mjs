// Une date de recueil n'indique pas l'ordre des décisions du même jour.
// Par précaution, un refus l'emporte pour chaque usage, indépendamment de l'autre.
export function effectiveConsent(files,id,channel,today){
  const records=files.filter(f=>f.caseType==='clientCommunication'&&f.linkedId===id&&
    f.details.channel===channel&&f.details.effective<=today)
  const latest=records.reduce((date,f)=>f.details.effective>date?f.details.effective:date,'')
  if(!latest)return
  const current=records.filter(f=>f.details.effective===latest)
  const permission=k=>current.every(f=>f.details[k]==='Oui')?'Oui':'Non'
  return {effective:latest,commercial:permission('commercial'),notices:permission('notices')}
}

// Le visa reste la source du contrôle. Les montants proposés ne créent ni paiement ni écriture.
const fold=v=>String(v??'').trim().replace(/\s+/g,' ').toUpperCase()
const parts=v=>String(v||'').split(/[,;\n]/).map(fold).filter(Boolean)
const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
const phone=v=>{
  const raw=String(v||'').replace(/[\s().-]/g,'').replace(/^00/,'+')
  if(/^\d{10}$/.test(raw))return '+225'+raw
  if(/^225\d{10}$/.test(raw))return '+'+raw
  return raw
}
const ids=rows=>rows.map(r=>'#'+r.id).join(', ')||'Aucun'
const cash=n=>n.toLocaleString('fr-FR')+' FCFA'
const points=p=>BigInt(Math.round(p*100))
const round=n=>Number((n+5000n)/10000n)
const out=(title,summary,values,due)=>({title,summary,values,...(due?{due}:{})})

export function apply(file,ctx){
  const {get,list,today,check}=ctx
  const {originEx,details:d,linkedId:id}=file
  const n=Number(originEx?.slice(2))
  check(!file.application&&file.stage==='approved'&&file.approvedBy&&file.approvedBy!==file.preparedBy&&file.approvedBy!==file.author,'Visa indépendant requis.',409)
  check(globalThis.logisExCatalog.some(e=>e.id===originEx&&e.caseType===file.caseType),'Activité et dossier incompatibles.',422)
  const files=list('caseFiles')
  const approved=type=>files.filter(f=>f.caseType===type&&f.stage==='approved')
  const history=type=>files.filter(f=>f.caseType===type&&(f.stage==='approved'||f.stage==='archived'&&f.approvedBy))
  const def=globalThis.caseTools.find(file.caseType)
  const record=get(def.link,id)
  // Examiner le contexte actuel sans compter la décision elle-même. Pour une
  // dissociation, le rapprochement doit rester actif juste avant ce visa.
  const review=globalThis.caseTools.review(def,d,{record,state:{...ctx.state,caseFiles:files.filter(r=>r.id!==file.id)},
    today,id:file.id,stage:'approved',nextDate:file.nextDate})
  check(!review.errors.length,review.errors.join(' · '),409)
  const contact=key=>get('contacts',key)
  const patch=(kind,data)=>ctx.mutate(kind,id,data,null,ctx.actor,false,ctx.role,ctx.userId)
  if(n<=20){
    const active=(r,on)=>r.date<=on&&(!r.end||on<=r.end)
    const suspended=(member,on)=>history('brokerStatus').map(f=>f.details).filter(r=>fold(r.member)===fold(member)&&r.date<=on)
      .sort((a,b)=>b.date.localeCompare(a.date))[0]?.status==='Suspendu'
    const branch={Entité:d.entity,Établissement:d.unit}
    switch(n){
      case 1:{
        const only=approved('branchLicense').some(({details:r})=>r.unit==='Siège'&&r.activity==='Transaction'&&(!r.closed||r.closed>today))
        return out('Périmètre de navigation','Contrôler les menus après actualisation des postes.',{...branch,Activité:d.activity,
          'Gestion locative':only?'Masquée par le siège':'Selon les droits du compte','Baux à conserver':list('leases').length},d.expires)
      }
      case 2:{
        const same=approved('branchLicense').filter(f=>f.id!==file.id&&fold(f.details.license)===fold(d.license))
        check(d.unit!=='Filiale'||!same.length&&fold(d.license)!==fold(record.license),'Agrément distinct requis pour la filiale.',409)
        return out('Registre des agréments','Rapprocher la pièce de l’entité avant le prochain renouvellement.',{...branch,Agrément:d.license,'Autres dossiers avec ce numéro':ids(same)},d.expires)
      }
      case 3:return out('Revue professionnelle','Conserver la source datée et renouveler le contrôle avant expiration.',
        {...branch,Source:d.source,Contrôleur:d.controller,Contrôle:d.checked,'Délai de validité en jours':d.expires?(Date.parse(d.expires)-Date.parse(today))/86400000:'Non précisé'},
        d.expires?shift(d.expires,-30):shift(d.checked,365))
      case 4:{
        const affected=approved('sectorTeam').filter(({details:r})=>fold(r.member)===fold(d.member)&&(!r.end||r.end>=d.date))
        return out('Révision des affectations','Vérifier les permanences et les dossiers déjà attribués.',{Matricule:d.member,Décision:d.status,
          'Affectations à revoir':ids(affected),'Affectation à ce jour':suspended(d.member,today)?'Interdite':'Selon le secteur'},d.date)
      }
      case 5:{
        const rows=history('branchActivity').filter(({details:r})=>fold(r.entity)===fold(d.entity)&&r.date.slice(0,7)===d.date.slice(0,7))
        return out('Arrêté mensuel de l’établissement','Rapprocher le cumul des journées visées avec les journaux de caisse.',{
          Entité:d.entity,Mois:d.date.slice(0,7),Relevés:rows.length,'Cumul déclaré (FCFA)':rows.reduce((total,r)=>total+r.details.amount,0)},shift(d.date.slice(0,8)+'01',32).slice(0,8)+'01')
      }
      case 6:{
        const team=approved('sectorTeam').map(f=>f.details).filter(r=>fold(r.sector)===fold(d.sector)&&active(r,d.date)&&!suspended(r.member,d.date))
        return out('Annuaire opérationnel du secteur','Répartir les demandes entre les équipes disponibles.',{Secteur:d.sector,
          Équipes:new Set(team.map(r=>fold(r.team))).size,Effectif:new Set(team.map(r=>fold(r.member))).size,
          Affectations:team.map(r=>r.team+' · '+r.member).join(', ')||'Aucune'},d.end||d.date)
      }
      case 7:case 15:case 20:{
        const reason=[]
        if(d.asOf<d.start||d.asOf>d.end)reason.push('Hors période')
        if(d.status==='Suspendu'||suspended(d.substitute,d.asOf))reason.push('Suppléant suspendu')
        if(d.action==='Modifier'&&(d.scope==='Autre agence'||d.right==='Lecture'))reason.push('Lecture seule')
        return out(({7:'Fin de suppléance',15:'Consigne de consultation interagences',20:'Diagnostic des droits délégués'})[n],
          'Contrôle à la date demandée. Aucun compte ni droit modifié.',{Suppléant:d.substitute,Action:d.action,Date:d.asOf,
            'Premier jour sans pouvoir':shift(d.end,1),Décision:reason.length?'Refus':'Compatible',Motif:reason.join(', ')||'Dans le périmètre'},shift(d.end,1))
      }
      case 8:case 9:{
        const saving=round(BigInt(d.base)*points(d.discount)),limit=round(BigInt(d.base)*points(d.limit))
        return out(n===8?'Bon de remise':'Bordereau de dérogation','Rapprocher ce montant de l’offre avant signature.',{
          'Plafond (FCFA)':limit,'Dépassement (FCFA)':Math.max(0,saving-limit),'Offre nette (FCFA)':d.base-saving,
          Saisie:file.preparedBy,Visa:file.approvedBy,Décision:d.visa||'Dans la limite autorisée'})
      }
      case 12:case 17:{
        const roster=parts(d.roster),days=parts(d.weekdays),absent=parts(d.absent)
        const turns=[]
        let index=roster.indexOf(fold(d.last))
        for(let i=0;i<29&&turns.length<2;i++){
          const date=shift(d.from,i)
          if(date===d.closure||!days.includes(String(new Date(date).getUTCDay()||7)))continue
          const next=roster.map((_,j)=>(index+j+1)%roster.length).find(j=>!absent.includes(roster[j])&&!suspended(roster[j],date))
          if(next!==undefined){index=next;turns.push({date,member:roster[index]})}
        }
        check(turns.length,'Aucun agent disponible sur cette rotation.',409)
        return out(n===12?'Tour de permanence':'Calendrier hors fermeture','Confirmer la disponibilité des agents avant diffusion.',
          {Secteur:d.sector,Agent:turns[0].member,'Relève':turns[1]?turns[1].date+' · '+turns[1].member:'À organiser'},turns[0].date)
      }
      case 16:return out('Numérotation de dossier','Référence interne de ce dossier, distincte du numéro comptable.',
        {...branch,'Référence':fold(d.prefix)+'-'+file.history.find(h=>h.stage==='approved').stamp.slice(0,4)+'-'+String(file.id).padStart(6,'0')})
      case 18:{
        const pending=files.filter(r=>r.stage==='review'&&fold(r.reviewSector||r.details.sector)===fold(d.sector))
        return out('File des visas du secteur','Prioriser les échéances les plus proches.',{Secteur:d.sector,'À viser':pending.length,Dossiers:ids(pending)},pending.map(r=>r.nextDate).filter(Boolean).sort()[0])
      }
    }
  }
  switch(n){
    case 23:case 25:{
      const number=phone(d.mobile||record.phone),same=number===phone(record.phone)
      if(same&&record.phone!==number)patch('contacts',{phone:number})
      return out(n===23?'Normalisation du mobile':'Contrôle de l’indicatif international',
        same?'Numéro conservé au format international.':'Numéro différent. Confirmer le remplacement avec le client avant toute modification.',
        {'Numéro proposé':number,Zone:number.startsWith('+225')?'Côte d’Ivoire':'International',Décision:same?'Normalisé':'À confirmer'},same?undefined:today)
    }
    case 24:{
      const matches=list('contacts').filter(r=>phone(r.phone)===phone(d.mobile||record.phone))
      return out('Registre des mobiles partagés','Vérifier l’identité du destinataire avant de partager une pièce.',
        {'Fiche de départ':id,'Autres contacts':ids(matches.filter(r=>r.id!==id)),'Fiches concernées':new Set([id,...matches.map(r=>r.id)]).size})
    }
    case 26:case 27:{
      const field=n===26?'postalAddress':'landmark',value=n===26?d.postal:d.landmark
      check(value,n===26?'Renseignez la boîte postale avant application.':'Renseignez le repère avant application.',409)
      if(!record[field])patch('contacts',{[field]:value})
      const current=get('contacts',id)
      return out(n===26?'Adresse de correspondance':'Itinéraire de visite',
        current[field]===value?'Coordonnée enregistrée sans modifier le domicile.':'Coordonnée déjà renseignée. Vérifier la proposition avant remplacement.',
        {Domicile:current.address||'À préciser, sans modification',Proposition:value,'Valeur en fiche':current[field]})
    }
    case 28:case 29:{
      const branches=approved('clientCompany').filter(f=>f.linkedId===id)
      return out(n===28?'Annuaire des pouvoirs de la société':'Répertoire des succursales','Rapprocher chaque pouvoir de son établissement.',
        {Société:record.name,Représentant:contact(d.representative).name,Établissements:branches.length,
          Correspondants:branches.map(({details:r})=>r.branch+' · '+contact(r.localContact).name).join(' / ')})
    }
    case 30:case 39:{
      const expired=record.idExpiry&&record.idExpiry<today
      const missing=['idType','idNumber','idExpiry'].filter(k=>!record[k]).length
      const review=expired||missing||d.identity!=='Contrôlée'
      return out(n===30?'Échéancier de validité de la pièce':'Liste de contrôle avant rendez-vous',
        review?'Obtenir les pièces requises avant contractualisation.':'Vérifier les originaux au rendez-vous.',
        {Démarche:d.purpose,'Rubriques manquantes':missing,État:expired?'Expirée':review?'À contrôler':'Contrôlée',
          'Visite d’achat':d.purpose==='Visite d’achat'?'Possible':'Sans objet'},review?today:record.idExpiry)
    }
    case 34:case 35:{
      const pair=globalThis.identityDecisions(files).find(r=>r.union.id===(n===34?file.id:d.unionId))
      check(pair&&(n===34?pair.active:pair.split?.id===file.id),'La décision de rapprochement a changé.',409)
      const secondary=pair.union.details.secondary
      contact(secondary)
      const leases=list('leases').filter(l=>[id,secondary].includes(l.tenantId))
      const receipts=list('payments').filter(p=>leases.some(l=>l.id===p.leaseId))
      return out(n===34?'Inventaire des dossiers regroupés':'Bordereau de dissociation','Conserver les identifiants et les libellés des reçus originaux.',
        {Référence:id,'Fiche secondaire':secondary,'Vues clients':pair.active?1:2,Baux:ids(leases),'Reçus liés':receipts.length})
    }
    case 36:return out('Routage des correspondances','Confirmer le canal avant remise.',{Usage:d.purpose,Canal:d.channel,Destinataire:contact(d.recipient).name,
      Coordonnée:contact(d.recipient)[{Courriel:'email','Téléphone':'phone',Courrier:'address'}[d.channel]]||'À renseigner'})
    case 37:{
      const current=effectiveConsent(approved('clientCommunication'),id,d.channel,today)
      check(current?.effective===d.effective,'Une consigne plus récente existe pour ce canal.',409)
      return out('Consigne de diffusion','Respecter cette liste avant tout envoi. Aucun envoi automatique.',{Canal:d.channel,Source:d.source,
        'Usages permis':[current.commercial==='Oui'&&'Prospection',current.notices==='Oui'&&'Avis contractuels'].filter(Boolean).join(', ')||'Aucun'})
    }
    case 40:return out('Suivi de la rectification','Conserver la demande et la réponse au client.',{Rubrique:d.field,Motif:d.reason,Auteur:file.author,
      Action:d.decision==='Acceptée'?'Vérifier les nouvelles valeurs puis mettre la fiche à jour':'Documenter le refus'},today)
    case 41:return out('Fiche de revendication','Aucune mutation de propriété. Rapprocher les droits du titre.',{Déclarant:contact(d.person).name,
      'Titulaire enregistré':contact(record.ownerId).name,'À rapprocher':record.ownerId===d.person?'Droit allégué':'Identité et droit',Examen:d.exam},today)
    case 42:case 43:case 44:case 45:case 46:case 47:{
      const shares=d.owners.split(';').map(x=>{
        const [key,part,...proof]=x.split(':')
        const weight=points(Number(part.replace(',','.'))),product=BigInt(record.rent)*weight
        return {id:Number(key),proof:proof.join(':').trim(),name:contact(Number(key)).name,weight,
          amount:Number(product/10000n),remainder:Number(product%10000n)}
      })
      check(shares.reduce((a,b)=>a+b.weight,0n)===10000n&&d.signed>=d.expected,'Répartition ou signatures incomplètes.',409)
      const residue=record.rent-shares.reduce((a,b)=>a+b.amount,0)
      shares.sort((a,b)=>b.remainder-a.remainder||a.id-b.id).slice(0,residue).forEach(r=>r.amount++)
      const title=['Calendrier de jouissance','Ventilation théorique du loyer','Contrôle du solde à répartir','Instruction sur les fruits du bien','Inventaire des indivisaires','Quorum des signatures'][n-42]
      const values={'Base mensuelle (FCFA)':record.rent,'Solde (FCFA)':record.rent-shares.reduce((a,b)=>a+b.amount,0),
        Période:d.from+' → '+(d.until||'sans terme'),État:d.from>today?'À venir':d.until&&d.until<today?'Échue':'En cours',
        Instruction:d.instruction||'Non renseignée',Quorum:d.signed+' / '+d.expected}
      for(const r of shares)values['Titulaire #'+r.id]=r.name+' · '+cash(r.amount)+' · '+r.proof
      return out(title,'Projection sur le loyer du bien. Vérifier les instructions de paiement avant tout reversement.',values,d.from>today?d.from:d.until)
    }
    case 48:case 49:case 50:case 51:case 52:{
      const chain=d.chain.split('>').map(Number)
      check(chain[0]===record.ownerId&&new Set(chain).size===chain.length&&d.authority===d.requested,'Pouvoir à réexaminer.',409)
      const heirs=parts(d.heirs).map(i=>contact(Number(i)).name)
      return out(['Consigne au porte-parole','Revue successorale','Registre des héritiers déclarés','Périmètre de représentation','Chaîne des délégations'][n-48],
        d.death==='Oui'?'Contrôler la succession avant tout acte.':'Limiter la représentation au pouvoir justifié.',{
          Chaîne:chain.map(i=>contact(i).name).join(' → '),'Seul acte examiné':d.requested,'Autres actes':'Nouvelle justification requise',
          Héritiers:heirs.join(', ')||'Aucun déclaré',Revue:d.review||'Sans objet'},d.death==='Oui'?today:undefined)
    }
    case 53:{
      const transfer=d.statement<d.effective?0:d.transferred
      const original=round(BigInt(record.rent)*points(d.before))
      const received=round(BigInt(record.rent)*points(transfer))
      return out('Reconstitution du relevé antérieur','Projection sur le loyer actuel, sans modification des relevés émis.',
        {Date:d.statement,'Cédant (FCFA)':original-received,
          'Cessionnaire (FCFA)':received},d.effective)
    }
    case 54:case 58:{
      const end=new Date(d.effective)
      end.setUTCMonth(end.getUTCMonth()+1,0)
      const days=end.getUTCDate(),elapsed=Number(d.effective.slice(-2))-1
      const previous=Number((BigInt(d.rent)*BigInt(elapsed)+BigInt(Math.floor(days/2)))/BigInt(days))
      return out(n===54?'Bordereau de prorata':'Décompte des frais privatifs','Imputer les frais au seul cédant et rapprocher le total.',{
        Cédant:contact(d.previous).name,Cessionnaire:contact(d.next).name,'Net cédant (FCFA)':previous-d.cost,
        'Frais privatifs (FCFA)':d.cost,'Net cessionnaire (FCFA)':d.rent-previous,'Période':d.effective.slice(0,7)},end.toISOString().slice(0,10))
    }
    case 55:{
      const until=d.exit&&d.exit<=d.end?shift(d.exit,-1):d.end
      return out('Calendrier de remise des relevés','Retirer le destinataire à la première date sans pouvoir.',{
        Destinataire:contact(d.recipient).name,'Dernier jour autorisé':until,'Remise aujourd’hui':today>=d.from&&today<=until?'Possible':'Interdite'},shift(until,1))
    }
    case 56:return out('Bordereau de contre-appel','Confirmer le bénéficiaire par un canal connu avant modification du compte.',{
      Bénéficiaire:record.name,Terminaison:'••••'+d.ending,Contrôleur:d.checkedBy,Visa:file.approvedBy,Compte:'Inchangé'},today)
    case 57:{
      check(['Disponible','Réservé'].includes(record.status),'Gel impossible sur un lot vendu ou inactif.',409)
      if(!record.freeze)patch('lots',{freeze:'Litige',expectedRevision:record.revision??0})
      return out('Gel du lot contesté','Lever le gel séparément après résolution du désaccord.',{
        Lot:record.number,Gel:get('lots',id).freeze,Demandeurs:contact(d.first).name+' / '+contact(d.second).name,Motif:d.reason},today)
    }
    case 59:{
      const shares=new Map()
      for(const f of approved('ownerShares').filter(({details:r})=>r.from<=d.asOf&&(!r.until||r.until>=d.asOf))
        .sort((a,b)=>a.details.from.localeCompare(b.details.from)||a.id-b.id)){
        const part=f.details.owners.split(';').map(r=>r.split(':')).find(p=>Number(p[0])===id)
        shares.set(f.linkedId,part?Number(part[1].replace(',','.')):0)
      }
      const held=[...shares].filter(([,part])=>part>0)
      return out('Estimation du portefeuille','Appliquer les quotes-parts à date aux loyers actuels des biens visés.',{
        Titulaire:record.name,Date:d.asOf,Biens:held.length,'Loyer théorique (FCFA)':held.reduce((s,[k,p])=>s+round(BigInt(get('properties',k).rent)*points(p)),0)})
    }
    case 60:return out('Reçu de restitution','Classer le bordereau signé avec chaque référence restituée.',{Titulaire:record.name,
      Bordereau:d.receipt,Inventaire:d.returned.split(',').map((r,i)=>(i+1)+'. '+r.trim()).join(' / ')})
  }
  const linked=type=>history(type).filter(r=>r.linkedId===id).map(r=>r.details)
  const revoked=[...linked('mandateRevocation').map(r=>r.effective),...linked('mandatePower').map(r=>r.revoked)].filter(Boolean).sort()[0]
  const last=revoked?shift(revoked,-1):record.end
  const term={Mandat:id,'Dernier jour de pouvoir':last}
  switch(n){
    case 61:case 62:case 74:case 75:{
      const listIds=parts(d.lots).map(Number)
      const notice=shift(record.end,-d.notice)
      const outside=d.operation<record.start||d.operation>last
      return out(({61:'Fiche des actes autorisés',62:'Périmètre des lots',74:'Décision de reconduction',75:'Calendrier de dénonciation'})[n],
        'Revoir la validité et le périmètre avant engagement.',{...term,Opération:d.requested,
          'Décision à la date demandée':outside?'Hors période':'Dans la période',
          Lots:listIds.map(i=>get('lots',i).number).join(', ')||'Aucun lot spécifié',
          'Hors liste':listIds.length?'Exclus':'Vérifier le mandat',Reconduction:d.renewal==='Oui'?'Clause à vérifier':'Aucune',
          'Préavis au plus tard':notice,'Jours avant préavis':(Date.parse(notice)-Date.parse(today))/86400000},revoked&&revoked<notice?revoked:notice)
    }
    case 63:{
      const claims=approved('mandateExclusivity').filter(({details:r})=>r.property===d.property&&r.right===d.right&&r.from<=d.until&&r.until>=d.from)
      check(claims.length===1&&last>=d.until,'Période ou exclusivité à revoir.',409)
      return out('Fin de l’exclusivité','Contrôler les offres à la première date hors exclusivité.',{...term,
        Bien:get('properties',d.property).name,Droit:d.right,'Jours couverts':1+(Date.parse(d.until)-Date.parse(d.from))/86400000},shift(d.until,1))
    }
    case 64:case 65:case 66:case 67:case 68:case 69:case 70:{
      const base=d.offer+(d.include==='Oui'?d.charges:0)
      const bottom=Math.min(base,d.threshold),top=base-bottom
      const gross=round(BigInt(bottom)*points(d.rate)+BigInt(top)*points(d.upper))
      const fee=Math.max(gross,d.minimum),seller=d.payer==='Vendeur'?fee:0,buyer=fee-seller
      const steps=['Aucun','Visite','Signature','Règlement']
      const pending=steps.indexOf(d.reached)<steps.indexOf(d.trigger)
      return out(['Écart au net vendeur','Devis de vente','Répartition des honoraires','Justification de l’assiette','Décompte progressif','Complément de minimum','Suivi des jalons de facturation'][n-64],
        'Proposition en FCFA à rapprocher de l’offre signée avant facturation.',{
          Mandat:id,'Assiette':base,'Tranche basse':bottom,'Tranche haute':top,'Minimum ajouté':fee-gross,'Part vendeur':seller,
          'Part acheteur':buyer,'Net vendeur':d.offer-seller,'Total acheteur':d.offer+d.charges+buyer,
          'Manque au plancher':Math.max(0,d.floor-d.offer+seller),Instruction:d.consent||'Aucune',
          'Reste à déclencher':pending?fee:0,'Jalon attendu':pending?d.trigger:'Atteint'})
    }
    case 71:return out('Bon de rattachement commercial','Rapprocher l’origine du prospect de la convention avant calcul de la commission.',
      {...term,Apporteur:contact(d.agent).name,Prospect:get('prospects',d.prospect).name,Référence:d.reference,Convention:d.contract},last)
    case 72:case 73:case 79:case 80:{
      const committed=Math.max(...linked('mandateLimits').map(r=>r.used+r.extra))
      return out(({72:'Répartition interagences',73:'Enveloppe résiduelle des travaux',79:'Contrôle du trousseau',80:'Arrêté de fin de gestion'})[n],
        d.keys||d.transit?'Rapprocher les éléments en attente avant clôture.':'Contrôler les pièces avant clôture.',{
          ...term,'Part non affectée (%)':Number((100-d.first-d.other).toFixed(2)),
          'Budget restant (FCFA)':Math.max(0,d.cap-committed),'Hors budget (FCFA)':Math.max(0,committed-d.cap),Visa:d.visa||'Sans objet',
          'Clés en circulation':d.keys,Justification:d.reason||'Sans objet','Transit (FCFA)':d.transit,
          'Pointage requis':d.keys||d.transit?'Oui':'Non'},last)
    }
    case 76:case 78:{
      const base=record.propertyId?get('properties',record.propertyId).rent:0
      return out(n===76?'Consigne de retrait public':'Comparatif des avenants','Conserver les écritures clôturées et vérifier les annonces encore en ligne.',
        {...term,Diffusion:today>last||today<record.start?'Retirer':d.listing,
          'Première date applicable':d.effective,'Taux précédent (%)':d.previous,'Taux visé (%)':d.updated,
          'Variation sur le loyer (FCFA)':base?round(BigInt(base)*points(d.updated))-round(BigInt(base)*points(d.previous)):'Mandat global',
          'Clôture protégée':d.closed||'Aucune'},n===76?shift(last,1):d.effective)
    }
    case 77:{
      const affected=linked('mandatePower').filter(r=>r.operation>=d.effective)
      return out('Retrait des pouvoirs','Réexaminer les opérations postérieures et retirer les annonces concernées.',{
        ...term,Notification:d.reference,'Actes à revoir':affected.length,'Prise d’effet':d.effective},d.effective)
    }
    default:check(false,'Ce parcours ne relève pas de la mise en application des contrôles agence.',422)
  }
}
