// Fiches de contrôle internes, sans transmission à un portail externe.
;(()=>{
  const add=(root,tag,text,cls)=>{
    const el=document.createElement(tag)
    el.textContent=text
    if(cls)el.className=cls
    root.append(el)
    return el
  }
  window.mountCadastreActions=(target,rows,editor)=>{
    const box=document.createElement('details')
    target.before(box)
    const open=rows.filter(r=>r.stage!=='archived'&&(
      r.caseType==='cadRights'&&r.details?.restriction||logisCadastre.due(r,today())))
    add(box,'summary','Registre cadastral · '+open.length+' tâche(s) juridique(s) ou relance(s)')
    const actions=add(box,'div','','case-actions')
    if(canWrite('caseFiles'))for(const def of logisCases.filter(d=>d.id.startsWith('cad'))){
      const button=add(actions,'button',def.title.replace('Cadastre · ',''),'btn')
      button.type='button'
      button.onclick=()=>editor(def)
    }
    for(const row of open){
      const b=add(box,'button',['Lot #'+row.linkedId,row.details?.restriction||'Revue à renouveler',
        row.details?.lawyer||row.assignee,row.nextDate].filter(Boolean).join(' · '),'case-card')
      b.type='button'
      b.onclick=()=>editor(caseTools.find(row.caseType),row)
    }
  }
  window.mountCadastre=(form,kind,row,update)=>{
    const e=form.elements
    const select=e.linkedId
    const lots=new Map(state.lots.map(l=>[l.id,l]))
    const projects=new Map(state.developments.map(p=>[p.id,p]))
    for(const option of select.options){
      const lot=lots.get(+option.value),p=projects.get(lot?.developmentId)
      if(lot)option.textContent+=[lot.phaseCode,p?.city,p?.village,p?.reference||'Approbation à vérifier',p?.planVersion].filter(Boolean).map(v=>' · '+v).join('')
    }
    const note=document.createElement('section')
    note.className='stack'
    select.closest('fieldset').after(note)
    function refresh(){
      note.replaceChildren()
      const lot=lots.get(+select.value)
      if(!lot)return
      const ancestors=logisCadastre.lineage(lot,state)
      if(ancestors.length)add(note,'small','Ascendants · '+ancestors.map(n=>'#'+n).join(', '))
      for(const c of state.caseFiles||[]){
        if(c.linkedId!==lot.id||c.stage!=='approved'||c.caseType!=='cadAlias')continue
        const d=c.details
        add(note,'small',[d.former,d.plan,d.start+' → '+d.end].join(' · '))
      }
      for(const issue of logisCadastre.holds(lot,state.caseFiles,today()))add(note,'strong',issue)
      if(kind!=='cadQuery')return
      const fields=Object.fromEntries(caseTools.find(kind).fields.map(([key])=>[key,e[key].value.trim()]))
      const text=logisCadastre.query(fields)
      const preview=add(note,'textarea',text)
      preview.readOnly=true
      preview.rows=5
      preview.setAttribute('aria-label','Requête de repérage SIGFU')
      const copy=add(note,'button','Copier les critères SIGFU','btn')
      copy.type='button'
      copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(text);copy.textContent='Critères copiés'}
        catch{preview.select();copy.textContent='Sélection prête à copier manuellement'}
      }
      const portal=add(note,'a','Consulter le SIGFU dans un nouvel onglet')
      portal.href='https://sigfu.gouv.ci/parcelles'
      portal.target='_blank'
      portal.rel='noopener noreferrer'
    }
    const phase=e.phase
    let oldPhase=phase?.value,oldId=select.value
    if(phase&&kind==='cadQuery')phase.addEventListener('change',()=>{
      if(oldPhase===phase.value)return
      const keys=['block','blockMode','lot','section','parcel','result']
      if(keys.some(k=>e[k].value)&&!confirm('La tranche change. Effacer les critères dépendants et le résultat ?'))phase.value=oldPhase
      else for(const k of keys)e[k].value=''
      oldPhase=phase.value
      refresh()
      update()
    })
    select.addEventListener('change',()=>{
      if(oldId===select.value)return
      if(oldId&&!confirm('Changer de lot et effacer la saisie de ce contrôle ?'))select.value=oldId
      else{
        if(oldId)for(const input of form.querySelectorAll('fieldset input,fieldset select'))if(input!==select)input.value=''
        const l=lots.get(+select.value),p=projects.get(l?.developmentId)
        if(l&&kind==='cadQuery'){
          Object.entries({lot:l.number,phase:l.phaseCode,city:p?.city,project:p?.name,block:l.blockCode,
            blockMode:l.blockCode?'Numéroté':'Inconnu'}).forEach(([k,v])=>e[k].value=v||'')
          oldPhase=phase.value
        }
        oldId=select.value
      }
      refresh()
      update()
    })
    form.addEventListener('input',refresh)
    refresh()
  }
})()
