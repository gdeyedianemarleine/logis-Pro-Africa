// Historique complet d’un bien et loyers d’un bail · lecture seule des fiches déjà chargées.
;(()=>{
  const names={paid:'Payé',late:'En retard',due:'À encaisser',advance:'Payé d’avance',next:'À venir'}
  const tones={paid:'ok',late:'danger',due:'warn',advance:'info',next:'mute'}
  const pill=(tone,text)=>`<span class="ph-pill ${tone}">${text}</span>`
  const contact=id=>state.contacts.find(c=>c.id===id)
  const receiptsOf=lease=>(state.payments||[]).filter(p=>p.leaseId===lease.id)
  const newest=(a,b)=>b.date.localeCompare(a.date)||b.id-a.id
  const receiptButton=p=>`<button type="button" class="ph-link" onclick="showReceipt(${p.id})">${esc(p.receipt)}</button>${p.rejectedAt?' '+pill('danger','Rejeté'):''}`
  function phase(lease){
    const now=today()
    return lease.end<now?['mute','Terminé']:lease.start>now?['info','À venir']:['ok','En cours']
  }
  function summary(lease){
    const rows=rentMonths.schedule(state,lease,today())
    return {rows,due:rows.reduce((n,m)=>n+m.rent,0),paid:rows.reduce((n,m)=>n+m.paid,0),
      late:rows.filter(m=>m.kind==='late').reduce((n,m)=>n+m.balance,0),rest:rows.reduce((n,m)=>n+m.balance,0)}
  }
  // Chaque mois du bail, réglé ou non, avec ses reçus.
  function rents(lease,{actions=true}={}){
    const byMonth=new Map()
    for(const p of receiptsOf(lease))byMonth.set(p.month,[...byMonth.get(p.month)||[],p])
    const {rows}=summary(lease)
    return `<div class="lp-table-wrap"><table class="lp-table ph-table"><thead><tr><th>Mois</th><th>Échéance</th><th>Loyer</th><th>Payé</th><th>Reste</th><th>Statut</th><th>Reçu</th></tr></thead><tbody>
      ${rows.map(m=>`<tr data-month="${m.month}"><td><b>${esc(fmtMonth(m.month))}</b></td><td>${fmtDate(m.dueDate)}</td><td>${money(m.rent)}</td><td>${money(m.paid)}</td><td>${money(m.balance)}</td>
        <td>${pill(m.paid&&m.balance?'warn':tones[m.kind],m.paid&&m.balance?'Partiel':names[m.kind])}</td>
        <td><span class="ph-receipts">${(byMonth.get(m.month)||[]).map(p=>actions?receiptButton(p):esc(p.receipt)).join('')}${actions&&m.balance&&m.kind!=='next'&&canWrite('payments')?`<button type="button" class="ph-link" onclick="collectMonth(${lease.id},'${m.month}')">Encaisser</button>`:byMonth.has(m.month)?'':'—'}</span></td></tr>`).join('')}
    </tbody></table></div>`
  }
  // Dernière révision appliquée à ce jour. Le bail garde son loyer d’origine.
  const revised=lease=>(state.rentRevisions||[]).filter(r=>r.leaseId===lease.id&&r.revisionState==='Appliquée'&&r.revisedFrom<=today()).sort((x,y)=>y.revisedFrom.localeCompare(x.revisedFrom))[0]
  function leaseRents(lease,closed){
    const s=summary(lease),now=revised(lease)
    return `<details class="ph-section" data-lease-rents ${closed?'':'open'}><summary>Tous les loyers du bail (${s.rows.length} mois)</summary>
      <dl class="ph-figures">${now?`<div data-rent-now><dt>Loyer actuel</dt><dd>${money(now.newRent)}<small>Révisé le ${fmtDate(now.revisedFrom)} · ${money(lease.rent)} à l’origine</small></dd></div>`:''}<div><dt>Total du bail</dt><dd>${money(s.due)}</dd></div><div><dt>Encaissé</dt><dd class="ok">${money(s.paid)}</dd></div>
        <div><dt>En retard</dt><dd class="${s.late?'danger':''}">${money(s.late)}</dd></div><div><dt>Reste à courir</dt><dd>${money(s.rest)}</dd></div></dl>
      ${rents(lease)}</details>`
  }
  const leasesOf=id=>(state.leases||[]).filter(l=>l.propertyId===id).sort((a,b)=>b.start.localeCompare(a.start)||b.id-a.id)
  function property(p,{actions=true}={}){
    const leases=leasesOf(p.id),owner=contact(p.ownerId),sums=new Map(leases.map(l=>[l.id,summary(l)]))
    const receipts=leases.flatMap(l=>receiptsOf(l).map(r=>({...r,tenant:contact(l.tenantId)?.name}))).sort(newest)
    const mandate=(state.mandates||[]).find(m=>(m.propertyId===p.id||m.ownerId===p.ownerId&&!m.propertyId)&&m.start<=today()&&m.end>=today())
    const spent=(state.expenses||[]).filter(e=>e.propertyId===p.id),jobs=(state.tickets||[]).filter(t=>t.propertyId===p.id)
    const visits=(state.inspections||[]).filter(i=>leases.some(l=>l.id===i.leaseId))
    const shown=leases.find(l=>l.start<=today()&&l.end>=today())||leases[0]
    const total=k=>[...sums.values()].reduce((n,s)=>n+s[k],0),kept=receipts.filter(r=>!r.rejectedAt)
    const row=(label,value)=>value?`<div><dt>${label}</dt><dd>${value}</dd></div>`:''
    const person=(c,kind)=>c?actions?`<button type="button" class="ph-link" onclick="openHistoryRecord('contacts',${c.id})">${esc(c.name)}</button>`:'<b>'+esc(c.name)+'</b>':kind+' non renseigné'
    const block=(title,body,open=true)=>`<details class="ph-section" ${open?'open':''}><summary>${title}</summary>${body}</details>`
    const none=text=>`<p class="ph-none">${text}</p>`
    return `<div class="ph" data-property-history>
      <dl class="ph-figures"><div><dt>Encaissé depuis l’origine</dt><dd class="ok">${money(kept.reduce((n,r)=>n+r.amount,0))}</dd></div>
        <div><dt>Loyers en retard</dt><dd class="${total('late')?'danger':''}">${money(total('late'))}</dd></div>
        <div><dt>Locataires successifs</dt><dd>${new Set(leases.map(l=>l.tenantId)).size}</dd></div><div><dt>Reçus émis</dt><dd>${receipts.length}</dd></div></dl>
      ${block('Propriétaire',`<dl class="ph-list" data-owner>${row('Nom',person(owner,'Propriétaire'))}${row('Téléphone',esc(owner?.phone||''))}${row('E-mail',esc(owner?.email||''))}${row('Adresse',esc(owner?.address||''))}
        ${row('Mandat',mandate?'Du '+fmtDate(mandate.start)+' au '+fmtDate(mandate.end)+' · commission '+esc(String(mandate.commission))+' %':'Aucun mandat en cours')}
        ${(p.ownerHistory||[]).map(h=>row('Ancien propriétaire',esc(contact(h.from)?.name||'Fiche n° '+h.from)+' · jusqu’au '+esc(fmtDate(h.effective)))).join('')}</dl>`)}
      ${block('Tous les locataires ('+leases.length+' ba'+(leases.length>1?'ux':'il')+')',leases.length?`<div class="lp-table-wrap"><table class="lp-table ph-table" data-tenants><thead><tr><th>Locataire</th><th>Téléphone</th><th>Période</th><th>Loyer</th><th>Dépôt</th><th>Encaissé</th><th>En retard</th><th>Bail</th></tr></thead><tbody>
        ${leases.map(l=>{const t=contact(l.tenantId),s=sums.get(l.id);return `<tr><td>${person(t,'Locataire')}</td><td>${esc(t?.phone||'—')}</td><td>${fmtDate(l.start)} au ${fmtDate(l.end)}</td><td>${money(revised(l)?.newRent??l.rent)}</td><td>${money(l.deposit||0)}</td><td>${money(s.paid)}</td><td>${money(s.late)}</td>
          <td><span class="ph-receipts">${pill(...phase(l))}${actions?`<button type="button" class="ph-link" onclick="openHistoryRecord('leases',${l.id})">Bail n° ${l.id}</button>`:' n° '+l.id}</span></td></tr>`}).join('')}</tbody></table></div>`:none('Ce bien n’a pas encore été loué.'))}
      ${leases.map((l,i)=>block('Loyers · '+esc(contact(l.tenantId)?.name||'Locataire')+' · '+fmtDate(l.start)+' au '+fmtDate(l.end),rents(l,{actions}),l===shown)).join('')}
      ${block('Historique des reçus ('+receipts.length+')',receipts.length?`<div class="lp-table-wrap"><table class="lp-table ph-table" data-receipts><thead><tr><th>Reçu</th><th>Date</th><th>Locataire</th><th>Mois réglé</th><th>Mode</th><th>Montant</th></tr></thead><tbody>
        ${receipts.map(r=>`<tr><td>${actions?receiptButton(r):esc(r.receipt)+(r.rejectedAt?' · rejeté':'')}</td><td>${fmtDate(r.date)}</td><td>${esc(r.tenant||'—')}</td><td>${esc(fmtMonth(r.month))}</td><td>${esc(r.method)}</td><td><b>${money(r.amount)}</b></td></tr>`).join('')}</tbody></table></div>`:none('Aucun reçu pour ce bien.'))}
      ${block('Dépenses et interventions ('+(spent.length+jobs.length)+')',spent.length+jobs.length?`<div class="lp-table-wrap"><table class="lp-table ph-table"><thead><tr><th>Date</th><th>Objet</th><th>Détail</th><th>Montant</th></tr></thead><tbody>
        ${[...spent.map(e=>[e.date,e.category,'Dépense · '+e.vendor,e.amount]),...jobs.map(t=>[t.date,t.title,'Intervention · '+t.status,t.actualCost||t.estimatedCost||0])].sort((a,b)=>String(b[0]).localeCompare(String(a[0]))).map(([d,a,b,n])=>`<tr><td>${d?fmtDate(d):'—'}</td><td>${esc(a||'—')}</td><td>${esc(b)}</td><td>${money(n)}</td></tr>`).join('')}</tbody></table></div>`:none('Aucune dépense ni intervention.'),false)}
      ${visits.length?block('États des lieux ('+visits.length+')',`<ul class="ph-plain">${visits.map(v=>`<li>${esc(v.type)} · ${fmtDate(v.date)} · ${esc(v.status)}</li>`).join('')}</ul>`,false):''}
    </div>`
  }
  // Les locations et les encaissements ne s’affichent que pour les comptes qui y ont accès.
  const visible=()=>state.service!=='land'&&!state.transactionOnly&&allows('leases')&&allows('payments')
  window.openHistoryRecord=(r,id)=>showRecord(r,Number(id))
  window.collectMonth=(id,month)=>collect(Number(id),month)
  window.propertyHistory={property,leaseRents,rents,summary,visible}
})()
