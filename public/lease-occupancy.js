// Vue logique. Les identifiants des contacts, des contrats et des reçus restent immuables.
;(()=>{
  function decisions(files){
    const splits=new Map()
    for(const c of files)if(c.caseType==='identitySplit'&&(c.stage==='approved'||(c.stage==='archived'&&c.approvedBy)))
      splits.set(c.details.unionId,c)
    return files.filter(c=>c.caseType==='identityUnion'&&(c.stage==='approved'||(c.stage==='archived'&&c.approvedBy)))
      .map(c=>({union:c,split:splits.get(c.id),active:c.stage==='approved'&&!splits.has(c.id)}))
  }
  globalThis.identityDecisions=decisions

  // Un rapprochement visé conserve les deux identifiants dans les pièces historiques.
  function tenantIndex(files=[]){
    const pairs=new Map()
    for(const {union,active} of decisions(files))if(active)
      pairs.set(union.details.secondary,union.linkedId)
    return id=>pairs.get(id)??id
  }
  function conflict({leases=[],caseFiles},candidate){
    const tenant=tenantIndex(caseFiles)
    return leases.find(l=>l.id!==candidate.id&&tenant(l.tenantId)===tenant(candidate.tenantId)&&
      l.start<=candidate.end&&l.end>=candidate.start)
  }
  function overlap(rows,key){
    const last=new Map()
    for(const row of [...rows].sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0)){
      const id=key(row)
      const previous=last.get(id)
      if(previous&&previous.end>=row.start)return [previous,row]
      last.set(id,row)
    }
  }
  function bind(form,id,fixedTenant){
    const fields=form.elements
    const warning=document.createElement('p')
    warning.className='g-wide g-hint'
    warning.setAttribute('aria-live','polite')
    warning.dataset.occupancy=''
    fields.end.closest('label').after(warning)
    const update=()=>{
      const start=fields.start.value,end=fields.end.value||start
      const tenantId=fixedTenant||Number(fields.tenantId.value)
      const other=start&&end>=start&&tenantId&&conflict(state,{id,tenantId,start,end})
      const name=other&&state.properties.find(p=>p.id===other.propertyId)?.name
      const message=other?'Un seul bien par locataire à la fois. Bail n° '+other.id+
        (name?' · '+name:'')+' du '+fmtDate(other.start)+' au '+fmtDate(other.end)+' inclus. Modifiez les dates ou le locataire.':''
      warning.textContent=message
      warning.hidden=!message
      fields.end.setCustomValidity(message)
    }
    form.addEventListener('input',update)
    form.addEventListener('change',update)
    form.addEventListener('submit',event=>{
      update()
      if(!fields.end.validity.customError)return
      event.preventDefault()
      event.stopImmediatePropagation()
      fields.end.reportValidity()
    },true)
    update()
  }
  globalThis.leaseOccupancy={tenantIndex,conflict,overlap,bind}
})()
