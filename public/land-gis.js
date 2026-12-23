// Calculs de cartographie · calage d’image, GeoTIFF, chaleur, tableau des bornes, visée des limites et marche GPS.
// Ni écran, ni réseau. Coordonnées en mètres UTM sauf mention contraire.
;(()=>{
  const fail=m=>{throw Error(m)},rad=Math.PI/180

  // --- Calage d’une image · pixel [x,y] vers terrain [E,N] = [a x + b y + c, d x + e y + f] ------------------------
  const at=(k,[x,y])=>[k[0]*x+k[1]*y+k[2],k[3]*x+k[4]*y+k[5]]
  function inverse(k){
    const det=k[0]*k[4]-k[1]*k[3];if(!det)fail('Calage impossible.')
    const a=k[4]/det,b=-k[1]/det,d=-k[3]/det,e=k[0]/det
    return [a,b,-a*k[2]-b*k[5],d,e,-d*k[2]-e*k[5]]
  }
  // Similitude dès trois points : deux mesures restent libres pour juger le calage. Affine dès quatre points :
  // avec trois points seulement, elle passe exactement partout et un résidu nul ne prouverait rien.
  function calibrate(points,kind='similitude'){
    const affine=kind==='affine',need=affine?4:3,n=points.length
    if(n<need)fail(affine?'Quatre points au moins pour un calage affine contrôlé.':'Trois points de calage au moins sont nécessaires.')
    const mean=k=>points.reduce((s,p)=>s+p[k],0)/n,cx=mean('px'),cy=mean('py'),X=mean('x'),Y=mean('y')
    let uu=0,vv=0,uv=0,ux=0,vx=0,uy=0,vy=0
    for(const p of points){const u=p.px-cx,v=p.py-cy,x=p.x-X,y=p.y-Y;uu+=u*u;vv+=v*v;uv+=u*v;ux+=u*x;vx+=v*x;uy+=u*y;vy+=v*y}
    const spread=uu*vv-uv*uv
    if(uu+vv<100||spread<1e-3*((uu+vv)/2)**2)fail('Points de calage alignés ou trop proches sur l’image. Répartissez-les.')
    let a,b,d,e
    if(affine){a=(ux*vv-vx*uv)/spread;b=(vx*uu-ux*uv)/spread;d=(uy*vv-vy*uv)/spread;e=(vy*uu-uy*uv)/spread}
    else{a=(ux-vy)/(uu+vv);b=(vx+uy)/(uu+vv);d=b;e=-a}
    const size=Math.sqrt(Math.abs(a*e-b*d));if(!(size>1e-6))fail('Points de calage confondus sur le terrain.')
    if(a*e-b*d>0)fail('Le plan serait retourné comme dans un miroir. Vérifiez les coordonnées X et Y.')
    const k=[a,b,X-a*cx-b*cy,d,e,Y-d*cx-e*cy]
    const residuals=points.map(p=>{const q=at(k,[p.px,p.py]),dx=q[0]-p.x,dy=q[1]-p.y;return {dx,dy,gap:Math.hypot(dx,dy)}}),free=2*n-(affine?6:4)
    return {kind:affine?'affine':'similitude',matrix:k,scale:size,residuals,free,rms:Math.sqrt(residuals.reduce((s,r)=>s+r.gap**2,0)/n),max:Math.max(...residuals.map(r=>r.gap)),rotation:Math.atan2(d,a)/rad}
  }
  // Fichier de calage standard (.jgw, .pgw, .tfw) : six lignes, centre du premier pixel.
  function world(text){
    const v=String(text).trim().split(/\s+/).map(s=>Number(s.replace(',','.')))
    if(v.length!==6||!v.every(Number.isFinite)||v[0]*v[3]-v[1]*v[2]===0)fail('Fichier de calage illisible : six nombres attendus.')
    const [a,d,b,e,c,f]=v
    return [a,b,c-a/2-b/2,d,e,f-d/2-e/2]
  }
  const worldText=k=>[k[0],k[3],k[1],k[4],k[2]+k[0]/2+k[1]/2,k[5]+k[3]/2+k[4]/2].map(n=>n.toFixed(9)).join('\r\n')+'\r\n'

  // --- GeoTIFF · image RVBA huit bits, projection UTM WGS 84 -------------------------------------------------------
  const ascii=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").replace(/©/g,'(c)').replace(/·/g,'-').replace(/[^\x20-\x7e]/g,'?')
  function geotiff({width:w,height:h,data,matrix:k,epsg,text='',date=''},deflate=null){
    if(!(w>0&&h>0)||data.length!==w*h*4)fail('Image attendue en RVBA.')
    if(!/^326(29|30)$/.test(String(epsg)))fail('Projection UTM 29 ou 30 Nord attendue.')
    if(k.length!==6||!k.every(Number.isFinite))fail('Calage absent.')
    const north=Math.abs(k[1])<1e-9&&Math.abs(k[3])<1e-9&&k[0]>0&&k[4]<0,rows=Math.max(1,Math.min(h,Math.floor(262144/(w*4)))),strips=[]
    for(let y=0;y<h;y+=rows){const part=data.subarray(y*w*4,Math.min(h,y+rows)*w*4),raw=new Uint8Array(part.buffer,part.byteOffset,part.length);strips.push(deflate?deflate(raw):raw)}
    const short=v=>({t:3,n:v.length,b:new Uint8Array(new Uint16Array(v).buffer)}),long=v=>({t:4,n:v.length,b:new Uint8Array(new Uint32Array(v).buffer)}),real=v=>({t:12,n:v.length,b:new Uint8Array(new Float64Array(v).buffer)}),str=s=>{const b=Uint8Array.from(ascii(s)+'\0',c=>c.charCodeAt(0));return {t:2,n:b.length,b}}
    const tags=[[256,long([w])],[257,long([h])],[258,short([8,8,8,8])],[259,short([deflate?8:1])],[262,short([2])],...(text?[[270,str(text)]]:[]),[273,null],[277,short([4])],[278,long([rows])],[279,long(strips.map(s=>s.length))],[284,short([1])],[305,str('LOGIS PRO AFRICA')],...(date?[[306,str(date.replace(/-/g,':').slice(0,10)+' 00:00:00')]]:[]),[338,short([2])],
      ...(north?[[33550,real([k[0],-k[4],0])],[33922,real([0,0,0,k[2],k[5],0])]]:[[34264,real([k[0],k[1],0,k[2],k[3],k[4],0,k[5],0,0,0,0,0,0,0,1])]]),[34735,short([1,1,0,4,1024,0,1,1,1025,0,1,1,3072,0,1,Number(epsg),3076,0,1,9001])]]
    const even=n=>n+(n&1);let at=8+2+tags.length*12+4
    tags.find(t=>t[0]===273)[1]=long(strips.map(()=>0))
    const places=tags.map(([,v])=>{if(v.b.length<=4)return null;const p=at;at=even(at+v.b.length);return p}),starts=strips.map(s=>{const p=at;at=even(at+s.length);return p})
    tags.find(t=>t[0]===273)[1]=long(starts)
    const out=new Uint8Array(at),view=new DataView(out.buffer);out.set([73,73,42,0]);view.setUint32(4,8,true);view.setUint16(8,tags.length,true)
    tags.forEach(([id,v],i)=>{const o=10+i*12;view.setUint16(o,id,true);view.setUint16(o+2,v.t,true);view.setUint32(o+4,v.n,true);if(places[i]===null)out.set(v.b,o+8);else{view.setUint32(o+8,places[i],true);out.set(v.b,places[i])}})
    strips.forEach((s,i)=>out.set(s,starts[i]))
    return out
  }

  // --- Cartes de chaleur · noyau de rayon connu, sans lissage caché -----------------------------------------------------
  // « somme » : éléments par km². « moyenne » : valeur moyenne pondérée par la proximité, vide sans donnée à portée.
  function heat(points,box,radius,mode='somme',side=160){
    if(!(radius>0))fail('Rayon attendu.')
    const w0=box[2]-box[0],h0=box[3]-box[1],cell=Math.max(w0,h0)/side,w=Math.max(1,Math.ceil(w0/cell)),h=Math.max(1,Math.ceil(h0/cell)),sum=new Float64Array(w*h),mass=new Float64Array(w*h),r2=radius*radius,unit=3/(Math.PI*r2)*1e6
    for(const p of points){
      const c0=Math.max(0,Math.floor((p.x-radius-box[0])/cell)),c1=Math.min(w-1,Math.floor((p.x+radius-box[0])/cell)),l0=Math.max(0,Math.floor((box[3]-p.y-radius)/cell)),l1=Math.min(h-1,Math.floor((box[3]-p.y+radius)/cell))
      for(let l=l0;l<=l1;l++)for(let c=c0;c<=c1;c++){const dx=box[0]+(c+.5)*cell-p.x,dy=box[3]-(l+.5)*cell-p.y,t=1-(dx*dx+dy*dy)/r2;if(t<=0)continue;const k=t*t;mass[l*w+c]+=k;sum[l*w+c]+=k*(p.v??1)}
    }
    const out=new Float32Array(w*h).fill(NaN);let max=-Infinity,min=Infinity
    for(let i=0;i<out.length;i++)if(mass[i]>0){out[i]=mode==='moyenne'?sum[i]/mass[i]:sum[i]*unit;if(mode==='moyenne'&&mass[i]<.02){out[i]=NaN;continue}max=Math.max(max,out[i]);min=Math.min(min,out[i])}
    return {w,h,cell,x0:box[0],y0:box[3],data:out,min:max<0?null:min,max:max<0?null:max}
  }

  // --- Tableau des bornes lu sur un extrait · chaque ligne reste une proposition à relire ---------------------------------
  const inX=n=>n>=100000&&n<=900000,inY=n=>n>=440000&&n<=1200000
  function table(text){
    const rows=[],fix=s=>s.replace(/[OoQ]/g,'0').replace(/[lI|]/g,'1').replace(/S/g,'5').replace(/B/g,'8')
    // Corrige les seules confusions placées au milieu de chiffres, et le signale.
    const clean=line=>line.replace(/(?<=\d)[\/'’`´*](?=\d)/g,'').replace(/(?<=\d[.,\s]?)[OoQlI|SB](?=[.,]?\d)|(?<=\d[.,]?\d*)[OoQ](?=\s|$)/g,c=>fix(c))
    const numbers=s=>[...s.matchAll(/(?<![\d.,])(1[ .\u00a0\u202f]?[01]\d{2}|\d{3})[ .\u00a0\u202f]?(\d{3})(?:[.,](\d{1,4}))?(?!\d)/g)].map(m=>({v:Number((m[1]+m[2]).replace(/\D/g,'')+'.'+(m[3]||'0')),i:m.index,cents:m[3]?.length||0,end:m.index+m[0].length})).filter(n=>inX(n.v)||inY(n.v))
    // Virgule avalée par la lecture : 39590012 devient 395900,12, à confirmer.
    const comma=s=>s.replace(/(?<![\d.,])\d{8,9}(?![\d.,])/g,t=>{const v=+t/100;return inX(v)||inY(v)?v.toFixed(2):t})
    let turned=null
    for(const source of String(text).split(/\r?\n/)){
      const line=source.trim();if(!line)continue
      const head=/\b(X|EST|ABSCISSE\w*)\b.*\b(Y|NORD|ORDONN\w*)\b/i.exec(line)?false:/\b(Y|NORD|ORDONN\w*)\b.*\b(X|EST|ABSCISSE\w*)\b/i.exec(line)?true:null
      const repaired=clean(line),fixed=comma(repaired),label=/^\s*([A-Za-z]{1,4}[\s.°-]{0,2}\d{1,4}[A-Za-z]?|\d{1,3}|[A-Z])[\s|:;.)\]]+(?=\d)/.exec(fixed)
      let found=label?numbers(fixed.slice(label[0].length)):[],name=label?.[1]
      if(found.length<2){found=numbers(fixed);name=label&&/[A-Za-z]/.test(label[1])?label[1]:''}
      if(found.length<2){
        if(head!==null)turned=head
        // Une ligne de borne illisible n’est jamais passée sous silence.
        else if(label&&(fixed.slice(label[0].length).match(/\d/g)||[]).length>=10){const n=found[0];rows.push({name:label[1].replace(/\s+/g,''),x:n&&inX(n.v)&&!inY(n.v)?n.v:null,y:n&&inY(n.v)&&!inX(n.v)?n.v:null,doubt:['Ligne à ressaisir'],line})}
        continue
      }
      let [a,b]=found;const doubt=[]
      if(repaired!==line)doubt.push('Caractère corrigé')
      if(fixed!==repaired)doubt.push('Virgule rétablie')
      if(turned===true)[a,b]=[b,a]
      else if(turned===null&&!(inX(a.v)&&inY(b.v))&&inX(b.v)&&inY(a.v)){[a,b]=[b,a];doubt.push('X et Y inversés')}
      if(!inX(a.v)||!inY(b.v)){doubt.push('Coordonnée hors du pays')}
      if(!a.cents||!b.cents)doubt.push('Décimales absentes')
      rows.push({name:(name||'B'+(rows.length+1)).replace(/\s+/g,''),x:a.v,y:b.v,doubt,line})
    }
    const names=new Set();for(const r of rows){if(names.has(r.name))r.doubt.push('Nom en double');names.add(r.name)}
    // Un point très éloigné des autres trahit un chiffre mal lu.
    const full=rows.filter(r=>r.x!==null&&r.y!==null)
    if(full.length>2){const rows=full,mid=k=>rows.map(r=>r[k]).sort((a,b)=>a-b)[rows.length>>1],mx=mid('x'),my=mid('y'),far=rows.map(r=>Math.hypot(r.x-mx,r.y-my)),usual=[...far].sort((a,b)=>a-b)[rows.length>>1];rows.forEach((r,i)=>{if(far[i]>Math.max(200,usual*8))r.doubt.push('Très éloigné des autres')})}
    const m=/(?:superficie|surface|contenance)[^\d\n]{0,30}(\d[\d\s\u00a0\u202f.,]*)\s*m/i.exec(text),c=/(?:superficie|surface|contenance)[^\d\n]{0,30}(?:(\d+)\s*ha)?\s*(\d{1,2})\s*a\s*(\d{1,2})\s*ca/i.exec(text)
    const area=c?(+c[1]||0)*1e4+ +c[2]*100+ +c[3]:m?Number(m[1].trim().replace(/[\s\u00a0\u202f]/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.')):null
    return {rows,area:Number.isFinite(area)&&area>0?area:null}
  }

  // --- Limites sur l’image de la caméra · sol supposé plat, à la hauteur des pieds --------------------------------------------
  // Angles du capteur (alpha recalé au nord), rotation de l’écran, champ du grand côté de l’image en degrés.
  function lens({alpha,beta,gamma,turn=0,view=66,width,height}){
    const [a,b,g]=[alpha,beta,gamma].map(v=>v*rad),[ca,sa,cb,sb,cg,sg]=[Math.cos(a),Math.sin(a),Math.cos(b),Math.sin(b),Math.cos(g),Math.sin(g)]
    // Lignes de la matrice transposée : axes de l’appareil exprimés en est, nord, haut.
    const X=[ca*cg-sa*sb*sg,sa*cg+ca*sb*sg,-cb*sg],Y=[-sa*cb,ca*cb,sb],Z=[ca*sg+sa*sb*cg,sa*sg-ca*sb*cg,cb*cg]
    const c=Math.cos(turn*rad),s=Math.sin(turn*rad),dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2],mix=(p,q)=>[0,1,2].map(i=>p*X[i]+q*Y[i])
    const right=mix(c,-s),up=mix(s,c),f=Math.max(width,height)/2/Math.tan(view/2*rad)
    const seen=p=>[dot(right,p),dot(up,p),-dot(Z,p)],put=q=>[width/2+q[0]/q[2]*f,height/2-q[1]/q[2]*f]
    return {
      point(p){const q=seen(p);return q[2]>.2?put(q):null},
      // Segment coupé juste devant l’objectif : la partie dans le dos ne se dessine pas.
      line(p,q){let u=seen(p),v=seen(q);const n=.2;if(u[2]<n&&v[2]<n)return null;const cut=(i,o)=>{const t=(n-o[2])/(i[2]-o[2]);return [0,1,2].map(k=>o[k]+t*(i[k]-o[k]))};if(u[2]<n)u=cut(v,u);if(v[2]<n)v=cut(u,v);return [put(u),put(v)]}
    }
  }

  // --- Marche GPS · points retenus, longueur, surface et erreur probable --------------------------------------------------------
  function step(track,p,{limit=25,least=2}={}){
    if(!Number.isFinite(p.accuracy)||p.accuracy>limit)return 'imprecis'
    const last=track.at(-1);if(!last){track.push(p);return 'ajoute'}
    const d=Math.hypot(p.x-last.x,p.y-last.y),t=(p.time-last.time)/1000
    // Un saut plus rapide qu’un coureur est une erreur de réception.
    if(t>0&&d/t>7&&d>p.accuracy)return 'saut'
    if(d<Math.max(least,Math.min(p.accuracy,last.accuracy)/2))return 'immobile'
    track.push(p);return 'ajoute'
  }
  function walked(track){
    const pts=track.map(p=>[p.x,p.y]),open=pts.slice(1).reduce((n,p,i)=>n+Math.hypot(p[0]-pts[i][0],p[1]-pts[i][1]),0)
    if(pts.length<3)return {open,closed:null,area:null,error:null,gap:null}
    let s=0,v=0;pts.forEach((p,i)=>{const q=pts[(i+1)%pts.length],o=pts.at(i-1);s+=(p[0]-pts[0][0])*(q[1]-pts[0][1])-(q[0]-pts[0][0])*(p[1]-pts[0][1]);v+=(track[i].accuracy*Math.hypot(q[0]-o[0],q[1]-o[1])/2/Math.SQRT2)**2})
    const gap=Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])
    return {open,closed:open+gap,area:Math.abs(s)/2,error:Math.sqrt(v),gap}
  }

  globalThis.landGis=Object.freeze({at,inverse,calibrate,world,worldText,geotiff,heat,table,lens,step,walked})
})()
