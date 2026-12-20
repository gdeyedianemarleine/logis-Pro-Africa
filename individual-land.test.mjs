import {test,before,after,mock} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import './public/cases-core.js'
import './public/land-rules.js'
import './public/cases-land.js'
import './public/cases-sales.js'

const today='2028-07-31'
const project={id:7,name:'Lagune',ownerId:27,regime:'Urbain',area:10000,planVersion:'V1',visa:'A',reviewedBy:'Direction'}
const lot={id:12,number:'12',developmentId:7,blockCode:'A',phaseCode:'T1',price:7500000,area:500,usageType:'Commercialisable',status:'Disponible'}
const mandate={ownerId:27,start:'2020-01-01',end:'2099-12-31',commission:5,landRight:'Réservation et vente'}
const state={developments:[project],lots:[lot],mandates:[mandate],caseFiles:[]}
const file=(caseType,details,linkedId=12,id=1,stage='approved')=>({id,caseType,details,linkedId,stage})
const origin={commune:'Dabou',village:'Mopoyem',cadastre:'000512',seller:'Yao',source:'V-15',title:'Titre mère',regime:'Urbain',occupation:'Libre'}
const limits={limit0:'Rivière',limit1:'Ali',limit2:'Indéterminé',limit3:'Yao',former:'Aya',ended:'2026-02-28',current:'Jean',started:'2026-03-01'}
const measure={ha:0,ares:5,ca:0,measured:500,threshold:2,publicArea:0,rate:15000}
const urban={created:'2023-04-01',approval:'DP-4',perimeter:'Zone sud',block:'A',blocks:'A;B',queryDate:today,query:'Q-002',result:'Correspondance',adu:'ADU7',beneficiary:'Aya',applicant:'Aya',lot:'12'}
const deposit={deposit:'DEP-012',filed:'2028-07-01',supplement:'Non demandé',requested:'2028-07-04',expected:today}
const deed={deposit:'DEP1',acd:'Acte présenté',reference:'ACD-12',issued:'2024-02-01',holder:'Awa',area:500,charge:'Aucune',publication:'Dépôt'}
const amount=v=>Number(v.replace(/[^0-9-]/g,''))
function review(type,details,extra={},record){
  const def=caseTools.find(type)
  return caseTools.review(def,details,{today,stage:'approved',id:999,record:record||(def.link==='lots'?lot:project),state:{...state,...extra}})
}
function valid(...args){
  const {errors,metrics}=review(...args)
  assert.deepEqual(errors,[])
  return metrics
}
const refused=(pattern,...args)=>assert.match(review(...args).errors.join(' '),pattern)

let app,server,admin,manager
async function login(login,password,code){
  let cookie=''
  async function req(method,path,body,expected=200){
    const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
      method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)
    })
    const data=await res.json()
    assert.equal(res.status,expected,method+' '+path+' '+(data.error||''))
    if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
    return data
  }
  await req('POST','auth/login',{login,password,code})
  return req
}
before(async()=>{
  mock.timers.enable({apis:['Date'],now:Date.parse(today+'T23:59:59.999Z')})
  const {application}=await import('./server.mjs')
  app=await application(':memory:')
  server=createServer((req,res)=>app.respond(req,res).catch(e=>{
    res.statusCode=e.status||500
    res.end(JSON.stringify({error:e.message}))
  }))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  admin=await login('admin','ImmoVia!2026','IMMO-DEMO-2026')
  manager=await login('agence','EssaiAgence!2026','AGENCE-DEMO-2026')
  await admin('POST','mandates',mandate,201)
})
after(()=>{server?.close();app?.close();mock.timers.reset()})
async function site(name,area=1000){
  const p=await admin('POST','developments',{name,area,ownerId:27,city:'Dabou'},201)
  await admin('PATCH','developments/'+p.id,{planVersion:'V1',regime:'Urbain',sourceRef:'TF-'+p.id,visa:'VISA-1'})
  return (patch={},expected=201)=>admin('POST','lots',{...lot,developmentId:p.id,...patch},expected)
}
async function approve(caseType,linkedId,details){
  const row=await admin('POST','caseFiles',{caseType,linkedId,details,stage:'review',evidence:'PJ'},201)
  return manager('PATCH','caseFiles/'+row.id,{expectedRevision:row.revision,stage:'approved'})
}
function ui(name,data){
  const nodes={},root={querySelector:key=>nodes[key]??={value:'',options:[],selectedOptions:[]}}
  let blob
  const ctx={window:{},document:{getElementById:()=>root,createElement:()=>({click(){}})},URL:{createObjectURL:b=>{blob=b}},Blob,
    el:()=>root,esc:String,money:String,fmtDate:String,icon:String,normalize:v=>v.toLowerCase(),setTimeout(){},
    allows:()=>true,canWrite:()=>false,canExport:()=>true,state:data,today:()=>today,logisLand,caseTools,logisCases,propertyLayout}
  runInNewContext(readFileSync(new URL('./public/'+name+'.js',import.meta.url),'utf8'),ctx)
  return {nodes,window:ctx.window,download:async()=>{await nodes['[data-action=csv]'].onclick();return blob.text()}}
}
function dossiers(entries){
  const {window,nodes}=ui('cases-ui',{...state,caseFiles:entries})
  window.renderCaseFiles()
  return (query,status='')=>{
    nodes.input.value=query
    nodes['[data-status]'].value=status
    nodes.input.oninput()
    return nodes['[data-list]'].innerHTML
  }
}

test('EX141 · un régime indéterminé empêche la réservation malgré le mandat',()=>{
  assert.deepEqual(logisLand.reasons(project,lot,[mandate],today),[])
  assert.match(logisLand.reasons({...project,regime:'Inconnu'},lot,[mandate],today).join(),/Régime/)
})
test('EX142 · le dossier distingue le village de la commune',()=>{
  const m=valid('landOrigin',origin)
  assert.deepEqual([m.Commune,m.Village],['Dabou','Mopoyem'])
})
test('EX144 · export CSV de la référence cadastrale conservée après enregistrement',async()=>{
  const create=await site('Cadastre')
  const saved=await create({cadastralRef:'0000078'})
  const page=ui('gestion',{...state,lots:[saved]})
  page.window.renderGestion('lots')
  assert.match(await page.download(),/;"0000078";/)
})
test('EX145 · doublon IDUFCI entre deux terrains de la même agence',()=>{
  const d={...origin,idufci:'CI-003'}
  refused(/Enquête/,'landOrigin',d,{caseFiles:[file('landOrigin',{...d,idufci:' ci-003 '},8)]})
  valid('landOrigin',d,{caseFiles:[file('landOrigin',d,7)]})
})
test('EX146 · un titre mère ne vaut aucun titre individuel',()=>{
  assert.match(valid('landOrigin',origin)['Portée du titre'],/aucun titre individuel/)
  assert.equal(valid('landOrigin',{...origin,title:'Titre individuel'})['Portée du titre'],'Titre individuel')
})
test('EX147 · acquisition liée à sa source et à son cédant',()=>{
  refused(/source/,'landOrigin',{...origin,source:' '})
  assert.equal(valid('landOrigin',origin)['Pièce source'],'V-15')
})
test('EX148 · succession au lendemain et interruption de détention',()=>{
  valid('landLimits',limits)
  refused(/Rupture/,'landLimits',{...limits,started:'2026-03-02'})
})
test('EX149 · le voisin non identifié reste localisé du côté sud',()=>{
  assert.equal(valid('landLimits',limits)['Voisins indéterminés'],'Sud')
  refused(/Ouest/,'landLimits',{...limits,limit3:''})
})
test('EX150 · occupation constatée et visite réellement effectuée',()=>{
  const d={...origin,occupation:'Occupé'}
  refused(/Visite/,'landOrigin',d)
  refused(/Visite/,'landOrigin',{...d,visit:'2028-08-01'})
  valid('landOrigin',{...d,visit:today})
})
test('EX151 · retrait de la zone publique de la superficie estimée',()=>{
  assert.equal(amount(valid('landMeasure',{...measure,publicArea:125})['Surface estimée hors emprise']),375)
  refused(/Surface/,'landMeasure',{...measure,publicArea:501})
})
test('EX152 · servitude associée au bénéficiaire et au tracé',()=>{
  refused(/bénéficiaire/,'landLimits',{...limits,route:'Nord'})
  const m=valid('landLimits',{...limits,route:'Nord',holder:'Commune'})
  assert.deepEqual([m.Passage,m['Bénéficiaire déclaré']],['Nord','Commune'])
})
test('EX153 · conversion des hectares, ares et centiares',()=>{
  assert.equal(amount(valid('landMeasure',{...measure,ha:1,ares:2,ca:3,measured:10203}).Acte),10203)
  refused(/Surface/,'landMeasure',{...measure,ca:100})
})
test('EX154 · une nouvelle mesure préserve la surface de l’acte',()=>{
  const m=valid('landMeasure',{...measure,measured:498})
  assert.deepEqual([amount(m.Acte),amount(m['Mesure terrain'])],[500,498])
})
test('EX155 · le signe de l’écart terrain sur acte est conservé',()=>{
  assert.equal(valid('landMeasure',{...measure,measured:495})['Écart terrain / acte'],'-1 %')
})
test('EX156 · contrôle de l’écart absolu dans les deux directions',()=>{
  valid('landMeasure',{...measure,measured:490})
  for(const measured of [485,515])refused(/seuil/,'landMeasure',{...measure,measured})
})
test('EX157 · deux cédants concurrents suspendent la vente jusqu’à résolution',async()=>{
  const create=await site('Cédants')
  const row=await create()
  await approve('landOrigin',row.developmentId,origin)
  const second=await admin('POST','caseFiles',{caseType:'landOrigin',linkedId:row.developmentId,stage:'draft',details:{...origin,seller:'Ali'}},201)
  const reserve=expected=>admin('PATCH','lots/'+row.id,{status:'Réservé',clientId:35},expected)
  assert.match((await reserve(409)).error,/Cédants concurrents/)
  await admin('PATCH','caseFiles/'+second.id,{stage:'archived',expectedRevision:second.revision})
  await reserve(200)
})
test('EX158 · la clôture reste séparée de la valorisation du terrain',()=>{
  const m=valid('landMeasure',{...measure,works:350000})
  assert.equal(amount(m.Améliorations),350000)
  assert.equal(amount(m['Valeur du terrain hors emprise']),7500000)
})
test('EX159 · estimation de 500 mètres carrés à 15 000 francs le mètre carré',()=>{
  assert.equal(amount(valid('landMeasure',measure)['Valeur du terrain hors emprise']),7500000)
})
test('EX160 · reconnaissance signalant distinctement les données non vérifiées',()=>{
  const {metrics}=review('landOrigin',{...origin,regime:'Inconnu',title:'Non vérifié',occupation:'À vérifier'})
  assert.equal(metrics.Reconnaissance,'Sans visa interne')
  assert.equal(metrics['Données non vérifiées'],'Régime foncier · Titre · Occupation')
})

test('EX161 · une date de création inconnue exige la revue manuelle',()=>{
  refused(/manuellement/,'urbanCheck',{...urban,created:''})
  valid('urbanCheck',urban)
})
test('EX162 · la référence et le périmètre approuvé figurent sur la fiche',()=>{
  const m=valid('urbanCheck',urban)
  assert.match(m['Copies référencées'],/DP-4/)
  assert.equal(m['Périmètre approuvé'],'Zone sud')
})
test('EX163 · un îlot absent du plan approuvé est exclu des sélections commerciales',()=>{
  const d={...urban,blocks:'AA;B'}
  refused(/absent/,'urbanCheck',d)
  const ctx={caseFiles:[file('urbanCheck',d,12,1,'draft')]}
  assert.ok(prospectSales.available(lot,state,today))
  assert.equal(prospectSales.available(lot,ctx,today),false)
})
test('EX164 · date, requête et résultat de consultation SIGFU sont liés',()=>{
  const m=valid('urbanCheck',urban)
  assert.deepEqual([m['Consultation du'],m['Requête SIGFU'],m.SIGFU],[today,'Q-002','Correspondance'])
})
test('EX165 · une recherche infructueuse ne prouve aucun droit',()=>{
  const r=review('urbanCheck',{...urban,result:'Aucun résultat'})
  assert.match(r.errors.join(),/ne confirme pas/)
  assert.equal(r.metrics['Contrôle documentaire'],'À revoir')
  assert.match(valid('urbanCheck',urban)['Contrôle documentaire'],/sans certification/)
})
test('EX166 · conservation de l’intitulé original de l’attestation',()=>{
  const villageTitle='Attestation villageoise n° 007/A (ancien modèle)'
  assert.equal(review('urbanDeposit',{...deposit,villageTitle}).metrics['Attestation originale'],villageTitle)
})
test('EX167 · rapprochement du bénéficiaire ADU et du déclarant',()=>{
  valid('urbanCheck',{...urban,beneficiary:'AYA '})
  refused(/bénéficiaire ADU/,'urbanCheck',{...urban,applicant:'Yao'})
})
test('EX168 · divergence sur le numéro de lot ADU',()=>{
  refused(/Numéro de lot/,'urbanCheck',{...urban,lot:'12 bis'})
})
test('EX169 · un récépissé de dépôt ne confère pas un ACD délivré',()=>{
  const r=review('urbanDeed',{...deed,acd:'Demande déposée',reference:'',holder:'',issued:''})
  assert.match(r.errors[0],/dépôt seul/)
  assert.equal(r.metrics.ACD,'Demande déposée')
})
test('EX170 · recherche dans le registre par numéro de dépôt',()=>{
  const find=dossiers([file('urbanDeposit',deposit),file('urbanDeposit',{...deposit,deposit:'DEP-099'},12,2)])
  assert.match(find('dep-012'),/data-id="1"/)
  assert.doesNotMatch(find('dep-012'),/data-id="2"/)
  refused(/déjà inscrit/,'urbanDeposit',deposit,{caseFiles:[file('urbanDeposit',deposit)]})
})
test('EX171 · réouverture après rejet d’une pièce administrative',()=>{
  const r=review('urbanDeposit',{...deposit,supplement:'Rejeté',reason:'Plan incomplet'})
  assert.match(r.metrics.Demande,/Rouverte.*Plan incomplet/)
  assert.match(r.errors.join(),/Corrigez/)
})
test('EX172 · examen du titulaire de l’ACD et de la date de délivrance',()=>{
  const m=valid('urbanDeed',deed)
  assert.deepEqual([m['Titulaire déclaré'],m['Date de délivrance']],['Awa','2024-02-01'])
  for(const patch of [{issued:'2028-08-01'},{holder:''}])refused(/ACD à vérifier/,'urbanDeed',{...deed,...patch})
})
test('EX173 · divergence de surface nécessitant un avis documenté',()=>{
  const d={...deed,area:499}
  refused(/Avis requis/,'urbanDeed',d)
  assert.equal(valid('urbanDeed',{...d,opinion:'Avis 8'})['Écart à la fiche'],'-1 m²')
})
test('EX174 · échéance de l’état foncier dans les tâches à traiter',()=>{
  refused(/Prochaine échéance/,'urbanDeposit',deposit)
  const f={...file('urbanDeposit',deposit,12,44,'draft'),nextDate:deposit.expected}
  const find=dossiers([f,{...f,id:45,nextDate:'2028-08-01'}])
  assert.match(find('','due'),/data-id="44".*2028-07-31/)
  assert.doesNotMatch(find('','due'),/data-id="45"/)
})
test('EX175 · une sûreté inscrite suspend le visa',()=>{
  refused(/Charge à lever/,'urbanDeed',{...deed,charge:'Sûreté signalée'})
})
test('EX176 · la mainlevée exige la preuve et son examen',()=>{
  refused(/Charge/,'urbanDeed',{...deed,proof:'R1',charge:'Mainlevée à vérifier'})
  refused(/Charge/,'urbanDeed',{...deed,charge:'Mainlevée vérifiée'})
  valid('urbanDeed',{...deed,charge:'Mainlevée vérifiée',proof:'R1'})
})
test('EX178 · seule la publicité accomplie exige la confirmation du titulaire',()=>{
  assert.equal(valid('urbanDeed',deed).Publicité,'Dépôt')
  refused(/Confirmation/,'urbanDeed',{...deed,publication:'Accomplie'})
  const d={...deed,publication:'Accomplie',newHolder:'Aya',confirmed:today,evidence:'M-2'}
  assert.equal(valid('urbanDeed',d).Publicité,'Accomplie')
})

const agreement={agreement:'C1',contributor:'Aya',obligations:'Apport du terrain',builder:'Entreprise K',tasks:'Voirie',
  inKind:12000000,advance:600000,surveyor:700000,other:90000}
const filing={phase:'T1',version:'V1',reference:'Dépôt 001',filed:'2028-01-05',result:'Déposé'}
const plan={phase:'T1',version:'V1',opinion:'OT-1',result:'Favorable',dispute:'Non',approval:'A1',approvedVersion:'V1',start:'2028-02-01'}
const eligibility={block:'A',frontage:'Double',width:9,minimum:8,use:'Mixte',requested:'Commercial',technical:'Prêt',
  allocation:'Offre publique',start:today,rate:12000,cornerRate:15000}
const division={former:'12',frontage:'Simple façade',change:'Projet de division',commitment:'Non',children:'12 bis:210,25; 12 ter:289,75'}
const subproject={road:2000,facilities:1000,green:1000,area:500,price:15000,share:50,assigned:null}
function simulate(options){
  const {window}=ui('land-simulation',state)
  return window.landSimulation.simulate(project.area,{...subproject,...options})
}
function catalog(){
  const extra={...lot,id:13,number:'13'}
  const data={...state,lots:[lot,extra],caseFiles:[
    file('lotEligibility',eligibility),
    file('lotEligibility',{...eligibility,use:'Résidentiel',requested:'Résidentiel',frontage:'Simple'},13,2),
    file('lotReferences',{former:'A-0009',change:'Renumérotation',frontage:'Double façade'},12,3)
  ]}
  const {nodes,window}=ui('gestion',data)
  window.renderGestion('lots')
  return (filter,value)=>{
    const element=nodes[filter]
    element.value=value
    if(filter==='input')element.oninput({target:element})
    else element.onchange()
    return nodes['.g-results'].innerHTML
  }
}

test('EX221 · convention distinguant les obligations des deux parties',()=>{
  const m=valid('landAgreement',agreement)
  assert.equal(m.Apporteur,'Aya · Apport du terrain')
  assert.equal(m.Aménageur,'Entreprise K · Voirie')
  refused(/parties/,'landAgreement',{...agreement,builder:'AYA'})
})
test('EX223 · une autre tranche ne permet pas de dupliquer le même lot actif',async()=>{
  const create=await site('Tranches')
  const a=await create({phaseCode:'Nord'})
  assert.match((await create({phaseCode:'Sud'},422)).error,/existe déjà/)
  const moved=await manager('PATCH','lots/'+a.id,{phaseCode:'Sud'})
  assert.equal(moved.phaseCode,'Sud')
  assert.equal((await admin('GET','lots')).filter(l=>l.developmentId===a.developmentId).length,1)
})
test('EX224 · variantes de découpage sans mutation du projet ni du stock',()=>{
  const saved=structuredClone(state)
  const first=simulate({})
  const second=simulate({area:300})
  assert.deepEqual([first.count,second.count],[12,20])
  assert.deepEqual(state,saved)
})
test('EX225 · frais du géomètre séparés du budget global des études',()=>{
  const m=valid('landAgreement',agreement)
  assert.equal(amount(m.Géomètre),700000)
  assert.equal(amount(m['Budget des études']),790000)
})
test('EX226 · les voies ne produisent aucun lot à vendre',()=>{
  assert.equal(simulate({road:3000}).sellable,5000)
  assert.equal(logisLand.balance({...project,roadArea:3000},[lot]).residual,6500)
})
test('EX227 · une école affectée à un équipement collectif reste hors catalogue',()=>{
  const school={...lot,usageType:'Équipement collectif',price:0}
  assert.equal(prospectSales.available(school,state,today),false)
  assert.equal(logisLand.balance(project,[school]).yieldPercent,0)
})
test('EX228 · l’API rejette la tarification d’un espace vert',async()=>{
  const create=await site('Parc')
  assert.match((await create({usageType:'Espace vert',price:1},422)).error,/tarification/)
  const green=await create({usageType:'Espace vert',price:0})
  await admin('PATCH','lots/'+green.id,{price:500},422)
})
test('EX229 · le bilan fait ressortir toute surface non affectée',()=>{
  const d={roads:2000,equipment:1000,green:1000,planned:5400,rate:10000}
  const report=review('landBalance',d)
  assert.match(report.errors.join(),/non affectée/)
  assert.equal(report.metrics.Solde,'100 m²')
  valid('landBalance',{...d,planned:5500})
})
test('EX230 · rendement de six mille sur dix mille mètres carrés',()=>{
  assert.equal(simulate({}).yieldPercent,60)
  assert.equal(valid('landBalance',{roads:2000,equipment:1000,green:1000,planned:5500,rate:10000}).Rendement,'60 %')
})
test('EX231 · apport en nature exclu des liquidités pour études',()=>{
  const m=valid('landAgreement',agreement)
  assert.equal(amount(m['Apport en nature']),12000000)
  assert.equal(amount(m.Avance),600000)
  assert.equal(amount(m['Études non couvertes par l’avance']),190000)
})
test('EX233 · dépôt visé immuable même pour le responsable',async()=>{
  const create=await site('Dépôt')
  const row=await create()
  const submitted=await approve('landFiling',row.developmentId,filing)
  await admin('PATCH','caseFiles/'+submitted.id,{stage:'draft',expectedRevision:submitted.revision,details:{...filing,reference:'Autre'}},409)
  assert.deepEqual((await admin('GET','caseFiles/'+submitted.id)).details,filing)
})
test('EX234 · la réserve ouverte reste visible et empêche le visa du plan',()=>{
  const r=review('landPlan',{...plan,reserves:'Élargir la voie'})
  assert.match(r.errors.join(),/réserves/)
  assert.equal(r.metrics['Réserves restantes'],'Élargir la voie')
})
test('EX235 · la décision de rejet et son motif restent consultables après archivage',()=>{
  const d={...filing,result:'Rejeté',decisionDate:today,decision:'D-77',reason:'Plan incomplet'}
  assert.equal(valid('landFiling',d)['Motif de rejet'],'Plan incomplet')
  const entry={...file('landFiling',d,7,77,'archived'),approvedBy:'Direction'}
  assert.match(dossiers([entry])('D-77','archived'),/data-id="77"/)
  refused(/déjà enregistrée/,'landFiling',{...d,result:'Accepté',reason:''},{caseFiles:[entry]})
})
test('EX236 · un plan rectificatif liste les lots impactés',()=>{
  const d={...plan,previous:'V0'}
  refused(/lots impactés/,'landPlan',d)
  assert.equal(valid('landPlan',{...d,impacted:'A/12 ; B/11'})['Lots impactés'],'A/12 ; B/11')
})
test('EX237 · une décision antérieure ou discordante ne valide pas la nouvelle version',()=>{
  refused(/approbation/,'landPlan',{...plan,approvedVersion:'V0'})
  const ctx={caseFiles:[file('landFiling',{...filing,result:'Accepté',decision:'A1',decisionDate:'2028-01-31'},7)]}
  valid('landPlan',plan,ctx)
  refused(/concordante/,'landPlan',{...plan,approval:'AR-0'},ctx)
})
test('EX238 · unicité du plan actif par tranche, bornes de dates incluses',()=>{
  const ctx={caseFiles:[file('landPlan',{...plan,end:'2028-05-01'},7)]}
  refused(/couvre déjà/,'landPlan',{...plan,start:'2028-05-01'},ctx)
  valid('landPlan',{...plan,start:'2028-05-02',version:'V2',approvedVersion:'V2'},ctx)
})
test('EX239 · une tranche litigieuse ne bloque pas la réservation sur une autre tranche',async()=>{
  const create=await site('Tranches litigieuses')
  const a=await create(),b=await create({number:'13',phaseCode:'T2'})
  await admin('POST','caseFiles',{caseType:'landPlan',linkedId:a.developmentId,details:{...plan,dispute:'Oui'},stage:'draft'},201)
  const reserve=(l,expected)=>manager('PATCH','lots/'+l.id,{status:'Réservé',clientId:35},expected)
  assert.match((await reserve(a,409)).error,/Litige sur la tranche/)
  assert.equal((await reserve(b,200)).status,'Réservé')
})
test('EX241 · les codes réservés et numéros existants sont sautés',()=>{
  const d={prefix:'A',first:10,skip:'A-11;A-14',count:3,size:100,price:100}
  assert.equal(valid('lotSeries',d)['Codes simulés sans création'],'A-10, A-13, A-15')
})
test('EX245 · numéros ordinaire, bis et ter distincts dans un même îlot',async()=>{
  const create=await site('Suffixes',1500)
  const numbers=['12','12 bis','12 ter']
  const saved=[]
  for(const number of numbers)saved.push(await create({number}))
  assert.deepEqual(saved.map(l=>l.number),numbers)
  assert.equal(new Set(saved.map(l=>l.id)).size,3)
  assert.match((await create({number:' 12   BIS '},422)).error,/existe déjà/)
})
test('EX246 · le filtre des façades doubles restitue uniquement les lots d’angle visés',()=>{
  const html=catalog()('[data-frontage]','Double')
  assert.match(html,/data-id="12"/)
  assert.doesNotMatch(html,/data-id="13"/)
})
test('EX247 · seuil de largeur utile inclus et largeur inférieure signalée',()=>{
  refused(/Largeur/,'lotEligibility',{...eligibility,width:7.99})
  valid('lotEligibility',{...eligibility,width:8})
})
test('EX248 · la recherche commerciale admet un usage mixte et écarte le résidentiel exclusif',()=>{
  const html=catalog()('[data-use]','Commercial')
  assert.match(html,/data-id="12"/)
  assert.doesNotMatch(html,/data-id="13"/)
})
test('EX249 · l’affectation de compensation bloque même une option publique sans fonds',()=>{
  const option={reference:'O1',buyer:35,kind:'Option',expires:today,received:0}
  const ctx={contacts:[{id:35}],caseFiles:[file('optionPolicy',{limit:2,duration:5,threshold:10},7)]}
  valid('salesOption',option,ctx)
  ctx.caseFiles.push(file('lotEligibility',{...eligibility,allocation:'Compensation',partner:'Village'},12,2))
  refused(/Compensation/,'salesOption',option,ctx)
  assert.equal(prospectSales.available(lot,ctx,today),false)
})
test('EX250 · deux affectations partenaires ne peuvent se chevaucher',()=>{
  const d={...eligibility,allocation:'Partenaire',partner:'A'}
  const ctx={caseFiles:[file('lotEligibility',{...d,end:today})]}
  refused(/affectation existe/,'lotEligibility',{...d,partner:'B'},ctx)
  valid('lotEligibility',{...d,partner:'B',start:'2028-08-01'},ctx)
})
test('EX251 · l’ancien numéro renvoie à la ligne du nouveau lot',()=>{
  const html=catalog()('input','a-0009')
  assert.match(html,/data-id="12"/)
  assert.doesNotMatch(html,/data-id="13"/)
})
test('EX252 · division visée et exécutée une fois, filiation et stock recalculé',async()=>{
  const create=await site('Division',500)
  const parent=await create({idufci:'ID-DIV',cadastralRef:'00027'})
  const dossier=await approve('lotReferences',parent.id,division)
  assert.equal((await admin('GET','lots/'+parent.id)).status,'Disponible')
  const execute=()=>manager('POST','case-executions/'+dossier.id,{confirmation:String(dossier.id),expectedRevision:dossier.revision})
  const {execution}=await execute()
  assert.deepEqual((await execute()).execution,execution)
  const history=await admin('GET','lots/'+parent.id)
  assert.equal(history.status,'Inactif')
  assert.deepEqual(history.childIds,execution.result.childIds)
  const children=(await admin('GET','lots')).filter(l=>l.parentLotId===parent.id)
  assert.deepEqual(children.map(l=>[l.number,l.area]),[['12 bis',210.25],['12 ter',289.75]])
  assert.ok(children.every(l=>l.freeze==='Technique'&&!l.price&&!l.idufci&&!l.cadastralRef))
  assert.equal(logisLand.balance({area:500},[history,...children]).residual,0)
  await admin('DELETE','lots/'+parent.id,undefined,409)
  await admin('DELETE','lots/'+children[0].id,undefined,409)
  const rows=(await admin('GET','stock-at?date='+today)).rows.filter(l=>l.developmentId===parent.developmentId)
  assert.deepEqual(rows.map(l=>l.number).sort(),['12 bis','12 ter'])
})
test('Division refusée après visa si un numéro est repris ou si le plan change',async()=>{
  for(const situation of ['conflit','plan']){
    const create=await site('Bascule '+situation)
    const parent=await create()
    const approved=await approve('lotReferences',parent.id,division)
    if(situation==='conflit')await create({number:'12 ter'})
    else await admin('PATCH','developments/'+parent.developmentId,{planVersion:'V2'})
    const failed=await manager('POST','case-executions/'+approved.id,
      {confirmation:String(approved.id),expectedRevision:approved.revision},409)
    assert.match(failed.error,situation==='conflit'?/indisponible/:/modifié/)
    const lots=(await admin('GET','lots')).filter(l=>l.developmentId===parent.developmentId)
    assert.equal(lots.find(x=>x.id===parent.id).status,'Disponible')
    assert.ok(!lots.some(l=>l.parentLotId||l.number==='12 bis'))
    assert.equal((await admin('GET','caseFiles/'+approved.id)).execution,undefined)
  }
})
test('EX253 · regroupement rapproché à la somme des lots sources',()=>{
  const d={action:'Regroupement',others:'13',output:'800',promise:'Non'}
  const ctx={lots:[lot,{...lot,id:13,number:'13',area:300}]}
  assert.equal(valid('lotRework',d,ctx).Écart,'0 m²')
  refused(/concordent/,'lotRework',{...d,output:'799,99'},ctx)
})
test('EX254 · une promesse en cours empêche la division malgré une déclaration contraire',()=>{
  refused(/promesse/,'lotReferences',division,{caseFiles:[file('deedClosing',{promise:'P1'},12,10,'review')]})
  refused(/engagé/,'lotReferences',division,{}, {...lot,status:'Réservé'})
})
test('EX255 · le gel technique empêche la vente d’un lot commercialement libre',async()=>{
  const create=await site('Gel')
  const row=await create({freeze:'Technique'})
  assert.equal(row.status,'Disponible')
  const result=await manager('PATCH','lots/'+row.id,{status:'Vendu',reference:'TF1',clientId:35},409)
  assert.match(result.error,/Gel/)
})
test('EX256 · priorité du tarif double façade sur le tarif de base',()=>{
  assert.equal(amount(valid('lotEligibility',eligibility)['Prix estimé']),7500000)
  assert.equal(amount(valid('lotEligibility',{...eligibility,frontage:'Simple'})['Prix estimé']),6000000)
})
test('EX260 · vente du lendemain sans réécriture de la clôture de la veille',async()=>{
  const create=await site('Clôture')
  const row=await create()
  const at=async date=>(await admin('GET','stock-at?date='+date)).rows.find(l=>l.developmentId===row.developmentId)
  const before=await at(today)
  assert.equal(before.status,'Disponible')
  mock.timers.tick(1)
  await manager('PATCH','lots/'+row.id,{status:'Vendu',reference:'TF17',clientId:35})
  assert.equal((await at('2028-08-01')).status,'Vendu')
  assert.deepEqual(await at(today),before)
})

const rural={...project,regime:'Rural'}
const rights={village:'Abiaté',boundary:'Reconnue',kind:'Collectif',certificate:'CF-012',group:'Groupe AG',
  members:'Awa; Ali',membersDate:'2026-02-10',holders:'Ali; Awa',operator:'Mariam',objection:'Aucune',
  registration:'Non engagée',opinion:'Avis 1'}
const right=(patch={})=>review('ruralRights',{...rights,...patch},{},rural)
const use={operator:'Mariam',crop:'Café',area:3000,agreement:'C-1',start:'2028-04-01',end:'2028-09-30',share:20,rent:50000}
const request={request:'R-1',parcel:'P-139',filed:'2028-01-10',plannedStart:'2028-04-01',plannedEnd:'2028-05-01',neighbors:'Awa; Ali'}
const inquiry={request:'R-1',visit:'2028-02-01',actors:'Koffi : Géomètre; Awa : Témoin',neighbors:'Awa : présent; Ali : représenté',
  report:'PV47',version:1,signed:'Oui',start:'2028-04-03',end:'2028-05-03',result:'Rapport déposé'}
const requestFile=file('ruralRequest',request,7)
const pv=(patch={})=>review('ruralInquiry',{...inquiry,...patch},{caseFiles:[requestFile]},rural)

test('EX181 · plusieurs membres autorisés pour le collectif seulement',()=>{
  assert.deepEqual(right().errors,[])
  assert.match(right({kind:'Individuel'}).errors.join(),/type de certificat/)
  assert.deepEqual(right({kind:'Individuel',members:'Ali',holders:'Ali'}).errors,[])
})
test('EX182 · groupement et liste nominative arrêtée à date',()=>{
  assert.equal(right().metrics['Demandeurs au 2026-02-10'],'Groupe AG · Awa; Ali')
  assert.match(right({membersDate:'2028-08-01'}).errors.join(),/liste datée/)
})
test('EX183 · revendications concurrentes affichées sans attribution automatique',()=>{
  const first={parcel:'P-139',claimant:'Marie',right:'Usage',proof:'PJ1',filed:today}
  const other={...first,claimant:'Charles',right:'Propriété',proof:'PJ2'}
  const m=valid('ruralClaim',other,{caseFiles:[file('ruralClaim',first,7)]},rural)
  assert.match(m['Déclarations sans arbitrage'],/Marie.*Usage.*PJ1.*Charles.*Propriété.*PJ2/)
  assert.equal(rural.ownerId,27)
})
test('EX184 · limite incertaine signalée avec le territoire villageois',()=>{
  const r=right({boundary:'Incertaine'})
  assert.match(r.errors.join(),/Limite/)
  assert.equal(r.metrics.Territoire,'Abiaté · Incertaine')
})
test('EX185 · l’exploitant n’est pas ajouté aux titulaires',()=>{
  const m=right().metrics
  assert.equal(m.Exploitant,'Mariam')
  assert.equal(m['Titulaires déclarés'],'Ali; Awa')
  assert.equal(rural.ownerId,27)
})
test('EX186 · ventilation des cultures associées par espèce',()=>{
  const ctx={caseFiles:[file('ruralUse',{...use,crop:'Cacao',area:2200},7)]}
  const m=valid('ruralUse',use,ctx,rural)
  assert.match(m['Cultures au début de l’usage'].replace(/\s/g,''),/CACAO·2200m²;CAFÉ·3000m²/)
  assert.equal(amount(m['Surface maximale simultanée']),5200)
  refused(/simultanées/,'ruralUse',{...use,area:7900},ctx,rural)
})
test('EX187 · bornes du droit saisonnier et rejet des dates inversées',()=>{
  assert.equal(valid('ruralUse',use,{},rural)['Période d’usage'],'2028-04-01 au 2028-09-30')
  refused(/inversées/,'ruralUse',{...use,start:'2028-10-01'},{},rural)
})
test('EX188 · le loyer ne varie pas avec la quotité de récolte',()=>{
  for(const share of [0,25,100]){
    const m=valid('ruralUse',{...use,share},{},rural)
    assert.equal(m['Part de récolte'],share+' %')
    assert.equal(amount(m['Loyer financier']),50000)
  }
})
test('EX189 · référence de demande visée obligatoire avant reconnaissance et résultat',()=>{
  refused(/demande/,'ruralInquiry',inquiry,{},rural)
  assert.match(pv({visit:'2028-01-09'}).errors.join(),/suivre la demande/)
  assert.deepEqual(pv().errors,[])
})
test('EX190 · chaque intervenant conserve sa qualité',()=>{
  assert.equal(pv().metrics['Intervenants et qualités'],inquiry.actors)
  assert.match(pv({actors:'Koffi : Géomètre; Awa'}).errors.join(),/qualité/)
})
test('EX191 · tous les riverains convoqués ont une présence explicite',()=>{
  assert.match(pv({neighbors:'Awa : présent'}).errors.join(),/ALI/)
  assert.equal(pv().metrics['Présence des riverains'],inquiry.neighbors)
})
test('EX192 · un procès-verbal non signé ne peut recevoir de visa',()=>{
  const r=pv({signed:'Non',result:''})
  assert.match(r.metrics['Procès-verbal'],/provisoire/)
  assert.match(r.errors.join(),/non signé/)
  refused(/nouvelle version/,'ruralInquiry',inquiry,{caseFiles:[requestFile,file('ruralInquiry',inquiry,7,2)]},rural)
})
test('EX193 · dates de publicité réelles prioritaires sur le calendrier initial',()=>{
  assert.equal(pv({start:'',end:'',result:''}).metrics.Publicité,'Prévue du 2028-04-01 au 2028-05-01')
  assert.equal(pv().metrics.Publicité,'2028-04-03 au 2028-05-03')
  assert.match(pv({end:''}).errors.join(),/publicité réelle/)
})
test('EX194 · une opposition ouverte suspend la cession malgré l’avis',()=>{
  const r=right({objection:'Ouverte'})
  assert.match(r.errors.join(),/Opposition/)
  assert.equal(r.metrics.Cession,'Suspendue')
})
test('EX195 · une conciliation partielle laisse un solde en litige',()=>{
  const r=right({objection:'Accord partiel'})
  assert.match(r.metrics.Opposition,/solde en litige/)
  assert.equal(r.metrics.Cession,'Suspendue')
  assert.deepEqual(right({objection:'Résolue'}).errors,[])
})
test('EX196 · le certificat rural reste identifié séparément des titres urbains',()=>{
  const m=right().metrics
  assert.equal(m['Certificat rural'],'Collectif')
  assert.equal(m['Référence du certificat'],'CF-012')
  assert.doesNotMatch(JSON.stringify(m),/ACD/)
  refused(/urbain/,'ruralRights',rights)
})
test('EX197 · vérification nominative du membre omis',()=>{
  const r=right({holders:'Awa'})
  assert.equal(r.metrics['Membres absents du certificat'],'ALI')
  assert.match(r.errors.join(),/Vérifiez les demandeurs/)
})
test('EX198 · immatriculation achevée seulement sur référence indépendante',()=>{
  assert.equal(right().metrics['Immatriculation distincte'],'Non engagée')
  assert.match(right({registration:'Achevée',registrationRef:'cf-012'}).errors.join(),/distincte/)
  assert.equal(right({registration:'Achevée',registrationRef:'TF-1'}).metrics['Immatriculation distincte'],'Achevée · TF-1')
})
test('EX200 · le bordereau rural exclut les pièces urbaines et les autres parcelles',()=>{
  const caseFiles=[requestFile,file('ruralInquiry',inquiry,7,2),file('urbanDeed',deed,7,3),
    file('ruralClaim',{parcel:'P-999',claimant:'Tiers',proof:'AUTRE'},7,4)]
  const m=valid('ruralPacket',{request:'R-1',recipient:'Commission villageoise'},{caseFiles},rural)
  assert.equal(m['Procès-verbal signé'],'PV47 v1')
  assert.equal(m.Destinataire,'Commission villageoise')
  assert.doesNotMatch(JSON.stringify(m),/ACD|Tiers|AUTRE/)
})

test('Régression EX254 · une division ne fait pas disparaître une affectation future déjà visée',async()=>{
  const create=await site('Protection des attributions futures')
  const parent=await create()
  const other=await create({number:'13'})
  const assignment=await approve('lotEligibility',parent.id,{...eligibility,
    allocation:'Partenaire',partner:'Partenaire K',start:'2028-10-01',end:'2028-12-31'})
  const submit=expected=>admin('POST','caseFiles',{caseType:'lotReferences',linkedId:parent.id,
    stage:'review',details:division,evidence:'Plan 7'},expected)
  assert.match((await submit(422)).error,/affectation|blocage/i)
  await manager('PATCH','lots/'+parent.id,{status:'Vendu',clientId:35,reference:'ACT-1'},409)
  assert.equal((await manager('PATCH','lots/'+other.id,{status:'Réservé',clientId:35})).status,'Réservé')
  assert.equal((await admin('GET','lots/'+parent.id)).status,'Disponible')
  await admin('PATCH','caseFiles/'+assignment.id,{stage:'archived',closure:'Résiliation AV-9',expectedRevision:assignment.revision})
  await submit(201)
})

test('Régression EX250 · une division approuvée bloque une nouvelle attribution au parent',async()=>{
  const create=await site('Protection des divisions')
  const parent=await create()
  await approve('lotReferences',parent.id,division)
  const result=await admin('POST','caseFiles',{caseType:'lotEligibility',linkedId:parent.id,stage:'review',
    evidence:'CONV-9',details:{...eligibility,allocation:'Compensation',partner:'Village K',start:'2028-10-01'}},422)
  assert.match(result.error,/division/i)
})

test('Régression EX252 · relecture des affectations au moment d’exécuter une ancienne division visée',async()=>{
  const future=file('lotEligibility',{...eligibility,allocation:'Compensation',partner:'Famille A',start:'2028-10-01'})
  const {applyLotDivision}=await import('./lot-division.mjs')
  const old={...file('lotReferences',division,lot.id,77),evidence:'PV-7',approvedBy:'Awa',preparedBy:'Paul'}
  const writes=[]
  assert.throws(()=>applyLotDivision(old,{
    actor:'Direction',role:'manager',userId:42,today,
    get:(kind,id)=>kind==='lots'&&id===lot.id?lot:old,
    list:kind=>kind==='lots'?[lot]:[old,future],
    check:(ok,message)=>{if(!ok)throw Error(message)},
    update:()=>writes.push('update'),mutate:()=>writes.push('mutate')
  }),/blocage|affectation/i)
  assert.deepEqual(writes,[])
  refused(/blocage|affectation/i,'lotReferences',division,{caseFiles:[{...future,details:{...future.details,start:'2028-07-01',end:today}}]})
  const expired={...future,details:{...future.details,start:'2028-05-01',end:'2028-07-30'}}
  valid('lotReferences',division,{caseFiles:[expired]})
  valid('lotReferences',division,{caseFiles:[{...future,stage:'archived'}]})
  valid('lotReferences',division,{caseFiles:[{...future,linkedId:13}]})
  valid('lotReferences',division,{caseFiles:[{...future,details:{...eligibility,start:'2028-10-01'}}]})
})
