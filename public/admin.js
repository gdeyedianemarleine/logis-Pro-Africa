;(() => {
  const tabs={users:['Utilisateurs','users'],agencies:['Agences','building'],events:['Journal de sécurité','shield'],posts:['Postes & clés','key']}
  const editions=['Standard','Pro','Business','Enterprise']
  const roles={superadmin:'Super Admin',manager:'Responsable',agent:'Agent immobilier',viewer:'Lecteur',comptable:'Comptable',caisse:'Caisse',juriste:'Juriste',foncier:'Foncier',inspecteur:'Inspecteur'}
  const scopes={
    manager:'Gère les dossiers et les paramètres de son agence. Peut supprimer des fiches et consulter le journal de l’agence.',
    agent:'Consulte, crée et modifie les dossiers de son agence, sans suppression ni modification des paramètres.',
    viewer:'Consulte uniquement les dossiers de son agence.',
    superadmin:'Administre les comptes et les agences. Gère les dossiers de son agence.',
    comptable:'Gère les paiements, rapprochements bancaires et états financiers. Lecture seule sur les autres dossiers.',
    caisse:'Gère les encaissements, dépôts, règlements et remboursements. Lecture seule sur les autres dossiers.',
    juriste:'Gère les mandats, biens, lots et programmes. Consulte les états des lieux, devis, dépôts et règlements.',
    foncier:'Gère entièrement biens, lots, programmes, mandats. Crée/modifie contacts et baux. Lecture seule sur le reste.',
    inspecteur:'Gère entièrement les visites et états des lieux. Consulte les contacts. Lecture seule sur le reste.'
  }
  const action=(cmd,title,symbol='',cls='btn')=>`<button type="button" data-adm="${cmd}" class="${cls}">${symbol?icon(symbol,16):''}${title}</button>`
  const option=(value,label,selected)=>`<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(label)}</option>`
  const norm=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const counter=(n,total)=>`${n} sur ${total}`
  const badge=(active,blocked=false)=>`<span class="adm-badge ${active&&!blocked?'on':''}">${active?(blocked?'Agence suspendue':'Actif'):'Suspendu'}</span>`
  const agencyLabel=a=>a.name+' · n° '+a.id
  const dateTime=new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Abidjan',dateStyle:'medium',timeStyle:'medium'})
  const generate=()=>{
    const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-!'
    return Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>chars[n&63]).join('')
  }
  async function send(target,data,id){
    const self=target==='users'&&id===sessionUser.id
    // La révocation de session peut arriver avant la réponse contenant le nouveau code.
    if(self)selfUpdate=true
    try{
      return await api('admin/'+target+(id?'/'+id:''),{
        method:id?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
      })
    }finally{if(self)selfUpdate=false}
  }

  window.renderAdmin=async(firstTab="users",intent={})=>{
    if(sessionUser?.role!=='superadmin')return
    const area=document.getElementById('content')
    area.innerHTML='<section class="adm"><p>Chargement de l’administration…</p></section>'
    const root=area.firstElementChild
    let restrictionLabels={},users,agencies,events,byId,activations,workstations=[],tab=firstTab,offset=0,scope=intent.scope||'',loading=false
    const limit=15
    function draw(){
      root.innerHTML=`<div class="adm-top">
        <div class="adm-tabs">${Object.entries(tabs).map(([key,[name,symbol]])=>`
          <button type="button" data-tab="${key}" aria-pressed="${key===tab}">
            ${icon(symbol,18)} ${name}
            <span>${key==='posts'?(workstations.length+activations.length):({users,agencies,events})[key].length}</span>
          </button>`).join('')}</div>
        <div class="adm-actions">
          ${tab==='agencies'?action('pilot','Ouvrir le pilote','users'):''}
          ${tab==='posts'?action('newkey','Nouvelle clé','plus','btn primary'):action('agency','Nouvelle agence','building')+action('new','Nouvel utilisateur','plus','btn primary')}
        </div>
      </div>
      <div class="panel">
        <div class="adm-filters">
          <label class="adm-search">${icon('search',17)}<input aria-label="Rechercher" type="search" placeholder="${tab==='events'?'Acteur, action ou cible…':tab==='users'?'Nom, identifiant ou agence…':tab==='posts'?'Poste, MAC, édition ou agence…':'Nom ou numéro de l’agence…'}"></label>
          ${tab==='users'?`<select aria-label="Agence" name="agency"><option value="">Toutes les agences</option>${agencies.map(a=>option(a.id,agencyLabel(a),scope)).join('')}</select>
          <select aria-label="Rôle" name="role"><option value="">Tous les rôles</option>${Object.entries(roles).map(([key,title])=>option(key,title)).join('')}</select>`:
            tab==='events'?`<select aria-label="Action" name="event"><option value="">Toutes les actions</option>${[...new Set(events.map(x=>x.action))].map(x=>option(x,x)).join('')}</select>`:
            '<select aria-label="Statut" name="status"><option value="">Tous les statuts</option><option value="on">Actifs</option><option value="off">Suspendus</option></select>'}
          ${action('refresh','Actualiser','history','adm-refresh')}
        </div>
        <div class="adm-body"></div>
      </div>
      <p class="adm-caption">${tab==='events'?'Activité récente de la plateforme, heure d’Abidjan.':tab==='agencies'?'Chaque agence possède son propre espace de gestion. La suspension bloque les accès sans supprimer les données.':tab==='posts'?'Chaque clé d’activation est liée à un poste (adresse MAC unique) et reste active à vie. La révocation est définitive.':'Un identifiant appartient à une seule agence. Les utilisateurs d’une agence suspendue ne peuvent pas se connecter.'}</p>`
      root.querySelector('.adm-filters').oninput=()=>{offset=0;display()}
      display()
    }

    function display(){
      const selected=k=>root.querySelector('[name="'+k+'"]')?.value||''
      const phrase=norm(root.querySelector('input').value.trim())
      const role=selected('role'),status=selected('status'),event=selected('event')
      scope=selected('agency')
      const isUser=tab==='users',isEvent=tab==='events',isPost=tab==='posts'
      const source=({users,agencies,events,posts:activations})[tab]
      const matches=source.filter(row=>{
        if(isPost)return (!status||status===(row.active?'on':'off'))&&norm([row.postName,row.macAddress,row.edition,row.agencyName||''].join(' ')).includes(phrase)
        if(isEvent)return (!event||event===row.action)&&norm([row.actor,row.action,row.target].join(' ')).includes(phrase)
        const a=isUser?byId.get(row.agencyId):row
        const active=row.active&&a.active
        return (!scope||a.id===Number(scope))&&(!role||row.role===role)&&
          (!status||status===(active?'on':'off'))&&norm([row.name,row.login,agencyLabel(a)].join(' ')).includes(phrase)
      })
      if(offset>=matches.length)offset=0
      const headings=isPost?['Poste','Adresse MAC','Édition','Agence','Statut','Créée le','']:
        isEvent?['Date et heure','Acteur','Action','Cible']:isUser?['Utilisateur','Agence','Rôle','Accès','']:['Agence','Utilisateurs','Accès','']
      const body=matches.slice(offset,offset+limit).map(row=>{
        const cells=[]
        if(isPost){
          cells.push(`<div class="adm-person"><div><strong>${esc(row.postName)}</strong><small>${esc(row.licenseId)}</small></div></div>`,
            `<code class="adm-mac">${esc(row.macAddress)}</code>`,
            esc(row.edition),
            esc(row.agencyName||'Poste indépendant'),
            `<span class="adm-badge ${row.active?'on':''}">${row.active?'Active':'Révoquée'}</span>`,
            esc(row.createdAt||'—'),
            row.active?action('revoke','Révoquer','shield','btn adm-red'):'<small>Révoquée le '+esc(row.revokedAt||'')+'</small>')
        }else if(isEvent){
          cells.push(esc(dateTime.format(new Date(row.date))),esc(row.actor),esc(row.action),esc(row.target||'—'))
        }else if(isUser){
          const agency=byId.get(row.agencyId)
          cells.push(`<div class="adm-person"><span class="avatar">${initial(row.name)}</span><div><strong>${esc(row.name)}</strong>${row.id===sessionUser.id?' (vous)':''}<small>${esc(row.login)}</small></div></div>`,
            esc(agency.name),esc(roles[row.role])+(row.restrictions?.length?`<small>${row.restrictions.length} restriction(s)</small>`:''),badge(row.active,!agency.active),action('manage','Gérer','edit'))
        }else{
          const n=users.filter(u=>u.agencyId===row.id).length
          cells.push(`<strong>${esc(row.name)}</strong><small>Agence n° ${row.id}</small>`,
            action('members',n+' compte'+(n===1?'':'s'),'users','adm-link'),
            badge(row.active),row.id===1?'<small>Agence principale</small>':action('toggle',row.active?'Suspendre':'Réactiver'))
        }
        return `<tr data-id="${row.id||''}">${cells.map((v,i)=>`<td data-label="${headings[i]}">${v}</td>`).join('')}</tr>`
      }).join('')
      const wsSection=isPost?`<div style="margin-bottom:20px;padding:14px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc">
        <h3 style="margin:0 0 10px;font-size:15px">Postes clients détectés automatiquement (${workstations.length})</h3>
        ${workstations.length?`<table><thead><tr><th>Agence / Utilisateur</th><th>Système détecté</th><th>ID Poste</th><th>Statut</th><th>Code unique</th><th>Actions</th></tr></thead><tbody>
        ${workstations.map(w=>`<tr data-ws-id="${w.id}">
          <td data-label="Agence"><strong>${esc(w.agencyName||'Agence #'+w.agencyId)}</strong><small style="display:block">${esc(w.userName)} (${esc(w.userLogin)})</small></td>
          <td data-label="Système"><strong>${esc(w.os)}</strong><small style="display:block">${esc(w.deviceLabel)}</small></td>
          <td data-label="ID Poste"><code>${esc(w.fingerprint)}</code></td>
          <td data-label="Statut"><span class="adm-badge ${w.status==='activated'?'on':''}">${w.status==='activated'?'Activé':w.status==='revoked'?'Révoqué':'En attente'}</span></td>
          <td data-label="Code unique">${w.activationCode?`<code style="font-weight:700">${esc(w.activationCode)}</code>`:'<small>Non généré</small>'}</td>
          <td data-label="Actions" style="white-space:nowrap">
            ${w.status!=='revoked'?`<button type="button" class="btn primary" data-adm="wsgen">${icon('key',14)} ${w.activationCode?'Régénérer':'Générer code'}</button>`:''}
            ${w.activationCode?`<button type="button" class="btn" data-adm="wscopy" data-code="${esc(w.activationCode)}">${icon('clipboard',14)} Copier</button>`:''}
            ${w.status!=='revoked'?`<button type="button" class="btn adm-red" data-adm="wsrevoke">Révoquer</button>`:''}
          </td>
        </tr>`).join('')}</tbody></table>`:'<p style="margin:0;color:#64748b">Aucun poste client encore connecté.</p>'}
      </div><h3 style="margin:0 0 8px;font-size:15px">Clés de licence hors-ligne (adresse MAC)</h3>`:''
      root.querySelector('.adm-body').innerHTML=wsSection+(body?`<table><thead><tr>${headings.map(t=>'<th>'+t+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table>`:'<div class="adm-empty">Aucun résultat.</div>')+
        `<div class="adm-page"><small aria-live="polite">${counter(matches.length?offset+1+' – '+Math.min(matches.length,offset+limit):0,matches.length)}</small>
          ${matches.length>limit?action('prev','Précédent')+action('next','Suivant'):''}</div>`
      if(matches.length>limit){
        root.querySelector('[data-adm=prev]').disabled=!offset
        root.querySelector('[data-adm=next]').disabled=offset+limit>=matches.length
      }
    }
    async function reload(next=tab,agency=scope){
      if(!root.isConnected||loading)return
      loading=true
      try{
        const [result,actData,wsData]=await Promise.all([api('admin/overview'),api('admin/activations'),api('admin/workstations')])
        if(!root.isConnected)return
        ;({users,agencies,events,restrictionLabels={}}=result)
        activations=actData.activations||[]
        workstations=wsData.workstations||[]
        byId=new Map(agencies.map(a=>[a.id,a]))
        tab=next;scope=agency;offset=0
        draw()
      }catch(err){
        if(!root.isConnected)return
        root.innerHTML=`<div class="panel adm-empty">${esc(err.message)} ${action('refresh','Réessayer')}</div>`
      }finally{loading=false}
    }
    root.onclick=e=>{
      const b=e.target.closest('button')
      if(!b||loading)return
      const id=Number(b.closest('tr')?.dataset.id)
      if(b.dataset.tab)return go(({users:'admin',agencies:'agencies',events:'security',posts:'posts'})[b.dataset.tab])
      switch(b.dataset.adm){
        case 'refresh':return reload()
        case 'prev':offset-=limit;return display()
        case 'next':offset+=limit;return display()
        case 'members':return saUsers(id)
        case 'toggle':return toggleAgency(byId.get(id))
        case 'pilot':return pilot()
        case 'agency':return newAgency()
        case 'new':return userForm()
        case 'manage':return userForm(users.find(u=>u.id===id))
        case 'newkey':return postForm()
        case 'revoke':return revokePost(activations.find(x=>x.id===id))
        case 'wsgen':{
          const wsId=Number(b.closest('tr')?.dataset.wsId)
          if(!wsId)return
          b.disabled=true
          return api('admin/workstations/'+wsId+'/generate-code',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
            .then(r=>{toast('Code unique généré : '+r.activationCode);return reload('posts')})
            .catch(err=>{toast(err.message,'error');b.disabled=false})
        }
        case 'wscopy':{
          const code=b.dataset.code||''
          return navigator.clipboard?.writeText(code).then(()=>toast('Code copié : '+code)).catch(()=>toast('Code : '+code))
        }
        case 'wsrevoke':{
          const wsId=Number(b.closest('tr')?.dataset.wsId)
          if(!wsId||!confirm('Révoquer définitivement ce poste client ?'))return
          b.disabled=true
          return api('admin/workstations/'+wsId+'/revoke',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
            .then(()=>{toast('Poste révoqué.');return reload('posts')})
            .catch(err=>{toast(err.message,'error');b.disabled=false})
        }
      }
    }

    function formBox(title,fields,submit,fn,cls='primary'){
      const box=modal(title,`<form class="adm-form" autocomplete="off">
        ${fields}<p role="alert" class="adm-error"></p>
        <div class="adm-actions">${action('cancel','Annuler')}<button type="submit" class="btn ${cls}">${submit}</button></div>
      </form>`,550)
      const form=box.querySelector('form')
      form.querySelector('[data-adm=cancel]').onclick=()=>closeModal()
      const dialog=form.closest('dialog')
      const dismiss=dialog.querySelector('#dismiss')
      const block=e=>e.preventDefault()
      dialog.addEventListener('close',()=>{if(!dialog.open)form.remove()},{once:true})
      form.onsubmit=async e=>{
        e.preventDefault()
        if(form.inert)return
        const error=form.querySelector('.adm-error')
        error.textContent=''
        const data=Object.fromEntries(new FormData(form))
        form.inert=true;dismiss.disabled=true
        dialog.addEventListener('cancel',block)
        try{
          await fn(data,form)
        }catch(err){
          error.textContent=err.message
        }finally{
          dialog.removeEventListener('cancel',block)
          form.inert=false;dismiss.disabled=false
        }
      }
      return form
    }

    function pilot(){
      const agencyName='PILOTE 312 · ESSAI FICTIF'
      const limited=['delete','backup','exports']
      const team=[
        ['pilote312','Responsable essai','manager',[]],
        ['pilote312.agent','Agent essai','agent',[...limited,'payments','cashboxes','deposits','expenses','lots']],
        ['pilote312.caisse','Caisse essai','caisse',[...limited,'scanner','expenses']],
        ['pilote312.foncier','Foncier essai','foncier',[...limited,'scanner']],
        ['pilote312.lecture','Lecture essai','viewer',[...limited,'scanner','readOnly']]
      ].map(([login,name,role,restrictions])=>({login,name,role,restrictions}))
      const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort())
      const matches=(u,spec,id)=>u?.active&&u.agencyId===id&&u.login===spec.login&&u.role===spec.role&&
        u.name===spec.name&&Array.isArray(u.restrictions)&&same(u.restrictions,spec.restrictions)
      function inspect(data){
        const found=data.agencies.filter(a=>norm(a.name.trim().replace(/\s+/g,' '))===norm(agencyName))
        const a=found[0]
        if(found.length>1||a&&(!a.active||a.name!==agencyName||!Number.isSafeInteger(a.id)||a.id<=1))
          throw Error('Agence ambiguë, principale ou suspendue. Vérifiez les agences avant de reprendre.')
        const present=[]
        for(const spec of team){
          const rows=data.users.filter(u=>u.login.toLowerCase()===spec.login)
          if(!rows.length)continue
          if(!a||rows.length!==1||!matches(rows[0],spec,a.id))
            throw Error('Conflit pour '+spec.login+'. Compte préservé. Vérifiez son agence, son statut et ses droits.')
          present.push(spec.login)
        }
        if(a&&data.users.filter(u=>u.agencyId===a.id).length!==present.length)
          throw Error('Cette agence contient d’autres utilisateurs. Aucune création supplémentaire.')
        return {id:a?.id,present}
      }
      let expected
      try{expected=inspect({agencies,users})}catch(error){toast(error.message,'error');return}
      const count=team.length-expected.present.length
      const form=formBox('Ouvrir le pilote',`
        <strong>${agencyName}</strong>
        <section data-pilot-stage>
          <p>${expected.id?'Agence existante n° '+expected.id+'. Vérifiez qu’elle est réservée aux essais.':'Nouvelle agence isolée.'} Données fictives uniquement. Aucun paiement, abonnement ou poste activé.</p>
          <ul>${team.map(s=>`<li><b>${s.login}</b> · ${roles[s.role]} · ${expected.present.includes(s.login)?'conservé':'à créer'}</li>`).join('')}</ul>
          ${count?`<p class="adm-help">Travaillez seul, sans partage d’écran. Préparez votre coffre privé. Chaque accès sera affiché une seule fois. En cas d’arrêt, rouvrez cet assistant pour créer les comptes manquants.</p>
          <label>Saisissez PILOTE pour confirmer<input name="confirmPilot" required pattern="PILOTE" autocomplete="off"></label>`:
          '<p>Les comptes existants restent inchangés. Aucun secret ne sera réaffiché.</p>'}
        </section>`,count?'Créer les comptes manquants':'Vérifier les comptes',advance)
      const stage=form.querySelector('[data-pilot-stage]')
      const next=form.querySelector('[type=submit]')
      const cancel=form.querySelector('[data-adm=cancel]')
      const dialog=form.closest('dialog')
      const active=()=>root.isConnected&&form.isConnected&&dialog.open&&sessionUser?.role==='superadmin'
      dialog.addEventListener('close',()=>{stage.replaceChildren();reload()},{once:true})
      async function advance(){
        if(!active())return
        stage.textContent='Vérification des comptes en cours…'
        dialog.scrollTop=0
        next.disabled=true
        cancel.textContent='Fermer'
        try{
          let current=inspect(await api('admin/overview'))
          if(!active())return
          if(current.id!==expected.id||!same(current.present,expected.present))
            throw Error('La liste a changé. Fermez et rouvrez le pilote pour contrôler les comptes.')
          if(!current.id){
            const created=await send('agencies',{name:agencyName})
            if(!active())return
            if(created.name!==agencyName||!created.active||!Number.isSafeInteger(created.id)||created.id<=1)
              throw Error('Création de l’agence non confirmée.')
            current=inspect(await api('admin/overview'))
            if(!active())return
            if(current.id!==created.id||current.present.length)throw Error('Agence modifiée pendant la création.')
          }
          const spec=team.find(s=>!current.present.includes(s.login))
          if(!spec){
            stage.textContent='5 comptes actifs vérifiés dans l’agence n° '+current.id+'. Les droits correspondent aux profils du pilote.'
            next.hidden=true
            return
          }
          const password='Lp!7'+generate()
          const {user,code}=await send('users',{...spec,agencyId:current.id,password})
          if(!active())return
          if(!matches(user,spec,current.id)||!user.mustChangePassword||!code)
            throw Error('Création du compte non confirmée.')
          current.present.push(spec.login)
          expected=current
          stage.innerHTML=`<div class="adm-form">
            <strong>${current.present.length} / 5 · ${spec.login} · ${roles[spec.role]}</strong>
            <p class="adm-help">Conservez ces accès dans votre coffre. Ils disparaîtront à la prochaine étape. Transmettez-les séparément.</p>
            <label>Code personnel<input readonly autocomplete="off" data-pilot-code></label>
            <label>Mot de passe initial<input readonly autocomplete="off" data-pilot-password></label>
            <label class="adm-check"><input type="checkbox" required data-pilot-saved> J’ai conservé ces accès.</label>
          </div>`
          stage.querySelector('[data-pilot-code]').value=code
          stage.querySelector('[data-pilot-password]').value=password
          next.textContent=current.present.length===5?'Vérifier les comptes':'Créer le compte suivant'
          next.disabled=false
          cancel.textContent='Arrêter ici'
        }catch(error){
          stage.textContent='Création interrompue. Rouvrez le pilote pour vérifier les comptes. Si un accès a été perdu, renouvelez le mot de passe et le code dans Utilisateurs → Gérer.'
          throw error
        }
      }
    }

    function newAgency(){
      formBox('Nouvelle agence',`<label>Nom de l’agence<input name="name" maxlength="150" required></label>
        <p class="adm-help">Un espace indépendant sera créé. Ajoutez ensuite un responsable pour permettre à l’agence de démarrer.</p>`,
        'Créer l’agence',async({name})=>{
          const agency=await send('agencies',{name:name.trim()})
          closeModal();toast('Agence créée. Ajoutez son premier utilisateur.')
          saUsers(agency.id)
        })
    }
    function toggleAgency(a){
      formBox(a.active?'Suspendre l’agence':'Réactiver l’agence',`
        <p><strong>${esc(agencyLabel(a))}</strong></p>
        <p>${a.active?'Tous ses utilisateurs seront déconnectés. Les dossiers resteront conservés.':'Seuls les utilisateurs actifs retrouveront leur accès.'}</p>`,
        a.active?'Suspendre':'Réactiver',async()=>{
          await send('agencies',{active:!a.active},a.id)
          closeModal();toast(a.active?'Agence suspendue':'Agence réactivée')
          await reload()
        },a.active?'danger':'primary')
    }
    function postForm(){
      formBox('Nouvelle clé d’activation',`
        <p class="adm-help">${icon('key')} La clé est liée à une adresse MAC unique et reste active à vie. Elle ne peut être générée qu’une seule fois par poste.</p>
        <label>Nom du poste<input name="postName" required minlength="2" maxlength="120" placeholder="Ex. : Terminal comptoir agence X"></label>
        <label>Adresse MAC<input name="macAddress" required pattern="([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}" placeholder="AA:BB:CC:DD:EE:FF" style="font-family:monospace">
          <small>Format : 6 octets hexadécimaux séparés par deux-points.</small></label>
        <label>Édition<select name="edition" required>${editions.map(e=>option(e,e)).join('')}</select></label>
        <label>Agence (facultatif)<select name="agencyId"><option value="">Poste indépendant</option>${agencies.map(a=>option(a.id,agencyLabel(a))).join('')}</select></label>`,
        'Générer la clé',async values=>{
          const data={
            postName:values.postName.trim(),
            macAddress:values.macAddress.trim().toUpperCase(),
            edition:values.edition,
            agencyId:values.agencyId?Number(values.agencyId):null
          }
          const result=await api('admin/activations',{
            method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
          })
          closeModal()
          licenseReceipt(data,result.license)
          await reload('posts')
        })
    }

    function licenseReceipt(data,license){
      const json=JSON.stringify(license,null,2)
      const box=modal('Clé d’activation générée',`
        <section id="adm-key-receipt" class="adm-form">
          <p class="adm-help">${icon('shield')} Cette clé n’est plus affichée après fermeture. Transmettez-la au poste concerné de façon sécurisée.</p>
          <div class="adm-summary">
            <div><strong>${esc(data.postName)}</strong><small>MAC ${esc(data.macAddress)} · ${esc(data.edition)}</small></div>
            ${badge(true)}
          </div>
          <label>Clé d’activation (JSON signé)
            <span class="adm-key"><input readonly value="${esc(json)}" autocomplete="off" style="min-height:120px;font-family:monospace;font-size:12px">
            ${action('copy','Copier','clipboard')}</span>
          </label>
          <p role="status" class="adm-status"></p>
          ${action('ok','Terminer','check','btn primary')}
        </section>`,550)
      const node=box.querySelector('#adm-key-receipt')
      node.querySelector('[data-adm=copy]').onclick=async()=>{
        const input=node.querySelector('input')
        const feedback=node.querySelector('.adm-status')
        try{
          await navigator.clipboard.writeText(input.value)
          feedback.textContent='Clé copiée dans le presse-papiers.'
        }catch{
          input.focus();input.select()
          feedback.textContent='Copiez la valeur sélectionnée avec le menu de votre appareil.'
        }
      }
      node.querySelector('[data-adm=ok]').onclick=()=>closeModal()
    }

    function revokePost(a){
      if(!a)return
      formBox('Révoquer la clé',`
        <p><strong>${esc(a.postName)}</strong> · MAC ${esc(a.macAddress)}</p>
        <p>Cette clé d’activation sera définitivement révoquée. Le poste concerné perdra son accès à vie.</p>`,
        'Révoquer',async()=>{
          await api('admin/activations/'+a.id+'/revoke',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
          closeModal();toast('Clé révoquée')
          await reload('posts')
        },'danger')
    }

    function receipt(user,code,password,self){
      const line=(label,value)=>`<label>${label}<span class="adm-key"><input readonly value="${esc(value)}" autocomplete="off">${action('copy','Copier','clipboard')}</span></label>`
      const secrets=code||password
      const box=modal(secrets?'Accès de '+user.name:'Modification enregistrée',`
        <section id="adm-secrets" class="adm-form">
          ${secrets?`<p class="adm-help">${icon('shield')} Ces informations ne seront plus affichées après fermeture. Conservez-les dans un gestionnaire de mots de passe et transmettez le code et le mot de passe séparément.</p>
            ${line('Identifiant',user.login)}
            ${code?line('Code d’accès personnel',code):''}
            ${password?line('Mot de passe',password):''}
            ${!password?'<p>Le mot de passe reste inchangé.</p>':''}
            ${!code?'<p>Le code d’accès reste inchangé.</p>':''}`:''}
          ${self?'<p>Votre session a été révoquée. Reconnectez-vous avec vos identifiants à jour.</p>':''}
          <p role="status" class="adm-status"></p>
          ${action('ok',self?'Retour à la connexion':'Terminer','check','btn primary')}
        </section>`)
      const node=box.querySelector('#adm-secrets')
      if(self)node.dataset.self='true'
      node.querySelectorAll('[data-adm=copy]').forEach(b=>b.onclick=async()=>{
        const input=b.previousElementSibling
        const feedback=node.querySelector('.adm-status')
        try{
          await navigator.clipboard.writeText(input.value)
          feedback.textContent='Copié dans le presse-papiers.'
        }catch{
          input.focus();input.select()
          feedback.textContent='Copiez la valeur sélectionnée avec le menu de votre appareil.'
        }
      })
      node.querySelector('[data-adm=ok]').onclick=()=>closeModal()
      node.closest('dialog').addEventListener('close',()=>{
        node.remove()
        if(self)location.reload()
      },{once:true})
    }

    function userForm(u){
      const self=u?.id===sessionUser.id
      const assigned=byId.get(u?.agencyId)
      const permissions=u?.role==='superadmin'?'superadmin':u?.role||'agent'
      const form=formBox(u?'Gérer le compte':'Nouvel utilisateur',`
        ${u?`<div class="adm-summary"><div><strong>${esc(u.login)}</strong><small>${esc(agencyLabel(assigned))}</small></div>${badge(u.active,!assigned.active)}</div>`:
          `<label>Agence<select name="agencyId" required>
            ${option('','Choisir une agence')}${agencies.filter(a=>a.active).map(a=>option(a.id,agencyLabel(a),scope)).join('')}
          </select></label>
          <label>Identifiant<input name="login" required minlength="3" maxlength="100" autocapitalize="none" autocomplete="off" spellcheck="false">
          <small>3 à 100 caractères. Lettres sans accent, chiffres et . _ @ + -</small></label>`}
        <label>Nom complet<input name="name" maxlength="150" value="${esc(u?.name)}" required></label>
        <label>Rôle<select name="role" ${self?'disabled':''}>
          ${Object.entries(roles).filter(([k])=>self?k==='superadmin':k!=='superadmin').map(([k,v])=>option(k,v,permissions)).join('')}
        </select></label>
        <small class="adm-permissions">${scopes[permissions]}</small>
        ${self?'':`<details class="adm-rights" ${u?.restrictions?.length?'open':''}>
          <summary style="cursor:pointer;font-weight:600">Restreindre les droits de ce compte</summary>
          <p>Cochez les actions à interdire. Une case vide conserve les droits du rôle.</p>
          ${Object.entries(restrictionLabels).map(([key,label])=>`<label class="adm-check" style="display:flex;align-items:center;gap:8px;margin:8px 0">
            <input type="checkbox" name="deny-${key}" style="width:auto" ${u?.restrictions?.includes(key)?'checked':''}> ${esc(label)}
          </label>`).join('')}
          <small>Toute restriction bloque le remplacement de la base. Interdire le scanner ou les exports bloque aussi les sauvegardes manuelles.</small>
        </details>`}
        <label>${u?'Nouveau mot de passe (facultatif)':'Mot de passe'}
          <span class="adm-key"><input name="password" type="password" ${u?'':'required'} minlength="12" maxlength="256" autocomplete="new-password" placeholder="12 caractères minimum">
          ${action('generate','Générer','key')}</span>
        </label>
        ${u?`<label class="adm-check"><input type="checkbox" name="rotate"> Générer un nouveau code et invalider l’ancien</label>
          <small>Toute modification ferme les sessions du compte. L’agence et l’identifiant sont définitifs.</small>
          <div class="adm-tools">
            ${action('revoke','Fermer les sessions','shield')}
            ${self?'':action('active',u.active?'Suspendre le compte':'Réactiver le compte','',u.active?'btn adm-red':'btn')}
          </div>`:
          '<small>Après création, le code d’accès personnel sera affiché une seule fois avec le mot de passe.</small>'}`,
        u?'Enregistrer':'Créer le compte',async values=>{
          const name=values.name.trim()
          if(!name)throw Error('Indiquez un nom complet.')
          const data={name}
          if(!self){
            data.role=values.role
            const denied=Object.keys(restrictionLabels).filter(k=>values['deny-'+k])
            if(JSON.stringify(denied)!==JSON.stringify(u?.restrictions||[]))data.restrictions=denied
          }
          if(!u){
            data.agencyId=Number(values.agencyId)
            data.login=values.login.trim()
            if(!/^[a-zA-Z0-9._@+-]{3,100}$/.test(data.login))throw Error('L’identifiant contient des caractères non autorisés.')
          }
          if(values.password)data.password=values.password
          if(values.rotate)data.rotateCode=true
          if(u&&!data.restrictions&&!data.password&&!data.rotateCode&&u.name===name&&(self||u.role===data.role))throw Error('Aucune modification à enregistrer.')
          if(u&&!confirm('Mettre à jour le compte '+u.login+' et fermer ses sessions ?'+(data.rotateCode?' Son ancien code sera invalidé.':'')))return
          const result=await send('users',data,u?.id)
          if(!form.isConnected)return
          if(result.code||data.password||self)receipt(result.user,result.code,data.password,self)
          else {closeModal();toast('Compte mis à jour')}
          if(!self)await reload(firstTab,firstTab==='users'?(u?scope:data.agencyId):'')
        })
      form.elements.role.onchange=e=>form.querySelector('.adm-permissions').textContent=scopes[e.target.value]
      form.querySelector('[data-adm=generate]').onclick=()=>{
        const password=form.elements.password
        password.value=generate()
        password.type='text'
        password.focus();password.select()
        password.oninput=()=>{password.type='password'}
      }
      if(!u)return
      form.querySelectorAll('.adm-tools button').forEach(b=>b.onclick=()=>{
        const revoke=b.dataset.adm==='revoke'
        formBox(b.textContent,`<p><strong>${esc(u.name)}</strong> · ${esc(u.login)}</p>
          <p>${revoke?'Toutes les sessions de ce compte seront fermées. Les identifiants resteront valides.':
            u.active?'La connexion sera bloquée et les sessions de cet utilisateur seront fermées.':
            assigned.active?'La connexion sera à nouveau autorisée.':'La connexion restera bloquée tant que l’agence est suspendue.'}</p>`,
          'Confirmer',async()=>{
            const result=await send('users',revoke?{revoke:true}:{active:!u.active},u.id)
            if(self)return receipt(result.user,null,null,true)
            closeModal();toast(revoke?'Sessions fermées':'Statut mis à jour')
            await reload()
          },revoke||u.active?'danger':'primary')
      })
    }
    await reload()
    if(intent.create&&root.isConnected&&agencies)newAgency()
  }
})()
