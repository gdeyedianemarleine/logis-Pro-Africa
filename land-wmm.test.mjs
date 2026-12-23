import test from 'node:test'
import assert from 'node:assert/strict'
import './public/land-wmm.js'
const w=globalThis.landWmm,near=(a,b,e)=>assert.ok(Math.abs(a-b)<=e,a+' ≠ '+b)

// Valeurs calculées par le paquet libre pygeomag 1.1.0 avec le même fichier WMM_2025.COF.
test('déclinaison, intensité et inclinaison conformes au calcul de référence',()=>{
  for(const [lat,lon,h,day,d,f,i] of [[5.36,-3.95,0,'2026-12-24',-3.3698863142,31991.8102313,-17.3112283901],[80,0,0,'2025-01-01',1.2814821162,55178.4546203,83.2105795423],[0,120,0,'2025-01-01',-.1582741438,41064.2940916,-14.9306012649],[4.4,-7.5,0,'2029-01-01',-4.4725002650,31466.5541920,-19.8902137536]]){
    const r=w.field(lon,lat,day,h);near(r.declination,d,1e-6);near(r.f,f,1e-3);near(r.inclination,i,1e-6)
  }
})
test('variation annuelle, précision et période de validité',()=>{
  const r=w.declination(-3.95,5.36,'2026-12-24');near(r.drift,.1258,.001);near(r.error,.31,.01);assert.equal(r.model.name,'WMM2025')
  assert.ok(Number.isFinite(w.declination(-3.95,5.36,'2029-12-31').drift));assert.ok(Number.isFinite(w.declination(-3.95,5.36,'2028-02-29').drift))
  assert.throws(()=>w.field(-4,5,'2030-01-01'),/31\/12\/2029/);assert.throws(()=>w.field(-4,5,'2024-12-31'),/valable/);assert.throws(()=>w.field(-4,95,'2026-01-01'),/Position/)
})
