;(() => {
  // =========================================================================
  // LOGIS PRO AFRICA V3.0 — Suivi des Loyers, Encaissement & Quittance Dynamique
  // =========================================================================

  // Amounts on printed receipts are always expressed in whole CFA francs.
  const small = 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize'.split(' ')
  function letters(n) {
    n = Math.round(Math.max(0, Number(n) || 0))
    if (n <= 16) return small[n]
    if (n < 20) return 'dix-' + letters(n - 10)
    if (n < 100) {
      const base = n >= 80 ? 80 : n >= 60 ? 60 : n - n % 10
      const prefix = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', '', 'quatre-vingt'][base / 10]
      const r = n - base
      if (!r) return prefix + (base === 80 ? 's' : '')
      return prefix + (base !== 80 && r % 10 === 1 ? ' et ' : '-') + letters(r)
    }
    const [div, unit] = [[1e12, 'billion'], [1e9, 'milliard'], [1e6, 'million'], [1000, 'mille'], [100, 'cent']].find(([d]) => n >= d)
    const k = Math.floor(n / div)
    const prefix = k === 1 && div <= 1000 ? '' : (div === 1000 ? letters(k).replace(/(cent|vingt)s$/, '$1') : letters(k)) + ' '
    return prefix + unit + (k > 1 && (div >= 1e6 || div === 100 && !(n % div)) ? 's' : '') + (n % div ? ' ' + letters(n % div) : '')
  }

  function amountInWords(n) {
    const whole = Math.round(Math.max(0, Number(n) || 0))
    const raw = letters(whole) + (whole > 0 && whole % 1e6 === 0 ? ' de' : '') + ' franc' + (whole === 1 ? '' : 's') + ' CFA'
    return raw.charAt(0).toUpperCase() + raw.slice(1)
  }

  const localToday = () => new Date().toISOString().slice(0, 10) // Abidjan UTC
  const fullDate = date => {
    if (!date) return '—'
    return new Date(date + 'T12:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  }
  const monthName = m => {
    if (!m) return '—'
    const label = new Date(m + '-01T12:00Z').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    return label.charAt(0).toUpperCase() + label.slice(1)
  }
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const methods = ['Espèces', 'Virement', 'Chèque']
  const active = (l, m) => l && l.start && l.end && l.start.slice(0, 7) <= m && l.end.slice(0, 7) >= m

  function related(l) {
    const lease = l || {}
    const property = (state.properties || []).find(p => p.id === lease.propertyId) || {}
    const tenant = (state.contacts || []).find(c => c.id === lease.tenantId) || {}
    const owner = (state.contacts || []).find(c => c.id === property.ownerId) || {}
    const agency = (state.agency && state.agency[0]) || {}
    return { lease, property, agency, tenant, owner }
  }

  const paid = (l, m) => (state.payments || []).reduce((a, p) => a + (!p.rejectedAt && p.month === m && p.leaseId === l.id ? Number(p.amount || 0) : 0), 0)
  const field = (name, value) => '<div><span>' + esc(name) + '</span><strong>' + esc(value) + '</strong></div>'
  const option = value => '<option>' + esc(value) + '</option>'
  const empty = t => '<div class="lr-empty">' + icon('receipt', 32) + '<strong>' + esc(t) + '</strong></div>'

  // Deterministic document verification code (LP-XXXX-XXXX-XXXX) without exposing PII
  function computeVerifyCode(payment, leaseId) {
    const seed = [
      'LOGISPRO',
      String(payment.receipt || payment.id || ''),
      String(payment.month || ''),
      String(payment.date || ''),
      String(Math.round(Number(payment.amount || 0))),
      String(leaseId || payment.leaseId || ''),
      String(payment.method || '')
    ].join('|')

    if (typeof window.generateLogisVerifyCode === 'function') {
      try {
        const res = window.generateLogisVerifyCode(seed)
        if (res && /^LP-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/i.test(String(res))) {
          return String(res).toUpperCase()
        }
      } catch (_) {
        // Fallback to local deterministic hash
      }
    }

    // Dual 32-bit FNV-1a + Murmur-style avalanche -> 12 deterministic uppercase hex chars
    let h1 = 0x811c9dc5
    let h2 = 0x01000193
    for (let i = 0; i < seed.length; i++) {
      const ch = seed.charCodeAt(i)
      h1 ^= ch
      h1 = Math.imul(h1, 0x01000193) >>> 0
      h2 ^= (ch + ((i + 1) * 31))
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0
    }
    h1 = (h1 ^ (h1 >>> 16)) >>> 0
    h2 = (h2 ^ (h2 >>> 13)) >>> 0
    const hex = (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 12).toUpperCase()
    return `LP-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`
  }

  function injectStyles() {
    if (document.getElementById('lp-loyers-v3-style')) return
    const style = document.createElement('style')
    style.id = 'lp-loyers-v3-style'
    style.textContent = `
      .lp-loyers-wrap { display: grid; gap: 18px; }
      .lp-loyers-wrap .lp-kpis { margin-bottom: 0; }
      .lp-kpi-bar { margin-top: 6px; }
      .lp-kpi.danger-soft { border-color: rgba(239, 68, 68, 0.35); background: linear-gradient(180deg, rgba(254, 242, 242, 0.75) 0%, var(--logis-surface) 100%); }
      .lp-kpi.danger-soft strong { color: #B91C1C; }
      [data-theme="dark"] .lp-kpi.danger-soft { background: linear-gradient(180deg, rgba(239, 68, 68, 0.14) 0%, var(--logis-surface) 100%); border-color: rgba(248, 113, 113, 0.35); }
      [data-theme="dark"] .lp-kpi.danger-soft strong { color: #F87171; }

      .lr-v3-actions-cell { display: inline-flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: wrap; }
      .lr-v3-actions-cell .btn { min-height: 32px; padding: 5px 11px; font-size: 12.5px; }
      .lr-v3-method { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 8px; background: var(--logis-surface-alt, #F1F5F9); color: var(--logis-ink, #0F172A); font-size: 12px; font-weight: 600; }
      .lr-v3-contact b { display: block; color: var(--logis-ink, #0F172A); font-weight: 600; }
      .lr-v3-contact small { color: var(--logis-muted, #64748B); font-size: 12px; }
      .lr-v3-receipt-link { border: none; background: none; padding: 0; cursor: pointer; color: var(--logis-primary, #064E3B); font: inherit; font-weight: 700; letter-spacing: 0.2px; }
      [data-theme="dark"] .lr-v3-receipt-link { color: var(--logis-emerald, #10B981); }
      .lr-v3-receipt-link:hover { text-decoration: underline; }
      .lr-v3-balance-due { color: #B91C1C; font-weight: 700; }
      .lr-v3-balance-ok { color: #047857; font-weight: 700; }
      [data-theme="dark"] .lr-v3-balance-due { color: #F87171; }
      [data-theme="dark"] .lr-v3-balance-ok { color: #34D399; }

      /* Collect Modal Summary Enhancement */
      .lr-collect-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; background: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 12px; padding: 14px 16px; color: #064E3B; }
      [data-theme="dark"] .lr-collect-summary { background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.3); color: #A7F3D0; }
      .lr-collect-summary span { display: block; font-size: 11.5px; opacity: 0.8; margin-bottom: 2px; }
      .lr-collect-summary strong { font-size: 15px; font-weight: 700; }
      .lr-collect-summary .lr-collect-progress { grid-column: 1 / -1; margin-top: 4px; }
      @media (max-width: 520px) { .lr-collect-summary { grid-template-columns: 1fr; } }

      /* Receipt Modal Toolbar & Format Switcher */
      .lp-rcpt-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-bottom: 14px; margin-bottom: 16px; border-bottom: 1px solid var(--logis-border, #E2E8F0); }
      .lp-rcpt-bar-label { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: var(--logis-muted, #64748B); }
      .lp-rcpt-stage { background: var(--logis-surface-alt, #F1F5F9); border: 1px solid var(--logis-border, #E2E8F0); border-radius: 14px; padding: 18px; overflow-x: auto; display: flex; justify-content: center; }

      /* Executive Receipt Paper (Always crisp white paper with dark ink) */
      .lp-paper { width: 100%; background: #FFFFFF; color: #0F172A; border-radius: 12px; border: 1px solid #CBD5E1; box-shadow: 0 10px 28px rgba(15, 23, 42, 0.08); overflow: hidden; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 13px; line-height: 1.45; }
      .lp-paper * { box-sizing: border-box; }

      /* Executive Header */
      .lp-paper-head { background: linear-gradient(135deg, #064E3B 0%, #04382A 100%); color: #FFFFFF; padding: 18px 22px; border-bottom: 3.5px solid #D4AF37; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
      .lp-paper-agency h3 { margin: 0 0 4px; font-size: 17px; font-weight: 800; letter-spacing: -0.3px; color: #FFFFFF; }
      .lp-paper-agency p { margin: 0; font-size: 11.5px; color: rgba(255, 255, 255, 0.85); line-height: 1.45; }
      .lp-paper-agency .lp-paper-lic { display: inline-block; margin-top: 5px; padding: 2px 8px; border-radius: 99px; background: rgba(212, 175, 55, 0.2); border: 1px solid rgba(212, 175, 55, 0.55); color: #FDE68A; font-size: 10.5px; font-weight: 700; letter-spacing: 0.4px; }
      .lp-paper-meta { text-align: right; flex-shrink: 0; }
      .lp-paper-num { font-size: 14px; font-weight: 800; color: #FDE68A; letter-spacing: 0.5px; }
      .lp-paper-date { font-size: 11.5px; color: rgba(255, 255, 255, 0.86); margin-top: 3px; }
      .lp-paper-demo { display: inline-block; margin-top: 6px; padding: 2px 8px; border-radius: 6px; background: #F59E0B; color: #0F172A; font-size: 10px; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; }

      /* Title & Status Strip */
      .lp-paper-body { padding: 18px 22px 20px; display: grid; gap: 14px; }
      .lp-paper-title-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid #E2E8F0; }
      .lp-paper-title-row h2 { margin: 0; font-size: 19px; font-weight: 800; letter-spacing: 0.4px; color: #064E3B; text-transform: uppercase; }
      .lp-paper-period-sub { font-size: 12.5px; color: #475569; margin-top: 2px; font-weight: 500; }
      .lp-paper-status { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 99px; font-size: 11px; font-weight: 800; letter-spacing: 0.4px; text-transform: uppercase; }
      .lp-paper-status::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
      .lp-paper-status.full { background: #ECFDF5; color: #047857; border: 1px solid #A7F3D0; }
      .lp-paper-status.partial { background: #FFFBEB; color: #B45309; border: 1px solid #FDE68A; }

      /* Party & Property Cards */
      .lp-paper-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
      .lp-paper-card { background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 11px 13px; }
      .lp-paper-card.wide { grid-column: 1 / -1; }
      .lp-paper-card h4 { margin: 0 0 7px; font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; color: #064E3B; display: flex; align-items: center; gap: 6px; }
      .lp-paper-card h4::before { content: ''; width: 6px; height: 6px; border-radius: 2px; background: #D4AF37; }
      .lp-paper-kv { display: grid; gap: 3px; font-size: 12px; }
      .lp-paper-kv-row { display: flex; justify-content: space-between; gap: 10px; }
      .lp-paper-kv-row span { color: #64748B; flex-shrink: 0; }
      .lp-paper-kv-row strong { color: #0F172A; font-weight: 600; text-align: right; overflow-wrap: anywhere; }

      /* Highlighted Amount Box */
      .lp-paper-amount { background: linear-gradient(135deg, #ECFDF5 0%, #F0FDF4 100%); border: 1.5px solid #10B981; border-left: 5px solid #064E3B; border-radius: 10px; padding: 13px 16px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
      .lp-paper-amount-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.7px; color: #065F46; }
      .lp-paper-amount-num { font-size: 24px; font-weight: 800; color: #064E3B; letter-spacing: -0.5px; line-height: 1.15; }
      .lp-paper-amount-words { font-size: 12px; font-style: italic; color: #065F46; font-weight: 600; margin-top: 3px; }

      /* Financial Breakdown Table */
      .lp-paper-table { width: 100%; border-collapse: collapse; font-size: 12.5px; border: 1px solid #E2E8F0; border-radius: 8px; overflow: hidden; }
      .lp-paper-table tr { border-bottom: 1px solid #E2E8F0; }
      .lp-paper-table tr:last-child { border-bottom: none; }
      .lp-paper-table td { padding: 7px 12px; }
      .lp-paper-table td:first-child { color: #475569; font-weight: 500; }
      .lp-paper-table td:last-child { text-align: right; font-weight: 700; color: #0F172A; }

      /* Legal Note (A4 detailed) */
      .lp-paper-legal { display: none; font-size: 11.5px; color: #475569; background: #F8FAFC; border-left: 3px solid #D4AF37; padding: 9px 12px; border-radius: 0 8px 8px 0; line-height: 1.5; }

      /* Verification & Footer Signature */
      .lp-paper-foot { display: grid; grid-template-columns: 1.15fr 1fr; gap: 14px; padding-top: 12px; border-top: 1px dashed #CBD5E1; align-items: stretch; }
      .lp-paper-verify { display: flex; flex-direction: column; justify-content: space-between; gap: 8px; font-size: 11.5px; color: #475569; }
      .lp-paper-code { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 8px; background: #0F172A; color: #FDE68A; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; font-weight: 700; letter-spacing: 0.8px; width: fit-content; }
      .lp-paper-sig { border: 1px dashed #94A3B8; border-radius: 10px; padding: 10px 12px; min-height: 76px; display: flex; flex-direction: column; justify-content: space-between; text-align: center; background: #FAFAFA; }
      .lp-paper-sig span { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #475569; }
      .lp-paper-sig small { font-size: 10.5px; color: #94A3B8; }

      /* Format: A5 Officiel (default) */
      .lp-paper.lr-fmt-a5 { max-width: 590px; }

      /* Format: A4 Détaillé */
      .lp-paper.lr-fmt-a4 { max-width: 740px; font-size: 13.5px; }
      .lp-paper.lr-fmt-a4 .lp-paper-head { padding: 24px 28px; }
      .lp-paper.lr-fmt-a4 .lp-paper-agency h3 { font-size: 20px; }
      .lp-paper.lr-fmt-a4 .lp-paper-body { padding: 24px 28px 26px; gap: 18px; }
      .lp-paper.lr-fmt-a4 .lp-paper-title-row h2 { font-size: 22px; }
      .lp-paper.lr-fmt-a4 .lp-paper-amount-num { font-size: 28px; }
      .lp-paper.lr-fmt-a4 .lp-paper-legal { display: block; }
      .lp-paper.lr-fmt-a4 .lp-paper-sig { min-height: 98px; }

      /* Format: Ticket Thermique 80mm */
      .lp-paper.lr-fmt-thermal80 { width: 302px; max-width: 100%; border-radius: 6px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; line-height: 1.35; box-shadow: 0 6px 18px rgba(15, 23, 42, 0.12); }
      .lp-paper.lr-fmt-thermal80 .lp-paper-head { flex-direction: column; align-items: center; text-align: center; padding: 12px 10px; gap: 6px; border-bottom-width: 2px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-agency h3 { font-size: 13.5px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-agency p { font-size: 10px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-meta { text-align: center; width: 100%; padding-top: 6px; border-top: 1px dashed rgba(255, 255, 255, 0.35); }
      .lp-paper.lr-fmt-thermal80 .lp-paper-body { padding: 10px 10px 14px; gap: 9px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-title-row { flex-direction: column; align-items: center; text-align: center; padding-bottom: 8px; gap: 5px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-title-row h2 { font-size: 13px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-cards { grid-template-columns: 1fr; gap: 7px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-card { padding: 7px 8px; border-radius: 4px; background: #FFFFFF; border: 1px dashed #94A3B8; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-card h4 { font-size: 10px; margin-bottom: 4px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-kv { font-size: 10.5px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-amount { flex-direction: column; align-items: center; text-align: center; padding: 9px 8px; border-radius: 4px; border-left-width: 1.5px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-amount-num { font-size: 17px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-amount-words { font-size: 10px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-table { font-size: 10.5px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-table td { padding: 4px 6px; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-foot { grid-template-columns: 1fr; gap: 8px; text-align: center; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-verify { align-items: center; }
      .lp-paper.lr-fmt-thermal80 .lp-paper-sig { min-height: 50px; padding: 6px 8px; }

      @media screen and (max-width: 600px) {
        .lp-paper-head { flex-direction: column; }
        .lp-paper-meta { text-align: left; }
        .lp-paper-cards { grid-template-columns: 1fr; }
        .lp-paper-foot { grid-template-columns: 1fr; }
      }

      /* Print Rules for Executive Receipt */
      body > .lp-paper { display: none; }
      @media print {
        html:has(.lr-print), body.lr-print { display: block !important; height: auto !important; overflow: visible !important; background: #FFFFFF !important; margin: 0 !important; padding: 0 !important; }
        body.lr-print > *:not(.lp-paper), body.lr-print dialog::backdrop { display: none !important; }
        body.lr-print > .lp-paper { display: block !important; max-width: none !important; margin: 0 auto !important; border: none !important; border-radius: 0 !important; box-shadow: none !important; break-inside: avoid; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        body.lr-print > .lp-paper.lr-fmt-a4 { zoom: .9; }
        body.lr-print > .lp-paper.lr-fmt-a5 { zoom: .78; }
        body.lr-print > .lp-paper:not(.lr-fmt-thermal80) .lp-paper-body { padding: 12px 16px; gap: 8px; }
        body.lr-print > .lp-paper:not(.lr-fmt-thermal80) .lp-paper-head { padding: 12px 16px; }
        body.lr-print > .lp-paper.lr-fmt-thermal80 { width: 74mm !important; }
      }
    `
    document.head.appendChild(style)
  }

  let filters = {}
  let last

  // EX369. Les échéances générées restent séparées des encaissements et des reçus.
  function rentRegister(period) {
    if(!Array.isArray(state.rentCalls))return ''
    const entries=state.rentCalls.filter(row=>row.month===period)
    const pending=entries.filter(row=>row.stale).length
    const properties=new Map((state.properties||[]).map(p=>[p.id,p.name]))
    const collected=new Map()
    for(const p of state.payments||[]){
      if(p.month===period&&!p.rejectedAt)collected.set(p.leaseId,(collected.get(p.leaseId)||0)+p.amount)
    }
    const rows=entries.map(row=>{
      const remaining=Math.max(0,row.amount-(collected.get(row.leaseId)||0))
      const status=row.stale?['À réexaminer',row.reviewReason].filter(Boolean).join(' · '):remaining?'Solde indicatif · '+money(remaining):'Aucun solde sur cet appel'
      return `<li style="padding:10px 0;overflow-wrap:anywhere">
        <strong>${esc(properties.get(row.propertyId)||'Bien n° '+row.propertyId)}</strong> · ${esc(row.reference)}
        <br>Échéance du ${fullDate(row.dueDate)} · ${money(row.amount)} · ${esc(status)}
        <br><small>Généré le ${fullDate(row.generatedOn)} · ${row.caseId?'Terme visé':'Mandat de gestion'}</small>
      </li>`
    }).join('')
    return `<details class="panel" data-rent-register style="padding:14px;margin-bottom:14px">
      <summary style="cursor:pointer;overflow-wrap:anywhere">Appels de loyer · ${esc(monthName(period))} (${entries.length})${pending?' · '+pending+' à réexaminer':''}</summary>
      <p>Registre interne hors charges. Les appels sont générés à l’échéance sous mandat ou sur terme validé. Aucun paiement ni message n’est déclenché.</p>
      ${rows?'<ul style="padding-left:20px">'+rows+'</ul>':'<p>Aucun appel généré pour ce mois.</p>'}
    </details>`
  }

  // Risque de retard des locataires · appris sur les appels et paiements de cette agence.
  function lateRisk(){
    if(!Array.isArray(state.rentCalls)||!window.landLearn)return ''
    const tenants=new Map((state.contacts||[]).map(c=>[c.id,c.name])),leases=new Map((state.leases||[]).map(l=>[l.id,l])),r=landLearn.unpaid(landLearn.rentAccounts(state,today()),today()),pc=v=>Math.round(v*100)+' %'
    return `<details class="panel" style="padding:14px;margin-bottom:14px"><summary style="cursor:pointer">Risque de retard de paiement</summary>${r.ready?`<p>${r.count.toLocaleString('fr-FR')} échéances apprises, ${pc(r.rate)} en retard de plus de 30 jours. Erreur du modèle ${r.error.toFixed(3).replace('.',',')}, contre ${r.simple.toFixed(3).replace('.',',')} pour le taux moyen.</p><ul style="padding-left:20px">${r.rows.slice(0,50).map(x=>`<li>${esc(tenants.get(leases.get(x.id)?.tenantId)||'Bail n° '+x.id)} : ${pc(x.risk)}${x.reasons.length?' · '+esc(x.reasons.join(', ')):''}</li>`).join('')}</ul><p>Sert à rappeler plus tôt. Ne prenez aucune décision sur ce seul score.</p>`:`<p>Pas encore de score. ${esc(r.why)}</p>`}</details>`
  }

  window.renderLoyers = function (resource) {
    injectStyles()
    const dues = resource === 'dues'
    if (last !== resource) filters = {}
    last = resource
    const root = document.querySelector('#content')
    const statuses = ['En retard', 'Partiel', 'À venir', 'Soldé']
    const pillClass = ['unpaid', 'partial', 'info', 'paid']

    root.innerHTML = `<div class="lp-loyers-wrap">
      <section class="lp-kpis" aria-label="Indicateurs ${dues ? 'des loyers' : 'des paiements'}"></section>
      ${dues ? rentRegister(month) + lateRisk() : ''}
      <section class="lr panel">
        <div class="lr-toolbar">
          <label>${icon('search')}<input name="q" type="search" aria-label="Rechercher" placeholder="Locataire, bien${dues ? '' : ', reçu, référence'}…"></label>
          ${dues ? '' : '<label>Mois du loyer<input name="period" type="month" aria-label="Mois du loyer"></label>'}
          <select name="type" aria-label="Filtrer par ${dues ? 'statut' : 'mode'}"><option value="">${dues ? 'Tous les statuts' : 'Tous les modes'}</option>${(dues ? statuses : [...new Set([...methods, ...(state.payments || []).map(p => p.method).filter(Boolean)])]).map(option).join('')}</select>
        </div>
        <div class="lr-list"></div>
        <div class="lr-footer"></div>
      </section>
    </div>`

    const kpiStrip = root.querySelector('.lp-kpis')
    const list = root.querySelector('.lr-list')
    const footer = root.querySelector('.lr-footer')

    const payments = [...(state.payments || [])].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    const duesRows = dues ? (state.leases || []).filter(l => active(l, month)).map(l => {
      const due = month + '-' + String(l.dueDay || 1).padStart(2, '0')
      const d = due < l.start ? l.start : due > l.end ? l.end : due
      const sum = paid(l, month)
      const netRent=state.rentTerms?.[l.id+'/'+month]??l.rent
      const balance = Math.max(0, netRent - sum)
      const status = !balance ? 3 : d < localToday() ? 0 : sum ? 1 : 2
      // La dernière émission peut correspondre à un versement antidaté.
      const latestPayment = payments.reduce((last, p) =>
        !p.rejectedAt && p.leaseId === l.id && p.month === month && (!last || p.id > last.id) ? p : last, null)
      return { ...related(l), netRent, d, sum, balance, status, latestPayment }
    }).sort((a, b) => a.status - b.status || a.d.localeCompare(b.d)) : []

    let index = 0
    const size = 15

    function renderKpis(filteredRows) {
      if (dues) {
        const expected = duesRows.reduce((s, r) => s + Number(r.netRent || 0), 0)
        const collected = duesRows.reduce((s, r) => s + Number(r.sum || 0), 0)
        const remaining = duesRows.reduce((s, r) => s + Number(r.balance || 0), 0)
        const rate = expected > 0 ? Math.min(100, Math.round((collected / expected) * 100)) : 0
        const lateRows = duesRows.filter(r => r.status === 0)
        const lateAmount = lateRows.reduce((s, r) => s + Number(r.balance || 0), 0)
        const unpaidCount = duesRows.filter(r => r.balance > 0).length
        const paidCount = duesRows.filter(r => r.status === 3).length

        kpiStrip.innerHTML = `
          <div class="lp-kpi accent">
            <span>Total attendu · ${esc(monthName(month))}</span>
            <strong>${money(expected)}</strong>
            <small>${duesRows.length} ${duesRows.length > 1 ? 'baux' : 'bail'} actif${duesRows.length > 1 ? 's' : ''} · ${paidCount} soldé${paidCount > 1 ? 's' : ''}</small>
          </div>
          <div class="lp-kpi">
            <span>Total encaissé (${expected>0?rate+'%':'Non applicable'})</span>
            <strong>${money(collected)}</strong>
            <div class="lp-bar-track lp-kpi-bar"><div class="lp-bar-fill" style="width:${rate}%"></div></div>
          </div>
          <div class="lp-kpi">
            <span>Reste à recouvrer</span>
            <strong>${money(remaining)}</strong>
            <small>${unpaidCount} loyer${unpaidCount > 1 ? 's' : ''} en attente ou partiel${unpaidCount > 1 ? 's' : ''}</small>
          </div>
          <div class="lp-kpi ${lateRows.length ? 'danger-soft' : ''}">
            <span>Loyers en retard</span>
            <strong>${lateRows.length}</strong>
            <small>${lateRows.length ? money(lateAmount) + ' d’arriérés sur le mois' : 'Aucun retard sur le mois'}</small>
          </div>`
      } else {
        filteredRows = filteredRows.filter(r => !r.rejectedAt)
        const totalAmt = filteredRows.reduce((s, r) => s + Number(r.amount || 0), 0)
        const cashAmt = filteredRows.filter(r => r.method === 'Espèces').reduce((s, r) => s + Number(r.amount || 0), 0)
        const digitalAmt = totalAmt - cashAmt
        const cashPct = totalAmt > 0 ? Math.round((cashAmt / totalAmt) * 100) : 0
        const digitalPct = totalAmt > 0 ? 100 - cashPct : 0
        const avgAmt = filteredRows.length ? Math.round(totalAmt / filteredRows.length) : 0

        kpiStrip.innerHTML = `
          <div class="lp-kpi accent">
            <span>Total encaissé (sélection)</span>
            <strong>${money(totalAmt)}</strong>
            <small>${filters.period ? 'Période : ' + esc(monthName(filters.period)) : 'Toutes périodes confondues'}</small>
          </div>
          <div class="lp-kpi">
            <span>Reçus & Quittances émis</span>
            <strong>${filteredRows.length}</strong>
            <small>${filteredRows.length ? 'Moy. ' + money(avgAmt) + ' / reçu' : 'Aucun reçu sur la sélection'}</small>
          </div>
          <div class="lp-kpi">
            <span>Part Espèces (${cashPct}%)</span>
            <strong>${money(cashAmt)}</strong>
            <div class="lp-bar-track lp-kpi-bar"><div class="lp-bar-fill" style="width:${cashPct}%"></div></div>
          </div>
          <div class="lp-kpi">
            <span>Hors espèces (${digitalPct}%)</span>
            <strong>${money(digitalAmt)}</strong>
            <div class="lp-bar-track lp-kpi-bar"><div class="lp-bar-fill" style="width:${digitalPct}%"></div></div>
          </div>`
      }
    }

    function draw() {
      const q = fold(filters.q?.trim() || '')
      const rows = (dues ? duesRows : payments).filter(row => {
        const { tenant, property } = dues ? row : row.snapshot || related((state.leases || []).find(l => l.id === row.leaseId))
        return (!filters.type || filters.type === (dues ? statuses[row.status] : row.method)) &&
          (!filters.period || filters.period === row.month) &&
          fold([tenant?.name, property?.name, property?.city, tenant?.phone, row.receipt, row.reference, row.agent].join(' ')).includes(q)
      })

      renderKpis(rows)

      const headers = dues
        ? ['Locataire / Bien', 'Échéance', 'Loyer', 'Encaissé', 'Reste dû', 'Statut', 'Actions']
        : ['Reçu', 'Locataire / Bien', 'Période', 'Date', 'Mode', 'Montant', 'Justificatif']

      const body = rows.slice(index, index + size).map(row => {
        const { tenant, property } = dues ? row : row.snapshot || related((state.leases || []).find(l => l.id === row.leaseId))
        const contact = '<div class="lr-v3-contact"><b>' + esc(tenant?.name || 'Locataire') + '</b><small>' + esc(property?.name || 'Bien') + (property?.city ? ' · ' + esc(property.city) : '') + '</small></div>'
        let cells
        if (dues) {
          const btns = []
          if (row.balance && canWrite('payments')) {
            btns.push('<button class="btn primary" data-pay="' + row.lease.id + '">Encaisser</button>')
            if (row.status < 2) {
              btns.push('<button class="btn" data-remind="' + row.lease.id + '">Relancer</button>')
            }
          }
          if (row.latestPayment) {
            const label = row.balance === 0 ? 'Quittance' : 'Reçu'
            btns.push('<button class="btn" title="Voir le reçu / Quittance" data-receipt="' + row.latestPayment.id + '">' + icon('receipt', 14) + ' ' + label + '</button>')
          }
          cells = [
            contact,
            fullDate(row.d),
            money(row.netRent),
            money(row.sum),
            '<span class="' + (row.balance ? 'lr-v3-balance-due' : 'lr-v3-balance-ok') + '">' + money(row.balance) + '</span>',
            '<span class="lp-pill ' + pillClass[row.status] + '">' + esc(statuses[row.status]) + '</span>',
            '<div class="lr-v3-actions-cell">' + btns.join('') + '</div>'
          ]
        } else {
          cells = [
            '<button data-receipt="' + row.id + '" class="lr-v3-receipt-link">' + esc(row.receipt) + '</button>',
            contact,
            esc(monthName(row.month)),
            fullDate(row.date),
            '<span class="lr-v3-method">' + esc(row.rejectedAt ? 'Chèque rejeté' : row.method) + '</span>',
            '<b>' + money(row.amount) + '</b>',
            '<div class="lr-v3-actions-cell"><button title="Voir le reçu / Quittance" aria-label="Voir le reçu / Quittance" class="btn" data-receipt="' + row.id + '">' + icon('eye', 14) + (row.rejectedAt ? ' Rejet' : (row.correctedBalance ?? row.snapshot?.balance) === 0 ? ' Quittance' : ' Reçu') + '</button></div>'
          ]
        }
        return '<tr>' + cells.map((cell, i) => '<td data-name="' + esc(headers[i]) + '">' + cell + '</td>').join('') + '</tr>'
      }).join('')

      list.innerHTML = body
        ? '<table class="lp-table"><thead><tr>' + headers.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + body + '</tbody></table>'
        : empty('Aucun ' + (dues ? 'loyer' : 'paiement') + ' pour cette sélection')

      footer.innerHTML = `<b>${dues ? 'Reste dû (sélection)' : 'Total encaissé (sélection)'} · ${money(rows.reduce((s, r) => s + (dues ? r.balance : r.rejectedAt ? 0 : r.amount), 0))}</b>
        <div><button class="icon-btn" aria-label="Précédent" ${!index ? 'disabled' : ''} data-step="-1">‹</button>
        ${rows.length ? index + 1 : 0}–${Math.min(index + size, rows.length)} sur ${rows.length}
        <button class="icon-btn" aria-label="Suivant" ${index + size >= rows.length ? 'disabled' : ''} data-step="1">›</button></div>`
    }

    root.querySelectorAll('.lr-toolbar input,.lr-toolbar select').forEach(el => {
      el.value = filters[el.name] || ''
      el.oninput = () => { filters[el.name] = el.value; index = 0; draw() }
    })

    root.querySelector('.lr').onclick = e => {
      const btn = e.target.closest('button')
      if (!btn) return
      if (btn.dataset.step) { index += size * Number(btn.dataset.step); draw() }
      if (btn.dataset.pay) collect(Number(btn.dataset.pay))
      if (btn.dataset.remind) openReminderModal(Number(btn.dataset.remind), month)
      if (btn.dataset.receipt) showReceipt(Number(btn.dataset.receipt))
    }

    draw()
  }

  // Un seul versement pour plusieurs mois. La confirmation du serveur est indispensable.
  async function payRentMonths({ leaseId, date, method, reference, amount, allocations }, key) {
    const user = sessionUser
    const pending = await window.logisOffline?.listOutbox?.()
    if (pending?.some(i => i.kind === 'payments' && i.status === 'pending' && i.data.leaseId === leaseId))
      throw Error('Un versement pour ce bail attend sa confirmation. Patientez jusqu’à la synchronisation.')
    writing++
    try {
      const { payments } = await api('payments/months', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: JSON.stringify({ leaseId, date, method, reference, amount, allocations })
      })
      if (!state || sessionUser !== user) return null
      if (!payments?.length) throw Error('Réponse incomplète. Réessayez dans cette fenêtre.')
      for (const p of payments) if (!state.payments.some(row => row.id === p.id)) state.payments.push(p)
      cacheCurrentState()
      render()
      return payments
    } finally { writing-- }
  }

  window.collect = function (leaseId = null, period = month) {
    injectStyles()
    if (!canWrite('payments')) return
    if (!state.agency?.[0]?.phone?.trim()) {
      const box = modal('Coordonnées manquantes', canDelete()
        ? '<p>Ajoutez le téléphone de votre agence pour le faire figurer sur le reçu.</p><button class="btn primary">Ouvrir les paramètres</button>'
        : '<p>Demandez au responsable de renseigner le téléphone de l’agence avant le premier encaissement.</p>')
      if (canDelete()) box.querySelector('button').onclick = () => go('settings')
      return
    }
    if (!state.leases.length) {
      const box = modal('Encaisser un loyer', empty('Créez un bail avant le premier encaissement.') + '<button class="btn primary">Créer un bail</button>')
      box.querySelector('button').onclick = () => editRecord('leases')
      return
    }
    const box = modal('Encaisser un loyer', `
      <form class="lr-form">
        <label class="wide">Locataire et bien
          <select name="leaseId" required><option value="">Sélectionner un bail</option>${[...state.leases].sort((a, b) => Number(active(b, period) && paid(b, period) < (state.rentTerms?.[b.id+"/"+period]??b.rent)) - Number(active(a, period) && paid(a, period) < (state.rentTerms?.[a.id+"/"+period]??a.rent))).map(l => {
            const { tenant, property } = related(l)
            return `<option value="${l.id}" ${l.id === Number(leaseId) ? 'selected' : ''}>${esc(tenant.name)} · ${esc(property.name)} (${fullDate(l.start)})</option>`
          }).join('')}</select>
        </label>
        <fieldset class="wide lr-months" hidden>
          <legend>Mois de loyer à encaisser</legend>
          <div class="lr-month-tools"></div>
          <div class="lr-month-list"></div>
          <button type="button" class="btn lr-month-more">Afficher plus de mois</button>
          <input name="month" type="hidden">
        </fieldset>
        <label>Date de paiement<input name="date" type="date" value="${localToday()}" max="${localToday()}" required></label>
        <div class="wide lr-collect-summary" hidden></div>
        <label>Montant (FCFA)<input name="amount" type="number" inputmode="numeric" placeholder="0" required min="1"></label>
        <label>Mode de paiement<select name="method">${methods.map(option).join('')}</select></label>
        <label>Référence du règlement<input name="reference" maxlength="80" placeholder="N° de transaction"></label>
        <label>Agent collecteur<input name="agent" maxlength="100" readonly value="${esc(sessionUser.name)}"></label>
        <div class="wide lr-note" hidden></div>
        <div role="alert" hidden class="wide lr-error"></div>
        <div class="wide lr-actions"><button class="btn" type="button">Annuler</button><button class="btn primary">${icon('receipt')} Encaisser et générer le reçu</button></div>
      </form>`, 620)

    const form = box.querySelector('form')
    const { leaseId: lease, month: m, amount } = form.elements
    const summary = form.querySelector('.lr-collect-summary')
    const note = form.querySelector('.lr-note')
    const error = form.querySelector('.lr-error')
    const submit = form.querySelector('.lr-actions .primary')
    const picker = form.querySelector('.lr-months')
    const tools = picker.querySelector('.lr-month-tools')
    const monthList = picker.querySelector('.lr-month-list')
    const more = picker.querySelector('.lr-month-more')
    const plural = n => n > 1 ? 's' : ''
    let rows = [], shown = 0, prepaid = []
    form.querySelector('.lr-actions button').onclick = closeModal
    const selection = () => rows.filter(row => row.selected)

    // Tous les mois dus sont proposés d’office, avec l’avance et la prochaine échéance.
    function load() {
      const l = state.leases.find(l => l.id === +lease.value)
      picker.hidden = !l
      rows = l ? rentMonths.schedule(state, l, localToday()).filter(row => row.balance) : []
      prepaid = rows.filter(row => row.advance)
      const upTo = rows.findLastIndex(row => row.kind !== 'next' || row.month <= period)
      shown = Math.min(rows.length, Math.max(upTo + 2, 3))
      const first = l && rentMonths.advance(l)
      const untouched = first?.length && prepaid.length === first.length && prepaid.every(row => !row.paid)
      const chosen = untouched && (first.some(a => a.month === period) || period < first[0].month) ? prepaid
        : rows.filter(row => row.month === period)
      for (const row of chosen.length ? chosen : rows.slice(0, 1)) row.selected = true
      draw()
    }
    const badge = row => row.kind === 'late' ? ['unpaid', 'En retard'] : row.kind === 'due' ? ['partial', 'À encaisser']
      : row.advance ? ['info', 'Payé d’avance'] : ['info', 'À venir']
    function draw() {
      const late = rows.filter(row => row.kind === 'late')
      const preset = (key, label) => '<button type="button" class="btn" data-preset="' + key + '">' + label + '</button>'
      tools.innerHTML = [
        late.length > 1 ? preset('late', 'Tous les retards (' + late.length + ')') : '',
        prepaid.length > 1 ? preset('advance', 'Les ' + prepaid.length + ' mois d’avance') : '',
        rows.length > 1 ? preset('none', 'Tout désélectionner') : ''].join('')
      monthList.innerHTML = rows.slice(0, shown).map((row, i) => {
        const [cls, label] = badge(row)
        return `<label class="lr-month"><input type="checkbox" data-month="${row.month}" ${row.selected ? 'checked' : ''}>
          <span><b>${esc(monthName(row.month))}</b><small>Échéance du ${esc(fullDate(row.dueDate))}${row.paid ? ' · déjà versé ' + money(row.paid) : ''}${row.advance ? ' · avance du bail' : ''}</small></span>
          <em class="lp-pill ${cls}">${label}</em><strong>${money(row.balance)}</strong></label>`
      }).join('') || '<p>Tous les loyers de ce bail sont encaissés.</p>'
      more.hidden = shown >= rows.length
      update()
    }
    function update() {
      const picked = selection()
      const l = state.leases.find(l => l.id === +lease.value)
      error.hidden = true
      note.hidden = true
      summary.hidden = !l
      m.value = picked[0]?.month || ''
      amount.value = ''
      amount.disabled = submit.disabled = true
      submit.lastChild.textContent = picked.length > 1 ? ' Encaisser ' + picked.length + ' mois' : ' Encaisser et générer le reçu'
      if (!l) return
      if (!picked.length) {
        summary.innerHTML = '<div style="grid-column:1/-1">' + (rows.length ? 'Cochez un ou plusieurs mois à encaisser.' : 'Aucun solde sur la durée du bail.') + '</div>'
        return
      }
      const due = picked.reduce((n, row) => n + row.balance, 0)
      const previous = picked.reduce((n, row) => n + row.paid, 0)
      const total = due + previous
      const single = picked.length === 1
      summary.innerHTML =
        field(single ? (total === l.rent ? 'Loyer mensuel' : 'Loyer net du terme') : 'Loyers de ' + picked.length + ' mois', money(total)) +
        field('Déjà versé', money(previous)) +
        field(single ? 'Reste dû' : 'Total à encaisser', money(due)) +
        `<div class="lr-collect-progress"><div class="lp-bar-track"><div class="lp-bar-fill" style="width:${Math.round(previous / total * 100)}%"></div></div></div>`
      amount.value = amount.max = due
      amount.disabled = submit.disabled = false
      note.hidden = false
      const older = rows.find(row => !row.selected && row.kind === 'late' && row.month < picked.at(-1).month)
      amount.oninput = () => {
        const val = amount.valueAsNumber
        if (!Number.isSafeInteger(val) || val < 1 || val > due) {
          note.textContent = 'Indiquez un montant entier de 1 à ' + money(due) + '.'
          return
        }
        const parts = rentMonths.allocate(picked, val)
        const last = picked.find(row => row.month === parts.at(-1).month)
        const left = last.balance - parts.at(-1).applied
        note.textContent = (single
          ? left ? 'Reçu partiel. Solde après paiement de ' + money(left) + '. ' : 'Quittance de loyer intégrale (solde 0 FCFA). '
          : parts.length + ' justificatif' + plural(parts.length) + ', un par mois, du plus ancien au plus récent.' +
            (left ? ' Reçu partiel pour ' + monthName(last.month) + ', reste ' + money(left) + '.' : '') +
            (parts.length < picked.length ? ' Montant insuffisant pour ' + (picked.length - parts.length) + ' mois sélectionné' + plural(picked.length - parts.length) + '.' : '') + ' ') +
          (older ? monthName(older.month) + ' reste en retard. ' : '') +
          'Vérifiez les versements, y compris les avances. Chaque encaissement validé est définitif.'
      }
      amount.oninput()
    }
    monthList.onchange = e => {
      const row = rows.find(row => row.month === e.target.dataset.month)
      if (row) { row.selected = e.target.checked; update() }
    }
    tools.onclick = e => {
      const key = e.target.closest('[data-preset]')?.dataset.preset
      if (!key) return
      for (const row of rows) row.selected = key === 'late' ? row.kind === 'late' : key === 'advance' && row.advance
      shown = Math.max(shown, rows.findLastIndex(row => row.selected) + 1)
      draw()
    }
    more.onclick = () => { shown = Math.min(rows.length, shown + 6); draw() }
    lease.onchange = load
    load()

    const user = sessionUser
    let busy = false
    const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('')
    form.onsubmit = async e => {
      e.preventDefault()
      if (submit.disabled || busy) return
      const data = Object.fromEntries(new FormData(form))
      data.leaseId = Number(data.leaseId)
      data.amount = Number(data.amount)
      const allocations = rentMonths.allocate(selection(), data.amount)
      if (!allocations.length) return
      data.month = allocations[0].month
      busy = submit.disabled = true
      for (const input of form.elements) input.disabled = true
      error.hidden = true
      let p
      try {
        const items = await window.logisOffline?.listOutbox?.()
        if (items?.some(i => i.kind === 'payments' && i.status === 'pending' &&
            i.data.leaseId === data.leaseId && i.data.month === data.month)) {
          throw Error('Un versement pour ce bail et ce mois attend déjà sa confirmation. Patientez jusqu’à la synchronisation.')
        }
        if (user !== sessionUser) return
        if (allocations.length > 1) {
          const payments = await payRentMonths({ ...data, allocations }, key)
          if (user !== sessionUser || !payments) return
          toast(payments.length + ' mois de loyer encaissés')
          return showReceipt(payments[0].id, payments[0], payments)
        }
        p = await save('payments', data, null, key)
      } catch (err) {
        if (user !== sessionUser) return
        if (err.network && allocations.length > 1)
          err = Error('Connexion interrompue. Ne fermez pas cette fenêtre et réessayez sans rien modifier pour retrouver les reçus.')
        else if (transientFailure(err) && window.logisOffline?.enqueue) {
          try {
            const tenantName = related(state.leases.find(l => l.id === data.leaseId)).tenant.name || 'Locataire'
            await window.logisOffline.enqueue('payments', data, `Encaissement ${data.method} · ${tenantName} (${money(data.amount)})`, key)
            if (user !== sessionUser) return
            const pending = modal('Versement en attente de confirmation', `
              <div class="stack" data-provisional>
                <strong>${esc(tenantName)} · ${esc(monthName(data.month))}</strong>
                <p>${money(data.amount)} · ${esc(data.method)} · ${fullDate(data.date)}</p>
                <p>Enregistré sur cet appareil. Ne saisissez pas ce paiement une seconde fois. Le reçu officiel sera disponible après synchronisation automatique.</p>
                <button type="button" class="btn primary">Fermer</button>
              </div>`)
            pending.querySelector('button').onclick = closeModal
            return
          } catch (queueError) {
            err = queueError
          }
        }
        error.textContent = err.message
        error.hidden = false
        busy = false
        for (const input of form.elements) input.disabled = false
        return
      }
      if (user !== sessionUser) return
      toast('Paiement enregistré · ' + p.receipt)
      showReceipt(p.id, p)
    }
  }

  // Le solde à la date du versement détermine le type de pièce, sans être imprimé.
  // Pour les anciennes pièces, ignorer tout règlement émis plus tard.
  window.rentReceiptBalance = function (p, lease) {
    const snap = p.snapshot || {}
    if (p.correctedBalance != null) return p.correctedBalance
    if (typeof snap.balance === 'number') return Math.max(0, snap.balance)
    const prior = (state.payments || []).reduce((sum, row) =>
      !row.rejectedAt && row.leaseId === p.leaseId && row.month === p.month && row.id < p.id
        ? sum + Number(row.amount || 0) : sum, 0)
    return Math.max(0, Number(snap.netRent ?? lease.rent ?? 0) - Number(p.amount || 0) - prior)
  }

  window.showReceipt = function (id, confirmed, group) {
    injectStyles()
    const saved = (state.payments || []).find(row => row.id === Number(id))
    const p = saved?.rejectedAt || saved?.correctedBalance || confirmed?.id !== Number(id) ? saved : confirmed
    if (!p) return toast('Reçu introuvable', 'error')

    const liveLease = (state.leases || []).find(row => row.id === p.leaseId)
    const liveBundle = liveLease ? related(liveLease) : { agency: (state.agency && state.agency[0]) || {}, tenant: {}, owner: {}, property: {}, lease: {} }
    const snap = p.snapshot || {}

    // Une réimpression ne doit pas compléter la pièce avec les coordonnées
    // d’un successeur ou une identité renseignée après l’émission.
    const agency = snap.agency || liveBundle.agency
    const lease = snap.lease || liveBundle.lease
    const property = snap.property || liveBundle.property
    const tenant = snap.tenant || (state.contacts||[]).find(c=>c.id===lease.tenantId) || {}
    const owner = snap.owner || (state.contacts||[]).find(c=>c.id===property.ownerId) || {}
    const amount = Number(p.amount || 0)
    const isFull = !p.rejectedAt && window.rentReceiptBalance(p, lease) === 0

    const model = isFull ? 'receipt' : 'partial'
    const doc = window.agencyDocument(model)
    const duplicate = confirmed?.id !== Number(id)
    const docTitle = p.rejectedAt ? 'Chèque rejeté · Archive' : p.correctedBalance ? 'Reçu rectifié après rejet' : doc.title + (duplicate ? ' · Duplicata' : '')
    const statusBadge = p.rejectedAt
      ? '<strong>REJETÉ LE ' + esc(fullDate(p.rejectedAt)) + ' · NE VAUT PAS QUITTANCE</strong>'
      : isFull
      ? '<span class="lp-paper-status full">PAYÉ INTÉGRALEMENT</span>'
      : '<span class="lp-paper-status partial">PAIEMENT PARTIEL — SOLDE DÛ</span>'

    const verifyCode = computeVerifyCode(p, lease.id || p.leaseId)
    const leaseRef = lease.id ? 'BAIL-' + String(lease.id).padStart(4, '0') : '—'
    const propAddress = [property.address, property.city].filter(Boolean).join(', ') || '—'
    const agencyContact = [agency.phone, agency.email].filter(Boolean).join(' · ')

    const paperHtml = `
      <article class="lp-paper lr-fmt-a5" style="border-color:${doc.color};overflow-wrap:anywhere" data-receipt-paper>
        <header class="lp-paper-head">
          <div class="lp-paper-agency">
            <h3>${esc(agency.name || 'LOGIS PRO AFRICA')}</h3>
            <p>
              ${agency.address ? esc(agency.address) + '<br>' : ''}
              ${agencyContact ? esc(agencyContact) : ''}
            </p>
            ${agency.license ? `<span class="lp-paper-lic">Agrément ${esc(agency.license)}</span>` : ''}
          </div>
          <div class="lp-paper-meta">
            <div class="lp-paper-num">N° ${esc(p.receipt)}</div>
            <div class="lp-paper-date">Émis le ${esc(fullDate(p.date))}</div>
            ${agency.license === 'DÉMO' ? '<div class="lp-paper-demo">Spécimen · Démonstration</div>' : ''}
          </div>
        </header>

        <div class="lp-paper-body">
          ${doc.header}
          <div class="lp-paper-title-row">
            <div>
              <h2 style="color:${doc.color}">${esc(docTitle)}</h2>
              <div class="lp-paper-period-sub">Loyer de <strong>${esc(monthName(p.month))}</strong></div>
            </div>
            ${statusBadge}
          </div>

          <div class="lp-paper-cards">
            <div class="lp-paper-card">
              <h4>Locataire</h4>
              <div class="lp-paper-kv">
                <div class="lp-paper-kv-row"><span>Nom complet</span><strong>${esc(tenant.name || '—')}</strong></div>
                <div class="lp-paper-kv-row"><span>Téléphone</span><strong>${esc(tenant.phone || '—')}</strong></div>
                <div class="lp-paper-kv-row"><span>Adresse</span><strong>${esc(tenant.address || '—')}</strong></div>
                <div class="lp-paper-kv-row"><span>Pièce ID</span><strong>${esc(window.identityReference(tenant) || '—')}</strong></div>
              </div>
            </div>

            <div class="lp-paper-card">
              <h4>Propriétaire (Bailleur)</h4>
              <div class="lp-paper-kv">
                <div class="lp-paper-kv-row"><span>Nom complet</span><strong>${esc(owner.name || '—')}</strong></div>
                <div class="lp-paper-kv-row"><span>Téléphone</span><strong>${esc(owner.phone || '—')}</strong></div>
              </div>
            </div>

            <div class="lp-paper-card wide">
              <h4>Bien loué & Bail</h4>
              <div class="lp-paper-kv">
                <div class="lp-paper-kv-row"><span>Désignation</span><strong>${esc(property.name || '—')}${property.type ? ' (' + esc(property.type) + ')' : ''}</strong></div>
                <div class="lp-paper-kv-row"><span>Adresse complète</span><strong>${esc(propAddress)}</strong></div>
                <div class="lp-paper-kv-row"><span>Bail n°</span><strong>${esc(leaseRef)}</strong></div>
              </div>
            </div>
          </div>

          <div class="lp-paper-amount">
            <div>
              <div class="lp-paper-amount-label">${p.rejectedAt ? 'Montant rejeté' : 'Montant reçu'}</div>
              <div class="lp-paper-amount-words">Arrêté à la somme de : ${esc(amountInWords(amount))}</div>
            </div>
            <div class="lp-paper-amount-num">${money(amount)}</div>
          </div>

          <table class="lp-paper-table" aria-label="Détail financier du règlement">
            <tbody>
              <tr><td>Période concernée</td><td>${esc(monthName(p.month))}</td></tr>
              <tr><td>Mode de règlement</td><td>${esc(p.method || '—')}</td></tr>
              <tr><td>Référence transaction</td><td>${esc(p.reference || '—')}</td></tr>
              ${p.rejectedAt ? '<tr><td colspan="2">Versement exclu des encaissements</td></tr>' : ''}
            </tbody>
          </table>

          <div class="lp-paper-legal"${isFull ? '' : ' style="display:block"'}>
            ${p.rejectedAt ? 'Ce chèque a été rejeté par la banque. Cette copie est conservée uniquement comme justificatif historique.' : isFull
              ? `Je soussigné(e), représentant l’agence <strong>${esc(agency.name || 'gestionnaire')}</strong>, certifie avoir reçu intégralement de <strong>${esc(tenant.name || 'le locataire')}</strong> la somme susmentionnée pour le règlement du loyer de <strong>${esc(monthName(p.month))}</strong> et lui en donne bonne et valable quittance, sous réserve de tous droits et actions.`
              : `Ce document atteste d’un versement partiel effectué par <strong>${esc(tenant.name || 'le locataire')}</strong> au titre du loyer de <strong>${esc(monthName(p.month))}</strong>. Ce reçu ne vaut pas quittance.`}
          </div>

          ${doc.footer}
          <footer class="lp-paper-foot">
            <div class="lp-paper-verify">
              ${doc.showQrCode ? `<div>
                <div style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.6px;color:#64748B;margin-bottom:3px">Code de vérification documentaire</div>
                <div class="lp-paper-code">${esc(verifyCode)}</div>${window.receiptQr?.(p)||''}
              </div>` : ''}
              <div>
                <span style="color:#64748B">Agent collecteur :</span>
                <strong style="color:#0F172A">${esc(p.agent || '—')}</strong>
              </div>
            </div>
            <div class="lp-paper-sig">
              <span>Signature & Cachet de l’agence</span>
              <small>${esc(agency.name || 'LOGIS PRO AFRICA')} · ${esc(fullDate(p.date))}</small>
            </div>
          </footer>
        </div>
      </article>`

    let currentFormat = 'a5'
    const box = modal(docTitle, `
      ${group?.length>1 ? `<label>Justificatifs du versement (${group.length})
        <select data-group-receipts>${group.map(row=>`<option value="${row.id}" ${row.id===p.id?'selected':''}>${esc(monthName(row.month))} · ${money(row.amount)} · ${esc(row.receipt)}</option>`).join('')}</select></label>
        <button type="button" class="btn" data-print-group>${icon('print', 16)} Imprimer les ${group.length} justificatifs</button>` : ''}
      <div class="lp-rcpt-bar">
        <span class="lp-rcpt-bar-label">Format d’impression</span>
        <div class="lp-tabs" role="tablist" aria-label="Format du reçu">
          <button type="button" class="lp-tab active" data-format="a5">A5 Officiel</button>
          <button type="button" class="lp-tab" data-format="a4">A4 Détaillé</button>
          <button type="button" class="lp-tab" data-format="thermal80">Ticket Thermique 80mm</button>
        </div>
      </div>
      <div class="lp-rcpt-stage">${paperHtml}</div>
      <div class="lr-actions">
        <button type="button" class="btn" data-close>Fermer</button>
        ${canDelete() ? `<button type="button" class="btn" data-custom>${icon('settings', 16)} Personnaliser le reçu</button>` : ''}
        <button type="button" class="btn primary" data-print>${icon('print')} Imprimer / PDF</button>
      </div>`, 820)

    const selectReceipt = box.querySelector('[data-group-receipts]')
    if (selectReceipt) selectReceipt.onchange = () => {
      const row = group.find(item => item.id === Number(selectReceipt.value))
      showReceipt(row.id, row, group)
    }
    const printGroup = box.querySelector('[data-print-group]')
    if (printGroup) printGroup.onclick = () => printBatchReceipts(group)
    const customBtn = box.querySelector('[data-custom]')
    if (customBtn) customBtn.onclick = () => typeof window.openDocumentCustomizerModal === 'function' && window.openDocumentCustomizerModal(model, () => showReceipt(p.id, confirmed, group))

    const paperEl = box.querySelector('[data-receipt-paper]')
    box.querySelectorAll('[data-format]').forEach(btn => {
      btn.onclick = () => {
        currentFormat = btn.dataset.format
        box.querySelectorAll('[data-format]').forEach(b => b.classList.toggle('active', b === btn))
        paperEl.classList.remove('lr-fmt-a5', 'lr-fmt-a4', 'lr-fmt-thermal80')
        paperEl.classList.add('lr-fmt-' + currentFormat)
      }
    })

    box.querySelector('[data-close]').onclick = closeModal
    box.querySelector('[data-print]').onclick = () => {
      const clone = paperEl.cloneNode(true)
      const prevTitle = document.title
      const pageStyle = document.createElement('style')
      pageStyle.id = 'lp-receipt-page-style'
      const pageCss = currentFormat === 'thermal80'
        ? '@page { size: 80mm auto; margin: 3mm; }'
        : currentFormat === 'a4'
          ? '@page { size: A4 portrait; margin: 12mm; }'
          : '@page { size: A5 portrait; margin: 7mm; }'
      pageStyle.textContent = pageCss
      document.head.appendChild(pageStyle)
      document.title = p.receipt || 'Quittance'
      document.body.append(clone)
      document.body.classList.add('lr-print')
      try {
        window.print()
      } finally {
        clone.remove()
        pageStyle.remove()
        document.body.classList.remove('lr-print')
        document.title = prevTitle
      }
    }
  }
})()
