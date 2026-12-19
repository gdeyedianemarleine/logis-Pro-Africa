;(()=>{
  const standalone=window.matchMedia?.('(display-mode: standalone)')
  const native=window.Capacitor?.isNativePlatform?.()
  const installed=()=>native||standalone?.matches||navigator.standalone
  let promptEvent,registration,lastCheck=0,completed=false
  const remove=()=>document.querySelectorAll('[data-pwa-install]').forEach(b=>b.remove())
  window.addEventListener('appinstalled',()=>{
    completed=true
    promptEvent=null
    remove()
    if(document.querySelector('#installGuide'))closeModal()
    toast('LOGIS PRO AFRICA est installé.')
  })
  window.addEventListener('beforeinstallprompt',event=>{
    if(installed()||completed)return
    event.preventDefault()
    promptEvent=event
    offer()
  })
  function guide(){
    const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
    const device=apple?'iPhone et iPad':/Android/i.test(navigator.userAgent)?'Android':'Ordinateur'
    const steps={
      'Android':'Dans Chrome, ouvrez le menu ⋮ puis « Ajouter à l’écran d’accueil » et « Installer ».',
      'iPhone et iPad':'Dans Safari, touchez « Partager », puis « Sur l’écran d’accueil ». Activez « Ouvrir comme app web » si proposé, puis « Ajouter ».',
      'Ordinateur':'Dans Chrome ou Edge, choisissez l’icône d’installation dans la barre d’adresse ou « Installer » dans le menu. Sur Mac, Safari propose « Fichier » puis « Ajouter au Dock ».'
    }
    modal('Installer LOGIS PRO AFRICA',`<div id="installGuide" class="stack">
      ${!window.isSecureContext?'<p>Ouvrez l’adresse HTTPS de votre agence pour installer l’application.</p>':''}
      <strong>${device}</strong><p>${steps[device]}</p>
      <details><summary>Autres appareils</summary>${Object.entries(steps).filter(([name])=>name!==device).map(([name,text])=>'<p><b>'+name+'</b><br>'+text+'</p>').join('')}</details>
      <p>Si cette option est absente, vous pouvez continuer dans votre navigateur.</p>
      <small>Sur un appareil de confiance, connectez-vous en ligne pour préparer la consultation hors connexion. Les mises à jour s’appliquent à la prochaine ouverture une fois téléchargées.</small>
      <button type="button" class="btn primary" data-return>Continuer dans le navigateur</button>
    </div>`,480)
    document.querySelector('#installGuide [data-return]').onclick=closeModal
  }
  async function install(){
    const event=promptEvent
    if(!event)return guide()
    promptEvent=null
    try{
      await event.prompt()
      const choice=await event.userChoice
      if(choice?.outcome==='dismissed')toast('Installation reportée. Vous pouvez continuer ici.')
    }catch{if(!completed)guide()}
  }
  // Lors de l’activation d’un nouveau poste web, l’installation reste soumise
  // au consentement explicite du navigateur et aux capacités de l’appareil.
  window.requireWebInstall=async()=>{
    if(installed()||completed||!window.isSecureContext||!navigator.serviceWorker)return
    const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
    if(!ios&&!promptEvent)return
    const dialog=document.createElement('dialog')
    dialog.style.cssText='width:min(92vw,450px);color:inherit;background:var(--panel,#fff);border:0;border-radius:18px;padding:24px'
    dialog.innerHTML='<div class="stack"><h2>Installer votre application</h2><p>Pour activer ce poste, ouvrez LOGIS PRO AFRICA depuis son icône après installation.</p>'+
      (ios?'<p>Dans Safari, touchez Partager, puis Sur l’écran d’accueil et Ajouter.</p>':'<button class="btn primary" data-start>Installer</button><p data-help hidden>Choisissez Installer dans le menu du navigateur ou ouvrez l’application déjà installée.</p>')+
      '<button class="btn" data-exit>Se déconnecter</button></div>'
    dialog.oncancel=e=>e.preventDefault()
    dialog.querySelector('[data-exit]').onclick=()=>signOut()
    document.body.append(dialog)
    dialog.showModal()
    return new Promise(resolve=>{
      const finish=()=>{dialog.close();dialog.remove();resolve()}
      window.addEventListener('appinstalled',finish,{once:true})
      if(!ios)dialog.querySelector('[data-start]').onclick=async()=>{
        const event=promptEvent
        promptEvent=null
        if(event)try{await event.prompt();await event.userChoice}catch{}
        dialog.querySelector('[data-help]').hidden=false
      }
    })
  }
  function addButton(target,style){
    if(!target||target.parentNode.querySelector('[data-pwa-install]'))return
    const button=document.createElement('button')
    button.type='button'
    button.className=style
    button.dataset.pwaInstall=''
    button.innerHTML=icon('download',17)+' Installer LOGIS PRO AFRICA'
    button.onclick=install
    target.before(button)
  }
  function offer(){
    if(installed()||completed)return remove()
    addButton(document.querySelector('#login .loginContactBar'),'installLink')
    addButton(document.getElementById('signOut'),'btn')
  }
  standalone?.addEventListener?.('change',offer)
  if(window.MutationObserver){
    const observer=new MutationObserver(offer)
    for(const id of ['login','modalBody']){
      const target=document.getElementById(id)
      if(target)observer.observe(target,{childList:true})
    }
  }
  offer()

  // Ne jamais remplacer une page où la personne a commencé à travailler.
  // Le nouveau cache est déjà prêt pour la prochaine ouverture de tous les onglets.
  const freshReload=performance.getEntriesByType?.('navigation')?.[0]?.type==='reload'
  let restarted=false,checking=false,ready=false
  // Les saisies suivent leurs champs. Une connexion terminée, une modale fermée
  // ou une page remplacée ne bloquent pas la prochaine actualisation de l’accueil.
  const edited=new WeakSet()
  for(const name of ['input','change','submit','paste','drop','compositionstart'])
    document.addEventListener(name,event=>{
      if(event.target instanceof Element)edited.add(event.target)
    },true)
  function canRefresh(){
    const start=freshReload&&performance.now()<45000
    const signedIn=typeof sessionUser!=='undefined'&&!!sessionUser
    const home=signedIn&&typeof page!=='undefined'&&['dashboard','platform'].includes(page)
    const login=!signedIn&&document.querySelector('#signIn')
    if(!start&&!home&&!login)return false
    if(restarted||document.hidden||navigator.onLine===false||
      typeof writing!=='undefined'&&writing||
      document.querySelector('dialog[open], [contenteditable]:focus, input:focus, textarea:focus, select:focus'))return false
    // Même les remplissages automatiques ou par script sans événement de saisie.
    for(const field of document.querySelectorAll('form, [contenteditable], input:not([type=hidden]), textarea, select')){
      if(field.disabled||field.closest('dialog:not([open])')||signedIn&&field.closest('#login'))continue
      if(edited.has(field))return false
      if(field.tagName==='SELECT'){
        if([...field.options].some(o=>o.defaultSelected&&!o.selected))return false
      }else if(['checkbox','radio'].includes(field.type)){
        if(field.checked!==field.defaultChecked)return false
      }else if(field.value!==field.defaultValue)return false
    }
    return true
  }
  async function activate(){
    const notify=()=>{
      ready=true
      if(typeof toast==='function')toast('Mise à jour prête. Enregistrez votre travail avant d’actualiser.')
    }
    if(!canRefresh())return notify()
    try{
      if(typeof sessionUser!=='undefined'&&sessionUser&&window.logisOffline?.listOutbox){
        const queue=await window.logisOffline.listOutbox()
        if(queue.some(item=>item.status!=='synced')||!canRefresh())return notify()
      }
      const key='logis_pwa_refresh_at'
      if(Date.now()-Number(sessionStorage.getItem(key))<5000)return notify()
      sessionStorage.setItem(key,String(Date.now()))
      restarted=true
      location.reload()
    }catch{notify()}
  }
  async function check(force=false){
    if(!registration||checking||registration.installing||navigator.onLine===false||
      document.hidden||!force&&Date.now()-lastCheck<10000)return
    checking=true
    lastCheck=Date.now()
    try{await registration.update()}catch{}finally{checking=false}
  }
  async function prepare(){
    if(native||!window.isSecureContext)return
    try{
      const workers=navigator.serviceWorker
      if(!workers?.register)return
      // La première prise de contrôle prépare le hors-ligne, ce n’est pas une mise à jour.
      let previous=workers.controller
      workers.addEventListener('controllerchange',()=>{
        const next=workers.controller
        if(previous&&next&&next!==previous)activate()
        previous=next
      })
      registration=await workers.register('/sw.js',{updateViaCache:'none'})
      if(previous)check(true)
      window.addEventListener('hashchange',()=>{
        if(ready)setTimeout(()=>{if(canRefresh())activate()},1000)
      })
      document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()})
      window.addEventListener('focus',()=>check())
      window.addEventListener('pageshow',e=>{if(e.persisted)check(true)})
      window.addEventListener('online',()=>check(true))
      setInterval(()=>check(),60000)
    }catch{
      // Le stockage privé ou désactivé n’empêche jamais la connexion en ligne.
    }
  }
  prepare()
  // Non-blocking offline indicator: allow cached consultation & outbox while offline
  function syncOnlineUi(){
    const pill=document.getElementById('netStatusPill')
    if(pill){
      pill.className='net-pill '+(navigator.onLine?'':'offline')
      pill.innerHTML='<i></i>'+(navigator.onLine?'En ligne':'Hors connexion')
    }
  }
  window.addEventListener('offline',()=>{
    syncOnlineUi()
    if(typeof toast==='function') toast('Vous travaillez hors connexion.')
  })
  window.addEventListener('online',async()=>{
    syncOnlineUi()
    try{
      const base=(window.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||'').replace(/\/+$/,'')
      const response=await fetch(base+'/api/auth/me',{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(8000)})
      if(response.ok){
        const {user}=await response.json()
        if(typeof sessionUser!=='undefined'&&sessionUser&&user?.id!==sessionUser.id){location.reload();return}
        if(typeof toast==='function') toast('Connexion rétablie.')
      }
    }catch{}
  })
})()
