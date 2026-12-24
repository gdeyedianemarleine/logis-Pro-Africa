// Personnalisation locale. Seules les rubriques autorisées du menu courant sont proposées.
;(() => {
  const limit=6
  const palettes={lagune:'Lagune',foret:'Forêt',indigo:'Indigo',argile:'Argile'}
  function appearance({palette,compact,reduced}){
    const root=document.documentElement
    root.dataset.palette=palette
    root.classList.toggle('np-compact',compact)
    root.classList.toggle('np-reduced',reduced)
  }
  const tools={guide:['Mode d’emploi interactif','help','openGuide'],manual:['Manuel','file','openManual'],video:['Démonstration vidéo','play','openDemoVideo'],voice:['Assistant vocal','mic','openVoice']}
  const defaults=['payments','contacts','properties','dues','crm','lots','developments','visits']
  const validKey=k=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9-]{0,39}$/.test(k)
  const memory=new Map()
  function scope(user,platform){
    // Un même appareil peut être rattaché successivement à plusieurs serveurs.
    let server=''
    try{
      const url=new URL(globalThis.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||'/',location.href)
      server=url.origin+url.pathname.replace(/\/+$/,'')
    }catch{}
    return 'logis.navigation.v1.'+JSON.stringify([server,user.agencyId,user.id,platform?'admin':'agency'])
  }
  function read(storageKey){
    let raw
    try{raw=JSON.parse(localStorage.getItem(storageKey))}catch{}
    const src=memory.get(storageKey)??raw??{}
    const list=(items,accept)=>Array.isArray(items)?[...new Set(items.filter(accept))]:[]
    const counts=Object.create(null)
    for(const [k,n] of Object.entries(src.counts||{})){
      if(validKey(k)&&Number.isSafeInteger(n)&&n>0)counts[k]=n
    }
    return {domain:['rental','land'].includes(src.domain)?src.domain:null,
      palette:typeof src.palette==='string'&&Object.hasOwn(palettes,src.palette)?src.palette:'lagune',
      compact:src.compact===true,reduced:src.reduced===true,pins:list(src.pins,validKey).slice(0,limit),counts,auto:src.auto!==false,
      closed:list(src.closed,s=>typeof s==='string'&&s.length<80)}
  }
  function rank(prefs,catalog){
    const visible=prefs.pins.filter(k=>catalog.has(k))
    if(!prefs.auto)return visible
    const preferred=k=>defaults.includes(k)?defaults.indexOf(k):defaults.length
    const auto=[...catalog.keys()].filter(k=>!visible.includes(k)).sort((a,b)=>
      (prefs.counts[b]||0)-(prefs.counts[a]||0)||preferred(a)-preferred(b))
    return visible.concat(auto.slice(0,Math.max(0,4-visible.length)))
  }
  let current
  function save(){
    const {storageKey,prefs}=current
    memory.set(storageKey,prefs)
    try{localStorage.setItem(storageKey,JSON.stringify(prefs));return true}catch{return false}
  }
  function glyph(key){
    return key==='mic'?'<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg>':icon(key,17)
  }
  function toolButtons(){
    return Object.entries(tools).map(([key,[label,symbol]])=>
      `<button type="button" data-nav-tool="${key}" aria-label="${label}" title="${label}">${glyph(symbol)}<span>${label}</span></button>`).join('')
  }
  function items(side=false){
    const {prefs}=current
    const catalog=side?new Map([...current.catalog].filter(([,item])=>!item.domain||item.domain===current.domain)):current.catalog
    return rank(prefs,catalog).map(key=>{
      const item=catalog.get(key)
      const pinned=prefs.pins.includes(key)
      return `<button type="button" aria-label="${esc(item.label)}" data-shortcut="${key}" ${pinned?'data-pinned="true"':''}>${glyph(item.symbol)}<span>${esc(item.label)}</span>${pinned?'<i aria-label="Épinglé">'+icon('pin',13)+'</i>':''}</button>`
    }).join('')||'<small>Épinglez les pages que vous utilisez le plus.</small>'
  }
  function dashboard(){
    if(!current)return ''
    return `<section class="np-board panel" aria-label="Mes raccourcis">
      <div class="np-heading"><strong>Mes raccourcis</strong><button type="button" data-customize-nav>${icon('settings',15)} Personnaliser</button></div>
      <div class="np-links" data-nav-links>${items(true)}</div>
      <div class="np-tools">${toolButtons()}</div>
    </section>`
  }
  // La rubrique dépliée le reste quand l’écran se met à jour.
  let openSub=null
  function group(label,open,sub){
    if(sub)open=openSub===label
    const section=document.createElement('details')
    section.className='np-group'
    section.dataset.navSection=label
    if(sub){section.dataset.sub='';section.name='np-land'}
    section.open=open
    section.innerHTML=`<summary aria-label="${esc(label)}" title="${esc(label)}"><span>${esc(label)}</span>${icon('chevron',15)}</summary>`
    const context=current
    let previous=open
    section.addEventListener('toggle',()=>{
      if(sub){
        if(section.open)openSub=label
        else if(openSub===label&&section.isConnected)openSub=null
        return
      }
      if(current!==context||previous===section.open)return
      previous=section.open
      const closed=new Set(context.prefs.closed)
      if(section.open)closed.delete(label)
      else closed.add(label)
      context.prefs.closed=[...closed]
      save()
    })
    return section
  }
  function refresh(){
    document.querySelectorAll('[data-nav-links]').forEach(node=>node.innerHTML=items(true))
  }
  // Recherche locale des écrans affichés au compte courant, sans données client.
  const words=text=>text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(/[^a-z0-9]+/).filter(Boolean)
  const synonyms={
    foncier:'accueil parcelles alertes',tableur:'excel registre parcelles dossiers acd titres topographie factures missions matériel',
    'foncier-rapports':'rapport personnalisé constructeur excel powerpoint pptx xlsx pdf résultat trésorerie rentabilité marge créances dettes agence bailleur indicateur alerte seuil nps satisfaction',
    'foncier-tresorerie':'rapprochement banque relevé ofx mt940 csv mobile money orange wave mtn avoir remise pénalité journal comptable syscohada sage odoo tva airsi reçu numéro qr devise euro note de frais ncc dgi',
    'foncier-ventes':'vente vendeur commercial panier moyen conversion devis canal option acompte désistement annulation transfert commission apporteur objectif lotissement marge décompte attachement réserve prix conseillé contrat réservation promesse attestation bénéficiaires ministère catalogue microsite',
    'foncier-relation':'client segment segmentation doublon fusion devis relance enquête satisfaction nps appel téléphone lead attribution famille indivision contrat renouvellement historique échange',
    'foncier-acces':'portail notaire banque diaspora client promoteur lien partage qr vérifier authenticité api clé webhook power bi appareil tablette perdue effacer qgis sig ogc preuve date antériorité horodatage opentimestamps blockchain bitcoin fichier volumineux orthophoto stockage s3 double facteur visa accord second responsable journal coffre clé certificat rfc 3161 numéro de plan préfixe','foncier-preuves':'photo vidéo audio témoignage borne boussole caméra réalité augmentée enquête langue rapport tribunal expertise judiciaire annexe','foncier-pv':'procès-verbal pv bornage contradictoire commission convocation palabre enquête publique constat existence fiche socio-foncière remise lot signature signer','foncier-procedures':'délai bureau commune dossier parent enfant enquête publique arrêté journal officiel frais taxe quittance courrier modèle relance audience état foncier coursier déplacement source disponible panne qr pdf archive bailleur','foncier-expertise':'évaluation valeur vénale vente forcée assurable contre-expertise coefficient scénario promoteur charge foncière urbanisme cos prix m² courbe héritier parts barème tribunal portefeuille banque','foncier-imagerie':'satellite sentinel copernicus historique avant après changement construction déforestation ndvi relief altitude pente mnt courbes de niveau bassin versant inondation écoulement','foncier-gnss':'gps rtk ppk nmea rinex rtklib récepteur bluetooth antenne base station permanente différentiel trame port série','foncier-visites':'panorama 360 visite virtuelle drone photo sphérique gyroscope lot parcelle','foncier-direction':'présentation conseil administration croissance part marché prospect attribuer commercial tournée visite offre appel marché proposition','foncier-images':'pdf dxf ocr reconnaître facture carburant scan faux tampon retouche vectorisation dao orthophoto drone limite parcelle',
    'atelier-topo':'coordonnées utm gps surface bornage plan dxf station totale gsi nivellement polygonale moindres carrés courbes de niveau mnt cubature profil implantation relèvement géomètre nuage las laz obj découpage lotissement dossier technique dwg','foncier-cadastre':'vérification titre ACD SIGFU IDUFCI conservation foncière lotissement approuvé','foncier-coproprietes':'tantièmes syndic charges appel de fonds assemblée générale edd assurance','foncier-terrain':'mission pointage checklist message sos alerte brigade','foncier-equipe':'productivité paie prime inventaire qr rapport hebdomadaire note de service','foncier-calculs':'honoraires grille prix lots campagne remise devis euro dollar dcf héritiers tirage résumé annonce shapefile kmz statistiques délai','foncier-carte':'géolocalisation GPS satellite situation mesure surface distance zone','foncier-environnement':'sous-préfecture village région rivière cours d’eau piste route bitumée école santé marché ligne électrique proximité openstreetmap','foncier-calendrier':'planning missions brigades absences utilisation matériel','foncier-relances':'retard impayés mise en demeure lettre échéancier','foncier-demandes':'liste attente acquéreur recherche terrain','foncier-objectifs':'prévision chiffre affaires comparaison année','foncier-clients':'360 historique patrimoine dossier','foncier-suivi':'cahier des charges exigences',
    'vie-bail':'révision indice compteur cie sodeci gaz sinistre assurance expulsion procédure avocat huissier immeuble étage bâtiment',
    meubles:'meublé airbnb séjour nuit saison réservation acompte courte durée',
    'fiscal-bailleurs':'impôt fiscal foncier taxe revenus déclaration bailleur',
    'assistant-ia':'loi texte article juridique décret brouillon courrier rapport ollama modèle ia',
    'liens-paiement':'paystack carte bancaire visa mastercard mobile money lien paiement en ligne',
    messagerie:'courriel mail smtp campagne notification push désinscription synthèse anniversaire',
    dashboard:'accueil indicateurs',platform:'accueil super admin',payments:'quittance encaisser loyer justificatif',
    recovery:'impayés relances',dues:'échéances impayés',contacts:'dossier identité client locataire bailleur',
    scanner:'numériser scan cni photo smartphone',lots:'parcelles vente terrain',properties:'logements maisons appartements',
    inspections:'entrée sortie',deposits:'dépôt garantie',maintenance:'réparation travaux ticket',
    bilans:'bilan mensuel annuel analyse statistiques rapport occupation rentabilité',leases:'bail location louer locataire',proprietaires:'bailleur',
    statements:'reversement bailleur',accounting:'journal dépenses charges',crm:'prospect commercial',
    settings:'réglages agence',caseFiles:'visa validation pièces',reports:'imprimer exporter PDF'
  }
  function launcher(){
    const ctx=current
    if(!ctx||!ctx.menu.isConnected||document.querySelector('dialog[open]'))return
    document.body.classList.remove('openNav')
    const box=modal('Trouver un module',`<div class="np-launch">
      <input type="search" aria-label="Rechercher un module" placeholder="Ex. quittance, client, dépenses…" autocomplete="off" maxlength="90">
      <small role="status"></small>
      <div class="np-matches"></div>
    </div>`,640)
    const input=box.querySelector('input'),matches=box.querySelector('.np-matches')
    const fav=rank(ctx.prefs,ctx.catalog)
    const list=[...ctx.modules].map(([key,item])=>({
      ...item,key,terms:words([item.label,item.group,synonyms[key]||''].join(' ')),
      priority:fav.includes(key)?fav.indexOf(key):fav.length
    }))
    const draw=()=>{
      const query=words(input.value)
      const routes=list.filter(item=>(item.sheet||ctx.allowed(item.key))&&query.every(q=>item.terms.some(t=>t.startsWith(q))))
        .sort((a,b)=>a.priority-b.priority)
      box.querySelector('[role=status]').textContent=routes.length?
        routes.length+' module'+(routes.length>1?'s':'')+' · Entrée pour ouvrir le premier':'Aucun module trouvé. Essayez un autre terme.'
      matches.innerHTML=routes.map(({key,label,symbol,group})=>
        `<button type="button" data-module="${key}">${glyph(symbol)}<span>${esc(label)}<small>${esc(group)}</small></span>${icon('arrow',15)}</button>`).join('')
      matches.scrollTop=0
    }
    matches.onclick=e=>{
      const key=e.target.closest('[data-module]')?.dataset.module
      if(!key)return
      const sheet=ctx===current&&ctx.modules.get(key)?.sheet
      if(sheet){closeModal();return landGrid.open(sheet)}
      if(ctx!==current||!ctx.modules.has(key)||!ctx.allowed(key))return closeModal()
      go(key)
    }
    input.oninput=draw
    box.querySelector('.np-launch').onkeydown=e=>{
      if(e.isComposing)return
      if(e.key==='Enter'&&e.target===input){
        e.preventDefault()
        matches.firstElementChild?.click()
      }
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault()
        const next=e.key==='ArrowDown'
        const target=e.target===input?(next?matches.firstElementChild:matches.lastElementChild):
          (next?e.target.nextElementSibling:e.target.previousElementSibling)
        ;(target||input).focus()
      }
    }
    draw()
    input.focus()
  }
  if(typeof document!=='undefined')document.addEventListener('keydown',e=>{
    if(e.key!=='/'||e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.isComposing||e.defaultPrevented)return
    if(e.target.isContentEditable||e.target.closest('input,textarea,select,[role=textbox]'))return
    if(!current?.menu.isConnected||!current.menu.getClientRects().length||document.querySelector('dialog[open]'))return
    e.preventDefault()
    launcher()
  })
  function domainMenu(menu,groups,user){
    const choices=[...new Set(groups.filter(g=>g.isConnected).map(g=>g.dataset.domain).filter(Boolean))]
    if(!choices.length)return
    const ctx=current
    const active=groups.find(g=>g.querySelector('.selected'))?.dataset.domain||(choices.length>1&&['dashboard','properties'].includes(page)?'rental':undefined)
    const preferred=active||ctx.prefs.domain||(user.role==='foncier'?'land':'rental')
    const bar=document.createElement('div')
    if(choices.length>1){
      bar.className='np-domains'
      bar.setAttribute('role','group')
      bar.setAttribute('aria-label','Espace de travail')
      bar.innerHTML=choices.map(key=>{
        const [title,name,symbol]=key==='land'?['Espace gestion foncière','Foncier','map']:['Espace gestion locative','Locatif','home']
        return `<button type="button" data-menu-domain="${key}" aria-label="${title}" title="${title}">${glyph(symbol)}<span>${name}</span></button>`
      }).join('')
      menu.prepend(bar)
    }
    function select(domain){
      ctx.domain=domain
      document.body.dataset.space=domain
      // Le tableau de bord et les biens loués restent dans l’espace locatif.
      if(choices.length>1)for(const b of menu.querySelectorAll('[data-route=dashboard],[data-route=properties]'))b.hidden=domain==='land'
      for(const group of groups)group.hidden=!!group.dataset.domain&&group.dataset.domain!==domain
      for(const btn of bar.children)btn.setAttribute('aria-pressed',String(btn.dataset.menuDomain===domain))
    }
    select(choices.includes(preferred)?preferred:choices[0])
    if(active&&choices.length>1&&active!==ctx.prefs.domain){
      ctx.prefs.domain=active
      save()
    }
    for(const btn of bar.children)btn.onclick=()=>{
      if(ctx!==current)return
      select(btn.dataset.menuDomain)
      menu.scrollTop=0
      ctx.prefs.domain=ctx.domain
      save()
      refresh()
      window.renderBottomNav?.()
      go(ctx.domain==='land'?'foncier':'dashboard')
    }
    for(const button of menu.querySelectorAll('[data-nav-geo]'))button.onclick=()=>{
      const tab=button.dataset.navGeo
      if(current!==ctx||ctx.domain!=='land'||!window.canOpenGeo560?.(tab))return
      document.body.classList.remove('openNav')
      window.openGeo560(null,{tab})
    }
  }
  function mount({user,platform,routes,allowed}){
    const menu=document.querySelector('#side nav')
    document.querySelector('[data-platform-shortcuts]')?.remove()
    if(!menu||!user)return
    const catalog=new Map()
    const storageKey=scope(user,platform)
    const prefs=read(storageKey)
    appearance(prefs)
    const modules=new Map()
    current={storageKey,catalog,prefs,allowed,modules,menu}
    let section
    const groups=[]
    for(const element of [...menu.children]){
      if(element.tagName==='H4'){
        const label=element.textContent.trim()
        // Sous-menus fonciers : un seul ouvert à la fois.
        const sub=element.hasAttribute('data-sub')
        section=group(label,!sub&&!prefs.closed.includes(label),sub)
        if(element.dataset.domain)section.dataset.domain=element.dataset.domain
        groups.push(section)
        element.replaceWith(section)
        continue
      }
      if(section)section.append(element)
      if(element.dataset.landSheet){
        const sheet=element.dataset.landSheet
        element.onclick=()=>{document.body.classList.remove('openNav');landGrid.open(sheet)}
        modules.set('registre:'+sheet,{label:element.title,symbol:'lots',group:section.dataset.navSection,sheet})
      }
      const key=element.dataset.route||element.dataset.onclick?.match(/^go\('([A-Za-z0-9-]+)'\)$/)?.[1]
      if(key&&Object.hasOwn(routes,key)&&allowed(key)){
        const item={label:routes[key][0],symbol:routes[key][1],domain:section?.dataset.domain,group:section?.dataset.navSection||'Accueil'}
        modules.set(key,item)
        if(key!=='dashboard'&&key!=='platform')catalog.set(key,item)
      }
    }
    for(const block of groups){
      if(block.children.length===1)block.remove()
      else if(block.querySelector('.selected'))block.open=true
    }
    if(!platform)domainMenu(menu,groups,user)
    const quick=group('Mes raccourcis',!prefs.closed.includes('Mes raccourcis'))
    quick.insertAdjacentHTML('beforeend',`<div class="np-links" data-nav-links>${items(true)}</div>
      <button type="button" aria-label="Personnaliser mes raccourcis" data-customize-nav>${icon('settings',15)}<span>Personnaliser</span></button>`)
    menu.insertBefore(quick,menu.querySelector('.np-group:not([data-domain])'))
    menu.insertAdjacentHTML(platform?'afterbegin':'beforeend',`<div class="np-tools">${toolButtons()}</div>`)
    if(document.querySelector('#side .sideFoot [data-route="settings"]')&&allowed('settings')){
      modules.set('settings',{label:routes.settings[0],symbol:routes.settings[1],group:'Agence'})
    }
    menu.insertAdjacentHTML('beforebegin',`<button type="button" class="np-find" aria-label="Trouver un module" aria-keyshortcuts="/" title="Trouver un module (/)">${icon('search',17)}<span>Trouver un module</span><kbd>/</kbd></button>`)
    menu.previousElementSibling.onclick=launcher
    if(platform&&page==='platform'){
      el('heading').insertAdjacentHTML('afterend','<div data-platform-shortcuts>'+dashboard()+'</div>')
    }
  }
  function visit(key){
    if(!current?.catalog.has(key)||!current.allowed(key)||!current.prefs.auto)return
    const counts=current.prefs.counts
    counts[key]=Math.min(Number.MAX_SAFE_INTEGER,(counts[key]||0)+1)
    save()
    refresh()
  }
  function customize(){
    const ctx=current
    const {prefs,catalog}=ctx
    const selected=new Set(prefs.pins.filter(k=>catalog.has(k)))
    const box=modal('Personnaliser mon espace',`<div class="np-editor">
      <fieldset class="np-palette"><legend>Couleur de mon espace</legend>
        ${Object.entries(palettes).map(([key,name])=>`<label data-palette="${key}"><input type="radio" name="npPalette" value="${key}" ${key===prefs.palette?'checked':''}><span>${name}</span></label>`).join('')}
      </fieldset>
      <label><input type="checkbox" data-compact ${prefs.compact?'checked':''}>Resserrer les lignes des tableaux sur ordinateur</label>
      <label><input type="checkbox" data-reduced ${prefs.reduced?'checked':''}>Réduire les animations</label>
      <strong>Mes raccourcis</strong>
      <p>Épinglez jusqu’à ${limit} pages dans l’ordre souhaité. Vos choix sont propres à ce compte et à cette agence sur cet appareil.</p>
      <label><input type="checkbox" data-auto-nav ${prefs.auto?'checked':''}>Compléter avec mes pages les plus consultées</label>
      <strong data-nav-count aria-live="polite"></strong>
      <div class="np-options">${[...catalog].map(([key,item])=>`<button type="button" data-pin-route="${key}">${glyph(item.symbol)}<span>${esc(item.label)}</span><b></b></button>`).join('')}</div>
      <div class="np-actions"><button type="button" class="btn" data-clear-nav>Réinitialiser</button>
      <button type="button" class="btn primary" data-save-nav>Enregistrer</button></div>
    </div>`,560)
    const auto=box.querySelector('[data-auto-nav]')
    const compact=box.querySelector('[data-compact]'),reduced=box.querySelector('[data-reduced]')
    const chosen=()=>({palette:box.querySelector('[name=npPalette]:checked').value,compact:compact.checked,reduced:reduced.checked})
    for(const input of box.querySelectorAll('[name=npPalette],[data-compact],[data-reduced]')){
      input.onchange=()=>{if(ctx===current)appearance(chosen())}
    }
    document.getElementById('dialog').addEventListener('close',()=>{
      if(current)appearance(current.prefs)
    },{once:true})
    let reset=false
    const draw=()=>{
      const order=[...selected]
      box.querySelector('[data-nav-count]').textContent=order.length+' / '+limit+' pages épinglées'
      for(const button of box.querySelectorAll('[data-pin-route]')){
        const index=order.indexOf(button.dataset.pinRoute)
        button.setAttribute('aria-pressed',String(index>=0))
        button.disabled=index<0&&order.length>=limit
        button.querySelector('b').textContent=index>=0?index+1:'＋'
      }
    }
    box.querySelectorAll('[data-pin-route]').forEach(button=>button.onclick=()=>{
      const key=button.dataset.pinRoute
      if(selected.has(key))selected.delete(key)
      else if(selected.size<limit)selected.add(key)
      draw()
    })
    box.querySelector('[data-clear-nav]').onclick=()=>{
      selected.clear()
      auto.checked=true
      box.querySelector('[value=lagune]').checked=true
      compact.checked=reduced.checked=false
      appearance(chosen())
      reset=true
      draw()
      box.querySelector('[data-nav-count]').textContent='L’enregistrement rétablira l’apparence initiale et effacera les épingles et l’historique.'
    }
    box.querySelector('[data-save-nav]').onclick=()=>{
      if(ctx!==current)return closeModal()
      prefs.pins=[...selected].filter(ctx.allowed)
      Object.assign(prefs,chosen())
      prefs.auto=auto.checked
      if(reset)prefs.counts=Object.create(null)
      const persisted=save()
      refresh()
      closeModal()
      if(!persisted)toast('Préférences disponibles pour cette session uniquement.')
    }
    draw()
  }
  // Espace ouvert au retour sur l’application.
  const preferred=user=>read(scope(user,false)).domain||(user.role==='foncier'?'land':'rental')
  const home=()=>go(current?.domain==='land'?'foncier':'dashboard')
  globalThis.logisNavigation={mount,preferred,home,visit,dashboard,rank,read,scope,domain:()=>current?.domain}
  if(typeof document!=='undefined')document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-shortcut],button[data-customize-nav],button[data-nav-tool]')
    if(!current||!button||!button.closest('#side,.np-board'))return
    const key=button.dataset.shortcut,tool=button.dataset.navTool
    document.body.classList.remove('openNav')
    if(key){
      if(current.catalog.has(key)&&current.allowed(key))go(key)
    }else if(tool&&Object.hasOwn(tools,tool)){
      const fn=globalThis[tools[tool][2]]
      if(typeof fn==='function')fn()
      else toast('Cette aide est momentanément indisponible.','error')
    }else if(button.hasAttribute('data-customize-nav'))customize()
  })
})()
