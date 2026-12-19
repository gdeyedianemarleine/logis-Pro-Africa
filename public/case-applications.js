// Un résultat interne reste distinct d'un paiement, d'une signature ou d'une décision administrative.
;(()=>{
  const eligible=r=>r?.originEx&&r.stage==='approved'&&!r.execution&&!['EX013','EX014','EX138','EX179','EX252','EX373'].includes(r.originEx)
  const labels={lots:'Lot',contacts:'Contact',properties:'Bien',tickets:'Intervention',landmark:'Repère',postalAddress:'Adresse postale',phone:'Téléphone',email:'Courriel',address:'Adresse',status:'Statut',freeze:'Gel',clientId:'Client',propertyId:'Bien',notes:'Notes',bedrooms:'Chambres',toilets:'Toilettes'}
  const values=obj=>'<dl>'+Object.entries(obj).map(([k,v])=>'<dt>'+esc(labels[k]||k)+'</dt><dd>'+esc(String(v))+'</dd>').join('')+'</dl>'
  const valueText=v=>v==null?'—':typeof v==='boolean'?(v?'Oui':'Non'):String(v)
  function register({automation,closed,reviews,at}){
    if(!automation)return ''
    const {entries,register}=automation
    const lines=entries.map(({label,value,...fields},index)=>{
      const correction=reviews?.[index]?.at(-1)
      const summary=Object.entries(fields).map(([key,v])=>esc(key)+' · '+esc(valueText(v))).join(' / ')
      return '<li data-book-line><b>'+esc(label)+'</b><strong>'+esc(valueText(value))+'</strong>'+
        (summary?'<small>'+summary+'</small>':'')+
        (correction?'<small>'+esc(correction.status)+' · '+esc(correction.actor)+' · '+esc(correction.note)+'</small>':'')+'</li>'
    })
    return '<section data-book><h4 data-book-title>'+esc(register)+'</h4>'+
      '<small>'+entries.length+' ligne(s) · '+(at?'Registre interne':'Aperçu')+'</small>'+
      '<ol>'+lines.join('')+'</ol>'+
      (at&&canExport()?'<button type="button" class="btn" data-book-export>Exporter les lignes CSV</button>':'')+
      (at&&!closed&&canWrite('caseFiles')?'<details><summary>Signaler ou résoudre un écart</summary>'+
       '<label>Ligne<select data-book-index>'+entries.map((r,i)=>'<option value="'+i+'">'+(i+1)+' · '+esc(r.label)+'</option>').join('')+'</select></label>'+
       '<label>Motif ou preuve de résolution<input data-book-note maxlength="500"></label>'+
       '<button class="btn" data-dispute type="button">Signaler un écart</button> '+
       '<button class="btn" data-resolve type="button">Résoudre l’écart</button></details>':'')+'</section>'
  }
  function exportLines(records){
    const items=[]
    const columns=new Set()
    for(const row of records){
      const {automation,reviews}=row.application||{}
      if(!automation)continue
      automation.entries.forEach(({label,value,...extra},i)=>{
        Object.keys(extra).forEach(k=>columns.add(k))
        const last=reviews?.[i]?.at(-1)
        items.push({head:[row.id,row.originEx,automation.register,i+1,label,value,last?.status||'',last?.note||''],extra})
      })
    }
    if(!items.length)throw Error('Aucun registre activé dans la sélection.')
    csv('registres-metier',[['Dossier','Activité','Registre','Ligne','Libellé','Valeur','Écart','Justification',...columns],
      ...items.map(({head,extra})=>[...head,...Array.from(columns,k=>Object.hasOwn(extra,k)?extra[k]:'')])])
  }
  function report(application){
    const {result,changes,actor,closed,at}=application
    return '<h3>'+esc(result.title)+'</h3><p>'+esc(result.summary)+'</p>'+values(result.values)+
      (result.due?'<p>Échéance · '+esc(result.due)+'</p>':'')+
      (changes.length?changes.map(c=>'<strong>'+esc(labels[c.kind]||c.kind)+' n° '+esc(String(c.id))+' · '+(c.action==='create'?'Création':'Modification')+'</strong>'+values(c.values)).join(''):application.automation?'':'<p>Résultat consigné dans le dossier uniquement.</p>')+register(application)+
      (application.activation?'<p>Registre activé par '+esc(application.activation.actor)+' · '+esc(new Date(application.activation.at).toLocaleString('fr-FR'))+'</p>':'')+
      (actor?'<p>Enregistré par '+esc(actor)+' · '+esc(new Date(at).toLocaleString('fr-FR'))+'</p>':'')+
      (closed?'<p>Suivi clôturé par '+esc(closed.actor)+' · '+esc(closed.note)+'</p>':'')
  }
  function download(name,type,data){
    const link=document.createElement('a')
    link.download=name
    link.href=URL.createObjectURL(new Blob([data],{type:type+';charset=utf-8'}))
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),10000)
  }
  function csv(name,table){
    const cell=v=>'"'+(typeof v==='number'?String(v):String(v??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""'))+'"'
    download(name+'.csv','text/csv','\ufeff'+table.map(l=>l.map(cell).join(';')).join('\r\n'))
  }
  async function permit(){
    if(!canExport())throw Error('Export interdit.')
    const user=sessionUser
    await api('export-check',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    if(user!==sessionUser)throw Error('Session modifiée.')
    return user
  }
  function deliverables(section,row){
    if(!row.application||row.stage!=='approved'||!canExport())return
    const buttons=document.createElement('div')
    buttons.className='act-links'
    section.append(buttons)
    const base=row.originEx+'-'+row.id
    function offer(label,service,format,geo=false){
      if(!service)return
      const lot=geo&&caseTools.find(row.caseType).link==='lots'
      if(!lot&&!service.make(row,state))return
      const b=document.createElement('button')
      b.type='button'
      b.className='btn'
      b.textContent=label
      buttons.append(b)
      b.onclick=async event=>{
        event.stopPropagation()
        const status=section.querySelector('[role=status]')
        b.disabled=true
        try{
          const user=await permit()
          const data=await api('state?photos=0')
          if(user!==sessionUser||!section.isConnected||!canExport())return
          if(lot)data.geo560=await api('geo560')
          if(user!==sessionUser||!section.isConnected||!canExport())return
          const fresh=data.caseFiles?.find(f=>f.id===row.id&&f.revision===row.revision)
          if(!fresh)throw Error('Dossier modifié. Actualisez la fiche.')
          const result=service.make(fresh,data)
          if(!result)throw Error(geo?'Aucun contour géoréférencé exploitable. Vérifiez le registre.':'Export indisponible. Vérifiez les droits et les données actuelles.')
          if(format==='csv')csv(base,result)
          if(format==='vcf')download(base+'.vcf','text/vcard',result)
          if(geo)download(base+'.geojson','application/geo+json',JSON.stringify(result))
          status.textContent='Export interne préparé.'
        }catch(err){status.textContent=err.message}
        finally{b.disabled=false}
      }
    }
    offer('Détail financier CSV',window.logisFinanceDeliverable,'csv')
    offer('Détail commercial CSV',window.logisSalesDeliverable,'csv')
    offer('Fiche contact vCard',window.logisPeopleDeliverable,'vcf')
    if(+row.originEx.slice(2)>=161&&+row.originEx.slice(2)<=280)
      offer('Contour associé GeoJSON',window.logisLandDeliverable,'geojson',true)
  }
  function bind(node,row){
    if(!row?.application&&!eligible(row))return
    const section=document.createElement('section')
    section.className='app-effect panel stack'
    node.append(section)
    const write=canWrite('caseFiles')&&row.stage==='approved'
    const app=row.application
    const resume=write&&app&&!app.closed&&!app.automation&&row.sourceAtVisa&&app.changes?.length===0&&
      ![26,27,57,127,312,314,383,388,389,390,395,441].includes(Number(row.originEx?.slice(2)))
    section.innerHTML=(app?'<article data-app-result>'+report(app)+'</article>'+
      (resume?'<button type="button" data-activate class="btn">Activer le registre de ce dossier antérieur</button>':'')+
      (write&&!app.closed?'<label>Décision de suivi<input data-app-note maxlength="500" placeholder="Référence et suite donnée"></label><button class="btn" data-app-close>Clôturer le suivi</button>':''):
      write?'<button class="btn" data-app-preview>Prévisualiser le traitement</button><div data-app-summary></div>':'')+
      '<small>Usage interne · Vérifiez les démarches externes séparément.</small><div role="status"></div>'
    const status=section.querySelector('[role=status]')
    const user=sessionUser
    let token,busy=false
    deliverables(section,row)
    section.onclick=async e=>{
      const b=e.target.closest('button')
      if(!b||busy||user!==sessionUser)return
      if(b.hasAttribute('data-book-export')){
        try{await permit();if(section.isConnected)exportLines([row])}catch(e){status.textContent=e.message}
        return
      }
      const review=b.hasAttribute('data-dispute')||b.hasAttribute('data-resolve')
      const action=b.hasAttribute('data-activate')?'activate':review?(b.hasAttribute('data-dispute')?'dispute':'resolve'):b.hasAttribute('data-app-close')?'close':b.hasAttribute('data-app-preview')?'preview':'apply'
      if(!review&&action!=='preview'&&!confirm((action==='activate'?'Recalculer et activer les contrôles sans modifier les fiches liées':action==='apply'?'Enregistrer le résultat et appliquer les modifications indiquées':'Clôturer le suivi')+' du dossier n° '+row.id+' ?'))return
      const alive=()=>user===sessionUser&&node.contains(section)&&el('dialog').open
      busy=true;b.disabled=true;writing++
      status.textContent='Vérification en cours…'
      try{
        const response=await api('case-applications/'+row.id,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action,expectedRevision:row.revision,confirmation:String(row.id),token,index:review?Number(section.querySelector('[data-book-index]').value):undefined,note:section.querySelector(review?'[data-book-note]':'[data-app-note]')?.value})})
        if(user!==sessionUser||!state)return
        if(action==='preview'){
          token=response.preview.token
          section.querySelector('[data-app-summary]').innerHTML=report(response.preview)+'<button data-app-confirm class="btn">Confirmer et enregistrer</button>'
          status.textContent='Aperçu sans écriture'
          return
        }
        const updated=await api('state?photos=0')
        if(user!==sessionUser||!state)return
        state=updated
        cacheCurrentState()
        render()
        if(alive())openExistingCase(row.id)
      }catch(err){status.textContent=err.message+(action!=='preview'?' Rechargez le dossier pour vérifier son état.':'')}
      finally{writing--;busy=false;b.disabled=false}
    }
  }
  function rows(){
    const codes=new Set(logisActivities.catalogue().map(e=>e.id))
    return (state.caseFiles||[]).filter(r=>codes.has(r.originEx)&&(r.application||eligible(r)))
  }
  const due=r=>r.application?.result.due||r.nextDate||''
  function phase(r,today){
    if(!r.application)return 'À traiter'
    if(r.application.closed||r.stage==='archived')return 'Clôturé'
    if(Object.values(r.application.reviews||{}).some(history=>history.at(-1).status==='En écart'))return 'En écart'
    return due(r)&&due(r)<today?'En retard':due(r)===today?'Aujourd’hui':'En suivi'
  }
  function shortcut(){
    const records=rows()
    if(!records.length)return ''
    const day=new Date().toISOString().slice(0,10)
    const active=records.map(r=>phase(r,day)).filter(p=>p!=='Clôturé')
    const disputed=active.filter(p=>p==='En écart').length
    const late=active.filter(p=>p==='En retard').length
    return '<button type="button" data-effects>Suivi après visa · '+active.length+' en cours'+(disputed?' · '+disputed+' en écart':'')+(late?' · '+late+' en retard':'')+'</button>'
  }
  function open(){
    const panel=modal('Traitements après visa','<section class="app-effect stack"><input type="search" aria-label="Rechercher un traitement" placeholder="Code, dossier, responsable, résultat…"><select aria-label="État du traitement"><option value="">Tous les dossiers</option><option>À traiter</option><option>En suivi</option><option>Aujourd’hui</option><option>En écart</option><option>En retard</option><option>Clôturé</option></select><button class="btn" data-books>Exporter les lignes des registres</button><button class="btn" data-ics>Ajouter les échéances à mon agenda (.ics)</button><button class="btn" data-csv>Exporter la sélection CSV</button><div role="status"></div><div class="act-list"></div></section>',740)
    const text=panel.querySelector('input'),select=panel.querySelector('select'),list=panel.querySelector('.act-list')
    const status=panel.querySelector('[role=status]')
    let lines=[]
    function refresh(){
      const today=new Date().toISOString().slice(0,10)
      const order=['En écart','En retard','Aujourd’hui','À traiter','En suivi','Clôturé']
      lines=rows().map(r=>{
        const a=r.application
        return [r.id,r.originEx,a?.result.title||caseTools.find(r.caseType).title,phase(r,today),due(r),
          r.assignee||a?.actor||r.preparedBy,a?.result.summary||'',a?.closed?.note||r.closure||'']
      }).filter(l=>(!select.value||select.value===l[3])&&l.join(' ').toLowerCase().includes(text.value.toLowerCase()))
        .sort((a,b)=>order.indexOf(a[3])-order.indexOf(b[3])||(a[4]||'9999').localeCompare(b[4]||'9999')||b[0]-a[0])
      status.textContent=lines.length+' dossier(s)'
      list.innerHTML=lines.map(l=>'<button class="btn" data-open="'+Number(l[0])+'">'+esc(l.slice(0,6).filter(Boolean).join(' · '))+'</button>').join('')
    }
    list.onclick=e=>{if(e.target.dataset.open)openExistingCase(Number(e.target.dataset.open))}
    text.oninput=select.onchange=refresh
    for(const b of panel.querySelectorAll('[data-csv],[data-ics],[data-books]')){
      b.onclick=async()=>{
        try{
          const user=await permit()
          if(!panel.contains(list))return
          refresh()
          if(b.hasAttribute('data-books')){
            const ids=new Set(lines.map(l=>l[0]))
            exportLines(rows().filter(r=>ids.has(r.id)))
          }else if(b.hasAttribute('data-ics')){
            const ids=new Set(lines.map(l=>l[0]))
            const calendar=logisFollowupCalendar.make(rows().filter(r=>ids.has(r.id)),user.agencyId)
            if(!calendar)throw Error('Aucune échéance ouverte dans cette sélection.')
            download('echeances.ics','text/calendar',calendar)
          }else csv('suivi-visas',[['Dossier','Activité','Objet','État','Échéance','Responsable ou opérateur','Résultat','Décision'],...lines])
        }catch(err){status.textContent=err.message}
      }
    }
    refresh()
  }
  window.logisApplications={bind,rows,open,shortcut}
})()
