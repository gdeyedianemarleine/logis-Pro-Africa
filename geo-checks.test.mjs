import test from 'node:test'
import assert from 'node:assert/strict'
import './public/geo-refs.js'
import './public/geo-checks.js'

const {validate,query,blockers,requests,tasks,compare}=globalThis.geochecks
const date='2026-12-19',later='2026-12-23'
const title={title:'007',jurisdiction:'Grand-Lahou'}
const search={action:'search',date,source:'SIGFU',reference:'Capture interne 44',status:'results',criteria:{number:'007',block:'04'}}
const match={source:'Résultat A',reason:'Plan concordant',decision:'keep',values:{number:'007',block:'04'}}
const request={action:'request',date,...title,service:'Conservation',applicant:'Mandataire A',
  authority:'Mandat 11',reference:'Dépôt 17',followUp:later}
const reply={action:'response',date,...title,requestId:1,scope:'individual',reference:'État 587',
  outcome:'clear',assessment:'Droits et titulaires examinés',reviewOn:later}

function setup(){
  const lot={id:1,number:'007',blockCode:'04',phaseCode:'B',developmentId:7,clientName:'PRIVÉ'}
  const project={id:7,city:'Grand-Lahou',name:'Lagune Démo',reference:'PL-987',planVersion:'V1',ownerName:'PRIVÉ'}
  const ctx={lot,project,lots:[lot],developments:[project],today:date,records:[],user:{role:'manager',id:3}}
  function add(input,kind='checks'){
    const r={kind,id:ctx.records.length+1,lotId:ctx.lot.id,userId:ctx.user.id,data:kind==='checks'?validate(input,ctx):input}
    ctx.records.push(r)
    return r
  }
  return {ctx,add}
}

test('GEO011 · requête parcellaire sans donnée client',()=>{
  const {ctx,add}=setup()
  add({type:'title',level:'mother',number:'0091',jurisdiction:'Sud',source:'PRIVÉ'},'refs')
  add({type:'parcel',section:'AA',parcel:'001',jurisdiction:'Sud',justification:'PRIVÉ'},'refs')
  const q=query(ctx)
  for(const v of ['007','04','PL-987','V1','0091','Sud','001','AA'])assert.ok(q.includes(v))
  assert.doesNotMatch(q,/PRIVÉ/)
  assert.throws(()=>validate({...search,criteria:{clientName:'PRIVÉ'}},ctx))
})
test('GEO012 · panne et relance sans résultat négatif',()=>{
  const {ctx,add}=setup()
  const outage={...search,status:'outage'}
  assert.throws(()=>add(outage),/relance/)
  assert.throws(()=>add({...outage,followUp:'2026-02-30'}))
  assert.throws(()=>add({...outage,followUp:later,candidates:[]}))
  const data=add({...outage,followUp:later}).data
  assert.equal(data.status,'outage')
  assert.ok(!('candidates'in data))
  assert.equal(tasks(ctx)[0].due,later)
  assert.match(blockers(ctx).join(),/indisponible/)
  assert.deepEqual(requests(ctx),[])
})
test('GEO013 · critères datés conservés même après changement du lot',()=>{
  const {ctx,add}=setup()
  const row=add({...search,status:'absent',followUp:later})
  ctx.lot.number='009'
  assert.deepEqual(row.data.criteria,{number:'007',block:'04'})
  assert.equal(row.data.date,date)
  assert.match(blockers(ctx).join(),/non trouvé à cette date/)
  assert.throws(()=>add({...search,date:'2026-12-18',candidates:[match]}),/plus récent/)
})
test('GEO014 · choix explicite, source et motif par candidat',()=>{
  const {ctx,add}=setup()
  const reject={...match,source:'Résultat B',reason:'Autre lot',decision:'reject',values:{number:'9'}}
  const save=items=>add({...search,candidates:items})
  for(const bad of [[match,match],[match,{...reject,reason:''}],[{...match,source:''}],[],Array(13).fill(reject)])assert.throws(()=>save(bad))
  const row=save([reject,match])
  assert.deepEqual(row.data.candidates,[reject,match])
  assert.equal(tasks(ctx).length,0)
})
test('GEO015 · lot identique et îlot divergent',()=>{
  const {ctx,add}=setup()
  const values={number:'007',block:'4'}
  const diff=compare(search.criteria,values)
  assert.equal(diff.find(x=>x.key==='block').status,'different')
  assert.equal(diff.find(x=>x.key==='number').status,'same')
  add({...search,candidates:[{...match,values}],followUp:later})
  assert.match(blockers(ctx).join(),/Divergence/)
  add({...search,candidates:[match]})
  assert.doesNotMatch(blockers(ctx).join(),/Divergence/)
})
test('GEO016 · une capture concordante ne clôt pas les droits',()=>{
  const {ctx,add}=setup()
  assert.ok(blockers(ctx).length)
  add({...search,candidates:[match]})
  assert.match(blockers(ctx).join(),/Droits individuels/)
  assert.throws(()=>add({...reply,scope:'capture'}))
  assert.deepEqual(requests(ctx),[])
})
test('GEO017 · dépôt distinct de la réponse, accès et rattachement au lot',()=>{
  const {ctx,add}=setup()
  for(const k of ['title','jurisdiction','service','applicant','authority','reference'])assert.throws(()=>add({...request,[k]:''}))
  add(request)
  assert.equal(requests(ctx)[0].response,null)
  assert.equal(tasks(ctx)[0].due,later)
  ctx.user.role='agent'
  assert.throws(()=>add(reply),/responsable/)
  ctx.user.role='manager'
  ctx.lot.id=2
  assert.throws(()=>add(reply),/Demande/)
  ctx.lot.id=1
  assert.throws(()=>add({...reply,date:'2026-12-18'}),/antérieure/)
  const response=add(reply)
  assert.equal(requests(ctx)[0].response,response)
  assert.throws(()=>add(reply),/déjà traitée/)
  assert.deepEqual(blockers(ctx),[])
})
test('GEO018 · titre mère, ressort et titre individuel',()=>{
  const {ctx,add}=setup()
  add(request)
  assert.throws(()=>add({...reply,jurisdiction:'Autre'}),/ressort/)
  add({...reply,scope:'parent'})
  assert.match(blockers(ctx).join(),/titre mère/)
  add({type:'title',number:'007',jurisdiction:'Grand-Lahou',level:'mother'},'refs')
  add(request)
  assert.throws(()=>add({...reply,requestId:4}),/mère/)
  add({...reply,requestId:4,scope:'parent'})
  add({type:'title',number:'008',jurisdiction:'Grand-Lahou',level:'individual'},'refs')
  const id=add({...request,title:'008'}).id
  add({...reply,requestId:id,title:'008'})
  assert.deepEqual(blockers(ctx),[])
})
test('GEO019 · inscription, tâche juridique et examen indépendant',()=>{
  const {ctx,add}=setup()
  add(request)
  add({...reply,outcome:'restriction'})
  assert.match(tasks(ctx)[0].label,/juridique/)
  add(request)
  add({...reply,requestId:3})
  assert.match(blockers(ctx).join(),/inscription/)
  const resolve={action:'resolve',date,reference:'Mainlevée 4',reason:'Preuve examinée',responseId:2}
  assert.throws(()=>add(resolve),/autre responsable/)
  ctx.user.id=9
  add(resolve)
  assert.throws(()=>add(resolve),/déjà examinée/)
  assert.ok(blockers(ctx).length)
  add(request)
  add({...reply,requestId:6})
  assert.deepEqual(blockers(ctx),[])
})
test('GEO020 · revue à date incluse et nouvelle vérification',()=>{
  const {ctx,add}=setup()
  add(request)
  add(reply)
  assert.deepEqual(blockers(ctx),[])
  ctx.today=later
  assert.match(blockers(ctx).join(),/périmée/)
  assert.equal(tasks(ctx)[0].due,later)
  add({...request,date:later})
  add({...reply,date:later,requestId:3,reviewOn:'2027-01-02'})
  assert.deepEqual(blockers(ctx),[])
  ctx.lot.blockCode='05'
  assert.ok(blockers(ctx).length)
})

// GEO_BROWSER=1 node --test geo-checks.test.mjs · Test du composant sans accès réseau.
if(process.env.GEO_BROWSER==='1')test('GEO011–020 · saisie mobile, comparaison, refus serveur et dossier complet',async()=>{
  const {createRequire}=await import('node:module')
  const {existsSync}=await import('node:fs')
  const {chromium}=createRequire(import.meta.url)('playwright')
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
  try{
    const page=await browser.newPage({viewport:{width:320,height:800}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(3000)
    await page.setContent('<main class="geo560"></main>')
    for(const path of ['public/geo560.css','public/geo-checks.css'])if(existsSync(path))await page.addStyleTag({path})
    await page.addScriptTag({path:'public/geo-checks.js'})
    await page.evaluate(data=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}})
      const root=document.querySelector('main')
      const esc=v=>{const out=document.createElement('span');out.textContent=v;return out.innerHTML.replaceAll('"','&quot;')}
      const save=async input=>{
        if(window.rejectNext){window.rejectNext=false;throw Error('Dossier modifié')}
        window.ctx.records.push({id:ctx.records.length+1,lotId:1,userId:3,actor:'Essai',kind:'checks',data:geochecks.validate(input,ctx),at:'2026-12-19'})
        geochecks.render(ctx)
      }
      window.ctx={...data,save,esc,root,writable:true,notify:message=>window.notice=message}
      geochecks.render(ctx)
    },setup().ctx)
    await page.click('[data-copy-check]')
    assert.doesNotMatch(await page.evaluate(()=>window.copied),/PRIVÉ/)
    const open=async action=>{
      const f=page.locator('form[data-check='+action+']')
      await f.locator('..').locator('summary').first().click()
      return f
    }
    const fill=async(f,data)=>{
      for(const [key,value] of Object.entries(data)){
        if(key==='action')continue
        const field=f.locator('[name="'+key+'"]')
        if(await field.evaluate(el=>el.tagName)==='SELECT')await field.selectOption(String(value))
        else await field.fill(value)
      }
    }
    const s=await open('search')
    await fill(s,{status:'results',reference:'Capture 1'})
    await s.locator('[data-add-check]').click()
    await fill(s,{resultRef:'Résultat A',decision:'keep',reason:'Plan vérifié','value-number':'007','value-block':'05'})
    assert.match(await s.locator('[data-comparison]').innerText(),/Différent/)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    const submit=f=>f.locator('[data-save-check]').click()
    await submit(s)
    assert.match(await s.locator('[role=alert]').innerText(),/relance/)
    await fill(s,{'value-block':'04'})
    await submit(s)
    const f=await open('request')
    await fill(f,request)
    await page.evaluate(()=>window.rejectNext=true)
    await submit(f)
    assert.equal(await page.evaluate(()=>window.notice),'Dossier modifié')
    assert.equal(await f.locator('[name=applicant]').inputValue(),request.applicant)
    await submit(f)
    const r=await open('response')
    await fill(r,{...reply,requestId:2})
    await submit(r)
    assert.deepEqual(await page.evaluate(()=>geochecks.blockers(ctx)),[])
    await page.evaluate(()=>{ctx.writable=false;geochecks.render(ctx)})
    assert.equal(await page.locator('[data-save-check]').count(),0)
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})
