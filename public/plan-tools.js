// Lotissement, plan d’intérieur, dossier technique et dessin DXF · écrans de l’atelier topographique.
;(()=>{
  const core=landCore,{table,facts,warnText,area,number,grid,lonlat}=landAtelier.kit,{nf,fixed,cell,opt,input,select,note,blocks,readFile,linked,plotRows,full,balance,plansOf,sheet,fromPlot}=landAtelier.kit2,{extend,send}=landAtelier
  const sum=(l,f)=>l.reduce((n,x)=>n+f(x),0),plotField=(v,free='Aucune, saisie libre')=>`<label class="wide">Parcelle enregistrée<select name="plot"><option value="">${free}</option>${plotRows().slice(0,2000).map(r=>`<option value="${r.id}" ${r.id===+v.plot?'selected':''}>${esc(r.designation)}</option>`).join('')}</select></label>`
  const date=d=>landGrid.text({type:'date'},d||today()),page_=(W,H)=>`<style>@page{size:${W}mm ${H}mm;margin:0}`

  // --- Découpage en lots avec voirie ----------------------------------------------------------------------
  const tones=['#0f766e','#1d4ed8','#a16207','#7e22ce','#be123c','#15803d','#c2410c','#0e7490']
  function lots(ring,p,a){
    const ends=(a?.links||[]).filter(l=>l.best).map(l=>l.best),W=640,H=460,b=landGeo.bbox([...ring,...ends.flatMap(l=>l.pts)]),k=Math.min((W-30)/(b[2]-b[0]),(H-30)/(b[3]-b[1])),at=([x,y])=>[((W-(b[2]-b[0])*k)/2+(x-b[0])*k).toFixed(1),((H+(b[3]-b[1])*k)/2-(y-b[1])*k).toFixed(1)],d=r=>'M'+r.map(q=>at(q).join(' ')).join('L')+'Z'
    return `<svg class="ls-sketch pt-lots" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(p.name)} · ${p.count} lots cessibles">${(a?.near||[]).map(r=>`<path class="pt-old${r.closed?'':' line'}" d="${r.closed?d(r.pts):d(r.pts).slice(0,-1)}"><title>${esc(r.nom)}</title></path>`).join('')}<path class="pt-road" d="${d(ring)}"/>${p.blocks.map(r=>`<path class="pt-rest" d="${d(r)}"/>`).join('')}${p.lots.map(l=>`<path class="pt-lot" style="fill:${l.use==='Cessible'?tones[(l.block-1)%tones.length]:'#64748b'}" d="${d(l.ring)}"><title>${esc(l.name+' · '+nf(l.area,0)+' m²'+(l.corner?' · angle':'')+' · '+l.use)}</title></path>`).join('')}${p.lots.length<=160?p.lots.map(l=>{const [x,y]=at(core.centroid(l.ring));return `<text x="${x}" y="${+y+4}" text-anchor="middle">${l.number}</text>`}).join(''):''}<path class="pt-edge" d="${d(ring)}"/>${ends.map(l=>`<path class="pt-link" d="${d(l.pts).slice(0,-1)}"/><circle class="pt-gate" cx="${at(l.pts[0])[0]}" cy="${at(l.pts[0])[1]}" r="6"><title>${esc('Vers '+l.road)}</title></circle>`).join('')}</svg>`
  }
  // Voies existantes : zones du registre, puis voies ouvertes demandées pour ce terrain.
  const open={owner:null,key:'',roads:[],version:''},ringKey=ring=>core.centroid(ring).map(n=>n.toFixed(0)).join()
  const known=ring=>[...landGrid.ctx().rows('zones').filter(z=>planCore.ROADS.includes(z.nature)).map(z=>({nom:z.nom||z.nature,s:landGeo.shape(z),source:z.source||'registre des zones'})).filter(z=>z.s&&z.s.pts.length>1).map(({nom,s,source})=>({nom,pts:s.pts,closed:s.closed,source})),
    ...(open.owner===sessionUser.id&&open.key===ringKey(ring)?open.roads:[])]
  // Les parcelles d’autrui arrêtent un raccordement. Le terrain loti et ses propres lots n’en sont pas.
  const hurdles=(ring,id)=>plotRows().filter(r=>r.id!==id&&(!id||r.mere!==id)).map(r=>({nom:r.designation,s:landGeo.shape(r)})).filter(p=>landGeo.near(landGeo.bbox(ring),p.s.box,200)&&landGeo.overlap(ring,p.s.pts)<core.area(p.s.pts)*.5).map(p=>({nom:p.nom,pts:p.s.pts}))
  const ACCESS={tout:'Raccordée',partie:'Raccordée en partie',non:'Non raccordée',aucune:'Aucune voie connue'}
  function access(a,reach){
    const say=a.state==='non'?['Aucun raccordement possible à moins de '+nf(reach,0)+' m. '+(a.blocked.length?'Le passage traverserait '+a.blocked.slice(0,3).join(', ')+'.':'Rapprochez la trame de la voie ou augmentez la distance admise.')]:
      a.state==='partie'?[accord(a.total-a.served,'lot(s)')+' sans accès à une voie existante : le réseau projeté est en '+a.networks+' morceaux.'.replace(' en 1 morceaux',' incomplet')]:[]
    // Sans voie connue, rien n’est jugé : une information, pas une anomalie.
    return warnText(say)+(a.state==='aucune'?note('Aucune voie existante connue à moins de '+nf(reach,0)+' m : le raccordement n’est pas contrôlé. Enregistrez la voie dans Zones et servitudes, ou cherchez les voies ouvertes.'):'')+(a.links.some(l=>l.best)?table(['Raccordement','Voie existante','Hors du terrain (m)','Tracé','Lots desservis','Source'],a.links.filter(l=>l.best).map((l,i)=>['R'+(i+1),esc(l.best.road),nf(l.best.out,1),l.best.straight?'Dans l’axe de la rue':'Au plus court',nf(l.lots,0),esc(l.best.source)])):'')+
      `<div class="ls-exports"><button type="button" class="btn" data-do="roads" ${open.busy?'disabled':''}>${open.busy?'Lecture des voies…':'Chercher les voies ouvertes'}</button></div>`
  }
  extend('plans','lotir',['Découpage avec voirie','panel'],{heavy:true,field:'points',shape:['plot'],
    change:(k,v)=>{if(k==='plot'&&v.plot){const f={near:'',details:'',plot:v.plot};fromPlot(f);v.points=f.points;v.nom=f.nom;v.pick='0'}},
    act:{async roads(v,{out,run}){
        // Une saisie toute récente est prise en compte avant la recherche.
        if(open.busy)return;open.busy=true;run()
        try{
          const ring=core.readPoints(v.points).map(p=>[p.x,p.y]),key=ringKey(ring),who=sessionUser.id
          const b=landGeo.bbox(ring),radius=Math.min(2000,Math.max(300,Math.ceil(Math.hypot(b[2]-b[0],b[3]-b[1])/2+(opt(v.reach)??30)+50))),[lon,lat]=lonlat(core.centroid(ring),30),r=await api('land-around?'+new URLSearchParams({lon:lon.toFixed(6),lat:lat.toFixed(6),radius}))
          const roads=r.voies.proches.filter(w=>w.sorte==='road'&&planAccess.OPEN.includes(w.classe)).map(w=>({nom:w.nom||'Voie sans nom',closed:false,source:'OpenStreetMap par Overture Maps '+r.version,pts:w.pts.map(p=>core.toUtm(p[0],p[1],30))}))
          Object.assign(open,{owner:who,key,roads,version:r.version});toast(roads.length?accord(roads.length,'voie(s) ouverte(s) lue(s)')+' · Overture Maps '+r.version:'Aucune voie carrossable dans la source autour de ce terrain.')
        }catch(e){toast(e.message,'error')}finally{open.busy=false;if(out.isConnected){run();out.querySelector('[data-do=roads]')?.focus()}}
      },pick(v,{button,run,out}){v.pick=button.dataset.n;run();out.querySelector('[data-n="'+v.pick+'"]')?.focus()}},
    form:v=>`${plotField(v)}${input(v,'nom','Nom du lotissement','maxlength="60"')}${input(v,'width','Façade d’un lot (m)')}${input(v,'depth','Profondeur d’un lot (m)')}${input(v,'road','Largeur des voies (m)')}${input(v,'run','Lots entre deux rues transversales','inputmode="numeric"')}${input(v,'minimum','Surface minimale d’un lot (m²)','inputmode="decimal" placeholder="80 % du lot type"')}${input(v,'facility','Part des équipements (%)')}${input(v,'reach','Raccordement admis hors du terrain (m)','inputmode="decimal"')}${area(v,'Limite du terrain · Nom ; X ; Y','points',7)}`,
    run(v){
      const pts=core.readPoints(v.points),ring=pts.map(p=>[p.x,p.y]),n=(k,l)=>number(v[k],l)
      const r=planCore.layouts(ring,{width:n('width'),depth:n('depth'),road:n('road'),run:n('run'),facility:opt(v.facility)??0,minimum:opt(v.minimum)??0}),i=Math.min(+v.pick||0,r.plans.length-1),p=r.plans[i],all=p.lots.map(l=>({name:l.name,ring:l.ring,use:l.use})),title=v.nom||'Lotissement',reach=opt(v.reach)??30
      if(!(reach>=0&&reach<=200))throw Error('Raccordement hors du terrain : de 0 à 200 m.')
      const roads=known(ring),plots=hurdles(ring,+v.plot||0),joined=r.plans.map(q=>planAccess.connect(ring,q,roads,{reach,plots})),a=joined[i],links=a.links.filter(l=>l.best).map(l=>l.best)
      const rows=[['Surface cessible',p.sale],['Équipements',p.facility],['Voirie dans la trame',p.road],['Reste non loti',p.rest]]
      return {plots:all,html:`<div class="pt-picks" role="group" aria-label="Variantes">${r.plans.map((q,j)=>`<button type="button" class="btn" data-do="pick" data-n="${j}" aria-pressed="${j===i}"><b>${q.name}</b><span>${nf(q.share,1)} % cessible · ${accord(q.count,'lot(s)')}</span><span>${ACCESS[joined[j].state]}</span></button>`).join('')}</div>${lots(ring,p,a)}`+
        `<div class="ls-legend"><span><i class="pt-k-road"></i>Voirie</span><span><i class="pt-k-rest"></i>Reste non loti</span><span><i class="pt-k-fac"></i>Équipements</span>${a.near.length?'<span><i class="pt-k-old"></i>Voie existante</span>':''}${links.length?'<span><i class="pt-k-link"></i>Raccordement</span>':''}</div>`+access(a,reach)+
        table(['Variante','Direction des rues (gr)','Lots','Lots d’angle','Lot moyen (m²)','Cessible (m²)','Cessible (%)','Voies existantes'],r.plans.map((q,j)=>[q.name,nf(q.bearing,1),q.count,q.corners,nf(q.mean,0),nf(q.sale,0),nf(q.share,1),ACCESS[joined[j].state]]))+
        table(['Bilan · '+p.name,'Surface (m²)','Part (%)'],[...rows.map(([a,x])=>[a,nf(x,0),nf(x/r.total*100,1)]),['Terrain',nf(r.total,0),'100']])+
        `<details class="sv-help"><summary>Comment ces variantes sont calculées</summary><p>L’atelier essaie les directions des côtés du terrain, puis 40 positions de la trame pour chacune : ${nf(r.tested,0)} essais ici. Chaque trame alterne une rue et deux rangées de lots. Les quatre meilleures directions sont classées par surface cessible. Un lot garde au moins la surface minimale, 60 % de sa façade et une rue de pleine largeur devant lui. Les équipements prennent les lots du centre. Le raccordement prolonge chaque rue projetée, dans son axe ou au plus court, jusqu’à une voie du registre des zones ou une voie ouverte. Il est refusé s’il traverse un lot ou une parcelle enregistrée. Le calcul est exact et reproductible, sans intelligence artificielle : une autre disposition peut faire mieux.</p></details>`+
        note('Avant-projet. Le raccordement est géométrique : l’accord du gestionnaire de la voie et des propriétaires traversés, le relief, les eaux pluviales, les servitudes et la part d’équipements exigée restent à vérifier par le géomètre et l’urbaniste avant toute demande d’approbation.'),
        exports:['dessin','dxf','kml','geojson','csv','parcels'],
        csv:[['Lot','Îlot','Numéro','Affectation','Surface m2','Façade m','Angle'],...p.lots.map(l=>[l.name,l.block,l.number,l.use,Math.round(l.area*100)/100,Math.round(l.front*100)/100,l.corner?'Oui':'Non'])],
        does:{dessin:()=>send('dessin',{plot:v.plot||'',record:'',title:'Plan de lotissement',nom:title.slice(0,60),status:'projet',near:'',details:'',paper:'A2',scale:'',points:['# '+title.replace(/[;#]/g,' ')+' ; Périmètre',...pts.map(q=>`${q.name} ; ${cell(q.x)} ; ${cell(q.y)}`),...p.lots.flatMap(l=>[`# ${l.name} ; ${l.use}`,...l.ring.map((q,j)=>`${j+1} ; ${cell(q[0])} ; ${cell(q[1])}`)])].join('\n')}),
          dxf:name=>landGrid.download(name+'.dxf',planDxf.export({lines:[{layer:'PERIMETRE',closed:true,points:ring},...p.blocks.map(q=>({layer:'ILOTS',closed:true,points:q})),...a.near.map(q=>({layer:'VOIES_EXISTANTES',closed:q.closed,points:q.pts})),...links.map(q=>({layer:'RACCORDEMENT',points:q.pts})),...p.lots.map(l=>({layer:l.use==='Cessible'?'PARCELLES':'EQUIPEMENTS',closed:true,points:l.ring}))],texts:p.lots.map(l=>{const [x,y]=core.centroid(l.ring);return {x,y,h:1.5,align:'middle',text:l.name+' · '+l.area.toFixed(0)+' m²'}})}),'application/dxf')}}
    }},{plot:'',nom:'Exemple de lotissement',pick:'0',width:'20',depth:'25',road:'12',run:'6',minimum:'',facility:'5',reach:'30',points:'B1 ; 395800 ; 593700\nB2 ; 396010 ; 593715\nB3 ; 396045 ; 593880\nB4 ; 395900 ; 593950\nB5 ; 395785 ; 593870'})

  // --- Plan d’intérieur et façade ----------------------------------------------------------------------------
  const HOLE=/^(porte|fenetre|baie|ouverture|chassis|vitrine|portail)/
  // Pièce à murs obliques ou courbes : la suite des coins, « ~flèche » entre deux coins pour un mur en arc.
  function corners(r,i){
    const at='Ligne '+(i+1),pts=[];let rise=0,open=null
    for(const raw of r.slice(1).filter(x=>String(x).trim())){
      const s=String(raw).trim()
      if(s.startsWith('~')){if(open!==null||!pts.length||rise)throw Error(at+' · la flèche se place entre deux coins.');rise=number(s.slice(1),at+' · flèche');pts.at(-1).rise=rise;continue}
      const n=number(s,at+' · coin '+(pts.length+1));if(open===null)open=n;else{pts.push({p:[open,n],rise:0});open=null;rise=0}
    }
    if(open!==null||pts.length<3)throw Error(at+' · attendu un rectangle (4 nombres) ou au moins 3 coins X ; Y.')
    const base=pts.map(q=>q.p),turn=base.reduce((s,p,j)=>{const q=base[(j+1)%base.length];return s+p[0]*q[1]-q[0]*p[1]},0)>=0?1:-1,ring=[]
    pts.forEach(({p,rise},j)=>{
      const q=base[(j+1)%base.length],c=Math.hypot(q[0]-p[0],q[1]-p[1]);ring.push(p);if(!rise)return
      if(!(c>0)||Math.abs(rise)>c/2)throw Error(at+' · la flèche ne peut pas dépasser la moitié du mur.')
      // Arc de cercle passant par les deux coins ; une flèche positive sort de la pièce.
      const h=Math.abs(rise),R=(c*c/4+h*h)/(2*h),half=Math.asin(Math.min(1,c/2/R)),side=Math.sign(rise)*turn,ux=(q[0]-p[0])/c,uy=(q[1]-p[1])/c
      for(let s=1;s<24;s++){const a=-half+2*half*s/24,along=c/2+R*Math.sin(a),out=(R*Math.cos(a)-(R-h))*side;ring.push([p[0]+ux*along+uy*out,p[1]+uy*along-ux*out])}
    })
    const bad=landCore.defects(ring);if(bad.length)throw Error(at+' · '+bad[0])
    const b=landGeo.bbox(ring);return {name:r[0],x:b[0],y:b[1],w:b[2]-b[0],h:b[3]-b[1],hole:HOLE.test(landSheets.plain(r[0]).toLowerCase()),ring,free:true,sides:base.length,curved:pts.some(q=>q.rise)}
  }
  function rooms(text){
    return grid(text).map((r,i)=>{if(r.slice(1).filter(x=>String(x).trim()).length>4)return corners(r,i);const n=r.slice(1,5).map((x,j)=>number(x,'Ligne '+(i+1)+' · '+['gauche','bas','largeur','profondeur'][j]));if(!(n.length===4&&n[2]>0&&n[3]>0))throw Error('Ligne '+(i+1)+' · attendu Nom ; Gauche ; Bas ; Largeur ; Profondeur.');return {name:r[0],x:n[0],y:n[1],w:n[2],h:n[3],hole:HOLE.test(landSheets.plain(r[0]).toLowerCase()),ring:[[n[0],n[1]],[n[0]+n[2],n[1]],[n[0]+n[2],n[1]+n[3]],[n[0],n[1]+n[3]]]}})
  }
  function building(v){
    const all=rooms(v.rooms);if(!all.length)throw Error('Saisissez au moins une ligne.')
    const face=v.view==='facade',parts=face?[all[0]]:all.filter(r=>!r.hole),holes=face?all.slice(1):all.filter(r=>r.hole),warn=[]
    if(!parts.length)throw Error('Saisissez au moins une pièce.')
    if(!face)parts.forEach((a,i)=>parts.slice(i+1).forEach(b=>{if(Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>.01&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>.01&&(!(a.free||b.free)||polygonClipping.intersection([a.ring],[b.ring]).reduce((n,p)=>n+landCore.area(p[0]),0)>.01))warn.push(a.name+' et '+b.name+' se superposent.')}))
    for(const o of holes)if(!parts.some(r=>o.x<=r.x+r.w+.31&&o.x+o.w>=r.x-.31&&o.y<=r.y+r.h+.31&&o.y+o.h>=r.y-.31)||face&&(o.x<all[0].x-.001||o.x+o.w>all[0].x+all[0].w+.001||o.y<all[0].y-.001||o.y+o.h>all[0].y+all[0].h+.001))warn.push(o.name+' est en dehors '+(face?'de la façade.':'des pièces.'))
    const b=landGeo.bbox(all.flatMap(r=>r.ring)),w=b[2]-b[0],h=b[3]-b[1],wide=w>h,W=wide?297:210,H=wide?210:297,scales=[20,50,100,200,500],fits=s=>w*1000/s<=W-50&&h*1000/s<=H-78,scale=+v.scale||scales.find(fits)||500,k=1000/scale,ok=fits(scale),ox=(W-w*k)/2,oy=(H-26+h*k)/2+4,X=x=>+(ox+(x-b[0])*k).toFixed(2),Y=y=>+(oy-(y-b[1])*k).toFixed(2)
    const t=(x,y,z,s,more='')=>`<text x="${(+x).toFixed(2)}" y="${(+y).toFixed(2)}" font-size="${z}" text-anchor="middle" ${more}>${esc(s)}</text>`,rect=(r,c)=>r.free?`<path class="${c}" d="M${r.ring.map(p=>X(p[0])+' '+Y(p[1])).join('L')}Z"/>`:`<rect class="${c}" x="${X(r.x)}" y="${Y(r.y+r.h)}" width="${(r.w*k).toFixed(2)}" height="${(r.h*k).toFixed(2)}"/>`,S=r=>r.free?landCore.area(r.ring):r.w*r.h,mid=r=>r.free?landCore.centroid(r.ring):[r.x+r.w/2,r.y+r.h/2]
    const dim=(x1,y1,x2,y2,text,up)=>`<path class="dim" d="M${x1} ${y1}L${x2} ${y2}"/><path class="dim" d="M${x1-1} ${y1+1}l2-2M${x2-1} ${y2+1}l2-2"/>`+(up?t(x1-1.4,(y1+y2)/2,2.3,text,`transform="rotate(-90 ${x1-1.4} ${(y1+y2)/2})"`):t((x1+x2)/2,y1-1.2,2.3,text))
    const body=parts.map(r=>{const z=Math.min(3,r.w*k/(r.name.length*.62+1));return rect(r,'room')+(face?'':(([mx,my])=>t(X(mx),Y(my),z,r.name,'font-weight="700"')+t(X(mx),Y(my)+3.6,Math.min(2.5,z),fixed(S(r))+' m²')+(r.free?'':t(X(mx),Y(my)+6.8,Math.min(2.1,z),fixed(r.w)+' × '+fixed(r.h))))(mid(r)))}).join('')+holes.map(o=>rect(o,'hole')+(face?t(X(o.x+o.w/2),Y(o.y+o.h/2)+.8,Math.min(2.2,o.w*k/7),fixed(o.w)+' × '+fixed(o.h)):'')).join('')
    const agency=state.agency[0],svg=`<svg xmlns="http://www.w3.org/2000/svg" class="sv-sheet pt-plan" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(v.nom)} à l’échelle 1/${scale}"><style>.pt-plan{background:#fff;font-family:Arial,sans-serif}.pt-plan text{fill:#111;stroke:none}.pt-plan .room{fill:#fff;stroke:#111;stroke-width:.6}.pt-plan .hole{fill:#dbeafe;stroke:#1d4ed8;stroke-width:.25}.pt-plan .dim,.pt-plan .edge{fill:none;stroke:#475569;stroke-width:.18}</style><rect class="edge" x="6" y="6" width="${W-12}" height="${H-12}"/>${body}${dim(X(b[0]),oy+10,X(b[2]),oy+10,fixed(w)+' m')}${dim(ox-9,Y(b[1]),ox-9,Y(b[3]),fixed(h)+' m',true)}<path class="edge" d="M6 ${H-24}H${W-6}"/>${t(W/2,H-17,3.6,v.nom,'font-weight="700"')}${t(W/2,H-12,2.6,agency.name+' · Échelle 1/'+scale+' · Relevé du '+date(v.day))}${v.note?t(W/2,H-8.4,2.2,v.note.slice(0,120)):''}</svg>`
    return {svg,W,H,scale,ok,parts,holes,warn,face,w,h,S}
  }
  extend('plans','interieur',['Intérieur et façade','building'],{heavy:true,field:'rooms',shape:['view'],change:(k,v)=>{if(k==='view')Object.assign(v,v.view==='facade'?FACE:ROOMS)},
    form:v=>`${select(v,'view','Dessin',[['interieur','Plan d’intérieur'],['facade','Façade']])}${input(v,'nom','Titre','maxlength="80"')}${select(v,'scale','Échelle',[['','Automatique'],...[20,50,100,200,500].map(n=>[n,'1/'+n])])}<label>Date du relevé<input name="day" type="date" value="${esc(v.day||'')}"></label>${input(v,'note','Observation','maxlength="120"')}${area(v,v.view==='facade'?'Première ligne : la façade. Suivantes : les ouvertures. Nom ; Gauche ; Bas ; Largeur ; Hauteur (m)':'Pièces et ouvertures · Nom ; Gauche ; Bas ; Largeur ; Profondeur (m). Mur oblique : Nom ; X ; Y de chaque coin. Mur courbe : ~flèche entre deux coins','rooms',12)}`,
    run(v){
      const r=building(v),total=sum(r.parts,r.S),open=sum(r.holes,r.S)
      return {plots:r.parts.map(p=>({name:p.name,ring:p.ring})),html:warnText([...r.warn,...(r.ok?[]:['Le dessin dépasse la feuille A4 à cette échelle.'])])+`<div class="sv-paper">${r.svg}</div>`+
        facts(r.face?[['Façade brute',nf(total,2)+' m²'],['Ouvertures',nf(open,2)+' m²'],['Façade nette',nf(total-open,2)+' m²'],['Échelle','1/'+r.scale]]:[['Surface intérieure',nf(total,2)+' m²'],['Pièces',r.parts.length],['Emprise',nf(r.w,2)+' × '+nf(r.h,2)+' m'],['Échelle','1/'+r.scale]])+
        table([r.face?'Ouverture':'Pièce','Largeur (m)',r.face?'Hauteur (m)':'Profondeur (m)','Surface (m²)'],(r.face?r.holes:r.parts).map(p=>[esc(p.name),fixed(p.w),fixed(p.h),fixed(r.S(p))]))+note('Mesures intérieures saisies au ruban ou au lasermètre. Pour une pièce à murs obliques ou courbes, largeur et profondeur sont celles de l’emprise ; la surface suit le vrai contour. Ce dessin ne remplace pas un plan d’architecte et ne calcule pas une surface réglementaire.'),
        exports:r.ok?['sheet','pdf','dxf','csv']:['dxf','csv'],csv:[['Nom','Gauche','Bas','Largeur','Hauteur ou profondeur','Surface'],...[...r.parts,...r.holes].map(p=>[p.name,p.x,p.y,p.w,p.h,r.S(p)])],
        does:{sheet:()=>printSheet(v.nom,page_(r.W,r.H)+`body>small:first-child{position:absolute;left:12mm;top:9mm}.sv-sheet{display:block;width:${r.W}mm;height:${r.H-.5}mm}</style>${r.svg}`),
          pdf:async n=>{try{landGrid.download(n+'.pdf',await planPdf.make(document.querySelector('[data-out] .pt-plan'),r.W,r.H,v.nom),'application/pdf')}catch(e){toast(e.message,'error')}},
          dxf:n=>landGrid.download(n+'.dxf',planDxf.export({lines:[...r.parts.map(p=>({layer:'CLOISONS',closed:true,points:p.ring})),...r.holes.map(p=>({layer:'OUVERTURES',closed:true,points:p.ring}))],texts:r.parts.map(p=>({x:p.free?core.centroid(p.ring)[0]:p.x+p.w/2,y:p.free?core.centroid(p.ring)[1]:p.y+p.h/2,h:.2,align:'middle',text:p.name+' · '+fixed(r.S(p))+' m²'}))}),'application/dxf')}}
    }},{view:'interieur',scale:'',day:'',note:'',nom:'Exemple de relevé d’intérieur',rooms:'Séjour ; 0 ; 0 ; 5,20 ; 4,10\nCuisine ; 5,35 ; 0 ; 3,00 ; 4,10\nCouloir ; 0 ; 4,25 ; 8,35 ; 1,20\nChambre 1 ; 0 ; 5,60 ; 4,10 ; 3,60\nChambre 2 ; 4,25 ; 5,60 ; 4,10 ; 3,60\nPorte d’entrée ; 2 ; -0,15 ; 1 ; 0,15\nPorte séjour ; 1 ; 4,10 ; 0,9 ; 0,15\nPorte cuisine ; 6 ; 4,10 ; 0,8 ; 0,15\nPorte chambre 1 ; 1 ; 5,45 ; 0,8 ; 0,15\nPorte chambre 2 ; 5 ; 5,45 ; 0,8 ; 0,15'})
  const ROOMS={...landAtelier.values('interieur')},FACE={nom:'Exemple de façade',rooms:'Façade sur rue ; 0 ; 0 ; 12 ; 6,40\nPorte ; 5,50 ; 0 ; 1 ; 2,20\nFenêtre 1 ; 1,50 ; 1 ; 1,40 ; 1,20\nFenêtre 2 ; 8,80 ; 1 ; 1,40 ; 1,20\nBaie étage ; 4,50 ; 3,80 ; 3 ; 1,80'}
  delete ROOMS.view

  // --- Plan de situation ---------------------------------------------------------------------------------------
  // near · données ouvertes locales ; streets · voies et bâtiments lus à la demande.
  const geo={owner:null,near:new Map(),streets:new Map(),photos:[],plot:null}
  const mine=()=>{if(geo.owner!==sessionUser?.id){geo.owner=sessionUser?.id;geo.near.clear();geo.streets.clear();geo.photos=[];geo.plot=null;Object.assign(dao,blank())}return geo}
  const REACH={2000:600,5000:900,10000:1500,25000:3500,50000:7000}
  async function surroundings(row,scale){
    const key=row.id+':'+scale+':'+row.contour;if(geo.near.has(key))return geo.near.get(key)
    const [lon,lat]=lonlat(landGeo.shape(row).at,30),list=await Promise.all([landRef.load(),landRef.milieu(lon,lat,REACH[scale]),landRef.about()])
    const out={ref:list[0],milieu:list[1],about:list[2]};geo.near.set(key,out);return out
  }
  function situation(row,scale,W=180,H=130){
    const s=landGeo.shape(row),[cx,cy]=s.at,k=1000/scale,at=([x,y])=>[+(W/2+(x-cx)*k).toFixed(2),+(H/2-(y-cy)*k).toFixed(2)],deg=p=>at(core.toUtm(p[0],p[1],30)),d=(l,z)=>'M'+l.map(p=>p.join(' ')).join('L')+(z?'Z':''),half=[W/2/k,H/2/k],view=[cx-half[0],cy-half[1],cx+half[0],cy+half[1]],a=lonlat([view[0],view[1]],30),b=lonlat([view[2],view[3]],30),wgs=[a[0],a[1],b[0],b[1]],out=[],names=[],credit=[]
    const data=geo.near.get(row.id+':'+scale+':'+row.contour),streets=geo.streets.get(row.id),ctx=landGrid.ctx(),used=[],place=(x,y,z,text,cls='')=>{const w=text.length*z*.5,box=[x-w/2,y-z,x+w/2,y];if(x<w/2+1||x>W-w/2-1||y<4||y>H-3||used.some(u=>u[0]<box[2]&&u[2]>box[0]&&u[1]<box[3]&&u[3]>box[1]))return;used.push(box);names.push(`<text x="${x}" y="${y}" font-size="${z}" text-anchor="middle" class="${cls}">${esc(text)}</text>`)}
    const [mx,my]=[W/2,H/2];used.push([mx-4,my-4,mx+4,my+4]);place(mx,my-6,3,String(row.designation).slice(0,40),'main')
    if(data){
      for(const m of data.milieu.filter(m=>m.forme==='Surface').sort((x,y)=>(x.groupe==='eau')-(y.groupe==='eau')))out.push(`<path class="${m.groupe==='eau'?'water':'green'}" fill-rule="evenodd" d="${[m.pts,...m.trous].map(r=>d(r.map(deg),true)).join('')}"/>`)
      for(const m of data.milieu.filter(m=>m.forme==='Ligne'))out.push(`<path class="${m.groupe==='eau'?'river':'net'}" d="${d(m.pts.map(deg))}"/>`)
      for(const z of [...data.ref.communes.flatMap(c=>c.polys.flat().map(r=>({r,box:c.box}))),...data.ref.sp.flatMap(c=>c.rings.map(r=>({r,box:c.box})))])if(landGeo.near(z.box,wgs))out.push(`<path class="town" d="${d(z.r.map(deg),true)}"/>`)
      credit.push(data.ref.limites.attribution,'Lieux et milieu : '+data.about.attribution+', '+data.about.licence+', version '+data.about.version)
    }
    if(streets){
      for(const r of streets.batiments.proches)if(r.pts.length>2)out.push(`<path class="house" d="${d(r.pts.map(deg),true)}"/>`)
      const roads=streets.voies.proches.filter(w=>w.sorte==='road'&&w.pts.length>1),big=w=>/motorway|trunk|primary|secondary/.test(w.classe)?2.2:/tertiary|residential|unclassified/.test(w.classe)?1.3:.7
      out.push(...roads.map(w=>`<path class="case" style="stroke-width:${big(w)+.4}" d="${d(w.pts.map(deg))}"/>`),...roads.map(w=>`<path class="${/Revêtue$/.test(w.surface)?'paved':'road'}" style="stroke-width:${big(w)}" d="${d(w.pts.map(deg))}"/>`))
      const seen=new Set();for(const w of roads)if(w.nom&&!seen.has(w.nom)){const p=w.pts.map(deg),n=names.length;for(const f of [.5,.25,.75])for(let i=1;i<p.length&&names.length===n;i++)place(+(p[i-1][0]+(p[i][0]-p[i-1][0])*f).toFixed(2),+(p[i-1][1]+(p[i][1]-p[i-1][1])*f).toFixed(2),2.1,w.nom.slice(0,40),'way');if(names.length>n)seen.add(w.nom)}
      credit.push('Voies et bâtiments : Overture Maps '+streets.version+', © contributeurs OpenStreetMap, ODbL 1.0')
    }
    for(const z of ctx.rows('zones')){const q=landGeo.shape(z);if(q&&landGeo.near(q.box,view))out.push(`<path class="${/voie|Piste/.test(z.nature)&&q.closed?'zone way':'zone'}" d="${d(q.pts.map(at),q.closed)}"/>`)}
    for(const r of plotRows())if(r.id!==row.id){const q=landGeo.shape(r);if(landGeo.near(q.box,view))out.push(`<path class="plot" d="${d(q.pts.map(at),true)}"/>`)}
    for(const r of ctx.rows('reperes')){const q=landGeo.shape(r);if(!q||!landGeo.near(q.box,view))continue;const [x,y]=at(q.at);out.push(`<circle class="spot" cx="${x}" cy="${y}" r=".9"/>`);place(x,y-1.6,2.1,r.nom.slice(0,40))}
    if(data)for(const l of data.ref.lieux)if(l.lon>wgs[0]&&l.lon<wgs[2]&&l.lat>wgs[1]&&l.lat<wgs[3]){const [x,y]=deg([l.lon,l.lat]);place(x,y,2.4,l.nom,'town')}
    out.push(`<path class="target" d="${d(s.pts.map(at),true)}"/>${Math.sqrt(s.surface)*k<5?`<circle class="ring" cx="${mx}" cy="${my}" r="4"/>`:''}`)
    const bar=[50,100,200,500,1000,2000].filter(n=>n*k<=45).at(-1)||50
    return {credit,svg:`<svg xmlns="http://www.w3.org/2000/svg" class="pt-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Plan de situation à l’échelle 1/${scale}"><style>.pt-map{background:#fdfcf8;font-family:Arial,sans-serif}.pt-map path{fill:none;stroke-linejoin:round;stroke-linecap:round}.pt-map text{fill:#1f2937;paint-order:stroke;stroke:#fff;stroke-width:.6}.pt-map .main{fill:#b91c1c;font-weight:700}.pt-map .water{fill:#bfdff2;stroke:#7bb5d8;stroke-width:.15}.pt-map .green{fill:#dcebd3;stroke:#a9c79a;stroke-width:.12}.pt-map .river{stroke:#5aa3cf;stroke-width:.45}.pt-map .net{stroke:#7e22ce;stroke-width:.25;stroke-dasharray:1.6 .8}.pt-map path.town{stroke:#6b7280;stroke-width:.3;stroke-dasharray:2 1}.pt-map text.town{font-style:italic}.pt-map .house{fill:#d6d3d1;stroke:#a8a29e;stroke-width:.08}.pt-map .case{stroke:#9ca3af}.pt-map .road{stroke:#fff}.pt-map .paved{stroke:#fde68a}.pt-map .plot{stroke:#0f766e;stroke-width:.22}.pt-map .zone{stroke:#a16207;stroke-width:.25;stroke-dasharray:1 .6}.pt-map .way{fill:#f1f5f9}.pt-map text.way{fill:#334155}.pt-map .spot{fill:#1d4ed8}.pt-map .target{fill:#b91c1c;fill-opacity:.35;stroke:#b91c1c;stroke-width:.5}.pt-map .ring{fill:none;stroke:#b91c1c;stroke-width:.5}.pt-map .edge{stroke:#111;stroke-width:.3}</style><clipPath id="ptClip"><rect width="${W}" height="${H}"/></clipPath><g clip-path="url(#ptClip)">${out.join('')}${names.join('')}</g><rect x="2" y="${H-9}" width="${bar*k+20}" height="7" fill="#fff" fill-opacity=".85"/><path class="edge" d="M4 ${H-6.5}v2.5h${bar*k}v-2.5M${W-6} 14V4m-1.8 3.4l1.8-3.6 1.8 3.6"/><text x="${5+bar*k}" y="${H-4}" font-size="2.6">${nf(bar,0)} m</text><text x="${W-6}" y="17.6" font-size="3" text-anchor="middle" font-weight="700">N</text><path class="edge" d="M0 0H${W}V${H}H0Z"/></svg>`}
  }

  // --- Dossier technique, fiche de parcelle et plan de situation -------------------------------------------------
  const paper=(h,b,cls='')=>`<table class="${cls}"><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr>${b.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</table>`
  const shown=x=>x==null||x===''?'—':esc(x)
  // Une photo est réduite pour l’impression ; son empreinte est celle du fichier d’origine, comme au registre des preuves.
  async function photo(file){
    if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error(file.name+' : photo JPEG, PNG ou WebP attendue.')
    if(file.size>25*1024*1024)throw Error(file.name+' : 25 Mo au maximum.')
    const bytes=await file.arrayBuffer(),sha=globalThis.crypto?.subtle?[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join(''):'',image=await createImageBitmap(file),k=Math.min(1,1600/Math.max(image.width,image.height)),c=document.createElement('canvas')
    c.width=Math.max(1,Math.round(image.width*k));c.height=Math.max(1,Math.round(image.height*k));c.getContext('2d').drawImage(image,0,0,c.width,c.height);image.close()
    return {name:file.name,sha,url:c.toDataURL('image/jpeg',.85)}
  }
  const proofOf=(p,row)=>p.sha?landGrid.ctx().rows('preuves').find(x=>x.parcelle===row.id&&String(x.empreinte||'').toLowerCase()===p.sha):null
  function pieces(v,row){
    const ctx=landGrid.ctx(),shape=landGeo.shape(row),ring=shape.pts,S=core.area(ring),record=plansOf(row).find(p=>p.id===+v.record),agency=state.agency[0],owner=(state.contacts||[]).find(c=>c.id===row.proprietaire)?.name||'',money=balance(row),number=record?ctx.get('plans','numero',record):'',draft=!record||record.etat!=='Validé'
    const mark=[draft&&'PROJET',money.total>0&&'NON SOLDÉ',!money.known&&'SOLDE NON CONTRÔLÉ'].filter(Boolean).join(' · '),brand=state.documentSettings?.branding?.logoDataUrl,logo=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(brand||'')?`<img class="logo" src="${brand}" alt="">`:''
    const surveys=ctx.rows('leves').filter(l=>l.parcelle===row.id),name=(k,id)=>{const r=ctx.rows(k).find(x=>x.id===id);return r?r[landSheets.sheets[k].name]:''},where=[row.commune,row.quartier,row.lotissement,row.ilot&&'îlot '+row.ilot,row.lot&&'lot '+row.lot].filter(Boolean).join(' · ')
    const sides=planCore.neighbours(full(),row),map=situation(row,+v.map),photos=geo.photos.map(p=>({...p,proof:proofOf(p,row)}))
    const identity=[['Désignation',shown(row.designation)],['Situation',shown(where)],['Propriétaire ou demandeur',shown(owner)],['Section ou IDUFCI',shown(row.section)],['Titre',shown([row.titre,row.numero].filter(Boolean).join(' · '))],['Surface déclarée',row.surface?nf(row.surface,2)+' m²':'—'],['Surface levée inscrite',row.levee?nf(row.levee,2)+' m²':'—'],['Surface calculée du contour',nf(S,2)+' m² · '+core.contenance(S)],['Position',shape.at&&lonlat(shape.at,30).slice().reverse().map(n=>n.toFixed(6)).join(' ; ')+' (WGS 84)']]
    const sheet_=()=>{const f={...landAtelier.values('dessin'),plot:String(row.id),record:v.record,title:'Extrait topographique',paper:'A4',turn:'portrait',scale:'',status:draft?'projet':'final',step:'',details:'',near:'',ref:'',version:'',author:v.author,licence:v.licence,sign:'non',logo:'oui'};fromPlot(f);return sheet(f)}
    const photoPage=photos.length?`<section class="page"><h2>Photographies</h2><div class="photos">${photos.map((p,i)=>`<figure><img src="${p.url}" alt=""><figcaption><b>Photo ${i+1}</b>${p.proof?` · ${esc(p.proof.objet)} · ${date(p.proof.date)}${p.proof.borne?' · borne '+esc(p.proof.borne):''}<br>Conforme au registre des preuves n° ${p.proof.id}`:' · '+esc(p.name)+'<br>Absente du registre des preuves'}${p.sha?`<br><small>SHA-256 ${p.sha}</small>`:''}</figcaption></figure>`).join('')}</div></section>`:''
    const mapPage=`<section class="page"><h2>Plan de situation</h2><p>${esc(where)} · Échelle 1/${nf(+v.map,0)}</p><div class="map">${map.svg}</div><p><small>${map.credit.length?esc(map.credit.join('. '))+'.':'Fond de carte non chargé.'} Repères et parcelles : registres du cabinet.</small></p></section>`
    const coords=`<section class="page"><h2>Tableau des coordonnées</h2><p>WGS 84 · UTM 30 Nord. Distances dans la projection.</p>${paper(['Borne','X (m)','Y (m)','Vers','Distance (m)','Gisement (gr)'],core.pairs(ring).map(([p,q],i)=>['B'+(i+1),fixed(p[0],3),fixed(p[1],3),'B'+((i+1)%ring.length+1),fixed(core.distance(p,q),3),fixed(core.bearing(p,q),4)]))}<p>Surface : <b>${nf(S,2)} m²</b> · Contenance : <b>${core.contenance(S)}</b> · Périmètre : <b>${nf(core.perimeter(ring),2)} m</b></p></section>`
    const limits=paper(['Côté','Orientation','Longueur (m)','Riverain ou voie'],sides.map(s=>['B'+(s.i+1)+' – B'+((s.i+1)%ring.length+1),s.side,fixed(s.length),shown(s.text)]))
    const list={dossier:['Mémoire technique','Tableau des coordonnées','Extrait topographique','Plan de situation','Procès-verbal de bornage, à signer',...(photos.length?['Photographies']:[])]}
    let body=''
    if(v.kind==='dossier')body=`<section class="page cover">${logo}<p>${esc(agency.name)}${agency.phone?' · '+esc(agency.phone):''}</p><h1>Dossier technique</h1><h2>${esc(row.designation)}</h2><p>${esc(where)}</p><p>${owner?'Demandeur : <b>'+esc(owner)+'</b><br>':''}${number?'Plan n° <b>'+esc(number)+'</b><br>':''}Établi le ${date()}</p><h3>Pièces du dossier</h3><ol>${list.dossier.map(x=>`<li>${x}</li>`).join('')}</ol><p>${v.author?'Dressé par '+esc(v.author):''}${v.licence?' · Agrément '+esc(v.licence):''}</p></section>
      <section class="page"><h2>Mémoire technique</h2><h3>Objet</h3><p class="pre">${esc(v.memo||'À compléter par le géomètre.')}</p><h3>Identification</h3>${paper(['Élément','Valeur'],identity)}<h3>Levés enregistrés</h3>${surveys.length?paper(['Date','Méthode','Système','Instrument','Chef de brigade','Points','État'],surveys.map(l=>[date(l.date),shown(l.methode),shown(l.systeme),shown(name('materiel',l.materiel)),shown(name('personnel',l.chef)),ctx.get('leves','points',l),shown(l.etat)])):'<p>Aucun levé rattaché à cette parcelle dans les registres.</p>'}<h3>Riverains et voies</h3>${limits}<p><small>D’après les parcelles et zones enregistrées. À confirmer sur le terrain.</small></p></section>${coords}
      <section class="page full">${sheet_().svg}</section>${mapPage}<section class="page"><h2>Procès-verbal de bornage</h2><p>Terrain : <b>${esc(row.designation)}</b> · ${esc(where)}${number?'<br>Plan n° '+esc(number):''}</p><p>Le ………………………, à ……… h ………, les personnes ci-dessous ont été invitées à reconnaître les limites décrites au tableau des coordonnées.</p>${paper(['Qualité','Nom','Côté','Pièce présentée','Accord ou réserve','Signature ou empreinte'],[['Propriétaire',shown(owner),'','','',''],...sides.flatMap(s=>s.list.filter(x=>x.kind==='riverain').map(x=>['Riverain',esc(x.name),s.side,'','',''])),['Riverain','','','','',''],['Témoin','','','','',''],['Géomètre',shown(v.author),'','','','']],'sign')}<p>Réserves et observations :</p><div class="blank"></div><p><small>Modèle de travail. Le texte et la procédure doivent être validés par le géomètre-expert.</small></p></section>${photoPage}`
    else if(v.kind==='fiche')body=`<section class="page">${logo}<h1>Fiche d’identification</h1><h2>${esc(row.designation)}</h2><p>${esc(agency.name)} · ${date()}${number?' · Plan n° '+esc(number):''}</p>${photos[0]?`<figure class="lead"><img src="${photos[0].url}" alt=""></figure>`:''}${paper(['Élément','Valeur'],identity)}<h3>Limites</h3>${limits}<div class="map small">${map.svg}</div><p><small>Situation à l’échelle indiquée sur la barre. ${esc(map.credit.join('. '))}</small></p></section>${photoPage}`
    else body=mapPage
    return {body,mark,money,map,photos,row,number}
  }
  const LOOK='@page{size:210mm 297mm;margin:0}body{margin:0;font-family:Arial,sans-serif;font-size:10.5pt}body>small:first-child{display:none}.page{box-sizing:border-box;break-before:page;padding:16mm 15mm;position:relative}.page:first-of-type{break-before:auto}.page.full{padding:0}.page.full .mark{display:none}.page.full .sv-sheet{display:block;width:210mm;height:296mm}.page table{width:100%;border-collapse:collapse;font-size:9pt;margin:3mm 0}.page td,.page th{border:1px solid #94a3b8;padding:1.6mm;text-align:left;vertical-align:top}.sign td{height:16mm}.page h1{font-size:24pt;margin:8mm 0 4mm}.page h2{font-size:15pt}.page h3{font-size:11.5pt;margin:6mm 0 2mm}.cover{min-height:290mm;padding-top:40mm}.logo{max-width:50mm;max-height:26mm}.map svg{display:block;width:180mm;height:130mm}.map.small svg{width:120mm;height:86.7mm}.photos{display:grid;grid-template-columns:1fr 1fr;gap:6mm}.photos figure,.lead{margin:0;break-inside:avoid}.photos img{width:100%;height:62mm;object-fit:contain;background:#f1f5f9}.lead img{max-width:100%;max-height:70mm}.photos figcaption{font-size:8pt;overflow-wrap:anywhere}.blank{border:1px solid #94a3b8;height:35mm}.pre{white-space:pre-line}.stamp{position:fixed;top:44%;left:0;right:0;text-align:center;transform:rotate(-26deg);font:700 40pt Arial;color:#b91c1c;opacity:.13;z-index:3}'
  extend('plans','dossier',['Dossier technique','file'],{heavy:true,plain:true,shape:['plot','kind'],change:(k,v)=>{if(k==='plot'){mine().photos=[];v.record=''}},
    act:{
      photos(v,{run}){
        const i=document.createElement('input');i.type='file';i.accept='image/jpeg,image/png,image/webp';i.multiple=true
        i.onchange=async()=>{const plot=v.plot;try{for(const f of [...i.files]){if(geo.photos.length>=12)throw Error('12 photos au maximum.');const p=await photo(f);if(v.plot!==plot)return;geo.photos.push(p)}}catch(e){toast(e.message,'error')}run()};i.click()
      },
      unphoto(v,{button,run}){geo.photos.splice(+button.dataset.n,1);run()},
      async streets(v,{run,button}){
        const row=linked(v);if(!row)return;button.disabled=true
        try{const [lon,lat]=lonlat(landGeo.shape(row).at,30);geo.streets.set(row.id,await api('land-around?'+new URLSearchParams({lon:lon.toFixed(6),lat:lat.toFixed(6),radius:Math.min(2000,REACH[+v.map])})));toast('Voies et bâtiments ajoutés')}catch(e){toast(e.message,'error')}
        button.disabled=false;if(button.isConnected)run()
      }},
    form:v=>{mine();const row=linked(v);return plotField(v,'Choisir une parcelle')+select(v,'kind','Document',[['dossier','Dossier technique complet'],['fiche','Fiche d’identification'],['situation','Plan de situation']])+select(v,'map','Échelle de situation',[2000,5000,10000,25000,50000].map(n=>[n,'1/'+nf(n,0)]))+(row?`<label class="wide">Plan du registre<select name="record"><option value="">Sans plan enregistré</option>${plansOf(row).map(p=>`<option value="${p.id}" ${p.id===+v.record?'selected':''}>${esc(p.titre+' · '+landGrid.ctx().get('plans','numero',p))}</option>`).join('')}</select></label>`:'')+(v.kind==='situation'?'':input(v,'author','Dressé par','maxlength="60"')+input(v,'licence','N° d’agrément OGE-CI','maxlength="40"'))+(v.kind==='dossier'?area(v,'Objet et méthode du levé, rédigés par le géomètre','memo',6):'')+(row?`<div class="ls-exports wide">${v.kind==='situation'?'':'<button type="button" class="btn" data-do="photos">Ajouter des photos</button>'}<button type="button" class="btn" data-do="streets">Ajouter les voies et bâtiments</button></div>`:'')},
    run(v){
      const row=linked(v);if(!row)return {plots:[],exports:[],html:'<p class="ls-none">Choisissez une parcelle dont le contour est enregistré.</p>'}
      const key=row.id+':'+v.map+':'+row.contour,r=pieces(v,row)
      return {plots:[],exports:['report'],html:warnText([...(r.money.total>0?['Client non soldé : le filigrane reste sur chaque page.']:[]),...(r.money.known?[]:['Votre compte ne voit pas les factures. Le filigrane reste en place.']),...r.photos.filter(p=>!p.proof).slice(0,3).map(p=>p.name+' n’est pas dans le registre des preuves de cette parcelle.')])+`<div class="sv-paper pt-situation">${r.map.svg}</div>${geo.near.has(key)?'':'<p class="ls-note" role="status">Chargement du fond de carte…</p>'}`+facts([['Document',{dossier:'Dossier complet',fiche:'Fiche d’identification',situation:'Plan de situation'}[v.kind]],['Plan n°',esc(r.number||'Sans numéro')],['Photos',r.photos.length],['Filigrane',r.mark||'Aucun']])+
        (r.photos.length&&v.kind!=='situation'?`<ul class="pt-photos">${r.photos.map((p,i)=>`<li><img src="${p.url}" alt=""><span>${esc(p.name)}<small>${p.proof?'Conforme au registre des preuves':'Hors registre'}</small></span><button type="button" class="btn" data-do="unphoto" data-n="${i}">Retirer</button></li>`).join('')}</ul>`:'')+
        note(esc(r.map.credit.join('. ')))+note('Les photos restent sur cet appareil et disparaissent à la fermeture. « Ajouter les voies et bâtiments » fait lire à votre serveur des blocs publics d’Overture Maps de plusieurs kilomètres, sans leur transmettre la position exacte.'),
        does:{report:()=>printSheet((v.kind==='dossier'?'Dossier technique · ':v.kind==='fiche'?'Fiche de parcelle · ':'Plan de situation · ')+row.designation,`<style>${LOOK}</style>${r.mark?`<div class="stamp">${esc(r.mark)}</div>`:''}${pieces(v,row).body}`)}}
    },
    mount(out,v,{run}){const row=linked(v);if(!row)return;const key=row.id+':'+v.map+':'+row.contour;if(geo.near.has(key)||geo.failed===key)return;surroundings(row,+v.map).then(()=>{if(out.isConnected&&landAtelier.values('dossier')===v)run()},e=>{geo.failed=key;const p=out.querySelector('[role=status]');if(p)p.textContent=e.message})}
  },{plot:'',kind:'dossier',map:'10000',record:'',author:'',licence:'',memo:''})

  // --- Dessin DXF ----------------------------------------------------------------------------------------------
  const SAMPLE=()=>({version:'',units:6,skipped:{},curved:false,layers:[],items:[{type:'line',layer:'PARCELLES',closed:true,pts:[[0,0,0],[25,0,0],[25,20,0],[0,20,0]]},{type:'line',layer:'BATI',closed:true,pts:[[4,6,0],[14,6,0],[14,15,0],[4,15,0]]},{type:'circle',layer:'PLANTATIONS',pts:[[20,14,0]],r:1.5},{type:'point',layer:'BORNES',pts:[[0,0,0]]},{type:'point',layer:'BORNES',pts:[[25,0,0]]},{type:'text',layer:'TEXTES',pts:[[12.5,2.5,0]],text:'Exemple',h:1.2,align:'middle'}].map((e,i)=>({id:i+1,...e}))})
  const blank=()=>({doc:null,name:'',sel:new Set(),undo:[],redo:[],mode:'choisir',draft:[],hidden:new Set(),view:null,next:1e6}),dao=blank()
  const SHOWN=6000,KIND={line:'Ligne',point:'Point',circle:'Cercle',arc:'Arc',text:'Texte'}
  const styleOf=e=>{const l=dao.doc.layers.find(x=>x.name===e.layer),s=planDxf.STYLES[e.layer.toUpperCase()];return {color:planDxf.color(e.color||l?.color||s?.[0]||7),weight:(e.weight||l?.weight||s?.[1]||18)/100}}
  const layers=()=>[...new Set([...dao.doc.layers.map(l=>l.name),...dao.doc.items.map(e=>e.layer)])].sort((a,b)=>a.localeCompare(b,'fr'))
  const change=items=>{dao.undo.push(dao.doc.items);if(dao.undo.length>60)dao.undo.shift();dao.redo=[];dao.doc.items=items;const ids=new Set(items.map(e=>e.id));for(const id of dao.sel)if(!ids.has(id))dao.sel.delete(id)}
  function extent(){let b=[Infinity,Infinity,-Infinity,-Infinity];for(const e of dao.doc.items)for(const p of e.pts){const r=e.r||0;b=[Math.min(b[0],p[0]-r),Math.min(b[1],p[1]-r),Math.max(b[2],p[0]+r),Math.max(b[3],p[1]+r)]}return Number.isFinite(b[0])?b:[0,0,10,10]}
  const fit=()=>{const b=extent(),w=Math.max(b[2]-b[0],(b[3]-b[1])*1.4,1)*1.12;dao.view={x:(b[0]+b[2])/2,y:(b[1]+b[3])/2,w}}
  function begin(doc,name){Object.assign(dao,blank(),{doc,name});fit()}
  const W=700,H=500,scaleOf=()=>W/dao.view.w,put=p=>{const k=scaleOf();return [+(W/2+(p[0]-dao.view.x)*k).toFixed(2),+(H/2-(p[1]-dao.view.y)*k).toFixed(2)]},back=(x,y)=>{const k=scaleOf();return [dao.view.x+(x-W/2)/k,dao.view.y-(y-H/2)/k]}
  function draw(){
    const k=scaleOf(),items=dao.doc.items.filter(e=>!dao.hidden.has(e.layer)),out=[]
    for(const e of items.slice(0,SHOWN)){
      const s=styleOf(e),on=dao.sel.has(e.id),look=`style="stroke:${s.color};stroke-width:${Math.max(1,s.weight*3.2).toFixed(1)}"`,q=put(e.pts[0]),r=((e.r||0)*k).toFixed(2);let shape,hit
      if(e.type==='line'){const d='M'+e.pts.map(p=>put(p).join(' ')).join('L')+(e.closed?'Z':'');shape=`<path ${look} d="${d}"/>`;hit=`<path class="hit" d="${d}"/>`}
      else if(e.type==='point'){shape=`<path ${look} d="M${q[0]-4} ${q[1]}h8M${q[0]} ${q[1]-4}v8"/>`;hit=`<circle class="hit fill" cx="${q[0]}" cy="${q[1]}" r="11"/>`}
      else if(e.type==='circle'){shape=`<circle ${look} cx="${q[0]}" cy="${q[1]}" r="${r}"/>`;hit=`<circle class="hit" cx="${q[0]}" cy="${q[1]}" r="${r}"/>`}
      else if(e.type==='arc'){const at=a=>put([e.pts[0][0]+e.r*Math.cos(a*Math.PI/180),e.pts[0][1]+e.r*Math.sin(a*Math.PI/180)]),span=((e.to-e.from)%360+360)%360||360,d=`M${at(e.from).join(' ')}A${r} ${r} 0 ${span>180?1:0} 0 ${at(e.to).join(' ')}`;shape=`<path ${look} d="${d}"/>`;hit=`<path class="hit" d="${d}"/>`}
      else{const z=Math.max(.5,(e.h||1)*k*1.35),more=`x="${q[0]}" y="${q[1]}" font-size="${z.toFixed(1)}" text-anchor="${e.align||'start'}" ${e.rot?`transform="rotate(${-e.rot} ${q[0]} ${q[1]})"`:''}`;shape=`<text ${more} style="fill:${s.color}">${esc(e.text)}</text>`;hit=''}
      out.push(`<g data-e="${e.id}" class="${on?'on':''}">${hit}${shape}</g>`)
    }
    const line=dao.draft.length?`<path class="draft" d="M${dao.draft.map(p=>put(p).join(' ')).join('L')}"/>${dao.draft.map(p=>{const q=put(p);return `<circle class="draft" cx="${q[0]}" cy="${q[1]}" r="4"/>`}).join('')}`:'',unit=10**Math.floor(Math.log10(160/k)),bar=[5,2,1].map(n=>n*unit).find(n=>n*k<=160)
    return out.join('')+line+`<path class="bar" d="M14 ${H-16}v6h${(bar*k).toFixed(1)}v-6"/><text class="bar" x="16" y="${H-20}">${nf(bar,2)} m</text>`
  }
  const about=e=>e.type==='line'?(e.pts.length>2?'Polyligne':'Ligne')+' · '+nf(sum(e.pts.slice(1),(p)=>core.distance(p,e.pts[e.pts.indexOf(p)-1]))+(e.closed?core.distance(e.pts.at(-1),e.pts[0]):0),2)+' m'+(e.closed?' · '+nf(core.area(e.pts),2)+' m²':''):e.type==='text'?'Texte · '+e.text.slice(0,30):KIND[e.type]+(e.r?' · rayon '+nf(e.r,2)+' m':'')
  const shift=(dx,dy)=>change(dao.doc.items.map(e=>dao.sel.has(e.id)?{...e,pts:e.pts.map(p=>[p[0]+dx,p[1]+dy,p[2]||0])}:e))
  const newItem=(e,v)=>{const id=dao.next++;change([...dao.doc.items,{id,layer:planDxf.layerName(v.layer||'0'),color:null,weight:null,...e}]);dao.sel=new Set([id])}
  const need=()=>{if(dao.sel.size)return true;toast('Sélectionnez d’abord un élément.','error');return false}
  function points(v){const p=core.readPoints(v.coords||'');return p.map(q=>[q.x,q.y,q.z||0])}
  extend('plans','dao',['Dessin DXF','pin'],{
    async load(file,v){
      mine();if(/\.dwg$/i.test(file.name))throw Error('Le format DWG n’est pas pris en charge. Enregistrez le dessin en DXF.')
      if(!/\.dxf$/i.test(file.name))throw Error('Choisissez un fichier DXF.')
      if(file.size>25*1024*1024)throw Error('Fichier DXF de 25 Mo au maximum.')
      const doc=planDxf.parse(dxfBinary.text(new Uint8Array(await file.arrayBuffer())));begin(doc,file.name);v.file=file.name;return accord(doc.items.length,'élément(s) lu(s)')
    },
    act:{
      mode(v,{button,run}){dao.mode=button.dataset.n;dao.draft=[];run()},
      zoom(v,{button,run}){dao.view.w*=button.dataset.n==='1'?.7:1/.7;run()},fit(v,{run}){fit();run()},
      undo(v,{run}){if(!dao.undo.length)return toast('Rien à annuler.');dao.redo.push(dao.doc.items);dao.doc.items=dao.undo.pop();dao.sel.clear();run()},
      redo(v,{run}){if(!dao.redo.length)return toast('Rien à rétablir.');dao.undo.push(dao.doc.items);dao.doc.items=dao.redo.pop();dao.sel.clear();run()},
      remove(v,{run}){if(!need())return;const n=dao.sel.size;change(dao.doc.items.filter(e=>!dao.sel.has(e.id)));run();toast(accord(n,'élément(s) supprimé(s)'))},
      move(v,{run}){if(!need())return;try{const dx=opt(v.dx)??0,dy=opt(v.dy)??0;if(!dx&&!dy)throw Error('Indiquez un déplacement en X ou en Y.');shift(dx,dy);run()}catch(e){toast(e.message,'error')}},
      layer(v,{run}){if(!need())return;const l=planDxf.layerName(v.layer);change(dao.doc.items.map(e=>dao.sel.has(e.id)?{...e,layer:l,color:null,weight:null}:e));run();toast('Calque '+l+' appliqué')},
      add(v,{button,run}){
        try{const kind=button.dataset.n
          if(kind==='text'){const [p]=points(v);if(!String(v.text||'').trim())throw Error('Saisissez le texte à placer.');newItem({type:'text',pts:[p],text:v.text.trim(),h:opt(v.height)||1},v)}
          else if(kind==='point')for(const p of points(v))newItem({type:'point',pts:[p]},v)
          else{const pts=points(v);if(pts.length<(kind==='closed'?3:2))throw Error(kind==='closed'?'Trois points au moins.':'Deux points au moins.');newItem({type:'line',pts,closed:kind==='closed'},v)}
          run()
        }catch(e){toast(e.message,'error')}
      },
      done(v,{button,run}){const pts=dao.draft,closed=button.dataset.n==='1';if(pts.length<(closed?3:2))return toast('Placez d’abord les points sur le dessin.','error');newItem({type:'line',pts,closed},v);dao.draft=[];run()},
      hide(v,{button,run}){const l=button.dataset.n;dao.hidden.has(l)?dao.hidden.delete(l):dao.hidden.add(l);for(const e of dao.doc.items)if(dao.hidden.has(e.layer))dao.sel.delete(e.id);run()},
      none(v,{run}){dao.sel.clear();dao.draft=[];run()}},
    form:v=>{mine();if(!dao.doc||v.file==='')if(dao.name!=='exemple'||!dao.doc)begin(SAMPLE(),'exemple');return `<label class="wide">Calque des éléments<input name="layer" list="ptLayers" maxlength="60" value="${esc(v.layer)}"><datalist id="ptLayers">${layers().map(l=>`<option value="${esc(l)}">`).join('')}</datalist></label>${input(v,'dx','Déplacer en X (m)')}${input(v,'dy','Déplacer en Y (m)')}<div class="ls-exports wide"><button type="button" class="btn" data-do="move">Déplacer la sélection</button><button type="button" class="btn" data-do="layer">Changer de calque</button><button type="button" class="btn" data-do="remove">Supprimer la sélection</button></div>${area(v,'Coordonnées à ajouter · X ; Y, un point par ligne','coords',4)}${input(v,'text','Texte à placer au premier point','maxlength="200"')}${input(v,'height','Hauteur du texte (m)')}<div class="ls-exports wide">${[['line','Ajouter une ligne'],['closed','Ajouter un contour'],['point','Ajouter les points'],['text','Ajouter le texte']].map(([n,t])=>`<button type="button" class="btn" data-do="add" data-n="${n}">${t}</button>`).join('')}</div>`},
    run(v){
      const doc=dao.doc,visible=doc.items.filter(e=>!dao.hidden.has(e.layer)),lost=Object.entries(doc.skipped),chosen=doc.items.filter(e=>dao.sel.has(e.id)),list=visible.slice(0,400)
      return {plots:[],exports:['dxf'],does:{dxf:()=>landGrid.download((dao.name==='exemple'?'dessin':dao.name.replace(/\.dxf$/i,''))+'-modifie.dxf',planDxf.write({items:doc.items,layers:doc.layers,units:doc.units||6}),'application/dxf')},
        html:warnText([...(lost.length?['Éléments non repris, absents du fichier exporté : '+lost.map(([k,n])=>n+' '+k).join(', ')+'. Gardez votre fichier d’origine.']:[]),...(visible.length>SHOWN?['Affichage limité à '+nf(SHOWN,0)+' éléments sur '+nf(visible.length,0)+'. L’export contient tout.']:[]),...(doc.units&&doc.units!==6?['Le fichier n’est pas en mètres. Les longueurs affichées sont dans l’unité du fichier.']:[])])+
        `<div class="pt-bar" role="toolbar" aria-label="Outils de dessin">${[['choisir','Sélectionner'],['ligne','Tracer'],['deplacer','Déplacer la vue']].map(([k,n])=>`<button type="button" class="btn" data-do="mode" data-n="${k}" aria-pressed="${dao.mode===k}">${n}</button>`).join('')}<button type="button" class="btn" data-do="zoom" data-n="1">Agrandir</button><button type="button" class="btn" data-do="zoom" data-n="0">Réduire</button><button type="button" class="btn" data-do="fit">Voir tout</button><button type="button" class="btn" data-do="undo" ${dao.undo.length?'':'disabled'}>Annuler</button><button type="button" class="btn" data-do="redo" ${dao.redo.length?'':'disabled'}>Rétablir</button></div>
        <svg class="pt-dao ${dao.mode}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dessin ${esc(dao.name)}">${draw()}</svg>${dao.mode==='ligne'?`<div class="ls-exports"><button type="button" class="btn primary" data-do="done" data-n="0">Terminer la ligne</button><button type="button" class="btn" data-do="done" data-n="1">Fermer le contour</button><button type="button" class="btn" data-do="none">Abandonner le tracé</button></div>`:''}
        ${facts([['Fichier',esc(dao.name==='exemple'?'Exemple':dao.name)],['Éléments',nf(doc.items.length,0)],['Calques',layers().length],['Sélection',chosen.length===1?esc(about(chosen[0])):accord(chosen.length,'élément(s)')]])}
        <label class="pt-list">Éléments${visible.length>list.length?' · 400 premiers':''}<select multiple size="7" data-pick aria-describedby="ptHelp">${list.map(e=>`<option value="${e.id}" ${dao.sel.has(e.id)?'selected':''}>${esc(e.layer+' · '+about(e))}</option>`).join('')}</select></label>
        <div class="pt-layers" role="group" aria-label="Calques affichés">${layers().slice(0,80).map(l=>`<button type="button" data-do="hide" data-n="${esc(l)}" aria-pressed="${!dao.hidden.has(l)}"><i style="background:${planDxf.color(doc.layers.find(x=>x.name===l)?.color||planDxf.STYLES[l.toUpperCase()]?.[0]||7)}"></i>${esc(l)}</button>`).join('')}</div><p class="ls-note" id="ptHelp">Touchez un élément pour le sélectionner, puis glissez-le. Au clavier, choisissez-le dans la liste et saisissez le déplacement. Le tracé s’accroche aux sommets proches. Les calques masqués restent dans l’export. ${doc.curved?'Les courbes, ellipses et arcs déformés sont convertis en cordes. ':''}${doc.simplified?.HATCH?'Les hachures sont reprises par leur contour, sans motif. ':''}${doc.simplified?.DIMENSION?'Les cotes sont reprises en traits et en textes : leur valeur ne suit plus le dessin. ':''}Format DXF AutoCAD 2000, avec calques, couleurs et épaisseurs. Le DWG n’est pas pris en charge.</p>`}
    },
    mount(out,v,{run}){
      const svg=out.querySelector('.pt-dao'),pick=out.querySelector('[data-pick]')
      pick.onchange=()=>{const at=pick.scrollTop;dao.sel=new Set([...pick.selectedOptions].map(o=>+o.value));run();const n=out.querySelector('[data-pick]');n.focus();n.scrollTop=at}
      const where=e=>{const r=svg.getBoundingClientRect();return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height]}
      const snap=p=>{let best=null,d=12/scaleOf();for(const e of dao.doc.items)if(!dao.hidden.has(e.layer))for(const q of e.pts){const x=Math.hypot(q[0]-p[0],q[1]-p[1]);if(x<d){d=x;best=q}}return best?[...best]:[Math.round(p[0]*1000)/1000,Math.round(p[1]*1000)/1000,0]}
      svg.onwheel=e=>{e.preventDefault();const a=where(e),p=back(...a);dao.view.w*=e.deltaY<0?.85:1/.85;const q=back(...a);dao.view.x+=p[0]-q[0];dao.view.y+=p[1]-q[1];svg.innerHTML=draw()}
      svg.onpointerdown=e=>{
        if(e.button)return
        const start=where(e),from=back(...start),id=+e.target.closest('[data-e]')?.dataset.e||0
        if(dao.mode==='ligne'){dao.draft.push(snap(from));svg.innerHTML=draw();return}
        const pan=dao.mode==='deplacer',keep=[...dao.sel],view={...dao.view};let moved=false
        if(!pan){if(!id){if(!e.shiftKey)dao.sel.clear()}else if(e.shiftKey)dao.sel.has(id)?dao.sel.delete(id):dao.sel.add(id);else if(!dao.sel.has(id))dao.sel=new Set([id])}
        svg.setPointerCapture(e.pointerId)
        svg.onpointermove=m=>{
          const at=where(m);if(!moved&&Math.hypot(at[0]-start[0],at[1]-start[1])<5)return;moved=true
          if(pan){const k=W/view.w;dao.view.x=view.x-(at[0]-start[0])/k;dao.view.y=view.y+(at[1]-start[1])/k;svg.innerHTML=draw()}
          else if(id)for(const g of svg.querySelectorAll('[data-e]'))if(dao.sel.has(+g.dataset.e))g.setAttribute('transform',`translate(${at[0]-start[0]} ${at[1]-start[1]})`)
        }
        const end=u=>{svg.onpointermove=svg.onpointerup=svg.onpointercancel=null;if(u.type==='pointerup'&&moved&&!pan&&id){const p=back(...where(u)),q=x=>Math.round(x*1000)/1000;shift(q(p[0]-from[0]),q(p[1]-from[1]))}if(moved||!pan&&(keep.length!==dao.sel.size||keep.some(x=>!dao.sel.has(x)))||id)run()}
        svg.onpointerup=svg.onpointercancel=end
      }
    }
  },{file:'',layer:'PARCELLES',dx:'',dy:'',coords:'',text:'',height:'1'})
})()
