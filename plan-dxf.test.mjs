import test from 'node:test'
import assert from 'node:assert/strict'
import './public/land-core.js'
import './public/plan-dxf.js'
const dxf=globalThis.planDxf,near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,a+' ≠ '+b)
const file=(entities,blocks=[],tables=[])=>['0','SECTION','2','TABLES',...tables,'0','ENDSEC','0','SECTION','2','BLOCKS',...blocks,'0','ENDSEC','0','SECTION','2','ENTITIES',...entities,'0','ENDSEC','0','EOF'].join('\n')

test('écriture puis relecture · tous les éléments, calques, couleurs, épaisseurs et accents',()=>{
  const items=[{type:'line',layer:'PARCELLES',pts:[[395800.123,593700.456,0],[395820,593700,0],[395820,593680,0]],closed:true},{type:'line',layer:'EAUX_USEES',pts:[[0,0,1],[5,0,2],[9,1,3]],closed:false,color:3,weight:50},{type:'line',layer:'MUR',pts:[[0,0,0],[1,1,0]],closed:false},
    {type:'point',layer:'BORNES',pts:[[1,2,3]]},{type:'circle',layer:'Arbres été',pts:[[4,5,0]],r:2},{type:'arc',layer:'0',pts:[[4,5,0]],r:2,from:350,to:20},{type:'text',layer:'TEXTES',pts:[[1,1,0]],text:'Îlot 4 · 500 m²',h:2,rot:30,align:'middle'}]
  const r=dxf.parse(dxf.write({items}))
  assert.equal(r.version,'AC1015');assert.equal(r.units,6);assert.deepEqual(r.skipped,{});assert.equal(r.items.length,items.length)
  items.forEach((e,i)=>{const x=r.items[i];assert.equal(x.type,e.type);assert.deepEqual(x.pts,e.pts);if(e.closed!=null)assert.equal(x.closed,e.closed);assert.equal(x.color,e.color||null);assert.equal(x.weight,e.weight||null)})
  assert.equal(r.items[6].text,'Îlot 4 · 500 m²');assert.equal(r.items[6].align,'middle');assert.equal(r.items[5].from,350)
  const l=Object.fromEntries(r.layers.map(x=>[x.name,x]));assert.deepEqual([l.PARCELLES.color,l.PARCELLES.weight,l.EAUX_USEES.weight],[1,50,35]);assert.ok(l['Arbres ete'])
})
test('lecture · blocs tournés, courbes, texte multiligne et éléments non repris annoncés',()=>{
  const r=dxf.parse(file(['0','INSERT','8','MOBILIER','2','CARRE','10','100','20','50','41','2','42','2','50','90','0','LWPOLYLINE','8','A','90','2','70','0','10','0','20','0','42','1','10','2','20','0','0','MTEXT','8','T','10','1','20','1','40','2.5','1','{\\fArial|b0;Rue\\Pdes %%c Jardins}','0','HATCH','8','A','0','SPLINE','8','A','0','LINE','8','A','10','0','20','0','11','1','21','1'],
    ['0','BLOCK','8','0','2','CARRE','10','0','20','0','0','LINE','8','0','10','0','20','0','11','1','21','0','0','ENDBLK']))
  const [a,b,c]=r.items;near(a.pts[1][0],100);near(a.pts[1][1],52);assert.equal(a.layer,'MOBILIER')
  assert.ok(b.pts.length>6);for(const p of b.pts)near(Math.hypot(p[0]-1,p[1]),1,1e-9);assert.ok(b.pts.some(p=>p[1]<-.9));assert.equal(r.curved,true)
  assert.equal(c.text,'Rue des Ø Jardins');assert.deepEqual(r.skipped,{HATCH:1,SPLINE:1})
  assert.throws(()=>dxf.parse('AutoCAD Binary DXF\r\n'),/binaire/);assert.throws(()=>dxf.parse('bonjour\ntexte'),/illisible/);assert.throws(()=>dxf.parse('0\nEOF\n'),/Aucune section/)
})
test('relit aussi les DXF R12 déjà exportés par le logiciel',()=>{
  const r=dxf.parse(landCore.dxf([{name:'Lot 1',ring:[[0,0],[10,0],[10,20]]}]));assert.deepEqual(r.skipped,{});assert.equal(r.items.filter(e=>e.type==='line'&&e.closed).length,1);assert.equal(r.items.filter(e=>e.type==='circle').length,3)
})
const flat=a=>a.flat().map(String),ring=q=>Math.abs(q.reduce((s,a,i)=>{const b=q[(i+1)%q.length];return s+a[0]*b[1]-b[0]*a[1]},0)/2)
test('lecture · courbes, ellipses et hachures restituées à leur vraie place',()=>{
  // Quart de cercle exact par une courbe pondérée, puis demi-ellipse et deux hachures.
  const r=dxf.parse(file(flat([[0,'SPLINE',8,'S',70,4,71,2,72,6,73,3],...[0,0,0,1,1,1].map(k=>[40,k]),[41,1,41,Math.SQRT1_2,41,1],[10,1,20,0,30,0,10,1,20,1,30,0,10,0,20,1,30,0],
    [0,'ELLIPSE',8,'E',10,5,20,5,30,0,11,0,21,4,31,0,40,.5,41,0,42,Math.PI],
    [0,'HATCH',8,'H',10,0,20,0,30,0,2,'ANSI31',70,0,71,0,91,2,92,2,72,1,73,1,93,2,10,0,20,0,42,1,10,2,20,0,42,1,97,0,92,1,93,4,72,1,10,0,20,0,11,4,21,0,72,1,10,4,20,0,11,4,21,3,72,1,10,4,20,3,11,0,21,3,72,1,10,0,20,3,11,0,21,0,97,0,75,0,76,1]])))
  const [s,e,round,box]=r.items;for(const p of s.pts)near(Math.hypot(p[0],p[1]),1,1e-9);assert.deepEqual(s.pts.at(-1).slice(0,2),[0,1])
  for(const p of e.pts)near(((p[0]-5)/2)**2+((p[1]-5)/4)**2,1,1e-9);assert.ok(e.pts.every(p=>p[0]<=5+1e-9));assert.equal(e.closed,false)
  assert.ok(Math.abs(ring(round.pts)-Math.PI)<.05);near(ring(box.pts),12);assert.ok(round.closed&&box.closed);assert.deepEqual([r.skipped,r.simplified,r.curved],[{},{HATCH:1},true])
})
test('lecture · blocs étirés, retournés, répétés et cotes, sans déformer leur position',()=>{
  const blocks=flat([[0,'BLOCK',8,'0',2,'ROND',10,1,20,0,0,'CIRCLE',8,'0',10,1,20,0,40,1,0,'ENDBLK'],[0,'BLOCK',8,'0',2,'*D1',10,0,20,0,0,'LINE',8,'0',10,7,20,8,11,9,21,8,0,'TEXT',8,'0',10,8,20,8.2,40,.2,1,'2.00',0,'ENDBLK']])
  const r=dxf.parse(file(flat([[0,'INSERT',8,'A',2,'ROND',10,10,20,10,41,3,42,1],[0,'INSERT',8,'B',2,'ROND',10,0,20,0,41,-1,42,1],[0,'INSERT',8,'C',2,'ROND',10,0,20,0,70,2,71,3,44,5,45,4],[0,'DIMENSION',8,'D',2,'*D1',10,7,20,8,70,0]]),blocks)),by=l=>r.items.filter(e=>e.layer===l)
  for(const p of by('A')[0].pts)near(((p[0]-10)/3)**2+(p[1]-10)**2,1,1e-9);for(const p of by('B')[0].pts)near(Math.hypot(p[0],p[1]),1,1e-9)
  assert.deepEqual(by('C').map(e=>e.pts[0].slice(0,2).join()),['0,0','0,4','0,8','5,0','5,4','5,8']);assert.deepEqual(by('D').map(e=>e.type),['line','text']);assert.deepEqual(by('D')[0].pts[1],[9,8,0])
  assert.deepEqual(r.skipped,{});assert.equal(dxf.parse(dxf.write(r)).items.length,r.items.length)
})
