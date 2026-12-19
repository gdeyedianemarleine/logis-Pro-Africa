let range=6
function shiftMonth(m,n){
 const date=new Date(m+'-01')
 date.setUTCMonth(date.getUTCMonth()+n)
 return date.toISOString().slice(0,7)
}
function ledger(m){
 const paid=new Map()
 for(const p of state.payments)if(!p.rejectedAt&&p.month===m)paid.set(p.leaseId,(paid.get(p.leaseId)||0)+p.amount)
 const now=today()
 return state.leases.filter(l=>l.start.slice(0,7)<=m&&l.end.slice(0,7)>=m).map(l=>{
   const scheduled=m+'-'+String(l.dueDay).padStart(2,'0')
   const dueDate=scheduled<l.start?l.start:scheduled>l.end?l.end:scheduled
   const rent=state.rentTerms?.[l.id+'/'+m]?.amount??l.rent
   const balance=Math.max(0,rent-(paid.get(l.id)||0))
   return {...l,rent,balance,dueDate,late:balance>0&&dueDate<now}
 })
}
function outstanding(){return ledger(month).filter(l=>l.balance>0)}
function totals(m){
 const rows=ledger(m)
 const due=rows.reduce((sum,l)=>sum+l.rent,0)
 const balance=rows.reduce((sum,l)=>sum+l.balance,0)
 return {due,balance,paid:due-balance,rows}
}
function transactionVisits(){
 const visits=agendaRows()
 const names=new Map(state.properties.map(p=>[p.id,p.name]))
 return `<div class="stack"><h3>Visites planifiées · ${visits.length}</h3>
 ${visits.slice(0,5).map(v=>`<button class="match" onclick="openVisit(${v.id})">${icon('visit')}${esc(names.get(v.propertyId)||'Visite #'+v.id)}<small>${fmtDate(v.date)} · ${esc(v.time)}</small></button>`).join('')||'Aucun rendez-vous planifié.'}
 <button type="button" class="btn" onclick="go('visits')">Toutes les visites</button></div>`
}
function landMetrics(){
 const sales=state.lots.filter(l=>l.status==='Vendu')
 const projects=new Map(state.developments.map(d=>[d.id,d]))
 const date=today()
 const free=state.lots.filter(l=>l.status==='Disponible'&&!l.held&&projects.has(l.developmentId)&&
   !logisLand.reasons(projects.get(l.developmentId),l,state.mandates||[],date).length&&
   !globalThis.logisOptionLock?.({...l,clientId:null},state.caseFiles||[],date).length)
 const active=(state.prospects||[]).filter(p=>!['Converti','Perdu'].includes(p.stage))
 const metrics=[
  ['lots','Lots disponibles',free.length,'Vendables après contrôles'],
  ['lots','Lots vendus',sales.length,'Sur '+state.lots.filter(l=>l.status!=='Inactif').length+' lots actifs'],
  ['developments','Lotissements',state.developments.length,'Opérations foncières'],
  ['crm','Prospects actifs',active.length,'Hors dossiers convertis ou perdus']
 ]
 return metrics
}
// GEO058–059. Les tracés de la carte locale ne sont pas des visas de lots.
function landCoverage(data,date,projectId=0){
 const programs=new Map((data.developments||[]).filter(d=>!projectId||projectId===d.id).map(d=>[d.id,d]))
 const all=new Map((data.lots||[]).filter(l=>programs.has(l.developmentId)).map(l=>[l.id,l]))
 const surveys=new Map(),pending=[],answers=[]
 const valid=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d)
 const days=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000
 let incomplete=0
 for(const file of data.caseFiles||[]){
   if(file.stage==='archived')continue
   const lot=all.get(file.linkedId),d=file.details||{}
   if(!lot)continue
   if(file.caseType==='lotSurvey'){
     if(!d.points||lot.status==='Inactif')continue
     const prior=surveys.get(lot.id)
     if(!prior||prior.id<file.id)surveys.set(lot.id,file)
   }
   if(file.caseType!=='urbanDeposit')continue
   if(!valid(d.requested)||d.requested>date){incomplete++;continue}
   if(d.received||d.response){
     if(!d.response||!valid(d.received)||d.received>date||d.received<d.requested){incomplete++;continue}
     answers.push({file,lot,days:days(d.requested,d.received)})
   }else pending.push({file,lot,days:days(d.requested,date),late:!!d.expected&&date>=d.expected})
 }
 const groups={none:[],indicative:[],approved:[]}
 for(const lot of all.values()){
   if(lot.status==='Inactif')continue
   const file=surveys.get(lot.id),program=programs.get(lot.developmentId)
   let key='none'
   if(file){
     const check=caseTools.review(caseTools.find('lotSurvey'),file.details,{record:lot,state:{developments:[program]},today:date})
     if(check.metrics['Aire projetée'])key=file.stage==='approved'&&!check.errors.length?'approved':'indicative'
   }
   groups[key].push({lot,file})
 }
 const total=Object.values(groups).reduce((n,g)=>n+g.length,0)
 return {programs,groups,total,pending:pending.sort((a,b)=>b.days-a.days),answers,incomplete,
   mean:answers.length?answers.reduce((n,r)=>n+r.days,0)/answers.length:null}
}
function landDesk(){
 if(!state.caseFiles||!state.developments?.length||!allows('lots')||!allows('caseFiles'))return ''
 return `<section class="panel land-desk" aria-label="Suivi cadastral">
 <header><div><h2>Suivi cadastral</h2><small>Registre interne · ${fmtDate(today())}</small></div>
 <select aria-label="Lotissement à suivre" data-program><option value="">Tous les lotissements</option>
 ${state.developments.map(d=>`<option value="${d.id}">${esc(d.name)} · ${esc(d.city||'')} #${d.id}</option>`).join('')}</select></header>
 <div data-land-metrics></div><div data-parcel-view></div>
 <div class="ld-detail" hidden><label>Afficher <select data-kind-land aria-label="Lots ou demandes à examiner"></select></label>
 <div data-land-results aria-live="polite"></div></div></section>`
}
function bindLandDesk(){
 if(!state.caseFiles||!state.developments?.length)return
 const node=el('content').querySelector('.land-desk')
 if(!node)return
 const q=s=>node.querySelector(s),select=q('[data-program]'),filter=q('[data-kind-land]')
 const labels={none:'Sans tracé',indicative:'Tracés indicatifs',approved:'Tracés visés',pending:'Demandes en attente',answers:'Réponses reçues'}
 const keys=Object.keys(labels)
 let report,offset=0
 function draw(){
  report=landCoverage(state,today(),Number(select.value))
  globalThis.parcelView?.mount(q("[data-parcel-view]"),report,report.programs.get(Number(select.value)))
  const {groups,total,pending,answers,mean,incomplete}=report
  const item=(key,n,caption)=>`<button type="button" class="ld-${key}" data-group="${key}" aria-expanded="false">
   <span>${labels[key]}</span><strong>${n}</strong><small>${caption}</small></button>`
  const totalMapped=total-groups.none.length
  q('[data-land-metrics]').innerHTML=`<div class="ld-grid"><section>
   <h3>Couverture des lots actifs</h3>
   <div class="ld-actions">${keys.slice(0,3).map(key=>item(key,groups[key].length,total?Math.round(groups[key].length*100/total)+' % du total':'Aucun lot actif')).join('')}</div>
   <small>${totalMapped} / ${total} avec contour · Dernier dossier de lot non archivé. Les plans locaux et les visas du lotissement sont exclus.</small>
   </section><section><h3>Demandes d’état foncier</h3>
   <div class="ld-actions">${item('pending',pending.length,pending.length?'Plus ancienne · '+pending[0].days+' j':'Aucune attente')}
   ${item('answers',mean===null?'—':mean.toLocaleString('fr-FR',{maximumFractionDigits:1})+' j','Moyenne · '+answers.length+' retour'+(answers.length>1?'s':''))}</div>
   <small>Jours calendaires par dossier non archivé. ${incomplete?'Dates ou références à compléter · '+incomplete+' dossier(s) exclu(s).':''}</small></section></div>
   <footer><button type="button" class="btn" data-controls>Contrôles et visas</button>
   ${select.value&&canWrite('developments')?'<button type="button" class="btn primary" data-plan>Ouvrir la carte du lotissement</button>':''}</footer>`
  filter.innerHTML=keys.map(k=>`<option value="${k}">${labels[k]} (${(groups[k]||report[k]).length})</option>`).join('')
  q('.ld-detail').hidden=true
 }
 function details(){
  const key=filter.value,rows=report.groups[key]||report[key],limit=6
  q('.ld-detail').hidden=false
  node.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-expanded',b.dataset.group===key))
  q('[data-land-results]').innerHTML=rows.slice(offset,offset+limit).map(({lot,file,days,late})=>{
   const project=report.programs.get(lot.developmentId)
   return `<div class="ld-row"><div><strong>${esc(project.name)} · ${lot.blockCode?'Îlot '+esc(lot.blockCode)+' · ':''}Lot ${esc(lot.number)}</strong>
    <small>${file?'Dossier #'+file.id+' · ':''}${days===undefined?labels[key]:days+' j · '+fmtDate(file.details.requested)+(late?' · Relance due':'')}</small></div>
    <button type="button" class="btn" data-lot="${lot.id}">Fiche lot</button>
    ${canWrite('caseFiles')&&!file?`<button type="button" class="btn" data-trace="${lot.id}">Saisir le tracé</button>`:''}</div>`
  }).join('')||'<p>Aucun dossier pour ce filtre.</p>'
  if(rows.length>limit)q('[data-land-results]').insertAdjacentHTML('beforeend',`<footer>
    <button class="btn" type="button" data-page-land="-1" ${!offset?'disabled':''}>Précédent</button>
    <small>${offset+1}–${Math.min(offset+limit,rows.length)} sur ${rows.length}</small>
    <button class="btn" type="button" data-page-land="1" ${offset+limit>=rows.length?'disabled':''}>Suivant</button></footer>`)
 }
 select.onchange=draw
 filter.onchange=()=>{offset=0;details()}
 node.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const d=b.dataset
  if(d.group){
   if(b.getAttribute('aria-expanded')==='true'){q('.ld-detail').hidden=true;b.setAttribute('aria-expanded','false');return}
   filter.value=d.group;offset=0;details();filter.focus()
  }
  if(d.pageLand){offset+=Number(d.pageLand)*6;details();filter.focus()}
  if(d.lot)showRecord('lots',Number(d.lot))
  if(d.trace)newCaseFile('lotSurvey',{linkedId:Number(d.trace),details:{plan:report.programs.get(state.lots.find(l=>l.id===Number(d.trace)).developmentId).planVersion}})
  if('plan' in d)openSurvey(report.programs.get(Number(select.value)))
  if('controls' in d)go('caseFiles')
 }
 draw()
}

function transactionDashboard(){
 const metrics=landMetrics()
 el('content').innerHTML=`<section class="stack">
  <div class="lp-kpis">${metrics.map(([route,label,value,detail])=>`<button type="button" class="lp-kpi" onclick="go('${route}')"><span>${label}</span><strong>${value}</strong><small>${detail}</small></button>`).join('')}</div>
  ${landDesk()}
  <section aria-label="Activités de l’agence" data-activities></section>
  ${window.logisNavigation?.dashboard()||''}
  <section class="panel stack" style="padding:18px"><h2>Transactions immobilières</h2>
   <div class="actions" style="display:flex;flex-wrap:wrap;gap:10px">
    ${canWrite('prospects')?'<button class="btn primary" onclick="openProspectForm()">Nouveau prospect</button>':''}
    <button class="btn" onclick="openProspectTools()">Atelier de prospection</button>
    <button class="btn" onclick="openClientMatch()">Comparer des clients</button>
    ${state.caseFiles?'<button class="btn" onclick="go(\'caseFiles\')">Contrôles et visas</button>':''}
   </div>
   <p>Créez un lotissement, ajoutez les lots et vérifiez leur disponibilité avant d’organiser une visite.</p>
  </section>
  <section class="panel" style="padding:18px">${transactionVisits()}</section>
 </section>`
 bindLandDesk()
 renderPriorities([])
}

function dashboard(){
 if(state.transactionOnly)return transactionDashboard()
 const {due,balance,paid,rows}=totals(month)
 const occupied=new Set(rows.map(l=>l.propertyId)).size
 const count=state.properties.filter(p=>(!p.mergedFrom||month>=p.mergedAt.slice(0,7))&&(!p.mergedInto||month<(p.mergedIntoAt||p.mergedAt).slice(0,7))).length
 const occRate=count?Math.round(occupied*100/count):0
 const full=rows.filter(l=>!l.balance).length
 const late=rows.filter(l=>l.late).length
 const partial=rows.filter(l=>!l.late&&l.balance>0&&l.rent!==l.balance).length
 const upcoming=Math.max(0,rows.length-full-partial-late)
 const ratio=due?Math.round(paid*100/due):0
 const activeTenants=new Set(rows.map(r=>r.tenantId)).size
 const openTickets=(state.tickets||[]).filter(t=>['Ouvert','Assigné','En cours'].includes(t.status)).length
 const sum=n=>Number(n||0).toLocaleString('fr-FR')+' <em>FCFA</em>'
 // Les versements du mois de caisse incluent les arriérés et avances.
 const cash=state.payments.filter(p=>!p.rejectedAt&&p.date.slice(0,7)===month).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
 const pastDue=rows.filter(l=>l.late).sort((a,b)=>a.dueDate.localeCompare(b.dueDate))
 const upcomingDue=rows.filter(l=>l.balance&&!l.late).sort((a,b)=>a.dueDate.localeCompare(b.dueDate))
 const totalCash=cash.reduce((n,p)=>n+p.amount,0)
 const lateAmount=pastDue.reduce((n,l)=>n+l.balance,0)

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
 const monthPayments=state.payments.filter(p=>!p.rejectedAt&&p.month===month).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
 const recentPayments=monthPayments.slice(0,6)

 const methodMeta=m=>{
  const lower=String(m||'').toLowerCase()
  if(lower.includes('esp'))return {ic:'bank',cls:'cash'}
  if(lower.includes('vir')||lower.includes('banq')||lower.includes('ch'))return {ic:'building',cls:'bank'}
  return {ic:'phone',cls:'mobile'}
 }

 el('content').innerHTML=`
 ${state.service==='both'?`<section aria-label="Activité foncière" style="margin-bottom:16px"><div class="lp-kpis">${landMetrics().map(([route,label,value,detail])=>`<button type="button" class="lp-kpi" onclick="go('${route}')"><span>${label}</span><strong>${value}</strong><small>${detail}</small></button>`).join('')}</div></section>`:''}
 ${state.service==='both'?landDesk():''}
 <section class="dash-hero" aria-label="Trésorerie et échéances">
  <div class="dash-summary-top">
   <h2 class="dash-hero-title">Point mensuel</h2>
   <div class="dash-hero-nav" role="group" aria-label="Navigation mensuelle">
    <button type="button" class="dash-period-btn" aria-label="Mois précédent" ${month==='1900-01'?'disabled':''} onclick="month=shiftMonth(month,-1);render()">${icon('left',16)}</button>
    <button type="button" class="dash-period-btn label" onclick="chooseMonth()">${icon('calendar',15)}${esc(fmtMonth(month))}</button>
    <button type="button" class="dash-period-btn" aria-label="Mois suivant" ${month==='9999-12'?'disabled':''} onclick="month=shiftMonth(month,1);render()">${icon('right',16)}</button>
   </div>
  </div>
  <div class="dash-summary-figures">
   <button type="button" data-flow="cash">
    <span>Encaissements du mois ${icon('arrow',16)}</span>
    <strong>${sum(totalCash)}</strong>
    <small>${cash.length} règlement${cash.length>1?'s':''} · Toutes périodes de loyer</small>
   </button>
   <button type="button" data-flow="late" class="${late?'has-overdue':''}">
    <span>Loyers en retard ${icon('arrow',16)}</span>
    <strong>${sum(lateAmount)}</strong>
    <small>${late?late+' retard'+(late>1?'s':'')+' · Depuis le '+fmtDate(pastDue[0].dueDate):'Aucun retard'}</small>
   </button>
   <button type="button" data-flow="upcoming">
    <span>À venir ${icon('arrow',16)}</span>
    <strong>${sum(balance-lateAmount)}</strong>
    <small>${upcomingDue.length?'Prochaine échéance le '+fmtDate(upcomingDue[0].dueDate):'Aucune échéance à venir'}</small>
   </button>
  </div>
 </section>
 <nav class="lp-quick-actions dash-quick-bar"  aria-label="Actions rapides">
  ${canWrite('payments')?`<button type="button" class="lp-quick-btn dash-qa-primary" onclick="collect()"><i>${icon('wallet',16)}</i>Encaisser un loyer</button>
  ` : ''}
  ${canWrite('contacts')?`<button type="button" class="lp-quick-btn" onclick="openClientWizard()"><i>${icon('users',16)}</i>Nouveau client</button>
  `:''}
  ${canWrite('contacts')&&allows('scanner')?`<button type="button" class="lp-quick-btn" onclick="openIdScannerModal()"><i>${icon('camera',16)}</i>Scanner une pièce</button>`:''}
  ${canWrite('leases')?`
  <button type="button" class="lp-quick-btn" onclick="editRecord('leases')"><i>${icon('file',16)}</i>Nouveau bail</button>`:''}
  ${canWrite('recoveries')?`<button type="button" class="lp-quick-btn" onclick="go('recovery')"><i>${icon('alert',16)}</i>Relances${late?`<span class="dash-qa-badge danger">${late}</span>`:''}</button>`:''}
  ${canWrite('cashboxes')?`<button type="button" class="lp-quick-btn" onclick="go('cashbox')"><i>${icon('cash',16)}</i>Caisse du jour</button>`:''}
  ${canWrite('tickets')?`<button type="button" class="lp-quick-btn" onclick="go('maintenance')"><i>${icon('tools',16)}</i>Travaux${openTickets?`<span class="dash-qa-badge warn">${openTickets}</span>`:''}</button>`:''}
  <button type="button" class="lp-quick-btn dash-more" aria-expanded="false">Autres actions ${icon('chevron',15)}</button>
 </nav>

 <section aria-label="Activités de l’agence" data-activities></section>
 ${window.logisNavigation?.dashboard()||''}
 <section class="kpis dash-kpis" aria-label="Indicateurs clés">
  <button type="button" class="panel kpi dash-kpi dash-kpi-hero" data-flow="rent">
   <div class="dash-kpi-head">
    <span class="dash-kpi-label"><i>${icon('wallet',18)}</i>Loyers du mois réglés</span>
    <span class="dash-kpi-pill hero">${due?ratio+'%':'Non applicable'}</span>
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

 <div id="start-guide"></div>
 <section class="panel owner-panel" id="owner-panel"></section>
 <section class="graphs dash-graphs">
  <div class="panel graph dash-chart-panel">
   <div class="panelTitle dash-panel-head">
    <div>
     <h2>Évolution des loyers</h2>
     <p class="dash-panel-sub"><span id="dash-range" aria-live="polite"></span></p>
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
     ${due?'<strong>'+ratio+'%</strong>':'<small>Non applicable</small>'}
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
    <h2>Derniers règlements de loyer</h2>
    <span class="dash-count-pill">${monthPayments.length} · ${esc(fmtMonth(month))}</span>
   </div>
   <button type="button" class="dash-link-btn" onclick="go('payments')">Tous les paiements ${icon('arrow',15)}</button>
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
      <th class="dash-col-right">Justificatif</th>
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
       <td class="dash-col-right"><button type="button" class="dash-receipt-btn" title="Ouvrir le justificatif" onclick="event.stopPropagation();showReceipt(${p.id})">${icon('receipt',15)}<span>${p.snapshot?.balance===0?'Quittance':'Reçu'}</span></button></td>
      </tr>`
     }).join('')||`<tr class="dash-empty-row"><td colspan="6"><div class="dash-empty-box">${icon('wallet',22)}<span>Aucun encaissement enregistré pour ${esc(fmtMonth(month))}.</span>${canWrite('payments')?`<button type="button" class="btn primary" onclick="collect()">${icon('plus',16)}Encaisser un loyer</button>`:''}</div></td></tr>`}
    </tbody>
   </table>
  </div>
 </section>`
 const extra=el('content').querySelector('.dash-more')
 if(!extra.previousElementSibling)extra.parentElement.remove()
 else if(!extra.previousElementSibling.previousElementSibling)extra.remove()
 else extra.onclick=()=>{
   const expanded=extra.parentElement.classList.toggle('expanded')
   extra.setAttribute('aria-expanded',String(expanded))
   extra.firstChild.textContent=expanded?'Réduire ':'Autres actions '
 }
 const flows={cash,rent:monthPayments,late:pastDue,upcoming:upcomingDue}
 el('content').querySelectorAll('[data-flow]').forEach(btn=>{
   btn.onclick=()=>openDashboardFlow(btn.dataset.flow,flows[btn.dataset.flow])
 })
 drawGraph()
 if(state.service==='both')bindLandDesk()
 renderPriorities(rows)
 renderOwnerBook()
 renderStartGuide()
 if(!state.agency[0].phone||!state.leases.length)el('content').prepend(el('start-guide'))
}
function openDashboardFlow(flow,entries){
 const cash=flow==='cash'||flow==='rent'
 const title={cash:'Encaissements',rent:'Loyers réglés',late:'Loyers en retard',upcoming:'Loyers à échoir'}[flow]
 const contacts=new Map(state.contacts.map(c=>[c.id,c.name]))
 const properties=new Map(state.properties.map(p=>[p.id,p.name]))
 const leases=new Map(state.leases.map(l=>[l.id,l]))
 const total=entries.reduce((n,e)=>n+(cash?e.amount:e.balance),0)
 const box=modal(title+' · '+fmtMonth(month),`<div class="stack">
  <strong>${money(total)} · ${entries.length} opération${entries.length>1?'s':''}</strong>
  <small>${flow==='rent'?'Paiements affectés aux loyers du mois sélectionné, quelle que soit la date du règlement.':cash?'Règlements reçus pendant le mois, y compris les avances et les arriérés. Ouvrez une ligne pour retrouver le justificatif.':'Soldes des loyers du mois sélectionné, classés par date d’échéance.'}</small>
  ${entries.map((e,i)=>{
    const lease=cash?leases.get(e.leaseId):e
    const tenant=e.snapshot?.tenant?.name||contacts.get(lease?.tenantId)||'Locataire'
    const property=e.snapshot?.property?.name||properties.get(lease?.propertyId)||'Bien'
    return `<button type="button" class="dash-flow-item" data-row="${i}">
     <span>${esc(tenant)} · ${esc(property)}
     <small>${cash?fmtDate(e.date)+' · Loyer de '+fmtMonth(e.month)+' · '+esc(e.receipt):'Échéance du '+fmtDate(e.dueDate)}</small></span>
     <span>${money(cash?e.amount:e.balance)}<small>${cash?'Voir le justificatif':canWrite('payments')?'Encaisser':'Voir le bail'} →</small></span>
    </button>`
  }).join('')||'<p>Aucune opération sur cette période.</p>'}
 </div>`,680)
 box.querySelectorAll('[data-row]').forEach(button=>{
   const item=entries[button.dataset.row]
   button.onclick=()=>cash?showReceipt(item.id):canWrite('payments')?collect(item.id,month):showRecord('leases',item.id)
 })
}
function drawGraph(){
 const box=el('chart')
 if(!box)return
 const W=box.clientWidth,H=box.clientHeight-32
 if(W<=73||H<=20)return
 const data=Array.from({length:range},(_,i)=>{const m=shiftMonth(month,i-range+1);return {m,...totals(m)}})
 const rangePaid=data.reduce((s,d)=>s+d.paid,0)
 const rangeDue=data.reduce((s,d)=>s+d.due,0)
 el('dash-range').textContent='Sur '+range+' mois · '+(rangeDue?Math.round(rangePaid*100/rangeDue)+' % encaissés · '+money(rangePaid)+' sur '+money(rangeDue):'Aucune échéance')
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
  tip.innerHTML=`<b>${fmtMonth(d.m)}</b><div class="dash-tip-row"><span>Encaissés</span><strong>${money(d.paid)}</strong></div><div class="dash-tip-row"><span>Attendus</span><strong>${money(d.due)}</strong></div><div class="dash-tip-row rate"><span>Taux</span><strong>${d.due?pct+'%':'Non applicable'}</strong></div>`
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
  window.mountClientAlerts?.()
  if(state.transactionOnly)return injectSubscriptionReceiptBanner()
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
   // Une vue partielle peut contenir une sortie dont le bail n’est plus accessible.
   const lease=leases.get(x.leaseId)
   if(!lease)continue
   const s=settled.get(x.leaseId)
   if(s&&(!(s.extra||s.refund)||paid.has(x.leaseId)))continue
   const q=quotes.get(x.leaseId)
   const label=s?s.extra?'Complément en attente':'Restitution en attente':
    x.status!=='Validé'?'Sortie en brouillon':q?.status!=='Validé'?'Devis à finaliser':
    !confirmed.has(x.leaseId)?'Dépôt à vérifier':'Décompte à établir'
   departures.push({...common(lease),date:x.date,label,detail:'Sortie du '+fmtDate(x.date)})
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
    late:{title:'Retards',icon:'clock',rows:arrears,action:canWrite('payments')?'Encaisser':'Voir le bail',
     open:id=>canWrite('payments')?collect(id,month):showRecord('leases',id),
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
    if(page!=='dashboard'||(!data?.receipt&&!data?.proforma))return
    const r=data.proforma?{...data.subscription,reference:data.proforma.reference}:data.receipt, ag=data.agency
    let slot=document.getElementById('dashSubReceiptBanner')
    if(!slot){
      slot=document.createElement('section')
      slot.id='dashSubReceiptBanner'
      slot.className='panel'
      slot.style.cssText='margin-bottom:16px;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-left:4px solid #064E3B;background:linear-gradient(135deg,#ecfdf5 0%,#ffffff 100%)'
      if(data.proforma)content.querySelector('.dash-kpis').after(slot)
      else content.append(slot)
    }
    const statusColor=r.status==='Actif'?'#059669':r.status==='Essai'?'#2563eb':'#d97706'
    slot.innerHTML=`
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <span style="padding:4px 10px;border-radius:999px;background:${statusColor}1a;color:${statusColor};font-weight:700;font-size:12px">Abonnement ${esc(r.plan)} · ${esc(r.status)}</span>
        <span style="font-size:13.5px;color:#0f172a"><strong>${money(r.amount)}</strong> / ${data.proforma?'an':'mois'} · Échéance : <strong>${fmtDate(r.renewal)}</strong> · Réf. <code>${esc(r.reference)}</code></span>
      </div>
      <button type="button" class="btn primary" id="openSubReceiptBtn">${icon('receipt',16)} Mon reçu d’abonnement</button>`
    if(data.proforma){
      const btn=slot.querySelector('#openSubReceiptBtn')
      btn.textContent='Ma proforma annuelle'
      btn.onclick=()=>showSubscriptionProforma(data.proforma)
      return
    }
    slot.querySelector('#openSubReceiptBtn').onclick=()=>{
      const brand=window.SAAS_BRANDING||{name:'LOGIS PRO AFRICA',email:'',phone:'',address:''}
      const html=`<div style="border:2px solid #064E3B;border-radius:12px;padding:20px;background:#fff;color:#0f172a">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;border-bottom:2px solid #064E3B;padding-bottom:12px;margin-bottom:16px">
          <div><h2 style="margin:0;color:#064E3B">${esc(brand.name||'LOGIS PRO AFRICA')}</h2><small>${esc(brand.address||'')} · ${esc(brand.phone||'')} · ${esc(brand.email||'')}</small></div>
          <div style="text-align:right"><strong>REÇU D’ABONNEMENT SAAS</strong><br><code>${esc(r.reference)}</code></div>
        </div>
        <p><strong>Client / Agence :</strong> ${esc(ag?.name||'Mon agence')} (Agence n° ${ag?.id||sessionUser.agencyId})<br><strong>Date d’émission :</strong> ${fmtDate(String(r.issuedAt).slice(0,10))}<br><strong>Statut :</strong> ${esc(r.status)}</p>
        <table style="width:100%;border-collapse:collapse;margin:14px 0">
          <thead><tr><th style="text-align:left;padding:8px;border:1px solid #cbd5e1;background:#f8fafc">Formule souscrite</th><th style="text-align:left;padding:8px;border:1px solid #cbd5e1;background:#f8fafc">Périodicité</th><th style="text-align:left;padding:8px;border:1px solid #cbd5e1;background:#f8fafc">Prochaine échéance</th><th style="text-align:right;padding:8px;border:1px solid #cbd5e1;background:#f8fafc">Montant</th></tr></thead>
          <tbody><tr><td style="padding:8px;border:1px solid #cbd5e1"><strong>${esc(r.plan)}</strong></td><td style="padding:8px;border:1px solid #cbd5e1">${esc(r.period)}</td><td style="padding:8px;border:1px solid #cbd5e1">${fmtDate(r.renewal)}</td><td style="padding:8px;border:1px solid #cbd5e1;text-align:right;font-weight:800;color:#064E3B">${money(r.amount)}</td></tr></tbody>
        </table>
        <p style="font-size:12px;color:#475569">Ce reçu officiel atteste de la souscription active de votre espace sur ${esc(brand.name||'LOGIS PRO AFRICA')}.</p>
      </div>`
      const box=modal('Reçu d’abonnement · '+r.reference,`<div class="stack">${html}<div style="display:flex;justify-content:flex-end;gap:10px"><button class="btn" onclick="closeModal()">Fermer</button><button class="btn primary" id="printSubRecBtn">${icon('print',16)} Imprimer / PDF</button></div></div>`,700)
      box.querySelector('#printSubRecBtn').onclick=()=>printSheet('Recu-Abonnement-'+r.reference,html)
    }
  }catch{}
 }
})()

const renderOwnerBook=(()=>{
 let prefs={}
 const cols=[['name','Propriétaire'],['due','Loyers prévus'],['collected','Encaissé sur loyers'],['balance','Reste à encaisser'],['late','Dont en retard'],['cash','Entrées de caisse']]
 const format=n=>n.toLocaleString('fr-FR')
 const fold=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 return ()=>{
  const root=el('owner-panel')
  const key=[sessionUser.agencyId,sessionUser.id,month].join('/')
  if(prefs.key!==key)prefs={key,anchor:month,cutoff:today(),length:1,search:'',sort:'balance',dir:-1,offset:0,openOnly:false}
  const size=8
  root.innerHTML=`<div class="owner-heading"><div><h2>Loyers par propriétaire</h2>
    <p data-interval></p></div>
    <button class="btn primary" data-export>${icon('download',16)} Exporter Excel</button></div>
    <div class="owner-controls">
     <label>Période<select data-period>${[[1,'Mois'],[3,'Trimestre'],[6,'Semestre'],[12,'Année']].map(([n,v])=>`<option value="${n}" ${prefs.length===n?'selected':''}>${v}</option>`).join('')}</select></label>
     <label>Mois de référence<input type="month" min="1900-01" max="9999-12" data-anchor value="${prefs.anchor}"></label>
     <label>Propriétaire<input type="search" placeholder="Rechercher un nom" data-search value="${esc(prefs.search)}"></label>
     <label>Arrêté du taux<input type="date" required max="${today()}" value="${prefs.cutoff}" data-cutoff></label>
     <label class="owner-check"><input type="checkbox" data-open ${prefs.openOnly?'checked':''}> Avec solde</label>
    </div>
    <div data-recovery aria-live="polite"></div>
    <div class="owner-sheet" tabindex="0" role="region" aria-label="Loyers en francs CFA">
     <table><thead><tr>${cols.map(([k,label])=>`<th><button data-sort="${k}">${label}<span></span></button></th>`).join('')}</tr></thead>
     <tbody></tbody><tfoot></tfoot></table>
    </div>
    <div class="owner-footer"><small data-count></small><button class="btn" data-page="-1" aria-label="Propriétaires précédents">‹</button><button class="btn" data-page="1" aria-label="Propriétaires suivants">›</button></div>
    <details><summary>Comment lire ces montants ?</summary>
    <p>Les loyers prévus incluent les échéances à venir des baux signés. Les montants encaissés concernent ces mêmes loyers, quelle que soit la date du règlement. Le retard porte sur les échéances dépassées à ce jour. Les entrées de caisse comptent uniquement les règlements reçus pendant la période, y compris les arriérés et loyers payés en avance. Les cautions sont exclues.</p></details>`
  const find=selector=>root.querySelector(selector)
  let months,all,filtered
  function recalculate(){
   months=ownerBook.period(prefs.anchor,prefs.length)
   all=ownerBook.calculate(state,months,today(),prefs.cutoff)
   find('[data-interval]').textContent=fmtMonth(months[0])+(months.length>1?' – '+fmtMonth(months.at(-1)):'')+' · FCFA'
   prefs.offset=0
   draw()
  }
  function draw(){
   const q=fold(prefs.search.trim())
   filtered=all.filter(row=>fold(row.name).includes(q)&&(!prefs.openOnly||row.balance>0))
   filtered.sort((a,b)=>prefs.dir*(prefs.sort==='name'?a.name.localeCompare(b.name,'fr'):a[prefs.sort]-b[prefs.sort])||a.name.localeCompare(b.name,'fr'))
   root.querySelectorAll('[data-sort]').forEach(b=>{
    const current=b.dataset.sort===prefs.sort
    b.parentElement.setAttribute('aria-sort',!current?'none':prefs.dir>0?'ascending':'descending')
    b.querySelector('span').textContent=current?(prefs.dir>0?' ↑':' ↓'):''
   })
   find('[data-recovery]').innerHTML=window.recoverySummary(filtered,months,prefs.cutoff)
   const page=filtered.slice(prefs.offset,prefs.offset+size)
   const fields=row=>cols.slice(1).map(([k,label])=>`<td data-label="${label}" class="${k}">${format(row[k])}</td>`).join('')
   find('tbody').innerHTML=page.map(r=>`<tr><th scope="row"><button data-owner="${r.id}">${esc(r.name)} ›</button></th>${fields(r)}</tr>`).join('')||'<tr><td colspan="6">Aucun propriétaire pour cette sélection.</td></tr>'
   const totals=Object.fromEntries(cols.slice(1).map(([k])=>[k,filtered.reduce((s,r)=>s+r[k],0)]))
   find('tfoot').innerHTML=`<tr><th scope="row">Total sélection</th>${fields(totals)}</tr>`
   find('[data-count]').textContent=(filtered.length?prefs.offset+1:0)+'–'+(prefs.offset+page.length)+' sur '+filtered.length
   find('[data-page="-1"]').disabled=!prefs.offset
   find('[data-page="1"]').disabled=prefs.offset+size>=filtered.length
   find('[data-export]').disabled=!filtered.length||!canExport()
   find('[data-export]').hidden=!canExport()
  }
  function detail(row){
   const box=modal(row.name,`<div class="owner-detail">
    <strong>Reste à encaisser · ${money(row.balance)}</strong>
    ${window.recoverySummary([row],months,prefs.cutoff)}
    <h3>Échéances</h3>
    ${row.lines.map(l=>`<div><b>${esc(l.property)} · ${esc(l.tenant)}</b>
      <small>${fmtMonth(l.month)} · Échéance du ${fmtDate(l.dueDate)}</small>
      <span>${money(l.collected)} reçus sur ${money(l.due)} · Solde ${money(l.balance)}</span>
      ${l.balance&&canWrite('payments')?`<button class="btn" data-pay="${l.leaseId}" data-month="${l.month}">Encaisser</button>`:''}</div>`).join('')||'<p>Aucun loyer prévu.</p>'}
    <h3>Entrées de caisse · ${money(row.cash)}</h3>
    ${row.receipts.map(p=>`<button class="btn" data-receipt="${p.id}">${esc(p.receipt)} · ${fmtDate(p.date)} · ${money(p.amount)}</button>`).join('')||'<p>Aucun paiement reçu sur cette période.</p>'}
   </div>`,650)
   box.querySelectorAll('[data-pay]').forEach(b=>b.onclick=()=>collect(+b.dataset.pay,b.dataset.month))
   box.querySelectorAll('[data-receipt]').forEach(b=>b.onclick=()=>showReceipt(+b.dataset.receipt))
  }
  find('[data-period]').onchange=e=>{prefs.length=Number(e.target.value);recalculate()}
  find('[data-cutoff]').onchange=e=>{
   if(!e.target.validity.valid){e.target.value=prefs.cutoff;return}
   prefs.cutoff=e.target.value
   recalculate()
  }
  find('[data-anchor]').onchange=e=>{
   if(!e.target.validity.valid||!/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)){e.target.value=prefs.anchor;return}
   prefs.anchor=e.target.value
   recalculate()
  }
  find('[data-search]').oninput=e=>{prefs.search=e.target.value;prefs.offset=0;draw()}
  find('[data-open]').onchange=e=>{prefs.openOnly=e.target.checked;prefs.offset=0;draw()}
  root.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   const {sort,page,owner}=b.dataset
   if(sort){prefs.dir=sort===prefs.sort?-prefs.dir:sort==='name'?1:-1;prefs.sort=sort;prefs.offset=0;draw()}
   if(page){prefs.offset+=size*Number(page);draw()}
   if(owner)detail(filtered.find(r=>r.id===Number(owner)))
  }
  find('[data-export]').onclick=()=>{
   if(!canExport())return toast('Export non autorisé pour ce compte.','error')
   try{
    const bytes=ownerBook.workbook(filtered,months,state.agency[0].name)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
    link.download='Loyers-'+months[0]+'-'+months.at(-1)+'.xlsx'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),60000)
   }catch{toast('Impossible de créer le classeur. Réduisez la période ou filtrez par propriétaire.','error')}
  }
  recalculate()
 }
})()

function renderStartGuide(){
 const root=el('start-guide')
 const a=state.agency[0]
 const missing=Object.entries({name:'nom',phone:'téléphone',email:'e-mail',address:'adresse',agent:'responsable'})
  .filter(([k])=>!a[k]?.trim()).map(([,label])=>label)
 const managed=new Set(state.mandates.filter(m=>m.start<=today()&&today()<=m.end&&!m.propertyId).map(m=>m.ownerId))
 const uncovered=new Set(state.properties.filter(p=>!p.mergedInto&&!managed.has(p.ownerId)&&!state.mandates.some(m=>m.propertyId===p.id&&m.start<=today()&&today()<=m.end)).map(p=>p.ownerId))
 const steps=[
  ['Configurer l’agence',!missing.length,missing.length?'À compléter pour enregistrer la fiche agence · '+missing.join(', ')+'. '+(!a.phone?'Le téléphone est obligatoire pour encaisser un loyer.':''):'Les coordonnées figurent sur vos justificatifs. Personnalisez les modèles dans les paramètres.',canDelete()?'settings':null],
  ['Ajouter un propriétaire',state.contacts.some(c=>c.role==='Propriétaire'),'Créez sa fiche avant de lui associer des biens.','proprietaires'],
  ['Enregistrer les biens',!!state.properties.length,'Depuis le propriétaire, ajoutez les logements par type et quantité.','properties'],
  ['Vérifier les mandats',!!state.properties.length&&!uncovered.size,(uncovered.size?uncovered.size+' propriétaire(s) sans couverture complète. ':'')+'Le mandat doit être actif à la date du paiement pour calculer le reversement.','mandates'],
  ['Créer le locataire et le bail',!!state.leases.length,'Associez le locataire au bien en précisant le loyer, les dates, l’avance et la caution. Un bail est nécessaire pour encaisser.','leases'],
  ['Encaisser et remettre le reçu',!!state.payments.length,'Dans le suivi des loyers, choisissez le mois et le bail. Un règlement partiel donne un reçu, le solde intégral une quittance.','dues'],
  ['Rapprocher et reverser',!!state.payouts?.length,'Vérifiez les justificatifs, la commission et le solde avant de remettre le bordereau au propriétaire.','finance']
 ].filter(s=>s[3]!=='finance'||canFinance())
 const done=steps.filter(s=>s[1]).length
 const blocker=!a.phone?'Téléphone de l’agence manquant · encaissement bloqué':!state.leases.length?'Créez un bail pour encaisser votre premier loyer':'Guide de prise en main'
 root.innerHTML=`<details class="panel start-steps">
   <summary><span>${icon('help',18)} ${esc(blocker)}</span><span>${done}/${steps.length} étapes <progress value="${done}" max="${steps.length}"></progress></span></summary>
   <ol>${steps.map(([title,ok,description,route],i)=>`<li><span class="step-icon ${ok?'complete':''}">${ok?'✓':i+1}</span><div><strong>${esc(title)}</strong><p>${esc(description)}</p></div>
   ${route?`<button class="btn" data-route="${route}" aria-label="${esc(title)}">Ouvrir</button>`:'<small>Voir le responsable</small>'}</li>`).join('')}</ol>
   <p>Dans le tableau des loyers, choisissez une période puis cliquez sur un propriétaire pour consulter ses biens et ses reçus. Le classeur Excel contient trois feuilles avec filtres et totaux.</p>
 </details>`
 root.querySelectorAll('[data-route]').forEach(b=>b.onclick=()=>go(b.dataset.route))
}
