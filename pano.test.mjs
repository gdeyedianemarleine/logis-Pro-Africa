// Visite 360° · géométrie de la visionneuse et contrôle des images.
import test from 'node:test'
import assert from 'node:assert/strict'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-pano.js'
const p=panoCore,near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-6,m+' '+a+' '+b)
test('un point au centre de la vue tombe au centre de l’écran',()=>{
  for(const view of [{yaw:0,pitch:0,fov:75},{yaw:170,pitch:-40,fov:50}]){const q=p.project(view,view,1.6);near(q.x,0,'x');near(q.y,0,'y');assert.ok(q.visible)}
  const right=p.project({yaw:0,pitch:0,fov:90},{yaw:20,pitch:10},1);assert.ok(right.x>0&&right.y>0)
  near(p.project({yaw:0,pitch:0,fov:90},{yaw:45,pitch:0},1).x,1,'bord');assert.equal(p.project({yaw:0,pitch:0,fov:90},{yaw:180,pitch:0},1).visible,false)
  assert.ok(p.project({yaw:175,pitch:0,fov:60},{yaw:-175,pitch:0},1).x>0)
})
test('l’orientation du téléphone donne le cap et le site visés',()=>{
  const flat=p.aim(0,90,0);near(flat.yaw,0,'nord');near(flat.pitch,0,'horizon')
  near(p.aim(270,90,0).yaw,90,'est');near(p.aim(0,120,0).pitch,30,'vers le haut');near(p.aim(0,0,0).pitch,-90,'vers le sol')
})
test('les points d’intérêt se relisent et l’image est contrôlée',()=>{
  const list=[{yaw:12.34,pitch:-5,label:'Borne B12 ; nord'},{yaw:200,pitch:0,label:'Accès\nroute'}];assert.deepEqual(p.parse(p.format(list)),[{yaw:12.3,pitch:-5,label:'Borne B12 ; nord'},{yaw:-160,pitch:0,label:'Accès route'}])
  assert.doesNotThrow(()=>p.accept({size:1e6,type:'image/jpeg',width:4096,height:2048}));for(const [bad,why] of [[{size:50e6,type:'image/jpeg'},/40 Mo/],[{size:1,type:'image/svg+xml'},/JPEG/],[{size:1,width:4000,height:3000},/équirect/],[{size:1,width:20000,height:10000},/pixels/]])assert.throws(()=>p.accept(bad),why)
  assert.throws(()=>landSheets.complete('panoramas',{titre:'Vue',date:'2026-12-23'}),/Rattachez/)
})
