// Espace foncier · accueil, atelier topographique et couverture du cahier des charges.
;(()=>{
  const core=landCore
  const nf=(v,d=2)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const short=n=>Math.abs(n)>=1e9?nf(n/1e9,1)+' Md':Math.abs(n)>=1e6?nf(n/1e6,1)+' M':nf(n,0)
  const open=(sheet,options)=>landGrid.open(sheet,options)

  // --- Accueil ---------------------------------------------------------------
  function alerts(ctx){
    const out=[],add=(level,sheet,row,what)=>out.push({level,sheet,id:row.id,what,name:row[landSheets.sheets[sheet].name]})
    const seen=k=>landSheets.right(k,sessionUser),asked=landPlan.requests(ctx,landFreeLots(),state.developments)
    const each=(sheet,fn)=>{if(seen(sheet))for(const r of ctx.rows(sheet))fn(r,k=>ctx.get(sheet,k,r))}
    each('parcelles',r=>{const x=ctx.risk(r);if(x.score>=50)add(2,'parcelles',r,x.flags[0])})
    const geo=landGeo.spatial(ctx)
    each('parcelles',r=>{const x=geo.get(r.id)?.find(f=>f.tone==='danger');if(x)add(2,'parcelles',r,x.title+' · '+x.detail)})
    each('constats',r=>{if((r.etat||'À vérifier')==='À vérifier')add(1,'constats',r,'Signal satellite à vérifier sur place · '+nf(r.surface||0,0)+' m²')})
    each('verifications',(r,g)=>{const s=g('suivi');if(['Discordance','Introuvable'].includes(s))add(2,'verifications',r,r.plateforme+' · '+s.toLowerCase())})
    each('dossiers',(r,g)=>{const a=g('alerte');if(a==='En retard')add(2,'dossiers',r,'Délai dépassé depuis le '+landGrid.text({type:'date'},g('echeance')));else if(a==='Proche')add(1,'dossiers',r,'Échéance le '+landGrid.text({type:'date'},g('echeance')))})
    each('ruraux',(r,g)=>{const n=g('reste');if(r.etape==='Publicité'&&n!==null&&n<=15)add(1,'ruraux',r,n?'Publicité terminée dans '+n+' j':'Publicité terminée, validation à préparer')})
    each('ventes',(r,g)=>{const v=g('exigible');if(v>0)add(2,'ventes',r,nf(v,0)+' FCFA en retard')})
    each('factures',(r,g)=>{const a=g('age');if(['31 à 60 j','61 à 90 j','Plus de 90 j'].includes(a))add(a==='31 à 60 j'?1:2,'factures',r,a+' · '+nf(g('reste'),0)+' FCFA dus')})
    each('courriers',(r,g)=>{if(g('suivi')==='À relancer')add(1,'courriers',r,'Réponse attendue')})
    each('missions',(r,g)=>{const c=g('conflit');if(c==='Conflit'||c==='Budget dépassé')add(c==='Conflit'?2:1,'missions',r,c==='Conflit'?'Équipe, véhicule ou instrument déjà pris':c)})
    each('materiel',(r,g)=>{const c=g('controle');if(c==='Expiré'||c==='À renouveler')add(c==='Expiré'?2:1,'materiel',r,'Étalonnage '+c.toLowerCase())})
    each('travaux',(r,g)=>{const a=g('alerte');if(['En retard','Budget dépassé'].includes(a))add(2,'travaux',r,a);else if(a==='Retard probable')add(1,'travaux',r,'Au rythme constaté, fin vers le '+landGrid.text({type:'date'},g('estimee'))+', soit '+accord(g('derive'),'jour(s)')+' de retard');else if(a)add(1,'travaux',r,'Au rythme constaté, le budget serait dépassé')})
    each('stages',(r,g)=>{const a=g('suivi');if(['Convention manquante','À évaluer','Attestation à remettre'].includes(a))add(1,'stages',r,a)})
    each('vehicules',(r,g)=>{for(const [k,n] of [['couverture','Assurance'],['technique','Visite technique']]){const c=g(k);if(c==='Expiré'||c==='À renouveler')add(c==='Expiré'?2:1,'vehicules',r,n+' '+c.toLowerCase())}})
    each('stock',(r,g)=>{if(g('alerte')==='À commander')add(1,'stock',r,nf(r.quantite||0)+' en stock')})
    each('attentes',r=>{const hit=asked.find(x=>x.row.id===r.id);if(hit?.lots.length&&(r.etat||'En attente')==='En attente')add(1,'attentes',r,accord(hit.lots.length,'lot(s) compatible(s)'))})
    each('points',(r,g)=>{if(g('qualite')==='Rejeté')add(1,'points',r,'Point hors tolérance')})
    return out.sort((a,b)=>b.level-a.level)
  }
  let homeTab='apercu'
  function renderFoncier(){
    const ctx=landGrid.ctx(),rows=ctx.rows,money=landSheets.right('factures',sessionUser)
    const plots=rows('parcelles'),files=rows('dossiers'),active=files.filter(f=>!['Obtenu','Remis','Abandonné'].includes(f.etape))
    const levels=[['Sécurisé','ok',0],['À vérifier','warn',0],['Risque élevé','high',0],['Litigieux','danger',0]]
    for(const p of plots)levels.find(l=>l[0]===landSheets.riskLabel(ctx.risk(p)))[2]++
    const due=rows('factures').reduce((n,r)=>n+Math.max(0,ctx.get('factures','reste',r)),0),late=rows('ventes').reduce((n,r)=>n+ctx.get('ventes','exigible',r),0)
    const m=today().slice(0,7),cash=rows('reglements').filter(r=>r.date?.slice(0,7)===m).reduce((n,r)=>n+(r.montant||0),0)
    const area=plots.reduce((n,p)=>n+(p.levee||p.surface||0),0)
    const stages=new Map()
    for(const f of files)stages.set(f.etape||'Sans étape',(stages.get(f.etape||'Sans étape')||0)+1)
    const max=Math.max(1,...stages.values()),list=alerts(ctx),done=files.filter(f=>f.depot&&f.obtenu)
    const mean=done.length?Math.round(done.reduce((n,f)=>n+landSheets.days(f.depot,f.obtenu),0)/done.length):null
    const kpi=(sheet,label,value,detail,extra='')=>`<button type="button" class="ls-kpi" data-sheet="${sheet}" ${extra}><span>${label}</span><strong>${value}</strong><small>${detail}</small></button>`
    const pane=(key,body)=>`<div class="ls-pane" role="tabpanel" data-pane="${key}" ${key===homeTab?'':'hidden'}>${body}</div>`
    el('content').innerHTML=`<section class="ls" aria-label="Accueil foncier">
      <div class="ls-tabs" role="tablist" aria-label="Accueil foncier">${[['apercu','Vue d’ensemble'],['alertes','À traiter',list.length],['ventes','Commercialisation'],['activites','Activités']].map(([k,name,n])=>`<button type="button" role="tab" data-home-tab="${k}" aria-selected="${k===homeTab}">${name}${n?`<small>${n}</small>`:''}</button>`).join('')}</div>
      <div class="ls-pane" role="tabpanel" data-pane="apercu" ${homeTab==='apercu'?'':'hidden'}>
      <nav class="ls-quick" aria-label="Actions rapides">
        <button type="button" class="btn primary" data-sheet="parcelles">${icon('lots',17)} Ouvrir le tableur</button>
        <button type="button" class="btn" data-go="atelier-topo">${icon('pin',17)} Atelier topographique</button>
        <button type="button" class="btn" data-sheet="dossiers" data-mode="kanban">${icon('panel',17)} Suivi des dossiers</button>
        <button type="button" class="btn" data-sheet="missions">${icon('route',17)} Missions terrain</button>
      </nav>
      <div class="ls-kpis">
        ${kpi('parcelles','Parcelles suivies',nf(plots.length,0),nf(area/10000,2)+' ha déclarés ou levés')}
        ${kpi('dossiers','Dossiers en cours',nf(active.length,0),mean===null?'Aucun délai mesuré':'Délai moyen obtenu · '+mean+' jours')}
        ${money?kpi('reglements','Encaissé ce mois',short(cash)+' <em>FCFA</em>','Règlements fonciers'):''}
        ${money?kpi('factures','Factures à encaisser',short(due)+' <em>FCFA</em>','Reste dû par les clients'):''}
        ${kpi('ventes','Échéances en retard',short(late)+' <em>FCFA</em>','Ventes de lots échelonnées')}
      </div>
      <div class="ls-cols">
          <section class="ls-panel"><header><h2>Fiabilité des parcelles</h2><small>Indice interne</small></header>
            ${plots.length?`<div class="ls-split" role="img" aria-label="${levels.map(l=>l[0]+' '+l[2]).join(', ')}">${levels.filter(l=>l[2]).map(l=>`<i class="${l[1]}" style="flex:${l[2]}" title="${l[0]} · ${l[2]}"></i>`).join('')}</div>
            <div class="ls-legend">${levels.map(l=>`<button type="button" data-sheet="parcelles" data-level="${l[0]}"><i class="${l[1]}"></i>${l[0]}<b>${l[2]}</b></button>`).join('')}</div>`:'<p class="ls-none">Ajoutez une parcelle pour calculer son indice.</p>'}</section>
          <section class="ls-panel"><header><h2>Dossiers par étape</h2><small>${files.length} au total</small></header>
            ${files.length?`<div class="ls-bars">${landSheets.sheets.dossiers.columns.find(c=>c.key==='etape').options.concat('Sans étape').filter(s=>stages.get(s)).map(s=>`<button type="button" data-sheet="dossiers" data-stage="${esc(s)}" title="${esc(s)} · ${stages.get(s)}"><span>${esc(s)}</span><i><b style="width:${stages.get(s)/max*100}%"></b></i><strong>${stages.get(s)}</strong></button>`).join('')}</div>`:'<p class="ls-none">Aucun dossier ouvert.</p>'}</section>
      </div>
      ${landPilot.dashboard()}</div>
      ${pane('alertes',`<section class="ls-panel"><header><h2>À traiter</h2><small>${list.length} alerte${list.length>1?'s':''}</small></header>
          ${list.length?`<ul class="ls-alerts">${list.slice(0,30).map(a=>`<li><button type="button" data-sheet="${a.sheet}" data-id="${a.id}"><i class="${a.level>1?'danger':'warn'}">${icon(a.level>1?'alert':'clock',16)}</i><span><b>${esc(a.name)}</b><small>${esc(landSheets.sheets[a.sheet].title)} · ${esc(a.what)}</small></span>${icon('right',15)}</button></li>`).join('')}</ul>${list.length>30?`<button type="button" class="ls-link" data-all>Voir les ${list.length} alertes</button>`:''}`:'<p class="ls-none">Aucune alerte dans les registres.</p>'}</section>`)}
      <div class="ls-pane" role="tabpanel" data-pane="ventes" ${homeTab==='ventes'?'':'hidden'}><section class="ls-panel"><header><h2>Commercialisation des lots</h2></header><div class="ls-kpis flat">${landMetrics().map(([route,label,value,detail])=>`<button type="button" class="ls-kpi" data-go="${route}"><span>${label}</span><strong>${value}</strong><small>${detail}</small></button>`).join('')}</div></section>
      </div>
      <div class="ls-pane" role="tabpanel" data-pane="activites" ${homeTab==='activites'?'':'hidden'}><section data-land-hub hidden aria-label="Activités foncières"></section></div>
    </section>`
    el('content').firstElementChild.onclick=e=>{
      const b=e.target.closest('button')
      if(!b||b.closest('[data-land-hub]'))return
      const d=b.dataset
      if(d.homeTab){
        homeTab=d.homeTab
        for(const t of el('content').querySelectorAll('[data-home-tab]'))t.setAttribute('aria-selected',String(t.dataset.homeTab===homeTab))
        for(const p of el('content').querySelectorAll('[data-pane]'))p.hidden=p.dataset.pane!==homeTab
        return
      }
      if(d.go)return go(d.go)
      if('all' in d){
        const box=modal('Alertes foncières',`<ul class="ls-alerts">${list.map((a,i)=>`<li><button type="button" data-i="${i}"><i class="${a.level>1?'danger':'warn'}">${icon(a.level>1?'alert':'clock',16)}</i><span><b>${esc(a.name)}</b><small>${esc(landSheets.sheets[a.sheet].title)} · ${esc(a.what)}</small></span></button></li>`).join('')}</ul>`,560)
        box.onclick=v=>{const x=v.target.closest('[data-i]');if(x){const a=list[+x.dataset.i];closeModal();open(a.sheet,{id:a.id})}}
        return
      }
      if(d.sheet)open(d.sheet,{...(d.id?{id:+d.id}:{}),...(d.mode?{mode:d.mode}:{}),...(d.level?{filter:{niveau:[d.level]}}:{}),...(d.stage?{filter:{etape:[d.stage==='Sans étape'?'':d.stage]}}:{})})
    }
    window.logisLandDashboard?.mount()
  }

  // --- Atelier ---------------------------------------------------------------
  const tabs={contour:['Contour et surface','lots'],conversion:['Conversion GPS','map'],cheminement:['Cheminement','route'],division:['Partage du terrain','panel'],cubature:['Déblais et remblais','building'],implantation:['Contrôle d’implantation','check'],partage:['Parts et répartition','pie']}
  // La saisie de chaque outil est gardée tant que l’onglet du navigateur reste ouvert.
  const memory={tab:'contour',values:{
    contour:{nom:'Parcelle',zone:'30',points:'B1 ; 395844,12 ; 593671,40\nB2 ; 395869,12 ; 593671,40\nB3 ; 395869,12 ; 593651,40\nB4 ; 395844,12 ; 593651,40'},
    conversion:{from:'geo',datum:'wgs84',to:'abidjan87',zone:'30',helmert:'',turn:'position',origin:'',known:'',points:'Pyramide ; 5.3247 ; -4.0207'},
    cheminement:{x:'395000',y:'593000',ex:'',ey:'',points:'50,0000 ; 82,41\n148,5000 ; 64,20\n252,1000 ; 79,95\n347,9000 ; 66,60'},
    division:{n:'4',side:'0',zone:'30',points:'B1 ; 395800 ; 593700\nB2 ; 395880 ; 593706\nB3 ; 395876 ; 593660\nB4 ; 395802 ; 593655'},
    cubature:{points:'0 ; 4,2 ; 0\n20 ; 6,8 ; 0,5\n40 ; 3,1 ; 2,4\n60 ; 0,8 ; 5,6'},
    implantation:{tol:'0,05',points:'B1 ; 395844,12 ; 593671,40\nB2 ; 395869,12 ; 593671,40',real:'B1 ; 395844,14 ; 593671,41\nB2 ; 395869,20 ; 593671,38'},
    partage:{total:'25000000',points:'Aménageur ; 60\nVillage ; 40'}
  }}
  const sample=JSON.parse(JSON.stringify(memory.values))
  function sketch(ring,parts=[],labels){
    const all=[ring,...parts].flat(),xs=all.map(p=>p[0]),ys=all.map(p=>p[1]),x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(...xs)-x0,h=Math.max(...ys)-y0
    const W=640,H=400,k=Math.min((W-130)/(w||1),(H-110)/(h||1)),at=p=>[(W-w*k)/2+(p[0]-x0)*k,(H+h*k)/2-(p[1]-y0)*k],c=core.centroid(ring)
    const path=r=>r.map(p=>at(p).map(n=>n.toFixed(1)).join()).join(' ')
    const unit=10**Math.floor(Math.log10(150/k)),bar=[5,2,1].map(n=>n*unit).find(n=>n*k<=150)
    return `<svg class="ls-sketch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Croquis du terrain, ${nf(core.area(ring))} mètres carrés" style="width:100%;max-height:420px">
      <polygon points="${path(ring)}" fill="#10b98122" stroke="#0f766e" stroke-width="2"/>${parts.map((p,i)=>{const [x,y]=at(core.centroid(p));return `<polygon points="${path(p)}" fill="none" stroke="#0f766e" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${x}" y="${y+5}" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${i+1}</text>`}).join('')}
      ${parts.length?'':core.pairs(ring).map(([a,b])=>{const [u,v]=at(a),[s,t]=at(b),[cx,cy]=at(c),mx=(u+s)/2,my=(v+t)/2,l=Math.hypot(mx-cx,my-cy)||1;return `<text x="${mx-(mx-cx)/l*16}" y="${my-(my-cy)/l*16+4}" text-anchor="middle" font-size="12" fill="currentColor">${nf(core.distance(a,b))}</text>`}).join('')}
      ${ring.map((p,i)=>{const [x,y]=at(p),[cx,cy]=at(c),l=Math.hypot(x-cx,y-cy)||1;return `<circle cx="${x}" cy="${y}" r="4.5" fill="#fff" stroke="#b91c1c" stroke-width="2"/><text x="${x+(x-cx)/l*20}" y="${y+(y-cy)/l*20+4}" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">${esc(labels?.[i]||'S'+(i+1))}</text>`}).join('')}
      <g stroke="currentColor" fill="none" stroke-width="1.5"><path d="M20 ${H-20}v6h${bar*k}v-6M${W-28} 52V16M${W-35} 27l7-12 7 12"/></g><text x="${20+bar*k/2}" y="${H-24}" text-anchor="middle" font-size="12" fill="currentColor">${nf(bar)} m</text><text x="${W-28}" y="68" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor">N</text></svg>`
  }
  const table=(head,rows)=>`<div class="ls-scroll" tabindex="0"><table><thead><tr>${head.map((h,i)=>`<th${i?' class="n"':''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td${i?' class="n"':''}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  const facts=list=>`<dl class="ls-facts">${list.map(([k,v,cls])=>`<div class="${cls||''}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`
  const warnText=list=>list.length?`<p class="ls-warn">${icon('alert',16)} ${list.map(esc).join(' · ')}</p>`:''
  const zoneField=v=>`<label>Fuseau<select name="zone">${[29,30].map(z=>`<option ${v.zone===String(z)?'selected':''}>${z}</option>`).join('')}</select></label>`
  const area=(v,label,name='points',rows=8)=>`<label class="wide">${label}<textarea name="${name}" rows="${rows}" spellcheck="false">${esc(v[name])}</textarea></label>`
  const number=s=>{const n=Number(String(s).replace(/\s/g,'').replace(',','.'));if(String(s).trim()===''||!Number.isFinite(n))throw Error('Nombre attendu · « '+String(s).slice(0,20)+' »');return n}
  const grid=t=>t.split('\n').map(l=>l.trim()).filter(Boolean).map((l,i)=>{const c=l.split(/[;\t]/).map(x=>x.trim());if(c.length<2)throw Error('Ligne '+(i+1)+' · séparez les valeurs par un point-virgule.');return c})
  const lonlat=(p,zone)=>core.fromUtm(p[0],p[1],zone)
  const tools={
    contour:{
      form:v=>`<label>Nom du terrain<input name="nom" value="${esc(v.nom)}" maxlength="80"></label>${zoneField(v)}${area(v,'Sommets dans l’ordre · Point ; X ; Y (mètres, UTM WGS 84)')}`,
      run(v){
        const pts=core.readPoints(v.points),ring=pts.map(p=>[p.x,p.y]),names=pts.map(p=>p.name),bad=core.defects(ring)
        if(ring.length<3)throw Error(bad[0])
        const s=core.area(ring),c=core.centroid(ring),[lon,lat]=lonlat(c,+v.zone)
        return {ring,names,html:warnText(bad)+sketch(ring,[],names)+facts([['Surface',nf(s)+' m²'],['Contenance',core.contenance(s)],['Périmètre',nf(core.perimeter(ring))+' m'],['Centre GPS',lat.toFixed(6)+', '+lon.toFixed(6)]])+
          table(['Côté','Distance (m)','Gisement (gr)'],core.pairs(ring).map(([a,b],i)=>[esc(names[i])+' → '+esc(names[(i+1)%ring.length]),nf(core.distance(a,b),3),nf(core.bearing(a,b),4)])),
          exports:['dxf','kml','geojson','csv','plan','save','maps'],plots:[{name:v.nom||'Parcelle',ring,names}],center:[lat,lon]}
      }},
    conversion:{
      form:v=>`<label>Coordonnées de départ<select name="from"><option value="geo" ${v.from==='geo'?'selected':''}>Latitude ; Longitude</option><option value="utm" ${v.from==='utm'?'selected':''}>X ; Y (UTM)</option></select></label><label>Système de départ<select name="datum">${Object.entries(core.datums).map(([k,d])=>`<option value="${k}" ${v.datum===k?'selected':''}>${d.title}</option>`).join('')}</select></label><label>Système local d’arrivée<select name="to">${Object.entries(core.datums).filter(([k])=>k!=='wgs84').map(([k,d])=>`<option value="${k}" ${v.to===k?'selected':''}>${d.title}</option>`).join('')}</select></label>${zoneField(v)}${area(v,'Points · Nom ; valeur 1 ; valeur 2. Les degrés, minutes et secondes sont acceptés.')}
        <label class="wide">Paramètres Helmert vers WGS 84 (facultatif)<input name="helmert" value="${esc(v.helmert)}" placeholder="TX ; TY ; TZ (m) ; RX ; RY ; RZ (″) ; échelle (ppm)"></label><label>Sens des rotations<select name="turn"><option value="position" ${v.turn==='position'?'selected':''}>Vecteur position</option><option value="frame" ${v.turn==='frame'?'selected':''}>Rotation du repère</option></select></label><label>Origine des paramètres<input name="origin" value="${esc(v.origin)}" maxlength="160" placeholder="Document, service, date"></label>
        ${area(v,'Points connus dans le système local, pour contrôler (facultatif) · Nom ; X ; Y','known',3)}`,
      run(v){
        // Paramètres fournis par un géomètre ou un service : ils remplacent les translations EPSG du système local.
        let params;const local=v.datum==='wgs84'?v.to:v.datum
        if(v.helmert.trim()){
          const p=v.helmert.split(/[;\t]/).map(number);if(p.length!==3&&p.length!==7)throw Error('Trois translations, ou sept paramètres, séparés par des points-virgules.')
          if(!v.origin.trim())throw Error('Indiquez l’origine des paramètres Helmert.')
          if(p.slice(0,3).some(n=>Math.abs(n)>2000)||p.slice(3,6).some(n=>Math.abs(n)>60)||Math.abs(p[6]||0)>200)throw Error('Paramètres hors des ordres de grandeur attendus. Vérifiez les unités.')
          const s=v.turn==='frame'?-1:1;params={shift:p.slice(0,3),rotation:(p.length===7?p.slice(3,6):[0,0,0]).map(n=>s*n||0),scale:p[6]||0}
        }
        const zone=+v.zone,d=core.datums[v.datum],to=core.datums[local],rows=grid(v.points).slice(0,2000).map(c=>{
          if(c.length<3)c.unshift('P')
          const [lon,lat]=v.from==='geo'?[core.parseAngle(c[2]),core.parseAngle(c[1])]:core.fromUtm(number(c[1]),number(c[2]),zone,d.ellipsoid)
          const [wlon,wlat]=core.toWgs84(lon,lat,v.datum,params),utm=core.toUtm(wlon,wlat,zone),old=core.fromWgs84(wlon,wlat,local,params)
          return {name:c[0],lat:wlat,lon:wlon,utm,old:core.toUtm(old[0],old[1],zone,'clarke')}
        })
        if(!rows.length)throw Error('Saisissez au moins un point.')
        const title=to.title.split(' ·')[0],known=v.known.trim()?grid(v.known).map(c=>{if(c.length<3)throw Error('Point connu · Nom ; X ; Y attendus.');const r=rows.find(x=>x.name===c[0]);if(!r)throw Error('Point connu « '+c[0].slice(0,40)+' » absent de la liste à convertir.');const dx=r.old[0]-number(c[1]),dy=r.old[1]-number(c[2]);return [c[0],dx,dy,Math.hypot(dx,dy)]}):[]
        return {html:table(['Point','Latitude WGS 84','Longitude WGS 84','X UTM '+zone,'Y UTM '+zone,'X '+title,'Y '+title],rows.map(r=>[esc(r.name),r.lat.toFixed(8),r.lon.toFixed(8),nf(r.utm[0],3),nf(r.utm[1],3),nf(r.old[0],3),nf(r.old[1],3)]))+
          facts(rows.slice(0,3).map(r=>[esc(r.name),core.dms(r.lat,'lat')+' · '+core.dms(r.lon,'lon')]))+(known.length?'<h3>Écarts sur vos points connus</h3>'+table(['Point','Écart X (m)','Écart Y (m)','Écart total (m)'],known.map(k=>[esc(k[0]),...k.slice(1).map(n=>nf(Math.round(n*1e3)/1e3+0,3))])):'')+'<p class="ls-note">'+(params?'Paramètres saisis pour '+esc(title)+' · origine : '+esc(v.origin.trim())+'.':'Les systèmes locaux utilisent les translations publiées par le registre EPSG.')+' Contrôlez toujours le résultat sur un point connu avant une implantation.</p>',
          exports:['csv','kml'],plots:rows.map(r=>({name:r.name,ring:[[r.lon,r.lat]]})),geo:true,csv:[['Point','Latitude','Longitude','X UTM','Y UTM','X '+title,'Y '+title],...rows.map(r=>[r.name,r.lat,r.lon,...r.utm,...r.old])]}
      }},
    cheminement:{
      form:v=>`<label>X de départ<input name="x" value="${esc(v.x)}" inputmode="decimal"></label><label>Y de départ<input name="y" value="${esc(v.y)}" inputmode="decimal"></label><label>X d’arrivée connu<input name="ex" value="${esc(v.ex)}" inputmode="decimal" placeholder="Vide si fermé"></label><label>Y d’arrivée connu<input name="ey" value="${esc(v.ey)}" inputmode="decimal" placeholder="Vide si fermé"></label>${area(v,'Côtés · Gisement en grades ; Distance en mètres')}`,
      run(v){
        const start=[number(v.x),number(v.y)],end=v.ex.trim()||v.ey.trim()?[number(v.ex),number(v.ey)]:null
        const t=core.traverse({start,end,legs:grid(v.points).map(c=>({bearing:number(c.at(-2)),distance:number(c.at(-1))}))})
        return {html:facts([['Écart de fermeture',nf(t.error,3)+' m',t.ratio<2000?'bad':''],['Précision relative',t.ratio===Infinity?'Exacte':'1 / '+nf(t.ratio,0)],['Longueur',nf(t.length)+' m'],['Écart X et Y',nf(t.dx,3)+' · '+nf(t.dy,3)]])+
          table(['Sommet','X brut','Y brut','X compensé','Y compensé'],t.points.map((p,i)=>['S'+(i+1),nf(t.raw[i][0],3),nf(t.raw[i][1],3),nf(p[0],3),nf(p[1],3)]))+'<p class="ls-note">Compensation proportionnelle aux longueurs. Comparez l’écart à la tolérance prévue par votre cahier des charges.</p>',
          exports:['csv'],csv:[['Sommet','X compensé','Y compensé'],...t.points.map((p,i)=>['S'+(i+1),...p])]}
      }},
    division:{
      form:v=>`<label>Nombre de parts<input name="n" type="number" min="2" max="200" value="${esc(v.n)}"></label><label>Côté de façade<input name="side" type="number" min="1" value="${+v.side+1}"></label>${zoneField(v)}${area(v,'Sommets dans l’ordre · Point ; X ; Y')}`,
      run(v){
        const ring=core.readPoints(v.points).map(p=>[p.x,p.y]),parts=core.divide(ring,+v.n,+v.side-1),total=core.area(ring)
        return {html:sketch(ring,parts)+facts([['Terrain',nf(total)+' m²'],['Surface par part',nf(total/parts.length)+' m²'],['Parts',parts.length]])+
          table(['Part','Surface (m²)','Périmètre (m)','Sommets'],parts.map((p,i)=>['Part '+(i+1),nf(core.area(p)),nf(core.perimeter(p)),p.length]))+'<p class="ls-note">Projet de partage sans voirie ni servitude. Un géomètre-expert doit établir le plan définitif.</p>',
          exports:['dxf','kml','geojson','csv','parcels'],plots:parts.map((p,i)=>({name:'Part '+(i+1),ring:p}))}
      }},
    cubature:{
      form:v=>area(v,'Profils · Distance (m) ; Aire de déblai (m²) ; Aire de remblai (m²)'),
      run(v){
        const rows=grid(v.points).map(c=>({at:number(c[0]),cut:number(c[1]),fill:number(c[2]??'0')}))
        if(rows.some(r=>r.cut<0||r.fill<0))throw Error('Les aires doivent être positives.')
        const r=core.earthwork(rows)
        return {html:facts([['Déblais',nf(r.cut)+' m³'],['Remblais',nf(r.fill)+' m³'],[r.balance>=0?'Excédent à évacuer':'Apport nécessaire',nf(Math.abs(r.balance))+' m³']])+table(['Profil','Distance','Déblai','Remblai'],rows.map((p,i)=>['P'+(i+1),nf(p.at),nf(p.cut),nf(p.fill)]))+'<p class="ls-note">Moyenne des aires entre profils successifs, sans foisonnement.</p>',exports:['csv'],csv:[['Distance','Déblai','Remblai'],...rows.map(p=>[p.at,p.cut,p.fill])]}
      }},
    implantation:{
      form:v=>`<label>Tolérance (m)<input name="tol" value="${esc(v.tol)}" inputmode="decimal"></label>${area(v,'Coordonnées du projet · Point ; X ; Y','points',6)}${area(v,'Coordonnées levées sur le terrain · Point ; X ; Y','real',6)}`,
      run(v){
        const rows=core.compare(core.readPoints(v.real),core.readPoints(v.points),number(v.tol)),bad=rows.filter(r=>!r.ok&&!r.missing).length
        return {html:facts([['Points contrôlés',rows.filter(r=>!r.missing).length],['Hors tolérance',bad,bad?'bad':''],['Erreur moyenne quadratique',nf(core.rmse(rows)*100,1)+' cm']])+
          table(['Point','Écart X (cm)','Écart Y (cm)','Écart (cm)','Résultat'],rows.map(r=>r.missing?[esc(r.name),'','','','Absent du projet']:[esc(r.name),nf(r.dx*100,1),nf(r.dy*100,1),nf(r.gap*100,1),`<span class="tb-tag ${r.ok?'ok':'danger'}">${r.ok?'Conforme':'À reprendre'}</span>`])),
          exports:['csv'],csv:[['Point','Écart X','Écart Y','Écart','Résultat'],...rows.map(r=>[r.name,r.dx??'',r.dy??'',r.gap??'',r.missing?'Absent du projet':r.ok?'Conforme':'À reprendre'])]}
      }},
    partage:{
      form:v=>`<label>Montant ou surface à répartir<input name="total" value="${esc(v.total)}" inputmode="decimal"></label>${area(v,'Bénéficiaires · Nom ; nombre de parts',undefined,6)}`,
      run(v){
        const rows=grid(v.points).map(c=>[c[0],number(c[1])]),total=number(v.total),sum=rows.reduce((n,r)=>n+r[1],0)
        if(total<=0||!Number.isInteger(total))throw Error('Saisissez un total entier et positif.')
        if(rows.some(r=>r[1]<0)||!sum)throw Error('Les parts doivent être positives.')
        const got=core.shares(total,rows.map(r=>r[1]))
        return {html:table(['Bénéficiaire','Parts','Part (%)','Attribution'],rows.map((r,i)=>[esc(r[0]),nf(r[1]),nf(r[1]/sum*100),nf(got[i],0)]))+facts([['Total réparti',nf(got.reduce((a,b)=>a+b,0),0)]])+'<p class="ls-note">Répartition arithmétique. Les parts d’une succession doivent être fixées par le notaire.</p>',exports:['csv'],csv:[['Bénéficiaire','Parts','Attribution'],...rows.map((r,i)=>[...r,got[i]])]}
      }}
  }
  // Les outils sont rangés par famille · public/surveyor-tools.js complète cette liste.
  const families={terrain:['Terrain','pin',['implantation']],calcul:['Calculs','route',['contour','conversion','cheminement','division','partage']],relief:['Relief','building',['cubature']],plans:['Plans','file',[]]}
  const familyOf=key=>Object.keys(families).find(f=>families[f][2].includes(key))
  const labels={xml:'LandXML',carnet:'Enregistrer au carnet',mnt:'Vers le modèle de terrain',dessin:'Vers le plan coté',sheet:'Imprimer le plan',pdf:'Enregistrer le PDF',report:'Imprimer le rapport',dxf:'DXF (AutoCAD)',kml:'KML (Google Earth)',geojson:'GeoJSON',csv:'CSV (Excel)',plan:'Imprimer le plan de projet',save:'Créer la parcelle',parcels:'Créer les parcelles',maps:'Itinéraire'}
  function renderAtelier(tab){
    if(tab)memory.tab=tab
    if(!tools[memory.tab])memory.tab='contour'
    const key=memory.tab,tool=tools[key],v=memory.values[key],family=familyOf(key)
    el('content').innerHTML=`<section class="ls ls-topo" aria-label="Atelier topographique">
      <div class="ls-family" role="group" aria-label="Familles d’outils">${Object.entries(families).filter(([,f])=>f[2].length).map(([k,[name,symbol,list]])=>`<button type="button" data-family="${k}" aria-pressed="${k===family}">${icon(symbol,17)}<span>${name}</span><b>${list.length}</b></button>`).join('')}</div>
      <div class="tb-groups" role="tablist" aria-label="Outils">${families[family][2].map(k=>[k,tabs[k]]).map(([k,[name,symbol]])=>`<button type="button" role="tab" aria-selected="${k===key}" data-tab="${k}">${icon(symbol,16)}<span>${name}</span></button>`).join('')}</div>
      <div class="ls-work"><form class="ls-panel"><div class="ls-fields">${tool.form(v)}</div><div class="ls-form-foot">${tool.plain?'':'<button type="button" class="ls-link" data-reset>Remettre l’exemple</button><button type="button" class="ls-link" data-file>Charger un fichier</button>'}${tool.points&&landSheets.right('points',sessionUser)?'<button type="button" class="ls-link" data-survey>Reprendre un levé</button>':''}</div></form>
      <section class="ls-panel" aria-live="polite" data-out></section></div></section>`
    const host=el('content').firstElementChild,form=host.querySelector('form'),out=host.querySelector('[data-out]')
    let result
    const run=()=>{
      for(const [k,f] of Object.entries(Object.fromEntries(new FormData(form))))v[k]=f
      try{
        result=tool.run(v)
        const allowed=result.exports.filter(x=>!['dxf','xml','kml','geojson','csv','pdf'].includes(x)||canExport()).filter(x=>!['save','parcels'].includes(x)||landSheets.right('parcelles',sessionUser,'write')).filter(x=>x!=='carnet'||landSheets.right('points',sessionUser,'write'))
        out.innerHTML=result.html+(allowed.length?`<div class="ls-exports">${allowed.map(x=>`<button type="button" class="btn${['save','parcels','plan','sheet'].includes(x)?' primary':''}" data-x="${x}">${labels[x]}</button>`).join('')}</div>`:'')
        tool.mount?.(out,v,{form,run,render:renderAtelier})
      }catch(e){result=null;out.innerHTML=`<p class="ls-warn">${icon('alert',16)} ${esc(e.message)}</p>`}
    }
    let wait
    form.oninput=()=>{clearTimeout(wait);wait=0;if(!tool.heavy)return run();wait=setTimeout(()=>{wait=0;if(form.isConnected)run()},250)}
    form.onchange=e=>{if(tool.shape?.includes(e.target.name)){run();tool.change?.(e.target.name,v);renderAtelier();el('content').querySelector('[name='+e.target.name+']').focus()}}
    form.onsubmit=e=>e.preventDefault()
    const active=host.querySelector('[aria-selected=true]')
    active.parentNode.scrollLeft=active.offsetLeft-40
    host.onclick=e=>{
      const b=e.target.closest('button')
      if(!b)return
      if(b.dataset.tab)return renderAtelier(b.dataset.tab)
      if(b.dataset.family)return b.dataset.family===family?null:renderAtelier(families[b.dataset.family][2][0])
      if(b.dataset.do)return tool.act[b.dataset.do](v,{form,out,run,render:renderAtelier,button:b})
      if('survey' in b.dataset)return pickSurvey(tool,v)
      if('reset' in b.dataset){memory.values[key]={...sample[key]};return renderAtelier()}
      if('file' in b.dataset){
        const input=document.createElement('input')
        input.type='file';input.accept=tool.load?'.csv,.tsv,.xlsx,.txt,'+(tool.accept||'.gsi,.sdr,.rw5,.raw,.tops,.jxl,.xml,.dxf,.las,.laz,.obj'):'.csv,.tsv,.xlsx'
        input.onchange=async()=>{try{if(tool.load&&!/\.(csv|tsv|xlsx)$/i.test(input.files[0].name)){toast(await tool.load(input.files[0],v));return renderAtelier()}const rows=await logisLotImport.read(input.files[0],5000);form.elements[tool.field||tool.points||'points'].value=rows.map(r=>Array.from(r.cells||r,c=>c??'').join(' ; ')).join('\n');run()}catch(err){toast(err.message,'error')}}
        return input.click()
      }
      // Un export demandé juste après une saisie part toujours du dernier calcul.
      if(b.dataset.x&&wait){clearTimeout(wait);wait=0;run()}
      if(b.dataset.x&&result)deliver(b.dataset.x,result,v)
    }
    run()
  }
  function deliver(kind,r,v){
    const zone=+v.zone||30,geo=()=>r.geo?r.plots:r.plots.map(p=>({...p,ring:p.ring.map(q=>lonlat(q,zone))})),name='atelier-'+memory.tab+'-'+today()
    const cell=x=>typeof x==='number'?String(Math.round(x*1e8)/1e8).replace('.',','):landGrid.safe(x)
    const csv=r.csv||[['Terrain','Sommet','X','Y'],...(r.plots||[]).flatMap(p=>p.ring.map((q,i)=>[p.name,p.names?.[i]||'S'+(i+1),...q]))]
    if(['dxf','xml','kml','geojson','csv','pdf'].includes(kind)&&!canExport())return toast('Export non autorisé pour ce compte.','error')
    if(r.does?.[kind])return r.does[kind](name)
    if(kind==='dxf')landGrid.download(name+'.dxf',planDxf.plots(r.plots),'application/dxf')
    else if(kind==='kml')landGrid.download(name+'.kml',core.kml(geo()),'application/vnd.google-earth.kml+xml')
    else if(kind==='geojson')landGrid.download(name+'.geojson',core.geojson(geo()),'application/geo+json')
    else if(kind==='csv')landGrid.download(name+'.csv','\ufeff'+csv.map(l=>l.map(cell).join(';')).join('\r\n'))
    else if(kind==='maps')window.open('https://www.google.com/maps/dir/?api=1&destination='+r.center.map(n=>n.toFixed(6)).join(),'_blank','noopener')
    else if(kind==='plan')printPlan(r,v)
    else{
      const rows=r.plots.map(p=>{const [lon,lat]=lonlat(core.centroid(p.ring),zone);return {designation:(kind==='parcels'?'Projet · ':'')+p.name,levee:Math.round(core.area(p.ring)*100)/100,lat:+lat.toFixed(7),lon:+lon.toFixed(7),...(zone===30?{contour:p.ring.map(q=>q.map(n=>n.toFixed(3)).join(' ')).join('\n')}:{})}})
      open('parcelles',{mode:'grille',search:''})
      landGrid.add('parcelles',rows)
      toast(rows.length>1?rows.length+' parcelles créées':'Parcelle créée')
    }
  }
  function printPlan(r,v){
    const [plot]=r.plots,s=core.area(plot.ring),a=state.agency[0],b='border:1px solid #9db3ad;padding:4px'
    printSheet('Plan de projet · '+plot.name,`<style>.mark{position:fixed;top:42%;left:0;right:0;text-align:center;transform:rotate(-28deg);font-size:34pt;font-weight:700;color:#b91c1c22;z-index:2}</style><div class="mark">PROJET<br>NON VALABLE POUR VENTE</div>
      <header><strong>${esc(a.name)}</strong> · ${esc(a.phone)}</header><h1>${esc(plot.name)}</h1><p>UTM fuseau ${esc(v.zone)} nord, WGS 84 · Surface ${nf(s)} m² · Contenance ${core.contenance(s)} · Périmètre ${nf(core.perimeter(plot.ring))} m</p>${sketch(plot.ring,[],plot.names)}
      <table style="width:100%;border-collapse:collapse"><tr>${['Borne','X (m)','Y (m)','Vers','Distance (m)','Gisement (gr)'].map(h=>`<th style="${b}">${h}</th>`).join('')}</tr>${core.pairs(plot.ring).map(([p,q],i)=>`<tr>${[esc(plot.names[i]),nf(p[0],3),nf(p[1],3),esc(plot.names[(i+1)%plot.ring.length]),nf(core.distance(p,q),3),nf(core.bearing(p,q),4)].map(c=>`<td style="${b}">${c}</td>`).join('')}</tr>`).join('')}</table>
      <h2>Reconnaissance des limites</h2><table style="width:100%;border-collapse:collapse"><tr>${['Propriétaire','Riverain nord','Riverain est','Riverain sud','Riverain ouest','Géomètre'].map(h=>`<td style="${b};height:70px;vertical-align:top">${h}</td>`).join('')}</tr></table>
      <p><small>Plan établi le ${landGrid.text({type:'date'},today())} à partir des coordonnées saisies. Il ne remplace ni un extrait topographique officiel, ni un plan de bornage signé par un géomètre-expert.</small></p>`,{qr:false})
  }

  // --- Couverture ------------------------------------------------------------
  const states={L:['Disponible','ok'],E:['Déjà présent','ok'],P:['Partiel','warn'],X:['Service externe requis','info'],N:['Non réalisé','muted']}
  let coverage,filter={q:'',s:'',p:''}
  async function renderCouverture(){
    const host=el('content')
    if(!coverage){
      host.innerHTML='<p class="ls-none">Chargement du relevé…</p>'
      try{const r=await fetch('/land-coverage.json');if(!r.ok)throw Error();coverage=await r.json()}
      catch{if(page==='foncier-suivi')host.innerHTML='<p class="ls-warn">Relevé indisponible sans connexion. Réessayez une fois en ligne.</p>';return}
      if(page!=='foncier-suivi')return
    }
    const {items,pillars}=coverage,count=k=>items.filter(i=>i[3]===k).length
    host.innerHTML=`<section class="ls"><div class="ls-panel"><div class="ls-split tall">${Object.entries(states).map(([k,[n,c]])=>`<i class="${c}" data-k="${k}" style="flex:${count(k)}" title="${n} · ${count(k)}"></i>`).join('')}</div>
      <div class="ls-legend">${Object.entries(states).map(([k,[n,c]])=>`<button type="button" data-s="${k}" aria-pressed="${filter.s===k}"><i class="${c}" data-k="${k}"></i>${n}<b>${count(k)}</b></button>`).join('')}</div>
      <p class="ls-note">Relevé interne des 500 exigences. « Service externe requis » signale une convention, un contrat ou un matériel que l’agence doit obtenir. Aucune homologation officielle n’est revendiquée.</p></div>
      <div class="ls-filter"><label class="tb-search">${icon('search',16)}<input type="search" aria-label="Rechercher une exigence" placeholder="Rechercher une exigence ou un numéro" value="${esc(filter.q)}"></label><select aria-label="Pilier"><option value="">Tous les piliers</option>${pillars.map((p,i)=>`<option value="${i+1}" ${filter.p===String(i+1)?'selected':''}>${i+1}. ${esc(p)}</option>`).join('')}</select></div>
      <p role="status" data-n></p><div class="ls-reqs" data-list></div></section>`
    const draw=()=>{
      const q=landSheets.plain(filter.q).split(' ').filter(Boolean)
      const rows=items.filter(i=>(!filter.s||i[3]===filter.s)&&(!filter.p||String(i[1])===filter.p)&&q.every(x=>/^\d+$/.test(x)?String(i[0])===x:landSheets.plain(i[2]+' '+i[5]).includes(x)))
      host.querySelector('[data-n]').textContent=rows.length+' exigence'+(rows.length>1?'s':'')
      host.querySelector('[data-list]').innerHTML=rows.slice(0,120).map(([n,p,t,s,where,note])=>`<article><b>${n}</b><div><p>${esc(t)}</p><small>${esc(pillars[p-1])}${note?' · '+esc(note):''}</small></div><span class="tb-tag ${states[s][1]}">${states[s][0]}</span>${where&&target(where)?`<button type="button" class="btn" data-w="${esc(where)}">Ouvrir</button>`:''}</article>`).join('')+(rows.length>120?'<p class="ls-none">120 premiers résultats. Affinez la recherche.</p>':'')
    }
    host.querySelector('input').oninput=e=>{filter.q=e.target.value;draw()}
    host.querySelector('select').onchange=e=>{filter.p=e.target.value;draw()}
    host.firstElementChild.onclick=e=>{
      const b=e.target.closest('button')
      if(b?.dataset.s){filter.s=filter.s===b.dataset.s?'':b.dataset.s;host.querySelectorAll('[data-s]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.s===filter.s)));draw()}
      if(b?.dataset.w)target(b.dataset.w)?.()
    }
    draw()
  }
  // Destination d’une exigence, uniquement si le compte y a accès.
  function target(where){
    const [kind,key]=where.split(':')
    if(kind==='r')return Object.hasOwn(nav,key)&&allows(key)&&!hiddenRental(key)&&(key!=='caseFiles'||state.caseFiles)&&(key!=='finance'||canFinance())&&(key!=='accounting'||canFinance())?()=>go(key):null
    if(kind==='t')return ()=>{memory.tab=key;go('atelier-topo')}
    if(kind==='g')return window.canOpenGeo560?.(key)?()=>openGeo560(null,{tab:key}):null
    if(kind==='tableur')return ()=>go('tableur')
    return landGrid.readable().some(d=>d.key===kind)?()=>open(kind):null
  }
  function pickSurvey(tool,v){
    const ctx=landGrid.ctx(),count=ctx.index('points','leve'),list=ctx.rows('leves').filter(l=>count.get(l.id)?.length),loose=ctx.rows('points').filter(p=>!p.leve).length
    if(!list.length&&!loose)return toast('Aucun point dans le carnet. Importez un fichier ou saisissez les points.','error')
    const box=modal('Reprendre un levé',`<ul class="ls-alerts">${[...list.map(l=>[l.id,l.chantier,count.get(l.id).length]),...(loose?[[0,'Points sans levé',loose]]:[])].map(([id,n,c])=>`<li><button type="button" data-leve="${id}"><span><b>${esc(n)}</b><small>${accord(c,'point(s)')}</small></span>${icon('right',15)}</button></li>`).join('')}</ul>`,520)
    box.onclick=e=>{
      const b=e.target.closest('[data-leve]');if(!b)return
      const rows=(+b.dataset.leve?count.get(+b.dataset.leve):ctx.rows('points').filter(p=>!p.leve)).filter(p=>p.x!=null&&p.y!=null),cell=n=>n==null?'':String(n).replace('.',',')
      v[tool.points]=rows.map(p=>[p.nom,cell(p.x),cell(p.y),cell(p.z),p.code||''].join(' ; ')).join('\n')
      closeModal();renderAtelier();toast(accord(rows.length,'point(s) repris'))
    }
  }
  const extend=(family,key,[name,symbol],tool,values)=>{tools[key]=tool;tabs[key]=[name,symbol];memory.values[key]={...values};sample[key]={...values};families[family][2].push(key)}
  const send=(key,values)=>{Object.assign(memory.values[key],values);memory.tab=key;page==='atelier-topo'?renderAtelier():go('atelier-topo')}
  globalThis.landAtelier={extend,send,values:key=>memory.values[key],kit:{table,facts,warnText,zoneField,area,number,grid,lonlat},sketch,open:tab=>{memory.tab=tab;go('atelier-topo')}}
  Object.assign(globalThis,{renderFoncier,renderAtelier,renderCouverture})
})()
