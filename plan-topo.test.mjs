// DXF binaire, faces OBJ, raccordement d’un lotissement, reculs sur les voies ouvertes et contours multiples importés.
// Tous les fichiers sont construits par programme, voir fixtures/topo-essai.mjs.
import assert from 'node:assert/strict'
import test from 'node:test'
import './public/fflate.min.js'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-ref.js'
import './public/land-checks.js'
import './public/land-setback.js'
import './public/land-geo.js'
import './public/land-files.js'
import './public/plan-dxf.js'
import './public/plan-core.js'
import './public/plan-access.js'
import './public/plan-model.js'
import './public/surveyor-core.js'
import {binaryDxf,houseObj} from './fixtures/topo-essai.mjs'

const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,a+' ≠ '+b),box=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
const items=[{type:'line',layer:'PARCELLES',pts:[[395800.123,593700.456,0],[395820,593700,0],[395820,593680,0]],closed:true},{type:'line',layer:'EAUX_USEES',pts:[[395801,593601,-1.25],[395805,593600,2]],closed:false,color:3,weight:50},{type:'point',layer:'BORNES',pts:[[395801,593602,3]]},{type:'arc',layer:'0',pts:[[395804,593605,0]],r:2.5,from:350,to:20},{type:'text',layer:'TEXTES',pts:[[395801,593601,0]],text:'Îlot 4 · 500 m²',h:2,rot:30,align:'middle'}]

test('DXF binaire · même dessin que le texte, anciens et nouveaux codes, dans les trois lecteurs',()=>{
  const text=planDxf.write({items}),want=planDxf.parse(text)
  for(const old of [false,true]){
    const bytes=new Uint8Array(binaryDxf(text,{old})),got=planDxf.parse(dxfBinary.text(bytes));assert.deepEqual(got,want)
    // Un tampon décalé dans une archive se lit pareil.
    const shifted=new Uint8Array(bytes.length+7);shifted.set(bytes,7);assert.equal(dxfBinary.convert(shifted.subarray(7)),dxfBinary.convert(bytes))
    const map=landFiles.read([{name:'plan.dxf',bytes}],32630);assert.equal(map.rows.find(r=>r.form==='Surface').name,'PARCELLES 1');near(map.rows[0].area,landGeo.area(items[0].pts),.5)
    assert.ok(surveyCore.parse('plan.dxf',dxfBinary.text(bytes)).points.some(p=>p.code==='BORNES'&&p.z===3))
  }
  assert.equal(dxfBinary.text(new TextEncoder().encode(text)),text)
})
test('DXF binaire · commentaire, accents Windows, valeurs longues et données brutes',()=>{
  const text=['999','Commentaire d’essai','0','SECTION','2','ENTITIES','0','LINE','5','1F','8','Clôture','10','1.5','20','-2.25','11','3','21','4','160','-9007199254740993','290','1','310','00FFA0','1071','-70000','0','ENDSEC','0','EOF'].join('\n')
  for(const old of [false,true]){
    const out=dxfBinary.convert(binaryDxf(text.replace('’',' '),{old,latin:true})).split('\n')
    assert.ok(out.includes('Clôture')&&out.includes('-9007199254740993')&&out.includes('00FFA0')&&out.includes('-70000'));assert.deepEqual(planDxf.parse(out.join('\n')).items[0].pts,[[1.5,-2.25,0],[3,4,0]])
  }
})
test('DXF binaire · fichier tronqué, code inconnu ou faux binaire refusés',()=>{
  const good=binaryDxf(planDxf.write({items}));for(const n of [18,22,30,200,good.length-3])assert.throws(()=>dxfBinary.convert(good.subarray(0,n)),/tronqué/)
  assert.throws(()=>dxfBinary.convert(Buffer.concat([good.subarray(0,22),Buffer.from([0,0]),Buffer.from('SECTION\0'),Buffer.from([200,0]),Buffer.alloc(40)])),/Code 200/)
  const nan=Buffer.concat([good.subarray(0,22),Buffer.from([0,0,88,0,10,0]),Buffer.from([0,0,0,0,0,0,248,127])]);assert.throws(()=>dxfBinary.convert(nan),/abîmé/);assert.throws(()=>dxfBinary.convert(Buffer.from('0\nSECTION\n')),/pas un DXF binaire/)
})

test('OBJ · faces, numéros négatifs, axe Y, limite et repère de la vue',()=>{
  const m=planModel.parse(houseObj());assert.equal(m.triangles,24*24*2+6*2+2);assert.equal(m.bad,0);near(m.size[0],24);near(m.center[0],395812);assert.ok(m.pos.every(x=>Math.abs(x)<=12.001))
  const y=planModel.parse('v 0 0 0\nv 1 0 0\nv 1 5 0\nf 1 2 3\n',{up:'y'});assert.deepEqual(y.size,[1,0,5])
  const bad=planModel.parse('v 0 0 0\nv 1 0 0\nv 1 5 0\nf 1 2 3\nf 1 2 9\nf 1 0 2\nf 1 2\nf 1 \\\n 2 3');assert.deepEqual([bad.triangles,bad.bad],[2,3])
  const over=planModel.parse(houseObj(),{max:100});assert.ok(over.over&&!over.pos&&over.triangles>1000);assert.equal(planModel.parse('v 1 2 3\n').triangles,0);assert.throws(()=>planModel.parse('f 1 2 3'),/Aucun sommet/);assert.throws(()=>planModel.parse('v a 2 3'),/illisible/)
  // Vue de dessus : l’est à droite, le nord en haut, le haut vers l’œil.
  const at=(v,p)=>{const k=planModel.matrix(planModel.limit(v),[2,2,2],1);return [0,1,2].map(i=>k[i]*p[0]+k[4+i]*p[1]+k[8+i]*p[2])}
  const top=planModel.VIEWS.dessus,face=planModel.VIEWS.face;assert.ok(at(top,[1,0,0])[0]>.5&&at(top,[0,1,0])[1]>.5&&at(top,[0,0,1])[2]<0);assert.ok(at(face,[0,0,1])[1]>.5&&at(face,[0,-1,0])[2]<0)
  assert.deepEqual(planModel.limit({turn:-30,tilt:200,zoom:99}),{turn:330,tilt:90,zoom:20})
})

const ground=box(396000,593700,200,150),opts={width:20,depth:25,road:12,run:4,facility:0}
test('lotissement · la rue rejoint la voie, dans l’axe, avec sa distance hors du terrain',()=>{
  const plans=planCore.layouts(ground,opts).plans,road={nom:'Rue existante',source:'registre',closed:false,pts:[[395990,593600],[395990,593950]]}
  for(const p of plans){
    const a=planAccess.connect(ground,p,[road],{reach:30});assert.equal(a.state,'tout',p.name);assert.equal(a.served,p.lots.length)
    const l=a.links[0].best;near(l.out,10,.01);near(l.pts[1][0],395990,.01);assert.ok(l.straight);assert.ok(p.lots.every(x=>!landGeo.inside(l.pts[0],x.ring)))
  }
  assert.equal(planAccess.connect(ground,plans[0],[],{reach:30}).state,'aucune');assert.equal(planAccess.connect(ground,plans[0],[road],{reach:5}).state,'aucune')
  // Emprise en surface qui touche le terrain : aucun mètre à ouvrir au dehors.
  const wide=planAccess.connect(ground,plans[0],[{nom:'Emprise',source:'registre',closed:true,pts:box(395988,593600,12,400)}],{reach:0});assert.equal(wide.state,'tout');near(wide.links[0].best.out,0,.01)
})
test('lotissement · une parcelle d’autrui sur le passage empêche le raccordement',()=>{
  const p=planCore.layouts(ground,opts).plans[0],road={nom:'Rue',source:'x',closed:false,pts:[[395980,593600],[395980,593950]]},wall={nom:'Parcelle voisine',pts:box(395985,593500,10,600)}
  const a=planAccess.connect(ground,p,[road],{reach:30,plots:[wall]});assert.equal(a.state,'non');assert.deepEqual(a.blocked,['Parcelle voisine']);assert.equal(a.served,0)
  near(planAccess.outside(ground,[396010,593710],[395990,593710]),10,1e-6);near(planAccess.outside(ground,[396010,593710],[396020,593710]),0)
})

const at=[396000,593700],row={id:1,designation:'Terrain',commune:'Cocody',contour:box(...at,30,20).map(p=>p.join(' ')).join('\n')}
const context=(rules,more=[])=>landSheets.context([{id:1,sheet:'parcelles',cells:{...row,id:undefined}},...rules.map((r,i)=>({id:100+i,sheet:'reculs',cells:r})),...more],'2026-01-01')
test('reculs · voies ouvertes jugées avec la règle saisie, sa source et sa marge',()=>{
  const ctx=context([{element:'Route principale',distance:50,depuis:'Axe',reference:'Texte d’essai'},{element:'Rue',distance:10,depuis:'Bord',reference:'Texte d’essai 2'},{element:'Autoroute',distance:900,reference:'Texte d’essai 3'}])
  const run=(list,span=500)=>Object.fromEntries(landSetback.roads(ctx,row,list,{version:'2026-01',span}).list.map(x=>[x.kind,x]))
  const r=run([{classe:'primary',nom:'Voie A',d:20},{classe:'primary',d:80},{classe:'residential',d:40},{classe:'secondary',d:12},{classe:'footway',d:1}])
  assert.equal(r['Route principale'].tone,'danger');assert.match(r['Route principale'].detail,/Voie A à 20 m pour 50 m · Texte d’essai/);assert.equal(r.Rue.tone,'warn');assert.match(r.Rue.detail,/bord/);assert.equal(r['Route secondaire'].tone,'off');assert.equal(r.Autoroute.tone,'warn');assert.match(r.Autoroute.detail,/500 m/)
  assert.equal(run([{classe:'primary',d:45}])['Route principale'].tone,'warn');assert.equal(run([{classe:'primary',d:90}])['Route principale'].tone,'ok')
  // La fiche ne garde le résultat que pour le même contour et le même compte.
  globalThis.sessionUser={id:7};const s=landGeo.shape(row),flags=()=>{const out=[];landChecks.extra({ctx,lots:[],developments:[]},'parcelles',row,(tone,title,detail)=>out.push({tone,title,detail}),null);return out.filter(x=>/Recul/.test(x.title))}
  assert.match(flags()[0].detail,/non lues/);landSetback.keep(1,s,[{classe:'primary',d:20}],{version:'2026-01',span:500});assert.ok(flags().some(x=>x.tone==='danger'&&/OpenStreetMap par Overture Maps 2026-01/.test(x.detail)))
  assert.equal(landSetback.read(ctx,row,landGeo.shape({...row,contour:box(...at,31,20).map(p=>p.join(' ')).join('\n')})),null);globalThis.sessionUser={id:8};assert.match(flags()[0].detail,/non lues/);delete globalThis.sessionUser
})

test('contours multiples · GeoJSON et KML reliés, vides signalés sur leur partie',()=>{
  const ll=r=>[...r,r[0]].map(p=>landGeo.lonlat(p)),a=ll(box(...at,30,20)),b=ll(box(396100,593700,30,20)),hole=ll(box(396105,593705,5,5))
  const g=landGeo.geojson(JSON.stringify({type:'FeatureCollection',features:[{type:'Feature',properties:{nom:'Domaine'},geometry:{type:'MultiPolygon',coordinates:[[a],[b,hole]]}},{type:'Feature',properties:{nom:'Seul'},geometry:{type:'MultiPolygon',coordinates:[[a]]}}]}))
  assert.deepEqual(g.rows.map(r=>r.name),['Domaine (1)','Domaine (2)','Seul']);assert.ok(g.rows[0].set&&g.rows[0].set===g.rows[1].set);assert.equal(g.rows[2].set,undefined);assert.deepEqual(g.rows.map(r=>r.holes||0),[0,1,0]);assert.equal(g.holes,1)
  const poly=(o,i)=>`<Polygon><outerBoundaryIs><LinearRing><coordinates>${o.map(p=>p.join(',')).join(' ')}</coordinates></LinearRing></outerBoundaryIs>${i?`<innerBoundaryIs><LinearRing><coordinates>${i.map(p=>p.join(',')).join(' ')}</coordinates></LinearRing></innerBoundaryIs>`:''}</Polygon>`
  const k=landGeo.kml(`<kml><Placemark><name>Domaine</name><MultiGeometry>${poly(a)}${poly(b,hole)}</MultiGeometry></Placemark><Placemark><name>Seul</name>${poly(a)}</Placemark></kml>`)
  assert.deepEqual(k.rows.map(r=>[r.name,r.holes||0,!!r.set]),[['Domaine (1)',0,true],['Domaine (2)',1,true],['Seul',0,false]]);for(const r of k.rows)near(r.area,600,1)
})
test('contours multiples · un vrai doublon reste signalé malgré la même référence',()=>{
  const lot={designation:'A',commune:'Cocody',lotissement:'Les Rosiers',ilot:'1',lot:'2',ensemble:'A · 1'},c1=row.contour,c2=box(396100,593700,30,20).map(p=>p.join(' ')).join('\n')
  const flags=(...l)=>{const ctx=landSheets.context(l.map((x,i)=>({id:i+1,sheet:'parcelles',cells:{...lot,...x}})),'2026-01-01');return ctx.risk(ctx.rows('parcelles')[0]).flags.some(f=>/déjà enregistrés/.test(f))}
  // Le lien saisi à la main laisse toujours une trace dans l’indice de risque.
  assert.ok(JSON.stringify(landSheets.context([{id:1,sheet:'parcelles',cells:{...lot,contour:c1}},{id:2,sheet:'parcelles',cells:{...lot,contour:c2}}],'2026-01-01').risk({...lot,contour:c1,id:1})).includes('plusieurs parties'))
  assert.equal(flags({contour:c1},{contour:c2}),false);assert.equal(flags({contour:c1},{contour:c2,ensemble:'B'}),true);assert.equal(flags({contour:c1},{}),true);assert.equal(flags({contour:c1},{contour:c2},{contour:c2,ensemble:''}),true)
})
