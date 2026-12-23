// Contrôle cadastral · vérification des terrains, lots et lotissements, consultations officielles et import de couches.
;(()=>{
  const geo=landGeo,nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const can=(sheet,perm='read')=>landSheets.right(sheet,sessionUser,perm)
  const memory={tab:'parcelles',id:null,level:'',search:'',file:null}
  const kinds={parcelles:['Terrains','parcelle'],lots:['Lots','lot'],developments:['Lotissements','lotissement']}
  const tones={danger:['À corriger','alert'],warn:['À vérifier','clock'],off:['Non contrôlé','info'],ok:['Conforme','tick']}
  const tag=(tone,text)=>`<span class="lp-tone ${tone==='off'?'mute':tone}">${esc(text)}</span>`
  const stateTone=s=>s==='Conforme'?'ok':['Discordance','Introuvable'].includes(s)?'danger':s==='À refaire'?'warn':s==='En attente'?'info':'mute'
  const data=()=>{const projects=new Map(state.developments.map(d=>[d.id,d])),now=today();return {ctx:landGrid.ctx(),lots:state.lots,developments:state.developments,blocks:l=>landLotBlocks(l,projects,now)}}
  const rowsOf=(d,k)=>k==='parcelles'?d.ctx.rows('parcelles'):k==='lots'?d.lots.filter(l=>l.status!=='Inactif'):d.developments
  const place=(d,l)=>d.developments.find(x=>x.id===l.developmentId)
  const name=(d,k,r)=>k==='parcelles'?r.designation:k==='lots'?'Lot '+[r.blockCode,r.number].filter(Boolean).join(' · ')+' · '+(place(d,r)?.name||''):r.name
  const where=(d,k,r)=>k==='parcelles'?[r.commune,r.quartier,r.lotissement].filter(Boolean).join(' · '):k==='lots'?[place(d,r)?.city,nf(r.area)+' m²',r.status].filter(Boolean).join(' · '):[r.city,nf(r.area||0)+' m²'].filter(Boolean).join(' · ')
  const show=(tab,id)=>{Object.assign(memory,{tab,id});if(page==='foncier-cadastre')render();else go('foncier-cadastre')}

  function mount(html,on){
    el('content').innerHTML=`<section class="ls lpi"><div class="ls-tabs" role="tablist" aria-label="Contrôle cadastral">${[...Object.entries(kinds).map(([k,[n]])=>[k,n]),['import','Importer une couche']].map(([k,n])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${k===memory.tab}">${n}</button>`).join('')}</div>${html}</section>`
    const root=el('content').firstElementChild
    root.onclick=e=>{
      const b=e.target.closest('button');if(!b)return
      const d=b.dataset
      if(d.tab)return Object.assign(memory,{tab:d.tab,id:null,level:'',search:'',file:null}),render()
      if(d.edit){const [sheet,id]=d.edit.split(':');return landPilot.edit(sheet,+id)}
      if(d.stock)return showRecord(d.stock.split(':')[0],+d.stock.split(':')[1])
      for(const [k,fn] of Object.entries(on))if(d[k]!==undefined)return fn(d[k],b)
    }
    return root
  }
  // Les limites administratives arrivent après le premier affichage, sans couper une recherche en cours.
  let asked=false
  function limits(){
    if(asked||landRef.data)return
    asked=true
    landRef.load().then(()=>{if(page==='foncier-cadastre'&&!el('dialog').open&&memory.tab!=='import'&&!document.activeElement?.matches('.lpi input'))render()},()=>{asked=false})
  }
  function render(){
    if(memory.tab==='import')return importer()
    limits()
    const d=data(),k=memory.tab,row=memory.id&&rowsOf(d,k).find(r=>r.id===memory.id)
    if(row)return sheet(d,k,row)
    memory.id=null
    const list=rowsOf(d,k).map(r=>{const checks=geo.check(d,k,r);return {r,checks,level:geo.level(checks),bad:checks.filter(c=>c.tone==='danger')}})
    const n=l=>list.filter(x=>x.level===l).length,rank={danger:0,warn:1,ok:2}
    const services=list.flatMap(x=>geo.services(d.ctx,k,x.r)),done=services.filter(s=>s.state==='Conforme').length
    const root=mount(`<div class="ls-kpis"><div class="ls-kpi"><span>${kinds[k][0]} contrôlés</span><strong>${nf(list.length)}</strong><small>À partir de vos registres</small></div>
      <div class="ls-kpi ${n('danger')?'bad':''}"><span>À corriger</span><strong>${nf(n('danger'))}</strong><small>Doublon, empiètement ou discordance</small></div>
      <div class="ls-kpi"><span>À vérifier</span><strong>${nf(n('warn'))}</strong><small>Renseignement ou preuve à compléter</small></div>
      <div class="ls-kpi"><span>Consultations officielles</span><strong>${nf(done)} <em>sur ${nf(services.length)}</em></strong><small>Résultat conforme et encore valable</small></div></div>
      <div class="lpi-bar"><div class="lpi-filters" role="group" aria-label="Filtrer">${[['','Tous'],['danger','À corriger'],['warn','À vérifier'],['ok','Conformes']].map(([l,t])=>`<button type="button" class="btn" data-level="${l}" aria-pressed="${l===memory.level}">${t}</button>`).join('')}</div>
      <label class="tb-search">${icon('search',16)}<input type="search" aria-label="Rechercher" placeholder="Nom, îlot, lot, commune" value="${esc(memory.search)}"></label></div>
      <div class="lpi-list" data-list>${list.sort((a,b)=>rank[a.level]-rank[b.level]||b.bad.length-a.bad.length||String(name(d,k,a.r)).localeCompare(String(name(d,k,b.r)),'fr')).filter(x=>!memory.level||x.level===memory.level).slice(0,300).map(x=>`<article class="ls-panel" data-find="${esc(landSheets.plain([name(d,k,x.r),where(d,k,x.r),x.r.ilot,x.r.lot,x.r.section,x.r.numero,x.r.idufci,x.r.cadastralRef].filter(Boolean).join(' ')))}"><div><h2><button type="button" class="ph-link" data-open="${x.r.id}">${esc(name(d,k,x.r))}</button></h2><p>${esc(where(d,k,x.r))}</p>${x.bad.length?`<small>${esc(x.bad.slice(0,3).map(c=>c.title).join(' · '))}</small>`:''}</div>${tag(x.level,tones[x.level][0])}<div class="lpi-act"><button type="button" class="btn" data-open="${x.r.id}">Voir le contrôle</button></div></article>`).join('')||'<p class="ls-none">Rien à afficher ici.</p>'}</div>
      ${list.length>300?'<p class="ls-none">Les 300 premiers sont affichés. Utilisez les filtres.</p>':''}`,
      {level:l=>{memory.level=l;render()},open:id=>{memory.id=+id;render();scrollTo(0,0)}})
    const find=()=>{const q=landSheets.plain(memory.search);for(const a of root.querySelectorAll('[data-find]'))a.hidden=!a.dataset.find.includes(q)}
    root.querySelector('[type=search]').oninput=e=>{memory.search=e.target.value;find()}
    find()
  }

  // --- Fiche de contrôle --------------------------------------------------------
  function sheet(d,k,row){
    const checks=geo.check(d,k,row),level=geo.level(checks),list=geo.services(d.ctx,k,row),write=can('verifications','write')
    const seen=(d.ctx.index('verifications',{parcelles:'parcelle',lots:'lot',developments:'lotissement'}[k]).get(row.id)||[]).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
    const mapped=k==='parcelles'?row:k==='lots'?geo.match(d,'lots',row):null
    const link=c=>c.sheet?`<button type="button" class="ls-link" data-edit="${c.sheet}:${c.id}">Ouvrir</button>`:c.lot?`<button type="button" class="ls-link" data-stock="lots:${c.lot}">Ouvrir</button>`:''
    mount(`<div class="lpi-bar"><button type="button" class="btn" data-back>${icon('right',16)} Tous les ${kinds[k][0].toLowerCase()}</button>
        ${k==='parcelles'?`<button type="button" class="btn" data-edit="parcelles:${row.id}">${icon('edit',16)} Modifier la parcelle</button>`:`<button type="button" class="btn" data-stock="${k}:${row.id}">${icon('file',16)} Ouvrir la fiche</button>`}
        ${mapped&&geo.shape(mapped)?`<button type="button" class="btn" data-map="${mapped.id}">${icon('map',16)} Voir sur la carte</button>`:''}${canExport()?`<button type="button" class="btn" data-print>${icon('print',16)} Imprimer le rapport</button>`:''}</div>
      <section class="ls-panel lpi-who"><header><h2>${esc(name(d,k,row))}</h2>${tag(level,tones[level][0])}</header><p>${esc(where(d,k,row))}</p></section>
      <div class="ls-cols"><section class="ls-panel"><header><h2>Contrôles automatiques</h2><small>${accord(checks.length,'contrôle(s)')}</small></header><ul class="lca-checks">${checks.map(c=>`<li><i class="${c.tone}">${icon(tones[c.tone][1],15)}</i><div><b>${esc(c.title)}</b><small>${esc(c.detail)}</small></div><span class="lca-word">${tones[c.tone][0]}</span>${link(c)}</li>`).join('')}</ul></section>
      <section class="ls-panel"><header><h2>Consultations officielles</h2><small>Portail ou guichet</small></header><ul class="lca-services">${list.map((s,i)=>`<li><div><b>${esc(s.name)}</b><small>${esc(s.ask)}</small>${s.reference?`<small>À rechercher · <strong>${esc(s.reference)}</strong></small>`:''}${s.last?`<small>Dernière · ${fmtDate(s.last.date)}${s.last.preuve?' · reçu '+esc(s.last.preuve):''}</small>`:''}</div>${tag(stateTone(s.state)==='mute'?'off':stateTone(s.state),s.state)}
        <div class="lca-act">${s.reference?`<button type="button" class="btn" data-copy="${esc(s.reference)}">${icon('copy',15)} Copier</button>`:''}${s.url?`<a class="btn" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" data-name="${esc(s.name)}" data-ref="${esc(s.reference||'')}" onclick="landProcedures.visit(this.dataset.name,this.href,this.dataset.ref)">${icon('link',15)} Portail</a>`:''}${write?`<button type="button" class="btn" data-log="${i}">Consigner</button>`:''}</div></li>`).join('')}</ul>
        <p class="ls-note">Ces services n’offrent pas d’interface ouverte aux logiciels tiers. Consultez-les, puis consignez le résultat ici. Vous pouvez changer l’adresse d’un portail dans le registre Services externes.</p></section></div>
      ${seen.length?`<section class="ls-panel"><header><h2>Historique des vérifications</h2><small>${seen.length}</small></header><div class="ls-scroll" tabindex="0"><table><thead><tr><th>Date</th><th>Service</th><th>Résultat</th><th>Référence</th><th></th></tr></thead><tbody>${seen.slice(0,50).map(v=>`<tr><td>${fmtDate(v.date)}</td><td>${esc(v.plateforme)}</td><td>${tag(stateTone(v.resultat||'En attente')==='mute'?'off':stateTone(v.resultat||'En attente'),v.resultat||'En attente')}</td><td>${esc(v.recherche||'')}</td><td><button type="button" class="ls-link" data-edit="verifications:${v.id}">Ouvrir</button></td></tr>`).join('')}</tbody></table></div></section>`:''}
      <p class="ls-note">Aide à la vérification, établie sur les données saisies. Seul le service compétent confirme un droit, un titre ou une limite.</p>`,
      {back:()=>{memory.id=null;render()},map:id=>landMap.focus(+id),
        copy:async t=>{try{await navigator.clipboard.writeText(t);toast('Référence copiée')}catch{toast('Copie impossible. Sélectionnez la référence.','error')}},
        log:i=>{const s=list[+i];landPilot.create('verifications',{objet:(s.name+' · '+name(d,k,row)).slice(0,240),plateforme:s.name,[{parcelles:'parcelle',lots:'lot',developments:'lotissement'}[k]]:row.id,...(s.reference?{recherche:s.reference.slice(0,240)}:{}),date:today()})},
        print:()=>{
          const table=(h,r)=>`<table style="width:100%;border-collapse:collapse"><tr>${h.map(x=>`<th style="text-align:left;border-bottom:1px solid #064E3B;padding:4px">${x}</th>`).join('')}</tr>${r.map(x=>`<tr>${x.map(v=>`<td style="border-bottom:1px solid #dde5e2;padding:4px">${esc(v)}</td>`).join('')}</tr>`).join('')}</table>`
          printSheet('Contrôle cadastral · '+name(d,k,row),`<header><strong>${esc(state.agency[0].name)}</strong></header><h1>Rapport de contrôle cadastral</h1><h2>${esc(name(d,k,row))}</h2><p>${esc(where(d,k,row))} · ${tones[level][0]}</p><h2>Contrôles</h2>${table(['Contrôle','État','Constat'],checks.map(c=>[c.title,tones[c.tone][0],c.detail]))}<h2>Consultations officielles</h2>${table(['Service','État','Dernière consultation','Reçu'],list.map(s=>[s.name,s.state,s.last?fmtDate(s.last.date):'',s.last?.preuve||'']))}<p><small>Aide interne à la vérification. Ce rapport ne remplace ni un état foncier, ni un bornage, ni l’avis du service compétent.</small></p><p>Établi le ${fmtDate(today())} par ${esc(sessionUser.name)}</p>`,{kind:'Rapport de contrôle cadastral'})
        }})
  }

  // --- Import de couches ----------------------------------------------------------
  function importer(){
    const f=memory.file,natures=k=>landSheets.sheets[k].columns.find(c=>c.key==='nature').options,targets=[['zones','Zones et servitudes'],['reperes','Repères et équipements'],['parcelles','Parcelles']].filter(([k])=>can(k,'write'))
    if(!targets.length)return void mount('<p class="ls-none">Votre rôle ne permet pas d’importer une couche.</p>',{})
    const target=targets.some(t=>t[0]===f?.target)?f.target:targets[0][0],fits=f?f.rows.filter(r=>target==='zones'?r.form!=='Point':target==='reperes'?r.form==='Point':r.form!=='Ligne'):[]
    const root=mount(`<section class="ls-panel lca-import"><header><h2>Importer une couche géographique</h2></header>
      <p class="ls-note">Fichier GeoJSON ou KML en WGS 84, 8 Mo au maximum. Il est lu sur votre appareil, rien n’est enregistré avant votre validation. Pour un plan DXF ou Shapefile, utilisez Bornage ou Carte GPS.</p>
      <label class="btn primary lca-file">${icon('up',16)} Choisir un fichier<input type="file" accept=".geojson,.json,.kml"></label><p class="g-error" role="alert"></p>
      ${f?`<form class="ls-fields"><p class="wide"><b>${esc(f.name)}</b> · ${accord(f.rows.length,'élément(s) lu(s)')}</p>
        <label>Enregistrer dans<select name="target">${targets.map(([k,n])=>`<option value="${k}" ${k===target?'selected':''}>${n}</option>`).join('')}</select></label>
        ${target!=='parcelles'?`<label>Nature<select name="nature" required><option value=""></option>${natures(target).map(n=>`<option ${n===f.nature?'selected':''}>${n}</option>`).join('')}</select></label>`:''}
        ${target==='zones'?`<label>Recul à respecter (m)<input name="recul" inputmode="decimal" value="${esc(f.recul||'')}"></label>`:''}
        <label>${target==='parcelles'?'Référence du fichier':'Source'}<input name="source" required maxlength="200" value="${esc(f.source||'')}" placeholder="Service, date ou numéro"></label>
        <div class="wide"><p>${accord(fits.length,'élément(s) convient(nent)')
          .replace('convient(nent)',fits.length>1?'conviennent':'convient')} à ce registre${f.rows.length-fits.length?' · '+accord(f.rows.length-fits.length,'autre(s) ignoré(s)'):''}.${f.holes?' '+accord(f.holes,'vide(s) intérieur(s)')+' non pris en compte : contrôlez les alertes à ces endroits.':''}${f.reduced?' '+accord(f.reduced,'tracé(s) allégé(s)')+' pour tenir dans le registre.':''}</p>
        <ul class="lpi-mini">${fits.slice(0,6).map(r=>`<li><span><b>${esc(r.name)}</b><small>${r.form}${r.area?' · '+nf(r.area)+' m²':''}</small></span></li>`).join('')}</ul>${fits.length>6?`<p class="ls-none">et ${nf(fits.length-6)} de plus</p>`:''}</div>
        <div class="g-actions wide"><button class="btn primary" ${fits.length?'':'disabled'}>Importer ${accord(fits.length,'élément(s)')}</button></div></form>`:''}</section>`,{})
    const error=root.querySelector('.g-error')
    root.querySelector('[type=file]').onchange=async e=>{
      const file=e.target.files[0];if(!file)return
      try{
        if(file.size>8*1024*1024)throw Error('Fichier de 8 Mo au maximum.')
        const text=await file.text(),read=/\.kml$/i.test(file.name)?geo.kml(text):geo.geojson(text)
        memory.file={...read,name:file.name,source:file.name.slice(0,200),target:read.rows.every(r=>r.form==='Point')&&can('reperes','write')?'reperes':target}
        importer()
      }catch(err){error.textContent=err.message}
    }
    const form=root.querySelector('form');if(!form)return
    const keep=()=>{for(const n of ['nature','recul','source'])if(form.elements[n])f[n]=form.elements[n].value}
    form.elements.target.onchange=e=>{keep();f.nature='';f.target=e.target.value;importer()}
    form.onsubmit=e=>{
      e.preventDefault();keep()
      try{
        const list=fits.map(r=>landSheets.clean(target,target==='zones'?{nom:r.name,nature:f.nature,forme:r.form,contour:r.contour,source:f.source,date:today(),...(f.recul?{recul:f.recul}:{})}:
          target==='reperes'?{nom:r.name,nature:f.nature,lon:r.at[0],lat:r.at[1],source:f.source}:{designation:r.name,lon:r.at[0],lat:r.at[1],reference:f.source,...(r.form==='Surface'?{contour:r.own,levee:Math.round(r.area*100)/100}:{})}))
        for(const c of list)landSheets.complete(target,c)
        landGrid.add(target,list)
        memory.file=null;toast(accord(list.length,'élément(s) importé(s)'));landMap.reset();go('foncier-carte')
      }catch(err){error.textContent=err.message;error.scrollIntoView({block:'center'})}
    }
  }
  function cards({ctx,card,rows,tag:mark,none}){
    const d=data(),bad=ctx.rows('parcelles').map(r=>[r,geo.check(d,'parcelles',r).filter(c=>c.tone==='danger')]).filter(x=>x[1].length).sort((a,b)=>b[1].length-a[1].length)
    card('foncier-cadastre','Contrôle cadastral',accord(bad.length,'terrain(s) à corriger'),bad.length?rows(bad.map(([r,l])=>[r.designation,l.slice(0,2).map(c=>c.title).join(' · '),mark('danger',accord(l.length,'point(s)'))])):none('Aucune anomalie sur les terrains enregistrés.'))
    const plots=ctx.rows('parcelles'),put=plots.filter(geo.shape),drawn=put.filter(r=>geo.shape(r).closed).length
    card('foncier-carte','Carte foncière','Sur '+accord(plots.length,'terrain(s)'),rows([['Terrains localisés','Point GPS ou contour',mark(put.length===plots.length?'ok':'warn',nf(put.length))],['Contours levés','Contrôle des chevauchements',mark('info',nf(drawn))],['Zones et servitudes','Contrôle des empiètements',mark(ctx.rows('zones').length?'info':'warn',nf(ctx.rows('zones').length))],['Repères','Calcul des distances',mark('info',nf(ctx.rows('reperes').length))]]))
  }
  landPilot.add({'foncier-cadastre':render})
  globalThis.landCadastre={show,cards,data,import(){memory.tab='import';memory.id=null;go('foncier-cadastre')}}
})()
