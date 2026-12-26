// Environnement du terrain · situation administrative, voies, eau, réseaux, bâtiments et équipements proches.
// Données ouvertes et communautaires : elles orientent une visite, elles ne prouvent rien.
;(()=>{
  const {mount,none,tag,can,create}=landPilot.kit,geo=landGeo
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d}),far=n=>n<1?'Sur place':n>=1000?nf(n/1000,1)+' km':nf(n)+' m'
  const NEAR=5000,VIEWS=[100,200,400,800,1600]
  const GROUPS=[['voies','Voies'],['eau','Eau'],['reseau','Réseaux'],['sensible','Zones sensibles'],['equipement','Équipements']]
  const ROADS={motorway:'Autoroute',trunk:'Route nationale ou voie express',primary:'Route principale',secondary:'Route secondaire',tertiary:'Route de desserte',unclassified:'Petite route',residential:'Rue',living_street:'Rue partagée',service:'Voie de service',track:'Piste',path:'Sentier',footway:'Chemin piéton',pedestrian:'Rue piétonne',steps:'Escalier',cycleway:'Piste cyclable',standard_gauge:'Voie ferrée',unknown:'Voie non classée'}
  const first=()=>({id:null,radius:1000,view:2,out:null,busy:false,notice:'',all:{}})
  let m=first(),owner=null
  const plots=ctx=>ctx.rows('parcelles').map(r=>({r,s:geo.shape(r)})).filter(x=>x.s)
  const spot=s=>geo.lonlat(s.closed?landCore.centroid(s.pts):s.at)
  const mark=(r,s)=>[sessionUser.id,r.id,...spot(s).map(n=>n.toFixed(6)),m.radius].join('|')

  // --- Recherche ----------------------------------------------------------------------------------------------
  // Distance au contour du terrain, ou à son point GPS s’il n’a pas de contour.
  function gap(s,x){
    const pts=x.pts.map(p=>landCore.toUtm(p[0],p[1],30))
    const d=geo.gap(s,{pts,closed:x.forme==='Surface'})
    return d===0&&x.trous?.length?Math.min(x.d,...x.trous.map(t=>geo.gap(s,{pts:t.map(p=>landCore.toUtm(p[0],p[1],30)),closed:false}))):d
  }
  async function search(){
    const ctx=landGrid.ctx(),hit=plots(ctx).find(x=>x.r.id===m.id)
    if(!hit||m.busy)return
    const {r,s}=hit,[lon,lat]=spot(s),key=mark(r,s),errors=[],radius=m.radius
    m.busy=true;render()
    const reach=s.closed?Math.max(...s.pts.map(p=>landCore.distance(p,landCore.toUtm(lon,lat,30)))):0
    const ask=()=>api('land-around?'+new URLSearchParams({lon:lon.toFixed(6),lat:lat.toFixed(6),radius}))
    const [live,local]=await Promise.allSettled([ask(),landRef.milieu(lon,lat,NEAR+reach)])
    const items=[]
    let buildings=null,about=null
    if(live.status==='fulfilled'){
      const v=live.value
      for(const w of v.voies.proches){
        const loose=['track','path'].includes(w.classe)||w.surface==='Non revêtue'
        items.push({groupe:'voies',nature:w.sorte==='rail'?'Voie ferrée':ROADS[w.classe]||'Voie',classe:w.classe,nom:w.nom,detail:w.sorte==='rail'?'':w.surface||'Revêtement non renseigné',surface:w.surface,forme:'Ligne',pts:w.pts,d:w.d,source:w.id,version:v.version,zone:w.sorte==='rail'?'Autre servitude':loose?'Piste rurale':'Emprise de voie'})
      }
      const list=v.batiments.proches.map(b=>({...b,forme:'Surface',real:gap(s,{...b,forme:'Surface'})}))
      buildings={...v.batiments,rayon:v.rayonBatiments,list,on:s.closed?list.filter(b=>b.real===0).length:null,complete:v.batiments.total===list.length,version:v.version}
      for(const b of list)if(/^(school|college|university|kindergarten|hospital|clinic)$/.test(b.classe))items.push({groupe:'equipement',nature:/hospital|clinic/.test(b.classe)?'Santé':'École ou formation',nom:b.nom,detail:'Bâtiment',forme:'Surface',pts:b.pts,d:b.d,source:'',version:v.version,repere:/hospital|clinic/.test(b.classe)?'Hôpital':'École'})
    }else errors.push('Voies et bâtiments · '+live.reason.message)
    if(local.status==='fulfilled'){about=await landRef.about();for(const x of local.value)items.push({...x,version:about.version})}
    else errors.push('Eau, réseaux et équipements · '+local.reason.message)
    for(const x of items)x.real=gap(s,x)
    // Un tracé découpé entre deux cases garde un seul numéro : on conserve son point le plus proche.
    const seen=new Map()
    for(const x of items.filter(x=>x.real<=(x.groupe==='equipement'?NEAR:radius)).sort((a,b)=>a.real-b.real)){const k=x.source?x.groupe+x.nature+x.source:[x.nature,x.nom,x.pts[0]].join();if(!seen.has(k))seen.set(k,x)}
    m.busy=false
    if(live.status==='fulfilled')landSetback.keep(r.id,s,items.filter(x=>x.groupe==='voies').map(x=>({classe:x.classe,nom:x.nom,d:x.real,source:x.source})),{version:live.value.version,span:radius-reach})
    m.out={key,at:[lon,lat],items:[...seen.values()],buildings,about,errors,when:new Date(),ms:live.value?.mesure}
    if(page==='foncier-environnement'&&!el('dialog').open)render()
  }

  // --- Enregistrement au registre ------------------------------------------------------------------------------
  const refOf=x=>(/^[nwr]\d+$/.test(x.source)?'OpenStreetMap '+x.source:x.source?'Overture '+x.source:'')
  const saved=(ctx,x)=>x.source&&ctx.rows(x.repere?'reperes':'zones').some(z=>String(z.note||'').includes(refOf(x)))
  function save(i){
    const x=m.out.items[+i],place=landRef.locate(...m.out.at),origin='Overture Maps '+x.version+(x.source?' · OpenStreetMap ou source associée':' · lieux d’activité')
    const nom=(x.nom||x.nature+' sans nom'+(place?' · '+(place.commune||place.sousPrefecture):'')).slice(0,240),note=[refOf(x),x.detail,'Donnée communautaire, tracé à vérifier sur le terrain.'].filter(Boolean).join(' · ')
    if(x.repere){
      const c=x.pts.length>1?geo.lonlat(landCore.centroid(x.pts.map(p=>landCore.toUtm(p[0],p[1],30)))):x.pts[0]
      return create('reperes',{nom,nature:x.repere,commune:place?.commune||place?.sousPrefecture||null,lat:+c[1].toFixed(6),lon:+c[0].toFixed(6),source:origin,note:note.slice(0,240)})
    }
    try{
      const row=geo.geojson(JSON.stringify({type:'Feature',properties:{nom},geometry:x.forme==='Ligne'?{type:'LineString',coordinates:x.pts}:{type:'Polygon',coordinates:[x.pts]}})).rows[0]
      create('zones',{nom,nature:x.zone,...(landSheets.sheets.zones.columns.find(c=>c.key==='voie').options.includes(x.nature)?{voie:x.nature}:x.zone==='Piste rurale'?{voie:'Piste rurale'}:{}),forme:x.forme==='Ligne'?'Ligne':'Surface',contour:row.contour,source:(origin+' · ODbL 1.0').slice(0,240),date:x.version.slice(0,10),note})
    }catch(e){toast(e.message,'error')}
  }

  // --- Plan ---------------------------------------------------------------------------------------------------------
  function plan(s,out){
    const half=VIEWS[m.view],W=640,H=460,k=H/2/half,[lon,lat]=out.at,kx=111320*Math.cos(lat*Math.PI/180)
    const xy=p=>[(W/2+(p[0]-lon)*kx*k),(H/2-(p[1]-lat)*110600*k)],line=(pts,close)=>'M'+pts.map(p=>xy(p).map(n=>n.toFixed(1)).join(' ')).join('L')+(close?'Z':'')
    const drawn=x=>x.forme==='Point'||x.repere&&x.pts.length<2,shown=x=>{const b=landRef.box(x.pts.map(xy));return b[0]<W&&b[2]>0&&b[1]<H&&b[3]>0}
    const area=x=>[x.pts,...(x.trous||[])].map(r=>line(r,true)).join('')
    const list=out.items.filter(shown),of=g=>list.filter(x=>x.groupe===g)
    const step=[10,20,50,100,200,500,1000].find(n=>n*k>=70)||1000
    return `<svg class="lar-plan" viewBox="0 0 ${W} ${H}" role="img" aria-label="Plan indicatif autour du terrain, nord en haut">
      ${of('sensible').filter(x=>x.forme==='Surface').map(x=>`<path class="sen" d="${area(x)}"/>`).join('')}
      ${of('eau').map(x=>x.forme==='Surface'?`<path class="eau" d="${area(x)}"/>`:`<path class="eauL" d="${line(x.pts)}"/>`).join('')}
      <path class="bat" d="${(out.buildings?.list||[]).filter(shown).map(b=>line(b.pts,true)).join('')}"/>
      ${of('voies').map(x=>`<path class="voie ${/^(motorway|trunk|primary|secondary|tertiary)$/.test(x.classe)?'main':x.zone==='Piste rurale'?'piste':''}" d="${line(x.pts)}"><title>${esc([x.nature,x.nom].filter(Boolean).join(' · '))}</title></path>`).join('')}
      ${of('reseau').filter(x=>x.forme==='Ligne').map(x=>`<path class="res" d="${line(x.pts)}"/>`).join('')}
      ${s.closed?`<path class="lot" d="${line(s.pts.map(geo.lonlat),true)}"/>`:`<circle class="lotP" cx="${W/2}" cy="${H/2}" r="8"/>`}
      ${[...of('equipement'),...of('reseau')].filter(drawn).slice(0,80).map(x=>{const [a,b]=xy(x.pts[0]);return `<circle class="eq" cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="5"><title>${esc([x.nature,x.nom].filter(Boolean).join(' · '))}</title></circle>`}).join('')}
      <g class="ech"><path d="M16 ${H-16}h${(step*k).toFixed(1)}"/><text x="16" y="${H-24}">${far(step)}</text><text x="${W-26}" y="26">N</text><path d="M${W-20} 50V32"/></g></svg>
      <div class="lar-tools"><button type="button" class="btn" data-plan="-1" ${m.view?'':'disabled'}>${icon('plus',16)} Agrandir</button><button type="button" class="btn" data-plan="1" ${m.view<VIEWS.length-1?'':'disabled'}><span aria-hidden="true">−</span> Réduire</button></div>
      <div class="lma-legend"><span><i class="lar-lot"></i>Terrain</span><span><i class="lar-bat"></i>Bâtiment</span><span><i class="lar-voie"></i>Voie</span><span><i class="lar-piste"></i>Piste ou voie non revêtue</span><span><i class="lar-eau"></i>Eau</span><span><i class="lar-res"></i>Réseau</span><span><i class="lar-sen"></i>Zone sensible</span><span><i class="lar-eq"></i>Équipement</span></div>`
  }

  // --- Écran -----------------------------------------------------------------------------------------------------------
  const admin=(r,s)=>{
    if(!landRef.data)return m.notice?`<p class="ls-warn">${icon('alert',16)} ${esc(m.notice)}</p>`:'<p class="ls-none" role="status">Chargement des limites administratives…</p>'
    const [lon,lat]=spot(s),at=landRef.locate(lon,lat),c=landRef.check(r.commune,lon,lat),l=landRef.data
    if(!at)return '<p class="ls-none">Position hors des limites administratives de la source.</p>'
    const facts=[['District',at.district],['Région',at.region],['Département',at.departement||'Non fourni par la source'],['Sous-préfecture',at.sousPrefecture],...(at.commune?[['Commune',at.commune]]:[]),['Limite la plus proche',far(Math.min(at.limite,at.limiteCommune??Infinity))]]
    return `<dl class="ls-facts">${facts.map(([a,b])=>`<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      ${c?`<p class="lar-check">${tag(c.tone==='off'?'mute':c.tone,c.tone==='ok'?'Concorde':c.tone==='warn'?'À vérifier':'Non comparable')} ${esc(c.detail)}</p>`:'<p class="lar-check">Aucune commune sur la fiche à comparer.</p>'}
      <h3>Lieux les plus proches</h3><ul class="lpi-mini">${landRef.around(lon,lat,4).map(v=>`<li><span><b>${esc(v.nom)}</b><small>${esc(v.type)}</small></span><strong>${far(v.d)}</strong></li>`).join('')}</ul>
      <p class="ls-note">${esc(l.limites.attribution)}. ${l.limites.departements?esc(l.limites.departements.attribution)+'. ':''}Tracés simplifiés à ${l.limites.tolerance} m. Lieux : ${esc(l.source.attribution)}, ODbL 1.0, version ${esc(l.source.version)}.</p>`
  }
  function pick(out,g){
    const list=out.items.map((x,i)=>({x,i})).filter(({x})=>x.groupe===g)
    if(m.all[g])return {list:list.slice(0,60),more:0}
    const seen=new Map(),max=g==='equipement'?2:g==='voies'?1:3,kept=[]
    for(const e of list){
      const k=g==='voies'?e.x.nature+e.x.surface:e.x.nature,n=seen.get(k)||0
      if(n<max){seen.set(k,n+1);kept.push(e)}
    }
    return {list:kept.slice(0,g==='equipement'?10:6),more:Math.max(0,Math.min(60,list.length)-Math.min(kept.length,g==='equipement'?10:6))}
  }
  const hit=ctx=>ctx.rows('parcelles').find(r=>r.id===m.id)
  function setbacks(ctx,r,s){
    const c=landSetback.read(ctx,r,s);if(!c)return ''
    const word={danger:'Insuffisant',warn:'À mesurer',ok:'Respecté',off:'Sans règle'}
    return `<section class="ls-panel" data-group="reculs"><header><h2>Reculs par rapport aux voies</h2><small>Règles saisies par l’agence</small></header>${c.list.length?`<ul class="lpi-mini">${c.list.map(x=>`<li><span><b>${esc(x.title)}</b><small>${esc(x.detail)}</small></span><span class="lar-end">${tag(x.tone==='off'?'mute':x.tone,x.tone==='off'&&x.id?'Rien lu':word[x.tone])}${x.id?`<button type="button" class="btn" data-edit="reculs:${x.id}">Ouvrir la règle</button>`:''}</span></li>`).join('')}</ul>`:none('Aucune voie classée et aucune règle de recul saisie.')}
      ${can('reculs','write')?`<button type="button" class="btn" data-rule>${icon('plus',16)} Saisir une règle de recul</button>`:''}<p class="ls-note">Source : ${esc(c.source)}. ${esc(c.limits)}</p></section>`
  }
  function results(s,out,ctx){
    const b=out.buildings,why=out.errors.map(t=>`<p class="ls-warn" role="alert">${icon('alert',16)} ${esc(t)}</p>`).join('')
    const block=([g,title])=>{
      if(g==='voies'&&!b)return ''
      const {list,more}=pick(out,g),paved=g==='voies'&&out.items.find(x=>x.groupe==='voies'&&x.surface==='Revêtue')
      return `<section class="ls-panel" data-group="${g}"><header><h2>${title}</h2><small>Jusqu’à ${far(g==='equipement'?NEAR:+out.key.split('|').at(-1))}</small></header>
        ${g==='voies'?`<p class="lar-check">${paved?'Voie revêtue la plus proche dans la source : <strong>'+far(paved.real)+'</strong>'+(paved.nom?' · '+esc(paved.nom):''):'Aucune voie indiquée comme revêtue dans ce rayon. Le revêtement est souvent absent de la source.'}</p>`:''}
        ${list.length?`<ul class="lpi-mini">${list.map(({x,i})=>{const sheet=x.repere?'reperes':'zones',done=saved(ctx,x);return `<li><span><b>${esc(x.nom||x.nature)}</b><small>${esc([x.nom&&x.nature,x.detail].filter(Boolean).join(' · '))}</small></span><span class="lar-end"><strong>${far(x.real)}</strong>${done?tag('ok','Enregistré'):can(sheet,'write')?`<button type="button" class="btn" data-keep="${i}" aria-label="Enregistrer ${esc(x.nom||x.nature)} dans ${sheet==='zones'?'les zones':'les repères'}">Enregistrer</button>`:''}</span></li>`}).join('')}</ul>`:none('Rien dans la source à cette distance. Cela ne prouve pas l’absence.')}
        ${more||m.all[g]?`<button type="button" class="ls-link" data-more="${g}">${m.all[g]?'Réduire la liste':'Voir '+nf(more)+' de plus'}</button>`:''}</section>`
    }
    return `${why}<div class="ls-cols"><section class="ls-panel"><header><h2>Plan indicatif</h2><small>Nord en haut</small></header>${plan(s,out)}</section>
      <div class="ls-stack">${b?`<section class="ls-panel" data-group="batiments"><header><h2>Bâtiments</h2><small>Jusqu’à ${far(b.rayon)}</small></header><dl class="ls-facts">${b.on===null?'':`<div><dt>Touchent le contour</dt><dd>${nf(b.on)}</dd></div>`}<div><dt>Le plus proche</dt><dd>${b.list.length?far(Math.min(...b.list.map(x=>x.real))):'Aucun relevé'}</dd></div>${b.paliers.map(([d,n])=>`<div><dt>À ${d} m du centre</dt><dd>${nf(n)}</dd></div>`).join('')}</dl><p class="ls-note">Contours tracés ou détectés sur image, dont Google Open Buildings et Microsoft. Une construction récente ou sous les arbres peut manquer.${b.complete?'':' Le plan montre les '+nf(b.list.length)+' plus proches.'}</p></section>`:''}</div></div>
      ${b?setbacks(ctx,hit(ctx),s):''}
      <div class="lar-grid">${GROUPS.map(block).join('')}</div>
      <section class="ls-panel lar-source"><h2>Sources et limites</h2><p>${b?`Bâtiments et voies : Overture Maps ${esc(b.version)}, © contributeurs OpenStreetMap, Google Open Buildings, Microsoft, TomTom, licence ODbL 1.0. `:''}${out.about?esc('Eau, réseaux et équipements : '+out.about.source+', '+out.about.attribution+', '+out.about.licence+'. '+out.about.modifications):''}</p>
      <p>Données communautaires incomplètes, sans valeur officielle. L’absence d’un objet ne prouve rien. Les distances vont à vol d’oiseau ${s.closed?'du contour':'du point GPS'} du terrain au tracé de la source, avec un écart possible de plusieurs dizaines de mètres.</p>
      <p>Recherche du ${esc(out.when.toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}))}. Le serveur a lu des blocs de plusieurs kilomètres chez Overture Maps : la position exacte ne lui a pas été transmise.</p></section>`
  }
  // Fiches dont la commune, la sous-préfecture ou le village ne s’accorde pas avec les données ouvertes.
  function mismatches(ctx){
    if(!landRef.data)return ''
    const list=[]
    for(const {r,s} of plots(ctx)){const c=landRef.check(r.commune,...spot(s));if(c?.tone==='warn')list.push(['parcelles',r.id,r.designation,c.detail])}
    if(can('ruraux'))for(const r of ctx.rows('ruraux')){const c=landRef.village(r.village,r.sousprefecture);if(c?.tone==='warn')list.push(['ruraux',r.id,r.reference,c.detail])}
    return `<section class="ls-panel"><header><h2>Lieux à vérifier dans vos fiches</h2><small>${accord(list.length,'fiche(s)')}</small></header>${list.length?`<ul class="lpi-mini">${list.slice(0,50).map(([k,id,n,t])=>`<li><span><b>${esc(n)}</b><small>${esc(t)}</small></span><button type="button" class="btn" data-edit="${k}:${id}">Ouvrir</button></li>`).join('')}</ul>${list.length>50?'<p class="ls-note">Les 50 premières sont affichées.</p>':''}`:none('Aucun écart avec les limites et villages de la source.')}</section>`
  }
  function render(){
    if(owner!==sessionUser.id){owner=sessionUser.id;m=first()}
    const ctx=landGrid.ctx(),list=plots(ctx),total=ctx.rows('parcelles').length
    if(!list.some(x=>x.r.id===m.id))m.id=list[0]?.r.id??null
    const hit=list.find(x=>x.r.id===m.id),out=hit&&m.out?.key===mark(hit.r,hit.s)?m.out:null
    if(!landRef.data&&!m.notice)landRef.load().then(()=>{if(page==='foncier-environnement'&&!el('dialog').open)render()},e=>{m.notice=e.message;if(page==='foncier-environnement')render()})
    const root=mount(hit?`<div class="lpi-bar"><label class="lar-pick">Terrain<select data-plot>${list.map(({r})=>`<option value="${r.id}" ${r.id===m.id?'selected':''}>${esc([r.designation,r.commune].filter(Boolean).join(' · '))}</option>`).join('')}</select></label>
        <label>Rayon<select data-radius>${[500,1000,2000].map(n=>`<option value="${n}" ${n===m.radius?'selected':''}>${far(n)}</option>`).join('')}</select></label>
        <button type="button" class="btn primary" data-search ${m.busy?'disabled':''}>${icon('search',16)} ${m.busy?'Recherche en cours…':'Chercher autour du terrain'}</button><button type="button" class="btn" data-map>${icon('map',16)} Voir sur la carte</button></div>
        ${total>list.length?`<p class="ls-note">${accord(total-list.length,'terrain(s)')} sans position ne ${total-list.length>1?'peuvent':'peut'} pas être étudié${total-list.length>1?'s':''} ici.</p>`:''}
        <section class="ls-panel" data-group="admin"><header><h2>Situation administrative</h2><small>${esc(hit.r.designation)}</small></header>${admin(hit.r,hit.s)}</section>
        ${out?results(hit.s,out,ctx):m.busy?'<p class="ls-none" role="status">Lecture des données ouvertes en cours…</p>':none('Lancez la recherche pour voir les voies, l’eau, les réseaux, les bâtiments et les équipements proches. Elle demande une connexion.')}${mismatches(ctx)}`
      :none('Aucun terrain localisé. Ajoutez une position ou un contour dans Parcelles et vérification.'),
      {search,rule:()=>create('reculs',{}),map:()=>landMap.focus(m.id),plan:n=>{m.view=Math.max(0,Math.min(VIEWS.length-1,m.view+ +n));render()},more:g=>{m.all[g]=!m.all[g];render()},keep:save})
    root.onchange=e=>{const d=e.target.dataset;if(d.plot!==undefined){m.id=+e.target.value;m.all={}}else if(d.radius!==undefined)m.radius=+e.target.value;else return;render();el('content').querySelector(d.plot!==undefined?'[data-plot]':'[data-radius]').focus()}
  }
  landPilot.add({'foncier-environnement':render})
  globalThis.landAround={show(id){m.id=id;m.all={};owner=sessionUser.id;go('foncier-environnement')},reset(){m=first()}}
})()
