/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Modules Métier & Expérience Utilisateur
   - Thème Sombre / Clair, Sidebar Rétractable, Navigation Mobile PWA
   - Maintenance & Tickets d'intervention (tickets)
   - Caisse & Clôture Journalière (cashboxes)
   - Recouvrement, Ancienneté des impayés & Ventilation FIFO (recoveries)
   - LOGIS AI : Assistant analytique, Prévisions, Rentabilité & Simulateurs
   ========================================================================== */
;(() => {
  // Ajout d'icônes SVG complémentaires
  if (typeof paths !== 'undefined') {
    Object.assign(paths, {
      spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
      moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
      cash: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M6 15h4"/>'
    })
  }

  // =========================================================================
  // 1. Thème Sombre, Sidebar Rétractable & Navigation Mobile PWA
  // =========================================================================
  function applySavedPreferences() {
    try {
      const theme = localStorage.getItem('logis_theme')
      if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark')
      else document.documentElement.removeAttribute('data-theme')
      if (localStorage.getItem('logis_side_collapsed') === '1') {
        document.body.classList.add('side-collapsed')
      }
    } catch {}
  }

  window.toggleTheme = () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark'
    if (isDark) {
      document.documentElement.removeAttribute('data-theme')
      try { localStorage.setItem('logis_theme', 'light') } catch {}
    } else {
      document.documentElement.setAttribute('data-theme', 'dark')
      try { localStorage.setItem('logis_theme', 'dark') } catch {}
    }
    const btn = el('themeToggleBtn')
    if (btn) btn.innerHTML = icon(isDark ? 'moon' : 'sun', 18)
  }

  window.toggleSideCollapse = () => {
    const collapsed = document.body.classList.toggle('side-collapsed')
    try { localStorage.setItem('logis_side_collapsed', collapsed ? '1' : '0') } catch {}
    if (typeof drawGraph === 'function' && page === 'dashboard') {
      setTimeout(drawGraph, 240)
    }
  }

  window.renderBottomNav = () => {
    let bar = el('bottomNav')
    if (!bar) {
      bar = document.createElement('nav')
      bar.id = 'bottomNav'
      bar.setAttribute('aria-label', 'Navigation mobile')
      document.body.append(bar)
    }
    if (!sessionUser || onPlatform()) {
      bar.innerHTML = ''
      return
    }
    const land = state.transactionOnly || window.logisNavigation?.domain?.()==='land'
    const items = [
      ['dashboard', 'Accueil', 'dashboard'],
      ['properties', 'Biens', 'building'],
      land ? ['lots', 'Lots', 'lots'] : ['dues', 'Loyers', 'wallet'],
      land ? ['crm', 'Prospects', 'users'] : ['logis-ai', 'LOGIS AI', 'spark'],
      ['__menu', 'Menu', 'menu']
    ]
    bar.innerHTML = items.map(([k, label, ic]) => {
      const active = page === k
      const click = k === '__menu' ? 'toggleMenu()' : `go('${k}')`
      return `<button type="button" class="${active ? 'active' : ''}" onclick="${click}">${icon(ic, 20)}<span>${label}</span></button>`
    }).join('')
  }

  applySavedPreferences()

  // =========================================================================
  // Utilitaires communs
  // =========================================================================
  const statusPill = (label) => {
    const map = {
      'Payé': 'paid', 'Terminé': 'done', 'Respectée': 'done', 'Clôturée': 'closed', 'Validé': 'done',
      'Partiel': 'partial', 'En cours': 'progress', 'Assigné': 'info', 'Promesse': 'warn', 'Ouverte': 'ok', 'Relancé': 'info',
      'Impayé': 'unpaid', 'Urgente': 'urgent', 'Haute': 'warn', 'Rompue': 'danger', 'Contentieux': 'danger',
      'Ouvert': 'open', 'Normale': 'info', 'Basse': 'muted', 'Annulé': 'archived', 'Archivé': 'archived'
    }
    const cls = map[label] || 'muted'
    return `<span class="lp-pill ${cls}">${esc(label)}</span>`
  }

  const listMonthsBetween = (startYm, endYm) => {
    const out = []
    if (!startYm || !endYm || startYm > endYm) return out
    let [y, m] = startYm.split('-').map(Number)
    const [ey, em] = endYm.split('-').map(Number)
    let guard = 0
    while ((y < ey || (y === ey && m <= em)) && guard < 600) {
      out.push(`${y}-${String(m).padStart(2, '0')}`)
      m++
      if (m > 12) { m = 1; y++ }
      guard++
    }
    return out
  }

  function computeAllArrears() {
    const now = today()
    const curYm = now.slice(0, 7)
    const props = new Map((state.properties || []).map(p => [p.id, p]))
    const contacts = new Map((state.contacts || []).map(c => [c.id, c]))
    const results = []
    const collected=new Map()
    for(const p of state.payments||[]){
      if(p.rejectedAt)continue
      const ref=p.leaseId+'/'+p.month
      collected.set(ref,(collected.get(ref)||0)+p.amount)
    }
    for (const l of (state.leases || [])) {
      const maxYm = l.end.slice(0, 7) < curYm ? l.end.slice(0, 7) : curYm
      const months = listMonthsBetween(l.start.slice(0, 7), maxYm)
      const unpaidMonths = []
      let totalDue = 0
      let maxDaysLate = 0
      for (const ym of months) {
        const scheduled = `${ym}-${String(l.dueDay || 5).padStart(2, '0')}`
        const dueDate = scheduled < l.start ? l.start : scheduled>l.end?l.end:scheduled
        if (dueDate > now) continue
        const paid = collected.get(l.id+'/'+ym)||0
        const balance = Math.max(0, l.rent - paid)
        if (balance > 0) {
          const daysLate = Math.max(0, Math.floor((Date.parse(now + 'T12:00:00Z') - Date.parse(dueDate + 'T12:00:00Z')) / 86400000))
          unpaidMonths.push({ month: ym, due: l.rent, paid, balance, daysLate })
          totalDue += balance
          if (daysLate > maxDaysLate) maxDaysLate = daysLate
        }
      }
      if (totalDue > 0) {
        const property = props.get(l.propertyId) || {}
        const tenant = contacts.get(l.tenantId) || {}
        const bucket = maxDaysLate <= 30 ? '0-30j' : maxDaysLate <= 60 ? '31-60j' : maxDaysLate <= 90 ? '61-90j' : '+90j'
        results.push({ lease: l, property, tenant, unpaidMonths, totalDue, maxDaysLate, bucket })
      }
    }
    return results.sort((a, b) => b.totalDue - a.totalDue)
  }

  // =========================================================================
  // 2. MODULE MAINTENANCE & TICKETS D'INTERVENTION
  // =========================================================================
  let ticketFilterStatus = 'Tous'
  let ticketFilterPriority = 'Toutes'

  window.renderMaintenance = () => {
    const tickets = (state.tickets || []).slice().sort((a, b) => b.id - a.id)
    const props = new Map((state.properties || []).map(p => [p.id, p]))
    const openCount = tickets.filter(t => ['Ouvert', 'Assigné', 'En cours'].includes(t.status)).length
    const urgentCount = tickets.filter(t => t.priority === 'Urgente' && ['Ouvert','Assigné','En cours'].includes(t.status) && t.status !== 'Annulé').length
    const doneCount = tickets.filter(t => t.status === 'Terminé').length
    const totalCost = tickets.reduce((s, t) => s + (Number(t.actualCost || t.estimatedCost) || 0), 0)

    const filtered = tickets.filter(t =>
      (ticketFilterStatus === 'Tous' || t.status === ticketFilterStatus) &&
      (ticketFilterPriority === 'Toutes' || t.priority === ticketFilterPriority)
    )

    el('content').innerHTML = `
      <div class="lp-kpis">
        <div class="lp-kpi accent"><span>Tickets actifs</span><strong>${openCount}</strong><small>Ouverts, assignés ou en cours</small></div>
        <div class="lp-kpi"><span>Urgences en cours</span><strong style="color:var(--logis-danger)">${urgentCount}</strong><small>Priorité urgente non clôturée</small></div>
        <div class="lp-kpi"><span>Interventions terminées</span><strong style="color:var(--logis-emerald)">${doneCount}</strong><small>Sur ${tickets.length} ticket(s) au total</small></div>
        <div class="lp-kpi"><span>Budget travaux</span><strong>${money(totalCost)}</strong><small>Coût réel ou estimé cumulé</small></div>
      </div>

      <section class="panel" style="padding:20px">
        <div class="lp-toolbar">
          <div class="lp-tabs">
            ${['Tous', 'Ouvert', 'Assigné', 'En cours', 'Terminé', 'Annulé'].map(st =>
              `<button type="button" class="lp-tab ${ticketFilterStatus === st ? 'active' : ''}" onclick="setTicketStatusFilter('${st}')">${st}</button>`
            ).join('')}
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <select aria-label="Filtrer par priorité" onchange="setTicketPriorityFilter(this.value)">
              ${['Toutes', 'Urgente', 'Haute', 'Normale', 'Basse'].map(pr =>
                `<option value="${pr}" ${ticketFilterPriority === pr ? 'selected' : ''}>Priorité : ${pr}</option>`
              ).join('')}
            </select>
            ${canWrite() ? `<button type="button" class="btn primary" onclick="openTicketForm()">${icon('plus', 17)} Nouveau ticket</button>` : ''}
          </div>
        </div>

        <div class="lp-table-wrap">
          <table class="lp-table">
            <thead>
              <tr>
                <th>Réf.</th><th>Incident / Travaux</th><th>Bien</th><th>Catégorie</th><th>Priorité</th><th>Statut</th><th>Technicien</th><th>Coût</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(t => {
                const prop = props.get(t.propertyId)
                const cost = t.actualCost || t.estimatedCost || 0
                return `<tr>
                  <td><b>${esc(t.reference || '#' + t.id)}</b><small>${fmtDate(t.date)}</small></td>
                  <td><b>${esc(t.title)}</b>${t.notes ? `<small>${esc(t.notes.slice(0, 70))}${t.notes.length > 70 ? '…' : ''}</small>` : ''}</td>
                  <td>${esc(prop?.name || '—')}<small>Charge : ${esc(t.payer || 'Propriétaire')}</small></td>
                  <td>${esc(t.category)}</td>
                  <td>${statusPill(t.priority)}</td>
                  <td>${statusPill(t.status)}</td>
                  <td>${esc(t.technician || 'Non assigné')}</td>
                  <td><b>${money(cost)}</b>${t.actualCost ? '<small>Réel</small>' : '<small>Estimé</small>'}</td>
                  <td>
                    <div style="display:flex;gap:6px">
                      ${canWrite() && t.status !== 'Terminé' ? `<button type="button" class="btn" style="min-height:32px;padding:4px 10px" onclick="advanceTicketStatus(${t.id})">${t.status === 'En cours' ? 'Clôturer' : 'Démarrer'}</button>` : ''}
                      ${canWrite() ? `<button type="button" class="icon-btn" title="Modifier" onclick="openTicketForm(${t.id})">${icon('edit', 16)}</button>` : ''}
                      ${canDelete('tickets') ? `<button type="button" class="icon-btn" title="Supprimer" onclick="deleteTicket(${t.id})">${icon('trash', 16)}</button>` : ''}
                    </div>
                  </td>
                </tr>`
              }).join('') || '<tr><td colspan="9" style="text-align:center;padding:28px;color:var(--logis-muted)">Aucun ticket de maintenance enregistré pour ce filtre.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `
  }

  window.setTicketStatusFilter = st => { ticketFilterStatus = st; renderMaintenance() }
  window.setTicketPriorityFilter = pr => { ticketFilterPriority = pr; renderMaintenance() }

  window.openTicketForm = (id = null) => {
    if (!canWrite()) return toast('Droits insuffisants.', 'error')
    const current = id ? (state.tickets || []).find(t => t.id === id) : null
    const props = state.properties || []
    if (!props.length) return toast('Ajoutez d’abord un bien immobilier.', 'error')
    const leases = state.leases || []
    const contacts = new Map((state.contacts || []).map(c => [c.id, c.name]))
    const box = modal(current ? `Modifier le ticket ${current.reference || '#' + current.id}` : 'Nouveau ticket de maintenance', `
      <form id="ticketForm" class="stack">
        <label>Intitulé de l’incident ou des travaux
          <input name="title" required minlength="3" placeholder="Ex : Fuite robinet cuisine, panne climatiseur…" value="${esc(current?.title || '')}">
        </label>
        <div class="lp-grid-2">
          <label>Bien immobilier
            <select name="propertyId" required>
              ${props.map(p => `<option value="${p.id}" ${current?.propertyId === p.id ? 'selected' : ''}>${esc(p.name)} (${esc(p.city)})</option>`).join('')}
            </select>
          </label>
          <label>Bail concerné (optionnel)
            <select name="leaseId">
              <option value="">Aucun bail spécifique</option>
              ${leases.map(l => {
                const p = props.find(x => x.id === l.propertyId)
                return `<option value="${l.id}" ${current?.leaseId === l.id ? 'selected' : ''}>${esc(p?.name || 'Bien')} · ${esc(contacts.get(l.tenantId) || 'Locataire')}</option>`
              }).join('')}
            </select>
          </label>
        </div>
        <div class="lp-grid-3">
          <label>Catégorie
            <select name="category">
              ${['Plomberie', 'Électricité', 'Climatisation', 'Maçonnerie', 'Menuiserie', 'Sécurité', 'Peinture', 'Autre'].map(c =>
                `<option value="${c}" ${(current?.category || 'Plomberie') === c ? 'selected' : ''}>${c}</option>`
              ).join('')}
            </select>
          </label>
          <label>Priorité
            <select name="priority">
              ${['Basse', 'Normale', 'Haute', 'Urgente'].map(p =>
                `<option value="${p}" ${(current?.priority || 'Normale') === p ? 'selected' : ''}>${p}</option>`
              ).join('')}
            </select>
          </label>
          <label>Statut
            <select name="status">
              ${['Ouvert', 'Assigné', 'En cours', 'Terminé', 'Annulé'].map(s =>
                `<option value="${s}" ${(current?.status || 'Ouvert') === s ? 'selected' : ''}>${s}</option>`
              ).join('')}
            </select>
          </label>
        </div>
        <div class="lp-grid-3">
          <label>Technicien / Prestataire
            <input name="technician" placeholder="Nom ou entreprise" value="${esc(current?.technician || '')}">
          </label>
          <label>Coût estimé (FCFA)
            <input type="number" name="estimatedCost" min="0" step="500" value="${current?.estimatedCost ?? 0}">
          </label>
          <label>Coût réel (FCFA)
            <input type="number" name="actualCost" min="0" step="500" value="${current?.actualCost ?? 0}">
          </label>
        </div>
        <div class="lp-grid-2">
          <label>Imputation financière
            <select name="payer">
              ${['Propriétaire', 'Locataire', 'Agence'].map(p =>
                `<option value="${p}" ${(current?.payer || 'Propriétaire') === p ? 'selected' : ''}>${p}</option>`
              ).join('')}
            </select>
          </label>
          <label>Date de déclaration
            <input type="date" name="date" required value="${esc(current?.date || today())}">
          </label>
        </div>
        <label>Notes et observations
          <textarea name="notes" rows="3" placeholder="Détails de l’incident, pièces à prévoir…">${esc(current?.notes || '')}</textarea>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">Enregistrer le ticket</button>
        </div>
      </form>
    `, 640)
    box.querySelector('#ticketForm').onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(e.target))
      const payload = {
        propertyId: Number(fd.propertyId),
        leaseId: fd.leaseId ? Number(fd.leaseId) : null,
        title: fd.title,
        category: fd.category,
        priority: fd.priority,
        status: fd.status,
        technician: fd.technician,
        estimatedCost: Number(fd.estimatedCost || 0),
        actualCost: Number(fd.actualCost || 0),
        payer: fd.payer,
        date: fd.date,
        notes: fd.notes
      }
      try {
        if(!await saveOrQueue('tickets',payload,current?.id,'Maintenance · '+payload.title))return closeModal()
        closeModal()
        toast(current ? 'Ticket mis à jour.' : 'Ticket de maintenance créé.')
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.advanceTicketStatus = async id => {
    const t = (state.tickets || []).find(x => x.id === id)
    if (!t) return
    const next = t.status === 'En cours' ? 'Terminé' : 'En cours'
    try {
      await save('tickets', { ...t, status: next }, id)
      toast(`Ticket ${t.reference || '#' + id} passé en « ${next} ».`)
    } catch (err) { toast(err.message, 'error') }
  }

  window.deleteTicket = async id => {
    if (!confirm('Supprimer ce ticket de maintenance ?')) return
    try { await removeRow('tickets', id); toast('Ticket supprimé.') } catch (err) { toast(err.message, 'error') }
  }

  // =========================================================================
  // 3. MODULE CAISSE & CLÔTURE JOURNALIÈRE
  // =========================================================================
  const deskOf=b=>b.desk||'Principal'
  const atDesk=(b,p)=>p.date===b.date&&(p.cashDesk||'Principal').toLocaleUpperCase('fr')===deskOf(b).toLocaleUpperCase('fr')
  function currentBox(b){
    if(!b||b.status==='Clôturée')return b
    const receipts=state.payments.filter(p=>!p.rejectedAt&&atDesk(b,p))
    const sum=rows=>rows.reduce((s,r)=>s+r.amount,0)
    const expectedCash=sum(receipts.filter(p=>p.method==='Espèces'))
    const cashExpenses=sum((state.expenses||[]).filter(e=>atDesk(b,e)&&(!e.method||e.method==='Espèces')))
    const cashPayouts=state.payouts?sum(state.payouts.filter(p=>atDesk(b,p)&&p.method==='Espèces')):(b.cashPayouts||0)
    const totalBank=sum(receipts.filter(p=>['Virement','Chèque'].includes(p.method)))
    const totalMobileMoney=sum(receipts.filter(p=>logisOperatorArchive.operators.includes(p.method)))
    return {...b,expectedCash,cashExpenses,cashPayouts,totalBank,totalMobileMoney,theoreticalBalance:b.openingBalance+expectedCash-cashExpenses-cashPayouts}
  }

  function setupArchive(root){
    const {operators,header,parseArchive,operatorRef}=logisOperatorArchive
    const select=root.querySelector('[data-operator]')
    const journal=root.querySelector('[data-operator-journal]')
    const historical=logisOperatorArchive.journal(state.payments)
    const archives=new Map((state.caseFiles||[]).filter(c=>c.caseType==='operatorArchive'&&
      (c.stage==='review'||c.approvedBy)).map(c=>[c.linkedId,c]))
    select.onchange=()=>{
      const rows=logisOperatorArchive.journal(historical,select.value)
      const checked=rows.map(p=>archives.get(p.id)).filter(f=>f?.approvedBy)
      const gross=checked.reduce((s,f)=>s+f.details.gross,0)
      const fees=checked.reduce((s,f)=>s+f.details.fees,0)
      root.querySelector('[data-operator-total]').textContent=checked.length?
        checked.length+' ligne(s) visée(s) · Brut '+money(gross)+' · Frais '+money(fees)+' · Net '+money(gross-fees):''
      journal.innerHTML=rows.map(p=>{
        const file=archives.get(p.id)
        return `<div class="lp-sim-row" style="flex-wrap:wrap;overflow-wrap:anywhere"><span>${esc(p.method)} · ${fmtDate(p.date)} · ${esc(p.receipt)}</span><b>${money(p.amount)}</b>
          ${file?`<small>${esc(operatorRef(file.details))} · Brut ${money(file.details.gross)} · Frais ${money(file.details.fees)} · Net ${money(file.details.gross-file.details.fees)} · ${file.approvedBy?'Visé':'À contrôler'} · ${esc(file.metrics?.Provenance||'Non authentifiée')}</small>`:''}</div>`
      }).join('')||'<p>Aucun reçu historique.</p>'
    }
    select.onchange()
    const trigger=root.querySelector('[data-import-operator]')
    if(!trigger)return
    trigger.onclick=()=>{
      const dialog=modal('Importer un relevé historique',`<form class="stack">
        <p>Chaque ligne doit correspondre à un reçu existant. L’import prépare des contrôles pour la direction sans créer de transaction.</p>
        <small>CSV UTF-8 avec séparateur point-virgule. Utilisez un alias de compte et une référence de preuve vérifiée. Dates AAAA-MM-JJ. Laissez la dernière colonne vide en l’absence d’option.</small>
        <code style="overflow-wrap:anywhere">${esc(header)}</code>
        <small>Pour une archive signée, ajoutez la colonne <b>signature</b> après expiration. Le serveur vérifie chaque signature Ed25519 en Base64 avec la clé publique du compte. Les lignes non signées sont identifiées comme non authentifiées et refusées si des clés sont configurées.</small>
        <label>Relevé opérateur<input type="file" accept=".csv,text/csv" required></label>
        <p role="status"></p><button class="btn primary">Soumettre au visa interne</button>
      </form>`,570)
      const form=dialog.querySelector('form')
      const message=form.querySelector('[role=status]')
      form.onsubmit=async e=>{
        e.preventDefault()
        const button=form.querySelector('button')
        if(button.disabled)return
        button.disabled=true
        let added=0
        try{
          const user=sessionUser
          const csv=form.querySelector('input').files[0]
          const rows=parseArchive(await csv.text())
          const files=[...state.caseFiles]
          const queue=[],duplicates=[]
          for(const [index,{receipt,details}] of rows.entries()){
            const record=historical.find(p=>p.receipt===receipt)
            if(!record)throw Error('Ligne '+(index+2)+' · reçu historique introuvable.')
            const duplicate=files.find(c=>c.caseType==='operatorArchive'&&(c.stage==='review'||c.approvedBy)&&
              operatorRef(c.details)===operatorRef(details))
            if(duplicate&&duplicate.linkedId===record.id&&['gross','fees','date','expires','proof','signature'].every(k=>duplicate.details[k]===details[k])){
              duplicates.push(receipt)
              continue
            }
            const result=caseTools.review(caseTools.find('operatorArchive'),details,{record,state:{...state,caseFiles:files},today:today(),stage:'review'})
            if(result.errors.length)throw Error('Ligne '+(index+2)+' · '+result.errors.join(' '))
            const item={caseType:'operatorArchive',linkedId:record.id,details,stage:'review',evidence:details.proof}
            queue.push(item)
            files.push(item)
          }
          for(const item of queue){
            if(user!==sessionUser)throw Error('Session modifiée.')
            await save('caseFiles',item,null,crypto.randomUUID())
            added++
          }
          message.textContent=added+' contrôle(s) soumis. '+duplicates.length+' doublon(s) ignoré(s). '+duplicates.slice(0,5).join(', ')
        }catch(error){message.textContent=added+' contrôle(s) soumis. '+error.message}
        finally{button.disabled=false}
      }
    }
  }

  window.renderCashbox = () => {
    const now = today()
    const boxes = (state.cashboxes || []).map(currentBox).sort((a, b) => b.date.localeCompare(a.date)||b.id-a.id)
    const todayBox = boxes.find(b=>b.date===now&&b.status==='Ouverte'&&b.cashierId===sessionUser.id)||boxes.find(b=>b.date===now)
    const todayPayments = (state.payments || []).filter(p => !p.rejectedAt && p.date === now)
    const todayExpenses = (state.expenses || []).filter(e => e.date === now)

    const byMethod = {}
    for (const m of ['Espèces', 'Wave', 'Orange Money', 'MTN Money', 'Moov Money', 'Paystack', 'Virement', 'Chèque']) {
      byMethod[m] = todayPayments.filter(p => p.method === m).reduce((s, p) => s + p.amount, 0)
    }
    const totalToday = todayPayments.reduce((s, p) => s + p.amount, 0)
    const totalMobile = byMethod['Wave'] + byMethod['Orange Money'] + byMethod['MTN Money'] + byMethod['Moov Money'] + byMethod['Paystack']
    const totalExp = todayExpenses.reduce((s, e) => s + e.amount, 0)
    const canManageCash = canWrite('cashboxes')

    el('content').innerHTML = `
      <div class="lp-kpis">
        <div class="lp-kpi accent"><span>Encaissements du jour (${fmtDate(now)})</span><strong>${money(totalToday)}</strong><small>${todayPayments.length} reçu(s) émis aujourd’hui</small></div>
        <div class="lp-kpi"><span>Espèces reçues</span><strong>${money(byMethod['Espèces'])}</strong><small>Caisse physique du jour</small></div>
        <div class="lp-kpi"><span>Anciens paiements mobiles</span><strong style="color:var(--logis-info)">${money(totalMobile)}</strong><small>Service désactivé</small></div>
        <div class="lp-kpi"><span>Décaissements / Dépenses</span><strong style="color:var(--logis-warning)">${money(totalExp)}</strong><small>${todayExpenses.length} sortie(s) enregistrée(s)</small></div>
      </div>

      <div class="lp-grid-2" style="margin-bottom:20px">
        <section class="lp-card">
          <h3>Ventilation des encaissements du jour</h3>
          <small style="margin-bottom:12px">Répartition temps réel par canal de paiement</small>
          <div style="display:grid;gap:8px">
            ${Object.entries(byMethod).map(([m, amt]) => `
              <div class="lp-sim-row">
                <span>${esc(m)}</span>
                <strong>${money(amt)}</strong>
              </div>
            `).join('')}
          </div>
        </section>

        <section class="lp-card">
          <h3>Session du ${fmtDate(now)} · ${todayBox?esc(deskOf(todayBox)):'Principal'}</h3>
          ${todayBox ? `
            <div style="margin:10px 0">${statusPill(todayBox.status)} <small style="display:inline;margin-left:8px">Caissier : ${esc(todayBox.cashier || '—')}</small></div>
            <div class="lp-sim-result">
              <div class="lp-sim-row"><span>Fond de caisse initial</span><strong>${money(todayBox.openingBalance)}</strong></div>
              <div class="lp-sim-row"><span>+ Espèces encaissées</span><strong>${money(todayBox.expectedCash)}</strong></div>
              <div class="lp-sim-row"><span>- Dépenses en espèces</span><strong>${money(todayBox.cashExpenses || 0)}</strong></div>
              <div class="lp-sim-row"><span>− Reversements en espèces</span><strong>${money(todayBox.cashPayouts||0)}</strong></div>
              <div class="lp-sim-row total"><span>Solde théorique en caisse</span><strong>${money(todayBox.theoreticalBalance)}</strong></div>
              ${todayBox.status === 'Clôturée' ? `
                <div class="lp-sim-row"><span>Montant compté</span><strong>${money(todayBox.countedBalance)}</strong></div>
                <div class="lp-sim-row"><span>Écart de caisse</span><strong style="color:${todayBox.variance === 0 ? 'var(--logis-emerald)' : 'var(--logis-danger)'}">${todayBox.variance > 0 ? '+' : ''}${money(todayBox.variance)}</strong></div>
              ` : ''}
            </div>
            <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
              ${canManageCash && todayBox.status === 'Ouverte' ? `<button type="button" class="btn primary" onclick="closeCashboxModal(${todayBox.id})">${icon('lock', 16)} Clôturer la caisse</button>` : ''}
              <button type="button" class="btn" onclick="printCashboxReport(${todayBox.id})">${icon('print', 16)} Rapport de caisse A4</button>
            </div>
          ` : `
            <p style="color:var(--logis-muted);margin:12px 0">Aucune session de caisse n’est encore ouverte pour aujourd’hui.</p>
            ${canManageCash ? `<button type="button" class="btn primary" onclick="openCashboxForm()">${icon('cash', 17)} Ouvrir la caisse du jour</button>` : '<small>Seuls le caissier, le comptable ou le responsable peuvent ouvrir la caisse.</small>'}
          `}
        </section>
      </div>

      <section class="panel" style="padding:20px">
        <div class="lp-toolbar">
          <h2>Historique des sessions de caisse</h2>
          ${canManageCash ? `<button type="button" class="btn primary" onclick="openCashboxForm()">${icon('plus', 17)} Ouvrir une caisse</button>` : ''}
        </div>
        <div class="lp-table-wrap">
          <table class="lp-table">
            <thead>
              <tr><th>Date et guichet</th><th>Caissier</th><th>Fond initial</th><th>Espèces</th><th>Mobile Money</th><th>Théorique</th><th>Compté</th><th>Écart</th><th>Statut</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${boxes.map(b => `<tr>
                <td><b>${fmtDate(b.date)}</b><br>${esc(deskOf(b))}</td>
                <td>${esc(b.cashier || '—')}</td>
                <td>${money(b.openingBalance)}</td>
                <td>${money(b.expectedCash || 0)}</td>
                <td>${money(b.totalMobileMoney || 0)}</td>
                <td><b>${money(b.theoreticalBalance || 0)}</b></td>
                <td>${b.countedBalance != null ? money(b.countedBalance) : '—'}</td>
                <td style="font-weight:700;color:${b.variance == null ? 'var(--logis-muted)' : b.variance === 0 ? 'var(--logis-emerald)' : 'var(--logis-danger)'}">
                  ${b.variance == null ? '—' : (b.variance > 0 ? '+' : '') + money(b.variance)}
                </td>
                <td>${statusPill(b.status)}</td>
                <td>
                  <div style="display:flex;gap:6px">
                    ${canManageCash && b.status === 'Ouverte' ? `<button type="button" class="btn primary" style="min-height:32px;padding:4px 10px" onclick="closeCashboxModal(${b.id})">Clôturer</button>` : ''}
                    <button type="button" class="icon-btn" title="Imprimer rapport" onclick="printCashboxReport(${b.id})">${icon('print', 16)}</button>
                  </div>
                </td>
              </tr>`).join('') || '<tr><td colspan="10" style="text-align:center;padding:24px;color:var(--logis-muted)">Aucune session de caisse enregistrée.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
      <section class="lp-card" style="margin-top:16px">
        <h3>Historique opérateur</h3>
        <p>Mobile Money désactivé. Consultation des anciens reçus uniquement.</p>
        <label>Opérateur<select data-operator><option value="">Tous les opérateurs</option>${logisOperatorArchive.operators.map(o=>`<option>${esc(o)}</option>`).join('')}</select></label>
        ${state.caseFiles&&canWrite('caseFiles')?'<button type="button" class="btn" data-import-operator>Importer un relevé CSV historique</button>':''}
        <p data-operator-total aria-live="polite"></p>
        <div data-operator-journal style="max-height:320px;overflow:auto"></div>
      </section>
    `
    setupArchive(el('content'))
  }

  window.openCashboxForm = () => {
    const box = modal('Ouvrir une session de caisse', `
      <form id="openCashForm" class="stack">
        <label>Guichet<input name="desk" required maxlength="60" value="Principal"></label>
        <small>Les opérations datées du jour sont affectées au dernier guichet ouvert par votre compte pour cette date. Sans session, elles restent au guichet Principal.</small>
        <label>Date de la caisse
          <input type="date" name="date" required value="${today()}" max="${today()}">
        </label>
        <label>Fond de caisse initial en espèces (FCFA)
          <input type="number" name="openingBalance" min="0" step="1" required value="0">
        </label>
        <label>Observations d’ouverture
          <textarea name="notes" rows="2" placeholder="Ex : Billetage initial vérifié…"></textarea>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">Ouvrir la caisse</button>
        </div>
      </form>
    `, 480)
    box.querySelector('#openCashForm').onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(e.target))
      try {
        await save('cashboxes', {
          date: fd.date,
          desk: fd.desk,
          openingBalance: Number(fd.openingBalance || 0),
          status: 'Ouverte',
          cashier: sessionUser?.name || '',
          notes: fd.notes || ''
        })
        closeModal()
        toast('Session de caisse ouverte.')
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.closeCashboxModal = id => {
    const b = currentBox((state.cashboxes || []).find(x => x.id === id))
    if (!b) return
    const dayCash = (state.payments || []).filter(p => atDesk(b,p) && p.method === 'Espèces').reduce((s, p) => s + p.amount, 0)
    const dayExp = (state.expenses || []).filter(e => atDesk(b,e) && (!e.method || e.method === 'Espèces')).reduce((s, e) => s + e.amount, 0)
    const expected = b.theoreticalBalance

    const box = modal(`Clôturer · ${esc(deskOf(b))} · ${fmtDate(b.date)}`, `
      <form id="closeCashForm" class="stack">
        <div class="lp-sim-result">
          <div class="lp-sim-row"><span>Fond de caisse initial</span><strong>${money(b.openingBalance)}</strong></div>
          <div class="lp-sim-row"><span>Espèces encaissées ce jour</span><strong>${money(dayCash)}</strong></div>
          <div class="lp-sim-row"><span>Dépenses en espèces</span><strong>${money(dayExp)}</strong></div>
          <div class="lp-sim-row"><span>Reversements en espèces</span><strong>${money(b.cashPayouts||0)}</strong></div>
          <div class="lp-sim-row total"><span>Solde théorique attendu</span><strong>${money(expected)}</strong></div>
        </div>
        <details><summary>Compter les espèces par coupure</summary>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(98px,1fr));gap:8px;margin-top:10px">
            ${caseTools.find('cashCount').fields.filter(([key])=>key.startsWith('units')).map(([key])=>{
              const unit=Number(key.slice(5))
              return `<label>${money(unit)}<input type="number" min="0" step="1" placeholder="0" data-unit="${unit}"></label>`
            }).join('')}
          </div>
          <small>La saisie des quantités renseigne automatiquement le montant compté. Effacez-les pour revenir à la saisie libre.</small>
        </details>
        <label>Montant physique compté en caisse (FCFA)
          <input type="number" name="countedBalance" id="countedInput" min="0" step="1" required value="${Math.max(0,expected)}">
        </label>
        <div id="variancePreview" style="font-weight:600;font-size:13px;color:var(--logis-emerald)">Écart estimé : 0 FCFA (Caisse équilibrée)</div>
        <label>Justification / Notes de clôture
          <textarea name="notes" rows="2" placeholder="Justification éventuelle en cas d’écart…">${esc(b.notes || '')}</textarea>
        </label>
        <small>Attention : une fois clôturée, la caisse est définitivement verrouillée dans le journal d’audit.</small>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">Confirmer la clôture définitive</button>
        </div>
      </form>
    `, 520)

    const inp = box.querySelector('#countedInput')
    const prev = box.querySelector('#variancePreview')
    inp.oninput = () => {
      const v = Number(inp.value || 0) - expected
      prev.style.color = v === 0 ? 'var(--logis-emerald)' : 'var(--logis-danger)'
      prev.textContent = v === 0 ? 'Écart estimé : 0 FCFA (Caisse équilibrée)' : `Écart détecté : ${v > 0 ? '+' : ''}${money(v)}`
    }
    inp.oninput()
    const units=[...box.querySelectorAll('[data-unit]')]
    for(const input of units)input.oninput=()=>{
      inp.readOnly=units.some(field=>field.value!=='')
      const total=units.reduce((s,field)=>s+Number(field.dataset.unit)*Number(field.value),0)
      inp.value=inp.readOnly?total:''
      inp.oninput()
    }
    box.querySelector('#closeCashForm').onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(e.target))
      try {
        await save('cashboxes', {
          date: b.date,
          desk: deskOf(b),
          openingBalance: b.openingBalance,
          countedBalance: Number(fd.countedBalance),
          status: 'Clôturée',
          cashier: b.cashier,
          notes: fd.notes || ''
        }, b.id)
        closeModal()
        toast('Caisse clôturée et verrouillée.')
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.printCashboxReport = id => {
    const b = currentBox((state.cashboxes || []).find(x => x.id === id))
    if (!b) return
    const ag = state.agency?.[0] || {}
    const w = window.open('', '_blank', 'width=840,height=720')
    if (!w) return toast('Autorisez les fenêtres pop-up pour imprimer.', 'error')
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Rapport de caisse ${b.date}</title>
      <style>body{font-family:Inter,Arial,sans-serif;padding:32px;color:#0f172a}h1{color:#064e3b;margin-bottom:4px}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{border:1px solid #cbd5e1;padding:10px;text-align:left}th{background:#f1f5f9}.foot{margin-top:40px;display:flex;justify-content:space-between}</style>
      </head><body>
      <h1>${esc(ag.name || 'LOGIS PRO AFRICA')} — Rapport de Caisse</h1>
      <p>Date : <b>${fmtDate(b.date)}</b> · Guichet : <b>${esc(deskOf(b))}</b> · Caissier : <b>${esc(b.cashier || '—')}</b> · Statut : <b>${esc(b.status)}</b></p>
      <table>
        <tr><th>Poste</th><th>Montant (FCFA)</th></tr>
        <tr><td>Fond de caisse initial</td><td>${money(b.openingBalance)}</td></tr>
        <tr><td>Encaissements Espèces</td><td>${money(b.expectedCash || 0)}</td></tr>
        <tr><td>Encaissements Mobile Money & Paystack</td><td>${money(b.totalMobileMoney || 0)}</td></tr>
        <tr><td>Encaissements Banque (Virement / Chèque)</td><td>${money(b.totalBank || 0)}</td></tr>
        <tr><td>Dépenses décaissées en espèces</td><td>${money(b.cashExpenses || 0)}</td></tr>
        <tr><td>Reversements en espèces</td><td>${money(b.cashPayouts||0)}</td></tr>
        <tr><th>Solde théorique en caisse</th><th>${money(b.theoreticalBalance || 0)}</th></tr>
        <tr><td>Montant physique compté</td><td>${b.countedBalance != null ? money(b.countedBalance) : 'Non clôturé'}</td></tr>
        <tr><td>Écart de caisse</td><td>${b.variance != null ? (b.variance > 0 ? '+' : '') + money(b.variance) : '—'}</td></tr>
      </table>
      ${b.notes ? `<p><b>Observations :</b> ${esc(b.notes)}</p>` : ''}
      <div class="foot"><div>Signature Caissier<br><br>______________________</div><div>Visa Direction / Comptable<br><br>______________________</div></div>
      <script>window.print()</script></body></html>`)
    w.document.close()
  }

  // =========================================================================
  // 4. MODULE RECOUVREMENT, IMPAYÉS PAR ANCIENNETÉ & VENTILATION FIFO
  // =========================================================================
  let recoveryBucketFilter = 'Tous'

  window.renderRecovery = () => {
    const arrears = computeAllArrears()
    const totalArrears = arrears.reduce((s, a) => s + a.totalDue, 0)
    const buckets = { '0-30j': 0, '31-60j': 0, '61-90j': 0, '+90j': 0 }
    for (const a of arrears) buckets[a.bucket] += a.totalDue
    const filtered = arrears.filter(a => recoveryBucketFilter === 'Tous' || a.bucket === recoveryBucketFilter)
    const recoveries = (state.recoveries || []).slice().sort((a, b) => b.id - a.id)
    const contacts = new Map((state.contacts || []).map(c => [c.id, c]))
    const props = new Map((state.properties || []).map(p => [p.id, p]))

    el('content').innerHTML = `
      <div class="lp-kpis">
        <div class="lp-kpi accent"><span>Total impayés à recouvrer</span><strong>${money(totalArrears)}</strong><small>${arrears.length} dossier(s) en retard</small></div>
        <div class="lp-kpi"><span>Retard 0 – 30 jours</span><strong>${money(buckets['0-30j'])}</strong><small>Relance amiable</small></div>
        <div class="lp-kpi"><span>Retard 31 – 90 jours</span><strong style="color:var(--logis-warning)">${money(buckets['31-60j'] + buckets['61-90j'])}</strong><small>Promesse ou mise en demeure</small></div>
        <div class="lp-kpi"><span>Critique (+90 jours)</span><strong style="color:var(--logis-danger)">${money(buckets['+90j'])}</strong><small>Risque contentieux</small></div>
      </div>

      <section class="panel" style="padding:20px;margin-bottom:20px">
        <div class="lp-toolbar">
          <div>
            <h2>Portefeuille des impayés par ancienneté</h2>
            <small>Ventilation automatique FIFO disponible sur chaque dossier</small>
          </div>
          <div class="lp-tabs">
            ${['Tous', '0-30j', '31-60j', '61-90j', '+90j'].map(b =>
              `<button type="button" class="lp-tab ${recoveryBucketFilter === b ? 'active' : ''}" onclick="setRecoveryBucket('${b}')">${b}</button>`
            ).join('')}
          </div>
        </div>

        <div class="lp-table-wrap">
          <table class="lp-table">
            <thead>
              <tr><th>Locataire</th><th>Bien</th><th>Mois impayés</th><th>Retard max</th><th>Montant dû</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${filtered.map(a => `<tr>
                <td><b>${esc(a.tenant.name || '—')}</b><small>${esc(a.tenant.phone || '')}</small></td>
                <td>${esc(a.property.name || '—')}</td>
                <td>${a.unpaidMonths.length} mois<small>${a.unpaidMonths.map(u => u.month).join(', ')}</small></td>
                <td>${statusPill(a.maxDaysLate > 60 ? 'Urgente' : a.maxDaysLate > 30 ? 'Haute' : 'Normale')} <small>${a.maxDaysLate} jour(s)</small></td>
                <td><b style="color:var(--logis-danger)">${money(a.totalDue)}</b></td>
                <td>
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    ${canWrite('payments') ? `<button type="button" class="btn primary" style="min-height:34px;padding:5px 10px" onclick="openFifoModal(${a.lease.id})">Ventiler FIFO</button>` : ''}
                    ${canWrite() ? `<button type="button" class="btn" style="min-height:34px;padding:5px 10px" onclick="openRecoveryForm(${a.lease.id})">Relancer / Promesse</button>` : ''}
                    <button type="button" class="icon-btn" title="Lettre de relance A4" onclick="printReminderLetter(${a.lease.id})">${icon('print', 16)}</button>
                  </div>
                </td>
              </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;padding:28px;color:var(--logis-emerald)">Aucun loyer impayé dans cette tranche. Excellent recouvrement !</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel" style="padding:20px">
        <div class="lp-toolbar">
          <h2>Historique des relances & promesses de paiement</h2>
        </div>
        <div class="lp-table-wrap">
          <table class="lp-table">
            <thead>
              <tr><th>Date</th><th>Locataire & Bien</th><th>Canal</th><th>Promesse</th><th>Statut</th><th>Notes</th></tr>
            </thead>
            <tbody>
              ${recoveries.map(r => `<tr>
                <td>${fmtDate(r.date)}</td>
                <td><b>${esc(contacts.get(r.tenantId)?.name || '—')}</b><small>${esc(props.get(r.propertyId)?.name || '—')}</small></td>
                <td>${esc(r.channel)}</td>
                <td>${r.promisedAmount ? `<b>${money(r.promisedAmount)}</b><small>Échéance : ${fmtDate(r.promisedDate)}</small>` : '—'}</td>
                <td>${statusPill(r.status)}</td>
                <td>${esc(r.notes || '—')}</td>
              </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;padding:22px;color:var(--logis-muted)">Aucune relance enregistrée pour le moment.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `
  }

  window.setRecoveryBucket = b => { recoveryBucketFilter = b; renderRecovery() }

  window.openFifoModal = leaseId => {
    if (!canWrite('payments')) return
    leaseId = Number(leaseId)
    if (!state.agency[0]?.phone) return collect(leaseId)
    const item = computeAllArrears().find(a => a.lease.id === leaseId)
    if (!item) return toast('Aucun arriéré sur ce bail.')
    const box = modal(`Encaissement & Ventilation FIFO — ${item.tenant.name}`, `
      <form id="fifoForm" class="stack">
        <div class="lp-sim-result">
          <div class="lp-sim-row"><span>Bien</span><strong>${esc(item.property.name)}</strong></div>
          <div class="lp-sim-row"><span>Total arriérés exigibles</span><strong style="color:var(--logis-danger)">${money(item.totalDue)}</strong></div>
        </div>
        <div class="lp-grid-2">
          <label>Montant versé (FCFA)
            <input type="number" name="amount" id="fifoAmount" min="1" max="${item.totalDue}" required value="${item.totalDue}">
          </label>
          <label>Mode de paiement
            <select name="method">
              ${['Espèces', 'Virement', 'Chèque'].map(m => `<option>${m}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="lp-grid-2">
          <label>Date d’encaissement
            <input type="date" name="date" required value="${today()}" max="${today()}">
          </label>
          <label>Référence de règlement
            <input name="reference" placeholder="Optionnel pour espèces">
          </label>
        </div>
        <div>
          <strong style="font-size:13px">Aperçu de la ventilation automatique (du plus ancien au plus récent) :</strong>
          <div id="fifoPreview" class="lp-sim-result" style="margin-top:8px"></div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">Valider & émettre les reçus</button>
        </div>
      </form>
    `, 600)

    const calcFifo = amt => {
      let rem = Math.max(0, Math.round(Number(amt) || 0))
      const rows = []
      for (const u of item.unpaidMonths) {
        if (rem <= 0) break
        const applied = Math.min(u.balance, rem)
        rows.push({ month: u.month, applied, after: u.balance - applied })
        rem -= applied
      }
      return rows
    }

    const renderPrev = () => {
      const rows = calcFifo(box.querySelector('#fifoAmount').value)
      box.querySelector('#fifoPreview').innerHTML = rows.map(r =>
        `<div class="lp-sim-row"><span>${fmtMonth(r.month)}</span><strong>${money(r.applied)} <small style="display:inline">(reste ${money(r.after)})</small></strong></div>`
      ).join('') || '<small>Saisissez un montant positif.</small>'
    }
    box.querySelector('#fifoAmount').oninput = renderPrev
    renderPrev()

    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('')
    const form = box.querySelector('#fifoForm')
    const submit = form.querySelector('[type=submit]')
    const user = sessionUser
    form.onsubmit = async e => {
      e.preventDefault()
      if (submit.disabled) return
      const fd = Object.fromEntries(new FormData(form))
      const allocations = calcFifo(fd.amount).map(({month,applied})=>({month,applied}))
      if (!allocations.length) return toast('Montant invalide.', 'error')
      submit.disabled = true
      writing++
      try {
        const pending = await window.logisOffline?.listOutbox?.()
        if (pending?.some(i=>i.kind==='payments' && i.status==='pending' && i.data.leaseId===leaseId))
          throw Error('Un versement pour ce bail attend une confirmation. Attendez la synchronisation.')
        const {payments} = await api('payments/fifo', {
          method:'POST', headers:{'Content-Type':'application/json','Idempotency-Key':key},
          body:JSON.stringify({...fd,amount:Number(fd.amount),leaseId,allocations})
        })
        if (!state || sessionUser!==user) return
        if (!payments?.length) throw Error('Réponse incomplète. Réessayez dans cette fenêtre.')
        for (const p of payments) if (!state.payments.some(row=>row.id===p.id)) state.payments.push(p)
        cacheCurrentState()
        showReceipt(payments[0].id, payments[0], payments)
        render()
      } catch (err) {
        submit.disabled = false
        toast(err.network ? 'Connexion interrompue. Réessayez dans cette même fenêtre pour retrouver les reçus.' : err.message, 'error')
      } finally { writing-- }
    }
  }

  // Sélection de mois consécutifs à encaisser, avance comprise.
  window.openMonthsModal = leaseId => {
    if (!canWrite('payments')) return
    const lease = state.leases.find(l => l.id === Number(leaseId))
    if (!lease) return
    if (!state.agency[0]?.phone) return toast('Renseignez le téléphone de l’agence dans les paramètres.', 'error')
    const now = today()
    const next = new Date(now.slice(0, 7) + '-01T12:00:00Z')
    next.setUTCMonth(next.getUTCMonth() + 12)
    const limit = [next.toISOString().slice(0, 7), lease.end.slice(0, 7)].sort()[0]
    const paid = new Map()
    for (const p of state.payments || []) if (!p.rejectedAt && p.leaseId === lease.id) paid.set(p.month, (paid.get(p.month) || 0) + p.amount)
    const rows = listMonthsBetween(lease.start.slice(0, 7), limit).map(month => ({
      month,
      applied: (state.rentTerms?.[lease.id + '/' + month] ?? lease.rent) - (paid.get(month) || 0),
      late: month + '-' + String(lease.dueDay).padStart(2, '0') <= now
    })).filter(r => r.applied > 0)
    if (!rows.length) return toast('Aucun mois à encaisser sur ce bail.')
    let count = rows.filter(r => r.late).length || Math.min(2, rows.length)
    const box = modal('Encaisser des loyers', `
      <form class="stack">
        <p>Cochez le dernier mois réglé : les mois précédents sont inclus.</p>
        <div style="max-height:40vh;overflow:auto">${rows.map((r, i) => `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-i="${i}" style="width:auto"> ${fmtMonth(r.month)} · ${money(r.applied)} · ${r.late ? 'échu' : 'à venir'}</label>`).join('')}</div>
        <strong data-total aria-live="polite"></strong>
        <label>Mode de paiement<select name="method">${['Espèces', 'Virement', 'Chèque'].map(x => `<option>${x}</option>`).join('')}</select></label>
        <label>Date d’encaissement<input type="date" name="date" required value="${now}" max="${now}"></label>
        <label>Référence<input name="reference" placeholder="Optionnel"></label>
        <button type="submit" class="btn primary">Encaisser et émettre les reçus</button>
      </form>`, 520)
    const form = box.querySelector('form'), checks = [...form.querySelectorAll('[data-i]')]
    const submit = form.querySelector('[type=submit]')
    const chosen = () => rows.slice(0, count)
    const draw = () => {
      checks.forEach((c, i) => c.checked = i < count)
      form.querySelector('[data-total]').textContent = count + ' mois · ' + money(chosen().reduce((a, r) => a + r.applied, 0))
      submit.disabled = !count
    }
    checks.forEach((c, i) => c.onchange = () => { count = c.checked ? i + 1 : i; draw() })
    draw()
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('')
    form.onsubmit = async e => {
      e.preventDefault()
      if (submit.disabled) return
      submit.disabled = true
      writing++
      try {
        const fd = Object.fromEntries(new FormData(form))
        const allocations = chosen().map(({ month, applied }) => ({ month, applied }))
        const { payments } = await api('payments/fifo', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
          body: JSON.stringify({ ...fd, leaseId: lease.id, amount: allocations.reduce((a, r) => a + r.applied, 0), allocations, ahead: true })
        })
        for (const p of payments) if (!state.payments.some(row => row.id === p.id)) state.payments.push(p)
        cacheCurrentState()
        showReceipt(payments[0].id, payments[0], payments)
        render()
      } catch (err) {
        submit.disabled = false
        toast(err.message, 'error')
      } finally { writing-- }
    }
  }

  window.openRecoveryForm = leaseId => {
    const item = computeAllArrears().find(a => a.lease.id === leaseId)
    if (!item) return
    const box = modal(`Suivi de recouvrement — ${item.tenant.name}`, `
      <form id="recForm" class="stack">
        <div class="lp-grid-2">
          <label>Date de l’action
            <input type="date" name="date" required value="${today()}" max="${today()}">
          </label>
          <label>Canal utilisé
            <select name="channel">
              ${['WhatsApp', 'SMS', 'Appel', 'Email', 'Courrier', 'Mise en demeure'].map(c => `<option>${c}</option>`).join('')}
            </select>
          </label>
        </div>
        <label>Statut du suivi
          <select name="status" id="recStatus">
            ${['Relancé', 'Promesse', 'Respectée', 'Rompue', 'Contentieux'].map(s => `<option>${s}</option>`).join('')}
          </select>
        </label>
        <div class="lp-grid-2" id="promiseFields">
          <label>Date de promesse (si promesse)
            <input type="date" name="promisedDate" value="${today()}">
          </label>
          <label>Montant promis (FCFA)
            <input type="number" name="promisedAmount" min="0" value="${item.totalDue}">
          </label>
        </div>
        <label>Compte-rendu / Notes
          <textarea name="notes" rows="3" placeholder="Réponse du locataire, accord d’échéancier…"></textarea>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:10px">
          <button type="button" class="btn" onclick="closeModal()">Annuler</button>
          <button type="submit" class="btn primary">Enregistrer le suivi</button>
        </div>
      </form>
    `, 540)

    box.querySelector('#recForm').onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(e.target))
      const payload = {
        leaseId,
        date: fd.date,
        channel: fd.channel,
        status: fd.status,
        notes: fd.notes || ''
      }
      if (fd.status === 'Promesse') {
        payload.promisedDate = fd.promisedDate
        payload.promisedAmount = Number(fd.promisedAmount || 0)
      }
      try {
        await save('recoveries', payload)
        closeModal()
        toast('Relance enregistrée dans l’historique.')
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.printReminderLetter = leaseId => {
    const item = computeAllArrears().find(a => a.lease.id === leaseId)
    if (!item) return
    const ag = state.agency?.[0] || {}
    const w = window.open('', '_blank', 'width=840,height=720')
    if (!w) return toast('Autorisez les fenêtres pop-up.', 'error')
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Lettre de relance — ${esc(item.tenant.name)}</title>
      <style>body{font-family:Inter,Arial,sans-serif;padding:42px;color:#0f172a;line-height:1.6}h1{color:#064e3b;font-size:20px}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #cbd5e1;padding:9px;text-align:left}th{background:#f1f5f9}</style>
      </head><body>
      <div style="display:flex;justify-content:space-between;margin-bottom:28px">
        <div><b>${esc(ag.name || 'Agence Immobilière')}</b><br>${esc(ag.address || '')}<br>${esc(ag.phone || '')}</div>
        <div>Abidjan, le ${fmtDate(today())}</div>
      </div>
      <p><b>À l’attention de :</b> ${esc(item.tenant.name)}<br>Bien occupé : ${esc(item.property.name)} — ${esc(item.property.address || '')}</p>
      <h1>Objet : Avis de relance pour loyers impayés (${money(item.totalDue)})</h1>
      <p>Madame, Monsieur,</p>
      <p>Sauf erreur ou omission de notre part, votre compte locatif présente à ce jour un solde débiteur de <b>${money(item.totalDue)}</b> correspondant aux échéances suivantes :</p>
      <table>
        <thead><tr><th>Période</th><th>Loyer mensuel</th><th>Déjà versé</th><th>Reste dû</th></tr></thead>
        <tbody>
          ${item.unpaidMonths.map(u => `<tr><td>${fmtMonth(u.month)}</td><td>${money(u.due)}</td><td>${money(u.paid)}</td><td><b>${money(u.balance)}</b></td></tr>`).join('')}
        </tbody>
      </table>
      <p>Nous vous invitons à bien vouloir régulariser cette situation sous huit (8) jours ouvrés par espèces, virement bancaire ou chèque, ou à prendre contact avec notre service recouvrement.</p>
      <p style="margin-top:34px">La Direction / Service Recouvrement<br><b>${esc(ag.name || '')}</b></p>
      <script>window.print()</script></body></html>`)
    w.document.close()
  }

  // =========================================================================
  // 5. MODULE LOGIS AI — ANALYTIQUE, PRÉVISIONS, AGENTS & SIMULATEURS
  // =========================================================================
  const estimate=n=>n===null?'Historique insuffisant':money(n)
  const agenda=(arrears,leases,now)=>{
    const limit=new Date(Date.parse(now)+30*86400000).toISOString().slice(0,10)
    const tasks=[]
    const byProperty=new Map(state.properties.map(p=>[p.id,p.name]))
    for(const a of arrears)if(a.maxDaysLate>0)tasks.push({id:a.lease.id,days:-a.maxDaysLate,
      title:'Vérifier le solde · '+money(a.totalDue),detail:a.maxDaysLate+' j de retard'})
    for(const l of leases)if(l.end<=limit)tasks.push({id:l.id,days:(Date.parse(l.end)-Date.parse(now))/86400000,
      title:'Préparer la fin du bail',detail:fmtDate(l.end)})
    const properties=new Map(leases.map(l=>[l.id,l.propertyId]))
    for(const a of arrears)properties.set(a.lease.id,a.lease.propertyId)
    return tasks.sort((a,b)=>a.days-b.days).map(t=>({...t,name:byProperty.get(properties.get(t.id))||'Bien'}))
  }

  function answerNaturalQuery(query) {
    const q = String(query || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    const props = (state.properties || []).filter(p=>!p.mergedInto)
    const leases = state.leases || []
    const now = today()
    const activeLeases = leases.filter(l => l.start <= now && l.end >= now)
    const units=props.reduce((n,p)=>n+(p.unitCount||1),0)
    const occupiedIds=new Set(activeLeases.map(l=>l.propertyId))
    const occRate=units?Math.round(occupiedIds.size/units*1000)/10:0
    const arrears = computeAllArrears()
    const totalArrears = arrears.reduce((s, a) => s + a.totalDue, 0)
    const monthPaid = (state.payments || []).filter(p => !p.rejectedAt && p.month === month).reduce((s, p) => s + p.amount, 0)
    const tickets = state.tickets || []
    const urgentTickets = tickets.filter(t => t.priority === 'Urgente' && ['Ouvert','Assigné','En cours'].includes(t.status))

    if (q.includes('impay') || q.includes('retard') || q.includes('recouvr')) {
      if (!arrears.length) return 'Bonne nouvelle : aucun impayé exigible détecté à ce jour.'
      const top = arrears.slice(0, 4).map(a => `• <b>${esc(a.tenant.name)}</b> (${esc(a.property.name)}) : <b>${money(a.totalDue)}</b> (${a.maxDaysLate} j de retard)`).join('<br>')
      return `<b>Analyse IA Recouvrement :</b> ${arrears.length} dossier(s) présentent un total de <b>${money(totalArrears)}</b> d’impayés.<br>${top}`
    }
    if (q.includes('occup') || q.includes('vacan') || q.includes('disponib')) {
      const vacant = props.filter(p => !occupiedIds.has(p.id))
      return `<b>Analyse IA Patrimoine :</b> Taux d’occupation actuel de <b>${occRate} %</b> (${occupiedIds.size}/${units} unités occupées). ${vacant.length ? `Sans bail en cours : ${vacant.slice(0, 5).map(p => esc(p.name)).join(', ')}.` : 'Aucune autre fiche sans bail en cours.'}`
    }
    if (q.includes('expir') || q.includes('baux') || q.includes('bail') || q.includes('renouvel')) {
      const in60 = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10)
      const expiring = activeLeases.filter(l => l.end <= in60)
      return expiring.length
        ? `<b>Analyse IA Contrats :</b> ${expiring.length} contrat(s) à échéance dans les 60 prochains jours : ${expiring.map(l => `Bail #${l.id} (fin ${fmtDate(l.end)})`).join(', ')}.`
        : '<b>Analyse IA Contrats :</b> Aucun bail actif n’expire dans les 60 prochains jours.'
    }
    if (q.includes('mainten') || q.includes('ticket') || q.includes('travaux') || q.includes('panne')) {
      return `<b>Analyse IA Maintenance :</b> ${tickets.filter(t => ['Ouvert', 'Assigné', 'En cours'].includes(t.status)).length} ticket(s) actif(s), dont <b>${urgentTickets.length} urgent(s)</b>.`
    }
    if (q.includes('previs') || q.includes('encais') || q.includes('revenu') || q.includes('rentab')) {
      const {months,ratio}=agencyAnalysis.forecast(state,now)
      return `<b>Loyers réglés pour ${fmtMonth(month)}</b> · ${money(monthPaid)}<br>
        Solde contractuel des trois prochains mois · ${money(months.reduce((s,t)=>s+t.remaining,0))}<br>
        Prévision nette des règlements déjà reçus · ${estimate(ratio===null?null:months.reduce((s,t)=>s+t.expected,0))}`
    }
    return `<b>Synthèse LOGIS AI (${fmtMonth(month)}) :</b><br>
      • Patrimoine : <b>${units}</b> unité(s), occupation <b>${occRate} %</b><br>
      • Encaissements du mois : <b>${money(monthPaid)}</b><br>
      • Impayés cumulés : <b>${money(totalArrears)}</b> (${arrears.length} dossier(s))<br>
      • Maintenance : <b>${urgentTickets.length}</b> urgence(s) en cours.<br>
      <small>Astuce : demandez « impayés », « taux d’occupation », « baux expirants », « prévisions » ou « tickets ».</small>`
  }

  window.renderLogisAI = (query='') => {
    const lastAiAnswer=query?answerNaturalQuery(query):''
    const props = state.properties || []
    const leases = state.leases || []
    const payments = (state.payments || []).filter(p => !p.rejectedAt)
    const expenses = state.expenses || []
    const now = today()
    const activeLeases = leases.filter(l => l.start <= now && l.end >= now)

    // Rentabilité par bien (recettes encaissées - dépenses)
    const perf = props.map(p => {
      const leaseIds = new Set(leases.filter(l => l.propertyId === p.id).map(l => l.id))
      const rev = payments.filter(pay => leaseIds.has(pay.leaseId)).reduce((s, pay) => s + pay.amount, 0)
      const exp = expenses.filter(e => e.propertyId === p.id).reduce((s, e) => s + e.amount, 0)
      const net = rev - exp
      return { name: p.name, city: p.city, rev, exp, net }
    }).sort((a, b) => b.net - a.net).slice(0, 6)
    const maxRev = Math.max(1, ...perf.map(x => x.rev))

    // Prévision 3 mois
    const arrears = computeAllArrears()
    const {months:forecast,ratio,count}=agencyAnalysis.forecast(state,now)
    const tasks=agenda(arrears,activeLeases,now)

    const agents = [
      ['IA Finance', 'Analyse trésorerie & prévisions', 'prévisions financières'],
      ['IA Recouvrement', 'Classement impayés & relances', 'impayés'],
      ['IA Patrimoine', 'Taux d’occupation & vacance', 'occupation'],
      ['IA Contrats', 'Baux proches de leur terme', 'baux expirants'],
      ['IA Maintenance', 'Priorisation des urgences', 'tickets maintenance'],
      ['IA Audit', 'Vue globale & anomalies', 'synthèse complète']
    ]

    el('content').innerHTML = `
      <section class="ai-hero">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
          <div>
            <h2>${icon('spark', 20)} LOGIS AI — Intelligence Immobilière</h2>
            <p>Analyse des dossiers accessibles dans cette agence. Les estimations restent indicatives.</p>
          </div>
          <span class="lp-pill ok">Moteur analytique local actif</span>
        </div>
        <form id="aiQueryForm" class="ai-prompt-bar">
          <input id="aiQueryInput" type="search" placeholder="Posez une question : ex. « Qui a des impayés ? », « Taux d’occupation », « Baux expirants »…">
          <button type="submit" class="btn gold">Analyser</button>
        </form>
        <div class="ai-chips">
          ${['Impayés critiques', 'Taux d’occupation', 'Baux expirants', 'Prévisions 3 mois', 'Tickets urgents'].map(q =>
            `<button type="button" class="ai-chip" onclick="runAiQuery('${q}')">${q}</button>`
          ).join('')}
        </div>
        ${lastAiAnswer ? `<div class="ai-answer" role="status">${lastAiAnswer}</div>` : ''}
      </section>
      <section class="lp-card analysis-inbox">
        <h3>Actions à examiner · ${tasks.length}</h3>
        <small>Retards de paiement puis fins de bail sous 30 jours. Vérifiez le dossier avant toute relance.</small>
        <div class="analysis-cards">
          ${tasks.slice(0,6).map(t=>`<button type="button" data-open-lease="${Number(t.id)}"><small>${esc(t.detail)}</small><strong>${esc(t.title)}</strong>${esc(t.name)} · Bail n° ${Number(t.id)}</button>`).join('')||'<p>Aucune action urgente sur les baux.</p>'}
        </div>
        ${tasks.length>6?'<button type="button" class="btn" onclick="go(\'recovery\')">Recouvrement</button> <button type="button" class="btn" onclick="go(\'leases\')">Tous les baux</button>':''}
      </section>

      <div class="lp-grid-2" style="margin-bottom:20px">
        <section class="lp-card">
          <h3>Performance & Rentabilité par bien</h3>
          <small style="margin-bottom:14px">Recettes encaissées nettes des dépenses affectées</small>
          <div style="display:grid;gap:12px">
            ${perf.map(p => `
              <div>
                <div class="lp-sim-row" style="margin-bottom:4px">
                  <span><b>${esc(p.name)}</b> <small style="display:inline">(${esc(p.city)})</small></span>
                  <strong>${money(p.net)}</strong>
                </div>
                <div class="lp-bar-track"><div class="lp-bar-fill" style="width:${Math.max(4, Math.round((p.rev / maxRev) * 100))}%"></div></div>
              </div>
            `).join('') || '<small>Ajoutez des biens et encaissements pour visualiser la rentabilité.</small>'}
          </div>
        </section>

        <section class="lp-card">
          <h3>Prévision des encaissements (3 prochains mois)</h3>
          <small style="margin-bottom:14px">Échéances des baux connus, hors renouvellements hypothétiques. ${ratio===null?'Estimation après trois mois de loyers échus.':'Taux réglé avant la fin du mois de référence sur '+count+' mois · '+Math.round(ratio*100)+' %.'} Les règlements déjà imputés sont déduits de la prévision.</small>
          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead><tr><th>Mois</th><th>Loyers</th><th>Prévision nette</th><th>Reste à percevoir</th></tr></thead>
              <tbody>
                ${forecast.map(f => `<tr>
                  <td><b>${fmtMonth(f.month)}</b></td>
                  <td>${money(f.due)}</td>
                  <td style="color:var(--logis-emerald);font-weight:700">${estimate(f.expected)}</td>
                  <td>${money(f.remaining)}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div class="lp-grid-2" style="margin-bottom:20px">
        <section class="lp-card">
          <h3>Simulateur des frais d’entrée (Loi ivoirienne n° 2019-576)</h3>
          <small style="margin-bottom:12px">Contrôle automatique du plafond légal (2 mois caution + 2 mois avance en habitation)</small>
          <div class="stack" style="gap:10px">
            <label>Loyer mensuel (FCFA)<input type="number" id="simRent" value="150000" min="0" step="5000"></label>
            <div class="lp-grid-3">
              <label>Mois de caution<input type="number" id="simDep" value="2" min="0" max="12"></label>
              <label>Mois d’avance<input type="number" id="simAdv" value="2" min="0" max="12"></label>
              <label>Charges initiales<input type="number" id="simChg" value="0" min="0" step="1000"></label>
            </div>
            <label style="display:flex;align-items:center;gap:8px;font-weight:500">
              <input type="checkbox" id="simRes" checked style="width:auto;margin:0"> Bail d’habitation (plafond 2 + 2 mois)
            </label>
          </div>
          <div id="simEntryOut" class="lp-sim-result"></div>
        </section>

        <section class="lp-card">
          <h3>Simulateur de reversement propriétaire</h3>
          <small style="margin-bottom:12px">Calcul rapide : Loyers - Commission - Dépenses + Solde antérieur</small>
          <div class="stack" style="gap:10px">
            <div class="lp-grid-2">
              <label>Loyers encaissés (FCFA)<input type="number" id="simCol" value="2500000" min="0" step="10000"></label>
              <label>Taux de commission (%)<input type="number" id="simRate" value="10" min="0" max="100" step="0.5"></label>
            </div>
            <div class="lp-grid-2">
              <label>Dépenses autorisées<input type="number" id="simExp" value="175000" min="0" step="5000"></label>
              <label>Solde antérieur (+/-)<input type="number" id="simPrev" value="0" step="5000"></label>
            </div>
          </div>
          <div id="simPayoutOut" class="lp-sim-result"></div>
        </section>
      </div>

      <section class="panel" style="padding:20px">
        <h3 style="margin-bottom:12px">Agents spécialisés LOGIS AI</h3>
        <div class="ai-agent-grid">
          ${agents.map(([name, desc, q]) => `
            <button type="button" class="ai-agent-card" onclick="runAiQuery('${q}')">
              <strong>${icon('spark', 15)} ${name}</strong>
              <small>${desc}</small>
            </button>
          `).join('')}
        </div>
      </section>
    `

    el('content').querySelectorAll('[data-open-lease]').forEach(b=>b.onclick=()=>showRecord('leases',Number(b.dataset.openLease)))
    el('aiQueryForm').onsubmit = e => {
      e.preventDefault()
      runAiQuery(el('aiQueryInput').value)
    }

    const updateSimEntry = () => {
      const rent = Math.max(0, Number(el('simRent').value || 0))
      const depM = Math.max(0, Number(el('simDep').value || 0))
      const advM = Math.max(0, Number(el('simAdv').value || 0))
      const chg = Math.max(0, Number(el('simChg').value || 0))
      const res = el('simRes').checked
      const dep = Math.round(rent * depM)
      const adv = Math.round(rent * advM)
      const ok = !res || (depM <= 2 && advM <= 2)
      el('simEntryOut').innerHTML = `
        <div class="lp-sim-row"><span>Dépôt de garantie (${depM} mois)</span><strong>${money(dep)}</strong></div>
        <div class="lp-sim-row"><span>Avance sur loyers (${advM} mois)</span><strong>${money(adv)}</strong></div>
        <div class="lp-sim-row"><span>Autres charges initiales</span><strong>${money(chg)}</strong></div>
        <div class="lp-sim-row total"><span>Total initial à l’entrée</span><strong>${money(dep + adv + chg)}</strong></div>
        <div>${ok ? statusPill('Validé') + ' <small style="display:inline">Conforme au plafond habitation (Loi 2019-576)</small>' : statusPill('Urgente') + ' <small style="display:inline;color:var(--logis-danger)">Dépasse le plafond légal de 2 mois en habitation</small>'}</div>
      `
    }

    const updateSimPayout = () => {
      const col = Math.max(0, Number(el('simCol').value || 0))
      const rate = Math.min(100, Math.max(0, Number(el('simRate').value || 0)))
      const exp = Math.max(0, Number(el('simExp').value || 0))
      const prev = Number(el('simPrev').value || 0)
      const comm = Math.round(col * rate / 100)
      const net = col - comm - exp + prev
      el('simPayoutOut').innerHTML = `
        <div class="lp-sim-row"><span>Recettes brutes</span><strong>${money(col)}</strong></div>
        <div class="lp-sim-row"><span>Commission agence (${rate} %)</span><strong>- ${money(comm)}</strong></div>
        <div class="lp-sim-row"><span>Dépenses imputées</span><strong>- ${money(exp)}</strong></div>
        <div class="lp-sim-row total"><span>Montant net à reverser</span><strong>${money(net)}</strong></div>
      `
    }

    for (const id of ['simRent', 'simDep', 'simAdv', 'simChg', 'simRes']) el(id).oninput = updateSimEntry
    for (const id of ['simCol', 'simRate', 'simExp', 'simPrev']) el(id).oninput = updateSimPayout
    updateSimEntry()
    updateSimPayout()
  }

  window.runAiQuery = q => {
    renderLogisAI(q)
  }

  // Indicateur réseau dynamique
  window.addEventListener('online', () => {
    const p = el('netStatusPill')
    if (p) { p.className = 'net-pill'; p.innerHTML = '<i></i>En ligne' }
  })
  window.addEventListener('offline', () => {
    const p = el('netStatusPill')
    if (p) { p.className = 'net-pill offline'; p.innerHTML = '<i></i>Mode local' }
  })
})()
