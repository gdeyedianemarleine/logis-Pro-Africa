import {test} from 'node:test'
import assert from 'node:assert/strict'
import './public/land-rules.js'
import './public/cases-core.js'
import './public/cases-sales.js'
import './public/prospect-tools.js'

const today='2028-02-27',tomorrow='2028-02-28'
const lots=[1,2,3].map(id=>({id,number:'Terrain-'+id,area:50,price:50000,developmentId:8,blockCode:'I'+(10-id),status:'Disponible',usageType:'Commercialisable'}))
const state={lots,contacts:[{id:7},{id:8}],developments:[{id:8,ownerId:12,regime:'Rural',planVersion:'V2',visa:'A',reviewedBy:'B'}],mandates:[{ownerId:12,start:'2028-01-01',end:'2028-03-01',landRight:'Réservation et vente'}]}
let seq=100
const file=(caseType,details,linkedId=1,stage='approved')=>({id:seq++,caseType,linkedId,details,stage})
const review=(type,d,caseFiles=[],record=lots[0],stage='approved')=>caseTools.review(caseTools.find(type),d,{today,stage,record,state:{...state,caseFiles},id:10})
function ok(...args){const r=review(...args);assert.deepEqual(r.errors,[]);return r.metrics}
function reject(pattern,...args){assert.match(review(...args).errors.join(' '),pattern)}
const n=money=>Number(money.replace(/[^0-9-]/g,''))
const policy=file('optionPolicy',{duration:1,threshold:25,limit:1},8)
const opt={reference:'OPT-A',buyer:7,kind:'Option',expires:tomorrow,received:0}
const held=file('salesOption',opt)
const offer={reference:'OFF',buyer:7,date:today,until:tomorrow,written:'W',price:45000,fees:2500,delay:14,decision:'Acceptée',signature:'S'}
const accepted=file('salesOffer',offer)
const lock=(files,date=today,buyer=8)=>logisOptionLock({...lots[0],clientId:buyer},files,date)
test('EX301 · un gel technique interdit tout engagement même avec un visa commercial',()=>{
  reject(/gelé/,'salesOption',{...opt,visa:'Direction'},[policy],{...lots[0],freeze:'Technique'})
})
test('EX302 · deux visas concurrents sur HTTP donnent un seul engagement accepté',async t=>{
  const {application}=await import('./server.mjs')
  const {createServer}=await import('node:http')
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>{
    res.statusCode=err.status||500
    res.end(JSON.stringify({error:err.message}))
  }))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>{server.close();app.close()})
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  async function account(login,password,code){
    const result=await fetch(url+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login,password,code})})
    assert.equal(result.status,200)
    const cookie=result.headers.get('set-cookie').split(';')[0]
    return async(path,data,method='POST',expected=201)=>{
      const r=await fetch(url+path,{method,headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(data)})
      const value=await r.json()
      if(expected)assert.equal(r.status,expected,path+' '+value.error)
      return {value,status:r.status}
    }
  }
  const admin=await account('admin','ImmoVia!2026','IMMO-DEMO-2026')
  const manager=await account('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  await admin('mandates',{ownerId:27,commission:5,landRight:'Réservation et vente',start:'2020-01-01',end:'2099-12-31'})
  const {value:project}=await admin('developments',{name:'Plateau',city:'Dabou',ownerId:27,area:800})
  await admin('developments/'+project.id,{planVersion:'P',regime:'Urbain',sourceRef:'TF-12',visa:'Direction'},'PATCH',200)
  const {value:lot}=await admin('lots',{developmentId:project.id,number:'1',usageType:'Commercialisable',area:200,status:'Disponible',price:10000})
  const submit=(caseType,linkedId,details)=>admin('caseFiles',{caseType,linkedId,details,stage:'review',evidence:'Contrôle'})
  const approve=({value:r})=>manager('caseFiles/'+r.id,{stage:'approved',expectedRevision:r.revision},'PATCH',null)
  assert.equal((await approve(await submit('optionPolicy',project.id,{duration:5,threshold:10,limit:1}))).status,200)
  const expires=new Date(Date.now()+86400000).toISOString().slice(0,10)
  const pending=await Promise.all([35,36].map(buyer=>submit('salesOption',lot.id,{...opt,reference:'O'+buyer,buyer,expires})))
  const attempts=await Promise.all(pending.map(approve))
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,422])
  assert.match(attempts.find(r=>r.status===422).value.error,/retenu/)
  const {value:snapshot}=await admin('state',undefined,'GET',200)
  const options=snapshot.caseFiles.filter(f=>f.caseType==='salesOption'&&f.linkedId===lot.id)
  assert.deepEqual(options.map(f=>f.stage).sort(),['approved','review'])
})
test('EX304 · nombre de jours restant borné par le programme',()=>{
  assert.equal(ok('salesOption',opt,[policy])['Jours restants'],1)
  reject(/délai/,'salesOption',{...opt,expires:'2028-02-29'},[policy])
})
test('EX305 · dépassement du plafond par engagements séparés',()=>{
  const next={...opt,reference:'Deuxième'}
  reject(/Plafond/,'salesOption',next,[policy,held],lots[1])
  ok('salesOption',{...next,visa:'Direction'},[policy,held],lots[1])
})
test('EX306 · priorité à rang égal donnée au premier horodatage',()=>{
  const first={...file('optionQueue',{rank:2,buyer:8}),history:[{stamp:'2028-02-01T00:00:00Z'}]}
  assert.equal(ok('optionQueue',{rank:2,buyer:7},[first])['Priorité par n° client'],'8 → 7')
  assert.equal(ok('optionQueue',{rank:1,buyer:7},[first])['Position au visa'],1)
})
test('EX307 · changer le canal ne permet pas une deuxième relance le même jour',()=>{
  const d={source:held.id,channel:'Appel',date:today}
  reject(/déjà/,'optionNotice',{...d,channel:'WhatsApp'},[held,file('optionNotice',d)])
})
test('EX308 · libération au lendemain du dernier jour inclus',()=>{
  assert.ok(lock([held],tomorrow).length)
  assert.deepEqual(lock([held],'2028-02-29'),[])
})
test('EX309 · un franc confirmé suffit pour exiger la revue à expiration',()=>{
  const paid=file('salesOption',{...opt,received:1,payment:'P'})
  assert.match(lock([paid],'2028-02-29',7).join(),/financier/)
})
test('EX310 · deux prorogations successives conservent les deux dates précédentes',()=>{
  const one={source:held.id,reason:'Acte attendu',previous:tomorrow,until:'2028-02-29'}
  const two={...one,previous:one.until,until:'2028-03-01'}
  const files=[policy,held,file('optionExtension',one)]
  assert.equal(ok('optionExtension',two,files)['Échéance précédente'],one.until)
  assert.equal(files[2].details.previous,tomorrow)
})
test('EX311 · hausse tarifaire après visa sans effet rétroactif',()=>{
  const lot={...lots[0],price:81253}
  const saved=ok('salesOption',opt,[policy],lot)
  lot.price=91300
  assert.equal(n(saved['Prix cumulé']),81253)
  assert.equal(n(saved['Minimum de réservation']),20314)
})
test('EX312 · vente du second lot invalide toute la commande groupée',()=>{
  const d={...opt,others:'2,3',visa:'Accord'}
  const stock=structuredClone(state)
  stock.lots[1].status='Vendu';stock.caseFiles=[policy]
  const before=structuredClone(stock)
  const r=caseTools.review(caseTools.find('salesOption'),d,{state:stock,record:stock.lots[0],today,stage:'approved'})
  assert.match(r.errors.join(),/Terrain-2/)
  assert.deepEqual(stock,before)
})
test('EX314 · paiement intégral sans signature toujours insuffisant',()=>{
  const d={...opt,kind:'Réservation',payment:'REC',received:50000}
  reject(/signature/,'salesOption',d,[policy])
  ok('salesOption',{...d,signature:'Acte'},[policy])
})
const change={source:held.id,operation:'Substitution',target:2,agreement:'Écrit'}
test('EX315 · une option échue sur le nouveau lot ne permet aucune substitution',()=>{
  reject(/verrouillé/,'optionChange',change,[held,file('salesOption',{...opt,expires:'2028-02-26'},2)])
  assert.ok(lock([held]).length)
})
test('EX316 · conservation du payeur et du justificatif après changement de bénéficiaire',()=>{
  const paid=file('salesOption',{...opt,received:20,payer:7,payment:'F-8'})
  const result=ok('optionChange',{...change,source:paid.id,operation:'Bénéficiaire',newBuyer:8},[paid])
  assert.equal(result['Payeur d’origine'],7)
  assert.equal(result['Règlement initial'],'F-8')
})
const cancellation={option:opt.reference,initiator:'Client',date:today,reason:'Désistement'}
test('EX317 · annulation client sans remboursement automatique',()=>{
  assert.match(ok('salesCancellation',cancellation,[held]).Remboursement,/Aucun mouvement/)
  assert.ok(lock([held,file('salesCancellation',cancellation)]).length)
})
test('EX318 · justificatif et montant de l’annulation agence',()=>{
  const m=ok('salesCancellation',{...cancellation,initiator:'Agence',reason:'Servitude'},[file('salesOption',{...opt,received:3500})])
  assert.equal(n(m['Montant reçu']),3500)
  assert.match(m.Demande,/Agence.*Servitude/)
})
test('EX319 · l’offre acceptée prend le relais du verrou sans interruption',()=>{
  ok('optionChange',{...change,operation:'Passage en vente'},[held,accepted])
  assert.match(lock([held,accepted],'2028-03-01').join(),/acceptée/)
})
test('EX320 · le signalement en revue empêche la vente même au bénéficiaire initial',()=>{
  const issue=file('optionReconciliation',{finding:'Incohérence'},1,'review')
  assert.match(lock([held,issue],today,7).join(),/quarantaine/)
})
test('EX321 · offre écrite échue hier non recevable',()=>{
  reject(/validité/,'salesOffer',{...offer,date:'2028-01-01',until:'2028-02-26'})
})
test('EX322 · une contre-offre doit viser le même bien',()=>{
  const previous={...offer,decision:'En attente'}
  const next={...offer,reference:'B',previous:'off'}
  reject(/précédente/,'salesOffer',next,[file('salesOffer',previous,2)])
  ok('salesOffer',next,[file('salesOffer',previous)])
})
test('EX323 · prix net distinct du délai',()=>{
  const m=ok('salesOffer',offer)
  assert.equal(n(m['Net vendeur']),42500)
  assert.equal(m['Délai de règlement'],'14 jours')
})
test('EX324 · même avec pièce jointe un accord oral reste verbal',()=>{
  assert.equal(ok('salesOffer',{...offer,decision:'Verbale'}).Consentement,'Non signé')
})
test('EX325 · nouvelle acceptation refusée même si le prix augmente',()=>{
  reject(/déjà été acceptée/,'salesOffer',{...offer,reference:'Concurrente',buyer:8,price:90000},[accepted])
  assert.equal(accepted.details.buyer,7)
})
const sent={reference:'N',office:'Office A',contact:'Notaire',date:today,sent:'Titre, Bornage, Plan'}
test('EX327 · le bordereau contient uniquement les pièces choisies',()=>{
  assert.equal(ok('notaryDelivery',sent).Bordereau,'TITRE, BORNAGE, PLAN')
})
test('EX328 · le retour partiel isole la pièce manquante',()=>{
  assert.equal(ok('notaryDelivery',{...sent,ack:today,received:'Plan, titre'})['À obtenir'],'BORNAGE')
})
const condition={promise:'A',condition:'Prêt',owner:'Banque',due:tomorrow,result:'En attente'}
test('EX329 · une condition ne peut être soumise sans échéance et responsable',()=>{
  const errors=review('saleCondition',{...condition,owner:'',due:''}).errors.join()
  assert.match(errors,/Responsable/);assert.match(errors,/Échéance/)
})
test('EX330 · levée assortie du justificatif de financement',()=>{
  const d={...condition,result:'Levée'}
  reject(/Justification/,'saleCondition',d)
  assert.equal(ok('saleCondition',{...d,proof:'Accord banque'}).Suite,'Justifiée')
})
test('EX331 · défaillance maintenue en revue, aucun visa automatique',()=>{
  const d={...condition,result:'Défaillante'}
  assert.match(ok('saleCondition',d,[],lots[0],'review').Suite,/sans confiscation/)
  reject(/revue/,'saleCondition',d)
})
const balance={price:50000,estimate:900,invoice:1000,fees:2000,advance:5000,thirdParty:40000,statement:42000}
test('EX332 · seul le débours facturé diminue le solde',()=>{
  const m=ok('notaryBalance',{...balance,estimate:20000})
  assert.equal(n(m['Facturé moins estimé']),-19000)
  assert.equal(n(m['Solde vendeur']),42000)
})
test('EX333 · les fonds détenus par le tiers restent identifiés hors caisse',()=>{
  assert.equal(n(ok('notaryBalance',balance)['Chez le tiers, hors caisse']),40000)
})
test('EX334 · un franc en moins apparaît avec son signe',()=>{
  reject(/-1 FCFA/,'notaryBalance',{...balance,statement:41999})
})
const deed={promise:'A',date:today,buyer:7,promisedBuyer:7,signature:today,act:'ACT',transfer:'T',pending:0,close:'Oui'}
test('EX335 · la procuration couvre le jour de signature inclus',()=>{
  ok('deedClosing',{...deed,authority:today})
  reject(/expirée/,'deedClosing',{...deed,authority:'2028-02-26'})
})
test('EX336 · le contrôle de l’acte distingue date et partie erronées',()=>{
  reject(/Chronologie/,'deedClosing',{...deed,signature:'2028-02-26'})
  reject(/Acquéreur/,'deedClosing',{...deed,promisedBuyer:8})
})
test('EX337 · la signature ne vaut pas mutation',()=>{
  assert.match(ok('deedClosing',{...deed,transfer:'',close:'Non'}).Situation,/mutation à confirmer/)
})
test('EX338 · le PV distingue les clés et bornes réellement remises',()=>{
  const m=ok('saleHandover',{act:'ACT',reference:'PV',date:today,buyer:7,keys:4,markers:6},[file('deedClosing',deed)])
  assert.equal(m['Clés remises'],4);assert.equal(m['Bornes remises'],6)
})
test('EX339 · la seconde avance réduit le solde à reverser',()=>{
  assert.equal(n(ok('notaryBalance',{...balance,advance:7200,statement:39800})['Solde vendeur']),39800)
})
test('EX340 · pièce notariale en attente malgré un compteur déclaré nul',()=>{
  reject(/incomplet/,'deedClosing',deed,[file('notaryDelivery',sent)])
})

const plan={reference:'P',price:100000,deposit:0,fees:900,count:3,period:'Mensuel',first:'2028-01-31',monthEnd:'Non',paid:0}
const schedule=(data={},extra=[],date=today)=>{
  const initial=file('salePlan',{...plan,...data})
  return prospectSales.planStatus(initial,{caseFiles:[initial,...extra]},date)
}
test('EX341 · acompte confirmé de deux millions sur dix millions',()=>{
  assert.equal(schedule({price:10000000,deposit:2000000}).outstanding,8000000)
})
test('EX342 · conservation du dernier franc sur trois termes',()=>{
  assert.deepEqual(schedule().payments.map(t=>t.amount),[33333,33333,33334])
})
test('EX343 · quatre trimestres traversent la fin de l’année',()=>{
  const {payments}=schedule({first:'2028-07-05',period:'Trimestriel',count:4})
  assert.deepEqual(payments.map(t=>t.date),['2028-07-05','2028-10-05','2029-01-05','2029-04-05'])
})
test('EX344 · dates de récolte irrégulières dans un ordre strict',()=>{
  const dates=['2028-01-31','2028-02-29','2028-12-19']
  assert.deepEqual(schedule({period:'Saisonnier',harvests:dates.join(';')}).payments.map(t=>t.date),dates)
  reject(/récolte/,'salePlan',{...plan,period:'Saisonnier',harvests:[dates[0],dates[2],dates[1]].join(',')})
})
test('EX345 · majoration sans création de créance supplémentaire',()=>{
  assert.deepEqual(schedule({extra:25000}).payments.map(t=>t.amount),[25000,25000,50000])
})
test('EX346 · fin du mois bissextile puis retour au 31',()=>{
  assert.deepEqual(schedule({monthEnd:'Oui'}).payments.map(t=>t.date),['2028-01-31','2028-02-29','2028-03-31'])
})
test('EX347 · les frais n’augmentent pas le principal',()=>{
  const m=ok('salePlan',{...plan,fees:12000})
  assert.equal(n(m['Principal restant']),100000)
  assert.equal(n(m['Coût avec frais']),112000)
})
test('EX348 · paiement partiel imputé dans l’ordre des échéances',()=>{
  const s=schedule({paid:60000})
  assert.deepEqual(s.payments.map(t=>t.open),[0,6666,33334])
  assert.equal(s.outstanding,40000)
})
const allocation={reference:'R',payment:'V1',buyer:7,received:50000,amount:30000,split:'2:19000'}
test('EX349 · un franc au-delà du reçu rend la ventilation irrecevable',()=>{
  const assigned=lots.map(l=>({...l,clientId:7}))
  const check=amount=>caseTools.review(caseTools.find('saleAllocation'),{...allocation,amount},{state:{...state,lots:assigned},record:assigned[0]})
  assert.deepEqual(check(31000).errors,[])
  assert.match(check(31001).errors.join(),/dépassent/)
})
test('EX350 · le reliquat du reçu est reporté distinctement',()=>{
  const statement=prospectSales.buyerStatement(7,{caseFiles:[file('saleAllocation',allocation)]})
  assert.equal(statement.credit,1000)
  assert.deepEqual(statement.lines.at(-1),{payment:'V1',lotId:null,value:1000})
})
test('EX351 · les deux termes anticipés sortent de la prochaine relance',()=>{
  const s=schedule({paid:66666})
  assert.equal(s.next,'2028-03-31')
  assert.equal(s.due,0)
})
test('EX352 · la simulation excédentaire ne modifie aucune créance',()=>{
  const source={...plan,early:200000}
  const before=structuredClone(source)
  const m=ok('salePlan',source)
  assert.equal(n(m['Solde simulé']),0)
  assert.equal(n(m['Principal restant']),100000)
  assert.deepEqual(source,before)
})
test('EX353 · la suspension des relances maintient l’exigible',()=>{
  const frozen=schedule({freezeUntil:today})
  assert.equal(frozen.next,null)
  assert.equal(frozen.due,33333)
  assert.ok(schedule({freezeUntil:today},[],tomorrow).next)
})
const initial=file('salePlan',{...plan,first:'2028-03-31',paid:1})
const target=file('salePlan',{...initial.details,reference:'N',compare:'P',period:'Trimestriel'})
const amendment={reference:'A',initial:initial.id,target:target.id,signature:'Acte 1'}
test('EX354 · même un paiement partiel de un franc fige la première ligne',()=>{
  const shifted={...target,details:{...target.details,first:'2028-04-30'}}
  reject(/intangibles/,'planAmendment',amendment,[initial,shifted])
  assert.equal(ok('planAmendment',amendment,[initial,target])['Termes conservés'],1)
})
test('EX355 · comparaison signée du nombre de termes et du coût total',()=>{
  const m=ok('salePlan',{...target.details,count:2,fees:100},[initial])
  assert.equal(m['Variation du nombre de termes'],-1)
  assert.equal(n(m['Variation du coût total']),-800)
})
test('EX356 · seul le nouveau plan reste visible après activation',()=>{
  const history={caseFiles:[initial,target]}
  assert.equal(prospectSales.planStatus(target,history,today),null)
  history.caseFiles.push(file('planAmendment',amendment))
  assert.equal(prospectSales.planStatus(initial,history,today),null)
  assert.equal(prospectSales.planStatus(target,history,today).payments[1].date,'2028-06-30')
})
test('EX357 · ancienneté du deuxième terme après solde du premier',()=>{
  assert.equal(schedule({paid:33333},[],'2028-03-06').delay,6)
})
test('EX358 · une remise visée ne se confond pas avec les paiements',()=>{
  const d={reference:'RED',plan:initial.id,amount:2499,reason:'Accord'}
  ok('saleDiscount',d,[initial])
  const s=prospectSales.planStatus(initial,{caseFiles:[initial,file('saleDiscount',d)]},today)
  assert.equal(s.reduction,2499)
  assert.equal(s.outstanding,97500)
  assert.equal(s.payments[0].applied,1)
})
test('EX359 · deux reçus distingués sur deux lots du relevé',()=>{
  const history={caseFiles:[file('saleAllocation',allocation),file('saleAllocation',{...allocation,payment:'V2'},1)]}
  const lines=prospectSales.buyerStatement(7,history).lines.filter(l=>l.lotId)
  assert.deepEqual(lines.map(x=>[x.payment,x.lotId,x.value]),[['V1',1,30000],['V1',2,19000],['V2',1,30000],['V2',2,19000]])
})
test('EX360 · aucune mutation implicite après solde',()=>{
  const lot={...lots[0],status:'Réservé',clientId:7}
  const before=structuredClone(lot)
  const m=ok('salePlan',{...plan,paid:plan.price},[],lot)
  assert.match(m.Appels,/sans mutation/)
  assert.deepEqual(lot,before)
})

const lead={reference:'OP',channel:'WhatsApp',campaign:'Rentrée',opened:today,target:tomorrow,messages:1,result:'En cours'}
const source=file('salesOpportunity',lead,7)
const message={reference:'M',opportunity:'OP',received:today,channel:'Site',summary:'Tarif'}
test('EX281 · une demande web ultérieure conserve l’origine WhatsApp',()=>{
  const files=[source,file('salesMessage',message,7)]
  assert.equal(prospectSales.campaignReport(files)[0].channel,'WhatsApp')
  assert.equal(prospectSales.campaignReport(files)[0].campaign,'Rentrée')
})
test('EX282 · le deuxième message se rattache à la même affaire normalisée',()=>{
  const m=ok('salesMessage',{...message,opportunity:'ＯＰ'},[source],state.contacts[0])
  assert.equal(m.Affaire,'OP')
  assert.equal(m['Total des demandes'],2)
})
test('EX283 · le seuil de trente jours tient compte du 29 février',()=>{
  const near=target=>prospectTools.nearTerm(file('salesOpportunity',{...lead,target}),today)
  assert.equal(near('2028-03-27'),true)
  assert.equal(near('2028-03-28'),false)
})
test('EX285 · une sélection privée est vide dès expiration ou archivage',()=>{
  const selection=file('salesSelection',{lots:'1,3',expires:tomorrow},7)
  const view=date=>prospectTools.selection(selection.id,{...state,caseFiles:[selection]},date)
  assert.equal(view(tomorrow).length,2)
  assert.deepEqual(view('2028-02-29'),[])
  selection.stage='archived'
  assert.deepEqual(view(today),[])
})
test('EX286 · une annonce exclut tous les champs textuels privés',()=>{
  const listing=prospectTools.listing({...lots[0],number:'Privé',phone:'0123456789',notes:'Adresse sensible'},state,today)
  assert.match(listing,/50 m²/)
  assert.doesNotMatch(listing,/0123456789|Privé|sensible/)
})
async function renderPhoto(t){
  const before=Object.getOwnPropertyDescriptor(globalThis,'document')
  const bitmap=Object.getOwnPropertyDescriptor(globalThis,'createImageBitmap')
  t.after(()=>{
    for(const [k,v] of [['document',before],['createImageBitmap',bitmap]]){
      if(v)Object.defineProperty(globalThis,k,v)
      else delete globalThis[k]
    }
  })
  const data=new File(['EXIF GPS 1002'],'original.png',{type:'image/png'})
  const calls=[]
  globalThis.createImageBitmap=async()=>({width:600,height:350,close(){calls.push('fermé')}})
  globalThis.document={createElement:()=>({getContext:()=>({
    drawImage:()=>calls.push('pixels'),fillRect(){},fillText:t=>calls.push(t)
  })})}
  const canvas=await prospectTools.watermark(data,'  Campagne test  ')
  return {data,calls,canvas}
}
test('EX287 · le marquage succède au dessin et préserve le fichier source',async t=>{
  const {data,calls}=await renderPhoto(t)
  assert.deepEqual(calls,['pixels','Campagne test','fermé'])
  assert.equal(await data.text(),'EXIF GPS 1002')
})
test('EX288 · aucun bloc EXIF copié sur la surface neuve',async t=>{
  const {canvas}=await renderPhoto(t)
  assert.deepEqual([canvas.width,canvas.height],[600,350])
  assert.doesNotMatch(JSON.stringify(canvas),/GPS|EXIF/)
})
const ad=file('salesListing',{channel:'Site',published:52000,connector:'Non'})
test('EX289 · seule l’annonce divergente reçoit une correction',()=>{
  const {ads}=prospectTools.crmReview({...state,caseFiles:[ad,file('salesListing',{channel:'Presse',published:50000})]},today)
  assert.match(ads[0].action,/Corriger/)
  assert.equal(ads[1].action,'Prix conforme')
})
test('EX290 · le retrait manuel apparaît même sur un simple gel',()=>{
  const {ads}=prospectTools.crmReview({lots:[{...lots[0],freeze:'Semis'}],caseFiles:[ad]},today)
  assert.match(ads[0].action,/Retrait manuel/)
})
const tour={reference:'TO',others:'2,3',vehicle:'ABC-02',meeting:'Au portail bleu',date:today,start:'08:10',end:'09:20',status:'Effectuée',barrier:'Budget'}
const visit=file('salesTour',tour)
test('EX291 · itinéraire ordonné par îlot et non par ordre de saisie',()=>{
  assert.match(ok('salesTour',tour).Circuit,/Terrain-3.*Terrain-2.*Terrain-1/)
})
test('EX292 · rendez-vous en texte seul sans latitude ni longitude',()=>{
  assert.equal(ok('salesTour',tour)['Rendez-vous'],'Au portail bleu')
})
test('EX293 · une minute de chevauchement suffit sur la même immatriculation',()=>{
  const next={...tour,reference:'T2',vehicle:'abc 02',start:'09:19',end:'11:00'}
  reject(/véhicule/,'salesTour',next,[visit])
  ok('salesTour',{...next,start:'09:20'},[visit])
})
test('EX294 · chaque parcelle dispose de sa ligne sur le bon groupé',()=>{
  const lines=prospectTools.visitLines(visit,state)
  assert.equal(lines.length,3)
  for(const lot of lots)assert.equal(lines.filter(line=>line.includes(lot.number)).length,1)
})
test('EX295 · absence sur les trois lots sans visite factice',()=>{
  assert.equal(ok('salesTour',{...tour,status:'Absence'})['Visites réalisées'],0)
})
test('EX296 · la photographie contestée est conservée sous référence interne',()=>{
  const observation={tour:'TO',observation:'Accès',photo:'Contestée',proof:'INT'}
  assert.equal(ok('salesObservation',observation,[visit],lots[2])['Diffusion de photo'],'Interdite')
  reject(/interne/,'salesObservation',{...observation,proof:''},[visit])
})
test('EX297 · contre-visite du troisième bien conditionnée à la première présence',()=>{
  const second={...tour,reference:'T2',others:'',previous:'TO',start:'12:00',end:'13:00'}
  ok('salesTour',second,[visit],lots[2])
  reject(/initiale/,'salesTour',second,[file('salesTour',{...tour,status:'Absence'})],lots[2])
})
test('EX298 · seuls les rendez-vous passés alimentent le décompte des freins',()=>{
  const visits=['Absence','Effectuée','Prévue'].map(status=>file('salesTour',{...tour,status,barrier:'Accès difficile'}))
  const {barriers}=prospectTools.crmReview({caseFiles:[...visits,visit]},today)
  assert.deepEqual(barriers,[['Accès difficile',2],['Budget',1]])
})
test('EX300 · une affaire convertie avec deux demandes compte une seule fois',()=>{
  const files=[source,file('salesMessage',message,7),file('salesOutcome',{source:source.id,result:'Convertie'},7)]
  assert.deepEqual(prospectSales.campaignReport(files),[{channel:lead.channel,campaign:lead.campaign,count:1,won:1,percent:100}])
})
