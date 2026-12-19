import assert from 'node:assert/strict'
import {guard,blockedByLand,automate} from '../automation-land.mjs'

export async function verify(file,after,before,{post,today}={}){
  const n=Number(file.originEx.slice(2)),d=file.details,{entries:rows}=file.application.automation
  const first=rows[0],last=rows.at(-1)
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
