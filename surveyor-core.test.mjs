import test from 'node:test'
import assert from 'node:assert/strict'
import './public/land-core.js'
import './public/surveyor-core.js'
const c=globalThis.surveyCore,near=(a,b,e=1e-6,m)=>assert.ok(Math.abs(a-b)<=e,(m||'')+' '+a+' ≠ '+b)
const at=([x,y],[u,v],e=1e-4)=>{near(x,u,e,'x');near(y,v,e,'y')}
const look=(a,b,zero)=>c.wrap(landCore.bearing(a,b)-zero)
const S=[395000,593000],A=[395120,593080],B=[394900,593150],C=[395060,592880],D=[394930,592940]

test('réduction, orientation, rayonnement et excentrement',()=>{
  const r=c.reduce({v:100,d:1000,hi:1.6,hp:1.5});near(r.h,1000);near(r.dz,.1+.87*1e6/2/6371000)
  near(c.reduce({v:300,d:10}).h,10)
  assert.throws(()=>c.reduce({v:100,d:0}),/positive/)
  const o=c.orient(S,[A,B].map((p,i)=>({name:'R'+i,at:p,hz:look(S,p,37.5)})));near(o.zero,37.5);near(o.refs[0].shift,0,1e-6)
  const [p]=c.radiate({at:S,z:20,zero:37.5,hi:1.5},[{name:'1',hz:look(S,C,37.5),v:100,d:landCore.distance(S,C),hp:1.5}]);at([p.x,p.y],C)
  at(c.polar([0,0],0,10,2,1),[2,11]);at(c.polar([0,0],100,10,2,1),[11,-2])
  const [k]=c.stakeout(S,20,37.5,[{name:'C',x:C[0],y:C[1],z:21}]);near(k.hz,look(S,C,37.5));near(k.dz,1)
})
test('orientation autour du zéro du cercle',()=>{
  const o=c.orient([0,0],[{at:[0,100],hz:399.999},{at:[0,100],hz:.001}]);near(c.small(o.zero),0,1e-9)
})
test('intersections, relèvement, alignement et Helmert',()=>{
  at(c.byBearings(S,landCore.bearing(S,A),B,landCore.bearing(B,A)),A)
  assert.throws(()=>c.byBearings(S,landCore.bearing(S,A)+200,B,landCore.bearing(B,A)),/avant/)
  assert.ok(c.byDistances(S,landCore.distance(S,A),B,landCore.distance(B,A)).some(p=>landCore.distance(p,A)<1e-6))
  assert.throws(()=>c.byDistances([0,0],1,[10,0],1),/coupent pas/)
  at(c.resect(A,B,C,...[A,B,C].map(p=>look(S,p,81))),S,1e-3)
  const circle=[0,130,250].map(g=>c.polar([0,0],g,100)),on=c.polar([0,0],330,100)
  assert.throws(()=>c.resect(...circle,...circle.map(p=>look(on,p,0))),/cercle dangereux/)
  const j=c.project([0,0],[0,10],[3,4]);near(j.along,4);near(j.side,3)
  const from=[[0,0],[100,0],[0,50]],turn=p=>[1000+1.0002*(p[0]*.6+p[1]*.8),2000+1.0002*(-p[0]*.8+p[1]*.6)],h=c.helmert(from,from.map(turn))
  near(h.k,1.0002,1e-9);at(h.apply([10,20]),turn([10,20]));near(h.sigma,0,1e-6);near(h.rotation,landCore.bearing([0,0],[.8,.6]),1e-6)
})
test('réseau : station libre, polygonale, précision et faute repérée',()=>{
  const known=[A,B,C,D].map((p,i)=>({name:'ABCD'[i],x:p[0],y:p[1]})),P=[395040,593030]
  const free=c.network(known,known.map(k=>({from:'s1',to:k.name.toLowerCase(),hz:look(S,[k.x,k.y],12),d:landCore.distance(S,[k.x,k.y])})))
  at([free.points[0].x,free.points[0].y],S);near(free.stations[0].zero,12,1e-6);assert.equal(free.free,5)
  const three=c.network(known,known.slice(0,3).map(k=>({from:'S',to:k.name,hz:look(S,[k.x,k.y],12)})));at([three.points[0].x,three.points[0].y],S,1e-3);assert.equal(three.s0,null)
  const N={A,B,S,P,C},legs=[['A','B'],['A','S'],['S','A'],['S','P'],['P','S'],['P','C'],['C','P'],['C','D']].map(([a,b])=>({from:a,to:b,hz:look(N[a]||D,N[b]||D,{A:5,S:120,P:310,C:44}[a]),d:landCore.distance(N[a]||D,N[b]||D)}))
  const run=c.network(known,legs);at([run.points.find(p=>p.name==='P').x,run.points.find(p=>p.name==='P').y],P)
  legs[3].d+=.15
  const bad=c.network(known,legs),worst=bad.residuals.filter(r=>r.score!==null).sort((a,b)=>b.score-a.score)[0]
  assert.ok(bad.s0>3);assert.equal(worst.kind,'d');assert.deepEqual([worst.from,worst.to].sort(),['P','S'])
  assert.throws(()=>c.network(known.slice(0,1),[{from:'A',to:'Z',d:10}]),/Position impossible/)
})
test('ellipse : une distance contrôle dans sa direction',()=>{
  const r=c.network([{name:'A',x:0,y:0},{name:'R',x:0,y:1000}],[{from:'A',to:'R',hz:0},{from:'A',to:'P',hz:100,d:1000}],{hz:.001,d:.001,ppm:0}).points[0]
  near(r.sx,.001,1e-6);assert.ok(r.sy>.015&&r.major>.015);near(r.minor,.001,1e-5);near(Math.min(r.axis,200-r.axis),0,.5)
})
test('nivellement fermé, compensé et intermédiaire',()=>{
  const r=c.levelling([{name:'R1',back:1.5},{name:'P1',fore:1.2,back:1.4},{name:'i',mid:1},{name:'R1',fore:1.69}],10)
  near(r.gap,.01);near(r.points[1].z,10.295);near(r.points[2].z,10.695);near(r.points.at(-1).z,10)
  assert.equal(c.levelling([{name:'A',back:1},{name:'B',fore:2}],5).gap,null)
  assert.throws(()=>c.levelling([{name:'A',back:1},{name:'B',fore:2},{name:'C',fore:1}],5),/arrière manquante/)
})
test('raccordement circulaire',()=>{
  const r=c.curve([0,0],[0,100],[100,100],50,20);near(r.T,50);near(r.L,25*Math.PI);at(r.center,[50,50]);at([r.points[0].x,r.points[0].y],[0,50]);at([r.points.at(-1).x,r.points.at(-1).y],[50,100])
  const l=c.curve([0,0],[0,100],[-100,100],50,20);at(l.center,[-50,50])
  assert.throws(()=>c.curve([0,0],[0,10],[10,10],50),/trop grand/)
})
const plane=(f,n=6,d=10)=>Array.from({length:n*n},(_,i)=>{const x=395000+i%n*d,y=593000+Math.floor(i/n)*d;return {name:'P'+i,x,y,z:f(x-395000,y-593000)}})
test('modèle de terrain : surfaces, courbes, altitude et Delaunay',()=>{
  const m=c.triangulate(plane((x,y)=>.1*x+2)),s=c.surface(m);near(s.flat,2500,1e-6);near(s.real,2500*Math.hypot(1,.1),1e-6);near(s.mean,10,1e-6);near(s.steep,10,1e-6)
  assert.equal(m.tri.length,50);near(c.heightAt(m,395012.5,593033),3.25,1e-6);assert.equal(c.heightAt(m,394000,593000),null)
  const lines=c.contours(m,1);assert.deepEqual([...new Set(lines.map(l=>l.z))],[2,3,4,5,6]);assert.equal(lines.filter(l=>l.z===4).length,1);assert.ok(lines.find(l=>l.z===4).line.every(p=>Math.abs(p[0]-395020)<1e-4));assert.equal(lines.find(l=>l.z===5).major,true)
  let seed=7;const rand=()=>(seed=seed*16807%2147483647)/2147483647,cloud=Array.from({length:400},(_,i)=>({name:''+i,x:395000+rand()*100,y:593000+rand()*100,z:rand()})),t=c.triangulate(cloud)
  let bad=0;for(const [i,j,k] of t.tri){const [a,b,d]=[i,j,k].map(q=>[t.pts[q].x-395050,t.pts[q].y-593050]),D=2*(a[0]*(b[1]-d[1])+b[0]*(d[1]-a[1])+d[0]*(a[1]-b[1])),q=p=>p[0]**2+p[1]**2,x=(q(a)*(b[1]-d[1])+q(b)*(d[1]-a[1])+q(d)*(a[1]-b[1]))/D,y=(q(a)*(d[0]-b[0])+q(b)*(a[0]-d[0])+q(d)*(b[0]-a[0]))/D,r=Math.hypot(a[0]-x,a[1]-y);if(t.pts.some(p=>Math.hypot(p.x-395050-x,p.y-593050-y)<r-1e-6))bad++}
  assert.equal(bad,0)
  assert.throws(()=>c.triangulate([0,1,2].map(i=>({x:i,y:i,z:0}))),/alignés/)
})
test('ligne de rupture et limite extérieure',()=>{
  const p=[[0,0],[10,0],[10,3],[0,3],[5,-4],[5,7]].map(([x,y],i)=>({name:''+i,x,y,z:i})),has=(m,a,b)=>m.tri.some(t=>t.includes(a)&&t.includes(b))
  const m=c.triangulate(p,[[p[4],p[5]]]);assert.equal(m.missed,0);assert.ok(has(m,4,5));near(c.surface(m).flat,c.surface(c.triangulate(p)).flat,1e-9)
  near(c.surface(c.triangulate(plane(()=>1),[],[[395000,593000],[395020,593000],[395020,593050],[395000,593050]])).flat,1000,1e-6)
})
test('volumes : plan, équilibre et comparaison exacte de deux levés',()=>{
  const m=c.triangulate(plane(x=>.1*x)),v=c.toPlane(m,2.5);near(v.cut,v.fill,1e-4);near(v.cut,50*25*2.5/2,1e-4);near(c.balance(m),2.5,1e-6)
  const next=plane(x=>.1*x+1,4,50/3),b=c.between(m,c.triangulate(next));near(b.fill,2500,1e-2);near(b.cut,0,1e-3);near(b.common,2500,1e-3)
  const pit=c.between(c.triangulate(plane(()=>5)),c.triangulate(plane(x=>5+(x-25)*.1)));near(pit.cut,pit.fill,1e-3);near(pit.cut,50*25*2.5/2,1e-3)
  assert.throws(()=>c.between(m,c.triangulate(plane(()=>0).map(p=>({...p,x:p.x+900})))),/recouvrent/)
})
test('profils en long et en travers, cubature de voie',()=>{
  const m=c.triangulate(plane(()=>10,11)),axis=[[395050,593010],[395050,593090]],s=c.section(m,axis);near(s.length,80);assert.ok(s.points.every(p=>Math.abs(p.z-10)<1e-9))
  const up=c.road(m,axis,[{at:0,z:9},{at:80,z:9}],{step:20,half:4,reach:20,cut:1,fill:1.5});assert.equal(up.rows.length,5);near(up.rows[1].cut,9,1e-6);near(up.volumes.cut,720,1e-4);near(up.volumes.fill,0)
  const down=c.road(m,axis,[{at:0,z:12},{at:80,z:12}],{step:20,half:4,reach:20,cut:1,fill:1.5});near(down.rows[2].fill,16+2*3,1e-6);near(down.rows[2].toe[1],7,1e-6)
  assert.equal(c.road(m,axis,[{at:0,z:40},{at:80,z:40}],{step:40,half:4,reach:20}).open,true)
})
test('nuage : végétation retirée, LAS lu et LAZ refusé',()=>{
  const g=plane(x=>.02*x,20,2),tree={name:'T',x:395012.5,y:593012.5,z:9},clean=c.ground([...g.filter(p=>!(p.x===395012&&p.y===593012)),tree],2);assert.ok(!clean.includes(tree));assert.ok(clean.length>380)
  const b=new ArrayBuffer(227+20*3),v=new DataView(b);[...'LASF'].forEach((q,i)=>v.setUint8(i,q.charCodeAt()));v.setUint8(24,1);v.setUint8(25,2);v.setUint32(96,227,true);v.setUint16(105,20,true);v.setUint32(107,3,true)
  ;[131,139,147].forEach(o=>v.setFloat64(o,.01,true));v.setFloat64(155,395000,true);v.setFloat64(163,593000,true);for(let i=0;i<3;i++)[i*100,200,-50].forEach((n,k)=>v.setInt32(227+i*20+k*4,n,true))
  const r=c.las(b);assert.equal(r.total,3);assert.deepEqual([r.points[2].x,r.points[2].y,r.points[2].z],[395002,593002,-.5])
  v.setUint8(104,128);assert.throws(()=>c.las(b),/LAZ/)
})
test('fichiers d’instruments',()=>{
  const g=c.parse('a.gsi','110001+000000S1 84..10+00100000 85..10+00200000 86..10+00010000 88..10+00001500\n110002+00000012 21.322+17920860 22.322+10000000 31..00+00012345 87..10+00001600 71....+000000BD\n*110003+0000000000000013 81..10+0000000395844120 82..10+0000000593671400 83..10+0000000000012345\n')
  assert.equal(g.format,'Leica GSI');assert.deepEqual([g.stations[0].name,g.stations[0].x,g.stations[0].hi],['S1',100,1.5]);near(g.shots[0].hz,179.2086);near(g.shots[0].d,12.345);assert.equal(g.shots[0].code,'BD');near(g.shots[0].hp,1.6);assert.deepEqual([g.points[0].name,g.points[0].x,g.points[0].z],['13',395844.12,12.345])
  near(c.parse('b.gsi','110001+00000001 21.324+27942000 22.324+09000000 31..00+00010000').shots[0].hz,279.7/.9)
  const w=(s,n=16)=>String(s).padEnd(n),s=c.parse('c.sdr',['00NMSDR33 V04-04','02TP'+w('S1')+w(2000)+w(1000)+w(10)+w(1.5),'03NM'+w(1.6),'09F1'+w('S1')+w('7')+w(25.5)+w(90)+w(45)+'BD','08TP'+w('8')+w(2001)+w(1001)+w(11)+'CL1'].join('\n'))
  assert.deepEqual([s.stations[0].x,s.stations[0].y],[1000,2000]);near(s.shots[0].hz,50);near(s.shots[0].v,100);assert.equal(s.points[0].code,'CL1')
  const r=c.parse('d.rw5','JB,NMTEST\nMO,AD0,UN1,SF1.00000000,EC0,EO0.0,AU0\nOC,OP1,N 5000.0000,E 4000.0000,EL100.000,--S\nLS,HI1.5000,HR1.6000\nSS,OP1,FP3,AR90.3000,ZE90.0000,SD100.0000,--BD\n--GS,PN9,N 5001.0,E 4002.0,EL99.5,--AR\n')
  assert.equal(r.stations[0].x,4000);assert.equal(r.stations[0].hi,1.5);near(r.shots[0].hz,90.5/.9);assert.equal(r.shots[0].code,'BD');assert.deepEqual([r.points[0].x,r.points[0].y,r.points[0].code],[4002,5001,'AR'])
  const pts=[{name:'B<1>',x:1,y:2,z:3,code:'BD'},{name:'B2',x:4,y:2,z:3},{name:'B3',x:4,y:9,z:3}],x=c.parse('e.xml',c.exportXml(pts,c.triangulate(pts),'2026-12-22'));assert.equal(x.format,'LandXML');assert.deepEqual([x.points.length,x.points[0].x,x.points[0].y,x.points[0].code],[3,1,2,'BD'])
  assert.deepEqual(c.parse('f.jxl','<JOBFile><Reductions><Point><Name>P1</Name><Code>BD</Code><Grid><North>5</North><East>6</East><Elevation>7</Elevation></Grid></Point></Reductions></JOBFile>').points[0],{name:'P1',x:6,y:5,z:7,code:'BD'})
  const d=c.parse('g.dxf',c.dxf({lines:[{layer:'Clôture',points:[[1,2,3],[4,5,6]]}],spots:[{layer:'BORNES',name:'B1',x:7,y:8,z:9}]}));assert.equal(d.points.length,3);assert.deepEqual([d.points[2].x,d.points[2].z,d.points[0].code],[7,9,'CLOTURE'])
  assert.throws(()=>c.parse('h.gsi','rien'),/Aucun point/)
})
test('dessin par codes',()=>{
  const p=(name,code)=>({name,code,x:+name,y:0,z:0}),d=c.draw([p('1','CL1'),p('2','BD'),p('3','cl1'),p('4','CL2'),p('5','CL1 F'),p('6','CL2C'),p('7','BT'),p('8','BT'),p('9','BT'),p('10','XX')])
  assert.deepEqual(d.lines.map(l=>[l.kind,l.points.map(q=>q.name).join(''),l.closed]),[['CL','135',false],['CL','46',false],['BT','789',true]]);assert.deepEqual(d.unknown,['XX']);assert.equal(d.spots.length,2)
})
