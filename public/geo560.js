// Registre privé. Les brouillons de levé ne valent jamais réservation.
;(()=>{
  const tabs={decision:'Décision',refs:'Références',checks:'Droits & services',map:'Carte & GPS',topo:'Topographie',files:'Pièces & imports'}
  const format=v=>new Date(v).toLocaleDateString('fr-FR',{timeZone:'Africa/Abidjan'})
  const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
  const label=(l,s)=>[s.developments.find(p=>p.id===l.developmentId)?.city,s.developments.find(p=>p.id===l.developmentId)?.name,
    l.phaseCode,l.blockCode?'Îlot '+l.blockCode:'','Lot '+l.number,'N° '+l.id].filter(Boolean).join(' · ')
  function metrics(s){
    const active=s.lots.filter(l=>l.status!=='Inactif').map(l=>s.status[l.id])
    const marked=active.filter(x=>x.contour),approved=marked.filter(x=>x.state==='Visé')
    const requests=geochecks.requests(s)
    const waiting=requests.filter(r=>!r.response),answered=requests.filter(r=>r.response)
    const avg=answered.reduce((n,r)=>n+days(r.request.data.date,r.response.data.date),0)/answered.length
    const age=waiting.reduce((n,r)=>Math.max(n,days(r.request.data.date,s.today)),0)
    return [['Lots actifs',active.length],['Sans tracé',active.length-marked.length],['Indicatifs',marked.length-approved.length],
      ['Contours visés',approved.length],['En attente',waiting.length+' · '+(waiting.length?age+' j max.':'—')],
      ['Réponses · délai moyen',answered.length+' · '+(answered.length?avg.toLocaleString('fr-FR',{maximumFractionDigits:1})+' j':'—')]]
  }
  function decision(ctx){
    const {lot,status,records,root,esc,plans}=ctx,s=status[lot.id],snapshot=plans[lot.developmentId]
    const history=records.filter(r=>r.kind==='files'&&r.data.lotIds?r.data.lotIds.includes(lot.id):r.lotId===lot.id).reverse()
    const actions={hold:'Ouvrir une opposition',release:'Lever une opposition',approve:'Viser en interne',suspend:'Suspendre',
      snapshot:'Conserver un état du plan',withdraw:'Suivre un retrait externe',proposal:'Proposition concurrente',resolve:'Arbitrer le tracé'}
    const operations=[s.hold?'release':'hold','suspend','snapshot','withdraw',...(!s.issues.length&&s.state!=='Non instruit'?['approve']:[])]
    root.innerHTML=`<div class="geo-grid"><section class="geo-card"><h3>Commercialisation · ${esc(s.state)}</h3>
      ${s.issues.length?'<ul>'+s.issues.map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul>':s.state==='Non instruit'?
        '<p>Commencez par les références. Les contrôles historiques restent applicables. Dès la première instruction, le registre exige un visa avant commercialisation.</p>':
        '<p>Les vérifications du registre sont à jour. Le mandat et la disponibilité restent contrôlés au moment de l’engagement.</p>'}
      <p class="geo-note">Un visa interne ne prouve ni la propriété ni la conformité cadastrale officielle. Les retraits externes sont à effectuer auprès de chaque diffuseur.</p>
      ${snapshot?`<h4>Évolution depuis le ${format(snapshot.at)} · ${esc(snapshot.version)}</h4>${snapshot.changes.map(c=>'<p>'+esc(c.join(' · '))+'</p>').join('')||'Aucune modification des lots observée.'}`:''}
      ${s.pending.length?'<button type="button" data-arbitrate>Comparer dans Carte & GPS</button>':''}
      ${s.pending.map(p=>`<details><summary>Comparer le tracé n° ${p.id}</summary><p>Actuel · ${esc(JSON.stringify(geomap.contour(ctx)))}</p><p>Proposé · ${esc(JSON.stringify(p.data.proposal.contour))}</p></details>`).join('')}
      </section>
      ${ctx.writable?`<form class="geo-card"><h3>Consigner une décision</h3><label>Opération<select name="action">${operations.map(a=>'<option value="'+a+'">'+actions[a]+'</option>').join('')}</select></label>
        <div data-extra></div><label>Motif détaillé<textarea name="reason" required minlength="8" maxlength="600" rows="3"></textarea></label>
        <p class="geo-error" role="alert"></p><button class="primary">Enregistrer la décision</button></form>`:''}</div>
        <section class="geo-card"><h3>Journal du lot</h3>${history.map(r=>`<p><b>${format(r.at)} · ${esc(r.actor)} · n° ${r.id}</b> · ${esc(tabs[r.kind])} ${r.kind==='decision'?esc([actions[r.data.action],r.data.channel,r.data.channel?(r.data.confirmed?'Confirmé':'Demandé'):'',r.data.reason,r.data.proof].filter(Boolean).join(' · ')):''}</p>`).join('')||'Aucun événement.'}</section>`
    const form=root.querySelector('form')
    root.querySelector('[data-arbitrate]')?.addEventListener('click',()=>root.closest('.geo560').querySelector('[data-tab=map]').click())
    globalThis.geoWithdraw.render(ctx)
    if(!form)return
    const action=form.elements.action
    action.onchange=()=>{
      const a=action.value
      form.querySelector('[data-extra]').innerHTML=a==='withdraw'?
        '<label>Diffuseur<input name="channel" required maxlength="100"></label><label><input name="confirmed" type="checkbox"> Retrait confirmé par ce diffuseur</label>':
        (a==='approve'||a==='release'?'<label>Référence justificative<input required name="proof" maxlength="180"></label>':'')+
        (a==='approve'?['Originaux examinés','Droits et pouvoirs vérifiés','Limites comparées'].map((v,i)=>'<label><input type="checkbox" required name="'+['documents','rights','boundaries'][i]+'"> '+v+'</label>').join(''):'')
    }
    action.onchange()
    form.onsubmit=async e=>{
      e.preventDefault()
      const data=Object.fromEntries(new FormData(form))
      for(const key of ['rights','boundaries','documents','confirmed'])if(key in data)data[key]=true
      if(data.source)data.source=Number(data.source)
      try{await ctx.save(data)}catch(err){form.querySelector('[role=alert]').textContent=err.message}
    }
  }

  globalThis.geoMetrics=metrics
  if(typeof window==='undefined')return
  window.openGeo560=async projectId=>{
    const account=sessionUser
    const frame=modal('Registre cadastral','<div class="geo560">Lecture du registre…</div>',1180).firstElementChild
    let model,lotId=null,tab='decision',saving=false
    const live=()=>frame.isConnected&&el('dialog').open&&sessionUser===account
    const notify=message=>{if(live())toast(message,'error')}
    const refresh=async()=>{
      let result
      try{
        await globalThis.geoconflict?.sync(account).catch(()=>{})
        result=await api('geo560')
        if(live())await globalThis.geoconflict?.cache(account,result).catch(()=>{})
      }catch(e){
        if(!e.network)throw e
        result=await globalThis.geoconflict?.offline(account)
        if(!result)throw e
      }
      if(!live())return
      if(result.offline||result.user.role==='foncier'&&!['map','topo'].includes(tab))tab='map'
      model=result
      draw()
    }
    const select=id=>{if(saving)return;lotId=id;draw()}
    function draw(){
      if(!live())return
      const s=model,l=s.lots.find(x=>x.id===lotId)
      const project=l&&s.developments.find(p=>p.id===l.developmentId)
      frame.innerHTML=`<div class="geo-row"><span class="geo-note">${s.offline?'Hors ligne · dernière lecture':'Contrôle interne'} · ${format(s.syncedAt)} ${s.writable?'':'· Lecture seule'}</span>
        <button type="button" data-refresh>Actualiser</button>${l?'<button type="button" data-back>Changer de lot</button>':''}</div>
        ${l?`<div class="geo-banner"><strong>${esc(label(l,s))}</strong><span>${esc(l.status)} · ${esc(l.area)} m² · ${esc(s.status[l.id].state)}</span></div>
         <div class="geo-row geo-tabs">${Object.entries(tabs).filter(([k])=>s.offline?k==='map':s.user.role!=='foncier'||['map','topo'].includes(k)).map(([k,v])=>'<button type="button" data-tab="'+k+'" aria-pressed="'+(k===tab)+'">'+v+'</button>').join('')}</div>`:
        `<div class="geo-metrics">${metrics(s).slice(0,s.offline?0:s.user.role==='foncier'?4:6).map(([k,v])=>'<div><span>'+k+'</span><strong>'+v+'</strong></div>').join('')}</div>
        <div class="geo-grid"><label>Lotissement<select data-project><option value="">Tous les programmes</option>${s.developments.map(p=>'<option value="'+p.id+'" '+(p.id===projectId?'selected':'')+'>'+esc([p.name,p.city,p.reference].filter(Boolean).join(' · '))+'</option>').join('')}</select></label>
        <label>Lot, îlot ou localité<input type="search" data-query placeholder="Ex. 007"></label></div>`}
        <div data-body></div>`
      frame.querySelector('[data-refresh]').onclick=()=>refresh().catch(e=>notify(e.message))
      const root=frame.querySelector('[data-body]')
      if(!l){
        const filter=frame.querySelector('[data-project]'),q=frame.querySelector('[data-query]')
        function results(){
          const norm=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\b0+(?=\d)/g,'')
          const items=s.lots.filter(x=>(!filter.value||x.developmentId===Number(filter.value))&&norm(label(x,s)).includes(norm(q.value.trim())))
          root.innerHTML='<p class="geo-note">'+items.length+' résultat(s) · Sélectionnez la fiche après comparaison des références.</p><div class="geo-grid">'+items.map(x=>`<button class="geo-item" type="button" data-lot="${x.id}"><strong>${esc(label(x,s))}</strong><span>${esc(x.area)} m² · ${esc(x.status)} · ${esc(s.status[x.id].state)}</span></button>`).join('')+'</div>'
          root.querySelectorAll('[data-lot]').forEach(b=>b.onclick=()=>select(Number(b.dataset.lot)))
        }
        filter.onchange=()=>{projectId=Number(filter.value);results()}
        q.oninput=results
        results()
      }else{
        frame.querySelector('[data-back]').onclick=()=>select(null)
        frame.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{if(!saving){tab=b.dataset.tab;draw()}})
        const kind=tab
        const submit=async (kind,data,draft=null)=>{
          if(!live()||saving||!root.isConnected||s!==model||!s.writable)throw Error('Actualisez le registre et vérifiez vos droits.')
          saving=true
          frame.inert=true
          try{
            const input=draft||{lotId:l.id,kind,data,revision:s.revision,keepConflict:kind==='map'}
            if(input.kind!==kind||input.lotId!==l.id)throw Error('Brouillon incompatible avec ce lot.')
            if(kind==='map'&&!draft)input.operation=crypto.randomUUID()
            const result=await api('geo560',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})
            if(!result.id)throw Error('Confirmation absente. Actualisez avant de réessayer.')
            if(!live())return result
            toast(result.conflict?'Tracé concurrent conservé. Arbitrage requis.':'Enregistré · n° '+result.id,result.conflict?'error':'success')
            try{
              await refresh()
              const next=await api('state?photos=0')
              if(sessionUser===account&&next){state=next;cacheCurrentState();render()}
            }catch{notify('Écriture confirmée. Actualisation différée.')}
            return result
          }finally{saving=false;frame.inert=false}
        }
        const ctx={...s,lot:l,project,root,select,notify,esc,refresh,
          account:{id:account.id,agencyId:account.agencyId,login:account.login,role:account.role,restrictions:account.restrictions},
          save:(data,draft)=>submit(kind,data,draft),resolve:data=>submit('decision',data),saveMap:data=>submit('map',data)}
        if(tab==='decision')decision(ctx)
        else globalThis['geo'+tab].render(ctx)
        if(tab==='files'&&s.writable)globalThis.geovault?.render(ctx)
      }
      el('dialog').scrollTop=0
    }
    try{await refresh()}catch(e){if(live())frame.textContent=e.message}
  }

})()
