;(() => {
  const line=(key,value)=>`<div><small>${esc(key)}</small><strong>${esc(String(value))}</strong></div>`
  window.openStockHistory=(projectId)=>{
    const project=projectId&&state.developments.find(p=>p.id===projectId)
    const box=modal('Stock à la clôture de journée',`<div class="stack"><label>Date du stock · Abidjan${project?' · '+esc(project.name)+' · nº '+project.id:' · Tous les lotissements'}<input type="date" value="${today()}" max="${today()}"></label>
      <small>Statuts commerciaux enregistrés depuis la mise en service de l’historique. Les contrôles de disponibilité restent à vérifier au jour de vente.</small>
      <div data-result role="status"></div></div>`,710)
    const input=box.querySelector('input'),out=box.querySelector('[data-result]')
    input.onchange=async()=>{
      const date=input.value
      try{
        const result=await api('stock-at?date='+encodeURIComponent(date))
        if(input.value!==date)return
        const rows=project?result.rows.filter(r=>r.developmentId===project.id):result.rows
        const statuses=['Disponible','Réservé','Vendu']
        out.innerHTML='<div class="case-stats">'+statuses.map(status=>line(status,rows.filter(r=>r.status===status).length)).join('')+'</div>'+
          '<p>Historique depuis le '+fmtDate(result.since)+'</p>'+rows.map(r=>`<p>Programme #${Number(r.developmentId)} · Îlot ${esc(r.blockCode||'—')} · Lot ${esc(r.number)} · ${esc(r.status)}${r.freeze?' · Gel':''} · ${money(r.price)}</p>`).join('')
      }catch(e){out.textContent=e.message}
    }
    input.onchange()
  }
  window.openClientSharing=async contact=>{
    const items=new Map()
    for(const p of state.payments){
      if(p.rejectedAt)continue
      for(const [access,key] of [['Bailleur','owner'],['Locataire','tenant']]){
        if(p.snapshot?.[key]?.id===contact.id)items.set(access+':'+p.leaseId,access+' · reçus du bail #'+p.leaseId)
      }
    }
    for(const l of state.lots)if(l.clientId===contact.id)items.set('Acquéreur:'+l.id,'Acquéreur · lot '+l.number)
    const withdrawn=new Set(state.caseFiles.filter(c=>c.caseType==='tenantWithdrawal'&&c.stage==='approved').map(c=>c.details.file))
    for(const f of state.caseFiles)if(logisTenantSummary(f)&&!withdrawn.has(f.id)&&f.details.candidate===contact.id)
      items.set('Candidature:'+f.id,'Synthèse expurgée pour le bailleur · dossier #'+f.id)
    for(const f of state.caseFiles)if(f.stage==='approved'&&f.caseType==='salesSelection'&&f.linkedId===contact.id&&f.details.expires>=today())
      items.set('Sélection:'+f.id,'Sélection de lots · dossier #'+f.id)
    const box=modal('Partage privé · '+contact.name,`<form class="stack">
      <p>Le lien donne accès à une copie figée du relevé choisi. Vérifiez le destinataire. Transmettez le code par un autre canal. Aucun message ne part automatiquement.</p>
      <label>Relevé à communiquer<select name="source" required><option value="">Choisir…</option>
      ${[...items].map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('')}</select></label>
      <label>Durée<select name="hours"><option value="1">Une heure</option><option value="24">24 heures</option><option value="72">3 jours</option></select></label>
      <button class="btn primary" ${items.size?'':'disabled'}>Créer un lien privé</button>
      <div role="status">${items.size?'':'Aucun relevé admissible pour cette fiche.'}</div>
      <details><summary>Préparer un rappel WhatsApp</summary>
      <label>Langue du rappel<select name="locale"><option value="fr">Français</option><option value="en">Anglais</option><option value="dyu">Dioula</option></select></label>
      <label>Objet du rappel<select name="topic"><option value="file">Dossier client</option><option value="visit">Rendez-vous</option><option value="report">Relevé disponible</option></select></label>
      <small data-fallback></small><label>Aperçu à copier, sans identifiant ni code<textarea readonly rows="4"></textarea></label><button class="btn" type="button" data-copy>Copier le message</button><small data-copied></small></details>
      <h3>Liens actifs</h3><div data-links></div></form>`,650)
    const form=box.querySelector('form'),out=form.querySelector('[role=status]'),list=form.querySelector('[data-links]')
    const locale=form.elements.locale
    let base=window.LOGIS_API_BASE||''
    try{base ||= localStorage.getItem('logis_api_base')||''}catch{}
    const preference='logis-reminder:'+JSON.stringify([base.replace(/\/+$/,''),sessionUser.agencyId,sessionUser.id,contact.id])
    const messages={file:{fr:'Bonjour, nous vous invitons à contacter votre agence pour faire le point sur votre dossier. Merci.',en:'Hello, please contact your agency to review your file. Thank you.'},
      visit:{fr:'Bonjour, merci de contacter votre agence pour confirmer votre rendez-vous.',en:'Hello, please contact your agency to confirm your appointment.'},
      report:{fr:'Bonjour, votre relevé est disponible. Contactez votre agence pour le consulter en toute confidentialité.',en:'Hello, your statement is ready. Please contact your agency for secure access.'}}
    const topic=form.elements.topic
    form.querySelector('[data-copy]').onclick=async()=>{
      const area=form.querySelector('textarea')
      const status=form.querySelector('[data-copied]')
      try{await navigator.clipboard.writeText(area.value);status.textContent='Message copié.'}
      catch{area.select();status.textContent='Sélection prête à copier.'}
    }
    let stored=true
    try{
      const choice=localStorage.getItem(preference)
      locale.value=['fr','en','dyu'].includes(choice)?choice:'fr'
    }catch{locale.value='fr';stored=false}
    const preview=()=>{
      const current=messages[topic.value]
      form.querySelector('[data-copied]').textContent=''
      form.querySelector('textarea').value=current[locale.value]||current.fr
      form.querySelector('[data-fallback]').textContent=!current[locale.value]?'Modèle indisponible. Le texte français est utilisé.':
        stored?'Préférence enregistrée sur ce poste.':'Stockage local indisponible. Choix valable pour cet aperçu.'
    }
    topic.onchange=preview
    locale.onchange=()=>{
      try{localStorage.setItem(preference,locale.value);stored=true}catch{stored=false}
      preview()
    }
    preview()
    const refresh=async()=>{
      try{
        const rows=await api('client-links')
        list.innerHTML=rows.filter(r=>r.contact===contact.id).map(r=>`<p>${esc(r.label)} · ${esc(new Date(r.expires).toLocaleString('fr-FR'))} <button class="btn" type="button" data-revoke="${r.id}">Révoquer</button></p>`).join('')||'Aucun lien actif'
      }catch(e){list.textContent=e.message}
    }
    list.onclick=async e=>{
      const id=e.target.dataset.revoke
      if(!id)return
      try{await api('client-links/'+id,{method:'DELETE'});out.textContent='Accès révoqué.';await refresh()}
      catch(err){out.textContent=err.message}
    }
    form.onsubmit=async e=>{
      e.preventDefault()
      const submit=form.querySelector('button')
      submit.disabled=true
      try{
        const [access,id]=form.elements.source.value.split(':')
        const base=new URL(window.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||location.origin)
        if(base.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(base.hostname))throw Error('Utilisez une connexion HTTPS pour les partages.')
        const report=await api('client-links',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contact:contact.id,access,source:+id,hours:+form.elements.hours.value})})
        const url=base.origin+'/releve.html#'+report.token
        out.innerHTML=`<label>Lien ${['127.0.0.1','localhost'].includes(base.hostname)?'local, utilisable seulement sur ce poste':''}<input readonly value="${esc(url)}"></label>
          <p>Code à communiquer séparément · <strong>${esc(report.code)}</strong></p><p>Contenu transmis</p>`+
          report.lines.map(l=>'<p>'+esc(l.join(' · '))+'</p>').join('')
        await refresh()
      }catch(err){out.textContent=err.message}
      finally{submit.disabled=false}
    }
    await refresh()
  }
})()
