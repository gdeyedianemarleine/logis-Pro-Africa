;(()=>{
  const standalone=matchMedia('(display-mode: standalone)')
  window.addEventListener('appinstalled',()=>{
    document.querySelectorAll('[data-pwa-install]').forEach(button=>button.remove())
    if(document.querySelector('#installGuide'))closeModal()
    toast('LOGIS PRO AFRICA est installé.')
  })
  function guide(){
    modal('Installer LOGIS PRO AFRICA',`<div id="installGuide" class="stack">
      ${!isSecureContext?'<p>Ouvrez l’adresse HTTPS de votre agence pour installer l’application.</p>':''}
      <p><b>Android</b><br>Dans Chrome, ouvrez le menu ⋮ puis « Ajouter à l’écran d’accueil » et « Installer ».</p>
      <p><b>iPhone et iPad</b><br>Dans Safari, choisissez « Partager », puis « Sur l’écran d’accueil » et « Ajouter ».</p>
      <p><b>Ordinateur</b><br>Dans Chrome ou Edge, sélectionnez l’icône d’installation dans la barre d’adresse ou recherchez « Installer LOGIS PRO AFRICA » dans le menu du navigateur.</p>
      <small>Utilisez un appareil de confiance. Connectez-vous une première fois pour préparer l’accès hors ligne.</small>
    </div>`,465)
  }
  function addButton(target,style){
    if(!target||target.parentNode.querySelector('[data-pwa-install]'))return
    const button=document.createElement('button')
    button.type='button'
    button.className=style
    button.dataset.pwaInstall=''
    button.innerHTML=icon('download',17)+' Installer LOGIS PRO AFRICA'
    button.onclick=guide
    target.before(button)
  }
  function offer(){
    if (typeof isAdmin !== 'function' || !isAdmin() || window.Capacitor?.isNativePlatform?.()) return
    if(standalone.matches||navigator.standalone)return
    addButton(document.getElementById('signOut'),'btn')
  }
  const observer=new MutationObserver(offer)
  for(const id of ['login','modalBody'])observer.observe(document.getElementById(id),{childList:true})
  offer()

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
  if('serviceWorker' in navigator&&isSecureContext)
    navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{})
})()
