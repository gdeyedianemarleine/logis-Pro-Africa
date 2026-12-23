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
