// Accès externes · onglet Sécurité : double authentification par rôle, inactivité, connexions inhabituelles.
;(()=>{
  const {none,tag}=landPilot.kit
  const NAMES={superadmin:'Super Admin',manager:'Responsable',comptable:'Comptable',caisse:'Caisse',juriste:'Juriste',foncier:'Foncier',agent:'Agent immobilier',inspecteur:'Inspecteur',viewer:'Lecteur'}
  const fresh=()=>({rules:null,owner:null})
  let m=fresh()
  const lock=k=>k.write()?'':'disabled'
  const option=(v,text,now)=>`<option value="${v}" ${v===now?'selected':''}>${text}</option>`
  function access(k){
    const a=k.data().access,r=m.rules||a,bare=a.people.filter(p=>!p.factor),due=bare.filter(p=>a.roles.includes(p.role))
    return `<section class="ls-panel"><header><h2>Connexion des équipes</h2><small>${a.roles.length?'Double authentification exigée':'Double authentification facultative'}</small></header>
      <form data-access class="ls-fields"><fieldset class="wide lx-picks"><legend>Rôles qui doivent saisir un code temporaire</legend>${a.choices.roles.map(x=>`<label><input type="checkbox" name="roles" value="${x}" ${r.roles.includes(x)?'checked':''} ${lock(k)}> ${NAMES[x]}</label>`).join('')}</fieldset>
      <label>Délai laissé aux comptes actuels<select name="grace" ${lock(k)}>${a.choices.graces.map(n=>option(n,n?n+' jours':'Aucun, dès la prochaine action',r.grace)).join('')}</select></label>
      <label>Fermer la session sans activité<select name="idle" ${lock(k)}>${a.choices.idles.map(n=>option(n,n?'Après '+n+' minutes':'Après 8 heures, comme aujourd’hui',r.idle)).join('')}</select></label>
      ${k.write()?'<button class="btn primary">Enregistrer ces règles</button>':''}<p class="g-error wide" role="alert"></p></form>
      <p class="ls-note">${!a.available?'Le code temporaire n’est pas disponible : l’exploitant doit configurer la clé MFA_KEY. ':''}${a.mine?'':'Activez d’abord la double authentification de votre propre compte avant de l’imposer à votre rôle. '}Une personne sans code garde son mot de passe : l’application lui demande de s’inscrire, puis ouvre son espace.</p>
      ${bare.length?`<details class="lt-help"><summary>${accord(bare.length,'compte(s)')} sans double authentification${due.length?' · '+due.length+' à inscrire':''}</summary>${bare.map(p=>`<div class="ld-row"><span>${esc(p.name)}</span><small>${NAMES[p.role]||esc(p.role)}</small>${a.roles.includes(p.role)?tag('warn','À inscrire'):''}</div>`).join('')}</details>`:'<p class="ls-note">Tous les comptes actifs utilisent la double authentification.</p>'}</section>`
  }
  function alerts(k){
    const list=k.data().access.alerts,open=list.filter(a=>!a.closed)
    return `<section class="ls-panel"><header><h2>Connexions inhabituelles</h2><small>${open.length?accord(open.length,'alerte(s) à vérifier'):'Rien à vérifier'}</small></header>${list.slice(0,30).map(a=>`<div class="ld-row"><span>${esc(a.name)} · ${esc(a.reasons.join('. '))}</span><small>${k.when(a.at)} · ${esc(a.label)} · réseau ${esc(a.network)}${a.closed?' · vérifiée par '+esc(a.closedBy):''}</small>${!a.closed&&k.write()?`<button type="button" class="btn" data-checked="${a.id}">Marquer vérifiée</button>`:''}</div>`).join('')||none('Aucune connexion inhabituelle.')}
      <p class="ls-note">Règles suivies : essais refusés répétés, appareil et réseau jamais vus, deux réseaux en dix minutes, heure inhabituelle après vingt connexions. Seul le début de l’adresse réseau est gardé, 180 jours. Une alerte n’est pas une preuve : appelez la personne.</p></section>`
  }
  const view=k=>{if(m.owner!==sessionUser)m={...fresh(),owner:sessionUser};return access(k)+alerts(k)}
  const actions=k=>({checked:id=>k.quiet({action:'access-ack',id:+id},'Alerte vérifiée')})
  function ready(root,k){
    const f=root.querySelector('[data-access]')
    if(f){
      const read=()=>({roles:[...f.querySelectorAll('[name=roles]:checked')].map(i=>i.value),grace:+f.elements.grace.value,idle:+f.elements.idle.value})
      f.oninput=()=>{m.rules=read()}
      f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button'),rules=read();b.disabled=true;f.querySelector('.g-error').textContent=''
        try{const kept=m.rules;m.rules=null;try{await k.act({action:'access-set',...rules},'Règles enregistrées')}catch(err){m.rules=kept;throw err}window.watchIdle?.(rules.idle)}catch(err){f.querySelector('.g-error').textContent=err.message;b.disabled=false}}
    }
  }
  globalThis.landSafety={view,actions,ready,reset(){m=fresh()}}
})()
