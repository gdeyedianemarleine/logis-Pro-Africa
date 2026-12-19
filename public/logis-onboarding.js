/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — Branding SaaS, Détection OS & Parcours Obligatoire
   Post-Connexion (Mot de passe -> Config Entreprise -> Install OS + Code)
   ========================================================================== */
;(() => {
  const FP_KEY = 'logis_workstation_fp_v1'
  const DEFAULT_BRANDING = {
    name: 'LOGIS PRO AFRICA',
    shortName: 'LOGIS PRO',
    tagline: 'Votre patrimoine. Notre intelligence.',
    logo: '/mark.svg',
    email: 'contact@logisproafrica.ci',
    supportEmail: 'support@logisproafrica.ci',
    phone: '+225 07 00 00 00 00',
    whatsapp: '+225 07 00 00 00 00',
    address: 'Cocody Riviera, Abidjan',
    city: 'Abidjan',
    country: "Côte d'Ivoire",
    website: 'https://gestlocatif.vercel.app',
    githubRepo: 'gdeyedianemarleine/logis-Pro-Africa',
    copyright: 'LOGIS PRO AFRICA · Tous droits réservés'
  }

  let cachedBranding = null

  window.loadSaasBranding = async () => {
    if (cachedBranding) return cachedBranding
    try {
      const res = await fetch('/saas-branding.json', { cache: 'no-cache' })
      if (res.ok) {
        const data = await res.json()
        cachedBranding = { ...DEFAULT_BRANDING, ...data }
        window.SAAS_BRANDING = cachedBranding
        return cachedBranding
      }
    } catch {}
    cachedBranding = { ...DEFAULT_BRANDING }
    window.SAAS_BRANDING = cachedBranding
    return cachedBranding
  }

  window.getWorkstationFingerprint = () => {
    try {
      let fp = localStorage.getItem(FP_KEY)
      if (!fp || fp.length < 8) {
        const bytes = crypto.getRandomValues(new Uint8Array(8))
        const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').toUpperCase()
        fp = `POSTE-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`
        localStorage.setItem(FP_KEY, fp)
      }
      return fp
    } catch {
      return 'POSTE-WEB-SESSION'
    }
  }

  window.detectClientEnvironment = () => {
    const ua = navigator.userAgent || ''
    const platform = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase()
    let os = 'Inconnu'
    let installerType = 'pwa'
    let packageLabel = 'Application Web PWA (Installation navigateur)'
    let downloadHint = 'Installez l’application directement depuis votre navigateur.'
    let assetPattern = null

    if (/android/i.test(ua)) {
      os = 'Android'
      installerType = 'android-apk'
      packageLabel = 'Application Android (.apk)'
      downloadHint = 'Téléchargez et installez LogisProAfrica.apk sur votre smartphone Android.'
      assetPattern = '.apk'
    } else if (/iphone|ipad|ipod/i.test(ua)) {
      os = 'iOS'
      installerType = 'ios-pwa'
      packageLabel = 'Application Mobile PWA (iOS Safari)'
      downloadHint = 'Appuyez sur Partager puis « Sur l’écran d’accueil » pour installer l’application.'
    } else if (/win/i.test(platform) || /windows/i.test(ua)) {
      os = 'Windows'
      installerType = 'windows-exe'
      packageLabel = 'Installateur Windows 64 bits (LogisProAfrica_Setup.exe)'
      downloadHint = 'Téléchargez et lancez l’installateur Windows pour un fonctionnement complet hors ligne et connecté.'
      assetPattern = 'Setup.exe'
    } else if (/mac/i.test(platform) || /macintosh/i.test(ua)) {
      os = 'macOS'
      installerType = 'macos-pwa'
      packageLabel = 'Application Desktop PWA (macOS)'
      downloadHint = 'Installez l’application sur votre Mac via Chrome/Edge ou utilisez l’accès web sécurisé.'
    } else if (/linux/i.test(platform) || /linux/i.test(ua)) {
      os = 'Linux'
      installerType = 'linux-pwa'
      packageLabel = 'Application Desktop PWA (Linux)'
      downloadHint = 'Installez l’application PWA ou utilisez le script scripts/install.sh.'
    }

    const arch = /arm64|aarch64/i.test(ua) ? 'ARM64' : (/win64|x64|amd64|x86_64|wow64/i.test(ua) ? '64 bits' : 'Standard')
    let browser = 'Navigateur'
    if (/edg\//i.test(ua)) browser = 'Microsoft Edge'
    else if (/chrome\//i.test(ua) && !/opr\//i.test(ua)) browser = 'Google Chrome'
    else if (/firefox\//i.test(ua)) browser = 'Mozilla Firefox'
    else if (/safari\//i.test(ua) && !/chrome\//i.test(ua)) browser = 'Safari'
    else if (/opr\//i.test(ua)) browser = 'Opera'

    const fingerprint = window.getWorkstationFingerprint()
    const deviceLabel = `${os} ${arch} · ${browser}`
    return { os, arch, browser, installerType, packageLabel, downloadHint, assetPattern, fingerprint, deviceLabel }
  }

  function ensureOverlay() {
    let node = document.getElementById('logisOnboardingGate')
    if (!node) {
      node = document.createElement('div')
      node.id = 'logisOnboardingGate'
      node.className = 'ob-overlay'
      document.body.appendChild(node)
    }
    return node
  }

  function removeOverlay() {
    document.getElementById('logisOnboardingGate')?.remove()
  }

  function stepperHtml(activeStep) {
    const steps = [
      { n: 1, label: 'Nouveau mot de passe' },
      { n: 2, label: 'Configuration entreprise' },
      { n: 3, label: 'Installation & Activation poste' }
    ]
    return `<div class="ob-stepper">${steps.map(s => `
      <div class="ob-step ${activeStep > s.n ? 'done' : activeStep === s.n ? 'active' : ''}">
        <b>${activeStep > s.n ? '✓' : s.n}</b>
        <span>${s.label}</span>
      </div>`).join('')}</div>`
  }

  function renderPasswordStep(user, branding) {
    return new Promise(resolve => {
      const overlay = ensureOverlay()
      overlay.innerHTML = `
        <div class="ob-card">
          <div class="ob-head">
            <div class="ob-brand"><img src="${esc(branding.logo)}" alt="" width="34"><div><strong>${esc(branding.name)}</strong><small>Sécurisation de votre accès</small></div></div>
            <button type="button" class="btn" id="obLogoutBtn">${icon('off', 16)} Déconnexion</button>
          </div>
          ${stepperHtml(1)}
          <h2>Changement de mot de passe obligatoire</h2>
          <p class="ob-sub">Votre compte <strong>${esc(user.login)}</strong> a été créé avec un mot de passe temporaire généré par le Super Admin. Définissez votre mot de passe personnel (12 caractères minimum) avant d’accéder à l’application.</p>
          <form id="obPwdForm" class="stack" autocomplete="off">
            <label>Mot de passe temporaire actuel
              <input name="currentPassword" type="password" required autocomplete="current-password" placeholder="Mot de passe fourni par le Super Admin">
            </label>
            <label>Nouveau mot de passe personnel
              <input name="newPassword" type="password" required minlength="12" maxlength="256" autocomplete="new-password" placeholder="Minimum 12 caractères (majuscules, chiffres, symboles)">
            </label>
            <label>Confirmer le nouveau mot de passe
              <input name="confirmPassword" type="password" required minlength="12" maxlength="256" autocomplete="new-password" placeholder="Retapez le nouveau mot de passe">
            </label>
            <div role="alert" class="ob-error" id="obPwdError" hidden></div>
            <button type="submit" class="btn primary ob-submit">Enregistrer mon mot de passe et continuer ${icon('arrow', 18)}</button>
          </form>
        </div>`

      overlay.querySelector('#obLogoutBtn').onclick = () => signOut()
      const form = overlay.querySelector('#obPwdForm')
      const errBox = overlay.querySelector('#obPwdError')
      form.onsubmit = async e => {
        e.preventDefault()
        errBox.hidden = true
        const fd = Object.fromEntries(new FormData(form))
        if (fd.newPassword !== fd.confirmPassword) {
          errBox.textContent = 'Les deux nouveaux mots de passe ne correspondent pas.'
          errBox.hidden = false
          return
        }
        if (fd.newPassword.trim().length < 12) {
          errBox.textContent = 'Le nouveau mot de passe doit contenir au moins 12 caractères.'
          errBox.hidden = false
          return
        }
        const btn = form.querySelector('button[type=submit]')
        btn.disabled = true
        try {
          const res = await api('auth/change-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ currentPassword: fd.currentPassword, newPassword: fd.newPassword })
          })
          sessionUser = res.user
          toast('Mot de passe mis à jour avec succès.')
          resolve(res.user)
        } catch (err) {
          errBox.textContent = err.message
          errBox.hidden = false
          btn.disabled = false
        }
      }
    })
  }

  function renderEnterpriseSetupStep(user, branding) {
    return new Promise(resolve => {
      const overlay = ensureOverlay()
      overlay.innerHTML = `
        <div class="ob-card ob-card-wide">
          <div class="ob-head">
            <div class="ob-brand"><img src="${esc(branding.logo)}" alt="" width="34"><div><strong>${esc(branding.name)}</strong><small>Paramétrage initial obligatoire</small></div></div>
            <button type="button" class="btn" id="obLogoutBtn">${icon('off', 16)} Déconnexion</button>
          </div>
          ${stepperHtml(2)}
          <h2>Configuration obligatoire de votre entreprise</h2>
          <p class="ob-sub">Avant de démarrer votre exploitation, configurez les informations légales, contacts, adresses et règles documentaires qui seront utilisées automatiquement sur vos <strong>reçus de loyer</strong>, <strong>quittances</strong> et <strong>contrats de bail</strong>.</p>
          <div class="ob-checklist">
            <div><strong>1. Identité juridique</strong><small>Raison sociale, RCCM, NCC, CNPS, agrément, régime fiscal</small></div>
            <div><strong>2. Contacts & Adresses</strong><small>Ville, commune, quartier, téléphones, WhatsApp, email, site</small></div>
            <div><strong>3. Identité visuelle & Direction</strong><small>Logo, cachet, signataire, en-tête et pied de page des documents</small></div>
            <div><strong>4. Reçus, Baux & Caisse</strong><small>Loi n° 2019-576, préfixes REC/QUIT/BAIL, caisse, commissions</small></div>
          </div>
          <div class="ob-actions-row">
            <button type="button" class="btn primary ob-submit" id="obLaunchWizardBtn">${icon('settings', 18)} Ouvrir l’assistant de configuration complet</button>
          </div>
        </div>`

      overlay.querySelector('#obLogoutBtn').onclick = () => signOut()
      overlay.querySelector('#obLaunchWizardBtn').onclick = () => {
        if (typeof window.openEnterpriseSetupWizard === 'function') {
          window.openEnterpriseSetupWizard(1, {
            mandatory: true,
            onComplete: () => resolve(true)
          })
        } else {
          resolve(true)
        }
      }
    })
  }

  function renderWorkstationStep(user, branding, env, ws) {
    return new Promise(resolve => {
      let currentWs = ws
      const isDemo = user.login === 'agence'
      const triggerSilentDownload = (url) => {
        const a = document.createElement('a')
        a.href = url
        a.setAttribute('download', '')
        a.style.display = 'none'
        document.body.appendChild(a)
        a.click()
        setTimeout(() => a.remove(), 1500)
      }

      function draw() {
        const overlay = ensureOverlay()
        const statusLabel = currentWs?.status === 'activated'
          ? 'Activé'
          : currentWs?.status === 'revoked'
            ? 'Révoqué par le Super Admin'
            : currentWs?.hasActivationCode
              ? 'Code unique prêt — saisissez-le ci-dessous'
              : 'En attente de génération du code par le Super Admin'
        const statusCls = currentWs?.status === 'activated' ? 'ok' : currentWs?.status === 'revoked' ? 'err' : 'warn'

        overlay.innerHTML = `
          <div class="ob-card ob-card-wide">
            <div class="ob-head">
              <div class="ob-brand"><img src="${esc(branding.logo)}" alt="" width="34"><div><strong>${esc(branding.name)}</strong><small>Installation & Activation de votre poste</small></div></div>
              <button type="button" class="btn" id="obLogoutBtn">${icon('off', 16)} Déconnexion</button>
            </div>
            ${stepperHtml(3)}
            <h2>Installation adaptée & Activation unique du poste</h2>
            <p class="ob-sub">Votre système a été détecté automatiquement et ce poste est désormais visible sur le <strong>tableau de bord du Super Admin</strong> pour recevoir son code unique d’activation.</p>

            <div class="ob-os-card">
              <div class="ob-os-meta">
                <span class="ob-os-pill">${esc(env.os)} · ${esc(env.arch)}</span>
                <strong>${esc(env.packageLabel)}</strong>
                <small>${esc(env.downloadHint)}</small>
                <div class="ob-fp-row">
                  <span>ID Poste : <code>${esc(env.fingerprint)}</code></span>
                  <span class="ob-status ${statusCls}">${esc(statusLabel)}</span>
                </div>
              </div>
              <div class="ob-os-cta">
                <button type="button" class="btn primary" id="obInstallPkgBtn">${icon('download', 17)} Installer pour ${esc(env.os)}</button>
                <button type="button" class="btn" id="obRefreshWsBtn">${icon('refresh', 16)} Vérifier le statut</button>
              </div>
            </div>

            <form id="obActivateForm" class="ob-code-box" autocomplete="off">
              <label for="obCodeInput">Code unique d’activation délivré par le Super Admin</label>
              <div class="ob-code-row">
                <input id="obCodeInput" name="code" type="text" required placeholder="LPA-XXXX-XXXX-XXXX" maxlength="32" autocomplete="off" spellcheck="false">
                <button type="submit" class="btn primary" ${currentWs?.status === 'revoked' ? 'disabled' : ''}>${icon('key', 17)} Activer ce poste</button>
              </div>
              <small>Demandez votre code unique au Super Admin (${esc(branding.supportEmail || branding.email)} · ${esc(branding.phone)}).</small>
              <div role="alert" class="ob-error" id="obActError" hidden></div>
            </form>

            ${isDemo ? `<div class="ob-demo-skip"><button type="button" class="btn" id="obDemoSkipBtn">Continuer l’exploration en mode démo</button></div>` : ''}
          </div>`

        overlay.querySelector('#obLogoutBtn').onclick = () => signOut()
        const skipBtn = overlay.querySelector('#obDemoSkipBtn')
        if (skipBtn) skipBtn.onclick = () => { removeOverlay(); resolve(true) }

        overlay.querySelector('#obInstallPkgBtn').onclick = async () => {
          const btn = overlay.querySelector('#obInstallPkgBtn')
          if (env.installerType === 'windows-exe' || env.installerType === 'android-apk') {
            btn.disabled = true
            try {
              const info = await api(`downloads/resolve?os=${encodeURIComponent(env.os)}&arch=${encodeURIComponent(env.arch)}`)
              if (info.available && info.downloadPath) {
                triggerSilentDownload(info.downloadPath)
                toast(`Téléchargement silencieux démarré : ${info.fileName || env.packageLabel}`)
              } else {
                toast('Aucun binaire natif publié pour le moment. Utilisez la version Web/PWA installable.', 'error')
              }
            } catch (err) {
              toast(err.message || 'Téléchargement indisponible pour le moment.', 'error')
            } finally {
              btn.disabled = false
            }
            return
          }
          if (window.deferredInstallPrompt) {
            try {
              window.deferredInstallPrompt.prompt()
              await window.deferredInstallPrompt.userChoice
              window.deferredInstallPrompt = null
            } catch {}
          } else {
            toast(env.downloadHint)
          }
        }

        overlay.querySelector('#obRefreshWsBtn').onclick = async () => {
          try {
            const st = await api('workstations/status?fingerprint=' + encodeURIComponent(env.fingerprint))
            if (st.workstation) currentWs = st.workstation
            if (currentWs?.status === 'activated') {
              removeOverlay()
              toast('Poste activé ! Bienvenue dans LOGIS PRO AFRICA.')
              return resolve(true)
            }
            draw()
            toast('Statut du poste actualisé.')
          } catch (err) {
            toast(err.message, 'error')
          }
        }

        const form = overlay.querySelector('#obActivateForm')
        const errBox = overlay.querySelector('#obActError')
        form.onsubmit = async e => {
          e.preventDefault()
          errBox.hidden = true
          const code = form.elements.code.value.trim().toUpperCase()
          const btn = form.querySelector('button[type=submit]')
          btn.disabled = true
          try {
            const res = await api('workstations/activate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ fingerprint: env.fingerprint, code })
            })
            currentWs = res.workstation
            removeOverlay()
            toast('Poste activé avec succès !')
            resolve(true)
          } catch (err) {
            errBox.textContent = err.message
            errBox.hidden = false
            btn.disabled = false
          }
        }
      }

      draw()
    })
  }

  window.runMandatoryOnboarding = async (user) => {
    if (!user || user.role === 'superadmin') return
    const branding = await window.loadSaasBranding()
    const env = window.detectClientEnvironment()

    // 1. Auto-register workstation so Super-Admin sees it immediately
    let ws = null
    try {
      const reg = await api('workstations/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fingerprint: env.fingerprint,
          os: env.os,
          arch: env.arch,
          browser: env.browser,
          deviceLabel: env.deviceLabel,
          installerType: env.installerType
        })
      })
      ws = reg.workstation
    } catch {}

    // 2. Mandatory password change if created/reset by Super-Admin
    if (user.mustChangePassword) {
      user = await renderPasswordStep(user, branding)
    }

    if(user.role==='manager' && state?.serviceRequired && !user.restrictions?.some(k=>['agency','readOnly'].includes(k))){
      await window.chooseAgencyService()
    }

    // 3. Mandatory exhaustive enterprise configuration for managers
    if (user.role === 'manager' && user.login !== 'agence') {
      try {
        const cfg = await api('enterprise/config')
        if (!cfg?.wizard?.completed) {
          await renderEnterpriseSetupStep(user, branding)
        }
      } catch {}
    }

    if(state?.webInstallRequired&&ws?.status!=='activated')await window.requireWebInstall?.()

    // 4. Workstation OS install & Super-Admin unique activation code
    if (ws && ws.status !== 'activated' && user.login !== 'agence') {
      await renderWorkstationStep(user, branding, env, ws)
    }

    removeOverlay()
  }
})()
