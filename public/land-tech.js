// Accès externes · connexion QGIS, preuves de date (OpenTimestamps), pièces volumineuses et travaux abandonnés.
;(()=>{
  const {none,tag}=landPilot.kit,{sheets}=landSheets
  const CAL=['a.pool.opentimestamps.org','b.pool.opentimestamps.org','a.pool.eternitywall.com','ots.btc.catallaxy.com']
  const LINKS=['parcelles','dossiers','leves','plans','pieces','materiel']
  const fresh=()=>({label:'',accord:false,digest:'',name:'',proof:null,check:null,store:null,link:'',busy:'',owner:null})
  let m=fresh()
  const hex=async file=>{
    if(!globalThis.crypto?.subtle)throw Error('Ouvrez l’application en HTTPS pour calculer une empreinte.')
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')
  }
  const weight=n=>n<1048576?Math.max(1,Math.round(n/1024))+' Ko':(n/1048576).toLocaleString('fr-FR',{maximumFractionDigits:1})+' Mo'
  const give=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
  const bytes=b64=>Uint8Array.from(atob(b64),c=>c.charCodeAt(0))
  const utc=s=>new Date(s).toLocaleString('fr-FR',{dateStyle:'long',timeStyle:'short',timeZone:'UTC'})+' (UTC)'
  const pick=(name,text,more='')=>`<label class="btn lx-file">${text}<input type="file" data-file="${name}" ${more}></label>`

  // --- QGIS --------------------------------------------------------------------------------------------
  const address=k=>k.base()+landQgis.path
  function qgis(k){
    return `<section class="ls-panel"><header><h2>QGIS et logiciels de cartographie</h2></header><p>Vos parcelles, zones et bornes s’ouvrent dans QGIS et y restent à jour. Avec une clé « lecture et écriture », les modifications faites dans QGIS reviennent dans vos registres, avec les mêmes contrôles que le tableur.</p><p class="lx-small">${esc(address(k))}</p>
      <div class="ls-exports">${k.write()?'<button type="button" class="btn primary" data-qgiskey>Créer une clé pour QGIS</button>':''}<button type="button" class="btn" data-qgisfile>Télécharger le projet QGIS</button><button type="button" class="btn" data-qgiscopy>Copier l’adresse</button></div>
      <details class="lt-help"><summary>Mode d’emploi</summary><ol class="ls-note"><li>Créez une clé pour QGIS, une par personne. Cochez l’ajout et la modification si la personne doit dessiner, et la suppression seulement si elle doit effacer des objets.</li><li>Téléchargez le projet et ouvrez-le dans QGIS (version 3.28 ou plus récente). Le fichier ne contient pas la clé.</li><li>QGIS demande un nom et un mot de passe : saisissez <strong>qgis</strong>, puis collez la clé comme mot de passe.</li><li>Pour modifier : bouton crayon, dessin, puis Enregistrer. Si un collègue a modifié l’objet entre-temps, QGIS affiche un refus : rechargez la couche et recommencez.</li></ol><p class="ls-note">Sans le projet : Couche › Ajouter une couche › WFS / OGC API Features, nouvelle connexion avec l’adresse ci-dessus. Un nouvel objet en plusieurs parties, ou avec un trou, est enregistré en une fiche par partie ; une fiche existante garde un seul contour, sans trou. Une couche encore vide s’ouvre sans champ : créez son premier objet ici. Un objet lié à une vente, un levé ou un autre registre ne peut pas être supprimé. Norme ouverte OGC API Features ; aucun tracé ne vaut bornage officiel.</p></details></section>`
  }
  const jobs=k=>k.data().jobs?.length?`<section class="ls-panel"><header><h2>Travaux arrêtés</h2><small>${k.data().jobs.length}</small></header>${k.data().jobs.map(j=>`<div class="ld-row"><span>${j.kind==='horodatage'?'Horodatage automatique':j.kind==='preuve'?'Suivi d’une preuve de date':'Effacement d’une pièce volumineuse'}</span><small>${esc(j.note||'')}</small>${k.write()?`<button type="button" class="btn" data-jobretry="${j.id}">Relancer</button>`:''}</div>`).join('')}</section>`:''

  // --- Preuves de date -----------------------------------------------------------------------------------
  const STATES={attente:['warn','En attente'],averifier:['warn','À vérifier'],ancre:['ok','Ancré et vérifié'],invalide:['danger','Preuve invalide'],inconnu:['warn','Non vérifiable'],different:['danger','Autre fichier']}
  const sentence=a=>a.state==='ancre'?`Existait au plus tard le ${utc(a.time)} · bloc Bitcoin ${a.height.toLocaleString('fr-FR')} contrôlé avec ${esc(a.sources.join(' et '))}`:esc(a.detail||'')
  function dates(k){
    const w=k.write(),seals=k.data().seals.filter(s=>s.file&&!s.revoked&&!k.data().anchors.some(a=>a.digest===s.file)),r=m.check
    return `${w?`<section class="ls-panel"><header><h2>Dater un document</h2></header><p>Obtenez une preuve publique et durable que ce fichier existait à cette date. Elle repose sur le protocole ouvert OpenTimestamps et la blockchain Bitcoin. Elle est gratuite.</p>
      <form class="ls-fields" data-anchor><div class="wide ls-exports">${pick('doc','Choisir le fichier')}</div>${seals.length?`<label class="wide">Ou un document vérifiable déjà enregistré<select name="source"><option value="">Aucun</option>${seals.map(s=>`<option value="${s.file}" ${m.digest===s.file?'selected':''}>${esc(s.face.document+' · '+s.face.reference)}</option>`).join('')}</select></label>`:''}
      <p class="wide lx-small" role="status">${m.digest?(m.name?esc(m.name)+'<br>':'')+'Empreinte : '+m.digest:'Aucun fichier choisi.'}</p>
      <label class="wide">Nom du document dans votre registre<input name="label" maxlength="150" value="${esc(m.label)}"></label>
      <label class="wide lx-check"><input type="checkbox" name="accord" ${m.accord?'checked':''}> J’accepte d’envoyer une empreinte brouillée aux calendriers publics</label>
      <p class="ls-note wide">Le fichier reste sur cet appareil. Notre serveur mélange son empreinte avec un nombre au hasard, puis envoie seulement le résultat à : ${CAL.join(', ')}. Ni le fichier, ni son nom, ni celui du cabinet ne partent.</p>
      <p class="g-error wide" role="alert"></p><button class="btn primary wide" ${m.busy?'disabled':''}>${m.busy==='anchor'?'Envoi en cours…':'Envoyer et créer la preuve'}</button></form></section>`:''}
      <section class="ls-panel"><header><h2>Preuves de date</h2><small>${k.data().anchors.length}</small></header>${k.data().anchors.map(a=>`<div class="ld-row"><span>${esc(a.label)}</span><small>Demandée le ${k.when(a.created)} · ${esc(a.author)}<br>${sentence(a)}${a.checked?'<br>Dernier contrôle : '+k.when(a.checked):''}</small><span>${tag(...STATES[a.state])}<button type="button" class="btn" data-otsget="${a.id}">Télécharger la preuve</button>${w?`<button type="button" class="btn" data-otscheck="${a.id}" ${m.busy?'disabled':''}>${m.busy==='check'+a.id?'Contrôle…':'Vérifier maintenant'}</button>`:''}${w&&k.lead()?`<button type="button" class="btn" data-otsdrop="${a.id}">Retirer</button>`:''}</span></div>`).join('')||none('Aucune preuve de date.')}
      <p class="ls-note">« En attente » : un calendrier a reçu la demande, mais aucun bloc Bitcoin ne la confirme encore. Comptez quelques heures, parfois plus d’un jour. « Ancré et vérifié » n’apparaît qu’après contrôle dans un bloc réel. Gardez le fichier d’origine et la preuve .ots : sans l’original exact, elle ne sert à rien. Elle date un fichier, elle ne prouve ni son auteur ni un droit sur un terrain.</p></section>
      <section class="ls-panel"><header><h2>Vérifier une preuve reçue</h2></header><form class="ls-fields" data-inspect><div class="wide ls-exports">${pick('ots','Choisir la preuve .ots','accept=".ots"')}${pick('original','Choisir le document d’origine')}</div><p class="wide lx-small" role="status">${esc([m.proof?.name,m.proof?.original].filter(Boolean).join(' · ')||'Aucun fichier choisi.')}</p>
      <p class="g-error wide" role="alert"></p><button class="btn primary wide" ${m.busy?'disabled':''}>${m.busy==='inspect'?'Contrôle en cours…':'Vérifier'}</button></form>
      ${r?`<div class="ld-row" data-verdict><span>${tag(...STATES[r.state])}</span><small>${sentence(r)}${!r.matched&&r.state!=='different'?'<br>Sans le document d’origine, le contrôle porte seulement sur la preuve.':''}${r.notes.length?'<br>'+r.notes.map(n=>esc(n.host+' : '+n.state)).join('<br>'):''}</small></div>`:''}
      <p class="ls-note">Les fichiers ne sont pas envoyés, seulement la preuve et l’empreinte à notre serveur. Celui-ci interroge les calendriers cités par la preuve et, pour le bloc, blockstream.info et mempool.space.</p></section>`
  }

  // --- Pièces volumineuses ---------------------------------------------------------------------------------
  async function raw(k,path,options){
    let r;try{r=await fetch(k.base()+'/api/'+path,{credentials:'include',...options,headers:{'X-User-Id':sessionUser.id,...options?.headers}})}catch{throw Error('Connexion au serveur interrompue.')}
    if(r.status===428)setTimeout(()=>landSafety.propose(path,options),150)
    if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Erreur serveur ('+r.status+')')
    return r
  }
  let loading=false
  async function load(k){
    if(loading)return;loading=true;const user=sessionUser
    try{const s=await (await raw(k,'land-files')).json();if(user===sessionUser)m.store=s}catch(e){if(user===sessionUser)m.store={error:e.message}}
    finally{loading=false}
    if(user===sessionUser&&page==='foncier-acces')k.draw()
  }
  function files(k){
    const s=m.store;if(!s){load(k);return '<p class="ls-none" role="status">Chargement…</p>'}
    if(s.error)return `${none(esc(s.error))}<button type="button" class="btn" data-filesagain>Réessayer</button>`
    const ctx=landGrid.ctx(),name=(sheet,ref)=>{const r=ctx.rows(sheet).find(x=>x.id===ref);return r?sheets[sheet].title+' · '+(r[sheets[sheet].name]||'n° '+ref):'Fiche supprimée'}
    return `<section class="ls-panel"><header><h2>Stockage des fichiers volumineux</h2><small>${s.ready?'Configuré':'Non configuré'}</small></header>${s.ready?`<p>Orthophotos, nuages de points, plans DXF ou DWG, vidéos : jusqu’à ${weight(s.max)} par fichier. Chaque fichier est chiffré par notre serveur avant de rejoindre <strong>${esc(s.host)}</strong>.</p>${k.lead()&&k.write()?'<div class="ls-exports"><button type="button" class="btn" data-filestest>Tester le stockage</button></div>':''}`:
      `<p>${esc(s.reason)} Les pièces restent acceptées dans le coffre des originaux (2,9 Mo) et sur les portails (700 Ko).</p><p class="ls-note">Pour aller au-delà, l’administrateur du serveur renseigne S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY et VAULT_KEY. Compatible avec AWS S3, Cloudflare R2 et MinIO.</p>`}</section>
      ${s.ready&&s.writable?`<section class="ls-panel"><header><h2>Ajouter un fichier</h2></header><form class="ls-fields" data-bigfile><label class="wide">Rattacher à<select name="link"><option value="">Aucune fiche</option>${LINKS.filter(x=>landSheets.right(x,sessionUser)).map(x=>`<optgroup label="${esc(sheets[x].title)}">${ctx.rows(x).slice(-300).reverse().map(r=>`<option value="${x}:${r.id}" ${m.link===x+':'+r.id?'selected':''}>${esc(r[sheets[x].name]||'n° '+r.id)}</option>`).join('')}</optgroup>`).join('')}</select></label><div class="wide ls-exports">${m.busy==='upload'?'<p role="status">Envoi en cours…</p>':pick('big','Choisir et envoyer')}</div><p class="g-error wide" role="alert"></p></form></section>`:''}
      <section class="ls-panel"><header><h2>Fichiers</h2><small>${s.files.length}</small></header>${s.files.map(f=>`<div class="ld-row"><span>${esc(f.name)}</span><small>${weight(f.size)} · ${k.when(f.at)} · ${esc(f.author)}${f.sheet?'<br>'+esc(name(f.sheet,f.ref)):''}<br>Empreinte ${f.sha.slice(0,16)}…</small><span>${s.ready?`<button type="button" class="btn" data-fileget="${f.id}">Télécharger</button>${landSheets.right('pieces',sessionUser,'del')?`<button type="button" class="btn" data-filedrop="${f.id}">Supprimer</button>`:''}`:tag('warn','Stockage absent')}</span></div>`).join('')||none('Aucun fichier volumineux.')}
      <p class="ls-note">La sauvegarde de l’agence contient la liste et l’empreinte de ces fichiers, pas leur contenu : activez aussi la conservation des versions chez l’hébergeur du stockage.</p></section>`
  }

  // --- Actions ------------------------------------------------------------------------------------------------
  // Pendant un envoi, le bouton est inactif ; la réponse n’est utilisée que par le compte qui l’a demandée.
  async function work(k,name,fn){
    if(m.busy)return;const mine=m;m.busy=name;k.draw()
    let bad='';try{await fn()}catch(e){bad=e.message}
    if(mine!==m)return
    m.busy='';if(page==='foncier-acces')k.draw();if(bad)toast(bad,'error')
  }
  const refreshed=async k=>{const next=await api('open');Object.assign(k.data(),next)}
  const actions=k=>({
    qgiscopy:(_,b)=>copyLine(k,address(k),b),
    qgisfile:()=>{give(new Blob([landQgis.project(address(k),state.agency[0]?.name||'Cabinet foncier')],{type:'application/x-qgis-project'}),'logis-pro.qgs');toast('Projet QGIS téléchargé')},
    jobretry:id=>k.quiet({action:'job-retry',id:+id},'Travail relancé'),
    otsget:async id=>{try{const f=await k.post({action:'anchor-file',id:+id});give(new Blob([bytes(f.data)],{type:'application/vnd.opentimestamps.ots'}),f.name)}catch(e){toast(e.message,'error')}},
    otscheck:id=>work(k,'check'+id,async()=>{const a=await k.post({action:'anchor-refresh',id:+id});await refreshed(k);toast(a.state==='ancre'?'Preuve vérifiée dans un bloc Bitcoin':a.state==='attente'?'Toujours en attente'+(a.notes.length?' · '+a.notes.map(n=>n.host+' : '+n.state).join(', '):''):a.detail||'Contrôle terminé',['ancre','attente'].includes(a.state)?undefined:'error')}),
    otsdrop:id=>k.confirm_('Retirer cette preuve ?','Téléchargez d’abord le fichier .ots si vous voulez le garder. La demande déjà inscrite dans les calendriers publics ne s’efface pas.','Retirer',()=>k.act({action:'anchor-remove',id:+id},'Preuve retirée')),
    filesagain:()=>{m.store=null;k.draw()},
    filestest:()=>work(k,'test',async()=>{await raw(k,'land-files/test',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});toast('Stockage vérifié : écriture, relecture et effacement réussis')}),
    fileget:async id=>{try{const f=m.store.files.find(x=>x.id===+id),b=await (await raw(k,'land-files/'+id,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).blob();give(b,f.name)}catch(e){toast(e.message,'error')}},
    filedrop:id=>k.confirm_('Supprimer ce fichier ?','Son contenu est effacé du stockage. Cette action est définitive.','Supprimer',async()=>{await raw(k,'land-files/'+id,{method:'DELETE'});m.store=null;toast('Fichier supprimé');setTimeout(()=>page==='foncier-acces'&&k.draw())})
  })
  // L’adresse n’est pas secrète : copie directe, sinon sélection dans une fenêtre.
  const copyLine=async(k,text,b)=>{try{await navigator.clipboard.writeText(text);toast('Adresse copiée')}catch{k.once('Adresse QGIS',text,'Copiez cette adresse dans QGIS.')}}
  function ready(root,k){
    if(m.owner!==sessionUser){const keep=m.owner===null;if(!keep)m=fresh();m.owner=sessionUser}
    const note=(form,text)=>{form.querySelector('.g-error').textContent=text}
    root.querySelectorAll('[data-file]').forEach(i=>i.onchange=async()=>{
      const file=i.files[0],form=i.form;if(!file)return
      try{
        if(i.dataset.file==='doc'){m.digest=await hex(file);m.name=file.name;m.label||=file.name.slice(0,150)}
        if(i.dataset.file==='original')m.proof={...m.proof,original:file.name,digest:await hex(file)},m.check=null
        if(i.dataset.file==='ots'){if(file.size>100000)throw Error('Fichier .ots trop volumineux.');const raw=new Uint8Array(await file.arrayBuffer());m.proof={...m.proof,name:file.name,data:btoa(Array.from(raw,c=>String.fromCharCode(c)).join(''))};m.check=null}
        if(i.dataset.file==='big'){
          if(file.size>m.store.max)throw Error('Fichier trop lourd : '+weight(m.store.max)+' au maximum.')
          const [sheet,ref]=m.link.split(':'),q=new URLSearchParams({name:file.name.slice(-160),...(ref?{sheet,ref}:{})})
          return work(k,'upload',async()=>{const r=await (await raw(k,'land-files?'+q,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file})).json();m.store=null;toast(r.replay?'Ce fichier est déjà enregistré':'Fichier chiffré et enregistré')})
        }
        k.draw()
      }catch(e){note(form,e.message)}
    })
    const a=root.querySelector('[data-anchor]')
    if(a){
      a.oninput=()=>{m.label=a.elements.label.value;m.accord=a.elements.accord.checked}
      if(a.elements.source)a.elements.source.onchange=e=>{m.digest=e.target.value;m.name='';const s=k.data().seals.find(x=>x.file===m.digest);if(s)m.label=s.face.document+' · '+s.face.reference;k.draw()}
      a.onsubmit=e=>{
        e.preventDefault();if(!m.digest)return note(a,'Choisissez d’abord le fichier.');if(!m.label.trim())return note(a,'Donnez un nom au document.');if(!m.accord)return note(a,'Cochez l’accord d’envoi pour continuer.')
        work(k,'anchor',async()=>{const r=await k.post({action:'anchor',digest:m.digest,label:m.label,accord:true});Object.assign(m,{digest:'',name:'',label:'',accord:false});await refreshed(k);toast('Demande reçue par '+r.accepted.length+' calendrier(s) sur '+CAL.length+'. Preuve en attente.')})
      }
    }
    const v=root.querySelector('[data-inspect]')
    if(v)v.onsubmit=e=>{e.preventDefault();if(!m.proof?.data)return note(v,'Choisissez le fichier .ots.');work(k,'inspect',async()=>{m.check={...await k.post({action:'anchor-inspect',ots:m.proof.data,digest:m.proof.digest}),matched:!!m.proof.digest}})}
    const f=root.querySelector('[data-bigfile]');if(f)f.oninput=()=>{m.link=f.elements.link.value}
  }
  globalThis.landTech={qgis,jobs,dates,files,actions,ready,reset(){m=fresh()}}
})()
