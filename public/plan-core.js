// Calculs des plans et du lotissement · riverains, façade, solde, découpages avec voirie, prix des lots et campagnes. Aucun accès à l’écran.
;(()=>{
  const core=landCore,{plain}=landSheets
  const fail=m=>{throw Error(m)},num=v=>typeof v==='number'&&Number.isFinite(v)?v:0,sum=(l,f)=>l.reduce((n,x)=>n+f(x),0)
  const WINDS=['Nord','Nord-est','Est','Sud-est','Sud','Sud-ouest','Ouest','Nord-ouest']
  const wind=g=>WINDS[Math.round(((g%400)+400)%400/50)%8]
  const turning=r=>core.pairs(r).reduce((n,[a,b])=>n+(a[0]-r[0][0])*(b[1]-r[0][1])-(b[0]-r[0][0])*(a[1]-r[0][1]),0)
  // Gisement de la normale vers l’extérieur du côté i, en grades.
  const outward=(ring,i)=>{const [a,b]=core.pairs(ring)[i];return core.bearing(a,b)+(turning(ring)>0?100:-100)}
  // Écart entre deux directions, sans tenir compte du sens, de 0 à 100 gr.
  const skew=(a,b)=>{const d=Math.abs(((a-b)%200+200)%200);return Math.min(d,200-d)}

  // --- Riverains et voies ----------------------------------------------------------------------
  const ROADS=['Emprise de voie','Piste rurale'],EDGES=[...ROADS,'Cours d’eau','Domaine maritime ou lagunaire','Forêt classée ou parc','Réserve administrative','Site sacré ou cimetière','Zone de pâturage']
  const lotName=r=>r.lot?[r.ilot&&'Îlot '+r.ilot,'Lot '+r.lot].filter(Boolean).join(' '):r.designation
  // Longueur du côté couverte par un autre tracé, à moins de « reach » mètres vers l’extérieur ou sur la limite.
  function cover([a,b],pts,closed,reach,angle){
    const l=core.distance(a,b),u=[(b[0]-a[0])/l,(b[1]-a[1])/l],g=core.bearing(a,b),spans=[];let best=Infinity
    const segments=closed?core.pairs(pts):pts.slice(1).map((p,i)=>[pts[i],p])
    for(const [p,q] of segments){
      if(core.distance(p,q)<.05||skew(core.bearing(p,q),g)>angle)continue
      const at=p=>[(p[0]-a[0])*u[0]+(p[1]-a[1])*u[1],(p[0]-a[0])*u[1]-(p[1]-a[1])*u[0]],[s,d]=at(p),[t,e]=at(q),from=Math.max(0,Math.min(s,t)),to=Math.min(l,Math.max(s,t))
      if(to-from<=0)continue
      const mid=t===s?d:d+(e-d)*((from+to)/2-s)/(t-s);if(Math.abs(mid)>reach)continue
      spans.push([from,to]);best=Math.min(best,Math.abs(mid))
    }
    let end=-1,length=0;for(const [s,t] of spans.sort((x,y)=>x[0]-y[0])){if(t<=end)continue;length+=t-Math.max(s,end,0);end=t}
    return {length,share:length/l,d:best}
  }
  // roads · voies ouvertes facultatives {nom,nature,pts} en UTM 30.
  function neighbours(ctx,row,roads=[],only=false){
    const s=landGeo.shape(row);if(!s?.closed)fail('Cette parcelle n’a pas de contour.')
    const people=new Map((ctx.contacts||[]).map(c=>[c.id,c.name])),others=only?[]:ctx.rows('parcelles').filter(r=>r.id!==row.id).map(r=>({r,s:landGeo.shape(r)})).filter(x=>x.s?.closed&&landGeo.near(s.box,x.s.box,2))
    const lines=[...ctx.rows('zones').filter(z=>EDGES.includes(z.nature)).map(z=>({nom:z.nom,nature:z.nature,s:landGeo.shape(z)})).filter(x=>x.s&&landGeo.near(s.box,x.s.box,30)).map(x=>({...x,pts:x.s.pts,closed:x.s.closed})),...roads.map(r=>({...r,open:true}))]
    return core.pairs(s.pts).map((side,i)=>{
      const near=others.map(o=>({o,...cover(side,o.s.pts,true,1,8)})).filter(c=>c.length>1&&c.share>.1).sort((a,b)=>b.length-a.length)
      const ways=near.length&&sum(near,n=>n.share)>.6?[]:lines.map(w=>({w,...cover(side,w.pts,w.closed,w.closed?3:20,25)})).filter(c=>c.share>.3).sort((a,b)=>a.d-b.d).slice(0,1)
      const list=[...near.map(({o})=>({kind:'riverain',id:o.r.id,name:lotName(o.r)+(people.get(o.r.proprietaire)?' ('+people.get(o.r.proprietaire)+')':'')})),...ways.map(({w,d})=>({kind:ROADS.includes(w.nature)||w.open?'voie':'zone',name:w.nom||w.nature,nature:w.nature,open:!!w.open,d}))]
      return {i,side:wind(outward(s.pts,i)),bearing:core.bearing(...side),length:core.distance(...side),list,text:list.map(x=>x.name).join(' / ')}
    })
  }
  // Façade · choix saisi, sinon côté qui longe une voie enregistrée. Un angle réunit deux voies non parallèles.
  function facade(ctx,row,roads,only){
    const sides=landGeo.shape(row)?.closed?neighbours(ctx,row,roads,only).map(s=>({...s,road:s.list.find(x=>x.kind==='voie')})).filter(s=>s.road):[],main=[...sides].sort((a,b)=>b.length-a.length)[0]
    return {side:row.facade||main?.side||'',typed:!!row.facade,corner:sides.some((a,i)=>sides.slice(i+1).some(b=>skew(a.bearing,b.bearing)>30)),major:sides.some(s=>s.road.nature==='Emprise de voie'),roads:sides.map(s=>s.side+' · '+s.road.name)}
  }

  // --- Solde du client ---------------------------------------------------------------------------
  // Sommes encore dues pour la parcelle : factures émises de ses dossiers et ventes du lot correspondant.
  function due(ctx,row,lot){
    const files=new Set(ctx.rows('dossiers').filter(d=>d.parcelle===row.id).map(d=>d.id)),list=[]
    for(const f of ctx.rows('factures')){
      if(['Brouillon','Annulée','Refusé'].includes(f.etat)||!(files.has(f.dossier)||!f.dossier&&row.proprietaire&&f.client===row.proprietaire))continue
      // Un avoir émis vient en déduction.
      const n=f.type==='Avoir'?num(ctx.get('factures','total',f)):num(ctx.get('factures','reste',f));if(n)list.push({name:f.reference,amount:n})
    }
    if(lot)for(const v of ctx.rows('ventes'))if(v.lot===lot.id&&v.etat!=='Désistement'){const n=num(ctx.get('ventes','solde',v));if(n>0)list.push({name:v.reference,amount:n})}
    return {total:Math.max(0,sum(list,x=>x.amount)),list}
  }

  // --- Découpages avec voirie --------------------------------------------------------------------
  const cut=(ring,axis,limit,keep)=>{const out=[],f=p=>(p[axis]-limit)*keep;for(const [a,b] of core.pairs(ring)){const u=f(a),v=f(b);if(u<=0)out.push(a);if(u<0&&v>0||u>0&&v<0){const t=u/(u-v);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])}}return out}
  function piece(ring,x0,y0,x1,y1){
    let r=ring;for(const [axis,limit,keep] of [[0,x1,1],[0,x0,-1],[1,y1,1],[1,y0,-1]]){r=cut(r,axis,limit,keep);if(r.length<3)return []}
    return r.filter((p,i)=>core.distance(p,r[(i+1)%r.length])>1e-6)
  }
  // Longueur du contour posée sur une droite d’abscisse ou d’ordonnée donnée.
  const along=(ring,axis,value)=>core.pairs(ring).reduce((n,[a,b])=>Math.abs(a[axis]-value)<1e-6&&Math.abs(b[axis]-value)<1e-6?n+core.distance(a,b):n,0)
  // Dans un terrain rentrant, un lot coupé en deux morceaux est écarté : sa surface diffère de son enveloppe convexe.
  function oneBlock(ring){
    const p=[...ring].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),half=l=>{const h=[];for(const q of l){while(h.length>1&&(h.at(-1)[0]-h.at(-2)[0])*(q[1]-h.at(-2)[1])-(h.at(-1)[1]-h.at(-2)[1])*(q[0]-h.at(-2)[0])<=0)h.pop();h.push(q)}return h.slice(0,-1)}
    const S=core.area(ring);return core.area([...half(p),...half(p.reverse())])-S<S*1e-3
  }
  // Trame : rue, rangée de lots, rangée de lots, rue. Les rues transversales relient les rangées tous les n lots.
  function grid(ring,o,offU,offV){
    const {width:w,depth:d,road:r,run,minimum}=o,pu=run*w+r,pv=2*d+r,b=landGeo.bbox(ring),solid=core.convex(ring),blocks=[]
    let lots=0,area=0,count=0
    for(let v=b[1]-pv+offV*pv;v<b[3];v+=pv)for(let u=b[0]-pu+offU*pu;u<b[2];u+=pu){
      const x0=u+r,y0=v+r,x1=x0+run*w,y1=y0+2*d;if(x1<=b[0]||y1<=b[1]||x0>=b[2]||y0>=b[3])continue
      const whole=piece(ring,x0,y0,x1,y1);if(whole.length<3)continue
      const block={ring:whole,area:core.area(whole),lots:[]};area+=block.area
      for(let row=0;row<2;row++)for(let k=0;k<run;k++){
        const a0=x0+k*w,b0=y0+row*d,p=piece(whole,a0,b0,a0+w,b0+d);if(p.length<3)continue
        const S=core.area(p),front=along(p,1,row?y1:y0);if(S<minimum||front<w*.6||!solid&&!oneBlock(p))continue
        // La rue doit garder sa largeur devant le lot, à l’intérieur du terrain.
        const street=piece(ring,a0,row?y1:y0-r,a0+w,row?y1+r:y0);if(street.length<3||core.area(street)<front*r*.9)continue
        const corner=k===0&&along(p,0,x0)>1||k===run-1&&along(p,0,x1)>1
        block.lots.push({ring:p,area:S,front,corner,row,k});lots+=S;count++
      }
      blocks.push(block)
    }
    return {blocks,lots,area,count,u:b[0]-pu+offU*pu,v:b[1]-pv+offV*pv,pu,pv}
  }
  function layouts(ring,options){
    const o={width:20,depth:25,road:12,run:8,minimum:0,facility:0,...options}
    if(core.defects(ring).length)fail('Corrigez d’abord le contour du terrain.')
    if(!(o.width>=5&&o.depth>=5&&o.road>=3))fail('Façade et profondeur de 5 m au moins, voie de 3 m au moins.')
    if(!Number.isInteger(o.run)||o.run<2||o.run>40)fail('De 2 à 40 lots entre deux rues transversales.')
    if(!(o.facility>=0&&o.facility<=50))fail('Part des équipements attendue entre 0 et 50 %.')
    o.minimum||=o.width*o.depth*.8;const total=core.area(ring)
    if(total/(o.width*o.depth)>1500)fail('1 500 lots au maximum. Traitez le terrain par tranches.')
    const c=core.centroid(ring),angles=[];let tested=0
    for(const [a,b] of core.pairs(ring))if(core.distance(a,b)>=o.width)for(const g of [core.bearing(a,b),core.bearing(a,b)+100])if(!angles.some(x=>skew(x,g)<3))angles.push(g)
    // Un tracé levé garde beaucoup de petits côtés : seules les douze premières directions sont essayées.
    const best=angles.slice(0,12).map(g=>{
      const t=(100-g)*Math.PI/200,cos=Math.cos(t),sin=Math.sin(t),to=p=>[(p[0]-c[0])*cos+(p[1]-c[1])*sin,-(p[0]-c[0])*sin+(p[1]-c[1])*cos],back=p=>[c[0]+p[0]*cos-p[1]*sin,c[1]+p[0]*sin+p[1]*cos],local=ring.map(to);let top=null
      for(let i=0;i<10;i++)for(let j=0;j<4;j++){tested++;const r=grid(local,o,j/4,i/10);if(!top||r.lots>top.lots+1e-6)top=r}
      return {...top,bearing:((g%200)+200)%200,back,cos,sin}
    }).filter(r=>r.count).sort((a,b)=>b.lots-a.lots).slice(0,4)
    if(!best.length)fail('Aucun lot de cette taille ne tient dans le terrain avec une voie de desserte.')
    return {total,tested,plans:best.map((r,n)=>{
      let number=0;const lots=[],blocks=r.blocks.filter(b=>b.lots.length).sort((a,b)=>core.centroid(b.ring)[1]<core.centroid(a.ring)[1]?-1:1)
      blocks.forEach((b,i)=>{for(const l of b.lots.sort((x,y)=>y.row-x.row||(y.row?x.k-y.k:y.k-x.k)))lots.push({name:'Îlot '+(i+1)+' · Lot '+ ++number,block:i+1,number,use:'Cessible',area:l.area,front:l.front,corner:l.corner,ring:l.ring.map(r.back)})})
      // Équipements : les lots les plus proches du centre, jusqu’à la part demandée.
      let need=total*o.facility/100
      for(const l of [...lots].sort((a,b)=>core.distance(core.centroid(a.ring),c)-core.distance(core.centroid(b.ring),c))){if(need<=1e-6)break;l.use='Équipement';need-=l.area}
      const sale=sum(lots.filter(l=>l.use==='Cessible'),l=>l.area),facility=r.lots-sale,road=total-r.area,rest=r.area-r.lots
      return {name:'Variante '+'ABCD'[n],bearing:r.bearing,grid:{u:r.u,v:r.v,pu:r.pu,pv:r.pv,width:o.width,depth:o.depth,road:o.road,origin:c,cos:r.cos,sin:r.sin},lots,blocks:r.blocks.map(b=>b.ring.map(r.back)),sale,facility,road,rest,share:sale/total*100,count:lots.filter(l=>l.use==='Cessible').length,corners:lots.filter(l=>l.corner).length,mean:sale/(lots.filter(l=>l.use==='Cessible').length||1)}
    }).sort((a,b)=>b.sale-a.sale).map((p,i)=>({...p,name:'Variante '+'ABCD'[i]}))}
  }

  // --- Prix des lots -------------------------------------------------------------------------------
  const rule=(rows,lot)=>{const l=rows.filter(g=>g.actif&&g.lotissement===lot.developmentId);return l.find(g=>g.ilot&&plain(g.ilot)===plain(lot.blockCode))||l.find(g=>!g.ilot)||null}
  function price(g,area,{corner=false,major=false}={}){
    if(!(g?.base>0)||!(area>0))fail('Prix de base et surface nécessaires.')
    const base=g.base*area,lines=[['Base · '+g.base+' FCFA × '+area+' m²',base]]
    if(corner&&num(g.angle))lines.push(['Lot d’angle · '+g.angle+' %',base*g.angle/100])
    if(major&&num(g.voie))lines.push(['Bordure de grande voie · '+g.voie+' %',base*g.voie/100])
    const raw=sum(lines,l=>l[1]),step=Math.max(1,Math.round(num(g.arrondi)||1)),value=Math.round(raw/step)*step
    if(value-raw)lines.push(['Arrondi',value-raw])
    return {value,lines}
  }

  // --- Campagnes de remise ---------------------------------------------------------------------------
  // Même contrôle à l’écran et sur le serveur. sales · autres ventes de la campagne.
  function campaign(c,sale,lot,sales){
    const used=sales.filter(v=>v.campagne===c.id&&v.id!==sale.id&&v.etat!=='Désistement').length,out=[]
    if(!sale.date||sale.date<c.debut||sale.date>c.fin)out.push('Date de vente hors de la campagne.')
    if(c.condition==='Paiement comptant'&&num(sale.mois)>0)out.push('Remise réservée au paiement comptant, sans mensualité.')
    if(c.lotissement&&lot?.developmentId!==c.lotissement)out.push('Lot hors du lotissement de la campagne.')
    if(c.plafond&&used>=c.plafond)out.push('Nombre de lots de la campagne atteint.')
    if(!(sale.public>0))out.push('Prix public requis.')
    // Le prix public vient de la fiche du lot : le déclarer plus bas contournerait la remise prévue.
    else if(num(lot?.price)>0&&sale.public<num(lot.price))out.push('Prix public inférieur au prix du lot.')
    const least=Math.round(num(sale.public)*(1-num(c.remise)/100))
    if(num(sale.prix)<least)out.push('Prix inférieur à la remise prévue de '+c.remise+' %.')
    return {errors:out,least,used}
  }
  globalThis.planCore=Object.freeze({wind,outward,skew,neighbours,facade,due,layouts,rule,price,campaign,lotName,ROADS,WINDS})
})()
