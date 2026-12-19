import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import './public/geo-map.js'
import polygonClipping from './public/polygon-clipping.min.js'
const map=globalThis.geomap
const square=(x=0,y=0,w=1,h=1)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
const entry=(id,contour)=>({record:{lotId:id,kind:'map',at:'2026-10-01T12:00:00Z',data:map.validate({contour})},lot:{id,area:500,number:String(id),developmentId:1,status:'Disponible'}})
const near=entry(1,square(0.0171,0,0.01,0.001))
const left=entry(2,square()),right=entry(3,square(1))
const origin=[0,0]
test('GEO021 rayon au bord du terrain',()=>{
  const d=map.distance(origin,near.record.data.contour)
  assert.ok(d>1890&&d<1910)
  assert.ok(map.centroid(near.record.data.contour)[0]*111000>2000)
  const search=radius=>map.findLots([near],{origin,mode:'radius',radius})
  assert.equal(search(2000).length,1)
  assert.equal(search(1800).length,0)
  assert.throws(()=>search(0))
})
test('GEO022 intersection et inclusion dans une zone concave',()=>{
  const zone=[[0,0],[5,0],[5,5],[3,5],[3,2],[2,2],[2,5],[0,5]]
  const entries=[left,entry(4,square(1,3,3,1))]
  for(const [mode,n] of [['zone',2],['inside',1]])assert.equal(map.findLots(entries,{origin,mode,zone}).length,n)
})
test('GEO023 deux candidats sur la limite commune',()=>{
  assert.deepEqual(map.findLots([left,right],{origin,mode:'pick',pick:[1,.2]}).map(e=>e.lot.id),[2,3])
  assert.equal(map.findLots([left,right],{origin,mode:'pick',pick:[1.01,.2]}).length,1)
})
test('GEO024 sommet, bord, intersection et coïncidence',()=>{
  const a=square()
  assert.equal(map.relation(a,square(1,1)),'vertex')
  assert.equal(map.relation(a,square(1,.5)),'edge')
  assert.equal(map.relation(a,square(4)),'none')
  assert.equal(map.relation(a,square(1).reverse()),'edge')
  for(const b of [square(1),square(1,1),square(4),[]])assert.equal(map.overlap(a,b),false)
  for(const b of [square(),square().reverse(),square(.3),square(.4,.3,.05,.1),square(-1,.2,3,.05),[[0,0],[1,0],[0,1]],[[.5,0],[1,.5],[.5,1],[0,.5]]]){
    assert.equal(map.overlap(a,b),true)
    assert.equal(map.overlap(b,a),true)
  }
  const records=[left.record,right.record],ctx={records,lot:left.lot}
  assert.deepEqual(map.contour(ctx),a)
  records.push(entry(2,square(3)).record)
  assert.deepEqual(map.contour(ctx),square(3))
  assert.deepEqual(map.contour({...ctx,lot:{id:99}}),[])
})
test('GEO025 tri des distances directes',()=>{
  const rows=map.findLots([right,near,left],{origin,mode:'all'})
  assert.deepEqual(rows.map(r=>r.lot.id),[2,1,3])
  assert.equal(rows[0].dist,0)
})
test('GEO026 le guidage vise le portail',()=>{
  const data=map.validate({contour:square(),access:[1,0]})
  assert.deepEqual(map.centroid(data.contour),[.5,.5])
  assert.deepEqual(map.accessRoute(origin,data).target,[1,0])
  assert.equal(map.accessRoute(origin,data).bearing,90)
  assert.equal(map.accessRoute(origin,{contour:square()}),null)
  assert.throws(()=>map.validate({contour:square(),access:[1.002,0]}))
})
test('GEO027 calques vectoriels locaux et provenance',()=>{
  const lines=map.readLayer({type:'FeatureCollection',features:[{geometry:{type:'Polygon',coordinates:[square()]}}]})
  assert.deepEqual(lines,[square()])
  assert.throws(()=>map.readLayer({type:'LineString',coordinates:[[12,90],[1,2]]}))
  assert.equal(map.validate({contour:square(),provider:' Plan local ',rights:' Interne '}).provider,'Plan local')
  assert.throws(()=>map.validate({contour:square(),rights:''}))
})
test('GEO028 projection inverse à échelle constante',()=>{
  const p=[-5.02,5.14],v=map.viewport(square(...p,.002,.003))
  const back=map.unproject(v,map.project(v,p))
  assert.ok(back.every((n,i)=>Math.abs(n-p[i])<1e-10))
})
test('GEO029 paquet autonome sans contacts ni scripts',()=>{
  const ctx={syncedAt:'2026-12-10T11:42:00Z',developments:[{id:1,name:'Projet'}],esc:s=>s.replace(/</g,'&lt;'),user:{id:4}}
  const row=entry(33,square())
  Object.assign(row.lot,{number:'<script>',clientId:'SECRET',price:'CONFIDENTIEL'})
  const html=map.tour(ctx,[row])
  assert.match(html,/Zone WGS84/)
  assert.match(html,/2026-12-10T11:42:00Z/)
  assert.match(html,/Fiche n° 33/)
  assert.doesNotMatch(html,/SECRET|CONFIDENTIEL|<script>|https?:/)
  assert.throws(()=>map.tour({...ctx,syncedAt:null},[row]))
  assert.throws(()=>map.tour({...ctx,user:{restrictions:['exports']}},[row]))
})
test('Contour ouvert, coordonnées finies, absence de boucles',()=>{
  for(const contour of [[],[[0,0],[1,0]],[[0,0],[1,1],[1,0],[0,1]],[[0,0],[1,1],[2,2]],square(0,100),[...square(),[0,0]],square(NaN),square(180)]){
    assert.throws(()=>map.validate({contour}))
  }
  assert.throws(()=>map.validate({contour:square(),anything:true}))
})
test('GEO030 refus GPS et position déclarée, GEO027 et GEO028 comparaison des fonds', {skip:!process.env.CHROMIUM_PATH}, async()=>{
  const {chromium}=createRequire(import.meta.url)('playwright')
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  try{
    const page=await browser.newPage({viewport:{width:360,height:820}})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    await page.setContent('<style>*{box-sizing:border-box}.geo-row{display:flex;flex-wrap:wrap}</style><main class="geo560"></main>')
    await page.addStyleTag({path:'public/geo-map.css'})
    await page.addScriptTag({path:'public/geo-map.js'})
    const lot=entry(45,square(-5.02,5.14,.002,.003))
    await page.evaluate(({record,lot})=>{
      geomap.render({root:document.querySelector('main'),records:[record],lot,lots:[lot],developments:[],writable:true,
        esc:s=>String(s).replaceAll('<','&lt;'),notify:msg=>{throw Error(msg)}})
    },lot)
    const el=k=>page.locator('[data-map="'+k+'"]')
    await el('gps').click()
    await page.waitForFunction(()=>/refusée|indisponible/.test(document.querySelector('[data-map=source]').innerText))
    await el('point').fill('-5.019 5.141')
    await el('manual').click()
    assert.match(await el('source').innerText(),/Position déclarée/)
    await page.click('summary')
    const first=await page.locator('polygon').first().getAttribute('points')
    for(const k of ['A','B']){
      await el('provider'+k).fill('Fond '+k)
      await el('rights'+k).fill('Interne')
      await el('file'+k).setInputFiles({name:k+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({type:'LineString',coordinates:[[-5.019,5.14],[-5.02,5.141]]}))})
      await page.waitForFunction(k=>document.querySelector('[data-map=meta'+k+']').textContent.includes('Interne'),k)
    }
    assert.equal(await page.locator('polyline').count(),2)
    for(const k of ['A','B']){
      await el('only'+k).click()
      assert.equal(await page.locator('polyline').count(),1)
      assert.equal(await page.locator('polygon').first().getAttribute('points'),first)
      assert.equal(await page.locator('[data-choose="45"]').count(),1)
    }
    await el('drawZone').click()
    for(const [x,y] of [[50,40],[80,60],[40,100]])await el('canvas').click({position:{x,y}})
    assert.equal((await el('zone').inputValue()).split('\n').length,3)
    await el('mode').selectOption('zone')
    assert.match(await el('count').innerText(),/distance directe/)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})

// Mesures et contrôles métriques du plan de terrain.
globalThis.polygonClipping=polygonClipping
await import('./public/survey.js')
const {proximity,relation,matchesZone,landBalance,metricInput,nearby,segments,closure,residuals,blank,model,renderSvg}=surveyTools
const rect=(x,y,w=20,h=27)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]]
const a=rect(0,0), b=rect(20,0)
test('GEO021 · distance au bord, centre hors rayon',()=>{
  assert.equal(proximity([0,1],rect(1900,0,500)),1900)
  assert.equal(proximity([2,1],a),0)
})
test('GEO022 · distinction zone incluse et intersection',()=>{
  assert.equal(matchesZone(a,rect(10,0),true),false)
  assert.equal(matchesZone(a,rect(10,0),false),true)
  assert.equal(matchesZone(a,rect(-1,-1,50,50),true),true)
})
test('GEO023–024 · les deux voisins restent candidats sur la limite',()=>{
  assert.deepEqual([a,b].filter(r=>proximity([20,3],r)===0),[a,b])
  assert.equal(relation(a,b),'frontière')
  assert.equal(relation(a,rect(20,27)),'contact ponctuel')
  assert.equal(relation(a,rect(4,3)),'recouvrement')
})
test('GEO028 · transformer un clic au même zoom après changement de couche',()=>{
  const data={...blank(),rings:[a],crs:'LOCAL M'}
  const points=[]
  for(const base of [[],[rect(-12,4)]]){
    const v=model({...data,base})
    renderSvg(v,data,{zoom:2,selected:'0-1',transform:t=>points.push(t.inverse({x:380,y:226}))})
  }
  assert.deepEqual(points,[[20,0],[20,0]])
})
test('GEO032 · pas de conversion implicite',()=>{
  assert.throws(()=>metricInput('A 10 20','ft',false))
  assert.equal(metricInput('A 10 20','ft',true),'A 3.048 6.096')
})
test('GEO033–036 · résidus, tolérance, mesures brutes et translation',()=>{
  assert.deepEqual(residuals('2 3 5 7'),[5])
  assert.deepEqual(nearby(rect(0,0,.02,5),.05),[[1,2],[3,4]])
  assert.equal(closure('5 7; -2 -3'),5)
  assert.deepEqual(segments(a,rect(2,0)),[2,2,2,2])
})
test('GEO037–039 · enclaves, réserves superposées et voie distante',()=>{
  const result=landBalance(a,[rect(2,2,5,8)],[rect(5,15,5,5),rect(7,15,5,5)],[rect(21,0)])
  assert.deepEqual(result,{net:500,reserved:35,usable:465,access:false})
  assert.equal(landBalance(a,[],[],[b]).access,true)
})
