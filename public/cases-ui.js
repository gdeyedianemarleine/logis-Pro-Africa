;(() => {
  const modules={
  "1": "Agence et habilitations",
  "2": "Fiche client unique",
  "3": "Propriétaires et ayants droit",
  "4": "Mandats et honoraires",
  "5": "Acquéreurs et financement",
  "6": "Candidats locataires et garants",
  "7": "Patrimoine bâti et unités",
  "8": "Identification des terrains",
  "9": "Foncier urbain et formalités",
  "10": "Foncier rural et droits coutumiers",
  "11": "Cartographie et bornage",
  "12": "Montage du lotissement",
  "13": "Îlots et stock de lots",
  "14": "Viabilisation et travaux",
  "15": "Prospection, annonces et visites",
  "16": "Options et réservations",
  "17": "Vente et suivi notarial",
  "18": "Vente à tempérament",
  "19": "Baux et occupation",
  "20": "Charges et interventions",
  "21": "Caisse et Mobile Money",
  "22": "Comptes mandants et pilotage financier",
  "23": "Litiges et recouvrement",
  "24": "Pièces, espaces clients et confidentialité",
  "25": "Reprise, synchronisation et tableaux de bord"
}
  const stages={draft:'En préparation',review:'Visa attendu',approved:'Visé',archived:'Archivé'}
  const links={agency:'Agence',contacts:'Client',lots:'Lot',leases:'Bail',properties:'Bien',developments:'Lotissement',payments:'Reçu',mandates:'Mandat'}
  const title=(r,k)=>r?'#'+r.id+' · '+(r.name||r.receipt||(k==='lots'?r.number+' · '+(r.blockCode||'')+' '+(state.developments.find(p=>p.id===r.developmentId)?.name||''):
    state.contacts.find(c=>c.id===(r.tenantId||r.ownerId))?.name||r.reference||links[k])):'Fiche indisponible'
  const option=(v,label,selected)=>`<option value="${esc(String(v))}" ${String(v)===String(selected)?'selected':''}>${esc(label)}</option>`
  const metrics=m=>Object.entries(m||{}).map(([k,v])=>`<div><small>${esc(k)}</small><strong>${esc(String(v??'—'))}</strong></div>`).join('')
  const sorted=()=>[...logisCases].sort((a,b)=>a.module-b.module)
  const choices=()=>Object.entries(modules).map(([k,name])=>`<optgroup label="${esc(name)}">${sorted().filter(d=>d.module===+k&&!servicePlans.foreign(state?.service,d.link)).map(d=>option(d.id,d.title)).join('')}</optgroup>`).filter(g=>g.includes('<option')).join('')
  const field=([key,label,type,optional],value)=>`<label>${esc(label)}${optional?' (facultatif)':' *'}
    ${Array.isArray(type)?`<select name="${key}"><option value="">Choisir…</option>${type.map(v=>option(v,v,value)).join('')}</select>`:
    `<input name="${key}" type="${type==='decimal'?'number':type}" step="${type==='decimal'?'any':'1'}" maxlength="500" value="${esc(String(value??''))}">`}</label>`
  const transitions={draft:['draft','review','archived'],review:['draft','approved','archived'],approved:['archived'],archived:[]}
  const actions={draft:'Enregistrer le brouillon',review:'Soumettre au visa',approved:'Viser le dossier',archived:'Archiver'}
  function operation(row){
    if(row?.stage!=='approved'||row.execution||!['manager','superadmin'].includes(sessionUser?.role)||
      sessionUser.restrictions?.length||!canWrite('caseFiles'))return
    const d=row.details
    switch(row.caseType){
      case 'unitMerge':return {
        label:'Fusionner les locaux',
        description:'Créer le local « '+d.target+' » à partir des locaux n° '+row.linkedId+' et '+d.second+' à compter du '+d.effective+'. Les anciens locaux sortent de la location. Leurs baux et reçus restent consultables.'
      }
      case 'leaseLandlordChange':return {
        label:'Appliquer le changement de bailleur',
        description:'Attribuer le bien du bail n° '+row.linkedId+' au propriétaire n° '+d.owner+' à compter du '+d.effective+'. Les reçus passés sont conservés. Les mandats ne sont pas transférés automatiquement.'
      }
      case 'lotReferences':
        if(d.change==='Projet de division')return {
          label:'Exécuter la division',
          description:'Le lot n° '+row.linkedId+' deviendra inactif. Lots créés en gel technique, sans prix ni titre attribué : '+d.children+'. Cette opération interne est définitive.'
        }
        return
      case 'landTransfer':return {
        label:'Enregistrer la mutation interne',
        description:'Inscrire l’acquéreur du lot vendu n° '+row.linkedId+' comme titulaire dans le registre interne. Le serveur vérifiera les signataires, l’acte et la clôture. Cette inscription ne remplace aucune formalité légale.'
      }
      case 'portfolioTransfer':
        if(d.taskIds)return {
          label:'Réaffecter les dossiers ouverts',
          description:'Transférer les dossiers n° '+d.taskIds+' de '+d.from+' à '+d.to+'. Les autres références restent informatives. Le commercial d’origine et les commissions acquises sont conservés.'
        }
        break
      case 'retentionReview':
        if(d.action==='Purger un scan'&&d.targetScan&&d.hold==='Non'&&d.visa&&allows('scanner'))return {
          label:'Supprimer définitivement le scan n° '+d.targetScan,
          description:'Le recto, le verso et le texte extrait seront supprimés définitivement du scanner de cette agence. Les sauvegardes antérieures ne sont pas effacées.',
          purge:true
        }
    }
  }
  function executionLines(execution){
    const date=new Date(execution.at)
    const when=Number.isFinite(date.getTime())?date.toLocaleString('fr-FR',{timeZone:'UTC'})+' UTC':execution.at
    const labels={taskIds:'Dossiers réaffectés',previousAssignee:'Responsable précédent',assignee:'Nouveau responsable',originAgent:'Commercial d’origine',earned:'Commissions conservées (FCFA)',id:'Identifiant',category:'Catégorie',digest:'Empreinte',deletedAt:'Suppression',actor:'Responsable',
      propertyId:'Bien',mergedFrom:'Locaux fusionnés',effective:'Date d’effet',leaseId:'Bail',oldOwnerId:'Bailleur précédent',
      previousOwnerId:'Bailleur précédent',newOwnerId:'Nouveau bailleur',ownerId:'Propriétaire',lotId:'Lot',holderId:'Titulaire',
      holderSince:'Titulaire depuis',childIds:'Lots issus de la division',divisionDate:'Date de division',transferFileId:'Dossier de mutation',scanId:'Scan',retainedMandates:'Mandats conservés',
      previousHolderId:'Titulaire précédent',signatories:'Dossier des signataires',deed:'Contrôle ACD',sale:'Clôture de vente',
      act:'Acte',signedOn:'Signature',proof:'Justificatif de mutation',approvedBy:'Visa',recordedOn:'Inscription',userId:'N° utilisateur'}
    const result=execution.result
    const lines=[when+' · '+execution.actor]
    if(result&&typeof result==='object'){
      for(const [k,v] of Object.entries(result)){
        const value=Array.isArray(v)?v.join(', '):typeof v==='object'?JSON.stringify(v):String(v)
        lines.push((Object.hasOwn(labels,k)?labels[k]:k)+' · '+value)
      }
    }else if(result!=null)lines.push(String(result))
    return lines
  }
  function executionSection(row){
    if(row?.execution)return '<section style="overflow-wrap:anywhere" data-executed><h3>Exécution enregistrée</h3>'+
      executionLines(row.execution).map(t=>'<div>'+esc(t)+'</div>').join('')+'</section>'
    const action=operation(row)
    if(!action)return ''
    return '<section class="panel stack" style="margin-top:16px;overflow-wrap:anywhere" data-execution><h3>Appliquer le dossier visé n° '+row.id+'</h3>'+
      '<p>'+esc(action.description)+'</p>'+
      (action.purge?'<label>Pour autoriser la suppression, recopiez le numéro du dossier '+row.id+
        '<input inputmode="numeric" autocomplete="off" data-confirmation></label>':'')+
      '<button type="button" class="btn" style="white-space:normal;height:auto;min-height:44px" data-execute '+(action.purge?'disabled':'')+'>'+esc(action.label)+'</button>'+
      '<div role="status" aria-live="polite"></div></section>'
  }
  function bindExecution(node,form,def,row){
    const panel=node.querySelector('[data-execution]')
    if(!panel)return
    const button=panel.querySelector('[data-execute]'),input=panel.querySelector('[data-confirmation]')
    const message=panel.querySelector('[role=status]')
    if(input)input.oninput=()=>{button.disabled=!!form.dataset.busy||input.value!==String(row.id)}
    button.onclick=async()=>{
      const action=operation(row)
      if(!action||form.dataset.busy||!node.contains(panel))return
      const confirmation=input?input.value:String(row.id)
      if(confirmation!==String(row.id))return
      if(!confirm(action.label+' ?\n\n'+action.description+'\n\nDossier n° '+row.id+' · Révision '+row.revision))return
      const user=sessionUser
      form.dataset.busy='1'
      button.disabled=true
      if(input)input.disabled=true
      message.textContent='Vérification du dossier par le serveur…'
      const visible=()=>user===sessionUser&&node.contains(panel)&&el('dialog').open
      let execution
      writing++
      try{
        // Ne jamais placer une opération définitive dans la file hors ligne.
        const response=await api('case-executions/'+row.id,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({expectedRevision:row.revision,confirmation})})
        if(user!==sessionUser||!state)return
        execution=response.execution
        if(!execution)throw Error('Confirmation incomplète.')
        row.execution=execution
        const refreshed=await api('state?photos=0')
        if(user!==sessionUser||!state)return
        const updated=refreshed.caseFiles?.find(f=>f.id===row.id)
        if(!updated?.execution)throw Error('Actualisation incomplète.')
        state=refreshed
        cacheCurrentState()
        render()
        if(visible())editor(def,updated)
        toast('Exécution enregistrée · dossier n° '+row.id)
      }catch(e){
        if(user!==sessionUser)return
        const uncertain=execution||!e.status||e.status>=500||e.status===409
        const warning=execution?'Exécution confirmée. Rechargez pour actualiser les données.':
          uncertain?(e.status===409?e.message:'Résultat à vérifier.')+' Rechargez le dossier avant toute autre intervention.':e.message
        if(visible()){
          message.textContent=warning
          if(uncertain){
            const reload=document.createElement('button')
            reload.type='button'
            reload.className='btn'
            reload.textContent='Recharger l’application'
            reload.onclick=()=>location.reload()
            panel.append(reload)
          }else{
            delete form.dataset.busy
            button.disabled=false
            if(input){input.disabled=false;input.value='';button.disabled=true}
          }
        }else toast(warning,'error')
      }finally{writing--}
    }
  }
  // Seule la soumission explicite crée le bail.
  const draftById=id=>state.caseFiles?.find(c=>c.caseType==='tenantDraft'&&c.id===id)
  const draftRef=row=>'PROJET-'+row.linkedId+'-'+row.details.application
  window.openLeaseSource=id=>{
    const draft=draftById(id)
    if(draft&&!state.transactionOnly)editor(caseTools.find('tenantDraft'),draft)
    else toast('Dossier source indisponible.','error')
  }
  function bindLeaseDraft(form,row){
    if(!row||state.transactionOnly||!['approved','archived'].includes(row.stage))return
    const panel=document.createElement('section')
    panel.className='stack'
    panel.dataset.leaseProject=draftRef(row)
    const heading=document.createElement('strong')
    heading.textContent=draftRef(row)+' · Dossier n° '+row.id
    panel.append(heading)
    form.prepend(panel)
    const button=(label,fn)=>{
      const b=document.createElement('button')
      b.className='btn primary'
      b.type='button'
      b.textContent=label
      b.onclick=fn
      panel.append(b)
    }
    const current=draftById(row.id)
    const linked=state.leases.find(l=>l.sourceDraftId&&(l.sourceDraftId===row.id||
      draftById(l.sourceDraftId)?.details.application===row.details.application))
    if(linked)return button('Ouvrir le bail n° '+linked.id,()=>showRecord('leases',linked.id))
    if(current?.stage!=='approved'||!canWrite('leases')||!canWrite('caseFiles'))return
    const property=state.properties.find(p=>p.id===current.linkedId)
    const source=state.caseFiles.find(c=>c.id===current.details.application&&c.caseType==='tenantApplication')
    const client=state.contacts.find(c=>c.id===source?.details.candidate)
    if(!property||!source||!client)return panel.append('Fiche liée indisponible.')
    const review=caseTools.review(caseTools.find('tenantDraft'),current.details,
      {record:property,state,today:today(),id:current.id,stage:'approved'})
    if(review.errors.length)return panel.append(review.errors.join(' · '))
    if(client.role!=='Locataire'){
      panel.append('Le profil de '+client.name+' doit être Locataire pour créer un bail. Vérifiez ses engagements avant tout changement de profil.')
      return button('Vérifier la fiche client',()=>showRecord('contacts',client.id))
    }
    panel.append(property.name+' · '+client.name+' · '+fmtDate(source.details.wanted))
    button('Préparer le bail',()=>editRecord('leases',null,{
      sourceDraftId:current.id,propertyId:property.id,tenantId:client.id,start:source.details.wanted,
      rent:property.rent,projectRef:draftRef(current)
    }))
  }
  function stageLabel(row){
    if(row.caseType!=='clientVerification'||row.stage!=='approved')return stages[row.stage]
    const contact=state.contacts.find(c=>c.id===row.linkedId)
    return contact&&clientDocumentStatus(contact,state,today(),row).valid?'Visé':'À revoir · visa historique'
  }
  function editor(def,row,initial,terrain=false){
    const originEx=row?.originEx||initial?.originEx
    const stage=row?.stage||'draft'
    const read=!!row && (stage!=='draft'||!canWrite('caseFiles'))
    const derived=new Set(row?.derivedMetrics||[])
    const values=Object.entries(row?.metrics||{}).filter(([k])=>derived.has(k))
    const pendingFollowup=row?.application&&!row.application.closed
    const history=(row?.history||[]).slice().reverse()
    if(row?.execution)history.unshift({stage:'executed',stamp:row.execution.at,actor:row.execution.actor})
    const node=modal(def.title,`<form class="case-form">
      <p>${originEx?esc(originEx)+' · ':''}${esc(modules[def.module])} · Contrôle interne sans acte officiel ni mouvement de fonds.</p>
      <fieldset ${read?'disabled':''}>
      <label class="full">${esc(links[def.link]||'Dossier')} *<select name="linkedId" ${row?'disabled':''}>
        <option value="">Choisir la fiche existante…</option>${state[def.link].map(r=>option(r.id,title(r,def.link),row?.linkedId??initial?.linkedId)).join('')}</select></label>
      ${def.fields.map(f=>field(f,row?.details[f[0]]??initial?.details?.[f[0]])).join('')}
      </fieldset>
      <fieldset ${read?'disabled':''}>
      ${[['evidence','Référence justificative','text'],...(terrain?[]:[['assignee','Responsable','text',true],['reviewSector','Secteur de validation','text',true]]),['nextDate','Prochaine échéance','date',true],['note','Observations','text',true]].map(f=>field(f,row?.[f[0]])).join('')}
      </fieldset>
      <small>* Obligatoire pour soumettre. Le visa exige un autre responsable.</small>
      ${values.length?`<section data-derived><strong>Calculs issus des dossiers liés</strong>
        <p>${stage==='review'?'Valeurs à la soumission. Le serveur les recalcule au visa.':'Valeurs enregistrées au visa.'}</p>
        <div class="case-stats">${metrics(Object.fromEntries(values))}</div></section>`:''}
      <div data-preview aria-live="polite"></div>
      ${history.length?`<details><summary>Historique · ${history.length}</summary>${history.map(h=>`<p>${fmtDate(h.stamp.slice(0,10))} · ${esc(h.actor)} · ${h.stage==='executed'?'Exécution enregistrée':stages[h.stage]}</p>`).join('')}</details>`:''}
      ${stage==='approved'&&!row.execution&&!pendingFollowup?'<label>Décision et référence de clôture avant archivage<input name="closure" maxlength="500"></label>':''}
      ${row?.closure?'<p>Clôture · '+esc(row.closure)+'</p>':''}
      ${row&&canExport()?'<button type="button" class="btn" data-print>Imprimer la fiche de contrôle</button>':''}
      <p role="alert"></p>
      <div class="case-actions">${terrain?'<button class="btn primary" value="draft" type="submit">Transmettre au responsable</button>':canWrite('caseFiles')&&!row?.execution&&!pendingFollowup?(row?transitions[stage]:['draft','review']).map(k=>`<button class="btn ${['review','approved'].includes(k)?'primary':''}" value="${k}" type="submit">${stage==='review'&&k==='draft'?'Renvoyer en préparation':actions[k]}</button>`).join(''):''}</div>
      </form>${executionSection(row)}`,810)
    const form=node.querySelector('form')
    const verification=def.id==='clientVerification'
    const approve=form.querySelector('button[value=approved]')
    const ownReview=approve&&([row.authorId,row.preparedId].includes(sessionUser.id)||
      sessionUser.login&&[row.author,row.preparedBy].includes(sessionUser.login))
    const canActivate=approve&&!ownReview&&originEx&&
      ![13,14,26,27,57,127,138,179,252,312,314,373,383,388,389,390,395,441].includes(+originEx.slice(2))
    if(canActivate){
      const button=document.createElement('button')
      button.className='btn primary'
      button.type='submit'
      button.value='instant'
      button.textContent='Viser et activer'
      approve.after(button)
      approve.textContent='Viser seulement'
      const explanation=document.createElement('p')
      explanation.textContent='L’activation produit le registre et applique ses contrôles aux prochaines opérations. Si une fiche liée doit être modifiée, utilisez le visa simple et vérifiez l’aperçu.'
      approve.parentElement.before(explanation)
    }
    if(ownReview){
      approve.disabled=true
      const note=document.createElement('p')
      note.setAttribute('role','status')
      note.textContent='Vous avez créé ou préparé ce dossier. Un autre responsable doit le viser.'
      approve.parentElement.before(note)
    }
    if(verification){
      const client=form.elements.linkedId,revision=form.elements.revision
      revision.readOnly=true
      const select=document.createElement('select')
      select.name='packet'
      form.elements.packet.replaceWith(select)
      const notice=document.createElement('small')
      notice.setAttribute('role','status')
      select.closest('fieldset').after(notice)
      const reset=(text,identity)=>{
        form.elements.consistent.value=''
        if(identity)form.elements.original.value=''
        form.elements.category.value=''
        form.elements.evidence.value=''
        notice.textContent=text
      }
      const refresh=event=>{
        const contact=state.contacts.find(c=>c.id===Number(client.value))
        const previous=revision.value
        if(!read)revision.value=contact?(contact.identityRevision??1):''
        const saved=event?undefined:row?.details.packet??initial?.details?.packet
        const packets=contact?clientDocumentStatus(contact,state,today()).packets:[]
        const unavailable=saved&&!packets.some(p=>p.id===saved)
        select.innerHTML='<option value="">Choisir un justificatif visé…</option>'+
          packets.map(c=>option(c.id,'N° '+c.id+' · '+c.details.reference+' · v'+(c.details.version??1),saved)).join('')+
          (read&&unavailable?option(saved,'N° '+saved+' · À revoir',saved):'')
        if(!read){
          if(event||previous&&previous!==revision.value)reset('Vérifiez de nouveau l’identité et le justificatif du client sélectionné.',true)
          else if(unavailable)reset('Le justificatif précédent est indisponible ou remplacé. Sélectionnez la version active.')
          if(contact&&!packets.length)notice.textContent='Faites viser un justificatif administratif pour ce client avant de soumettre ce contrôle.'
        }
        if(event)update()
      }
      refresh()
      client.addEventListener('change',refresh)
      select.addEventListener('change',()=>{
        if(!read&&(form.elements.consistent.value||form.elements.evidence.value))
          reset('Justificatif modifié. Confirmez sa nature, sa référence et sa concordance.')
        update()
      })
    }
    bindExecution(node,form,def,row)
    window.logisApplications?.bind(node,row)
    const get=(key,i)=>form.querySelectorAll('fieldset')[i].querySelector('[name="'+key+'"]').value
    const details=()=>Object.fromEntries(def.fields.map(([k])=>[k,get(k,0)]))
    function update(){
      const out=form.querySelector('[data-preview]')
      const record=state[def.link].find(r=>r.id===Number(get('linkedId',0)))
      if(terrain){
        out.textContent='Brouillon foncier · Renseignez une référence justificative et au moins un champ du relevé. Le responsable complétera le dossier avant le visa.'
        return
      }
      if(verification&&approve)approve.disabled=true
      if(!record)return out.textContent='Sélectionnez la fiche à contrôler.'
      try{
        const result=(!verification&&stage==='approved'||stage==='archived')?{metrics:row.metrics,errors:[]}:
          caseTools.review(def,details(),{record,id:row?.id,state,nextDate:get('nextDate',1)||undefined,stage:stage==='review'?'approved':'review',today:today()})
        if(verification&&approve)approve.disabled=!!ownReview||!!result.errors.length
        if(canActivate)form.querySelector('[value=instant]').disabled=approve.disabled
        out.innerHTML=(verification&&stage==='approved'?'<strong>'+stageLabel(row)+'</strong>':'')+
          `<div class="case-stats">${metrics(Object.fromEntries(Object.entries(result.metrics||{}).filter(([k])=>!derived.has(k))))}</div>`+
          (result.errors.length?'<ul>'+result.errors.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>':'')
      }catch(e){out.textContent=e.message}
    }
    update()
    form.oninput=update
    window.logisPeopleEditor?.bind(form,def,row,originEx,read)
    if(def.id==='tenantDraft')bindLeaseDraft(form,row)
    if(def.id==='retentionReview')window.mountPurgeTarget?.(form,row,read)
    if(def.id==='documentPacket')window.mountDocumentPacket(form,row,read)
    if(['originalVault','originalLoan','originalReturn'].includes(def.id))window.mountOriginalRegister(form,row,read)
    const print=form.querySelector('[data-print]')
    if(print)print.onclick=()=>{
      const page=window.open('','_blank')
      if(!page)return toast('Autorisez les fenêtres pour imprimer la fiche.','error')
      const doc=page.document
      const line=(tag,text)=>{
        const element=doc.createElement(tag)
        element.textContent=text
        doc.body.append(element)
      }
      doc.title=def.title
      doc.body.style.cssText='font:14px/1.45 system-ui;margin:28px;overflow-wrap:anywhere'
      line('h1',def.title)
      line('h2',state.agency[0].name+' · Dossier n° '+row.id)
      line('p',stageLabel(row)+' · Données déclarées. Aucun titre ni acte officiel.')
      line('p',title(state[def.link].find(r=>r.id===row.linkedId),def.link))
      line('h3','Pièce ou copie de référence')
      line('p',row.evidence||'Non fournie')
      line('h3','Constats déclarés')
      for(const [key,label] of def.fields)line('div',label+' · '+(row.details[key]??'Non renseigné'))
      line('h3','Résultats enregistrés')
      for(const [k,v] of Object.entries(row.metrics||{}))line('div',k+' · '+v)
      line('h3','Observations et réserves')
      line('p',row.note||'Non renseignées')
      line('p','Visa interne · '+(row.approvedBy||'Non visé'))
      if(row.execution){
        line('h3','Exécution enregistrée')
        for(const text of executionLines(row.execution))line('div',text)
      }
      if(row.application){
        const {result,changes,at,actor,closed}=row.application
        line('h3',result.title)
        line('p',result.summary)
        for(const [k,v] of Object.entries(result.values))line('div',k+' · '+v)
        if(result.due)line('p','Échéance · '+result.due)
        line('p','Traitement interne par '+actor+' · '+fmtDate(at.slice(0,10)))
        for(const change of changes)line('div',change.kind+' n° '+change.id+' · '+Object.keys(change.values).join(', '))
        if(row.application.automation){
          line('h3',row.application.automation.register)
          for(const entry of row.application.automation.entries)
            line('p',Object.entries(entry).map(([k,v])=>['label','value'].includes(k)?v:k+' '+v).join(' · '))
        }
        if(closed)line('p','Clôture par '+closed.actor+' · '+closed.note)
      }
      page.print()
    }
    const key=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
    form.onsubmit=async event=>{
      event.preventDefault()
      const instant=event.submitter?.value==='instant'
      if(instant&&(!canActivate||approve.disabled))return
      const target=instant?'approved':event.submitter?.value
      if(!target||form.dataset.busy||row?.execution)return
      const msg=form.querySelector('[role=alert]')
      if(!get('linkedId',0))return msg.textContent='Choisissez une fiche liée.'
      if(target==='archived'&&!confirm('Archiver définitivement ce contrôle ?'))return
      form.dataset.busy='1'
      try{
        if(terrain){
          const result=await api('land-drafts',{method:'POST',headers:{'Idempotency-Key':key,'Content-Type':'application/json'},
            body:JSON.stringify({originEx,caseType:def.id,stage:'draft',linkedId:+get('linkedId',0),details:details(),
              evidence:get('evidence',1),nextDate:get('nextDate',1),note:get('note',1)})})
          if(!result?.id)throw Error('Transmission non confirmée. Réessayez sans fermer cette fiche.')
          if(form.isConnected){closeModal();toast('Brouillon n° '+result.id+' transmis à la direction')}
          return
        }
        const payload=read?(stage==='approved'?{closure:form.elements.closure.value}:{}):{originEx,linkedId:+get('linkedId',0),caseType:def.id,details:details(),
          evidence:get('evidence',1),assignee:get('assignee',1),reviewSector:get('reviewSector',1),nextDate:get('nextDate',1),note:get('note',1)}
        if(instant)payload.applyOnApproval=true
        await save('caseFiles',{...payload,stage:target,expectedRevision:row?.revision},row?.id,row&&!instant?null:key)
        closeModal()
        toast(instant?'Visa et activation enregistrés':stages[target])
      }catch(e){msg.textContent=e.message}
      finally{delete form.dataset.busy}
    }
  }
  window.openClientControl=(clientId,id)=>{
    const row=state.caseFiles?.find(c=>c.id===id&&c.linkedId===clientId&&['documentPacket','clientVerification'].includes(c.caseType))
    if(row)editor(caseTools.find(row.caseType),row)
  }
  window.openExistingCase=id=>{
    const row=state.caseFiles?.find(c=>c.id===id)
    if(row)editor(caseTools.find(row.caseType),row)
  }
  window.prepareLandDraft=(e,initial={})=>{
    const def=caseTools.find(e.caseType)
    if(def&&logisLandDraft(sessionUser,state.service,e,def.link))editor(def,null,{...initial,originEx:e.id},true)
  }
  window.newCaseFile=(id,initial)=>{
    const def=caseTools.find(id)
    if(def&&state.caseFiles&&canWrite('caseFiles'))editor(def,null,initial)
  }
  window.renderCaseFiles=()=>{
    const root=el('content'), rows=state.caseFiles
    if(!rows){root.textContent='Accès réservé à la direction sans restriction de dossier.';return}
    const sector=r=>String(r.reviewSector||r.details?.sector||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleUpperCase('fr')
    const sectors=[...new Set(rows.map(sector).filter(Boolean))].sort()
    const due=r=>r.nextDate&&r.nextDate<=today()&&['draft','review'].includes(r.stage)
    root.innerHTML=`<section class="panel stack case-center">
      <div class="case-stats"></div>
      ${canWrite('caseFiles')?`<div class="case-actions"><select aria-label="Contrôle à ouvrir" data-kind>${choices()}</select><button class="btn primary" data-new>Nouveau contrôle</button></div>`:''}
      <div class="case-actions"><input type="search" aria-label="Recherche de dossier" placeholder="Client, lot, référence, responsable…">
      <select data-sector aria-label="Secteur de validation"><option value="">Tous les secteurs</option>${sectors.map(v=>option(v,v)).join('')}</select>
      <select data-module aria-label="Module"><option value="">Tous les modules</option>${Object.entries(modules).map(([k,v])=>option(k,v)).join('')}</select>
      <select data-status aria-label="État"><option value="">Tous les états</option><option value="due">Échéances à traiter</option><option value="executed">Exécutés</option><option value="derived">Avec calculs liés</option>${Object.entries(stages).map(([k,v])=>option(k,v)).join('')}</select></div>
      ${canExport()?'<button class="btn" data-stats>Exporter les totaux anonymes des 25 modules</button>':''}
      <div data-list></div></section>`
    const q=s=>root.querySelector(s)
    if(q('[data-stats]'))q('[data-stats]').onclick=()=>{
      const scope=q('[data-sector]').value
      const selected=rows.filter(r=>!scope||sector(r)===scope)
      const csv=[['Module',...Object.values(stages)],...Object.entries(modules).map(([id,label])=>[
        label,...Object.keys(stages).map(stage=>selected.filter(r=>caseTools.find(r.caseType)?.module===Number(id)&&r.stage===stage).length)
      ])].map(row=>row.join(';')).join('\r\n')
      const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
      const a=document.createElement('a')
      a.download='totaux-controles-'+today()+'.csv'
      a.href=url
      a.click()
      setTimeout(()=>URL.revokeObjectURL(url),1000)
    }
    if(q('[data-new]'))q('[data-new]').onclick=()=>editor(caseTools.find(q('[data-kind]').value))
    function draw(){
      const filter=q('[data-status]').value, mod=+q('[data-module]').value
      const search=q('input').value.trim().toLowerCase()
      const scope=q('[data-sector]').value
      const selected=rows.filter(r=>!scope||sector(r)===scope)
      q('.case-stats').innerHTML=metrics({'En préparation':selected.filter(r=>r.stage==='draft').length,'Visas attendus':selected.filter(r=>r.stage==='review').length,'Échéances à traiter':selected.filter(due).length,'Dossiers visés':selected.filter(r=>r.stage==='approved').length})
      const cards=[]
      for(const r of selected.reverse()){
        const d=caseTools.find(r.caseType)
        if(!d || (mod&&d.module!==mod) || (filter==='due'?!due(r):filter==='executed'?!r.execution:filter==='derived'?!r.derivedMetrics?.length:filter&&r.stage!==filter))continue
        const name=title(state[d.link].find(v=>v.id===r.linkedId),d.link)
        if(![name,d.title,r.originEx,r.evidence,r.assignee,r.reviewSector,r.execution?.actor,...(r.derivedMetrics||[]),...Object.values(r.details),'#'+r.id].join(' ').toLowerCase().includes(search))continue
        cards.push(`<button type="button" class="case-card" data-id="${r.id}"><span><small>${esc(modules[d.module])} · #${r.id} ${esc(r.originEx||"")}</small><strong>${esc(d.title)}</strong>${esc(name)}</span><span>${stageLabel(r)}${r.execution?' · Exécuté':''}${r.derivedMetrics?.length?' · Calculs liés':''}<small>${esc(r.assignee||'')}${r.nextDate?' · '+fmtDate(r.nextDate):''}</small></span></button>`)
      }
      q('[data-list]').innerHTML=cards.join('')||'<p>Aucun dossier pour cette sélection.</p>'
    }
    q('[data-list]').onclick=e=>{
      const r=rows.find(x=>x.id===Number(e.target.closest('button')?.dataset.id))
      if(r)editor(caseTools.find(r.caseType),r)
    }
    q('input').oninput=draw
    q('[data-status]').onchange=draw
    q('[data-sector]').onchange=draw
    q('[data-module]').onchange=e=>{
      const first=sorted().find(d=>d.module===+e.target.value)
      if(first&&q('[data-kind]'))q('[data-kind]').value=first.id
      draw()
    }
    draw()
  }
})()
