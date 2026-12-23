import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-ref.js'
import './public/land-geo.js'
import './public/land-checks.js'
// Fichiers réels du dépôt : extrait Overture Maps, ODbL 1.0.
globalThis.fetch=async u=>({ok:true,json:async()=>JSON.parse(readFileSync(new URL('./public'+u,import.meta.url),'utf8'))})
const geo=globalThis.landGeo,land=globalThis.landSheets,make=rows=>land.context(rows.map(([sheet,cells],i)=>({id:i+1,sheet,cells})),'2026-12-20')
const X=395000,Y=593000,box=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([a,b])=>(X+a)+' '+(Y+b)).join('\n'),run=(ctx,id,more={})=>geo.check({ctx,lots:[],developments:[],...more},'parcelles',ctx.rows('parcelles').find(r=>r.id===id)),get=(l,t)=>l.find(x=>x.title===t)

test('eau et aires protégées · vraies données, silence jamais conforme',async()=>{
  const ctx=make([['parcelles',{designation:'Banco',lat:5.39,lon:-4.05}],['parcelles',{designation:'Bouaké',lat:7.69,lon:-5.03}],['parcelles',{designation:'Mer',lat:5.0,lon:-3.7}]])
  assert.match(get(run(ctx,1),'Eau et aires protégées (données ouvertes)').detail,/non chargées/)
  await landRef.prepare([[-4.05,5.39],[-5.03,7.69],[-3.7,5.0]])
  const a=get(run(ctx,1),'Aire protégée ou forêt classée');assert.equal(a.tone,'danger');assert.match(a.detail,/Banco.*SODEFOR ou à l’OIPR/s)
  const b=get(run(ctx,2),'Aire protégée ou forêt classée');assert.equal(b.tone,'off');assert.match(b.detail,/qu’une partie/)
  const c=get(run(ctx,3),'Mer et lagune');assert.equal(c.tone,'danger');assert.match(c.detail,/^Mer/)
})
test('recul de l’eau · aucune valeur proposée, référence citée',async()=>{
  const spot={designation:'Rive',lat:5.3100,lon:-3.98,commune:'Marcory'},far=make([['parcelles',spot]]),x=globalThis.landChecks.around(geo.shape(spot)).find(x=>x.kind==='Lagune')
  assert.ok(x&&x.d>30,'lagune à '+x?.d);assert.match(get(run(far,1),'Mer et lagune').detail,/à saisir/);assert.equal(get(run(far,1),'Mer et lagune').tone,'off')
  const rule=(distance,more={})=>['reculs',{element:'Lagune',distance,reference:'Décision essai 1',date:'2026-02-01',...more}]
  const bad=get(run(make([['parcelles',spot],rule(Math.ceil(x.d)+50)]),1),'Mer et lagune');assert.equal(bad.tone,'danger');assert.match(bad.detail,/Décision essai 1 du 01\/02\/2026/)
  assert.equal(get(run(make([['parcelles',spot],rule(10)]),1),'Mer et lagune').tone,'ok');assert.equal(get(run(make([['parcelles',spot],rule(5000,{commune:'Bouaké'})]),1),'Mer et lagune').tone,'off')
})
test('voies · règle par type, commune prioritaire, axe et bord distingués',()=>{
  const road=(forme,contour,more={})=>['zones',{nom:'V',nature:'Emprise de voie',voie:'Route principale',forme,contour,...more}],rule=(distance,more={})=>['reculs',{element:'Route principale',distance,reference:'Texte essai',...more}],line=(X-50)+' '+(Y-10)+'\n'+(X+90)+' '+(Y-10),plot=['parcelles',{designation:'P',commune:'Cocody',contour:box(0,0,20,20)}]
  const t=rows=>(geo.spatial(make([plot,...rows])).get(1)||[]).map(x=>[x.title,x.tone].join())
  assert.deepEqual(t([road('Ligne',line)]),[]);assert.deepEqual(t([road('Ligne',line),rule(15)]),['Recul insuffisant,danger']);assert.deepEqual(t([road('Ligne',line),rule(15),rule(5,{commune:'Cocody'})]),[])
  assert.deepEqual(t([road('Surface',box(-10,-20,60,10)),rule(15,{depuis:'Axe'})]),['Recul à mesurer depuis l’axe,warn']);assert.deepEqual(t([road('Ligne',line,{recul:5}),rule(15)]),[])
  assert.throws(()=>land.complete('reculs',{element:'Mer',distance:100}),/Texte ou décision/)
})
test('îlot, lot et réserve · comparés au lotissement importé',()=>{
  const lots=[{id:1,developmentId:1,blockCode:'04',number:'12',area:400,usageType:'Commercialisable'},{id:2,developmentId:1,blockCode:'4',number:'13',area:400,usageType:'Espace vert'}],developments=[{id:1,name:'Les Rosiers',city:'Cocody',planVersion:'2'}],p=(ilot,lot,more={})=>({designation:'T',lotissement:'LES ROSIERS',ilot,lot,...more}),one=c=>run(make([['parcelles',c]]),1,{lots,developments})
  assert.equal(get(one(p('Îlot 4','12')),'Îlot dans le lotissement').tone,'ok');assert.match(get(one(p('9','12')),'Îlot dans le lotissement').detail,/n’existe pas/);assert.equal(get(one(p('4','99')),'Îlot dans le lotissement').tone,'danger');assert.equal(get(one(p('4','13')),'Réserve du lotissement').tone,'danger')
  assert.equal(get(run(make([['parcelles',p('4','12')]]),1),'Îlot dans le lotissement').tone,'off')
  const both=make([['parcelles',p('4','13',{contour:box(0,0,20,20)})],['parcelles',{designation:'Voisin',contour:box(10,0,20,20)}]]);assert.match(get(run(both,2,{lots,developments}),'Réserve du lotissement').detail,/200 m²/)
})
test('morcellement · l’enfant reste dans la mère, somme et boucle',()=>{
  const ctx=make([['parcelles',{designation:'Mère',contour:box(0,0,40,20)}],['parcelles',{designation:'A',mere:1,contour:box(0,0,20,20)}],['parcelles',{designation:'B',mere:1,contour:box(20,0,25,20)}],['parcelles',{designation:'C',mere:5}],['parcelles',{designation:'D',mere:4}]])
  assert.equal(get(run(ctx,2),'Contenue dans la parcelle mère').tone,'ok');assert.match(get(run(ctx,3),'Dépasse la parcelle mère').detail,/100 m² en dehors/);assert.equal(get(run(ctx,1),'Morcellement').tone,'danger');assert.match(get(run(ctx,4),'Parcelle mère').detail,/boucle/)
  assert.ok(!(geo.spatial(ctx).get(1)||[]).some(x=>/Chevauche/.test(x.title)))
})
test('compensations villageoises · part prévue, attributaire et vente',()=>{
  const d={id:1,name:'L',area:1000},lot=(id,usageType,area,more={})=>({id,developmentId:1,blockCode:'A',number:String(id),area,usageType,...more}),lots=[lot(1,'Commercialisable',600),lot(2,'Compensation',200),lot(3,'Espace vert',200)],check=(rows,l=lots)=>geo.check({ctx:make(rows),lots:l,developments:[d]},'developments',d),op=village=>['operations',{nom:'O',programme:1,village}]
  assert.equal(get(check([]),'Compensation villageoise').tone,'warn');const low=get(check([op(40)]),'Compensation villageoise');assert.equal(low.tone,'danger');assert.match(low.detail,/25 %.*40 %/);assert.equal(get(check([op(25)]),'Compensation villageoise').tone,'ok');assert.equal(get(check([op(25)]),'Attributaires des compensations').tone,'warn')
  assert.equal(get(check([op(25),['ventes',{reference:'V-1',lot:2,etat:'Promesse'}]]),'Compensation mise en vente').tone,'danger')
})
