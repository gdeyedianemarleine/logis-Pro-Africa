// Analyses et bilans des baux. Les chiffres suivent l’état synchronisé de l’agence.
;(()=>{
  const view={kind:'month',month:'',year:'',owner:0,open:new Set()}
  const percent=n=>n==null?'—':(Math.round(n*1000)/10).toLocaleString('fr-FR')+' %'
  const compact=n=>n>=1e6?(n/1e6).toLocaleString('fr-FR',{maximumFractionDigits:1})+' M':n>=1000?(n/1000).toLocaleString('fr-FR',{maximumFractionDigits:0})+' k':String(n)
  const amount=n=>Number(n).toLocaleString('fr-FR')
  const plural=(n,one,many=one+'s')=>n+' '+(n>1?many:one)
  const shortMonth=m=>new Date(m+'-01T12:00Z').toLocaleDateString('fr-FR',{month:'short',timeZone:'UTC'}).replace('.','')
  const period=()=>view.kind==='year'?view.year:view.month
  const label=p=>p.length===4?'Année '+p:fmtMonth(p)
  const statuses={paid:['Payé','✓'],late:['Impayé','!'],'partial-late':['Partiel, en retard','!'],partial:['Partiel','·'],next:['À venir','–']}
  const visibleOwners=()=>state.contacts.filter(c=>c.role==='Propriétaire').sort((a,b)=>a.name.localeCompare(b.name,'fr'))

  function ensure(){
    view.month||=today().slice(0,7)
    view.year||=view.month.slice(0,4)
    if(view.owner&&!visibleOwners().some(c=>c.id===view.owner))view.owner=0
  }
  const ownerName=()=>view.owner?state.contacts.find(c=>c.id===view.owner)?.name||'':''
  const tile=(title,value,detail='',cls='')=>`<div class="lp-kpi ${cls}"><span>${title}</span><strong>${value}</strong>${detail?`<small>${detail}</small>`:''}</div>`

  function chart(series,selected){
    const top=Math.max(...series.map(s=>Math.max(s.planned,s.received)),1)
    const unit=10**Math.floor(Math.log10(top)),scale=[1,2,2.5,5,10].map(n=>n*unit).find(n=>n>=top)
    const height=n=>(n/scale*100).toFixed(2)+'%'
    return `<div class="bi-legend" aria-hidden="true"><span><i class="planned"></i>Loyers attendus</span><span><i class="received"></i>Réglés pour ce mois</span></div>
      <div class="bi-plot"><div class="bi-axis" aria-hidden="true">${[scale,scale/2,0].map(n=>`<span>${compact(n)}</span>`).join('')}</div>
        <div class="bi-bars">${series.map(s=>`<button type="button" data-goto="${s.month}" ${s.month===selected?'aria-current="true"':''}
          aria-label="${esc(fmtMonth(s.month))}. Attendu ${money(s.planned)}, réglé ${money(s.received)}. Ouvrir le mois.">
          <span class="bi-pair"><i class="planned" style="height:${height(s.planned)}"></i><i class="received" style="height:${height(s.received)}"></i></span>
          <small>${esc(shortMonth(s.month))}</small>
          <span class="bi-tip" aria-hidden="true"><b>${esc(fmtMonth(s.month))}</b>Attendu · ${money(s.planned)}<br>Réglé · ${money(s.received)}<br>Reste · ${money(Math.max(0,s.planned-s.received))}</span></button>`).join('')}</div></div>
      <details class="bi-data" data-keep="table"><summary>Voir les chiffres du graphique</summary>${monthTable(series)}</details>`
  }
  const table=(heads,rows,foot='',cls='')=>`<div class="lp-table-wrap"><table class="lp-table bi-table ${cls}"><thead><tr>${heads.map((h,i)=>`<th${i?' class="n"':''}>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(cells=>'<tr>'+cells.map((c,i)=>`<td data-label="${heads[i]}"${i?' class="n"':''}>${c}</td>`).join('')+'</tr>').join('')}</tbody>
    ${foot?'<tfoot><tr>'+foot.map((c,i)=>`<td data-label="${heads[i]}"${i?' class="n"':''}>${c}</td>`).join('')+'</tr></tfoot>':''}</table></div>`
  const total=(series,key)=>series.reduce((n,s)=>n+s[key],0)
  const monthTable=series=>table(['Mois','Attendu','Réglé pour ce mois','Reste','Caisse du mois'],
    series.map(s=>[esc(fmtMonth(s.month)),amount(s.planned),amount(s.received),amount(s.planned-s.received),amount(s.cash)]),
    ['Total',amount(total(series,'planned')),amount(total(series,'received')),amount(total(series,'planned')-total(series,'received')),amount(total(series,'cash'))])

  function leaseStatus(row){
    if(!row.terms.length)return ['info','Reçu hors période']
    if(row.unpaid)return ['unpaid','Impayé']
    if(row.received>=row.planned)return ['paid','Soldé']
    return row.received?['partial','En cours']:['info','À venir']
  }
  const leaseRows=(b,print)=>b.rows.map(row=>[
    (print?`<b>${esc(row.property)}</b>`:`<button type="button" class="g-link" data-lease="${row.leaseId}">${esc(row.property)}</button>`)+
      `<small>${esc(row.tenant)}${b.ownerId?'':' · '+esc(row.owner)}</small>`,
    amount(row.planned),amount(row.received),row.unpaid?`<strong class="bi-late">${amount(row.unpaid)}</strong>`:'0',
    amount(row.cash),amount(row.commission),
    print?leaseStatus(row)[1]:`<span class="lp-pill ${leaseStatus(row)[0]}">${leaseStatus(row)[1]}</span>`])
  const leaseHeads=['Bien et locataire','Attendu','Réglé','Impayé','Caisse','Commission','Situation']
  const leaseFoot=b=>['Total',amount(b.total.planned),amount(b.total.received),amount(b.total.unpaid),amount(b.total.cash),amount(b.total.commission),'']
  const ownerHeads=['Propriétaire','Baux','Attendu','Impayé','Encaissé','Commission','Dépenses','Net']
  const ownerRows=(b,print)=>b.owners.map(o=>[print||!o.id?esc(o.name):`<button type="button" class="g-link" data-owner="${o.id}">${esc(o.name)}</button>`,
    String(o.leases),amount(o.planned),o.unpaid?`<strong class="bi-late">${amount(o.unpaid)}</strong>`:'0',amount(o.cash),amount(o.commission),amount(o.expenses),`<strong>${amount(o.net)}</strong>${o.noMandate?'<small>'+amount(o.noMandate)+' sans mandat</small>':''}`])
  const ownerFoot=b=>['Total',String(b.rows.length),amount(b.total.planned),amount(b.total.unpaid),amount(b.total.cash),amount(b.total.commission),amount(b.total.expenses),amount(b.total.net)]
  function matrix(b,print){
    const rows=b.rows.filter(r=>r.terms.length)
    return `<div class="lp-table-wrap"><table class="lp-table bi-matrix"><thead><tr><th>Bien et locataire</th>${b.months.map(m=>`<th>${esc(shortMonth(m))}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(row=>{
        const terms=new Map(row.terms.map(t=>[t.month,t]))
        return `<tr><th scope="row">${esc(row.property)}<small>${esc(row.tenant)}</small></th>${b.months.map(m=>{
          const t=terms.get(m)
          if(!t)return '<td></td>'
          const [name,sign]=statuses[t.status]
          return `<td class="${t.status}" title="${esc(fmtMonth(m))} · ${name} · ${money(t.received)} sur ${money(t.planned)}"><span aria-hidden="true">${sign}</span><span class="${print?'':'bi-sr'}">${print?'':name}</span></td>`
        }).join('')}</tr>`}).join('')}</tbody></table></div>
      <p class="bi-note">✓ payé · ! impayé ou partiel en retard · point, versement partiel · tiret, à venir</p>`
  }
  function facts(b){
    const t=b.total
    return [
      ['Loyers attendus',money(t.planned),plural(b.leases.running,'bail','baux')+' sur la période','accent'],
      ['Réglés pour la période',money(t.received),t.rate==null?'Aucune échéance passée':percent(t.rate)+' des loyers échus'+(t.prepaid?' · dont '+money(t.prepaid)+' d’avance':'')],
      ['Impayés échus',money(t.unpaid),t.unpaid?plural(b.rows.filter(r=>r.unpaid).length,'bail concerné','baux concernés'):'Aucun retard',t.unpaid?'danger-soft':''],
      ['Encaissé en caisse',money(t.cash),plural(b.receipts,'reçu')+' daté'+(b.receipts>1?'s':'')+' de la période'],
      ['Commissions agence',money(t.commission),t.noMandate?money(t.noMandate)+' reçus sans mandat':'Selon les mandats en vigueur'],
      ['Dépenses des propriétaires',money(t.expenses),'Imputées sur la période'],
      ['Net propriétaires',money(t.net),b.paidOut==null?'Après commission et dépenses':'Déjà reversé · '+money(b.paidOut)],
      ['Occupation',percent(b.occupancy.rate),plural(b.occupancy.units,'bien')+' · calcul en jours']
    ]
  }
  function agencyFacts(b){
    return [['Commissions sur loyers encaissés',b.agency.income],['Dépenses à la charge de l’agence',b.agency.expenses],['Résultat de gestion',b.agency.result]]
  }
  function movements(b){
    return [plural(b.leases.started,'bail commencé','baux commencés'),plural(b.leases.ended,'bail arrivé à échéance','baux arrivés à échéance'),
      'Cautions reçues · '+money(b.deposits.received)]
  }
  function rename(facts,b){
    return b.ownerId?facts.map(f=>f[0]==='Net propriétaires'?['Net propriétaire',...f.slice(1)]:f[0]==='Dépenses des propriétaires'?['Dépenses du propriétaire',...f.slice(1)]:f):facts
  }
  const definition='Les loyers attendus et réglés suivent le mois du loyer. La caisse, les commissions et le net suivent la date du paiement. Un loyer réglé d’avance peut donc figurer dans la caisse d’un autre mois. Les reçus émis sans mandat en vigueur sont signalés et exclus du net. Les cautions ne sont pas des loyers.'

  window.renderBilans=()=>{
    ensure()
    const root=el('content'),options={today:today(),ownerId:view.owner}
    const b=logisBilan.compute(state,{...options,period:period()})
    const year=view.kind==='year'?b:logisBilan.compute(state,{...options,period:view.month.slice(0,4)})
    const section=(title,body,extra='')=>`<section class="panel bi-panel"><div class="lp-toolbar"><h2>${title}</h2>${extra}</div>${body}</section>`
    root.innerHTML=`<div class="bi">
      <div class="panel bi-filters">
        <div class="lp-tabs" role="group" aria-label="Type de bilan">${[['month','Mensuel'],['year','Annuel']].map(([k,t])=>`<button type="button" class="lp-tab ${view.kind===k?'active':''}" data-kind="${k}" aria-pressed="${view.kind===k}">${t}</button>`).join('')}</div>
        <div class="bi-period"><button type="button" class="icon-btn" data-step="-1" aria-label="Période précédente">${icon('left',18)}</button>
          ${view.kind==='year'?`<input type="number" data-period min="1900" max="9999" step="1" value="${view.year}" aria-label="Année du bilan">`:`<input type="month" data-period min="1900-01" max="9999-12" value="${view.month}" aria-label="Mois du bilan">`}
          <button type="button" class="icon-btn" data-step="1" aria-label="Période suivante">${icon('right',18)}</button></div>
        <select data-scope aria-label="Périmètre"><option value="0">Toute l’agence</option>${visibleOwners().map(c=>`<option value="${c.id}" ${c.id===view.owner?'selected':''}>${esc(c.name)}</option>`).join('')}</select>
        <span class="bi-live" title="Le bilan se met à jour à chaque encaissement"><i></i>En direct · ${new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</span>
        <div class="bi-actions">${canExport()?`<button type="button" class="btn" data-csv>${icon('download',16)} Excel (CSV)</button>`:''}<button type="button" class="btn primary" data-print>${icon('print',16)} Imprimer / PDF</button></div>
      </div>
      <h2 class="bi-title">Bilan ${view.kind==='year'?'annuel':'mensuel'} · ${esc(label(period()))}<small>${view.owner?esc(ownerName()):'Agence et propriétaires'}</small></h2>
      <div class="lp-kpis bi-kpis">${rename(facts(b),b).map(f=>tile(...f)).join('')}</div>
      ${section('Loyers attendus et réglés · '+year.period,chart(year.series,view.kind==='month'?view.month:''))}
      ${view.owner?'':section('Par propriétaire',b.owners.length?table(ownerHeads,ownerRows(b),ownerFoot(b)):'<p class="lr-empty">Aucune activité sur cette période.</p>')}
      ${section('Par bail',b.rows.length?table(leaseHeads,leaseRows(b),leaseFoot(b)):'<p class="lr-empty">Aucun bail sur cette période.</p>')}
      ${view.kind==='year'&&b.rows.length?section('Suivi des 12 mois',matrix(b)):''}
      ${view.owner?'':section('Résultat de gestion de l’agence',`<div class="lp-sim-result">${agencyFacts(b).map(([t,n])=>`<div class="lp-sim-row"><span>${t}</span><strong>${money(n)}</strong></div>`).join('')}</div>`)}
      <p class="bi-note">${movements(b).join(' · ')}</p><p class="bi-note">${definition}</p></div>`
    for(const d of root.querySelectorAll('[data-keep]')){
      d.open=view.open.has(d.dataset.keep)
      d.ontoggle=()=>view.open[d.open?'add':'delete'](d.dataset.keep)
    }
    const set=value=>{
      const ok=view.kind==='year'?/^(19|[2-9]\d)\d\d$/.test(value):/^(19|[2-9]\d)\d\d-(0[1-9]|1[0-2])$/.test(value)
      if(!ok)return
      if(view.kind==='year')view.year=value
      else view.month=value
      renderBilans()
    }
    root.querySelector('[data-period]').onchange=e=>set(e.target.value)
    root.querySelector('[data-scope]').onchange=e=>{view.owner=Number(e.target.value);renderBilans()}
    for(const x of root.querySelectorAll('[data-step]'))x.onclick=()=>{const n=x.dataset.step;set(logisBilan.step(period(),Number(n)));root.querySelector(`[data-step="${n}"]`)?.focus()}
    for(const x of root.querySelectorAll('[data-kind]'))x.onclick=()=>{
      if(view.kind===x.dataset.kind)return
      view.kind=x.dataset.kind
      if(view.kind==='year')view.year=view.month.slice(0,4)
      else if(view.month.slice(0,4)!==view.year)view.month=view.year+view.month.slice(4)
      renderBilans()
      root.querySelector(`[data-kind="${view.kind}"]`)?.focus()
    }
    for(const x of root.querySelectorAll('[data-goto]'))x.onclick=()=>{view.kind='month';view.month=x.dataset.goto;renderBilans();root.querySelector(`[data-goto="${view.month}"]`)?.focus()}
    for(const x of root.querySelectorAll('[data-owner]'))x.onclick=()=>{view.owner=Number(x.dataset.owner);renderBilans();window.scrollTo(0,0)}
    for(const x of root.querySelectorAll('[data-lease]'))x.onclick=()=>showRecord('leases',Number(x.dataset.lease))
    root.querySelector('[data-print]').onclick=()=>print(b)
    const csv=root.querySelector('[data-csv]')
    if(csv)csv.onclick=()=>download(b)
  }
  function print(b){
    const agency=state.agency[0]
    const list=rows=>`<table><tbody>${rows.map(([t,v,d])=>`<tr><th>${t}</th><td>${v}</td><td><small>${d||''}</small></td></tr>`).join('')}</tbody></table>`
    printSheet('Bilan '+label(b.period)+(b.ownerId?' · '+ownerName():''),`<style>.n{text-align:right}td small,th small{display:block}.lp-table{font-size:8pt}.bi-matrix td{text-align:center}tfoot td{font-weight:bold;border-top:1.5px solid #00664e}</style>
      <p><strong>${esc(agency.name)}</strong><br><small>${esc([agency.address,agency.phone,agency.email].filter(Boolean).join(' · '))}</small></p>
      <h1>Bilan ${b.period.length===4?'annuel':'mensuel'} des baux · ${esc(label(b.period))}</h1>
      <p>${b.ownerId?'Propriétaire · <strong>'+esc(ownerName())+'</strong>':'Agence et propriétaires'} · Situation au ${fmtDate(b.today)}</p>
      ${list(rename(facts(b),b))}
      ${b.ownerId?'':'<h2>Résultat de gestion de l’agence</h2>'+list(agencyFacts(b).map(([t,n])=>[t,money(n)]))+(b.owners.length?'<h2>Par propriétaire (FCFA)</h2>'+table(ownerHeads,ownerRows(b,true),ownerFoot(b)):'')}
      ${b.rows.length?'<h2>Par bail (FCFA)</h2>'+table(leaseHeads,leaseRows(b,true),leaseFoot(b)):''}
      ${b.period.length===4?'<h2>Par mois (FCFA)</h2>'+monthTable(b.series)+(b.rows.length?'<h2>Suivi des 12 mois</h2>'+matrix(b,true):''):''}
      <p><small>${movements(b).join(' · ')}</small></p><p><small>${definition}</small></p>
      <footer>Signature et cachet de l’agence</footer>`)
  }
  function download(b){
    const quote=v=>typeof v==='number'?String(v):'"'+String(v??'').replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"'
    const t=b.total
    const rows=[['Bilan',label(b.period)],['Périmètre',b.ownerId?ownerName():'Toute l’agence'],['Situation au',b.today],[],
      ['Indicateur','Montant (FCFA)'],['Loyers attendus',t.planned],['Loyers réglés pour la période',t.received],['dont payés d’avance',t.prepaid],['Impayés échus',t.unpaid],
      ['Encaissé en caisse',t.cash],['Commissions',t.commission],['Reçus sans mandat',t.noMandate],['Dépenses des propriétaires',t.expenses],['Net propriétaires',t.net],
      ...(b.paidOut==null?[]:[['Déjà reversé',b.paidOut]]),['Cautions reçues',b.deposits.received],
      ...(b.ownerId?[]:[['Dépenses de l’agence',b.agency.expenses],['Résultat de gestion de l’agence',b.agency.result]]),
      ['Taux de règlement (%)',t.rate==null?'':Math.round(t.rate*1000)/10],['Occupation (%)',b.occupancy.rate==null?'':Math.round(b.occupancy.rate*1000)/10],[],
      ['Propriétaire','Baux','Attendu','Réglé','Impayé','Encaissé','Commission','Dépenses','Net'],
      ...b.owners.map(o=>[o.name,o.leases,o.planned,o.received,o.unpaid,o.cash,o.commission,o.expenses,o.net]),[],
      ['Bail','Bien','Ville','Locataire','Propriétaire','Début','Fin','Loyer','Attendu','Réglé','Impayé','Encaissé','Commission'],
      ...b.rows.map(r=>[r.leaseId,r.property,r.city,r.tenant,r.owner,r.start,r.end,r.rent,r.planned,r.received,r.unpaid,r.cash,r.commission]),[],
      ['Mois','Attendu','Réglé','Encaissé'],...b.series.map(s=>[s.month,s.planned,s.received,s.cash])]
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(v=>typeof v==='number'?String(v).replace('.',','):quote(v)).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
    a.download='bilan-'+b.period+(b.ownerId?'-proprietaire-'+b.ownerId:'')+'.csv'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  window.openBilan=(ownerId=0,kind='month')=>{
    ensure()
    view.owner=Number(ownerId)||0
    view.kind=kind
    go('bilans')
  }
})()
