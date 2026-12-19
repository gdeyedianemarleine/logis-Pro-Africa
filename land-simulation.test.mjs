import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const stock=Object.freeze([Object.freeze({number:'A1',price:5000000})])
const window={}
runInNewContext(readFileSync(new URL('./public/land-simulation.js',import.meta.url),'utf8'),
  {window,state:Object.freeze({lots:stock})})
const {simulate,preview}=window.landSimulation
const base=Object.freeze({road:2000,facilities:1500,green:500,area:500,price:20000,share:50,assigned:null})

test('T-EX224 et T-EX230 · variantes indépendantes et 60 % de rendement',()=>{
  const a=simulate(10000,base)
  const b=simulate(10000,{...base,area:700})
  assert.equal(b.count,8)
  assert.equal(b.remainder,400)
  assert.equal(a.count,12)
  assert.equal(a.sellable,6000)
  assert.equal(a.yieldPercent,60)
  assert.equal(a.value,120000000)
  assert.equal(a.remainder,0)
  assert.equal(simulate(10000,{...base,green:6500}).count,0)
  assert.throws(()=>simulate(10000,{...base,green:6501}),/dépassent/)
  assert.deepEqual(stock,[{number:'A1',price:5000000}])
})
test('T-EX232 · écarts de partage en francs opposés et conservation de la valeur',()=>{
  const {partners:[a,b]}=simulate(10000,{...base,assigned:5})
  assert.equal(a.expected,60000000)
  assert.equal(a.value,50000000)
  assert.equal(a.delta,-10000000)
  assert.equal(b.delta,10000000)
  const {partners}=simulate(10000,{...base,share:35})
  assert.equal(partners[0].lots,4)
  assert.equal(partners[1].lots,8)
  assert.equal(partners[0].delta+partners[1].delta,0)
  assert.throws(()=>simulate(10000,{...base,share:101}),/part/)
  assert.throws(()=>simulate(10000,{...base,assigned:13}),/Attribuez/)
  assert.throws(()=>simulate(10000,{...base,assigned:1.2}),/Attribuez/)
})
test('T-EX243 · aperçu paginé sans création, surfaces décimales et reliquat',()=>{
  const plan=simulate(10000,{...base,area:300.05})
  assert.equal(plan.remainder,299.05)
  const first=preview(plan),last=preview(plan,10)
  assert.equal(first.length,10)
  assert.equal(last.length,9)
  assert.equal(first[9].partner,0)
  assert.equal(last[0].partner,1)
  assert.equal(last[8].number,19)
  assert.equal(last[8].value,6001000)
  assert.deepEqual(stock,[{number:'A1',price:5000000}])
  assert.throws(()=>simulate(10000,{...base,area:0}),/superficie/)
  assert.throws(()=>simulate(10000,{...base,road:-1}),/positives/)
})
