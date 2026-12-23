// Calculs du géomètre · lecture d’instruments, station, réseau, nivellement, modèle de terrain, volumes et profils. Fonctions pures.
;(()=>{
  const fail=m=>{throw Error(m)}
  const {distance,bearing,area,pairs}=landCore
  const G=Math.PI/200,EARTH=6371000,wrap=a=>((a%400)+400)%400,small=a=>{const v=wrap(a);return v>200?v-400:v}
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
  const up=s=>String(s).trim().toUpperCase()
  // Facteur de réduction d’une distance au sol vers la projection UTM.
  const scale=(x,h=0)=>.9996*(1+((x-500000)/EARTH)**2/2)*EARTH/(EARTH+(h||0))
  function inverse(m){
    const n=m.length,s=m.map((r,i)=>r[i]>0?1/Math.sqrt(r[i]):fail('Réseau indéterminé. Ajoutez des mesures ou un point connu.')),a=m.map((r,i)=>[...r.map((v,j)=>v*s[i]*s[j]),...r.map((_,j)=>+(i===j))])
    for(let i=0;i<n;i++){
      let p=i
      for(let k=i+1;k<n;k++)if(Math.abs(a[k][i])>Math.abs(a[p][i]))p=k
      if(Math.abs(a[p][i])<1e-11)fail('Réseau indéterminé. Ajoutez des mesures ou un point connu.')
      ;[a[i],a[p]]=[a[p],a[i]]
      const d=a[i][i]
      for(let j=0;j<2*n;j++)a[i][j]/=d
      for(let k=0;k<n;k++)if(k!==i&&a[k][i]){const f=a[k][i];for(let j=0;j<2*n;j++)a[k][j]-=f*a[i][j]}
    }
    return a.map((r,i)=>r.slice(n).map((v,j)=>v*s[i]*s[j]))
  }

  // --- Station ------------------------------------------------------------------
  // Distance inclinée et angle zénithal ramenés à l’horizontale, courbure et réfraction comprises.
  function reduce({v=100,d,hi=0,hp=0}){
    if(!(d>0))fail('Distance positive attendue.')
    if(!(v>0&&v<400)||v===200)fail('Angle vertical attendu entre 0 et 400 gr.')
    const z=v>200?400-v:v,h=d*Math.sin(z*G)
    return {h,dz:d*Math.cos(z*G)+(1-.13)*h*h/2/EARTH+hi-hp}
  }
  function orient(at,refs){
    if(!refs.length)fail('Au moins une référence connue est nécessaire.')
    let s=0,c=0
    const list=refs.map(r=>{const w=distance(at,r.at);if(w<.01)fail('Référence confondue avec la station.');const o=(bearing(at,r.at)-r.hz)*G;s+=w*Math.sin(o);c+=w*Math.cos(o);return {...r,o:o/G,w}})
    const zero=wrap(Math.atan2(s,c)/G)
    return {zero,refs:list.map(r=>({name:r.name,length:r.w,gap:small(r.o-zero),shift:Math.abs(small(r.o-zero))*G*r.w}))}
  }
  const polar=(at,g,d,side=0,on=0)=>{const a=g*G,l=d+on;return [at[0]+l*Math.sin(a)+side*Math.cos(a),at[1]+l*Math.cos(a)-side*Math.sin(a)]}
  // Excentrement · vers la droite et vers l’avant depuis le prisme, vu de la station.
  const radiate=({at,z=null,zero,hi=0,k=1},shots)=>shots.map(s=>{
    const r=reduce({...s,hi}),[x,y]=polar(at,zero+s.hz,r.h*k,(s.right||0)*k,(s.front||0)*k)
    return {name:s.name,x,y,z:z===null?null:z+r.dz,code:s.code||'',h:r.h}
  })
  const stakeout=(at,z,zero,points)=>points.map(p=>({name:p.name,hz:wrap(bearing(at,[p.x,p.y])-zero),d:distance(at,[p.x,p.y]),dz:z===null||p.z==null?null:p.z-z}))

  // --- Intersections --------------------------------------------------------------
  function lines(a,b,c,d){
    const u=[b[0]-a[0],b[1]-a[1]],v=[d[0]-c[0],d[1]-c[1]],n=u[0]*v[1]-u[1]*v[0]
    if(Math.abs(n)<1e-6*Math.hypot(...u)*Math.hypot(...v)||!n)fail('Les deux directions sont parallèles.')
    const t=((c[0]-a[0])*v[1]-(c[1]-a[1])*v[0])/n
    return [a[0]+t*u[0],a[1]+t*u[1]]
  }
  const ahead=(a,g)=>[a[0]+Math.sin(g*G),a[1]+Math.cos(g*G)]
  const byBearings=(a,ga,b,gb)=>{const p=lines(a,ahead(a,ga),b,ahead(b,gb));if(Math.abs(small(bearing(a,p)-ga))>100||Math.abs(small(bearing(b,p)-gb))>100)fail('Les deux visées ne se coupent pas vers l’avant.');return p}
  function byDistances(a,ra,b,rb){
    const d=distance(a,b)
    if(!(d>0)||d>ra+rb||d<Math.abs(ra-rb))fail('Les deux distances ne se coupent pas.')
    const x=(ra*ra-rb*rb+d*d)/2/d,h=Math.sqrt(Math.max(0,ra*ra-x*x)),u=[(b[0]-a[0])/d,(b[1]-a[1])/d]
    return [1,-1].map(s=>[a[0]+x*u[0]-s*h*u[1],a[1]+x*u[1]+s*h*u[0]])
  }
  // Abscisse le long de AB et ordonnée, positive à droite.
  function project(a,b,p){
    const d=distance(a,b);if(!d)fail('Alignement de longueur nulle.')
    const u=[(b[0]-a[0])/d,(b[1]-a[1])/d],s=(p[0]-a[0])*u[0]+(p[1]-a[1])*u[1]
    return {along:s,side:-cross(a,b,p)/d,foot:[a[0]+s*u[0],a[1]+s*u[1]]}
  }
  // Relèvement sur trois points par les seules directions.
  function resect(A,B,C,ha,hb,hc){
    const cot=x=>{const s=Math.sin(x);return Math.cos(x)/(Math.abs(s)<1e-12?1e-12:s)},x1=A[0]-B[0],y1=A[1]-B[1],x3=C[0]-B[0],y3=C[1]-B[1]
    const t12=cot((ha-hb)*G),t23=cot((hb-hc)*G),t31=(1-t12*t23)/(Math.abs(t12+t23)<1e-12?1e-12:t12+t23)
    const a=[x1+t12*y1,y1-t12*x1],b=[x3-t23*y3,y3+t23*x3],c=[x3+x1+t31*(y3-y1),y3+y1-t31*(x3-x1)]
    const k=x1*x3+y1*y3+t31*(x1*y3-x3*y1),D=(a[0]-b[0])*(b[1]-c[1])-(a[1]-b[1])*(b[0]-c[0]),size=Math.max(x1*x1+y1*y1,x3*x3+y3*y3)
    if(Math.abs(D)<1e-6*size)fail('Station sur le cercle dangereux. Visez un quatrième point ou mesurez une distance.')
    return [B[0]+k*(a[1]-b[1])/D,B[1]+k*(b[0]-a[0])/D]
  }
  // Similitude de Helmert · système de départ vers système d’arrivée.
  function helmert(from,to,rigid=false){
    if(from.length!==to.length||from.length<2)fail('Au moins deux points communs sont nécessaires.')
    const mean=l=>[l.reduce((n,p)=>n+p[0],0)/l.length,l.reduce((n,p)=>n+p[1],0)/l.length],f=mean(from),t=mean(to)
    let a=0,b=0,n=0
    from.forEach((p,i)=>{const x=p[0]-f[0],y=p[1]-f[1],u=to[i][0]-t[0],v=to[i][1]-t[1];a+=x*u+y*v;b+=x*v-y*u;n+=x*x+y*y})
    if(n<1e-6)fail('Les points communs sont confondus.')
    let k=Math.hypot(a,b)/n
    if(!(k>0))fail('Correspondance impossible.')
    const c=a/n/k,s=b/n/k;if(rigid)k=1
    const apply=p=>{const x=p[0]-f[0],y=p[1]-f[1];return [t[0]+k*(c*x-s*y),t[1]+k*(s*x+c*y)]}
    const gaps=from.map((p,i)=>{const q=apply(p);return [q[0]-to[i][0],q[1]-to[i][1]]}),free=2*from.length-(rigid?3:4)
    return {k,rotation:wrap(-Math.atan2(s,c)/G),apply,gaps,sigma:free>0?Math.sqrt(gaps.reduce((m,g)=>m+g[0]**2+g[1]**2,0)/free):null}
  }

  // --- Réseau par moindres carrés --------------------------------------------------
  // known [{name,x,y}] · obs [{from,to,hz?,d?}] · sigma {hz en gr, d en m, ppm}
  function network(known,obs,sigma={hz:.001,d:.003,ppm:2}){
    const place=new Map(known.map(p=>[up(p.name),[p.x,p.y]])),fixed=new Set(place.keys()),label=new Map()
    if(place.size!==known.length)fail('Un point connu est saisi deux fois.')
    if(!known.length)fail('Au moins un point connu est nécessaire.')
    const o=obs.map(q=>{label.set(up(q.from),q.from);label.set(up(q.to),q.to);if(up(q.from)===up(q.to))fail('Une visée relie '+q.from+' à lui-même.');return {...q,a:up(q.from),b:up(q.to)}})
    if(!o.length)fail('Saisissez les mesures.')
    if(o.length>400)fail('400 visées maximum par réseau.')
    const all=[...new Set(o.flatMap(q=>[q.a,q.b]))],stations=[...new Set(o.filter(q=>q.hz!=null).map(q=>q.a))],fresh=all.filter(n=>!fixed.has(n))
    const length=(a,b)=>o.find(q=>q.d!=null&&(q.a===a&&q.b===b||q.a===b&&q.b===a))?.d
    // Coordonnées approchées, de proche en proche.
    for(let moved=true;moved&&fresh.some(n=>!place.has(n));){
      moved=false
      const zero=new Map()
      for(const s of stations)if(place.has(s)){const refs=o.filter(q=>q.a===s&&q.hz!=null&&place.has(q.b)).map(q=>({at:place.get(q.b),hz:q.hz}));if(refs.length)zero.set(s,orient(place.get(s),refs).zero)}
      const rays=new Map()
      for(const q of o)if(q.hz!=null&&zero.has(q.a)&&!place.has(q.b)){
        const g=zero.get(q.a)+q.hz,d=length(q.a,q.b)
        if(d){place.set(q.b,polar(place.get(q.a),g,d));moved=true}
        else rays.set(q.b,[...(rays.get(q.b)||[]),[place.get(q.a),g]])
      }
      if(moved)continue
      for(const [n,list] of rays)for(let i=1;i<list.length&&!place.has(n);i++)if(Math.abs(Math.sin((list[0][1]-list[i][1])*G))>.05)try{place.set(n,byBearings(...list[0],...list[i]));moved=true}catch{}
      for(const s of stations)if(!place.has(s)){
        const seen=o.filter(q=>q.a===s&&q.hz!=null&&place.has(q.b)),far=seen.filter(q=>length(s,q.b))
        try{
          if(far.length>1)place.set(s,helmert(far.map(q=>polar([0,0],q.hz,length(s,q.b))),far.map(q=>place.get(q.b))).apply([0,0]))
          else if(seen.length>2)place.set(s,resect(...seen.slice(0,3).map(q=>place.get(q.b)),...seen.slice(0,3).map(q=>q.hz)))
          if(place.has(s))moved=true
        }catch{}
      }
    }
    const lost=fresh.filter(n=>!place.has(n))
    if(lost.length)fail('Position impossible à calculer pour '+lost.slice(0,5).map(n=>label.get(n)).join(', ')+'. Reliez ces points à deux points connus, ou à une station orientée.')
    const col=new Map(fresh.map((n,i)=>[n,2*i])),turn=new Map(stations.map((s,i)=>[s,2*fresh.length+i])),size=2*fresh.length+stations.length
    if(size>160)fail('80 points nouveaux maximum par réseau.')
    const zero=new Map(stations.map(s=>[s,orient(place.get(s),o.filter(q=>q.a===s&&q.hz!=null).map(q=>({at:place.get(q.b),hz:q.hz}))).zero*G]))
    const equations=()=>o.flatMap(q=>{
      const a=place.get(q.a),b=place.get(q.b),dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy),out=[]
      if(d<.001)fail('Points confondus · '+q.from+' et '+q.to)
      const row=(u,v)=>[...(col.has(q.b)?[[col.get(q.b),u],[col.get(q.b)+1,v]]:[]),...(col.has(q.a)?[[col.get(q.a),-u],[col.get(q.a)+1,-v]]:[])]
      if(q.hz!=null)out.push({q,kind:'hz',row:[...row(dy/d/d,-dx/d/d),[turn.get(q.a),-1]],gap:small(q.hz-(bearing(a,b)-zero.get(q.a)/G))*G,s:sigma.hz*G})
      if(q.d!=null)out.push({q,kind:'d',row:row(dx/d,dy/d),gap:q.d-d,s:Math.hypot(sigma.d,sigma.ppm*q.d/1e6)})
      return out
    })
    let list,Q,step=Infinity
    for(let turns=0;turns<30&&step>1e-6;turns++){
      list=equations()
      if(list.length<size)fail('Mesures insuffisantes · '+list.length+' pour '+size+' inconnues.')
      const N=Array.from({length:size},()=>Array(size).fill(0)),t=Array(size).fill(0)
      for(const e of list){const p=1/e.s**2;for(const [i,v] of e.row){t[i]+=p*v*e.gap;for(const [j,w] of e.row)N[i][j]+=p*v*w}}
      Q=size?inverse(N):[]
      const dx=Q.map(r=>r.reduce((n,v,j)=>n+v*t[j],0))
      for(const [n,i] of col){const p=place.get(n);place.set(n,[p[0]+dx[i],p[1]+dx[i+1]])}
      for(const [s,i] of turn)zero.set(s,zero.get(s)+dx[i])
      step=Math.max(0,...dx.map(Math.abs))
    }
    if(!(step<=1e-6))fail('Le calcul ne converge pas. Vérifiez les noms des points et les mesures.')
    list=equations()
    const free=list.length-size,chi=list.reduce((n,e)=>n+(e.gap/e.s)**2,0),s0=free?Math.sqrt(chi/free):null
    return {free,s0,
      points:fresh.map(n=>{const i=col.get(n),[x,y]=place.get(n),k=Math.max(1,s0||1)**2,a=Q[i][i]*k,b=Q[i+1][i+1]*k,c=Q[i][i+1]*k,r=Math.hypot(a-b,2*c);return {name:label.get(n),x,y,sx:Math.sqrt(a),sy:Math.sqrt(b),major:Math.sqrt((a+b+r)/2),minor:Math.sqrt(Math.max(0,(a+b-r)/2)),axis:wrap(Math.atan2(2*c,b-a)/2/G)%200}}),
      stations:stations.map(s=>({name:label.get(s),zero:wrap(zero.get(s)/G)})),
      residuals:list.map(e=>{const share=1-e.row.reduce((n,[i,v])=>n+e.row.reduce((m,[j,w])=>m+v*w*Q[i][j],0),0)/e.s**2;return {from:e.q.from,to:e.q.to,kind:e.kind,gap:e.kind==='hz'?-e.gap/G:-e.gap,control:Math.max(0,share),score:share>.01?Math.abs(e.gap)/e.s/Math.sqrt(share):null}})}
  }

  // --- Nivellement direct -------------------------------------------------------------
  // rows [{name,back,mid,fore,length}] · lectures en mètres
  function levelling(rows,start,end=null){
    if(rows.length<2||rows[0].back==null)fail('Commencez par la lecture arrière sur le repère connu.')
    let z=start,hi=start+rows[0].back,turns=0,run=0,open=true
    const out=[{name:rows[0].name,raw:start,turn:0,run:0}]
    for(const r of rows.slice(1)){
      if(!open)fail('Lecture arrière manquante avant '+r.name+'.')
      if(r.mid!=null){if(r.fore!=null||r.back!=null)fail(r.name+' · une lecture intermédiaire reste seule sur sa ligne.');out.push({name:r.name,raw:hi-r.mid,turn:turns,run,mid:true});continue}
      if(r.fore==null)fail('Lecture avant manquante sur '+r.name+'.')
      turns++;run+=r.length||0;z=hi-r.fore
      out.push({name:r.name,raw:z,turn:turns,run})
      if(r.back!=null)hi=z+r.back;else open=false
    }
    if(!turns)fail('Au moins une lecture avant est nécessaire.')
    const loop=up(rows.at(-1).name)===up(rows[0].name)
    if(end===null&&loop)end=start
    const gap=end===null?null:z-end,full=rows.slice(1).every(r=>r.fore==null||r.length>0)
    return {gap,turns,length:run,weighted:full,points:out.map(p=>({...p,z:gap===null?p.raw:p.raw-gap*(full?p.run/run:p.turn/turns)}))}
  }

  // --- Raccordement circulaire -----------------------------------------------------------
  function curve(a,s,b,radius,step=10){
    if(!(radius>0)||!(step>0))fail('Rayon et pas positifs attendus.')
    const g1=bearing(a,s),g2=bearing(s,b),turn=small(g2-g1),w=Math.abs(turn)*G
    if(w<1e-4||w>Math.PI-1e-3)fail('Les alignements ne forment pas un angle utilisable.')
    const T=radius*Math.tan(w/2),L=radius*w,side=Math.sign(turn)
    if(T>distance(a,s)+1e-6||T>distance(s,b)+1e-6)fail('Rayon trop grand · tangente de '+T.toFixed(2)+' m.')
    if(L/step>2000)fail('Pas trop court pour cette courbe.')
    const from=polar(s,g1,-T),center=polar(from,g1+side*100,radius),at=l=>polar(center,g1-side*100+side*l/radius/G,radius)
    const marks=[];for(let l=0;l<L-1e-6;l+=step)marks.push(l);marks.push(L)
    return {T,L,center,turn,bisector:radius*(1/Math.cos(w/2)-1),sagitta:radius*(1-Math.cos(w/2)),chord:2*radius*Math.sin(w/2),points:marks.map((l,i)=>{const [x,y]=at(l);return {name:!i?'T1':l===L?'T2':'C'+i,at:l,x,y}})}
  }

  // --- Modèle de terrain -------------------------------------------------------------------
  const key=(a,b)=>a<b?a+'-'+b:b+'-'+a
  function triangulate(points,breaks=[],rim=null,longest=0){
    const seen=new Map(),pts=[]
    for(const p of points){if(!Number.isFinite(p.z))continue;const k=p.x.toFixed(3)+' '+p.y.toFixed(3);if(!seen.has(k)){seen.set(k,pts.length);pts.push(p)}}
    if(pts.length<3)fail('Au moins trois points avec une altitude sont nécessaires.')
    if(pts.length>6000)fail('6 000 points maximum. Réduisez le nuage.')
    const ox=pts.reduce((n,p)=>n+p.x,0)/pts.length,oy=pts.reduce((n,p)=>n+p.y,0)/pts.length,P=pts.map(p=>[p.x-ox,p.y-oy]),n=P.length
    const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))||1
    P.push([-1e4*span,-1e4*span],[1e4*span,-1e4*span],[0,1e4*span])
    const circle=(i,j,k)=>{
      const [ax,ay]=P[i],bx=P[j][0]-ax,by=P[j][1]-ay,cx=P[k][0]-ax,cy=P[k][1]-ay,d=2*(bx*cy-by*cx)
      if(Math.abs(d)<1e-12*span)return null
      const b=bx*bx+by*by,c=cx*cx+cy*cy,x=(cy*b-by*c)/d,y=(bx*c-cx*b)/d
      return {t:[i,j,k],x:ax+x,y:ay+y,r:x*x+y*y}
    }
    // Balayage de Bowyer et Watson, points classés par abscisse.
    let live=[circle(n,n+1,n+2)]
    const done=[]
    for(const i of [...Array(n).keys()].sort((a,b)=>P[a][0]-P[b][0]||P[a][1]-P[b][1])){
      const [x,y]=P[i],edges=new Map(),keep=[]
      for(const c of live){
        const dx=x-c.x
        if(dx>0&&dx*dx>c.r){done.push(c);continue}
        if(dx*dx+(y-c.y)**2>=c.r*(1-1e-12)){keep.push(c);continue}
        for(const [a,b] of pairs(c.t)){const k=key(a,b);if(edges.has(k))edges.delete(k);else edges.set(k,[a,b])}
      }
      live=keep
      for(const [a,b] of edges.values()){const c=circle(a,b,i);if(c)live.push(c)}
    }
    let T=[...done,...live].map(c=>c.t).filter(t=>t.every(i=>i<n)).map(t=>cross(P[t[0]],P[t[1]],P[t[2]])<0?[t[0],t[2],t[1]]:t)
    if(!T.length)fail('Les points sont alignés.')
    // Lignes de rupture imposées par échange de diagonales.
    const strict=(a,b,c,d)=>cross(P[a],P[b],P[c])*cross(P[a],P[b],P[d])<0&&cross(P[c],P[d],P[a])*cross(P[c],P[d],P[b])<0,held=new Set()
    let missed=0
    for(const line of breaks)for(let i=1;i<line.length;i++){
      const a=seen.get(line[i-1].x.toFixed(3)+' '+line[i-1].y.toFixed(3)),b=seen.get(line[i].x.toFixed(3)+' '+line[i].y.toFixed(3))
      if(a==null||b==null||a===b)continue
      let ok=false
      for(let guard=0;guard<400;guard++){
        const edges=new Map()
        T.forEach((t,k)=>pairs(t).forEach(([u,v])=>{const e=key(u,v);edges.set(e,[...(edges.get(e)||[]),k])}))
        if(edges.has(key(a,b))){ok=true;break}
        const crossing=[...edges].filter(([e,k])=>k.length===2&&!held.has(e)&&strict(a,b,...e.split('-').map(Number)))
        if(!crossing.length)break
        const swap=crossing.map(([e,k])=>{const [u,v]=e.split('-').map(Number),p=T[k[0]].find(q=>q!==u&&q!==v),q=T[k[1]].find(w=>w!==u&&w!==v);return {k,u,v,p,q}}).filter(s=>strict(s.p,s.q,s.u,s.v))
        if(!swap.length)break
        const s=swap[guard%swap.length],turn=t=>cross(P[t[0]],P[t[1]],P[t[2]])<0?[t[0],t[2],t[1]]:t
        T[s.k[0]]=turn([s.p,s.q,s.u]);T[s.k[1]]=turn([s.p,s.q,s.v])
      }
      if(ok)held.add(key(a,b));else missed++
    }
    if(longest>0)T=T.filter(t=>pairs(t).every(([a,b])=>distance(P[a],P[b])<=longest))
    if(rim?.length>2)T=T.filter(t=>inRing([t.reduce((m,i)=>m+pts[i].x,0)/3,t.reduce((m,i)=>m+pts[i].y,0)/3],rim))
    if(!T.length)fail('Aucun triangle ne respecte ces limites.')
    return {pts,tri:T,missed}
  }
  const inRing=(p,ring)=>{let hit=false;for(const [a,b] of pairs(ring))if(a[1]>p[1]!==b[1]>p[1]&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;return hit}
  const corners=m=>m.tri.map(t=>t.map(i=>[m.pts[i].x,m.pts[i].y,m.pts[i].z]))
  function surface(m){
    let flat=0,real=0,steep=0
    for(const [a,b,c] of corners(m)){
      const u=b.map((v,i)=>v-a[i]),v=c.map((w,i)=>w-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],f=Math.abs(n[2])/2
      flat+=f;real+=Math.hypot(...n)/2;if(f)steep=Math.max(steep,Math.hypot(n[0],n[1])/Math.abs(n[2]))
    }
    const z=m.tri.flat().map(i=>m.pts[i].z),low=z.reduce((a,b)=>Math.min(a,b)),high=z.reduce((a,b)=>Math.max(a,b))
    return {flat,real,low,high,steep:steep*100,mean:flat?Math.sqrt(Math.max(0,(real/flat)**2-1))*100:0}
  }
  function heightAt(m,x,y){
    for(const t of m.tri){
      const [a,b,c]=t.map(i=>m.pts[i]),d=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y),u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/d,v=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/d
      if(u>=-1e-9&&v>=-1e-9&&u+v<=1+1e-9)return u*a.z+v*b.z+(1-u-v)*c.z
    }
    return null
  }
  // Pente de chaque triangle, en pour cent.
  function slopes(m){return corners(m).map(([a,b,c])=>{const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],f=Math.abs(n[2])/2;return {flat:f,slope:f?Math.hypot(n[0],n[1])/Math.abs(n[2])*100:0}})}
  // Écoulement de surface sur une grille tirée du modèle. Les creux sont remplis depuis les bords, puis chaque
  // maille verse vers sa voisine la plus basse. Ni infiltration mesurée, ni réseau enterré, ni apport extérieur au levé.
  function drain(m,{rain,runoff,size=0}){
    if(!(rain>0)||rain>1000)fail('Pluie attendue entre 1 et 1 000 mm.')
    if(!(runoff>0)||runoff>1)fail('Coefficient de ruissellement attendu entre 0 et 1.')
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
    for(const p of m.pts){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y)}
    const cell=size||Math.max(x1-x0,y1-y0)/70,w=Math.ceil((x1-x0)/cell),h=Math.ceil((y1-y0)/cell)
    if(!(cell>0)||w*h>40000)fail('Maille trop fine pour ce terrain.')
    const z=new Float64Array(w*h).fill(NaN),at=(i,j)=>[x0+(i+.5)*cell,y0+(j+.5)*cell]
    // Chaque triangle remplit ses propres mailles : le temps ne dépend pas du produit mailles × triangles.
    for(const t of m.tri){
      const [a,b,c]=t.map(i=>m.pts[i]),d=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(!d)continue
      const lo=(u,o)=>Math.max(0,Math.floor((u-o)/cell-.5)),i1=Math.min(w-1,Math.ceil((Math.max(a.x,b.x,c.x)-x0)/cell)),j1=Math.min(h-1,Math.ceil((Math.max(a.y,b.y,c.y)-y0)/cell))
      for(let i=lo(Math.min(a.x,b.x,c.x),x0);i<=i1;i++)for(let j=lo(Math.min(a.y,b.y,c.y),y0);j<=j1;j++){
        const [x,y]=at(i,j),u=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/d,v=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/d
        if(u>=-1e-9&&v>=-1e-9&&u+v<=1+1e-9)z[j*w+i]=u*a.z+v*b.z+(1-u-v)*c.z
      }
    }
    const near=k=>{const i=k%w,j=(k-i)/w,out=[];for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)if((a||b)&&i+a>=0&&j+b>=0&&i+a<w&&j+b<h&&!Number.isNaN(z[(j+b)*w+i+a]))out.push([(j+b)*w+i+a,a&&b?Math.SQRT2:1]);return out}
    const level=new Float64Array(w*h),down=new Int32Array(w*h).fill(-1),seen=new Uint8Array(w*h),order=[],heap=[]
    const less=(a,b)=>level[a]<level[b]||level[a]===level[b]&&rank[a]<rank[b],rank=new Float64Array(w*h);let turn=0
    const put=k=>{rank[k]=turn++;let i=heap.push(k)-1;while(i){const p=i-1>>1;if(!less(heap[i],heap[p]))break;[heap[i],heap[p]]=[heap[p],heap[i]];i=p}}
    const take=()=>{const top=heap[0],end=heap.pop();if(heap.length){heap[0]=end;for(let i=0;;){let c=2*i+1;if(c>=heap.length)break;if(c+1<heap.length&&less(heap[c+1],heap[c]))c++;if(!less(heap[c],heap[i]))break;[heap[i],heap[c]]=[heap[c],heap[i]];i=c}}return top}
    let cells=0
    for(let k=0;k<w*h;k++)if(!Number.isNaN(z[k])){cells++;if(near(k).length<8){seen[k]=1;level[k]=z[k];put(k)}}
    if(!cells)fail('Aucune maille dans le terrain levé.')
    while(heap.length){const k=take();order.push(k);for(const [n] of near(k))if(!seen[n]){seen[n]=1;level[n]=Math.max(z[n],level[k]);down[n]=k;put(n)}}
    for(const k of order){let best=0;for(const [n,d] of near(k)){const s=(level[k]-level[n])/d;if(s>best+1e-12){best=s;down[k]=n}}}
    const up=new Float64Array(w*h).fill(1);for(let i=order.length-1;i>=0;i--){const k=order[i];if(down[k]>=0)up[down[k]]+=up[k]}
    // Un creux ne garde que l’eau reçue : son remplissage est plafonné par la pluie tombée en amont.
    const area=cell*cell,pool=new Int32Array(w*h).fill(-1),pools=[]
    for(const k of order)if(pool[k]<0&&level[k]-z[k]>.01){
      const list=[],stack=[k],id=pools.length;pool[k]=id
      while(stack.length){const q=stack.pop();list.push(q);for(const [n] of near(q))if(pool[n]<0&&level[n]-z[n]>.01&&Math.abs(level[n]-level[q])<1e-9){pool[n]=id;stack.push(n)}}
      const volume=list.reduce((n,q)=>n+(level[q]-z[q])*area,0),catchment=list.reduce((n,q)=>n+(down[q]<0||pool[down[q]]!==id?up[q]:0),0)*area,inflow=catchment*rain/1000*runoff,low=list.reduce((a,b)=>z[b]<z[a]?b:a)
      const water=Math.min(volume,inflow);let a=z[low],b=level[k]
      // Niveau d’eau pour le volume réellement reçu.
      for(let i=0;i<50;i++){const mid=(a+b)/2;list.reduce((n,q)=>n+Math.max(0,mid-z[q])*area,0)<water?a=mid:b=mid}
      pools.push({at:at(low%w,(low-low%w)/w),volume,catchment,inflow,water,surface:list.filter(q=>b-z[q]>.01).length*area,depth:b-z[low],level:b,full:inflow>=volume,cells:list})
    }
    const wet=new Float64Array(w*h);for(const p of pools)for(const q of p.cells)wet[q]=Math.max(0,p.level-z[q])
    const flows=[],mark=new Uint8Array(w*h),least=Math.max(6,cells*.02)
    for(const k of order.slice().sort((a,b)=>up[a]-up[b]))if(up[k]>=least&&!mark[k]){const line=[];let q=k;while(q>=0){line.push(at(q%w,(q-q%w)/w));if(mark[q])break;mark[q]=1;q=down[q]}if(line.length>1)flows.push({line,share:up[k]/cells})}
    const exits=order.filter(k=>down[k]<0).sort((a,b)=>up[b]-up[a]).slice(0,5).map(k=>({at:at(k%w,(k-k%w)/w),area:up[k]*area}))
    return {cell,w,h,x0,y0,z,wet,down,up,flows,exits,pools:pools.map(({cells:_,...p})=>p).filter(p=>p.water>0).sort((a,b)=>b.water-a.water),area:cells*area,ponded:wet.reduce((n,d)=>n+(d>.1?1:0),0)*area,volume:cells*area*rain/1000*runoff}
  }
  // Courbes de niveau, chaînées par les arêtes partagées.
  function contours(m,step,major=5){
    const {low,high}=surface(m)
    if(!(step>0))fail('Équidistance positive attendue.')
    if((high-low)/step>400)fail('Équidistance trop faible pour ce relief.')
    const out=[]
    for(let i=Math.ceil(low/step-1e-9);i*step<=high;i++){
      const level=i*step,z=level+1e-7,links=new Map(),spot=new Map()
      for(const t of m.tri){
        const hits=[]
        for(const [a,b] of pairs(t)){const p=m.pts[a],q=m.pts[b];if(p.z<z!==q.z<z){const k=key(a,b),f=(z-p.z)/(q.z-p.z);spot.set(k,[p.x+f*(q.x-p.x),p.y+f*(q.y-p.y)]);hits.push(k)}}
        if(hits.length===2){const [a,b]=hits;links.set(a,[...(links.get(a)||[]),b]);links.set(b,[...(links.get(b)||[]),a])}
      }
      const used=new Set(),walk=from=>{const path=[from];used.add(from);for(let at=from;;){const next=links.get(at).find(k=>!used.has(k));if(!next){if(path.length>2&&links.get(at).includes(from))path.push(from);break}used.add(next);path.push(next);at=next}return path}
      for(const from of [...[...links].filter(l=>l[1].length===1).map(l=>l[0]),...links.keys()])if(!used.has(from)){const line=walk(from).map(k=>spot.get(k));if(line.length>1)out.push({z:Math.round(level*1e6)/1e6,major:((i%major)+major)%major===0,line})}
    }
    return out
  }

  // --- Volumes ------------------------------------------------------------------------------
  // Partie positive et négative d’un écart linéaire sur un polygone convexe [x,y,écart].
  function split(poly){
    const part=sign=>{
      const q=[]
      for(const [a,b] of pairs(poly)){const u=a[2]*sign,v=b[2]*sign;if(u>=0)q.push(a);if(u>0&&v<0||u<0&&v>0){const t=u/(u-v);q.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),0])}}
      let s=0
      for(let i=2;i<q.length;i++)s+=Math.abs(cross(q[0],q[i-1],q[i]))/2*(q[0][2]+q[i-1][2]+q[i][2])/3
      return Math.abs(s)
    }
    return [part(1),part(-1)]
  }
  function toPlane(m,level){
    let cut=0,fill=0
    for(const t of corners(m)){const [a,b]=split(t.map(p=>[p[0],p[1],p[2]-level]));cut+=a;fill+=b}
    return {cut,fill}
  }
  function balance(m,swell=1){
    let {low,high}=surface(m)
    for(let i=0;i<60;i++){const z=(low+high)/2,v=toPlane(m,z);if(v.cut*swell>v.fill)low=z;else high=z}
    return (low+high)/2
  }
  // Entre deux levés · découpe exacte des triangles communs.
  function between(before,after){
    const A=corners(before),B=corners(after).map(t=>({t,box:[Math.min(t[0][0],t[1][0],t[2][0]),Math.min(t[0][1],t[1][1],t[2][1]),Math.max(t[0][0],t[1][0],t[2][0]),Math.max(t[0][1],t[1][1],t[2][1])]}))
    if(A.length*B.length>4e7)fail('Modèles trop denses pour cette comparaison. Réduisez les nuages.')
    const plane=([a,b,c])=>{const d=cross(a,b,c),gx=((b[2]-a[2])*(c[1]-a[1])-(c[2]-a[2])*(b[1]-a[1]))/d,gy=((c[2]-a[2])*(b[0]-a[0])-(b[2]-a[2])*(c[0]-a[0]))/d;return p=>a[2]+gx*(p[0]-a[0])+gy*(p[1]-a[1])}
    let cut=0,fill=0,common=0
    for(const t of A){
      const x0=Math.min(t[0][0],t[1][0],t[2][0]),y0=Math.min(t[0][1],t[1][1],t[2][1]),x1=Math.max(t[0][0],t[1][0],t[2][0]),y1=Math.max(t[0][1],t[1][1],t[2][1]),za=plane(t)
      for(const {t:u,box} of B){
        if(box[0]>=x1||box[2]<=x0||box[1]>=y1||box[3]<=y0)continue
        let poly=t.map(p=>[p[0],p[1]])
        for(const [a,b] of pairs(u)){
          const next=[]
          for(const [p,q] of pairs(poly)){const m=cross(a,b,p),n=cross(a,b,q);if(m>=0)next.push(p);if(m>0&&n<0||m<0&&n>0){const k=m/(m-n);next.push([p[0]+k*(q[0]-p[0]),p[1]+k*(q[1]-p[1])])}}
          poly=next;if(poly.length<3)break
        }
        if(poly.length<3)continue
        const zb=plane(u),[f,c]=split(poly.map(p=>[p[0],p[1],zb(p)-za(p)]))
        fill+=f;cut+=c;common+=area(poly)
      }
    }
    if(common<.01)fail('Les deux levés ne se recouvrent pas.')
    return {cut,fill,common}
  }

  // --- Profils --------------------------------------------------------------------------------
  function section(m,line){
    const out=[]
    let run=0
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],d=distance(a,b),cuts=new Set([0,1]);if(!d)continue
      for(const t of m.tri)for(const [u,v] of pairs(t)){
        const p=[m.pts[u].x,m.pts[u].y],q=[m.pts[v].x,m.pts[v].y],s=cross(a,b,p),w=cross(a,b,q)
        if(s*w>0||s===w)continue
        const k=s/(s-w),x=p[0]+k*(q[0]-p[0]),y=p[1]+k*(q[1]-p[1]),f=((x-a[0])*(b[0]-a[0])+(y-a[1])*(b[1]-a[1]))/d/d
        if(f>1e-9&&f<1-1e-9)cuts.add(Math.round(f*1e9)/1e9)
      }
      for(const f of [...cuts].sort((x,y)=>x-y)){
        const x=a[0]+f*(b[0]-a[0]),y=a[1]+f*(b[1]-a[1]),z=heightAt(m,x,y),at=run+f*d
        if(z!==null&&!(out.length&&at-out.at(-1).at<1e-6))out.push({at,x,y,z})
      }
      run+=d
    }
    if(out.length<2)fail('L’axe ne traverse pas le terrain levé.')
    return {length:run,points:out}
  }
  const read=(list,at)=>{for(let i=1;i<list.length;i++)if(at<=list[i].at+1e-9&&at>=list[i-1].at-1e-9){const a=list[i-1],b=list[i];return b.at-a.at<1e-12?a.z:a.z+(b.z-a.z)*(at-a.at)/(b.at-a.at)}return null}
  // Profil en travers type · plateforme et talus. Pentes en base pour 1 de hauteur.
  function typical(ground,level,half,slopes){
    const gap=o=>{const z=read(ground,o);return z===null?null:z-level}
    let cut=0,fill=0,open=false
    const toe=[-half,half]
    const add=(a,b,l)=>{if(a*b>=0){const s=(a+b)/2*l;if(s>0)cut+=s;else fill-=s}else{const k=a/(a-b);add(a,0,l*k);add(0,b,l*(1-k))}}
    const inner=[-half,...ground.map(p=>p.at).filter(o=>o>-half&&o<half),half]
    if(gap(-half)===null||gap(half)===null)return null
    for(let i=1;i<inner.length;i++)add(gap(inner[i-1]),gap(inner[i]),inner[i]-inner[i-1])
    for(const side of [-1,1]){
      const d0=gap(side*half);if(Math.abs(d0)<1e-9)continue
      const run=d0>0?slopes.cut:slopes.fill,sign=Math.sign(d0)
      if(!(run>0))continue
      const target=o=>gap(o)===null?null:gap(o)-sign*(Math.abs(o)-half)/run
      const marks=ground.map(p=>p.at).filter(o=>side*o>half).sort((a,b)=>side*(a-b))
      let from=side*half,d=d0,met=false
      for(const o of marks){const n=target(o);if(n===null)break;if(n*sign<=0){const k=d/(d-n),end=from+k*(o-from);add(d,0,Math.abs(end-from));toe[side<0?0:1]=end;met=true;break}add(d,n,Math.abs(o-from));from=o;d=n}
      if(!met){open=true;toe[side<0?0:1]=from}
    }
    return {cut,fill,toe,open}
  }
  // Axe, projet en long [{at,z}] et profils réguliers.
  function road(m,axis,project,{step=20,half=3.5,reach=20,cut=1,fill=1.5}={}){
    const long=section(m,axis),rows=[]
    if(!(step>0)||long.length/step>500)fail('Pas entre profils à revoir.')
    if(!(half>0&&reach>half))fail('La largeur levée doit dépasser la plateforme.')
    const marks=[];for(let a=0;a<long.length-1e-6;a+=step)marks.push(a);marks.push(long.length)
    for(const at of marks){
      let run=0,i=1
      while(i<axis.length-1&&run+distance(axis[i-1],axis[i])<at-1e-9){run+=distance(axis[i-1],axis[i]);i++}
      const g=bearing(axis[i-1],axis[i]),c=polar(axis[i-1],g,at-run),z=heightAt(m,...c),level=read(project,at)
      let across=null
      try{across=section(m,[polar(c,g,0,-reach),polar(c,g,0,reach)]).points.map(p=>({at:distance(polar(c,g,0,-reach),[p.x,p.y])-reach,z:p.z}))}catch{}
      rows.push({at,x:c[0],y:c[1],z,level,across,...(across&&level!==null?typical(across,level,half,{cut,fill}):null)||{missing:true}})
    }
    const good=rows.filter(r=>!r.missing)
    const volumes={cut:0,fill:0}
    for(let i=1;i<rows.length;i++)if(!rows[i].missing&&!rows[i-1].missing){const l=rows[i].at-rows[i-1].at;volumes.cut+=(rows[i].cut+rows[i-1].cut)/2*l;volumes.fill+=(rows[i].fill+rows[i-1].fill)/2*l}
    return {long,rows,volumes,missing:rows.length-good.length,open:good.some(r=>r.open)}
  }
  
  // --- Nuages de points -----------------------------------------------------------------------
  // Un point bas par maille, puis retrait des points isolés au-dessus de la pente admise.
  function ground(points,cell=2,slope=1){
    if(!(cell>0))fail('Maille positive attendue.')
    const grid=new Map()
    for(const p of points){if(!Number.isFinite(p.z))continue;const k=Math.floor(p.x/cell)+' '+Math.floor(p.y/cell),q=grid.get(k);if(!q||p.z<q.z)grid.set(k,p)}
    return [...grid].filter(([k,p])=>{
      const [i,j]=k.split(' ').map(Number),near=[]
      for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)if(a||b){const q=grid.get((i+a)+' '+(j+b));if(q)near.push(p.z-q.z-slope*distance([p.x,p.y],[q.x,q.y]))}
      return near.length<3||near.filter(d=>d>0).length<near.length/2
    }).map(x=>x[1])
  }
  function las(buffer,keep=20000){
    const v=new DataView(buffer),text=(o,n)=>String.fromCharCode(...new Uint8Array(buffer,o,n))
    if(buffer.byteLength<227||text(0,4)!=='LASF')fail('Fichier LAS illisible.')
    const minor=v.getUint8(25),from=v.getUint32(96,true),raw=v.getUint8(104),size=v.getUint16(105,true)
    if(raw&192)fail('Fichier LAZ compressé. Convertissez-le d’abord en LAS.')
    const total=minor>=4&&buffer.byteLength>=255&&!v.getUint32(107,true)?Number(v.getBigUint64(247,true)):v.getUint32(107,true)
    const f=o=>v.getFloat64(o,true),k=[f(131),f(139),f(147)],o=[f(155),f(163),f(171)],kind=raw>=6?16:15
    if(size<20||!total)fail('Fichier LAS sans point lisible.')
    const n=Math.min(total,Math.floor((buffer.byteLength-from)/size)),points=[],classed=[]
    for(let i=0;i<n;i++)if((v.getUint8(from+i*size+kind)&(raw>=6?255:31))===2)classed.push(i)
    const source=classed.length>100?classed:null,count=source?source.length:n,step=Math.max(1,count/keep)
    for(let i=0;i<count;i+=step){const at=from+(source?source[Math.floor(i)]:Math.floor(i))*size;points.push({name:'N'+(points.length+1),x:v.getInt32(at,true)*k[0]+o[0],y:v.getInt32(at+4,true)*k[1]+o[1],z:v.getInt32(at+8,true)*k[2]+o[2],code:source?'SOL':''})}
    return {points,total,ground:classed.length}
  }

  // --- Fichiers d’instruments -------------------------------------------------------------------
  const packed=t=>{const s=t<0?-1:1,a=Math.abs(t),d=Math.floor(a+1e-9),m=Math.floor((a-d)*100+1e-7),x=((a-d)*100-m)*100;return s*(d+m/60+x/3600)}
  function gsi(text){
    const points=[],shots=[],stations=[]
    let hi=0,hp=0
    // Certains appareils écrivent tous les blocs à la suite, sans retour à la ligne.
    for(const raw of text.split(/\r?\n/).flatMap(l=>{const wide=l.trim()[0]==='*';return l.split(/\s+(?=\*?11\d{4}[+-])/).map(b=>wide&&b.trim()[0]!=='*'?'*'+b.trim():b)})){
      const line=raw.trim(),wide=line[0]==='*',v={}
      if(!line)continue
      const words=line.replace(/^\*/,'').match(wide?/\d{2}.{4}[+-][^\s]{1,16}/g:/\d{2}.{4}[+-][^\s]{1,8}/g)||[]
      for(const w of words){
        const id=w.slice(0,2),unit=w[5],sign=w[6]==='-'?-1:1,data=w.slice(7)
        if(id==='11'||id==='41'||id[0]==='7'){v[id]=data.replace(/^0+(?=.)/,'');continue}
        const n=Number(data);if(!Number.isFinite(n))continue
        v[id]=sign*({0:n/1e3,1:n*.3048/1e3,2:n/1e5,3:n/1e5/.9,4:(Math.floor(n/1e5)+Math.floor(n/1e3)%100/60+n%1e3/10/3600)/.9,5:n/1e4/16,6:n/1e4,7:n*.3048/1e4,8:n/1e5}[unit]??NaN)
      }
      if(v[88]!=null)hi=v[88]
      if(v[87]!=null)hp=v[87]
      const code=v[71]||''
      if(v[84]!=null&&v[85]!=null)stations.push({name:v[11]||'ST'+(stations.length+1),x:v[84],y:v[85],z:v[86]??null,hi})
      if(v[81]!=null&&v[82]!=null)points.push({name:v[11],x:v[81],y:v[82],z:v[83]??null,code})
      if(v[21]!=null&&(v[31]!=null||v[32]!=null))shots.push({from:stations.at(-1)?.name||'',name:v[11],hz:v[21],v:v[31]!=null?v[22]??100:100,d:v[31]??v[32],hp,code})
    }
    return {points,shots,stations}
  }
  function sdr(text){
    const points=[],shots=[],stations=[],lines=text.split(/\r?\n/).filter(l=>/^\d{2}[A-Z0-9]{2}/.test(l)),wide=/SDR33/.test(lines[0]||''),I=wide?16:4,N=wide?16:10
    let hp=0
    for(const l of lines){
      const id=i=>l.slice(4+i*I,4+(i+1)*I).trim(),num=(ids,i)=>{const t=l.slice(4+ids*I+i*N,4+ids*I+(i+1)*N).trim();return t===''||!Number.isFinite(+t)?null:+t},rest=(ids,n)=>l.slice(4+ids*I+n*N).trim()
      const kind=l.slice(0,2)
      if(kind==='02')stations.push({name:id(0),y:num(1,0),x:num(1,1),z:num(1,2),hi:num(1,3)||0})
      else if(kind==='03')hp=Number(l.slice(4,4+N))||0
      else if(kind==='08')points.push({name:id(0),y:num(1,0),x:num(1,1),z:num(1,2),code:rest(1,3)})
      else if(kind==='09'){const d=num(2,0),v=num(2,1),h=num(2,2);if(d&&v!==null&&h!==null)shots.push({from:id(0),name:id(1),hz:h/.9,v:v/.9,d,hp,code:rest(2,3)})}
    }
    return {points:points.filter(p=>p.x!==null&&p.y!==null),shots,stations:stations.filter(p=>p.x!==null&&p.y!==null)}
  }
  // Nikon RAW V2.00 · unités et origines annoncées dans l’en-tête CO.
  function nikon(text){
    const points=[],shots=[],stations=[],said=(k,d)=>new RegExp('^CO,'+k+':\\s*(.+?)\\s*$','mi').exec(text)?.[1]||d,feet=/feet|ft/i.test(said('Dist Units','')),gons=/gon|grad/i.test(said('Angle Units','')),level=/horiz/i.test(said('Zero VA','')),south=/south/i.test(said('Zero azimuth','')),order=said('Coord Order','NEZ')
    const n=t=>t===undefined||t.trim()===''||!Number.isFinite(+t)?null:+t,m=t=>{const v=n(t);return v===null?null:feet?v*.3048:v},angle=t=>{const v=n(t);return v===null?null:gons?v:packed(v)/.9}
    for(const l of text.split(/\r?\n/)){
      const c=l.split(','),kind=c[0].trim(),at=i=>{const a=m(c[i]),b=m(c[i+1]);return /^EN/i.test(order)?{x:a,y:b}:{x:b,y:a}}
      if(kind==='ST')stations.push({name:c[1],x:null,y:null,z:null,hi:m(c[5])||0})
      else if(['MP','CC','UP','RE'].includes(kind)){const p={name:c[1],...at(3),z:m(c[5]),code:(c[6]||'').trim()};if(p.x!==null&&p.y!==null)points.push(p)}
      else if(kind==='SS'){const d=m(c[3]),h=angle(c[4]),v=angle(c[5]);if(d&&h!==null&&v!==null)shots.push({from:stations.at(-1)?.name||'',name:c[1],hz:(h+(south?200:0))%400,v:level?100-v:v,d,hp:m(c[2])||0,code:(c[7]||'').trim()})}
    }
    for(const s of stations){const p=points.find(q=>q.name===s.name);if(p)Object.assign(s,{x:p.x,y:p.y,z:p.z})}
    return {points,shots,stations:stations.filter(s=>s.x!==null)}
  }
  // Topcon GTS · suite de mesures « ?+distance m zénith + horizontal unité + distance réduite ».
  function topcon(text){
    const shots=[],stations=[],flow=text.split(/\r?\n/).map(l=>l.replace(/^\x02/,'').replace(/\d{4}\x03?\s*$/,'')).join('').replace(/[\x02\x03]/g,'')
    const find=/_'([^_]*)_\(([^_]*)_\)([\d.]*)|_\+([^_]*)_ \?\+(\d{8})([mf])(\d{7})\+(\d{7})([dg])\+(\d{8})[^_]*_\*([^_]*)_,([\d.]*)/g;let hi=0,from=''
    for(let q;q=find.exec(flow);){
      if(q[5]===undefined){from=q[1].trim();hi=+q[3]||0;stations.push({name:from,hi});continue}
      const k=q[6]==='f'?.3048:1,a=t=>q[9]==='g'?+t/1e4:packed(+t/1e4)/.9,d=+q[5]/1e3*k,v=a(q[7])
      // La distance réduite du fichier confirme chaque ligne lue.
      if(d>0&&Math.abs(d*Math.sin(v*Math.PI/200)-+q[10]/1e3*k)<=.02+d*1e-3)shots.push({from,name:q[4].trim(),hz:a(q[8]),v,d,hp:+q[12]*k||0,code:q[11].trim()})
    }
    return {points:[],shots,stations:[],hi}
  }
  function rw5(text){
    const points=[],shots=[],stations=[]
    let hi=0,hp=0,grads=false,unit=1
    for(const l of text.split(/\r?\n/)){
      const c=l.split(',').map(x=>x.trim()),get=k=>c.find((x,i)=>i&&x.startsWith(k))?.slice(k.length).trim(),n=k=>{const v=get(k);return v===undefined||v===''||!Number.isFinite(+v)?null:+v},note=/,--(.*)$/.exec(l)?.[1]?.trim()||'',angle=v=>grads?v:packed(v)/.9
      const kind=c[0].replace(/^--/,'')
      if(kind==='MO'){grads=n('AU')===1;unit=n('UN')===0?.3048:1}
      else if(kind==='OC'||kind==='SP'||kind==='GS'){const p={name:get(kind==='OC'?'OP':'PN'),y:n('N'),x:n('E '),z:n('EL')};if(p.x!==null&&p.y!==null){p.x*=unit;p.y*=unit;if(p.z!==null)p.z*=unit;if(kind==='OC')stations.push({...p,hi});else points.push({...p,code:note})}}
      else if(kind==='LS'){hi=(n('HI')??hi/unit)*unit;hp=(n('HR')??hp/unit)*unit;if(stations.length)stations.at(-1).hi=hi}
      else if(['SS','TR','BD','BR','FD','FR'].includes(kind)){const h=n('AR')??n('AZ'),d=n('SD')??n('HD');if(h!==null&&d)shots.push({from:get('OP')||'',name:get('FP'),hz:angle(h),v:n('SD')===null?100:n('ZE')===null?100:angle(n('ZE')),d:d*unit,hp,code:note})}
    }
    return {points,shots,stations}
  }
  const tag=(s,n)=>new RegExp('<(?:\\w+:)?'+n+'\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?'+n+'>').exec(s)?.[1].trim()
  const plain=s=>String(s??'').replace(/&(lt|gt|quot|apos|amp);/g,(_,k)=>({lt:'<',gt:'>',quot:'"',apos:'\'',amp:'&'}[k]))
  function landxml(text){
    const points=[]
    for(const m of text.matchAll(/<(?:\w+:)?CgPoint\b([^>]*[^/])>([^<]*)</g)){const [y,x,z]=m[2].trim().split(/\s+/).map(Number),a=k=>plain(new RegExp('\\b'+k+'="([^"]*)"').exec(m[1])?.[1]);if(Number.isFinite(x)&&Number.isFinite(y))points.push({name:a('name')||'P'+(points.length+1),x,y,z:Number.isFinite(z)?z:null,code:a('code')||a('desc')||''})}
    if(!points.length)for(const m of text.matchAll(/<(?:\w+:)?P\b[^>]*\bid="([^"]*)"[^>]*>([^<]*)</g)){const [y,x,z]=m[2].trim().split(/\s+/).map(Number);if(Number.isFinite(x)&&Number.isFinite(y))points.push({name:'T'+m[1],x,y,z:Number.isFinite(z)?z:null,code:''})}
    return {points,shots:[],stations:[]}
  }
  function jobxml(text){
    const points=[]
    for(const m of text.matchAll(/<Point\b[^>]*>([\s\S]*?)<\/Point>/g)){const g=tag(m[1],'Grid')||tag(m[1],'ComputedGrid');if(!g)continue;const y=parseFloat(tag(g,'North')),x=parseFloat(tag(g,'East')),z=parseFloat(tag(g,'Elevation'));if(Number.isFinite(x)&&Number.isFinite(y))points.push({name:plain(tag(m[1],'Name'))||'P'+(points.length+1),x,y,z:Number.isFinite(z)?z:null,code:plain(tag(m[1],'Code'))})}
    return {points,shots:[],stations:[]}
  }
  function dxfPoints(text){
    const l=text.split(/\r?\n/),points=[]
    let kind='',v={},inside=false
    const flush=()=>{if(inside&&['POINT','VERTEX','INSERT'].includes(kind)&&v[10]!=null&&v[20]!=null)points.push({name:'D'+(points.length+1),x:+v[10],y:+v[20],z:v[30]!=null?+v[30]:null,code:v[8]||''})}
    for(let i=0;i+1<l.length;i+=2){
      const g=+l[i].trim(),t=l[i+1].trim()
      if(g===0){flush();kind=t;v={};if(t==='ENDSEC')inside=false;continue}
      if(g===2&&kind==='SECTION'){inside=t==='ENTITIES';continue}
      if(kind==='LWPOLYLINE'&&inside){if(g===8)v[8]=t;if(g===38)v[38]=t;if(g===10)v[10]=t;if(g===20)points.push({name:'D'+(points.length+1),x:+v[10],y:+t,z:v[38]!=null?+v[38]:null,code:v[8]||''});continue}
      v[g]=t
    }
    flush()
    return {points,shots:[],stations:[]}
  }
  // Reconnaît le format d’après l’extension puis le contenu.
  function parse(name,text){
    const ext=/\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase()||'',head=text.slice(0,3000)
    if(/RINEX VERSION \/ TYPE/.test(head))fail('Fichier RINEX. Ouvrez-le dans Récepteur GNSS, Post-traitement.')
    if(/^AC10\d\d/.test(head))fail('Fichier DWG. Enregistrez-le en DXF depuis votre logiciel, puis chargez le DXF.')
    const out=/^CO,Nikon RAW data format/m.test(head)?['Nikon RAW',nikon(text)]:/_\+[^_]*_ \?\+\d{8}[mf]/.test(head)?['Topcon GTS',topcon(text)]:ext==='gsi'||/^\*?11\d{4}\+/m.test(head)?['Leica GSI',gsi(text)]:/^00NMSDR/m.test(head)||ext==='sdr'?['Sokkia SDR',sdr(text)]:ext==='rw5'||/^(JB|MO),/m.test(head)?['Carlson RW5',rw5(text)]:
      /<JOBFile/.test(head)||ext==='jxl'?['Trimble JobXML',jobxml(text)]:/<(\w+:)?LandXML/.test(head)?['LandXML',landxml(text)]:ext==='dxf'?['DXF',dxfPoints(text)]:['Texte',{points:landCore.readPoints(text),shots:[],stations:[]}]
    const r=out[1]
    if(!r.points.length&&!r.shots.length&&!r.stations.length)fail('Aucun point ni aucune mesure reconnus dans ce fichier '+out[0]+'.')
    return {format:out[0],...r}
  }

  // --- Dessin codé ---------------------------------------------------------------------------------
  const codes={BD:['Borne ciment','borne'],BF:['Borne fer','fer'],AR:['Arbre','arbre'],PV:['Poteau','poteau'],PY:['Pylône','pylone'],RG:['Regard','regard'],PU:['Puits','puits'],TB:['Tombe','tombe'],PT:['Point','point'],
    CL:['Clôture',null,'CLOTURE'],MR:['Mur',null,'MUR'],BT:['Bâtiment',null,'BATI',true],RT:['Bord de route',null,'VOIRIE'],CN:['Caniveau',null,'CANIVEAU'],EL:['Ligne électrique',null,'RESEAU'],HY:['Cours d’eau',null,'HYDRO'],TL:['Talus',null,'TALUS'],
    PL:['Plantation ou culture',null,'PLANTATIONS',true],AP:['Eau potable',null,'EAU_POTABLE'],EU:['Eaux usées',null,'EAUX_USEES'],EP:['Eaux pluviales',null,'EAUX_PLUVIALES'],GZ:['Gaz',null,'GAZ'],TC:['Télécommunications',null,'TELECOM'],EC:['Éclairage public',null,'ECLAIRAGE']}
  // CL1 relie les points codés CL1 dans l’ordre · un F final arrête la ligne, un C final la ferme.
  function draw(points){
    const spots=[],lines=[],live=new Map(),unknown=new Set()
    for(const p of points){
      const [code,...rest]=String(p.code||'PT').split(':'),label=rest.join(':').trim(),m=/^([A-Z]{2})(\d*)\s*([FC]?)$/.exec(up(code))
      if(!m||!codes[m[1]]){unknown.add(p.code);spots.push({...p,symbol:'point'});continue}
      const [title,symbol,layer,loop]=codes[m[1]]
      if(symbol){spots.push({...p,symbol,label});continue}
      const id=m[1]+m[2];let line=live.get(id)
      if(!line){line={kind:m[1],id,title,layer,label:'',points:[],closed:!!loop};live.set(id,line);lines.push(line)}
      line.points.push(p);line.label||=label
      if(m[3]){if(m[3]==='C')line.closed=true;live.delete(id)}
    }
    return {spots:spots.concat(lines.filter(l=>l.points.length<2).flatMap(l=>l.points.map(p=>({...p,symbol:'point'})))),lines:lines.filter(l=>l.points.length>1).map(l=>({...l,closed:l.closed&&l.points.length>2})),unknown:[...unknown]}
  }

  // Nomenclature · réseaux (longueur, regards, pente des écoulements) et cultures (surface).
  const NETWORKS=['AP','EU','EP','GZ','TC','EC','EL'],FLOW=['EU','EP']
  function inventory(d){
    const nets=d.lines.filter(l=>NETWORKS.includes(l.kind)).map(l=>{
      const p=l.closed?[...l.points,l.points[0]]:l.points,length=p.slice(1).reduce((n,q,i)=>n+Math.hypot(q.x-p[i].x,q.y-p[i].y),0),a=p[0],b=p.at(-1),known=a.z!=null&&b.z!=null&&!l.closed&&length>0
      const holes=d.spots.filter(s=>s.symbol==='regard'&&p.slice(1).some((q,i)=>{const u=[q.x-p[i].x,q.y-p[i].y],m=u[0]**2+u[1]**2,t=m?Math.max(0,Math.min(1,((s.x-p[i].x)*u[0]+(s.y-p[i].y)*u[1])/m)):0;return Math.hypot(p[i].x+t*u[0]-s.x,p[i].y+t*u[1]-s.y)<=.5}))
      // Un écoulement qui remonte entre deux points est signalé.
      const zs=l.points.filter(q=>q.z!=null).map(q=>q.z),sense=known?Math.sign(b.z-a.z):0,rise=FLOW.includes(l.kind)&&sense!==0&&zs.slice(1).some((z,i)=>(z-zs[i])*sense<-.005)
      return {kind:l.kind,id:l.id,title:l.title,label:l.label,length,holes:holes.length,from:a.z,to:b.z,slope:known?Math.abs(b.z-a.z)/length*100:null,rise}
    })
    const crops=d.lines.filter(l=>l.kind==='PL'&&l.closed).map(l=>({id:l.id,label:l.label||'Culture non précisée',area:landCore.area(l.points.map(p=>[p.x,p.y]))}))
    return {nets,crops}
  }

  // --- Échanges -------------------------------------------------------------------------------------
  const ascii=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,'?').slice(0,240)
  function dxf({lines=[],spots=[],texts=[]}){
    const colors={PARCELLES:5,BORNES:1,TEXTES:7,COURBES:33,COURBES_MAITRESSES:30,TRIANGLES:8,CLOTURE:3,MUR:1,BATI:2,VOIRIE:6,CANIVEAU:4,RESEAU:1,HYDRO:5,TALUS:32,POINTS:7,PROFIL:3,PROJET:1},layer=n=>ascii(n||'0').toUpperCase().replace(/[^A-Z0-9_-]/g,'_').slice(0,31)
    const used=[...new Set([...lines,...spots,...texts].map(e=>layer(e.layer)))],out=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1009','9','$INSUNITS','70','6','0','ENDSEC','0','SECTION','2','TABLES','0','TABLE','2','LAYER','70',String(used.length)]
    for(const n of used)out.push('0','LAYER','2',n,'70','0','62',String(colors[n]||7),'6','CONTINUOUS')
    out.push('0','ENDTAB','0','ENDSEC','0','SECTION','2','ENTITIES')
    const f=n=>(+n||0).toFixed(3),text=(l,x,y,h,s)=>out.push('0','TEXT','8',l,'10',f(x),'20',f(y),'30','0.0','40',String(h),'1',ascii(s))
    for(const e of lines){const l=layer(e.layer);out.push('0','POLYLINE','8',l,'66','1','70',String((e.closed?1:0)+8),'10','0.0','20','0.0','30','0.0');for(const p of e.points)out.push('0','VERTEX','8',l,'10',f(p[0]),'20',f(p[1]),'30',f(p[2]),'70','32');out.push('0','SEQEND','8',l)}
    for(const e of spots){out.push('0','POINT','8',layer(e.layer),'10',f(e.x),'20',f(e.y),'30',f(e.z));if(e.name)text(layer(e.layer),e.x+.3,e.y+.3,.5,e.name)}
    for(const e of texts)text(layer(e.layer),e.x,e.y,e.h||1,e.text)
    out.push('0','ENDSEC','0','EOF')
    return out.join('\r\n')+'\r\n'
  }
  const xml=s=>String(s).replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';')
  function exportXml(points,m,date){
    const n=v=>v.toFixed(4)
    return '<?xml version="1.0" encoding="UTF-8"?>\n<LandXML xmlns="http://www.landxml.org/schema/LandXML-1.2" version="1.2" date="'+date+'" time="00:00:00"><Units><Metric linearUnit="meter" areaUnit="squareMeter" volumeUnit="cubicMeter" temperatureUnit="celsius" pressureUnit="milliBars" angularUnit="grads" directionUnit="grads"/></Units><Application name="LOGIS PRO AFRICA"/>'+
      '<CgPoints>'+points.map(p=>'<CgPoint name="'+xml(p.name)+'"'+(p.code?' code="'+xml(p.code)+'"':'')+'>'+n(p.y)+' '+n(p.x)+(Number.isFinite(p.z)?' '+n(p.z):'')+'</CgPoint>').join('')+'</CgPoints>'+
      (m?'<Surfaces><Surface name="Terrain"><Definition surfType="TIN"><Pnts>'+m.pts.map((p,i)=>'<P id="'+(i+1)+'">'+n(p.y)+' '+n(p.x)+' '+n(p.z)+'</P>').join('')+'</Pnts><Faces>'+m.tri.map(t=>'<F>'+t.map(i=>i+1).join(' ')+'</F>').join('')+'</Faces></Definition></Surface></Surfaces>':'')+'</LandXML>'
  }
  globalThis.surveyCore=Object.freeze({scale,reduce,orient,radiate,polar,stakeout,lines,byBearings,byDistances,project,resect,helmert,network,levelling,curve,triangulate,surface,heightAt,slopes,drain,contours,toPlane,balance,between,section,typical,road,ground,las,parse,codes,draw,inventory,NETWORKS,dxf,exportXml,wrap,small,inRing})
})()
