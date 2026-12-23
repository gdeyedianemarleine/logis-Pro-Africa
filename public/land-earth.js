// Imagerie et relief · calculs purs sur les valeurs lues dans les fichiers Copernicus. Ni écran, ni réseau.
;(()=>{
  const fail=m=>{throw Error(m)}
  const SOURCES={
    sky:{name:'Sentinel-2 niveau 2A',detail:'10 m par pixel, bande infrarouge moyen et classes de nuages à 20 m',host:'sentinel-cogs (Amazon, registre des données ouvertes)',licence:'Données libres Copernicus Sentinel',credit:y=>'Contient des données Copernicus Sentinel modifiées ['+y+']'},
    ground:{name:'Copernicus DEM GLO-30',detail:'Modèle de surface à 30 m environ, relevé radar de 2010 à 2015',host:'copernicus-dem-30m (Amazon, registre des données ouvertes)',licence:'Licence Copernicus WorldDEM-30, usage gratuit avec mention',
      credit:'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved',
      waiver:'Les organismes chargés du programme Copernicus, par la loi ou par délégation, n’assument aucune responsabilité pour l’usage du Copernicus WorldDEM-30.'}
  }
  const bytes=t=>{const s=atob(t),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b}
  const layer=l=>({...l,data:l.type==='u16'?new Uint16Array(bytes(l.data).buffer):l.type==='f32'?new Float32Array(bytes(l.data).buffer):bytes(l.data)})

  // --- Emprise de la parcelle sur une grille · part de chaque pixel réellement couverte --------------------
  const inRing=(x,y,ring)=>{let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if(a[1]>y!==b[1]>y&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit}return hit}
  const disc=([x,y],r=50)=>Array.from({length:32},(_,i)=>[x+r*Math.cos(i*Math.PI/16),y+r*Math.sin(i*Math.PI/16)])
  function cover(ring,g){
    const out=new Float32Array(g.w*g.h),xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),n=8
    const c0=Math.max(0,Math.floor((Math.min(...xs)-g.x0)/g.dx)),c1=Math.min(g.w-1,Math.floor((Math.max(...xs)-g.x0)/g.dx)),r0=Math.max(0,Math.floor((g.y0-Math.max(...ys))/g.dy)),r1=Math.min(g.h-1,Math.floor((g.y0-Math.min(...ys))/g.dy))
    for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){let k=0;for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(inRing(g.x0+(c+(i+.5)/n)*g.dx,g.y0-(r+(j+.5)/n)*g.dy,ring))k++;out[r*g.w+c]=k/n/n}
    return out
  }
  // Classes de la source · 0 et 1 sans mesure, 3 ombre, 8 et 9 nuages, 10 voile.
  const hidden=v=>v===3||v>7&&v<11,absent=v=>v<2
  function cloud(scl,weights){
    let total=0,bad=0,none=0
    scl.data.forEach((v,i)=>{const w=weights?weights[i]:1;total+=w;if(absent(v))none+=w;else if(hidden(v))bad+=w})
    if(!total)return null
    return {cloud:total>none?bad/(total-none):null,absent:none/total,unusable:(bad+none)/total}
  }
  // Une date peut avoir deux fichiers, au raccord de deux segments : garder celui qui montre le plus la parcelle.
  function best(list){
    const days=new Map()
    for(const s of list){const k=s.date+s.id.slice(0,3),old=days.get(k);if(!s.share||s.share.absent>.5)continue;if(!old||s.share.absent<old.share.absent||s.share.absent===old.share.absent&&s.id>old.id)days.set(k,s)}
    return [...days.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))
  }

  // Netteté mesurée sur l’image elle-même : les classes de la source laissent passer des voiles épais.
  // Un sol dégagé garde des points sombres et peu de pixels très clairs. Seuils réglés sur des images d’Abidjan et de Bouaké.
  const pale=(l,i)=>Math.min(l.data[i*3],l.data[i*3+1],l.data[i*3+2])
  function sharp(tci){
    const v=Array.from({length:tci.w*tci.h},(_,i)=>pale(tci,i)).sort((a,b)=>a-b),dark=v[Math.floor(v.length*.05)],bright=v.filter(x=>x>110).length/v.length
    return {dark,bright,score:Math.max(dark/70,bright/.25),state:dark>85||bright>.5?'veil':dark>70||bright>.25?'doubt':'ok'}
  }
  // Tache claire étendue, sur 50 m de côté en moyenne : nuage manqué par la source, ou très grand toit.
  function blots(tci){
    const {w,h}=tci,out=new Uint8Array(w*h)
    for(let r=0;r<h;r++)for(let c=0;c<w;c++){let n=0,s=0;for(let y=Math.max(0,r-2);y<=Math.min(h-1,r+2);y++)for(let x=Math.max(0,c-2);x<=Math.min(w-1,c+2);x++){s+=pale(tci,y*w+x);n++}if(s/n>120)out[r*w+c]=1}
    return out
  }

  // --- Indices · réflectances, puis végétation (NDVI) et surfaces minérales (NDBI) ------------------------------
  function indices(scene){
    const red=scene.layers.B04,nir=scene.layers.B08,ir=scene.layers.B11,scl=scene.layers.SCL,n=red.w*red.h,white=scene.layers.TCI?blots(scene.layers.TCI):null
    const ndvi=new Float32Array(n).fill(NaN),ndbi=new Float32Array(n).fill(NaN),light=new Float32Array(n).fill(NaN),kind=new Uint8Array(n)
    const at=(l,i)=>{const c=i%red.w,r=(i-c)/red.w;return l.data[Math.min(l.h-1,Math.floor(r*red.dy/l.dy))*l.w+Math.min(l.w-1,Math.floor(c*red.dx/l.dx))]}
    for(let i=0;i<n;i++){
      const a=red.data[i],b=nir.data[i],c=at(ir,i),v=at(scl,i);kind[i]=v
      if(!a||!b||!c||absent(v)||hidden(v)||white?.[i])continue
      const [R,N,S]=[a,b,c].map(x=>Math.max(1e-4,(x+(scene.offset||0))/1e4))
      ndvi[i]=(N-R)/(N+R);ndbi[i]=(S-N)/(S+N);light[i]=(R+N+S)/3
    }
    return {w:red.w,h:red.h,x0:red.x0,y0:red.y0,dx:red.dx,dy:red.dy,ndvi,ndbi,light,kind}
  }
  const KINDS=[null,['clear','Végétation remplacée par du sol nu ou du bâti','#e5383b'],['less','Végétation en baisse','#f7a325'],['more','Végétation en hausse','#2fa84f'],['shore','Passage entre eau et terre','#2b6fe0'],['bare','Sol nu ou toit d’aspect différent','#a24bd6']]
  function change(a,b,weights,limit=.2){
    if(a.w!==b.w||a.h!==b.h||a.x0!==b.x0||a.y0!==b.y0||a.dx!==b.dx)fail('Les deux images ne couvrent pas la même zone.')
    if(!(limit>=.05&&limit<=.6))fail('Seuil attendu entre 0,05 et 0,6.')
    const kind=new Uint8Array(a.w*a.h),pixel=a.dx*a.dy,sum=()=>({area:0,seen:0,parts:KINDS.map(()=>0),before:0,after:0,veg:0}),inner=sum(),all=sum()
    for(let i=0;i<kind.length;i++){
      const w=weights[i];all.area+=pixel;inner.area+=w*pixel
      if(Number.isNaN(a.ndvi[i])||Number.isNaN(b.ndvi[i])){kind[i]=255;continue}
      const v=b.ndvi[i]-a.ndvi[i],m=b.ndbi[i]-a.ndbi[i],wa=a.kind[i]===6,wb=b.kind[i]===6
      kind[i]=wa&&wb?0:wa!==wb&&Math.abs(v)>=limit/2?4:wa!==wb?0:v<=-limit?m>=limit/2?1:2:v>=limit?3:Math.min(a.ndvi[i],b.ndvi[i])<.35&&Math.abs(b.light[i]-a.light[i])>=.08?5:0
      for(const [s,k] of [[all,1],[inner,w]]){s.seen+=k*pixel;s.parts[kind[i]]+=k*pixel;s.before+=k*a.ndvi[i];s.after+=k*b.ndvi[i];s.veg+=k}
    }
    for(const s of [inner,all]){s.before=s.veg?s.before/s.veg:null;s.after=s.veg?s.after/s.veg:null;s.changed=s.parts.slice(1).reduce((n,v)=>n+v,0)}
    // Glissement général : si toute l’image a bougé dans le même sens, une cause générale est possible.
    const moves=[];for(let i=0;i<kind.length;i++)if(kind[i]!==255)moves.push(b.ndvi[i]-a.ndvi[i])
    moves.sort((x,y)=>x-y)
    return {w:a.w,h:a.h,kind,inner,all,limit,drift:moves.length?moves[moves.length>>1]:null}
  }

  // --- Relief ------------------------------------------------------------------------------------------------------------
  function ground(r){
    const z=new Float32Array(bytes(r.z).buffer),water=bytes(r.water),pts=[],tri=[],at=new Int32Array(r.w*r.h).fill(-1)
    for(let j=0;j<r.h;j++)for(let i=0;i<r.w;i++){
      const k=j*r.w+i;if(!Number.isFinite(z[k])||z[k]<-500)continue
      const lon=r.lon0+i*r.step,lat=r.lat0-j*r.step,[x,y]=landCore.toUtm(lon,lat,r.zone);at[k]=pts.length;pts.push({name:'R'+(j+1)+'C'+(i+1),x,y,z:z[k],lon,lat,water:water[k]})
    }
    if(pts.length<9)fail('Relief insuffisant dans cette zone.')
    for(let j=0;j+1<r.h;j++)for(let i=0;i+1<r.w;i++){const a=at[j*r.w+i],b=at[j*r.w+i+1],c=at[(j+1)*r.w+i],d=at[(j+1)*r.w+i+1];if(a>=0&&c>=0&&d>=0)tri.push([a,c,d]);if(a>=0&&d>=0&&b>=0)tri.push([a,d,b])}
    return {pts,tri}
  }
  // Pluie facultative : sans elle, seuls le tracé de l’eau et le bassin versant sont donnés.
  function analyse(r,ring,{rain,runoff}={}){
    const m=ground(r),xs=m.pts.map(p=>p.x),ys=m.pts.map(p=>p.y),low=a=>a.reduce((x,y)=>Math.min(x,y)),high=a=>a.reduce((x,y)=>Math.max(x,y)),wet=rain>0
    const d=surveyCore.drain(m,{rain:wet?rain:1,runoff:wet?runoff:1,size:Math.max(30,high(xs)-low(xs),high(ys)-low(ys))>5900?(Math.max(high(xs)-low(xs),high(ys)-low(ys)))/199:30}),area=d.cell**2,n=d.w*d.h
    // Grille d’écoulement lue du nord au sud, comme les images.
    const g={x0:d.x0,y0:d.y0+d.h*d.cell,dx:d.cell,dy:d.cell,w:d.w,h:d.h},turn=k=>{const i=k%d.w;return (d.h-1-(k-i)/d.w)*d.w+i},grid=(source,Kind=Float32Array)=>{const o=new Kind(n);for(let k=0;k<n;k++)o[turn(k)]=source[k];return o}
    const weights=cover(ring,g)
    const slope=new Float32Array(n),flat=new Float32Array(n),sea=new Uint8Array(n)
    surveyCore.slopes(m).forEach((t,i)=>{const c=m.tri[i].map(k=>m.pts[k]),a=Math.floor(((c[0].x+c[1].x+c[2].x)/3-g.x0)/g.dx),b=Math.floor((g.y0-(c[0].y+c[1].y+c[2].y)/3)/g.dy),k=b*g.w+a;if(a>=0&&b>=0&&a<g.w&&b<g.h){slope[k]+=t.slope*t.flat;flat[k]+=t.flat;if(c.every(p=>p.water))sea[k]=1}})
    const z=grid(d.z),depth=grid(d.wet)
    for(let k=0;k<n;k++)slope[k]=flat[k]?slope[k]/flat[k]:k%g.w?slope[k-1]:NaN
    let total=0,sum=0,steep=0,mini=Infinity,maxi=-Infinity,top=0,pool=0,water=0
    weights.forEach((w,k)=>{if(!w||Number.isNaN(z[k]))return;total+=w;sum+=w*z[k];mini=Math.min(mini,z[k]);maxi=Math.max(maxi,z[k]);if(Number.isFinite(slope[k])){steep+=w*slope[k];top=Math.max(top,slope[k])}pool=Math.max(pool,depth[k]);if(sea[k])water+=w})
    if(!total)fail('La parcelle sort de la zone de relief lue.')
    // Bassin versant · toutes les mailles dont l’eau rejoint la parcelle.
    const sources=new Map();d.down.forEach((to,k)=>{if(to>=0)(sources.get(to)||sources.set(to,[]).get(to)).push(k)})
    const basin=new Uint8Array(n),stack=[];for(let k=0;k<n;k++)if(weights[turn(k)]>0&&!Number.isNaN(d.z[k])){basin[k]=2;stack.push(k)}
    let up=0,open=false
    while(stack.length){
      const k=stack.pop(),i=k%d.w,j=(k-i)/d.w
      if(i<1||j<1||i>d.w-2||j>d.h-2||[k-1,k+1,k-d.w,k+d.w].some(q=>Number.isNaN(d.z[q])))open=true
      for(const q of sources.get(k)||[])if(!basin[q]){basin[q]=1;up++;stack.push(q)}
    }
    const parts=[0,0,0,0];slope.forEach((s,k)=>{if(!Number.isNaN(z[k])&&!sea[k]&&Number.isFinite(s))parts[s<2?0:s<5?1:s<15?2:3]+=area})
    return {model:m,grid:g,z,slope,depth,sea,basin:grid(basin,Uint8Array),flows:d.flows,weights,parts,low:low(m.pts.map(p=>p.z)),high:high(m.pts.map(p=>p.z)),
      plot:{mean:sum/total,low:mini,high:maxi,slope:steep/total,steep:top,pool,water:water/total},upstream:{area:up*area,open,volume:wet?up*area*rain/1000*runoff:null},rain:wet?rain:null,runoff:wet?runoff:null}
  }
  function step(low,high){const d=high-low;return [2,5,10,20,50].find(s=>d/s<=24)||100}
  function csv(a){
    const f=(v,d)=>v.toFixed(d).replace('.',',')
    return '\ufeff'+[['Point','X (m)','Y (m)','Z (m)','Code','Longitude','Latitude','Source'],...a.model.pts.map((p,i)=>[p.name,f(p.x,2),f(p.y,2),f(p.z,2),p.water?'EAU':'',f(p.lon,7),f(p.lat,7),i?'':'"'+SOURCES.ground.credit+'. '+SOURCES.ground.waiver+'"'])].map(l=>l.join(';')).join('\r\n')
  }
  function linesCsv(lines){
    return '\ufeff'+['Courbe;Altitude (m);Sommet;X (m);Y (m);Source',...lines.flatMap((l,i)=>l.line.map((p,j)=>[i+1,String(l.z).replace('.',','),j+1,...p.map(v=>v.toFixed(2).replace('.',',')),i||j?'':'"'+SOURCES.ground.credit+'. '+SOURCES.ground.waiver+'"'].join(';')))].join('\r\n')
  }
  function dxf(a,lines,ring){
    const g=a.grid,x=g.x0,y=g.y0-g.h*g.dy
    return surveyCore.dxf({lines:[...lines.map(l=>({layer:l.major?'COURBES_MAITRESSES':'COURBES',points:l.line.map(p=>[p[0],p[1],l.z])})),...a.flows.map(f=>({layer:'HYDRO',points:f.line.map(p=>[p[0],p[1],0])})),{layer:'PARCELLES',closed:true,points:ring.map(p=>[p[0],p[1],0])}],
      spots:a.model.pts.map(p=>({layer:'POINTS',x:p.x,y:p.y,z:p.z})),
      texts:[...lines.filter(l=>l.major&&l.line.length>8).map(l=>{const p=l.line[l.line.length>>1];return {layer:'COURBES_MAITRESSES',x:p[0],y:p[1],h:12,text:String(l.z)}}),...SOURCES.ground.credit.match(/.{1,100}(\s|$)/g).concat('Modele de surface 30 m, batiments et arbres compris').map((t,i)=>({layer:'TEXTES',x,y:y-30-i*22,h:12,text:t.replace(/©/g,'(c)')}))]})
  }
  globalThis.landEarth=Object.freeze({SOURCES,KINDS,layer,cover,disc,cloud,best,sharp,blots,indices,change,analyse,step,csv,linesCsv,dxf,hidden,absent})
})()
