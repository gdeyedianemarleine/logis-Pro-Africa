// Notifications de cet appareil · abonnement, essai et retrait par la personne connectée.
;(()=>{
  const {none,tag}=landPilot.kit,{post,when}=officeKit
  let data=null,owner=null,busy=false,problem=''
  const able=()=>window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window
  // Une inscription absente (mode développement, navigation privée) est signalée, jamais attendue sans fin.
  const worker=async()=>{const r=await navigator.serviceWorker.getRegistration();if(!r)throw Error('Installez d’abord l’application sur cet appareil, puis revenez ici.');return navigator.serviceWorker.ready}
  const current=async()=>able()&&await navigator.serviceWorker.getRegistration()?(await (await worker()).pushManager.getSubscription()):null
  const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
  const device=()=>{const a=navigator.userAgent;return (/Edg/.test(a)?'Edge':/Firefox/.test(a)?'Firefox':/Chrome/.test(a)?'Chrome':/Safari/.test(a)?'Safari':'Navigateur')+' sur '+(/Android/.test(a)?'Android':/iPhone|iPad/.test(a)?'iPhone ou iPad':/Windows/.test(a)?'Windows':/Mac/.test(a)?'Mac':'cet appareil')}
  async function subscribe(){
    if(await Notification.requestPermission()!=='granted')throw Error('Les notifications sont bloquées. Autorisez-les dans les réglages du navigateur.')
    const reg=await worker(),{key}=await post('push',{action:'key'}),applicationServerKey=bytes(key)
    let s=await reg.pushManager.getSubscription(),used=s&&new Uint8Array(s.options.applicationServerKey||[])
    if(s&&String(used)!==String(applicationServerKey)){await s.unsubscribe();s=null}
    try{s||=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey})}catch{throw Error('Ce navigateur n’a pas pu créer l’abonnement. Vérifiez la connexion, puis réessayez.')}
    const {endpoint,keys}=s.toJSON()
    try{data=await post('push',{action:'subscribe',endpoint,p256dh:keys.p256dh,auth:keys.auth,label:device()})}catch(e){await s.unsubscribe();throw e}
    toast('Notifications activées sur cet appareil')
  }
  async function leave(){const s=await current(),r=await post('push',{action:'unsubscribe',endpoint:s?.endpoint||''});await s?.unsubscribe();data=r;toast('Notifications désactivées sur cet appareil')}
  window.pushPanel=(mount,head,actions)=>{
    const show=()=>{if(page==='messagerie'&&document.querySelector('[data-tab=appareil][aria-selected=true]'))draw()}
    const run=go=>async()=>{if(busy)return;busy=true;problem='';show();try{await go()}catch(e){problem=e.message}busy=false;show()}
    async function load(){const user=sessionUser;try{const s=await current(),r=await post('push',{action:'state',endpoint:s?.endpoint||''});if(user===sessionUser){data=r;show()}}catch(e){if(user===sessionUser){problem=e.message;data||={devices:[]};show()}}}
    function draw(){
      const here=data?.devices.find(d=>d.here)
      mount(head+(!data?'<p class="ls-none" role="status">Chargement…</p>':`<div class="ls-cols"><section class="ls-panel"><header><h2>Cet appareil</h2>${tag(here?'ok':'mute',here?'Activé':'Désactivé')}</header>
        <p>Recevez un avis pour une nouvelle demande, un message, une alerte, un signalement ou une réservation.</p>${problem?`<p class="ls-warn" role="alert">${icon('alert',16)} ${esc(problem)}</p>`:''}
        ${!able()?none('Ce navigateur ne permet pas les notifications ici. Sur iPhone, ajoutez d’abord l’application à l’écran d’accueil. Une adresse HTTPS est nécessaire.'):!data.ready?none('La direction doit d’abord renseigner le courriel de l’agence dans Paramètres.'):
          `<div class="ls-exports">${here?'<button type="button" class="btn" data-leave>Désactiver sur cet appareil</button>':`<button type="button" class="btn primary" data-join ${busy?'disabled':''}>${busy?'Activation…':'Activer sur cet appareil'}</button>`}</div>`}
        <p class="ls-note">L’avis ne contient ni nom, ni numéro, ni montant. Il passe, chiffré, par le service de notification du navigateur (Google, Mozilla, Apple ou Microsoft). Sur un appareil partagé, désactivez les avis avant de vous déconnecter.</p></section>
        <section class="ls-panel"><header><h2>Mes appareils</h2><small>${data.devices.length}</small></header>${data.devices.map(d=>`<div class="ld-row"><span>${esc(d.label)}</span><small>Ajouté le ${when(d.created)}${d.last?' · dernier envoi le '+when(d.last):''}${d.status?'<br>'+esc(d.status):''}</small><span><button type="button" class="btn" data-try="${d.id}">Envoyer un essai</button><button type="button" class="btn" data-drop="${d.id}">Retirer</button></span></div>`).join('')||none('Aucun appareil.')}</section></div>`),
        {...actions,join:run(subscribe),leave:run(leave),try:id=>run(async()=>{const r=await post('push',{action:'test',id:+id,endpoint:(await current())?.endpoint||''});data=r;toast(r.essai.status,r.essai.ok?'success':'error')})(),drop:id=>data.devices.find(d=>d.id===+id)?.here?run(leave)():run(async()=>{data=await post('push',{action:'unsubscribe',id:+id,endpoint:(await current())?.endpoint||''})})()})
    }
    if(owner!==sessionUser){owner=sessionUser;data=null;problem=''}
    draw();if(!busy)load()
  }
  navigator.serviceWorker?.addEventListener('message',e=>{if(typeof e.data?.open==='string'&&/^[a-z-]+$/.test(e.data.open)&&sessionUser)go(e.data.open)})
})()
