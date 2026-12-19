// Jeu de démonstration uniquement. Chaque dossier peut être rejoué sur une base initiale.
// Les pièces et visas cités sont fictifs. Aucun changement de portefeuille n’est exécuté ici.
import assert from 'node:assert/strict'
const shift=(date,days)=>new Date(Date.parse(date)+86400000*days).toISOString().slice(0,10)

export async function prepare({state,post,approve,today},e){
  const {caseType,id}=e
  const n=Number(id.slice(2)),agency=state.agency[0].id
  const make=(linkedId,details)=>({linkedId,details,evidence:'Pièce fictive de recette '+id,verify(file,after){
    const m=file.metrics
    const amount=field=>Number(String(m[field]).replace(/[^0-9-]/g,''))
    assert.equal(file.linkedId,linkedId)
    assert.ok(Object.keys(m).length,id)
    switch(n){
      case 1:assert.equal(after.transactionOnly,true);break
      case 3:assert.match(m['Contrôle'],/Registre fictif/);break
      case 5:assert.equal(m['Établissement'],'Antenne');break
      case 6:assert.equal(m['Équipes à la date d’effet'],'CENTRE, LITTORAL');break
      case 7:assert.match(m.Simulation,/Hors période/);break
      case 8:case 9:assert.equal(m.Visa,'Obligatoire');assert.equal(amount('Net'),940000);break
      case 12:assert.equal(m['Agent proposé'],'COM-C');break
      case 13:case 14:
        assert.equal(m['Ouvertes à transférer'],details.to+' · '+details.taskIds)
        assert.match(m['Révisions des dossiers'],/ v1$/)
        assert.match(m['Commissions conservées'],/^COM-A/)
        assert.equal(after.caseFiles.find(f=>String(f.id)===details.taskIds).assignee,from)
        break
      case 15:assert.match(m.Simulation,/Lecture seule/);break
      case 17:assert.equal(m['Prochain créneau'],tomorrow);break
      case 20:assert.match(m.Simulation,/suspendu/);break
      case 23:assert.equal(m['Téléphone'],'+2250700000023');break
      case 24:assert.ok(Number(m['Autres fiches avec ce numéro'])>0);break
      case 25:assert.equal(m['Téléphone'],'+33600000025');break
      case 26:assert.notEqual(m.Domicile,m['Boîte postale']);break
      case 27:assert.equal(m['Repère'],details.landmark);break
      case 29:assert.equal(after.caseFiles.filter(r=>r.linkedId===linkedId&&r.caseType===caseType).length,2);break
      case 30:assert.match(m['Identité'],/expirée/);break
      case 34:assert.deepEqual(after.payments,state.payments);break
      case 35:assert.equal(m['Référence initiale'],'#'+linkedId);break
      case 37:assert.equal(m.Prospection,'Non');assert.equal(m['Avis contractuels'],'Oui');break
      case 43:case 44:case 46:assert.equal(m['Répartition'],'100 %');break
      case 47:assert.equal(m['Signatures manquantes'],'0');break
      case 50:assert.equal(m['Héritiers déclarés sans mutation des parts'],'2');break
      case 52:assert.equal(m['Délégations'],'2');break
      case 53:assert.equal(m['Part transmise sur le relevé'],'Aucune à cette date');break
      case 54:case 58:assert.equal(amount('Net du cédant')+amount('Part du cessionnaire')+details.cost,details.rent);break
      case 59:assert.equal(m['Biens avec répartition visée'],'1');break
      case 60:assert.equal(m['Pièces restituées'],'2');break
      case 65:assert.equal(amount('Net vendeur'),details.offer);break
      case 66:assert.equal(amount('Total acheteur'),details.offer+details.charges);break
      case 67:assert.equal(amount('Assiette'),details.offer);break
      case 68:assert.equal(amount('Honoraires prévus'),440000);break
      case 69:assert.equal(amount('Ajustement au minimum'),60000);break
      case 70:assert.equal(amount('Exigibles au jalon'),0);break
      case 73:assert.equal(amount('Dépassement'),10000);break
      case 74:assert.equal(m['Au terme'],'Fin du mandat');break
      case 76:assert.match(m.Diffusion,/Retrait/);break
      case 78:assert.equal(m['Taux antérieur'],'9 %');break
      case 80:assert.equal(amount('Fonds en transit'),75000);break
    }
  }})
  const internal=details=>make(agency,details)
  const past=shift(today,-30),tomorrow=shift(today,1)
  const sector='Grand-Lahou',team='Littoral',from='COM-A',to='COM-B-'+id
  const license=(unit,prefix)=>({entity:'Démonstration '+prefix,unit,activity:'Transaction',license:'AGR-'+prefix,prefix,
    source:'Registre fictif des agréments',checked:past,controller:'Contrôle interne',expires:shift(today,365)})
  const profile=(name,phone,fields={})=>post('contacts',{name,phone,role:'Prospect',...fields})
  const [tenant,other]=state.contacts
  const property=state.properties.find(p=>p.ownerId)
  const a=property.ownerId,b=state.properties.find(p=>p.ownerId&&p.ownerId!==a).ownerId
  const lot=state.lots.find(l=>l.status==='Disponible')
  const mandate=state.mandates.find(m=>m.propertyId===property.id)
  const power={allowed:'Visiter',requested:'Visiter',operation:mandate.start,renewal:'Non',notice:60}
  const split={right:'Indivision',from:past,owners:a+':60:ACTE-A;'+b+':40:ACTE-B',expected:2,signed:2}
  switch(caseType){
    case 'branchLicense':
      if(n===16)await approve('branchLicense',agency,license('Antenne','SUD16'))
      return internal(license(n===1?'Siège':n===2?'Filiale':'Antenne',id))
    case 'brokerStatus':return internal({member:'COM-04',status:'Suspendu',date:today,reason:'Renouvellement en attente'})
    case 'branchActivity':{
      const branch={...license('Antenne','HIST05'),closed:today}
      await approve('branchLicense',agency,branch)
      return internal({entity:branch.entity,date:shift(today,-1),sector,amount:125000,proof:'JOURNAL-05'})
    }
    case 'sectorTeam':
      if(n===6)await approve('sectorTeam',agency,{sector,team:'Centre',member:'COM-C',date:past})
      return internal({sector:n===18?'Abidjan':sector,team,member:to,date:today})
    case 'delegationCheck':
      return internal({holder:from,substitute:to,start:past,end:today,status:n===20?'Suspendu':'Actif',
        scope:n===15?'Autre agence':'Même agence',right:'Lecture',action:n===15?'Modifier':'Consulter',asOf:n===7?tomorrow:today})
    case 'discountReview':return internal({role:'Conseil commercial',author:from,base:1000000,limit:5,discount:6,reviewer:'DIR-B',visa:'DEC-'+id})
    case 'dutyRotation':return internal({sector,team,roster:'COM-A,COM-B,COM-C',last:'COM-A',absent:'COM-B',
      from:today,weekdays:'1,2,3,4,5,6,7',closure:n===17?today:tomorrow})
    case 'portfolioTransfer':{
      await approve('sectorTeam',agency,{sector,team,member:to,date:past})
      const task=await post('caseFiles',{linkedId:agency,caseType:'dutyRotation',stage:'draft',assignee:from,reviewSector:sector,
        details:{sector,team,roster:'COM-A,COM-B',from:today,weekdays:'1,2,3,4,5'}})
      return internal({portfolio:'PF-'+id,date:today,sector,team,from,to,original:from,earned:75000,taskIds:String(task.id)})
    }
    case 'clientProfile':{
      const customer=n===30?await profile('Contrôle expiré','0100000030',{idExpiry:shift(today,-1)}):tenant
      return make(customer.id,{mobile:n===25?'+33600000025':n===24?other.phone:'0700000023',
        home:'Grand-Lahou',postal:'BP 26',landmark:'Après le marché',purpose:'Visite d’achat',identity:n===30?'À contrôler':'Non demandée'})
    }
    case 'clientCompany':{
      const company=await profile('Société fictive '+id,'01000000'+n)
      const appointment={representative:a,authority:'POUVOIR-'+id,branch:'Bureau Est',localContact:tenant.id}
      if(n===29)await approve('clientCompany',company.id,{...appointment,branch:'Bureau Ouest',localContact:other.id})
      return make(company.id,appointment)
    }
    case 'identityUnion':
    case 'identitySplit':{
      const duplicate=await profile(tenant.name,tenant.phone)
      const match={secondary:duplicate.id,proof:'Concordance fictive '+id,consent:'Oui'}
      if(n===34)return make(tenant.id,match)
      const primary=await profile(tenant.name+' bis','0100000035')
      const file=await approve('identityUnion',primary.id,match)
      return make(primary.id,{unionId:file.id,reason:'Homonymie constatée à la seconde revue'})
    }
    case 'clientMainContact':return make(a,{channel:'Courriel',purpose:'Relevés',recipient:b})
    case 'clientCommunication':return make(tenant.id,{channel:'Téléphone',commercial:'Non',notices:'Oui',source:'CONSENT-37',effective:today})
    case 'clientCorrection':return make(tenant.id,{field:'Adresse',reason:'Déménagement signalé',source:'RECTIF-40',decision:'Acceptée'})
    case 'ownerClaim':return make(property.id,{person:a,right:'Propriété',proof:'DECL-41',exam:'REVUE-41'})
    case 'ownerShares':
      return make(property.id,{...split,from:shift(past,n-42),until:shift(past,n-42),
        ...(n===45?{right:'Usufruit',instruction:'INSTR-45'}:{}),
        ...(n===47?{expected:3,signed:3,owners:a+':60:A;'+b+':30:B;'+tenant.id+':10:C'}:{})})
    case 'ownerDelegation':{
      const death=[49,50].includes(n)
      return make(property.id,{chain:[a,b,...(n===52?[other.id]:[])].join('>'),authority:'Louer',requested:'Louer',proof:'POUV-'+id,
        death:death?'Oui':'Non',...(death?{review:'SUCCESSION-'+id,heirs:tenant.id+','+other.id}:{})})
    }
    case 'ownerTransfer':return make(property.id,{seller:a,recipient:b,before:100,transferred:40,effective:today,statement:past})
    case 'ownerProration':return make(property.id,{previous:a,next:b,effective:today.slice(0,8)+'16',proof:'CONVENTION-'+id,rent:150000,cost:n===58?5000:0})
    case 'ownerStatement':return make(a,{recipient:b,from:past,end:shift(today,30),exit:tomorrow,delivery:today})
    case 'ownerBankReview':return make(a,{ending:'0056',requestedBy:'GEST-01',checkedBy:'CTRL-02',proof:'CONTROLE-56'})
    case 'ownerDispute':return make(lot.id,{first:a,second:b,reason:'Désaccord sur le prix',reported:today})
    case 'ownerPortfolio':
      await approve('ownerShares',property.id,{...split,from:today})
      return make(a,{asOf:today})
    case 'ownerOriginals':return make(a,{returned:'ACTE-A,ACTE-B',listed:'ACTE-B,ACTE-A',receipt:'BORD-60'})
    case 'mandatePower':return make(mandate.id,{...power,...(n===62?{lots:String(lot.id),target:lot.id}:{})})
    case 'mandateExclusivity':return make(mandate.id,{property:property.id,right:'Vente',from:mandate.start,until:mandate.end})
    case 'mandateFees':return make(mandate.id,{offer:10000000,charges:200000,include:'Non',threshold:6000000,rate:5,upper:3.5,
      minimum:n===69?500000:100000,payer:n===65?'Acheteur':'Vendeur',floor:n===64?9800000:9000000,
      ...(n===64?{consent:'CONSENT-64'}:{}),trigger:'Signature',reached:n===70?'Visite':'Signature'})
    case 'mandateReferral':{
      const prospect=await post('prospects',{name:'Prospect fictif 71',phone:'0100000071',stage:'Nouveau',source:'Recommandation'})
      return make(mandate.id,{agent:b,prospect:prospect.id,reference:'APPORT-71',contract:'CONVENTION-71'})
    }
    case 'mandateLimits':{
      const terms={first:60,other:40,cap:100000,used:0,extra:0,keys:0,transit:0}
      const target=state.mandates[n-72]
      if(n===73)await approve('mandateLimits',target.id,{...terms,extra:80000})
      return make(target.id,{...terms,...(n===73?{used:80000,extra:30000,visa:'DEPASSEMENT-73'}:{}),
        ...(n===79?{keys:1,reason:'Clé déposée chez le notaire'}:{}),transit:n===80?75000:0})
    }
    case 'mandateRevocation':{
      const target=state.mandates[2]
      return make(target.id,{received:target.start<today?target.start:today,effective:today>=target.start&&today<target.end?today:target.start,reference:'RETRAIT-77'})
    }
    case 'mandateAmendment':{
      const target=n===76?await post('mandates',{ownerId:b,start:shift(today,-730),end:shift(today,-365),commission:10}):state.mandates[3]
      const first={prior:'INITIAL-'+id,next:'AV-A-'+id,previous:10,updated:9,effective:target.start,listing:'Interne'}
      if(n===78)await approve('mandateAmendment',target.id,first)
      return make(target.id,{prior:first.next,next:'AV-B-'+id,previous:9,updated:8,effective:shift(target.start,20),
        closed:shift(target.start,19),listing:n===76?'Retirée':'Interne'})
    }
    default:throw Error('Contrôle non prévu '+id+' '+caseType)
  }
}
