let sessionUser=null,sessionStream=null,selfUpdate=false,signingOut=false
const WRITE_MATRIX={
  agent:['contacts','properties','leases','mandates','developments','lots','payments','visits','inspections','quotes','deposits','settlements','returns','expenses','tickets','recoveries','prospects','stays','stayRates','buildings','unitPlaces','rentRevisions','meters','meterReadings','insurances','claims','procedures','procedureSteps','procedurePapers'],
  comptable:['payments','reconciliations','payouts','cashboxes','recoveries','expenses','finance','stays','taxRules'],
  caisse:['payments','deposits','settlements','returns','expenses','cashboxes'],
  juriste:['mandates','properties','lots','developments','recoveries','procedures','procedureSteps','procedurePapers','insurances','claims'],
  foncier:['properties','lots','developments','mandates','contacts','leases'],
  inspecteur:['inspections','visits','tickets','meters','meterReadings']
}
const DELETE_MATRIX={
  comptable:['expenses','taxRules'],
  foncier:['properties','lots','developments','mandates'],
  inspecteur:['inspections','visits','tickets']
}
const deniedForAccount=key=>Boolean(sessionUser?.restrictions?.includes(key))
const canExport=()=>Boolean(sessionUser)&&!deniedForAccount('exports')
const blockedAction=kind=>deniedForAccount('readOnly') || deniedForAccount(kind) ||
  (['settlements','returns'].includes(kind)&&deniedForAccount('deposits'))
const canWrite=(kind)=>{
  if(blockedAction(kind))return false
  if(!sessionUser||sessionUser.role==='viewer')return false
  if(['superadmin','manager'].includes(sessionUser.role))return true
  if(!kind)return true
  return (WRITE_MATRIX[sessionUser.role]||[]).includes(kind)
}
const canDelete=(kind)=>{
  if(blockedAction(kind)||(kind&&deniedForAccount('delete')))return false
  if(!sessionUser)return false
  if(['superadmin','manager'].includes(sessionUser.role))return true
  if(!kind)return false
  return (DELETE_MATRIX[sessionUser.role]||[]).includes(kind)
}
const canFinance=()=>['superadmin','manager','comptable'].includes(sessionUser?.role)
const canAccounting=()=>['superadmin','manager','comptable'].includes(sessionUser?.role)
const isAdmin=()=>sessionUser?.role==='superadmin'
const roleTitle=()=>({superadmin:'Super Admin',agent:'Agent immobilier',manager:'Responsable',viewer:'Lecteur',comptable:'Comptable',caisse:'Caisse',juriste:'Juriste',foncier:'Foncier',inspecteur:'Inspecteur'})[sessionUser?.role]
const allows=k=>k==='conformite'?canDelete('conformite'):k==='scanner'?!deniedForAccount('scanner'):platformRoutes.includes(k)||['enterprise-setup','updates','sync-cloud','backup','audit'].includes(k)?isAdmin():k==='finance'?canFinance():k==='accounting'?canAccounting():k==='settings'?canDelete():true
function endSession(){
 sessionStream?.close()
 if(signingOut||!sessionUser)return
 if(selfUpdate){setTimeout(endSession,500);return}
 if(el('adm-secrets')?.dataset.self&&el('dialog').open){
   el('dialog').addEventListener('close',()=>location.reload(),{once:true})
   return
 }
 signingOut=true
 window.logisOffline?.forgetSession()
 document.body.classList.add('locked')
 el('login').textContent='Session terminée'
 location.reload()
}
async function signOut(){
 signingOut=true
 try{
 await api('auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
 window.logisOffline?.forgetSession()
 sessionStream?.close()
 history.replaceState(null,'',location.pathname)
 location.reload()
 }catch(err){signingOut=false;toast(err.message,'error')}
}
// Le profil du lanceur contient les données locales. L’espace web s’ouvre séparément,
// sans modifier la cible de l’API, les cookies ni la file d’opérations de ce poste.
const desktopWorkspace=(()=>{
 const website='https://gestlocatif.vercel.app/'
 const pref='logis.desktop.workspace'
 let enabled=false
 async function detect(){
  if(location.protocol!=='http:'||location.hostname!=='127.0.0.1'||window.Capacitor||window.LOGIS_API_BASE)return
  try{
   if(localStorage.getItem('logis_api_base'))return
   const reply=await fetch('/api/health',{credentials:'omit',cache:'no-store',redirect:'error'})
   enabled=reply.ok&&reply.headers.get('X-Logis-Desktop')==='1'
  }catch{}
 }
 function save(choice){
  try{localStorage.setItem(pref,choice)}catch{}
 }
 function panel(){
  if(!enabled)return ''
  return `<div class="desktopSpace">
    <strong>Espace partagé</strong>
    <p>Retrouvez votre agence et vos dossiers en ligne comme sur mobile. Utilisez les accès du compte en ligne. Ce choix ne transfère aucun dossier local.${sessionUser?' Votre session locale reste ouverte.':''}</p>
    <a class="btn primary" data-shared-site href="${website}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Ouvrir l’espace partagé ${icon('arrow',18)}</a>
    <small>gestlocatif.vercel.app · Nouvelle fenêtre</small>
    <button type="button" class="desktopShortcut" data-shared-shortcut>${icon('download',16)} Télécharger le raccourci Windows</button>
    <small>Placez le fichier .url sur le Bureau pour démarrer directement en ligne. Relancez LOGIS PRO AFRICA pour revenir au poste local.</small>
  </div>`
 }
 function mountLogin(){
  if(!enabled)return
  const form=el('signIn')
  form.insertAdjacentHTML('beforebegin',`<div class="desktopChoice">
   <div role="group" aria-label="Choisir un espace">
    <button type="button" data-space="local">Ce poste</button>
    <button type="button" data-space="shared">Espace partagé</button>
   </div>
   ${panel()}
  </div>`)
  const selector=form.previousElementSibling
  function choose(value){
   const shared=value==='shared'
   if(shared)form.reset()
   form.hidden=shared
   selector.querySelector('.desktopSpace').hidden=!shared
   selector.querySelectorAll('[data-space]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.space===value)))
  }
  selector.querySelectorAll('[data-space]').forEach(b=>b.onclick=()=>{
   choose(b.dataset.space)
   save(b.dataset.space)
  })
  let preference
  try{preference=localStorage.getItem(pref)}catch{}
  choose(preference==='shared'?'shared':'local')
 }
 function mountMenu(){
  if(!enabled)return
  const side=el('side')
  function render(){
   const nav=side.querySelector('nav')
   if(!nav||nav.querySelector('[data-desktop-space]'))return
   const button=document.createElement('button')
   button.className='navItem'
   button.type='button'
   button.dataset.desktopSpace=''
   button.title='Ce poste · Ouvrir l’espace partagé'
   button.innerHTML=icon('link',19)+'<span class="nav-label">Espace partagé</span>'
   button.onclick=()=>modal('Vous utilisez le poste local',panel(),465)
   nav.prepend(button)
  }
  render()
  // Le menu de navigation est reconstruit à chaque changement de rubrique.
  new MutationObserver(render).observe(side,{childList:true})
 }
 document.addEventListener('click',e=>{
  if(!enabled)return
  if(e.target.closest('[data-shared-site]'))save('shared')
  if(!e.target.closest('[data-shared-shortcut]'))return
  const file=new Blob(['[InternetShortcut]\r\nURL='+website+'\r\n'],{type:'application/octet-stream'})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(file)
  link.download='Logis - Espace partage.url'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 })
 return {detect,mountLogin,mountMenu,panel,local:()=>enabled}
})()
function profile(){
 modal('Mon compte',`<div class="stack"><div class="myAccount"><b>${initial(sessionUser.name)}</b><div><h2>${esc(sessionUser.name)}</h2><small>${esc(sessionUser.login)} · ${roleTitle()}</small></div></div>
 <div>${esc(state?.agency[0]?.name||'Agence principale')}<small>Agence n° ${sessionUser.agencyId}</small></div>
 ${desktopWorkspace.panel()}
 ${affichage.panel()}
 ${isAdmin()?'<button class="btn primary" onclick="go(\'platform\')">'+icon('admin')+' Administration SaaS</button>':''}
 ${isAdmin()?'<button class="btn" onclick="go(\'audit\')">'+icon('history')+' Journal d’activité</button>':''}
 ${canDelete()?'<button class="btn" onclick="go(\'settings\')">'+icon('settings')+' Paramètres de l’agence</button>':''}
 <button class="btn" onclick="mySyncStatus()">${icon('refresh')} Mes synchronisations</button>
 <button class="btn" onclick="mfaProfile()">${icon('shield')} Double authentification</button>
 <button id="signOut"  class="btn" onclick="signOut()">${icon('off')} Se déconnecter</button></div>`,430)
}
async function mySyncStatus(){
 if(window.logisOffline?.showMySync)return window.logisOffline.showMySync()
 const user=sessionUser
 const box=modal('Mes synchronisations','<p>Lecture des opérations locales…</p>')
 try{
   const items=await window.logisOffline.listOutbox()
   if(user!==sessionUser||!box.querySelector('p'))return
   const active=items.filter(i=>i.status!=='synced')
   box.innerHTML='<div class="stack"><p>'+ (active.length?'Les opérations en attente seront envoyées automatiquement dès le retour de la connexion.':'Aucune opération en attente sur cet appareil.')+'</p>'+
     active.map(i=>'<div><strong>'+esc(i.label)+'</strong><p>'+esc(i.status==='error'?'Refusé · '+i.error:'En attente')+'</p></div>').join('')+
     '<small>'+items.filter(i=>i.status==='synced').length+' opération(s) synchronisée(s) dans l’historique local.</small></div>'
 }catch{toast('Historique local indisponible.','error')}
}
function loginHelp(){
 const b=window.SAAS_BRANDING||{name:'LOGIS PRO AFRICA',email:'contact@logisproafrica.ci',supportEmail:'support@logisproafrica.ci',phone:'+225 07 00 00 00 00'}
 modal('Aide à la connexion',`<div class="stack"><h3>Première connexion</h3><p>Connectez-vous avec votre <strong>identifiant</strong> et le <strong>mot de passe temporaire</strong> remis par votre administrateur.</p>
 <ul style="margin:0 0 8px 18px;font-size:13.5px;line-height:1.6">
  <li>Choisissez votre mot de passe personnel.</li>
  <li>Si vous dirigez une agence, renseignez ses coordonnées pour les reçus et les baux.</li>
  <li>Si le code d’activation de votre poste est demandé, contactez votre administrateur.</li>
 </ul>
 <h3>Assistance ${esc(b.name)}</h3><p>Contactez le support : <strong>${esc(b.supportEmail||b.email)}</strong> · ${esc(b.phone)}</p>
 <button class="btn primary" onclick="closeModal()">Retour à la connexion</button></div>`,500)
}
async function loginPage(demo){
 const b=typeof window.loadSaasBranding==='function'?await window.loadSaasBranding():{name:'LOGIS PRO AFRICA',tagline:'Votre patrimoine. Notre intelligence.',logo:'/mark.svg',email:'contact@logisproafrica.ci',phone:'+225 07 00 00 00 00',address:'Abidjan, Côte d’Ivoire'}
 const env=typeof window.detectClientEnvironment==='function'?window.detectClientEnvironment():{os:'Web',arch:'',browser:''}
 document.title='Connexion · '+b.name
 const input=(name,label,placeholder,symbol,hidden=true,req=true)=>`<div class="loginField"><label for="login-${name}">${label}</label>
 <div>${icon(symbol,19)}<input id="login-${name}" type="${hidden?'password':'text'}" placeholder="${placeholder}" autocomplete="${name==='login'?'username':name==='password'?'current-password':'off'}" autocapitalize="none" spellcheck="false" name="${name}" maxlength="${hidden?256:100}" ${req?'required':''}>
 ${hidden?`<button class="reveal" type="button" aria-label="Afficher · ${label}" aria-pressed="false">${icon('eye',19)}</button>`:''}</div></div>`
 el('login').innerHTML=`<section class="loginPanel">
 <div class="loginTop"><div class="brand"><img src="${esc(b.logo||'/mark.svg')}" width="40" alt=""><span>${esc(b.name)}</span></div><button type="button" onclick="loginHelp()">${icon('help',17)} Besoin d’aide ?</button></div>
 <form id="signIn">
 <div class="loginBadge">${icon('shield',14)} Espace sécurisé · ${esc(env.os)}${env.arch?' '+esc(env.arch):''}</div>
 <h1>${desktopWorkspace.local()?'Connexion locale':'Connexion'}</h1>
 <p>${desktopWorkspace.local()?'Utilisez le compte enregistré sur ce PC. Pour retrouver vos dossiers mobiles, choisissez Espace partagé.':esc(b.tagline||'Accédez à votre espace de gestion immobilière.')}</p>
 ${input('login','Identifiant (Login)','Ex. : agence.abidjan','user',false,true)}
 ${input('password','Mot de passe','Mot de passe généré par le Super Admin','lock',true,true)}
 <details class="mfa-login"><summary>Options avancées (Code personnel / Double authentification)</summary>
 <label>Code d’accès personnel (facultatif)<input name="code" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Uniquement si exigé par votre administrateur" maxlength="256"></label>
 <label>Code temporaire MFA ou de secours<input name="otp" type="text" autocomplete="one-time-code" autocapitalize="none" spellcheck="false" placeholder="Code à 6 chiffres ou code de secours" maxlength="32"></label>
 <small>Après votre première connexion, vous devrez changer votre mot de passe, configurer votre entreprise et activer votre poste.</small></details>
 <div role="alert" id="loginError" hidden></div>
 <button type="submit" class="btn primary loginSubmit">Se connecter ${icon('arrow',20)}</button>
 ${window.scannerTerminalEntry?.()||''}
 ${demo?`<div class="loginOr">Explorer la démo</div><div class="demoTypes"><button type="button" id="demoRental" class="btn">${icon('home',18)} Agence locative</button><button type="button" id="demoLand" class="btn">${icon('map',18)} Agence foncière</button><button type="button" id="demoButton" class="btn">${icon('admin',18)} Super Admin</button></div>`:''}
 </form>
 <div class="loginContactBar">
  <span>${icon('mail',14)} ${esc(b.email||'')}</span>
  <span>${icon('phone',14)} ${esc(b.phone||'')}</span>
 </div>
 <div class="loginFoot">${icon('shield',15)} ${esc(b.copyright||b.name)}</div>
 <div class="loginLegal"><a href="/cgu.html">CGU</a> · <a href="/politique_confidentialite.html">Confidentialité</a> · <a href="/mentions_legales.html">Mentions</a> · <a href="/contact.html">Contact</a></div></section>
 <div class="loginArt">
  <img src="/abidjan.webp" alt="Architecture immobilière à Abidjan" fetchpriority="high">
  <div class="loginArtOverlay">
   <div class="loginArtHero">
    <span class="loginArtTag">Progiciel Immobilier · SYSCOHADA & Loi n° 2019-576</span>
    <h2>${esc(b.name)}</h2>
    <p>${esc(b.tagline||'Votre patrimoine. Notre intelligence.')}</p>
    <ul>
     <li>✓ Configuration guidée : entreprise, reçus, quittances & contrats de bail</li>
     <li>✓ Installation automatique détectée (${esc(env.os)}) & activation unique par poste</li>
     <li>✓ Fonctionnement Desktop hors ligne, Android APK & Web PWA</li>
    </ul>
   </div>
   <span class="loginArtPin">${icon('pin',16)} ${esc(b.address||'Abidjan, Côte d’Ivoire')}</span>
  </div>
 </div>`
 desktopWorkspace.mountLogin()
 const form=el('signIn')
 for(const btn of form.querySelectorAll('.reveal')){
 btn.onclick=()=>{
 const input=btn.previousElementSibling
 const show=input.type==='password'
 input.type=show?'text':'password'
 btn.setAttribute('aria-pressed',String(show))
 btn.setAttribute('aria-label',(show?'Masquer':'Afficher')+' · '+input.labels[0].textContent)
 btn.innerHTML=icon(show?'hidden':'eye',19)
 }
 }
 async function submit(values){
 const message=el('loginError')
 message.hidden=true
 const buttons=document.querySelectorAll('#signIn button,.desktopChoice [data-space]')
 buttons.forEach(b=>b.disabled=true)
 try{
 const payload={login:values.login,password:values.password,...(values.space?{space:values.space}:{})}
 if(values.code&&values.code.trim())payload.code=values.code.trim()
 if(values.otp&&values.otp.trim())payload.otp=values.otp.trim()
 const result=await api('auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
 form.reset()
 if(result.enrol)return enrolPage(result.user)
 watchIdle(result.idle)
 await openApp(result.user,result.expiresAt)
 landNotice(result)
 }catch(error){
 message.textContent=error.message
 message.hidden=false
 buttons.forEach(b=>b.disabled=false)
 }
 }
 form.onsubmit=e=>{e.preventDefault();submit(Object.fromEntries(new FormData(form)))}
 if(demo)for(const [id,space] of [['demoRental','rental'],['demoLand','land']])el(id).onclick=()=>submit({space,otp:form.elements.otp.value,login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})
 if(demo)el('demoButton').onclick=()=>submit({otp:form.elements.otp.value,login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
}
// Ordre de la direction · retire les copies hors ligne et les saisies en attente, puis le confirme au serveur.
async function eraseDevice(){
 try{
  const names=new Set(['logis_pro_offline_v1','logis_releves_v1','logisLocalSurvey'])
  for(const d of await indexedDB.databases?.()||[])if(d.name)names.add(d.name)
  for(const name of names)await new Promise((ok,no)=>{
   const r=indexedDB.deleteDatabase(name),stop=setTimeout(()=>no(Error('Base occupée')),6000)
   r.onsuccess=()=>{clearTimeout(stop);ok()};r.onerror=()=>{clearTimeout(stop);no(r.error)}
  })
  const keep=['logis_device','logis_api_base'].map(k=>[k,localStorage.getItem(k)])
  localStorage.clear();sessionStorage.clear()
  for(const [k,v] of keep)if(v!==null)localStorage.setItem(k,v)
  if(window.caches)for(const k of await caches.keys())await caches.delete(k)
  await api('auth/device-wiped',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  el('login').innerHTML='<div class="stack loginRetry" style="max-width:480px;margin:15vh auto 0;padding:24px" role="status"><strong>Appareil effacé</strong>Les données locales ont été retirées à la demande de la direction. Cet appareil ne peut plus ouvrir l’espace de l’agence.</div>'
 }catch(err){
  console.error('Effacement',err)
  el('login').innerHTML='<div class="stack loginRetry" style="max-width:480px;margin:15vh auto 0;padding:24px" role="alert"><strong>Effacement incomplet</strong>Fermez les autres onglets de l’application, puis réessayez.<button class="btn" onclick="location.reload()">Réessayer</button></div>'
 }
 return false
}
// Rôle soumis à la double authentification : l’espace reste fermé jusqu’à l’inscription du téléphone.
function enrolPage(user){
 const box=el('login'),post=(action,data)=>api('auth/mfa/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 function step(html,button,go){
  box.innerHTML='<main class="stack loginRetry" style="max-width:480px;margin:8vh auto 0;padding:24px"><h1 style="font-size:1.35rem">Protégez votre compte</h1><form class="stack">'+html+'<p role="alert" class="login-error" hidden></p><button class="btn primary">'+button+'</button></form><button type="button" class="btn" data-leave>Se déconnecter</button></main>'
  const form=box.querySelector('form'),note=form.querySelector('[role=alert]'),b=form.querySelector('button')
  form.onsubmit=async e=>{e.preventDefault();b.disabled=true;note.hidden=true;try{await go(Object.fromEntries(new FormData(form)))}catch(err){note.textContent=err.message;note.hidden=false;b.disabled=false}}
  box.querySelector('[data-leave]').onclick=()=>api('auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).finally(()=>location.reload())
  form.querySelector('input:not([readonly])')?.focus()
 }
 step('<p>Votre agence demande un code temporaire à votre rôle. Préparez une application d’authentification sur votre téléphone, puis confirmez votre mot de passe.</p><label>Mot de passe actuel<input name="password" type="password" required autocomplete="current-password"></label>','Continuer',async data=>{
  const {secret}=await post('start',data)
  const code=qrcode(0,'M');code.addData('otpauth://totp/'+encodeURIComponent('LOGIS PRO AFRICA:'+user.login)+'?secret='+secret+'&issuer='+encodeURIComponent('LOGIS PRO AFRICA'),'Byte');code.make()
  step('<p>Scannez ce code avec l’application, ou recopiez la clé. Ne la partagez jamais.</p><div style="background:#fff;padding:8px;width:200px;max-width:100%">'+code.createSvgTag({scalable:true})+'</div><label>Clé secrète<input readonly autocomplete="off" onclick="this.select()" value="'+esc(secret)+'"></label><label>Code temporaire<input name="otp" required pattern="[0-9]{6}" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 chiffres"></label>','Activer la protection',async data=>{
   const {recovery}=await post('enable',data)
   step('<p>Protection activée. Conservez ce code de secours dans un endroit sûr : il ne sera plus affiché et sert une seule fois, si vous perdez le téléphone.</p><label>Code de secours<input readonly autocomplete="off" onclick="this.select()" value="'+esc(recovery)+'"></label>','Ouvrir mon espace',async()=>location.reload())
  })
 })
}
// Inactivité : un geste réel prolonge la session. L’heure est partagée entre les onglets.
const IDLE='logis_idle'
let idleTimer=0
const idleState=()=>{try{return JSON.parse(localStorage.getItem(IDLE))||{}}catch{return {}}}
const idleOver=()=>{const {minutes,last}=idleState();return !!minutes&&Date.now()-last>=minutes*60000}
function watchIdle(minutes=0){
 clearInterval(idleTimer);if(!minutes){localStorage.removeItem(IDLE);return}
 const save=last=>localStorage.setItem(IDLE,JSON.stringify({minutes,last}))
 let sent=Date.now();save(sent);clearTimeout(watchIdle.later)
 if(!watchIdle.bound){
  watchIdle.bound=true
  const act=()=>watchIdle.act?.()
  for(const name of ['pointerdown','keydown','wheel','touchmove'])addEventListener(name,act,{passive:true,capture:true})
 }
 watchIdle.act=()=>{
  if(!sessionUser||idleOver())return
  const now=Date.now();if(now-idleState().last>5000)save(now)
  // Au plus un signal par minute, et assez tôt pour les durées courtes.
  const wait=Math.max(60000,minutes*15000)-(now-sent);clearTimeout(watchIdle.later)
  if(wait>0){watchIdle.later=setTimeout(watchIdle.act,wait);return}
  sent=now;api('auth/active',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).catch(()=>{sent=0})
 }
 idleTimer=setInterval(()=>{
  if(!sessionUser){clearInterval(idleTimer);return}
  if(!idleOver())return
  clearInterval(idleTimer);api('auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).catch(()=>{}).finally(()=>{if(sessionUser)endSession()})
 },10000)
}
function landNotice(identity){
 if(identity.enrolBefore)toast('Votre agence exige la double authentification à partir du '+new Date(identity.enrolBefore).toLocaleDateString('fr-FR')+'. Activez-la depuis votre profil.')
 else if(identity.alerts&&page.startsWith?.('foncier'))toast(identity.alerts>1?identity.alerts+' connexions inhabituelles à vérifier dans Accès externes, onglet Sécurité.':'Une connexion inhabituelle à vérifier dans Accès externes, onglet Sécurité.')
}
async function boot(){
 const terminal=window.scannerTerminalEntry?.()||''
 if(terminal)el('login').innerHTML='<div class="stack loginRetry">Ouverture de votre espace…'+terminal+'</div>'
 try{
 await desktopWorkspace.detect()
 if(typeof window.loadSaasBranding==='function')await window.loadSaasBranding()
 let identity
 try {
   identity=await api('auth/me')
 }catch(error){
   if(error.status && error.status < 500)throw error
   const cached=idleOver()?null:await window.logisOffline?.resumeSession()
   if(!cached)throw error
   state=cached.state
   pollMode=true
   await openApp(cached.user,cached.expiresAt,true)
   toast('Mode local · Copie enregistrée sur cet appareil. Les opérations en attente seront envoyées automatiquement.')
   return
 }
 if(identity.wipe&&!await eraseDevice())return
 if(identity.stage)stageBar()
 if(identity.enrol)enrolPage(identity.user)
 else if(identity.user){watchIdle(identity.idle);await openApp(identity.user,identity.expiresAt);landNotice(identity)}
 else {
   window.logisOffline?.forgetSession()
   await loginPage(identity.demo)
 }
 }catch(err){
 console.error('Boot error:',err)
 el('login').innerHTML='<div class="stack loginRetry">Impossible de charger votre espace.<button class="btn" onclick="location.reload()">Réessayer</button>'+terminal+'</div>'
 }
}
el('veil')?.addEventListener('click',()=>typeof toggleMenu==='function'&&toggleMenu())
el('dismiss')?.addEventListener('click',()=>typeof closeModal==='function'&&closeModal())
// Base d’essai : le bandeau reste visible sur chaque écran.
function stageBar(){
 if(document.querySelector('.stageBar'))return
 const bar=document.createElement('p');bar.className='stageBar';bar.setAttribute('role','note');bar.textContent='Préproduction · aucun message ni paiement réel'
 document.documentElement.append(bar)
}
async function openApp(user,expiresAt,offline=false){
 sessionUser=user
 await start()
 desktopWorkspace.mountMenu()
 window.silentCheckUpdates?.()
 el('login').replaceChildren()
 document.body.classList.remove('locked')
 if(page==='dashboard')drawGraph()
 if(!offline && typeof window.runMandatoryOnboarding==='function'){
  await window.runMandatoryOnboarding(user)
 }
 if(!offline)window.logisOffline?.rememberSession(user,expiresAt)
 if(offline){
   const expire=()=>{if(Date.now()>=expiresAt)endSession()}
   setTimeout(expire,Math.max(0,expiresAt-Date.now()))
   document.addEventListener('visibilitychange',expire)
 }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})

async function mfaProfile(){
 const endpoint='auth/mfa/'
 const title='Double authentification'
 try {
   const {enabled,available,required}=await api(endpoint+'status')
   if(!available)return modal(title,'<p>Configuration indisponible. Contactez l’exploitant pour configurer la clé de chiffrement du service.</p>')
   if(enabled&&required)return modal(title,'<p>Votre compte est protégé. Votre agence exige cette protection pour votre rôle : elle ne peut pas être retirée.</p>')
   const otp='<label>Code temporaire<input name="otp" required pattern="[0-9]{6}" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 chiffres"></label>'
   function step(action,body,button){
     const node=modal(title,`<form class="stack">${body}<p class="mfa-error" role="alert" hidden></p><button class="btn primary">${button}</button></form>`,460)
     const form=node.querySelector('form')
     form.onsubmit=async e=>{
       e.preventDefault()
       form.querySelector('button').disabled=true
       try{
         const data=Object.fromEntries(new FormData(form))
         const result=await api(endpoint+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
         if(!form.isConnected||!el('dialog').open)return
         if(result.secret)step('enable',`<p>Ajoutez manuellement un compte <b>ImmoVia · ${esc(sessionUser.login)}</b> dans votre application d’authentification. Choisissez une clé basée sur le temps (TOTP, 30 secondes, SHA-1).</p>
           <label>Clé secrète<input class="mfa-key" readonly autocomplete="off" onclick="this.select()" value="${esc(result.secret)}"></label>
           <small>Ne partagez jamais cette clé. Confirmez sous 10 minutes avec le code de l’application.</small>${otp}`,'Confirmer l’activation')
         else if(result.recovery){
           modal(title,`<div class="stack"><h3>Protection activée</h3><label>Code de secours à usage unique<input class="mfa-key" readonly autocomplete="off" onclick="this.select()" value="${esc(result.recovery)}"></label>
             <p>Conservez ce code dans un coffre séparé. Il ne sera plus affiché. En cas de perte du téléphone, saisissez-le à la place du code temporaire pour retirer la protection.</p>
             <p>Les autres sessions ont été fermées. Attendez le prochain code avant de vous reconnecter.</p>
             <button class="btn primary" onclick="closeModal()">J’ai enregistré le code</button></div>`,460)
         }else{closeModal();toast('Double authentification désactivée')}
       }catch(error){
         const message=form.querySelector('[role=alert]')
         message.textContent=error.message
         message.hidden=false
         form.querySelector('button').disabled=false
       }
     }
   }
   step(enabled?'disable':'start',`<p>${enabled?'Votre compte est protégé. Pour retirer la protection, saisissez votre mot de passe et un code temporaire neuf.':'Protégez votre compte avec un code à six chiffres fourni par une application d’authentification. Munissez-vous de votre téléphone.'}</p>
     <label>Mot de passe actuel<input name="password" type="password" required autocomplete="current-password"></label>${enabled?otp:''}`,enabled?'Désactiver la protection':'Configurer l’application')
 }catch(error){toast(error.message,'error')}
}
document.getElementById('dialog').addEventListener('close',()=>{
 if(el('modalBody').querySelector('.mfa-key'))el('modalBody').replaceChildren()
})
