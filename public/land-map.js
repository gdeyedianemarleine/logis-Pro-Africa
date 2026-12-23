// Carte foncière · terrains, zones, repères, mesures, proximité, guidage et exports. Fond de rue facultatif.
;(()=>{
  const geo=landGeo,nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const far=m=>m>=1000?nf(m/1000,2)+' km':nf(m,m<20?1:0)+' m'
  const can=(sheet,perm='read')=>landSheets.right(sheet,sessionUser,perm)
  const first=()=>({view:null,sel:null,mode:'voir',pts:[],base:false,color:'risque',hide:{limites:true,lieux:true},filter:{q:'',area:'',price:'',nature:'',radius:'1000',side:''},me:null})
  let m=first(),watch=null,sizes=null,root=null,svg=null
  const steps=['#cfe8e1','#8fcdbd','#4aa892','#1b7f6b','#0b5344']

  // --- Projection Mercator ------------------------------------------------------
  const px=([lon,lat],z)=>{const n=256*2**z,s=Math.sin(lat*Math.PI/180);return [(lon+180)/360*n,(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n]}
  const ll=([x,y],z)=>{const n=256*2**z;return [x/n*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI]}
  const size=()=>[Math.max(280,svg.clientWidth),Math.max(260,svg.clientHeight)]
  const origin=()=>{const [w,h]=size(),c=px(m.view.at,m.view.z);return [c[0]-w/2,c[1]-h/2]}
  const screen=p=>{const o=origin(),q=px(p,m.view.z);return [q[0]-o[0],q[1]-o[1]]}
  const world=([x,y])=>{const o=origin();return ll([x+o[0],y+o[1]],m.view.z)}
  const utm=p=>landCore.toUtm(p[0],p[1],30)
  const lines=new WeakMap()
  const ring=s=>{if(!lines.has(s))lines.set(s,s.pts.map(geo.lonlat));return lines.get(s)}
  function fit(points){
    if(!points.length)return m.view={at:[-3.98,5.34],z:11}
    const b=geo.bbox(points),[w,h]=svg?size():[800,480]
    let z=19
    for(;z>6;z--){const p=px([b[0],b[1]],z),q=px([b[2],b[3]],z);if(Math.abs(q[0]-p[0])<w-90&&Math.abs(q[1]-p[1])<h-90)break}
    m.view={at:[(b[0]+b[2])/2,(b[1]+b[3])/2],z:Math.min(z,18)}
  }

  // --- Données ------------------------------------------------------------------
  // Façade saisie sur la fiche, sinon côté qui longe une voie enregistrée.
  function fronts(ctx,r,side){const x=planCore.facade(ctx,r,[],true);return side==='Angle'?x.corner:x.side===side}
  function plots(ctx){
    const f=m.filter,q=landSheets.plain(f.q),near=f.nature?ctx.rows('reperes').concat(ctx.rows('zones')).filter(r=>r.nature===f.nature).map(geo.shape).filter(Boolean):null
    const min=parseFloat(String(f.area).replace(/\s/g,'').replace(',','.'))||0,max=parseFloat(String(f.price).replace(/\s/g,'').replace(',','.'))||0,radius=+f.radius
    return ctx.rows('parcelles').map(r=>({r,s:geo.shape(r)})).filter(({r,s})=>s&&
      (!q||landSheets.plain([r.designation,r.commune,r.quartier,r.lotissement,r.ilot&&'ilot '+r.ilot,r.lot&&'lot '+r.lot,r.section,r.numero].filter(Boolean).join(' ')).includes(q))&&
      (!min||(r.levee||r.surface||0)>=min)&&(!max||r.prix&&r.prix<=max)&&(!near||near.some(t=>geo.gap(s,t)<=radius))&&(!f.side||fronts(ctx,r,f.side)))
  }
  const tone=(ctx,r)=>{const n=ctx.risk(r).score;return n>=50||geo.spatial(ctx).get(r.id)?.some(x=>x.tone==='danger')?'danger':n>=20?'warn':'ok'}
  // Vue 360° de la parcelle ou du lot du stock qui lui correspond.
  const tour=(ctx,row)=>window.landPano?.has(ctx,row.id,geo.match({ctx,lots:state.lots,developments:state.developments},'parcelles',row)?.id)
  const unit=r=>r.prix&&(r.levee||r.surface)?Math.round(r.prix/(r.levee||r.surface)):null
  function classes(list){
    const v=list.map(x=>unit(x.r)).filter(Boolean).sort((a,b)=>a-b)
    return v.length?[...new Set([.2,.4,.6,.8].map(q=>v[Math.min(v.length-1,Math.floor(q*v.length))]))]:[]
  }

  // --- Dessin -------------------------------------------------------------------
  const path=(pts,closed)=>'M'+pts.map(p=>screen(p).map(n=>n.toFixed(1)).join(' ')).join('L')+(closed?'Z':'')
  // Limites ouvertes et villages · affichés à la demande, sous les terrains, jamais modifiables.
  let borders=null
  function limits(){
    const d=landRef.data
    if(!d||m.hide.limites)return []
    if(borders?.from!==d){
      const around=d.arcs.map(()=>[])
      d.limites.sousPrefectures.forEach(([,region,rings])=>rings.flat().forEach(n=>around[n<0?~n:n].push(region)))
      borders={from:d,list:d.arcs.map((pts,i)=>({pts,box:landRef.box(pts),major:around[i].length<2||around[i][0]!==around[i][1]}))}
    }
    return borders.list
  }
  function reference(view,label){
    const d=landRef.data,z=m.view.z,wide=[view[0]-.05,view[1]-.05,view[2]+.05,view[3]+.05]
    if(!d)return ''
    const seen=limits().filter(a=>(a.major||z>=8)&&geo.near(a.box,wide)),way=list=>list.map(a=>path(a.pts)).join('')
    const areas=!m.hide.limites&&z>=8.5?d.sp.filter(s=>geo.near(s.box,view)):[]
    const communes=m.hide.limites||z<10?[]:d.communes.filter(c=>geo.near(c.box,view))
    const places=m.hide.lieux||z<9?[]:d.lieux.filter(l=>l.lon>=view[0]&&l.lon<=view[2]&&l.lat>=view[1]&&l.lat<=view[3]&&z>=({Ville:0,'Petite ville':0,Village:11,Quartier:13}[l.type]??12)).slice(0,400)
    return `<g class="ref" aria-hidden="true"><path d="${way(seen.filter(a=>!a.major))}"/><path class="major" d="${way(seen.filter(a=>a.major))}"/><path class="town" d="${communes.flatMap(c=>c.polys.flat()).map(r=>path(r,true)).join('')}"/>
      ${places.map(l=>{const [x,y]=screen([l.lon,l.lat]);return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`+label([l.lon,l.lat],l.nom)}).join('')}
      ${[...communes,...areas].map(s=>{const at=[(Math.max(s.box[0],view[0])+Math.min(s.box[2],view[2]))/2,(Math.max(s.box[1],view[1])+Math.min(s.box[3],view[3]))/2],own=s.polys?s.polys.some(r=>landRef.inPoly(at,r)):landRef.inPoly(at,s.rings);return own?label(at,(s.polys?'Commune · ':'S/P ')+s.nom):''}).join('')}</g>`
  }
  function draw(){
    if(!svg?.isConnected)return
    const ctx=landGrid.ctx(),[w,h]=size(),list=plots(ctx),cut=m.color==='prix'?classes(list):[],view=[...world([0,h]),...world([w,0])]
    const seen=s=>{const pts=ring(s);return geo.near(geo.bbox(pts),view,.002)}
    const names=[],label=(p,text)=>{const [x,y]=screen(p),t=text.length>26?text.slice(0,25)+'…':text,wide=t.length*6.6+10;if(names.some(n=>Math.abs(n[1]-y)<15&&x<n[0]+n[2]&&n[0]<x+wide))return '';names.push([x,y,wide]);return `<text x="${(x+9).toFixed(1)}" y="${(y+4).toFixed(1)}">${esc(t)}</text>`}
    svg.setAttribute('viewBox','0 0 '+w+' '+h)
    const plain=(m.hide.zones?'':ctx.rows('zones').map(r=>[r,geo.shape(r)]).filter(x=>x[1]&&seen(x[1])).map(([r,s])=>`<path class="zone ${geo.HOLDS.includes(r.nature)?'hold':''} ${s.closed?'':'line'}" data-zone="${r.id}" d="${path(ring(s),s.closed)}"><title>${esc(r.nature+' · '+r.nom)}</title></path>`).join(''))+
      list.filter(x=>seen(x.s)).map(({r,s})=>{const price=unit(r),fill=m.color==='prix'?price?steps[cut.filter(c=>price>c).length]:'#94a3b8':'',c=m.color==='prix'?'':tone(ctx,r),on=m.sel===r.id,at=s.closed?geo.lonlat(landCore.centroid(s.pts)):ring(s)[0],[x,y]=screen(at),tiny=s.closed&&(()=>{const b=geo.bbox(ring(s).map(screen));return Math.max(b[2]-b[0],b[3]-b[1])<14})()
        return `<g class="plot ${c} ${on?'on':''}" data-plot="${r.id}" tabindex="0" role="button" aria-label="${esc(r.designation)}" ${fill?`style="--fill:${fill}"`:''}><title>${esc(r.designation)}${price?' · '+nf(price)+' FCFA/m²':''}</title>${s.closed&&!tiny?`<path d="${path(ring(s),true)}"/>`:`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${on?9:7}"/>`}${label(at,r.designation)}</g>`}).join('')+
      (m.hide.reperes?'':ctx.rows('reperes').map(r=>[r,geo.shape(r)]).filter(x=>x[1]&&seen(x[1])).map(([r,s])=>{const p=ring(s)[0],[x,y]=screen(p);return `<g class="spot"><title>${esc(r.nature+' · '+r.nom)}</title><rect x="${(x-5).toFixed(1)}" y="${(y-5).toFixed(1)}" width="10" height="10" transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})"/>${label(p,r.nom)}</g>`}).join(''))+
      (m.pts.length?`<g class="ruler"><path d="${path(m.pts,m.pts.length>2&&m.mode==='mesure')}"/>${m.pts.map(p=>{const [x,y]=screen(p);return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/>`}).join('')}</g>`:'')+
      (m.me?(()=>{const [x,y]=screen(m.me.at),edge=screen([m.me.at[0],m.me.at[1]+m.me.accuracy/111000]);return `<g class="me"><circle class="halo" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.max(8,y-edge[1]).toFixed(1)}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/></g>`})():'')
    // Les noms de vos terrains sont placés d’abord, ceux du référentiel occupent la place restante.
    svg.innerHTML=reference(view,label)+plain
    tiles(w,h)
    const meters=156543.03*Math.cos(m.view.at[1]*Math.PI/180)/2**m.view.z,base=10**Math.floor(Math.log10(110*meters)),bar=[5,2,1].map(n=>n*base).find(n=>n/meters<=110)||base
    root.querySelector('[data-scale]').innerHTML=`<i style="width:${(bar/meters).toFixed(0)}px"></i>${far(bar)}`
    root.querySelector('[data-legend]').innerHTML=m.color==='prix'?(cut.length?`<span>Prix au m²</span>${[...cut,Infinity].map((c,i)=>`<span><i style="background:${steps[i]}"></i>${i===0?'jusqu’à '+nf(c):c===Infinity?'plus de '+nf(cut.at(-1)):nf(cut[i-1])+' à '+nf(c)}</span>`).join('')}<span><i style="background:#94a3b8"></i>Sans prix</span>`:'<span>Aucun prix renseigné</span>'):'<span><i class="ok"></i>Sécurisé</span><span><i class="warn"></i>À vérifier</span><span><i class="danger"></i>À corriger ou litigieux</span><span><i class="zone"></i>Zone ou servitude</span><span><i class="hold"></i>Limite de référence</span><span><i class="spot"></i>Repère</span>'
    if(landRef.data&&!(m.hide.limites&&m.hide.lieux))root.querySelector('[data-legend]').innerHTML+=(m.hide.limites?'':'<span><i class="major"></i>Région</span><span><i class="minor"></i>Sous-préfecture</span><span><i class="town"></i>Commune d’Abidjan</span>')+'<span class="lma-src">'+esc([m.hide.limites?'':landRef.data.limites.attribution+'. Tracés simplifiés à '+landRef.data.limites.tolerance+' m',m.hide.limites&&m.hide.lieux?'':'Communes et lieux : '+landRef.data.source.attribution+', ODbL 1.0, '+landRef.data.source.version].filter(Boolean).join('. '))+'. Sans valeur officielle.</span>'
    root.querySelector('[data-count]').textContent=accord(list.length,'terrain(s) localisé(s)')
    root.querySelector('[data-results]').innerHTML=list.slice(0,60).map(({r})=>`<button type="button" data-pick="${r.id}" aria-pressed="${m.sel===r.id}"><b>${esc(r.designation)}</b><small>${esc([r.commune,r.levee||r.surface?nf(r.levee||r.surface)+' m²':'',r.prix?nf(r.prix)+' FCFA':''].filter(Boolean).join(' · '))}</small></button>`).join('')||'<p class="ls-none">Aucun terrain localisé ne correspond.</p>'
    panel(ctx)
  }
  function tiles(w,h){
    const box=root.querySelector('[data-tiles]')
    if(!m.base){box.innerHTML='';return}
    const z=Math.max(3,Math.min(19,Math.round(m.view.z))),k=2**(m.view.z-z),c=px(m.view.at,z),left=c[0]-w/2/k,top=c[1]-h/2/k,keep=new Set()
    for(let x=Math.floor(left/256);x*256<left+w/k;x++)for(let y=Math.floor(top/256);y*256<top+h/k;y++){
      if(x<0||y<0||x>=2**z||y>=2**z)continue
      const id=z+'/'+x+'/'+y;keep.add(id)
      let img=box.querySelector('[data-tile="'+id+'"]')
      if(!img){img=new Image();img.alt='';img.dataset.tile=id;img.referrerPolicy='strict-origin-when-cross-origin';img.onerror=()=>{img.remove();root.querySelector('[data-base-note]').textContent='Fond de carte indisponible. La carte locale reste utilisable.'};img.src='https://tile.openstreetmap.org/'+id+'.png';box.append(img)}
      img.style.cssText=`left:${((x*256-left)*k).toFixed(1)}px;top:${((y*256-top)*k).toFixed(1)}px;width:${(256*k+.5).toFixed(1)}px;height:${(256*k+.5).toFixed(1)}px`
    }
    for(const img of box.querySelectorAll('img'))if(!keep.has(img.dataset.tile))img.remove()
  }

  // --- Panneau --------------------------------------------------------------------
  const compass=g=>['nord','nord-est','est','sud-est','sud','sud-ouest','ouest','nord-ouest'][Math.round(g/50)%8]
  function measure(){
    const p=m.pts.map(utm),open=p.slice(1).reduce((n,q,i)=>n+landCore.distance(p[i],q),0)
    if(p.length<2)return null
    // Le facteur d’échelle UTM est retiré pour donner une distance au sol.
    const k=.9996*(1+((p[0][0]-500000)/6371000)**2/2),bad=p.length>2?landCore.defects(p):[]
    return {open:open/k,closed:p.length>2?landCore.perimeter(p)/k:null,area:p.length>2&&!bad.length?landCore.area(p)/k/k:null,bad,bearing:landCore.bearing(p.at(-2),p.at(-1)),last:landCore.distance(p.at(-2),p.at(-1))/k}
  }
  function panel(ctx){
    const box=root.querySelector('[data-panel]'),facts=list=>`<dl class="ls-facts">${list.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`
    if(m.mode==='mesure'){
      const x=measure()
      box.innerHTML=`<header><h2>Mesure</h2><small>${accord(m.pts.length,'point(s)')}</small></header>${x?facts([['Dernier côté',far(x.last)],['Gisement',nf(x.bearing,1)+' gr'],['Longueur',far(x.open)],...(x.area?[['Périmètre',far(x.closed)],['Surface',nf(x.area,1)+' m²'],['Contenance',landCore.contenance(x.area)]]:[])]):'<p class="ls-none">Touchez la carte pour poser des points. Ils s’accrochent aux sommets proches.</p>'}${x?.bad.length?`<p class="ls-warn">${icon('alert',16)} Le tracé se coupe ou se répète.</p>`:''}
        <div class="lma-acts"><button type="button" class="btn" data-undo ${m.pts.length?'':'disabled'}>Retirer le dernier</button><button type="button" class="btn" data-clear ${m.pts.length?'':'disabled'}>Effacer</button>${x?.area&&can('parcelles','write')?'<button type="button" class="btn primary" data-save="parcelles">Créer une parcelle</button>':''}${x&&!x.bad.length&&can('zones','write')?'<button type="button" class="btn" data-save="zones">Créer une zone</button>':''}</div><p class="ls-note">Mesure indicative sur la carte. Elle ne remplace pas un levé.</p>`
      return
    }
    const row=m.sel&&ctx.rows('parcelles').find(r=>r.id===m.sel),s=row&&geo.shape(row)
    if(!s){box.innerHTML='<header><h2>Détail</h2></header><p class="ls-none">Choisissez un terrain sur la carte ou dans la liste.</p>';return}
    const at=geo.lonlat(s.at),around=geo.nearby(ctx,s).slice(0,8),issues=(geo.spatial(ctx).get(row.id)||[]).filter(x=>x.tone==='danger')
    const goals=[['Centre',s.closed?landCore.centroid(s.pts):s.at],...(s.closed?s.pts.map((p,i)=>['S'+(i+1),p]):[])],goal=goals[Math.min(m.goal||0,goals.length-1)]
    const me=m.me&&utm(m.me.at),b=me&&landCore.bearing(me,goal[1]),d=me&&landCore.distance(me,goal[1])
    box.innerHTML=`<header><h2>${esc(row.designation)}</h2></header>${facts([['Position',at[1].toFixed(6)+', '+at[0].toFixed(6)],['Surface',row.levee||row.surface?nf(row.levee||row.surface,1)+' m²':'—'],...(unit(row)?[['Prix au m²',nf(unit(row))+' FCFA']]:[])])}
      ${issues.map(x=>`<p class="ls-warn">${icon('alert',16)} ${esc(x.title+' · '+x.detail)}</p>`).join('')}
      <div class="lma-acts"><button type="button" class="btn primary" data-check>Contrôle cadastral</button><button type="button" class="btn" data-around>Environnement</button><button type="button" class="btn" data-edit>Modifier</button>${tour(ctx,row)?'<button type="button" class="btn" data-tour>Visite 360°</button>':''}<a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=${at[1].toFixed(6)},${at[0].toFixed(6)}">Itinéraire</a><a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/@?api=1&map_action=map&center=${at[1].toFixed(6)},${at[0].toFixed(6)}&zoom=18&basemap=satellite">Vue satellite</a></div>
      <h3>Guidage</h3><div class="lma-guide"><label>Aller vers<select data-goal>${goals.map(([n],i)=>`<option value="${i}" ${i===(m.goal||0)?'selected':''}>${n}</option>`).join('')}</select></label>${me?`<div class="lma-arrow"><svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true"><path d="M20 4 30 34 20 28 10 34Z" transform="rotate(${(b*.9).toFixed(0)} 20 20)"/></svg><p role="status"><strong>${far(d)}</strong> vers le ${compass(b)}<small>Position à ± ${nf(m.me.accuracy)} m${m.me.accuracy>d?' · vous êtes dans la marge du GPS':''}</small></p></div>`:'<p class="ls-none">Activez « Ma position » pour connaître la distance et la direction.</p>'}</div>
      <h3>À proximité</h3>${around.length?`<ul class="lpi-mini">${around.map(x=>`<li><span><b>${esc(x.row.nature)}</b><small>${esc(x.row.nom)}</small></span><strong>${x.d?far(x.d):'Sur place'}</strong></li>`).join('')}</ul><p class="ls-note">Distances à vol d’oiseau, d’après vos repères et zones.</p>`:'<p class="ls-none">Aucun repère enregistré à moins de 20 km.</p>'}`
  }

  // --- Page -------------------------------------------------------------------------
  function render(){
    const ctx=landGrid.ctx(),natures=[...new Set(ctx.rows('reperes').concat(ctx.rows('zones')).map(r=>r.nature).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr')),f=m.filter
    if(f.nature&&!natures.includes(f.nature))f.nature=''
    el('content').innerHTML=`<section class="ls lpi lma">
      <div class="lpi-bar"><label class="tb-search">${icon('search',16)}<input type="search" data-f="q" aria-label="Rechercher un terrain" placeholder="Lot, îlot, lotissement, titre" value="${esc(f.q)}"></label>
        <button type="button" class="btn" data-mode aria-pressed="${m.mode==='mesure'}">${icon('edit',16)} Mesurer</button><button type="button" class="btn" data-me aria-pressed="${watch!==null}">${icon('pin',16)} Ma position</button><button type="button" class="btn" data-fit>${icon('map',16)} Tout voir</button>
        ${canExport()?`<label class="lma-export">Exporter<select data-export><option value="">Choisir…</option><option value="geojson">GeoJSON</option><option value="kml">KML · Google Earth</option></select></label>`:''}${can('zones','write')?`<button type="button" class="btn" data-import>${icon('up',16)} Importer</button>`:''}</div>
      <details class="ls-panel lma-filters" ${m.more?'open':''}><summary>Filtres et affichage</summary><div class="ls-fields">
        <label>Surface minimale (m²)<input data-f="area" inputmode="decimal" value="${esc(f.area)}"></label><label>Prix maximal (FCFA)<input data-f="price" inputmode="numeric" value="${esc(f.price)}"></label>
        <label>Proche de<select data-f="nature"><option value="">Peu importe</option>${natures.map(n=>`<option ${n===f.nature?'selected':''}>${esc(n)}</option>`).join('')}</select></label><label>Dans un rayon de<select data-f="radius">${[[250,'250 m'],[500,'500 m'],[1000,'1 km'],[2000,'2 km'],[5000,'5 km']].map(([v,n])=>`<option value="${v}" ${String(v)===f.radius?'selected':''}>${n}</option>`).join('')}</select></label>
        <label>Façade<select data-f="side"><option value="">Toutes</option>${[...planCore.WINDS,'Angle'].map(n=>`<option value="${n}" ${n===f.side?'selected':''}>${n==='Angle'?'Lot d’angle':n}</option>`).join('')}</select></label>
        <label>Couleur des terrains<select data-color><option value="risque" ${m.color==='risque'?'selected':''}>Niveau de risque</option><option value="prix" ${m.color==='prix'?'selected':''}>Prix au m²</option></select></label></div>
        <div class="lma-layers">${[['zones','Zones et servitudes'],['reperes','Repères'],['limites','Limites administratives'],['lieux','Villes et villages']].map(([k,n])=>`<label><input type="checkbox" data-layer="${k}" ${m.hide[k]?'':'checked'}> ${n}</label>`).join('')}<label><input type="checkbox" data-base ${m.base?'checked':''}> Fond OpenStreetMap</label></div>
        <p class="ls-note" data-base-note>Le fond de rue est chargé depuis OpenStreetMap, qui voit alors la zone consultée. Vos terrains ne sont pas transmis. La façade vient de la fiche ou, à défaut, des voies du registre Zones et servitudes.</p></details>
      <div class="lma-main"><div class="lma-left"><div class="lma-map ${m.mode}"><div class="lma-tiles" data-tiles aria-hidden="true"></div><svg data-map tabindex="0" role="group" aria-label="Carte des terrains. Flèches pour se déplacer, plus et moins pour zoomer."></svg>
          <div class="lma-zoom"><button type="button" data-zoom="1" aria-label="Agrandir">${icon('plus',18)}</button><button type="button" data-zoom="-1" aria-label="Réduire"><span aria-hidden="true">−</span></button></div><div class="lma-scale" data-scale></div>${m.base?'<a class="lma-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© contributeurs OpenStreetMap</a>':''}</div><div class="lma-legend" data-legend></div></div>
        <aside class="ls-panel lma-panel" data-panel></aside></div>
      <section class="ls-panel"><header><h2>Terrains</h2><small data-count></small></header><div class="lma-results" data-results></div></section></section>`
    root=el('content').firstElementChild;svg=root.querySelector('[data-map]')
    const all=()=>fit([...plots(landGrid.ctx()).flatMap(x=>ring(x.s)),...(m.hide.zones?[]:ctx.rows('zones').map(geo.shape).filter(Boolean).flatMap(ring))])
    if(!m.view)all()
    if(m.jump){const s=geo.shape(ctx.rows('parcelles').find(r=>r.id===m.jump)||{});if(s){m.sel=m.jump;fit(ring(s))}m.jump=null}
    root.onclick=e=>{
      const b=e.target.closest('button');if(!b)return
      const d=b.dataset
      if(d.zoom)return zoom(+d.zoom)
      if(d.mode!==undefined){m.mode=m.mode==='mesure'?'voir':'mesure';m.pts=[];return render()}
      if(d.fit!==undefined){all();return draw()}
      if(d.me!==undefined)return locate()
      if(d.import!==undefined)return landCadastre.import()
      if(d.pick){m.sel=+d.pick;m.goal=0;const s=geo.shape(landGrid.ctx().rows('parcelles').find(r=>r.id===m.sel));m.mode='voir';fit(ring(s));render();return svg.scrollIntoView({block:'center'})}
      if(d.undo!==undefined){m.pts.pop();return draw()}
      if(d.clear!==undefined){m.pts=[];return draw()}
      if(d.tour!==undefined){const ctx=landGrid.ctx(),row=ctx.rows('parcelles').find(r=>r.id===m.sel),v=row&&tour(ctx,row);return v&&landPano.show(v.parcelle?'parcelle:'+v.parcelle:'lot:'+v.lot)}
      if(d.check!==undefined)return landCadastre.show('parcelles',m.sel)
      if(d.around!==undefined)return landAround.show(m.sel)
      if(d.edit!==undefined)return landPilot.edit('parcelles',m.sel)
      if(d.save)return save(d.save)
    }
    root.onchange=e=>{
      const d=e.target.dataset
      if(d.goal!==undefined){m.goal=+e.target.value;return draw()}
      if(d.color!==undefined){m.color=e.target.value;return draw()}
      if(d.layer){
        m.hide[d.layer]=!e.target.checked
        const box=e.target
        if(!m.hide[d.layer]&&['limites','lieux'].includes(d.layer)&&!landRef.data)return landRef.load().then(draw,err=>{m.hide[d.layer]=true;box.checked=false;toast(err.message,'error')})
        return draw()
      }
      if(d.base!==undefined){m.base=e.target.checked;render();return}
      if(d.export!==undefined){out(e.target.value);e.target.value=''}
      if(d.f&&e.target.tagName==='SELECT'){f[d.f]=e.target.value;all();draw()}
    }
    let wait
    root.oninput=e=>{const k=e.target.dataset.f;if(k&&e.target.tagName==='INPUT'){f[k]=e.target.value;clearTimeout(wait);wait=setTimeout(()=>{if(svg.isConnected){all();draw()}},250)}}
    root.querySelector('.lma-filters').ontoggle=e=>{m.more=e.target.open}
    gestures()
    // La carte suit sa propre taille : menu replié, rotation ou fenêtre redimensionnée.
    sizes?.disconnect();sizes=new ResizeObserver(()=>draw());sizes.observe(svg)
    draw()
  }
  function zoom(n,at){
    const [w,h]=size(),p=at||[w/2,h/2],keep=world(p)
    m.view.z=Math.max(5,Math.min(21,m.view.z+n))
    const c=px(keep,m.view.z);m.view.at=ll([c[0]-p[0]+w/2,c[1]-p[1]+h/2],m.view.z)
    draw()
  }
  function gestures(){
    const hold=new Map();let moved=false,spread=0,frame=0
    const at=e=>{const r=svg.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
    const later=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})}
    const shift=(dx,dy)=>{const [w,h]=size();m.view.at=world([w/2-dx,h/2-dy])}
    svg.onpointerdown=e=>{hold.set(e.pointerId,at(e));if(hold.size===1)moved=false;else{const [a,b]=[...hold.values()];spread=Math.hypot(a[0]-b[0],a[1]-b[1]);moved=true}}
    svg.onpointermove=e=>{
      if(!hold.has(e.pointerId))return
      const p=at(e),old=hold.get(e.pointerId)
      if(hold.size===1){
        if(!moved&&Math.hypot(p[0]-old[0],p[1]-old[1])<5)return
        if(!moved){moved=true;svg.setPointerCapture(e.pointerId)}
        shift(p[0]-old[0],p[1]-old[1]);hold.set(e.pointerId,p);later()
      }else{
        hold.set(e.pointerId,p)
        const [a,b]=[...hold.values()],now=Math.hypot(a[0]-b[0],a[1]-b[1])
        if(spread>0&&now>0){const c=[(a[0]+b[0])/2,(a[1]+b[1])/2],keep=world(c),[w,h]=size();m.view.z=Math.max(5,Math.min(21,m.view.z+Math.log2(now/spread)));const q=px(keep,m.view.z);m.view.at=ll([q[0]-c[0]+w/2,q[1]-c[1]+h/2],m.view.z);spread=now;later()}
      }
    }
    const end=e=>{if(!hold.delete(e.pointerId)||moved||e.type==='pointercancel')return;tap(at(e),e.target)}
    svg.onpointerup=end;svg.onpointercancel=end
    svg.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey&&document.activeElement!==svg)return;e.preventDefault();zoom(e.deltaY<0?.5:-.5,at(e))},{passive:false})
    svg.onkeydown=e=>{
      const step={ArrowLeft:[60,0],ArrowRight:[-60,0],ArrowUp:[0,60],ArrowDown:[0,-60]}[e.key],g=e.target.closest('[data-plot]')
      if(step){e.preventDefault();shift(...step);draw()}
      else if(['+','='].includes(e.key))zoom(1)
      else if(e.key==='-')zoom(-1)
      else if(g&&['Enter',' '].includes(e.key)){e.preventDefault();m.sel=+g.dataset.plot;m.goal=0;draw();svg.querySelector('[data-plot="'+m.sel+'"]')?.focus()}
    }
  }
  function tap(p,node){
    if(m.mode==='mesure'){
      if(m.pts.length>=200)return toast('200 points au maximum.','error')
      // Accrochage au sommet le plus proche, à 14 pixels.
      let best=14,hit=world(p)
      const ctx=landGrid.ctx()
      for(const s of [...plots(ctx).map(x=>x.s),...(m.hide.zones?[]:ctx.rows('zones').map(geo.shape).filter(Boolean))])for(const v of ring(s)){const q=screen(v),d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<best){best=d;hit=v}}
      m.pts.push(hit);return draw()
    }
    const g=node.closest?.('[data-plot]'),z=node.closest?.('[data-zone]')
    if(g){m.sel=+g.dataset.plot;m.goal=0;return draw()}
    if(z)return landPilot.edit('zones',+z.dataset.zone)
  }
  function save(sheet){
    const p=m.pts.map(utm),x=measure()
    if(sheet==='zones')return landPilot.create('zones',{forme:p.length>2&&x.area?'Surface':'Ligne',contour:geo.contour(m.pts),source:'Tracé sur la carte',date:today()})
    const c=geo.lonlat(landCore.centroid(p)).map(n=>Math.round(n*1e7)/1e7)
    landPilot.create('parcelles',{contour:geo.contour(m.pts,landCore.zoneOf(c[0])),lon:c[0],lat:c[1],surface:Math.round(x.area*100)/100})
  }
  function stop(){if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;m.me=null}
  function locate(){
    if(watch!==null){stop();return render()}
    if(!navigator.geolocation)return toast('Géolocalisation indisponible sur cet appareil.','error')
    let once=true
    watch=navigator.geolocation.watchPosition(pos=>{
      if(!svg?.isConnected)return stop()
      m.me={at:[pos.coords.longitude,pos.coords.latitude],accuracy:pos.coords.accuracy}
      if(once){once=false;if(!m.sel)m.view={at:m.me.at,z:Math.max(m.view.z,15)};else fit([m.me.at,...ring(geo.shape(landGrid.ctx().rows('parcelles').find(r=>r.id===m.sel)))])}
      draw()
    },err=>{stop();if(svg?.isConnected)render();toast(err.code===1?'Position refusée. Autorisez-la dans les réglages du navigateur.':'Position introuvable. Réessayez à ciel ouvert.','error')},{enableHighAccuracy:true,maximumAge:2000,timeout:20000})
    root.querySelector('[data-me]').setAttribute('aria-pressed','true')
  }
  const listed=()=>{
    const ctx=landGrid.ctx(),list=[...plots(ctx).map(({r,s})=>({name:r.designation,ring:ring(s),line:!s.closed,properties:{nom:r.designation,commune:r.commune,lotissement:r.lotissement,ilot:r.ilot,lot:r.lot,surface_m2:r.levee||r.surface}}))]
    return list
  }
  function out(type){
    if(!type)return
    const list=listed()
    if(!list.length)return toast('Aucun terrain à exporter.','error')
    landGrid.download('terrains-'+today()+'.'+type,type==='kml'?landCore.kml(list):landCore.geojson(list),type==='kml'?'application/vnd.google-earth.kml+xml':'application/geo+json')
    toast(accord(list.length,'terrain(s) exporté(s)'))
  }
  addEventListener('hashchange',()=>{if(page!=='foncier-carte'&&watch!==null)stop()})
  landPilot.add({'foncier-carte':render})
  globalThis.landMap={kml(){const list=listed();if(!list.length)throw Error('Aucun terrain à exporter.');return landCore.kml(list)},focus(id){m.jump=id;m.mode='voir';m.filter=first().filter;go('foncier-carte')},reset(){stop();m=first()}}
})()
