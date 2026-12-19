import test from 'node:test'
import assert from 'node:assert/strict'
import clip from './public/polygon-clipping.min.js'
import './public/geo-topo.js'
globalThis.polygonClipping=clip
const rectangle='A 0 0; B 20 0; C 20 25; D 0 25'
const input={method:'GNSS professionnel',source:'PV fictif 1',technician:'Opérateur A',date:'2025-01-01',crs:'LOCAL M',frame:'Trame commune',
  unit:'m',accuracy:0.03,tolerance:2,distanceTolerance:0.2,near:0.05,outline:rectangle,baseline:rectangle,end:'0 0',roads:'0 0;20 0'}
const lot={id:1,number:'007',blockCode:'04',area:500,developmentId:2}
const project={id:2,planVersion:'A',planRevision:1}
const base={lot,project,lots:[lot],developments:[project],today:'2025-01-02',records:[]}
const calc=(options={},ctx=base)=>geotopo.validate({...input,...options},ctx)
const entry=(data,lotId=1)=>({id:lotId,kind:'topo',lotId,data})
const review=(data,ctx=base)=>geotopo.blockers({...ctx,records:[entry(data)]})
const close=(number,target)=>assert.ok(Math.abs(number-target)<1e-8,number+' au lieu de '+target)

test('GEO031 · méthode, provenance et caractère indicatif du téléphone',()=>{
  const GNSS=calc(),phone=calc({method:'Téléphone'})
  assert.equal(phone.method,'Téléphone')
  assert.ok(review(phone).some(s=>s.includes('téléphone')))
  assert.deepEqual(review(GNSS),[])
  assert.equal(GNSS.source,input.source)
  assert.throws(()=>calc({source:' '}),/carnet/)
  assert.throws(()=>calc({method:'Précis'}),/méthode/)
  assert.throws(()=>calc({report:{alerts:[]}}),/Champs/)
  assert.throws(()=>calc({date:'2025-02-29'}),/Date/)
})
test('GEO032 · source en pieds et conversion explicite par 0,3048',()=>{
  assert.throws(()=>calc({unit:'ft'}),/conversion/)
  assert.throws(()=>calc({unit:'ft',convertFeet:'oui'}),/conversion/)
  assert.throws(()=>calc({crs:'EPSG:4326'}),/métrique/)
  const converted=calc({unit:'ft',convertFeet:true})
  assert.equal(converted.unit,'ft')
  assert.equal(converted.outline,rectangle)
  close(converted.report.net,500*0.3048**2)
  close(converted.report.segments[0].length,6.096)
})
test('GEO033 · calage affine, résidus et témoin exclu de l’ajustement',()=>{
  const d={baseline:'A 0 100;B 80 100;C 80 0;D 0 0',supports:'0 0 0 25;80 0 20 25;0 100 0 0',checks:'80 100 21 0'}
  const result=calc(d)
  assert.equal(result.report.residuals.length,4)
  for(const row of result.report.residuals.slice(0,3)){
    assert.equal(row.kind,'Appui')
    close(row.error,0)
  }
  assert.equal(result.report.residuals[3].kind,'Témoin')
  close(result.report.residuals[3].error,1)
  for(const segment of result.report.segments)close(segment.offset,0)
  assert.match(review(result).join(),/calage/)
  assert.throws(()=>calc({...d,checks:'0 0 0 25'}),/distincts/)
  assert.throws(()=>calc({...d,supports:'0 0 0 0; 10 10 20 20; 11 11 10 10'}),/alignés/)
})
test('GEO034 · revue des bornes voisines sans changement des coordonnées',()=>{
  const shape='A 0 0;A2 0,02 0; B 20 0; C 20 25; D 0 25'
  const result=calc({outline:shape,baseline:shape})
  assert.deepEqual(result.report.nearPairs,[{a:'A',b:'A2',gap:0.02}])
  assert.deepEqual(result.report.footprint[0][1],[0.02,0])
  assert.match(review(result).join(),/quasi confondus/)
  assert.equal(calc({outline:shape,baseline:shape,near:0.02}).report.nearCount,0)
  assert.throws(()=>calc({outline:'A 0 0;B 2 2;C 0 2;D 2 0'}),/croisé/)
})
test('GEO035 · fermeture mesurée avant retour graphique',()=>{
  const d=calc({end:'0,3 0,4'})
  close(d.report.closure,0.5)
  close(d.report.net,500)
  assert.match(review(d).join(),/fermeture/)
  assert.equal(calc({end:''}).report.closure,null)
  assert.match(review(calc({end:''})).join(),/retour/)
})
test('GEO036 · translation de deux mètres à aire constante et appariement par code',()=>{
  const d=calc({baseline:'C 22 25;D 2 25;A 2 0;B 22 0'})
  assert.equal(d.report.delta,0)
  assert.equal(d.report.percent,0)
  assert.deepEqual(d.report.segments.map(s=>s.offset),[2,2,2,2])
  assert.match(review(d).join(),/Déplacement/)
  assert.throws(()=>calc({baseline:'C 20 25;D 0 25;A 0 0;A 20 0'}),/répété/)
})
test('GEO037 · emprise de 540 m² moins enclave de 40 m²',()=>{
  const outline='A 0 0;B 27 0;C 27 20;D 0 20'
  const holes='2 2; 6 2; 6 12; 2 12'
  const d=calc({outline,baseline:outline,holes})
  assert.equal(d.report.gross,540)
  assert.equal(d.report.net,500)
  assert.equal(d.report.delta,0)
  assert.throws(()=>calc({holes:holes+'|'+holes}),/chevauchent/)
  assert.throws(()=>calc({holes:'-1 0;1 0;1 2'}),/limite/)
})
test('GEO038 · union des réserves et découpe aux limites et aux trous',()=>{
  const constraints='-2 0;10 0;10 10;-2 10 | 5 0;15 0;15 10;5 10'
  const d=calc({constraints,holes:'6 2;8 2;8 7;6 7'})
  assert.equal(d.report.net,490)
  assert.equal(d.report.reserved,140)
  assert.equal(d.report.usable,350)
  assert.equal(calc({constraints}).report.reserved,150)
})
test('GEO039 · desserte à vérifier sans voie au contact',()=>{
  assert.equal(calc().report.access,true)
  assert.equal(calc({roads:'-1 10;25 10'}).report.access,true)
  for(const roads of ['','21 0;21 25','2 2;4 2']){
    const d=calc({roads})
    assert.equal(d.report.access,false)
    assert.match(review(d).join(),/Desserte/)
  }
})
test('GEO040 · deux programmes actifs distincts, frontière commune et lot inactif',()=>{
  const second={...lot,id:7,developmentId:3}
  const ctx={...base,lots:[lot,second],developments:[project,{id:3,planVersion:'Autre'}],records:[entry(calc()),entry(calc(),7)]}
  assert.match(geotopo.blockers(ctx).join(),/programmes.*7/)
  second.status='Inactif'
  assert.deepEqual(geotopo.blockers(ctx),[])
  second.status='Disponible'
  ctx.records[1]=entry(calc({outline:'A 20 0;B 40 0;C 40 25;D 20 25'}),7)
  assert.deepEqual(geotopo.blockers(ctx),[])
  ctx.records[1]=entry(calc({frame:'Autre grille'}),7)
  assert.deepEqual(geotopo.blockers(ctx),[])
})
test('Rapport · 485 m² sur 500 m², valeur inconnue, version et contour périmés',()=>{
  const outline='A 0 0;B 19.4 0;C 19.4 25;D 0 25'
  const d=calc({outline,baseline:outline})
  close(d.report.delta,-15)
  close(d.report.percent,-3)
  assert.match(review(d).join(),/superficie/)
  for(const area of [0,null,undefined]){
    const unknown=calc({},{...base,lot:{...lot,area}})
    assert.equal(unknown.report.percent,null)
    assert.equal(unknown.report.delta,null)
  }
  assert.match(geotopo.blockers(base).join(),/Rapport/)
  assert.match(review(calc(),{...base,project:{...project,planRevision:2}}).join(),/changé/)
  assert.match(geotopo.blockers({...base,records:[entry(calc()),{kind:'map',id:2,lotId:1,data:{}}]}).join(),/changé/)
})

test('GEO032 · import du CSV sans conversion implicite, unités incompatibles refusées',()=>{
  const raw=geotopo.readSurvey('borne;x;y;unite\nA;0;0;ft\nB;20;0;ft\nC;20;25;ft\nD;0;25;ft')
  assert.equal(raw.unit,'ft')
  assert.throws(()=>calc(raw),/conversion/)
  assert.throws(()=>geotopo.readSurvey('borne;x;y;unite\nA;1;0;m\nB;2;1;ft'),/mélangez/)
  assert.throws(()=>geotopo.readSurvey('borne;x;y;unite\nA;;0;m'),/Ligne/)
})
test('GEO040 · comparaison interprogramme des versions WGS84 courantes',async()=>{
  await import('./public/geo-map.js')
  const map=(id,lotId,x)=>({id,lotId,kind:'map',data:{contour:[[x,5],[x+0.001,5],[x+0.001,5.001],[x,5.001]]}})
  const ctx={...base,lots:[lot,{id:7,developmentId:3}],records:[map(1,1,-5),map(2,7,-4.9995)]}
  assert.deepEqual(geotopo.conflicts(ctx),[7])
  ctx.records.push(map(3,7,-4.999))
  assert.deepEqual(geotopo.conflicts(ctx),[])
})
