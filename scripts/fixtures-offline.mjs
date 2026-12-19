// EX441–500 · données synthétiques réservées à la base isolée de verify-ex.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {crc32,deflateSync} from 'node:zlib'

const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
const amount=text=>Number(text.replace(/[^\d-]/g,''))
function image(color){
  const chunk=(name,data)=>{
    const buf=Buffer.alloc(data.length+12)
    buf.writeUInt32BE(data.length)
    buf.write(name,4)
    data.copy(buf,8)
    buf.writeUInt32BE(crc32(buf.subarray(4,-4)),buf.length-4)
    return buf
  }
  const head=Buffer.alloc(13)
  head.writeUInt32BE(1,0)
  head.writeUInt32BE(1,4)
  head[8]=8
  head[9]=2
  const bytes=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),
    chunk('IDAT',deflateSync(Buffer.from([0,color,135,70]))),chunk('IEND',Buffer.alloc(0))])
  return {image:'data:image/png;base64,'+bytes.toString('base64'),hash:createHash('sha256').update(bytes).digest('hex')}
}
const front=image(50),back=image(220)

export async function prepare({state,post,manager,approve,today},e){
  const n=Number(e.id.slice(2)),reference='TEST-'+e.id
  const current=state.agency[0].id,owner=state.contacts.find(c=>c.role==='Propriétaire')
  const lot=state.lots.find(l=>l.status==='Disponible'&&!l.freeze)
  const project=lot.developmentId,lease=state.leases[0].id
  const date=days=>shift(today,days)
  const make=(linkedId,details,verify)=>({linkedId,details,evidence:'Justificatif de recette '+reference,verify})
  const agency=(d,v)=>make(current,d,v)
  const person=(d,v)=>make(owner.id,d,v)
  const legal=(d,v)=>make(lease,d,v)
  const original={reference:'ACT-'+reference,locker:'CASIER-'+reference,received:date(-7),kind:'Acte signé',condition:'Bon état'}
  const property=(extra={})=>post('properties',{ownerId:owner.id,name:'Studio '+e.id,address:'Rue de la Paix',city:'Bouaké',type:'Studio',rooms:1,rent:100000,...extra})
  const scan=async()=>{
    await post('scanner/config',{enabled:true,keepOriginalImage:true},'PUT')
    return (await post('scanner/extract',{category:'document',imageDataUrl:front.image,backImageDataUrl:back.image,label:reference})).scanId
  }
  const refuse=async(linkedId,details,pattern)=>{
    const row=await post('caseFiles',{caseType:e.caseType,linkedId,stage:'review',details,evidence:'Contrôle négatif '+reference})
    const result=await manager('caseFiles/'+row.id,{stage:'approved',expectedRevision:row.revision},'PATCH',422)
    assert.match(result.error,pattern)
    await post('caseFiles/'+row.id,{stage:'archived',expectedRevision:row.revision},'PATCH')
  }
  switch(e.caseType){
    case 'saleConflict':return make(lot.id,{date:today,first:'CESSION-A',second:'CESSION-B',segment:'B1 / B2'},
      r=>assert.match(r.metrics['Dossiers concurrents'],/CESSION-A.*CESSION-B/))
    case 'landDispute':{
      const ids=state.lots.filter(l=>l.developmentId===project&&l.status==='Disponible').slice(0,2).map(l=>l.id)
      for(const id of ids)await post('lots/'+id,{freeze:'Opposition'},'PATCH')
      return make(project,{plan:'PLAN-2026-A',ids:ids.join(';'),from:'B1',to:'B2',occupation:n===444?'Non résolue':'Sans objet',
        ...(n===444?{visit:date(7)}:{})},(r,s)=>{
        assert.ok(ids.every(id=>s.lots.find(l=>l.id===id).freeze==='Opposition'))
        assert.match(r.metrics['Limite contestée'],/B1 → B2/)
        if(n===444)assert.ok(r.metrics['Suivi occupation'].includes(date(7)))
      })
    }
    case 'friendlyReminder':
    case 'disputedRent':
    case 'paymentPromise':{
      const p=await property()
      const tenant=await post('contacts',{role:'Locataire',name:'Locataire '+e.id,phone:'0700890025'})
      // Le premier terme prend effet au début du bail si l'échéance du mois le précède.
      const term=date(-31)
      const l=await post('leases',{propertyId:p.id,tenantId:tenant.id,start:term,end:date(320),rent:100000,advance:0,deposit:0,dueDay:1})
      if(n===447||n===449){
        const value=n===447?100000:20000
        const payment=await post('payments',{leaseId:l.id,month:term.slice(0,7),date:date(-3),amount:value,method:'Espèces',agent:'Guichet test',reference})
        await post('reconciliations',{paymentId:payment.id,date:date(-2),reference,amount:value})
      }
      if(e.caseType==='friendlyReminder')return make(l.id,{term,scheduled:date(1),disputed:n===445?25000:0},
        r=>n===445?assert.equal(amount(r.metrics['Montant à relancer']),75000):assert.match(r.metrics.Relance,/Annulée/))
      if(e.caseType==='paymentPromise')return make(l.id,{term,made:date(-6),deadline:n===449?date(-1):date(7),amount:65000,date:today},r=>{
        assert.equal(amount(r.metrics['Reliquat de la promesse']),n===449?45000:65000)
        assert.equal(amount(r.metrics['Reste dû']),n===449?80000:100000)
        if(n===449)assert.match(r.metrics.Suivi,/revoir/)
      })
      return make(l.id,{term,date:today,disputed:10000,legal:15000,other:3000},r=>{
        assert.equal(r.metrics.Ancienneté,'31 à 60 jours')
        assert.equal(amount(r.metrics['Principal non contesté']),90000)
        assert.equal(amount(r.metrics['Frais de procédure hors principal']),18000)
      })
    }
    case 'letterDelivery':{
      const details={reference,date:today,visa:'Oui',authorized:'Oui',result:n===451?'Échec':'À préparer'}
      if(n===450)await refuse(lease,{...details,authorized:'Non'},/autorisation/)
      return legal(details,r=>assert.equal(r.metrics.Réception,'Non établie'))
    }
    case 'legalCounsel':return legal({reference,counsel:'Conseil de recette',mandate:'MANDAT-'+reference,
      ...(n===454?{scope:'Recouvrement du principal uniquement',authority:'HABILITATION-1'}:{})},r=>assert.equal(r.metrics['Accès externe'],'Aucun accès créé'))
    case 'hearingReview':return legal({reference,hearing:date(-10),postponed:date(5),appeal:n===455?'Oui':'Non',close:'Non'},
      r=>assert.equal(r.metrics['Audience initiale'],date(-10)))
    case 'settlementClause':return legal({reference,clause:'Versement du premier acompte',deadline:date(-5)},r=>assert.equal(r.metrics.État,'En retard'))
    case 'evidenceHold':{
      const targetScan=await scan()
      const details={proof:'PIECE-'+targetScan,reference,targetScan,action:'Opposition'}
      if(n===459){
        await approve('evidenceHold',lease,details)
        await approve('evidenceHold',lease,{...details,reference:'Autre opposition'})
        details.action='Mainlevée'
      }
      return legal(details,async r=>{
        assert.equal(r.metrics['Oppositions restantes'],'1')
        await post('scanner/scans/'+targetScan,undefined,'DELETE',409)
      })
    }
    case 'litigationReopen':{
      const row=await approve('legalCounsel',lease,{reference:'LITIGE-INITIAL',mandate:'MANDAT-A',counsel:'Conseil de recette'})
      await post('caseFiles/'+row.id,{stage:'archived',expectedRevision:row.revision,closure:'Dossier clos par décision A'},'PATCH')
      return legal({original:row.id,reason:'Nouvelle contestation documentée',reference},(r,s)=>{
        const first=s.caseFiles.find(f=>f.id===row.id)
        assert.equal(first.stage,'archived')
        assert.equal(first.history.length,3)
      })
    }
    case 'documentReview':{
      const data={operation:n===461?'Vente':'Bail',received:n===461?'Titre, Acte de vente':'Bail, État des lieux',control:'Accepté',ocr:n===464?'Incertaine':'Sans OCR'}
      if(n===464){await refuse(owner.id,data,/Confirmez/);data.confirmedBy='Second contrôleur'}
      if(n===461)await refuse(owner.id,{...data,operation:'Bail'},/manquantes/)
      return person(data,r=>assert.equal(r.metrics.Classement,'Vérifié'))
    }
    case 'documentPacket':{
      const id=await scan()
      const first={reference,version:1,signed:date(-2),pages:id+'R',hashes:front.hash,order:'Validé',inspection:'Contrôlé',source:n===473?'Réception en ligne':'Interne'}
      const next={...first,pages:id+'V '+id+'R',hashes:back.hash+' '+front.hash}
      if(n===467){await approve('documentPacket',owner.id,first);next.version=2;next.signed=today}
      if(n===473)await refuse(owner.id,{...next,inspection:'À contrôler'},/quarantaine/)
      return person(next,async r=>{
        assert.equal(r.metrics.Ordre,id+'V → '+id+'R')
        assert.equal(r.metrics['Version attendue'],next.version)
        if(n===463){
          const other=state.contacts.find(c=>c.id!==owner.id)
          const failed=await post('caseFiles',{caseType:e.caseType,linkedId:other.id,stage:'review',details:{...next,reference:'AUTRE'},evidence:'Copie'},'POST',422)
          assert.match(failed.error,/Copie identique/)
          assert.ok(!failed.error.includes(owner.name))
        }
      })
    }
    case 'originalVault':return person(original,async r=>{
      assert.equal(r.details.locker,original.locker)
      const view=await manager('state?photos=0')
      assert.equal(view.caseFiles.find(c=>c.id===r.id).details.locker,undefined)
    })
    case 'originalLoan':
      await approve('originalVault',owner.id,original)
      return person({reference:original.reference,holder:'Emprunteur de test',out:today,due:date(5)},r=>assert.equal(r.metrics['Retour attendu'],date(5)))
    case 'privacyAccess':return person({request:date(-5),checked:date(-3),agent:'Chargé des accès',redacted:'Oui',released:today},r=>assert.equal(r.metrics.Transmission,'Remise déclarée'))
    case 'retentionReview':{
      const details={category:'Documents locatifs',purpose:'Gestion des dossiers clôturés',since:date(-400),duration:365,hold:'Non',action:'Conserver'}
      if(n===479){
        Object.assign(details,{action:'Proposer la purge',visa:'AVIS-TEST-479'})
        const failed=await post('caseFiles',{caseType:e.caseType,linkedId:current,stage:'review',details:{...details,hold:'Oui'},evidence:reference},'POST',422)
        assert.match(failed.error,/conservation/)
      }
      return agency(details)
    }
    case 'privacyIncident':return agency({incident:reference,event:date(-1),eventTime:'14:10',impact:'Indisponibilité',action:'Restauration des droits',date:date(-1),time:'14:35'},r=>assert.equal(r.metrics.Délai,'25 min'))
    case 'migrationInventory':return agency({expected:'lots.json,clients.json',found:'clients.json,lots.json',rows:42,imported:40,quarantine:0,duplicates:2},
      r=>assert.equal(r.metrics['Lignes non rapprochées'],'0'))
    case 'legacyOwner':{
      const data={registry:'BAILLEURS',legacy:'0007',matches:1,matchProof:'Référence vérifiée'}
      if(n===484)await refuse(owner.id,{...data,matches:2,matchProof:'À examiner'},/unique/)
      return person(data,r=>assert.equal(r.metrics['Référence source'],'0007'))
    }
    case 'migrationReplay':
      await approve('legacyOwner',owner.id,{registry:'BAILLEURS',legacy:'0007',matches:1,matchProof:'Référence vérifiée'})
      return agency({registry:'BAILLEURS',batch:'MIG-A',rows:'0007,0008,0009,0009',done:'0008'},r=>assert.equal(r.metrics['À reprendre une seule fois'],'0009'))
    case 'migrationBalance':{
      const data={ledger:'Encaissements de loyer',cutoff:today,before:100000,after:99999}
      await refuse(current,data,/inexpliqué/)
      return agency({...data,justified:-1,reason:'Correction justifiée par le journal J-12'},r=>assert.equal(r.metrics.Bascule,'Soldes rapprochés'))
    }
    case 'restoreCheck':{
      const attachments=[{category:'document',image:front.image},{category:'photo',image:back.image}]
      const p=await property({attachments})
      const snapshot=await post('backup/export')
      await post('backup/restore',{snapshot,mode:'replace'})
      assert.deepEqual((await post('properties/'+p.id)).attachments,attachments)
      return make(p.id,{snapshot:snapshot.checksum,documents:1,photos:1,opened:2})
    }
    case 'conflictReview':return agency({reference:'Adresse du bien 3',local:'Rue du stade',remote:'Porte 4',choice:'Fusion',merged:'Rue du stade, porte 4',reason:'Compléments vérifiés sur le terrain'},
      r=>assert.equal(r.metrics['Valeur proposée'],'Rue du stade, porte 4'))
    case 'syncAnomaly':
      await approve('syncAnomaly',current,{device:'Mobile A',operation:'LOT-1',since:date(-11),kind:'Connexion'})
      return agency({device:'Mobile B',operation:'LOT-2',since:date(-3),kind:'Doublon'},r=>assert.equal(r.metrics['Ancienneté maximale'],'11 j'))
    case 'marketableStock':{
      await post('lots/'+lot.id,{freeze:'Litige'},'PATCH')
      return make(project,{scope:'Tout le lotissement'},({metrics:m})=>{
        assert.ok(Number(m['Autres lots gelés'])>=1)
        const grouped=['Vendus','Réservés','Autres lots gelés','Autres exclusions','Commercialisables']
        assert.equal(grouped.reduce((s,k)=>s+Number(m[k]),0),Number(m.Lots))
      })
    }
    case 'salesVelocity':{
      const buyer=state.contacts.find(c=>c.role==='Prospect').id
      await post('mandates',{ownerId:owner.id,start:date(-30),end:date(365),commission:5,landRight:'Réservation et vente'})
      const program=await post('developments',{ownerId:owner.id,name:'Lotissement de recette',city:'Dabou',area:2500,regime:'Urbain',reference,planVersion:'V1',sourceRef:'P-494',visa:'V-494'})
      const parcel=await post('lots',{developmentId:program.id,number:'007',blockCode:'04',area:400,price:900000,usageType:'Commercialisable',status:'Disponible'})
      await approve('optionPolicy',program.id,{duration:7,limit:3,threshold:20})
      await approve('salesOption',parcel.id,{reference,buyer,kind:'Option',expires:date(7),received:0})
      await approve('salesCancellation',parcel.id,{option:reference,initiator:'Client',reason:'Financement non obtenu',date:today})
      return make(program.id,{start:date(-29),end:today},r=>{
        assert.equal(Number(r.metrics['Demandes d’annulation visées']),1)
        assert.equal(Number(r.metrics['Ventes confirmées avec acte']),0)
      })
    }
    case 'transferDuration':{
      const record={deposit:'Dépôt A',acd:'Acte présenté',reference:'ACD-007',issued:date(-20),holder:'Titulaire initial',area:lot.area,charge:'Aucune',publication:'Non engagée'}
      await approve('urbanDeed',lot.id,record)
      await approve('urbanDeed',lot.id,{...record,reference:'ACD-008',publication:'Accomplie',confirmed:date(-5),newHolder:'Nouveau titulaire',evidence:'Acte signé'})
      return make(project,{start:date(-30),end:today},r=>{
        assert.equal(r.metrics['Dossiers ouverts exclus'],'1')
        assert.equal(r.metrics['Délai moyen'],'15 j')
      })
    }
    case 'rentCollection':return agency({cutoff:'2000-01-01'},r=>assert.equal(r.metrics.Recouvrement,'Non applicable'))
    case 'rentForecast':
      await post('recoveries',{leaseId:lease,date:today,channel:'Appel',promisedDate:date(5),promisedAmount:30000,status:'Promesse'})
      return agency({start:today},r=>assert.ok(amount(r.metrics['Promesses distinctes, non additionnées'])>=30000))
    case 'branchComparison':{
      const sector='Gestion locative'
      for(const entity of ['EST','OUEST']){
        await approve('branchLicense',current,{entity,unit:'Antenne',activity:sector,license:'AGR-'+entity,prefix:entity,source:'Registre test',checked:date(-30),controller:'Direction'})
        await approve('branchActivity',current,{entity,date:date(-1),sector,amount:entity==='EST'?80000:70000,proof:'J-'+entity})
        await approve('branchActivity',current,{entity,date:date(-15),sector,amount:100000,proof:'H-'+entity})
      }
      return agency({a:'EST',b:'OUEST',sector,start:date(-7),end:today},r=>assert.equal(r.metrics['Journées communes'],'1'))
    }
    default:throw Error('Formulaire non pris en charge '+e.id)
  }
}
