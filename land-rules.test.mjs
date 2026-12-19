import test from 'node:test'
import assert from 'node:assert/strict'
import './public/land-rules.js'

const project={ownerId:4,regime:'Rural',planVersion:'A',visa:'V-1',reviewedBy:'direction',area:10000}
const mandate={ownerId:4,start:'2026-01-01',end:'2026-12-31',landRight:'Réservation et vente'}
const lot={status:'Disponible',price:1000000,area:6000,usageType:'Commercialisable'}
const reasons=(p,l,m)=>logisLand.reasons(p,l,m,'2026-12-31')
test('EX141, EX249, EX255 et EX493 · motifs cumulés et mandat global actif',()=>{
  assert.deepEqual(reasons(project,lot,[mandate]),[])
  const issues=reasons({...project,regime:'À qualifier',visa:null},{...lot,freeze:'Litige',usageType:'Compensation'},[])
  assert.equal(issues.length,5)
  for(const change of [{propertyId:1},{ownerId:5},{end:'2026-12-30'},{landRight:'Gestion seule'}]){
    assert.equal(reasons(project,lot,[{...mandate,...change}]).length,1)
  }
  assert.equal(reasons(project,{...lot,freeze:'Technique'},[mandate]).length,1)
})
test('EX226–230 · les réserves hors lots et les espaces verts sont comptés une seule fois',()=>{
  assert.deepEqual(logisLand.balance({...project,roadArea:2000.15,facilityArea:999.85},
    [lot,{area:999.99,usageType:'Espace vert'}]),{residual:0.01,yieldPercent:60})
})

test('EX249, EX255, EX493 · une fiche de lot importée sans prix entier fiable reste hors du stock vendable',()=>{
  for(const price of [undefined,NaN,Infinity,0,-3,2.5,Number.MAX_SAFE_INTEGER+1]){
    assert.match(reasons(project,{...lot,price},[mandate]).join(),/Prix positif/)
  }
  assert.deepEqual(reasons(project,{...lot,price:1},[mandate]),[])
})
