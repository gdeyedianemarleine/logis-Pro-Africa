;(()=>{
  // Suggested checkpoints only. No statutory deadline is inferred by the application.
  const examples=[
    ['Activité immobilière','Vérifier agrément, assurance et garantie','Code de la construction et de l’habitat · loi n° 2019-576 et textes professionnels'],
    ['Contrats','Contrôler les pouvoirs du mandataire','Mandat signé, durée et pouvoirs d’encaissement'],
    ['Contrats','Vérifier la signature et l’enregistrement du bail','Code de la construction et de l’habitat et formalités DGI'],
    ['Dépôts et restitutions','Contrôler la restitution du dépôt','Code de la construction et de l’habitat et procès-verbal de remise des clés'],
    ['Données personnelles','Vérifier les formalités et les transferts','Loi n° 2013-450 · formalités auprès de l’ARTCI'],
    ['Fiscalité','Vérifier la facturation normalisée','DGI · champ, calendrier et exceptions de la FNE'],
    ['Foncier','Vérifier les titres et l’approbation du lotissement','Code de l’urbanisme et du domaine foncier urbain · loi n° 2020-624'],
    ['Consommation','Vérifier les frais et le traitement des réclamations','Loi n° 2016-412 relative à la consommation'],
    ['Autre','Contrôle interne','Procédure interne']
  ]
  const categories=[...new Set(examples.map(x=>x[0]))]
  const statuses=['À traiter','En cours','Réalisée','Non applicable']
  const options=(items,value)=>items.map(s=>`<option ${value===s?'selected':''}>${esc(s)}</option>`).join('')
  const days=r=>(Date.parse(r.due)-Date.parse(today()))/86400000
  function group(r){
    if(statuses.indexOf(r.status)>=2)return 'closed'
    const left=days(r)
    return left<0?'late':left<=r.reminder?'soon':'later'
  }
  function tag(r){
    const key=group(r)
    const text=key==='late'?'En retard':key==='soon'?(days(r)?'J − '+days(r):'Aujourd’hui'):r.status
    return `<span class="cf-tag cf-${key}">${esc(text)}</span>`
  }
  const rows=()=>canDelete()?(state?.conformite||[]).slice().sort((a,b)=>a.due.localeCompare(b.due)||a.id-b.id):[]
  const alerts=()=>rows().filter(r=>['late','soon'].includes(group(r)))
  window.conformiteCount=()=>alerts().length
  window.conformiteAlerts=()=>{
    const list=alerts()
    return list.length?`<h3>Échéances de conformité · ${list.length}</h3>${list.slice(0,4).map(r=>`<button class="match" onclick="openConformite(${r.id})">${icon('shield')}${esc(r.title)}<small>${fmtDate(r.due)}</small></button>`).join('')}<button class="btn" onclick="go('conformite')">Voir le registre</button>`:''
  }
  // Ce diagnostic est dérivé uniquement des fiches visibles de l’agence.
  // Les références de pièces, noms et coordonnées ne passent pas dans le registre.
  window.agencyCheckpoints=(data,asOf)=>{
    const tasks=[],files=Array.isArray(data.caseFiles)?data.caseFiles:null
    const approvals=new Map(),opened=new Map()
    const key=(title,scope)=>JSON.stringify([title,scope])
    for(const task of data.conformite||[]){
      const id=key(task.title,task.scope),prior=opened.get(id)
      if(!prior||statuses.indexOf(prior.status)>=2&&statuses.indexOf(task.status)<2)opened.set(id,task)
    }
    for(const row of files||[])if(row.stage==='approved'){
      const k=row.caseType+'/'+row.linkedId
      if(!approvals.has(k))approvals.set(k,[])
      approvals.get(k).push(row.details||{})
    }
    const has=(type,id,test=()=>true)=>approvals.get(type+'/'+id)?.some(test)
    function add(domain,scope,title,notes,example=8){
      const [category,defaultTitle,source]=examples[example]
      title=title||defaultTitle
      const existing=opened.get(key(title,scope))
      tasks.push({domain,existingId:existing?.id,status:existing?.status,
        draft:{category,title,scope,source,notes,status:'À traiter',due:'',reminder:0}})
    }
    if(data.agency?.length&&!data.agency[0].license&&!has('branchLicense',data.agency[0].id,d=>d.license&&d.unit==='Siège'&&(!d.closed||d.closed>asOf)))
      add('Agence','Agence',null,'Référence d’agrément non renseignée sur la fiche agence. Vérifier le dossier professionnel.',0)
    const properties=new Map((data.properties||[]).map(p=>[p.id,p]))
    const active=(data.mandates||[]).filter(m=>m.start<=asOf&&asOf<=m.end)
    const owners=new Set(active.filter(m=>!m.propertyId||m.scope==='owner_all').map(m=>m.ownerId))
    const covered=new Set(active.filter(m=>m.propertyId&&(!m.ownerId||m.ownerId===properties.get(m.propertyId)?.ownerId)).map(m=>m.propertyId))
    const deposits=new Set((data.deposits||[]).map(d=>d.leaseId))
    const returns=new Set((data.returns||[]).map(d=>d.leaseId))
    if(!data.transactionOnly)for(const l of data.leases||[]){
      const scope='Bail nº '+l.id+' · Bien nº '+l.propertyId
      const property=properties.get(l.propertyId)
      if(l.end<asOf){
        if(l.deposit>0&&Array.isArray(data.returns)&&!returns.has(l.id))
          add('Baux',scope,null,'Bail terminé avec dépôt prévu. Vérifier le décompte et la référence de restitution.',3)
        continue
      }
      if(l.start>asOf)continue
      if(!property||Array.isArray(data.mandates)&&!owners.has(property.ownerId)&&!covered.has(l.propertyId))
        add('Baux',scope,null,property?'Aucun mandat actif retrouvé pour le bien et son propriétaire.':'Bien du bail non retrouvé dans les fiches visibles.',1)
      if(files&&!has('leaseRegistration',l.id,d=>d.signed&&d.registered&&d.receipt))
        add('Baux',scope,null,'Contrôler la signature, la date d’enregistrement et le reçu administratif. Dossier visé complet non retrouvé.',2)
      if(l.deposit>0&&Array.isArray(data.deposits)&&!deposits.has(l.id))
        add('Baux',scope,'Vérifier le justificatif du dépôt','Dépôt prévu par le bail, sans écriture de dépôt retrouvée.',3)
    }
    const projects=new Map((data.developments||[]).map(p=>[p.id,p]))
    for(const p of projects.values()){
      const scope='Lotissement nº '+p.id
      if(!['Urbain','Rural'].includes(p.regime))
        add('Lotissements',scope,'Préciser le régime du terrain','Régime non qualifié. Examiner l’identification et la provenance du terrain.')
      if(!p.planVersion||!p.visa||!p.reviewedBy)
        add('Lotissements',scope,'Contrôler la version et le visa du plan','Vérifier la référence du plan, le visa interne et le responsable du contrôle.',p.regime==='Urbain'?6:8)
      if(files&&!has('landSurvey',p.id,d=>d.visa&&d.crs&&d.points))
        add('Géomètre',scope,'Vérifier le bornage avec le géomètre','Rapprocher le contour, les bornes, le système de coordonnées et le visa professionnel du relevé.')
      if(files&&p.regime==='Rural'){
        if(!has('ruralPacket',p.id))
          add('Rural',scope,'Vérifier le bordereau des pièces rurales','Retrouver la demande et le procès-verbal signé de reconnaissance contradictoire.')
        if(!has('ruralRights',p.id,d=>d.certificate))
          add('Rural',scope,'Examiner le certificat rural et les oppositions','Vérifier la limite villageoise, les titulaires déclarés et les éventuelles oppositions.')
      }
    }
    for(const lot of data.lots||[]){
      const scope='Lot nº '+lot.id+' · Lotissement nº '+lot.developmentId
      if(lot.freeze)add('Oppositions',scope,'Examiner le gel du lot','Gel enregistré. Contrôler le périmètre, les oppositions et les justificatifs avant toute décision.')
      if(!files||projects.get(lot.developmentId)?.regime!=='Urbain'||lot.usageType!=='Commercialisable')continue
      if(!has('urbanCheck',lot.id,d=>d.result==='Correspondance'&&d.approval&&d.adu))
        add('Urbain',scope,'Examiner l’approbation, le SIGFU et l’ADU','Contrôler le périmètre et les références selon la situation du lot.',6)
      if(!has('urbanDeed',lot.id,d=>d.acd==='Acte présenté'&&d.reference&&['Aucune','Mainlevée vérifiée'].includes(d.charge)))
        add('Urbain',scope,'Vérifier l’ACD et les charges','Distinguer la demande, l’acte présenté et la preuve de mainlevée selon le dossier.',6)
    }
    for(const row of files||[]){
      const d=row.details||{},scope='Contrôle nº '+row.id
      if(row.stage==='archived')continue
      if(row.caseType==='branchLicense'&&d.expires&&d.expires<asOf&&(!d.closed||d.closed>asOf))
        add('Agence',scope,null,'La date de fin de validité saisie est dépassée. Examiner les justificatifs actualisés.',0)
      if(row.caseType==='documentPacket'&&['À contrôler','Rejeté'].includes(d.inspection))
        add('Pièces',scope,'Revoir les pièces du dossier','Vérifier les pages et la version signée du document. État du contrôle du fichier · '+d.inspection+'.')
      if(row.caseType==='ruralRights'&&['Ouverte','Accord partiel'].includes(d.objection))
        add('Oppositions',scope,'Examiner l’opposition rurale','Opposition signalée sur la fiche de certificat rural. Vérifier les accords et les points en litige.')
      if(row.caseType==='landDispute'&&d.occupation==='Non résolue')
        add('Oppositions',scope,'Préparer la visite contradictoire','Occupation signalée comme non résolue. Vérifier les limites contestées et la visite proposée.')
    }
    return tasks
  }

  function renderCheckpoints(){
    const tasks=window.agencyCheckpoints(state,today())
    const root=el('cfDiagnosis')
    const domains=[...new Set(tasks.map(t=>t.domain))].sort((a,b)=>a.localeCompare(b,'fr'))
    root.innerHTML=`<h2>Vérifications des dossiers · Côte d’Ivoire</h2>
      <p>Ces pistes proviennent des fiches visibles. Elles ne certifient aucun droit. Vérifiez les pièces et les textes applicables avant de définir une échéance.</p>
      ${Array.isArray(state.caseFiles)?'':'<p>Les dossiers de contrôle ne sont pas accessibles. Le diagnostic est partiel.</p>'}
      <label>Filtrer les vérifications<select data-domain><option value="">Tous les domaines</option>${options(domains,'')}</select></label>
      <p data-total aria-live="polite"></p><div data-suggestions></div>
      <button type="button" class="btn" data-next hidden>Afficher la suite</button>`
    const find=selector=>root.querySelector(selector)
    const selector=find('[data-domain]'),next=find('[data-next]'),list=find('[data-suggestions]')
    let limit=6
    function draw(){
      const filtered=tasks.filter(t=>!selector.value||selector.value===t.domain)
      find('[data-total]').textContent=filtered.length?filtered.length+' point(s) à examiner · '+filtered.filter(t=>t.existingId).length+' déjà au registre':'Aucune piste supplémentaire détectée sur les fiches visibles.'
      list.innerHTML=filtered.slice(0,limit).map(({domain,draft,existingId,status},index)=>
        `<button type="button" data-diagnosis="${index}"><span><small>${esc(domain)} · ${esc(draft.scope)}</small><strong>${esc(draft.title)}</strong>
        <p>${esc(draft.notes)}</p>${existingId?'Ouvrir la fiche · '+esc(status):'Préparer une tâche'}</span></button>`).join('')
      next.hidden=limit>=filtered.length
      list.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
        const task=filtered[i]
        if(task.existingId)openConformite(task.existingId)
        else edit(task.draft)
      })
    }
    selector.onchange=()=>{limit=6;draw()}
    next.onclick=()=>{limit+=6;draw()}
    draw()
  }

  const views=new WeakMap()
  window.renderConformite=()=>{
    if(!canDelete())return
    const view=views.get(sessionUser)||{group:'',q:'',category:''}
    views.set(sessionUser,view)
    const records=rows()
    const links=[['','Toutes'],['late','En retard'],['soon','À rappeler'],['later','À venir'],['closed','Clôturées']]
    el('content').innerHTML=`<section class="panel cf-panel">
      <div class="cf-head"><div><h2>Registre des obligations</h2><small>Rappels dans l’application, à l’heure d’Abidjan.</small></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="cfRgpd">${icon('shield')} Politique RGPD / ARTCI</button><button class="btn primary" id="cfAdd">${icon('plus')} Ajouter une obligation</button></div></div>
      <div class="cf-filter">${links.map(([key,label])=>`<button data-cf="${key}">${label} · ${records.filter(r=>!key||group(r)===key).length}</button>`).join('')}</div>
      <div class="cf-search"><input id="cfQuery" type="search" aria-label="Rechercher une obligation" placeholder="Dossier, obligation, responsable, justificatif…" value="${esc(view.q)}">
        <select id="cfDomain" aria-label="Domaine"><option value="">Tous les domaines</option>${options(categories,view.category)}</select></div>
      <div id="cfRows"></div></section>
      <section class="panel cf-models" id="cfDiagnosis"></section>
      <section class="panel cf-models"><h2>Points de contrôle en Côte d’Ivoire</h2>
      <p>Pistes à adapter à chaque dossier. Confirmez les textes en vigueur et les délais auprès de votre conseil avant de fixer une échéance. La clôture reste déclarative.</p>
      <div>${examples.slice(0,-1).map(([domain,title],i)=>`<button data-template="${i}"><span><small>${domain}</small>${title}</span>${icon('plus',16)}</button>`).join('')}</div></section>`
    renderCheckpoints()
    const filters=document.querySelectorAll('[data-cf]')
    function draw(){
      for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.cf===view.group))
      const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
      const q=normalize(view.q.trim())
      const filtered=records.filter(r=>(!view.group||view.group===group(r))&&(!view.category||r.category===view.category)&&
        normalize([r.id,r.assignee,r.title,r.scope,r.source,r.status,r.evidence].join(' ')).includes(q))
      el('cfRows').innerHTML=filtered.map(r=>`<button class="cf-row" onclick="openConformite(${r.id})">
        <span>${esc(r.title)}<small>${esc(r.category)} · ${esc(r.scope)}</small></span>
        <span>${esc(r.assignee)}<small>${esc(r.status)}</small></span>
        <span>${fmtDate(r.due)}</span>${tag(r)}${icon('chevron',15)}</button>`).join('')||
        `<p class="cf-empty">${records.length?'Aucun résultat pour ces filtres.':'Ajoutez une obligation ou choisissez un point de contrôle ci-dessous.'}</p>`
    }
    el('cfRgpd').onclick=()=>openRgpdModal()
    el('cfAdd').onclick=()=>edit()
    for(const b of filters)b.onclick=()=>{view.group=b.dataset.cf;draw()}
    for(const b of document.querySelectorAll('[data-template]'))b.onclick=()=>{
      const [category,title,source]=examples[Number(b.dataset.template)]
      edit({category,title,source})
    }
    el('cfQuery').oninput=e=>{view.q=e.target.value;draw()}
    el('cfDomain').onchange=e=>{view.category=e.target.value;draw()}
    draw()
  }
  function details(r){
    return `<div class="cf-details"><h2>${esc(r.title)}</h2>${tag(r)}<dl>${Object.entries({
      Domaine:r.category,Dossier:r.scope,Responsable:r.assignee,Statut:r.status,
      Échéance:fmtDate(r.due),'Rappel avant échéance':r.reminder+' j',
      Fondement:r.source,Justificatif:r.evidence||'—',Observations:r.notes||'—',
      'Enregistré par':r.actor+' · '+fmtDate(r.at.slice(0,10))+' à '+r.at.slice(11)+' UTC'
    }).map(([key,value])=>`<dt>${key}</dt><dd>${esc(value)}</dd>`).join('')}</dl></div>`
  }
  window.openConformite=async id=>{
    if(!canDelete())return
    const box=modal('Obligation n° '+id,'Chargement…',650)
    const waiting=document.createElement('span')
    box.append(waiting)
    try {
      const {row,history}=await api('conformite/'+id)
      if(!waiting.isConnected||!el('dialog').open)return
      box.innerHTML=details(row)+`<div class="cf-actions"><button class="btn" id="cfCopy">Nouvelle échéance</button><button class="btn primary" id="cfEdit">${icon('edit')} Mettre à jour</button></div>
      ${history.length>1?'<h3>Versions précédentes</h3>':''}${history.slice(1).map(r=>`<details class="cf-history"><summary>Version ${r.revision} · ${esc(r.status)} · ${fmtDate(r.at.slice(0,10))}</summary>${details(r)}</details>`).join('')}`
      el('cfEdit').onclick=()=>edit(row)
      el('cfCopy').onclick=()=>edit({...row,id:null,status:statuses[0],evidence:'',notes:'',due:''})
    }catch(error){if(waiting.isConnected)box.textContent=error.message}
  }
  // Ouvre un brouillon dans l’éditeur habituel. Aucune création avant sa validation.
  window.prepareInternalTask=({title,due})=>{
    if(!allows('conformite')||!canWrite('conformite')||!Array.isArray(state?.conformite))return
    edit({title,due,scope:'Agence',category:'Autre',status:'À traiter',reminder:0})
  }
  function edit(r={}){
    const form=modal(r.id?'Mettre à jour l’obligation':'Ajouter une obligation',`
      <form class="stack cf-form">
      <label class="cf-wide">Obligation<input name="title" value="${esc(r.title)}" required maxlength="180"></label>
      <label>Domaine<select name="category">${options(categories,r.category)}</select></label>
      <label>Statut<select name="status">${options(statuses,r.status)}</select></label>
      <label>Dossier ou périmètre<input name="scope" value="${esc(r.scope)}" required maxlength="180" placeholder="Agence, bail n°…"></label>
      <label>Responsable<input name="assignee" value="${esc(r.assignee||sessionUser.name)}" required maxlength="180"></label>
      <label>Échéance confirmée<input type="date" name="due" min="1900-01-01" max="9999-12-31" value="${esc(r.due)}" required></label>
      <label>Rappel anticipé (jours)<input type="number" name="reminder" value="${r.reminder??14}" min="0" max="365" required></label>
      <label class="cf-wide">Fondement ou consigne vérifiée<textarea name="source" required maxlength="400">${esc(r.source)}</textarea></label>
      <label class="cf-wide">Référence du justificatif<input name="evidence" value="${esc(r.evidence)}" maxlength="300"><small>Requise pour clôturer. Conservez la pièce dans vos archives sécurisées.</small></label>
      <label class="cf-wide">Observations ou motif de non-application<textarea name="notes" maxlength="1500">${esc(r.notes)}</textarea></label>
      <small class="cf-wide">Chaque version reste dans le registre. N’inscrivez aucun numéro de pièce d’identité ni secret.</small>
      <div class="cf-actions cf-wide"><button type="button" class="btn" id="cfBack">Annuler</button><button class="btn primary" type="submit">Enregistrer</button></div>
      </form>`,660).querySelector('form')
    const f=form.elements
    const sync=()=>{
      f.evidence.required=f.status.selectedIndex>=2
      f.notes.required=f.status.value==='Non applicable'
    }
    f.status.onchange=sync
    sync()
    el('cfBack').onclick=()=>r.id?openConformite(r.id):closeModal()
    const editorUser=sessionUser
    form.onsubmit=async e=>{
      e.preventDefault()
      if(!form.isConnected||!el('dialog').open||sessionUser!==editorUser||!allows('conformite')||!canWrite('conformite'))return toast('Modification non autorisée.','error')
      const button=form.querySelector('[type=submit]')
      button.disabled=true
      try{
        const data=Object.fromEntries(new FormData(form))
        data.reminder=Number(data.reminder)
        if(r.id)data.revision=r.revision
        const saved=await save('conformite',data,r.id)
        if(form.isConnected&&el('dialog').open)openConformite(saved.id)
        toast('Obligation enregistrée')
      } catch(error){button.disabled=false;toast(error.message,'error')}
    }
  }
})()
