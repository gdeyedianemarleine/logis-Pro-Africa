// Données fictives pour le harnais isolé verify-ex. Aucune création de reçu opérateur.
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from "node:crypto"
import {archiveMessage} from "../finance.mjs"

export async function prepare({state,post,approve,today},e){
  const n=Number(e.id.slice(2)),reference='DEMO-'+e.id,evidence='Pièce fictive '+reference
  const agency=state.agency[0].id
  const lease=state.leases.find(l=>l.id===1)
  const property=state.properties.find(p=>p.id===lease.propertyId)
  const owner=property.ownerId
  const relative=days=>new Date(Date.parse(today)+days*86400000).toISOString().slice(0,10)
  const month=offset=>new Date(Date.UTC(+today.slice(0,4),+today.slice(5,7)-1+offset,1)).toISOString().slice(0,10)
  const start=relative(-29),end=today
  const evidenceOf=(linkedId,details,metrics,extra)=>({linkedId,details,evidence,async verify(row,after){
    for(const [key,value] of Object.entries(metrics)){
      const actual=row.metrics[key]
      assert.notEqual(actual,undefined,key)
      if(typeof value==='number')assert.equal(Number(actual.replace(/\s*(F\s*CFA)?$/,'').replace(/\s/g,'')),value,key)
      else if(value instanceof RegExp)assert.match(actual,value,key)
      else assert.equal(actual,value,key)
    }
    if(extra)await extra(row,after)
  }})
  const reject=async(linkedId,details,pattern)=>{
    const error=await post('caseFiles',{caseType:e.caseType,linkedId,details,evidence,stage:'review'},'POST',422)
    assert.match(error.error,pattern)
  }
  const checkPayment=payment=>post('reconciliations',{paymentId:payment.id,reference:reference+'-'+payment.id,amount:payment.amount,date:today})
  const building=(details,metrics)=>evidenceOf(property.id,details,metrics)
  const contract=(details,metrics)=>evidenceOf(lease.id,details,metrics)
  const historical=async({rent=120000,advance=0,deposit=240000,unit=property,first='01'}={})=>post('leases',{
    start:'2001-01-'+first,end:'2001-12-31',tenantId:lease.tenantId,propertyId:unit.id,rent,advance,deposit,dueDay:8
  })
  switch(e.caseType){
    case 'leaseEntryPolicy':{
      const commerce=n===361
      const l=await historical({unit:commerce?state.properties.find(p=>p.type==='Commerce'):property,advance:commerce?360000:240000})
      const d={profile:commerce?'Professionnel':'Habitation plafonnée',version:'Profil fictif V1',advance:l.advance,deposit:l.deposit}
      if(n===362){
        await approve(e.caseType,l.id,d)
        await reject(l.id,{...d,version:'V2'},/version/)
      }
      if(n===363||n===364)await reject(l.id,{...d,[n===363?'advance':'deposit']:360000},/plafond/)
      return evidenceOf(l.id,d,{'Avance et dépôt':commerce?600000:480000,'Version applicable':d.version})
    }
    case 'leaseEntryCost':
      return contract({item:'Inventaire',recipient:'Cabinet de constat',basis:'Forfait convenu',amount:25000,receipt:reference},{Frais:25000,Justificatif:reference})
    case 'leaseTermCheck':{
      const l=await historical({advance:n===366?120000:0,first:n===368?'17':'01'})
      const d={period:'2001-01-01',occupied:n===368?15:30,basis:'30 jours',waived:n===367?'Oui':'Non',charges:n===367?8000:0,prepaid:l.advance}
      return evidenceOf(l.id,d,{'Solde à appeler':({366:0,367:8000,368:60000,369:120000})[n]},async(row,after)=>{
        if(n!==369)return
        const calls=s=>s.rentCalls.filter(c=>c.leaseId===l.id&&c.month==='2001-01')
        assert.equal(calls(after).length,1)
        assert.deepEqual(calls(await post('state?photos=0')),calls(after))
      })
    }
    case 'leaseRegistration':
      return contract({signed:lease.start,registered:relative(-10),receipt:reference},{Enregistrement:relative(-10)+' · '+reference})
    case 'leaseRevision':{
      const d={eligible:month(-1),effective:n===371?month(-1):month(0),rent:lease.rent+5000,agreement:reference}
      if(n===371)await reject(lease.id,{...d,effective:month(-2)},/prématurée/)
      return contract(d,{'Date d’effet':d.effective,'Écart mensuel':5000})
    }
    case 'leaseLandlordChange':{
      const other=state.contacts.find(c=>c.role==='Propriétaire'&&c.id!==owner)
      return evidenceOf(lease.id,{owner:other.id,previous:owner,effective:month(0),deed:reference},{'Bailleur précédent':String(owner),'Loyers des mois antérieurs par bailleur':/N°/},
        (_,after)=>assert.deepEqual(after.payments,state.payments))
    }
    case 'leaseSublet':
      return contract({subtenant:'Occupant fictif',status:'Accordée',reference},{Autorisation:'Accordée',Justificatif:reference})
    case 'leaseCondition':{
      const d={tenantNote:'Peinture écaillée',ownerNote:'Vitre à vérifier',meter:'CIE-08',initial:500,final:n===375?525:5}
      if(n===376){await reject(lease.id,d,/recul/);d.reason='Remplacement documenté'}
      return contract(d,{Locataire:d.tenantNote,Bailleur:d.ownerNote,Consommation:n===375?'25':'À reconstituer'})
    }
    case 'leaseNotice':
      return contract({received:start,departure:relative(-2),actual:today},{'Congé reçu le':start,'Remise des clés':today})
    case 'leaseRefundPlan':{
      const deposit=state.deposits.find(r=>r.leaseId===lease.id).amount
      const cost=30000,hold=n===378?0:cost,first=100000
      const d={kind:hold?'Dommage imputé':'Usure admise',cost,first,second:deposit-hold-first}
      if(n===379)await reject(lease.id,d,/justificatif/)
      if(hold)d.proof='Facture '+reference
      if(n===380)await reject(lease.id,{...d,second:d.second+1},/dépassent/)
      return contract(d,{'Retenue envisagée':hold,Restituable:deposit-hold,'Solde après fractions':0})
    }
    case 'chargeReading':{
      const d={meter:'CIE-A',start,end,main:1000,privateTotal:850,threshold:n===383?10:15}
      if(n===381){
        await approve(e.caseType,property.id,{...d,start:relative(-60),end:relative(-30)})
        await reject(property.id,{...d,start:relative(-30)},/recoupe/)
      }
      return building(d,{'Consommation commune':'150','Part commune':'15 %',Inspection:n===383?/fuite/:/non dépassé/})
    }
    case 'chargeOccupancy':
      return building({start,end,occupied:12,bill:30000,provisions:n===386?15000:0},{'Quote-part occupée':12000,'Part vacante non transférée':18000,'Crédit à reporter':n===386?3000:0})
    case 'chargeGuard':
      return building({invoice:reference,amount:10001,served:state.properties.map(p=>p.id).sort((a,b)=>a-b).slice(0,2).join(',')},{'Quote-part à parts égales':5001})
    case 'chargeTicket':{
      const d={reference,reported:today,priority:n===389?'Critique':'Ordinaire',leaseId:lease.id}
      const expected={'Bien concerné':property.name,'Date cible indicative':relative(n===389?0:7)}
      if(n===388){
        await approve('unitAddress',property.id,{site:'Palmiers',building:'A',door:'02',use:'Logement',bedrooms:2,toilets:1,built:85,living:70,basis:'Bâtie'})
        expected.Porte='Palmiers / A / RDC / 02'
      }
      if(n===390)expected.Accès=d.slot='Mercredi de 14 h à 16 h'
      if(n===395){
        await approve(e.caseType,property.id,{...d,reference:'T-01',reported:start})
        expected.Garantie=d.prior='T-01'
      }
      return building(d,expected)
    }
    case 'chargeContractor':{
      const disputed=n===394?5000:0
      const d={budget:n===391?40000:50000,bill:45000,advance:15000,service:'Accepté',responsibility:'Validée',disputed}
      if(n===391)d.approval='Accord du bailleur '+reference
      return building(d,{'Reste fournisseur':30000-disputed,'Contesté':disputed,'Refacturable au locataire':45000-disputed})
    }
    case 'chargeClaim':{
      const d={reference,event:start,expert:relative(-14),loss:140000,payment:n===397?0:110000}
      if(n!==397)d.report='Rapport '+reference
      if(n===396)await approve(e.caseType,state.properties.find(x=>x.id!==property.id).id,d)
      return building(d,{'Biens concernés':n===396?'2':'1',Expertise:n===397?'Rapport attendu':'Rapport reçu','Reste non couvert':140000-d.payment})
    }
    case 'chargeClosure':
      await approve(e.caseType,property.id,{start:relative(-12),end:relative(-3),reason:'Peinture'})
      return building({start:relative(-5),end,reason:'Séchage'},{'Jours fermés cumulés':'13'})
    case 'cashCount':
      return evidenceOf(agency,{desk:'Caisse secondaire',date:today,expected:30000,units10000:3},{'Espèces comptées':30000})
    case 'operatorArchive':{
      const archive=globalThis.logisOperatorArchive
      const operator=({403:'Wave',404:'Orange Money',405:'MTN Money',407:'Moov Money',408:'Wave',409:'Orange Money',411:'MTN Money'})[n]
      const rows=archive.journal(state.payments,operator)
      assert.ok(rows.length&&rows.every(r=>r.method===operator))
      const p=rows[0]
      const wallet='Caisse-Est',event='Retour-'+reference
      let d={operator,wallet,event,date:today,gross:p.amount,fees:250,proof:reference}
      let cleanup
      if(n===405){
        const csv=archive.header+'\n'+[operator,wallet,event,p.receipt,today,p.amount,250,reference,''].join(';')
        const [line]=archive.parseArchive(csv)
        assert.equal(line.receipt,p.receipt)
        d=line.details
      }
      if(n===407){
        // Le harnais ouvre une agence isolée, jamais de remplacement d'une clé configurée.
        assert.equal(process.env.LOGIS_ARCHIVE_PUBLIC_KEYS,undefined)
        const {publicKey,privateKey}=generateKeyPairSync('ed25519')
        process.env.LOGIS_ARCHIVE_PUBLIC_KEYS=JSON.stringify({[agency]:{[operator]:{[wallet]:publicKey.export({type:'spki',format:'pem'})}}})
        cleanup=()=>{delete process.env.LOGIS_ARCHIVE_PUBLIC_KEYS}
        d.signature=sign(null,archiveMessage(d,p.receipt,agency),privateKey).toString('base64')
        await reject(p.id,{...d,fees:d.fees+1},/Signature opérateur invalide/)
      }
      if(n===409)d.expires=relative(-1)
      const checks={'Référence de collecte':[operator,wallet,event].join('/').toUpperCase().replace(/\s/g,''),
        'Brut client':p.amount,'Net crédité déclaré':p.amount-250,'Reçu initial':p.receipt}
      if(n===407)checks.Provenance=/vérifiée/
      if(n===409)checks.Option=/non réactivée/
      const input=evidenceOf(p.id,d,checks,async(_,after)=>{
        for(const k of ['payments','reconciliations','payouts','lots'])assert.deepEqual(after[k],state[k],k)
        if(n===405||n===408){
          const target=n===408?rows[1]:p
          await reject(target.id,{...d,gross:target.amount},new RegExp(p.receipt))
        }
      })
      return {...input,cleanup}
    }
    case 'paymentEvidence':{
      const p=state.payments.find(x=>x.method==='Virement')
      const d={reference,proof:'Capture client',amount:p.amount}
      if(n===410){
        const file=await post('caseFiles',{caseType:e.caseType,linkedId:p.id,stage:'review',details:{...d,amount:p.amount-1},evidence})
        assert.equal(file.metrics.Contrôle,'Rapprochement manuel')
      }
      return evidenceOf(p.id,d,{'Contrôle':'En attente de rapprochement','Écart':0},(_,after)=>assert.deepEqual(after.reconciliations,state.reconciliations))
    }
    case 'checkDeposit':{
      const p=state.payments.find(x=>x.method==='Chèque')
      const result=n===412?'En attente':'Rejeté'
      return evidenceOf(p.id,{reference,date:today,result,bankProof:n===413?'Avis de rejet fictif':undefined},
        {'Créance à rouvrir après visa':n===413?p.amount:0},(_,after)=>{
          const receipt=after.payments.find(x=>x.id===p.id)
          assert.equal(receipt.receipt,p.receipt)
          assert.equal(receipt.rejectedAt,n===413?today:undefined)
        })
    }
    case 'transferMatch':{
      const transfers=state.payments.filter(p=>p.method==='Virement')
      const p=transfers.find(x=>!transfers.some(y=>y.id!==x.id&&y.date===x.date&&y.amount===x.amount))
      return evidenceOf(agency,{date:p.date,amount:p.amount,statement:reference},{Candidats:'1','Reçu à vérifier':p.receipt})
    }
    case 'bankDeposit':
      return evidenceOf(agency,{date:today,reference,cashDesk:'Principal',bank:'Banque de démonstration',amount:50000},
        {'Sortie de caisse':-50000,'Entrée en banque':50000,Produit:0})
    case 'reverseReceipt':{
      const p=state.payments.find(x=>x.date<month(0)&&x.method==='Espèces')
      await approve('monthLock',agency,{date:p.date,reference:'Clôture '+reference})
      return evidenceOf(p.id,{reference,date:today,reason:'Double imputation à régulariser'},{'Contrepassation proposée':-p.amount},(_,after)=>assert.deepEqual(after.payments,state.payments))
    }
    case 'refundCheck':{
      const p=state.payments.find(x=>x.method==='Virement')
      await checkPayment(p)
      const d={reference,credit:20000,amount:15000,verified:'Oui',channel:'Virement'}
      await approve(e.caseType,p.id,{...d,reference:reference+'-A',amount:5000})
      await reject(p.id,{...d,amount:15001},/cumul/)
      return evidenceOf(p.id,d,{'Cumul demandé':20000,'Crédit restant':0})
    }
    case 'journalPair':{
      const d={date:today,reference,debitAccount:'521100',creditAccount:'467100',debit:100000,credit:100000}
      await reject(agency,{...d,credit:0},/contrepartie/)
      return evidenceOf(agency,d,{'Écart débit − crédit':0})
    }
    case 'ledgerMapping':{
      const d={reference,accounts:'Banque,Mandants,Honoraires',targets:'521100,467100,706100'}
      await reject(agency,{...d,targets:'521100,467100'},/numérique/)
      return evidenceOf(agency,d,{Lignes:'3','Contrôle avant export':'Correspondances complètes'})
    }
    case 'feeReview':{
      const d={reference,date:today,base:300000,deposit:100000,rate:8,received:n===425?0:24000,tax:10,start,end,source:'Barème fictif pour test'}
      if(n===427){
        const file=await post('caseFiles',{caseType:e.caseType,linkedId:owner,stage:'review',evidence,details:{...d,tax:undefined}})
        assert.equal(file.metrics['Fiscalité sur honoraires'],'En revue')
      }
      return evidenceOf(owner,d,{'Honoraires acquis':24000,'Dépôt exclu':100000,'À encaisser':24000-d.received,'Fiscalité sur honoraires':2400})
    }
    case 'principalFunds':{
      const receipts=[]
      for(const p of state.payments){
        if(p.snapshot.owner.id!==owner||!['Espèces','Virement'].includes(p.method)||receipts.some(x=>x.snapshot.property.id===p.snapshot.property.id))continue
        receipts.push(p)
        await checkPayment(p)
        if(receipts.length===(n===433?2:1))break
      }
      assert.equal(receipts.length,n===433?2:1)
      const d={start,date:today,opening:10000,authorized:'Non',requested:30000,verified:'Oui',reserve:n===429?20000:0,held:n===430?30000:0,release:n===430?12000:0}
      if(n===428)await post('expenses',{date:today,category:'Autre',amount:36000,imputer:'Propriétaire',propertyId:property.id,method:'Virement',reference,vendor:'Peinture',agent:'Direction'})
      const amount=receipts.reduce((s,p)=>s+p.amount,0)
      const fees=receipts.reduce((s,p)=>s+Math.round(p.amount*p.snapshot.mandate.commission/100),0)
      const available=10000+amount-fees-d.reserve+d.release-(n===428?36000:0)
      const expected={'Disponible':available,'Après projet de reversement':available-30000,'Réserve au crédit du mandant':d.held+d.reserve-d.release}
      for(const p of receipts)expected['Bien nº '+p.snapshot.property.id+' · '+p.snapshot.property.name]=p.amount
      return evidenceOf(owner,d,expected)
    }
    case 'jointShares':
      return building({reference,amount:240001,shares:'60,40'},{'Titulaire 1':144001,'Titulaire 2':96000,'Total réparti':240001})
    case 'bankBatchLine':{
      const d={batch:'LOT-10',statement:'Relevé 1',reference,verified:'Oui',amount:96000,result:n===436?'Rejeté':n===437?'Exécuté':'Préparé'}
      if(n===434)await reject(owner,{...d,verified:'Non'},/écartée/)
      if(n===436)await approve(e.caseType,owner,{...d,reference:reference+'-1',statement:'Relevé annexe',result:'Exécuté'})
      if(n>=436)await approve(e.caseType,owner,{...d,result:'Préparé'})
      return evidenceOf(owner,d,{'Montant lettré':n===437?96000:0,Ligne:n===436?'En attente':n===437?'Lettrée':'À viser'},async(_,after)=>{
        if(n===437)await reject(owner,{...d,statement:'Relevé 2'},/déjà traité/)
        if(n===436)assert.equal(after.caseFiles.find(c=>c.details.reference===reference+'-1').metrics.Ligne,'Lettrée')
      })
    }
    case 'monthLock':
      return evidenceOf(agency,{reference,date:month(-1)},{'Mois à clôturer':month(-1).slice(0,7)},async()=>{
        const details={date:month(-1),reference,debitAccount:'521100',creditAccount:'467100',debit:5000,credit:5000}
        const err=await post('caseFiles',{caseType:'journalPair',linkedId:agency,stage:'review',evidence,details},'POST',422)
        assert.match(err.error,/clôturé/)
      })
    case 'programMargin':{
      const program=state.developments[0]
      const sales=state.lots.filter(l=>l.developmentId===program.id&&l.status==='Vendu').reduce((s,l)=>s+l.price,0)
      assert.ok(sales>0)
      return evidenceOf(program.id,{reference,cost:8000000,remaining:14000000},{Ventes:sales,'Marge brute':sales-8000000,'Stock restant au coût':14000000})
    }
    default:throw Error('Formulaire financier absent pour '+e.id)
  }
}
