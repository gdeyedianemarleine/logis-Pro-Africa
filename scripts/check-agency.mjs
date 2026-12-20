import {automate} from '../automation-agency.mjs'
import assert from 'node:assert/strict'
export async function verify(file,after,before,{post,manager,approve,today}){
 const n=Number(file.originEx.slice(2)),r=file.application.automation.entries,[a,b]=r,d=file.details
 const eq=assert.equal
 const leaseRefusal=async(tenantId,re)=>{
   const lease={tenantId,propertyId:after.properties[0].id,start:'2098-01-01',end:'2098-12-31',rent:80000,deposit:0,advance:0,dueDay:4}
   const denied=await post('leases',lease,'POST',409)
   assert.match(denied.error,re)
   assert.deepEqual((await post('state?photos=0')).leases,after.leases)
 }
 const sum=items=>items.reduce((s,x)=>s+x.value,0)
 const by=label=>r.find(e=>e.label===label)
 assert.deepEqual(after.payments,before.payments)
 switch(n){
  case 1:eq(a.value,'Transaction');await leaseRefusal(after.leases[0].tenantId,/transactionnelle/);break
  case 2:eq(a.value,d.license);eq(a.établissement,'Filiale');break
  case 3:assert.ok(a.value<d.expires);eq(a.source,d.source);break
  case 4:{
    const res=await post('caseFiles',{caseType:'dutyRotation',stage:'draft',linkedId:file.linkedId,assignee:d.member,details:{}},'POST',409)
    assert.match(res.error,/suspendu/);eq(a.value,0);break
  }
  case 5:eq(a.label,d.sector);eq(a.value,d.amount);break
  case 6:eq(new Set(r.map(e=>e.label)).size,2);break
  case 7:eq(r.at(-1).lecture,'Refus');eq(a.lecture,'Compatible');break
  case 8:eq(sum(r),60000);eq(b.value,10000);break
  case 9:assert.notEqual(a.acteur,b.acteur);break
  case 12:assert.ok(!r.some(e=>e.value===d.absent));eq(a.value,'COM-C');break
  case 15:eq(b.lecture,'Compatible');eq(b.modification,'Refus');break
  case 16:eq(new Set(r.map(x=>x.value)).size,2);break
  case 17:assert.ok(r.every(e=>e.label>d.closure));break
  case 18:eq(a.label,d.sector);eq(a.value,0);break
  case 20:eq(b.lecture,'Refus');break
  case 23:eq(a.value,'••••0023');eq(a.zone,'CI');break
  case 24:eq(b.label,'#'+after.contacts[1].id);break
  case 25:eq(a.zone,'International');break
  case 28:eq(a.value,after.contacts.find(c=>c.id===d.representative).name);break
  case 29:assert.notEqual(a.interlocuteur,b.interlocuteur);break
  case 30:
    eq(by('Validité').value,'À renouveler')
    await post('contacts/'+file.linkedId,{role:'Locataire'},'PATCH')
    await leaseRefusal(file.linkedId,/Renouvelez le justificatif/)
    break
  case 34:{
    eq(a.value,b.value);assert.ok(a.reçus>0)
    await post('contacts/'+file.linkedId,{birthDate:'1980-01-01'},'PATCH')
    const denied=await post('contacts/'+d.secondary,{birthDate:'1981-01-01'},'PATCH',409)
    assert.match(denied.error,/Dissociez/)
    break
  }
  case 35:assert.notEqual(a.value,b.value);break
  case 36:eq(a.canal,d.channel);eq(a.label,d.purpose);break
  case 37:eq(a.value,'Exclure');eq(b.value,'Inclure');break
  case 39:eq(by('Numéro').visite,'Possible');break
  case 40:assert.notEqual(a.value,b.value);eq(b.label,'approved');break
  case 41:eq(a.titulaire,'Identique');eq(a.examen,d.exam);break
  case 42:eq(a.depuis,d.from);eq(a.fin,d.until);break
  case 43:{
    eq(a.part,60);eq(b.part,40)
    const [former,current]=d.owners.split(';').map(s=>Number(s.split(':')[0]))
    const property={ownerId:current,ownerHistory:[{from:former,to:current,effective:'2026-03-15'}]}
    const payment=(month,date,owner,amount)=>({leaseId:1,month,date,amount,snapshot:{owner:{id:owner}}})
    const payments=[
      payment('2026-02','2026-03-29',former,2000),
      payment('2026-03','2026-03-14',former,1000),
      payment('2026-03','2026-03-15',current,5000),
      payment('2026-03','2026-03-21',former,400),
      {...payment('2026-03','2026-03-19',current,600),rejectedAt:'2026-03-22'}
    ]
    const ctx={get:k=>k==='properties'?property:{name:'Titulaire'},list:k=>k==='leases'?[{id:1,propertyId:file.linkedId}]:[],state:{payments},check:assert.ok}
    const period=(from,until)=>automate({...file,details:{...d,from,until}},ctx).entries
    const prior=period('2026-02-01','2026-03-14')
    eq(prior.at(-1).base,3000);eq(sum(prior),3000)
    const next=period('2026-03-15','2026-03-31')
    eq(next[0].value,3000);eq(next[1].value,2000);eq(next.at(-1).value,400)
    break
  }
  case 44:{
    eq(r.at(-1).value,0);eq(sum(r),r.at(-1).base)
    const duplicate=await post('caseFiles',{caseType:file.caseType,linkedId:file.linkedId,details:d,evidence:'Chevauchement',stage:'review'})
    const res=await manager('caseFiles/'+duplicate.id,{stage:'approved',expectedRevision:1},'PATCH',409)
    assert.match(res.error,/répartition appliquée/);break
  }
  case 45:eq(a.instruction,d.instruction);break
  case 46:assert.notEqual(a.preuve,b.preuve);break
  case 47:eq(a.signatures,'3/3');eq(r.length,4);break
  case 48:eq(b.acte,'Louer');break
  case 49:eq(r.at(-1).revue,d.review);break
  case 50:eq(r.filter(e=>e.value==='Héritier déclaré').length,2);break
  case 51:eq(b.source,d.proof);eq(b.acte,d.authority);break
  case 52:eq(r.at(-1).rang,3);break
  case 53:eq(a.value,100);eq(b.value+b.cessionnaire,a.value);break
  case 54:eq(a.value,15);eq(a.net+b.net,d.rent);break
  case 55:eq(a.value,'Remettre');eq(b.value,'Retenir');break
  case 56:assert.notEqual(a.value,b.value);eq(b.preuve,d.proof);break
  case 58:eq(a.frais,5000);eq(b.frais,0);break
  case 59:eq(a.value,1);eq(b.part,60);break
  case 60:eq(r.length,2);assert.ok(r.every(x=>x.value==='Restitué'));break
  case 61:eq(by('Visiter').value,'Prévu');eq(by('Encaisser').value,'Non couvert');break
  case 62:eq(a.value,1);eq(b.lot,d.target);break
  case 63:assert.ok(r.at(-1).value>d.until);break
  case 64:eq(by('Marge sur plancher').value,-240000);break
  case 65:eq(by('Exigible').payeur,'Acheteur');break
  case 66:eq(by('Exigible').payeur,'Vendeur');break
  case 67:eq(a.base+b.base,d.offer);break
  case 68:eq(a.value,300000);eq(b.value,140000);break
  case 69:eq(by('Complément').value,60000);break
  case 70:eq(by('Exigible').value,0);break
  case 71:eq(a.value,'Nouveau');eq(a.label,d.reference);break
  case 72:{
    eq(sum(r),100);eq(a.value,d.first);eq(b.value,d.other)
    assert.ok(r.every(entry=>entry.unité==='%'))
    const other=automate({...file,details:{...d,first:30.5,other:25.75}},
      {list:()=>[],get:()=>({})}).entries
    eq(other[2].value,43.75)
    break
  }
  case 73:eq(r.find(e=>e.visa===d.visa).disponible,-10000);break
  case 74:eq(r.at(-1).suite,'Sans renouvellement');break
  case 75:eq((Date.parse(b.value)-Date.parse(a.value))/86400000,7);break
  case 76:eq(a.état,'Immédiat');break
  case 77:{
    eq(a.value,d.effective)
    const res=await post('mandates/'+file.linkedId,{end:'2099-12-31'},'PATCH',409)
    assert.match(res.error,/révoqué/)
    // Deuxième mandat global. Tester l’effet durable après clôture puis archivage
    // sans modifier le suivi principal que le harnais clôture lui-même.
    const ownerId=after.properties[0].ownerId
    const mandate=await post('mandates',{ownerId,start:'2020-01-01',end:'2098-12-31',commission:5,landRight:'Réservation et vente'})
    const project=await post('developments',{ownerId,name:'Exemple révocation',city:'Dabou',area:1000,planVersion:'1',regime:'Urbain',sourceRef:'TF-077',visa:'V-077'})
    const lot=await post('lots',{developmentId:project.id,status:'Disponible',usageType:'Commercialisable',number:'A-77',price:1000000,area:300})
    const assignment={status:'Réservé',clientId:after.contacts[0].id}
    await post('lots/'+lot.id,assignment,'PATCH')
    await post('lots/'+lot.id,{status:'Disponible',clientId:null},'PATCH')
    const rev=await approve('mandateRevocation',mandate.id,{received:today,effective:today,reference:'REV-GLOBALE'},{originEx:'EX077'})
    const path='case-applications/'+rev.id
    const {preview}=await post(path,{action:'preview',expectedRevision:2})
    await post(path,{action:'apply',token:preview.token,confirmation:String(rev.id),expectedRevision:2})
    await post(path,{action:'close',confirmation:String(rev.id),expectedRevision:3,note:'Suivi terminé'})
    const denied=await post('lots/'+lot.id,assignment,'PATCH',409)
    assert.match(denied.error,/révoqué/)
    await post('caseFiles/'+rev.id,{stage:'archived',expectedRevision:4,closure:'Archive de la notification'},'PATCH')
    const sale=await post('lots/'+lot.id,{...assignment,status:'Vendu',reference:'VENTE-077'},'PATCH',409)
    assert.match(sale.error,/révoqué/)
    const extension=await post('mandates/'+mandate.id,{end:'2099-12-31'},'PATCH',409)
    assert.match(extension.error,/révoqué/)
    eq((await post('lots/'+lot.id)).status,'Disponible')
    break
  }
  case 78:eq(a.value,9);eq(b.value,8);break
  case 79:eq(a.action,'Réclamer');break
  case 80:eq(b.value,75000);eq(b.action,'Rapprocher');break
  default:assert.fail(file.originEx)
 }
 const id=file.linkedId
 const submit=async(details,caseType=file.caseType,expected=201,extra={})=>{
   const response=await post('caseFiles',{linkedId:id,stage:'review',details,caseType,evidence:'Justificatif complémentaire',...extra},'POST',expected)
   if(expected===201){
     const stored=await post('caseFiles/'+response.id)
     assert.deepEqual(stored.metrics,response.metrics)
     return stored.metrics
   }
   return response.error
 }
 const reject=async(details,pattern,type)=>assert.match(await submit(details,type,409),pattern)
 const step=(date,count)=>new Date(Date.parse(date)+count*86400000).toISOString().slice(0,10)
 const extend=async(end,re)=>assert.match((await post('mandates/'+id,{end},'PATCH',409)).error,re)
 switch(n){
  case 2:case 3:case 16:{
    const m=await submit({sector:'Sud',entity:d.entity,date:today,amount:45000,proof:'Relevé du Sud'},'branchActivity')
    if(n===2)eq(m['Agrément de rattachement'],d.license)
    if(n===3)assert.ok(m['Contrôle professionnel'].includes(d.controller))
    if(n===16)assert.ok(m['Référence du relevé'].startsWith(d.prefix+'-'))
    break
  }
  case 5:{
    assert.match(await submit({...d,date:today},undefined,422),/fermé/)
    const journal=await submit({...d,sector:'Rivage',proof:'JOURNAL-RIVAGE',amount:75000})
    eq(journal['Cumul mensuel après ce relevé (FCFA)'],'200000')
    break
  }
  case 6:case 18:{
    const turn={sector:d.sector,team:d.team,from:today,weekdays:'1,2,3,4,5,6,7',roster:d.member}
    if(n===6)eq((await submit(turn,'dutyRotation'))['Agents affectés au secteur'],d.member)
    else assert.match(await submit(turn,'dutyRotation',409,{reviewSector:'Yamoussoukro'}),/secteur de visa/)
    break
  }
  case 7:case 15:case 20:{
    const m=await submit({...d,action:'Modifier',asOf:n===7?step(d.end,2):today})
    eq(m['Limite de la délégation simulée'],n===7?'Hors période':n===15?'Lecture interagences':'Suspendu')
    break
  }
  case 8:await reject({...d,limit:10,visa:null,reviewer:null},/plafond visé/);break
  case 9:await reject({...d,base:d.base+100},/visa de remise/);break
  case 12:eq((await submit({...d,last:'COM-C'}))['Relève suggérée'],'COM-C');break
  case 17:await reject({...d,closure:null},/Créneau fermé/);break
  case 23:case 25:{
    const changed=await post('contacts/'+id,{phone:n===23?'07 00 00 00 23':'00 33 6 00 00 00 25'},'PATCH')
    eq(changed.phone,n===23?'+2250700000023':'+33600000025')
    break
  }
  case 24:eq((await submit({...d,identity:'À contrôler'}))['Autres fiches du mobile initial'],'1');break
  case 28:await reject({...d,representative:d.localContact,branch:'Autre établissement'},/autre représentant/);break
  case 29:eq((await submit({recipient:d.localContact,purpose:'Relevés',channel:'Téléphone'},'clientMainContact'))['Établissement du destinataire'],d.branch);break
  case 35:await reject(after.caseFiles.find(c=>c.id===d.unionId).details,/nouvelle preuve/,'identityUnion');break
  case 36:assert.ok((await submit({channel:d.channel,commercial:'Non',notices:'Oui',effective:today,source:'Nouvel accord'},'clientCommunication'))['Destinataires à prévenir'].includes(d.purpose));break
  case 37:await reject({channel:d.channel,purpose:'Prospection',recipient:id},/Usage refusé/,'clientMainContact');break
  case 39:assert.match((await submit({...d,identity:'À contrôler'}))['Rubriques à compléter avant contrat'],/Numéro/);break
  case 40:await reject({...d,reason:'Demande répétée'},/déjà instruite/);break
  case 41:eq((await submit({right:'Pleine propriété',from:today,expected:1,signed:1,owners:d.person+':100:ACTE'},'ownerShares'))['Déclarant sur la répartition'],'Présent');break
  case 42:case 43:case 45:case 46:case 47:{
    const [seller,recipient]=d.owners.split(';').map(x=>Number(x.split(':')[0]))
    const transfer={seller,recipient,before:60,transferred:20,effective:d.from,statement:today}
    if(n===42){
      eq((await submit(transfer,'ownerTransfer'))['Signatures vérifiées'],'2')
      eq((await submit({...transfer,effective:step(d.until,1)},'ownerTransfer'))['Signatures vérifiées'],undefined)
    }
    if(n===43)await reject({...transfer,before:70},/Part du cédant/,'ownerTransfer')
    if(n===45)eq((await submit(transfer,'ownerTransfer'))['Instruction du titulaire'],d.instruction)
    if(n===46)await reject({...transfer,seller:recipient,recipient:seller},/Part du cédant/,'ownerTransfer')
    if(n===47)eq((await submit(transfer,'ownerTransfer'))['Signatures vérifiées'],'3')
    break
  }
  case 48:case 51:{
    const act=n===48?'Vendre':'Encaisser'
    await reject({...d,requested:act,authority:act},/Acte non couvert/);break
  }
  case 49:await reject({...d,death:'Non',heirs:null,review:null},/succession signalée/);break
  case 50:assert.match((await submit({...d,proof:'Acte complémentaire'}))['Héritiers de la revue précédente'],/, /);break
  case 52:await reject({...d,chain:d.chain.split('>').slice(0,2).join('>')},/chaîne/);break
  case 53:await reject({...d,effective:step(d.effective,1)},/solde du cédant/);break
  case 54:await reject({...d,rent:d.rent+1},/prorata convenu/);break
  case 55:await reject({...d,delivery:d.exit,exit:null},/pouvoir cité/);break
  case 56:await reject({...d,ending:'0029'},/autre terminaison/);break
  case 58:eq((await submit({...d,cost:3000}))['Écart de frais du cédant (FCFA)'],'-2000');break
  case 59:eq((await submit({recipient:id,from:today,end:step(today,5),delivery:today},'ownerStatement'))['Biens à joindre au relevé'],'1');break
  case 60:await reject({...d,listed:'B-02',returned:'B-02'},/bordereau signé/);break
  case 61:eq((await submit({...d,requested:'Encaisser',allowed:'Encaisser'}))['Pouvoir déjà contrôlé'],'Nouvel acte à justifier');break
  case 62:{
    const lot=after.lots.find(l=>l.id!==d.target)
    await reject({...d,target:lot.id,lots:String(lot.id)},/hors de la liste/);break
  }
  case 63:{
    assert.match(await submit(d,undefined,422),/exclusivité/)
    const rights=await submit({allowed:'Vendre',requested:'Vendre',operation:d.until,renewal:'Non',notice:30},'mandatePower')
    eq(rights['Biens sous exclusivité'],'#'+d.property)
    break
  }
  case 64:await reject({...d,consent:null,floor:0},/plancher vendeur/);break
  case 65:eq((await submit({...d,charges:d.charges+5000}))['Variation total acheteur (FCFA)'],'5000');break
  case 66:eq((await submit({...d,payer:'Acheteur'}))['Variation net vendeur (FCFA)'],'440000');break
  case 67:eq((await submit({...d,include:'Oui'}))['Variation assiette (FCFA)'],'200000');break
  case 68:eq((await submit({...d,upper:4.5}))['Variation honoraires (FCFA)'],'40000');break
  case 69:eq((await submit({...d,minimum:0}))['Variation honoraires (FCFA)'],'-60000');break
  case 70:eq((await submit({...d,reached:'Signature'}))['Variation exigible (FCFA)'],'440000');break
  case 71:await reject({...d,reference:'Nouvelle référence'},/déjà lié/);break
  case 72:eq((await submit({...d,first:50,other:50}))['Variation de la part agence (points)'],'-10');break
  case 73:await reject({...d,used:110000,extra:1,cap:200000,visa:null},/Budget initial/);break
  case 74:await extend('2099-12-31',/Sans reconduction/);break
  case 75:{
    const start=after.mandates.find(m=>m.id===id).start
    eq((await submit({received:start,effective:step(start,30),reference:'Fin de gestion'},'mandateRevocation'))['Écart au préavis (jours)'],'-30');break
  }
  case 76:await extend('2099-12-31',/Mandat expiré/);break
  case 77:{
    const settlement=await submit({first:60,other:40,used:0,extra:0,keys:1,reason:'Prêt en cours',cap:0,transit:35000},'mandateLimits')
    const next=settlement['Apurement sur révocation']
    assert.ok(next.includes(d.reference)&&next.includes(d.effective)&&next.includes('35000 FCFA')&&next.includes('Clés à restituer'))
    break
  }
  case 78:eq((await submit({...d,prior:d.next,next:'AV-C',previous:8,updated:7,effective:step(d.effective,2)}))['Évolution cumulée (points)'],'-3');break
  case 79:case 80:await extend(step(after.mandates.find(m=>m.id===id).end,-1),n===79?/clés/:/fonds en transit/);break
 }
}
