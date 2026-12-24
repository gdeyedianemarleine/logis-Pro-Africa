(()=>{
  const names={locatif:'Gestion locative',foncier:'Gestion foncière'}
  const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
  // Une agence ne voit que son domaine. Sans service imposé, le menu ouvert décide.
  const service=()=>({rental:'locatif',land:'foncier'})[typeof state==='undefined'?null:state?.service]
  const domain=()=>service()||(globalThis.logisNavigation?.domain()==='land'?'foncier':'locatif')
  window.openGuide=chapter=>{
    const only=service()
    location.assign('/guide.html'+(only?'?service='+(only==='foncier'?'land':'rental'):'')+'#'+domain()+(chapter?'/'+chapter:''))
  }
  window.openDemoVideo=(kind=domain())=>{
    if(service())kind=service()
    const film=LOGIS_VIDEO[kind],titles=Object.fromEntries(LOGIS_GUIDE[kind].parties.flatMap(p=>p[1]).map(c=>[c[0],c[2]]))
    const box=modal(`${names[kind]} · vidéo de ${Math.round(film.duree/60)} minutes`,`
      ${service()?'':`<div class="actions" style="justify-content:flex-start;margin:0 0 12px">${Object.entries(names).map(([k,n])=>`<button type="button" class="btn ${k===kind?'primary':''}" data-film="${k}" aria-pressed="${k===kind}">${n}</button>`).join('')}</div>`}
      <label>Accéder à un chapitre
        <select id="videoChapter" style="width:100%;max-width:100%">
          ${film.chapitres.map(([id,at])=>`<option value="${at}">${time(at)} · ${titles[id]}</option>`).join('')}
        </select>
      </label>
      <video controls playsinline preload="metadata" style="margin-top:12px;width:100%;max-height:60vh;background:#092039" aria-label="${names[kind]}, démonstration de Logis Pro Africa" src="/formation-${kind}.mp4">
        <track default kind="captions" label="Français" srclang="fr" src="/formation-${kind}.vtt">
      </video>
      <p role="status">Données fictives · Voix de synthèse Piper SIWIS (CC BY 4.0)</p>
      <div class="actions" style="justify-content:flex-start"><button type="button" class="btn primary" data-guide>Lire la fiche de ce chapitre</button>
      <a class="btn" href="/formation-${kind}.mp4" download="Logis-Pro-Africa-${kind}.mp4">Télécharger la vidéo</a></div>`,1024)
    const player=box.querySelector('video'),select=box.querySelector('select')
    const play=()=>player.play().catch(()=>{})
    select.onchange=()=>{player.currentTime=Number(select.value);play()}
    player.ontimeupdate=()=>{
      if(document.activeElement!==select)select.selectedIndex=Math.max(0,film.chapitres.findLastIndex(c=>c[1]<=player.currentTime+.05))
    }
    player.onerror=()=>{box.querySelector('[role=status]').textContent='Lecture indisponible. Vérifiez votre connexion ou ouvrez le mode d’emploi.'}
    const release=()=>{
      player.onerror=null
      player.pause()
      player.removeAttribute('src')
      player.load()
    }
    const dialog=document.getElementById('dialog')
    dialog.addEventListener('close',release,{once:true})
    box.querySelector('[data-guide]').onclick=()=>openGuide(film.chapitres[select.selectedIndex][0])
    box.querySelectorAll('[data-film]').forEach(b=>b.onclick=()=>{dialog.removeEventListener('close',release);release();openDemoVideo(b.dataset.film)})
    play()
  }
})()
