let range=6
function shiftMonth(m,n){
 const date=new Date(m+'-01')
 date.setUTCMonth(date.getUTCMonth()+n)
 return date.toISOString().slice(0,7)
}
function ledger(m){
 const paid=new Map()
 for(const p of state.payments)if(p.month===m)paid.set(p.leaseId,(paid.get(p.leaseId)||0)+p.amount)
 const now=today()
 return state.leases.filter(l=>l.start.slice(0,7)<=m&&l.end.slice(0,7)>=m).map(l=>{
   const scheduled=m+'-'+String(l.dueDay).padStart(2,'0')
   const dueDate=scheduled<l.start?l.start:scheduled
   const balance=l.rent-(paid.get(l.id)||0)
   return {...l,balance,dueDate,late:balance>0&&dueDate<now}
 })
}
function outstanding(){return ledger(month).filter(l=>l.balance>0)}
function totals(m){
 const rows=ledger(m)
 const due=rows.reduce((sum,l)=>sum+l.rent,0)
 const balance=rows.reduce((sum,l)=>sum+l.balance,0)
 return {due,balance,paid:due-balance,rows}
}
function dashboard(){
 const {due,balance,paid,rows}=totals(month)
 const occupied=new Set(rows.map(l=>l.propertyId)).size
 const count=state.properties.length
 const occRate=count?Math.round(occupied*100/count):0
 const full=rows.filter(l=>!l.balance).length
 const late=rows.filter(l=>l.late).length
 const partial=rows.filter(l=>!l.late&&l.balance>0&&l.rent!==l.balance).length
 const upcoming=Math.max(0,rows.length-full-partial-late)
 const ratio=due?Math.round(paid*100/due):0
 const activeTenants=new Set(rows.map(r=>r.tenantId)).size
 const openTickets=(state.tickets||[]).filter(t=>['Ouvert','Assigné','En cours'].includes(t.status)).length
 const agencyName=state.agency?.[0]?.name||'Votre agence'
 const sum=n=>Number(n||0).toLocaleString('fr-FR')+' <em>FCFA</em>'

 // Health status badge
 const health=late===0&&ratio>=85
  ?{cls:'ok',label:'Santé financière optimale',desc:'Recouvrement maîtrisé sur la période'}
  :late>0&&ratio<65
   ?{cls:'danger',label:'Relances prioritaires',desc:late+' retard'+(late>1?'s':'')+' à recouvrer'}
   :{cls:'warn',label:'Suivi recommandé',desc:(rows.length-full)+' loyer'+((rows.length-full)>1?'s':'')+' encore en cours'}

 // Donut segments
 let angle=0
 const split=[
  ['Payés',full,'#10B981'],
  ['Partiels',partial,'#F59E0B'],
  ['En retard',late,'#EF4444'],
  ['À venir',upcoming,'#64748B']
 ]
 const totalRows=rows.length||1
 const segments=split.map(([label,n,color])=>{
  if(!n)return ''
  const size=n/totalRows*100
  const dash=size===100?100:Math.max(0.5,size-Math.min(0.8,size*0.12))
  const arc=`<circle cx="60" cy="60" r="48" fill="none" stroke="${color}" stroke-width="13" stroke-linecap="round" pathLength="100" stroke-dasharray="${dash} 100" stroke-dashoffset="-${angle}" transform="rotate(-90 60 60)"><title>${label} · ${n} (${Math.round(size)}%)</title></circle>`
  angle+=size
  return arc
 }).join('')

 // Recent payments for selected month
 const monthPayments=state.payments.filter(p=>p.month===month).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
 const recentPayments=monthPayments.slice(0,6)

 // Range summary for chart subtitle
 const rangeTotals=Array.from({length:range},(_,i)=>totals(shiftMonth(month,i-range+1)))
 const rangePaid=rangeTotals.reduce((s,d)=>s+d.paid,0)
 const rangeDue=rangeTotals.reduce((s,d)=>s+d.due,0)
 const rangeRatio=rangeDue?Math.round(rangePaid*100/rangeDue):0

 const methodMeta=m=>{
  const lower=String(m||'').toLowerCase()
  if(lower.includes('esp'))return {ic:'bank',cls:'cash'}
  if(lower.includes('vir')||lower.includes('banq')||lower.includes('ch'))return {ic:'building',cls:'bank'}
  return {ic:'phone',cls:'mobile'}
 }

 el('content').innerHTML=`
 <section class="dash-hero" aria-label="Synthèse exécutive">
  <div class="dash-hero-main">
   <div class="dash-hero-eyebrow">
    <span class="dash-month-pill">${icon('calendar',14)} ${esc(fmtMonth(month))}</span>
    <span class="dash-health-pill ${health.cls}"><i class="dash-dot"></i>${esc(health.label)}</span>
   </div>
   <h2 class="dash-hero-title">Pilotage Exécutif · ${esc(agencyName)}</h2>
   <p class="dash-hero-sub">${esc(health.desc)} · ${occupied}/${count} biens occupés · ${rows.length} bail${rows.length>1?'x':''} actif${rows.length>1?'s':''}</p>
  </div>
  <div class="dash-hero-metrics">
   <div class="dash-hero-stat">
    <span>Taux d’occupation</span>
    <strong>${occRate}%</strong>
    <div class="dash-mini-bar"><i style="width:${occRate}%"></i></div>
   </div>
   <div class="dash-hero-stat">
    <span>Taux d’encaissement</span>
    <strong>${ratio}%</strong>
    <div class="dash-mini-bar emerald"><i style="width:${ratio}%"></i></div>
   </div>
   <div class="dash-hero-nav" role="group" aria-label="Navigation mensuelle">
    <button type="button" class="dash-period-btn" title="Mois précédent" aria-label="Mois précédent" onclick="month=shiftMonth(month,-1);render()">${icon('left',16)}</button>
    <button type="button" class="dash-period-btn label" onclick="chooseMonth()">${esc(fmtMonth(month))}</button>
    <button type="button" class="dash-period-btn" title="Mois suivant" aria-label="Mois suivant" onclick="month=shiftMonth(month,1);render()">${icon('right',16)}</button>
   </div>
  </div>
 </section>

 <nav class="lp-quick-actions dash-quick-bar" aria-label="Actions rapides">
  ${canWrite()?`<button type="button" class="lp-quick-btn dash-qa-primary" onclick="collect()"><i>${icon('wallet',16)}</i>Encaisser un loyer</button>
  <button type="button" class="lp-quick-btn" onclick="openClientWizard()"><i>${icon('users',16)}</i>Nouveau client (6 étapes)</button>
  <button type="button" class="lp-quick-btn" onclick="openIdScannerModal()"><i>${icon('camera',16)}</i>Scanner CNI (Mobile)</button>
  <button type="button" class="lp-quick-btn" onclick="editRecord('leases')"><i>${icon('file',16)}</i>Nouveau bail</button>`:''}
  <button type="button" class="lp-quick-btn" onclick="go('recovery')"><i>${icon('alert',16)}</i>Recouvrement & FIFO${late?`<span class="dash-qa-badge danger">${late}</span>`:''}</button>
  <button type="button" class="lp-quick-btn" onclick="go('cashbox')"><i>${icon('cash',16)}</i>Caisse du jour</button>
  <button type="button" class="lp-quick-btn" onclick="go('maintenance')"><i>${icon('tools',16)}</i>Maintenance${openTickets?`<span class="dash-qa-badge warn">${openTickets}</span>`:''}</button>
  <button type="button" class="lp-quick-btn dash-qa-ai" onclick="go('logis-ai')"><i>${icon('spark',16)}</i>LOGIS AI</button>
 </nav>

 <section class="kpis dash-kpis" aria-label="Indicateurs clés">
  <button type="button" class="panel kpi dash-kpi dash-kpi-hero" onclick="go('payments')">
   <div class="dash-kpi-head">
    <span class="dash-kpi-label"><i>${icon('wallet',18)}</i>Loyers encaissés</span>
    <span class="dash-kpi-pill hero">${ratio}%</span>
   </div>
   <strong class="dash-kpi-val">${sum(paid)}</strong>
   <div class="dash-kpi-progress" aria-hidden="true"><i style="width:${Math.min(100,Math.max(0,ratio))}%"></i></div>
   <small>Sur ${money(due)} attendus · ${full}/${rows.length} soldés</small>
  </button>

  <button type="button" class="panel kpi dash-kpi ${late?'dash-kpi-danger':balance?'dash-kpi-warn':'dash-kpi-ok'}" onclick="go('dues')">
   <div class="dash-kpi-head">
    <span class="dash-kpi-label"><i>${icon('clock',18)}</i>Reste à recouvrer</span>
    <span class="dash-kpi-pill ${late?'danger':balance?'warn':'ok'}">${late?late+' retard'+(late>1?'s':''):balance?'En cours':'À jour'}</span>
   </div>
   <strong class="dash-kpi-val">${sum(balance)}</strong>
   <div class="dash-kpi-meta">
    <small>${rows.length-full} à solder · ${late} impayé${late>1?'s':''}</small>
   </div>
  </button>

  <button type="button" class="panel kpi dash-kpi dash-kpi-occ" onclick="go('properties')">
   <div class="dash-kpi-head">
    <span class="dash-kpi-label"><i>${icon('building',18)}</i>Occupation du patrimoine</span>
    <span class="dash-kpi-pill info">${occRate}%</span>
   </div>
   <strong class="dash-kpi-val">${occupied} <em>/ ${count} biens</em></strong>
   <div class="dash-kpi-progress neutral" aria-hidden="true"><i style="width:${Math.min(100,Math.max(0,occRate))}%"></i></div>
   <small>${Math.max(0,count-occupied)} disponible${count-occupied>1?'s':''} à la location</small>
  </button>

  <button type="button" class="panel kpi dash-kpi dash-kpi-ops" onclick="go('leases')">
   <div class="dash-kpi-head">
    <span class="dash-kpi-label"><i>${icon('file',18)}</i>Baux actifs & Maintenance</span>
    <span class="dash-kpi-pill ${openTickets?'warn':'ok'}">${icon('tools',12)} ${openTickets} ticket${openTickets>1?'s':''}</span>
   </div>
   <strong class="dash-kpi-val">${rows.length} <em>baux</em></strong>
   <div class="dash-kpi-meta">
    <small>${activeTenants} locataire${activeTenants>1?'s':''} actif${activeTenants>1?'s':''} · ${openTickets?openTickets+' intervention'+(openTickets>1?'s':'')+' ouverte'+(openTickets>1?'s':''):'Aucune panne ouverte'}</small>
   </div>
  </button>
 </section>

 <section class="graphs dash-graphs">
  <div class="panel graph dash-chart-panel">
   <div class="panelTitle dash-panel-head">
    <div>
     <h2>Évolution des loyers</h2>
     <p class="dash-panel-sub">Taux moyen sur ${range} mois : <b>${rangeRatio}%</b> (${money(rangePaid)} / ${money(rangeDue)})</p>
    </div>
    <select aria-label="Durée du graphique" onchange="range=+this.value;drawGraph()">
     <option value="3" ${range===3?'selected':''}>3 derniers mois</option>
     <option value="6" ${range===6?'selected':''}>6 derniers mois</option>
     <option value="12" ${range===12?'selected':''}>12 derniers mois</option>
    </select>
   </div>
   <div class="chartLegend"><span>Encaissés</span><span>Attendus</span></div>
   <div id="chart"></div>
  </div>

  <div class="panel ring dash-ring-panel">
   <div class="panelTitle dash-panel-head">
    <div>
     <h2>État des loyers</h2>
     <p class="dash-panel-sub">${rows.length} échéance${rows.length>1?'s':''} · ${esc(fmtMonth(month))}</p>
    </div>
    <button type="button" class="icon-btn" aria-label="Détail des loyers" title="Voir le suivi des loyers" onclick="go('dues')">${icon('up',18)}</button>
   </div>
   <div class="donut dash-donut">
    <svg viewBox="0 0 120 120">
     <circle class="dash-donut-track" cx="60" cy="60" r="48" fill="none" stroke-width="13"/>
     ${segments}
    </svg>
    <div class="dash-donut-center">
     <strong>${ratio}%</strong>
     <small>Encaissé</small>
    </div>
   </div>
   <div class="ringLegend dash-ring-legend">
    ${split.map(([label,n,c])=>{
     const pct=rows.length?Math.round(n*100/rows.length):0
     return `<div class="dash-ring-row"><span class="dash-ring-name"><i style="background:${c}"></i>${label}</span><span class="dash-ring-val"><b>${n}</b><em>${pct}%</em></span></div>`
    }).join('')}
   </div>
  </div>
 </section>

 <section class="panel dash-priorities" id="dash-priorities" aria-labelledby="dash-priority-title"></section>

 <section class="panel recent dash-recent">
  <div class="panelTitle dash-recent-head">
   <div class="dash-recent-title">
    <h2>Derniers encaissements</h2>
    <span class="dash-count-pill">${monthPayments.length} ce mois</span>
   </div>
   <button type="button" class="dash-link-btn" onclick="go('payments')">Voir tout ${icon('arrow',15)}</button>
  </div>
  <div class="tableWrap">
   <table>
    <thead>
     <tr>
      <th>Locataire</th>
      <th>Bien immobilier</th>
      <th>Date</th>
      <th>Mode</th>
      <th class="dash-col-right">Montant</th>
      <th class="dash-col-right">Quittance</th>
     </tr>
    </thead>
    <tbody>
     ${recentPayments.map(p=>{
      const tenant=p.snapshot?.tenant||{name:'Locataire'}
      const property=p.snapshot?.property||{name:'Bien'}
      const mm=methodMeta(p.method)
      return `<tr onclick="showReceipt(${p.id})">
       <td><div class="dash-tenant-cell"><b class="avatar">${initial(tenant.name)}</b><div><span class="dash-tenant-name">${esc(tenant.name)}</span>${p.receipt?`<small class="dash-receipt-ref">${esc(p.receipt)}</small>`:''}</div></div></td>
       <td><span class="dash-prop-name">${esc(property.name)}</span></td>
       <td><span class="dash-date-cell">${fmtDate(p.date)}</span></td>
       <td><span class="dash-method ${mm.cls}">${icon(mm.ic,14)}${esc(p.method)}</span></td>
       <td class="dash-col-right"><span class="dash-amount">${money(p.amount)}</span></td>
       <td class="dash-col-right"><button type="button" class="dash-receipt-btn" title="Ouvrir la quittance" onclick="event.stopPropagation();showReceipt(${p.id})">${icon('receipt',15)}<span>Quittance</span></button></td>
      </tr>`
     }).join('')||`<tr class="dash-empty-row"><td colspan="6"><div class="dash-empty-box">${icon('wallet',22)}<span>Aucun encaissement enregistré pour ${esc(fmtMonth(month))}.</span>${canWrite()?`<button type="button" class="btn primary" onclick="collect()">${icon('plus',16)}Encaisser un loyer</button>`:''}</div></td></tr>`}
    </tbody>
   </table>
  </div>
 </section>`
 drawGraph()
 renderPriorities(rows)
}
function drawGraph(){
 const box=el('chart')
 if(!box)return
 const W=box.clientWidth,H=box.clientHeight-32
 if(W<=73||H<=20)return
 const data=Array.from({length:range},(_,i)=>{const m=shiftMonth(month,i-range+1);return {m,...totals(m)}})
 const raw=Math.max(1000,...data.map(d=>d.due))/4
 const base=10**Math.floor(Math.log10(raw))
 const step=Math.ceil(raw/base*2)/2*base
 const slot=Math.max(0,(W-73)/(range-1)),rectH=Math.max(0,H+20)
 const x=i=>49+i*slot,y=n=>H-(H-8)*n/(step*4)
 const line=key=>data.map((d,i)=>{
  if(!i)return 'M'+x(i)+' '+y(d[key])
  const mid=(x(i-1)+x(i))/2
  return `C${mid} ${y(data[i-1][key])} ${mid} ${y(d[key])} ${x(i)} ${y(d[key])}`
 }).join('')
 const axis=n=>n?(n>=1e6?(n/1e6).toLocaleString('fr-FR')+' M':n/1000+' k'):'0'
 const isDark=document.documentElement.getAttribute('data-theme')==='dark'
 const gridStroke=isDark?'#24344D':'#E2E8F0'
 const dueStroke=isDark?'#64748B':'#94A3B8'
 const paidStroke='#10B981'
 const dotStroke=isDark?'#111C2E':'#FFFFFF'
 box.innerHTML=`<svg width="100%" height="100%"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#10B981" stop-opacity="${isDark?'.32':'.24'}"/><stop offset="1" stop-color="#10B981" stop-opacity=".01"/></linearGradient></defs>
 ${[0,1,2,3,4].map(i=>`<path d="M49 ${y(step*i)}H${W-12}" stroke="${gridStroke}" stroke-dasharray="4 4"/><text x="0" y="${y(step*i)+4}">${axis(step*i)}</text>`).join('')}
 <path d="${line('paid')} V${H} H49Z" fill="url(#shade)"/>
 <path d="${line('due')}" stroke="${dueStroke}" stroke-dasharray="6 5" fill="none" stroke-width="2"/>
 <path d="${line('paid')}" stroke="${paidStroke}" fill="none" stroke-width="3" stroke-linecap="round"/>
 ${data.map((d,i)=>`<circle cx="${x(i)}" cy="${y(d.paid)}" r="4.5" stroke="${dotStroke}" fill="${paidStroke}" stroke-width="2.5"/>
 ${W<335&&range===12&&i%3!==2||range>6&&W>=335&&W<540&&i%2===0?'':`<text text-anchor="middle" x="${x(i)}" y="${H+26}">${cap(displayDate(d.m+'-01',{month:'short'}))}</text>`}
 <rect x="${Math.max(0,x(i)-slot/2)}" width="${slot}" height="${rectH}" fill="transparent" data-index="${i}"/>`).join('')}</svg><div class="tip" hidden></div>`
 const tip=box.lastElementChild
 box.onpointermove=e=>{
  const i=e.target.dataset.index
  if(!i)return
  const d=data[i]
  const pct=d.due?Math.round(d.paid*100/d.due):0
  tip.innerHTML=`<b>${fmtMonth(d.m)}</b><div class="dash-tip-row"><span>Encaissés</span><strong>${money(d.paid)}</strong></div><div class="dash-tip-row"><span>Attendus</span><strong>${money(d.due)}</strong></div><div class="dash-tip-row rate"><span>Taux</span><strong>${pct}%</strong></div>`
  tip.hidden=false
  tip.style.left=Math.min(Math.max(0,W-tip.offsetWidth),Math.max(0,x(+i)-95))+'px'
 }
 box.onpointerleave=()=>tip.hidden=true
}
window.addEventListener('resize',drawGraph)

// The selected period controls rents, the calendar and lease deadlines.
// Active departures remain visible until the settlement is paid in full.
const renderPriorities=(()=>{
 let choice={}
 const nameKey=s=>s.trim().replace(/\s+/g,' ').toLocaleLowerCase('fr').normalize('NFC')
 const byDate=(a,b)=>a.date.localeCompare(b.date)
 const pageSize=3
 return rows=>{
  const root=el('dash-priorities')
  const now=today(), current=now.startsWith(month)
  const datePlus=n=>new Date(Date.parse(now)+n*86400000).toISOString().slice(0,10)
  const properties=new Map(state.properties.map(p=>[p.id,p.name]))
  const names=new Map(state.contacts.map(c=>[c.id,c.name]))
  const leases=new Map(state.leases.map(l=>[l.id,l]))
  const visits=agendaRows().filter(v=>v.date.startsWith(month))
  const personal=visits.filter(v=>nameKey(v.agent)===nameKey(sessionUser.name))
  const key=[sessionUser.id,sessionUser.role,sessionUser.agencyId,month].join('/')
  if(choice.key!==key) choice={key,mine:sessionUser.role==='agent'&&personal.length>0,tab:'',offset:0}
  const exits=state.inspections.filter(x=>x.type==='Sortie')
  const settled=new Map(state.settlements.map(r=>[r.leaseId,r]))
  const paid=new Set((state.returns||[]).map(r=>r.leaseId))
  const quotes=new Map(state.quotes.map(r=>[r.leaseId,r]))
  const confirmed=new Set(state.deposits.map(d=>d.leaseId))
  const common=l=>({id:l.id,name:names.get(l.tenantId),property:properties.get(l.propertyId)})
  const departures=[]
  for(const x of exits){
   const s=settled.get(x.leaseId)
   if(s&&(!(s.extra||s.refund)||paid.has(x.leaseId)))continue
   const q=quotes.get(x.leaseId)
   const label=s?s.extra?'Complément en attente':'Restitution en attente':
    x.status!=='Validé'?'Sortie en brouillon':q?.status!=='Validé'?'Devis à finaliser':
    !confirmed.has(x.leaseId)?'Dépôt à vérifier':'Décompte à établir'
   departures.push({...common(leases.get(x.leaseId)),date:x.date,label,detail:'Sortie du '+fmtDate(x.date)})
  }
  departures.sort(byDate)
  const deadlines=state.leases.filter(l=>current?l.end>=now&&l.end<=datePlus(30):l.end.startsWith(month))
    .map(l=>({...common(l),date:l.end,label:'Fin du bail',detail:fmtDate(l.end)})).sort(byDate)
  const arrears=rows.filter(l=>l.late).map(l=>({...common(l),date:l.dueDate,balance:l.balance,label:money(l.balance),detail:'Échéance du '+fmtDate(l.dueDate)})).sort(byDate)
  function draw(){
   const agenda=(choice.mine?personal:visits).map(v=>({
    id:v.id,date:v.date,name:v.type+' · '+names.get(v.clientId),property:properties.get(v.propertyId),
    label:(v.date===now?'Aujourd’hui':v.date===datePlus(1)?'Demain':fmtDate(v.date))+' · '+v.time,
    detail:v.agent
   }))
   if(current)agenda.sort((a,b)=>Number(a.date<now)-Number(b.date<now))
   const tabs={
    visits:{title:'Visites',icon:'visit',rows:agenda,action:'Ouvrir',open:openVisit,
     hint:'Rendez-vous planifiés · '+fmtMonth(month),empty:choice.mine?'Aucune visite à votre nom ce mois-ci.':'Aucune visite planifiée sur la période.'},
    late:{title:'Retards',icon:'clock',rows:arrears,action:canWrite()?'Encaisser':'Voir le bail',
     open:id=>canWrite()?collect(id,month):showRecord('leases',id),
     hint:'Loyers de '+fmtMonth(month).toLocaleLowerCase('fr')+' · '+money(arrears.reduce((n,r)=>n+r.balance,0))+' en retard',
     empty:'Aucun loyer en retard sur la période.'},
    leases:{title:'Fins de bail',icon:'file',rows:deadlines,action:'Voir le bail',open:id=>showRecord('leases',id),
     hint:current?'Échéances d’aujourd’hui aux 30 prochains jours':'Baux se terminant en '+fmtMonth(month).toLocaleLowerCase('fr'),
     empty:'Aucun bail à échéance sur la période.'},
    departures:{title:'Départs',icon:'shield',rows:departures,action:'Voir le dossier',open:openDeposit,
     hint:'Départs en cours · Toutes périodes',empty:'Tous les dossiers de départ sont à jour.'}
   }
   if(!choice.tab){
    const order=sessionUser.role==='manager'?['late','departures','leases','visits']:Object.keys(tabs)
    choice.tab=order.find(k=>tabs[k].rows.length)||'visits'
   }
   const tab=tabs[choice.tab]
   const count=tab.rows.length
   if(choice.offset>=count)choice.offset=0
   root.innerHTML=`
    <div class="dash-top"><h2 id="dash-priority-title">Priorités opérationnelles</h2>
     ${choice.tab==='visits'?`<select aria-label="Filtrer les visites">
      <option value="agency">Toute l’agence (${visits.length})</option>
      <option value="mine" ${choice.mine?'selected':''}>Mes visites (${personal.length})</option></select>`:''}</div>
    <div class="dash-tabs" role="group" aria-label="Catégories de priorités">${Object.entries(tabs).map(([k,t])=>`
     <button type="button" data-tab="${k}" aria-pressed="${k===choice.tab}">${icon(t.icon,17)}${t.title}<b>${t.rows.length}</b></button>`).join('')}</div>
    <div class="dash-sub"><span>${esc(tab.hint)}</span>
     ${count>pageSize?`<div><button class="icon-btn" aria-label="Précédents" data-move="-1" ${choice.offset?'':'disabled'}>${icon('chevron',15)}</button>
     ${choice.offset+1}–${Math.min(choice.offset+pageSize,count)} sur ${count}
     <button class="icon-btn" aria-label="Suivants" data-move="1" ${choice.offset+pageSize>=count?'disabled':''}>${icon('chevron',15)}</button></div>`:''}</div>
    ${tab.rows.slice(choice.offset,choice.offset+pageSize).map(row=>`
     <button class="dash-task" data-item="${row.id}">
      <span class="dash-glyph ${choice.tab}">${icon(tab.icon,19)}</span>
      <span>${esc(row.name)}<small>${esc(row.property)}</small></span>
      <span>${esc(row.label)}<small>${esc(row.detail)}</small></span>
      <span>${tab.action}${icon('arrow',15)}</span></button>`).join('')||`<div class="dash-clear">${icon('check',18)}${tab.empty}</div>`}`
   const filter=root.querySelector('select')
   if(filter)filter.onchange=()=>{choice.mine=filter.value==='mine';choice.offset=0;draw();root.querySelector('select').focus({preventScroll:true})}
   root.onclick=e=>{
    const button=e.target.closest('button')
    if(!button)return
    const {item,tab:key,move}=button.dataset
    if(item)return tab.open(+item)
    if(key){choice.tab=key;choice.offset=0}
    if(move)choice.offset+=Number(move)*pageSize
    draw()
    const focus=move?root.querySelector(`[data-move="${move}"]:enabled`):null
    ;(focus||root.querySelector('[aria-pressed=true]')).focus({preventScroll:true})
   }
  }
  draw()
  injectSubscriptionReceiptBanner()
 }

 async function injectSubscriptionReceiptBanner(){
  const content=el('content')
  if(!content || isAdmin()) return
  try{
    const data=await api('subscription/receipt')
    if(!data?.receipt) return
    const r=data.receipt, ag=data.agency
    let slot=document.getElementById('dashSubReceiptBanner')
    if(!slot){
      slot=document.createElement('section')
      slot.id='dashSubReceiptBanner'
      slot.className='panel'
      slot.style.cssText='margin-bottom:16px;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-left:4px solid #064E3B;background:linear-gradient(135deg,#ecfdf5 0%,#ffffff 100%)'
      content.prepend(slot)
    }
    const statusColor=r.status==='Actif'?'#059669':r.status==='Essai'?'#2563eb':'#d97706'
    slot.innerHTML=`
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <span style="padding:4px 10px;border-radius:999px;background:${statusColor}1a;color:${statusColor};font-weight:700;font-size:12px">Abonnement ${esc(r.plan)} · ${esc(r.status)}</span>
        <span style="font-size:13.5px;color:#0f172a"><strong>${money(r.amount)}</strong> / mois · Échéance : <strong>${fmtDate(r.renewal)}</strong> · Réf. <code>${esc(r.reference)}</code></span>
      </div>
      <button type="button" class="btn primary" id="openSubReceiptBtn">${icon('receipt',16)} Mon reçu d’abonnement</button>`
    slot.querySelector('#openSubReceiptBtn').onclick=()=>{
      const brand=window.SAAS_BRANDING||{name:'LOGIS AFRICA PRO',email:'',phone:'',address:''}
      const html=`<div style="border:2px solid #064E3B;border-radius:12px;padding:20px;background:#fff;color:#0f172a">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;border-bottom:2px solid #064E3B;padding-bottom:12px;margin-bottom:16px">
          <div><h2 style="margin:0;color:#064E3B">${esc(brand.name||'LOGIS AFRICA PRO')}</h2><small>${esc(brand.address||'')} · ${esc(brand.phone||'')} · ${esc(brand.email||'')}</small></div>
          <div style="text-align:right"><strong>REÇU D’ABONNEMENT SAAS</strong><br><code>${esc(r.reference)}</code></div>
        </div>
        <p><strong>Client / Agence :</strong> ${esc(ag?.name||'Mon agence')} (Agence n° ${ag?.id||sessionUser.agencyId})<br><strong>Date d’émission :</strong> ${fmtDate(String(r.issuedAt).slice(0,10))}<br><strong>Statut :</strong> ${esc(r.status)}</p>
        <table style="width:100%;border-collapse:collapse;margin:14px 0">
          <thead><tr><th style="text-align:left;padding:8px;border:1px solid #cbd5e1;background:#f8fafc">Formule souscrite</th><th style="text-align:left;padding:8px;border:1px solid #cbd5e1;background:#f8fafc">Périodicité</th><th style="text-align:left;padding:8px;border:1px solid #cbd5e1;background:#f8fafc">Prochaine échéance</th><th style="text-align:right;padding:8px;border:1px solid #cbd5e1;background:#f8fafc">Montant</th></tr></thead>
          <tbody><tr><td style="padding:8px;border:1px solid #cbd5e1"><strong>${esc(r.plan)}</strong></td><td style="padding:8px;border:1px solid #cbd5e1">${esc(r.period)}</td><td style="padding:8px;border:1px solid #cbd5e1">${fmtDate(r.renewal)}</td><td style="padding:8px;border:1px solid #cbd5e1;text-align:right;font-weight:800;color:#064E3B">${money(r.amount)}</td></tr></tbody>
        </table>
        <p style="font-size:12px;color:#475569">Ce reçu officiel atteste de la souscription active de votre espace sur ${esc(brand.name||'LOGIS AFRICA PRO')}.</p>
      </div>`
      const box=modal('Reçu d’abonnement · '+r.reference,`<div class="stack">${html}<div style="display:flex;justify-content:flex-end;gap:10px"><button class="btn" onclick="closeModal()">Fermer</button><button class="btn primary" id="printSubRecBtn">${icon('print',16)} Imprimer / PDF</button></div></div>`,700)
      box.querySelector('#printSubRecBtn').onclick=()=>printSheet('Recu-Abonnement-'+r.reference,html)
    }
  }catch{}
 }
})()
