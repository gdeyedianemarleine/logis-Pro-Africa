import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.logisCases=[]
await import('./public/cases-land.js')
const controls=new Map(logisCases.map(c=>[c.id,c]))
const today='2026-01-10'
const project={id:7,area:10000}
const lot={id:16,developmentId:7,area:500,number:'002',blockCode:'A',status:'Disponible',price:5000000,usageType:'Commercialisable'}
const state={lots:[lot],caseFiles:[]}
function run(key,d,ctx={}){
  const def=controls.get(key)
  const record=def.link==='lots'?lot:project
  for(const [k,label,type,optional] of def.fields){
    if(!optional)assert.ok(Object.hasOwn(d,k),label)
    if(Array.isArray(type))assert.ok(type.includes(d[k]),label)
  }
  return def.evaluate(d,{state,record,today,id:99,stage:'approved',...ctx})
}
const amount=s=>Number(s.replace(/[^0-9-]/g,''))
test('EX141, EX144–150, EX152 et EX157 · provenance, cadastre, visite et détection des conflits',()=>{
  const d={regime:'Urbain',commune:'Dabou',cadastre:'00092',idufci:'CI02',title:'Titre mère',seller:'Aya',source:'D1',occupation:'Libre'}
  const r=run('landOrigin',d)
  assert.deepEqual(r.errors,[])
  assert.equal(r.metrics.Cadastre,'00092')
  assert.match(r.metrics['Portée du titre'],/aucun titre individuel/)
  const other={id:3,linkedId:8,stage:'approved',caseType:'landOrigin',details:{...d,seller:'Yao'}}
  assert.equal(run('landOrigin',{...d,occupation:'Occupé',regime:'Inconnu'},{state:{caseFiles:[other]}}).errors.length,4)
  const limits={limit0:'Indéterminé',limit1:'A',limit2:'B',limit3:'C',former:'A',current:'B',ended:'2025-12-01',started:today,route:'Est'}
  assert.equal(run('landLimits',limits).errors.length,2)
})
test('EX151, EX153–156 et EX158–159 · conversion, seuil absolu, emprise et estimation séparée',()=>{
  const d={ha:0,ares:5,ca:0,measured:495,threshold:2,publicArea:0,rate:15000}
  assert.equal(run('landMeasure',d).metrics['Écart terrain / acte'],'-1 %')
  assert.equal(run('landMeasure',{...d,measured:485}).errors.length,1)
  const r=run('landMeasure',{...d,measured:10203,ha:1,ares:2,ca:3,publicArea:9703,works:4000})
  assert.deepEqual(r.errors,[])
  assert.equal(r.metrics.Acte.replace(/\s/g,''),'10203m²')
  assert.equal(amount(r.metrics['Valeur du terrain hors emprise']),7500000)
  assert.equal(amount(r.metrics.Améliorations),4000)
})
test('EX161–165 et EX167–168 · absence de réponse SIGFU, îlot absent et ADU divergent',()=>{
  const d={approval:'A',perimeter:'P',block:'A',blocks:'A;B',queryDate:today,query:'Q',result:'Aucun résultat',adu:'R',beneficiary:'B',applicant:'C',lot:'003'}
  assert.equal(run('urbanCheck',d).errors.length,4)
  const clean={...d,created:today,applicant:'B',lot:'002',result:'Correspondance'}
  assert.deepEqual(run('urbanCheck',clean).errors,[])
  assert.match(run('urbanCheck',{...clean,blocks:'AA;B'}).errors[0],/absent/)
})
test('EX169, EX172–173, EX175–176 et EX178–179 · un dépôt, une mainlevée non examinée et une mutation non datée restent en attente',()=>{
  const d={deposit:'D',acd:'Demande déposée',area:499,charge:'Mainlevée à vérifier',publication:'Accomplie'}
  assert.equal(run('urbanDeed',d).errors.length,4)
  const clean={...d,acd:'Acte présenté',reference:'ACD1',issued:today,holder:'Aya',opinion:'Avis',charge:'Mainlevée vérifiée',proof:'P',newHolder:'Yao',confirmed:today,evidence:'M'}
  assert.deepEqual(run('urbanDeed',clean).errors,[])
})
test('EX181–182, EX184–188 et EX194–199 · certificat collectif, accord partiel et ventilation des revenus',()=>{
  const d={village:'A',boundary:'Reconnue',kind:'Collectif',certificate:'F1',members:'A;B',membersDate:today,holders:'A',operator:'C',objection:'Accord partiel',registration:'En cours'}
  assert.equal(run('ruralRights',d).errors.length,3)
  assert.deepEqual(run('ruralRights',{...d,holders:'B;A',objection:'Résolue',opinion:'V'}).errors,[])
  const use=run('ruralUse',{operator:'C',crop:'Cacao',area:9500,agreement:'T',start:today,end:'2026-12-01',share:12,rent:30000})
  assert.equal(use.metrics['Part de récolte'],'12 %')
  assert.equal(amount(use.metrics['Loyer financier']),30000)
})
test('EX202, EX207–210 et EX217 · bornes en mètres, rectangle projeté, doublons et papillon',()=>{
  const d={crs:'UTM 30N',points:'A 0 0; B 20 0; C 20 25; D 0 25',source:'Capture mobile',accuracy:3.5}
  assert.match(run('landSurvey',d).errors[0],/indicatif/)
  const r=run('landSurvey',{...d,visa:'V'})
  assert.deepEqual(r.errors,[])
  assert.equal(r.metrics['Aire projetée'],'500 m²')
  assert.match(r.metrics.Côtés,/20 m.*25 m.*20 m.*25 m/)
  assert.match(run('landSurvey',{...d,points:'A 0 0; B 20 25; C 0 25; D 20 0'}).errors.join(),/croisé/)
  assert.match(run('landSurvey',{...d,points:'A 0 0; B 1 0; A 1 1'}).errors.join(),/même code/)
})
test('EX221, EX225–231 · séparer les apports, la trésorerie et le foncier commercialisable',()=>{
  const budget=run('landAgreement',{agreement:'C',contributor:'A',obligations:'Terrain',builder:'B',tasks:'Routes',inKind:80000,advance:10000,surveyor:30000,other:2000})
  assert.equal(amount(budget.metrics['Études non couvertes par l’avance']),22000)
  const d={roads:1000,equipment:2000,green:1000,planned:5500,rate:12000}
  assert.equal(run('landBalance',d).metrics.Rendement,'60 %')
  assert.match(run('landBalance',{...d,planned:5000}).errors[0],/non affectée/)
  assert.equal(run('landBalance',d,{state:{lots:[{...lot,usageType:'Espace vert'}]}}).metrics.Rendement,'55 %')
})
test('EX234 et EX236–239 · un conflit de version ne bloque que la tranche concernée',()=>{
  const d={phase:'A',version:'v2',opinion:'O',result:'Favorable',dispute:'Non',approval:'P',approvedVersion:'v2',start:today}
  const ctx={state:{caseFiles:[{id:3,linkedId:7,caseType:'landPlan',details:d,stage:'approved'}]}}
  assert.match(run('landPlan',d,ctx).errors[0],/déjà/)
  assert.deepEqual(run('landPlan',{...d,phase:'B'},ctx).errors,[])
  assert.equal(run('landPlan',{...d,previous:'v1',dispute:'Oui',approvedVersion:'v1',reserves:'Route'}).errors.length,4)
})
test('EX241 et EX243 · aperçu sans écriture, codes réservés et existants évités',()=>{
  const stock=Object.freeze([Object.freeze({...lot,number:'A-2'})])
  const r=run('lotSeries',{prefix:'A',first:1,skip:'A-3',count:3,size:200,price:10000},{state:{lots:stock}})
  assert.equal(r.metrics['Codes simulés sans création'],'A-1, A-4, A-5')
  assert.equal(stock.length,1)
})
test('EX247–250, EX253–256 · contrôle des affectations, tarifs et remaniements',()=>{
  const d={block:'A',frontage:'Double',width:7,minimum:6,use:'Mixte',requested:'Commercial',technical:'Prêt',allocation:'Partenaire',partner:'X',start:today,rate:11000,cornerRate:12500}
  assert.equal(amount(run('lotEligibility',d).metrics['Prix estimé']),6250000)
  const ctx={state:{caseFiles:[{id:2,caseType:'lotEligibility',stage:'approved',linkedId:16,details:d}]}}
  assert.equal(run('lotEligibility',{...d,width:4,use:'Résidentiel',technical:'Bloqué'},ctx).errors.length,4)
  const change={action:'Division',promise:'Non',output:'220;280'}
  assert.deepEqual(run('lotRework',change).errors,[])
  assert.equal(run('lotRework',{...change,promise:'Oui'}).errors.length,1)
  assert.deepEqual(run('lotRework',{action:'Regroupement',others:'003',promise:'Non',output:'1000'},{state:{lots:[lot,{...lot,id:17,number:'003'}]}}).errors,[])
})

test('EX259 · les statuts exclusifs couvrent uniquement l’îlot choisi',()=>{
  const stock=[lot,{...lot,id:17,number:'3',status:'Vendu'},{...lot,id:18,blockCode:'B',status:'Réservé'}]
  const r=run('lotSeries',{prefix:'A',first:3,count:1,size:300,price:15000},{state:{lots:stock}})
  assert.equal(r.metrics['Codes simulés sans création'],'A-4')
  assert.equal(r.metrics['Stock de l’îlot'],'2')
  assert.equal(r.metrics.Disponible,'1')
  assert.equal(r.metrics.Vendu,'1')
  assert.equal(r.metrics.Réservé,'0')
})

test('EX166, EX170–171 et EX174 · dépôt unique, attestation originale, réouverture et suivi de l’état foncier',()=>{
  const d={deposit:'0005',filed:'2025-12-12',villageTitle:'Attestation du chef de terre n° 0007',supplement:'Rejeté',
    requested:'2026-01-01',expected:today,reason:'Plan incomplet'}
  const open=run('urbanDeposit',d)
  assert.equal(open.metrics['Attestation originale'],d.villageTitle)
  assert.match(open.metrics.Demande,/Rouverte/)
  assert.match(open.metrics.Suivi,/Relancer/)
  assert.match(open.errors.join(),/Prochaine échéance/)
  const done={...d,supplement:'Accepté',received:today,response:'État A'}
  assert.deepEqual(run('urbanDeposit',done).errors,[])
  const prior={caseType:'urbanDeposit',id:87,stage:'review',details:done}
  assert.match(run('urbanDeposit',done,{state:{caseFiles:[prior]}}).errors.join(),/registre/)
})
test('EX177 · mutation, parties réellement présentes dans l’agence et client lié',()=>{
  const d={sellers:'1;2',buyers:'3',proof:'Pouvoir P'}
  const ctx={state:{contacts:[{id:1,name:'A'},{id:2,name:'B'},{id:3,name:'C'}]},record:{...lot,clientId:3}}
  assert.equal(run('urbanMutation',d,ctx).metrics.Cédants,'A (#1), B (#2)')
  assert.deepEqual(run('urbanMutation',d,ctx).errors,[])
  assert.equal(run('urbanMutation',{...d,buyers:'2;90'},ctx).errors.length,3)
})
test('EX222 · emprises issues de plusieurs titres, précision au centième',()=>{
  const valid=run('landTitles',{sources:'TF001:3500,01; TF002:6499.99'})
  assert.deepEqual(valid.errors,[])
  assert.match(valid.metrics.Origines,/TF001.*TF002/)
  assert.match(run('landTitles',{sources:'TF001:5000;tf001:5000'}).errors[0],/répété/)
  assert.match(run('landTitles',{sources:'TF001:9999.99'}).errors[0],/somme/)
})
test('EX233 et EX235 · préserver le dépôt et le refus, autoriser une nouvelle version',()=>{
  const d={phase:'T1',version:'V1',reference:'REF',filed:'2026-01-02',result:'Déposé'}
  const filed={id:4,linkedId:7,stage:'approved',caseType:'landFiling',details:d}
  const ctx={state:{caseFiles:[filed]}}
  const rejected={...d,result:'Rejeté',decisionDate:today,decision:'R1',reason:'Voirie'}
  assert.deepEqual(run('landFiling',rejected,ctx).errors,[])
  assert.equal(run('landFiling',rejected,ctx).metrics['Motif de rejet'],'Voirie')
  assert.ok(run('landFiling',{...rejected,filed:today},ctx).errors.length)
  ctx.state.caseFiles.push({...filed,id:5,stage:'archived',approvedBy:'Responsable',details:rejected})
  assert.ok(run('landFiling',{...rejected,result:'Accepté'},ctx).errors.length)
  assert.deepEqual(run('landFiling',{...d,version:'V2',reference:'REF-2'},ctx).errors,[])
  assert.equal(filed.details.result,'Déposé')
})
test('EX240 · annexe numérotée et relance des réserves',()=>{
  const d={phase:'Nord',reference:'PV-1',date:today,participants:'A;B',pending:'Plantations;Voirie'}
  assert.ok(run('landHandover',d).errors.length)
  const r=run('landHandover',{...d,assigneeName:'A',deadline:'2026-02-05'})
  assert.deepEqual(r.errors,[])
  assert.equal(r.metrics['Annexe des réserves'],'1. Plantations / 2. Voirie')
})
test('EX246 et EX251–252 · double façade et division simulée, parent et stock inchangés',()=>{
  const d={former:'00001',frontage:'Double façade',change:'Projet de division',commitment:'Non',children:'2 bis:300;2 ter:200'}
  const ctx={record:Object.freeze({...lot}),state:{lots:Object.freeze([lot])}}
  const r=run('lotReferences',d,ctx)
  assert.deepEqual(r.errors,[])
  assert.equal(r.metrics['Ancienne référence'],'00001')
  assert.equal(r.metrics.Façade,'Double façade')
  assert.match(r.metrics['Parent simulé'],/Inactif/)
  assert.equal(ctx.record.status,'Disponible')
  assert.match(run('lotReferences',{...d,children:'002:200;2 ter:300'},ctx).errors[0],/indisponible/)
  assert.ok(run('lotReferences',{...d,commitment:'Oui'},ctx).errors.length)
})
test('EX442–444 · litige, limite, gel à contrôler et proposition de visite',()=>{
  const d={plan:'P',ids:'16',from:'B1',to:'B2',occupation:'Non résolue'}
  const alert=run('landDispute',d)
  assert.match(alert.metrics['Suivi occupation'],/Visite contradictoire/)
  assert.match(alert.errors[0],/Gel à poser/)
  assert.equal(lot.freeze,undefined)
  const ctx={state:{lots:[{...lot,freeze:'Opposition'}]}}
  const r=run('landDispute',{...d,visit:today},ctx)
  assert.deepEqual(r.errors,[])
  assert.equal(r.metrics['Limite contestée'],'P · B1 → B2')
  assert.ok(run('landDispute',{...d,visit:today,to:'B1',ids:'16;98'},ctx).errors.length>=2)
})
test('EX443 · rattacher le segment à un relevé visé du même terrain, y compris le côté de fermeture',()=>{
  const ctx={state:{lots:[{...lot,freeze:'Opposition'}],caseFiles:[
    {caseType:'landSurvey',stage:'approved',id:21,linkedId:7,details:{points:'A 0 0;B 20 0;C 20 25;D 0 25'}}
  ]}}
  const d={plan:'Plan 1',survey:21,ids:'16',from:'A',to:'D',occupation:'Sans objet'}
  assert.deepEqual(run('landDispute',d,ctx).errors,[])
  assert.match(run('landDispute',{...d,to:'C'},ctx).errors[0],/côté/)
  assert.match(run('landDispute',{...d,survey:29},ctx).errors[0],/introuvable/)
})

test('EX183 et EX189–193, EX200 · enquête rurale et bordereau sans pièces urbaines',()=>{
  const caseFiles=[]
  const ctx={record:{...project,regime:'Rural'},state:{caseFiles}}
  const add=(caseType,details)=>caseFiles.push({caseType,details,linkedId:7,stage:'approved',id:caseFiles.length+1})
  const claim={parcel:'P1',claimant:'Awa',right:'Usage',proof:'A1',filed:today}
  add('ruralClaim',claim)
  const second={...claim,claimant:'Adama',right:'Propriété',proof:'A2'}
  const result=run('ruralClaim',second,ctx)
  assert.deepEqual(result.errors,[])
  assert.match(result.metrics['Déclarations sans arbitrage'],/Awa.*Adama/)
  add('ruralClaim',second)
  const request={parcel:'P1',request:'R1',filed:'2026-01-01',plannedStart:'2026-01-05',plannedEnd:'2026-01-08'}
  const inquiry={request:'R1',visit:'2026-01-02',actors:'Awa : exploitante; Adama : riverain',neighbors:'Adama : présent; Eve : absENT',report:'PV1',version:1,signed:'Non'}
  const check=(patch={},stage='approved')=>run('ruralInquiry',{...inquiry,...patch},{...ctx,stage})
  assert.match(check().errors[0],/demande/)
  assert.deepEqual(run('ruralRequest',request,ctx).errors,[])
  add('ruralRequest',request)
  assert.match(check().errors[0],/provisoire/)
  assert.match(check({},'review').metrics.Publicité,/Prévue du 2026-01-05/)
  assert.equal(check({actors:'Awa',neighbors:'Eve',signed:'Oui'}).errors.length,2)
  assert.ok(check({result:'OK',signed:'Oui'}).errors.length)
  const signed={signed:'Oui',start:'2026-01-04',end:today,result:'OK'}
  assert.deepEqual(check(signed).errors,[])
  assert.equal(check(signed).metrics.Publicité,'2026-01-04 au '+today)
  add('ruralInquiry',{...inquiry,...signed})
  add('urbanDeed',{report:'SECRET'})
  add('ruralClaim',{...claim,parcel:'P2',proof:'SECRET'})
  const packet=run('ruralPacket',{request:'R1',recipient:'Service rural'},ctx)
  assert.deepEqual(packet.errors,[])
  assert.equal(packet.metrics.Déclarations,'A1, A2')
  assert.doesNotMatch(JSON.stringify(packet.metrics),/SECRET/)
})

test('EX142 et EX160 · localisation, conservation des deux toponymes et statut sur la fiche',()=>{
  const details={regime:'Inconnu',commune:'Dabou',village:'Nouveau village',formerName:'Ancien village',
    title:'Non vérifié',cadastre:'004',source:'A1',seller:'Awa',occupation:'À vérifier'}
  const {metrics}=run('landOrigin',details,{stage:'draft'})
  assert.equal(metrics.Commune,'Dabou')
  assert.equal(metrics.Village,'Nouveau village')
  assert.equal(metrics['Ancien toponyme'],'Ancien village')
  assert.equal(metrics.Reconnaissance,'Sans visa interne')
  assert.equal(metrics['Données non vérifiées'],'Régime foncier · Titre · Occupation')
})
test('EX180 · contrôle urbain présentant séparément les copies, constats et réserves',()=>{
  const details={created:today,approval:'A1',perimeter:'P',block:'A',blocks:'A;B',queryDate:today,query:'Q',
    result:'Divergence',adu:'R2',beneficiary:'B',applicant:'B',lot:'002'}
  const {metrics}=run('urbanCheck',details)
  assert.equal(metrics['Copies référencées'],'Approbation A1 · ADU R2')
  assert.match(metrics.Constats,/Îlot A .*Divergence/)
  assert.match(metrics.Réserves,/ne confirme pas/)
  assert.match(run('urbanCheck',{...details,result:'Correspondance'}).metrics.Réserves,/Aucune anomalie/)
})
test('EX257 · validité de la grille au premier jour et prix ferme de la réservation',()=>{
  const d={block:'A',frontage:'Simple',width:6,minimum:5,use:'Mixte',requested:'Commercial',
    technical:'Prêt',allocation:'Offre publique',start:today,rate:19000,rateFrom:today,rateTo:today}
  assert.deepEqual(run('lotEligibility',d).errors,[])
  assert.match(run('lotEligibility',{...d,rateTo:'2026-01-09'}).errors[0],/grille/)
  const result=run('lotEligibility',d,{record:{...lot,status:'Réservé'}})
  assert.match(result.errors[0],/prix convenu/)
  assert.equal(amount(result.metrics['Prix de la fiche inchangé']),5000000)
  assert.equal(amount(result.metrics['Prix estimé']),9500000)
})
test('EX143 · le filtre de l’écran des dossiers retrouve le village par les deux noms',()=>{
  const nodes={}
  const root={querySelector:key=>nodes[key]??={value:''}}
  const row={id:87,caseType:'landOrigin',stage:'draft',linkedId:7,details:{village:'Anouman',formerName:'Kouadiokro'}}
  const window={}
  runInNewContext(readFileSync(new URL('./public/cases-ui.js',import.meta.url),'utf8'),{
    state:{developments:[{...project,name:'Programme Sud'}],caseFiles:[row]},window,el:()=>root,
    canWrite:()=>false,canExport:()=>false,esc:String,caseTools:{find:id=>controls.get(id)},logisCases
  })
  window.renderCaseFiles()
  for(const name of ['ANouman','kouadiokro','inconnu']){
    nodes.input.value=name
    nodes.input.oninput()
    assert.equal(nodes['[data-list]'].innerHTML.includes('data-id="87"'),name!=='inconnu')
  }
})

test('EX181, EX182, EX184, EX185, EX196, EX197, EX198 et EX199 · membres, exploitant, immatriculation et cession indépendants',()=>{
  const d={village:'Mopoyem',boundary:'Reconnue',kind:'Collectif',group:'Famille A',certificate:'CF-1',
    members:'Aya; Ali',membersDate:today,holders:'Ali; Aya',operator:'Moussa',objection:'Aucune',registration:'En cours',opinion:'AV-1'}
  const review=patch=>run('ruralRights',{...d,...patch})
  const {metrics,errors}=review({})
  assert.deepEqual(errors,[])
  assert.match(metrics['Demandeurs au '+today],/Famille A.*Aya.*Ali/)
  assert.equal(metrics.Exploitant,'Moussa')
  assert.equal(metrics['Titulaires déclarés'],'Ali; Aya')
  assert.equal(metrics['Certificat rural'],'Collectif')
  assert.equal(metrics['Immatriculation distincte'],'En cours')
  assert.match(review({membersDate:'2026-01-11'}).errors[0],/liste datée/)
  assert.match(review({boundary:'Incertaine'}).errors[0],/Limite/)
  assert.match(review({kind:'Individuel'}).errors[0],/type de certificat/)
  assert.match(review({members:'Aya;AYA;Ali'}).errors[0],/plusieurs fois/)
  assert.match(review({holders:'Ali'}).metrics['Membres absents du certificat'],/AYA/)
  assert.match(review({registration:'Achevée',registrationRef:'cf-1'}).errors[0],/immatriculation/)
  assert.deepEqual(review({registration:'Achevée',registrationRef:'TF-22'}).errors,[])
  assert.equal(review({opinion:''}).metrics.Cession,'Suspendue')
  assert.match(run('ruralRights',d,{record:{...project,regime:'Urbain'}}).errors[0],/urbain/)
})

test('EX194 et EX195 · opposition ouverte et conciliation partielle maintiennent le blocage malgré un avis',()=>{
  const d={village:'V',boundary:'Reconnue',kind:'Individuel',certificate:'C',members:'A',membersDate:today,holders:'A',
    operator:'B',registration:'En cours',opinion:'Avis 1'}
  for(const objection of ['Ouverte','Accord partiel']){
    const {errors,metrics}=run('ruralRights',{...d,objection})
    assert.match(errors[0],/Opposition/)
    assert.equal(metrics.Cession,'Suspendue')
    if(objection==='Accord partiel')assert.match(metrics.Opposition,/solde en litige/)
  }
  assert.deepEqual(run('ruralRights',{...d,objection:'Résolue'}).errors,[])
})

test('EX186, EX187 et EX188 · ventilation réelle des cultures pendant les saisons qui se chevauchent',()=>{
  const d={operator:'Ali',crop:'Cacao',area:6500,agreement:'A1',start:'2025-12-01',end:'2026-04-01',share:15,rent:7000}
  const prior=[{...d,crop:'Café',area:3500,end:'2026-01-01'},{...d,crop:'Hévéa',area:3000,start:'2026-01-02'}]
  const check=patch=>run('ruralUse',{...d,...patch},{state:{caseFiles:prior.map(details=>({caseType:'ruralUse',linkedId:7,stage:'approved',details}))}})
  const {errors,metrics}=check({})
  assert.deepEqual(errors,[])
  assert.equal(amount(metrics['Surface maximale simultanée']),10000)
  assert.match(metrics['Cultures au début de l’usage'],/CAFÉ.*CACAO/)
  assert.doesNotMatch(metrics['Cultures au début de l’usage'],/HÉVÉA/)
  assert.equal(metrics['Part de récolte'],'15 %')
  assert.equal(amount(metrics['Loyer financier']),7000)
  assert.match(check({area:6501}).errors[0],/simultanées/)
  assert.match(check({start:'2026-04-02'}).errors[0],/inversées/)
  assert.match(check({crop:'Café'}).errors[0],/déjà/)
})

test('EX183, EX189, EX190, EX191, EX192, EX193 et EX200 · seule la dernière version signée visée entre au bordereau',()=>{
  const caseFiles=[]
  const ctx={state:{caseFiles},record:{...project,regime:'Rural'}}
  const add=(caseType,details,stage='approved')=>caseFiles.push({caseType,details,linkedId:7,id:caseFiles.length+1,stage})
  const request={parcel:'P',request:'E1',filed:'2026-01-02',plannedStart:'2026-01-09',plannedEnd:'2026-01-15',neighbors:'Ali; Aya'}
  const pv={request:'E1',visit:'2026-01-03',actors:'Jean: Géomètre',neighbors:'Ali: représenté; Aya: absente',report:'PV-1',version:1,signed:'Oui',
    start:'2026-01-05',end:today,result:'Déclarations recueillies'}
  add('ruralRequest',request)
  const review=patch=>run('ruralInquiry',{...pv,...patch},ctx)
  assert.match(review({visit:'2026-01-01'}).errors[0],/suivre/)
  assert.match(review({actors:'Jean: Géomètre; JEAN: Témoin'}).errors[0],/qualité/)
  assert.match(review({neighbors:'Ali: présent'}).errors[0],/AYA/)
  assert.match(review({neighbors:'Ali: présent; Aya: inconnu'}).errors[0],/présence/)
  pv.neighbors='Ali: représenté; Aya: absent'
  assert.deepEqual(review({}).errors,[])
  add('ruralInquiry',pv)
  assert.match(review({}).errors[0],/version/)
  add('ruralInquiry',{...pv,version:2,report:'PV-2'})
  add('ruralInquiry',{...pv,version:3,report:'PROVISOIRE',signed:'Non'},'review')
  for(const claimant of ['Assa','Aya'])add('ruralClaim',{parcel:'P',claimant,right:'Usage',proof:claimant,filed:today})
  add('urbanDeed',{reference:'ACD-1'})
  const packet=run('ruralPacket',{request:'E1',recipient:'Commission'},ctx)
  assert.deepEqual(packet.errors,[])
  assert.equal(packet.metrics['Procès-verbal signé'],'PV-2 v2')
  assert.equal(packet.metrics['Publicité réelle'],'2026-01-05 au '+today)
  assert.equal(packet.metrics.Qualités,pv.actors)
  assert.equal(packet.metrics.Riverains,pv.neighbors)
  assert.match(packet.metrics['Droits revendiqués sans arbitrage'],/Assa.*Aya/)
  assert.doesNotMatch(JSON.stringify(packet.metrics),/PROVISOIRE|ACD-1|PV-1/)
})

test('EX241, EX252 et EX259 · conserver les codes retirés et les codes enfants réservés sans gonfler les surfaces',()=>{
  const stock=[{...lot,number:'10'},{...lot,id:18,status:'Inactif',number:'1',area:10000}]
  const children={caseType:'lotReferences',linkedId:16,id:20,stage:'approved',
    details:{change:'Projet de division',children:'2:250; A-3:250'}}
  const d={prefix:'A',first:1,count:1,size:300,price:1500000}
  const check=files=>run('lotSeries',d,{state:{lots:stock,caseFiles:files}})
  const result=check([children])
  assert.deepEqual(result.errors,[])
  assert.equal(result.metrics['Codes simulés sans création'],'A-4')
  assert.equal(result.metrics['Stock de l’îlot'],'1')
  assert.equal(result.metrics['Surface restante'].replace(/\s/g,''),'9200m²')
  assert.equal(check([{...children,stage:'archived'}]).metrics['Codes simulés sans création'],'A-2')
  assert.equal(check([{...children,linkedId:900}]).metrics['Codes simulés sans création'],'A-2')
})
test('EX229 et EX230 · refuser un déficit masqué par arrondi et une valorisation hors plage exacte',()=>{
  const data={roads:2000,equipment:1000,green:1000,planned:5500,rate:15000}
  assert.match(run('landBalance',{...data,planned:5500.001}).errors.join(),/centième/)
  assert.match(run('landBalance',{...data,rate:Number.MAX_SAFE_INTEGER}).errors.join(),/plafond/)
  assert.deepEqual(run('landBalance',{...data,roads:2000.01,planned:5499.99}).errors,[])
})
