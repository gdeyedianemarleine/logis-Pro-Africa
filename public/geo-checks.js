// GEO011–020 · Suivi déclaratif. Aucune interrogation automatique d’une administration.
;(()=>{
  const labels={city:'Localité',development:'Lotissement',approval:'Approbation',plan:'Plan',version:'Version',
    phase:'Tranche',block:'Îlot',number:'Lot',idufci:'IDUFCI',cadastre:'Référence cadastrale',
    jurisdiction:'Ressort cadastral',section:'Section',parcel:'Parcelle'}
  const statuses={outage:'Portail indisponible',absent:'non trouvé à cette date',results:'Résultats à comparer'}
  const choices={inspect:'À examiner',keep:'Retenu',reject:'Écarté'}
  const scopes={individual:'Titre individuel',parent:'Titre mère'}
  const outcomes={review:'À examiner',restriction:'Inscription ou restriction',clear:'Concordance vérifiée'}
  const names={search:'Consultation SIGFU',request:'Demande d’état des droits réels',response:'Réponse du service',resolve:'Examen juridique'}
  const records=ctx=>ctx.records.filter(r=>r.kind==='checks'&&r.lotId===ctx.lot?.id)
  const manager=ctx=>['manager','superadmin'].includes(ctx.user?.role)
  const ref=ctx=>globalThis.georefs?.current(ctx)||{}
  const textRef=t=>t.number+' · '+t.jurisdiction
  const titleKey=t=>JSON.stringify([t.title??t.number,t.jurisdiction].map(v=>String(v).trim().normalize('NFKC').replace(/\s+/g,' ').toUpperCase()))
  function known(ctx){
    const {lot,project={}}=ctx
    const {designation:d,parcels=[],claims=[],idufci}=ref(ctx)
    const parcel=parcels.length===1?parcels[0]:{}
    const values={
      city:[project?.city,project?.village].filter(Boolean).join(' · '),development:project?.name,approval:d?.approval,
      plan:d?.plan||project?.reference,version:d?.version||project?.planVersion,
      phase:d?d.phase:lot.phaseCode,block:d?(d.blockMode==='numbered'?d.block:''):lot.blockCode,
      number:d?.number||lot.number,idufci:claims.length?idufci:lot.idufci,cadastre:lot.cadastralRef,
      jurisdiction:parcel.jurisdiction,section:parcel.section,parcel:parcel.parcel
    }
    return Object.fromEntries(Object.entries(values).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>[k,String(v)]))
  }
  // Liste blanche explicite. Aucun nom de titulaire, contact, agent, commentaire ou preuve.
  function query(ctx){
    const lines=Object.entries(known(ctx)).map(([k,v])=>labels[k]+' : '+v)
    const {titles=[],parcels=[]}=ref(ctx)
    if(parcels.length>1)for(const p of parcels)lines.push('Ressort / section / parcelle : '+[p.jurisdiction,p.section,p.parcel].join(' / '))
    for(const t of titles)lines.push((t.level==='mother'?'Titre mère':'Titre individuel')+' : '+textRef(t))
    return lines.join('\n')
  }
  function compare(target,values){
    return Object.keys(labels).filter(k=>target[k]||values[k]).map(key=>({
      key,label:labels[key],expected:target[key]||'',found:values[key]||'',
      status:!target[key]||!values[key]?'unknown':target[key]===values[key]?'same':'different'
    }))
  }
  function searchIssue(d){
    if(d.status!=='results')return statuses[d.status]
    const kept=d.candidates.find(c=>c.decision==='keep')
    if(!kept||d.candidates.some(c=>c.decision==='inspect'))return 'Sélection des candidats en attente'
    if(compare(d.target,kept.values).some(v=>v.status==='different'))return 'Divergence de désignation à examiner'
    if(!kept.values.number||d.target.block&&!kept.values.block)return 'Désignation incomplète à vérifier'
    return ''
  }
  function requests(ctx){
    const rows=ctx.records.filter(r=>r.kind==='checks')
    const responses=new Map(rows.filter(r=>r.data.action==='response').map(r=>[r.data.requestId,r]))
    return rows.filter(r=>r.data.action==='request').map(request=>{
      const response=responses.get(request.id)
      return {request,response:response?.lotId===request.lotId?response:null}
    })
  }
  const requireValue=(ok,message)=>{if(!ok)throw Error(message)}
  function shape(obj,fields){
    requireValue(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>fields.includes(k)),
      'Structure ou champ de contrôle incorrect.')
  }
  function text(v,label,max=180){
    requireValue(typeof v==='string'&&v.trim()&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v),
      label+' requis, sur une ligne de '+max+' caractères maximum.')
    return v.trim()
  }
  function date(v,label){
    requireValue(typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&
      new Date(v).toISOString().slice(0,10)===v,label+' invalide.')
    return v
  }
  function subset(input){
    shape(input,Object.keys(labels))
    const obj={}
    for(const k of Object.keys(labels))if(input[k]!==undefined&&input[k]!=='')obj[k]=text(input[k],labels[k],500)
    requireValue(Object.keys(obj).length,'Renseignez les critères réellement utilisés.')
    if(obj.section||obj.parcel)requireValue(obj.jurisdiction,'Ressort cadastral requis.')
    return obj
  }
  function option(value,list){
    requireValue(typeof value==='string'&&Object.hasOwn(list,value),'Sélectionnez une option valide.')
    return value
  }
  function link(id){
    requireValue(Number.isSafeInteger(id)&&id>0,'Sélectionnez une référence valide.')
    return id
  }
  function validate(input,ctx){
    requireValue(ctx.lot?.id,'Choisissez un lot.')
    const action=option(input?.action,names)
    const d={action,date:date(input.date,'Date du constat')}
    requireValue(d.date<=ctx.today,'Le constat ne peut pas être futur.')
    const fields=extra=>shape(input,['action','date','reference',...extra])
    d.reference=text(input.reference,'Référence de la pièce ou du constat')
    if(action==='search'){
      fields(['criteria','source','status','candidates','followUp'])
      d.source=text(input.source,'Source')
      d.status=option(input.status,statuses)
      d.criteria=subset(input.criteria)
      d.target=known(ctx)
      const preceding=records(ctx).findLast(r=>r.data.action==='search')
      requireValue(!preceding||preceding.data.date<=d.date,'Un constat plus récent existe déjà. Vérifiez la date.')
      if(d.status==='results'){
        const candidates=input.candidates
        requireValue(Array.isArray(candidates)&&candidates.length>=1&&candidates.length<=12,'Consignez entre un et douze candidats.')
        d.candidates=candidates.map(c=>{
          shape(c,['source','decision','values','reason'])
          return {source:text(c.source,'Référence du candidat'),decision:option(c.decision,choices),
            values:subset(c.values),reason:text(c.reason,'Motif du choix',500)}
        })
        requireValue(d.candidates.filter(c=>c.decision==='keep').length<=1,'Retenez au plus un candidat.')
      }else requireValue(input.candidates===undefined,'Aucun candidat pour ce constat.')
      if(searchIssue(d)||input.followUp){
        d.followUp=date(input.followUp,'Date de relance')
        requireValue(d.followUp>=d.date,'La relance précède le constat.')
      }
      return d
    }
    if(action==='request'){
      fields(['service','title','jurisdiction','applicant','authority','followUp'])
      for(const [k,label] of Object.entries({service:'Service destinataire',title:'Titre demandé',jurisdiction:'Ressort',applicant:'Demandeur',authority:'Justificatif de pouvoir'}))
        d[k]=text(input[k],label)
      d.followUp=date(input.followUp,'Date de relance')
      requireValue(d.followUp>=d.date,'La relance précède le dépôt.')
      d.target=known(ctx)
      return d
    }
    requireValue(manager(ctx),'Examen réservé à un responsable.')
    const rows=records(ctx)
    if(action==='response'){
      fields(['requestId','title','jurisdiction','scope','outcome','reviewOn','assessment'])
      d.requestId=link(input.requestId)
      const pair=requests(ctx).find(p=>p.request.lotId===ctx.lot.id&&p.request.id===d.requestId)
      requireValue(pair&&!pair.response,'Demande indisponible ou déjà traitée pour ce lot.')
      requireValue(d.date>=pair.request.data.date,'Réception antérieure au dépôt.')
      d.title=text(input.title,'Titre de la réponse')
      d.jurisdiction=text(input.jurisdiction,'Ressort de la réponse')
      d.scope=option(input.scope,scopes)
      d.outcome=option(input.outcome,outcomes)
      d.assessment=text(input.assessment,'Conclusion motivée de l’examen',500)
      d.reviewOn=date(input.reviewOn,'Date de revue')
      requireValue(d.reviewOn>d.date,'La prochaine revue doit suivre la réponse.')
      if(d.scope==='individual'&&d.outcome==='clear'){
        requireValue(titleKey(d)===titleKey(pair.request.data),'Titre ou ressort différent de la demande. Enregistrez une réserve.')
        const titles=ref(ctx).titles||[]
        requireValue(!titles.some(t=>t.level==='mother'&&titleKey(t)===titleKey(d)),'Ce titre mère ne peut pas être déclaré individuel.')
        const individual=titles.filter(t=>t.level==='individual')
        requireValue(!individual.length||individual.some(t=>titleKey(t)===titleKey(d)),'Titre individuel et ressort à rapprocher des références du lot.')
      }
      return d
    }
    fields(['responseId','reason'])
    d.responseId=link(input.responseId)
    const response=rows.find(r=>r.id===d.responseId&&r.data.action==='response'&&r.data.outcome!=='clear')
    requireValue(response&&!rows.some(r=>r.data.action==='resolve'&&r.data.responseId===d.responseId),'Tâche indisponible ou déjà examinée.')
    requireValue(response.userId!==ctx.user.id,'Un autre responsable doit examiner la levée.')
    requireValue(d.date>=response.data.date,'Examen antérieur à la réponse.')
    d.reason=text(input.reason,'Motif de levée après examen',500)
    return d
  }

  // Calcul à la lecture, y compris juste avant un visa. Aucune échéance ne dépend d’un onglet ouvert.
  function state(ctx){
    const rows=records(ctx),tasks=[],blockers=[]
    const pairs=requests({records:rows})
    const target=known(ctx)
    const sameTarget=data=>Object.keys(labels).every(k=>data.target?.[k]===target[k])
    const task=(row,label,due,block=true)=>{
      tasks.push({recordId:row.id,label,due})
      if(block)blockers.push(label+' · n° '+row.id)
    }
    const searches=rows.filter(r=>r.data.action==='search')
    const search=searches.at(-1)
    if(search){
      const issue=searchIssue(search.data)
      if(issue)task(search,issue,search.data.followUp)
      else if(!sameTarget(search.data))task(search,'Références modifiées depuis la consultation SIGFU',ctx.today)
    }
    const releases=rows.filter(r=>r.data.action==='resolve')
    const released=new Set(releases.map(r=>r.data.responseId))
    const lastRelease=releases.at(-1)
    const titles=ref(ctx).titles||[]
    const individual=titles.filter(t=>t.level==='individual')
    const valid=new Map()
    let parent
    for(const {request,response} of pairs){
      if(!response){task(request,'Réponse du service en attente',request.data.followUp);continue}
      const d=response.data
      if(d.outcome!=='clear'){
        if(!released.has(response.id))task(response,d.outcome==='restriction'?'Examen juridique de l’inscription':'Revue juridique de la réponse',d.reviewOn)
        continue
      }
      if(d.scope!=='individual'){
        parent=response
        // La réponse mère à une nouvelle demande sur un titre individuel ne reconduit pas l’ancien contrôle.
        valid.delete(titleKey(request.data))
        continue
      }
      if(lastRelease&&(request.id<lastRelease.id||request.data.date<lastRelease.data.date))continue
      if(!sameTarget(request.data)||titleKey(d)!==titleKey(request.data))continue
      if(titles.some(t=>t.level==='mother'&&titleKey(t)===titleKey(d)))continue
      const previous=valid.get(titleKey(d))
      if(!previous||previous.data.date<=d.date)valid.set(titleKey(d),response)
    }
    const required=individual.length?individual.map(t=>valid.get(titleKey(t))):[...valid.values()]
    if(!required.length||required.some(r=>!r)){
      if(parent)task(parent,'Réponse sur titre mère uniquement ou incomplète. Contrôle individuel requis.',parent.data.reviewOn)
      else blockers.push('Droits individuels non vérifiés sur les références actuelles. Demandez un état des droits réels.')
    }
    for(const response of required.filter(Boolean)){
      const due=response.data.reviewOn,expired=due<=ctx.today
      task(response,expired?'Vérification périmée · nouvelle demande requise':'Revoir les droits individuels',due,expired)
    }
    return {blockers,tasks:tasks.sort((a,b)=>a.due.localeCompare(b.due))}
  }

  function render(ctx){
    const {root,esc,today}=ctx
    if(!ctx.lot){root.textContent='Sélectionnez un lot.';return}
    const rows=records(ctx)
    const {tasks,blockers}=state(ctx)
    const awaiting=requests({records:rows}).filter(p=>!p.response)
    const unresolved=rows.filter(r=>r.data.action==='response'&&r.data.outcome!=='clear'&&
      !rows.some(v=>v.data.action==='resolve'&&v.data.responseId===r.id))
    const form=(key,title,body,button)=>`<details class="geo-card"><summary><strong>${title}</strong></summary>
      <form data-check="${key}">${body}<p role="alert" class="geo-error"></p><button type="button" class="primary" data-save-check>${button}</button></form></details>`
    const field=(name,label,value='',type='text',max=180)=>`<label>${label}<input name="${name}" type="${type}" maxlength="${max}" value="${esc(value)}"></label>`
    const pick=(key,name,options)=>`<label>${name}<select name="${key}"><option value="">Choisir…</option>${Object.entries(options).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('')}</select></label>`
    const attributes=(prefix,values={})=>Object.entries(labels).map(([k,label])=>field(prefix+k,label,values[k]||'','text',500)).join('')
    const grid=body=>'<div class="geo-grid">'+body+'</div>'
    const base=(dateLabel,reference)=>field('date',dateLabel,today,'date')+field('reference',reference)
    const titleFields=field('title','Numéro du titre')+field('jurisdiction','Ressort du titre')
    const differences=(target,c)=>`<div style="overflow:auto"><table><thead><tr><th>Champ</th><th>Lot</th><th>Candidat</th><th>Constat</th></tr></thead>
      <tbody>${compare(target,c.values).map(v=>`<tr><th>${v.label}</th><td>${esc(v.expected||'—')}</td><td>${esc(v.found||'—')}</td><td>${v.status==='different'?'<strong class="geo-error">Différent</strong>':v.status==='same'?'Identique':'Incomplet'}</td></tr>`).join('')}</tbody></table></div>`
    const comparison=(target,c)=>`<div class="geo-card"><strong>${esc(c.source)} · ${choices[c.decision]}</strong>
      <p>${esc(c.reason)}</p>${differences(target,c)}</div>`
    const log=row=>{
      const d=row.data
      const details=d.action==='search'?
        '<p>'+esc(d.source)+' · '+statuses[d.status]+(d.followUp?' · Relance '+esc(d.followUp):'')+'</p>'+
        '<p>Critères utilisés · '+Object.entries(d.criteria).map(([k,v])=>labels[k]+' : '+esc(v)).join(' · ')+'</p>'+
        (d.candidates||[]).map(c=>comparison(d.target,c)).join(''):
        d.action==='request'?'Service · '+esc(d.service)+' · Titre '+esc(textRef({...d,number:d.title}))+' · Relance '+esc(d.followUp)+'<p>Demandeur · '+esc(d.applicant)+' · Pouvoir '+esc(d.authority)+'</p>':
        d.action==='response'?'Demande n° '+d.requestId+' · '+scopes[d.scope]+' '+esc(d.title)+' · '+esc(d.jurisdiction)+' · '+outcomes[d.outcome]+' · Revue '+esc(d.reviewOn)+'<p>'+esc(d.assessment)+'</p>':
        'Réponse n° '+d.responseId+' · '+esc(d.reason)
      return `<details class="geo-card"><summary>N° ${row.id} · ${names[d.action]} · ${esc(d.date)} · ${esc(d.reference)}</summary>
        <p>Saisie par ${esc(row.actor)} · ${esc(row.at)}</p>${details}</details>`
    }
    const cons=grid(base('Consultation du','Référence du résultat, de la capture ou du constat')+
      field('source','Service consulté','SIGFU')+pick('status','Constat',statuses)+field('followUp','Relance si en attente','','date'))+
      '<details><summary>Critères réellement utilisés · vérifier et adapter</summary>'+grid(attributes('crit-',known(ctx)))+'</details>'+
      '<section data-results hidden><div data-candidates></div><button type="button" data-add-check>Ajouter un candidat</button></section>'
    const demande=grid(base('Date du dépôt','Référence du dépôt')+field('service','Service destinataire')+titleFields+
      field('applicant','Demandeur habilité ou référence interne')+field('authority','Référence de son pouvoir')+
      field('followUp','Relancer le','','date'))
    const reponse='<p>Reporter une réponse documentée du service compétent. Une capture du portail ne suffit pas.</p>'+grid(
      pick('requestId','Demande déposée',Object.fromEntries(awaiting.map(({request:r})=>[r.id,'N° '+r.id+' · '+r.data.service+' · '+r.data.title+' · '+r.data.jurisdiction])))+
      base('Date de réception','Référence de l’état reçu')+pick('scope','Portée de la réponse',scopes)+titleFields+
      pick('outcome','Examen des droits',outcomes)+field('assessment','Titulaires, qualité, pouvoirs, inscriptions et conclusion','','text',500)+
      field('reviewOn','Date de revue du responsable','','date'))
    const examen='<p>Après examen de la preuve de levée par un responsable distinct, une nouvelle demande reste nécessaire.</p>'+grid(
      pick('responseId','Réponse à examiner',Object.fromEntries(unresolved.map(r=>[r.id,'N° '+r.id+' · '+r.data.reference])))+
      base('Date de l’examen','Preuve de la levée')+field('reason','Motif de la décision','','text',500))
    root.innerHTML=`
      <section class="geo-card"><h3>Vérification des droits</h3>
        ${blockers.length?'<ul class="geo-error">'+blockers.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>':'<p>Aucune réserve en cours pour ces consultations. Vérifiez aussi le mandat et les autres contrôles avant toute décision.</p>'}
        ${tasks.length?'<h4>Relances et tâches</h4><ul>'+tasks.map(t=>'<li>'+(t.due<=today?'<strong>À traiter</strong> · ':'')+esc(t.due)+' · '+esc(t.label)+' · n° '+t.recordId+'</li>').join('')+'</ul>':''}
      </section>
      <section class="geo-card"><h3>Préparer la recherche SIGFU</h3>
        <p class="geo-note">Vérifiez les références avant de les copier. La consultation reste manuelle. Une capture rapproche une localisation et ne prouve aucun droit.</p>
        <textarea data-query aria-label="Références du lot" readonly rows="6">${esc(query(ctx))}</textarea>
        <small data-copy-status role="status"></small><div class="geo-row"><button type="button" data-copy-check>Copier les références</button>
        <a href="https://sigfu.gouv.ci/parcelles" target="_blank" rel="noopener noreferrer">Ouvrir SIGFU</a>
        <a href="https://servicepublic.gouv.ci/accueil/detaildemarcheparticulier/1/461/" target="_blank" rel="noopener noreferrer">Démarche de la Conservation</a></div>
      </section>
      ${ctx.writable?form('search','Consigner la consultation',cons,'Enregistrer le constat')+
        form('request','Préparer une demande d’état des droits réels','<p>Aucun envoi automatique. Enregistrez le dépôt après remise au service.</p>'+demande,'Enregistrer le dépôt')+
        (manager(ctx)&&awaiting.length?form('response','Enregistrer une réponse',reponse,'Consigner la réponse'):'')+
        (manager(ctx)&&unresolved.length?form('resolve','Examiner une levée',examen,'Consigner la levée'):''):''}
      <h3>Historique des consultations · ${rows.length}</h3>${rows.reverse().map(log).join('')}`
    root.querySelector('[data-copy-check]').onclick=async()=>{
      const input=root.querySelector('[data-query]')
      const note=root.querySelector('[data-copy-status]')
      try{await navigator.clipboard.writeText(input.value);note.textContent='Références copiées.'}
      catch{input.focus();input.select();note.textContent='Copiez la sélection depuis le champ.'}
    }
    if(!ctx.writable)return
    const search=root.querySelector('[data-check=search]')
    const candidates=search.querySelector('[data-candidates]')
    search.elements.status.onchange=()=>{search.querySelector('[data-results]').hidden=search.elements.status.value!=='results'}
    search.querySelector('[data-add-check]').onclick=()=>{
      if(candidates.children.length>=12)return ctx.notify('Douze candidats maximum par consultation.')
      const card=document.createElement('div')
      card.className='geo-card'
      card.innerHTML='<h4>Candidat externe</h4>'+grid(field('resultRef','Référence et source du candidat')+
        pick('decision','Décision',choices)+field('reason','Motif','','text',500)+attributes('value-'))+
        '<div data-comparison></div><button type="button" data-remove-check>Retirer ce candidat non enregistré</button>'
      card.querySelector('[data-remove-check]').onclick=()=>card.remove()
      const expected=known(ctx)
      const show=()=>{card.querySelector('[data-comparison]').innerHTML=differences(expected,{values:values(card,'value-')})}
      card.addEventListener('input',show)
      candidates.append(card)
      show()
    }
    const values=(node,prefix)=>Object.fromEntries(Object.keys(labels).map(k=>[k,node.querySelector('[name="'+prefix+k+'"]').value]).filter(([,v])=>v))
    for(const f of root.querySelectorAll('form[data-check]')){
      f.onsubmit=e=>e.preventDefault()
      const button=f.querySelector('[data-save-check]')
      button.onclick=async()=>{
        if(button.disabled)return
        button.disabled=true
        const out=f.querySelector('[role=alert]')
        out.textContent=''
        try{
          const data={action:f.dataset.check}
          for(const field of f.querySelectorAll('input,select')){
            if(candidates.contains(field)||field.name.startsWith('crit-')||field.value==='')continue
            data[field.name]=['requestId','responseId'].includes(field.name)?Number(field.value):field.value
          }
          if(data.action==='search'){
            data.criteria=values(f,'crit-')
            if(data.status==='results')data.candidates=[...candidates.children].map(card=>({
              source:card.querySelector('[name=resultRef]').value,decision:card.querySelector('[name=decision]').value,
              reason:card.querySelector('[name=reason]').value,values:values(card,'value-')
            }))
          }
          validate(data,ctx)
          await ctx.save(data)
        }catch(error){out.textContent=error.message;ctx.notify(error.message)}
        finally{button.disabled=false}
      }
    }
  }
  globalThis.geochecks={render,validate,requests,known,query,compare,blockers:ctx=>state(ctx).blockers,tasks:ctx=>state(ctx).tasks}
})()
