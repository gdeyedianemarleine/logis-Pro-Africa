import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import './public/geo-refs.js'

const g=globalThis.georefs
function fixture(){
  const project={id:1,name:'Lagune Démo',regime:'Urbain',city:'Grand-Lahou',reference:'PLAN-CI',planVersion:'V2'}
  const lot={id:8,developmentId:1,number:'007',phaseCode:'B',blockCode:'04',status:'Disponible'}
  const ctx={project,lot,developments:[project],lots:[lot],records:[],today:'2026-12-19',user:{id:1,role:'foncier'}}
  function add(data,scope=ctx){
    const result=g.validate(data,scope)
    const r={id:ctx.records.length+1,kind:'refs',lotId:scope.lot.id,userId:scope.user.id,actor:'Agent '+scope.user.id,
      at:ctx.today+'T00:00:00Z',data:result}
    ctx.records.push(r)
    return r
  }
  function append(id,number,fields={}){
    const other={...lot,id,number,...fields}
    ctx.lots.push(other)
    return {...ctx,lot:other,project:ctx.developments.find(p=>p.id===other.developmentId)}
  }
  return {ctx,add,append}
}
const designation={type:'designation',plan:'PLAN-CI',version:'V2',approval:'AP-007',phase:'B',blockMode:'numbered',
  block:'04',number:'007',from:'2025-01-01',source:'Plan signé 27'}
const parcel={type:'parcel',jurisdiction:'Grand-Lahou',section:'AA',parcel:'009',source:'Extrait 301',justification:'Emprise partie nord'}
const title={type:'title',level:'mother',number:'00072',jurisdiction:'Grand-Lahou',source:'Acte présenté'}
const manager={id:2,role:'manager'}
function resolve(ctx,kind,selected){
  const issue=g.anomalies(ctx).find(a=>a.issue===kind)
  return {type:'resolution',issue:kind,reason:'Contrôle des originaux en présence du géomètre',source:'PV-009',stamp:issue.stamp,
    ...(selected?{selected}:{otherId:issue.otherId})}
}

test('GEO001 · la recherche rapproche 007, 7 et 7 bis sans fusionner les dossiers',()=>{
  const {ctx,add,append}=fixture()
  const y=append(9,'7'),z=append(10,'7 bis')
  for(const scope of [ctx,y,z])add({...designation,number:scope.lot.number},scope)
  const before=structuredClone(ctx)
  const rows=g.search(ctx,{text:'007'})
  assert.deepEqual(rows.map(r=>[r.lotId,r.versions[0].number]),[[8,'007'],[9,'7'],[10,'7 bis']])
  assert.deepEqual(ctx,before)
  assert.throws(()=>add({...designation,number:7}),/texte/)
  assert.throws(()=>add({...designation,approval:'a'.repeat(121)}),/maximum/)
  assert.throws(()=>add({...designation,approved:true}),/non prévu/)
})

test('GEO002 · numéro historique explicite et période de validité entre deux plans',()=>{
  const {ctx,add}=fixture()
  add({...designation,plan:'Plan initial',version:'A',number:'Z-0001',from:'2017-01-01',to:'2019-12-31'})
  add({...designation,plan:'Plan modifié',version:'B',number:'Z-0020',from:'2020-01-01'})
  add(designation)
  const result=n=>g.search(ctx,{text:n})[0].versions[0]
  assert.equal(result('Z-0001').period,'du 2017-01-01 au 2019-12-31')
  assert.equal(result('Z-0020').plan,'Plan modifié')
  assert.equal(result('Z-0020').period,'du 2020-01-01 au 2024-12-31')
  assert.equal(g.current(ctx).designation.number,'007')
  assert.deepEqual(g.blockers(ctx),[])
  assert.throws(()=>add({...designation,from:'2026-02-29'}),/Date invalide/)
  assert.throws(()=>add({...designation,from:'2024-01-01'}),/antérieure/)
})

test('GEO003 · les lotissements homonymes conservent leurs localités et approbations',()=>{
  const {ctx,add,append}=fixture()
  ctx.developments.push({...ctx.project,id:2,city:'Dabou'})
  const other=append(9,'007',{developmentId:2})
  add(designation)
  add({...designation,approval:'AP-481'},other)
  const [a,b]=g.search(ctx,{text:'lagune demo'})
  assert.match(a.label,/Grand-Lahou/)
  assert.equal(a.approval,'AP-007')
  assert.match(b.label,/Dabou/)
  assert.equal(b.approval,'AP-481')
  assert.deepEqual(g.blockers(ctx),[])
  ctx.project.planVersion='V3'
  assert.match(g.blockers(ctx).join(),/version du plan/)
})

const executablePath=process.env.CHROMIUM_PATH||'/usr/bin/chromium'
test('GEO004 · changer de tranche sur mobile permet de conserver ou effacer les références dépendantes',{skip:!existsSync(executablePath)},async t=>{
  const browser=await createRequire(import.meta.url)('playwright').chromium.launch({executablePath})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:800}})
  page.setDefaultTimeout(4500)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.setContent('<main class="geo560"></main>')
  if(existsSync('public/geo560.css'))await page.addStyleTag({path:'public/geo560.css'})
  await page.addScriptTag({path:'public/geo-refs.js'})
  const {ctx,append}=fixture()
  append(9,'7 bis')
  ctx.lot.number='007'
  await page.evaluate(ctx=>{
    const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
    window.render=writable=>georefs.render({...ctx,writable,root:document.querySelector('main'),esc,
      notify:message=>window.notice=message,select:id=>window.chosen=id,
      save:async data=>{window.sent=data;throw Error('Écriture refusée')}})
    render(true)
  },ctx)
  const form=page.locator('form[data-ref=designation]')
  const field=name=>form.locator('[name='+name+']')
  const switchTo=async response=>{
    page.once('dialog',d=>response?d.accept():d.dismiss())
    await field('phase').fill('C')
    await field('phase').blur()
  }
  await switchTo(false)
  assert.equal(await field('phase').inputValue(),'B')
  assert.equal(await field('block').inputValue(),'04')
  assert.equal(await field('number').inputValue(),'007')
  await switchTo(true)
  assert.equal(await field('phase').inputValue(),'C')
  assert.equal(await field('block').inputValue(),'')
  assert.equal(await field('number').inputValue(),'')
  assert.equal(await field('blockMode').inputValue(),'unknown')
  assert.equal(await field('version').inputValue(),'V2')
  await field('blockMode').selectOption('absent')
  await field('blockProof').fill('Plan hors îlots')
  await field('number').fill('018')
  await field('from').fill('2026-01-03')
  await field('source').fill('Plan 018')
  await form.locator('[data-commit]').click()
  assert.equal(await page.evaluate(()=>window.notice),'Écriture refusée')
  assert.equal(await page.evaluate(()=>window.sent.number),'018')
  assert.equal(await form.locator('[data-commit]').isEnabled(),true)
  await page.evaluate(()=>window.render(false))
  assert.equal(await page.locator('form[data-ref]').count(),0)
  await page.fill('[data-search] [name=text]','007')
  await page.click('[data-find]')
  assert.equal(await page.locator('[data-results] [data-follow]').count(),2)
  assert.equal(await page.evaluate(()=>window.chosen),undefined)
  await page.click('[data-results] [data-follow="9"]')
  assert.equal(await page.evaluate(()=>window.chosen),9)
  assert.deepEqual(errors,[])
})

test('GEO005 · un îlot inconnu bloque le lot, une absence justifiée sur le plan est recevable',()=>{
  const {ctx,add}=fixture()
  delete ctx.lot.blockCode
  assert.match(g.blockers(ctx).join(),/manquante/)
  add({...designation,blockMode:'unknown',block:''})
  assert.match(g.blockers(ctx).join(),/inconnu/)
  const noBlock={...designation,blockMode:'absent',block:''}
  assert.throws(()=>add(noBlock),/Justification/)
  assert.throws(()=>add({...noBlock,blockProof:'p. 3',block:'04'}),/incompatible/)
  assert.throws(()=>add({...designation,block:''}),/obligatoire/)
  add({...noBlock,blockProof:'Le plan annexe 4 exclut les îlots'})
  assert.deepEqual(g.blockers(ctx),[])
})

test('GEO006 · les deux liens cadastraux restent séparés et motivés',()=>{
  const {ctx,add}=fixture()
  add(parcel)
  add({...parcel,parcel:'010',justification:'Emprise partie sud'})
  assert.throws(()=>add({...parcel,section:'aa'}),/déjà rattachée/)
  assert.throws(()=>add({...parcel,parcel:'011',justification:''}),/obligatoire/)
  assert.deepEqual(g.current(ctx).parcels.map(p=>[p.parcel,p.justification]),
    [['009','Emprise partie nord'],['010','Emprise partie sud']])
  assert.equal(ctx.records.length,2)
})

test('GEO007 · un titre mère ne renseigne jamais le titre individuel',()=>{
  const {ctx,add}=fixture()
  add(title)
  assert.deepEqual(g.current(ctx).titles.map(t=>t.level),['mother'])
  assert.throws(()=>add({...title,level:'individual'}),/titre mère/)
  add({...title,level:'individual',number:'00853'})
  assert.deepEqual(g.current(ctx).titles.map(t=>t.number),['00072','00853'])
})

test('GEO008 · le ressort distingue deux parcelles portant la même section et le même numéro',()=>{
  const {ctx,add,append}=fixture()
  add(parcel)
  add({...parcel,jurisdiction:'Dabou'},append(9,'021'))
  const q={section:'AA',parcel:'009'}
  assert.throws(()=>g.search(ctx,q),/ressort/)
  assert.throws(()=>add({...parcel,jurisdiction:''}),/obligatoire/)
  assert.deepEqual(g.search(ctx,{...q,jurisdiction:'dabou'}).map(r=>r.lotId),[9])
  assert.deepEqual(g.search(ctx,{...q,jurisdiction:'Grand-Lahou'}).map(r=>r.lotId),[8])
  assert.deepEqual(g.search(ctx,{...q,parcel:'9',jurisdiction:'Grand-Lahou'}),[])
})

test('GEO009 · IDUFCI divergents, examen indépendant et réouverture sans effacer les preuves',()=>{
  const {ctx,add}=fixture()
  add(designation)
  ctx.lot.idufci='CI-001'
  const next=value=>add({type:'idufci',value,source:'Extrait '+value})
  next('CI-002')
  assert.equal(g.current(ctx).idufci,'')
  assert.match(g.blockers(ctx).join(),/IDUFCI contesté/)
  const resolution=resolve(ctx,'idufci','CI-002')
  assert.throws(()=>add(resolution),/direction/)
  assert.throws(()=>add(resolution,{...ctx,user:{id:1,role:'manager'}}),/distinct/)
  const examiner={...ctx,user:manager}
  assert.throws(()=>add({...resolution,selected:'CI-004'},examiner),/Choisissez/)
  assert.throws(()=>add({...resolution,reason:'OK'},examiner),/motif/)
  add(resolution,examiner)
  assert.equal(g.current(ctx).idufci,'CI-002')
  assert.deepEqual(g.blockers(ctx),[])
  next('CI-003')
  assert.throws(()=>add(resolution,examiner),/modifiée/)
  assert.deepEqual(g.current(ctx).claims,['CI-001','CI-002','CI-003'])
  assert.equal(ctx.lot.idufci,'CI-001')
  assert.equal(g.current(ctx).idufci,'')
})

test('GEO010 · division puis fusion, ascendance complète et prévention des boucles',()=>{
  const {ctx,add,append}=fixture()
  const first=append(9,'007 A'),second=append(10,'007 B',{parentLotId:8}),child=append(11,'010')
  const link=(operation,...parents)=>({type:'lineage',operation,parents,date:'2025-04-10',source:'PV du géomètre'})
  add(link('division',8),first)
  add(link('merge',9,10),child)
  assert.deepEqual(g.parents(child),[9,10])
  assert.deepEqual(g.ancestors(child),[9,10,8])
  assert.throws(()=>add(link('division',11)),/boucle/)
  assert.throws(()=>add(link('division',8)),/boucle/)
  assert.throws(()=>add(link('merge',9,9)),/répétés/)
  assert.throws(()=>add(link('division',999)),/introuvable/)
  assert.throws(()=>add(link('division',8),child),/conservée/)
  assert.equal(ctx.records.length,2)
})

test('Homonymie · alerte réciproque sur 007 et 7 dans le même îlot, réexamen après changement',()=>{
  const {ctx,add,append}=fixture()
  const other=append(9,'7',{blockCode:'4'})
  const remote=append(10,'7',{blockCode:'005'})
  add(designation)
  assert.equal(g.implicated(other),true)
  assert.equal(g.implicated(remote),false)
  assert.match(g.blockers(ctx).join(),/Homonymie/)
  const input=resolve(ctx,'names')
  add(input,{...ctx,user:manager})
  assert.deepEqual(g.blockers(ctx),[])
  assert.match(g.blockers(other).join(),/Homonymie/)
  add({...designation,number:'7',block:'4'},other)
  assert.match(g.blockers(ctx).join(),/Homonymie/)
  assert.throws(()=>add(input,{...ctx,user:manager}),/modifiée/)
})

test('IDUFCI partagé · la sélection d’un identifiant ne lève pas une revendication sur une autre fiche',()=>{
  const {ctx,add,append}=fixture()
  const other=append(9,'070',{idufci:'ci-4'})
  add(designation)
  add({type:'idufci',value:'CI-4',source:'Déclaration 04'})
  assert.match(g.blockers(ctx).join(),/également revendiqué/)
  assert.equal(g.implicated(other),true)
})

test('Référence commerciale · une correction de la fiche commerciale ne fait pas disparaître la revendication antérieure',()=>{
  const {ctx,add}=fixture()
  ctx.lot.idufci='CI-ORIGINE'
  add(designation)
  add({type:'idufci',value:'CI-SECONDE',source:'Autre plan'})
  delete ctx.lot.idufci
  assert.deepEqual(g.current(ctx).claims,['CI-ORIGINE','CI-SECONDE'])
  assert.match(g.blockers(ctx).join(),/IDUFCI contesté/)
  assert.equal(g.search(ctx,{text:'CI-ORIGINE'})[0].lotId,8)
})
