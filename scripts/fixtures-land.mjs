// EX161–280. Un lotissement fictif par parcours pour isoler les périodes et le stock.
// Les formulaires passent par les mêmes visas et contrôles que les dossiers usuels.
export async function prepare({state,post,approve,today},e){
  const {id,caseType:type}=e
  const n=Number(id.slice(2))
  if(!type||n<161||n>280)throw Error('Contrôle foncier absent pour '+id)
  const owner=state.contacts.find(c=>c.role==='Propriétaire'&&!c.anonymizedAt)
  if(!owner)throw Error('Propriétaire de démonstration introuvable.')
  const day=offset=>new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10)
  const project=await post('developments',{
    name:'Lagune témoin '+id,city:'Grand-Lahou',area:10000,ownerId:owner.id,
    regime:n>=181&&n<=200?'Rural':'Urbain',planVersion:'V2',reference:'PLAN-'+id,
    sourceRef:'SOURCE-'+id,visa:'VISA-'+id
  })
  const finish=(details,linkedId=project.id,nextDate)=>({
    linkedId,details,evidence:'Pièce de recette '+id,...(nextDate?{nextDate}:{})
  })
  const plot=(number='007',area=500,extra={})=>post('lots',{
    developmentId:project.id,number,area,blockCode:'04',phaseCode:'B',usageType:'Commercialisable',
    price:area*15000,status:'Disponible',...extra
  })
  if(n<=180){
    let buyer
    if(type==='urbanMutation'||type==='landTransfer')
      buyer=await post('contacts',{name:'Acheteur témoin '+id,role:'Prospect',phone:'0700000'+n})
    if(type==='landTransfer')await post('mandates',{
      ownerId:owner.id,landRight:'Réservation et vente',commission:5,start:day(-90),end:day(90)
    })
    const lot=await plot('007',500,type==='landTransfer'?{status:'Vendu',clientId:buyer.id,reference:'VENTE-'+id}:{})
    const control=details=>finish(details,lot.id)
    const parties={sellers:String(owner.id),buyers:String(buyer?.id),proof:'Pouvoirs '+id}
    const deed={deposit:'DEP-'+id,acd:'Acte présenté',reference:'ACD-'+id,issued:day(-60),holder:owner.name,
      area:lot.area,charge:'Aucune',publication:'Dépôt'}
    if(type==='urbanCheck')return control({
      created:day(-100),approval:'APP-'+id,perimeter:'Tranche B du programme '+project.name,block:lot.blockCode,
      blocks:'03;04;05',queryDate:today,query:'Grand-Lahou · '+project.reference+' · B/04/'+lot.number,
      result:'Correspondance',adu:'ADU-'+id,beneficiary:'Déclarant témoin',applicant:'Déclarant témoin',lot:lot.number
    })
    if(type==='urbanDeposit')return finish({
      deposit:'DEP-'+id,filed:day(-10),villageTitle:'Attestation villageoise de détention coutumière',
      supplement:n===171?'Accepté':'Non demandé',requested:day(-6),expected:today,received:today,response:'Retour '+id
    },lot.id,today)
    if(type==='urbanDeed'){
      if(n===173)Object.assign(deed,{area:499,opinion:'Rapprochement du bornage '+id})
      if([175,176].includes(n))Object.assign(deed,{charge:'Mainlevée vérifiée',proof:'Mainlevée examinée '+id})
      return control(deed)
    }
    if(type==='urbanMutation')return control(parties)
    if(type==='landTransfer'){
      const transfer='Mutation '+id
      const signatories=await approve('urbanMutation',lot.id,parties)
      const title=await approve('urbanDeed',lot.id,{...deed,publication:'Accomplie',newHolder:buyer.name,confirmed:today,evidence:transfer})
      const sale=await approve('deedClosing',lot.id,{promise:'P-'+id,date:day(-30),promisedBuyer:buyer.id,buyer:buyer.id,
        signature:day(-5),act:'Acte '+id,transfer,pending:0,close:'Oui'})
      return control({signatories:signatories.id,deed:title.id,sale:sale.id})
    }
  }
  if(n>=181&&n<=200){
    const parcel='R-'+id,request='ENQ-'+id
    const claim={parcel,claimant:'Awa',right:'Usage agricole',proof:'Déclaration A '+id,filed:day(-45)}
    const inquiry={request,visit:day(-24),actors:'Aya : Enquêteur; Koffi : Géomètre',
      neighbors:'Adama : présent; Moussa : représenté; Jean : absent',report:'PV-'+id,version:1,
      signed:'Oui',start:day(-20),end:day(-1),result:'Observations consignées'}
    if(type==='ruralRights')return finish({village:'Village témoin',boundary:'Reconnue',kind:'Collectif',certificate:'CF-'+id,
      group:'Collectif Lagune',members:'Awa; Yao',membersDate:day(-40),holders:'Yao; Awa',operator:'Exploitant tiers',
      objection:[194,195].includes(n)?'Résolue':'Aucune',registration:'En cours',opinion:'Avis compétent '+id})
    if(type==='ruralClaim'){
      await approve('ruralClaim',project.id,claim)
      return finish({...claim,claimant:'Yao',right:'Droit de passage',proof:'Déclaration B '+id})
    }
    if(type==='ruralUse'){
      const use={operator:'Exploitant tiers',crop:'Cacao',area:2000,agreement:'Bail rural '+id,
        start:day(-20),end:day(100),share:12,rent:30000}
      if(n===186)await approve('ruralUse',project.id,{...use,crop:'Manioc',area:1400})
      return finish(use)
    }
    if(type==='ruralInquiry'||type==='ruralPacket'){
      await approve('ruralRequest',project.id,{parcel,request,filed:day(-35),neighbors:'Adama; Moussa; Jean',
        plannedStart:day(-21),plannedEnd:day(-2)})
      if(type==='ruralInquiry')return finish(inquiry)
      await approve('ruralClaim',project.id,claim)
      await approve('ruralInquiry',project.id,inquiry)
      return finish({request,recipient:'Service rural témoin'})
    }
  }
  if(type==='landSurvey')return finish({crs:'UTM 30N',points:'A 500000 560000; B 500100 560000; C 500100 560100; D 500000 560100',
    source:n===217?'Capture mobile':'Relevé professionnel',accuracy:n===217?3:0.05,visa:'Géomètre '+id})
  if(type==='landAgreement')return finish({agreement:'Convention '+id,contributor:owner.name,obligations:'Apport du terrain',
    builder:'Aménageur Lagoon',tasks:'Ouverture des voies',inKind:25000000,advance:500000,surveyor:800000,other:150000})
  if(type==='landTitles')return finish({sources:'TF-01:3500; TF-02:6500'})
  if(type==='landBalance'){
    await plot()
    return finish({roads:2000,equipment:1000,green:1000,planned:5500,rate:15000})
  }
  const filing={phase:'B',version:'V2',reference:'Dépôt '+id,filed:day(-30),result:'Déposé'}
  if(type==='landFiling'){
    if(n===233)return finish(filing)
    await approve('landFiling',project.id,filing)
    return finish({...filing,result:'Rejeté',decision:'Décision '+id,decisionDate:day(-12),reason:'Emprise à corriger'})
  }
  if(type==='landPlan'){
    const approval='APP-'+id
    await approve('landFiling',project.id,{...filing,result:'Accepté',decisionDate:day(-1),decision:approval})
    return finish({phase:'B',version:'V2',previous:'V1',impacted:'04/007; 04/008',opinion:'Avis '+id,result:'Favorable',
      dispute:'Non',approval,approvedVersion:'V2',start:today})
  }
  if(type==='landHandover')return finish({phase:'B',reference:'PV-'+id,date:today,participants:'Entreprise, direction technique',
    pending:'Fossé à dégager; reprise de bordure',assigneeName:'Conducteur de travaux',deadline:day(15)})
  if(type==='lotSeries'){
    await plot('1')
    return finish({prefix:'04',first:1,count:4,skip:'04-3;04-5',size:400,price:6000000})
  }
  if(type==='lotEligibility'){
    const lot=await plot()
    const allocation=({249:'Compensation',250:'Partenaire'})[n]||'Offre publique'
    return finish({block:lot.blockCode,frontage:'Double',width:20,minimum:15,use:'Mixte',requested:'Résidentiel',
      technical:'Prêt',allocation,...(n===249||n===250?{partner:'Bénéficiaire '+id}:{}),
      start:today,rate:14000,cornerRate:15000,rateFrom:day(-1),rateTo:day(60)},lot.id)
  }
  if(type==='lotReferences'){
    const lot=await plot()
    return finish({former:'7A',frontage:'Double façade',change:'Projet de division',children:'007 bis:200; 007 ter:300',commitment:'Non'},lot.id)
  }
  if(type==='lotRework'){
    const lot=await plot()
    await plot('008',300)
    return finish({action:'Regroupement',others:'008',output:'800',promise:'Non'},lot.id)
  }
  const section='Tronçon B '+id
  if(type==='siteMeasurement'){
    await plot()
    await plot('008')
    const measure={section,lots:'04/007,04/008',reference:'Attachement '+id,
      work:({262:'Débroussaillage',263:'Terrassement'})[n]||'Voirie',planned:100,measured:40,validated:38}
    if(n===264)await approve(type,project.id,{...measure,reference:'Première mesure '+id})
    if(n===272)Object.assign(measure,{measured:110,validated:108,visa:'Visa '+id,order:'OS-'+id})
    return finish(measure)
  }
  if(type==='siteReception')return finish({section,received:day(-8),water:'Réseau de rue',power:'Poteaux posés',
    drain:'Défaut constaté',defect:'Caniveau en limite nord',...(n===277?{cleared:today,proof:'Constat de levée '+id}:{})})
  if(type==='siteTask'){
    await approve(type,project.id,{task:'Préparation',weather:0,other:0})
    return finish({task:'Terrassement',depends:'Préparation',weather:3,other:2})
  }
  if(type==='siteAccess'){
    const code='Voie B'
    await approve(type,project.id,{code,effective:day(-7),status:'Ouvert',route:'Par le rond-point'})
    return finish({code,effective:today,status:'Fermé'})
  }
  if(type==='siteComparison')return finish({item:'Pose de caniveaux',quantity:45,priceA:4000})
  const payment={contract:'Marché '+id,reference:'Situation '+id,gross:1000000,paid:250000,rate:5,clause:'Article 7'}
  if(type==='sitePayment')return finish(payment)
  if(type==='siteRelease'){
    await approve('sitePayment',project.id,payment)
    return finish({contract:payment.contract,reference:payment.reference,visa:'Libération '+id})
  }
  if(type==='siteAllocation'){
    const a=await plot('007',300),b=await plot('008',600)
    return finish({invoice:'Facture '+id,amount:900000,directCosts:a.id+':35000; '+b.id+':58000'})
  }
  throw Error('Cas foncier non pris en charge : '+type)
}
