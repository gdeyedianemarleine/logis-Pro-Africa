/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Centre de Mises à Jour & Notifications Clients
   Connecté directement aux GitHub Releases (Windows EXE/Setup, Android APK, PWA)
   ========================================================================== */
;(() => {
  let latestUpdateInfo = null
  let bannerDismissed = false
  let updateCheckTimer = null
  let checkingUpdates = false

  function showUpdateBanner(info) {
    if (!info?.updateAvailable || bannerDismissed) return
    let bar = el('updateBanner')
    if (!bar) {
      bar = document.createElement('div')
      bar.id = 'updateBanner'
      bar.style.cssText = 'margin-bottom:16px;padding:12px 16px;border-radius:14px;background:linear-gradient(135deg,#064E3B,#0F172A);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border:1px solid rgba(212,175,55,0.45);box-shadow:0 6px 20px rgba(6,78,59,0.2)'
      const ws = el('workspace')
      if (ws) ws.prepend(bar)
    }
    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;font-size:13.5px">
        <span class="lp-pill ok" style="background:rgba(16,185,129,0.25);color:#6EE7B7">Nouvelle version v${esc(info.latestVersion)}</span>
        <span>Une mise à jour de <b>LOGIS PRO AFRICA</b> est disponible (installée : v${esc(info.currentVersion)}).</span>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <button type="button" class="btn gold" style="min-height:34px;padding:5px 12px" onclick="go('updates')">Voir & Installer</button>
        <button type="button" class="icon-btn" style="color:#fff" aria-label="Masquer" onclick="dismissUpdateBanner()">${icon('close', 16)}</button>
      </div>
    `
  }

  window.dismissUpdateBanner = () => {
    bannerDismissed = true
    el('updateBanner')?.remove()
  }

  window.silentCheckUpdates = async () => {
    if (!sessionUser || onPlatform()) return
    if (checkingUpdates) return
    checkingUpdates = true
    try {
      const cfg = await api('updates/config')
      if (!cfg.enabled || !cfg.autoCheck) {
        clearInterval(updateCheckTimer)
        updateCheckTimer = null
        return
      }
      clearInterval(updateCheckTimer)
      const intervalHours = Math.min(168, Math.max(1, Number(cfg.checkIntervalHours) || 6))
      updateCheckTimer = setInterval(() => {
        if (navigator.onLine !== false) window.silentCheckUpdates()
      }, intervalHours * 60 * 60 * 1000)
      const res = await api('updates/check')
      latestUpdateInfo = res
      if (res.updateAvailable && cfg.notifyUsers) {
        showUpdateBanner(res)
        toast(`Nouvelle mise à jour disponible : v${res.latestVersion}`)
      }
    } catch (err) {
      console.error('Échec de la vérification automatique des mises à jour', err)
      if (navigator.onLine !== false) toast('Vérification des mises à jour impossible : ' + err.message, 'error')
    } finally {
      checkingUpdates = false
    }
  }
  window.addEventListener('online', () => window.silentCheckUpdates())

  window.renderUpdatesCenter = async () => {
    el('content').innerHTML = `<div class="lp-card"><small>Chargement du centre de mises à jour…</small></div>`
    let cfg
    try { cfg = await api('updates/config') } catch (err) {
      el('content').innerHTML = `<div class="lp-card" style="color:var(--logis-danger)">${esc(err.message)}</div>`
      return
    }

    const info = latestUpdateInfo
    const assets = info?.assets || {}
    const renderAssetRow = (label, asset, osKey) => {
      if (!asset) return ''
      const mb = asset.size ? (asset.size / (1024 * 1024)).toFixed(1) + ' Mo' : '—'
      const dlHref = `/api/downloads/package?os=${encodeURIComponent(osKey)}&arch=64`
      return `<tr>
        <td><b>${esc(label)}</b><small>${esc(asset.name)}</small></td>
        <td>${mb}</td>
        <td style="font-family:monospace;font-size:11.5px">${asset.sha256 ? esc(asset.sha256.slice(0, 16)) + '…' : 'Vérifié'}</td>
        <td>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <a class="btn primary" style="min-height:34px;padding:5px 12px;text-decoration:none" href="${dlHref}" download>${icon('download', 15)} Télécharger</a>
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
            <small>Les installateurs Windows et Android sont distribués directement et vérifiés par empreinte SHA-256.</small>
          </div>
          <button type="button" class="btn primary" id="checkUpdatesNowBtn">${icon('refresh', 16)} Vérifier maintenant</button>
        </div>

        ${info ? `
          <div class="lp-sim-result" style="margin-top:8px">
            <div class="lp-sim-row">
              <span>Statut</span>
              <strong>${info.updateAvailable ? `<span class="lp-pill ok">Mise à jour v${esc(info.latestVersion)} prête</span>` : `<span class="lp-pill info">${esc(info.message || 'Votre installation est à jour.')}</span>`}</strong>
            </div>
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
          <label>Fréquence de vérification (heures)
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
            <input type="checkbox" name="notifyUsers" ${cfg.notifyUsers ? 'checked' : ''} style="width:auto;margin:0"> Notifier les utilisateurs par bannière & toast
          </label>
        </div>
        <small>Android demande une confirmation avant l’installation d’un APK téléchargé. L’application ne s’installe pas silencieusement.</small>
        <div><button type="submit" class="btn primary">Enregistrer la configuration</button></div>
      </form>` : ''}
    `

    el('checkUpdatesNowBtn').onclick = async () => {
      const btn = el('checkUpdatesNowBtn')
      btn.disabled = true
      btn.textContent = 'Vérification…'
      try {
        latestUpdateInfo = await api('updates/check')
        if (latestUpdateInfo.updateAvailable) {
          showUpdateBanner(latestUpdateInfo)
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

  // Vérification silencieuse après démarrage de la session
  setTimeout(() => { if (typeof sessionUser !== 'undefined' && sessionUser) window.silentCheckUpdates() }, 4500)
})()
