// Assistant de location en quatre étapes. Le bien, le locataire, le bail et
// l’avance sont enregistrés ensemble. En cas de refus, rien n’est créé.
;(()=>{
  const steps=['Bien','Locataire','Bail','Validation']
  const residential=type=>globalThis.propertyLayout.residential.includes(type)
  const byId=(kind,id)=>state[kind].find(x=>x.id===Number(id))
  const people=role=>state.contacts.filter(c=>c.role===role).sort((a,b)=>a.name.localeCompare(b.name,'fr'))
  const count=(n,one,many=one+'s')=>n+' '+(n>1?many:one)
  const digits=value=>String(value||'').replace(/\D/g,'').slice(-10)
  let w

  function start(prefill={}){
    const property=prefill.propertyId&&byId('properties',prefill.propertyId)
    const begin=today()
    const tarifs=state.agency[0].tarifs||{}
    return {step:1,key:Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join(''),user:sessionUser,
      start:begin,end:rentMonths.yearEnd(begin),autoEnd:true,
      ownerId:property?String(property.ownerId):String(prefill.ownerId||''),propertyId:property?String(property.id):'',
      owner:{},property:{type:'Appartement',rooms:2,rent:tarifs.rent||''},
      tenantMode:prefill.tenantId||people('Locataire').length?'existing':'new',tenantId:String(prefill.tenantId||''),tenant:{idType:'CNI'},
      rent:'',dueDay:tarifs.dueDay??5,depositMonths:tarifs.depositMonths??2,advanceMonths:tarifs.advanceMonths??2,
      pay:true,payment:{date:begin,method:'Espèces',reference:''}}
  }
  const chosenProperty=()=>w.propertyId==='new'?w.property:byId('properties',w.propertyId)
  const amounts=()=>{
    const rent=Number(w.rent)||0
    return {rent,deposit:Math.round(rent*(Number(w.depositMonths)||0)),advance:Math.round(rent*(Number(w.advanceMonths)||0))}
  }
  const advanceList=()=>rentMonths.advance({start:w.start,end:w.end,...amounts()})
  const monthsText=list=>list.map(a=>fmtMonth(a.month)).join(', ')
  const input=(path,label,value,attrs='')=>`<label>${label}<input data-w="${path}" value="${esc(value??'')}" ${attrs}></label>`
  const canPay=()=>canWrite('payments')&&!!state.agency[0]?.phone?.trim()

  function propertyStep(){
    const free=rentMonths.freeProperties(state,{start:w.start,end:w.end})
    const stock=new Map()
    for(const p of free)stock.set(p.ownerId,(stock.get(p.ownerId)||0)+1)
    const owners=people('Propriétaire').sort((a,b)=>(stock.get(b.id)||0)-(stock.get(a.id)||0))
    const mine=free.filter(p=>String(p.ownerId)===w.ownerId)
    if(w.propertyId&&w.propertyId!=='new'&&!mine.some(p=>String(p.id)===w.propertyId))w.propertyId=''
    const known=w.ownerId&&w.ownerId!=='new'
    if(w.ownerId==='new'&&canWrite('properties'))w.propertyId='new'
    const others=known?state.properties.filter(p=>!p.mergedInto&&String(p.ownerId)===w.ownerId).length-mine.length:0
    const p=w.property,layout=globalThis.propertyLayout,fixed=layout.preset(p.type).rooms
    return `<div class="lp-grid-2">
        ${input('start','Date d’entrée',w.start,'type="date" required')}
        ${input('end','Fin du bail',w.end,'type="date" required min="'+esc(w.start)+'"')}
      </div>
      <label>Propriétaire<select data-w="ownerId" data-redraw required><option value="">Choisir un propriétaire…</option>
        ${owners.map(o=>`<option value="${o.id}" ${String(o.id)===w.ownerId?'selected':''}>${esc(o.name)} · ${stock.get(o.id)?count(stock.get(o.id),'bien libre','biens libres'):'aucun bien libre'}</option>`).join('')}
        ${canWrite('contacts')&&canWrite('properties')?`<option value="new" ${w.ownerId==='new'?'selected':''}>+ Nouveau propriétaire</option>`:''}</select></label>
      ${w.ownerId==='new'?`<fieldset><legend>Nouveau propriétaire</legend><div class="lp-grid-2">
        ${input('owner.name','Nom complet ou raison sociale',w.owner.name,'required maxlength="200"')}
        ${input('owner.phone','Téléphone',w.owner.phone,'type="tel" required')}</div></fieldset>`:''}
      ${known?`<fieldset class="loc-choices"><legend>Biens non loués de ${esc(byId('contacts',w.ownerId)?.name||'')}</legend>
        ${mine.map(x=>`<label class="loc-choice"><input type="radio" name="loc-property" data-w="propertyId" data-redraw value="${x.id}" ${String(x.id)===w.propertyId?'checked':''}>
          <span><b>${esc(x.name)}</b><small>${esc([x.type,x.address,x.city].filter(Boolean).join(' · '))}</small></span><strong>${money(x.rent)}</strong></label>`).join('')||'<p>Aucun bien libre sur cette période.</p>'}
        ${canWrite('properties')?`<label class="loc-choice"><input type="radio" name="loc-property" data-w="propertyId" data-redraw value="new" ${w.propertyId==='new'?'checked':''}>
          <span><b>+ Nouveau bien</b><small>L’ajouter pour ce propriétaire et le louer</small></span></label>`:''}
        ${others>0?`<small>${count(others,'autre bien')} non proposé${others>1?'s':''} · déjà loué${others>1?'s':''} ou fiche regroupée à séparer.</small>`:''}</fieldset>`:''}
      ${w.propertyId==='new'?`<fieldset><legend>Nouveau bien</legend><div class="lp-grid-2">
        ${input('property.name','Nom ou désignation',p.name,'required maxlength="200" placeholder="Ex : Villa Riviera 3"')}
        <label>Type<select data-w="property.type" data-redraw>${layout.types.map(t=>`<option ${t===p.type?'selected':''}>${esc(t)}</option>`).join('')}</select></label>
        ${input('property.city','Commune ou ville',p.city,'required list="loc-cities" autocomplete="off"')}
        ${input('property.address','Adresse',p.address,'required')}
        ${input('property.rooms','Pièces principales',fixed??Math.max(Number(p.rooms)||0,layout.minimum(p.type)),`type="number" min="${layout.minimum(p.type)}" step="1" required ${fixed?'readonly':''}`)}
        ${input('property.rent','Loyer mensuel (FCFA)',p.rent,'type="number" min="1" step="1" inputmode="numeric" required')}
        </div><datalist id="loc-cities">${cities().map(c=>`<option value="${esc(c)}">`).join('')}</datalist></fieldset>`:''}`
  }
  let cityList
  function cities(){
    if(cityList)return cityList
    const names=new Set()
    for(const towns of Object.values(window.ciGeo?.regions||{}))for(const [town,data] of Object.entries(towns||{})){
      names.add(town)
      for(const c of data?.communes||[])names.add(c)
    }
    return cityList=[...names].sort((a,b)=>a.localeCompare(b,'fr'))
  }
  function tenantStep(){
    const t=w.tenant,rows=people('Locataire')
    const conflict=id=>leaseOccupancy.conflict(state,{tenantId:id,start:w.start,end:w.end})
    const choice=(value,label)=>`<label class="loc-choice"><input type="radio" name="loc-tenant" data-w="tenantMode" data-redraw value="${value}" ${w.tenantMode===value?'checked':''}><span><b>${label}</b></span></label>`
    const face=(key,label)=>`<div class="loc-face">${t[key]?`<img src="${esc(t[key])}" alt="${label}">`:`<span>${icon('camera',22)}${label}</span>`}
      <button type="button" class="btn" data-face="${key}">${t[key]?'Remplacer':'Ajouter'} le ${label.toLowerCase()}</button>
      ${t[key]?`<button type="button" class="btn" data-clear="${key}">Retirer</button>`:''}</div>`
    return `<div class="loc-pair">${rows.length?choice('existing','Locataire déjà enregistré'):''}${canWrite('contacts')?choice('new','Nouveau locataire'):''}</div>
      ${w.tenantMode==='existing'?`<label>Locataire<select data-w="tenantId" required><option value="">Choisir un locataire…</option>
        ${rows.map(c=>{const l=conflict(c.id);return `<option value="${c.id}" ${String(c.id)===w.tenantId?'selected':''} ${l?'disabled':''}>${esc(c.name)} · ${esc(c.phone)}${l?' · déjà locataire de '+esc(byId('properties',l.propertyId)?.name||'un autre bien'):''}</option>`}).join('')}</select></label>`:
      `<div class="lp-grid-2">
        ${input('tenant.lastName','Nom de famille',t.lastName,'required maxlength="100" autocomplete="off"')}
        ${input('tenant.firstName','Prénom(s)',t.firstName,'maxlength="100" autocomplete="off"')}
        ${input('tenant.phone','Téléphone',t.phone,'type="tel" required')}
        ${input('tenant.email','E-mail (facultatif)',t.email,'type="email"')}
        <label>Pièce d’identité<select data-w="tenant.idType">${logisIdTypes.options(t.idType)}</select></label>
        ${input('tenant.idNumber','Numéro de la pièce',t.idNumber,'maxlength="80" autocomplete="off"')}
        ${input('tenant.idExpiry','Date d’expiration (facultatif)',t.idExpiry,'type="date"')}
      </div><p class="loc-dup" role="status" hidden></p>
      ${allows('scanner')?`<div class="lp-grid-2">${face('idFrontImage','Recto')}${face('idBackImage','Verso')}</div>
        <small>Photo ou image JPEG, PNG, WebP. Vous pourrez compléter la pièce plus tard depuis la fiche du locataire.</small>`:''}`}`
  }
  function leaseStep(){
    const property=chosenProperty(),capped=residential(property?.type)
    return `<div class="lp-grid-2">
        ${input('rent','Loyer mensuel (FCFA)',w.rent,'type="number" min="1" step="1" inputmode="numeric" required')}
        ${input('dueDay','Jour d’échéance (1 à 28)',w.dueDay,'type="number" min="1" max="28" step="1" required')}
        ${input('advanceMonths','Mois payés d’avance',w.advanceMonths,`type="number" min="0" max="${capped?2:12}" step="1" required`)}
        ${input('depositMonths','Caution (en mois de loyer)',w.depositMonths,`type="number" min="0" max="${capped?2:12}" step="0.5" required`)}
      </div>
      <div class="lp-sim-result" data-terms aria-live="polite"></div>
      <label>Clauses particulières (facultatif)<textarea data-w="notes" rows="2" maxlength="2000">${esc(w.notes||'')}</textarea></label>`
  }
  const row=(label,value)=>`<div class="lp-sim-row"><span>${label}</span><strong>${value}</strong></div>`
  function terms(){
    const {rent,deposit,advance}=amounts(),list=advanceList()
    return row('Loyers payés d’avance'+(list.length?' · '+esc(monthsText(list)):''),money(advance))+row('Caution',money(deposit))+
      row('Total à l’entrée',money(advance+deposit))+
      (list.length&&rent?row('Prochain loyer à encaisser',(next=>next?esc(fmtMonth(next)):'Aucun')(rentMonths.months({start:w.start,end:w.end})[list.length])):'')
  }
  function reviewStep(){
    const property=chosenProperty(),list=advanceList()
    const owner=w.ownerId==='new'?w.owner:byId('contacts',w.ownerId)
    const tenant=w.tenantMode==='new'?{...w.tenant,name:tenantName()}:byId('contacts',w.tenantId)
    const fresh=yes=>yes?' <small>(nouvelle fiche)</small>':''
    return `<div class="lp-sim-result">
        ${row('Propriétaire',esc(owner?.name||'—')+fresh(w.ownerId==='new'))}
        ${row('Bien',esc([property?.name,property?.type,property?.city].filter(Boolean).join(' · '))+fresh(w.propertyId==='new'))}
        ${row('Locataire',esc(tenant?.name||'—')+fresh(w.tenantMode==='new'))}
        ${row('Période',fmtDate(w.start)+' au '+fmtDate(w.end))}
        ${row('Loyer mensuel',money(amounts().rent)+' · le '+esc(w.dueDay))}
        ${terms()}
      </div>
      ${list.length&&canPay()?`<label class="loc-choice"><input type="checkbox" data-w="pay" data-redraw ${w.pay?'checked':''}>
        <span><b>Encaisser maintenant l’avance</b><small>${count(list.length,'reçu')} · ${esc(monthsText(list))}</small></span><strong>${money(amounts().advance)}</strong></label>
        ${w.pay?`<div class="lp-grid-2">
          ${input('payment.date','Date de paiement',w.payment.date,'type="date" required max="'+today()+'"')}
          <label>Mode de paiement<select data-w="payment.method">${['Espèces','Virement','Chèque'].map(m=>`<option ${m===w.payment.method?'selected':''}>${m}</option>`).join('')}</select></label>
          ${input('payment.reference','Référence du règlement',w.payment.reference,'maxlength="80" placeholder="Facultatif pour les espèces"')}</div>`:''}`:
        list.length?'<small>L’avance pourra être encaissée depuis la fiche du bail.</small>':''}
      <small>La caution s’enregistre séparément, avec son propre justificatif.</small>`
  }
  const tenantName=()=>[w.tenant.firstName,w.tenant.lastName].map(v=>String(v||'').trim()).filter(Boolean).join(' ')

  function sync(form){
    for(const field of form.querySelectorAll('[data-w]')){
      if(field.type==='radio'&&!field.checked)continue
      const path=field.dataset.w.split('.'),key=path.pop()
      const target=path.length?w[path[0]]:w
      target[key]=field.type==='checkbox'?field.checked:field.value
    }
  }
  function draw(message=''){
    const view=[propertyStep,tenantStep,leaseStep,reviewStep][w.step-1]()
    const box=modal('Nouvelle location',`<form class="stack loc-form" novalidate>
      <ol class="loc-steps">${steps.map((name,i)=>`<li ${i+1===w.step?'aria-current="step"':''} class="${i+1<w.step?'done':''}"><span>${i+1<w.step?'✓':i+1}</span>${name}</li>`).join('')}</ol>
      ${view}
      <div role="alert" class="loc-error" ${message?'':'hidden'}>${esc(message)}</div>
      <div class="loc-actions"><button type="button" class="btn" data-back>${w.step>1?'Précédent':'Annuler'}</button>
        <button type="submit" class="btn primary">${w.step<4?'Continuer':'Créer la location'}</button></div></form>`,680)
    const form=box.querySelector('form'),alert=form.querySelector('.loc-error')
    const current=w
    const fail=text=>{alert.textContent=text;alert.hidden=false;alert.scrollIntoView({block:'nearest'})}
    const live=()=>{
      const target=form.querySelector('[data-terms]')
      if(target)target.innerHTML=terms()
      const note=form.querySelector('.loc-dup')
      if(note){
        const phone=digits(w.tenant.phone)
        const same=phone.length>=8&&state.contacts.find(c=>digits(c.phone)===phone)
        note.hidden=!same
        if(same){
          const usable=same.role==='Locataire'&&!leaseOccupancy.conflict(state,{tenantId:same.id,start:w.start,end:w.end})
          note.innerHTML=`Ce numéro appartient déjà à ${esc(same.name)} (${esc(same.role)}). ${usable?'<button type="button" class="btn">Utiliser cette fiche</button>':''}`
          const use=note.querySelector('button')
          if(use)use.onclick=()=>{w.tenantMode='existing';w.tenantId=String(same.id);draw()}
        }
      }
    }
    form.addEventListener('input',()=>{sync(form);alert.hidden=true;live()})
    form.addEventListener('change',e=>{
      sync(form)
      const key=e.target.dataset.w
      if(key==='end')w.autoEnd=false
      if(key==='start'&&w.start&&w.autoEnd)w.end=rentMonths.yearEnd(w.start)
      if(key==='ownerId')w.propertyId=w.ownerId==='new'?'new':''
      if(key==='propertyId'||key==='ownerId')w.rent=''
      if(e.target.hasAttribute('data-redraw')||key==='start'||key==='end'){
        const selector='[data-w="'+key+'"]'+(e.target.type==='radio'?'[value="'+e.target.value+'"]':'')
        draw()
        el('modalBody').querySelector(selector)?.focus()
      }
    })
    form.querySelector('[data-back]').onclick=()=>{
      if(w.step===1)return closeModal()
      sync(form)
      w.step--
      draw()
    }
    for(const b of form.querySelectorAll('[data-face]'))b.onclick=()=>logisIdentityFaces.pick(image=>{
      if(w!==current||sessionUser!==w.user||!form.isConnected)return
      sync(form)
      w.tenant[b.dataset.face]=image
      draw()
    })
    for(const b of form.querySelectorAll('[data-clear]'))b.onclick=()=>{sync(form);delete w.tenant[b.dataset.clear];draw()}
    form.onsubmit=e=>{
      e.preventDefault()
      sync(form)
      const invalid=form.querySelector(':invalid:not(fieldset)')
      if(invalid){
        const label=invalid.closest('label')?.firstChild?.textContent.trim()||'Ce champ'
        invalid.focus()
        return fail(label+' · '+invalid.validationMessage)
      }
      const problem=check()
      if(problem)return fail(problem)
      if(w.step===4)return submit(form,fail)
      if(w.step===1){
        const {rent}=chosenProperty()
        if(!w.rent||w.rent===w.baseRent)w.rent=rent
        w.baseRent=rent
      }
      w.step++
      draw()
    }
    live()
  }
  function check(){
    if(w.step===1){
      if(w.end<=w.start)return 'La fin du bail doit suivre la date d’entrée.'
      if(!w.propertyId)return 'Choisissez un bien libre ou ajoutez un nouveau bien.'
    }
    if(w.step===2&&w.tenantMode==='existing'){
      const other=leaseOccupancy.conflict(state,{tenantId:Number(w.tenantId),start:w.start,end:w.end})
      if(other)return 'Ce locataire a déjà un bail du '+fmtDate(other.start)+' au '+fmtDate(other.end)+'.'
    }
    if(w.step===2&&w.tenantMode==='new'&&w.tenant.idFrontImage&&w.tenant.idFrontImage===w.tenant.idBackImage)
      return 'Le recto et le verso sont identiques. Remplacez l’une des deux images.'
    return ''
  }
  function payload(){
    const trim=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='string'?v.trim():v]).filter(([,v])=>v!==''&&v!=null))
    const {rent,deposit,advance}=amounts(),list=advanceList()
    const data={
      property:w.propertyId==='new'?propertyRow():{id:Number(w.propertyId)},
      tenant:w.tenantMode==='new'?trim({...w.tenant,name:tenantName()}):{id:Number(w.tenantId)},
      lease:trim({start:w.start,end:w.end,rent,deposit,advance,dueDay:Number(w.dueDay),notes:w.notes})
    }
    if(w.propertyId==='new')data.owner=w.ownerId==='new'?trim(w.owner):{id:Number(w.ownerId)}
    if(w.pay&&list.length&&canPay())data.payment={...trim(w.payment),reference:w.payment.reference.trim(),amount:advance,
      allocations:list.map(a=>({month:a.month,applied:a.amount}))}
    return data
    function propertyRow(){
      const layout=globalThis.propertyLayout,{type}=w.property
      const row={...trim(w.property),rent:Number(w.property.rent),rooms:Number(w.property.rooms),...layout.preset(type)}
      return layout.normalize(row)
    }
  }
  async function submit(form,fail){
    const button=form.querySelector('[type=submit]')
    if(button.disabled)return
    const current=w
    button.disabled=true
    button.textContent='Création en cours…'
    writing++
    try{
      const result=await api('rentals',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':w.key},body:JSON.stringify(payload())})
      if(sessionUser!==current.user||!state)return
      if(!result?.lease?.id)throw Error('Réponse incomplète. Réessayez dans cette fenêtre.')
      try{state=await api('state?photos=0');cacheCurrentState()}
      catch{toast('Location enregistrée. Actualisation différée.','error')}
      if(sessionUser!==current.user||!state)return
      render()
      done(result)
    }catch(err){
      button.disabled=false
      button.textContent='Créer la location'
      fail(err.network?'Connexion interrompue. Réessayez dans cette fenêtre, la location ne sera pas créée deux fois.':err.message)
    }finally{writing--}
  }
  function done({property,tenant,lease,payments}){
    const box=modal('Location enregistrée',`<div class="stack loc-done">
      <p><strong>${esc(tenant.name)}</strong> loue <strong>${esc(property.name)}</strong> du ${fmtDate(lease.start)} au ${fmtDate(lease.end)}.</p>
      ${payments.length?`<p>${count(payments.length,'mois encaissé','mois encaissés')} d’avance · ${esc(payments.map(p=>fmtMonth(p.month)).join(', '))}.</p>`:''}
      <div class="loc-next">
        <button type="button" class="btn primary" data-do="contract">${icon('file',17)} Ouvrir le contrat</button>
        ${payments.length?`<button type="button" class="btn" data-do="receipts">${icon('receipt',17)} Voir ${payments.length>1?'les reçus':'le reçu'}</button>`:
          canWrite('payments')?`<button type="button" class="btn" data-do="collect">${icon('wallet',17)} Encaisser un loyer</button>`:''}
        ${lease.deposit>0&&canWrite('deposits')?`<button type="button" class="btn" data-do="deposit">${icon('shield',17)} Enregistrer la caution</button>`:''}
        <button type="button" class="btn" data-do="close">Terminer</button>
      </div></div>`,520)
    const actions={contract:()=>printContract('leases',lease.id),receipts:()=>showReceipt(payments[0].id,payments[0],payments),
      collect:()=>collect(lease.id),deposit:()=>openDeposit(lease.id),close:closeModal}
    for(const b of box.querySelectorAll('[data-do]'))b.onclick=actions[b.dataset.do]
  }
  window.openRentalWizard=(prefill={})=>{
    if(!state||state.transactionOnly||!canWrite('leases'))return
    if(navigator.onLine===false)return toast('Une connexion est nécessaire pour créer une location.','error')
    w=start(typeof prefill==='object'&&prefill||{})
    draw()
  }
})()
