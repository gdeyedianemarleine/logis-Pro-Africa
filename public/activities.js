// Accès aux opérations existantes. Les droits serveur demeurent déterminants.
;(()=>{
  const directions={
    '@export':'admin','@bank':'enterprise-setup','@scanner':'scanner','@clients':'contacts',
    '@survey':'developments','@lots':'lots','@land':'lots','@simulate':'developments','@import':'lots',
    '@qr':'lots','@stock':'lots','@works':'developments','@crm':'crm','@maintenance':'properties',
    '@cash':'cashbox','@receipts':'payments','@accounting':'accounting','@payout':'finance',
    '@share':'contacts','@verify':'payments','@reminder':'contacts','@offline':'dashboard','@stats':'caseFiles','@menu':'dashboard'
  }
  const optional={EX189:'ruralRequest',EX304:'optionPolicy',EX305:'optionPolicy',EX030:'clientVerification',EX466:'originalReturn'}
  const domain=globalThis.logisExDomain
  function mode(){
    return state.transactionOnly||state.service==='land'?'land':state.service==='rental'?'rental':'both'
  }
  const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  function accessible(e){
    if(!sessionUser||!state)return false
    const def=e.caseType&&caseTools.find(e.caseType)
    const scope=domain(e,def?.link)
    if(mode()!=='both'&&scope!=='both'&&scope!==mode())return false
    if(e.caseType)return !!(def&&Array.isArray(state.caseFiles)&&Array.isArray(state[def.link])&&canWrite('caseFiles'))
    const k=e.key,route=directions[k]==='dashboard'&&mode()==='land'?'foncier':directions[k]
    if(!route||!allows(route)||hiddenRental(route))return false
    if(k==='@import')return canWrite('lots')
    if(k==='@survey')return canWrite('developments')
    if(k==='@works'||k==='@maintenance')return !!state.caseFiles
    if(k==='@stats')return !!state.caseFiles&&canExport()
    if(k==='@share'||k==='@reminder')return !!state.caseFiles&&canExport()&&canWrite('caseFiles')
    if(k==='@qr')return canExport()
    return true
  }
  const catalogue=()=>logisExCatalog.filter(accessible)
  // Une agence mixte ne voit que les opérations de l’espace ouvert.
  const space=()=>mode()==='both'?window.logisNavigation?.domain?.()||'both':mode()
  const inSpace=e=>{
    const here=space()
    if(here==='both')return true
    const scope=domain(e,e.caseType&&caseTools.find(e.caseType)?.link)
    return scope==='both'||scope===here
  }
  // Garder le catalogue de gestion strict pour les écrans qui lisent les dossiers.
  // La recherche inclut aussi les dépôts sans lecture et les outils GEO autorisés.
  function dashboardEntries(here=false){
    const rows=here?catalogue().filter(inSpace):catalogue(),land=window.logisLandDashboard
    if(!land||(here?space():mode())==='rental')return rows
    for(const e of land.catalogue()){
      if(e.geo){
        if(land.access(e))rows.push({...e,module:26,criterion:'Registre cadastral interne'})
      }else if(e.caseType&&land.access(e)==='draft')rows.push({...e,draftOnly:true})
    }
    return rows
  }
  const serviceTitles={land:'Gestion foncière',rental:'Gestion locative',both:'Locatif et foncier'}
  const indexed=new WeakMap()
  function matches(e,terms){
    if(!indexed.has(e))indexed.set(e,norm([e.id,e.title,e.criterion,e.group].join(' ')))
    return terms.every(word=>indexed.get(e).includes(word))
  }
  const normalizeQuery=q=>norm(q).replace(/^(ex|geo)\s*0*(\d{1,3})$/,(_,prefix,n)=>prefix+n.padStart(3,'0'))
  const moduleCodes=count=>count+' '+(count===1?'module':'modules')
  const suggestions={
    caisse:[21,22,24],comptable:[22,21,23],juriste:[23,24,9],foncier:[11,13,12],inspecteur:[20,7,25],
    agent:[2,15,6],viewer:[2,25],manager:[2,4,22],superadmin:[1,2,22]
  }
  const moduleNames=rows=>new Map(rows.map(e=>[e.module,e.group]))
  function launch(e,back){
    if(e.geo||e.draftOnly)return window.logisLandDashboard.openTool(e,back)
    if(!accessible(e))throw Error('Accès modifié. Actualisez le tableau de bord.')
    const title=e.id+' · '+e.title
    if(e.caseType){
      const def=caseTools.find(e.caseType)
      const show=existing=>{
        if(!accessible(e))return
        if(existing)window.openExistingCase(existing.id)
        else window.newCaseFile(e.caseType,{originEx:e.id})
        const form=el('modalBody').querySelector('.case-form')
        if(!form)throw Error('La fiche demandée est indisponible.')
        const context=document.createElement('div')
        context.className='act-context'
        context.innerHTML='<button type="button" class="btn" data-return>‹ Activités</button><strong>'+esc(title)+'</strong><div>'+esc(e.criterion)+'</div>'
        context.querySelector('button').onclick=()=>{
          if(!context.dataset.changed||confirm('Quitter la saisie sans enregistrer les changements ?'))back()
        }
        form.addEventListener('input',()=>{context.dataset.changed='1'})
        const matches=state.caseFiles.filter(r=>r.caseType===e.caseType&&(!r.originEx||r.originEx===e.id))
        if(matches.length){
          const b=document.createElement('button')
          b.className='btn';b.type='button';b.textContent='Dossiers associés ('+matches.length+')'
          b.onclick=()=>{
            if(context.dataset.changed&&!confirm('Quitter sans enregistrer les changements ?'))return
            const box=modal(def.title,'<div class="act-list"><button class="btn primary" data-new>Nouveau dossier</button>'+
              matches.slice().reverse().map(r=>'<button class="btn" data-case="'+r.id+'">N° '+r.id+' · '+
              esc(({draft:'Brouillon',review:'Visa attendu',approved:'Visé',archived:'Archivé'})[r.stage])+(r.originEx?'':' · Origine non renseignée')+' · '+esc(r.evidence||r.assignee||'Sans référence')+'</button>').join('')+'</div>')
            box.querySelector('[data-new]').onclick=()=>show()
            box.querySelectorAll('[data-case]').forEach(v=>v.onclick=()=>show(matches.find(r=>r.id===Number(v.dataset.case))))
          }
          context.append(b)
        }
        const aux=optional[e.id]
        if(aux){
          const b=document.createElement('button')
          b.type='button';b.className='btn';b.textContent=caseTools.find(aux).title
          b.onclick=()=>{if(!context.dataset.changed||confirm('Quitter sans enregistrer les changements ?'))newCaseFile(aux)}
          context.append(b)
        }
        // EX053 et EX486 utilisent un champ nommé « before » qui masque la méthode du formulaire.
        form.parentNode.insertBefore(context,form)
      }
      return show()
    }
    const pick=(kind,cb)=>{
      const rows=state[kind]||[]
      const getLabel=r=>'N° '+r.id+' · '+(kind==='lots'?[state.developments.find(p=>p.id===r.developmentId)?.name,r.blockCode,'Lot '+r.number].filter(Boolean).join(' / '):r.name||r.receipt||r.number||r.id)
      const root=modal(title,'<div class="stack"><p>'+esc(e.criterion)+'</p><input type="search" aria-label="Filtrer les fiches" placeholder="Rechercher une fiche…"><div class="act-list"></div><button class="btn" data-route-to>Ouvrir '+esc(nav[kind][0])+'</button></div>',630)
      const list=root.querySelector('.act-list'),q=root.querySelector('input')
      const draw=()=>{
        const filtered=rows.filter(r=>norm(getLabel(r)).includes(norm(q.value)))
        list.innerHTML=filtered.map(r=>'<button type="button" class="btn" data-target="'+r.id+'">'+esc(getLabel(r))+'</button>').join('')||'<p>Aucune fiche correspondante.</p>'
      }
      q.oninput=draw
      root.querySelector('[data-route-to]').onclick=()=>go(kind)
      list.onclick=async ev=>{
        const target=ev.target.closest('[data-target]')
        if(!target||!accessible(e))return
        try{await cb(rows.find(r=>r.id===Number(target.dataset.target)))}catch(err){toast(err.message,'error')}
      }
      draw()
    }
    switch(e.key){
      case '@menu':{
        const routes=Object.keys(nav).filter(k=>!platformRoutes.includes(k)&&allows(k)&&!hiddenRental(k)&&(k!=='caseFiles'||state.caseFiles))
        const box=modal(title,'<div class="act-list">'+routes.map(k=>'<button type="button" class="btn" data-open="'+k+'">'+esc(nav[k][0])+'</button>').join('')+'</div>')
        box.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>go(b.dataset.open))
        return
      }
      case '@clients':if(['EX032','EX033'].includes(e.id))return openClientMatch();break
      case '@offline':return e.id==='EX488'?go('inspections'):e.id==='EX491'?go('lots'):mySyncStatus()
      case '@import':return openLotImport()
      case '@survey':return pick('developments',p=>openSurvey(p))
      case '@simulate':return pick('developments',p=>openLandSimulation(p,Math.max(0,logisLand.balance(p,state.lots.filter(l=>l.developmentId===p.id)).residual)))
      case '@works':return pick('developments',p=>openWorksReport(p.id))
      case '@maintenance':return pick('properties',p=>openMaintenanceBook(p.id))
      case '@share':case '@reminder':return pick('contacts',p=>openClientSharing(p))
      case '@verify':return pick('payments',p=>showReceipt(p.id))
      case '@stock':return openStockHistory()
      case '@qr':return pick('lots',p=>printLotQr(p))
      case '@land':
        if(e.id==='EX141')return go('developments')
        if(e.id==='EX227')return pick('developments',p=>openProjectLots(p.id))
        break
      case '@crm':return openProspectTools(['EX287','EX288'].includes(e.id)?'photos':undefined)
    }
    go(directions[e.key])
  }
  function browse(query='',module=0,wide=true){
    const user=sessionUser,everything=dashboardEntries(),near=dashboardEntries(true),names=moduleNames(everything)
    let rows=wide?everything:near
    const box=modal('Activités de l’agence',`<section class="act-browser">
      <div class="act-filters"><input type="search" aria-label="Rechercher une activité" placeholder="Nom, code EX ou GEO, critère…" value="${esc(query)}">
      <select aria-label="Catégorie d’activité"><option value="0">Tous les modules</option>
      ${[...names].map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('')}</select>${near.length<everything.length?`<label class="act-wide"><input type="checkbox" ${wide?'checked':''}> Locatif et foncier</label>`:''}</div>
      <p role="status"></p><div class="act-grid"></div></section>`,1040)
    const input=box.querySelector('input'),category=box.querySelector('select'),results=box.querySelector('.act-grid'),both=box.querySelector('.act-wide input')
    category.value=String(module)
    const draw=()=>{
      query=input.value;module=Number(category.value)
      wide=both?both.checked:true
      rows=wide?everything:near
      const terms=normalizeQuery(query.trim()).split(/\s+/)
      const filtered=rows.filter(e=>(!module||module===e.module)&&matches(e,terms))
      box.querySelector('[role=status]').textContent=accord(filtered.length,'activité(s)')+' · '+serviceTitles[wide?mode():space()]+' · '+roleTitle()
      results.innerHTML=filtered.map(e=>`<button type="button" ${e.geo?'data-geo-activity':'data-ex'}="${e.id}"><small>${esc(e.group)} · ${e.id}</small><strong>${esc(e.title)}</strong><span>${esc(e.criterion)}</span>
        <b>${e.draftOnly?'Préparer pour la direction':e.caseType?'Ouvrir le contrôle':'Accéder à l’outil'} →</b></button>`).join('')||'<p>Aucune activité autorisée ne correspond à ces critères.'+(wide?'':' Cochez « Locatif et foncier » pour chercher dans les deux espaces.')+'</p>'
    }
    results.onclick=async ev=>{
      const b=ev.target.closest('[data-ex],[data-geo-activity]')
      if(!b||user!==sessionUser)return
      try{await launch(rows.find(x=>x.id===(b.dataset.ex||b.dataset.geoActivity)),()=>browse(query,module,wide))}catch(err){toast(err.message,'error')}
    }
    input.oninput=category.onchange=draw
    if(both)both.onchange=draw
    draw()
    input.focus()
  }
  function mount(){
    const host=document.querySelector('[data-activities]')
    if(!host||!sessionUser||!state)return
    window.logisLandDashboard?.mount()
    const rows=dashboardEntries(true),names=moduleNames(rows),role=sessionUser.role
    const favorites=[...new Set([...(suggestions[role]||[]),...(space()==='land'?[11,12,13]:[6,19,20]),...names.keys()])].filter(n=>names.has(n)).slice(0,4)
    const geo=space()!=='rental'&&window.canOpenGeo560?.()
    const byCode=new Map(rows.map(e=>[e.id,e.caseType]))
    const types=new Set(rows.map(e=>e.caseType).filter(Boolean))
    const pending=(state.caseFiles||[]).filter(r=>r.stage==='review'&&
      (r.originEx?byCode.get(r.originEx)===r.caseType:types.has(r.caseType)))
    const busy=pending.length
    host.innerHTML=`<div class="act-head"><div><small>${esc(roleTitle())} · ${moduleCodes(names.size)}</small>
      <h2>${serviceTitles[space()]}</h2></div><button type="button" data-all>Toutes mes activités (${rows.length}) →</button></div>
      <form class="act-filters"><input type="search" aria-label="Chercher dans mes activités" placeholder="Activité, code EX ou GEO…"><button>Rechercher</button></form>
      <div class="act-links">${window.logisApplications?.shortcut()||''}${geo?'<button type="button" data-register>Carte & registre cadastral</button>':''}
      ${favorites.map(k=>'<button type="button" data-group="'+k+'">'+esc(names.get(k))+'</button>').join('')}
      ${busy?'<button type="button" data-review>Visas attendus · '+busy+'</button>':''}</div>`
    host.querySelector('[data-all]').onclick=()=>browse('',0,false)
    host.querySelector('form').onsubmit=e=>{e.preventDefault();browse(host.querySelector('input').value,0,false)}
    host.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>browse('',Number(b.dataset.group),false))
    host.querySelector('[data-effects]')?.addEventListener('click',()=>logisApplications.open())
    const map=host.querySelector('[data-register]')
    if(map)map.onclick=()=>openGeo560()
    const review=host.querySelector('[data-review]')
    if(review)review.onclick=()=>{
      const list=modal('Visas attendus',`<div class="act-list">${pending.map(r=>{
        const title=caseTools.find(r.caseType).title
        const own=[r.authorId,r.preparedId].includes(sessionUser.id)
        return '<button class="btn" data-pending="'+r.id+'">N° '+r.id+' · '+esc(r.originEx||'')+' '+esc(title)+
          ' · '+esc(r.evidence||'Sans référence')+(own?' · Second responsable requis':'')+'</button>'
      }).join('')}</div>`)
      list.querySelectorAll('[data-pending]').forEach(b=>b.onclick=()=>{
        const doc=pending.find(r=>r.id===Number(b.dataset.pending))
        if(!doc||!canWrite('caseFiles'))return
        window.openExistingCase(doc.id)
      })
    }
  }
  globalThis.logisActivities={mount,catalogue,dashboardEntries,accessible,domain,browse,directions,launch}
})()
