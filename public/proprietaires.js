;(() => {
  const tenant = 'Locataire', owner = 'Propriétaire', prospect = 'Prospect'
  const todayStr = () => new Date().toISOString().slice(0,10)
  const monthName = m => new Date(m+'-01T12:00Z').toLocaleDateString('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'})

  function propertyOf(ownerId){
    return state.properties.filter(p=>!p.mergedInto&&p.ownerId===ownerId)
  }
  const quantity=properties=>properties.reduce((n,p)=>n+(p.unitCount||1),0)
  function propertyStatus(prop){
    const lease = state.leases.find(l=>l.propertyId===prop.id && l.start<=todayStr() && l.end>=todayStr())
    if(lease) return {text:'Loué',cls:'good'}
    if(prop.status) return {text:prop.status,cls:prop.status==='Disponible'?'good':'wait'}
    return {text:'Disponible',cls:'good'}
  }
  function mandatesOf(ownerId){
    const props = propertyOf(ownerId).map(p=>p.id)
    return state.mandates.filter(m=>m.ownerId===ownerId || (m.propertyId && props.includes(m.propertyId)))
  }
  function paymentsOf(ownerId){
    const ids = new Set(state.properties.filter(pr=>pr.ownerId===ownerId).map(pr=>pr.id))
    return state.payments.filter(p=>{
      if(p.rejectedAt)return false
      if(p.snapshot?.owner?.id)return p.snapshot.owner.id===ownerId
      const pid = p.snapshot?.property?.id ?? state.leases.find(l=>l.id===p.leaseId)?.propertyId
      return ids.has(pid)
    })
  }
  function computeOwnerRentStatus(ownerId){
    const props = propertyOf(ownerId)
    const propIds = new Set(props.map(p=>p.id))
    const leases = (state.leases || []).filter(l=>propIds.has(l.propertyId))
    const today=todayStr(), curMonth=today.slice(0,7)
    const paidMonths=new Map()
    for(const p of paymentsOf(ownerId)){
      const key=p.leaseId+'/'+p.month
      paidMonths.set(key,(paidMonths.get(key)||0)+p.amount)
    }
    let expectedTotal = 0, collectedTotal = 0, unpaidTotal = 0
    const unpaidRows = []
    for(const l of leases){
      const prop = props.find(p=>p.id===l.propertyId)
      const ten = state.contacts.find(c=>c.id===l.tenantId)
      const startYM = l.start.slice(0,7)
      const endYM = l.end.slice(0,7) < curMonth ? l.end.slice(0,7) : curMonth
      if(startYM > endYM || l.start>today) continue
      let [y,m] = startYM.split('-').map(Number)
      const [ey,em] = endYM.split('-').map(Number)
      while(y < ey || (y === ey && m <= em)){
        const ym = `${String(y).padStart(4,'0')}-${String(m).padStart(2,'0')}`
        if(ym+'-'+String(l.dueDay||1).padStart(2,'0')>today)break
        const paid = paidMonths.get(l.id+'/'+ym)||0
        expectedTotal += l.rent
        collectedTotal += Math.min(paid, l.rent)
        const rem = Math.max(0, l.rent - paid)
        if(rem > 0){
          unpaidTotal += rem
          unpaidRows.push({ property: prop?.name || '—', tenant: ten?.name || '—', month: ym, rent: l.rent, paid, remaining: rem })
        }
        m++; if(m > 12){ m = 1; y++ }
      }
    }
    return { expectedTotal, collectedTotal, unpaidTotal, unpaidRows }
  }
  function summarizePayments(ownerId){
    const payments = paymentsOf(ownerId)
    const mandates = mandatesOf(ownerId)
    const activeMandate = mandates.find(m=>(!m.propertyId||m.scope==='owner_all') && m.start<=todayStr() && todayStr()<=m.end)
    const globalRate = activeMandate ? Number(activeMandate.commission)+' %' : 'Aucun'
    const reconciledSet = new Set((state.reconciliations || []).map(r=>r.paymentId))
    const transferredByPayment = new Map()
    for(const r of (state.payouts || [])){
      transferredByPayment.set(r.paymentId, (transferredByPayment.get(r.paymentId) || 0) + r.amount)
    }
    const stats = {
      total:0,
      commissions:0,
      commissionRate:globalRate,
      toReverse:0,
      reversed:0,
      pendingMandat:0
    }
    for(const p of payments){
      stats.total += p.amount
      const mandate=p.snapshot?.mandate
      if(mandate)stats.commissions+=Math.round(p.amount*mandate.commission/100)
      else stats.pendingMandat+=p.amount
      const transferred = transferredByPayment.get(p.id) || 0
      if(reconciledSet.has(p.id)) stats.reversed += transferred
    }
    const ownerExpenses = (state.expenses || []).filter(e=>e.imputer==='Propriétaire' && e.ownerId===ownerId).reduce((s,e)=>s+e.amount,0)
    stats.toReverse = Math.max(0, stats.total - stats.pendingMandat - stats.commissions - stats.reversed - ownerExpenses)
    return stats
  }

  window.renderProprietaires = function(){
    const owners = state.contacts.filter(c=>c.role===owner).sort((a,b)=>a.name.localeCompare(b.name))
    el('content').innerHTML = `<section class="pr-panel">
      <div class="pr-toolbar">
        <input type="search" aria-label="Rechercher un propriétaire" placeholder="Nom, téléphone, bien…" value="">
      </div>
      <div class="pr-results"></div>
    </section>`
    const results = el('content').querySelector('.pr-results')

    function draw(){
      const q = el('content').querySelector('input').value.toLowerCase().trim()
      const filtered = owners.filter(o=>
        o.name.toLowerCase().includes(q) ||
        o.phone?.toLowerCase().includes(q) ||
        propertyOf(o.id).some(p=>p.name.toLowerCase().includes(q))
      )
      if(!filtered.length){
        results.innerHTML = '<div class="pr-empty"><p class="pr-hint">Aucun propriétaire trouvé.</p></div>'
        return
      }
      results.innerHTML = filtered.map(o=>{
        const props = propertyOf(o.id)
        const stats = summarizePayments(o.id)
        const rentStatus = computeOwnerRentStatus(o.id)
        return `<button class="pr-owner" data-owner="${o.id}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;flex-wrap:wrap">
            <div style="flex:1;min-width:180px">
              <strong>${esc(o.name)}</strong>
              <small style="color:#68788b;display:block">${esc(o.phone||(o.email?'• '+o.email:''))}</small>
              ${o.address?`<div style="font-size:12.5px;color:#68788b">${esc(o.address)}${o.city?esc(', '+o.city):''}</div>`:''}
            </div>
            <div style="text-align:right;font-size:13px;line-height:1.5">
              <div style="color:#0f172a"><strong>${quantity(props)}</strong> bien(s) · Mandat global <strong>${stats.commissionRate}</strong></div>
              <div style="color:#059669">Encaissés : <strong>${money(stats.total)}</strong></div>
              <div style="color:${rentStatus.unpaidTotal>0?'#dc2626':'#64748b'}">Non encaissés : <strong>${money(rentStatus.unpaidTotal)}</strong></div>
              ${stats.toReverse>0?`<div style="color:#064E3B">Net à reverser : <strong>${money(stats.toReverse)}</strong></div>`:''}
            </div>
          </div>
        </button>`
      }).join('')
    }
    draw()

    el('content').querySelector('input').oninput = e => {
      draw()
    }

    results.onclick = e => {
      const btn = e.target.closest('button[data-owner]')
      if(btn) openOwner(Number(btn.dataset.owner))
    }
  }

  window.recoverySummary = function(rows,months,cutoff){
    const {payable,confirmed,label}=ownerBook.recovery(rows)
    const range=monthName(months[0])+(months.length>1?' – '+monthName(months.at(-1)):'')
    return `<section class="pr-recovery">
      <strong>Taux de recouvrement · ${label}</strong>
      <span>${range} · Arrêté au ${fmtDate(cutoff)}</span>
      <span>${confirmed===null?'Rapprochements non accessibles':money(confirmed)+' confirmés et imputés'} · ${money(payable)} nets exigibles</span>
      <small>Le taux tient compte des loyers échus de la période et des paiements rapprochés à la date d’arrêté.</small>
    </section>`
  }

  window.mountOwnerRecovery = function(root,id,period){
    if(!root || !id)return
    const panel=document.createElement('div')
    panel.className='pr-cutoff'
    panel.innerHTML=`<div aria-live="polite"></div><label>Arrêté du taux<input type="date" required max="${todayStr()}" value="${todayStr()}"></label>`
    root.append(panel)
    const input=panel.querySelector('input')
    input.onchange=()=>{
      if(!input.validity.valid)input.value=todayStr()
      const rows=ownerBook.calculate(state,[period],todayStr(),input.value).filter(r=>r.id===id)
      panel.firstElementChild.innerHTML=window.recoverySummary(rows,[period],input.value)
    }
    input.onchange()
  }

  window.openOwner = function(id){
    const ownerRecord = state.contacts.find(c=>c.id===id && c.role===owner)
    if(!ownerRecord){
      toast('Propriétaire introuvable','error')
      return
    }
    const properties = propertyOf(id)
    const counts=new Map()
    for(const p of properties)counts.set(p.type,(counts.get(p.type)||0)+(p.unitCount||1))
    const mandates = mandatesOf(id)
    const payments = paymentsOf(id).sort((a,b)=>b.date.localeCompare(a.date))
    const stats = summarizePayments(id)
    const rentStatus = computeOwnerRentStatus(id)
    const reconciledSet = new Set((state.reconciliations || []).map(r=>r.paymentId))

    const mandatsList = mandates.map(m=>{
      const prop = m.propertyId ? state.properties.find(p=>p.id===m.propertyId) : null
      const scopeLabel = (!m.propertyId || m.scope==='owner_all') ? `Tous les biens (${quantity(properties)})` : (prop?.name||'—')
      const status = m.start <= todayStr() && todayStr() <= m.end ? 'En cours' : m.start > todayStr() ? 'À venir' : 'Échu'
      const cls = status === 'En cours' ? 'good' : 'wait'
      return `<tr>
        <td>${esc(scopeLabel)}</td>
        <td>${esc(m.commission)} %</td>
        <td>${m.start.slice(0,10)} à ${m.end.slice(0,10)}</td>
        <td><span class="g-status ${cls}">${esc(status)}</span></td>
      </tr>`
    }).join('') || '<tr><td colspan="4" style="text-align:center;color:#8394a5">Aucun mandat</td></tr>'

    const unpaidList = rentStatus.unpaidRows.map(u=>`<tr>
      <td>${esc(u.property)}</td>
      <td>${esc(u.tenant)}</td>
      <td>${esc(u.month)}</td>
      <td>${money(u.rent)}</td>
      <td>${money(u.paid)}</td>
      <td style="color:#dc2626;font-weight:700">${money(u.remaining)}</td>
    </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:#059669">Aucun loyer impayé sur les biens de ce propriétaire.</td></tr>'

    const paymentsList = payments.map(p=>{
      const prop = p.snapshot?.property
      const mandate = p.snapshot?.mandate
      const method = p.method || '—'
      const commission = mandate ? money(Math.round(p.amount * mandate.commission / 100)) : '—'
      const net = mandate ? money(p.amount - Math.round(p.amount * mandate.commission / 100)) : '—'
      const isReconciled = reconciledSet.has(p.id)
      const status = isReconciled ? 'Rapproché' : 'À rapprocher'
      const cls = isReconciled ? 'good' : 'wait'
      return `<tr>
        <td>${esc(p.receipt)}</td>
        <td>${esc(prop?.name||'—')}</td>
        <td>${fmtDate(p.date)}</td>
        <td>${money(p.amount)}</td>
        <td>${esc(method)}</td>
        <td>${commission}</td>
        <td>${net}</td>
        <td><span class="g-status ${cls}">${esc(status)}</span></td>
      </tr>`
    }).join('') || '<tr><td colspan="8" style="text-align:center;color:#8394a5">Aucun paiement</td></tr>'

    const identity = window.identityReference(ownerRecord) ? `<div class="pr-mandat"><strong>Pièce d’identité</strong><small>${esc(window.identityReference(ownerRecord))}</small></div>` : ''

    const node=modal('Propriétaire · '+ownerRecord.name,`
      <div class="stack">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">
          <div style="padding:12px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0"><small style="color:#065f46">Loyers encaissés</small><div style="font-size:17px;font-weight:800;color:#064E3B">${money(stats.total)}</div></div>
          <div style="padding:12px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca"><small style="color:#991b1b">Loyers non encaissés</small><div style="font-size:17px;font-weight:800;color:#dc2626">${money(rentStatus.unpaidTotal)}</div></div>
          <div style="padding:12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0"><small style="color:#475569">Commissions sur reçus</small><div style="font-size:17px;font-weight:800;color:#0f172a">${money(stats.commissions)}</div></div>
          <div style="padding:12px;border-radius:10px;background:#eff6ff;border:1px solid #bfdbfe"><small style="color:#1e40af">Net à reverser</small><div style="font-size:17px;font-weight:800;color:#1d4ed8">${money(stats.toReverse)}</div></div>
        </div>
        <div data-owner-recovery></div>
        <div style="display:flex;gap:20px;flex-wrap:wrap">
          <div style="flex:1;min-width:220px">
            <h3>Informations</h3>
            ${ownerRecord.email?`<div><strong>E-mail</strong><br><a href="mailto:${esc(ownerRecord.email)}">${esc(ownerRecord.email)}</a></div>`:''}
            ${ownerRecord.phone?`<div><strong>Téléphone</strong><br>${esc(ownerRecord.phone)}</div>`:''}
            ${ownerRecord.address?`<div><strong>Adresse</strong><br>${esc(ownerRecord.address)}${ownerRecord.city?esc(', '+ownerRecord.city):''}</div>`:''}
            <div><strong>Patrimoine · ${quantity(properties)} bien(s)</strong>
              ${[...counts].map(([type,n])=>`<div>${esc(type)} · ${n}</div>`).join('')}
              <div>Mandat global en cours · ${stats.commissionRate}</div>
              ${stats.pendingMandat?`<div>Sans mandat à l’encaissement · ${money(stats.pendingMandat)}</div>`:''}
            </div>
            <div class="pr-actions">
              ${canWrite('properties')?`<button type="button" class="btn primary" data-add-property>Ajouter des biens</button>`:''}
              ${canWrite('mandates')?`<button type="button" class="btn" data-add-mandate>Mandat global</button>`:''}
            </div>
          </div>
          <div style="flex:1;min-width:220px">
            <h3>Biens immobiliers</h3>
            ${properties.length ? properties.map(pr=>{
        const st = propertyStatus(pr)
        const details=[pr.unitCount>1?pr.unitCount+' unités':'',pr.salons?pr.salons+' salon(s)':'',pr.bedrooms?pr.bedrooms+' ch.':'',pr.kitchens?pr.kitchens+' cuis.':'',pr.bathrooms?pr.bathrooms+' douche(s)':'',pr.terraces?pr.terraces+' terr.':''].filter(Boolean).join(' · ')
        return `<div style="margin-bottom:8px;padding:8px;background:#f7f9fc;border-radius:6px">
          <div style="display:flex;justify-content:space-between;align-items:center;width:100%;gap:8px">
            <div style="flex:1">
              <button type="button" class="g-link" data-property="${pr.id}">${esc(pr.name)}</button>
              ${details?`<div style="font-size:11.5px;color:#064E3B">${esc(details)}</div>`:''}
              ${pr.address?`<div style="font-size:12px;color:#68788b">${esc(pr.address)}${pr.city?esc(', '+pr.city):''}</div>`:''}
            </div>
            <span style="font-size:12px;font-weight:700;color:${st.cls==='good'?'#168765':'#b03636'}">${esc(st.text)}</span>
          </div>
        </div>`
      }).join('') : '<p style="color:#8394a5">Aucun bien</p>'}
          </div>
        </div>
        ${identity}
        <h3>Loyers non encaissés / Impayés (${rentStatus.unpaidRows.length})</h3>
        <div style="overflow-x:auto"><table class="pr-grid" style="margin-bottom:0">
          <thead><tr><th>Bien</th><th>Locataire</th><th>Mois</th><th>Loyer</th><th>Versé</th><th>Reste dû</th></tr></thead>
          <tbody>${unpaidList}</tbody>
        </table></div>
        <h3>Mandats de gestion (${mandates.length})</h3>
        <div style="overflow-x:auto"><table class="pr-grid" style="margin-bottom:0">
          <thead><tr><th>Périmètre</th><th>Commission</th><th>Période</th><th>Statut</th></tr></thead>
          <tbody>${mandatsList}</tbody>
        </table></div>
        <h3>Loyers encaissés (${payments.length})</h3>
        <div style="overflow-x:auto"><table class="pr-grid" style="margin-bottom:0">
          <thead><tr><th>Reçu</th><th>Bien</th><th>Date</th><th>Montant</th><th>Méthode</th><th>Commission</th><th>Net</th><th>Statut</th></tr></thead>
          <tbody>${paymentsList}</tbody>
        </table></div>
      </div>
      <div class="pr-actions">
        <button class="btn" onclick="closeModal()">Fermer</button>
        <button class="btn" onclick="openBilan(${ownerRecord.id},'year')">${icon('pie')} Bilan des baux</button>
        ${canWrite('leases')?`<button class="btn" data-owner-rental>${icon('sign')} Louer un bien</button>`:''}
        ${canWrite('contacts')?`<button class="btn primary" onclick="editProprietaire(${ownerRecord.id})">${icon('edit')} Modifier</button>`:''}
      </div>`, 820)
    const rental=node.querySelector('[data-owner-rental]')
    if(rental)rental.onclick=()=>openRentalWizard({ownerId:id})
    window.mountOwnerRecovery(node.querySelector('[data-owner-recovery]'), id,month)
    node.querySelector('[data-add-property]')?.addEventListener('click',()=>addPropertyForOwner(id))
    node.querySelector('[data-add-mandate]')?.addEventListener('click',()=>editRecord('mandates',null,{ownerId:id}))
    node.querySelectorAll('[data-property]').forEach(b=>b.onclick=()=>showRecord('properties',Number(b.dataset.property)))
  }

  window.editProprietaire = function(id){
    const o = state.contacts.find(c=>c.id===id)
    if(!o || o.role!==owner){
      toast('Propriétaire introuvable','error')
      return
    }
    editRecord('contacts', id)
  }

  window.startProprietaire = () => editRecord('contacts',null,{role:owner})

  window.addPropertyForOwner = function(ownerId){
    if(!canWrite())return
    editRecord('properties', null, {ownerId})
  }

  window.addMandateForProperty = function(propertyId){
    if(!canWrite('mandates'))return
    const property=state.properties.find(p=>p.id===Number(propertyId))
    if(property)editRecord('mandates', null, {ownerId:property.ownerId})
  }

  window.deleteProperty = async function(propertyId){
    if(!canDelete())return
    if(!confirm('Supprimer ce bien immobilier ? Cette action est irréversible.'))return
    try {
      await removeRow('properties', propertyId)
      closeModal()
      toast('Bien supprimé')
    } catch(err) {
      toast(err.message || 'Erreur lors de la suppression', 'error')
    }
  }
// Modal focus trap support
document.addEventListener('keydown', e => {
  const dlg = document.getElementById('dialog')
  if (!dlg || !dlg.open) return
  if (e.key === 'Tab') {
    const focusable = Array.from(dlg.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'))
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
})

})()