// Personnalisation locale. Seules les rubriques autorisées du menu courant sont proposées.
;(() => {
  const limit=6
  const palettes={lagune:'Lagune',foret:'Forêt',indigo:'Indigo',argile:'Argile'}
  function appearance({palette,compact,reduced}){
    const root=document.documentElement
    root.dataset.palette=palette
    root.classList.toggle('np-compact',compact)
    root.classList.toggle('np-reduced',reduced)
  }
  const tools={manual:['Manuel','file','openManual'],video:['Démonstration vidéo','play','openDemoVideo'],voice:['Assistant vocal','mic','openVoice']}
  const defaults=['payments','contacts','properties','dues','crm','lots','developments','visits']
  const validKey=k=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9-]{0,39}$/.test(k)
  const memory=new Map()
  function scope(user,platform){
    // Un même appareil peut être rattaché successivement à plusieurs serveurs.
    let server=''
    try{
      const url=new URL(globalThis.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||'/',location.href)
      server=url.origin+url.pathname.replace(/\/+$/,'')
    }catch{}
    return 'logis.navigation.v1.'+JSON.stringify([server,user.agencyId,user.id,platform?'admin':'agency'])
  }
  function read(storageKey){
    let raw
    try{raw=JSON.parse(localStorage.getItem(storageKey))}catch{}
    const src=memory.get(storageKey)??raw??{}
    const list=(items,accept)=>Array.isArray(items)?[...new Set(items.filter(accept))]:[]
    const counts=Object.create(null)
    for(const [k,n] of Object.entries(src.counts||{})){
      if(validKey(k)&&Number.isSafeInteger(n)&&n>0)counts[k]=n
    }
    return {palette:typeof src.palette==='string'&&Object.hasOwn(palettes,src.palette)?src.palette:'lagune',
      compact:src.compact===true,reduced:src.reduced===true,pins:list(src.pins,validKey).slice(0,limit),counts,auto:src.auto!==false,
      closed:list(src.closed,s=>typeof s==='string'&&s.length<80)}
  }
  function rank(prefs,catalog){
    const visible=prefs.pins.filter(k=>catalog.has(k))
    if(!prefs.auto)return visible
    const preferred=k=>defaults.includes(k)?defaults.indexOf(k):defaults.length
    const auto=[...catalog.keys()].filter(k=>!visible.includes(k)).sort((a,b)=>
      (prefs.counts[b]||0)-(prefs.counts[a]||0)||preferred(a)-preferred(b))
    return visible.concat(auto.slice(0,Math.max(0,4-visible.length)))
  }
  let current
  function save(){
    const {storageKey,prefs}=current
    memory.set(storageKey,prefs)
    try{localStorage.setItem(storageKey,JSON.stringify(prefs));return true}catch{return false}
  }
  function glyph(key){
    return key==='mic'?'<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>':icon(key,17)
  }
  function toolButtons(){
    return Object.entries(tools).map(([key,[label,symbol]])=>
      `<button type="button" data-nav-tool="${key}" aria-label="${label}" title="${label}">${glyph(symbol)}<span>${label}</span></button>`).join('')
  }
  function items(){
    const {prefs,catalog}=current
    return rank(prefs,catalog).map(key=>{
      const item=catalog.get(key)
      const pinned=prefs.pins.includes(key)
      return `<button type="button" aria-label="${esc(item.label)}" data-shortcut="${key}" ${pinned?'data-pinned="true"':''}>${glyph(item.symbol)}<span>${esc(item.label)}</span>${pinned?'<i aria-label="Épinglé">'+icon('pin',13)+'</i>':''}</button>`
    }).join('')||'<small>Épinglez les pages que vous utilisez le plus.</small>'
  }
  function dashboard(){
    if(!current)return ''
    return `<section class="np-board panel" aria-label="Mes raccourcis">
      <div class="np-heading"><strong>Mes raccourcis</strong><button type="button" data-customize-nav>${icon('settings',15)} Personnaliser</button></div>
      <div class="np-links" data-nav-links>${items()}</div>
      <div class="np-tools">${toolButtons()}</div>
    </section>`
  }
  function group(label,open){
    const section=document.createElement('details')
    section.className='np-group'
    section.dataset.navSection=label
    section.open=open
    section.innerHTML=`<summary aria-label="${esc(label)}" title="${esc(label)}"><span>${esc(label)}</span>${icon('chevron',15)}</summary>`
    const context=current
    let previous=open
    section.addEventListener('toggle',()=>{
      if(current!==context||previous===section.open)return
      previous=section.open
      const closed=new Set(context.prefs.closed)
      if(section.open)closed.delete(label)
      else closed.add(label)
      context.prefs.closed=[...closed]
      save()
    })
    return section
  }
  function refresh(){
    document.querySelectorAll('[data-nav-links]').forEach(node=>node.innerHTML=items())
  }
  function mount({user,platform,routes,allowed}){
    const menu=document.querySelector('#side nav')
    document.querySelector('[data-platform-shortcuts]')?.remove()
    if(!menu||!user)return
    const catalog=new Map()
    const storageKey=scope(user,platform)
    const prefs=read(storageKey)
    appearance(prefs)
    current={storageKey,catalog,prefs,allowed}
    let section
    const groups=[]
    for(const element of [...menu.children]){
      if(element.tagName==='H4'){
        const label=element.textContent.trim()
        section=group(label,!prefs.closed.includes(label))
        groups.push(section)
        element.replaceWith(section)
        continue
      }
      if(section)section.append(element)
      const key=element.dataset.route||element.dataset.onclick?.match(/^go\('([A-Za-z0-9-]+)'\)$/)?.[1]
      if(key&&key!=='dashboard'&&key!=='platform'&&Object.hasOwn(routes,key)&&allowed(key)){
        catalog.set(key,{label:routes[key][0],symbol:routes[key][1]})
      }
    }
    for(const block of groups){
      if(block.children.length===1)block.remove()
      else if(block.querySelector('.selected'))block.open=true
    }
    const quick=group('Mes raccourcis',!prefs.closed.includes('Mes raccourcis'))
    quick.insertAdjacentHTML('beforeend',`<div class="np-links" data-nav-links>${items()}</div>
      <button type="button" aria-label="Personnaliser mes raccourcis" data-customize-nav>${icon('settings',15)}<span>Personnaliser</span></button>`)
    menu.insertBefore(quick,menu.querySelector('.np-group'))
    menu.insertAdjacentHTML('afterbegin',`<div class="np-tools">${toolButtons()}</div>`)
    if(platform&&page==='platform'){
      el('heading').insertAdjacentHTML('afterend','<div data-platform-shortcuts>'+dashboard()+'</div>')
    }
  }
  function visit(key){
    if(!current?.catalog.has(key)||!current.allowed(key)||!current.prefs.auto)return
    const counts=current.prefs.counts
    counts[key]=Math.min(Number.MAX_SAFE_INTEGER,(counts[key]||0)+1)
    save()
    refresh()
  }
  function customize(){
    const ctx=current
    const {prefs,catalog}=ctx
    const selected=new Set(prefs.pins.filter(k=>catalog.has(k)))
    const box=modal('Personnaliser mon espace',`<div class="np-editor">
      <fieldset class="np-palette"><legend>Couleur de mon espace</legend>
        ${Object.entries(palettes).map(([key,name])=>`<label data-palette="${key}"><input type="radio" name="npPalette" value="${key}" ${key===prefs.palette?'checked':''}><span>${name}</span></label>`).join('')}
      </fieldset>
      <label><input type="checkbox" data-compact ${prefs.compact?'checked':''}>Resserrer les lignes des tableaux sur ordinateur</label>
      <label><input type="checkbox" data-reduced ${prefs.reduced?'checked':''}>Réduire les animations</label>
      <strong>Mes raccourcis</strong>
      <p>Épinglez jusqu’à ${limit} pages dans l’ordre souhaité. Vos choix sont propres à ce compte et à cette agence sur cet appareil.</p>
      <label><input type="checkbox" data-auto-nav ${prefs.auto?'checked':''}>Compléter avec mes pages les plus consultées</label>
      <strong data-nav-count aria-live="polite"></strong>
      <div class="np-options">${[...catalog].map(([key,item])=>`<button type="button" data-pin-route="${key}">${glyph(item.symbol)}<span>${esc(item.label)}</span><b></b></button>`).join('')}</div>
      <div class="np-actions"><button type="button" class="btn" data-clear-nav>Réinitialiser</button>
      <button type="button" class="btn primary" data-save-nav>Enregistrer</button></div>
    </div>`,560)
    const auto=box.querySelector('[data-auto-nav]')
    const compact=box.querySelector('[data-compact]'),reduced=box.querySelector('[data-reduced]')
    const chosen=()=>({palette:box.querySelector('[name=npPalette]:checked').value,compact:compact.checked,reduced:reduced.checked})
    for(const input of box.querySelectorAll('[name=npPalette],[data-compact],[data-reduced]')){
      input.onchange=()=>{if(ctx===current)appearance(chosen())}
    }
    document.getElementById('dialog').addEventListener('close',()=>{
      if(current)appearance(current.prefs)
    },{once:true})
    let reset=false
    const draw=()=>{
      const order=[...selected]
      box.querySelector('[data-nav-count]').textContent=order.length+' / '+limit+' pages épinglées'
      for(const button of box.querySelectorAll('[data-pin-route]')){
        const index=order.indexOf(button.dataset.pinRoute)
        button.setAttribute('aria-pressed',String(index>=0))
        button.disabled=index<0&&order.length>=limit
        button.querySelector('b').textContent=index>=0?index+1:'＋'
      }
    }
    box.querySelectorAll('[data-pin-route]').forEach(button=>button.onclick=()=>{
      const key=button.dataset.pinRoute
      if(selected.has(key))selected.delete(key)
      else if(selected.size<limit)selected.add(key)
      draw()
    })
    box.querySelector('[data-clear-nav]').onclick=()=>{
      selected.clear()
      auto.checked=true
      box.querySelector('[value=lagune]').checked=true
      compact.checked=reduced.checked=false
      appearance(chosen())
      reset=true
      draw()
      box.querySelector('[data-nav-count]').textContent='L’enregistrement rétablira l’apparence initiale et effacera les épingles et l’historique.'
    }
    box.querySelector('[data-save-nav]').onclick=()=>{
      if(ctx!==current)return closeModal()
      prefs.pins=[...selected].filter(ctx.allowed)
      Object.assign(prefs,chosen())
      prefs.auto=auto.checked
      if(reset)prefs.counts=Object.create(null)
      const persisted=save()
      refresh()
      closeModal()
      if(!persisted)toast('Préférences disponibles pour cette session uniquement.')
    }
    draw()
  }
  globalThis.logisNavigation={mount,visit,dashboard,rank,read,scope}
  if(typeof document!=='undefined')document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-shortcut],button[data-customize-nav],button[data-nav-tool]')
    if(!current||!button||!button.closest('#side,.np-board'))return
    const key=button.dataset.shortcut,tool=button.dataset.navTool
    document.body.classList.remove('openNav')
    if(key){
      if(current.catalog.has(key)&&current.allowed(key))go(key)
    }else if(tool&&Object.hasOwn(tools,tool)){
      const fn=globalThis[tools[tool][2]]
      if(typeof fn==='function')fn()
      else toast('Cette aide est momentanément indisponible.','error')
    }else if(button.hasAttribute('data-customize-nav'))customize()
  })
})()
