;(() => {
  const IN='Entrée', OUT='Sortie', READY='Validé', DRAFT='Brouillon', UNKNOWN='À vérifier'
  const choices=[UNKNOWN,'Bon','Usé','Dégradé','Manquant']
  const catalog={
    'Portes et accès':['Porte d’entrée','Serrure','Clé','Poignée','Fenêtre','Volet','Portail','Grille de sécurité'],
    'Revêtements':['Peinture','Mur','Plafond','Carrelage','Sol','Plinthe','Vitres'],
    'Électricité & Climatisation':['Ampoule','Interrupteur','Prise électrique','Climatiseur','Télécommande clim','Ventilateur','Tableau électrique','Disjoncteur'],
    'Douche et toilettes':['Pommeau de douche','Flexible de douche','Robinet','Lavabo','Miroir','WC','Abattant','Chasse d’eau','Siphon','Chauffe-eau'],
    'Cuisine':['Évier','Mitigeur','Plan de travail','Placard','Hotte','Plaque de cuisson','Four','Réfrigérateur'],
    'Terrasse & Extérieur':['Garde-corps','Carrelage terrasse','Éclairage extérieur','Robinet extérieur','Jardin / Cour'],
    'Mobilier & Sécurité':['Canapé','Table','Chaise','Lit','Armoire','Rideau','Détecteur fumée','Interphone / Visiophone']
  }
  const leaseTitle=id=>{
    const {property,tenant}=dossier(id)
    return property.name+' · '+tenant.name+' · Bail n° '+id
  }
  const options=arr=>arr.map(v=>`<option>${esc(v)}</option>`).join('')
  const btn=(cmd,name,symbol='',cls='btn')=>`<button type="button" class="${cls}" data-cmd="${cmd}">${symbol?icon(symbol,16):''}${name}</button>`
  const concerns=i=>['Dégradé','Manquant'].includes(i.condition)
  const names=items=>[...new Set(items.map(i=>i.room))]
  const image=(i,alt='Photographie de l’élément')=>i?.photo?.startsWith('data:image/jpeg;base64,')?`<img width="100" alt="${alt}" src="${esc(i.photo)}">`:''
  const previous=(entry,i)=>entry?.items.find(x=>x.label.toLowerCase()===i.label.toLowerCase()&&x.room.toLowerCase()===i.room.toLowerCase())
  const progress=items=>items.filter(i=>i.condition!==UNKNOWN).length+' / '+items.length+' vérifiés'
  const error=msg=>`<p class="ins-warn">${esc(msg)}</p>`

  window.renderInspections=()=>{
    const root=document.getElementById('content')
    root.innerHTML=`<section class="ins panel">
      <div class="ins-bar">
        <input type="search" aria-label="Rechercher" placeholder="Bien, locataire, agent…">
        <select aria-label="Type"><option value="">Tous les types</option>${options([IN,OUT])}</select>
        <select aria-label="Statut"><option value="">Tous les statuts</option>${options([DRAFT,READY])}</select>
      </div><div data-local-drafts></div><div class="ins-list"></div></section>`
    const drafts=root.querySelector('[data-local-drafts]')
    window.logisOffline?.showFieldQueue?.(drafts,'inspections').catch(()=>{})
    if(window.logisOffline?.listInspectionDrafts && canWrite('inspections')){
      window.logisOffline.listInspectionDrafts().then(rows=>{
        if(!drafts.isConnected)return
        for(const {leaseId,type} of rows){
          if(!state.leases.some(l=>l.id===leaseId))continue
          const button=document.createElement('button')
          button.className='btn'
          button.textContent='Reprendre le brouillon local · '+type+' · '+leaseTitle(leaseId)
          button.onclick=()=>editInspection(leaseId,type)
          drafts.append(button)
        }
      }).catch(()=>toast('Liste des brouillons locaux indisponible.','error'))
    }
    const [query,type,status]=root.querySelectorAll('input,select')
    const list=root.querySelector('.ins-list')
    function draw(){
      const rows=state.inspections.filter(x=>(!type.value||type.value===x.type)&&(!status.value||status.value===x.status)&&
        (leaseTitle(x.leaseId)+' '+x.agent).toLowerCase().includes(query.value.trim().toLowerCase()))
        .sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
      list.innerHTML=rows.map(x=>`<button class="ins-row" data-id="${x.id}">
        <span class="ins-symbol">${icon('clipboard',20)}</span>
        <span><strong>${esc(x.type)} · ${esc(dossier(x.leaseId).property.name)}</strong><small>${esc(dossier(x.leaseId).tenant.name)} · ${fmtDate(x.date)}</small></span>
        <span>${progress(x.items)}<small>${x.items.filter(concerns).length} dégradé(s) ou manquant(s)</small></span>
        <span class="ins-tag ${x.status===READY?'done':''}">${x.status}</span>${icon('chevron',16)}
      </button>`).join('')||`<div class="ins-empty">${state.inspections.length?'Aucun résultat.':'Aucun état des lieux enregistré.'}</div>`
    }
    for(const field of [query,type,status])field.oninput=draw
    list.onclick=e=>{
      const row=state.inspections.find(x=>x.id===Number(e.target.closest('button')?.dataset.id))
      if(row)editInspection(row.leaseId,row.type)
    }
    draw()
  }

  function choose(type){
    if(!state.leases.length){
      const box=modal('État des lieux','<p>Créez d’abord un bail pour identifier le logement et le locataire.</p><br>'+btn('new','Créer un bail','plus','btn primary'))
      box.querySelector('button').onclick=()=>editRecord('leases')
      return
    }
    const box=modal('État des lieux',`<form class="ins ins-fields">
      <label class="ins-full">Bail<select required name="leaseId">
      <option value="">Sélectionner un bail</option>
      ${state.leases.slice().reverse().map(x=>`<option value="${x.id}">${esc(leaseTitle(x.id))}</option>`).join('')}</select></label>
      <label class="ins-full">Type<select name="kind">${options([IN,OUT])}</select></label>
      <button class="btn primary ins-full">Ouvrir le dossier ${icon('arrow')}</button></form>`)
    const form=box.querySelector('form')
    form.elements.kind.value=type
    form.onsubmit=e=>{e.preventDefault();editInspection(+form.elements.leaseId.value,form.elements.kind.value)}
  }

  function report(x,entry){
    const {property,tenant,owner,agency}=x.snapshot||dossier(x.leaseId)
    const compare=x.type===OUT && entry
    const sign=['Agence ou bailleur','Locataire'].map(t=>`<td style="height:95px;vertical-align:top;width:50%">${t}<br>Nom, date et signature</td>`).join('')
    return `<article class="ins-report">
      <p>${esc(agency.name)} · ${esc(agency.phone)}</p>
      <h1>État des lieux · ${x.type} n° ${x.id}</h1>
      <p>${x.status} · ${fmtDate(x.date)} · Bail n° ${x.leaseId} · Agent ${esc(x.agent)}</p>
      <h2>${esc(property.name)}</h2>
      <p>${esc(property.address)}, ${esc(property.city)}<br>Propriétaire · ${esc(owner.name)}<br>Locataire · ${esc(tenant.name)}</p>
      <p>Clés · ${x.keys} &nbsp; Eau · ${esc(x.water||'—')} &nbsp; Électricité · ${esc(x.electricity||'—')}</p>
      ${compare?`<p>Entrée du ${fmtDate(entry.date)} · ${entry.keys} clé(s) · Eau ${esc(entry.water||'—')} · Électricité ${esc(entry.electricity||'—')}</p>`:x.type===OUT?'<p>Aucun état d’entrée validé.</p>':''}
      ${names(x.items).map(room=>`<h2>${esc(room)}</h2><table><thead><tr><th>Élément</th>${compare?'<th>Entrée</th>':''}<th>${x.type}</th></tr></thead>
      <tbody>${x.items.filter(i=>i.room===room).map(i=>{
        const old=previous(entry,i)
        const cell=item=>item?`<strong>${esc(item.condition)}</strong><div style="white-space:pre-wrap">${esc(item.notes||'')}</div>${image(item)}`:'—'
        return `<tr><td>${esc(i.label)}</td>${compare?`<td>${cell(old)}</td>`:''}<td>${cell(i)}</td></tr>`
      }).join('')}</tbody></table>`).join('')}
      <h2>Observations et réserves</h2><p style="white-space:pre-wrap">${esc(x.notes||'—')}</p>
      <p>Les écarts constatés ne déterminent pas à eux seuls les responsabilités ni les retenues éventuelles.</p>
      <table style="break-inside:avoid"><tbody><tr>${sign}</tr></tbody></table></article>`
  }

  function review(x,entry){
    const html=report(x,entry)
    const next=dossier(x.leaseId)[x.type===OUT?'quote':'exit']
    const box=modal(x.status===READY?'Constat validé':'Brouillon du constat',`<section class="ins">
      <div class="ins-bar">${btn('print','Imprimer / PDF','print')}
      ${!canWrite('inspections')&&!next?'':x.type===OUT?btn('quote','Devis de réparation','tools','btn primary'):btn('exit','État de sortie','arrow','btn primary')}</div>${html}</section>`,840)
    box.querySelector('[data-cmd=print]').onclick=()=>printSheet('État des lieux '+x.id,html)
    if(!canWrite('inspections')&&!next)return
    if(x.type===OUT)box.querySelector('[data-cmd=quote]').onclick=()=>editQuote(x.leaseId)
    else box.querySelector('[data-cmd=exit]').onclick=()=>editInspection(x.leaseId,OUT)
  }

  async function reduce(file){
    if(!file.type.startsWith('image/')||file.size>20000000)throw Error('Sélectionnez une image de moins de 20 Mo.')
    if(typeof window.compressPhoto80==='function'){
      const comp=await window.compressPhoto80(file,960)
      if(comp?.dataUrl && comp.dataUrl.length<=119000)return comp.dataUrl
    }
    const bitmap=await createImageBitmap(file)
    try {
      const canvas=document.createElement('canvas')
      const ctx=canvas.getContext('2d')
      for(const max of [960,740,520,340]){
        const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height))
        canvas.width=Math.max(1,Math.round(bitmap.width*scale))
        canvas.height=Math.max(1,Math.round(bitmap.height*scale))
        ctx.fillStyle='#fff'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
        const data=canvas.toDataURL('image/jpeg',.76)
        if(data.startsWith('data:image/jpeg;')&&data.length<=119000)return data
      }
      throw Error('Photo trop volumineuse après compression.')
    } finally {bitmap.close()}
  }

  window.editInspection=async(leaseId=null,type=IN)=>{
    if(!leaseId)return canWrite('inspections')?choose(type):go('inspections')
    const user=sessionUser
    const d=dossier(leaseId)
    const draft=window.logisOffline?.inspectionDraft(leaseId,type)
    let local=null
    if(draft && canWrite('inspections')){
      try{local=await draft.load()}catch{toast('Lecture du brouillon local impossible.','error')}
      if(user!==sessionUser)return
    }
    const exiting=type===OUT
    const remote=[d.entry,exiting?d.exit:null].filter(r=>r?.items.some(i=>i.hasPhoto)
      && !(local && r.type===type && local.revision===r.revision && r.status===DRAFT)
      && !(r.type===IN && exiting && navigator.onLine===false))
    if(remote.length){
      const loading=modal('État des lieux','<p>Chargement des photos…</p>').firstChild
      try{
        const full=await Promise.all(remote.map(r=>api('inspections/'+r.id)))
        if(user!==sessionUser||!loading.isConnected||!el('dialog').open)return
        for(const r of full)d[r.type===IN?'entry':'exit']=r
      }catch(err){loading.textContent=err.message;return}
    }
    const saved=exiting?d.exit:d.entry
    const entry=exiting&&d.entry?.status===READY?d.entry:null
    if(!canWrite('inspections')&&!saved)return toast('Aucun constat enregistré.','error')
    if(!canWrite('inspections')||saved?.status===READY)return review(saved,entry)
    if(!exiting&&d.exit?.status===READY){
      const box=modal('Dossier clôturé',error('La sortie est déjà validée. L’entrée ne peut plus être modifiée.')+btn('exit','Consulter la sortie'))
      box.querySelector('button').onclick=()=>editInspection(leaseId,OUT)
      return
    }
    // Ne jamais appliquer silencieusement le brouillon à une révision plus récente.
    if(local && local.revision!==saved?.revision){
      const compare=modal('Le constat a changé',`<div class="stack">
        <label>Brouillon local<textarea rows="8" readonly>${esc(JSON.stringify(local,null,2))}</textarea></label>
        <label>Version du dossier<textarea rows="8" readonly>${esc(JSON.stringify(saved||null,null,2))}</textarea></label>
        ${btn('discard','Écarter le brouillon local et ouvrir la fiche')}
      </div>`)
      compare.querySelector('[data-cmd=discard]').onclick=async()=>{
        if(!confirm('Retirer le brouillon local ?'))return
        try{await draft.store(null);editInspection(leaseId,type)}catch(err){toast(err.message,'error')}
      }
      return
    }
    let items=structuredClone(local?.items||saved?.items||[])
    if(exiting && entry){
      // À la sortie : uniquement les éléments qui ont été cochés à l'entrée
      const allowed=new Set(entry.items.map(x=>x.room.toLowerCase()+'::'+x.label.toLowerCase()))
      items=items.filter(i=>allowed.has(i.room.toLowerCase()+'::'+i.label.toLowerCase()))
      for(const {room,label} of entry.items){
        if(!items.some(i=>i.room.toLowerCase()===room.toLowerCase()&&i.label.toLowerCase()===label.toLowerCase())){
          items.push({room,label,condition:UNKNOWN})
        }
      }
    }
    const nbSalons=Math.max(1,Number(d.property.salons||1))
    const nbBeds=Math.min(50,Math.max(0,Number(d.property.bedrooms??Math.max(0,(d.property.rooms||1)-1))))
    const nbKitchens=Math.max(1,Number(d.property.kitchens||1))
    const nbBaths=Math.max(1,Number(d.property.bathrooms||1))
    const nbTerraces=Math.max(0,Number(d.property.terraces||0))
    const salonsList=Array.from({length:nbSalons},(_,n)=>nbSalons>1?'Salon '+(n+1):'Salon')
    const bedrooms=Array.from({length:nbBeds},(_,n)=>'Chambre '+(n+1))
    const kitchensList=Array.from({length:nbKitchens},(_,n)=>nbKitchens>1?'Cuisine '+(n+1):'Cuisine')
    const bathsList=Array.from({length:nbBaths},(_,n)=>nbBaths>1?'Douche / WC '+(n+1):'Douche / WC')
    const terracesList=Array.from({length:nbTerraces},(_,n)=>nbTerraces>1?'Terrasse '+(n+1):'Terrasse')
    const rooms=[...new Set([...names(items),...salonsList,...bedrooms,...kitchensList,...bathsList,...terracesList,'Entrée','Extérieur'])]
    const defaults=local||saved||{date:today(),agent:sessionUser.name,keys:exiting?'':0}
    const field=(k,title,t='text',attrs='')=>`<label>${title}<input name="${k}" type="${t}" value="${esc(defaults[k]??'')}" ${attrs}></label>`
    const lockExitToEntry=Boolean(exiting && entry)
    const box=modal('État des lieux · '+type,`<section class="ins">
      <p><strong>${esc(leaseTitle(leaseId))}</strong></p>
      <small>${d.property.rooms} pièce(s) · ${esc(d.property.address)}, ${esc(d.property.city)}</small>
      ${entry?`<p class="ins-info">Entrée du ${fmtDate(entry.date)} · ${entry.keys} clé(s) · Eau ${esc(entry.water||'—')} · Électricité ${esc(entry.electricity||'—')}<br><strong>Sortie synchronisée :</strong> seuls les ${entry.items.length} élément(s) cochés à l’entrée sont affichés pour comparaison.</p>`:exiting?error('Aucune entrée validée. Justifiez son absence dans les observations avant validation. La validation de la sortie bloquera toute modification de l’entrée.'):''}
      <form class="ins-fields">
        ${field('date','Date','date',`max="${today()}" required`)}${field('agent','Agent','text','required')}
        ${field('water','Index eau (m³)')}${field('electricity','Index électricité (kWh)')}
        ${field('keys',exiting?'Clés rendues':'Clés remises','number','min="0" required')}
        <label class="ins-full">Observations et réserves<textarea name="notes" rows="2" maxlength="8000">${esc(defaults.notes||'')}</textarea></label>
      </form>
      <div class="ins-title"><h2>Inventaire${lockExitToEntry?' (éléments cochés à l’entrée)':''}</h2><span class="ins-tag"></span></div>
      ${lockExitToEntry?'':`<div class="ins-chooser">
        <div class="ins-bar">
          <label style="flex:1">Pièce à équiper
            <select id="insRoomSelect">${rooms.map(r=>`<option value="${esc(r)}">${esc(r)}</option>`).join('')}</select>
          </label>
          ${btn('checkAllRoom','Tout cocher cette pièce','check','btn')}
        </div>
        <div id="insCheckCatalog" style="display:grid;gap:10px;margin-top:10px"></div>
      </div>`}
      <div class="ins-items"></div>
      <div class="ins-save">
        <small role="status" data-draft>${local?'Brouillon local restauré.':'La saisie est conservée sur cet appareil.'}</small>
        <div class="ins-error" role="alert"></div>
        <div class="ins-bar">${btn('draft','Enregistrer le brouillon')}${btn('validate','Valider','check','btn primary')}</div>
      </div>
    </section>`,860)
    const root=box.querySelector('.ins')
    const list=root.querySelector('.ins-items')
    const form=root.querySelector('form')
    form.onsubmit=e=>e.preventDefault()
    const roomSelect=root.querySelector('#insRoomSelect')
    const checkCatalog=root.querySelector('#insCheckCatalog')
    const issue=root.querySelector('.ins-error')
    let pending=0
    let tracking=false
    function remember(){
      if(!tracking || !draft || !root.isConnected || root.inert)return
      const hint=root.querySelector('[data-draft]')
      hint.textContent='Sauvegarde locale…'
      draft.store({...Object.fromEntries(new FormData(form)),items,revision:saved?.revision}).then(()=>{
        hint.textContent='Brouillon local conservé. Enregistrez pour synchroniser.'
      }).catch(()=>{hint.textContent='Sauvegarde locale impossible. Vérifiez le stockage avant de quitter.'})
    }
    function count(){
      root.querySelector('.ins-title span').textContent=progress(items)
    }
    function drawChecklist(){
      if(!checkCatalog||!roomSelect)return
      const currentRoom=roomSelect.value
      const has=(lbl)=>items.some(i=>i.room.toLowerCase()===currentRoom.toLowerCase()&&i.label.toLowerCase()===lbl.toLowerCase())
      checkCatalog.innerHTML=Object.entries(catalog).map(([category,labels])=>`
        <details open style="border:1px solid #e2e8f0;border-radius:10px;padding:8px 12px;background:#f8fafc">
          <summary style="cursor:pointer;font-weight:700;font-size:13px;color:#064E3B">${esc(category)}</summary>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:6px;margin-top:8px">
            ${labels.map(lbl=>`<label style="display:flex;align-items:center;gap:7px;font-size:13px;font-weight:500;cursor:pointer;padding:4px 6px;border-radius:6px;background:#fff;border:1px solid #e2e8f0">
              <input type="checkbox" data-ins-chk="${esc(lbl)}" ${has(lbl)?'checked':''} style="width:16px;height:16px;margin:0;accent-color:#064E3B">
              <span>${esc(lbl)}</span>
            </label>`).join('')}
          </div>
        </details>
      `).join('')
    }
    if(roomSelect) roomSelect.onchange=()=>drawChecklist()
    if(checkCatalog){
      checkCatalog.onchange=e=>{
        if(!e.target.matches('[data-ins-chk]'))return
        const currentRoom=roomSelect.value
        const lbl=e.target.dataset.insChk
        const idx=items.findIndex(i=>i.room.toLowerCase()===currentRoom.toLowerCase()&&i.label.toLowerCase()===lbl.toLowerCase())
        if(e.target.checked && idx===-1){
          items.push({room:currentRoom,label:lbl,condition:'Bon'})
        }else if(!e.target.checked && idx!==-1){
          items.splice(idx,1)
        }
        draw()
      }
    }
    function draw(){
      remember()
      count()
      list.innerHTML=names(items).map(name=>{
        const rows=items.map((i,n)=>{
          if(i.room!==name)return ''
          const old=previous(entry,i)
          return `<div class="ins-item" data-index="${n}">
            <div class="ins-bar">
              <strong>${esc(i.label)}</strong>
              <select aria-label="État de ${esc(i.label)}">${choices.map(c=>`<option ${c===i.condition?'selected':''}>${c}</option>`).join('')}</select>
              ${old?'':`<button class="icon-btn" data-cmd="remove" aria-label="Supprimer ${esc(i.label)}">${icon('trash',16)}</button>`}
            </div>
            ${old?`<div class="ins-old">${image(old,'Photo à l’entrée')} Entrée · ${esc(old.condition)} ${esc(old.notes||'')}</div>`:''}
            <div class="ins-bar">
              <input class="ins-note" aria-label="Observations sur ${esc(i.label)}" maxlength="8000" placeholder="Précisions, défauts constatés…" value="${esc(i.notes||'')}">
              <input type="file" accept="image/*" hidden>
              ${btn('camera',i.photo?'Remplacer':'Photo','camera')}
            </div>
            ${i.photo?`<div class="ins-bar">${image(i)}${btn('erase','Retirer la photo','trash','ins-clear')}</div>`:''}
          </div>`
        }).join('')
        return `<section><h3>${esc(name)}</h3>${rows}</section>`
      }).join('')||'<div class="ins-empty">Ajoutez vos premiers éléments depuis le catalogue ou saisissez un nom personnalisé.</div>'
    }
    drawChecklist()
    draw()
    tracking=true
    form.oninput=remember
    list.oninput=e=>{
      const i=items[e.target.closest('[data-index]').dataset.index]
      if(e.target.matches('select')){
        i.condition=e.target.value
        count()
      } else if(e.target.matches('.ins-note'))i.notes=e.target.value
      remember()
    }
    list.onchange=async e=>{
      if(!e.target.matches('input[type=file]')||!e.target.files.length)return
      const i=items[e.target.closest('[data-index]').dataset.index]
      pending++
      try{
        i.photo=await reduce(e.target.files[0])
        draw()
      }catch(err){
        issue.textContent=err?.message||'Photo non ajoutée. Utilisez une image JPEG ou PNG de moins de 20 Mo.'
      }finally{pending--}
    }
    root.onclick=e=>{
      const b=e.target.closest('[data-cmd]')
      if(!b)return
      const card=b.closest('[data-index]')
      const index=Number(card?.dataset.index)
      issue.textContent=''
      switch(b.dataset.cmd){
        case 'checkAllRoom':{
          if(!roomSelect)return
          const currentRoom=roomSelect.value
          const extra=/douche|wc|bain|eau/i.test(currentRoom)?['Pommeau de douche','Flexible de douche','Robinet','Lavabo','WC','Chasse d’eau']:
            /cuisine/i.test(currentRoom)?['Évier','Mitigeur','Plan de travail','Placard','Prise électrique']:
            /terrasse|extérieur/i.test(currentRoom)?['Garde-corps','Carrelage terrasse','Éclairage extérieur']:
            ['Porte d’entrée','Serrure','Peinture','Plafond','Carrelage','Ampoule','Interrupteur','Prise électrique','Fenêtre']
          for(const lbl of extra){
            if(!items.some(i=>i.room.toLowerCase()===currentRoom.toLowerCase()&&i.label.toLowerCase()===lbl.toLowerCase())){
              items.push({room:currentRoom,label:lbl,condition:'Bon'})
            }
          }
          drawChecklist()
          draw()
          return
        }
        case 'camera':return card.querySelector('[type=file]').click()
        case 'erase':delete items[index].photo;return draw()
        case 'remove':
          if((items[index].notes||items[index].photo||items[index].condition!==UNKNOWN)&&!confirm('Retirer cet élément et ses observations ?'))return
          items.splice(index,1)
          drawChecklist()
          return draw()
        case 'draft':return persist(DRAFT)
        case 'validate':return persist(READY)
      }
    }
    async function persist(status){
      if(pending){issue.textContent='Compression de la photo en cours. Réessayez dans un instant.';return}
      if(!form.reportValidity())return
      const data={...Object.fromEntries(new FormData(form)),type,leaseId,status,items,revision:saved?.revision}
      data.keys=Number(data.keys)
      if(status===READY&&entry&&entry.keys>data.keys&&!items.some(i=>i.label==='Clés non restituées')){
        if(confirm('Il manque '+(entry.keys-data.keys)+' clé(s). Ajouter cette différence à l’inventaire pour le devis ?')){
          items.push({room:'Entrée',label:'Clés non restituées',condition:'Manquant',notes:(entry.keys-data.keys)+' clé(s) à vérifier.'})
          draw()
        }
      }
      if(status===READY){
        if(!items.length){issue.textContent='Ajoutez au moins un élément à vérifier.';return}
        const n=items.findIndex(i=>i.condition===UNKNOWN)
        if(n!==-1){
          issue.textContent='Renseignez l’état de chaque élément avant de valider.'
          list.querySelector('[data-index="'+n+'"] select').focus()
          return
        }
        if(exiting&&!entry&&!data.notes.trim()){
          issue.textContent='Justifiez l’absence d’entrée validée dans les observations.'
          form.elements.notes.focus()
          return
        }
        if(!confirm('Valider définitivement cet état des lieux ? Aucune modification ne sera possible.'))return
      }
      root.inert=true
      try{
        if(user!==sessionUser)throw Error('Session modifiée.')
        const submit=window.logisOffline?.submitField || saveOrQueue
        const row=status===READY?await save('inspections',data,saved?.id):await submit('inspections',data,saved?.id,'Brouillon d’état des lieux')
        tracking=false
        try{await draft?.store(null)}catch{toast('Copie locale non effacée.','error')}
        if(user!==sessionUser || !root.isConnected)return
        if(!row)return closeModal()
        if(status===READY)review(row,entry)
        else closeModal()
        toast(status===READY?'État des lieux validé':'Brouillon enregistré')
      }catch(err){issue.textContent=err.message}
      finally{root.inert=false}
    }
  }
})()
