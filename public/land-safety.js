// Accès externes · onglet Sécurité : double authentification par rôle, inactivité, connexions inhabituelles.
;(()=>{
  const {none,tag}=landPilot.kit
  const NAMES={superadmin:'Super Admin',manager:'Responsable',comptable:'Comptable',caisse:'Caisse',juriste:'Juriste',foncier:'Foncier',agent:'Agent immobilier',inspecteur:'Inspecteur',viewer:'Lecteur'}
  const fresh=()=>({rules:null,owner:null,visa:null,journal:null})
  const send=(path,body)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  let m=fresh()
  const lock=k=>k.write()?'':'disabled'
  const option=(v,text,now)=>`<option value="${v}" ${v===now?'selected':''}>${text}</option>`
  function access(k){
    const a=k.data().access,r=m.rules||a,bare=a.people.filter(p=>!p.factor),due=bare.filter(p=>a.roles.includes(p.role))
    return `<section class="ls-panel"><header><h2>Connexion des équipes</h2><small>${a.roles.length?'Double authentification exigée':'Double authentification facultative'}</small></header>
      <form data-access class="ls-fields"><fieldset class="wide lx-picks lx-grid"><legend>Rôles qui doivent saisir un code temporaire</legend>${a.choices.roles.map(x=>`<label><input type="checkbox" name="roles" value="${x}" ${r.roles.includes(x)?'checked':''} ${lock(k)}> ${NAMES[x]}</label>`).join('')}</fieldset>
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
  // --- Journal ---------------------------------------------------------------------------------------
  function journal(k){
    const j=m.journal,on=!!state.landGuard?.trace
    return `<section class="ls-panel"><header><h2>Journal protégé</h2><small>${j?j.ok?'Aucune altération trouvée':accord(j.problems,'anomalie(s)'):'Non contrôlé'}</small></header>
      ${j?`<p>${j.count.toLocaleString('fr-FR')} lignes contrôlées, depuis le ${k.when(j.since)}. Dernière empreinte :</p><p class="lx-small">${esc(j.head)}</p>${j.ok?'':`<ul>${j.faults.slice(0,10).map(f=>`<li>${esc(f.text)}${f.seq?' · ligne n° '+f.seq:''}</li>`).join('')}</ul>`}`:'<p>Chaque ligne contient l’empreinte de la précédente. Une ligne modifiée, retirée ou ajoutée après coup se voit au contrôle.</p>'}${j?.stamped?.count?`<p>${accord(j.stamped.count,'empreinte(s) datée(s)')} par l’autorité d’horodatage. ${j.stamped.missing.length?`<strong>Journal réécrit ou restauré depuis le ${j.stamped.missing.map(d=>fmtDate(d)).slice(0,5).join(', ')}.</strong>`:'Toutes se retrouvent dans le journal.'}</p>`:''}
      ${j?.past?.length?`<h3 style="margin-top:16px">Journaux repris de sauvegardes</h3>${j.past.map(p=>`<div class="ld-row"><span>${p.count.toLocaleString('fr-FR')} ligne(s)${p.from?' · du '+fmtDate(p.from.slice(0,10))+' au '+fmtDate(p.to.slice(0,10)):''}</span><small>Repris le ${p.restored?fmtDate(p.restored.slice(0,10)):'—'} · ${esc(p.state)}</small>${p.ok?tag('ok','Intact'):tag('danger','Altéré')}</div>`).join('')}<p class="ls-note">Lignes de la base d’origine, gardées à part du journal actuel. Elles figurent dans l’export.</p>`:''}
      <div class="ls-exports"><button type="button" class="btn primary" data-journalcheck>Contrôler le journal</button><button type="button" class="btn" data-journalexport>Exporter le journal</button></div>
      <label class="lx-check"><input type="checkbox" data-trace ${on?'checked':''} ${lock(k)}> Noter aussi qui ouvre chaque registre et chaque fiche foncière, et depuis quel appareil</label>
      <p class="ls-note">Gardez un export hors de l’application, et horodatez-le : une personne qui aurait accès à toute la base pourrait refaire la chaîne entière. Hors connexion, les ouvertures sont gardées chiffrées sur l’appareil et transmises au retour, avec l’heure de l’appareil, signalée comme telle. Elles sont perdues si l’appareil est effacé ou jamais reconnecté. L’affichage des listes de choix n’est pas noté.</p></section>`
  }
  // --- Double visa ------------------------------------------------------------------------------------
  const STATES={attente:['warn','En attente'],'accordée':['ok','Accordée'],'refusée':['danger','Refusée'],'retirée':['','Retirée'],'périmée':['','Périmée']}
  async function load(k){const user=sessionUser;try{const v=await api('land-visa');if(user!==sessionUser)return;m.visa=v}catch(e){if(user!==sessionUser)return;m.visa={error:e.message}}k.draw()}
  const show=(c,v)=>v===null?'vide':c.type==='bool'?v?'Oui':'Non':c.type==='date'?fmtDate(v):typeof v==='number'?v.toLocaleString('fr-FR'):String(v)
  function visas(k){
    if(m.owner!==sessionUser)m={...fresh(),owner:sessionUser}
    if(!m.visa){load(k);return '<p class="ls-none" role="status">Chargement…</p>'}
    const v=m.visa;if(v.error)return none(esc(v.error))
    const rows=(list,open)=>list.map(x=>`<div class="ld-row"><span>${esc(cap(x.label))}</span><small>${esc(x.byName)} · ${k.when(x.at)} · ${esc(x.reason)}${x.deciderName&&x.state!=='retirée'?' · '+esc(x.deciderName)+(x.note?' : '+esc(x.note):''):''}</small>${tag(...STATES[x.state])}${open&&x.detail.length?`<details class="lt-help"><summary>Voir le détail</summary><ul>${x.detail.map(d=>`<li><strong>${esc(landSheets.sheets[d.sheet].title)} · ${esc(d.name)}</strong> ${d.op==='del'?'à supprimer':d.cells.map(c=>esc(c.label)+' : '+(c.avant!==null?esc(show(c,c.avant))+' → ':'')+esc(show(c,c.apres))).join(' ; ')}</li>`).join('')}</ul></details>`:''}${open&&k.write()?x.mine?`<button type="button" class="btn" data-visacancel="${x.id}">Retirer ma demande</button>`:v.lead?`<button type="button" class="btn primary" data-visaok="${x.id}">Accorder</button><button type="button" class="btn" data-visano="${x.id}">Refuser</button>`:'':''}</div>`).join('')
    const wait=v.visas.filter(x=>x.state==='attente'),past=v.visas.filter(x=>x.state!=='attente')
    return `<section class="ls-panel"><header><h2>Demandes en attente</h2><small>${wait.length}</small></header>${rows(wait,true)||none('Aucune demande en attente.')}</section>
      ${v.lead?`<section class="ls-panel"><header><h2>Actions à deux personnes</h2><small>${accord(v.approvers,'responsable(s) actif(s)')}</small></header>${['delete','issue'].map(r=>`<label class="lx-check"><input type="checkbox" data-rule="${r}" ${v.rules[r]?'checked':''} ${lock(k)}> ${esc(v.names[r])}</label>`).join('')}<p class="ls-note">La personne qui demande ne peut pas accorder. L’accord porte sur le contenu exact de la fiche : si elle change, il faut refaire la demande. Les logiciels reliés par clé suivent la même règle. Retirer une règle demande aussi deux personnes.</p></section>`:''}
      ${v.branches?`<section class="ls-panel"><header><h2>Succursales</h2><small>${v.rules.branch?'Cloisonnées':'Partagées'}</small></header><label class="lx-check"><input type="checkbox" data-rule="branch" ${v.rules.branch?'checked':''} ${lock(k)}> Chaque compte ne voit que sa succursale et les fiches communes</label>
        ${v.branches.map(b=>`<div class="ld-row"><span>${esc(b.name)}</span><small>${esc(b.login)}</small>${b.lead||b.branch==='Toutes'?tag('','Voit tout'):b.twice?tag('danger','Deux fiches Équipe'):b.branch?tag('ok',b.branch):tag('warn','Fiches communes seulement')}</div>`).join('')}
        <p class="ls-note">La succursale vient du registre Équipe : colonnes Agence et Identifiant de connexion. Écrivez « Toutes » pour un compte du siège. Une fiche suit sa colonne Agence, sinon la personne ou le dossier auquel elle est liée ; sans aucun lien, elle est commune. Les clients, les lots et les programmes restent partagés. Les clés données aux logiciels voient toutes les succursales.</p><p><button type="button" class="btn" data-teamsheet>Ouvrir le registre Équipe</button></p></section>`:''}
      ${past.length?`<section class="ls-panel"><header><h2>Décisions</h2><small>${past.length}</small></header>${rows(past.slice(0,50),false)}</section>`:''}`
  }
  // Appelé quand le serveur répond « double visa requis ».
  function propose(path,options={}){
    let what=null
    try{const [kind,id]=path.split('?')[0].split('/');what=path==='land-rows'?{ops:JSON.parse(options.body).ops}:kind==='land-files'?{kind:'landFiles',id:+id}:kind==='land-vault'?{kind:'officeVault',id:+id}:id?{kind,id:+id}:null}catch{}
    if(!what)return
    const root=modal('Demander un second accord',`<form class="stack"><p>Cette action demande l’accord d’un autre responsable. Rien n’a changé pour l’instant.</p><label>Motif de votre demande<textarea name="motif" rows="3" maxlength="300" required></textarea></label><p class="g-error" role="alert"></p><button class="btn primary">Envoyer la demande</button></form>`),form=root.querySelector('form')
    form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('button');b.disabled=true;try{await send('land-visa',{action:'ask',reason:form.elements.motif.value,...what});closeModal();toast('Demande envoyée à la direction');m.visa=null}catch(err){form.querySelector('.g-error').textContent=err.message;b.disabled=false}}
    form.elements.motif.focus()
  }
  async function decide(k,body,done){await send('land-visa',body);await load(k);if(done)toast(done)}
  const quiet=(k,...a)=>decide(k,...a).catch(e=>{toast(e.message,'error');load(k)})
  const view=k=>{if(m.owner!==sessionUser)m={...fresh(),owner:sessionUser};return access(k)+alerts(k)+journal(k)}
  const actions=k=>({
    teamsheet:()=>landGrid.open('personnel'),
    journalcheck:async()=>{try{m.journal=await k.post({action:'audit-verify'});k.draw()}catch(e){toast(e.message,'error')}},
    journalexport:async()=>{try{const r=await k.post({action:'audit-export'});landGrid.download('journal-'+today()+'.json',JSON.stringify(r,null,1),'application/json')}catch(e){toast(e.message,'error')}},
    visaok:id=>quiet(k,{action:'approve',id:+id},'Demande accordée et exécutée'),visacancel:id=>quiet(k,{action:'cancel',id:+id},'Demande retirée'),
    visano:id=>k.confirm_('Refuser cette demande ?','<label>Motif du refus<input name="motif" required minlength="3" maxlength="300"></label>','Refuser',f=>decide(k,{action:'refuse',id:+id,note:f.elements.motif.value},'Demande refusée')),
    checked:id=>k.quiet({action:'access-ack',id:+id},'Alerte vérifiée')})
  function ready(root,k){
    const trace=root.querySelector('[data-trace]');if(trace)trace.onchange=()=>send('land-visa',{action:'rule',rule:'trace',active:trace.checked}).then(()=>{state.landGuard={...state.landGuard,trace:trace.checked};toast(trace.checked?'Ouvertures de fiches notées':'Ouvertures de fiches non notées')}).catch(e=>{trace.checked=!trace.checked;toast(e.message,'error')})
    root.querySelectorAll('[data-rule]').forEach(i=>i.onchange=()=>send('land-visa',{action:'rule',rule:i.dataset.rule,active:i.checked}).then(r=>{toast(r.asked?'Retrait demandé : un autre responsable doit l’accorder':i.checked?'Règle appliquée':'Règle retirée');return load(k)}).catch(e=>{i.checked=!i.checked;toast(e.message,'error')}))
    const f=root.querySelector('[data-access]')
    if(f){
      const read=()=>({roles:[...f.querySelectorAll('[name=roles]:checked')].map(i=>i.value),grace:+f.elements.grace.value,idle:+f.elements.idle.value})
      f.oninput=()=>{m.rules=read()}
      f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button'),rules=read();b.disabled=true;f.querySelector('.g-error').textContent=''
        try{const kept=m.rules;m.rules=null;try{await k.act({action:'access-set',...rules},'Règles enregistrées')}catch(err){m.rules=kept;throw err}window.watchIdle?.(rules.idle)}catch(err){if(!f.isConnected)k.draw();const box=document.querySelector('[data-access] .g-error');if(box)box.textContent=err.message;b.disabled=false}}
    }
  }
  globalThis.landSafety={view,visas,propose,actions,ready,reset(){m=fresh()}}
})()
