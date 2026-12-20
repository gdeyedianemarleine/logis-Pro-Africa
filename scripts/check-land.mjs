import assert from 'node:assert/strict'
import {guard,blockedByLand,automate} from '../automation-land.mjs'

export async function verify(file,after,before,{post,today,approve}={}){
  const n=Number(file.originEx.slice(2)),d=file.details,{entries:rows}=file.application.automation
  const first=rows[0],last=rows.at(-1)
  if(post&&![168,229,241,253,256].includes(n))await operations(file,after,{post,today,approve})
  // Chaque triplet cible une ligne, une colonne et sa valeur attendue sur le jeu témoin.
  const expected={
    161:[0,'joursAvantRecherche',100],162:[1,'lots',1],163:[1,'présenté','Oui'],164:[0,'consulté',d.queryDate],
    165:[0,'droitAutomatique','Non'],166:[0,'intitulé',d.villageTitle],167:[0,'value','Concordant'],168:[0,'référence','007'],
    169:[0,'acte','ACD-EX169'],170:[0,'lot',file.linkedId],171:[2,'complément','Accepté'],172:[0,'value',d.issued],
    173:[0,'value',-1],174:[1,'délaiRéel',6],175:[0,'label','Mainlevée vérifiée'],176:[0,'value',d.proof],
    177:[1,'contact',Number(d.buyers)],178:[0,'reste','Obtenir la confirmation'],180:[3,'value','Originaux à examiner'],
    181:[1,'value',1],182:[0,'liste',d.membersDate],183:[0,'ancienneté',45],184:[0,'hectares',1],
    185:[0,'rangTitulaire','Absent'],186:[0,'partTerrain',14],187:[0,'jours',121],188:[0,'récoltePourcent',12],
    189:[1,'joursInstruction',11],190:[1,'value','Géomètre'],191:[2,'relance','Oui'],192:[1,'signature','Oui'],
    193:[1,'écartJours',1],194:[0,'notificationAuxTitulaires',2],195:[1,'value','Résolue'],196:[0,'membres',2],
    197:[0,'value',2],198:[0,'référence','À obtenir'],199:[0,'cession','Non exécutée'],200:[2,'droit','Usage agricole'],
    208:[3,'cumul',400],217:[0,'azimutDegrés',90],221:[1,'obligation','Ouverture des voies'],222:[1,'part',65],
    225:[2,'partBudget',84.21],229:[0,'part',20],230:[5,'part',55],231:[0,'value',25000000],
    233:[0,'value','Déposé'],234:[0,'avis',d.opinion],235:[1,'motif',d.reason],236:[2,'précédent','V1'],
    237:[0,'value',d.approval],238:[0,'début',d.start],239:[0,'litige','Non'],240:[2,'joursRestants',15],
    241:[3,'cumul',1600],247:[0,'marge',5],249:[1,'value','Compensation'],250:[1,'bénéficiaire',d.partner],
    253:[1,'part',37.5],254:[1,'part',60],256:[2,'supplément',500000],257:[2,'échéance',d.rateTo],259:[0,'surface',500],
    261:[1,'label','04/008'],262:[0,'unité','m²'],263:[0,'unité','m³'],264:[1,'cumulMesuré',80],
    265:[0,'suite','Reprise requise'],266:[0,'suite','Vérifier le branchement'],267:[0,'suite','Vérifier la mise en service'],
    268:[0,'durée',7],269:[1,'value',2],270:[1,'cumulJours',5],271:[1,'value','Non chiffré'],
    272:[0,'supplément',10],273:[0,'value',700000],274:[0,'value',50000],275:[1,'commun',600000],276:[2,'jours',8],
    277:[2,'preuve',d.proof],278:[0,'libération',d.visa],279:[0,'coûtAuM2',1116.67]
  }
  const [index,field,value]=expected[n]
  assert.equal(rows[index][field],value,file.originEx+' · '+field)
  if(n===183)assert.deepEqual(rows.map(x=>x.label).sort(),['Awa','Yao'])
  if(n===186)assert.equal(first.value+last.value,3400)
  if(n===230)assert.equal(rows[3].part+rows[5].part,60)
  if(n===241)assert.deepEqual(rows.map(x=>x.label),['04-2','04-4','04-6','04-7'])
  if(n===275||n===279)assert.equal(first.commun+last.commun,d.amount)
  if(n===268)assert.doesNotMatch(JSON.stringify(rows),/rond-point/)
  if(n===279)assert.equal(first.value+last.value,993000)
  const ctx={today,state:after,get:(k,id)=>after[k].find(r=>r.id===id),check:(ok,msg)=>assert.ok(ok,msg)}
  if(n===168||n===180){
    const lot=ctx.get('lots',file.linkedId)
    assert.equal(rows[1].value,'Concordant')
    const missing={...lot,blockCode:''}
    const record=automate(file,{...ctx,get:(kind,id)=>kind==='lots'?missing:ctx.get(kind,id)})
    assert.equal(record.entries[1].value,'À vérifier')
    assert.equal(record.entries[1].référence,'Non renseigné')
    assert.equal(blockedByLand(missing,ctx),true)
    assert.equal(blockedByLand(lot,ctx),false)
    guard('lots',lot,missing,ctx)
  }
  if(n===253)for(const row of rows)assert.equal(blockedByLand(ctx.get('lots',row.lot),ctx),true)
  if(n===256||n===257){
    const lot=ctx.get('lots',file.linkedId)
    assert.equal(blockedByLand(lot,ctx),false)
    assert.equal(blockedByLand({...lot,price:1},ctx),true)
  }
  if([168,253,256].includes(n)){
    const old=ctx.get('lots',n===253?last.lot:file.linkedId)
    const edit=n===168?{...old,number:'703'}:{...old,status:'Réservé',price:1}
    assert.throws(()=>guard('lots',edit,old,ctx),new RegExp(file.originEx))
    if(post&&n!==256){
      const result=await post('lots/'+old.id,{number:'709',expectedRevision:old.revision},'PATCH',409)
      assert.match(result.error,new RegExp(file.originEx))
    }
    if(post&&n===256){
      const project=ctx.get('developments',old.developmentId)
      await post('mandates',{ownerId:project.ownerId,landRight:'Réservation et vente',commission:5,start:today,end:d.rateTo})
      const client=await post('contacts',{name:'Client tarif',role:'Prospect',phone:'0700000256'})
      const result=await post('lots/'+old.id,{price:1,status:'Réservé',clientId:client.id,expectedRevision:old.revision},'PATCH',409)
      assert.match(result.error,/EX256/)
      const offer={reference:'Proposition 1',buyer:client.id,written:'Document EX256',date:today,until:d.rateTo,
        price:1,fees:0,delay:1,decision:'Acceptée',signature:'Signature contrôlée'}
      const input={linkedId:old.id,caseType:'salesOffer',details:offer,stage:'review',evidence:'EX256'}
      assert.match((await post('caseFiles',input,'POST',409)).error,/EX256/)
      await post('caseFiles',{...input,details:{...offer,decision:'Refusée'}})
      await post('caseFiles',{...input,details:{...offer,reference:'Proposition 2',price:old.price}})
    }
    const closed=structuredClone(file)
    closed.application.closed={note:'Terminé'}
    guard('lots',edit,old,{...ctx,state:{...after,caseFiles:[closed]}})
  }
  if(post&&[229,241].includes(n)){
    const lot={number:n===241?'3':'120',area:n===241?400:5600,price:6000000,usageType:'Commercialisable',status:'Disponible',developmentId:file.linkedId,blockCode:'04'}
    const response=await post('lots',lot,'POST',409)
    assert.match(response.error,new RegExp(file.originEx))
  }
}

// Rejouer les mutations via les routes métier après relecture de la base.
async function operations(file,after,{post,today,approve}){
  const {details:d,linkedId:id,originEx:ex,caseType}=file,n=+ex.slice(2)
  const day=offset=>new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10)
  const send=(details,type=caseType,target=id,expected=409)=>post('caseFiles',
    {caseType:type,linkedId:target,details,stage:'review',evidence:'Contrôle suivant '+ex},'POST',expected)
  const denied=async request=>assert.match((await request).error,new RegExp(ex))
  const conflicting=changes=>denied(send({...d,...changes}))
  const consume=async(changes,field,value)=>{
    const next=await send({...d,...changes},caseType,id,201)
    assert.equal(next.metrics[field],value,field)
  }
  const plot=(number,area=500,status=201)=>post('lots',{developmentId:id,number,area,price:6000000,blockCode:'04',phaseCode:'B',
    usageType:'Commercialisable',status:'Disponible'},'POST',status)
  const patchProject=fields=>denied(post('developments/'+id,fields,'PATCH',409))
  const patchLot=(lot,fields)=>denied(post('lots/'+lot,{...fields,expectedRevision:after.lots.find(l=>l.id===lot).revision},'PATCH',409))
  const ad=(lot=id)=>denied(send({channel:'Journal',published:7500000,connector:'Non'},'salesListing',lot))
  switch(n){
    case 161:return conflicting({created:day(-90)})
    case 162:return conflicting({perimeter:'Autre périmètre'})
    case 163:return conflicting({blocks:'04;06'})
    case 164:return consume({queryDate:day(-1)},'Écart de consultation avec le dossier '+file.id,'-1 j')
    case 165:return consume({queryDate:day(-1)},'Actualisation SIGFU','Historique seulement · consultation plus récente déjà enregistrée')
    case 166:return conflicting({deposit:'DEP-B',villageTitle:'Autre attestation'})
    case 167:return conflicting({beneficiary:'Autre titulaire',applicant:'Autre titulaire'})
    case 169:return conflicting({reference:'Autre acte pour le récépissé'})
    case 170:return conflicting({deposit:'DEP-B'})
    case 171:return conflicting({deposit:'DEP-B',supplement:'Non demandé'})
    case 172:return conflicting({holder:'Autre titulaire'})
    case 173:return conflicting({area:500})
    case 174:return conflicting({deposit:'DEP-B',received:day(-1)})
    case 175:return conflicting({charge:'Aucune',proof:undefined})
    case 176:return conflicting({proof:'Preuve remplacée'})
    case 177:return conflicting({buyers:d.sellers,sellers:d.buyers})
    case 178:return conflicting({publication:'Non engagée'})
    case 180:return patchLot(id,{blockCode:'07'})
    case 181:return conflicting({kind:'Individuel',members:'Awa',holders:'Awa'})
    case 182:return conflicting({group:'Autre collectif'})
    case 183:return conflicting({proof:'Nouvelle pièce pour la même revendication'})
    case 184:return conflicting({village:'Autre territoire'})
    case 185:return conflicting({operator:'Autre exploitant'})
    case 186:return conflicting({crop:'Café',operator:'Autre exploitant'})
    case 187:return conflicting({crop:'Igname',end:day(150)})
    case 188:return conflicting({crop:'Riz',share:45})
    case 189:return conflicting({version:2,visit:day(-25)})
    case 190:return conflicting({version:2,actors:'Aya : Géomètre; Koffi : Enquêteur'})
    case 191:return conflicting({version:2,neighbors:'Adama : absent; Moussa : représenté; Jean : absent'})
    case 192:return conflicting({version:2,signed:'Non',result:undefined})
    case 193:return conflicting({version:2,end:today})
    case 194:case 195:return conflicting({objection:'Aucune'})
    case 196:return patchProject({regime:'Urbain'})
    case 197:return conflicting({members:'Awa; Jean',holders:'Awa; Jean'})
    case 198:return conflicting({registration:'Non engagée'})
    case 199:return conflicting({operator:'Nouvel exploitant non visé'})
    case 200:return conflicting({recipient:d.recipient.toUpperCase()})
    case 208:return conflicting({points:d.points.replace('500100','500120')})
    case 217:return conflicting({source:'Relevé professionnel'})
    case 221:return conflicting({tasks:'Aucune obligation'})
    case 222:return patchProject({area:10100})
    case 225:return conflicting({surveyor:450000})
    case 230:return denied(plot('099',5501,409))
    case 231:return conflicting({inKind:0,advance:25500000})
    case 233:case 235:return patchProject({visa:'Visa sans accord'})
    case 234:case 236:case 237:case 238:case 239:{
      const lot=await plot('007')
      await post('developments/'+id,{planVersion:'V3'},'PATCH')
      return ad(lot.id)
    }
    case 240:return conflicting({pending:'',deadline:undefined,assigneeName:undefined})
    case 247:return patchLot(id,{area:505})
    case 249:case 250:return ad()
    case 254:{
      const parent=after.lots.find(l=>l.id===id)
      return denied(post('lots',{number:'007 bis',developmentId:parent.developmentId,blockCode:parent.blockCode,
        area:200,price:3000000,status:'Disponible',usageType:'Commercialisable'},'POST',409))
    }
    case 257:return adWithWrongPrice()
    case 259:
      await plot('11')
      return consume({first:12},'Écart depuis inventaire '+file.id+' · Disponible','1')
    case 261:return conflicting({reference:'Nouvelle mesure',lots:'04/007'})
    case 262:case 263:return consume({reference:'Nouvelle mesure'},'Reste à mesurer',n===262?'20 m²':'20 m³')
    case 264:return consume({reference:'Dernière mesure',measured:20,validated:20},'Attachements cumulés','3')
    case 265:case 276:return conflicting({drain:'Conforme',defect:undefined})
    case 266:return conflicting({water:'Branchement individuel'})
    case 267:return conflicting({power:'En service'})
    case 268:return consume({status:'Ouvert',route:'Par le pont',effective:day(2)},'Interruption depuis la fermeture '+file.id,'2 j')
    case 269:case 270:return consume({task:'Compactage',depends:d.task,other:1,weather:1},
      n===269?'Chaîne du chantier':'Retard de la chaîne',n===269?'Préparation → Terrassement → Compactage':'7 j')
    case 271:return consume({priceA:undefined,priceB:4200},'Écart consolidé (FCFA)','9000')
    case 272:return conflicting({reference:'Supplément',visa:'Visa divergent'})
    case 273:return consume({reference:'Deuxième situation',paid:500000,gross:1200000},'Règlements supplémentaires depuis le dossier '+file.id,'250000 FCFA')
    case 274:return conflicting({reference:'Situation suivante',rate:6})
    case 275:case 279:return patchLot(file.application.automation.entries[0].lot,{area:320})
    case 277:return conflicting({cleared:undefined,proof:undefined})
    case 278:{
      const contract='Second marché',reference='Situation suivante'
      await approve('sitePayment',id,{contract,reference,gross:100000,paid:20000,rate:5,clause:'Article 5'})
      return conflicting({contract,reference})
    }
    default:assert.fail('Opération non couverte '+ex)
  }
  async function adWithWrongPrice(){
    const lot=after.lots.find(l=>l.id===id)
    await post('lots/'+id,{price:lot.price-1,expectedRevision:lot.revision},'PATCH')
    await ad()
  }
}
