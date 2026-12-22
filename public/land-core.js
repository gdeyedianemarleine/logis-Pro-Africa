// Calculs fonciers locaux, partagés par le navigateur, le serveur et les essais.
// Projections en séries, sans service externe. Aucun résultat ne vaut bornage officiel.
;(()=>{
  const fail=m=>{throw Error(m)}
  const rad=Math.PI/180
  const ellipsoids={wgs84:[6378137,1/298.257223563],clarke:[6378249.145,1/293.465]}
  // Translations publiées par le registre EPSG (1470 et 6142). À confirmer sur un point connu avant usage.
  const datums={
    wgs84:{title:'WGS 84',ellipsoid:'wgs84',shift:[0,0,0]},
    abidjan87:{title:'Abidjan 1987 · Clarke 1880',ellipsoid:'clarke',shift:[-124.76,53,466.79]},
    locodjo65:{title:'Locodjo 1965 · Clarke 1880',ellipsoid:'clarke',shift:[-125,53,467]}
  }
  function toUtm(lon,lat,zone,ellipsoid='wgs84'){
    if(![lon,lat].every(Number.isFinite)||Math.abs(lat)>84)fail('Latitude ou longitude invalide.')
    if(![29,30,31].includes(zone))fail('Fuseau 29, 30 ou 31 attendu.')
    const delta=lon-(zone*6-183)
    if(Math.abs(delta)>6)fail('Point trop éloigné du fuseau '+zone+'.')
    const [a,f]=ellipsoids[ellipsoid],e=f*(2-f),ep=e/(1-e),phi=lat*rad
    const n=a/Math.sqrt(1-e*Math.sin(phi)**2),t=Math.tan(phi)**2,c=ep*Math.cos(phi)**2,A=delta*rad*Math.cos(phi)
    const m=a*((1-e/4-3*e*e/64-5*e**3/256)*phi-(3*e/8+3*e*e/32+45*e**3/1024)*Math.sin(2*phi)+
      (15*e*e/256+45*e**3/1024)*Math.sin(4*phi)-35*e**3/3072*Math.sin(6*phi))
    const x=500000+.9996*n*(A+(1-t+c)*A**3/6+(5-18*t+t*t+72*c-58*ep)*A**5/120)
    const y=.9996*(m+n*Math.tan(phi)*(A*A/2+(5-t+9*c+4*c*c)*A**4/24+(61-58*t+t*t+600*c-330*ep)*A**6/720))
    return [x,lat<0?y+1e7:y]
  }
  function fromUtm(x,y,zone,ellipsoid='wgs84'){
    if(![x,y].every(Number.isFinite)||x<100000||x>900000||y<0||y>9400000)fail('Coordonnées hors grille UTM nord, en mètres.')
    if(![29,30,31].includes(zone))fail('Fuseau 29, 30 ou 31 attendu.')
    const [a,f]=ellipsoids[ellipsoid],e=f*(2-f),ep=e/(1-e)
    const mu=y/.9996/(a*(1-e/4-3*e*e/64-5*e**3/256)),r=(1-Math.sqrt(1-e))/(1+Math.sqrt(1-e))
    const phi=mu+(3*r/2-27*r**3/32)*Math.sin(2*mu)+(21*r*r/16-55*r**4/32)*Math.sin(4*mu)+151*r**3/96*Math.sin(6*mu)+1097*r**4/512*Math.sin(8*mu)
    const t=Math.tan(phi)**2,c=ep*Math.cos(phi)**2,q=1-e*Math.sin(phi)**2,n=a/Math.sqrt(q),rho=a*(1-e)/q**1.5,d=(x-500000)/(.9996*n)
    const lat=phi-n*Math.tan(phi)/rho*(d*d/2-(5+3*t+10*c-4*c*c-9*ep)*d**4/24+(61+90*t+298*c+45*t*t-252*ep-3*c*c)*d**6/720)
    const lon=(d-(1+2*t+c)*d**3/6+(5-2*c+28*t-3*c*c+8*ep+24*t*t)*d**5/120)/Math.cos(phi)
    return [zone*6-183+lon/rad,lat/rad]
  }
  const geocentric=(lon,lat,h,ell)=>{
    const [a,f]=ellipsoids[ell],e=f*(2-f),p=lat*rad,l=lon*rad,n=a/Math.sqrt(1-e*Math.sin(p)**2)
    return [(n+h)*Math.cos(p)*Math.cos(l),(n+h)*Math.cos(p)*Math.sin(l),(n*(1-e)+h)*Math.sin(p)]
  }
  function geographic([x,y,z],ell){
    const [a,f]=ellipsoids[ell],e=f*(2-f),p=Math.hypot(x,y)
    let lat=Math.atan2(z,p*(1-e))
    for(let i=0;i<8;i++){const n=a/Math.sqrt(1-e*Math.sin(lat)**2);lat=Math.atan2(z+e*n*Math.sin(lat),p)}
    return [Math.atan2(y,x)/rad,lat/rad]
  }
  // Sept paramètres, convention « position vector ». shift, rotations en secondes, échelle en ppm.
  function toWgs84(lon,lat,datum,params){
    const def=datums[datum]||fail('Système géodésique inconnu.')
    if(datum==='wgs84')return [lon,lat]
    const {shift=def.shift,rotation=[0,0,0],scale=0}=params||{}
    const [x,y,z]=geocentric(lon,lat,0,def.ellipsoid),[rx,ry,rz]=rotation.map(s=>s/3600*rad),k=1+scale*1e-6
    return geographic([shift[0]+k*(x-rz*y+ry*z),shift[1]+k*(rz*x+y-rx*z),shift[2]+k*(-ry*x+rx*y+z)],'wgs84')
  }
  function fromWgs84(lon,lat,datum,params){
    // Inversion numérique, stable quels que soient les paramètres saisis.
    let guess=[lon,lat]
    for(let i=0;i<6;i++){const [u,v]=toWgs84(guess[0],guess[1],datum,params);guess=[guess[0]+lon-u,guess[1]+lat-v]}
    return guess
  }
  const zoneOf=lon=>Math.min(31,Math.max(29,Math.floor((lon+180)/6)+1))
  function dms(value,axis){
    const sign=axis==='lat'?(value<0?'S':'N'):(value<0?'O':'E'),total=Math.round(Math.abs(value)*3600*1e4)/1e4
    const d=Math.floor(total/3600),m=Math.floor((total-d*3600)/60),s=total-d*3600-m*60
    return d+'° '+String(m).padStart(2,'0')+'′ '+s.toFixed(4).padStart(7,'0')+'″ '+sign
  }
  function parseAngle(text){
    const s=String(text).trim().toUpperCase().replace(/,/g,'.')
    const parts=s.match(/\d+(?:\.\d+)?/g)
    if(!parts||parts.length>3||/[^\d.\s°º'’′"”″NSEOW+-]/.test(s))fail('Angle illisible · utilisez 5.3599 ou 5° 21′ 35″ N.')
    const [d,m=0,x=0]=parts.map(Number)
    if(m>=60||x>=60)fail('Minutes et secondes inférieures à 60.')
    const v=d+m/60+x/3600
    return /[SOW]/.test(s)||s.startsWith('-')?-v:v
  }

  // Polygones en mètres
  const pairs=ring=>ring.map((p,i)=>[p,ring[(i+1)%ring.length]])
  const signed=ring=>pairs(ring).reduce((n,[a,b])=>n+(a[0]-ring[0][0])*(b[1]-ring[0][1])-(b[0]-ring[0][0])*(a[1]-ring[0][1]),0)/2
  const area=ring=>Math.abs(signed(ring))
  const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
  // Gisement depuis le nord de la grille, sens horaire, en grades.
  const bearing=(a,b)=>((Math.atan2(b[0]-a[0],b[1]-a[1])/Math.PI*200)%400+400)%400
  const perimeter=ring=>pairs(ring).reduce((n,[a,b])=>n+distance(a,b),0)
  function centroid(ring){
    const s=signed(ring)
    if(!s)return [ring.reduce((n,p)=>n+p[0],0)/ring.length,ring.reduce((n,p)=>n+p[1],0)/ring.length]
    let x=0,y=0
    const [ox,oy]=ring[0]
    for(const [a,b] of pairs(ring)){const k=(a[0]-ox)*(b[1]-oy)-(b[0]-ox)*(a[1]-oy);x+=(a[0]+b[0]-2*ox)*k;y+=(a[1]+b[1]-2*oy)*k}
    return [ox+x/6/s,oy+y/6/s]
  }
  function defects(ring){
    const out=[]
    if(ring.length<3)return ['Au moins trois sommets sont nécessaires.']
    for(let i=0;i<ring.length;i++)for(let j=i+1;j<ring.length;j++)if(distance(ring[i],ring[j])<.02)out.push('Sommets '+(i+1)+' et '+(j+1)+' confondus à moins de 2 cm')
    const side=(a,b,c)=>Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])),edges=pairs(ring)
    for(let i=0;i<edges.length;i++)for(let j=i+2;j<edges.length;j++){
      if(!i&&j===edges.length-1)continue
      const [a,b]=edges[i],[c,d]=edges[j]
      if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)out.push('Les côtés '+(i+1)+' et '+(j+1)+' se croisent')
    }
    if(area(ring)<.01)out.push('Surface nulle')
    return out
  }
  function contenance(m2){
    const n=Math.round(m2),ha=Math.floor(n/10000),a=Math.floor(n%10000/100),ca=n%100
    return (ha?ha+' ha ':'')+String(a).padStart(2,'0')+' a '+String(ca).padStart(2,'0')+' ca'
  }
  // Points d’un tableau collé · nom facultatif, X, Y, Z facultatif.
  function readPoints(text){
    const rows=String(text).split(/\r?\n/).map(l=>l.trim()).filter(Boolean)
    if(rows.length>5000)fail('5 000 points maximum.')
    const out=[]
    rows.forEach((line,i)=>{
      const cells=(/[;\t]/.test(line)?line.split(/[;\t]/):/\s/.test(line)&&!/,\s/.test(line)?line.split(/\s+/):line.split(',')).map(c=>c.trim())
      const number=c=>c&&/^-?\d[\d\s\u00a0\u202f]*([.,]\d+)?$/.test(c)?Number(c.replace(/[\s\u00a0\u202f]/g,'').replace(',','.')):NaN
      const values=cells.map(number)
      let at=cells.length>=3&&!(Number.isFinite(values[0])&&Math.abs(values[0])>=100000)?1:0
      if(!Number.isFinite(values[at])||!Number.isFinite(values[at+1])){
        if(!i)return
        fail('Ligne '+(i+1)+' illisible · attendu Point ; X ; Y ; Z')
      }
      out.push({name:at?cells[0]:'B'+(out.length+1),x:values[at],y:values[at+1],z:Number.isFinite(values[at+2])?values[at+2]:null,code:cells[at+3]||''})
    })
    if(!out.length)fail('Aucun point reconnu.')
    return out
  }
  // Cheminement · compensation proportionnelle aux longueurs (Bowditch).
  function traverse({start,end,legs}){
    if(!legs?.length)fail('Saisissez les côtés du cheminement.')
    if(legs.some(l=>!(l.distance>0)||!Number.isFinite(l.bearing)))fail('Gisement et distance positifs requis pour chaque côté.')
    let [x,y]=start
    const raw=legs.map(l=>{const g=l.bearing/200*Math.PI;x+=l.distance*Math.sin(g);y+=l.distance*Math.cos(g);return [x,y]})
    const close=end||start,total=legs.reduce((n,l)=>n+l.distance,0),dx=x-close[0],dy=y-close[1],error=Math.hypot(dx,dy)
    let run=0
    const points=raw.map(([u,v],i)=>{run+=legs[i].distance;return [u-dx*run/total,v-dy*run/total]})
    return {raw,points,dx,dy,error,length:total,ratio:error>1e-9?total/error:Infinity}
  }
  // Découpe par une droite et partage en parts égales par bandes parallèles à un côté.
  function clip(ring,normal,limit,keep){
    const out=[],value=p=>(p[0]*normal[0]+p[1]*normal[1]-limit)*keep
    for(const [a,b] of pairs(ring)){
      const u=value(a),v=value(b)
      if(u<=0)out.push(a)
      if(u<0&&v>0||u>0&&v<0){const t=u/(u-v);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])}
    }
    return out
  }
  function convex(ring){
    const turns=ring.map((a,i)=>{const b=ring[(i+1)%ring.length],c=ring[(i+2)%ring.length];return Math.sign(Math.round(((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]))*1e4))}).filter(Boolean)
    return turns.every(t=>t===turns[0])
  }
  function divide(ring,count,side=0){
    if(!Number.isInteger(count)||count<2||count>200)fail('De 2 à 200 parts.')
    if(defects(ring).length)fail('Corrigez d’abord le contour.')
    if(!convex(ring))fail('Le partage automatique exige un contour convexe. Découpez d’abord le terrain.')
    const [a,b]=pairs(ring)[side]||fail('Côté inconnu.'),d=distance(a,b),axis=[(b[0]-a[0])/d,(b[1]-a[1])/d]
    const place=ring.map(p=>p[0]*axis[0]+p[1]*axis[1]),lo=Math.min(...place),hi=Math.max(...place),total=area(ring)
    const cuts=[lo]
    for(let i=1;i<count;i++){
      let u=lo,v=hi
      for(let k=0;k<60;k++){const m=(u+v)/2;if(area(clip(ring,axis,m,1))<total*i/count)u=m;else v=m}
      cuts.push((u+v)/2)
    }
    cuts.push(hi)
    return cuts.slice(1).map((c,i)=>{
      let piece=ring
      if(i<count-1)piece=clip(piece,axis,c,1)
      if(i)piece=clip(piece,axis,cuts[i],-1)
      return piece
    })
  }
  // Cubature par profils en travers · moyenne des aires de déblai et de remblai.
  function earthwork(profiles){
    if(profiles.length<2)fail('Au moins deux profils sont nécessaires.')
    let cut=0,fill=0
    for(let i=1;i<profiles.length;i++){
      const a=profiles[i-1],b=profiles[i],l=b.at-a.at
      if(!(l>0))fail('Les profils doivent être classés par distance croissante.')
      cut+=(a.cut+b.cut)/2*l;fill+=(a.fill+b.fill)/2*l
    }
    return {cut,fill,balance:cut-fill}
  }
  const levels=(points,theory,tolerance=.05)=>points.map(p=>{
    const t=theory.find(q=>q.name.toUpperCase()===p.name.toUpperCase())
    if(!t)return {name:p.name,missing:true}
    const dx=p.x-t.x,dy=p.y-t.y,gap=Math.hypot(dx,dy)
    return {name:p.name,dx,dy,gap,ok:gap<=tolerance}
  })
  const rmse=rows=>{const g=rows.filter(r=>!r.missing);return g.length?Math.sqrt(g.reduce((n,r)=>n+r.gap**2,0)/g.length):0}

  // Exports
  const xml=s=>String(s).replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';')
  const dxfText=s=>String(s).replace(/[\r\n]+/g,' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,'?').slice(0,240)
  function dxf(plots){
    const out=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1009','9','$INSUNITS','70','6','0','ENDSEC',
      '0','SECTION','2','TABLES','0','TABLE','2','LAYER','70','3']
    for(const [name,color] of [['PARCELLES',5],['BORNES',1],['TEXTES',7]])out.push('0','LAYER','2',name,'70','0','62',String(color),'6','CONTINUOUS')
    out.push('0','ENDTAB','0','ENDSEC','0','SECTION','2','ENTITIES')
    const text=(layer,x,y,h,value)=>out.push('0','TEXT','8',layer,'10',x.toFixed(3),'20',y.toFixed(3),'30','0.0','40',String(h),'1',dxfText(value))
    for(const plot of plots){
      out.push('0','POLYLINE','8','PARCELLES','66','1','70','1','10','0.0','20','0.0','30','0.0')
      for(const [x,y] of plot.ring)out.push('0','VERTEX','8','PARCELLES','10',x.toFixed(3),'20',y.toFixed(3),'30','0.0')
      out.push('0','SEQEND','8','PARCELLES')
      plot.ring.forEach(([x,y],i)=>{out.push('0','CIRCLE','8','BORNES','10',x.toFixed(3),'20',y.toFixed(3),'30','0.0','40','0.25');text('TEXTES',x+.4,y+.4,.8,plot.names?.[i]||'B'+(i+1))})
      const [x,y]=centroid(plot.ring);text('TEXTES',x,y,1.5,plot.name+' '+area(plot.ring).toFixed(0)+' m2')
    }
    out.push('0','ENDSEC','0','EOF')
    return out.join('\r\n')+'\r\n'
  }
  const closed=ring=>[...ring,ring[0]]
  const geojson=plots=>JSON.stringify({type:'FeatureCollection',features:plots.map(p=>({type:'Feature',properties:p.properties||{name:p.name},
    geometry:p.ring.length>2?{type:'Polygon',coordinates:[closed(signed(p.ring)<0?[...p.ring].reverse():p.ring)]}:{type:'Point',coordinates:p.ring[0]}}))},null,1)
  const kml=plots=>'<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document>'+plots.map(p=>'<Placemark><name>'+xml(p.name)+'</name>'+
    (p.ring.length>2?'<Polygon><outerBoundaryIs><LinearRing><coordinates>'+closed(p.ring).map(c=>c[0].toFixed(8)+','+c[1].toFixed(8)+',0').join(' ')+'</coordinates></LinearRing></outerBoundaryIs></Polygon>':
    '<Point><coordinates>'+p.ring[0].join(',')+',0</coordinates></Point>')+'</Placemark>').join('')+'</Document></kml>'

  // Calcul saisi dans une cellule · =500*25000, =(12+3)/2, =10%*400
  function formula(source){
    const s=String(source).replace(/^=/,'').replace(/[\s\u00a0\u202f]/g,'').replace(/,/g,'.').replace(/×/g,'*').replace(/÷/g,'/')
    let i=0
    const primary=()=>{
      if(s[i]==='-'){i++;return -primary()}
      if(s[i]==='+'){i++;return primary()}
      let v
      if(s[i]==='('){i++;v=sum();if(s[i++]!==')')fail('Parenthèse manquante.')}
      else{const m=/^\d+(\.\d+)?/.exec(s.slice(i));if(!m)fail('Calcul illisible.');i+=m[0].length;v=Number(m[0])}
      if(s[i]==='%'){i++;v/=100}
      return v
    }
    const product=()=>{let v=primary();while(s[i]==='*'||s[i]==='/'){const o=s[i++],n=primary();if(o==='/'&&!n)fail('Division par zéro.');v=o==='*'?v*n:v/n}return v}
    const sum=()=>{let v=product();while(s[i]==='+'||s[i]==='-'){const o=s[i++],n=product();v=o==='+'?v+n:v-n}return v}
    if(s.length>200)fail('Calcul trop long.')
    const v=sum()
    if(i!==s.length||!Number.isFinite(v))fail('Calcul illisible.')
    return v
  }
  // Partage en parts pondérées, au franc près · le reliquat revient aux plus grands restes.
  function shares(total,weights){
    const sum=weights.reduce((a,b)=>a+b,0)
    if(!(sum>0))return weights.map(()=>0)
    const exact=weights.map(w=>total*w/sum),out=exact.map(Math.floor)
    let rest=Math.round(total-out.reduce((a,b)=>a+b,0))
    for(const i of exact.map((v,i)=>[v-out[i],i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).map(x=>x[1]))if(rest-->0)out[i]++
    return out
  }
  globalThis.landCore=Object.freeze({datums,toUtm,fromUtm,toWgs84,fromWgs84,zoneOf,dms,parseAngle,area,distance,bearing,perimeter,centroid,defects,contenance,
    readPoints,traverse,divide,convex,earthwork,compare:levels,rmse,dxf,geojson,kml,formula,shares,pairs})
})()
