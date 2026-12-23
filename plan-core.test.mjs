import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import './public/land-core.js'
import {landSheets as service} from './land-sheets.mjs'

const core=globalThis.landCore,plan=globalThis.planCore,sheets=globalThis.landSheets
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,a+' ≠ '+b)
const ring=r=>r.map(p=>p.join(' ')).join('\n'),box=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
const ctx=(rows,contacts=[])=>Object.assign(sheets.context(rows.map((r,i)=>({id:r.id||i+1,sheet:r.sheet,cells:r.cells})),'2026-06-15'),{contacts})
const X=395800,Y=593700

test('riverains et voies · côté, sens et propriétaire d’après les parcelles voisines',()=>{
  const c=ctx([
    {id:1,sheet:'parcelles',cells:{designation:'P1',contour:ring(box(X,Y,20,25))}},
    {id:2,sheet:'parcelles',cells:{designation:'P2',ilot:'4',lot:'8',proprietaire:7,contour:ring(box(X+20,Y,20,25))}},
    {id:3,sheet:'parcelles',cells:{designation:'P3',contour:ring(box(X,Y+25,40,25))}},
    {id:4,sheet:'zones',cells:{nom:'Rue des Jardins',nature:'Emprise de voie',contour:ring(box(X-50,Y-12,200,12))}},
    {id:5,sheet:'parcelles',cells:{designation:'Loin',contour:ring(box(X+300,Y,20,25))}}],[{id:7,name:'Voisin Essai'}])
  const row=c.rows('parcelles').find(r=>r.id===1),sides=plan.neighbours(c,row),by=Object.fromEntries(sides.map(s=>[s.side,s]))
  assert.deepEqual(Object.keys(by).sort(),['Est','Nord','Ouest','Sud'])
  assert.equal(by.Est.text,'Îlot 4 Lot 8 (Voisin Essai)');assert.equal(by.Nord.text,'P3');assert.equal(by.Ouest.text,'')
  assert.equal(by.Sud.list[0].kind,'voie');assert.equal(by.Sud.text,'Rue des Jardins');near(by.Sud.length,20)
  const f=plan.facade(c,row);assert.deepEqual([f.side,f.corner,f.major,f.typed],['Sud',false,true,false])
  assert.equal(plan.facade(c,{...row,facade:'Est'}).side,'Est')
  // Une seconde voie, non parallèle, à l’ouest : lot d’angle.
  assert.equal(plan.facade(c,row,[{nom:'Voie ouest',nature:'residential',pts:[[X-6,Y-40],[X-6,Y+90]]}]).corner,true)
  // Le sens de saisie du contour ne change pas l’orientation.
  const back={...row,contour:ring(box(X,Y,20,25).reverse())};assert.equal(plan.neighbours(c,back).find(s=>s.text==='P3').side,'Nord')
  assert.throws(()=>plan.neighbours(c,{id:9,designation:'x'}),/contour/)
})

test('découpages avec voirie · chaque lot longe une rue, surfaces exactes et variantes classées',()=>{
  const r=plan.layouts(box(0,0,200,150),{width:20,depth:25,road:12,run:6,facility:5})
  assert.ok(r.plans.length>=2);near(r.total,30000)
  for(const p of r.plans){
    near(p.sale+p.facility+p.road+p.rest,r.total,1e-4)
    assert.ok(p.facility>=r.total*.05-1e-6);assert.ok(p.lots.every(l=>l.front>=12&&l.area>=400))
    // Les lots ne se recouvrent pas et restent dans le terrain.
    for(const l of p.lots)for(const [x,y] of l.ring)assert.ok(x>=-1e-6&&x<=200+1e-6&&y>=-1e-6&&y<=150+1e-6)
    p.lots.forEach((a,i)=>p.lots.slice(i+1).forEach(b=>assert.ok(!landGeo.overlap(a.ring,b.ring)||landGeo.overlap(a.ring,b.ring)<1e-3)))
  }
  for(let i=1;i<r.plans.length;i++)assert.ok(r.plans[i-1].sale>=r.plans[i].sale)
  assert.deepEqual(plan.layouts(box(0,0,200,150),{width:20,depth:25,road:12,run:6,facility:5}),r)
  assert.throws(()=>plan.layouts(box(0,0,15,15),{}),/Aucun lot/)
  assert.throws(()=>plan.layouts(box(0,0,200,150),{road:1}),/voie/)
  assert.throws(()=>plan.layouts(box(0,0,5000,5000),{}),/1 500 lots/)
})
test('terrain rentrant · aucun lot coupé en deux ni à cheval sur la limite',()=>{
  const L=[[0,0],[200,0],[200,80],[90,80],[90,200],[0,200]],r=plan.layouts(L,{width:20,depth:25,road:10,run:6})
  for(const p of r.plans)for(const l of p.lots){assert.deepEqual(core.defects(l.ring),[]);assert.ok(!l.ring.some(([x,y])=>x>90+1e-6&&y>80+1e-6))}
})

test('prix d’un lot · règle de l’îlot avant celle du lotissement, détail exact',()=>{
  const rows=[{id:1,actif:true,lotissement:3,base:20000},{id:2,actif:true,lotissement:3,ilot:'B',base:25000,angle:10,voie:5,arrondi:50000},{id:3,actif:false,lotissement:4,base:1}]
  assert.equal(plan.rule(rows,{developmentId:3,blockCode:'b'}).id,2);assert.equal(plan.rule(rows,{developmentId:3,blockCode:'A'}).id,1);assert.equal(plan.rule(rows,{developmentId:4}),null)
  const r=plan.price(rows[1],501,{corner:true,major:true});assert.equal(r.value,14400000);near(r.lines.reduce((n,l)=>n+l[1],0),r.value)
  assert.equal(plan.price(rows[0],500).value,10000000);assert.throws(()=>plan.price(rows[0],0),/surface/)
})

test('solde · factures du dossier, facture sans dossier du propriétaire et vente du lot',()=>{
  const c=ctx([{id:1,sheet:'parcelles',cells:{designation:'P',proprietaire:7}},{id:2,sheet:'dossiers',cells:{objet:'D',parcelle:1}},
    {id:3,sheet:'factures',cells:{reference:'F1',client:7,dossier:2,type:'Facture',ht:100000,tva:0,etat:'Émise'}},{id:4,sheet:'factures',cells:{reference:'F2',client:7,type:'Facture',ht:50000,tva:0,etat:'Brouillon'}}])
  const d=plan.due(c,c.rows('parcelles')[0]);assert.equal(d.total,100000);assert.deepEqual(d.list.map(x=>x.name),['F1'])
  const paid=ctx([{id:1,sheet:'parcelles',cells:{designation:'P',proprietaire:7}},{id:3,sheet:'factures',cells:{reference:'F1',client:7,type:'Facture',ht:100000,tva:0,etat:'Émise'}},{id:4,sheet:'factures',cells:{reference:'A1',client:7,type:'Avoir',ht:40000,tva:0,etat:'Émise'}},{id:5,sheet:'reglements',cells:{reference:'R',facture:3,montant:60000}}]);assert.equal(plan.due(paid,paid.rows('parcelles')[0]).total,0)
})

test('campagne de remise · contrôle sur le serveur : dates, comptant, plafond et prix',()=>{
  const db=new DatabaseSync(':memory:')
  db.exec("CREATE TABLE records(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(kind,id));CREATE TABLE counters(kind TEXT PRIMARY KEY,n INTEGER);INSERT INTO counters VALUES('landRows',0);CREATE TABLE audit(action,kind,id,actor);CREATE TABLE idempotency_keys(kind,token,payload,recordId);INSERT INTO records VALUES('contacts','1','{\"id\":1,\"name\":\"Client\"}'),('lots','1','{\"id\":1,\"developmentId\":5}'),('lots','2','{\"id\":2,\"developmentId\":6}'),('developments','5','{\"id\":5}'),('developments','6','{\"id\":6}')")
  const land=service(db,k=>db.prepare('SELECT data FROM records WHERE kind=?').all(k).map(r=>JSON.parse(r.data)));let n=0
  const send=ops=>land.batch(ops,'essai-campagne-'+(++n),{id:1,name:'Direction',login:'chef',role:'manager'}).rows
  const [promo]=send([{op:'add',sheet:'campagnes',cells:{nom:'Rentrée',lotissement:5,debut:'2026-09-01',fin:'2026-09-30',remise:10,condition:'Paiement comptant',plafond:1}}])
  const need=Object.fromEntries(sheets.sheets.ventes.columns.filter(c=>c.required).map(c=>[c.key,c.type==='ref'?1:c.type==='date'?'2026-09-10':c.type==='money'?900000:'V']))
  const sale=o=>({op:'add',sheet:'ventes',cells:{...need,lot:1,date:'2026-09-10',prix:900000,public:1000000,campagne:promo.id,...o}})
  assert.throws(()=>send([sale({date:'2026-10-01'})]),/hors de la campagne/)
  // Déclarer un prix public plus bas que celui du lot ne contourne pas la remise de 10 %.
  const at=v=>db.prepare("UPDATE records SET data=json_set(data,'$.price',?) WHERE kind='lots' AND id='1'").run(v);at(1000000)
  assert.throws(()=>send([sale({public:700000,prix:630000})]),/inférieur au prix du lot/)
  assert.throws(()=>send([sale({prix:899999})]),/inférieur à la remise/)
  assert.throws(()=>send([sale({mois:12})]),/comptant/)
  assert.throws(()=>send([sale({lot:2})]),/lotissement/)
  const [ok]=send([sale({})]);assert.throws(()=>send([sale({})]),/atteint/)
  assert.throws(()=>send([{op:'set',id:ok.id,cells:{prix:1}}]),/inférieur/)
  send([{op:'set',id:ok.id,cells:{etat:'Désistement'}}]);send([sale({})])
  assert.throws(()=>send([{op:'add',sheet:'campagnes',cells:{nom:'X',debut:'2026-09-02',fin:'2026-09-01',remise:5}}]),/précède/)
})
