/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Terminal Scanner Smartphone (Android/iOS),
   Extraction OCR Carte d'Identité (MRZ + IA Vision) & Configuration
   ========================================================================== */
;(() => {
  let scannerTab = 'capture' // 'capture' | 'history' | 'config'
  let cancelPairing = null
  function stopPolling() {
    cancelPairing?.()
    cancelPairing = null
  }
  window.addEventListener('pagehide',stopPolling)

  // Dans l’APK, la page embarquée s’ouvre sans dépendre de la connexion au serveur.
  window.scannerTerminalEntry = (nav=false) => {
    const native=window.Capacitor
    if(native?.getPlatform?.()!=='android'&&!native?.Plugins?.LogisScanner)return ''
    return `<button type="button" data-open-terminal class="${nav?'navItem':'btn'}" title="Scanner le QR du PC"
      style="width:100%;min-height:44px;white-space:normal" onclick="location.assign('/scanner.html')">
      ${icon('camera',18)}<span class="${nav?'nav-label':''}">Scanner le QR du PC</span></button>`
  }

  function discardSession(token) {
    if(token)api('scanner/sessions/'+encodeURIComponent(token),{method:'DELETE',keepalive:true}).catch(()=>{})
  }

  function renderQr(slot,text) {
    if(typeof text!=='string'||!text)throw Error('Le serveur n’a pas fourni de QR utilisable.')
    if(typeof qrcode!=='function')throw Error('Le composant QR est indisponible. Fermez la fenêtre, actualisez le logiciel puis recommencez.')
    const code=qrcode(0,'M')
    code.addData(text,'Byte')
    code.make()
    slot.innerHTML=code.createSvgTag({scalable:true})
    const svg=slot.querySelector('svg')
    svg.style.cssText='display:block;width:100%;height:auto;max-width:100%;background:#fff'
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
        ${imageDataUrl ? `<img src="${esc(imageDataUrl)}" alt="Scan" style="max-height:170px;width:100%;object-fit:contain;border-radius:10px;background:#0f172a;margin-bottom:6px">` : ''}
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
  window.openIdScannerModal = ({ onExtracted = null, onCancel = null, category = 'id_card', startMobile = false, title = 'Scanner & Extraire une pièce d’identité' } = {}) => {
    stopPolling()
    const identity = category === 'id_card'
    if (!allows('scanner') || !(canWrite('contacts') || (!identity && (canWrite('inspections') || canWrite('properties'))))) return toast('Scanner non autorisé pour ce compte.', 'error')
    let finished = false
    let ocrController
    const dialog = el('dialog')
    const cancel = () => {
      // A close event queued for the preceding form can arrive after showModal().
      if (dialog.open) {
        dialog.addEventListener('close', cancel, {once:true})
        return
      }
      stopPolling()
      ocrController?.abort()
      if (!finished && onCancel) onCancel()
      finished = true
    }
    dialog.addEventListener('close', cancel, {once:true})
    const active = slot => !finished && dialog.open && slot.isConnected
    let mode = startMobile ? 'mobile' : 'local' // 'local' | 'mobile' | 'mrz'
    let lastExtracted = null
    let lastImage = ''
    let lastBackImage = ''
    let compressionInfo = ''
    let pendingFaces = [null,null]
    let pendingLabel = ''
    let pendingArchive = !onExtracted
    let archived = false
    let selectedNetwork = ''


    function drawModal() {
      const box = modal(title, `
        <div class="stack" style="gap:14px">
          <div class="lp-tabs" style="flex-wrap:wrap;gap:6px">
            <button type="button" class="lp-tab ${mode === 'mobile' ? 'active' : ''}" data-m="mobile">${icon('phone', 15)} Smartphone Android / iOS</button>
            <button type="button" class="lp-tab ${mode === 'local' ? 'active' : ''}" data-m="local">${icon('camera', 15)} Caméra / Photo locale</button>
            <button type="button" class="lp-tab ${mode === 'mrz' ? 'active' : ''}" data-m="mrz" ${identity ? '' : 'hidden'}>${icon('file', 15)} Zone MRZ / Texte</button>
          </div>
          <div id="scanModalBody"></div>
          <div id="scanModalResult"></div>
          <div style="display:flex;justify-content:flex-end;flex-wrap:wrap;gap:10px">
            <button type="button" class="btn" id="scanCancelBtn">Fermer</button>
            ${lastExtracted && (identity || onExtracted && (lastImage || lastBackImage)) ? `<button type="button" class="btn primary" id="scanApplyBtn">${icon('check', 16)} ${!identity ? 'Joindre au dossier' : onExtracted ? 'Pré-remplir le formulaire' : 'Créer client (6 étapes)'}</button>` : ''}
          </div>
        </div>
      `, 660)

      box.querySelectorAll('[data-m]').forEach(b => {
        b.style.cssText='white-space:normal;min-width:0;max-width:100%;overflow-wrap:anywhere'
        b.onclick = () => { if(mode!==b.dataset.m)restart(b.dataset.m) }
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
          if (typeof onExtracted === 'function') onExtracted(fields, lastImage, lastBackImage, compressionInfo)
          else if (typeof openClientWizard === 'function') openClientWizard(fields)
        }
      }

      if (lastExtracted) {
        const result = box.querySelector('#scanModalResult')
        result.innerHTML = renderExtractedSummary(lastExtracted, lastImage)
        if (compressionInfo) result.innerHTML += `<p role="status" data-compression-result>${esc(compressionInfo)}</p>`
        if (lastBackImage) result.innerHTML += `<img alt="Verso" src="${esc(lastBackImage)}" style="width:100%;max-height:180px;object-fit:contain">`
        if (identity) result.innerHTML += `<fieldset class="scan-check"><legend>Vérifiez la pièce avant de continuer</legend>
          ${Object.entries(LogisScan.labels).map(([key,label])=>`<label>${label}<input data-verify="${key}" type="${key==='birthDate'?'date':'text'}" maxlength="120" value="${esc(lastExtracted.fields[key]||'')}"></label>`).join('')}</fieldset>`
        else if (!lastExtracted.warnings?.length) result.querySelector('.lp-sim-result small')?.remove()
        box.prepend(result)
        box.querySelector('[data-verify]')?.focus()

      }

      const bodySlot = box.querySelector('#scanModalBody')

      if (mode === 'mobile') {
        if(lastExtracted)showPairingMessage(bodySlot,lastImage||lastBackImage
          ?'Document reçu. Vérifiez le résultat avant de continuer.'
          :identity?'L’agence ne conserve pas les images. Vérifiez les champs avant de continuer.':
          'Aucune image conservée par l’agence. Aucune pièce à joindre. Vérifiez les réglages du scanner avec le responsable.')
        else pairMobile(bodySlot)
      } else if (mode === 'local') {
        if (archived) {
          bodySlot.innerHTML = '<p role="status">Scan enregistré dans l’historique.</p><button type="button" class="btn">Nouvelle capture</button>'
          bodySlot.querySelector('button').onclick=()=>restart('local')
          return
        }
        const both = category !== 'photo'
        const face = (id,label,index) => `<div class="stack" style="min-width:0;gap:6px">
          <label>${label}<input type="file" accept="image/*" id="${id}" ${both&&!index?'multiple':''}></label>
          <small style="overflow-wrap:anywhere" data-selected="${index}"></small>
          <button type="button" class="btn" data-clear-face="${index}" hidden>Retirer ${both?(index?'le verso':'le recto'):'la photo'}</button>
        </div>`
        bodySlot.innerHTML = `
          <div class="lp-card stack" style="gap:12px">
            <p>${both ? 'Ajoutez une face à la fois ou sélectionnez deux images dans Recto. Vérifiez leur ordre avant de continuer.' : 'Choisissez une image nette ou prenez une photo.'}</p>
            <div class="scan-check">
              ${face('localScanFront',both?'Recto':'Image',0)}
              ${both ? face('localScanBack',identity?'Verso · zone MRZ':'Verso',1) : ''}
            </div>
            ${both?'<button type="button" class="btn" id="localSwapFaces" hidden>Inverser les faces</button>':''}
            <label>Libellé (facultatif)<input id="localScanLabel" maxlength="200" value="${esc(pendingLabel)}"></label>
            <label><input type="checkbox" style="width:auto" id="scanArchive" ${pendingArchive?'checked':''}> Ajouter à l’historique de l’agence</label>
            <button type="button" class="btn primary" id="runLocalScanBtn">${identity?'Lire la pièce':both?'Préparer le document':'Préparer la photo'}</button>
            <small role="status" id="scanProgress"></small>
          </div>`
        const progress = text => { bodySlot.querySelector('#scanProgress').textContent = text }
        const swap = bodySlot.querySelector('#localSwapFaces')
        function showFaces(changed=false){
          for(const node of bodySlot.querySelectorAll('[data-selected]')){
            const index=Number(node.dataset.selected)
            node.textContent=pendingFaces[index]?.name||''
            bodySlot.querySelector('[data-clear-face="'+index+'"]').hidden=!pendingFaces[index]
          }
          if(swap)swap.hidden=!pendingFaces.every(Boolean)
          if(changed){
            // Un nouveau cliché ne doit jamais être associé à l’ancienne extraction.
            box.querySelector('#scanModalResult')?.replaceChildren()
            applyBtn?.remove()
            lastExtracted=null
            lastImage=lastBackImage=compressionInfo=''
            progress('Sélection modifiée. Relancez la préparation avant de valider.')
          }
        }
        for(const [index,input] of [...bodySlot.querySelectorAll('input[type=file]')].entries()){
          input.onchange=()=>{
            const files=Array.from(input.files)
            input.value=''
            if(!files.length)return
            if(files.length>(both&&!index?2:1))return progress('Trop d’images. Sélection précédente conservée.')
            if(files.length===2)pendingFaces=files
            else pendingFaces[index]=files[0]
            showFaces(true)
          }
          bodySlot.querySelector('[data-clear-face="'+index+'"]').onclick=()=>{
            pendingFaces[index]=null
            showFaces(true)
          }
        }
        if(swap)swap.onclick=()=>{pendingFaces.reverse();showFaces(true)}
        showFaces()
        bodySlot.querySelector('#runLocalScanBtn').onclick = async () => {
          const [front,back] = pendingFaces
          const files = [front,back].filter(Boolean)
          if (!files.length) return toast('Choisissez au moins une image.', 'error')
          if (files.some(file=>file.size>20*1024*1024)) return toast('Limite de 20 Mo par image.', 'error')
          const archive = pendingArchive = bodySlot.querySelector('#scanArchive').checked
          const label = pendingLabel = bodySlot.querySelector('#localScanLabel').value.trim()
          const controls = [...bodySlot.querySelectorAll('input,button')]
          if(applyBtn)controls.push(applyBtn)
          controls.forEach(control=>control.disabled=true)
          try {
            const config = navigator.onLine ? await api('scanner/config').catch(err=>{ if(err.network)return {enabled:true}; throw err }) : {enabled:true}
            if (!config.enabled) throw Error('Module scanner désactivé pour cette agence.')
            if (files.some(file=>!/^image\/(png|jpe?g|webp|heic|heif)$/i.test(file.type))) throw Error('Choisissez une image JPEG, PNG ou WebP.')
            if(!active(bodySlot))return
            ocrController=new AbortController()
            const pages = identity ? await LogisScan.recognize(files,progress,ocrController.signal) : []
            if(!active(bodySlot))return
            const extracted = identity ? LogisScan.extract(pages) : {fields:{},source:'Capture'}
            progress('Préparation de la copie locale…')
            const maxBytes = Math.min(365*1024, (config.maxPhotoKb || 1500)*1024-32)
            const prepare = file => LogisCompression.compress(file,{category,maxBytes})
            const recto = front ? await prepare(front) : null
            const verso = back ? await prepare(back) : null
            const imageDataUrl = recto?.dataUrl || ''
            const backImageDataUrl = verso?.dataUrl || ''
            if (!active(bodySlot)) return
            if (archive) {
              try {
                await api('scanner/extract',{method:'POST',headers:{'Content-Type':'application/json'},
                  body:JSON.stringify({category,label,imageDataUrl,backImageDataUrl,pages})})
                if(!active(bodySlot))return
                archived=true
                pendingFaces=[null,null]
                toast('Scan ajouté à l’historique.')
              } catch (err) {
                if (!err.network) throw err
                extracted.warnings = [...(extracted.warnings||[]),'Hors connexion. Ce scan ne figure pas dans l’historique.']
              }
            }
            if (!active(bodySlot)) return
            lastExtracted = extracted
            compressionInfo = LogisCompression.summary(...[recto,verso].filter(Boolean))
            lastImage = imageDataUrl
            lastBackImage = backImageDataUrl
            drawModal()
          } catch(err) {
            if(active(bodySlot)){
              progress(err.message)
              toast(err.message,'error')
            }
          } finally { controls.forEach(control=>control.disabled=false) }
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

    function restart(nextMode='mobile'){
      ocrController?.abort()
      stopPolling()
      lastExtracted=null
      lastImage=lastBackImage=compressionInfo=''
      pendingFaces=[null,null]
      pendingLabel=''
      pendingArchive=!onExtracted
      archived=false
      mode=nextMode
      drawModal()
    }

    function showPairingMessage(slot,message){
      slot.innerHTML=`<div class="lp-card stack" style="padding:14px;gap:10px">
        <span id="pairPollState" role="status">${esc(message)}</span>
        <button id="pairRenewBtn" type="button" class="btn">Nouveau QR</button></div>`
      slot.querySelector('#pairRenewBtn').onclick=()=>restart()
    }

    async function pairMobile(slot){
      slot.innerHTML='<div class="lp-card" role="status">Préparation du QR sécurisé…</div>'
      let session,interval,cancelled=false
      const cancel=()=>{
        if(cancelled)return
        cancelled=true
        clearInterval(interval)
        discardSession(session?.token)
      }
      cancelPairing=cancel
      const current=()=>!cancelled&&active(slot)&&mode==='mobile'
      const fail=message=>{
        if(!current())return
        cancel()
        showPairingMessage(slot,message)
      }
      try{
        session=await api('scanner/sessions',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({category,target:onExtracted?'wizard':'center'}),
          signal:window.AbortSignal?.timeout?.(20000)
        })
        // La réponse peut arriver après fermeture ou changement d’onglet.
        if(!current()){discardSession(session?.token);return}
        const expiry=new Date(session.expiresAt).getTime()
        if(!session.token||!Number.isFinite(expiry))throw Error('Session invalide. Demandez un nouveau QR.')
        const networks=Array.isArray(session.localNetworks)?session.localNetworks.filter(n=>n?.qrText):[]
        const selected=networks.find(n=>selectedNetwork&&n.label===selectedNetwork)||networks.find(n=>n.qrText===session.qrText)||networks[0]
        const instructions=session.localNetwork?
          'Sur Android, connectez le Wi-Fi au réseau privé de ce PC. Dans l’APK LOGIS, touchez « Scanner le QR du PC ». Aucun compte à ouvrir sur le téléphone.':
          'Sur le téléphone, ouvrez l’appareil photo et suivez le lien du QR. Gardez les deux appareils connectés à Internet.'
        slot.innerHTML=`<section class="lp-card" style="display:grid;grid-template-columns:minmax(0,1fr);gap:10px;padding:14px;text-align:center">
          <h3 style="margin:0">${session.localNetwork?'Ce poste · Android en réseau local':'Espace partagé · Scanner web'}</h3>
          <p style="margin:0">${instructions}</p>
          ${networks.length>1?`<label>Réseau du PC<select id="pairNetworks" style="max-width:100%;width:100%;min-width:0">
            ${networks.map((n,i)=>`<option value="${i}" ${n===selected?'selected':''}>${esc(n.label||'Réseau '+(i+1))}</option>`).join('')}
          </select></label>`:selected?.label?`<small style="overflow-wrap:anywhere">Réseau du PC · ${esc(selected.label)}</small>`:''}
          <div id="pairQr" role="img" aria-label="QR temporaire de connexion au scanner" style="width:100%;max-width:288px;justify-self:center;background:white"></div>
          <strong role="status" id="pairPollState">En attente du téléphone…</strong>
          <small>Expiration dans <b id="pairCountdown" role="timer"></b> · Réservez ce QR à votre téléphone.</small>
          <button class="btn" id="pairRenewBtn" type="button" style="justify-self:center">Nouveau QR</button>
          <details style="text-align:left;overflow-wrap:anywhere"><summary>Le téléphone ne se connecte pas ?</summary>
            <p>${session.localNetwork?
              'Vérifiez que le PC et le téléphone utilisent le même sous-réseau privé, sans isolation des appareils. Le PC peut être relié par câble. Sélectionnez le réseau de l’agence si plusieurs sont proposés. Vérifiez les horloges et le pare-feu privé avec votre responsable. Si le QR affiche du texte, ouvrez l’APK Android.':
              'Utilisez le navigateur du téléphone et vérifiez l’accès au service en ligne. Pour travailler sans Internet, utilisez le lanceur Windows avec Ce poste et l’APK Android.'}</p>
            <p>Gardez cette fenêtre ouverte. Vérifiez le nom de l’agence avant l’envoi. Un nouveau QR annule le précédent.</p>
          </details>
        </section>`
        const qr=slot.querySelector('#pairQr')
        renderQr(qr,selected?.qrText||session.qrText)
        qr.scrollIntoView({block:'nearest'})
        const select=slot.querySelector('#pairNetworks')
        if(select)select.onchange=()=>{
          try{
            const network=networks[Number(select.value)]
            renderQr(qr,network.qrText)
            selectedNetwork=network.label||''
          }
          catch{fail('Ce réseau ne fournit pas de QR utilisable.')}
        }
        slot.querySelector('#pairRenewBtn').onclick=()=>restart()
        const timer=slot.querySelector('#pairCountdown')
        const status=slot.querySelector('#pairPollState')
        let busy=false,nextCheck=0
        const tick=async()=>{
          if(!current()){cancel();return}
          const left=Math.ceil((expiry-Date.now())/1000)
          if(left<=0){fail('Ce QR a expiré. Générez-en un nouveau pour continuer.');return}
          timer.textContent=Math.floor(left/60)+' min '+String(left%60).padStart(2,'0')+' s'
          if(busy||Date.now()<nextCheck)return
          busy=true
          nextCheck=Date.now()+1500
          try{
            const response=await api('scanner/sessions/'+encodeURIComponent(session.token),{
              cache:'no-store',signal:window.AbortSignal?.timeout?.(12000)
            })
            if(!current())return
            if(response.status==='received'&&response.result){
              clearInterval(interval)
              cancelPairing=null
              if(session.localNetwork)discardSession(session.token)
              lastBackImage=response.result.backImageDataUrl||''
              lastImage=response.result.imageDataUrl||''
              lastExtracted=response.result.extracted||{fields:{},source:'mobile',confidence:0,warnings:[]}
              toast(lastImage||lastBackImage?'Document reçu depuis votre téléphone.':'Scan reçu sans image conservée.')
              drawModal()
            }else if(['expired','cancelled'].includes(response.status))fail('QR expiré ou annulé.')
            else if(response.status==='processing'||response.paired){
              qr.replaceChildren()
              qr.hidden=true
              if(select)select.disabled=true
              status.textContent=response.status==='processing'?'Document transféré. Lecture en cours…':'Téléphone connecté. Photographiez la pièce puis envoyez-la.'
            }else status.textContent='En attente du téléphone…'
          }catch(err){
            if(!current())return
            if(err.network||err.status>=500)status.textContent='Connexion interrompue. Nouvelle tentative automatique…'
            else fail(err.status===404||err.status===410?'QR expiré ou annulé.':err.message)
          }finally{busy=false}
        }
        interval=setInterval(tick,500)
        tick()
      }catch(err){
        const hint=err.status===403?' Vérifiez les droits du compte et les deux options du terminal dans Configuration Scanner & OCR.':
          err.status===409?' Branchez le PC au réseau privé de l’agence en Wi-Fi ou par câble, puis cliquez sur Nouveau QR.':
          err.network?' Vérifiez que le lanceur Windows reste ouvert. Sur le site, vérifiez Internet.':''
        fail((err.message||'Impossible de générer le QR. Vérifiez la connexion et réessayez.')+hint)
      }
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
      <div id="scannerArchive"></div>
      <div id="scannerCenterSlot"><div class="lp-card"><small>Chargement…</small></div></div>
    `
    if(scannerTab!=='config')LogisCompression.mountArchive(el('scannerArchive'))
    const slot = el('scannerCenterSlot')
    let cfg = null
    try { cfg = await api('scanner/config') } catch (err) {
      slot.innerHTML = `<div class="lp-card stack" style="color:var(--logis-danger)"><span>${esc(err.message)}</span><div><button type="button" class="btn" onclick="renderScannerCenter()">Réessayer</button></div></div>`
      return
    }

    if (scannerTab === 'capture') {
      const reason=!cfg.enabled?'Module Scanner & OCR désactivé.':
        !cfg.allowMobileTerminal?'Terminal Smartphone désactivé.':
        !canWrite('contacts')?'Votre profil ne permet pas la saisie des pièces clients.':''
      slot.innerHTML = `
        <section class="lp-card stack" style="margin-bottom:16px;gap:10px;overflow-wrap:anywhere" data-qr-start>
          <h3>Scanner une pièce d’identité avec le téléphone</h3>
          ${reason?`<p role="status">${reason} Demandez au responsable de vérifier la configuration du scanner et vos droits.</p>`:
          `<p>Affichez le QR sur cet ordinateur pour ouvrir un dossier de capture temporaire. Pour un client existant, lancez le scan depuis sa fiche.</p>
          <button type="button" class="btn primary" style="white-space:normal;height:auto;min-height:46px" id="showTerminalQr" onclick="openIdScannerModal({category:'id_card',startMobile:true,title:'Scanner CNI / Passeport'})">${icon('phone',18)} Afficher le QR du PC</button>`}
        </section>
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
            <button type="button" class="btn" onclick="openIdScannerModal({ category: 'photo', startMobile:true, title: 'Capturer une photo depuis smartphone' })">${icon('phone', 16)} Connecter le smartphone</button>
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
