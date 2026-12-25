// Raccordement d’un lotissement projeté aux voies existantes · calcul en mètres, sans écran ni réseau.
;(()=>{
  const core=landCore,geo=landGeo
  const OPEN=['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','track']
  // Traversées d’un contour par une droite parallèle à un axe : intervalles situés à l’intérieur.
  function inside(ring,axis,value){
    const at=[];for(const [a,b] of core.pairs(ring))if((a[axis]>value)!==(b[axis]>value))at.push(a[1-axis]+(b[1-axis]-a[1-axis])*(value-a[axis])/(b[axis]-a[axis]))
    at.sort((x,y)=>x-y);const out=[];for(let i=0;i+1<at.length;i+=2)out.push([at[i],at[i+1]]);return out
  }
  const common=(a,b)=>{const out=[];for(const [p,q] of a)for(const [r,s] of b){const u=Math.max(p,r),v=Math.min(q,s);if(v>u)out.push([u,v])}return out}
  const nearest=(p,[a,b])=>{const x=b[0]-a[0],y=b[1]-a[1],l=x*x+y*y,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/l)):0;return [a[0]+t*x,a[1]+t*y]}
  // Première rencontre d’une demi-droite et d’un segment.
  function hit(p,u,[a,b]){
    const x=b[0]-a[0],y=b[1]-a[1],d=u[0]*y-u[1]*x;if(Math.abs(d)<1e-9)return null
    const t=((a[0]-p[0])*y-(a[1]-p[1])*x)/d,s=((a[0]-p[0])*u[1]-(a[1]-p[1])*u[0])/d;return t>=0&&s>=0&&s<=1?t:null
  }
  const edges=r=>r.closed?core.pairs(r.pts):r.pts.slice(1).map((p,i)=>[r.pts[i],p])
  // Longueur d’un segment en dehors du terrain : les mètres à acquérir ou à ouvrir chez un tiers.
  function outside(ring,p,q){
    const l=core.distance(p,q);if(l<1e-6)return 0
    const u=[(q[0]-p[0])/l,(q[1]-p[1])/l],cuts=[0,l];for(const e of core.pairs(ring)){const t=hit(p,u,e);if(t!==null&&t<l)cuts.push(t)}
    cuts.sort((a,b)=>a-b);let n=0;for(let i=1;i<cuts.length;i++){const m=(cuts[i]+cuts[i-1])/2;if(cuts[i]-cuts[i-1]>1e-6&&!geo.inside([p[0]+u[0]*m,p[1]+u[1]*m],ring))n+=cuts[i]-cuts[i-1]}
    return n
  }
  // Bande de la largeur de la rue autour du tracé de liaison.
  function strip(p,q,width){const l=core.distance(p,q);if(l<.05)return null;const x=-(q[1]-p[1])/l*width/2,y=(q[0]-p[0])/l*width/2;return [[p[0]+x,p[1]+y],[p[0]-x,p[1]-y],[q[0]-x,q[1]-y],[q[0]+x,q[1]+y]]}

  // Passage du plan au repère de la trame, et retour.
  const frame=({grid:g})=>{const [x,y]=g.origin;return {...g,to:p=>[(p[0]-x)*g.cos+(p[1]-y)*g.sin,-(p[0]-x)*g.sin+(p[1]-y)*g.cos],back:p=>[x+p[0]*g.cos-p[1]*g.sin,y+p[0]*g.sin+p[1]*g.cos]}}
  // Rues projetées, dans le repère de la trame : un tronçon n’est gardé que là où la rue a sa largeur dans le terrain.
  function streets(ring,plan){
    const g=frame(plan),local=ring.map(g.to),b=geo.bbox(local),out=[]
    for(const [axis,start,step] of [[1,g.v,g.pv],[0,g.u,g.pu]])for(let k=0,at;(at=start+k*step+g.road/2)<b[axis+2]&&k<2000;k++){
      if(at<b[axis])continue
      const ways=[-.4,0,.4].map(n=>inside(local,axis,at+n*g.road)).reduce(common)
      for(const [s,t] of ways)if(t-s>=g.road)out.push({axis,at,k,from:s,to:t})
    }
    return out
  }
  // roads : [{nom,pts,closed,source}] · plots : [{nom,pts}] parcelles d’autrui déjà enregistrées.
  function connect(ring,plan,roads,{reach=30,plots=[]}={}){
    const g=frame(plan),list=streets(ring,plan),boss=list.map((_,i)=>i),top=i=>boss[i]===i?i:boss[i]=top(boss[i]),gap=g.road/2+.01
    list.forEach((a,i)=>list.forEach((b,j)=>{if(a.axis===1&&b.axis===0&&b.at>=a.from-gap&&b.at<=a.to+gap&&a.at>=b.from-gap&&a.at<=b.to+gap)boss[top(i)]=top(j)}))
    // Chaque lot ouvre sur la rue qui longe sa façade.
    const groups=new Map();let alone=0
    for(const l of plan.lots){
      const [x,y]=g.to(core.centroid(l.ring)),k=Math.floor((y-g.v)/g.pv),row=y-g.v-k*g.pv-g.road<g.depth?k:k+1
      const i=list.findIndex(s=>s.axis===1&&s.k===row&&x>=s.from-g.width/2&&x<=s.to+g.width/2);if(i<0){alone++;continue}
      groups.set(top(i),(groups.get(top(i))||0)+1)
    }
    const near=roads.map(r=>({...r,box:geo.bbox(r.pts)})).filter(r=>r.pts.length>1&&geo.near(geo.bbox(ring),r.box,reach))
    const others=plots.map(p=>({...p,box:geo.bbox(p.pts)})).filter(p=>geo.near(geo.bbox(ring),p.box,reach+g.road))
    const links=[],blocked=new Set()
    for(const [id,lots] of groups){
      const found=[]
      list.forEach((s,i)=>{
        if(top(i)!==id)return
        for(const [end,way] of [[s.from,-1],[s.to,1]]){
          const spot=t=>g.back(s.axis?[t,s.at]:[s.at,t]),p=spot(end),q=spot(end+way),u=[q[0]-p[0],q[1]-p[1]]
          for(const r of near){
            const tries=[]
            if(r.closed&&geo.inside(p,r.pts))tries.push(p)
            else{const sides=edges(r),straight=Math.min(...sides.map(e=>hit(p,u,e)??Infinity));if(Number.isFinite(straight))tries.push([p[0]+u[0]*straight,p[1]+u[1]*straight]);tries.push(sides.map(e=>nearest(p,e)).reduce((a,b)=>core.distance(p,a)<=core.distance(p,b)?a:b))}
            for(const [n,to] of tries.entries()){
              const out=outside(ring,p,to);if(out>reach)continue
              const band=strip(p,to,g.road),over=band&&others.find(o=>geo.near(geo.bbox(band),o.box)&&geo.overlap(band,o.pts)>1)
              if(over){blocked.add(over.nom);continue}
              if(band&&plan.lots.some(l=>geo.overlap(band,l.ring)>1))continue
              found.push({lots,road:r.nom,source:r.source,out,length:core.distance(p,to),straight:n===0&&tries.length>1||tries.length===1,pts:[p,to]})
            }
          }
        }
      })
      // Dans l’axe de préférence, sauf détour de plus d’une demi-largeur de rue.
      const cost=x=>x.out+(x.straight?0:g.road/2);found.sort((a,b)=>cost(a)-cost(b)||a.length-b.length)
      links.push({lots,best:found[0]||null})
    }
    links.sort((a,b)=>b.lots-a.lots)
    const served=links.reduce((n,l)=>n+(l.best?l.lots:0),0),total=plan.lots.length
    return {state:!near.length?'aucune':served===total?'tout':served?'partie':'non',links,served,total,networks:links.length,alone,near,blocked:[...blocked]}
  }
  globalThis.planAccess=Object.freeze({connect,streets,outside,OPEN})
})()
