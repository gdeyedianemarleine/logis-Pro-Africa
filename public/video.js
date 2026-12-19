(()=>{
  const chapters=["Le tableau de bord", "Le dossier client", "Les propriétaires", "Le mandat de gestion", "Les biens locatifs", "Le contrat de bail", "Les garanties", "Le scanner mobile", "La caisse du jour", "Encaisser un loyer", "Le reçu automatique", "Les échéances", "Les reversements", "Le relevé du bailleur", "Les prospects", "Les visites", "L’état des lieux", "Les interventions", "Le lotissement", "La fiche du lot", "Les contrôles fonciers", "Le journal comptable", "Les rapports", "L’assistant vocal", "Votre manuel"]
  window.openDemoVideo=()=>{
    const box=modal('Prise en main · 5 minutes',`
      <label>Accéder à un chapitre
        <select id="videoChapter" style="width:100%;max-width:100%">
          ${chapters.map((name,i)=>`<option value="${i*12}">${Math.floor(i/5)}:${String(i%5*12).padStart(2,'0')} · ${name}</option>`).join('')}
        </select>
      </label>
      <video controls playsinline preload="metadata" style="margin-top:12px;width:100%;max-height:60vh;background:#092039" aria-label="Démonstration de Logis Pro Africa" src="/formation.mp4">
        <track default kind="captions" label="Français" srclang="fr" src="/formation.vtt">
      </video>
      <p role="status">Données fictives · Voix de synthèse Piper SIWIS (CC BY 4.0)</p>
      <a href="/formation.mp4" download="Logis-Pro-Africa.mp4">Télécharger la vidéo pour la garder hors connexion</a>`,1024)
    const player=box.querySelector('video'),select=box.querySelector('select')
    const play=()=>player.play().catch(()=>{})
    select.onchange=()=>{player.currentTime=Number(select.value);play()}
    player.ontimeupdate=()=>{
      if(document.activeElement!==select)select.selectedIndex=Math.min(chapters.length-1,Math.floor(player.currentTime/12))
    }
    player.onerror=()=>{box.querySelector('[role=status]').textContent='Lecture indisponible. Vérifiez votre connexion ou ouvrez le manuel.'}
    document.getElementById('dialog').addEventListener('close',()=>{
      player.onerror=null
      player.pause()
      player.removeAttribute('src')
      player.load()
    },{once:true})
    play()
  }
})()
