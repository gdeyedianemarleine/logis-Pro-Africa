// Vitrine du cabinet · avancement partagé avec les clients, vues 360° publiées, procurations à viser, nom court et identité des pages.
// Rien n’est visible à l’extérieur tant que la direction ne l’a pas choisi.
;(()=>{
  const {none,tag}=landPilot.kit,PHOTO=590*1024,PANO=1550*1024
  const fresh=()=>({kind:'photo',link:'',title:'',day:'',note:'',busy:'',owner:null,look:null})
  let m=fresh(),shown=null
  const lead=()=>['manager','superadmin'].includes(sessionUser?.role)&&!sessionUser.restrictions?.includes('exports')&&!sessionUser.restrictions?.includes('readOnly')
  const weight=n=>n<1048576?Math.max(1,Math.round(n/1024))+' Ko':(n/1048576).toLocaleString('fr-FR',{maximumFractionDigits:1})+' Mo',data=k=>k.data()?.showcase
  async function raw(path,options){
    const base=(window.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||'').replace(/\/+$/,'');let r
    try{r=await fetch(base+'/api/'+path,{credentials:'include',...options,headers:{...options?.headers,'X-User-Id':sessionUser.id}})}catch{throw Error('Connexion au serveur interrompue.')}
    if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Erreur serveur ('+r.status+')');return r
  }
  const post=(q,body)=>raw('portal-media?'+new URLSearchParams(q),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body}).then(r=>r.json())
  // L’image est redessinée ici, puis nettoyée une seconde fois par le serveur : ni position, ni appareil, ni date cachée.
  async function redraw(source,width,height,sides,limit){
    for(const side of sides)for(const quality of [.82,.65]){
      const k=Math.min(1,side/Math.max(width,height)),c=document.createElement('canvas');c.width=Math.round(width*k);c.height=limit===PANO?Math.round(c.width/2):Math.round(height*k)
      const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(source,0,0,c.width,c.height)
      const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',quality));if(blob&&blob.size<=limit)return blob
    }
    throw Error('Image trop lourde, même réduite.')
  }
  const photo=async file=>{let b;try{b=await createImageBitmap(file)}catch{throw Error('Image illisible.')}return redraw(b,b.width,b.height,[1920,1600,1280,960],PHOTO)}

  // --- Avancement ------------------------------------------------------------------------------------
  function targets(){
    const ctx=landGrid.ctx(),name=id=>state.developments.find(d=>d.id===id)?.name||''
    return [['Terrains',ctx.rows('parcelles').filter(r=>r.id>0).map(r=>['parcelles:'+r.id,r.designation])],['Dossiers',ctx.rows('dossiers').filter(r=>r.id>0).map(r=>['dossiers:'+r.id,r.objet])],['Lotissements',state.developments.map(d=>['developments:'+d.id,d.name])],['Lots',state.lots.filter(l=>l.status!=='Inactif').map(l=>['lots:'+l.id,['Lot '+l.number,l.blockCode&&'îlot '+l.blockCode,name(l.developmentId)].filter(Boolean).join(' · ')])]].filter(g=>g[1].length)
  }
  function view(k){
    const s=data(k),can=k.write();if(!s)return none('Chargement…')
    const where=x=>[x.portal&&'portails',x.public&&'page publique'].filter(Boolean).join(' et ')
    return `<div class="lb"><section class="ls-panel"><header><h2>Photos, vidéos et vues publiées</h2><small>${s.medias.length}</small></header>${s.medias.map(x=>`<div class="ld-row"><button type="button" class="ph-link" data-mediaopen="${x.id}">${esc(x.title)}</button><small>${esc(x.label)} · ${({photo:'photo',video:'vidéo',pano:'vue 360°, '+accord(x.points,'point(s)')})[x.kind]} du ${fmtDate(x.day)} · ${weight(x.size)} · ${esc(x.author)}${lead()?`<br>${x.who.length?'Accès concernés : '+esc(x.who.join(', ')):'Aucun accès ouvert ne donne sur cette fiche.'}`:''}</small><span>${where(x)?tag('ok','Visible : '+where(x)):tag('','Non publié')}${lead()?`<button type="button" class="btn" data-mediashow="${x.id}">${where(x)?'Modifier':'Publier'}</button><button type="button" class="btn" data-mediadrop="${x.id}" aria-label="Supprimer ${esc(x.title)}">Supprimer</button>`:''}</span></div>`).join('')||none('Aucun média. Ajoutez une photo datée de l’avancement : elle reste invisible tant que la direction ne la publie pas.')}</section>
      ${can?`<section class="ls-panel"><header><h2>Ajouter une photo ou une vidéo</h2></header><form data-media class="ls-fields"><label>Type<select name="kind"><option value="photo">Photo</option><option value="video" ${m.kind==='video'?'selected':''} ${s.storage.ready?'':'disabled'}>Vidéo MP4${s.storage.ready?'':' (stockage externe requis)'}</option></select></label><label>Fiche concernée<select name="link" required><option value="">Choisir…</option>${targets().map(([n,l])=>`<optgroup label="${n}">${l.map(([v,t])=>`<option value="${v}" ${v===m.link?'selected':''}>${esc(t)}</option>`).join('')}</optgroup>`).join('')}</select></label><label>Titre<input name="title" required maxlength="120" value="${esc(m.title)}"></label><label>Date de prise de vue<input type="date" name="day" required max="${today()}" value="${esc(m.day||today())}"></label><label class="wide">Commentaire, facultatif<input name="note" maxlength="500" value="${esc(m.note)}"></label><label class="wide">Fichier<input type="file" name="file" required accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"></label><p class="g-error wide" role="alert"></p><button class="btn primary wide" ${m.busy?'disabled':''}>${m.busy?'Envoi…':'Ajouter sans publier'}</button></form>
        <p class="ls-note">La position GPS et les informations de l’appareil sont retirées. Une photo est réduite à 600 Ko. ${s.storage.ready?'Une vidéo pèse '+weight(s.storage.max)+' au maximum.':'Les vidéos demandent un stockage externe, non réglé sur ce serveur.'} Vérifiez qu’aucun visage ni plaque d’immatriculation n’apparaît sans accord.</p></section>`:''}
      <p class="ls-note">Une vue 360° se publie depuis l’écran Visites 360°. <button type="button" class="btn" data-panos>Ouvrir les visites 360°</button></p></div>`
  }
  async function open(k,id){
    const x=data(k).medias.find(v=>v.id===id),root=modal(x.title,'<div class="stack"><p role="status">Ouverture…</p></div>',820),box=root.querySelector('.stack')
    try{
      const blob=new Blob([await (await raw('portal-media/'+id)).arrayBuffer()],{type:x.kind==='video'?'video/mp4':'image/jpeg'});if(!box.isConnected)return
      if(shown)URL.revokeObjectURL(shown);shown=URL.createObjectURL(blob);const el=document.createElement(x.kind==='video'?'video':'img');el.src=shown;if(x.kind==='video')el.controls=true;else el.alt=x.title;el.className='lx-image';el.style.cursor='default';box.replaceChildren(el)
    }catch(e){if(box.isConnected)box.innerHTML=`<p class="g-error" role="alert">${esc(e.message)}</p>`}
  }
  function choose(k,x){
    const form=k.ask('Publier · '+x.title,`<label class="wide lx-check"><input type="checkbox" name="portal" ${x.portal?'checked':''}> Sur les portails des clients concernés</label><p class="ls-note wide">${x.who.length?'Accès concernés aujourd’hui : '+esc(x.who.join(', '))+'.':'Aucun accès ouvert ne donne sur cette fiche pour le moment.'} Un accès ouvert plus tard sur la même fiche la verra aussi.</p>${x.kind==='pano'?`<label class="wide lx-check"><input type="checkbox" name="public" ${x.public?'checked':''}> Sur la page publique du cabinet, visible de tous</label><p class="ls-note wide">Le titre, la date et le nom des points d’intérêt seront lisibles par tous. Retirez les noms de personnes.</p>`:''}`,'Enregistrer',async()=>{const f=form.elements;await k.act({action:'media-show',id:x.id,portal:f.portal.checked,public:!!f.public?.checked},'Choix enregistré');closeModal()})
  }

  // --- Vue 360° : appelée par l’écran Visites 360° -----------------------------------------------------
  function publish(r,read,points){
    const root=modal('Publier · '+r.titre,`<form class="ls-fields"><label class="wide lx-check"><input type="checkbox" name="portal"> Sur les portails des clients qui suivent ce terrain</label><label class="wide lx-check"><input type="checkbox" name="public"> Sur la page publique du cabinet, visible de tous</label><p class="ls-note wide">${accord(points.length,'point(s) d’intérêt publié(s)')} avec la vue${points.length?' : '+esc(points.map(p=>p.label).join(', ')):''}. Une copie réduite part sur le serveur, sans position GPS ni information de l’appareil. Une nouvelle publication remplace la précédente.</p><p class="g-error wide" role="alert"></p><button class="btn primary wide">Envoyer la vue</button></form>`),form=root.querySelector('form')
    form.onsubmit=async e=>{
      e.preventDefault();const f=form.elements,b=form.querySelector('button.primary'),portal=f.portal.checked,all=f.public.checked,say=t=>{form.querySelector('.g-error').textContent=t};say('');b.disabled=true;b.textContent='Envoi…'
      try{
        if(!portal&&!all)throw Error('Choisissez où publier la vue.')
        const c=await read(),blob=await redraw(c,c.width,c.height,[4096,3000,2048],PANO)
        const {id}=await post({kind:'pano',sheet:r.parcelle?'parcelles':'lots',ref:r.parcelle||r.lot,source:r.id,title:r.titre,day:r.date,note:'',points:JSON.stringify(points)},blob)
        await api('open',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'media-show',id,portal,public:all})});closeModal();toast('Vue publiée')
      }catch(err){say(err.message);b.disabled=false;b.textContent='Envoyer la vue'}
    }
  }

  // --- Procurations --------------------------------------------------------------------------------------
  const TONE={Visée:'ok','À examiner':'warn','Pas encore valable':'warn'}
  function powers(k){
    const list=data(k)?.powers||[];if(!list.length)return ''
    return `<section class="ls-panel"><header><h2>Procurations reçues</h2><small>${list.filter(p=>p.etat==='À examiner').length} à examiner</small></header>${list.map(p=>`<div class="ld-row"><span>${esc(p.mandant)} désigne ${esc(p.mandataire)}</span><small>${esc(p.objet)}<br>${esc(p.acces)} · ${p.debut?'du '+fmtDate(p.debut)+' ':''}${p.fin?'au '+fmtDate(p.fin):''}${p.visa?` · ${esc(p.decideur)}, ${k.when(p.visa)} · original ${p.original?'vu':'non vu'}`:''}${p.motif?'<br>Motif : '+esc(p.motif):''}</small><span>${tag(TONE[p.etat]||'danger',p.etat)}<button type="button" class="btn" data-powerfile="${p.fichier}">Lire</button>${lead()&&!['Révoquée','Expirée','Retirée par le cabinet'].includes(p.etat)?`<button type="button" class="btn" data-power="${p.id}">${p.etat==='À examiner'?'Examiner':'Revoir'}</button>`:''}</span></div>`).join('')}<p class="ls-note">Le visa indique que le cabinet a lu le document. Il ne légalise pas la signature : exigez l’original légalisé avant toute démarche ou tout acte. La pièce est aussi suivie dans le registre des pièces.</p></section>`
  }
  function examine(k,p){
    const form=k.ask('Procuration de '+p.mandant,`<label class="wide">Décision<select name="accord"><option value="1">Viser</option><option value="0">Refuser</option></select></label><label class="wide lx-check"><input type="checkbox" name="lu"> J’ai ouvert et lu le document déposé</label><label class="wide lx-check"><input type="checkbox" name="original" ${p.original?'checked':''}> J’ai vu l’original légalisé</label><label class="wide">Motif ou consigne affiché au client<input name="motif" maxlength="300"></label><p class="ls-note wide">Sans l’original légalisé, le client lit que ce document reste à fournir.</p>`,'Enregistrer la décision',async()=>{const f=form.elements;await k.act({action:'power-visa',id:p.id,accord:f.accord.value==='1',lu:f.lu.checked,original:f.original.checked,motif:f.motif.value},'Décision enregistrée');closeModal()})
  }

  // --- Fichiers lourds des portails ------------------------------------------------------------------------
  const ready_=k=>!!data(k)?.storage.ready,accept=k=>ready_(k)?'.pdf,.jpg,.jpeg,.png,.webp,.tif,.tiff,.dwg,.dxf,.las,.laz,.gpkg,.mp4':'image/jpeg,image/png,image/webp,application/pdf'
  const heavy=(k,file)=>ready_(k)&&(file.size>700*1024||!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)),limit=k=>ready_(k)?`<p class="ls-note">Fichiers jusqu’à ${weight(data(k).storage.max)}, chiffrés dans le stockage externe.</p>`:''
  async function send(k,partner,file,accord){
    if(file.size>data(k).storage.max)throw Error('Fichier trop lourd : '+weight(data(k).storage.max)+' au maximum.')
    toast('Envoi en cours…');await post({partner,name:file.name.slice(-120),...(accord?{accord:1}:{})},file);toast('Document envoyé sur le portail');landShare.reload()
  }
  const give=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
  const save=async(id,f)=>give(await (await raw('portal-media/'+id+'/fichier')).blob(),f.name)

  // --- Nom court et identité -----------------------------------------------------------------------------------
  function address(k){
    const name=data(k)?.name,link=name&&k.base()+'/c/'+name
    return `<h3>Adresse courte</h3>${name?`<p class="lx-small">${esc(link)}</p><div class="ls-exports"><button type="button" class="btn" data-namecopy>Copier l’adresse courte</button>${lead()?'<button type="button" class="btn" data-nameset>Changer le nom</button><button type="button" class="btn" data-namedrop>Retirer le nom</button>':''}</div>`:`<p>Un nom lisible à la place du long lien, par exemple ${esc(k.base())}/c/votre-cabinet.</p>${lead()?'<div class="ls-exports"><button type="button" class="btn" data-nameset>Choisir un nom</button></div>':''}`}`
  }
  function naming(k){
    const form=k.ask('Adresse courte de la page publique',`<label class="wide">Nom<input name="nom" required minlength="3" maxlength="40" pattern="[a-z0-9]+(-[a-z0-9]+)*" value="${esc(data(k).name||'')}" placeholder="cabinet-kone" autocapitalize="none" spellcheck="false"></label><p class="ls-note wide">Lettres sans accent, chiffres et tirets. Ce nom rend votre page facile à trouver : toute personne qui le devine peut l’ouvrir. L’ancien nom cesse de fonctionner et reste bloqué un an pour les autres.</p>`,'Réserver ce nom',async()=>{await k.act({action:'name-set',nom:form.elements.nom.value.trim()},'Adresse courte active');closeModal()})
  }
  function identity(k){
    const s=data(k);if(!s||!lead())return '';const l=s.look
    return `<h3>Logo et couleur des pages externes</h3><p>${l?'Vos portails et votre page publique portent votre identité.':'Les pages externes ont l’aspect d’origine.'}</p>${l?`<div class="ls-exports">${l.logo?`<img src="${esc(l.logo)}" alt="Logo actuel" style="max-height:48px;max-width:160px;background:#fff;border-radius:7px;padding:4px">`:''}${l.couleur?`<span style="background:${esc(l.couleur)};color:#fff;border-radius:9px;padding:10px 14px">${esc(l.couleur)}</span>`:''}</div>`:''}<div class="ls-exports"><button type="button" class="btn" data-look>${l?'Modifier':'Régler le logo et la couleur'}</button>${l?'<button type="button" class="btn" data-lookdrop>Revenir à l’aspect d’origine</button>':''}</div>`
  }
  async function shrinkLogo(file){
    let b;try{b=await createImageBitmap(file)}catch{throw Error('Logo illisible. Choisissez une image PNG ou JPEG.')}
    for(const side of [480,320,220,140]){
      const r=Math.min(1,side/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(b.width*r));c.height=Math.max(1,Math.round(b.height*r));c.getContext('2d').drawImage(b,0,0,c.width,c.height)
      const out=c.toDataURL('image/png');if(out.length*.75<58*1024)return out
    }
    throw Error('Logo trop détaillé. Choisissez une image plus simple.')
  }
  function dress(k){
    const l=data(k).look;let logo=l?.logo||null
    const form=k.ask('Logo et couleur',`<label>Couleur du bandeau et des boutons<input type="color" name="color" value="${esc(l?.couleur||'#065f46')}"></label><label>Logo (PNG ou JPEG)<input type="file" name="logo" accept="image/png,image/jpeg"></label><div class="wide" data-sample></div><p class="ls-note wide" data-ratio role="status"></p>`,'Enregistrer l’identité',async()=>{const c=form.elements.color.value;if(!portalLook.readable(c))throw Error('Couleur trop claire pour un texte blanc.');await k.act({action:'look-set',couleur:c,logo},'Identité enregistrée');closeModal()})
    const paint=()=>{
      const c=form.elements.color.value,ok=portalLook.readable(c),r=Math.floor(portalLook.contrast(c)*10)/10,near=portalLook.nearest(c)
      form.querySelector('[data-sample]').innerHTML=`<div style="background:${c};color:#fff;border-radius:10px;padding:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">${logo?`<img src="${esc(logo)}" alt="" style="max-height:44px;max-width:150px;background:#fff;border-radius:7px;padding:4px">`:''}<strong>${esc(state.agency[0]?.name||'Votre cabinet')}</strong></div>`
      const say=form.querySelector('[data-ratio]');say.textContent=`Contraste avec le texte blanc : ${r.toLocaleString('fr-FR')} pour 1. ${ok?'Lisible.':'Trop faible, 4,5 au minimum. '}`
      if(!ok){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Prendre la teinte lisible '+near;b.onclick=()=>{form.elements.color.value=near;paint()};say.append(b)}
      form.querySelector('button.primary').disabled=!ok
    }
    form.elements.color.oninput=paint;form.elements.logo.onchange=async e=>{const f=e.target.files[0];if(!f)return;const g=form.querySelector('.g-error');g.textContent='';try{logo=await shrinkLogo(f);paint()}catch(err){g.textContent=err.message;e.target.value=''}};paint()
  }

  const actions=k=>({mediaopen:id=>open(k,+id),mediashow:id=>choose(k,data(k).medias.find(x=>x.id===+id)),panos:()=>go('foncier-visites'),
    mediadrop:id=>k.confirm_('Supprimer ce média ?','Il disparaît des portails et de la page publique.','Supprimer',()=>k.act({action:'media-remove',id:+id},'Média supprimé')),
    power:id=>examine(k,data(k).powers.find(p=>p.id===+id)),powerfile:id=>{const f=k.data().files.find(x=>x.id===+id);if(!f)return toast('Le document a été supprimé.','error');k.save(f.id)},
    nameset:()=>naming(k),namecopy:(_,b)=>k.copy(k.base()+'/c/'+data(k).name,b),namedrop:()=>k.confirm_('Retirer l’adresse courte ?','L’adresse cesse de fonctionner tout de suite. Le lien long reste valable. Le nom reste bloqué un an pour les autres.','Retirer',()=>k.act({action:'name-drop'},'Adresse courte retirée')),
    look:()=>dress(k),lookdrop:()=>k.confirm_('Revenir à l’aspect d’origine ?','Le logo et la couleur sont retirés de toutes les pages externes.','Retirer',()=>k.act({action:'look-set',couleur:null,logo:null},'Aspect d’origine rétabli'))})
  function ready(root,k){
    if(m.owner!==sessionUser){m=fresh();m.owner=sessionUser}
    const form=root.querySelector('[data-media]');if(!form)return
    const keep=()=>{for(const n of ['kind','link','title','day','note'])m[n]=form.elements[n].value}
    form.oninput=form.onchange=keep
    form.onsubmit=async e=>{
      e.preventDefault();keep();const file=form.elements.file.files[0],b=form.querySelector('button.primary'),g=form.querySelector('.g-error');g.textContent='';b.disabled=true;b.textContent='Envoi…'
      try{
        const [sheet,ref]=m.link.split(':'),video=m.kind==='video',max=data(k).storage.max;if(video?!/^video\//.test(file.type):!/^image\//.test(file.type))throw Error(video?'Choisissez une vidéo MP4.':'Choisissez une image.')
        if(video&&file.size>max)throw Error('Vidéo de '+weight(max)+' au maximum.')
        await post({kind:m.kind,sheet,ref,title:m.title,day:m.day,note:m.note},video?file:await photo(file));m.title=m.note='';toast('Média ajouté, non publié');landShare.reload()
      }catch(err){g.textContent=err.message;b.disabled=false;b.textContent='Ajouter sans publier'}
    }
  }
  globalThis.landShowcase={view,powers,address,identity,actions,ready,publish,heavy,send,save,accept,limit,lead,reset(){m=fresh();if(shown)URL.revokeObjectURL(shown);shown=null}}
})()
