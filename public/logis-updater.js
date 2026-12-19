/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Centre de Mises à Jour & Notifications Clients
   Connecté directement aux GitHub Releases (Windows EXE/Setup, Android APK, PWA)
   ========================================================================== */
;(() => {
  let latestUpdateInfo = null
  let updateCheckTimer = null
  let checkingUpdates = null
  let lastAttempt = -Infinity
  let lastUser = null
  let onlineRetry = false
  const activeInterval = 150000
  const activeNative = () => !ios() && (android() || desktop())

  const android = () => window.Capacitor?.Plugins?.LogisUpdate

  const ios = () => window.Capacitor?.getPlatform?.() === 'ios'
  async function checkAppStore() {
    const bundle = 'com.logisproafrica.app'
    const country = new Intl.Locale(navigator.language).region || 'CI'
    const response = await window.Capacitor.Plugins.CapacitorHttp.get({
      url: 'https://itunes.apple.com/lookup',
      params: { bundleId: bundle, country },
      connectTimeout: 8000, readTimeout: 8000, responseType: 'json'
    })
    const app = response.data?.results?.find(row => row.bundleId === bundle)
    const currentVersion = window.LOGIS_MOBILE_VERSION
    if (response.status !== 200 || !currentVersion || !/^\d+(\.\d+){1,2}$/.test(app?.version) || !Number.isSafeInteger(app.trackId))
      throw Error('Version App Store indisponible dans cette région. Pour les versions de test, consultez TestFlight.')
    return {
      currentVersion, latestVersion: app.version, checkedAt: new Date().toISOString(),
      updateAvailable: app.version.localeCompare(currentVersion, 'en', { numeric: true }) > 0,
      appStoreId: app.trackId, releaseNotes: app.releaseNotes
    }
  }

  async function checkVersion() {
    if (ios()) return checkAppStore()
    const info = await api('updates/check' + (android() ? '?os=Android' : desktop() ? '?os=Windows' : ''),
      {cache:'no-store',signal:window.AbortSignal?.timeout?.(30000)})
    if (!info.ok) throw Error(info.error || 'Service indisponible')
    if (android()) {
      const installed = await android().version()
      info.currentVersion = installed.version
      info.playStore = installed.playStore
      info.updateAvailable = Boolean(info.assets?.androidApk && /^\d+\.\d+\.\d+$/.test(info.latestVersion)
        && info.latestVersion.localeCompare(info.currentVersion, 'en', { numeric: true }) > 0)
    }
    return info
  }

  const desktop = () => location.hostname === '127.0.0.1' && /Windows/i.test(navigator.userAgent)

  function showUpdateBanner(info, cfg = {}) {
    const previous = el('updateBanner')
    if(previous?.querySelector('[aria-busy="true"]'))return
    previous?.remove()
    if (!info?.updateAvailable || !sessionUser) return
    const apk = info.assets?.androidApk
    const windows = info.assets?.windowsSetup
    const verified = asset => /^[0-9a-f]{64}$/i.test(asset?.sha256)
    let action
    if (info.refresh) {
      action = () => location.reload()
    } else if (ios() && Number.isSafeInteger(info.appStoreId)) {
      action = 'https://apps.apple.com/app/id' + info.appStoreId
    } else if (android() && (info.playStore || (verified(apk) && apk.name === 'logis-pro-africa-release.apk'))) {
      action = () => android().install(info.playStore ? {} : { version: info.latestVersion, sha256: apk.sha256 })
    } else if (desktop() && verified(windows)) {
      action = cfg.desktopInstall && isAdmin()
        ? () => api('updates/install', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ version: info.latestVersion }) })
        : '/api/downloads/package?os=Windows&arch=64'
    } else return

    const owner = sessionUser
    const bar = document.createElement('aside')
    bar.id = 'updateBanner'
    bar.setAttribute('role', 'status')
    bar.style.cssText = 'margin-bottom:16px;padding:12px 14px;border-radius:14px;background:#064e3b;color:white;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap'
    const label = document.createElement('span')
    label.style.cssText = 'flex:1 1 190px;min-width:0;font-weight:600;overflow-wrap:anywhere'
    label.textContent = 'Une mise à jour est disponible.'
    const button = document.createElement(typeof action === 'string' ? 'a' : 'button')
    button.className = 'btn gold'
    button.style.cssText = 'min-height:44px;max-width:100%;flex:1 0 auto;justify-content:center;text-decoration:none'
    button.textContent = 'Mettre à jour'
    if (typeof action === 'string') {
      button.href = action
      if (action.startsWith('/')) button.download = ''
    } else {
      button.type = 'button'
      button.onclick = async () => {
        if (button.disabled || sessionUser !== owner) return
        if ((info.refresh || desktop()) && !confirm('Enregistrez vos modifications avant de continuer. Mettre à jour maintenant ?')) return
        button.disabled = true
        button.setAttribute('aria-busy', 'true')
        try {
          await action()
        } catch (err) {
          toast(isAdmin() ? err.message : 'Mise à jour interrompue. Réessayez dans un instant.', 'error')
        } finally {
          button.disabled = false
          button.removeAttribute('aria-busy')
        }
      }
    }
    bar.append(label, button)
    el('workspace')?.prepend(bar)
  }

  // Le navigateur propose uniquement une version web effectivement prête.
  let webUpdateReady = false
  let previousWorker = navigator.serviceWorker?.controller
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    if (previousWorker && !android() && !ios() && !desktop()) {
      webUpdateReady = true
      window.silentCheckUpdates()
    }
    previousWorker = navigator.serviceWorker.controller
  })

  // Au retour au premier plan, focus, visibilité et reprise du WebView
  // peuvent survenir ensemble. Un seul contrôle doit démarrer par session.
  function resumeNative() {
    if (!activeNative() || document.hidden || !sessionUser || navigator.onLine === false) return
    if (lastUser === sessionUser && !onlineRetry && Date.now()-lastAttempt < 30000) return
    window.silentCheckUpdates()
  }

  window.silentCheckUpdates = async () => {
    const owner = sessionUser
    if (!owner || navigator.onLine === false || checkingUpdates === owner) return
    if (owner !== lastUser) {
      latestUpdateInfo = null
      el('updateBanner')?.remove()
      lastUser = owner
    }
    clearTimeout(updateCheckTimer)
    updateCheckTimer = null
    if (activeNative() && document.hidden) {
      onlineRetry = true
      return
    }
    checkingUpdates = owner
    lastAttempt = Date.now()
    onlineRetry = false
    let delay = activeNative() ? 60000 : 0
    try {
      const cfg = await api('updates/config', {cache:'no-store',signal:window.AbortSignal?.timeout?.(15000)})
      if (sessionUser !== owner) return
      if (!cfg.enabled || !cfg.autoCheck) {
        delay = 0
        latestUpdateInfo = null
        el('updateBanner')?.remove()
        return
      }
      const intervalHours = Math.min(168, Math.max(1, Number(cfg.checkIntervalHours) || 6))
      delay = intervalHours * 60 * 60 * 1000
      if (activeNative()) delay = activeInterval
      if (!android() && !ios() && !desktop() && !isAdmin()) {
        if (webUpdateReady && cfg.notifyUsers) showUpdateBanner({ updateAvailable: true, refresh: true })
        return
      }
      if (activeNative() && !cfg.notifyUsers) {
        el('updateBanner')?.remove()
        return
      }
      const res = await checkVersion()
      if (sessionUser !== owner) return
      latestUpdateInfo = res
      if (!res.updateAvailable || !cfg.notifyUsers) el('updateBanner')?.remove()
      else showUpdateBanner(res, cfg)
    } catch (err) {
      if (activeNative()) delay = 60000
      console.error('Échec de la vérification automatique des mises à jour', err)
    } finally {
      if (checkingUpdates === owner) checkingUpdates = null
      if (sessionUser === owner && delay) {
        updateCheckTimer = setTimeout(() => {
          if (sessionUser !== owner) return
          if (activeNative()) resumeNative()
          else window.silentCheckUpdates()
        }, delay)
      }
    }
  }
  window.addEventListener('offline',()=>{onlineRetry = true})
  window.addEventListener('online', () => activeNative() ? resumeNative() : window.silentCheckUpdates())
  for(const event of ['focus','pageshow','resume'])window.addEventListener(event,resumeNative)
  for(const event of ['visibilitychange','resume'])document.addEventListener(event,resumeNative)

  window.renderUpdatesCenter = async () => {
    if (!isAdmin()) return
    el('content').innerHTML = `<div class="lp-card"><small>Chargement du centre de mises à jour…</small></div>`
    let cfg
    try {
      cfg = await api('updates/config')
      if (ios()) {
        cfg.currentVersion = window.LOGIS_MOBILE_VERSION
        cfg.channel = 'App Store'
      }
      if (android()) cfg.currentVersion = (await android().version()).version
    } catch (err) {
      el('content').innerHTML = `<div class="lp-card" style="color:var(--logis-danger)">${esc(err.message)}</div>`
      return
    }

    const info = latestUpdateInfo
    const assets = info?.assets || {}
    const renderAssetRow = (label, asset, osKey) => {
      if (!asset) return ''
      const mb = asset.size ? (asset.size / (1024 * 1024)).toFixed(1) + ' Mo' : '—'
      const dlHref = `/api/downloads/package?os=${encodeURIComponent(osKey)}&arch=64`
      if (android() && osKey !== 'Android') return ''
      const trusted = /^[0-9a-f]{64}$/i.test(asset.sha256)
      const direct = info.updateAvailable && (osKey === 'Android'
        ? android() && asset.name === 'logis-pro-africa-release.apk'
        : cfg.desktopInstall && asset === assets.windowsSetup)
      return `<tr>
        <td><b>${esc(label)}</b><small>${esc(asset.name)}</small></td>
        <td>${mb}</td>
        <td style="font-family:monospace;font-size:11.5px">${asset.sha256 ? esc(asset.sha256.slice(0, 16)) + '…' : 'Indisponible'}</td>
        <td>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${!trusted ? 'Téléchargement bloqué' : direct
              ? '<button type="button" class="btn primary" data-install="' + osKey + '">' + (info.playStore ? 'Ouvrir Google Play' : 'Installer la mise à jour') + '</button>'
              : `<a class="btn primary" style="min-height:34px;padding:5px 12px;text-decoration:none" href="${dlHref}" download>${icon('download', 15)} Télécharger</a>`}
          </div>
        </td>
      </tr>`
    }

    el('content').innerHTML = `
      <div class="lp-kpis">
        <div class="lp-kpi accent"><span>Version installée</span><strong>v${esc(cfg.currentVersion || '3.0.0')}</strong><small>Canal : ${esc(cfg.channel)}</small></div>
        <div class="lp-kpi"><span>Dernière version disponible</span><strong>${info?.latestVersion ? 'v' + esc(info.latestVersion) : 'Non vérifiée'}</strong><small>${info?.updateAvailable ? 'Mise à jour disponible !' : (info?.checkedAt ? 'À jour' : 'Cliquez sur Vérifier')}</small></div>
        <div class="lp-kpi"><span>Distribution sécurisée</span><strong>Serveur officiel</strong><small>Téléchargement direct vérifié</small></div>
        <div class="lp-kpi"><span>Notifications</span><strong>${cfg.notifyUsers ? 'Activées' : 'Désactivées'}</strong><small>Alertes automatiques</small></div>
      </div>

      <section class="panel" style="padding:20px;margin-bottom:20px">
        <div class="lp-toolbar">
          <div>
            <h2>Vérification & Installation des mises à jour</h2>
            <small>${ios() ? 'Les mises à jour iOS sont distribuées par Apple.' : 'Les installateurs Windows et Android sont vérifiés par empreinte SHA-256.'}</small>
          </div>
          <button type="button" class="btn primary" id="checkUpdatesNowBtn">${icon('refresh', 16)} Vérifier maintenant</button>
        </div>

        ${info ? `
          <div class="lp-sim-result" style="margin-top:8px">
            <div class="lp-sim-row">
              <span>Statut</span>
              <strong>${info.updateAvailable ? `<span class="lp-pill ok">Mise à jour v${esc(info.latestVersion)} prête</span>` : `<span class="lp-pill info">${esc(info.message || 'Votre installation est à jour.')}</span>`}</strong>
            </div>
            ${info.appStoreId && info.updateAvailable ? `<a class="btn primary" href="https://apps.apple.com/app/id${info.appStoreId}">Mettre à jour dans l’App Store</a>` : ''}
            ${info.releaseNotes ? `<div style="margin-top:8px;white-space:pre-wrap;font-size:13px;color:var(--logis-muted)">${esc(info.releaseNotes)}</div>` : ''}
          </div>
          ${(assets.windowsSetup || assets.windowsPortable || assets.androidApk) ? `
            <div class="lp-table-wrap" style="margin-top:14px">
              <table class="lp-table">
                <thead><tr><th>Plateforme / Fichier</th><th>Taille</th><th>SHA-256</th><th>Action</th></tr></thead>
                <tbody>
                  ${renderAssetRow('Windows — Installateur (64 bits)', assets.windowsSetup || assets.windowsPortable, 'Windows')}
                  ${renderAssetRow('Android — Application Mobile (.apk)', assets.androidApk, 'Android')}
                </tbody>
              </table>
            </div>
          ` : ''}
        ` : '<small style="color:var(--logis-muted)">Cliquez sur « Vérifier maintenant » pour contrôler les mises à jour disponibles.</small>'}
      </section>

      ${isAdmin() ? `<form id="updaterConfigForm" class="panel stack" style="padding:22px;max-width:740px">
        <h2>Configuration du serveur de mises à jour (Super Admin)</h2>
        <div class="lp-grid-2">
          <label>Propriétaire / Organisation
            <input name="githubOwner" value="${esc(cfg.githubOwner || '')}" placeholder="Organisation">
          </label>
          <label>Nom du dépôt GitHub
            <input name="githubRepo" value="${esc(cfg.githubRepo || 'gestlocatif')}" placeholder="Ex : gestlocatif">
          </label>
        </div>
        <div class="lp-grid-2">
          <label>Canal de mise à jour
            <select name="channel">
              <option value="stable" ${cfg.channel === 'stable' ? 'selected' : ''}>Stable (recommandé en production)</option>
              <option value="beta" ${cfg.channel === 'beta' ? 'selected' : ''}>Bêta (nouvelles fonctionnalités en avant-première)</option>
            </select>
          </label>
          <label>Fréquence de vérification hors Android et Windows (heures)
            <small>Sur Android et Windows, vérification automatique toutes les 2 min 30 au premier plan et au retour dans l’application.</small>
            <input type="number" name="checkIntervalHours" min="1" max="168" value="${cfg.checkIntervalHours}">
          </label>
        </div>
        <div class="lp-grid-2">
          <label style="display:flex;align-items:center;gap:8px;font-weight:600">
            <input type="checkbox" name="enabled" ${cfg.enabled ? 'checked' : ''} style="width:auto;margin:0"> Activer le service de mises à jour
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-weight:600">
            <input type="checkbox" name="autoCheck" ${cfg.autoCheck ? 'checked' : ''} style="width:auto;margin:0"> Vérifier automatiquement à la connexion
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-weight:600">
            <input type="checkbox" name="notifyUsers" ${cfg.notifyUsers ? 'checked' : ''} style="width:auto;margin:0"> Notifier les utilisateurs par bannière
          </label>
        </div>
        <small>Android demande une confirmation avant l’installation d’un APK téléchargé. L’application ne s’installe pas silencieusement.</small>
        <div><button type="submit" class="btn primary">Enregistrer la configuration</button></div>
      </form>` : ''}
    `

    for (const btn of el('content').querySelectorAll('[data-install]')) {
      btn.onclick = async () => {
        const windows = btn.dataset.install === 'Windows'
        if (info.playStore) {
          try { await android().install({}) } catch (err) { toast(err.message, 'error') }
          return
        }
        if (!confirm(windows
          ? 'Enregistrez vos travaux. Le poste sera sauvegardé puis fermé pour installer la mise à jour. Continuer ?'
          : 'Télécharger la mise à jour et ouvrir l’installateur Android ?')) return
        btn.disabled = true
        btn.textContent = 'Téléchargement et contrôle…'
        try {
          if (windows) {
            await api('updates/install', { method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ version: info.latestVersion }) })
            btn.textContent = 'Relancez le logiciel après installation'
          } else {
            await android().install({ version: info.latestVersion, sha256: assets.androidApk.sha256 })
          }
        } catch (err) {
          toast(err.message, 'error')
        } finally {
          if (btn.textContent === 'Téléchargement et contrôle…') {
            btn.disabled = false
            btn.textContent = 'Installer la mise à jour'
          }
        }
      }
    }

    el('checkUpdatesNowBtn').onclick = async () => {
      const btn = el('checkUpdatesNowBtn')
      btn.disabled = true
      btn.textContent = 'Vérification…'
      try {
        latestUpdateInfo = await checkVersion()
        if (latestUpdateInfo.updateAvailable) {
          showUpdateBanner(latestUpdateInfo, cfg)
          toast(`Nouvelle version v${latestUpdateInfo.latestVersion} détectée !`)
        } else {
          toast(latestUpdateInfo.message || 'Votre logiciel est déjà à jour.')
        }
        renderUpdatesCenter()
      } catch (err) {
        toast(err.message, 'error')
        btn.disabled = false
        btn.textContent = 'Vérifier maintenant'
      }
    }

    const form = el('updaterConfigForm')
    if (!form) return
    if (!isAdmin()) {
      form.querySelectorAll('input,select').forEach(x => x.disabled = true)
      return
    }
    form.onsubmit = async e => {
      e.preventDefault()
      const fd = new FormData(form)
      try {
        await api('updates/config', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            githubOwner: fd.get('githubOwner'),
            githubRepo: fd.get('githubRepo'),
            channel: fd.get('channel'),
            checkIntervalHours: Number(fd.get('checkIntervalHours')),
            enabled: form.elements.enabled.checked,
            autoCheck: form.elements.autoCheck.checked,
            notifyUsers: form.elements.notifyUsers.checked
          })
        })
        toast('Configuration des mises à jour enregistrée.')
        window.silentCheckUpdates()
        renderUpdatesCenter()
      } catch (err) { toast(err.message, 'error') }
    }
  }

  window.downloadVerifiedUpdate = async (downloadUrl, fileName, sha256) => {
    if (!isAdmin()) return
    toast('Téléchargement et vérification SHA-256 en cours…')
    try {
      const res = await api('updates/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ downloadUrl, fileName, sha256 })
      })
      toast(res.verified ? `Téléchargé et SHA-256 vérifié : ${fileName}` : `Téléchargé dans : ${res.path}`)
    } catch (err) { toast(err.message, 'error') }
  }

})()
