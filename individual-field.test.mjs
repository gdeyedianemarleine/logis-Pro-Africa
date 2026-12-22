import './public/service-plan.js'
// Tests indépendants des règles de terrain et de confidentialité.
// Les échanges API passent par l’application en mémoire, sans port ni données de production.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Readable} from 'node:stream'
import {runInNewContext} from 'node:vm'
import {application} from './server.mjs'
import polygonClipping from './public/polygon-clipping.min.js'
globalThis.polygonClipping=polygonClipping
await import('./public/survey.js')

const today='2024-01-01'
const record={id:11,area:500,role:'Propriétaire'}
const lots=[{id:3,developmentId:11,blockCode:'A',number:'07',area:300},
  {id:2,developmentId:11,blockCode:'B',number:'07',area:600},
  {id:1,developmentId:22,blockCode:'B',number:'08',area:400}]
const file=(caseType,details,id=7,linkedId=11)=>({id,caseType,details,linkedId,stage:'approved'})
const review=(type,data,{state={},files=[],stage='approved',...context}={})=>
  caseTools.review(caseTools.find(type),data,{record,today,id:999,stage,state:{lots,caseFiles:files,...state},...context})
const ok=(...args)=>{
  const r=review(...args)
  assert.deepEqual(r.errors,[])
  return r.metrics
}
const bad=(regex,...args)=>assert.match(review(...args).errors.join(' '),regex)
const n=v=>Number(v.replace(/[^\d-]/g,''))
const read=name=>readFileSync(new URL('./public/'+name,import.meta.url),'utf8')

test('EX481 · le contrôle distingue un registre absent, une pièce inattendue et les lignes manquantes',()=>{
  const inventory={expected:'contacts.json;lots.json',found:'LOTS.JSON, archive.json',rows:40,imported:24,duplicates:3,quarantine:2}
  const out=ok('migrationInventory',inventory,{stage:'review'})
  assert.equal(out['Fichiers absents'],'CONTACTS.JSON')
  assert.equal(out['Non attendus'],'ARCHIVE.JSON')
  assert.equal(out['Lignes non rapprochées'],'11')
  bad(/Rapprochez/,'migrationInventory',inventory)
  bad(/dépasse/,'migrationInventory',{...inventory,imported:36},{stage:'review'})
  ok('migrationInventory',{...inventory,found:inventory.expected,imported:37,quarantine:0})
})

const owner={registry:'Lotissements-2020',legacy:'00007',matches:1,matchProof:'Référence vérifiée'}
test('EX482 · retrouver le dossier déjà repris après archivage sans confondre 00007 et 7',()=>{
  const original={...file('legacyOwner',owner,31,88),stage:'archived',approvedBy:'Direction'}
  const files=[original]
  const r=review('legacyOwner',{...owner,registry:'lotissements-2020'},{files})
  assert.equal(r.metrics['Contact cible'],'88')
  assert.match(r.errors.join(),/déjà/)
  assert.equal(ok('legacyOwner',{...owner,legacy:'7'},{files})['Contact cible'],'11')
  ok('legacyOwner',{...owner,registry:'Autre registre'},{files})
  ok('legacyOwner',owner,{files:[{...original,approvedBy:null}]})
})

test('EX484 · les ambiguïtés restent isolées même avec une preuve déclarée vérifiée',()=>{
  for(const details of [{...owner,matches:0},{...owner,matches:3},{...owner,matchProof:'À examiner'}]){
    const result=ok('legacyOwner',details,{stage:'review'})
    assert.equal(result.Statut,'Quarantaine')
    assert.equal(result['Contact cible'],'Non attribué')
    bad(/unique/,'legacyOwner',details)
  }
  bad(/propriétaire/,'legacyOwner',owner,{record:{id:5,role:'Locataire'}})
})

test('EX497 · horizon de 90 jours sur année bissextile, promesses hors solde et anticipation déduite',()=>{
  const lease={id:2,start:'2023-12-01',end:'2024-06-01',rent:80000,dueDay:28}
  const state={leases:[lease],payments:[{leaseId:2,month:'2024-02',date:'2023-12-29',amount:10000}],
    recoveries:['2023-12-31',today,'2024-03-30','2024-03-31'].map(promisedDate=>({status:'Promesse',promisedDate,promisedAmount:6000}))}
  const forecast=ok('rentForecast',{start:today},{state})
  assert.equal(forecast['Fin incluse'],'2024-03-30')
  assert.equal(n(forecast['Promesses distinctes, non additionnées']),12000)
  assert.equal(n(forecast['Reste prévisionnel']),230000)
  state.recoveries=[]
  assert.equal(ok('rentForecast',{start:today},{state})['Reste prévisionnel'],forecast['Reste prévisionnel'])
})

test('EX498 · comparer les antennes sur exactement les mêmes dates et le même secteur',()=>{
  const files=[]
  for(const [entity,base] of [['A',5],['B',8]]){
    for(const [date,amount,sector='Ouest'] of [['2023-12-31',91],[today,base],['2024-01-02',base+1],['2024-01-03',92],[today,99,'Est']])
      files.push(file('branchActivity',{entity,date,amount,sector},files.length+1))
  }
  const range={a:'B',b:'A',start:today,end:'2024-01-02',sector:'Ouest'}
  const r=ok('branchComparison',range,{files})
  assert.equal(n(r.A),17)
  assert.equal(n(r.B),11)
  assert.equal(n(r['Écart A − B']),6)
  assert.equal(n(ok('branchComparison',{...range,end:today},{files}).A),8)
  bad(/Aucun relevé/,'branchComparison',{...range,sector:'Sud'},{files})
})

test('EX499 · le CSV exporté ne contient ni nom, ni téléphone, ni libellé de secteur libre',async()=>{
  const secret='Ndri PRIVÉ 0700559933'
  const nodes={}
  const root={querySelector:s=>nodes[s]??={value:''}}
  let output,download
  const rows=['approved','review','draft'].map((stage,i)=>({...file('legacyOwner',owner,i+3),stage,
    reviewSector:i?'Autre':secret,assignee:secret,evidence:secret}))
  const context={window:{},el:()=>root,document:{getElementById:()=>root,createElement:()=>({click(){download=this.download}})},
    Blob,URL:{createObjectURL:blob=>{output=blob;return 'blob:local'}},setTimeout(){},
    servicePlans:globalThis.servicePlans,state:{caseFiles:rows,contacts:[{id:11,name:secret}]},caseTools,logisCases,esc:String,today:()=>today,canWrite:()=>true,canExport:()=>true}
  runInNewContext(read('cases-ui.js'),context)
  context.window.renderCaseFiles()
  nodes['[data-sector]'].value=secret.toUpperCase()
  nodes['[data-stats]'].onclick()
  const csv=await output.text()
  assert.equal(csv.split('\r\n').length,26)
  assert.match(csv,/Reprise, synchronisation et tableaux de bord;0;0;1;0/)
  assert.doesNotMatch(csv+download,/Ndri|PRIVÉ|0700559933|00007|Autre/i)
})

// Un relevé projeté est exprimé en mètres. Les imports de fichiers utilisent WGS84.
const survey=globalThis.surveyTools
const geo=ring=>JSON.stringify({type:'Feature',properties:{name:'Nom privé'},geometry:{type:'Polygon',coordinates:[ring]}})
const wgs=[[-4,5],[-3.999,5],[-3.999,5.001],[-4,5.001],[-4,5]]
const rect='A 0 0; B 20 0; C 20 25; D 0 25'
function plot(text=rect){
  const data=survey.blank()
  survey.addMetric(data,'parent','LOCAL M',text)
  return data
}
const svg=(data,anonymous=false)=>survey.renderSvg(survey.model(data),data,{date:today,anonymous})

test('EX201 · doubler l’incertitude du GPS double le rayon dessiné à emprise constante',()=>{
  const data=survey.blank()
  survey.assignGeometry(data,'parent',[wgs])
  const radius=accuracy=>{
    data.gps=survey.gpsFix({accuracy,longitude:-4,latitude:5},today)
    return Number(svg(data).match(/r="([^"]+)" fill="#0270ff22"/)[1])
  }
  const small=radius(3.25)
  assert.ok(small>0)
  assert.equal(radius(6.5),small*2)
  for(const invalid of [-1,Infinity,NaN])assert.throws(()=>radius(invalid),/précision/)
})

test('EX202 · une projection absente ou incohérente laisse le relevé original intact',()=>{
  const d=survey.blank()
  assert.throws(()=>survey.addMetric(d,'parent','',rect),/obligatoire/)
  assert.equal(d.rings.length,0)
  survey.addMetric(d,'parent','EPSG:32629',rect)
  const before=structuredClone(d)
  assert.throws(()=>survey.addMetric(d,'plots','EPSG:32630',rect),/mélangez/)
  assert.deepEqual(d,before)
})

test('EX203 · un anneau ouvert parmi deux polygones est écarté sans refermeture silencieuse',()=>{
  const json={type:'FeatureCollection',features:[JSON.parse(geo(wgs.slice(0,-1))),JSON.parse(geo(wgs))]}
  const r=survey.readFile(JSON.stringify(json))
  assert.match(r.errors.join(),/non fermé/)
  assert.deepEqual(r.shapes,[wgs])
})

test('EX205 · les coordonnées sources demeurent exactes après projection locale et dessin',()=>{
  const d=survey.blank()
  survey.assignGeometry(d,'parent',survey.readFile(geo(wgs)).shapes)
  const v=survey.model(d)
  assert.deepEqual(v.rings[0][0],[0,0])
  assert.ok(v.rings[0][1][0]>110)
  assert.ok(svg(d).includes('<path'))
  assert.deepEqual(d.rings,[wgs])
  v.rings[0][0][0]=17
  assert.deepEqual(d.rings[0][0],[-4,5])
})

test('EX206 · hors zone, un refus interrompt la capture sans permutation automatique',()=>{
  const swapped={longitude:5,latitude:-4,accuracy:4}
  let calls=0
  assert.equal(survey.gpsFix(swapped,today,message=>{calls++;assert.match(message,/longitude, latitude/);return false}),null)
  assert.deepEqual(survey.gpsFix(swapped,today,()=>true).point,[5,-4])
  assert.deepEqual(survey.gpsFix({longitude:-4,latitude:5,accuracy:4},today,()=>{calls++}).point,[-4,5])
  assert.equal(calls,1)
})

test('EX207 · unicité des codes sur le terrain et ses lots indépendamment de la casse',()=>{
  const d=plot()
  assert.throws(()=>survey.addMetric(d,'plots','LOCAL M','a 3 4; X 4 4; Y 4 5'),/existe déjà/)
  assert.throws(()=>plot('A01 0 0; a01 1 0; A03 1 1'),/même code/)
  survey.addMetric(d,'plots','LOCAL M','A01 3 4; A02 4 4; A03 4 5')
  assert.equal(new Set(d.codes.flat()).size,7)
})

test('EX208 · longueur de chaque côté et retour à la première borne, en mètres',()=>{
  const points='T1 0 0; T2 3 0; T3 3 4'
  assert.deepEqual(survey.sides(plot(points).rings[0]),[3,4,5])
  const r=ok('landSurvey',{points,crs:'UTM 30N',accuracy:1,source:'Relevé professionnel',visa:'V'})
  assert.equal(r.Côtés,'T1–T2 · 3 m / T2–T3 · 4 m / T3–T1 · 5 m')
})

test('EX209 · un rectangle décalé en coordonnées UTM donne 500 m² dans les deux sens',()=>{
  const lines=['N 313000 614025','E 313020 614025','S 313020 614000','O 313000 614000']
  for(const order of [lines,[...lines].reverse()]){
    const d=survey.blank()
    survey.addMetric(d,'parent','UTM 30N',order.join(';'))
    assert.equal(survey.model(d).analysis.area,500)
  }
})

test('EX210 · papillon irrégulier à aire algébrique non nulle refusé',()=>{
  assert.throws(()=>plot('A 0 0; B 11 9; C 0 9; D 3 0'),/croisé/)
})

test('EX212 · une saillie triangulaire est mesurée, le lot strictement inclus est ignoré',()=>{
  const d=plot()
  survey.addMetric(d,'plots','LOCAL M','E 15 0;F 25 5;G 15 10')
  survey.addMetric(d,'plots','LOCAL M','H 1 1;I 2 1;J 1 2')
  const x=survey.model(d).analysis
  assert.equal(x.outside.length,1)
  assert.equal(x.outside[0].index,0)
  assert.equal(x.outside[0].area,12.5)
  assert.match(svg(d),/#ca8dec/)
})

test('EX213 · deux lots séparés laissent apparaître une bande centrale non classée de 50 m²',()=>{
  const d=plot()
  survey.addMetric(d,'plots','LOCAL M','E 0 0;F 9 0;G 9 25;H 0 25')
  survey.addMetric(d,'plots','LOCAL M','I 11 0;J 20 0;K 20 25;L 11 25')
  assert.equal(survey.model(d).analysis.unassigned,50)
  assert.match(svg(d),/fill="#fee9ac" d="M/)
})

test('EX214 · le cliché ne se propage pas aux autres bornes et le sommet de fermeture est exclu',()=>{
  const d=plot(), jpeg='data:image/jpeg;base64,/9j/2Q=='
  survey.attachPhoto(d,'0-2',jpeg)
  assert.deepEqual(d.markers,{'0-2':{photo:jpeg}})
  assert.throws(()=>survey.attachPhoto(d,'0-4',jpeg),/borne/)
  assert.throws(()=>survey.attachPhoto(d,'0-2','data:text/html;base64,YQ=='),/compression/)
  assert.equal(d.markers['0-2'].photo,jpeg)
})

test('EX215 · la réimplantation clôt uniquement la tâche de la borne choisie',()=>{
  const d=plot()
  for(const key of ['0-1','0-3'])survey.toggleMissing(d,key,today)
  assert.deepEqual(survey.tasks(d),['0-1','0-3'])
  assert.equal(d.markers['0-3'].taskDate,today)
  survey.toggleMissing(d,'0-1','2024-01-05')
  assert.deepEqual(survey.tasks(d),['0-3'])
  assert.equal(d.markers['0-1'].taskDate,undefined)
})

test('EX216 · une translation de trois puis quatre mètres produit un seul écart de cinq mètres',()=>{
  const d=plot()
  survey.addMetric(d,'compare','LOCAL M',rect.replace('20 25','23 29'))
  assert.deepEqual(survey.changes(d).map(x=>x.meters),[0,0,5,0])
  assert.deepEqual(survey.changes(d)[2].previous,[20,25])
})

test('EX217 · une précision élevée ne dispense pas la capture mobile du visa professionnel',()=>{
  const draft={source:'Capture mobile',accuracy:0.001,crs:'LOCAL M',points:rect}
  bad(/indicatif.*visa/,'landSurvey',draft)
  bad(/indicatif.*visa/,'landSurvey',{...draft,visa:'   '})
  assert.equal(ok('landSurvey',{...draft,visa:'Visa du géomètre'})['Aire projetée'],'500 m²')
})

test('EX218 · une copie locale sérialisée conserve son fond et son contour sans ressource externe',()=>{
  const d=survey.blank()
  survey.assignGeometry(d,'parent',[wgs])
  survey.assignGeometry(d,'base',survey.readFile(JSON.stringify({type:'LineString',coordinates:[wgs[0],wgs[2]]}),true).shapes)
  const restored=svg(JSON.parse(JSON.stringify(d)))
  assert.match(restored,/#96a6b3/)
  assert.match(restored,/#172f49/)
  assert.doesNotMatch(restored,/href=|<image|<script/)
})

test('EX219 · le plan porte une échelle métrique proportionnelle à la parcelle, le nord et la date',()=>{
  const plan=svg(plot(),true)
  assert.match(plan,/>N<\/text>/)
  assert.match(plan,/Plan indicatif · 2024-01-01/)
  const [,width,m]=plan.match(/M16 451v10h([\d.]+)v-10[\s\S]+?>([\d.]+) m<\/text>/)
  assert.ok(Math.abs(Number(width)/Number(m)-380/25)<1e-8)
})

test('EX220 · à géométrie identique les couches privées produisent un SVG public strictement identique',()=>{
  const d=survey.blank()
  survey.assignGeometry(d,'parent',[wgs])
  const before=svg(d,true)
  d.gps={point:[-4,5],accuracy:100,date:today}
  d.report=['Awa 0700559911']
  d.markers={'0-2':{photo:'Photo privée',missing:true}}
  d.base=[[wgs[0],wgs[1]]]
  assert.equal(svg(d,true),before)
  assert.doesNotMatch(before,/metadata|Awa|0700559911|data-marker|image\/jpeg/)
})

// Le chantier 11 contient deux lots 07 dans des îlots différents et aucun B/08.
const measure={section:'Nord',lots:'A/07, B/07',reference:'ATT-1',work:'Voirie',planned:90,measured:40,validated:32}
const first=file('siteMeasurement',measure)
const reception={section:'PK 4',received:'2023-12-07',water:'Réseau de rue',power:'Poteaux posés',drain:'Conforme'}
const payment={contract:'VRD',reference:'S1',gross:1000000,rate:5,paid:200000,clause:'Art 3'}
const bill=file('sitePayment',payment)

test('EX261 · un tronçon ne dessert que des lots distincts et identifiables dans le chantier',()=>{
  assert.equal(ok('siteMeasurement',measure)['Lots desservis'],'A/07, B/07')
  for(const values of ['07','B/08','A/07,a/07','A/07,'])bad(/Lot absent/,'siteMeasurement',{...measure,lots:values})
})

test('EX262 · la limite du débroussaillage porte sur le cumul, y compris les attachements archivés après visa',()=>{
  const d={...measure,work:'Débroussaillage'}
  const files=[{...file('siteMeasurement',d),stage:'archived',approvedBy:'Direction'}]
  const add={...d,reference:'ATT-2',measured:50}
  assert.equal(ok('siteMeasurement',add,{files})['Cumul mesuré'],'90 m²')
  bad(/visa/,'siteMeasurement',{...add,measured:50.1,order:'OS-1'},{files})
  assert.match(ok('siteMeasurement',{...add,measured:50.1,order:'OS-1',visa:'V'},{files})['Cumul mesuré'],/90,1 m²/)
})

test('EX263 · cumuls validés en mètres cubes, sans mélanger la voirie du même tronçon',()=>{
  const earth={...measure,work:'Terrassement',reference:'T1',validated:30.25}
  const files=[first,file('siteMeasurement',earth,8)]
  const m=ok('siteMeasurement',{...earth,reference:'T2',validated:20.25},{files})
  assert.equal(m['Cumul mesuré'],'80 m³')
  assert.equal(m['Cumul validé'],'50,5 m³')
  bad(/dépasser/,'siteMeasurement',{...earth,validated:41})
})

test('EX264 · une seconde saisie du même attachement de voirie ne peut majorer le cumul',()=>{
  const files=[first]
  for(const reference of ['ATT-1',' att-1 '])bad(/déjà enregistré/,'siteMeasurement',{...measure,reference},{files})
  const next=ok('siteMeasurement',{...measure,reference:'ATT-2',measured:38},{files})
  assert.equal(next['Cumul mesuré'],'78 m')
  assert.equal(files.length,1)
})

test('EX265 · un caniveau défectueux requiert une réserve rattachée au tronçon concerné',()=>{
  const d={...reception,drain:'Défaut constaté'}
  bad(/réserve localisée/,'siteReception',d)
  assert.equal(ok('siteReception',{...d,defect:'Grille manquante rive est'}).Réserve,'Ouverte · PK 4')
})

test('EX266 · seule une desserte individuelle confirme le branchement d’eau',()=>{
  for(const water of ['Non desservi','Réseau de rue','Branchement individuel'])
    assert.equal(ok('siteReception',{...reception,water})['Branchement individuel'],water==='Branchement individuel'?'Oui':'Non')
})

test('EX267 · la livraison des poteaux ne permet pas de déclarer le service électrique',()=>{
  for(const power of ['Poteaux posés','Non desservi','En service'])
    assert.equal(ok('siteReception',{...reception,power})['Électricité en service'],power==='En service'?'Oui':'Non')
})

test('EX269 · une chaîne de dix prédécesseurs ne peut se refermer sur sa dernière tâche',()=>{
  const files=Array.from({length:10},(_,i)=>file('siteTask',{task:'T'+i,depends:'T'+(i+1)},20+i))
  const d={task:'t10',depends:'T0',weather:0,other:0}
  bad(/circulaire/,'siteTask',d,{files})
  files[9].details.depends=''
  ok('siteTask',d,{files})
})

test('EX270 · le retard météo est isolé et son cumul exclut les doubles comptes',()=>{
  assert.deepEqual(ok('siteTask',{task:'Terrassement',weather:4,other:7}),
    {'Intempéries':'4 j','Autres causes':'7 j','Retard total':'11 j'})
  bad(/compris/,'siteTask',{task:'Voirie',weather:-1,other:4})
})

test('EX271 · un poste omis ne se confond pas avec une ligne gratuite',()=>{
  const d={item:'Buse',quantity:3,priceB:8000}
  const incomplete=ok('siteComparison',d)
  assert.equal(incomplete['Offre A'],'Non chiffré')
  assert.equal(incomplete['Écart'],'Non comparable')
  const priced=ok('siteComparison',{...d,priceA:0})
  assert.equal(n(priced['Offre A']),0)
  assert.equal(n(priced['Écart']),24000)
})

test('EX272 · une quantité supplémentaire exige la référence de l’ordre de service même avec visa',()=>{
  const extra={...measure,measured:95,visa:'D-1',order:' '}
  bad(/ordre de service/,'siteMeasurement',extra)
  assert.equal(ok('siteMeasurement',{...extra,order:'OS-12'})['Cumul mesuré'],'95 m')
})

test('EX273 · le paiement précédent est déduit une seule fois sur la situation suivante',()=>{
  const next={...payment,reference:'S2',gross:1200000,paid:950000}
  assert.equal(n(ok('sitePayment',next,{files:[bill]})['Reste payable']),190000)
  bad(/diminuer/,'sitePayment',{...next,paid:199999},{files:[bill]})
  bad(/dépasse/,'sitePayment',{...next,paid:1140001},{files:[bill]})
})

test('EX274 · retenue de 5 % sur un million uniquement en présence de la clause',()=>{
  assert.equal(n(ok('sitePayment',payment)['Retenue cumulée']),50000)
  bad(/clause/,'sitePayment',{...payment,clause:''})
  assert.equal(n(ok('sitePayment',{...payment,rate:0,clause:''})['Retenue cumulée']),0)
})

test('EX275 · les deux surfaces du chantier reçoivent respectivement un et deux tiers, y compris les arrondis',()=>{
  const allocation=amount=>ok('siteAllocation',{amount,invoice:'C-1'})
  const shares=allocation(1200000)
  assert.equal(n(shares['Lot 07 · nº 3']),400000)
  assert.equal(n(shares['Lot 07 · nº 2']),800000)
  assert.equal(n(shares['Surface totale']),900)
  for(const amount of [1,2,11,100001]){
    const r=allocation(amount)
    assert.equal(n(r['Lot 07 · nº 3'])+n(r['Lot 07 · nº 2']),amount)
  }
})

test('EX276 · la réception provisoire conserve une réserve de voirie indépendante du drainage',()=>{
  const d={...reception,defect:'Affaissement au droit de la buse'}
  assert.equal(ok('siteReception',d).Réserve,'Ouverte · PK 4')
  assert.equal(ok('siteReception',reception).Réserve,'Aucune')
})

test('EX277 · une preuve de levée doit être jointe à une date postérieure ou égale à la réception',()=>{
  const d={...reception,defect:'Rive érodée',proof:'PV 12',cleared:'2023-12-20'}
  for(const delta of [{proof:''},{cleared:''},{cleared:'2023-12-06'},{cleared:'2024-02-01'}])
    bad(/levée/,'siteReception',{...d,...delta})
  assert.equal(ok('siteReception',d).Réserve,'Levée le 2023-12-20')
})

test('EX278 · pas de seconde libération du même marché après archivage du visa',()=>{
  const release={contract:'VRD',reference:'S1',visa:'MAINLEVÉE'}
  const closed={...file('siteRelease',release,21),stage:'archived',approvedBy:'Direction'}
  assert.equal(n(ok('siteRelease',release,{files:[bill]})['Retenue à libérer']),50000)
  bad(/déjà/,'siteRelease',{...release,visa:'AUTRE'},{files:[bill,closed]})
  bad(/visa/,'siteRelease',{...release,visa:''},{files:[bill]})
})

test('EX461 · la liste des pièces supplémentaires ne remplace pas les justificatifs propres au bail ou à la vente',()=>{
  const d={received:'État des lieux, Bail, Attestation, Titre',extra:'Attestation, Titre',control:'Accepté',ocr:'Sans OCR'}
  assert.equal(ok('documentReview',{...d,operation:'Bail'}).Manquantes,'Aucune')
  const sale={...d,operation:'Vente'}
  const list=ok('documentReview',sale,{stage:'review'})
  assert.equal(list.Manquantes,'ACTE DE VENTE')
  assert.equal(list['Liste de contrôle interne'].split('TITRE').length,2)
  bad(/Complétez/,'documentReview',sale)
})

test('EX464 · une référence OCR incertaine attend une confirmation nominative même si toutes les pièces sont reçues',()=>{
  const d={operation:'Mandat',received:'Mandat',control:'Accepté',ocr:'Incertaine'}
  assert.equal(ok('documentReview',d,{stage:'review'}).Classement,'Confirmation humaine attendue')
  bad(/OCR/,'documentReview',{...d,confirmedBy:' '})
  assert.equal(ok('documentReview',{...d,confirmedBy:'Alice'}).Classement,'Vérifié')
})

// Chaque scénario utilise une agence de démonstration neuve.
async function apiFixture(t){
  const app=await application(':memory:')
  t.after(()=>app.close())
  async function request(cookie,method,path,body,expected=200){
    const stream=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
    const req={method,url:'/api/'+path,headers:{host:'127.0.0.1:5173','content-type':'application/json',cookie},
      socket:{remoteAddress:'127.0.0.1'},[Symbol.asyncIterator]:()=>stream[Symbol.asyncIterator]()}
    const headers=new Map()
    let result
    const res={statusCode:200,setHeader:(k,v)=>headers.set(k.toLowerCase(),String(v)),end:v=>{result=JSON.parse(v)}}
    try{await app.respond(req,res)}catch(err){res.statusCode=err.status||500;result={error:err.message}}
    assert.equal(res.statusCode,expected,method+' '+path+' '+(result?.error||''))
    if(path==='auth/login')return headers.get('set-cookie').split(';')[0]
    if(path==='shared-report'&&expected===200)assert.equal(headers.get('cache-control'),'no-store')
    return result
  }
  const admin=await request('','POST','auth/login',{login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})
  const ask=(...args)=>request(admin,...args)
  async function manager(){
    const login='field.manager',password='Private!2027Manager'
    const {code}=await ask('POST','admin/users',{agencyId:1,role:'manager',login,name:'Responsable',password})
    const cookie=await request('','POST','auth/login',{login,password,code})
    return (...args)=>request(cookie,...args)
  }
  const issue=(access,source,contact,status=201)=>ask('POST','client-links',{access,source,contact,hours:1},status)
  const read=({token,code},status=200)=>request('','POST','shared-report',{token,code},status)
  async function term(tenantId,year){
    const payload={tenantId,propertyId:1,rent:98000,deposit:0,advance:0,dueDay:1,start:year+'-01-01',end:year+'-12-31'}
    const {id}=await ask('POST','leases',payload,201)
    return ask('POST','payments',{leaseId:id,month:year+'-01',date:today,method:'Espèces',amount:73000,reference:'PRIVE-00091',agent:'Test'},201)
  }
  const tenants=async()=>{
    const list=await ask('GET','contacts')
    return list.filter(c=>c.role==='Locataire').map(c=>c.id)
  }
  return {ask,manager,issue,read,term,tenants}
}

test('EX465 · après le visa, le dépositaire seul retrouve son casier en lecture directe et dans la liste',async t=>{
  const {ask,manager}=await apiFixture(t)
  const alternate=await manager()
  const details={reference:'REF-987',locker:'CASIER-SECRET-12',received:'2023-07-02',kind:'Plan',condition:'Bon état'}
  const row=await ask('POST','caseFiles',{linkedId:1,stage:'review',caseType:'originalVault',evidence:'PV du dépôt',details},201)
  const path='caseFiles/'+row.id
  await alternate('PATCH',path,{stage:'approved',expectedRevision:row.revision})
  assert.equal((await ask('GET',path)).details.locker,details.locker)
  for(const resource of [path,'caseFiles','state']){
    const response=JSON.stringify(await alternate('GET',resource))
    assert.match(response,/REF-987/)
    assert.doesNotMatch(response,/CASIER-SECRET/)
  }
})

test('EX468 · une copie partagée ne contient ni adresse, téléphone, référence privée ni jeton de vérification',async t=>{
  const {term,tenants,read,issue}=await apiFixture(t)
  const [id]=await tenants()
  const p=await term(id,2001)
  const report=await read(await issue('Locataire',p.leaseId,id))
  assert.deepEqual(report.lines,[[p.month,p.receipt,'73 000 FCFA'],['Total des reçus','73 000 FCFA']])
  const output=JSON.stringify(report)
  assert.doesNotMatch(output,/PRIVE-00091|phone|address|snapshot|verificationToken|identity/i)
  assert.ok(!output.includes(p.snapshot.tenant.name))
})

test('EX469 · le retrait d’un lien ne révoque pas une seconde copie indépendante',async t=>{
  const {term,tenants,read,issue,ask}=await apiFixture(t)
  const [id]=await tenants()
  const p=await term(id,2002)
  const a=await issue('Locataire',p.leaseId,id)
  const b=await issue('Locataire',p.leaseId,id)
  assert.notEqual(a.token,b.token)
  const before=await read(a)
  await ask('DELETE','client-links/'+a.id)
  assert.doesNotMatch(JSON.stringify(await read(a,404)),new RegExp(p.receipt))
  assert.deepEqual((await read(b)).lines,before.lines)
})

test('EX470 · le bailleur ne reçoit que les reçus du bail explicitement choisi',async t=>{
  const {term,tenants,read,issue,ask}=await apiFixture(t)
  const [id]=await tenants()
  const a=await term(id,2003), b=await term(id,2004)
  const owner=a.snapshot.owner.id
  const unrelated=(await ask('GET','contacts')).find(c=>c.role==='Propriétaire'&&c.id!==owner)
  await issue('Bailleur',a.leaseId,unrelated.id,403)
  const report=await read(await issue('Bailleur',a.leaseId,owner))
  assert.equal(report.label,'Espace propriétaire')
  assert.equal(report.lines[0][1],a.receipt)
  assert.ok(!JSON.stringify(report).includes(b.receipt))
})

test('EX471 · une imputation intégrale sur un lot réservé ne certifie ni acte ni mutation',async t=>{
  const {ask,manager,read,issue}=await apiFixture(t)
  const approver=await manager()
  const project=await ask('POST','developments',{name:'Site Lagos',city:'Dabou',ownerId:27,area:4000},201)
  await ask('PATCH','developments/'+project.id,{planVersion:'PLAN-5',regime:'Urbain',sourceRef:'F10',visa:'V10'})
  await ask('POST','mandates',{ownerId:27,start:'2020-01-01',end:'2099-12-31',commission:7,landRight:'Réservation et vente'},201)
  const lot=await ask('POST','lots',{developmentId:project.id,number:'007',price:1000000,area:400,status:'Disponible',usageType:'Commercialisable'},201)
  await ask('PATCH','lots/'+lot.id,{status:'Réservé',clientId:35})
  const before=await read(await issue('Acquéreur',lot.id,35))
  const details={reference:'D-1',buyer:35,payment:'N-1',received:lot.price,amount:lot.price}
  const row=await ask('POST','caseFiles',{linkedId:lot.id,caseType:'saleAllocation',details,stage:'review',evidence:'Reçu N-1'},201)
  await approver('PATCH','caseFiles/'+row.id,{stage:'approved',expectedRevision:row.revision})
  const lines=new Map((await read(await issue('Acquéreur',lot.id,35))).lines)
  assert.equal(n(lines.get('Imputations visées')),lot.price)
  assert.equal(n(lines.get('Écart indicatif à rapprocher')),0)
  assert.equal(lines.get('État commercial'),'Réservé')
  assert.equal(lines.get('Formalités'),new Map(before.lines).get('Formalités'))
  assert.match(lines.get('Formalités'),/notaire/)
})

test('EX472 · les locataires successifs du même bien ne partagent aucune pièce',async t=>{
  const {term,tenants,read,issue}=await apiFixture(t)
  const [old,current]=await tenants()
  const a=await term(old,2005)
  const prior=await issue('Locataire',a.leaseId,old)
  const b=await term(current,2006)
  assert.equal(a.snapshot.property.id,b.snapshot.property.id)
  await issue('Locataire',b.leaseId,old,403)
  await issue('Locataire',a.leaseId,current,403)
  assert.equal((await read(prior)).lines.length,2)
  assert.equal((await read(prior)).lines[0][1],a.receipt)
  assert.equal((await read(await issue('Locataire',b.leaseId,current))).lines[0][1],b.receipt)
})

test('EX473 · chaque face reçue en ligne demeure en quarantaine tant que le contrôle est absent ou négatif',()=>{
  const d={reference:'PJ 1',signed:'2023-12-31',version:1,order:'Validé',source:'Réception en ligne',
    pages:'4V 9R',hashes:'a'.repeat(64)+' '+'b'.repeat(64)}
  for(const inspection of [undefined,'À contrôler','Rejeté']){
    const details={...d,inspection}
    const files=[{...file('documentPacket',details),stage:'review'}]
    for(const id of [4,9])assert.equal(logisPacket.quarantined(files,id),true)
    assert.equal(logisPacket.quarantined(files,5),false)
    assert.equal(ok('documentPacket',details,{stage:'review'}).Classement,'Quarantaine')
    bad(/quarantaine/,'documentPacket',details)
  }
  assert.equal(ok('documentPacket',{...d,inspection:'Contrôlé'}).Classement,'Visé')
})

async function reminder(storage,server='https://agence.example'){
  const nodes={},locale={value:'fr'},topic={value:'file'}
  const form={elements:{locale,topic},querySelector:s=>nodes[s]??={}}
  const contact={id:9,name:'Nom à masquer',phone:'0700779911',idNumber:'CI0099345'}
  const copied=[],requests=[]
  const context={window:{LOGIS_API_BASE:server},sessionUser:{agencyId:11,id:20},esc:String,canWrite:()=>true,canExport:()=>true,
    localStorage:storage,modal:()=>({querySelector:()=>form}),navigator:{clipboard:{writeText:value=>copied.push(value)}},
    state:{payments:[{snapshot:{tenant:contact},leaseId:55}],lots:[],caseFiles:[]},api:async path=>{requests.push(path);return []}}
  runInNewContext(read('client-sharing.js'),context)
  await context.window.openClientSharing(contact)
  return {locale,topic,nodes,requests,copied}
}

test('EX475 · absence de traduction, préférence isolée par serveur et retour au modèle français sans stockage',async()=>{
  const values=new Map()
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
  const fr=await reminder(storage)
  const reference=fr.nodes.textarea.value
  fr.locale.value='dyu'
  fr.locale.onchange()
  assert.equal(fr.nodes.textarea.value,reference)
  assert.match(fr.nodes['[data-fallback]'].textContent,/français/)
  assert.equal((await reminder(storage)).locale.value,'dyu')
  assert.equal((await reminder(storage,'https://autre.example')).locale.value,'fr')
  const locked=await reminder({getItem(){throw Error('Indisponible')},setItem(){throw Error('Indisponible')}})
  locked.locale.value='en'
  locked.locale.onchange()
  assert.match(locked.nodes.textarea.value,/Hello/)
  assert.match(locked.nodes['[data-fallback]'].textContent,/indisponible/)
})

test('EX476 · la copie de chaque rappel exclut la pièce, le numéro de téléphone et le titulaire, sans envoi',async()=>{
  const {nodes,topic,locale,copied,requests}=await reminder({getItem(){},setItem(){}})
  for(const language of ['fr','en','dyu']){
    locale.value=language
    locale.onchange()
    for(const key of ['visit','file','report']){
      topic.value=key
      topic.onchange()
      await nodes['[data-copy]'].onclick()
      assert.equal(copied.at(-1),nodes.textarea.value)
      assert.match(copied.at(-1),/Bonjour|Hello/)
    }
  }
  assert.equal(copied.length,9)
  assert.doesNotMatch(copied.join(' '),/Nom à masquer|0700779911|0099345|55|https?:/)
  assert.deepEqual(requests,['client-links'])
})

test('EX477 · une remise ne peut précéder la vérification ni inclure les données de tiers',()=>{
  const d={request:'2023-12-24',checked:'2023-12-27',released:'2023-12-28',agent:'Agent',redacted:'Oui'}
  for(const delta of [{agent:''},{checked:''},{redacted:'Non'}])bad(/identité/,'privacyAccess',{...d,...delta},{stage:'review'})
  bad(/chronologie/,'privacyAccess',{...d,released:'2023-12-26'})
  assert.equal(ok('privacyAccess',d).Délai,'4 j')
})

test('EX478 · le délai de conservation de chaque catégorie doit être positif et tenir compte du calendrier',()=>{
  const d={category:'Photos',since:'2023-12-31',purpose:'État des lieux',duration:60,hold:'Non',action:'Conserver'}
  bad(/Finalité/,'retentionReview',{...d,purpose:' '})
  bad(/durée/,'retentionReview',{...d,duration:0})
  assert.equal(ok('retentionReview',d)['Échéance'],'2024-02-29')
  const held=file('retentionReview',{...d,hold:'Oui'})
  assert.equal(ok('retentionReview',{...d,category:'Baux',duration:61},{files:[held]}).Conservation,'En cours')
  assert.equal(ok('retentionReview',d,{files:[held]}).Conservation,'Obligatoire')
})

test('EX480 · la chronologie UTC conserve la détection à travers un changement d’année et refuse les doublons',()=>{
  const d={incident:'INC-A',impact:'Divulgation',event:'2023-12-31',eventTime:'23:59',date:today,time:'00:01',action:'Lien révoqué'}
  const m=ok('privacyIncident',d)
  assert.equal(m['Intervention UTC'],'2024-01-01 00:01')
  assert.equal(m['Délai'],'2 min')
  const files=[{...file('privacyIncident',d),stage:'archived',approvedBy:'Responsable'}]
  bad(/déjà/,'privacyIncident',d,{files})
  bad(/détection/,'privacyIncident',{...d,eventTime:'23:00',action:'Avis'},{files})
  assert.equal(ok('privacyIncident',{...d,time:'03:11',action:'Avis'},{files})['Mesures consignées'],'2')
})
