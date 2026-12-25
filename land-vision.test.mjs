import assert from 'node:assert/strict'
import test from 'node:test'
import './public/land-vision.js'
const v=globalThis.landVision
const canvas=(w,h,fill=250)=>({w,h,g:new Uint8Array(w*h).fill(fill)})
const line=(c,x0,y0,x1,y1,t=1.5,ink=30)=>{for(let y=0;y<c.h;y++)for(let x=0;x<c.w;x++){const L=(x1-x0)**2+(y1-y0)**2,k=Math.max(0,Math.min(1,((x-x0)*(x1-x0)+(y-y0)*(y1-y0))/L));if(Math.hypot(x-x0-k*(x1-x0),y-y0-k*(y1-y0))<=t)c.g[y*c.w+x]=ink}}
let seed=7;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff

test('nature d’un document · reconnue, ou laissée à l’utilisateur',()=>{
  assert.equal(v.classify('MINISTÈRE DE LA CONSTRUCTION\nArrêté de concession définitive n° 12').type,'ACD')
  assert.equal(v.classify('République de Côte d’Ivoire\nCarte nationale d’identité').type,'CNI')
  assert.equal(v.classify('Certificat de propriété foncière extrait du livre foncier').type,'CPF')
  assert.equal(v.classify('Lettre d’attribution du lot 12').type,'Lettre d’attribution')
  assert.equal(v.classify('bonjour').type,null);assert.equal(v.classify('titre foncier et facture').type,null)
})
test('facture fournisseur · total, date, numéro et nature',()=>{
  const r=v.invoice('STATION SERVICE DÉMO\nNCC : 1234567 A\nFacture N° FA-2026/118\nDate 14/05/2026\nGasoil 40 litres 675\nTotal HT 22 881\nTVA 18 % 4 119\nTotal TTC 27 000 FCFA')
  assert.deepEqual(r,{fournisseur:'STATION SERVICE DÉMO',numero:'FA-2026/118',ncc:'1234567 A',date:'2026-05-14',total:27000,nature:'Carburant'})
  assert.equal(v.invoice('Quincaillerie X\nTOTAL : 1.250.000').total,1250000);assert.equal(v.invoice('NET A PAYER\n15 500 F').total,15500);assert.equal(v.invoice('Total HT 500').total,null);assert.equal(v.invoice('le 31/02/2026').date,null)
})
test('tampon recopié · trouvé, page ordinaire sans alerte',()=>{
  const w=320,h=220,make=()=>Uint8Array.from({length:w*h},()=>225+Math.round(rnd()*24)),clean=make(),stamp=(g,X,Y)=>{for(let y=0;y<46;y++)for(let x=0;x<46;x++)g[(Y+y)*w+X+x]=tile[y*46+x]}
  const tile=Uint8Array.from({length:46*46},()=>40+Math.round(rnd()*170))
  assert.deepEqual(v.duplicates(clean,w,h),[])
  stamp(clean,20,30);assert.deepEqual(v.duplicates(clean,w,h),[])
  stamp(clean,200,130);const [d]=v.duplicates(clean,w,h);assert.ok(d.to.x-d.from.x===180&&d.to.y-d.from.y===100&&Math.abs(d.from.x-20)<=8,JSON.stringify(d))
})
test('compression inégale et logiciel de retouche',()=>{
  const w=160,h=160,a=Uint8Array.from({length:w*h},()=>Math.round(rnd()*255)),b=a.map(x=>Math.min(255,x+2))
  assert.deepEqual(v.uneven(a,b,w,h),[]);for(let y=32;y<48;y++)for(let x=48;x<64;x++)b[y*w+x]=(a[y*w+x]+90)&255
  assert.deepEqual(v.uneven(a,b,w,h).map(c=>[c.x,c.y]),[[48,32]])
  assert.deepEqual(v.software(new TextEncoder().encode('\xff\xd8 Adobe Photoshop 25')),['Adobe Photoshop']);assert.deepEqual(v.software(new Uint8Array(20)),[])
})
test('plan papier · un quadrilatère redevient quatre côtés, le texte est écarté',()=>{
  const c=canvas(300,240);for(let y=0;y<c.h;y++)for(let x=0;x<c.w;x++)c.g[y*c.w+x]=250-Math.round(x/6)
  const q=[[40,40],[250,60],[230,200],[60,180]];q.forEach((p,i)=>line(c,...p,...q[(i+1)%4]));line(c,120,110,126,118,1);line(c,126,118,132,110,1)
  const all=v.vectorize(c.g,c.w,c.h),total=all.reduce((n,l)=>n+v.length(l),0),true_=v.length([...q,q[0]])
  assert.ok(Math.abs(total-true_)<true_*.03,total+' / '+true_)
  for(const p of q)assert.ok(all.some(l=>l.some(s=>Math.hypot(s[0]-p[0],s[1]-p[1])<4)),p.join());assert.ok(all.reduce((n,l)=>n+l.length,0)<=9)
  const dxf=v.dxf(all);assert.equal(dxf.split('POLYLINE').length-1,all.length);assert.match(dxf,/EOF\r\n$/)
})
test('plan papier · traits presque droits, ni coupés ni perdus',()=>{
  for(const [a,b] of [[[60,20],[40,220]],[[20,40],[280,62]],[[30,30],[270,210]]]){
    const c=canvas(300,240);line(c,...a,...b,2);const all=v.vectorize(c.g,c.w,c.h,{min:40}),total=all.reduce((n,l)=>n+v.length(l),0),want=Math.hypot(a[0]-b[0],a[1]-b[1])
    assert.equal(all.length,1,JSON.stringify(all));assert.ok(Math.abs(total-want)<want*.03,total+' / '+want)
  }
})
test('orthophoto · parcelle isolée, trou ignoré, tolérance contrôlée',()=>{
  const w=200,h=160,data=new Uint8ClampedArray(w*h*4),q=[[40,30],[160,30],[160,120],[40,120]]
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,inn=x>=40&&x<=160&&y>=30&&y<=120,tree=Math.hypot(x-100,y-75)<9,n=rnd()*10;[data[i],data[i+1],data[i+2],data[i+3]]=tree?[20,70,20,255]:inn?[180+n,140+n,90+n,255]:[70+n,110+n,60+n,255]}
  const r=v.region({data,width:w,height:h},60,50)
  assert.equal(r.edge,false);assert.ok(r.ring.length>=4&&r.ring.length<=6,r.ring.length);for(const p of q)assert.ok(r.ring.some(s=>Math.hypot(s[0]-p[0],s[1]-p[1])<4),p.join())
  const s=Math.abs(r.ring.reduce((n,p,i)=>{const q=r.ring[(i+1)%r.ring.length];return n+p[0]*q[1]-q[0]*p[1]},0))/2;assert.ok(Math.abs(s-120*90)<120*90*.02,s)
  assert.throws(()=>v.region({data,width:w,height:h},60,50,400),/Toute l’image/);assert.throws(()=>v.region({data,width:w,height:h},999,1),/Touchez/)
  assert.equal(v.region({data,width:w,height:h},5,5).edge,true)
})
test('calage · échelle, rotation, écart et refus',()=>{
  const k=.25,a=.3,to=(px,py)=>({px,py,x:395000+k*(px*Math.cos(a)+py*Math.sin(a)),y:593000+k*(px*Math.sin(a)-py*Math.cos(a))}),pts=[to(0,0),to(400,0),to(0,300)],c=v.calibrate(pts)
  assert.ok(Math.abs(c.scale-k)<1e-9&&c.rms<1e-6);const t=to(200,150),q=c.apply([200,150]);assert.ok(Math.hypot(q[0]-t.x,q[1]-t.y)<1e-6)
  assert.equal(v.calibrate(pts.slice(0,2)).rms,null);pts[2].x+=5;assert.ok(v.calibrate(pts).rms>1);assert.throws(()=>v.calibrate(pts.slice(0,1)),/Deux/);assert.throws(()=>v.calibrate([to(0,0),to(1,1)]),/proches/)
})
test('articles d’une facture · retenus quand le calcul tombe juste',()=>{
  const list=v.items('QUINCAILLERIE DÉMO\nTel 07 00 00 00 00\nFacture N° 12\nDésignation Qté PU Montant\nCiment CPJ 45 10 5 500 55 000\nBornes béton 24 x 2.500 60.000 FCFA\nTransport 15 000\nFil 2,5 12 1 000 12 000\nTotal HT 142 000\nRemise 500')
  assert.deepEqual(list,[{designation:'Ciment CPJ 45',quantite:10,prix:5500,montant:55000,controle:true},{designation:'Bornes béton',quantite:24,prix:2500,montant:60000,controle:true},{designation:'Transport',quantite:null,prix:null,montant:15000,controle:false},{designation:'Fil 2,5',quantite:12,prix:1000,montant:12000,controle:true}])
  assert.deepEqual(v.items('Merci de votre visite\nTotal 5 000'),[])
})
