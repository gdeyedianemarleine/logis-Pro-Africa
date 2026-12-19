import test from 'node:test'
import assert from 'node:assert/strict'
import polygonClipping from './public/polygon-clipping.min.js'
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
