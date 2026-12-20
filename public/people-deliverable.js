// Une carte par destinataire et par finalité. Les préférences sont relues dans
// l’état courant, jamais déduites d’un numéro renseigné ou d’une notice acceptée.
;(()=>{
  const direct=new Set(['clientProfile','clientCompany','clientCorrection','clientCommunication','ownerPortfolio',
    'ownerStatement','ownerOriginals','buyerSearch','buyerBudget','buyerLoan','buyerComparison','tenantEvidence','tenantIncome','salesSelection'])
  const property=new Set(['unitAddress','unitAnnex','unitEquipment','unitSupply','unitSiteVisit','unitVacancy','chargeClosure'])
  const valid=row=>row?.stage==='approved'&&row.approvedBy&&row.approvedBy!==row.preparedBy
  const text=value=>String(value??'').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g,' ').trim().replace(/[\\;,]/g,'\\$&')
  function fold(line){
    // 75 octets, espace de continuation compris, sans couper un caractère UTF-8.
    let bytes=0,out=''
    for(const ch of line){
      const cp=ch.codePointAt(0),size=cp<128?1:cp<2048?2:cp<65536?3:4
      if(bytes+size>75){out+='\r\n ';bytes=1}
      out+=ch
      bytes+=size
    }
    return out
  }
  function phone(value){
    let tel=String(value||'').trim().replace(/[ ().-]/g,'')
    if(/^\d{10}$/.test(tel))tel='+225'+tel
    else if(/^225\d{10}$/.test(tel))tel='+'+tel
    else tel=tel.replace(/^00/,'+')
    return (tel.startsWith('+225')?/^\+225\d{10}$/:/^\+[1-9]\d{6,14}$/).test(tel)?tel:null
  }
  function target(file,s){
    if(s.contacts.includes(file))return {id:file.id}
    if(s.visits?.includes(file)){
      if(!['Planifiée','Effectuée'].includes(file.status))return
      return {id:file.clientId,purpose:file.type==='Visite commerciale'?'commercial':'notices'}
    }
    if(s.properties?.includes(file))return file.mergedInto?null:{id:file.ownerId,purpose:'notices'}
    const row=s.caseFiles.find(c=>c.id===file.id&&c.caseType===file.caseType&&c.linkedId===file.linkedId)
    if(!valid(row)||!row.details)return
    const {caseType:type,linkedId:id,details:d}=row
    if(type==='clientMainContact'){
      if(!['Avis contractuels','Prospection'].includes(d.purpose))return
      return {id:d.recipient,purpose:d.purpose==='Prospection'?'commercial':'notices',channel:d.channel}
    }
    if(type==='clientCommunication')return {id,channel:d.channel,purpose:d.notices==='Oui'?'notices':'commercial'}
    if(type==='buyerParcel'||type==='buyerSignatures')return d.decision==='Refusée'?null:{id:d.buyer,purpose:'commercial'}
    if(type==='tenantDraft'||type==='tenantApplication'){
      const app=type==='tenantDraft'?s.caseFiles.find(c=>c.id===d.application&&c.caseType==='tenantApplication'&&c.linkedId===id):row
      if(!valid(app)||!['En étude','Admise'].includes(app.details?.decision)||
        s.caseFiles.some(c=>c.caseType==='tenantWithdrawal'&&c.linkedId===id&&c.details?.file===app.id))return
      return {id:app.details.candidate,purpose:'notices'}
    }
    if(property.has(type))return {id:s.properties?.find(p=>p.id===id&&!p.mergedInto)?.ownerId,purpose:'notices'}
    if(type==='leaseNotice')return {id:s.leases?.find(l=>l.id===id)?.tenantId,purpose:'notices'}
    if(!direct.has(type)||d.paused==='Oui')return
    if(type==='clientProfile')return {id,purpose:d.purpose==='Visite d’achat'?'commercial':'notices'}
    if(type.startsWith('buyer')||type==='salesSelection')return {id,purpose:'commercial'}
    return {id,purpose:type.startsWith('client')?null:'notices'}
  }
  function make(file,s){
    if(!file||!Array.isArray(s?.contacts)||!Array.isArray(s.caseFiles))return null
    if(typeof window!=='undefined'&&(typeof canExport!=='function'||!canExport()||typeof sessionUser==='undefined'||
      !['manager','superadmin'].includes(sessionUser?.role)||sessionUser.restrictions?.some(x=>x!=='readOnly')))return null
    const dest=target(file,s)
    if(!Number.isSafeInteger(dest?.id)||dest.id<1)return null
    const c=s.contacts.find(x=>x.id===dest.id)
    if(!c||c.anonymizedAt||c.mergedInto||c.archivedAt||!text(c.name))return null
    const purpose=dest.purpose||(c.role==='Prospect'?'commercial':'notices')
    if(purpose==='commercial'&&s.caseFiles.some(x=>x.caseType==='buyerSearch'&&x.linkedId===c.id&&x.stage!=='archived'&&x.details?.paused==='Oui'))return null
    const date=typeof today==='function'?today():new Date().toISOString().slice(0,10)
    function allowed(channel){
      if(dest.channel&&dest.channel!==channel)return false
      const prefs=s.caseFiles.filter(x=>x.caseType==='clientCommunication'&&x.linkedId===c.id&&x.stage!=='archived'&&x.details?.channel===channel)
      return prefs.length>0&&prefs.every(p=>{
        const d=p.details
        return valid(p)&&d[purpose]==='Oui'&&typeof d.source==='string'&&d.source.trim()&&
          /^\d{4}-\d\d-\d\d$/.test(d.effective)&&Number.isFinite(Date.parse(d.effective))&&
          new Date(d.effective).toISOString().slice(0,10)===d.effective&&d.effective<=date
      })
    }
    const tel=allowed('Téléphone')&&phone(c.phone)
    const mail=allowed('Courriel')&&String(c.email||'').trim()
    const fields=[]
    if(tel)fields.push('TEL;TYPE=VOICE:'+tel)
    if(mail&&/^[^\s@,;:<>\\\x00-\x1f]+@[^\s@,;:<>\\\x00-\x1f]+\.[^\s@,;:<>\\\x00-\x1f]+$/.test(mail))fields.push('EMAIL;TYPE=INTERNET:'+text(mail))
    if(!fields.length)return null
    return ['BEGIN:VCARD','VERSION:3.0','FN:'+text(c.name),'N:'+text(c.name)+';;;;',...fields,
      'NOTE:Usage interne · '+(purpose==='commercial'?'Prospection':'Avis contractuels'),'END:VCARD',''].map(fold).join('\r\n')
  }
  globalThis.logisPeopleDeliverable={make}
})()

// Aide à la saisie des identifiants. Les numéros conservés dans les dossiers
// restent les clés originales, y compris en consultation des versions archivées.
;(()=>{
  const contacts={
    identityUnion:['secondary'],clientCompany:['representative','localContact'],clientMainContact:['recipient'],
    ownerProration:['previous','next'],ownerClaim:['person'],ownerTransfer:['seller','recipient'],
    ownerStatement:['recipient'],ownerDispute:['first','second'],mandateReferral:['agent'],buyerParcel:['buyer'],
    buyerSignatures:['buyer','joint','payer','agent'],tenantApplication:['candidate','occupant'],tenantEvidence:[],
    tenantGuarantee:['guarantor'],tenantReplacement:['former','incoming']
  }
  const refs={
    identitySplit:{unionId:'identityUnion'},buyerBudget:{prior:'buyerBudget'},
    buyerComparison:{first:'buyerParcel',second:'buyerParcel'},
    tenantComparison:{first:'tenantApplication',second:'tenantApplication'},
    tenantWithdrawal:{file:'tenantApplication'},tenantRetention:{file:'tenantApplication'},
    tenantDraft:{application:'tenantApplication'},mandateExclusivity:{property:'properties'},
    mandatePower:{target:'lots',lots:'lots'},mandateReferral:{prospect:'prospects'},
    ownerShares:{owners:'contacts'},ownerDelegation:{chain:'contacts',heirs:'contacts'},
    unitAnnex:{separateLease:'leases'},unitMerge:{second:'properties'},portfolioTransfer:{taskIds:'tasks'}
  }
  const plural={chain:' > ',heirs:', ',lots:', ',taskIds:', ',owners:' ; '}
  const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()
  const money=v=>Number.isFinite(v)?v.toLocaleString('fr-FR')+' FCFA':'Prix non renseigné'
  const desc=(...parts)=>parts.filter(Boolean).join(' · ')
  function element(tag,text,cls){
    const e=document.createElement(tag)
    if(text)e.textContent=text
    if(cls)e.className=cls
    if(tag==='button')e.type='button'
    return e
  }
  function bind(form,def,row,origin,read){
    if(![1,2,3,4,5,6,7,8].includes(def.module)&&!['leaseNotice','chargeClosure'].includes(def.id))return
    const box=form.querySelector('fieldset')
    const linked=box.querySelector('[name=linkedId]')
    const source=key=>Array.isArray(state[key])?state[key]:[]
    const find=(key,id)=>source(key).find(r=>r.id===Number(id))
    const person=id=>find('contacts',id)?.name||'Contact indisponible'
    const current=()=>find(def.link,linked.value)
    const field=k=>box.querySelector('[name="'+k+'"]')
    const data=k=>field(k)?.value
    const name=(kind,r)=>{
      if(!r)return 'Fiche indisponible'
      const prefix='#'+r.id+' · '
      if(kind==='contacts'||kind==='prospects')return prefix+desc(r.name,r.role||r.stage)
      if(kind==='lots')return prefix+desc(find('developments',r.developmentId)?.name,r.blockCode&&'Îlot '+r.blockCode,'Lot '+r.number,r.status)
      if(kind==='properties')return prefix+desc(r.name,r.city,r.type,person(r.ownerId))
      if(kind==='leases')return prefix+desc(person(r.tenantId),find('properties',r.propertyId)?.name,r.start+' → '+r.end)
      if(kind==='mandates')return prefix+desc(person(r.ownerId),find('properties',r.propertyId)?.name||'Mandat global',r.start+' → '+r.end)
      if(kind==='developments')return prefix+desc(r.name,r.city,r.village,person(r.ownerId))
      if(kind==='agency')return prefix+r.name
      const d=r.details||{}
      if(kind==='buyerParcel')return prefix+desc(name('lots',find('lots',r.linkedId)),d.decision)
      if(kind==='buyerBudget')return prefix+desc(d.project,money(d.price+d.fees),'frais inclus')
      if(kind==='tenantApplication')return prefix+desc(person(d.candidate),d.wanted,d.decision)
      if(kind==='identityUnion')return prefix+desc(person(r.linkedId),person(d.secondary))
      return prefix+desc(r.originEx,caseTools.find(r.caseType)?.title,r.assignee,r.reviewSector)
    }
    const summary=element('div',null,'full case-stats')
    summary.dataset.peopleContext=''
    linked.closest('label').after(summary)
    function describe(){
      summary.replaceChildren()
      const r=current()
      if(!r)return
      const add=(title,value)=>{
        const card=element('div')
        card.append(element('small',title),element('strong',value))
        summary.append(card)
      }
      if(def.link==='lots'){
        const project=find('developments',r.developmentId)
        add('Parcelle',name('lots',r))
        add('Situation',desc(project?.city,r.area+' m²',money(r.price),r.freeze||r.held||r.geoHold?'Suspension à vérifier':null))
        if(project)add('Propriétaire du programme',person(project.ownerId))
      }else if(def.link==='properties'){
        add('Propriétaire enregistré',desc('#'+r.ownerId,person(r.ownerId)))
        add('Bien',desc(r.name,r.type,r.area&&r.area+' m²',money(r.rent)+'/mois'))
      }else if(def.link==='contacts'){
        add('Client',name('contacts',r))
        if(def.id.startsWith('owner')){
          const properties=source('properties').filter(p=>p.ownerId===r.id&&!p.mergedInto)
          const projects=source('developments').filter(p=>p.ownerId===r.id)
          add('Rattachements actuels, hors calcul des parts',properties.length+' bien(s) · '+projects.length+' lotissement(s)')
        }
      }else if(['mandates','leases','developments'].includes(def.link)){
        add(def.link==='mandates'?'Périmètre du mandat':def.link==='leases'?'Contrat':'Programme',name(def.link,r))
      }
    }
    describe()
    linked.addEventListener('input',describe)
    const fields={...refs[def.id]}
    for(const k of contacts[def.id]||[])fields[k]='contacts'
    if(!row&&def.link!=='agency')fields.linkedId=def.link
    const eligible=(kind,r,k)=>{
      const owner=current()
      if(k==='linkedId')return true
      if(kind==='contacts')return !r.anonymizedAt&&!r.mergedInto
      if(kind==='properties'&&def.id==='mandateExclusivity')return owner&&(owner.propertyId?owner.propertyId===r.id:owner.ownerId===r.ownerId)
      if(kind==='properties'&&def.id==='unitMerge')return owner&&owner.id!==r.id&&owner.ownerId===r.ownerId&&fold(owner.address)===fold(r.address)&&!r.mergedInto
      if(kind==='leases')return r.propertyId!==owner?.id
      if(kind==='lots')return r.status!=='Inactif'
      if(kind==='prospects')return true
      if(kind==='tasks')return r.caseType!=='portfolioTransfer'&&['draft','review'].includes(r.stage)&&
        fold(r.assignee)===fold(data('from'))&&fold(r.reviewSector||r.details?.sector)===fold(data('sector'))
      if(r.stage!=='approved'||!owner)return false
      if(kind==='buyerParcel')return r.details.buyer===owner.id
      if(r.linkedId!==owner.id)return false
      if(kind==='identityUnion')return globalThis.identityDecisions(source('caseFiles')).some(x=>x.active&&x.union.id===r.id)
      if(kind==='buyerBudget')return !data('project')||r.details.project===data('project')
      if(kind==='tenantApplication'){
        const withdrawn=source('caseFiles').some(c=>c.caseType==='tenantWithdrawal'&&c.details.file===r.id&&
          (c.stage==='approved'||c.stage==='archived'&&c.approvedBy))
        if(def.id==='tenantRetention')return withdrawn||['Refusée','Désistement'].includes(r.details.decision)
        if(withdrawn)return false
        if(def.id==='tenantDraft')return r.details.decision==='Admise'&&(r.details.holdUntil||r.details.wanted)>=today()
        if(def.id==='tenantWithdrawal')return ['En étude','Admise'].includes(r.details.decision)
      }
      return true
    }
    for(const [k,kind] of Object.entries(fields)){
      const input=field(k)
      if(!input)continue
      if(!Array.isArray(state.caseFiles)&&!Array.isArray(state[kind])){
        // Les agents fonciers peuvent transmettre un relevé sans consulter les anciens dossiers.
        input.closest('label').append(element('small','Référence à compléter par la direction si elle est inconnue.'))
        continue
      }
      const list=()=>kind==='tasks'?source('caseFiles'):Array.isArray(state[kind])?source(kind):source('caseFiles').filter(c=>c.caseType===kind)
      const multiple=plural[k],shares=k==='owners'
      const group=element('div')
      group.style.cssText='display:grid;gap:6px;min-width:0;align-content:start'
      const label=input.closest('label')
      if(label.classList.contains('full'))group.className='full'
      label.before(group)
      group.append(label)
      const selected=element('small')
      selected.dataset.resolved=k
      group.append(selected)
      const tokens=()=>input.value.split(multiple?multiple.trim():'\n').map(v=>v.trim()).filter(Boolean)
      const refresh=()=>{
        selected.replaceChildren()
        if(k==='linkedId'||!input.value)return
        const records=list()
        for(const part of tokens()){
          const id=Number(part.split(':')[0])
          const r=records.find(x=>x.id===id)
          const item=element('div',r?name(kind,r):'N° '+id+' introuvable')
          if(shares)item.append(' · '+(part.split(':')[1]||'?')+' %')
          if(!read&&multiple){
            const del=element('button','Retirer','btn')
            del.style.cssText='width:auto;margin-left:5px;font-size:0.8rem'
            del.setAttribute('aria-label','Retirer le n° '+id)
            del.onclick=()=>set(tokens().filter(p=>p!==part).join(multiple))
            item.append(del)
          }
          selected.append(item)
        }
      }
      const set=v=>{
        input.value=v
        input.dispatchEvent(new Event('input',{bubbles:true}))
        input.dispatchEvent(new Event('change',{bubbles:true}))
      }
      refresh()
      input.addEventListener('input',refresh)
      if(read)continue
      const panel=element('details')
      panel.dataset.choose=k
      panel.style.cssText='min-width:0;overflow-wrap:anywhere'
      const open=element('summary',shares?'Ajouter un titulaire':multiple?'Ajouter à la liste':'Rechercher par nom ou référence')
      open.style.cssText='cursor:pointer;font-weight:600;font-size:.87rem;padding:7px 0;color:var(--studio-accent, #09665a)'
      const search=element('input')
      search.type='search'
      search.placeholder='Nom ou numéro…'
      search.setAttribute('aria-label','Rechercher · '+label.textContent.trim().split('\n')[0].slice(0,65))
      const matches=element('div')
      matches.style.cssText='display:grid;gap:4px;max-height:238px;overflow:auto;min-width:0'
      const status=element('small')
      status.setAttribute('role','status')
      const part=element('input'),proof=element('input')
      panel.append(open,search)
      if(shares){
        part.inputMode='decimal'
        part.placeholder='Quote-part (%)'
        proof.placeholder='Référence de la pièce'
        for(const e of [part,proof])e.setAttribute('aria-label',e.placeholder)
        panel.append(part,proof)
      }
      panel.append(status,matches)
      group.append(panel)
      const choose=r=>{
        let token=String(r.id)
        if(shares){
          const percent=part.value.trim(),ref=proof.value.trim()
          if(!/^\d{1,3}([,.]\d{1,2})?$/.test(percent)||!(Number(percent.replace(',','.'))>0&&Number(percent.replace(',','.'))<=100)||!ref||ref.includes(';')){
            status.textContent='Précisez une part entre 0,01 et 100 % et une référence sans point-virgule.'
            return
          }
          token+=':'+percent+':'+ref
        }
        const text=multiple?[...tokens(),token].join(multiple):token
        if(text.length>500){status.textContent='Liste trop longue. Vérifiez les références.';return}
        set(text)
        search.value=part.value=proof.value=''
        if(!multiple){panel.open=false;input.focus()}
        else{render();search.focus()}
      }
      function render(){
        if(!panel.open)return
        const q=fold(search.value)
        matches.replaceChildren()
        const chosen=multiple?new Set(tokens().map(t=>Number(t.split(':')[0]))):new Set()
        const results=[]
        for(const r of list()){
          if(chosen.has(r.id)||!eligible(kind,r,k))continue
          const title=name(kind,r)
          if(q&&!fold(title).includes(q))continue
          results.push([r,title])
          if(results.length>20)break
        }
        status.textContent=!results.length?'Aucune correspondance. Vérifiez la fiche liée et les dossiers visés.':results.length>20?'20 premiers résultats · précisez la recherche.':results.length+' résultat(s)'
        for(const [r,title] of results.slice(0,20)){
          const button=element('button',title,'btn')
          button.dataset.pick=r.id
          button.style.cssText='text-align:left;justify-content:flex-start;overflow-wrap:anywhere;white-space:normal'
          button.onclick=()=>choose(r)
          matches.append(button)
        }
      }
      panel.ontoggle=render
      panel.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')e.preventDefault()})
      box.addEventListener('input',render)
    }
  }
  globalThis.logisPeopleEditor={bind}
})()
