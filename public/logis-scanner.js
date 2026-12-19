/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Terminal Scanner Smartphone (Android/iOS),
   Extraction OCR Carte d'Identité (MRZ + IA Vision) & Configuration
   ========================================================================== */
;(() => {
  let scannerTab = 'capture' // 'capture' | 'history' | 'config'
  let pollTimer = null

  function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null }
  }

  function compressPhoto80(file, maxDim = 1280) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(Error('Impossible de lire le fichier image.'))
      reader.onload = () => {
        const img = new Image()
        img.onerror = () => reject(Error('Image invalide.'))
        img.onload = () => {
          const originalBytes = file.size || Math.round((reader.result.length * 3) / 4)
          const targetBytes = Math.max(24 * 1024, Math.round(originalBytes * 0.20)) // Compression ~80 %
          const dims = [maxDim, 1024, 820, 640]
          const qualities = [0.58, 0.46, 0.36, 0.28]
          let best = ''
          for (const d of dims) {
            const scale = Math.min(1, d / Math.max(img.naturalWidth, img.naturalHeight))
            const c = document.createElement('canvas')
            c.width = Math.max(1, Math.round(img.naturalWidth * scale))
            c.height = Math.max(1, Math.round(img.naturalHeight * scale))
            const ctx = c.getContext('2d')
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(0, 0, c.width, c.height)
            ctx.drawImage(img, 0, 0, c.width, c.height)
            for (const q of qualities) {
              const out = c.toDataURL('image/jpeg', q)
              best = out
              const outBytes = Math.round((out.length * 3) / 4)
              if (outBytes <= targetBytes && outBytes <= 280 * 1024) {
                const savedPercent = Math.max(0, Math.min(99, Math.round((1 - outBytes / Math.max(1, originalBytes)) * 100)))
                return resolve({
                  dataUrl: out,
                  originalKb: Math.max(1, Math.round(originalBytes / 1024)),
                  compressedKb: Math.max(1, Math.round(outBytes / 1024)),
                  savedPercent
                })
              }
            }
          }
          const finalBytes = Math.round((best.length * 3) / 4)
          resolve({
            dataUrl: best,
            originalKb: Math.max(1, Math.round(originalBytes / 1024)),
            compressedKb: Math.max(1, Math.round(finalBytes / 1024)),
            savedPercent: Math.max(0, Math.min(99, Math.round((1 - finalBytes / Math.max(1, originalBytes)) * 100)))
          })
        }
        img.src = reader.result
      }
      reader.readAsDataURL(file)
    })
  }
  window.compressPhoto80 = compressPhoto80

  async function compressImageFile(file) {
    const res = await compressPhoto80(file)
    return res.dataUrl
  }

  function renderExtractedSummary(extracted, imageDataUrl) {
    const f = extracted?.fields || {}
    const labels = {
      birthPlace:'Lieu de naissance', idType: 'Type de pièce', idNumber: 'N° de pièce', civilite: 'Civilité',
      lastName: 'Nom', firstName: 'Prénom(s)', birthDate: 'Date de naissance',
      expiryDate: 'Expiration', nationality: 'Nationalité', profession: 'Profession',
      address: 'Adresse', phone: 'Téléphone', email: 'E-mail'
    }
    const rows = Object.entries(labels)
      .filter(([k]) => f[k])
      .map(([k, lbl]) => `<div class="lp-sim-row"><span>${lbl}</span><strong>${esc(f[k])}</strong></div>`)
      .join('')
    const warns = (extracted?.warnings || []).map(w => `<small style="color:var(--logis-warning)">${esc(w)}</small>`).join('')
    return `
      <div class="lp-sim-result" style="margin-top:8px">
        ${imageDataUrl ? `<img src="${imageDataUrl}" alt="Scan" style="max-height:170px;width:100%;object-fit:contain;border-radius:10px;background:#0f172a;margin-bottom:6px">` : ''}
        <div class="lp-sim-row">
          <span>Moteur d’extraction</span>
          <span class="lp-pill ok">${esc(extracted?.source || 'local')}${extracted?.confidence ? ` · ${Math.round(extracted.confidence * 100)}%` : ''}</span>
        </div>
        ${rows || '<small>Aucun champ structuré détecté automatiquement.</small>'}
        ${warns}
      </div>
    `
  }

  // =========================================================================
  // 1. MODAL UNIVERSELLE DE SCAN (Smartphone Android/iOS, Caméra, MRZ/OCR)
  // =========================================================================
  window.openIdScannerModal = ({ onExtracted = null, onCancel = null, category = 'id_card', title = 'Scanner & Extraire une pièce d’identité' } = {}) => {
    stopPolling()
    const identity = category === 'id_card'
    if (!allows('scanner') || !(canWrite('contacts') || (!identity && (canWrite('inspections') || canWrite('properties'))))) return toast('Scanner non autorisé pour ce compte.', 'error')
    let finished = false
    const dialog = el('dialog')
    const cancel = () => {
      // A close event queued for the preceding form can arrive after showModal().
      if (dialog.open) {
        dialog.addEventListener('close', cancel, {once:true})
        return
      }
      stopPolling()
      if (!finished && onCancel) onCancel()
      finished = true
    }
    dialog.addEventListener('close', cancel, {once:true})
    const active = slot => !finished && dialog.open && slot.isConnected
    let mode = 'local' // 'local' | 'mobile' | 'mrz'
    let activeSession = null
    let lastExtracted = null
    let lastImage = ''
    let lastBackImage = ''


    function drawModal() {
      const box = modal(title, `
        <div class="stack" style="gap:14px">
          <div class="lp-tabs">
            <button type="button" class="lp-tab ${mode === 'mobile' ? 'active' : ''}" data-m="mobile">${icon('phone', 15)} Smartphone Android / iOS</button>
            <button type="button" class="lp-tab ${mode === 'local' ? 'active' : ''}" data-m="local">${icon('camera', 15)} Caméra / Photo locale</button>
            <button type="button" class="lp-tab ${mode === 'mrz' ? 'active' : ''}" data-m="mrz" ${identity ? '' : 'hidden'}>${icon('file', 15)} Zone MRZ / Texte</button>
          </div>
          <div id="scanModalBody"></div>
          <div id="scanModalResult"></div>
          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button type="button" class="btn" id="scanCancelBtn">Fermer</button>
            ${lastExtracted && (identity || onExtracted) ? `<button type="button" class="btn primary" id="scanApplyBtn">${icon('check', 16)} ${!identity ? 'Joindre au dossier' : onExtracted ? 'Pré-remplir le formulaire' : 'Créer client (6 étapes)'}</button>` : ''}
          </div>
        </div>
      `, 660)

      box.querySelectorAll('[data-m]').forEach(b => {
        b.onclick = () => { stopPolling(); activeSession = null; mode = b.dataset.m; drawModal() }
      })
      box.querySelector('#scanCancelBtn').onclick = () => { stopPolling(); closeModal() }
      const applyBtn = box.querySelector('#scanApplyBtn')
      if (applyBtn) {
        applyBtn.onclick = () => {
          stopPolling()
          finished = true
          dialog.removeEventListener('close', cancel)
          const fields = {
            ...(lastExtracted?.fields || {}),
            ...(lastImage ? { idFrontImage: lastImage } : {}),
            ...(lastBackImage ? { idBackImage: lastBackImage } : {})
          }
          for (const input of box.querySelectorAll('[data-verify]')) {
            if (!input.reportValidity()) { finished = false; dialog.addEventListener('close',cancel,{once:true}); return }
            const key = input.dataset.verify
            if (input.value.trim()) fields[key] = input.value.trim()
            else delete fields[key]
          }
          closeModal()
          if (typeof onExtracted === 'function') onExtracted(fields, lastImage, lastBackImage)
          else if (typeof openClientWizard === 'function') openClientWizard(fields)
        }
      }

      if (lastExtracted) {
        const result = box.querySelector('#scanModalResult')
        result.innerHTML = renderExtractedSummary(lastExtracted, lastImage)
        if (lastBackImage) result.innerHTML += `<img alt="Verso" src="${esc(lastBackImage)}" style="width:100%;max-height:180px;object-fit:contain">`
        if (identity) result.innerHTML += `<fieldset class="scan-check"><legend>Vérifiez la pièce avant de continuer</legend>
          ${Object.entries(LogisScan.labels).map(([key,label])=>`<label>${label}<input data-verify="${key}" type="${key==='birthDate'?'date':'text'}" maxlength="120" value="${esc(lastExtracted.fields[key]||'')}"></label>`).join('')}</fieldset>`
        else if (!lastExtracted.warnings?.length) result.querySelector('.lp-sim-result small')?.remove()
        box.prepend(result)
        box.querySelector('[data-verify]')?.focus()

      }

      const bodySlot = box.querySelector('#scanModalBody')

      if (mode === 'mobile') {
        if (!activeSession) {
          bodySlot.innerHTML = `<div class="lp-card" style="text-align:center;padding:24px"><small>Génération de la session d’appairage smartphone…</small></div>`
          api('scanner/sessions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ category, target: onExtracted ? 'wizard' : 'center' })
          }).then(sess => {
            if (!active(bodySlot)) return
            activeSession = sess
            drawModal()
            startPolling(sess.token)
          }).catch(err => {
            bodySlot.innerHTML = `<div class="lp-card" style="color:var(--logis-danger)">${esc(err.message)}</div>`
          })
        } else {
          const origin = new URL(window.LOGIS_API_BASE || localStorage.getItem('logis_api_base') || location.origin).origin
          const fullUrl = origin + activeSession.urlPath
          bodySlot.innerHTML = `
            <div class="lp-card" style="display:grid;gap:12px">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
                <div>
                  <h3 style="margin:0">Terminal Smartphone prêt</h3>
                  <small>Ouvrez le lien ci-dessous sur votre Android ou iPhone, ou saisissez le code PIN sur <b>${esc(origin)}/scanner.html</b></small>
                </div>
                <span class="lp-pill ${lastExtracted ? 'ok' : 'open'}" id="pairPollState">${lastExtracted ? 'Scan reçu' : 'En attente du mobile…'}</span>
              </div>
              <div class="lp-grid-2" style="align-items:center">
                <div style="text-align:center;padding:16px;border-radius:14px;background:var(--logis-surface-alt);border:1px solid var(--logis-border)">
                  <small style="text-transform:uppercase;letter-spacing:1.2px">Code PIN d’appairage</small>
                  <div style="font-size:32px;font-weight:800;letter-spacing:6px;color:var(--logis-primary);margin:6px 0">${esc(activeSession.pin)}</div>
                  <small>Valide jusqu’à ${new Date(activeSession.expiresAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</small>
                </div>
                <div class="stack" style="gap:8px">
                  <label>Lien direct mobile Android / iOS
                    <input readonly value="${esc(fullUrl)}" onclick="this.select()">
                  </label>
                  <div style="display:flex;gap:8px;flex-wrap:wrap">
                    <button type="button" class="btn" id="copyMobileLinkBtn">${icon('copy', 15)} Copier le lien</button>
                    <a class="btn primary" href="${esc(fullUrl)}" target="_blank" rel="noopener">${icon('link', 15)} Ouvrir ici</a>
                  </div>
                </div>
              </div>
            </div>
          `
          bodySlot.querySelector('#copyMobileLinkBtn').onclick = async () => {
            try { await navigator.clipboard.writeText(fullUrl); toast('Lien mobile copié.') } catch { toast('Copiez le lien manuellement.') }
          }
        }
      } else if (mode === 'local') {
        const face = (id, label) => `<label>${label}<input type="file" accept="image/*" id="${id}"></label>`
        bodySlot.innerHTML = `
          <div class="lp-card stack" style="gap:12px">
            <p>${identity ? 'Cadrez la pièce à plat, sans reflet. La lecture se fait sur cet appareil. Ajoutez une ou deux faces.' : 'Choisissez une image nette ou prenez une photo.'}</p>
            <div class="scan-check">
              ${face('localScanFront', identity ? 'Recto' : 'Image')}
              ${identity ? face('localScanBack','Verso · zone MRZ') : ''}
            </div>
            <label>Libellé (facultatif)<input id="localScanLabel" maxlength="200"></label>
            <label><input type="checkbox" style="width:auto" id="scanArchive" ${onExtracted?'':'checked'}> Ajouter à l’historique de l’agence</label>
            <button type="button" class="btn primary" id="runLocalScanBtn">${identity?'Lire la pièce':'Préparer la photo'}</button>
            <small role="status" id="scanProgress"></small>
          </div>`
        bodySlot.querySelector('#runLocalScanBtn').onclick = async event => {
          const btn = event.currentTarget
          const front = bodySlot.querySelector('#localScanFront').files[0]
          const back = bodySlot.querySelector('#localScanBack')?.files[0]
          const files = [front,back].filter(Boolean)
          if (!files.length) return toast('Choisissez au moins une image.', 'error')
          if (files.some(file=>file.size>20*1024*1024)) return toast('Limite de 20 Mo par image.', 'error')
          const progress = text => { bodySlot.querySelector('#scanProgress').textContent = text }
          const archive = bodySlot.querySelector('#scanArchive').checked
          const label = bodySlot.querySelector('#localScanLabel').value.trim()
          btn.disabled = true
          try {
            if (navigator.onLine && !(await api('scanner/config').catch(err=>{ if(err.network)return {enabled:true}; throw err })).enabled) throw Error('Module scanner désactivé pour cette agence.')
            const pages = identity ? await LogisScan.recognize(files,progress) : []
            const extracted = identity ? LogisScan.extract(pages) : {fields:{},source:'Capture'}
            const imageDataUrl = front ? (await compressPhoto80(front,1600)).dataUrl : ''
            const backImageDataUrl = back ? (await compressPhoto80(back,1600)).dataUrl : ''
            if (!active(bodySlot)) return
            if (archive) {
              try {
                await api('scanner/extract',{method:'POST',headers:{'Content-Type':'application/json'},
                  body:JSON.stringify({category,label,imageDataUrl,backImageDataUrl,pages})})
                toast('Scan ajouté à l’historique.')
              } catch (err) {
                if (!err.network) throw err
                extracted.warnings = [...(extracted.warnings||[]),'Hors connexion. Ce scan ne figure pas dans l’historique.']
              }
            }
            if (!active(bodySlot)) return
            lastExtracted = extracted
            lastImage = imageDataUrl
            lastBackImage = backImageDataUrl
            drawModal()
          } catch(err) {
            progress(err.message)
            toast(err.message,'error')
          } finally { btn.disabled = false }
        }
      } else if (mode === 'mrz') {
        bodySlot.innerHTML = `
          <div class="lp-card stack" style="gap:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
              <small>Collez les lignes MRZ (dos CNI ivoirienne ONI / Passeport) ou un texte OCR brut (fonctionne 100 % hors-ligne).</small>
              <button type="button" class="btn" id="fillDemoMrzBtn" style="min-height:32px;padding:4px 10px;font-size:12px">Exemple CNI CIV</button>
            </div>
            <textarea id="mrzTextArea" rows="4" style="font-family:monospace;font-size:12.5px" placeholder="IDCIV001234567<9<<<<<<<<<<<<<<&#10;9005145M3105142CIV<<<<<<<<<<<8&#10;KOUASSI<<AYA<NADEGE<<<<<<<<<<<"></textarea>
            <button type="button" class="btn primary" id="runMrzBtn">${icon('spark', 16)} Extraire les informations client</button>
          </div>
        `
        bodySlot.querySelector('#fillDemoMrzBtn').onclick = () => {
          bodySlot.querySelector('#mrzTextArea').value =
            'IDCIVCI0048291<0<<<<<<<<<<<<<<\n9208153F3208151CIV<<<<<<<<<<<6\nKOUASSI<<AYA<NADEGE<<<<<<<<<<<'
        }
        bodySlot.querySelector('#runMrzBtn').onclick = async () => {
          const txt = bodySlot.querySelector('#mrzTextArea').value.trim()
          if (!txt) return toast('Saisissez ou collez une zone MRZ ou un texte.', 'error')
          try {
            lastImage = lastBackImage = ''
            lastExtracted = LogisScan.extract([{text:txt}])
            drawModal()
          } catch (err) { toast(err.message, 'error') }
        }
      }
    }

    function startPolling(token) {
      stopPolling()
      pollTimer = setInterval(async () => {
        if (!el('dialog')?.open) { stopPolling(); return }
        try {
          const s = await api('scanner/sessions/' + encodeURIComponent(token))
          if (token !== activeSession?.token || finished || !dialog.open) return
          if (s.status === 'received' && s.result) {
            stopPolling()
            lastBackImage = s.result.backImageDataUrl || ''
            lastImage = s.result.imageDataUrl || ''
            lastExtracted = s.result.extracted || { fields: {}, source: 'mobile', confidence: 0, warnings: [] }
            toast('Scan reçu depuis votre smartphone !')
            drawModal()
          }
        } catch (err) {
          if (err.network && activeSession?.token === token && Date.parse(activeSession.expiresAt)>Date.now()) return
          stopPolling()
          if (dialog.open && !finished) {
            const status = el('pairPollState')
            if (status) status.textContent = 'Session interrompue'
            toast(err.message, 'error')
          }
        }
      }, 1500)
    }

    drawModal()
  }

  // =========================================================================
  // 2. PAGE PRINCIPALE : TERMINAL SCANNER, HISTORIQUE & CONFIGURATION
  // =========================================================================
  window.renderScannerCenter = async () => {
    stopPolling()
    el('content').innerHTML = `
      <div class="lp-toolbar">
        <div class="lp-tabs">
          <button type="button" class="lp-tab ${scannerTab === 'capture' ? 'active' : ''}" onclick="setScannerTab('capture')">${icon('phone', 15)} Terminal & Numérisation</button>
          <button type="button" class="lp-tab ${scannerTab === 'history' ? 'active' : ''}" onclick="setScannerTab('history')">${icon('file', 15)} Scans & Pièces reçues</button>
          <button type="button" class="lp-tab ${scannerTab === 'config' ? 'active' : ''}" onclick="setScannerTab('config')">${icon('settings', 15)} Configuration Scanner & OCR</button>
        </div>
      </div>
      <div id="scannerCenterSlot"><div class="lp-card"><small>Chargement…</small></div></div>
    `
    const slot = el('scannerCenterSlot')
    let cfg = null
    try { cfg = await api('scanner/config') } catch (err) {
      slot.innerHTML = `<div class="lp-card stack" style="color:var(--logis-danger)"><span>${esc(err.message)}</span><div><button type="button" class="btn" onclick="renderScannerCenter()">Réessayer</button></div></div>`
      return
    }

    if (scannerTab === 'capture') {
      slot.innerHTML = `
        <div class="lp-kpis">
          <div class="lp-kpi accent"><span>Statut du module</span><strong>${cfg.enabled ? 'Actif' : 'Désactivé'}</strong><small>OCR local</small></div>
          <div class="lp-kpi"><span>Terminal Android / iOS</span><strong>${cfg.allowMobileTerminal ? 'Autorisé' : 'Bloqué'}</strong><small>Session valide ${cfg.sessionTtlMinutes} min</small></div>
          <div class="lp-kpi"><span>Moteur OCR</span><strong>Tesseract.js</strong><small>100 % open source · Sans clé API</small></div>
          <div class="lp-kpi"><span>Pré-remplissage client</span><strong>${cfg.autoPrefill ? 'Automatique' : 'Manuel'}</strong><small>Assistant 6 étapes</small></div>
        </div>

        <div class="lp-grid-3">
          <section class="lp-card stack">
            <h3>${icon('users', 18)} Scanner une CNI → Nouveau client</h3>
            <p style="font-size:13px;color:var(--logis-muted)">Utilisez votre smartphone Android/iOS ou votre caméra pour scanner une CNI ivoirienne / Passeport et pré-remplir l’assistant client en 6 étapes.</p>
            <button type="button" class="btn primary" onclick="openIdScannerModal({ category: 'id_card', title: 'Scanner CNI / Passeport' })">${icon('camera', 16)} Lancer le scan d’identité</button>
          </section>

          <section class="lp-card stack">
            <h3>${icon('building', 18)} Photo terrain / État des lieux</h3>
            <p style="font-size:13px;color:var(--logis-muted)">Transformez votre smartphone en terminal photo sans fil pour capturer les pièces, façades ou dégradations directement dans votre espace.</p>
            <button type="button" class="btn" onclick="openIdScannerModal({ category: 'photo', title: 'Capturer une photo depuis smartphone' })">${icon('phone', 16)} Connecter le smartphone</button>
          </section>

          <section class="lp-card stack">
            <h3>${icon('file', 18)} Document administratif</h3>
            <p style="font-size:13px;color:var(--logis-muted)">Numérisez contrats signés, justificatifs de domicile, factures de travaux ou reçus papier et archivez-les dans l’historique de l’agence.</p>
            <button type="button" class="btn" onclick="openIdScannerModal({ category: 'document', title: 'Numériser un document' })">${icon('file', 16)} Numériser un document</button>
          </section>
        </div>
      `
      return
    }

    if (scannerTab === 'history') {
      try {
        const { scans } = await api('scanner/scans')
        slot.innerHTML = `
          <section class="panel" style="padding:20px">
            <div class="lp-toolbar">
              <h2>Historique des pièces et documents scannés (${scans.length})</h2>
              <button type="button" class="btn primary" onclick="openIdScannerModal()">${icon('plus', 16)} Nouveau scan</button>
            </div>
            <div class="lp-table-wrap">
              <table class="lp-table">
                <thead><tr><th>Aperçu</th><th>Date & Auteur</th><th>Catégorie</th><th>Informations extraites</th><th>Actions</th></tr></thead>
                <tbody>
                  ${scans.map(s => {
                    const f = s.extracted || {}
                    const summary = [f.lastName, f.firstName, f.idType && f.idNumber ? `${f.idType} ${f.idNumber}` : ''].filter(Boolean).join(' · ')
                    return `<tr>
                      <td>${s.hasImages ? `<button class="btn" onclick="showScanImages(${s.id})">Voir</button>` : 'Texte'}</td>
                      <td><b>N° ${s.id} · ${esc(s.label || 'Scan')}</b><small>${fmtDate(s.createdAt.slice(0, 10))} · ${esc(s.actor || '—')}</small></td>
                      <td><span class="lp-pill info">${esc(s.category)}</span><small>${esc(s.source || 'local')}</small></td>
                      <td>${esc(summary || 'Aucune donnée identité')}</td>
                      <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap">
                          ${Object.keys(f).length && canWrite() ? `<button type="button" class="btn primary" style="min-height:32px;padding:4px 10px" onclick="prefillClientFromScan(${s.id})">Créer client</button>` : ''}
                          ${canDelete() ? `<button type="button" class="icon-btn" title="Supprimer" onclick="removeScanItem(${s.id})">${icon('trash', 16)}</button>` : ''}
                        </div>
                      </td>
                    </tr>`
                  }).join('') || '<tr><td colspan="5" style="text-align:center;padding:26px;color:var(--logis-muted)">Aucun document scanné pour le moment.</td></tr>'}
                </tbody>
              </table>
            </div>
          </section>
        `
        window._cachedScans = scans
      } catch (err) {
        slot.innerHTML = `<div class="lp-card stack" style="color:var(--logis-danger)"><span>${esc(err.message)}</span><div><button type="button" class="btn" onclick="renderScannerCenter()">Réessayer</button></div></div>`
      }
      return
    }

    // Onglet Configuration Scanner & OCR
    const canConfig = canDelete()
    slot.innerHTML = `
      <form id="scannerConfigForm" class="panel stack" style="padding:22px;max-width:760px">
        <div>
          <h2>Configuration du Terminal Scanner & OCR</h2>
          <small>Paramétrez l’appairage smartphone Android/iOS, le moteur d’extraction d’identité et la qualité des documents.</small>
        </div>

        <div class="lp-grid-2">
          <label style="display:flex;align-items:center;gap:10px;font-weight:600">
            <input type="checkbox" name="enabled" ${cfg.enabled ? 'checked' : ''} style="width:auto;margin:0"> Activer le module Scanner & OCR
          </label>
          <label style="display:flex;align-items:center;gap:10px;font-weight:600">
            <input type="checkbox" name="allowMobileTerminal" ${cfg.allowMobileTerminal ? 'checked' : ''} style="width:auto;margin:0"> Autoriser le terminal Smartphone (Android/iOS)
          </label>
          <label style="display:flex;align-items:center;gap:10px;font-weight:600">
            <input type="checkbox" name="autoPrefill" ${cfg.autoPrefill ? 'checked' : ''} style="width:auto;margin:0"> Pré-remplir automatiquement le dossier client
          </label>
          <label style="display:flex;align-items:center;gap:10px;font-weight:600">
            <input type="checkbox" name="keepOriginalImage" ${cfg.keepOriginalImage ? 'checked' : ''} style="width:auto;margin:0"> Conserver l’image scannée dans l’historique
          </label>
        </div>

        <p>La reconnaissance utilise Tesseract et la zone MRZ sur l’appareil. Aucune clé ni service d’analyse externe ne sont nécessaires.</p>
        <div class="lp-grid-3">
          <label>Taille max photo (Ko)
            <input type="number" name="maxPhotoKb" min="256" max="4096" step="1" value="${cfg.maxPhotoKb}">
          </label>
          <label>Qualité JPEG (0.50 – 0.95)
            <input type="number" name="defaultDocumentQuality" min="0.5" max="0.95" step="0.05" value="${cfg.defaultDocumentQuality}">
          </label>
          <label>Validité session mobile (min)
            <input type="number" name="sessionTtlMinutes" min="3" max="60" value="${cfg.sessionTtlMinutes}">
          </label>
        </div>

        ${canConfig ? `
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button type="submit" class="btn primary">Enregistrer la configuration</button>
            ${cfg.hasCustomApiKey ? '<button type="button" class="btn" id="clearApiKeyBtn">Effacer la clé personnalisée</button>' : ''}
          </div>
        ` : '<small>Seuls les responsables ou le Super Admin peuvent modifier cette configuration.</small>'}
      </form>
    `

    const form = el('scannerConfigForm')
    if (!canConfig) {
      form.querySelectorAll('input,select').forEach(x => x.disabled = true)
      return
    }
    const clearBtn = el('clearApiKeyBtn')
    if (clearBtn) {
      clearBtn.onclick = async () => {
        try {
          await api('scanner/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ customApiKey: '__CLEAR__' }) })
          toast('Clé API personnalisée effacée.')
          renderScannerCenter()
        } catch (err) { toast(err.message, 'error') }
      }
    }
    form.onsubmit = async e => {
      e.preventDefault()
      const fd = new FormData(form)
      const payload = {
        enabled: form.elements.enabled.checked,
        allowMobileTerminal: form.elements.allowMobileTerminal.checked,
        autoPrefill: form.elements.autoPrefill.checked,
        keepOriginalImage: form.elements.keepOriginalImage.checked,
        ocrMode: 'local',
        maxPhotoKb: Number(fd.get('maxPhotoKb')),
        defaultDocumentQuality: Number(fd.get('defaultDocumentQuality')),
        sessionTtlMinutes: Number(fd.get('sessionTtlMinutes'))
      }
      try {
        await api('scanner/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        toast('Configuration du scanner enregistrée.')
        renderScannerCenter()
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.setScannerTab = t => { scannerTab = t; renderScannerCenter() }

  window.showScanImages = async id => {
    try {
      const data = await api('scanner/scans/'+id)
      modal('Document numérisé', [data.image,data.backImage].map((src,i)=>src?`<img src="${esc(src)}" alt="${i?'Verso':'Recto'}" style="width:100%">`:'').join(''),850)
    } catch(err) { toast(err.message,'error') }
  }
  window.prefillClientFromScan = async id => {
    const scan = (window._cachedScans || []).find(s => s.id === id)
    if (!scan) return
    try {
      const images = scan.hasImages ? await api('scanner/scans/'+id) : {}
      openClientWizard({...scan.extracted,idFrontImage:images.image||'',idBackImage:images.backImage||''})
    } catch(err) { toast(err.message,'error') }
  }

  window.removeScanItem = async id => {
    if (!confirm('Supprimer ce document scanné ?')) return
    try {
      await api('scanner/scans/' + id, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      toast('Scan supprimé.')
      renderScannerCenter()
    } catch (err) { toast(err.message, 'error') }
  }
})()
